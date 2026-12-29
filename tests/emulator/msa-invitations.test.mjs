import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// 2E HTTP: undangan manual. Data fiktif, namespace test-*. MSA tidak mengirim pesan; hanya membuat tautan untuk perangkat staf.
const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan undangan fiktif',confirmed:true,...patch});
const phone='08123450001',mail='fiktif@example.test';

test('2E HTTP: invitation flow, separate statuses, contact only in the open link, isolation, idempotency and gates',async t=>{
  const f=await authzFixture(t),manager=await f.account(),volunteer=await f.account(),session=await f.signIn(manager),vSession=await f.signIn(volunteer);
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('undang-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));await f.putGrant('undang-member',volunteer.uid,'volunteer',f.orgScope(coreOrgA));
  const saved=await f.request(f.eventBase(coreOrgA)+'/event-undang',f.draft({startDate:'2027-06-01',name:'Pelayanan Undangan Fiktif'}));assert.equal(saved.status,200);
  const u=volunteer.uid;await f.root.collection('msaVolunteers').doc(u).set({id:u,uid:u,organizationIds:[coreOrgA],displayName:'Relawan Uji Satu',status:'active',interests:[],skills:[],preferredChannel:'whatsapp',consent:{contact:true,note:'',recordedAt:1,recordedBy:manager.uid},revision:1});
  await f.root.collection('msaVolunteerContacts').doc(u).set({uid:u,whatsapp:phone,email:mail,revision:1});
  const base='/api/stage9a/organizations/'+coreOrgA+'/events/event-undang/invitations',request=(path,v,token=session.token)=>f.request(path,v,token),seen=[];
  const get=async path=>{const r=await request(path);const body=await r.json();seen.push(body);return {status:r.status,body};};
  const post=async(path,v,token)=>{const r=await request(path,v,token);const body=await r.json();seen.push(body);return {status:r.status,body};};
  assert.deepEqual((await get(base+'/candidates')).body.candidates.map(c=>[c.uid,c.eligible]),[[u,true]]);
  const preview=await get(base+'/'+u+'/preview?channel=whatsapp');assert.equal(preview.status,200);assert.match(preview.body.text,/Pelayanan Undangan Fiktif/);
  const v=control({action:'create',channel:'whatsapp'}),created=await post(base+'/'+u,v);assert.equal(created.status,200);assert.equal((await post(base+'/'+u,v)).status,200);
  assert.equal((await post(base+'/'+u,{...v,channel:'email'})).status,409);assert.equal((await post(base+'/'+u,control({action:'create',channel:'whatsapp'}))).status,409);
  const open=await request(base+'/'+u+'/open',control({expectedRevision:1})),opened=await open.json();assert.equal(open.status,200);assert.ok(opened.url.startsWith('https://wa.me/628123450001?text='));
  assert.equal((await post(base+'/'+u,control({action:'mark-sent',expectedRevision:2}))).status,200);assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:3,answer:'accepted',note:'Bisa hadir'}))).status,200);
  const list=await get(base),row=list.body.invitations[0];assert.deepEqual([row.messageStatus,row.invitationStatus,row.assignment,row.attendance],['marked-sent','accepted',null,'not-recorded']);assert.equal((await f.root.collection('msaAssignments').get()).size,0,'RSVP tidak membuat penugasan');
  assert.deepEqual(row.history.map(h=>h.action),['create','open','mark-sent','rsvp']);
  assert.equal(row.history.every(h=>Number.isFinite(h.at)&&!('by' in h)&&!('eventRevision' in h)),true);
  // Obsolete reminder enforcement over HTTP: prepare reminder on tentative, mark accepted -> open returns 409, back to tentative -> open succeeds.
  assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:4,answer:'tentative'}))).status,200);
  assert.equal((await post(base+'/'+u,control({action:'remind',expectedRevision:5}))).status,200);
  assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:6,answer:'accepted'}))).status,200);
  assert.equal((await post(base+'/'+u+'/open',control({expectedRevision:7}))).status,409);
  assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:7,answer:'tentative'}))).status,200);
  assert.equal((await request(base+'/'+u+'/open',control({expectedRevision:8}))).status,200);
  assert.equal((await post(base+'/'+u,control({action:'mark-sent',expectedRevision:9}))).status,200);
  assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:10,answer:'accepted',note:'Bisa hadir'}))).status,200);
  const fullHistory=(await get(base)).body.invitations[0].history;
  assert.deepEqual(fullHistory.map(h=>h.action),['create','open','mark-sent','rsvp','rsvp','remind','rsvp','rsvp','open','mark-sent','rsvp']);
  assert.equal(fullHistory[5].reminderCount,1);
  assert.equal(fullHistory[8].messageKind,'reminder');
  const detail=await (await request('/api/stage9a/organizations/'+coreOrgA+'/volunteers/'+u)).json();seen.push(detail);assert.deepEqual(detail.invitations.map(i=>[i.eventId,i.invitationStatus]),[['event-undang','accepted']]);
  // 6B: organization-level follow-up queue over real Firestore composite indexes + program-scoped staff isolation.
  const queueBase='/api/stage9a/organizations/'+coreOrgA+'/invitations/follow-ups';
  assert.equal((await get(queueBase)).body.total,0,'accepted invitation has no pending follow-up');
  assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:11,answer:'tentative'}))).status,200);
  const qRes=await get(queueBase);
  assert.equal(qRes.status,200);assert.equal(qRes.body.total,1);assert.equal(qRes.body.eventCount,1);assert.equal(qRes.body.more,false);
  assert.equal(qRes.body.events[0].eventId,'event-undang');
  assert.equal(qRes.body.events[0].href,'/msa-invitations.html?org='+coreOrgA+'&event=event-undang&filter=follow');
  assert.equal((await request(queueBase+'?x=1')).status,400);
  assert.equal((await request(queueBase,control())).status,405);
  assert.equal((await request(queueBase,undefined,vSession.token)).status,403);
  // Program-scoped staff (no org-level grant) gets followUps for own program only, plus /home and profile.invitations.
  const progStaff=await f.account(),progSession=await f.signIn(progStaff);
  await f.root.collection('msaAccounts').doc(progStaff.uid).update({category:'staff'});
  await f.root.collection('msaCorePrograms').doc('prog-inv-a').set({id:'prog-inv-a',organizationId:coreOrgA,name:'Program Undangan A',status:'active',revision:1});
  await f.putGrant('prog-inv-grant',progStaff.uid,'staff',{type:'program',organizationId:coreOrgA,programId:'prog-inv-a'});
  assert.equal((await f.request(f.eventBase(coreOrgA)+'/event-prog-a',f.draft({startDate:'2027-06-02',name:'Pelayanan Program A',programId:'prog-inv-a'}))).status,200);
  await f.root.collection('msaServiceEvents').doc('event-prog-a').update({status:'published'});
  const progBase='/api/stage9a/organizations/'+coreOrgA+'/events/event-prog-a/invitations';
  assert.equal((await post(progBase+'/'+u,control({action:'create',channel:'whatsapp'}))).status,200);
  assert.equal((await request(progBase+'/'+u+'/open',control({expectedRevision:1}))).status,200);
  assert.equal((await post(progBase+'/'+u,control({action:'mark-failed',expectedRevision:2}))).status,200);
  const progQueue=await (await request(queueBase,undefined,progSession.token)).json();
  assert.equal(progQueue.total,1);assert.deepEqual(progQueue.events.map(e=>e.eventId),['event-prog-a'],'does not see non-program event-undang');
  const progHome=await request('/api/stage9a/organizations/'+coreOrgA+'/home',undefined,progSession.token);
  assert.equal(progHome.status,200);
  const progHomeBody=await progHome.json();
  assert.deepEqual(progHomeBody.tasks.find(x=>x.kind==='invitations-followup'),{kind:'invitations-followup',count:1,more:false,href:'/msa-invitations.html?org='+coreOrgA+'&event=event-prog-a&filter=follow'});
  const progPortal=await f.portalLogin(progStaff);
  const progProfile=await (await f.portalGet(progPortal,'/api/portal/session')).json();
  assert.equal(progProfile.organizations.find(o=>o.id===coreOrgA)?.invitations,true);
  // Restore event-undang RSVP back to accepted for remaining checks below.
  assert.equal((await post(base+'/'+u,control({action:'rsvp',expectedRevision:12,answer:'accepted',note:'Bisa hadir'}))).status,200);
  // The list says when invitations can only be read, by the same rule that refuses every write.
  const service=f.root.collection('msaServiceEvents').doc('event-undang'),{startAt}=(await service.get()).data(),write=()=>post(base+'/'+u,control({action:'rsvp',expectedRevision:13,answer:'declined'}));
  assert.equal(list.body.event.closed,null);
  for(const [patch,closed] of [[{status:'cancelled'},'cancelled'],[{status:'published',startAt:Date.now()-60000},'started']]){await service.update(patch);assert.equal((await get(base)).body.event.closed,closed);assert.equal((await write()).status,409);}
  await service.update({status:'draft',startAt});assert.equal((await get(base)).body.event.closed,null);
  // Privasi: nomor dan email hanya muncul pada tautan open; tidak di dokumen undangan, audit, tanda terima.
  const stored=JSON.stringify(await Promise.all(['msaInvitations','msaInvitationAudit','msaInvitationReceipts'].map(async n=>(await f.root.collection(n).get()).docs.map(d=>d.data()))));
  for(const n of [phone,'628123450001',mail]){assert.ok(!JSON.stringify(seen).includes(n),n);assert.ok(!stored.includes(n),n);}
  assert.ok(!stored.includes('wa.me'));
  // Izin, isolasi, parameter dan metode.
  assert.equal((await get('/api/stage9a/organizations/'+coreOrgB+'/events/event-undang/invitations')).status,403);
  assert.equal((await request(base,undefined,vSession.token)).status,403);assert.equal((await request(base+'/'+u,control({action:'create',channel:'whatsapp'}),vSession.token)).status,403);
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'volunteer'});assert.equal((await request(base)).status,403);await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  assert.equal((await request(base+'?x=1')).status,400);assert.equal((await request(base+'/'+u+'/preview?channel=a&channel=b')).status,400);assert.equal((await request(base+'/'+u+'/preview?channel=sms')).status,400);
  assert.equal((await request(base+'/candidates',control())).status,405);assert.equal((await request(base+'/'+u+'/open')).status,405);assert.equal((await request(base+'/'+u+'/preview',control())).status,405);
  // 6C: optional 5D communication templates over HTTP + real Firestore Emulator
  const priorTpl=process.env.ABC_MSA_TEMPLATES;process.env.ABC_MSA_TEMPLATES='1';
  try{
    const tplUrl='/api/stage9a/organizations/'+coreOrgA+'/templates/undangan-natal-6c';
    const saveTpl=patch=>f.request(tplUrl,{kind:'communication-template',label:'Undangan Natal 6C',description:'Pesan uji 6C',order:1,status:'active',
      config:{channel:'whatsapp',subject:'',body:'Shalom {nama}, hadir di {pelayanan} ya!'},expectedRevision:0,requestId:randomUUID(),reason:'Buat templat komunikasi uji 6C',confirmed:true,...patch},session.token);
    assert.equal((await saveTpl()).status,200);
    const tplListUrl='/api/stage9a/organizations/'+coreOrgA+'/invitations/templates?eventId=event-undang';
    const tplListRes=await get(tplListUrl);
    assert.equal(tplListRes.status,200);assert.equal(tplListRes.body.enabled,true);
    assert.deepEqual(tplListRes.body.templates.map(x=>[x.id,x.revision]),[['undangan-natal-6c',1]]);
    assert.equal((await request('/api/stage9a/organizations/'+coreOrgA+'/invitations/templates')).status,400,'missing eventId');
    assert.equal((await request(tplListUrl,control())).status,405,'POST rejected');
    assert.equal((await request(tplListUrl,undefined,vSession.token)).status,403,'volunteer denied');
    // Second volunteer uses custom 5D template -> open renders custom body -> drift blocks open -> set-template unblocks
    const v2=await f.account();await f.putGrant('undang-member-2',v2.uid,'volunteer',f.orgScope(coreOrgA));
    await f.root.collection('msaVolunteers').doc(v2.uid).set({id:v2.uid,uid:v2.uid,organizationIds:[coreOrgA],displayName:'Relawan Uji Dua',status:'active',interests:[],skills:[],preferredChannel:'whatsapp',consent:{contact:true,note:'',recordedAt:1,recordedBy:manager.uid},revision:1});
    await f.root.collection('msaVolunteerContacts').doc(v2.uid).set({uid:v2.uid,whatsapp:'08123450002',email:'dua@example.test',revision:1});
    const prev6c=await get(base+'/'+v2.uid+'/preview?channel=whatsapp&templateId=undangan-natal-6c');
    assert.equal(prev6c.status,200);assert.equal(prev6c.body.templateRevision,1);assert.equal(prev6c.body.text,'Shalom Relawan Uji Dua, hadir di Pelayanan Undangan Fiktif ya!');
    assert.equal((await post(base+'/'+v2.uid,control({action:'create',channel:'whatsapp',templateId:'undangan-natal-6c',templateRevision:1}))).status,200);
    // Edit wording (rev 2) -> open rejected 409 -> update template to rev 2 -> open renders new text!
    assert.equal((await saveTpl({expectedRevision:1,config:{channel:'whatsapp',subject:'',body:'Halo baru {nama} di {pelayanan}!'}})).status,200);
    assert.equal((await request(base+'/'+v2.uid+'/open',control({expectedRevision:1}))).status,409,'drifted template blocked');
    assert.equal((await post(base+'/'+v2.uid,control({action:'set-template',expectedRevision:1,templateId:'undangan-natal-6c',templateRevision:2}))).status,200);
    const open6c=await request(base+'/'+v2.uid+'/open',control({expectedRevision:2})),open6cBody=await open6c.json();
    assert.equal(open6c.status,200);assert.ok(decodeURIComponent(open6cBody.url).includes('Halo baru Relawan Uji Dua di Pelayanan Undangan Fiktif!'));
    const stored6c=JSON.stringify(await Promise.all(['msaInvitations','msaInvitationAudit','msaInvitationReceipts'].map(async n=>(await f.root.collection(n).get()).docs.map(d=>d.data()))));
    assert.ok(!stored6c.includes('Halo baru')&&!stored6c.includes('Shalom'),'no template text stored in Firestore');
  }finally{if(priorTpl===undefined)delete process.env.ABC_MSA_TEMPLATES;else process.env.ABC_MSA_TEMPLATES=priorTpl;}
  // Portal dan gerbang.
  const portal=await f.portalLogin(manager);assert.equal(portal.response.status,200);assert.equal((await f.portalGet(portal,base,{dispatch:true,organization:coreOrgA})).status,200);
  const prior=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';try{assert.equal((await request(base)).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prior;}
});

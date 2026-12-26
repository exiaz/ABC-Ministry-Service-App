import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {coreMembershipId} from '../../backend/msa-core.mjs';

// 2B real-server evidence: story catalogue and event 2B fields over HTTP against the Firestore emulator (fictional data, test-* namespace).
const story=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Cerita fiktif untuk uji',confirmed:true,title:'Domba Hilang Fiktif',audience:'children',status:'active',theme:'Kasih',durationMinutes:20,format:'Boneka tangan',...patch});
const storyBase=org=>'/api/stage9a/organizations/'+org+'/stories';
const partnerBody=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Mitra fiktif untuk uji',confirmed:true,name:'Gereja Fiktif',kind:'church',area:'Kota Fiktif',status:'active',...patch});
const partnerBase=org=>'/api/stage9a/organizations/'+org+'/partners';
const KEYS2B=['partnerId','partnerContactId','partnerSnapshot','theme','storyIds','activityType','targetChildren','targetAdults','childrenServed','adultsServed','notes','evaluation','followUp','documentationUrl','timeNotes','teamSize'];

test('2B HTTP: story catalogue create/list/update/archive/restore, revisions, replay, denials, portal module and gate',async t=>{
  const f=await authzFixture(t),manager=await f.account(),staff=await f.account(),viewer=await f.account(),outsider=await f.account(),volunteer=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.root.collection('msaAccounts').doc(staff.uid).update({category:'staff'});
  await f.putGrant('cerita-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('cerita-staff',staff.uid,'staff',f.orgScope(coreOrgA));
  await f.putGrant('cerita-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  await f.putGrant('cerita-outsider',outsider.uid,'org-manager',f.orgScope(coreOrgB));
  const [m,s,v,o]=[await f.signIn(manager),await f.signIn(staff),await f.signIn(viewer),await f.signIn(outsider)];
  const req=(path,body,token)=>f.request(path,body,token);
  // create (manager) + replay returns the same id
  const body=story(),created=await req(storyBase(coreOrgA),body,m.token);assert.equal(created.status,200);const c=await created.json();assert.equal(c.updated,true);assert.equal(c.revision,1);assert.match(c.id,/^story-[0-9a-f]{24}$/);
  const replay=await req(storyBase(coreOrgA),body,m.token);assert.equal(replay.status,200);assert.equal((await replay.json()).id,c.id);
  assert.equal((await f.root.collection('msaStories').get()).size,1,'replay must not create a second story');
  // same requestId with a different payload is a conflict
  assert.equal((await req(storyBase(coreOrgA),{...body,title:'Judul Lain'},m.token)).status,409);
  // staff creates a second story
  const second=await (await req(storyBase(coreOrgA),story({title:'Anak Hilang Fiktif',audience:'family',theme:undefined}),s.token)).json();assert.ok(second.id);
  // list returns active + archived, sorted by title
  const list=async(q='',token=m.token)=>(await (await req(storyBase(coreOrgA)+q,undefined,token)).json()).stories;
  assert.deepEqual((await list()).map(x=>x.title),['Anak Hilang Fiktif','Domba Hilang Fiktif']);
  // update with stale revision -> 409; with right revision -> revision 2
  const upd=(id,patch,token=m.token)=>req(storyBase(coreOrgA)+'/'+id,story({title:'Domba Hilang Fiktif',...patch}),token);
  assert.equal((await upd(c.id,{expectedRevision:5,title:'Basi'})).status,409);
  const u1=await upd(c.id,{expectedRevision:1,title:'Domba Hilang Fiktif Diubah'});assert.equal(u1.status,200);assert.equal((await u1.json()).revision,2);
  assert.equal((await upd(c.id,{expectedRevision:1,title:'Basi Lagi'})).status,409,'revision 1 is stale after update');
  // archive then restore; list filters
  const arch=await upd(c.id,{expectedRevision:2,title:'Domba Hilang Fiktif Diubah',status:'archived'});assert.equal(arch.status,200);const ar=await arch.json();assert.equal(ar.status,'archived');assert.equal(ar.revision,3);
  assert.deepEqual((await list('?status=active')).map(x=>x.id),[second.id]);assert.deepEqual((await list('?status=archived')).map(x=>x.id),[c.id]);assert.equal((await list()).length,2);
  const rest=await upd(c.id,{expectedRevision:3,title:'Domba Hilang Fiktif Diubah',status:'active'});assert.equal(rest.status,200);assert.equal((await rest.json()).status,'active');assert.equal((await list('?status=active')).length,2);
  // history stays: audit rows kept, no delete route
  assert.ok((await f.root.collection('msaStoryAudit').get()).size>=5);
  assert.equal((await fetch(f.base+storyBase(coreOrgA)+'/'+c.id,{method:'DELETE',headers:{Origin:f.base,Authorization:'Bearer '+m.token}})).status,405);
  // denials: viewer role, volunteer category, other organization, unknown payload
  assert.equal((await req(storyBase(coreOrgA),undefined,v.token)).status,403);assert.equal((await req(storyBase(coreOrgA),story(),v.token)).status,403);
  // Volunteer: category volunteer with only the viewer role (no stories permission). NOTE: stories:* has no category gate, so a volunteer holding a staff role would pass; see report.
  await f.root.collection('msaAccounts').doc(volunteer.uid).update({category:'volunteer'});await f.putGrant('cerita-volunteer',volunteer.uid,'org-viewer',f.orgScope(coreOrgA));
  const vo=await f.signIn(volunteer);assert.equal((await req(storyBase(coreOrgA),story({title:'Relawan'}),vo.token)).status,403,'volunteer must not write');assert.equal((await req(storyBase(coreOrgA),undefined,vo.token)).status,403,'volunteer must not read');
  assert.equal((await req(storyBase(coreOrgA),undefined,o.token)).status,403,'organization B manager must not read A');
  assert.equal((await req(storyBase(coreOrgA),story({title:'Silang'}),o.token)).status,403);
  assert.equal((await req(storyBase(coreOrgB),undefined,m.token)).status,403,'organization A manager must not read B');
  assert.equal((await req(storyBase(coreOrgA),{...story(),organizationId:coreOrgB},m.token)).status,400);
  // portal profile module
  const pm=await f.portalLogin(manager);assert.equal(pm.response.status,200);assert.ok(pm.body.organizations.find(x=>x.id===coreOrgA).modules.some(x=>x.href==='/msa-stories.html'));
  const pv=await f.portalLogin(viewer);assert.equal(pv.response.status,200);assert.ok(!(pv.body.organizations.find(x=>x.id===coreOrgA)?.modules??[]).some(x=>x.href==='/msa-stories.html'),'viewer has no stories module');
  assert.equal((await f.portalGet(pm,storyBase(coreOrgA),{dispatch:true,organization:coreOrgA})).status,200);
  // flags off -> 503
  const prior=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';try{assert.equal((await req(storyBase(coreOrgA),undefined,m.token)).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prior;}
  const priorAuthz=process.env.ABC_MSA_AUTHZ;delete process.env.ABC_MSA_AUTHZ;try{assert.equal((await req(storyBase(coreOrgA),undefined,m.token)).status,503);}finally{process.env.ABC_MSA_AUTHZ=priorAuthz;}
});

test('2B HTTP: event 2B fields on the real transaction (editor save, null counts, partner/story rules, reader projection, teamSize, no contact leak)',async t=>{
  // Calendar service is wired at fixture build time, so the 9B.1 flag must be on before the fixture.
  const priorCal=process.env.ABC_MSA_STAGE9B1;process.env.ABC_MSA_STAGE9B1='1';t.after(()=>{if(priorCal===undefined)delete process.env.ABC_MSA_STAGE9B1;else process.env.ABC_MSA_STAGE9B1=priorCal;});
  const f=await authzFixture(t),editor=await f.account(),reader=await f.account();
  await f.root.collection('msaAccounts').doc(editor.uid).update({category:'staff'});
  await f.root.collection('msaAccounts').doc(reader.uid).update({category:'staff'});
  await f.putGrant('e-editor',editor.uid,'org-manager',f.orgScope(coreOrgA));
  const eventRole=await f.role('pembaca-acara-2b','Pembaca Acara 2B',['organization:read','events:read']);
  await f.putGrant('e-reader',reader.uid,eventRole,f.orgScope(coreOrgA));
  // core memberships for both (event routes require an explicit membership), then legacy event grant (PIC eligibility belongs to owner)
  assert.equal((await f.grant(editor,coreOrgA,'manager')).status,200);assert.equal((await f.grant(reader,coreOrgA,'viewer')).status,200);
  const publisher=await f.role('penerbit-2b','Penerbit 2B',['organization:read','events:read','events:publish']);const pubUser=await f.account();await f.root.collection('msaAccounts').doc(pubUser.uid).update({category:'staff'});await f.putGrant('e-publisher',pubUser.uid,publisher,f.orgScope(coreOrgA));await f.putGrant('e-publisher-read',pubUser.uid,'org-manager',f.orgScope(coreOrgA));assert.equal((await f.grant(pubUser,coreOrgA,'manager')).status,200);const pu=await f.signIn(pubUser);
  const [ed,rd]=[await f.signIn(editor),await f.signIn(reader)];
  const events=(path='',token=f.token,org=coreOrgA)=>f.request(f.eventBase(org)+path,undefined,token);
  const save=(id,patch={},token=f.token,org=coreOrgA)=>f.request(f.eventBase(org)+'/'+id,f.draft(patch,org),token);
  // partners and contacts through the real partner API (manager token = editor)
  const pa=await (await f.request(partnerBase(coreOrgA)+'/mitra-aktif',partnerBody(),ed.token)).json();assert.equal(pa.updated,true);
  const pb=await f.request(partnerBase(coreOrgA)+'/mitra-lain',partnerBody({name:'Sekolah Fiktif',kind:'school'}),ed.token);assert.equal(pb.status,200);
  const cv={requestId:randomUUID(),expectedRevision:0,reason:'Kontak fiktif',confirmed:true,name:'Penghubung Rahasia',role:'Penghubung',whatsapp:'+628123459999',email:'rahasia@example.test',primary:true,status:'active'};
  assert.equal((await f.request(partnerBase(coreOrgA)+'/mitra-aktif/contacts/kontak-1',cv,ed.token)).status,200);
  const st1=await (await f.request(storyBase(coreOrgA),story({title:'Cerita Aktif'}),ed.token)).json(),st2=await (await f.request(storyBase(coreOrgA),story({title:'Cerita Akan Diarsip'}),ed.token)).json();
  // 1. editor save with partner + contact + story + counts
  const full={partnerId:'mitra-aktif',partnerContactId:'kontak-1',theme:'Kasih',activityType:'Panggung Boneka',storyIds:[st1.id,st2.id],targetChildren:40,targetAdults:10,childrenServed:'',adultsServed:null,notes:'Baris 1\nBaris 2',documentationUrl:'https://example.test/foto'};
  const first=await save('ev-2b',full);assert.equal(first.status,200,await first.clone().text());
  let detail=await (await events('/ev-2b')).json();let e=detail.event;
  assert.equal(e.partnerId,'mitra-aktif');assert.equal(e.partnerContactId,'kontak-1');assert.deepEqual(e.partnerSnapshot,{name:'Gereja Fiktif'});assert.deepEqual(e.storyIds,[st1.id,st2.id]);
  assert.equal(e.targetChildren,40);assert.equal(e.childrenServed,null,'blank count stays null, not 0');assert.equal(e.adultsServed,null);assert.equal(e.teamSize,null);
  assert.ok(!JSON.stringify(detail).includes('628123459999')&&!JSON.stringify(detail).includes('rahasia@example.test')&&!JSON.stringify(detail).includes('Penghubung Rahasia'),'contact details never in event payload');
  const listed=(await (await events()).json()).events.find(x=>x.id==='ev-2b');assert.equal(listed.teamSize,null);assert.equal(listed.partnerId,'mitra-aktif');
  // zero is kept as zero
  assert.equal((await save('ev-2b',{...full,expectedRevision:1,childrenServed:0})).status,200);assert.equal((await (await events('/ev-2b')).json()).event.childrenServed,0);
  // 2. archived partner rejected for new selection, archived story rejected for new, kept on existing
  assert.equal((await f.request(partnerBase(coreOrgA)+'/mitra-lain',partnerBody({name:'Sekolah Fiktif',kind:'school',expectedRevision:1,status:'archived'}),ed.token)).status,200);
  assert.equal((await save('ev-new',{partnerId:'mitra-lain'})).status,409,'archived partner not selectable');
  assert.equal((await save('ev-new',{partnerId:'tidak-ada'})).status,400);
  assert.equal((await save('ev-new',{partnerId:'mitra-aktif',partnerContactId:'kontak-x'})).status,400);
  assert.equal((await f.request(storyBase(coreOrgA)+'/'+st2.id,story({title:'Cerita Akan Diarsip',expectedRevision:1,status:'archived'}),ed.token)).status,200);
  assert.equal((await save('ev-new',{storyIds:[st2.id]})).status,400,'archived story not selectable for a new event');
  assert.equal((await save('ev-2b',{...full,expectedRevision:2,childrenServed:0,theme:'Kasih 2'})).status,200,'archived story kept on the existing event');
  e=(await (await events('/ev-2b')).json()).event;assert.deepEqual(e.storyIds,[st1.id,st2.id]);assert.equal(e.theme,'Kasih 2');
  // client may not send computed keys
  assert.equal((await save('ev-new',{teamSize:3})).status,400);assert.equal((await save('ev-new',{partnerSnapshot:{name:'X'}})).status,400);
  // 3. teamSize: null with no assignment, number after one event assignment
  await f.root.collection('msaAssignments').doc('asg-2b').set({id:'asg-2b',uid:reader.uid,type:'event-team',status:'active',validFrom:Date.now()-60000,validUntil:Date.now()+86400000,resource:{type:'event',id:'ev-2b',organizationId:coreOrgA}});
  assert.equal((await (await events('/ev-2b')).json()).event.teamSize,1);
  // The list counts the teams of services that still run or ended less than seven days ago.
  const stored=f.root.collection('msaServiceEvents').doc('ev-2b'),{startAt}=(await stored.get()).data();await stored.update({startAt:Date.now()});
  assert.equal((await (await events()).json()).events.find(x=>x.id==='ev-2b').teamSize,1);await stored.update({startAt});
  assert.ok(!JSON.stringify(await (await events('/ev-2b')).json()).includes(reader.uid),'only a count, never a uid');
  // 4. reader without events:edit sees none of the 2B keys
  const rdetail=await events('/ev-2b',rd.token);assert.equal(rdetail.status,200);const rj=await rdetail.json();
  for(const k of KEYS2B)assert.ok(!(k in rj.event),'reader detail leaks '+k);for(const h of rj.history)for(const k of KEYS2B)assert.ok(!(k in h.next),'reader history leaks '+k);
  const rl=await (await events('',rd.token)).json();for(const x of rl.events)for(const k of KEYS2B)assert.ok(!(k in x),'reader list leaks '+k);
  // 5. real Firestore: no composite index needed and reads precede writes (a failing order would throw inside runTransaction; the saves above prove it) -> also a fresh save on a new id
  assert.equal((await save('ev-fresh',{partnerId:'mitra-aktif',storyIds:[st1.id]})).status,200);
  // calendar endpoints: publish the event, then neither agenda nor calendar detail may carry any 2B key
  const pub=await f.request('/api/stage9b1/organizations/'+coreOrgA+'/events/ev-2b/publish',{requestId:randomUUID(),expectedRevision:(await (await events('/ev-2b')).json()).event.revision,reason:'Terbit fiktif untuk uji 2B',confirmed:true},pu.token);assert.equal(pub.status,200,await pub.clone().text());
  const agenda=await f.request('/api/stage9b1/calendar?from=2026-11-01&to=2026-11-30',undefined,pu.token);assert.equal(agenda.status,200,await agenda.clone().text());const aj=await agenda.json();assert.ok(JSON.stringify(aj).includes('ev-2b'));
  const cdetail=await (await f.request('/api/stage9b1/organizations/'+coreOrgA+'/events/ev-2b',undefined,pu.token)).json();
  for(const k of KEYS2B){assert.ok(!JSON.stringify(aj).includes('"'+k+'"'),'agenda leaks '+k);assert.ok(!JSON.stringify(cdetail).includes('"'+k+'"'),'calendar detail leaks '+k);}
});

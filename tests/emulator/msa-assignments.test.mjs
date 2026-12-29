import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {primary} from './msa-stage8-fixture.mjs';
import {coreMembershipId} from '../../backend/msa-core.mjs';
import {effectiveMentor} from '../../assignments.js';
import {jakartaToday} from '../../dates.js';

const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Penugasan fiktif untuk uji 2C',confirmed:true,...patch});
const base=org=>'/api/stage9a/organizations/'+org;

test('2C HTTP: supervisor delegates PIC/team within expiry; recheck, isolation, revisions, idempotency and server preview',async t=>{
  for(const key of ['ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1','ABC_MSA_STAGE9B2']){const prior=process.env[key];process.env[key]='1';t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});}
  const f=await authzFixture(t),giver=await f.account(),recipient=await f.account();
  const session=await f.signIn(giver),recipientSession=await f.signIn(recipient),until=Date.now()+600000;
  await f.root.collection('msaAccounts').doc(giver.uid).update({category:'supervisor'});
  await f.putGrant('giver',giver.uid,'supervisor',f.orgScope(coreOrgA),{validUntil:until});
  await f.putGrant('recipient',recipient.uid,'volunteer',f.orgScope(coreOrgA));
  await f.root.collection('msaServiceEvents').doc('assigned-event').set({id:'assigned-event',organizationId:coreOrgA,programId:null,name:'Pelayanan fiktif',startAt:Date.now(),status:'published'});
  const request=(path,v,token=session.token)=>f.request(path,v,token),path=base(coreOrgA)+'/assignments';
  const spec={uid:recipient.uid,type:'event-pic',resourceId:'assigned-event',validUntil:until-1000};
  const preview=await request(path+'/preview',spec);assert.equal(preview.status,200);
  const p=await preview.json();assert.equal(p.maxValidUntil,until);assert.match(p.limitText,/batas kewenangan/);assert.ok(p.impact.includes('Melihat tim pelayanan ini'));
  const v=control(spec);assert.equal((await request(path+'/pic',v)).status,200);assert.equal((await request(path+'/pic',v)).status,200);
  assert.equal((await request(path+'/pic',control(spec))).status,409);
  assert.equal((await request(path+'/exceeds',control({...spec,validUntil:until+1}))).status,403);
  assert.equal((await request(path+'/team',control({...spec,type:'event-team'}))).status,200);
  const listed=await request(path+'?resourceType=event&resourceId=assigned-event');assert.equal(listed.status,200);assert.equal((await listed.json()).teamSize,1);
  assert.equal((await request(path+'?resourceType=event&resourceId=assigned-event',undefined,recipientSession.token)).status,200);
  assert.equal((await request(path+'/second',control({...spec,uid:giver.uid}),recipientSession.token)).status,403);
  assert.equal((await request(base(coreOrgB)+'/assignments/candidates?q=Fiktif')).status,403);
  assert.equal((await request(path+'/preview',{...spec,uid:'missing-user'})).status,403);
  const duties=async()=>(await f.portalLogin(recipient)).body.organizations.find(o=>o.id===coreOrgA)?.assignments.map(d=>d.label).sort();
  assert.deepEqual(await duties(),['PIC Pelayanan fiktif','Tim Pelayanan fiktif'],'the portal profile lists the new assignments');
  // The recipient holds a Volunteer role only: the duty opens this event in the page, calendar and dashboard, nothing else.
  const mine=(path,v)=>request(path,v,recipientSession.token),day=new Date(Date.now()+7*3600000+86400000).toISOString().slice(0,10),startAt=Date.parse(day+'T02:00:00Z'),event={organizationId:coreOrgA,programId:null,startDate:day,startTime:'09:00',timezone:'Asia/Jakarta',startAt,venue:'Aula fiktif',picMembershipId:'fictional-pic',revision:1};
  await f.root.collection('msaServiceEvents').doc('assigned-event').set({id:'assigned-event',name:'Pelayanan fiktif',status:'draft',...event});await f.root.collection('msaServiceEvents').doc('other-event').set({id:'other-event',name:'Pelayanan lain',status:'published',...event});
  const calendarOf=id=>mine('/api/stage9b1/organizations/'+coreOrgA+'/events/'+id),change=(name,patch)=>control({name,startDate:day,startTime:'09:00',timezone:'Asia/Jakarta',venue:'Aula fiktif',picMembershipId:'a'.repeat(64),programId:null,expectedRevision:1,...patch});
  assert.equal((await mine(base(coreOrgA)+'/events/assigned-event')).status,200);assert.equal((await mine(base(coreOrgA)+'/events/other-event')).status,403);
  let opened=await calendarOf('assigned-event');assert.equal(opened.status,200);assert.deepEqual((await opened.json()).capabilities,{edit:true,publish:false,cancel:false});assert.equal((await calendarOf('other-event')).status,403);
  let board=await (await mine('/api/stage9b2/dashboard')).json();assert.deepEqual([board.assigned.map(e=>e.id),board.upcoming.map(e=>e.id)],[['assigned-event'],[]]);
  const agenda=async(q='')=>{const r=await mine('/api/stage9b1/calendar?from='+day+'&to='+day+'&status=all'+q);return [r.status,(await r.json()).events?.map(e=>e.id)];};
  assert.deepEqual(await agenda(),[200,['assigned-event']]);assert.deepEqual(await agenda('&organizationId='+coreOrgA),[200,['assigned-event']]);assert.equal((await agenda('&organizationId='+coreOrgB))[0],403);
  assert.deepEqual((await (await mine('/api/stage9b1/catalog')).json()).organizations.map(o=>[o.id,o.programs,'scope' in o]),[[coreOrgA,[],false]]);
  assert.equal((await mine(base(coreOrgA)+'/events/other-event',change('Diubah'))).status,403);assert.equal((await mine(base(coreOrgA)+'/events/new-event',change('Baru',{expectedRevision:0}))).status,403);
  assert.equal((await mine('/api/stage9b1/organizations/'+coreOrgA+'/events/assigned-event/publish',control({expectedRevision:1}))).status,403);
  assert.equal((await mine(path+'/pic',control({...spec,expectedRevision:1,status:'revoked'}),)).status,403);
  await f.setStatus('msaAssignments','pic','revoked');
  opened=await calendarOf('assigned-event');assert.equal(opened.status,200,'still in the team');assert.equal((await opened.json()).capabilities.edit,false,'a team member cannot edit');assert.equal((await mine(base(coreOrgA)+'/events/assigned-event',change('Diubah'))).status,403);
  await f.setStatus('msaAssignments','pic','active');
  await f.setStatus('msaRoleGrants','giver','revoked');assert.equal(await duties(),undefined);assert.equal((await calendarOf('assigned-event')).status,403);assert.deepEqual(await agenda(),[200,[]]);
  await f.putGrant('new-giver',giver.uid,'supervisor',f.orgScope(coreOrgA));
  const changed=await (await request(path+'?resourceType=event&resourceId=assigned-event')).json();
  assert.equal(changed.assignments.find(a=>a.id==='pic').statusLabel,'Perlu ditugaskan ulang');assert.equal(changed.teamSize,0);
  const portal=await f.portalLogin(giver);assert.equal(portal.response.status,200);assert.ok(portal.body.organizations.find(o=>o.id===coreOrgA).modules.some(m=>m.href==='/msa-assignments.html'));
  const prior=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';try{assert.equal((await request(path+'?resourceType=event&resourceId=assigned-event')).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prior;}
});

test('2C HTTP: tag tiers, self/cross-org denial, account revisions, Superadmin catalog and fulltimer divisions',async t=>{
  const f=await authzFixture(t),giver=await f.account(),recipient=await f.account(),session=await f.signIn(giver);
  await f.root.collection('msaAccounts').doc(giver.uid).update({category:'staff'});
  await f.putGrant('giver',giver.uid,'supervisor',f.orgScope(coreOrgA));await f.putGrant('member',recipient.uid,'volunteer',f.orgScope(coreOrgA));
  const request=(path,v)=>f.request(base(coreOrgA)+path,v,session.token),revision=(await f.bind(recipient.uid)).accountRevision;
  assert.equal((await request('/tags')).status,200);
  const v=control({status:'active',accountRevision:revision});
  assert.equal((await request('/account-tags/'+recipient.uid+'/fulltimer',v)).status,200);assert.equal((await request('/account-tags/'+recipient.uid+'/fulltimer',v)).status,200);
  assert.equal((await request('/account-tags/'+giver.uid+'/fulltimer',control({status:'active',accountRevision:(await f.bind(giver.uid)).accountRevision}))).status,403);
  const definition=control({label:'Pengelola',color:'outline',description:'Fiktif',assignableBy:'manager',order:1,status:'active'});
  assert.equal((await request('/tags/manager-only',definition)).status,403);
  await f.putGrant('boss',giver.uid,'platform-superadmin',{type:'platform'});assert.equal((await request('/tags/manager-only',definition)).status,200);await f.setStatus('msaRoleGrants','boss','revoked');
  assert.equal((await request('/account-tags/'+recipient.uid+'/manager-only',control({status:'active',accountRevision:revision}))).status,403);
  const d=control({programId:null,label:'Panggung fiktif',order:0,status:'active'});
  assert.equal((await request('/divisions/stage',d)).status,403);
  // A different authorized supervisor assigns the actor's tag; self-assignment remains forbidden.
  await f.putGrant('second-supervisor',recipient.uid,'supervisor',f.orgScope(coreOrgA));const other=await f.signIn(recipient);
  assert.equal((await f.request(base(coreOrgA)+'/account-tags/'+giver.uid+'/fulltimer',control({status:'active',accountRevision:(await f.bind(giver.uid)).accountRevision}),other.token)).status,200);
  assert.equal((await request('/divisions/stage',d)).status,200);
  await f.root.collection('msaAccounts').doc(giver.uid).update({category:'volunteer'});assert.equal((await request('/divisions/other',control({...d,requestId:randomUUID()}))).status,403);
  assert.equal((await request('/account-tags/'+recipient.uid+'/fulltimer',control({status:'active',accountRevision:revision+1,expectedRevision:1}))).status,409);
  // Archived tag: cannot be attached again (canAssign=false), but an authorized role can still detach it (canRevoke=true).
  await f.putGrant('boss-archive',giver.uid,'platform-superadmin',{type:'platform'});
  assert.equal((await request('/tags/archived-sup',control({label:'Tag Lama',color:'yellow',description:'Akan diarsipkan',assignableBy:'supervisor',order:2,status:'active'}))).status,200);
  assert.equal((await request('/account-tags/'+recipient.uid+'/archived-sup',control({status:'active',accountRevision:revision}))).status,200);
  assert.equal((await request('/tags/archived-sup',control({label:'Tag Lama',color:'yellow',description:'Diarsipkan',assignableBy:'supervisor',order:2,status:'archived',expectedRevision:1}))).status,200);
  assert.equal((await request('/tags/manager-only',control({label:'Pengelola',color:'outline',description:'Diarsipkan',assignableBy:'manager',order:1,status:'archived',expectedRevision:1}))).status,200);
  await f.setStatus('msaRoleGrants','boss-archive','revoked');
  const cat=await (await request('/tags')).json();
  const archivedSup=cat.tags.find(t=>t.id==='archived-sup'),archivedMgr=cat.tags.find(t=>t.id==='manager-only');
  assert.deepEqual([archivedSup.canAssign,archivedSup.canRevoke],[false,true]);
  assert.deepEqual([archivedMgr.canAssign,archivedMgr.canRevoke],[false,false]);
  assert.equal((await request('/account-tags/'+recipient.uid+'/archived-sup',control({status:'revoked',accountRevision:revision,expectedRevision:1}))).status,200);
  assert.equal((await request('/account-tags/'+recipient.uid+'/archived-sup',control({status:'active',accountRevision:revision,expectedRevision:2}))).status,403);
});

test('2D HTTP program PIC package is server-owned, annual, grantor-bound and works without a program end',async t=>{
  const f=await authzFixture(t),giver=await f.account(),recipient=await f.account(),session=await f.signIn(giver),path=base(coreOrgA)+'/assignments';
  await f.putGrant('program-giver',giver.uid,'supervisor',f.orgScope(coreOrgA));await f.putGrant('program-recipient',recipient.uid,'volunteer',f.orgScope(coreOrgA));
  await f.root.collection('msaCorePrograms').doc('pic-program').set({id:'pic-program',organizationId:coreOrgA,name:'Program fiktif',status:'active',revision:1});
  const request=(p,v)=>f.request(path+p,v,session.token),spec={uid:recipient.uid,type:'program-pic',resourceId:'pic-program'};
  const preview=await request('/preview',spec);assert.equal(preview.status,200);const plan=await preview.json();assert.equal(plan.maxValidUntil-plan.validFrom,365*86400000);assert.match(plan.impact[0],/membaca, membuat dan mengubah pelayanan/);
  assert.equal((await request('/too-long',control({...spec,validUntil:Date.now()+366*86400000}))).status,403);
  assert.equal((await request('/program-pic',control({...spec,validUntil:Date.now()+600000}))).status,200);
  assert.equal((await (await request('?resourceType=program&resourceId=pic-program')).json()).assignments[0].statusLabel,'Aktif');
  await f.setStatus('msaRoleGrants','program-giver','revoked');await f.putGrant('new-program-giver',giver.uid,'supervisor',f.orgScope(coreOrgA));
  assert.equal((await (await request('?resourceType=program&resourceId=pic-program')).json()).assignments[0].statusLabel,'Perlu ditugaskan ulang');
});

test('ADR §8 #2 HTTP: supervisor changes permanent and temporary mentors atomically while historical hashes survive',async t=>{
  const f=await authzFixture(t),giver=await f.account(),session=await f.signIn(giver);
  await f.putGrant('supervisor',giver.uid,'supervisor',f.orgScope(coreOrgA));
  await f.root.collection('msaCoreLegacySources').doc(coreOrgA).set({organizationId:coreOrgA,namespace:f.root.id,status:'active',scopes:[primary]});
  const path=base(coreOrgA)+'/assignments/mentors',col=name=>f.root.collection(name),today=jakartaToday(),date=days=>new Date(Date.parse(today+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  for(const id of ['mentor-lupi','mentor-chriz'])await col('mentors').doc(id).set({id,name:'Mentor fiktif '+id});
  for(const [id,day] of [['mentor-before',1],['mentor-future',3],['mentor-past',-2]])await col('serviceSessions').doc(id).set({id,schoolId:primary.schoolId,groupIds:[primary.groupId],date:date(day),legacy:false});
  await col('mentorAssignmentSnapshots').doc('frozen-mentor').set({id:'frozen-mentor',groupId:primary.groupId,serviceSessionId:'mentor-past',serviceDate:date(-2),mentorId:'mentor-lupi',mentorName:'Mentor fiktif',source:'legacy-snapshot',assignmentId:null,capturedAt:'2026-01-01'});
  const before=await col('defaultMentorAssignments').get(),past=await col('mentorAssignmentSnapshots').where('groupId','==',primary.groupId).get();
  const frozen=[...before.docs.filter(d=>d.data().effectiveFrom<today).map(d=>['defaultMentorAssignments',d.id]),...past.docs.filter(d=>d.data().serviceDate<today).map(d=>['mentorAssignmentSnapshots',d.id])];
  const digest=async()=>createHash('sha256').update(JSON.stringify(await Promise.all(frozen.map(async([name,id])=>(await col(name).doc(id).get()).data())))).digest('hex'),original=await digest();
  const response=await f.request(path,undefined,session.token);assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.canChange,true);assert.equal(body.groups.find(g=>g.id===primary.groupId)?.canChange,true);
  const permanent=path+'/'+primary.groupId+'/permanent',v=control({mentorId:'mentor-chriz',effectiveFrom:date(2)});
  assert.equal((await f.request(permanent,v,session.token)).status,200);assert.equal((await f.request(permanent,v,session.token)).status,200);
  assert.equal((await f.request(permanent,control({mentorId:'mentor-chriz',effectiveFrom:date(-1)}),session.token)).status,400);
  assert.equal((await f.request(path+'/outside/permanent',v,session.token)).status,403);
  const temporary=path+'/'+primary.groupId+'/sessions/mentor-future/temporary',override=control({mentorId:'mentor-lupi'});
  assert.equal((await f.request(temporary,override,session.token)).status,200);assert.equal((await f.request(temporary,override,session.token)).status,200);
  assert.equal((await f.request(path+'/'+primary.groupId+'/sessions/mentor-past/temporary',control({mentorId:'mentor-chriz'}),session.token)).status,400);
  assert.equal(await digest(),original);
  const model={};for(const name of ['mentors','defaultMentorAssignments','sessionMentorOverrides','mentorAssignmentSnapshots','serviceSessions'])model[name]=(await col(name).get()).docs.map(d=>d.data());
  const prior=body.groups.find(g=>g.id===primary.groupId).history.filter(h=>h.effectiveFrom<=date(1)&&(!h.disabledFrom||date(1)<h.disabledFrom)).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  assert.equal(effectiveMentor(model,primary.groupId,'mentor-before').mentorId,prior?.mentorId);
  assert.equal(effectiveMentor({...model,sessionMentorOverrides:[]},primary.groupId,'mentor-future').mentorId,'mentor-chriz');assert.equal(effectiveMentor(model,primary.groupId,'mentor-future').mentorId,'mentor-lupi');
  assert.equal(effectiveMentor(model,primary.groupId,'mentor-past').mentorId,'mentor-lupi');
  assert.equal((await col('mentorAssignmentEvents').where('type','==','temporary').get()).docs.filter(d=>d.data().next.serviceSessionId==='mentor-future').length,1);
  assert.equal((await f.root.collection('msaAssignments').where('type','==','mentor').get()).size,0);
});

test('Kelompok-program link HTTP: Admin maps a group to a program; the program supervisor then manages only that group, until the link ends',async t=>{
  const f=await authzFixture(t),admin=await f.account(),supervisor=await f.account(),adminSession=await f.signIn(admin),programSession=await f.signIn(supervisor);
  await f.putGrant('link-admin',admin.uid,'supervisor',f.orgScope(coreOrgA));
  await f.putGrant('link-program-supervisor',supervisor.uid,'supervisor',{type:'program',organizationId:coreOrgA,programId:'link-program'});
  await f.root.collection('msaCorePrograms').doc('link-program').set({id:'link-program',organizationId:coreOrgA,name:'Program tautan fiktif',status:'active',revision:1});
  await f.root.collection('msaCoreLegacySources').doc(coreOrgA).set({organizationId:coreOrgA,namespace:f.root.id,status:'active',scopes:[primary]});
  for(const id of ['mentor-lupi','mentor-chriz'])await f.root.collection('mentors').doc(id).set({id,name:'Mentor fiktif '+id});
  const today=jakartaToday(),date=days=>new Date(Date.parse(today+'T12:00:00Z')+days*86400000).toISOString().slice(0,10),path=base(coreOrgA)+'/assignments',group=path+'/mentors/'+primary.groupId+'/permanent',program=path+'/groups/'+primary.groupId+'/program';
  const asAdmin=(p,v)=>f.request(p,v,adminSession.token),asProgram=(p,v)=>f.request(p,v,programSession.token);
  assert.equal((await asProgram(path+'/mentors')).status,403);assert.equal((await asProgram(group,control({mentorId:'mentor-chriz',effectiveFrom:date(1)}))).status,403);
  const link=control({programId:'link-program',effectiveFrom:today});
  assert.equal((await asProgram(program,link)).status,403);
  assert.equal((await asAdmin(program,link)).status,200);assert.equal((await asAdmin(program,link)).status,200);assert.equal((await asAdmin(program,control({programId:null,effectiveFrom:today}))).status,409);
  const listed=await (await asProgram(path+'/mentors')).json(),mine=listed.groups.find(g=>g.id===primary.groupId);
  assert.equal(mine.programId,'link-program');assert.equal(mine.canChange,true);assert.equal(mine.programLinks,undefined);assert.equal(listed.canLink,false);
  assert.equal((await asProgram(group,control({mentorId:'mentor-chriz',effectiveFrom:date(1)}))).status,200);
  assert.equal((await asProgram(path+'/mentors/outside/permanent',control({mentorId:'mentor-chriz',effectiveFrom:date(2)}))).status,403);
  assert.equal((await asAdmin(program,control({programId:null,effectiveFrom:today,expectedRevision:1}))).status,200);
  assert.equal((await asProgram(path+'/mentors')).status,403);assert.equal((await asProgram(group,control({mentorId:'mentor-lupi',effectiveFrom:date(3)}))).status,403);
  assert.equal((await f.root.collection('msaGroupProgramLinks').get()).size,2);
});

test('more than 200 assignments in one organization: saving, lists, history and the holder of a long history keep working',async t=>{
  for(const key of ['ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1','ABC_MSA_STAGE9B2']){const prior=process.env[key];process.env[key]='1';t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});}
  const f=await authzFixture(t),lead=await f.account(),member=await f.account(),session=await f.signIn(lead),own=await f.signIn(member),org=base(coreOrgA),now=Date.now(),day=new Date(now+7*3600000+3*86400000).toISOString().slice(0,10);
  await f.root.collection('msaAccounts').doc(lead.uid).update({category:'supervisor'});for(const role of ['supervisor','org-manager'])await f.putGrant('lead-'+role,lead.uid,role,f.orgScope(coreOrgA));
  await f.putGrant('member',member.uid,'volunteer',f.orgScope(coreOrgA));
  const event=(id,startDate,status='published')=>[f.root.collection('msaServiceEvents').doc(id),{id,organizationId:coreOrgA,programId:null,name:'Pelayanan fiktif '+id,startDate,startTime:'09:00',timezone:'Asia/Jakarta',startAt:Date.parse(startDate+'T02:00:00Z'),venue:'Aula fiktif',picMembershipId:'fictional-pic',status,revision:1}];
  const {accountRevision,identityRevision}=await f.bind(member.uid),duty=(id,uid,eventId,validUntil)=>[f.root.collection('msaAssignments').doc(id),{id,uid,type:'event-team',resource:{type:'event',id:eventId,organizationId:coreOrgA},scope:{type:'resource',resourceType:'event',id:eventId,organizationId:coreOrgA},organizationId:coreOrgA,status:'active',revision:1,accountRevision,identityRevision,validFrom:0,validUntil,authority:'superadmin'}];
  const writer=f.db.batch(),add=([ref,row])=>writer.set(ref,row);
  for(let i=0;i<40;i++)add(event('depan-'+i,day));for(let i=0;i<150;i++)add(event('lama-'+i,'2024-01-02'));
  for(let i=0;i<220;i++)add(duty('riwayat-'+i,member.uid,'lama-'+i%150,Date.parse('2024-01-09T02:00:00Z')));for(let i=0;i<80;i++)add(duty('tim-'+i,'fictional-'+i,'depan-'+i%40,now+86400000));
  await writer.commit();
  const send=async(path,v,token=session.token)=>{const r=await f.request(path,v,token),body=await r.json();assert.equal(r.status,200,path+' '+JSON.stringify(body).slice(0,200));return body;};
  await send(org+'/assignments/baru',control({uid:member.uid,type:'event-team',resourceId:'depan-0'}));
  const team=await send(org+'/assignments?resourceType=event&resourceId=depan-0');assert.equal(team.assignments.length,3);assert.equal(team.assignments.find(a=>a.id==='baru').statusLabel,'Aktif');
  const {events}=await send(org+'/events');assert.equal(events.length,190);assert.deepEqual([events.find(e=>e.id==='depan-0').teamSize,events.find(e=>e.id==='depan-39').teamSize,events.find(e=>e.id==='lama-0').teamSize],[3,2,null]);
  assert.equal((await send(org+'/events/depan-0')).event.teamSize,3);
  // The holder: signs in, and sees only the duty that still runs.
  const portal=await f.portalLogin(member);assert.equal(portal.response.status,200);assert.deepEqual(portal.body.organizations.find(o=>o.id===coreOrgA).assignments.map(a=>a.label),['Tim Pelayanan fiktif depan-0']);
  assert.deepEqual((await send(org+'/events',undefined,own.token)).events.map(e=>e.id),['depan-0']);
  assert.deepEqual((await send('/api/stage9b2/dashboard',undefined,own.token)).assigned.map(e=>e.id),['depan-0']);assert.deepEqual((await send('/api/stage9b1/calendar?from='+day+'&to='+day,undefined,own.token)).events.map(e=>e.id),['depan-0']);
  await send(org+'/volunteers/'+member.uid,control({status:'active',interests:[],skills:[],preferredChannel:'none',consent:{contact:false,note:''}}));
  const past=(await send(org+'/volunteers/'+member.uid)).assignments;assert.equal(past.length,221);assert.ok(past.every(a=>a.name==='Pelayanan fiktif '+a.resource.id&&a.date===(a.id==='baru'?day:'2024-01-02')),'every duty names its service and its date');
});

test('more than 200 services in one organization: portal, service list, dashboard, partners and assignments stay open',async t=>{
  for(const key of ['ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1','ABC_MSA_STAGE9B2']){const prior=process.env[key];process.env[key]='1';t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});}
  const f=await authzFixture(t),user=await f.account(),session=await f.signIn(user),events=f.root.collection('msaServiceEvents'),pic=coreMembershipId(coreOrgA,f.uid);
  await f.root.collection('msaAccounts').doc(user.uid).update({category:'supervisor'});for(const role of ['supervisor','org-manager'])await f.putGrant('many-'+role,user.uid,role,f.orgScope(coreOrgA));
  const day=new Date(Date.now()+7*3600000+3*86400000).toISOString().slice(0,10),row=(id,patch)=>({id,organizationId:coreOrgA,programId:null,partnerId:'mitra-fiktif',name:'Riwayat fiktif '+id,startDate:'2024-01-02',startTime:'09:00',timezone:'Asia/Jakarta',startAt:Date.parse('2024-01-02T02:00:00Z'),venue:'Aula fiktif',picMembershipId:'',status:'draft',revision:1,createdAt:1,updatedAt:1,...patch});
  const writer=f.db.batch();for(let i=0;i<250;i++)writer.set(events.doc('riwayat-'+i),row('riwayat-'+i));
  for(let i=0;i<210;i++)writer.set(events.doc('terbit-'+i),row('terbit-'+i,{status:'published',startDate:day,startAt:Date.parse(day+'T02:00:00Z'),picMembershipId:i?'':pic}));
  await writer.commit();
  for(const account of [user,{username:'stage8.owner',password:f.password}])assert.equal((await f.portalLogin(account)).response.status,200,'the portal opens');
  const read=async(path,token=session.token)=>{const r=await f.request(path,undefined,token);assert.equal(r.status,200,path+' '+JSON.stringify(await r.clone().json()).slice(0,200));return r.json();};
  const all=(await read(base(coreOrgA)+'/events')).events;assert.equal(all.length,460);assert.equal(all[0].startDate,day,'the next services come before the history');assert.equal((await read(base(coreOrgA)+'/events?from='+day)).events.length,210);
  const board=await read('/api/stage9b2/dashboard',f.token);assert.deepEqual([board.upcoming.length,board.assigned.length,board.drafts.length],[210,1,250]);
  assert.equal((await read(base(coreOrgA)+'/assignments/catalog')).events.length,460);
  await f.root.collection('msaPartners').doc('mitra-fiktif').set({id:'mitra-fiktif',organizationId:coreOrgA,name:'Mitra Fiktif',kind:'church',area:'Kota Fiktif',status:'active',revision:1});
  assert.equal((await read(base(coreOrgA)+'/partners')).partners[0].serviceCount,460);assert.equal((await read(base(coreOrgA)+'/partners/mitra-fiktif')).history.length,460);
});

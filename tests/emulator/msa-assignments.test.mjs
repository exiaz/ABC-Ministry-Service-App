import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {primary} from './msa-stage8-fixture.mjs';

const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Penugasan fiktif untuk uji 2C',confirmed:true,...patch});
const base=org=>'/api/stage9a/organizations/'+org;

test('2C HTTP: supervisor delegates PIC/team within expiry; recheck, isolation, revisions, idempotency and server preview',async t=>{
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
  await f.setStatus('msaRoleGrants','giver','revoked');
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
});

test('ADR §8 #2 HTTP: supervisor reads effective mentor source; unsafe replacement fails closed without a second model',async t=>{
  const f=await authzFixture(t),giver=await f.account(),session=await f.signIn(giver);
  await f.putGrant('supervisor',giver.uid,'supervisor',f.orgScope(coreOrgA));
  await f.root.collection('msaCoreLegacySources').doc(coreOrgA).set({organizationId:coreOrgA,namespace:f.root.id,status:'active',scopes:[primary]});
  const path=base(coreOrgA)+'/assignments/mentors',before=await f.root.collection('defaultMentorAssignments').get();
  const response=await f.request(path,undefined,session.token);assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.canChange,false);assert.ok(body.groups.some(g=>g.id===primary.groupId));
  assert.equal((await f.request(path,control({mentorId:'fictional-mentor'}),session.token)).status,503);
  const after=await f.root.collection('defaultMentorAssignments').get();assert.deepEqual(after.docs.map(d=>d.data()),before.docs.map(d=>d.data()));
  assert.equal((await f.root.collection('msaAssignments').where('type','==','mentor').get()).size,0);
});

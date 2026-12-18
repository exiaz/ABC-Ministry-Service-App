import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {OFFICE_POLICY} from '../../backend/msa-office-attendance.mjs';
import {primary} from './msa-stage8-fixture.mjs';

// R2: the home summary only reports what the account may act on. Fictional data and coordinates only.
const flag='ABC_MSA_OFFICE_ATTENDANCE';
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji ringkasan beranda fiktif'});
const office={latitude:-6.2,longitude:106.8166},suspect={latitude:-6.2005,longitude:106.8166,accuracyM:0.5};

test('R2: home summary tasks and actions follow the account permissions per organization',async t=>{
  const prior=process.env[flag];
  t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});
  process.env[flag]='1';
  const f=await authzFixture(t);
  const people={};
  for(const [name,role] of [['manager','org-manager'],['staffA','staff'],['supervisor','supervisor'],['outsider']]){
    const account=await f.account();
    if(role)await f.putGrant(name,account.uid,role,f.orgScope(coreOrgA));
    people[name]={uid:account.uid,token:(await f.signIn(account)).token};
  }
  const call=async(path,{who,value,status=200})=>{
    const response=await f.request(path,value,people[who].token),body=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(body));return body;
  };
  const home=(who,{org=coreOrgA,status}={})=>call('/api/stage9a/organizations/'+org+'/home',{who,status});

  await call('/api/stage9a/organizations/'+coreOrgA+'/office-sites',{who:'supervisor',value:{...meta(0),name:'Kantor Fiktif',...office,radiusM:150,status:'active'}});
  const empty=await home('supervisor');
  assert.deepEqual(empty.tasks,[],'nothing to review yet');
  // A check-in with a suspected mock location is recorded for review (18 Dec 2026: outside readings are rejected).
  const record=await call('/api/stage9a/organizations/'+coreOrgA+'/office-attendance',{who:'staffA',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...suspect}});
  assert.equal(record.status,'review');

  const supervisor=await home('supervisor');
  assert.equal(supervisor.organizationId,coreOrgA);
  assert.deepEqual(supervisor.tasks.find(t=>t.kind==='office-review'),{kind:'office-review',count:1,more:false,href:'/msa-office.html#tinjau'});
  const staff=await home('staffA');
  assert.equal(staff.tasks.some(t=>t.kind==='office-review'),false,'staff cannot review, not even their own record');
  assert.ok(staff.actions.some(a=>a.kind==='office-checkin'),'staff may check in');
  for(const body of [supervisor,staff])assert.equal(JSON.stringify(body).includes(people.staffA.uid),false,'no account ids in the summary');

  await home('outsider',{status:403});
  await home('supervisor',{org:coreOrgB,status:403});
  await call('/api/stage9a/organizations/'+coreOrgA+'/home?x=1',{who:'supervisor',status:400});
});

test('home summary: groups without a fixed Mentor today come from the mentors API for assignments:manage only',async t=>{
  const f=await authzFixture(t),people={};
  for(const [name,role] of [['supervisor','supervisor'],['staff','staff']]){
    const account=await f.account();await f.putGrant(name,account.uid,role,f.orgScope(coreOrgA));people[name]=(await f.signIn(account)).token;
  }
  await f.root.collection('msaCoreLegacySources').doc(coreOrgA).set({organizationId:coreOrgA,namespace:f.root.id,status:'active',scopes:[primary]});
  // Fictional test namespace: remove the group's fixed Mentor rows so the group has none today.
  const rows=await f.root.collection('defaultMentorAssignments').where('groupId','==',primary.groupId).get();
  await Promise.all(rows.docs.map(d=>d.ref.delete()));
  const get=async(path,token)=>{const response=await f.request(path,undefined,token),body=await response.json();assert.equal(response.status,200,path+' '+JSON.stringify(body));return body;};
  const listed=await get('/api/stage9a/organizations/'+coreOrgA+'/assignments/mentors',people.supervisor);
  const expected=listed.groups.filter(g=>g.canChange&&!g.mentor?.mentorId).length;
  assert.ok(expected>=1,'fixture group has no fixed Mentor');
  const supervisor=await get('/api/stage9a/organizations/'+coreOrgA+'/home',people.supervisor);
  assert.deepEqual(supervisor.tasks.find(t=>t.kind==='group-no-mentor'),{kind:'group-no-mentor',count:expected,more:false,href:'/msa-assignments.html#mentor'});
  const staff=await get('/api/stage9a/organizations/'+coreOrgA+'/home',people.staff);
  assert.equal(staff.tasks.some(t=>t.kind==='group-no-mentor'),false,'staff cannot manage Mentors');
});

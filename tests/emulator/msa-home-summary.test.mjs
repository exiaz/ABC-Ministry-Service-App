import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {OFFICE_POLICY} from '../../backend/msa-office-attendance.mjs';

// R2: the home summary only reports what the account may act on. Fictional data and coordinates only.
const flag='ABC_MSA_OFFICE_ATTENDANCE';
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji ringkasan beranda fiktif'});
const office={latitude:-6.2,longitude:106.8166},outside={latitude:-6.21,longitude:106.8166,accuracyM:250};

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

  await call('/api/stage9a/organizations/'+coreOrgA+'/office-sites',{who:'manager',value:{...meta(0),name:'Kantor Fiktif',...office,radiusM:150,status:'active'}});
  const empty=await home('supervisor');
  assert.deepEqual(empty.tasks,[],'nothing to review yet');
  // An outside check-in is recorded for review.
  const record=await call('/api/stage9a/organizations/'+coreOrgA+'/office-attendance',{who:'staffA',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...outside}});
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

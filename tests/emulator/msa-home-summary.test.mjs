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
  assert.equal(staff.today?.office?.state,'checked_in','staff sees own today office check-in status');
  for(const body of [supervisor,staff])assert.equal(JSON.stringify(body).includes(people.staffA.uid),false,'no account ids in the summary');

  await home('outsider',{status:403});
  await home('supervisor',{org:coreOrgB,status:403});
  await call('/api/stage9a/organizations/'+coreOrgA+'/home?x=1',{who:'supervisor',status:400});
});

test('4E: pure location custodian and leader each get responsibility-scoped home summary without leaks',async t=>{
  const flags=['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_CUSTODIAN','ABC_MSA_INVENTORY_UNITS','ABC_MSA_ORG_REPORTS','ABC_MSA_FINANCE_RECEIPTS'];
  const prior=Object.fromEntries(flags.map(k=>[k,process.env[k]]));
  t.after(()=>{for(const [k,v] of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
  for(const k of flags)process.env[k]='1';
  const f=await authzFixture(t);
  const people={};
  for(const [name,role] of [['manager','org-manager'],['custodian',null],['leader','leader']]){
    const account=await f.account();
    if(role)await f.putGrant(name,account.uid,role,f.orgScope(coreOrgA));
    people[name]={uid:account.uid,name:account.fullName,token:(await f.signIn(account)).token};
  }
  const call=async(path,{who,value,status=200})=>{
    const response=await f.request(path,value,people[who].token),body=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(body));return body;
  };
  const locA=await call('/api/stage9a/organizations/'+coreOrgA+'/inventory-locations',{who:'manager',value:{...meta(0),name:'Gudang Utama',type:'building',parentId:null,status:'active'}});
  const locB=await call('/api/stage9a/organizations/'+coreOrgA+'/inventory-locations',{who:'manager',value:{...meta(0),name:'Gudang Tujuan',type:'building',parentId:null,status:'active'}});
  const item=await call('/api/stage9a/organizations/'+coreOrgA+'/inventory-items',{who:'manager',value:{...meta(0),name:'Proyektor Uji',category:'Multimedia',type:'durable',tracking:'individual',acquisitionSource:'purchased',unit:'unit',status:'active'}});
  const unit=await call('/api/stage9a/organizations/'+coreOrgA+'/inventory-units',{who:'manager',value:{...meta(0),itemId:item.id,locationId:locA.id,tag:'PRJ-4E1',condition:'good'}});
  await call('/api/stage9a/organizations/'+coreOrgA+'/inventory-units/'+unit.id,{who:'manager',value:{...meta(unit.revision),action:'dispatch',locationId:locB.id}});
  // Pure custodian assignment on locB only (no org-level role grant).
  const {accountRevision,identityRevision}=await f.bind(people.custodian.uid);
  const custRef=f.root.collection('msaAssignments').doc('test-cust-4e');
  await custRef.set({id:'test-cust-4e',uid:people.custodian.uid,type:'inventory-custodian',status:'active',revision:1,accountRevision,identityRevision,
    validFrom:Date.now()-60000,validUntil:Date.now()+86400000,resource:{type:'location',id:locB.id,organizationId:coreOrgA},scope:{type:'resource',resourceType:'location',id:locB.id,organizationId:coreOrgA},authority:'superadmin',grantorUid:f.uid});
  const custHome=await call('/api/stage9a/organizations/'+coreOrgA+'/home',{who:'custodian'});
  assert.deepEqual(custHome.custody,{locations:1});
  assert.ok(custHome.actions.some(a=>a.kind==='stock-record'),'custodian gets quick stock action');
  assert.deepEqual(custHome.tasks.find(x=>x.kind==='unit-incoming'),{kind:'unit-incoming',count:1,more:false,href:'/msa-inventory.html#stok'});
  // Revoking the custodian assignment closes /home back to 403.
  await custRef.update({status:'revoked'});
  await call('/api/stage9a/organizations/'+coreOrgA+'/home',{who:'custodian',status:403});

  // Leader receives monthly summary counts with zero person names or uids.
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());
  await call('/api/stage9a/organizations/'+coreOrgA+'/finance-receipts',{who:'manager',value:{...meta(0),vendor:'Toko Rahasia Fiktif',purchaseDate:today,category:'Konsumsi',proof:'kept',notes:'',lines:[{description:'Kertas',quantity:1,unitPrice:25000}]}});
  const leaderHome=await call('/api/stage9a/organizations/'+coreOrgA+'/home',{who:'leader'});
  assert.equal(leaderHome.leader?.month,today.slice(0,7));
  assert.ok(leaderHome.leader?.sections?.includes('receipts'));
  assert.equal(leaderHome.leader?.receipts?.waiting,1);
  const raw=JSON.stringify(leaderHome);
  assert.equal(raw.includes('Toko Rahasia Fiktif'),false,'no vendor name in leader summary');
  assert.equal(raw.includes(people.manager.uid),false,'no uid in leader summary');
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

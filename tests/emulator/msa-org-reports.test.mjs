import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// 5A-1: organization activity report over HTTP. Fictional data only; amounts are whole rupiah.
const flags=['ABC_MSA_ORG_REPORTS','ABC_MSA_FINANCE_RECEIPTS','ABC_MSA_FINANCE_CASH'];
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji laporan fiktif'});
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()),month=today.slice(0,7);
const base=(org,resource)=>'/api/stage9a/organizations/'+org+'/'+resource;
// D2 (16 Dec): accounts with volunteers:read now also get the volunteers section; it is tested on its own below,
// so the older section checks compare the other sections only (old: exact list → new: list without 'volunteers').
const others=sections=>sections.filter(name=>name!=='volunteers');
const nota=price=>({vendor:'Toko Fiktif',purchaseDate:today,category:'Konsumsi',proof:'kept',notes:'',lines:[{description:'Snack fiktif',quantity:10,unitPrice:price}]});

test('5A-1: monthly report sections follow permissions, count approved money only and leave out switched-off modules',async t=>{
  for(const key of flags){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const tokens={},accounts={};
  const cashOnly=await f.role('report-cash-reader','Pembaca Kas Fiktif',['finance:cash:read']);
  for(const [name,role,org] of [['buyer','org-manager',coreOrgA],['finance','org-manager',coreOrgA],['cash',cashOnly,coreOrgA],['supervisor','supervisor',coreOrgA],['leader','leader',coreOrgA],['outsider','org-manager',coreOrgB],['nobody']]){
    const account=await f.account();accounts[name]=account;
    if(role)await f.putGrant(name,account.uid,role,f.orgScope(org));
    tokens[name]=(await f.signIn(account)).token;
  }
  async function request(path,{value,as='finance',status=200}={}){
    const response=await f.request(path,value,tokens[as]),body=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(body));return body;
  }
  const report=(query,options)=>request(base(coreOrgA,'reports')+query,options);
  // A supervisor role alone is refused by the events module (no core membership yet): the section is left out, not a failure.
  assert.deepEqual(others((await report('?month='+month,{as:'supervisor'})).report.sections),[]);
  // events:read needs organization:read through a core membership, as in the 2H-c recap test.
  await f.root.collection('msaAccounts').doc(accounts.supervisor.uid).update({category:'staff'});
  assert.equal((await f.grant(accounts.supervisor,coreOrgA,'viewer')).status,200);
  tokens.supervisor=(await f.signIn(accounts.supervisor)).token;
  // Services: two this month (one without a child count), one last year.
  const event=(id,patch)=>f.root.collection('msaServiceEvents').doc(id).set({id,organizationId:coreOrgA,name:'Pelayanan Fiktif '+id,startDate:today,startAt:Date.now(),status:'published',revision:1,...patch});
  await event('test-ev-1',{childrenServed:12,adultsServed:3,contentType:'kristen'});
  await event('test-ev-2',{childrenServed:null,adultsServed:2});
  await event('test-ev-old',{startDate:'2025-01-05',startAt:Date.parse('2025-01-05T02:00:00Z'),childrenServed:50});
  // Receipts: one approved, one still waiting.
  const approved=await request(base(coreOrgA,'finance-receipts'),{value:{...nota(5000),...meta(0)},as:'buyer'});
  await request(base(coreOrgA,'finance-receipts')+'/'+approved.id,{value:{...meta(1),action:'forward'}});
  await request(base(coreOrgA,'finance-receipts')+'/'+approved.id,{value:{...meta(2),action:'approve'}});
  await request(base(coreOrgA,'finance-receipts'),{value:{...nota(1000),...meta(0)},as:'buyer'});
  // Petty cash: opening balance counts as money in this month.
  await request(base(coreOrgA,'finance-cash'),{value:{...meta(0),name:'Kas Kecil Fiktif',openingBalance:200000}});

  await report('',{status:400});
  await report('?month=2026-13',{status:400});
  await report('?month='+month+'&extra=1',{status:400});
  await report('?month='+month,{as:'nobody',status:403});
  await report('?month='+month,{as:'outsider',status:403});
  // The organization manager role has no events:read, so its report has finance sections only; the supervisor reads services.
  const full=(await report('?month='+month)).report;
  assert.deepEqual(others(full.sections),['receipts','cash']);
  const services=(await report('?month='+month,{as:'supervisor'})).report;
  assert.deepEqual(others(services.sections),['services']);
  assert.deepEqual([services.services.count,services.services.children,services.services.adults],[2,{total:12,recorded:1,blank:1},{total:5,recorded:2,blank:0}]);
  // Paket 4: per content type only behind ABC_MSA_EVENT_CONTENT_TYPE; a service without one counts as unrecorded.
  assert.equal(services.services.byContentType,undefined);
  process.env.ABC_MSA_EVENT_CONTENT_TYPE='1';
  try{assert.deepEqual((await report('?month='+month,{as:'supervisor'})).report.services.byContentType,{unrecorded:1,kristen:1});}
  finally{delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;}
  assert.deepEqual(full.receipts,{approved:1,approvedTotal:50000,waiting:1,rejected:0});
  assert.deepEqual([full.cash.funds,full.cash.in,full.cash.out],[1,200000,0]);
  const narrow=(await report('?month='+month,{as:'cash'})).report;
  assert.deepEqual([narrow.sections,narrow.services,narrow.receipts],[['cash'],undefined,undefined]);
  // D4: the leader role reads every section as counts through reports:organization:read, but never the module rows.
  const lead=(await report('?month='+month,{as:'leader'})).report;
  assert.deepEqual(lead.sections,['services','receipts','cash','volunteers']);
  assert.deepEqual([lead.services,lead.receipts,lead.cash],[services.services,full.receipts,full.cash]);
  assert.doesNotMatch(JSON.stringify(lead),/Toko Fiktif|Snack fiktif|Pelayanan Fiktif|Kas Kecil Fiktif|test-ev-/,'no rows leave the leader report');
  for(const path of [base(coreOrgA,'finance-receipts'),base(coreOrgA,'finance-cash'),base(coreOrgA,'recap')+'?year='+month.slice(0,4),base(coreOrgA,'volunteers')])
    await request(path,{as:'leader',status:403});
  await request(base(coreOrgB,'reports')+'?month='+month,{as:'leader',status:403});
  const other=(await report('?month=2020-01')).report;
  assert.deepEqual([other.receipts.approvedTotal,other.cash.in],[0,0]);
  assert.equal((await report('?month=2020-01',{as:'supervisor'})).report.services.count,0);
  process.env.ABC_MSA_FINANCE_CASH='0';
  assert.deepEqual(others((await report('?month='+month)).report.sections),['receipts'],'a switched-off module is left out');
  process.env.ABC_MSA_FINANCE_CASH='1';
  process.env.ABC_MSA_ORG_REPORTS='0';
  await report('?month='+month,{status:503});
});

test('5A-1b: inventory section totals movements per unit for the month, org-level readers only',async t=>{
  for(const key of ['ABC_MSA_ORG_REPORTS','ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_REPORTS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),manager=await f.account();
  await f.putGrant('inv-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const token=(await f.signIn(manager)).token;
  async function request(path,value,status=200){
    const response=await f.request(path,value,token),body=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(body));return body;
  }
  const inv=resource=>base(coreOrgA,'inventory-'+resource);
  const hall=(await request(inv('locations'),{...meta(0),name:'Gudang Fiktif',type:'building',parentId:null,status:'active'})).id;
  const item=fields=>request(inv('items'),{...meta(0),category:'Konsumsi',type:'consumable',tracking:'quantity',acquisitionSource:'purchased',status:'active',...fields});
  const milk=(await item({name:'Susu Fiktif',unit:'dus'})).id,rice=(await item({name:'Beras Fiktif',unit:'kg'})).id;
  const move=(itemId,expectedRevision,value)=>request(inv('stock'),{...meta(expectedRevision),itemId,locationId:hall,...value});
  await move(milk,0,{direction:'in',quantity:10,acquisitionSource:'donated'});
  await move(milk,1,{direction:'out',quantity:4});
  await move(rice,0,{direction:'in',quantity:25,acquisitionSource:'purchased'});
  const {report}=await request(base(coreOrgA,'reports')+'?month='+month);
  assert.deepEqual(others(report.sections),['inventory']);
  assert.deepEqual([report.inventory.pairs,report.inventory.movements],[2,3]);
  const byUnit=Object.fromEntries(report.inventory.byUnit.map(u=>[u.unit,u]));
  assert.deepEqual([byUnit.dus.received.donated,byUnit.dus.issued.other,byUnit.kg.received.purchased],[10,4,25],'kg and dus are never added together');
  assert.equal((await request(base(coreOrgA,'reports')+'?month=2020-01')).report.inventory.movements,0);
  // The direct stock filter is org-level and validated like the per-pair report.
  await request(inv('stock')+'?month=2026-13',undefined,400);
  // D4: a leader gets the same inventory totals through reports:organization:read, but the stock list itself stays closed.
  const leader=await f.account();
  await f.putGrant('inv-leader',leader.uid,'leader',f.orgScope(coreOrgA));
  const leaderToken=(await f.signIn(leader)).token;
  const asLeader=async(path,status)=>{const response=await f.request(path,undefined,leaderToken);assert.equal(response.status,status,path);return response.json();};
  assert.deepEqual((await asLeader(base(coreOrgA,'reports')+'?month='+month,200)).report.inventory,report.inventory);
  await asLeader(inv('stock')+'?month='+month,403);
  // P5 (a): a donated receipt may carry a donor category (never a name), only behind ABC_MSA_INVENTORY_DONORS.
  await request(inv('stock'),{...meta(2),itemId:milk,locationId:hall,direction:'in',quantity:3,acquisitionSource:'donated',donorCategory:'church'},400);
  const priorDonors=process.env.ABC_MSA_INVENTORY_DONORS;process.env.ABC_MSA_INVENTORY_DONORS='1';
  t.after(()=>{if(priorDonors===undefined)delete process.env.ABC_MSA_INVENTORY_DONORS;else process.env.ABC_MSA_INVENTORY_DONORS=priorDonors;});
  for(const bad of [{acquisitionSource:'purchased',donorCategory:'church'},{acquisitionSource:'donated',donorCategory:'Bapak Fiktif'}])
    await request(inv('stock'),{...meta(2),itemId:milk,locationId:hall,direction:'in',quantity:1,...bad},400);
  await move(milk,2,{direction:'in',quantity:3,acquisitionSource:'donated',donorCategory:'church'});
  const ledgerView=await request(inv('stock')+'?itemId='+milk+'&locationId='+hall);
  assert.equal(ledgerView.donorCategories,true);
  assert.equal(ledgerView.movements.find(m=>m.revision===3).donorCategory,'church');
  const dus=(await request(base(coreOrgA,'reports')+'?month='+month)).report.inventory.byUnit.find(u=>u.unit==='dus');
  assert.deepEqual([dus.received.donated,dus.donors],[13,{unrecorded:10,church:3}]);
  process.env.ABC_MSA_INVENTORY_REPORTS='0';
  assert.deepEqual(others((await request(base(coreOrgA,'reports')+'?month='+month)).report.sections),[],'the inventory report flag off leaves the section out');
});

test('5A D2/D3: volunteer and office sections hold counts only, never names, uids or coordinates',async t=>{
  for(const key of ['ABC_MSA_ORG_REPORTS','ABC_MSA_OFFICE_ATTENDANCE']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const {OFFICE_POLICY}=await import('../../backend/msa-office-attendance.mjs');
  const f=await authzFixture(t),manager=await f.account(),worker=await f.account();
  await f.putGrant('rp-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('rp-worker',worker.uid,'staff',f.orgScope(coreOrgA));
  const tokens={manager:(await f.signIn(manager)).token,worker:(await f.signIn(worker)).token};
  async function request(path,{value,as='manager',status=200}={}){
    const response=await f.request(path,value,tokens[as]),body=await response.json();
    assert.equal(response.status,status,path+' '+JSON.stringify(body));return body;
  }
  // Office: a site, then one check-in with a suspected mock location (review) by the staff account. Fictional coordinates only.
  // 18 Dec 2026: org-manager no longer manages office points, and outside readings are rejected (old: manager API call, outside point).
  await f.root.collection('msaCoreOrganizations').doc(coreOrgA).collection('officeSites').doc('test-site').set({id:'test-site',organizationId:coreOrgA,name:'Kantor Fiktif',lat:-6.2,lng:106.8166,radiusM:150,status:'active',revision:1});
  const secretPoint={latitude:-6.2007,longitude:106.81673,accuracyM:0.5};
  await request(base(coreOrgA,'office-attendance'),{value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...secretPoint},as:'worker'});
  // Volunteers: two team assignments for one event this month, one for an event last year, one revoked.
  const events=f.root.collection('msaServiceEvents');
  await events.doc('test-ev-now').set({id:'test-ev-now',organizationId:coreOrgA,name:'Pelayanan Fiktif',startDate:today,startAt:Date.now(),status:'published',revision:1});
  await events.doc('test-ev-old').set({id:'test-ev-old',organizationId:coreOrgA,name:'Pelayanan Lama Fiktif',startDate:'2025-02-02',startAt:Date.parse('2025-02-02T02:00:00Z'),status:'published',revision:1});
  const assign=(id,uid,eventId,status='active')=>f.root.collection('msaAssignments').doc(id).set({id,uid,type:'event-team',status,resource:{type:'event',id:eventId,organizationId:coreOrgA},revision:1});
  await assign('test-as-1','test-vol-a','test-ev-now');
  await assign('test-as-2','test-vol-b','test-ev-now');
  await assign('test-as-3','test-vol-a','test-ev-old');
  await assign('test-as-4','test-vol-c','test-ev-now','revoked');
  const {report}=await request(base(coreOrgA,'reports')+'?month='+month);
  assert.ok(report.sections.includes('volunteers')&&report.sections.includes('office'),JSON.stringify(report.sections));
  assert.deepEqual(report.volunteers,{distinct:2,slots:2,events:1});
  assert.deepEqual([report.office.daysWithCheckIn,report.office.checkIns,report.office.review.review],[1,1,1]);
  const text=JSON.stringify(report);
  for(const secret of [worker.uid,'test-vol-a','106.8167','-6.2007'])assert.ok(!text.includes(secret),'report leaks '+secret);
  // Staff without office:attendance:review get no office section.
  const staffView=(await request(base(coreOrgA,'reports')+'?month='+month,{as:'worker'})).report;
  assert.equal(staffView.sections.includes('office'),false);
});

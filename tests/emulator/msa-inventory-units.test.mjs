import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// Fictional data only. 3J-1 per-unit asset registry (SPEC-3J, K60-K64).
// The server refuses a return date in the past (26 Dec 2026; old: the fixed date 2027-01-10).
const nextWeek=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
const flags=['ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_UNITS','ABC_MSA_INVENTORY_CUSTODIAN'];
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji unit aset fiktif'});
const base=(resource,org=coreOrgA)=>'/api/stage9a/organizations/'+org+'/inventory-'+resource;
const place=(name,parentId=null,type='building')=>({name,type,parentId,status:'active'});
const projector={name:'Proyektor Fiktif',category:'Multimedia',type:'durable',unit:'buah',tracking:'individual',acquisitionSource:'donated',status:'active'};

test('3J-1: register, unique tags, move, condition, retire, archive guard, custodian scope and flag gate',async t=>{
  for(const key of flags){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const manager=await f.account(),keeper=await f.account();
  await f.putGrant('manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const admin=(await f.signIn(manager)).token,custodian=(await f.signIn(keeper)).token;
  async function request({resource='units',path='',value,token=admin,status=200,org}={}){
    const response=await f.request(base(resource,org)+path,value,token),body=await response.json();
    assert.equal(response.status,status,resource+path+' '+JSON.stringify(body));
    return body;
  }
  const hall=(await request({resource:'locations',value:{...place('Aula Fiktif'),...meta(0)}})).id;
  const store=(await request({resource:'locations',value:{...place('Gudang Fiktif'),...meta(0)}})).id;
  const itemId=(await request({resource:'items',value:{...projector,...meta(0)}})).id;
  const plainId=(await request({resource:'items',value:{...projector,name:'Kabel Fiktif',tracking:'quantity',...meta(0)}})).id;
  const register=(value,status)=>request({value:{...meta(0),itemId,locationId:hall,condition:'good',...value},status});

  const first=await register({tag:'PRJ-001',serial:'SN-FIKTIF-1'});
  assert.deepEqual([first.revision,first.status,first.condition,first.locationId],[1,'active','good',hall]);
  const replay={...meta(0),itemId,locationId:hall,condition:'good',tag:'PRJ-002'};
  const second=await request({value:replay});
  assert.deepEqual(await request({value:replay}),second,'same requestId gives the same result');
  await register({tag:'prj-001'},409);
  await register({tag:'PRJ 003'},400);
  await register({tag:'PRJ-003',condition:'broken'},400);
  await register({tag:'PRJ-003',itemId:plainId},409);
  await register({tag:'PRJ-003',locationId:'test-missing-location'},404);
  await f.request(base('stock'),{...meta(0),itemId,locationId:hall,direction:'in',quantity:1,acquisitionSource:'donated'},admin).then(r=>assert.equal(r.status,409,'quantity ledger rejects individual items'));
  // Paket 3: a unit may name the fund that bought it, only behind ABC_MSA_INVENTORY_FUNDING.
  // Its own item and room keep the per-item and per-location listings below unchanged.
  const grant={source:'hibah',grantName:'Hibah Peralatan Fiktif',grantYear:2025};
  const grantItem=(await request({resource:'items',value:{...projector,name:'Laptop Fiktif',acquisitionSource:'purchased',...meta(0)}})).id;
  const grantRoom=(await request({resource:'locations',value:{...place('Ruang Hibah Fiktif'),...meta(0)}})).id;
  const fund=(funding,status)=>register({tag:'LAP-001',itemId:grantItem,locationId:grantRoom,funding},status);
  await fund(grant,400);
  const priorFunding=process.env.ABC_MSA_INVENTORY_FUNDING;process.env.ABC_MSA_INVENTORY_FUNDING='1';
  t.after(()=>{if(priorFunding===undefined)delete process.env.ABC_MSA_INVENTORY_FUNDING;else process.env.ABC_MSA_INVENTORY_FUNDING=priorFunding;});
  for(const funding of [{source:'hibah',grantName:'Hibah Fiktif'},{...grant,grantName:' Hibah Fiktif'},{source:'donasi',grantYear:2025},null])await fund(funding,400);
  const funded=await fund(grant);
  assert.deepEqual((await request({path:'?unitId='+funded.id})).unit.funding,grant);
  assert.deepEqual((await request({path:'?locationId='+grantRoom})).units[0].funding,grant);
  process.env.ABC_MSA_INVENTORY_FUNDING='0';

  const path='/'+first.id;
  const moved=await request({path,value:{...meta(1),action:'move',locationId:store}});
  assert.deepEqual([moved.revision,moved.locationId],[2,store]);
  await request({path,value:{...meta(1),action:'move',locationId:hall},status:409});
  await request({path,value:{...meta(2),action:'move',locationId:store},status:409});
  await request({path,value:{...meta(2),action:'condition',condition:'maintenance'}});
  const detail=await request({path:'?unitId='+first.id});
  assert.deepEqual([detail.unit.tag,detail.unit.serial,detail.unit.condition,detail.unit.locationId],['PRJ-001','SN-FIKTIF-1','maintenance',store]);
  assert.deepEqual(detail.history.map(row=>[row.revision,row.action]),[[3,'condition'],[2,'move'],[1,'register']]);
  assert.deepEqual([detail.history[1].fromLocationId,detail.history[1].locationId,detail.history[0].fromCondition],[hall,store,'good']);
  assert.deepEqual((await request({path:'?itemId='+itemId})).units.map(row=>row.tag).sort(),['PRJ-001','PRJ-002']);
  assert.deepEqual((await request({path:'?locationId='+store})).units.map(row=>row.tag),['PRJ-001']);
  await request({path:'?itemId='+itemId+'&locationId='+store,status:400});
  await request({path:'?unitId='+first.id,org:coreOrgB,status:403});

  // K64: an active unit keeps its location and item from being archived; retiring releases them.
  const archive=(resource,id,revision,status)=>request({resource,path:'/'+id,value:{...(resource==='locations'?place('Gudang Fiktif'):projector),status:'archived',...meta(revision)},status});
  await archive('locations',store,1,409);
  await request({path,value:{...meta(3),action:'retire'}});
  await request({path,value:{...meta(4),action:'condition',condition:'good'},status:409});
  await archive('locations',store,1);
  await archive('items',itemId,1,409);  // PRJ-002 is still active in the hall.
  await register({tag:'PRJ-001'},409);

  // K63: a custodian of the hall registers there but cannot move a unit out of its location.
  const {accountRevision,identityRevision}=await f.bind(keeper.uid);
  await f.root.collection('msaAssignments').doc('custody-hall').set({id:'custody-hall',uid:keeper.uid,type:'inventory-custodian',
    resource:{type:'location',id:hall,organizationId:coreOrgA},scope:{type:'resource',resourceType:'location',id:hall,organizationId:coreOrgA},
    status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+86400000,authority:'superadmin',grantorUid:f.uid});
  const office=(await request({resource:'locations',value:{...place('Kantor Fiktif'),...meta(0)}})).id;
  const laptopId=(await request({resource:'items',value:{...projector,name:'Laptop Fiktif',...meta(0)}})).id;
  const laptop=await request({value:{...meta(0),itemId:laptopId,locationId:hall,condition:'good',tag:'LTP-001'},token:custodian});
  await request({path:'/'+laptop.id,value:{...meta(1),action:'move',locationId:office},token:custodian,status:403});
  await request({value:{...meta(0),itemId:laptopId,locationId:office,condition:'good',tag:'LTP-002'},token:custodian,status:403});
  assert.equal((await request({path:'?locationId='+hall,token:custodian})).units.length,2);

  delete process.env.ABC_MSA_INVENTORY_UNITS;
  await request({path:'?locationId='+hall,status:503});
});

test('3J-2: per-unit loan checkout and inspected return update each unit without stock movements',async t=>{
  for(const key of [...flags,'ABC_MSA_INVENTORY_LOANS']){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const borrowerAccount=await f.account(),staffAccount=await f.account();
  await f.putGrant('borrower',borrowerAccount.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('staff',staffAccount.uid,'org-manager',f.orgScope(coreOrgA));
  const borrower=(await f.signIn(borrowerAccount)).token,staff=(await f.signIn(staffAccount)).token;
  async function request({resource='units',path='',value,token=staff,status=200}={}){
    const response=await f.request(base(resource)+path,value,token),body=await response.json();
    assert.equal(response.status,status,resource+path+' '+JSON.stringify(body));
    return body;
  }
  const hall=(await request({resource:'locations',value:{...place('Aula Fiktif'),...meta(0)}})).id;
  const itemId=(await request({resource:'items',value:{...projector,...meta(0)}})).id;
  const unit=async tag=>(await request({value:{...meta(0),itemId,locationId:hall,condition:'good',tag}})).id;
  const [a,b,c]=[await unit('PRJ-A'),await unit('PRJ-B'),await unit('PRJ-C')];
  const ask=(value,status)=>request({resource:'loans',value:{...meta(0),itemId,locationId:hall,dueOn:nextWeek,...value},token:borrower,status});
  await ask({quantity:2,unitIds:[a]},400);
  await ask({quantity:2,unitIds:[a,a]},400);
  await ask({quantity:1},409);
  await ask({quantity:1,unitIds:['unit-fiktif-tidak-ada']},404);
  const loan=await ask({quantity:2,unitIds:[b,a]});
  const step=(revision,value,token=staff,status)=>request({resource:'loans',path:'/'+loan.id,value:{...meta(revision),...value},token,status});
  await step(1,{action:'approve'});
  // Another unit is damaged before release; a damaged unit cannot go out, so the loan uses good units only.
  await request({path:'/'+c,value:{...meta(1),action:'condition',condition:'damaged'}});
  await step(2,{action:'checkout'});
  const unitOf=id=>request({path:'?unitId='+id});
  assert.equal((await unitOf(a)).unit.loanId,loan.id);
  await request({path:'/'+a,value:{...meta(2),action:'move',locationId:hall},status:409});
  await request({path:'/'+a,value:{...meta(2),action:'retire'},status:409});
  const stock=await f.request(base('stock')+'?itemId='+itemId+'&locationId='+hall,undefined,staff);
  assert.equal(stock.status,409,'individual items stay out of the quantity ledger');
  await step(3,{action:'return',good:1,damaged:0,lost:0},staff,400);
  await step(3,{action:'return',good:1,damaged:0,lost:0,unitResults:{[a]:'damaged'}},staff,400);
  await step(3,{action:'return',good:0,damaged:0,lost:1,unitResults:{[c]:'lost'}},staff,409);
  const partial=await step(3,{action:'return',good:0,damaged:1,lost:0,unitResults:{[a]:'damaged'}});
  assert.deepEqual([partial.status,partial.outstanding],['checked_out',1]);
  const closed=await step(4,{action:'return',good:0,damaged:0,lost:1,unitResults:{[b]:'lost'}});
  assert.equal(closed.status,'closed');
  const [ua,ub]=[(await unitOf(a)),(await unitOf(b))];
  assert.deepEqual([ua.unit.loanId,ua.unit.condition,ua.unit.status],[undefined,'damaged','active']);
  assert.deepEqual([ub.unit.loanId,ub.unit.status],[undefined,'lost']);
  assert.deepEqual(ub.history.slice(0,2).map(row=>[row.action,row.outcome??null]),[['loan-return','lost'],['loan-checkout',null]]);
  // A lost unit no longer keeps the location from being archived; the damaged one still does.
  assert.deepEqual((await request({path:'?locationId='+hall})).units.filter(row=>row.status==='active').map(row=>row.tag).sort(),['PRJ-A','PRJ-C']);
});

test('3J-3: unit transfer in transit, separate receiver, locks and incoming list',async t=>{
  for(const key of [...flags,'ABC_MSA_INVENTORY_LOANS']){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const senderAccount=await f.account(),receiverAccount=await f.account();
  await f.putGrant('sender',senderAccount.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('receiver',receiverAccount.uid,'org-manager',f.orgScope(coreOrgA));
  const sender=(await f.signIn(senderAccount)).token,receiver=(await f.signIn(receiverAccount)).token;
  async function request({resource='units',path='',value,token=sender,status=200}={}){
    const response=await f.request(base(resource)+path,value,token),body=await response.json();
    assert.equal(response.status,status,resource+path+' '+JSON.stringify(body));
    return body;
  }
  const hall=(await request({resource:'locations',value:{...place('Aula Fiktif'),...meta(0)}})).id;
  const store=(await request({resource:'locations',value:{...place('Gudang Fiktif'),...meta(0)}})).id;
  const itemId=(await request({resource:'items',value:{...projector,...meta(0)}})).id;
  const id=(await request({value:{...meta(0),itemId,locationId:hall,condition:'good',tag:'PRJ-T1'}})).id,path='/'+id;
  await request({path,value:{...meta(1),action:'dispatch',locationId:hall},status:409});
  await request({path,value:{...meta(1),action:'receive'},token:receiver,status:409});
  await request({path,value:{...meta(1),action:'dispatch',locationId:store}});
  for(const value of [{action:'move',locationId:store},{action:'condition',condition:'damaged'},{action:'retire'},{action:'dispatch',locationId:store}])
    await request({path,value:{...meta(2),...value},status:409});
  await request({resource:'loans',value:{...meta(0),itemId,locationId:hall,dueOn:nextWeek,quantity:1,unitIds:[id]},token:receiver});
  const incoming=await request({path:'?toLocationId='+store});
  assert.deepEqual(incoming.units.map(u=>[u.tag,u.locationId,u.transit.locationId]),[['PRJ-T1',hall,store]]);
  // Both endpoints stay protected from archiving while the unit travels.
  await request({resource:'locations',path:'/'+store,value:{...place('Gudang Fiktif'),status:'archived',...meta(1)},status:409});
  await request({path,value:{...meta(2),action:'receive'},status:403});
  const received=await request({path,value:{...meta(2),action:'receive'},token:receiver});
  assert.deepEqual([received.revision,received.locationId],[3,store]);
  const detail=await request({path:'?unitId='+id});
  assert.equal(detail.unit.transit,undefined);
  assert.deepEqual(detail.history.slice(0,2).map(row=>[row.action,row.fromLocationId,row.locationId]),[['receive',hall,store],['dispatch',hall,store]]);
  assert.deepEqual((await request({path:'?toLocationId='+store})).units,[]);
  await request({resource:'locations',path:'/'+hall,value:{...place('Aula Fiktif'),status:'archived',...meta(1)}});

  // Destination-only custodian retrying receive gets idempotent replay (200) or 409, never 403; unrelated custodian stays 403.
  const storeKeeperAccount=await f.account(),otherKeeperAccount=await f.account();
  const storeKeeper=(await f.signIn(storeKeeperAccount)).token,otherKeeper=(await f.signIn(otherKeeperAccount)).token;
  const annex=(await request({resource:'locations',value:{...place('Ruang Tambahan Fiktif'),...meta(0)}})).id;
  for(const [docId,acc,loc] of [['custody-store',storeKeeperAccount,store],['custody-annex',otherKeeperAccount,annex]]){
    const {accountRevision,identityRevision}=await f.bind(acc.uid);
    await f.root.collection('msaAssignments').doc(docId).set({id:docId,uid:acc.uid,type:'inventory-custodian',
      resource:{type:'location',id:loc,organizationId:coreOrgA},scope:{type:'resource',resourceType:'location',id:loc,organizationId:coreOrgA},
      status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+86400000,authority:'superadmin',grantorUid:f.uid});
  }
  const id2=(await request({value:{...meta(0),itemId,locationId:annex,condition:'good',tag:'PRJ-T2'}})).id,path2='/'+id2;
  await request({path:path2,value:{...meta(1),action:'dispatch',locationId:store}});
  const retryReceive={...meta(2),action:'receive'};
  const firstReceive=await request({path:path2,value:retryReceive,token:storeKeeper});
  assert.deepEqual([firstReceive.revision,firstReceive.locationId],[3,store]);
  assert.deepEqual(await request({path:path2,value:retryReceive,token:storeKeeper}),firstReceive,'destination custodian replay returns 200');
  await request({path:path2,value:{...meta(2),action:'receive'},token:storeKeeper,status:409});
  await request({path:path2,value:{...meta(3),action:'receive'},token:storeKeeper,status:409});
  await request({path:path2,value:{...meta(3),action:'receive'},token:otherKeeper,status:403});
  // Replay keeps working even if the unit was later dispatched again or moved elsewhere, until custody of the received location is revoked.
  await request({path:path2,value:{...meta(3),action:'dispatch',locationId:annex}});
  assert.deepEqual(await request({path:path2,value:retryReceive,token:storeKeeper}),firstReceive,'replay still succeeds while unit is in transit to another location');
  await request({path:path2,value:{...meta(4),action:'receive'},token:otherKeeper});
  assert.deepEqual(await request({path:path2,value:retryReceive,token:storeKeeper}),firstReceive,'replay still succeeds after unit arrives elsewhere');
  await f.root.collection('msaAssignments').doc('custody-store').update({status:'revoked'});
  await request({path:path2,value:retryReceive,token:storeKeeper,status:403});
});

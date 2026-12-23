import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

// Fictional data only. K19 option (b): custodian assignment per location, inherited by descendants.
const flags=['ABC_MSA_INVENTORY_LOANS','ABC_MSA_INVENTORY_COUNTS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_TRANSFERS'];
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji kustodian fiktif'});
const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
const place=(name,type,parentId)=>({name,type,parentId,status:'active'});
const item={name:'Susu Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',tracking:'quantity',acquisitionSource:'donated',status:'active'};

test('K19: custodian acts on its location subtree only, behind ABC_MSA_INVENTORY_CUSTODIAN',async t=>{
  for(const key of [...flags,'ABC_MSA_INVENTORY_CUSTODIAN']){
    const prior=process.env[key];
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  for(const key of flags)process.env[key]='1';
  delete process.env.ABC_MSA_INVENTORY_CUSTODIAN;
  const f=await authzFixture(t);
  const manager=await f.account(),keeper=await f.account(),approverAccount=await f.account();
  await f.putGrant('manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('approver',approverAccount.uid,'org-manager',f.orgScope(coreOrgA));
  const admin=(await f.signIn(manager)).token,custodian=(await f.signIn(keeper)).token,approver=(await f.signIn(approverAccount)).token;
  async function request({resource='stock',path='',value,token=admin,status=200}){
    const response=await f.request(base(resource)+path,value,token),body=await response.json();
    assert.equal(response.status,status,resource+path+' '+JSON.stringify(body));
    return body;
  }
  const add=async(name,type,parentId)=>(await request({resource:'locations',value:{...place(name,type,parentId),...meta(0)}})).id;
  const building=await add('Kastil Fiktif','building',null),floor=await add('Lantai 3 Fiktif','floor',building);
  const roomA=await add('Gudang A Fiktif','room',floor),roomB=await add('Gudang B Fiktif','room',floor),rack=await add('Rak 1 Fiktif','rack',roomA);
  const itemId=(await request({resource:'items',value:{...item,...meta(0)}})).id;
  for(const locationId of [roomA,roomB])await request({value:{...meta(0),itemId,locationId,direction:'in',quantity:10,acquisitionSource:'donated'}});
  const {accountRevision,identityRevision}=await f.bind(keeper.uid);
  const assign=(patch={})=>f.root.collection('msaAssignments').doc('custody-a').set({id:'custody-a',uid:keeper.uid,type:'inventory-custodian',
    resource:{type:'location',id:roomA,organizationId:coreOrgA},scope:{type:'resource',resourceType:'location',id:roomA,organizationId:coreOrgA},
    status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+300*86400000,authority:'superadmin',grantorUid:f.uid,...patch});
  await assign();
  const ledger=(locationId,status=200)=>request({path:'?itemId='+itemId+'&locationId='+locationId,token:custodian,status});

  // Flag off: the assignment grants nothing (previous behaviour).
  await request({path:'?custody=1',token:custodian,status:403});
  await ledger(roomA,403);
  process.env.ABC_MSA_INVENTORY_CUSTODIAN='1';
  assert.equal((await ledger(roomA)).balance,10);
  await ledger(roomB,403);
  assert.deepEqual((await f.portalLogin(keeper)).body.organizations.find(o=>o.id===coreOrgA).assignments.map(d=>d.label),['Penjaga gudang Gudang A Fiktif']);
  // K49 custody view: guarded subtree and catalog names only; managers without an assignment are refused.
  const view=await request({path:'?custody=1',token:custodian});
  assert.deepEqual(view.locations.map(l=>l.id).sort(),[rack,roomA].sort());
  assert.equal(view.locations.find(l=>l.id===roomA).parentId,null,'assigned location is the root of the view');
  assert.deepEqual(Object.keys(view.items.find(i=>i.id===itemId)).sort(),['acquisitionSource','expiryTracked','id','name','status','tracking','type','unit']);
  await request({path:'?custody=1',status:403});
  await request({path:'?custody=1&itemId='+itemId,token:custodian,status:400});
  const moved=await request({token:custodian,value:{...meta(0),itemId,locationId:rack,direction:'in',quantity:2,acquisitionSource:'donated'}});
  assert.equal(moved.balance,2,'descendant rack inherits custody');
  await request({token:custodian,value:{...meta(1),itemId,locationId:roomB,direction:'out',quantity:1},status:403});

  const count=await request({resource:'counts',token:custodian,value:{...meta(0),locationId:roomA}});
  const path='/'+count.id;
  await request({resource:'counts',path,token:custodian,value:{...meta(1),action:'record',itemId,counted:9}});
  await request({resource:'counts',path,token:custodian,value:{...meta(2),action:'submit'}});
  await request({resource:'counts',path,token:custodian,value:{...meta(3),action:'approve'},status:403});
  assert.deepEqual((await request({resource:'counts',path:'?locationId='+roomA,token:custodian})).counts.map(row=>row.id),[count.id]);
  await request({resource:'counts',path:'?countId='+count.id,token:custodian});
  await request({resource:'counts',token:custodian,status:403});
  await request({resource:'counts',path:'?locationId='+roomB,token:custodian,status:403});
  await request({resource:'counts',token:custodian,value:{...meta(0),locationId:roomB},status:403});
  await request({resource:'transfers',token:custodian,status:403});
  assert.equal((await request({resource:'counts',path,value:{...meta(3),action:'approve'}})).status,'approved');
  assert.equal((await ledger(roomA)).balance,9);

  // K46: loans from the custodian's location: approval stays with managers; the custodian hands out and inspects.
  const cable=(await request({resource:'items',value:{...item,name:'Kabel Fiktif',category:'Peralatan',type:'durable',unit:'buah',acquisitionSource:'purchased',...meta(0)}})).id;
  for(const locationId of [rack,roomB])await request({value:{...meta(0),itemId:cable,locationId,direction:'in',quantity:4,acquisitionSource:'purchased'}});
  const due=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const lend=async locationId=>{
    const loan=await request({resource:'loans',value:{...meta(0),itemId:cable,locationId,quantity:2,dueOn:due}});
    await request({resource:'loans',path:'/'+loan.id,token:custodian,value:{...meta(1),action:'approve'},status:403});
    await request({resource:'loans',path:'/'+loan.id,token:approver,value:{...meta(1),action:'approve'}});
    return loan;
  };
  const near=await lend(rack),far=await lend(roomB);
  await request({resource:'loans',path:'/'+far.id,token:custodian,value:{...meta(2),action:'checkout'},status:403});
  assert.equal((await request({resource:'loans',path:'/'+near.id,token:custodian,value:{...meta(2),action:'checkout'}})).status,'checked_out');
  assert.deepEqual((await request({resource:'loans',path:'?locationId='+rack,token:custodian})).loans.map(row=>row.id),[near.id]);
  await request({resource:'loans',path:'?locationId='+roomB,token:custodian,status:403});
  await request({resource:'loans',path:'?itemId='+cable,token:custodian,status:403});
  await request({resource:'loans',token:custodian,status:403});
  await request({resource:'loans',token:custodian,value:{...meta(0),itemId:cable,locationId:rack,quantity:1,dueOn:due},status:403});
  const back=await request({resource:'loans',path:'/'+near.id,token:custodian,value:{...meta(3),action:'return',good:1,damaged:1,lost:0}});
  assert.deepEqual([back.status,back.outstanding],['closed',0]);
  assert.equal((await request({resource:'loans',path:'?loanId='+near.id,token:custodian})).loan.inspectorUid,keeper.uid);

  // Revocation and organization-wide reads stay closed.
  await assign({status:'revoked'});
  await ledger(roomA,403);
  await ledger(rack,403);
  await request({resource:'loans',path:'?locationId='+rack,token:custodian,status:403});
  await request({path:'?custody=1',token:custodian,status:403});
});

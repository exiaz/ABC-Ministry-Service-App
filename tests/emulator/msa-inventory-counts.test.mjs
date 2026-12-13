import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// Fictional data only.
const flag='ABC_MSA_INVENTORY_COUNTS';
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji opname fiktif'});
const base=(org,resource)=>'/api/stage9a/organizations/'+org+'/inventory-'+resource;
const room={type:'building',parentId:null,status:'active',name:'Gudang Fiktif'};
const item=name=>({name,category:'Konsumsi',type:'consumable',unit:'dus',tracking:'quantity',acquisitionSource:'donated',status:'active'});

async function fixture(t){
  for(const key of [flag,'ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS']){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const counter=await f.account(),approver=await f.account(),reader=await f.account();
  await f.putGrant('counter',counter.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('approver',approver.uid,'org-manager',f.orgScope(coreOrgA));
  const role=await f.role('count-reader','Pembaca Opname Fiktif',['inventory:stock:read','inventory:counts:read','inventory:counts:record']);
  await f.putGrant('reader',reader.uid,role,f.orgScope(coreOrgA));
  const writer=(await f.signIn(counter)).token;
  const checker=(await f.signIn(approver)).token;
  const viewer=(await f.signIn(reader)).token;
  const raw=({resource='counts',org=coreOrgA,path='',value,token=writer}={})=>f.request(base(org,resource)+path,value,token);
  async function request({status=200,...options}={}){
    const response=await raw(options),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  const locationId=(await request({resource:'locations',value:{...room,...meta(0)}})).id;
  const items=[];
  for(const [name,quantity] of [['Susu Fiktif',10],['Biskuit Fiktif',5],['Pensil Fiktif',4]]){
    const itemId=(await request({resource:'items',value:{...item(name),...meta(0)}})).id;
    await request({resource:'stock',value:{...meta(0),itemId,locationId,direction:'in',quantity,acquisitionSource:'donated'}});
    items.push(itemId);
  }
  const stock=itemId=>request({resource:'stock',path:'?itemId='+itemId+'&locationId='+locationId});
  const open=async()=>request({value:{...meta(0),locationId}});
  return {...f,raw,request,stock,open,items,locationId,writer,checker,viewer,counter,approver};
}

test('3E: count, variance, separate approval and adjustment movements',async t=>{
  const {request,stock,open,items,locationId,checker,viewer}=await fixture(t);
  const [milk,biscuit,pencil]=items;
  const count=await open();
  assert.deepEqual([count.status,count.revision,count.lines],['open',1,0]);
  const path='/'+count.id;
  await request({resource:'locations',path:'/'+locationId,value:{...room,...meta(1),status:'archived'},status:409});
  const record=(revision,itemId,counted,token)=>request({path,token,value:{...meta(revision),action:'record',itemId,counted}});
  await record(1,milk,12);
  await record(2,biscuit,1);
  const recorded=await record(3,pencil,4);
  const replaced=await record(4,biscuit,3);
  assert.deepEqual([replaced.lines,replaced.variance],[3,2]);
  assert.equal(recorded.variance,2);
  await request({path,value:{...meta(5),action:'approve'},token:checker,status:409});
  const submitted=await request({path,value:{...meta(5),action:'submit'}});
  assert.equal(submitted.status,'submitted');
  await request({path,value:{...meta(6),action:'record',itemId:milk,counted:1},status:409});
  await request({path,value:{...meta(6),action:'approve'},status:403});
  await request({path,value:{...meta(6),action:'approve'},token:viewer,status:403});
  const approved=await request({path,value:{...meta(6),action:'approve'},token:checker});
  assert.equal(approved.status,'approved');
  assert.deepEqual(await Promise.all(items.map(async id=>(await stock(id)).balance)),[12,3,4]);
  const milkLedger=await stock(milk),biscuitLedger=await stock(biscuit);
  assert.deepEqual([milkLedger.movements[0].direction,milkLedger.movements[0].quantity,milkLedger.movements[0].countId,milkLedger.movements[0].acquisitionSource],['in',2,count.id,null]);
  assert.deepEqual([biscuitLedger.movements[0].direction,biscuitLedger.movements[0].quantity],['out',2]);
  assert.equal((await stock(pencil)).revision,1);
  const detail=await request({path:'?countId='+count.id,token:viewer});
  assert.deepEqual(detail.history.map(row=>row.action),['approve','submit','record','record','record','record','open']);
  assert.equal(detail.history[0].movementIds.length,2);
  assert.equal(detail.count.lines[biscuit].counted,3);
  await request({resource:'locations',path:'/'+locationId,value:{...room,...meta(1),status:'archived'},status:409});
});

test('3E: ledger moved after count blocks approval; reject, cancel, replay, isolation and races',async t=>{
  const {request,raw,stock,open,items,locationId,checker,viewer}=await fixture(t);
  const [milk,biscuit]=items;
  await request({value:{...meta(0),locationId},org:coreOrgB,status:403});
  await request({value:{...meta(0),locationId:'missing'},status:404});
  await request({value:{...meta(0),locationId,extra:1},status:400});
  const first=await open(),path='/'+first.id;
  const value={...meta(1),action:'record',itemId:milk,counted:7};
  const once=await request({path,value});
  assert.deepEqual(await request({path,value}),once);
  await request({path,value:{...value,counted:8},status:409});
  await request({path,value:{...meta(2),action:'record',itemId:biscuit,counted:-1},status:400});
  await request({path,value:{...meta(2),action:'submit'}});
  await request({resource:'stock',value:{...meta(1),itemId:milk,locationId,direction:'out',quantity:1}});
  await request({path,value:{...meta(3),action:'approve'},token:checker,status:409});
  assert.equal((await stock(milk)).balance,9);
  const rejected=await request({path,value:{...meta(3),action:'reject',reason:'Stok bergerak, hitung ulang'},token:checker});
  assert.equal(rejected.status,'rejected');
  assert.equal((await stock(milk)).balance,9);
  const second=await open();
  await request({path:'/'+second.id,value:{...meta(1),action:'cancel'},token:viewer});
  await request({resource:'locations',path:'/'+locationId,value:{...room,...meta(1),status:'archived'},status:409});
  const third=await open(),race='/'+third.id;
  await request({path:race,value:{...meta(1),action:'record',itemId:biscuit,counted:2}});
  await request({path:race,value:{...meta(2),action:'submit'}});
  const attempts=await Promise.all([1,2].map(()=>raw({path:race,value:{...meta(3),action:'approve'},token:checker})));
  assert.deepEqual(attempts.map(row=>row.status).sort(),[200,409]);
  assert.equal((await stock(biscuit)).balance,2);
  const page=await request({path:'?limit=2',token:viewer});
  const tail=await request({path:'?limit=2&cursor='+page.nextCursor,token:viewer});
  assert.deepEqual([...page.counts,...tail.counts].map(row=>row.id).sort(),[first.id,second.id,third.id].sort());
  assert.equal(tail.nextCursor,null);
});

test('3E: line limit and flag gate',async t=>{
  const {request,open,items}=await fixture(t);
  const count=await open(),path='/'+count.id;
  await request({path,value:{...meta(1),action:'submit'},status:409});
  process.env[flag]='0';
  await request({path,value:{...meta(1),action:'record',itemId:items[0],counted:1},status:503});
  process.env[flag]='1';
  await request({path,value:{...meta(1),action:'record',itemId:items[0],counted:1}});
});

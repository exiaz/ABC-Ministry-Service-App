import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

const flag='ABC_MSA_INVENTORY_TRANSFERS';
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji transfer fiktif'});
const base=(org,resource)=>'/api/stage9a/organizations/'+org+'/inventory-'+resource;
const building={type:'building',parentId:null,status:'active',name:'Gedung Asal Fiktif'};
const item={name:'Kabel Fiktif',category:'Audio',type:'durable',unit:'buah',tracking:'quantity',acquisitionSource:'purchased',status:'active'};

async function fixture(t){
  for(const key of [flag,'ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS']){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const sender=await f.account(),receiver=await f.account(),reader=await f.account();
  await f.putGrant('sender',sender.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('receiver',receiver.uid,'org-manager',f.orgScope(coreOrgA));
  const role=await f.role('transfer-reader','Pembaca Fiktif',['inventory:stock:read','inventory:transfers:read']);
  await f.putGrant('reader',reader.uid,role,f.orgScope(coreOrgA));
  const writer=(await f.signIn(sender)).token;
  const checker=(await f.signIn(receiver)).token;
  const viewer=(await f.signIn(reader)).token;
  const raw=({resource='transfers',org=coreOrgA,path='',value,token=writer}={})=>
    f.request(base(org,resource)+path,value,token);
  async function request({status=200,...options}={}){
    const response=await raw(options),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  const sourceId=(await request({resource:'locations',value:{...building,...meta(0)}})).id;
  const destinationId=(await request({resource:'locations',value:{...building,name:'Gedung Tujuan Fiktif',...meta(0)}})).id;
  const itemId=(await request({resource:'items',value:{...item,...meta(0)}})).id;
  const stock=locationId=>request({resource:'stock',path:'?itemId='+itemId+'&locationId='+locationId});
  await request({resource:'stock',value:{...meta(0),itemId,locationId:sourceId,direction:'in',quantity:10,acquisitionSource:'purchased'}});
  const draft={...meta(0),itemId,sourceId,destinationId,quantity:10};
  return {...f,raw,request,stock,draft,checker,viewer,sender,receiver};
}

test('3D: partial receipts, discrepancy report, custody and protected stock in transit',async t=>{
  const {draft,request,stock,checker,viewer,sender,receiver}=await fixture(t);
  const {sourceId,destinationId,itemId}=draft;
  const transfer=await request({value:draft});
  assert.deepEqual(await request({value:draft}),transfer);
  assert.equal(transfer.status,'requested');
  assert.equal((await stock(sourceId)).balance,10);
  const path='/'+transfer.id;
  const dispatch={...meta(1),action:'dispatch'};
  const sent=await request({path,value:dispatch});
  assert.equal(sent.inTransit,10);
  assert.deepEqual(await request({path,value:dispatch}),sent);
  assert.equal((await stock(sourceId)).balance,0);
  assert.equal((await stock(destinationId)).balance,0);
  const archive=(resource,id,fields)=>request({resource,path:'/'+id,value:{...fields,...meta(1),status:'archived'},status:409});
  process.env[flag]='0';
  await request({status:503});
  await archive('items',itemId,item);
  await archive('locations',sourceId,building);
  await archive('locations',destinationId,building);
  process.env[flag]='1';
  const receive={...meta(2),action:'receive',quantity:4};
  await request({path,value:receive,status:403});
  await request({path,value:receive,token:viewer,status:403});
  const partial=await request({path,value:receive,token:checker});
  assert.deepEqual([partial.status,partial.received,partial.inTransit],['in_transit',4,6]);
  assert.equal((await stock(destinationId)).balance,4);
  const report=await request({path,value:{...meta(3),action:'report',quantity:2,reason:'Dua kabel belum ditemukan'},token:checker});
  assert.equal(report.inTransit,6);
  assert.equal((await stock(destinationId)).revision,1);
  await request({path,value:{...meta(4),action:'receive',quantity:7},token:checker,status:409});
  const done=await request({path,value:{...meta(4),action:'receive',quantity:6},token:checker});
  assert.deepEqual([done.status,done.received,done.inTransit],['received',10,0]);
  assert.deepEqual(await request({path,value:receive,token:checker}),partial);
  const destination=await stock(destinationId);
  assert.equal(destination.balance,10);
  assert.deepEqual(destination.movements.map(row=>[row.quantity,row.acquisitionSource,row.transferId]),
    [[6,'transferred',transfer.id],[4,'transferred',transfer.id]]);
  assert.equal((await stock(sourceId)).movements[0].transferId,transfer.id);
  await request({resource:'locations',path:'/'+sourceId,value:{...building,...meta(1),status:'archived'}});
  const detail='?transferId='+transfer.id+'&limit=3';
  const page=await request({path:detail,token:viewer});
  const older=await request({path:detail+'&cursor='+page.nextCursor,token:viewer});
  assert.deepEqual([...page.history,...older.history].map(row=>row.action),['receive','report','receive','dispatch','request']);
  assert.equal(page.history[1].reason,'Dua kabel belum ditemukan');
  assert.equal(page.transfer.senderUid,sender.uid);
  assert.equal(page.transfer.lastReceiverUid,receiver.uid);
  assert.equal(page.transfer.sourcePath[0].id,sourceId);
  assert.equal(page.transfer.destinationPath[0].id,destinationId);
  assert.equal(older.nextCursor,null);
});

test('3D: competing dispatch and receipt, isolation, replay authorization and list pagination',async t=>{
  const {request,raw,stock,draft,checker,viewer,receiver,restriction,portalLogin,portalGet,sender}=await fixture(t);
  await request({value:draft,org:coreOrgB,status:403});
  await request({value:draft,token:viewer,status:403});
  await request({value:{...draft,destinationId:draft.sourceId},status:400});
  await request({value:{...draft,quantity:0},status:400});
  await request({value:{...draft,senderUid:receiver.uid},status:400});
  await request({value:{...draft,destinationId:'missing'},status:404});
  const first=await request({value:draft});
  const second=await request({value:{...draft,...meta(0)}});
  const page=await request({path:'?limit=1'});
  const tail=await request({path:'?limit=1&cursor='+page.nextCursor});
  assert.deepEqual([page.transfers[0].id,tail.transfers[0].id].sort(),[first.id,second.id].sort());
  const portal=await portalLogin(sender);
  const via=organization=>portalGet(portal,base(coreOrgA,'transfers'),{organization,dispatch:true});
  assert.equal((await via(coreOrgA)).status,200);
  assert.equal((await via(coreOrgB)).status,403);
  const attempts=await Promise.all([first,second].map(row=>raw({path:'/'+row.id,value:{...meta(1),action:'dispatch'}})));
  assert.deepEqual(attempts.map(row=>row.status).sort(),[200,409]);
  const sent=await attempts.find(row=>row.status===200).json();
  const path='/'+sent.id;
  assert.equal((await stock(draft.sourceId)).balance,0);
  await request({path,value:{...meta(2),action:'dispatch'},status:409});
  const receipt={...meta(2),action:'receive',quantity:8};
  const results=await Promise.all([receipt,{...receipt,...meta(2)}].map(value=>raw({path,value,token:checker})));
  assert.deepEqual(results.map(row=>row.status).sort(),[200,409]);
  assert.equal((await stock(draft.destinationId)).balance,8);
  const finish={...meta(3),action:'receive',quantity:2};
  const repeated=await Promise.all([1,2].map(()=>request({path,value:finish,token:checker})));
  assert.deepEqual(repeated[0],repeated[1]);
  assert.equal((await stock(draft.destinationId)).balance,10);
  await request({path,value:{...finish,quantity:1},token:checker,status:409});
  await restriction('block-transfer',receiver.uid,'inventory:transfers:manage',{type:'organization',organizationId:coreOrgA});
  await request({path,value:finish,token:checker,status:403});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

// Fictional data only. Expiry dates are relative to today (Asia/Jakarta) so the test never ages out.
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji batch fiktif'});
const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
const day=offset=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()+offset*86400000);
const floor={type:'building',parentId:null,status:'active',name:'Gedung Fiktif Lantai 3'};
const milk={name:'Susu UHT Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',tracking:'quantity',acquisitionSource:'donated',status:'active',expiryTracked:true};

async function fixture(t){
  for(const key of ['ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_TRANSFERS','ABC_MSA_INVENTORY_COUNTS']){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const manager=await f.account(),second=await f.account();
  await f.putGrant('manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('second',second.uid,'org-manager',f.orgScope(coreOrgA));
  const token=(await f.signIn(manager)).token,checker=(await f.signIn(second)).token;
  async function request({resource='stock',path='',value,status=200,token:as=token}={}){
    const response=await f.request(base(resource)+path,value,as),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  const locationId=(await request({resource:'locations',value:{...floor,...meta(0)}})).id;
  const otherId=(await request({resource:'locations',value:{...floor,name:'Gudang Fiktif',...meta(0)}})).id;
  const itemId=(await request({resource:'items',value:{...milk,...meta(0)}})).id;
  const plainId=(await request({resource:'items',value:{...milk,name:'Pensil Fiktif',expiryTracked:false,...meta(0)}})).id;
  const stock=(id=itemId)=>request({path:'?itemId='+id+'&locationId='+locationId});
  let revision=0;
  const move=async(value,status=200)=>{
    const result=await request({value:{...meta(revision),itemId,locationId,...value},status});
    if(status===200)revision=result.revision;
    return result;
  };
  return {request,stock,move,itemId,plainId,locationId,otherId,checker};
}

test('3F: FEFO recommendation, audited exception, expired disposal and batch balances',async t=>{
  const {request,stock,move,itemId,plainId,locationId,otherId}=await fixture(t);
  await request({resource:'items',value:{...milk,type:'durable',...meta(0)},status:400});
  await move({direction:'in',quantity:5,acquisitionSource:'donated'},400);
  await move({direction:'in',quantity:5,acquisitionSource:'donated',batch:{code:'L1',expiresOn:'2026-02-30'}},400);
  await move({direction:'in',quantity:5,acquisitionSource:'donated',batch:{code:'L1',expiresOn:'2026-13-01'}},400);
  await move({direction:'in',quantity:4,acquisitionSource:'donated',batch:{code:'LAMA',expiresOn:day(-1)}});
  await move({direction:'in',quantity:10,acquisitionSource:'donated',batch:{code:'NOV',expiresOn:day(10)}});
  await move({direction:'in',quantity:25,acquisitionSource:'donated',batch:{code:'DES',expiresOn:day(90)}});
  const again=await move({direction:'in',quantity:5,acquisitionSource:'donated',batch:{code:'DES',expiresOn:day(90)}});
  assert.equal(again.balance,44);
  let view=await stock();
  assert.deepEqual(view.batches.map(row=>[row.code,row.balance,row.expired,row.expiringSoon,row.recommended]),
    [['LAMA',4,true,false,false],['NOV',10,false,true,true],['DES',30,false,false,false]]);
  const [old,soon,late]=view.batches.map(row=>row.batchId);
  await move({direction:'out',quantity:2,batchId:old,purpose:'distribute'},409);
  await move({direction:'out',quantity:3,batchId:late,purpose:'distribute'},409);
  const exception=await move({direction:'out',quantity:3,batchId:late,purpose:'distribute',fefoException:true,reason:'Dus NOV basah, pakai DES'});
  assert.equal(exception.balance,41);
  await move({direction:'out',quantity:11,batchId:soon,purpose:'distribute'},409);
  await move({direction:'out',quantity:10,batchId:soon,purpose:'distribute'});
  await move({direction:'out',quantity:4,batchId:old,purpose:'dispose',reason:'Kedaluwarsa, dimusnahkan'});
  await move({direction:'out',quantity:1,batchId:old,purpose:'dispose'},404);
  view=await stock();
  assert.equal(view.balance,27);
  assert.deepEqual(view.batches.map(row=>[row.code,row.balance,row.recommended]),[['DES',27,true]]);
  assert.equal(view.batches.reduce((sum,row)=>sum+row.balance,0),view.balance);
  const [dispose,fefo,lateOut]=view.movements;
  assert.deepEqual([dispose.purpose,dispose.batchCode],['dispose','LAMA']);
  assert.equal(fefo.fefoException,undefined);
  assert.deepEqual([lateOut.fefoException,lateOut.recommendedBatchId,lateOut.batchCode],[true,soon,'DES']);
  await request({value:{...meta(0),itemId:plainId,locationId,direction:'in',quantity:1,acquisitionSource:'purchased',batch:{code:'X',expiresOn:day(5)}},status:400});
  const plain=await request({value:{...meta(0),itemId:plainId,locationId,direction:'in',quantity:1,acquisitionSource:'purchased'}});
  assert.equal(plain.balance,1);
  assert.equal((await stock(plainId)).batches,undefined);
  // 3F-2: a batch item without batchId is a bad request (was 409 "belum didukung" in the 3F pilot).
  await request({resource:'transfers',value:{...meta(0),itemId,sourceId:locationId,destinationId:otherId,quantity:1},status:400});
  const count=await request({resource:'counts',value:{...meta(0),locationId}});
  await request({resource:'counts',path:'/'+count.id,value:{...meta(1),action:'record',itemId,counted:1},status:400});
  const items=await request({resource:'items'});
  assert.equal(items.items.find(row=>row.id===itemId).expiryTracked,true);
  await request({resource:'items',path:'/'+itemId,value:{...milk,expiryTracked:false,...meta(1)},status:400});
});

test('3F-2: batch transfers keep per-batch balances; batch counts chain ledger revisions',async t=>{
  const {request,stock,move,itemId,plainId,locationId,otherId,checker}=await fixture(t);
  await move({direction:'in',quantity:8,acquisitionSource:'donated',batch:{code:'A',expiresOn:day(20)}});
  await move({direction:'in',quantity:6,acquisitionSource:'donated',batch:{code:'B',expiresOn:day(60)}});
  const [a,b]=(await stock()).batches.map(row=>row.batchId);
  const draft=()=>({...meta(0),itemId,sourceId:locationId,destinationId:otherId,quantity:5});
  await request({resource:'transfers',value:{...draft(),batchId:b,quantity:7},status:409});
  await request({resource:'transfers',value:{...draft(),batchId:'batch-fiktif-tidak-ada'},status:404});
  await request({resource:'transfers',value:{...draft(),itemId:plainId,batchId:a},status:400});
  // K52: batch B is not the FEFO recommendation, and a transfer may still move it.
  const transfer=await request({resource:'transfers',value:{...draft(),batchId:b}});
  const path='/'+transfer.id;
  await request({resource:'transfers',path,value:{...meta(1),action:'dispatch'}});
  await request({resource:'transfers',path,value:{...meta(2),action:'receive',quantity:2},token:checker});
  await request({resource:'transfers',path,value:{...meta(3),action:'receive',quantity:3},token:checker});
  const here=await stock(),there=await request({path:'?itemId='+itemId+'&locationId='+otherId});
  assert.deepEqual(here.batches.map(row=>[row.code,row.balance]),[['A',8],['B',1]]);
  assert.deepEqual(there.batches.map(row=>[row.batchId,row.code,row.balance]),[[b,'B',5]]);
  for(const view of [here,there])assert.equal(view.batches.reduce((sum,row)=>sum+row.balance,0),view.balance);
  assert.deepEqual([there.movements[0].batchId,there.movements[0].transferId,there.movements[0].purpose],[b,transfer.id,undefined]);
  const detail=await request({resource:'transfers',path:'?transferId='+transfer.id});
  assert.deepEqual(detail.transfer.batch,{batchId:b,code:'B',expiresOn:day(60)});
  const count=await request({resource:'counts',value:{...meta(0),locationId}});
  const countPath='/'+count.id;
  await request({resource:'counts',path:countPath,value:{...meta(1),action:'record',itemId:plainId,batchId:a,counted:0},status:400});
  await request({resource:'counts',path:countPath,value:{...meta(1),action:'record',itemId,batchId:a,counted:9}});
  await request({resource:'counts',path:countPath,value:{...meta(2),action:'record',itemId,batchId:b,counted:0}});
  await request({resource:'counts',path:countPath,value:{...meta(3),action:'submit'}});
  const before=here.revision;
  const approved=await request({resource:'counts',path:countPath,value:{...meta(4),action:'approve'},token:checker});
  assert.deepEqual([approved.lines,approved.variance],[2,2]);
  const after=await stock();
  assert.equal(after.revision,before+2);
  assert.equal(after.balance,9);
  assert.deepEqual(after.batches.map(row=>[row.code,row.balance]),[['A',9]]);
  assert.deepEqual(after.movements.slice(0,2).map(row=>[row.batchCode,row.direction,row.quantity,row.countId]).sort(),
    [['A','in',1,count.id],['B','out',1,count.id]]);
});

test('3F-R: monthly donation and usage report per item and location, behind ABC_MSA_INVENTORY_REPORTS',async t=>{
  const {request,stock,move,itemId,locationId,otherId,checker}=await fixture(t);
  const month=day(0).slice(0,7),[y,m]=month.split('-').map(Number);
  const shift=delta=>new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,7);
  const report=(place,value,status)=>request({path:'?itemId='+itemId+'&locationId='+place+'&month='+value,status});
  await report(locationId,month,503);
  const prior=process.env.ABC_MSA_INVENTORY_REPORTS;
  process.env.ABC_MSA_INVENTORY_REPORTS='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_INVENTORY_REPORTS;else process.env.ABC_MSA_INVENTORY_REPORTS=prior;});
  await move({direction:'in',quantity:10,acquisitionSource:'donated',batch:{code:'A',expiresOn:day(20)}});
  await move({direction:'in',quantity:5,acquisitionSource:'purchased',batch:{code:'B',expiresOn:day(60)}});
  const [a,b]=(await stock()).batches.map(row=>row.batchId);
  await move({direction:'out',quantity:3,batchId:a,purpose:'distribute'});
  await move({direction:'out',quantity:1,batchId:b,purpose:'dispose'});
  const transfer=await request({resource:'transfers',value:{...meta(0),itemId,sourceId:locationId,destinationId:otherId,quantity:2,batchId:a}});
  await request({resource:'transfers',path:'/'+transfer.id,value:{...meta(1),action:'dispatch'}});
  await request({resource:'transfers',path:'/'+transfer.id,value:{...meta(2),action:'receive',quantity:2},token:checker});
  const r=(await report(locationId,month)).report;
  assert.deepEqual([r.opening,r.closing,r.movements],[0,9,5]);
  assert.deepEqual(r.received,{purchased:5,donated:10,transferred:0,other:0});
  assert.deepEqual(r.issued,{distribute:3,dispose:1,transfer:2,loan:0,other:0});
  const sum=group=>Object.values(group).reduce((total,value)=>total+value,0);
  assert.equal(r.opening+sum(r.received)+r.adjustments.in+r.loanReturns-sum(r.issued)-r.adjustments.out,r.closing);
  assert.deepEqual(r.batches.map(row=>[row.code,row.in,row.out]),[['A',10,5],['B',5,1]]);
  assert.equal(r.itemSnapshot.unit,'dus');
  const there=(await report(otherId,month)).report;
  assert.deepEqual([there.received.transferred,there.closing],[2,2]);
  assert.deepEqual(Object.values(await report(locationId,shift(1))).map(row=>[row.opening,row.closing,row.movements]),[[9,9,0]]);
  assert.deepEqual(Object.values(await report(locationId,shift(-1))).map(row=>[row.opening,row.closing,row.movements]),[[0,0,0]]);
  await report(locationId,month.slice(0,5)+'13',400);
  await request({path:'?itemId='+itemId+'&locationId='+locationId+'&month='+month+'&limit=5',status:400});
});

test('Beranda: organization-wide expiring batches list stock within 30 days or expired, in FEFO order',async t=>{
  const {request,stock,move}=await fixture(t);
  await move({direction:'in',quantity:2,acquisitionSource:'donated',batch:{code:'LEWAT',expiresOn:day(-3)}});
  await move({direction:'in',quantity:4,acquisitionSource:'donated',batch:{code:'HABIS',expiresOn:day(-1)}});
  await move({direction:'in',quantity:3,acquisitionSource:'donated',batch:{code:'DEKAT',expiresOn:day(30)}});
  await move({direction:'in',quantity:9,acquisitionSource:'donated',batch:{code:'JAUH',expiresOn:day(31)}});
  const empty=(await stock()).batches.find(row=>row.code==='HABIS').batchId;
  await move({direction:'out',quantity:4,batchId:empty,purpose:'dispose'});
  const result=await request({path:'?expiring=1'});
  assert.deepEqual(result.batches.map(row=>[row.code,row.balance,row.expired]),[['LEWAT',2,true],['DEKAT',3,false]]);
  assert.equal(result.more,false);
  await request({path:'?expiring=yes',status:400});
  await request({path:'?expiring=1&limit=5',status:400});
});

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
  const manager=await f.account();
  await f.putGrant('manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const token=(await f.signIn(manager)).token;
  async function request({resource='stock',path='',value,status=200}={}){
    const response=await f.request(base(resource)+path,value,token),result=await response.json();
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
  return {request,stock,move,itemId,plainId,locationId,otherId};
}

test('3F: FEFO recommendation, audited exception, expired disposal and batch balances',async t=>{
  const {request,stock,move,itemId,plainId,locationId,otherId}=await fixture(t);
  await request({resource:'items',value:{...milk,type:'durable',...meta(0)},status:400});
  await move({direction:'in',quantity:5,acquisitionSource:'donated'},400);
  await move({direction:'in',quantity:5,acquisitionSource:'donated',batch:{code:'L1',expiresOn:'2026-02-30'}},400);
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
  await request({resource:'transfers',value:{...meta(0),itemId,sourceId:locationId,destinationId:otherId,quantity:1},status:409});
  const count=await request({resource:'counts',value:{...meta(0),locationId}});
  await request({resource:'counts',path:'/'+count.id,value:{...meta(1),action:'record',itemId,counted:1},status:409});
  const items=await request({resource:'items'});
  assert.equal(items.items.find(row=>row.id===itemId).expiryTracked,true);
  await request({resource:'items',path:'/'+itemId,value:{...milk,expiryTracked:false,...meta(1)},status:400});
});

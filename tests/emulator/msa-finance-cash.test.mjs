import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// Fictional data only. Amounts are whole rupiah.
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji kas kecil fiktif'});
const base=(org,resource)=>'/api/stage9a/organizations/'+org+'/finance-'+resource;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());
const nota=price=>({vendor:'Toko Fiktif',purchaseDate:today(),category:'Konsumsi',proof:'kept',lines:[{description:'Snack fiktif',quantity:10,unitPrice:price}]});

async function fixture(t){
  for(const key of ['ABC_MSA_FINANCE_CASH','ABC_MSA_FINANCE_RECEIPTS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const keeper=await f.account(),checker=await f.account(),reader=await f.account();
  await f.putGrant('keeper',keeper.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('checker',checker.uid,'org-manager',f.orgScope(coreOrgA));
  const role=await f.role('cash-reader','Pembaca Kas Fiktif',['finance:cash:read']);
  await f.putGrant('reader',reader.uid,role,f.orgScope(coreOrgA));
  const tokens={keeper:(await f.signIn(keeper)).token,checker:(await f.signIn(checker)).token,reader:(await f.signIn(reader)).token};
  const raw=({resource='cash',org=coreOrgA,path='',value,as='keeper'}={})=>f.request(base(org,resource)+path,value,tokens[as]);
  async function request({status=200,...options}={}){
    const response=await raw(options),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  // An approved receipt bought by the keeper and approved by the checker.
  async function approvedReceipt(price){
    const r=await request({resource:'receipts',value:{...nota(price),...meta(0)}}),path='/'+r.id;
    await request({resource:'receipts',path,value:{...meta(1),action:'forward'},as:'checker'});
    await request({resource:'receipts',path,value:{...meta(2),action:'approve'},as:'checker'});
    return r.id;
  }
  return {raw,request,approvedReceipt};
}

test('4B: opening balance, replenish, receipt payout reconciles once, count variance needs a second person',async t=>{
  const {request,approvedReceipt}=await fixture(t);
  const value={...meta(0),name:'Kas Kantor Fiktif',openingBalance:500000};
  const fund=await request({value});
  assert.deepEqual(await request({value}),fund);
  assert.deepEqual([fund.revision,fund.balance],[1,500000]);
  const path='/'+fund.id;
  assert.equal((await request({path,value:{...meta(1),action:'replenish',amount:250000}})).balance,750000);
  const receiptId=await approvedReceipt(30000);
  const paid=await request({path,value:{...meta(2),action:'payout',receiptId}});
  assert.equal(paid.balance,450000);
  const receipt=await request({resource:'receipts',path:'?receiptId='+receiptId});
  assert.equal(receipt.receipt.status,'reconciled');
  assert.match(receipt.receipt.reconcileRef,/Kas Kantor Fiktif #3/);
  await request({path,value:{...meta(3),action:'payout',receiptId},status:409});
  const unapproved=await request({resource:'receipts',value:{...nota(1000),...meta(0)}});
  await request({path,value:{...meta(3),action:'payout',receiptId:unapproved.id},status:409});
  const second=await approvedReceipt(5000);
  await request({path,value:{...meta(3),action:'payout',receiptId:second}});
  assert.equal((await request({path:'?fundId='+fund.id})).fund.balance,400000);
  const short=await request({path,value:{...meta(4),action:'count',counted:390000}});
  assert.deepEqual([short.pending,short.balance],[true,400000]);
  await request({path,value:{...meta(5),action:'replenish',amount:1000},status:409});
  await request({path,value:{...meta(5),action:'approve-variance'},status:403});
  await request({path,value:{...meta(5),action:'approve-variance'},as:'reader',status:403});
  const adjusted=await request({path,value:{...meta(5),action:'approve-variance',reason:'Selisih uang kembalian'},as:'checker'});
  assert.deepEqual([adjusted.pending,adjusted.balance],[false,390000]);
  const even=await request({path,value:{...meta(6),action:'count',counted:390000}});
  assert.equal(even.pending,false);
  const page=await request({path:'?fundId='+fund.id+'&limit=4',as:'reader'});
  const rest=await request({path:'?fundId='+fund.id+'&limit=4&cursor='+page.nextCursor,as:'reader'});
  assert.deepEqual([...page.entries,...rest.entries].map(row=>[row.kind,row.amount,row.balance]),[
    ['count',0,390000],['adjust',10000,390000],['count-pending',0,400000],['payout',50000,400000],
    ['payout',300000,450000],['replenish',250000,750000],['opening',500000,500000]]);
  assert.equal(page.entries[1].direction,'out');
  assert.equal(rest.nextCursor,null);
});

test('4B: insufficient balance, rejected variance, isolation, races and flag gate',async t=>{
  const {raw,request,approvedReceipt}=await fixture(t);
  await request({value:{...meta(0),name:'Kas Fiktif',openingBalance:-1},status:400});
  await request({value:{...meta(0),name:'Kas Fiktif',openingBalance:1000},org:coreOrgB,status:403});
  await request({value:{...meta(0),name:'Kas Fiktif',openingBalance:1000},as:'reader',status:403});
  const fund=await request({value:{...meta(0),name:'Kas Kecil Fiktif',openingBalance:20000}}),path='/'+fund.id;
  const receiptId=await approvedReceipt(5000);
  await request({path,value:{...meta(1),action:'payout',receiptId},status:409});
  const results=await Promise.all([raw({path,value:{...meta(1),action:'replenish',amount:100}}),raw({path,value:{...meta(1),action:'replenish',amount:200}})]);
  assert.deepEqual(results.map(row=>row.status).sort(),[200,409]);
  const pending=await request({path,value:{...meta(2),action:'count',counted:25000}});
  assert.equal(pending.pending,true);
  const rejected=await request({path,value:{...meta(3),action:'reject-variance',reason:'Hitung ulang besok'},as:'checker'});
  assert.equal(rejected.pending,false);
  assert.notEqual(rejected.balance,25000);
  await request({path,value:{...meta(4),action:'approve-variance'},as:'checker',status:409});
  process.env.ABC_MSA_FINANCE_CASH='0';
  await request({status:503});
  process.env.ABC_MSA_FINANCE_CASH='1';
});

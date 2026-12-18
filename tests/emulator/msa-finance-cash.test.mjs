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
  async function approvedReceipt(price,extra={}){
    const r=await request({resource:'receipts',value:{...nota(price),...extra,...meta(0)}}),path='/'+r.id;
    await request({resource:'receipts',path,value:{...meta(1),action:'forward'},as:'checker'});
    await request({resource:'receipts',path,value:{...meta(2),action:'approve'},as:'checker'});
    return r.id;
  }
  // Monthly organization report (5A) as the keeper sees it.
  const report=async query=>{const response=await f.request('/api/stage9a/organizations/'+coreOrgA+'/reports'+query,undefined,tokens.keeper),body=await response.json();
    assert.equal(response.status,200,JSON.stringify(body));return body.report;};
  return {raw,request,approvedReceipt,report};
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

test('Paket 2: receipts and funds carry a legal entity behind ABC_MSA_FINANCE_ENTITIES; payouts never cross entities',async t=>{
  const {request,approvedReceipt,report}=await fixture(t);
  const abc={legalEntity:'abc-movement'},yayasan={legalEntity:'yayasan-abc'};
  // Flag off: the field is refused and the lists report it off.
  await request({resource:'receipts',value:{...nota(1000),...abc,...meta(0)},status:400});
  await request({value:{...meta(0),name:'Kas Fiktif',openingBalance:0,...abc},status:400});
  assert.equal((await request({resource:'receipts'})).legalEntities,false);
  const legacyValue={...meta(0),name:'Kas Lama Fiktif',openingBalance:100000},legacyFund=await request({value:legacyValue});
  const legacyNota={...nota(700),...meta(0)},legacyReceipt=await request({resource:'receipts',value:legacyNota});
  for(const key of ['ABC_MSA_FINANCE_ENTITIES','ABC_MSA_ORG_REPORTS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  // A retry sent before the flag changed still replays instead of failing the new validation.
  assert.deepEqual(await request({value:legacyValue}),legacyFund);
  assert.deepEqual(await request({resource:'receipts',value:legacyNota}),legacyReceipt,'receipt retry replays across the flag');
  // Flag on: required on new receipts and funds, and only the two entities.
  await request({resource:'receipts',value:{...nota(1000),...meta(0)},status:400});
  await request({resource:'receipts',value:{...nota(1000),legalEntity:'abc',...meta(0)},status:400});
  await request({value:{...meta(0),name:'Kas Fiktif',openingBalance:0},status:400});
  const created={...meta(0),name:'Kas ABC Fiktif',openingBalance:200000,...abc},abcFund=await request({value:created});
  assert.deepEqual(await request({value:created}),abcFund,'same requestId replays');
  const yayasanFund=await request({value:{...meta(0),name:'Kas Yayasan Fiktif',openingBalance:200000,...yayasan}});
  const funds=await request({});
  assert.equal(funds.legalEntities,true);
  assert.equal(funds.funds.find(x=>x.id===abcFund.id).legalEntity,'abc-movement');
  // A receipt is paid only from a fund of the same entity; legacy funds without an entity pay no entity receipt.
  const abcReceipt=await approvedReceipt(3000,abc);
  await request({path:'/'+yayasanFund.id,value:{...meta(1),action:'payout',receiptId:abcReceipt},status:409});
  await request({path:'/'+legacyFund.id,value:{...meta(1),action:'payout',receiptId:abcReceipt},status:409});
  assert.equal((await request({path:'/'+abcFund.id,value:{...meta(1),action:'payout',receiptId:abcReceipt}})).balance,170000);
  await approvedReceipt(1000,yayasan);
  // The monthly report splits receipts and cash per entity.
  const month=today().slice(0,7);
  const split=await report('?month='+month);
  // The receipt from before the flag is still waiting and counts as unrecorded.
  assert.deepEqual(split.receipts.byEntity,{unrecorded:{approved:0,approvedTotal:0,waiting:1,rejected:0},'abc-movement':{approved:1,approvedTotal:30000,waiting:0,rejected:0},'yayasan-abc':{approved:1,approvedTotal:10000,waiting:0,rejected:0}});
  assert.deepEqual(split.cash.byEntity,{unrecorded:{funds:1,in:100000,out:0},'abc-movement':{funds:1,in:200000,out:30000},'yayasan-abc':{funds:1,in:200000,out:0}});
  // A receipt submitted before the flag cannot be approved without an entity (it could never be paid);
  // the purchaser adds the entity after a request for information, then approval and payout work.
  delete process.env.ABC_MSA_FINANCE_ENTITIES;
  const old=await request({resource:'receipts',value:{...nota(500),...meta(0)}}),path='/'+old.id;
  process.env.ABC_MSA_FINANCE_ENTITIES='1';
  await request({resource:'receipts',path,value:{...meta(1),action:'forward'},as:'checker',status:409});
  await request({resource:'receipts',path,value:{...meta(1),action:'request-info'},as:'checker'});
  await request({resource:'receipts',path,value:{...meta(2),action:'edit',...nota(500)},status:400});
  await request({resource:'receipts',path,value:{...meta(2),action:'edit',...nota(500),...abc}});
  await request({resource:'receipts',path,value:{...meta(3),action:'forward'},as:'checker'});
  await request({resource:'receipts',path,value:{...meta(4),action:'approve'},as:'checker'});
  assert.equal((await request({path:'/'+abcFund.id,value:{...meta(2),action:'payout',receiptId:old.id}})).balance,165000);
  // Backstop: a receipt forwarded before the flag cannot be approved without an entity.
  delete process.env.ABC_MSA_FINANCE_ENTITIES;
  const late=await request({resource:'receipts',value:{...nota(200),...meta(0)}});
  await request({resource:'receipts',path:'/'+late.id,value:{...meta(1),action:'forward'},as:'checker'});
  process.env.ABC_MSA_FINANCE_ENTITIES='1';
  await request({resource:'receipts',path:'/'+late.id,value:{...meta(2),action:'approve'},as:'checker',status:409});
  assert.equal((await request({resource:'receipts',path:'/'+late.id,value:{...meta(2),action:'reject'},as:'checker'})).status,'rejected');
});

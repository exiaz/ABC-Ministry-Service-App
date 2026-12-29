import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// Fictional data only. Amounts are whole rupiah.
const flag='ABC_MSA_FINANCE_RECEIPTS';
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji nota fiktif'});
const base=org=>'/api/stage9a/organizations/'+org+'/finance-receipts';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());
const nota=()=>({vendor:'Toko Fiktif',purchaseDate:today(),category:'Konsumsi',proof:'kept',notes:'',eventId:'event-fiktif',
  lines:[{description:'Susu kotak fiktif',quantity:24,unitPrice:5500},{description:'Kantong plastik',quantity:2,unitPrice:1000}]});

async function fixture(t){
  const prior=process.env[flag];process.env[flag]='1';
  t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});
  const f=await authzFixture(t);
  const buyer=await f.account(),finance=await f.account(),staff=await f.account(),outsider=await f.account();
  await f.putGrant('buyer',buyer.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('finance',finance.uid,'org-manager',f.orgScope(coreOrgA));
  const role=await f.role('receipt-submitter','Pengaju Nota Fiktif',['finance:receipts:read','finance:receipts:submit']);
  await f.putGrant('staff',staff.uid,role,f.orgScope(coreOrgA));
  await f.putGrant('outsider',outsider.uid,'org-manager',f.orgScope(coreOrgB));
  const tokens={buyer:(await f.signIn(buyer)).token,finance:(await f.signIn(finance)).token,staff:(await f.signIn(staff)).token,outsider:(await f.signIn(outsider)).token};
  const raw=({org=coreOrgA,path='',value,as='buyer'}={})=>f.request(base(org)+path,value,tokens[as]);
  async function request({status=200,...options}={}){
    const response=await raw(options),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  return {raw,request,buyer};
}

test('4A: receipt lifecycle with missing info, separate approval, reconciliation and follow-up',async t=>{
  const {request,buyer}=await fixture(t);
  const value={...nota(),...meta(0)};
  const created=await request({value});
  assert.deepEqual([created.status,created.total],['submitted',134000]);
  assert.deepEqual(await request({value}),created);
  await request({value:{...value,vendor:'Toko Lain'},status:409});
  const path='/'+created.id;
  await request({path,value:{...meta(1),action:'request-info',reason:'Lampirkan nama pelayanan pada catatan'},as:'finance'});
  await request({path,value:{...meta(2),action:'forward'},as:'finance',status:409});
  await request({path,value:{...meta(2),action:'edit',...nota(),notes:'Untuk pelayanan fiktif'},as:'finance',status:403});
  const edited=await request({path,value:{...meta(2),action:'edit',...nota(),notes:'Untuk pelayanan fiktif',proof:'missing'}});
  assert.equal(edited.status,'submitted');
  await request({path,value:{...meta(3),action:'forward'},as:'finance'});
  await request({path,value:{...meta(4),action:'approve'},status:403});
  await request({path,value:{...meta(4),action:'approve'},as:'staff',status:403});
  assert.equal((await request({path,value:{...meta(4),action:'approve'},as:'finance'})).status,'approved');
  await request({path,value:{...meta(5),action:'reconcile'},as:'finance',status:400});
  const done=await request({path,value:{...meta(5),action:'reconcile',reconcileRef:'Kas kecil fiktif #12'},as:'finance'});
  assert.equal(done.status,'reconciled');
  const detail=await request({path:'?receiptId='+created.id});
  assert.deepEqual(detail.history.map(row=>row.action),['reconcile','approve','forward','edit','request-info','create']);
  assert.equal(detail.history[3].previous.notes,'');
  assert.deepEqual([detail.receipt.purchaserUid,detail.receipt.reconcileRef,detail.receipt.total],[buyer.uid,'Kas kecil fiktif #12',134000]);
  const second=await request({value:{...nota(),...meta(0)},as:'staff'});
  const list=await request({});
  assert.equal(list.receipts.length,2);
  assert.deepEqual(list.followUp,{submitted:1,missingInfo:0,pendingVerification:0,approvedUnreconciled:0,missingProof:1});
  const filtered=await request({path:'?status=submitted'});
  assert.deepEqual(filtered.receipts.map(row=>row.id),[second.id]);
});

test('4A: validation, organization isolation, reject is final, races and flag gate',async t=>{
  const {raw,request}=await fixture(t);
  await request({value:{...nota(),...meta(0)},org:coreOrgB,status:403});
  await request({value:{...nota(),...meta(0)},as:'outsider',status:403});
  await request({value:{...nota(),total:1,...meta(0)},status:400});
  await request({value:{...nota(),lines:[],...meta(0)},status:400});
  await request({value:{...nota(),lines:[{description:'Barang',quantity:1,unitPrice:-5}],...meta(0)},status:400});
  await request({value:{...nota(),purchaseDate:'2999-01-01',...meta(0)},status:400});
  await request({value:{...nota(),proof:'photo',...meta(0)},status:400});
  const created=await request({value:{...nota(),...meta(0)}}),path='/'+created.id;
  await request({path,value:{...meta(1),action:'forward'},as:'finance'});
  const attempts=await Promise.all([raw({path,value:{...meta(2),action:'approve'},as:'finance'}),raw({path,value:{...meta(2),action:'reject'},as:'finance'})]);
  assert.deepEqual(attempts.map(row=>row.status).sort(),[200,409]);
  const rejected=await request({value:{...nota(),...meta(0)}}),rpath='/'+rejected.id;
  await request({path:rpath,value:{...meta(1),action:'forward'},as:'finance'});
  await request({path:rpath,value:{...meta(2),action:'reject',reason:'Pembelian pribadi, bukan pelayanan'},as:'finance'});
  await request({path:rpath,value:{...meta(3),action:'edit',...nota()},status:409});
  await request({path:'?status=unknown',status:400});
  process.env.ABC_MSA_FINANCE_RECEIPTS='0';
  await request({status:503});
  process.env.ABC_MSA_FINANCE_RECEIPTS='1';
});

test('O3: receipts legalEntity filter requires flag and stays mutually exclusive with status/receiptId',async t=>{
  const {request}=await fixture(t);
  await request({path:'?legalEntity=abc-movement',status:400});
  const prior=process.env.ABC_MSA_FINANCE_ENTITIES;process.env.ABC_MSA_FINANCE_ENTITIES='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_FINANCE_ENTITIES;else process.env.ABC_MSA_FINANCE_ENTITIES=prior;});
  const abc=await request({value:{...nota(),legalEntity:'abc-movement',...meta(0)}});
  const yayasan=await request({value:{...nota(),legalEntity:'yayasan-abc',...meta(0)}});
  assert.deepEqual((await request({path:'?legalEntity=abc-movement'})).receipts.map(r=>r.id),[abc.id]);
  assert.deepEqual((await request({path:'?legalEntity=yayasan-abc'})).receipts.map(r=>r.id),[yayasan.id]);
  await request({path:'?legalEntity=abc-movement&status=submitted',status:400});
  await request({path:'?legalEntity=abc-movement&receiptId='+abc.id,status:400});
  await request({path:'?legalEntity=other',status:400});
});

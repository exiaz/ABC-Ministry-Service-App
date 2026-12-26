import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// Fictional data only.
// The server refuses a return date in the past (26 Dec 2026; old: the fixed date 2027-01-10).
const nextWeek=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
const flag='ABC_MSA_INVENTORY_LOANS';
const meta=expectedRevision=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason:'Uji pinjam fiktif'});
const base=(org,resource)=>'/api/stage9a/organizations/'+org+'/inventory-'+resource;
const hall={type:'building',parentId:null,status:'active',name:'Gudang Alat Fiktif'};
const mic={name:'Mikrofon Fiktif',category:'Audio',type:'durable',unit:'buah',tracking:'quantity',acquisitionSource:'purchased',status:'active'};

async function fixture(t){
  for(const key of [flag,'ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS']){
    const prior=process.env[key];
    process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t);
  const keeper=await f.account(),staff=await f.account(),guest=await f.account();
  await f.putGrant('keeper',keeper.uid,'org-manager',f.orgScope(coreOrgA));
  const role=await f.role('loan-borrower','Peminjam Fiktif',['inventory:stock:read','inventory:loans:read','inventory:loans:request']);
  await f.putGrant('staff',staff.uid,role,f.orgScope(coreOrgA));
  const reader=await f.role('stock-reader','Pembaca Stok Fiktif',['inventory:stock:read']);
  await f.putGrant('guest',guest.uid,reader,f.orgScope(coreOrgA));
  const tokens={keeper:(await f.signIn(keeper)).token,staff:(await f.signIn(staff)).token,guest:(await f.signIn(guest)).token};
  const raw=({resource='loans',org=coreOrgA,path='',value,as='staff'}={})=>f.request(base(org,resource)+path,value,tokens[as]);
  async function request({status=200,...options}={}){
    const response=await raw(options),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  const locationId=(await request({as:'keeper',resource:'locations',value:{...hall,...meta(0)}})).id;
  const itemId=(await request({as:'keeper',resource:'items',value:{...mic,...meta(0)}})).id;
  await request({as:'keeper',resource:'stock',value:{...meta(0),itemId,locationId,direction:'in',quantity:4,acquisitionSource:'purchased'}});
  const stock=()=>request({as:'keeper',resource:'stock',path:'?itemId='+itemId+'&locationId='+locationId});
  const draft=()=>({...meta(0),itemId,locationId,quantity:3,dueOn:nextWeek,eventId:'event-fiktif'});
  return {raw,request,stock,draft,itemId,locationId,staff,keeper};
}

test('3G: request, approval, checkout, inspected return with damage and loss, last used by',async t=>{
  const {request,stock,draft,itemId,locationId,staff}=await fixture(t);
  const value=draft();
  const jakarta=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);
  assert.match((await request({value:{...draft(),dueOn:jakarta(Date.now()-86400000)},status:400})).error,/sudah lewat/);
  const loan=await request({value});
  assert.deepEqual(await request({value}),loan);
  assert.equal(loan.status,'requested');
  const path='/'+loan.id;
  await request({path,value:{...meta(1),action:'approve'},status:403});
  await request({path,value:{...meta(1),action:'checkout'},as:'keeper',status:409});
  assert.equal((await request({path,value:{...meta(1),action:'approve'},as:'keeper'})).status,'approved');
  const out=await request({path,value:{...meta(2),action:'checkout'},as:'keeper'});
  assert.deepEqual([out.status,out.outstanding],['checked_out',3]);
  assert.equal((await stock()).balance,1);
  await request({as:'keeper',resource:'items',path:'/'+itemId,value:{...mic,...meta(1),status:'archived'},status:409});
  await request({path,value:{...meta(3),action:'return',good:1,damaged:0,lost:0},status:403});
  await request({path,value:{...meta(3),action:'return',good:2,damaged:1,lost:1},as:'keeper',status:409});
  const partial=await request({path,value:{...meta(3),action:'return',good:1,damaged:1,lost:0},as:'keeper'});
  assert.deepEqual([partial.status,partial.outstanding],['checked_out',1]);
  assert.equal((await stock()).balance,3);
  const closed=await request({path,value:{...meta(4),action:'return',good:0,damaged:0,lost:1,reason:'Mikrofon tidak kembali'},as:'keeper'});
  assert.deepEqual([closed.status,closed.outstanding],['closed',0]);
  const ledger=await stock();
  assert.equal(ledger.balance,3);
  assert.deepEqual(ledger.movements.slice(0,2).map(row=>[row.direction,row.quantity,row.loanId]),[['in',2,loan.id],['out',3,loan.id]]);
  const detail=await request({path:'?loanId='+loan.id});
  assert.deepEqual(detail.history.map(row=>row.action),['return','return','checkout','approve','request']);
  assert.deepEqual([detail.loan.good,detail.loan.damaged,detail.loan.lost,detail.loan.eventId],[1,1,1,'event-fiktif']);
  const byItem=await request({path:'?itemId='+itemId});
  assert.deepEqual([byItem.loans.length,byItem.lastUsedBy.uid,byItem.lastUsedBy.loanId],[1,staff.uid,loan.id]);
  await request({as:'keeper',resource:'locations',path:'/'+locationId,value:{...hall,...meta(1),status:'archived'},status:409});
});

test('3G: reject, borrower-only cancel, stock check at checkout, races, isolation and permissions',async t=>{
  const {raw,request,stock,draft,itemId}=await fixture(t);
  await request({value:draft(),org:coreOrgB,status:403});
  await request({value:draft(),as:'guest',status:403});
  await request({value:{...draft(),dueOn:'2027-02-30'},status:400});
  await request({value:{...draft(),quantity:0},status:400});
  const rejected=await request({value:draft()});
  assert.equal((await request({path:'/'+rejected.id,value:{...meta(1),action:'reject'},as:'keeper'})).status,'rejected');
  const cancelled=await request({value:draft()});
  await request({path:'/'+cancelled.id,value:{...meta(1),action:'cancel'},as:'keeper',status:403});
  assert.equal((await request({path:'/'+cancelled.id,value:{...meta(1),action:'cancel'}})).status,'cancelled');
  const first=await request({value:draft()}),second=await request({value:draft()});
  for(const loan of [first,second])await request({path:'/'+loan.id,value:{...meta(1),action:'approve'},as:'keeper'});
  const attempts=await Promise.all([first,second].map(loan=>raw({path:'/'+loan.id,value:{...meta(2),action:'checkout'},as:'keeper'})));
  assert.deepEqual(attempts.map(row=>row.status).sort(),[200,409]);
  assert.equal((await stock()).balance,1);
  const page=await request({path:'?limit=2'});
  const tail=await request({path:'?limit=2&cursor='+page.nextCursor});
  assert.equal(page.loans.length+tail.loans.length,4);
  assert.equal((await request({path:'?itemId='+itemId})).lastUsedBy,null);
  await request({path:'?itemId='+itemId+'&loanId='+first.id,status:400});
});

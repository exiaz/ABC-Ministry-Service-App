import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHomeSummary} from '../backend/msa-home-summary.mjs';

const err=status=>Object.assign(new Error('x'),{status});
const module=(list,enabled=()=>{})=>({enabled,list});
const line=(variance)=>({itemId:'test-item',variance});
const api={
  officeAttendance:module(async f=>{assert.deepEqual(f,{status:'review',limit:'100'});return {records:[{uid:'test-a'},{uid:'test-me'},{uid:'test-b'}],nextCursor:'test-next'};}),
  financeReceipts:module(async()=>({receipts:[],followUp:{submitted:2,pendingVerification:3}})),
  inventoryCounts:module(async()=>({counts:[
    {status:'submitted',counterUids:['test-c'],lines:{a:line(2)}},
    {status:'submitted',counterUids:['test-me'],lines:{a:line(1)}},
    {status:'submitted',counterUids:['test-c'],lines:{a:line(0)}},
    {status:'open',counterUids:['test-c'],lines:{a:line(4)}}],nextCursor:null})),
  inventoryStock:module(async()=>({})),
  inventoryLoans:module(async()=>({}),()=>{throw err(503);})
};
const run=(perms,overrides={})=>buildHomeSummary({uid:'test-me',can:p=>perms.includes(p),api:{...api,...overrides}});

test('home summary: no permission gives no task and no action',async()=>{
  assert.deepEqual(await run([]),{tasks:[],actions:[]});
});

test('home summary: each task kind needs its own permission',async()=>{
  const office=await run(['office:attendance:review']);
  assert.deepEqual(office.tasks,[{kind:'office-review',count:2,more:true,href:'/msa-office.html#tinjau'}],'own record is not counted');
  assert.deepEqual((await run(['finance:receipts:review'])).tasks.map(t=>t.count),[2]);
  assert.deepEqual((await run(['finance:receipts:approve'])).tasks.map(t=>t.count),[3]);
  assert.deepEqual((await run(['finance:receipts:review','finance:receipts:approve'])).tasks,[{kind:'receipts-waiting',count:5,more:false,href:'/msa-finance.html#nota'}]);
  assert.deepEqual((await run(['inventory:counts:approve'])).tasks,[{kind:'count-variance',count:1,more:false,href:'/msa-inventory.html#opname'}],'only submitted, with variance, not counted by me');
  assert.deepEqual((await run(['office:attendance:record','finance:receipts:read','inventory:counts:record'])).tasks,[],'record/read permissions do not open review queues');
});

test('home summary: a refused or disabled module adds nothing, other errors surface',async()=>{
  for(const status of [403,404,503]){
    const result=await run(['office:attendance:review'],{officeAttendance:module(async()=>{throw err(status);})});
    assert.deepEqual(result.tasks,[]);
  }
  await assert.rejects(run(['office:attendance:review'],{officeAttendance:module(async()=>{throw err(500);})}),e=>e.status===500);
  assert.deepEqual((await run(['office:attendance:review'],{officeAttendance:undefined})).tasks,[]);
});

test('home summary: actions follow permission and module switch, without internal fields',async()=>{
  const {actions}=await run(['finance:receipts:submit','office:attendance:record','inventory:stock:record','inventory:loans:request']);
  assert.deepEqual(actions.map(a=>a.kind),['receipt-submit','office-checkin','stock-record'],'loan module is switched off');
  for(const a of actions){assert.deepEqual(Object.keys(a).sort(),['href','icon','kind','label']);assert.match(a.href,/^\/msa-[a-z]+\.html#[a-z]+$/);}
  assert.deepEqual((await run(['inventory:stock:read'])).actions,[]);
});

test('home summary: groups without a fixed Mentor need assignments:manage and count only changeable groups',async()=>{
  const mentor=(mentorId)=>({mentorId,name:mentorId?'Mentor Fiktif':undefined,source:'default'});
  const assignments={enabled(){},list:async()=>({}),mentors:async()=>({groups:[
    {id:'test-g1',canChange:true,mentor:mentor(undefined)},
    {id:'test-g2',canChange:true,mentor:mentor('test-mentor')},
    {id:'test-g3',canChange:false,mentor:mentor(undefined)}]})};
  assert.deepEqual((await run(['assignments:manage'],{assignments})).tasks,[{kind:'group-no-mentor',count:1,more:false,href:'/msa-assignments.html#mentor'}]);
  assert.deepEqual((await run(['organization:read'],{assignments})).tasks,[],'no task without assignments:manage');
  for(const status of [403,503])assert.deepEqual((await run(['assignments:manage'],{assignments:{...assignments,mentors:async()=>{throw err(status);}}})).tasks,[]);
  await assert.rejects(run(['assignments:manage'],{assignments:{...assignments,mentors:async()=>{throw err(500);}}}),e=>e.status===500);
});

test('home summary: custodian tasks for incoming transfers and expiring batches',async()=>{
  const inventoryTransfers=module(async f=>{assert.deepEqual(f,{limit:'100'});return {transfers:[
    {status:'in_transit',senderUid:'test-a'},{status:'in_transit',senderUid:'test-me'},{status:'requested',senderUid:undefined},{status:'received',senderUid:'test-a'}],nextCursor:null};});
  const inventoryStock=module(async f=>{assert.deepEqual(f,{expiring:'1'});return {batches:[{batchId:'test-b1'},{batchId:'test-b2'}],more:true};});
  const both=['inventory:transfers:manage','inventory:stock:record'];
  assert.deepEqual((await run(both,{inventoryTransfers,inventoryStock})).tasks,[
    {kind:'transfer-incoming',count:1,more:false,href:'/msa-inventory.html#transfer'},
    {kind:'batch-expiring',count:2,more:true,href:'/msa-inventory.html#stok'}],'the sender does not receive its own transfer');
  assert.deepEqual((await run(['inventory:transfers:manage'],{inventoryTransfers,inventoryStock})).tasks,[],'receiving also needs stock:record');
  assert.deepEqual((await run(['inventory:stock:read'],{inventoryTransfers,inventoryStock})).tasks,[],'readers get no task');
  assert.deepEqual((await run(both,{inventoryTransfers:module(async()=>{throw err(503);}),inventoryStock:module(async()=>{throw err(403);})})).tasks,[]);
});

test('home summary: overdue loans need inventory:loans:release and use the Jakarta date',async()=>{
  const inventoryLoans=module(async f=>{assert.deepEqual(f,{limit:'100'});return {loans:[
    {status:'checked_out',dueOn:'2026-12-15'},{status:'checked_out',dueOn:'2026-12-16'},{status:'closed',dueOn:'2026-12-01'},{status:'approved',dueOn:'2026-12-01'}],nextCursor:'test-next'};});
  const run2=(perms,today)=>buildHomeSummary({uid:'test-me',can:p=>perms.includes(p),api:{...api,inventoryLoans},today});
  assert.deepEqual((await run2(['inventory:loans:release'],'2026-12-16')).tasks,[{kind:'loan-overdue',count:1,more:true,href:'/msa-inventory.html#pinjam'}],'due today is not late yet');
  assert.deepEqual((await run2(['inventory:loans:request'],'2026-12-16')).tasks,[],'borrowers get no follow-up task');
  assert.deepEqual((await run2(['inventory:loans:release'],undefined)).tasks,[]);
});

test('home summary: loan requests waiting for approval skip the account own requests',async()=>{
  const inventoryLoans=module(async()=>({loans:[
    {status:'requested',borrowerUid:'test-other'},{status:'requested',borrowerUid:'test-me'},{status:'approved',borrowerUid:'test-other'},
    {status:'checked_out',borrowerUid:'test-other',dueOn:'2026-12-01'}]}));
  const run2=perms=>buildHomeSummary({uid:'test-me',can:p=>perms.includes(p),api:{...api,inventoryLoans},today:'2026-12-16'});
  assert.deepEqual((await run2(['inventory:loans:approve'])).tasks,[{kind:'loan-approval',count:1,more:false,href:'/msa-inventory.html#pinjam'}]);
  assert.deepEqual((await run2(['inventory:loans:approve','inventory:loans:release'])).tasks.map(t=>[t.kind,t.count]),[['loan-approval',1],['loan-overdue',1]]);
});

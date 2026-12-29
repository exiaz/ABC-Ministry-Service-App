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

test('home summary 4E: personal office today status, own missing-info receipts, and borrower loans',async()=>{
  const officeCheckedIn=module(async f=>{assert.ok(typeof f.recordId==='string'&&f.recordId.startsWith('att-'));return {record:{kind:'office',status:'present',checkIn:{at:1700000000000},checkOut:null}};});
  const officeNone=module(async()=>{throw err(404);});
  const officeOff=module(async()=>{throw err(503);},()=>{throw err(503);});
  const financeReceipts=module(async f=>f.status==='missing_info'
    ?{receipts:[{purchaserUid:'test-me'},{purchaserUid:'test-other'}],nextCursor:null}
    :{receipts:[],followUp:{submitted:0,missingInfo:2,pendingVerification:0}});
  const inventoryLoans=module(async()=>({loans:[
    {id:'l1',status:'checked_out',borrowerUid:'test-me',dueOn:'2026-12-10'},
    {id:'l2',status:'checked_out',borrowerUid:'test-me',dueOn:'2026-12-20'},
    {id:'l3',status:'checked_out',borrowerUid:'test-other',dueOn:'2026-12-01'}]}));
  const res=await buildHomeSummary({uid:'test-me',can:p=>['office:attendance:record','finance:receipts:submit','finance:receipts:read','inventory:loans:request','inventory:loans:read'].includes(p),
    api:{...api,officeAttendance:officeCheckedIn,financeReceipts,inventoryLoans},today:'2026-12-16'});
  assert.deepEqual(res.today,{office:{state:'checked_in',checkInAt:1700000000000,status:'present'}});
  assert.deepEqual(res.personal,{activeLoans:2,overdueLoans:1});
  assert.deepEqual(res.tasks,[
    {kind:'receipt-fix',count:1,more:false,href:'/msa-finance.html#nota'},
    {kind:'my-loan-overdue',count:1,more:false,href:'/msa-inventory.html#pinjam'}]);
  const noneRes=await buildHomeSummary({uid:'test-me',can:p=>p==='office:attendance:record',api:{officeAttendance:officeNone},today:'2026-12-16'});
  assert.deepEqual(noneRes.today,{office:{state:'none'}});
  const offRes=await buildHomeSummary({uid:'test-me',can:p=>p==='office:attendance:record',api:{officeAttendance:officeOff},today:'2026-12-16'});
  assert.equal(offRes.today,undefined,'disabled office module must not report none');
});

test('home summary 4E: location-scoped custodian sees custody tasks and stock action without org permissions',async()=>{
  const inventoryLoans=module(async f=>{assert.equal(f.locationId,'loc-1');return {loans:[{id:'loan-late',status:'checked_out',dueOn:'2026-12-01'}]};});
  const inventoryUnits=module(async f=>{assert.equal(f.toLocationId,'loc-1');return {units:[
    {id:'u-1',transit:{senderUid:'test-other'}},{id:'u-2',transit:{senderUid:'test-me'}}]};});
  const res=await buildHomeSummary({uid:'test-me',can:()=>false,api:{inventoryStock:module(async()=>({})),inventoryLoans,inventoryUnits},today:'2026-12-16',custodyLocations:[{id:'loc-1'}]});
  assert.deepEqual(res.custody,{locations:1});
  assert.deepEqual(res.tasks,[
    {kind:'loan-overdue',count:1,more:false,href:'/msa-inventory.html#pinjam'},
    {kind:'unit-incoming',count:1,more:false,href:'/msa-inventory.html#stok'}]);
  assert.deepEqual(res.actions.map(a=>a.kind),['stock-record']);
});

test('home summary 4E: leader gets counts-only current-month summary from orgReports',async()=>{
  const orgReports={enabled(){},report:async f=>{assert.deepEqual(f,{month:'2026-12'});return {report:{
    organizationId:'org-a',month:'2026-12',sections:['services','receipts'],
    services:{count:4,children:{total:120,blank:0},adults:{total:30,blank:0},byProgram:[{name:'Natal',count:4}]},
    receipts:{approved:2,approvedTotal:350000,waiting:1,rejected:0}}};}};
  const res=await buildHomeSummary({uid:'test-leader',can:p=>p==='reports:organization:read',api:{orgReports},today:'2026-12-16'});
  assert.deepEqual(res.leader,{month:'2026-12',sections:['services','receipts'],
    services:{count:4,children:{total:120,blank:0},adults:{total:30,blank:0}},
    receipts:{approved:2,approvedTotal:350000,waiting:1,rejected:0}});
  const noLeader=await buildHomeSummary({uid:'test-staff',can:()=>false,api:{orgReports},today:'2026-12-16'});
  assert.equal(noLeader.leader,undefined);
});

test('home summary 6B: invitation follow-up task links to single event or queue, honors program scope, and isolates 409 overflow',async()=>{
  const singleInv={enabled(){},followUps:async()=>({total:2,eventCount:1,more:false,events:[{eventId:'ev-1',href:'/msa-invitations.html?org=org-a&event=ev-1&filter=follow'}]})};
  const multiInv={enabled(){},followUps:async()=>({total:5,eventCount:2,more:false,events:[{eventId:'ev-1',href:'/msa-invitations.html?org=org-a&event=ev-1&filter=follow'},{eventId:'ev-2',href:'/msa-invitations.html?org=org-a&event=ev-2&filter=follow'}]})};
  const singleRes=await buildHomeSummary({uid:'test-me',can:p=>p==='invitations:send',api:{invitations:singleInv},today:'2026-12-16',orgId:'org-a'});
  assert.deepEqual(singleRes.tasks,[{kind:'invitations-followup',count:2,more:false,href:'/msa-invitations.html?org=org-a&event=ev-1&filter=follow'}]);
  const multiRes=await buildHomeSummary({uid:'test-me',can:p=>p==='invitations:send',api:{invitations:multiInv},today:'2026-12-16',orgId:'org-a'});
  assert.deepEqual(multiRes.tasks,[{kind:'invitations-followup',count:5,more:false,href:'/msa-invitations.html?org=org-a&view=queue'}]);
  const progRes=await buildHomeSummary({uid:'test-me',can:()=>false,api:{invitations:multiInv},today:'2026-12-16',orgId:'org-a',canInvitationFollowUps:true});
  assert.equal(progRes.tasks[0].kind,'invitations-followup');
  // 409 pilot overflow is isolated so other Beranda tasks still load; 500 still surfaces.
  const overflowRes=await buildHomeSummary({uid:'test-me',can:p=>['invitations:send','office:attendance:review'].includes(p),api:{...api,invitations:{enabled(){},followUps:async()=>{throw err(409);}}},today:'2026-12-16',orgId:'org-a'});
  assert.deepEqual(overflowRes.tasks.map(t=>t.kind),['office-review']);
  await assert.rejects(buildHomeSummary({uid:'test-me',can:p=>p==='invitations:send',api:{invitations:{enabled(){},followUps:async()=>{throw err(500);}}},today:'2026-12-16',orgId:'org-a'}),e=>e.status===500);
  const noneRes=await buildHomeSummary({uid:'test-me',can:()=>false,api:{invitations:singleInv},today:'2026-12-16',orgId:'org-a'});
  assert.deepEqual(noneRes.tasks,[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOrgReport} from '../backend/msa-org-reports.mjs';

// 5A-1/D4: sections come from module aggregates (counts only), by section permission or reports:organization:read. Fictional data.
// The counting itself is tested per module in tests/emulator/msa-org-reports.test.mjs.
const month='2026-12';
const agg=counts=>({aggregate:async f=>{assert.deepEqual(f,{month});return {month,...counts};}});
const api={recap:agg({count:3}),financeReceipts:agg({approved:2,approvedTotal:75000}),financeCash:agg({funds:1,in:10000,out:4000}),
  inventoryStock:agg({pairs:2,movements:4,byUnit:[]}),volunteers:agg({distinct:3}),officeAttendance:agg({checkIns:9})};
const run=(perms,source=api)=>buildOrgReport({month,can:p=>perms.includes(p),api:source});

test('5A-1: sections follow permissions and drop the month echo',async()=>{
  const all=await run(['events:read','finance:receipts:read','finance:cash:read']);
  assert.deepEqual(all.sections,['services','receipts','cash']);
  assert.deepEqual([all.services,all.receipts,all.cash],[{count:3},{approved:2,approvedTotal:75000},{funds:1,in:10000,out:4000}]);
  assert.deepEqual((await run(['finance:cash:read'])).sections,['cash']);
  assert.deepEqual((await buildOrgReport({month,can:()=>true,api:{}})).sections,[],'switched-off modules are left out');
  const refusing={aggregate:async()=>{throw Object.assign(new Error('denied'),{status:403});}},off={aggregate:async()=>{throw Object.assign(new Error('off'),{status:503});}};
  assert.deepEqual((await run(['events:read','finance:cash:read','inventory:stock:read'],{...api,recap:refusing,inventoryStock:off})).sections,['cash'],'a refusing or switched-off module leaves its section out');
  const broken={aggregate:async()=>{throw Object.assign(new Error('broken'),{status:500});}};
  await assert.rejects(run(['events:read'],{recap:broken}),/broken/);
  assert.deepEqual((await run(['events:read'],{recap:{list:async()=>({rows:[]})}})).sections,[],'a module without aggregate() is never read through list()');
});

test('5A D4: reports:organization:read opens every section through the aggregates',async()=>{
  const r=await run(['reports:organization:read']);
  assert.deepEqual(r.sections,['services','receipts','cash','inventory','volunteers','office']);
});

test('5A D2/D3: volunteer and office sections pass counts only from the module aggregates',async()=>{
  const volunteers={aggregate:async f=>{assert.deepEqual(f,{month});return {month,distinct:3,slots:5,events:2};}};
  const trio={review:1,accepted:2,rejected:0};
  const officeAttendance={aggregate:async f=>{assert.deepEqual(f,{month});return {month,daysWithCheckIn:4,checkIns:9,present:7,review:trio,corrections:trio,leave:trio};}};
  const r=await buildOrgReport({month,can:p=>['volunteers:read','office:attendance:review'].includes(p),api:{volunteers,officeAttendance}});
  assert.deepEqual(r.sections,['volunteers','office']);
  assert.deepEqual(r.volunteers,{distinct:3,slots:5,events:2});
  assert.deepEqual(Object.keys(r.office),['daysWithCheckIn','checkIns','present','review','corrections','leave']);
  assert.deepEqual((await buildOrgReport({month,can:p=>p==='volunteers:read',api:{volunteers,officeAttendance}})).sections,['volunteers']);
});

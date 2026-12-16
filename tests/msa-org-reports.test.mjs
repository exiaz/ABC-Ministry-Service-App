import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOrgReport} from '../backend/msa-org-reports.mjs';

// 5A-1: counts only, per-section permission, blank ≠ zero, approved money only. Fictional data.
const month='2026-12',monthStart=Date.UTC(2026,11,1)-7*3600e3,monthEnd=Date.UTC(2027,0,1)-7*3600e3;
const recap={list:async f=>{assert.deepEqual(f,{year:'2026'});return {rows:[
  {date:'2026-12-03',program:'Program Fiktif A',children:20,adults:5,imported:false,team:'Nama Fiktif'},
  {date:'2026-12-10',program:'Program Fiktif A',children:null,adults:3,imported:true},
  {date:'2026-12-12',program:'Program Fiktif B',children:7,adults:null,imported:false},
  {date:'2026-11-30',program:'Program Fiktif B',children:99,adults:99,imported:false}]};}};
const receiptPages=[{receipts:[{purchaseDate:'2026-12-01',status:'approved',total:50000},{purchaseDate:'2026-12-02',status:'reconciled',total:25000},
  {purchaseDate:'2026-12-03',status:'submitted',total:1000}],nextCursor:'test-r2'},
  {receipts:[{purchaseDate:'2026-12-04',status:'rejected',total:7000},{purchaseDate:'2026-11-30',status:'approved',total:900000}],nextCursor:null}];
const financeReceipts={list:async f=>receiptPages[f.cursor?1:0]};
const inside=monthStart+3600e3,before=monthStart-1;
const financeCash={list:async f=>f.fundId?{entries:[{at:inside,direction:'out',amount:4000},{at:inside,direction:'in',amount:0},{at:inside,direction:'in',amount:10000},{at:before,direction:'in',amount:500}],nextCursor:null}
  :{funds:[{id:'test-fund'}],nextCursor:null}};
const run=perms=>buildOrgReport({month,can:p=>perms.includes(p),api:{recap,financeReceipts,financeCash},monthStart,monthEnd});

test('5A-1: sections follow permissions and hold counts only',async()=>{
  const all=await run(['events:read','finance:receipts:read','finance:cash:read']);
  assert.deepEqual(all.sections,['services','receipts','cash']);
  assert.deepEqual(all.services,{count:3,imported:1,byProgram:[{name:'Program Fiktif A',count:2},{name:'Program Fiktif B',count:1}],
    children:{total:27,recorded:2,blank:1},adults:{total:8,recorded:2,blank:1}});
  assert.deepEqual(all.receipts,{approved:2,approvedTotal:75000,waiting:1,rejected:1});
  assert.deepEqual(all.cash,{funds:1,in:10000,out:4000});
  assert.doesNotMatch(JSON.stringify(all),/Nama Fiktif/,'no person names leave the report');
  const cashOnly=await run(['finance:cash:read']);
  assert.deepEqual([cashOnly.sections,cashOnly.services,cashOnly.receipts],[['cash'],undefined,undefined]);
  assert.deepEqual((await buildOrgReport({month,can:()=>true,api:{},monthStart,monthEnd})).sections,[],'switched-off modules are left out');
  const refusing={list:async()=>{throw Object.assign(new Error('denied'),{status:403});}};
  assert.deepEqual((await buildOrgReport({month,can:()=>true,api:{recap:refusing,financeCash},monthStart,monthEnd})).sections,['cash'],'a module that refuses leaves its section out');
  const broken={list:async()=>{throw Object.assign(new Error('broken'),{status:500});}};
  await assert.rejects(buildOrgReport({month,can:()=>true,api:{recap:broken},monthStart,monthEnd}),/broken/);
});

test('5A-1b: inventory section passes the organization totals through and skips a switched-off report flag',async()=>{
  const byUnit=[{unit:'buah',received:{purchased:3,donated:0,transferred:0,other:0},issued:{distribute:1,dispose:0,transfer:0,loan:0,other:0},adjustments:{in:0,out:0},loanReturns:0}];
  const inventoryStock={list:async f=>{assert.deepEqual(f,{month});return {organizationReport:{month,pairs:2,movements:4,byUnit}};}};
  const r=await buildOrgReport({month,can:p=>p==='inventory:stock:read',api:{inventoryStock},monthStart,monthEnd});
  assert.deepEqual([r.sections,r.inventory],[['inventory'],{pairs:2,movements:4,byUnit}]);
  const off={list:async()=>{throw Object.assign(new Error('off'),{status:503});}};
  assert.deepEqual((await buildOrgReport({month,can:()=>true,api:{inventoryStock:off},monthStart,monthEnd})).sections,[]);
});

test('5A D2/D3: volunteer and office sections pass counts only from the module aggregates',async()=>{
  const volunteers={aggregate:async f=>{assert.deepEqual(f,{month});return {month,distinct:3,slots:5,events:2};}};
  const trio={review:1,accepted:2,rejected:0};
  const officeAttendance={aggregate:async f=>{assert.deepEqual(f,{month});return {month,daysWithCheckIn:4,checkIns:9,present:7,review:trio,corrections:trio,leave:trio};}};
  const r=await buildOrgReport({month,can:p=>['volunteers:read','office:attendance:review'].includes(p),api:{volunteers,officeAttendance},monthStart,monthEnd});
  assert.deepEqual(r.sections,['volunteers','office']);
  assert.deepEqual(r.volunteers,{distinct:3,slots:5,events:2});
  assert.deepEqual(Object.keys(r.office),['daysWithCheckIn','checkIns','present','review','corrections','leave']);
  assert.deepEqual((await buildOrgReport({month,can:p=>p==='volunteers:read',api:{volunteers,officeAttendance},monthStart,monthEnd})).sections,['volunteers']);
});

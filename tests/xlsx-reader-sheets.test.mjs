import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWorkbook} from '../xlsx.js';
import {readWorkbook} from '../xlsx-reader.js';
import {parseWorkbookXml} from '../backend/workbook-xml.mjs';

const read=async(sheets,extra={})=>readWorkbook(await buildWorkbook([],{sheets}),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true,...extra});
const sheet=(name,rows,hidden=false)=>({name,rows,hidden});

test('allSheets returns every tab with its hidden flag and rows',async()=>{
  const out=await read([sheet('Natal 2025',[['Tanggal','Tempat'],['01/12/2025','Gereja Contoh']]),sheet('pelayanan 2023',[['Tanggal'],['02/12/2023']],true)]);
  assert.deepEqual(out.sheets.map(s=>[s.name,s.hidden,s.rows.length]),[['Natal 2025',false,2],['pelayanan 2023',true,2]]);
  assert.equal(out.sheets[0].rows[1][1].value,'Gereja Contoh');
});
test('single-sheet mode is unchanged',async()=>{
  const out=await readWorkbook(await buildWorkbook([['a'],['b']]),{parseXml:parseWorkbookXml});
  assert.equal(out.rows.length,2);assert.ok(out.sheetName);
});
test('a wide tab does not stop the reading of all tabs; one tab keeps its limit',async()=>{
  const wide=[Array.from({length:60},(_,i)=>'k'+i)];
  assert.equal((await read([sheet('Kehadiran',wide),sheet('Lain',[['a']])])).sheets[0].rows[0].length,50);
  await assert.rejects(readWorkbook(await buildWorkbook(wide),{parseXml:parseWorkbookXml}),/Maksimal 50 kolom/);
});
test('limits reject the whole file instead of truncating',async()=>{
  const rows=n=>Array.from({length:n},(_,i)=>['r'+i]);
  await assert.rejects(read([sheet('A',rows(5)),sheet('B',rows(5))],{maxRows:9}),/Maksimal 9 baris/);
  assert.equal((await read([sheet('A',rows(5)),sheet('B',rows(5))],{maxRows:10})).sheets.length,2);
  await assert.rejects(read([sheet('A',rows(1)),sheet('B',rows(1)),sheet('C',rows(1))],{maxSheets:2}),/Maksimal 2 tab/);
  await assert.rejects(read([sheet('A',rows(50))],{maxBytes:100}),/maksimal 1 MB/);
});

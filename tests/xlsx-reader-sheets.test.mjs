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
test('each row keeps the number the spreadsheet shows, also when the file leaves blank rows out',async()=>{
  const file=await buildWorkbook([],{sheets:[sheet('A',[['a'],[],[],['b'],['c']])]}),load=edit=>readWorkbook(file,{parseXml:text=>parseWorkbookXml(edit(text)),cellTypes:true,allSheets:true});
  const gaps=(await load(text=>text.replace(/<row r="\d+"><\/row>/g,''))).sheets[0];assert.deepEqual([gaps.rows.map(r=>r[0].value),gaps.numbers],[['a','b','c'],[1,4,5]]);
  // Without numbers, or with numbers that repeat, they still rise.
  assert.deepEqual((await load(text=>text.replace(/<row r="\d+"/g,'<row'))).sheets[0].numbers,[1,2,3,4,5]);
  assert.deepEqual((await load(text=>text.replace(/<row r="\d+"/g,'<row r="2"'))).sheets[0].numbers,[2,3,4,5,6]);
  // A number beyond the last row of a sheet is not a row number; used as is, the rows after it would share one number.
  assert.deepEqual((await load(text=>text.replace('<row r="2"','<row r="9007199254740991"'))).sheets[0].numbers,[1,2,3,4,5]);
});
test('single-sheet mode keeps rows, sheetName and spreadsheet row numbers',async()=>{
  const out=await readWorkbook(await buildWorkbook([['a'],['b']]),{parseXml:parseWorkbookXml});
  assert.equal(out.rows.length,2);assert.ok(out.sheetName);assert.deepEqual(out.numbers,[1,2]);
  const sparse=await readWorkbook(await buildWorkbook([['a'],[],[],['b']]),{parseXml:text=>parseWorkbookXml(text.replace(/<row r="\d+"><\/row>/g,'')),cellTypes:true});
  assert.deepEqual([sparse.rows.map(r=>r[0].value),sparse.numbers],[['a','b'],[1,4]]);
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

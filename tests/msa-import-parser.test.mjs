import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWorkbook} from '../xlsx.js';
import {readWorkbook} from '../xlsx-reader.js';
import {parseWorkbookXml} from '../backend/workbook-xml.mjs';
import {historyHeaders} from '../backend/msa-sheet-templates.mjs';
import {columnIds,parseHistoryWorkbook,parseDate,parseTime,derivePeriod} from '../backend/msa-import-parser.mjs';

const line=o=>columnIds.map(id=>o[id]??'');
const sheet=(name,rows,hidden=false)=>({name,rows,hidden});
const load=async(sheets)=>parseHistoryWorkbook(await readWorkbook(await buildWorkbook([],{sheets}),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true}));
const good={service_date:'01/12/2025',organization_name:'Gereja Contoh',program_name:'Natal',service_name:'Natal Contoh',partner_name:'Gereja Contoh',children_count:40,adults_count:'12',documentation_url:'https://example.test/foto',partner_contact:'Kontak Fiktif 0800000'};

test('columnIds follow the template header order',()=>assert.equal(columnIds.length,historyHeaders.length));
test('parses a clean riwayat-v2 row, keeps contact apart, derives the period',async()=>{
  const out=await load([sheet('Riwayat',[historyHeaders,line(good)])]);
  const r=out.tabs[0].rows[0];
  assert.equal(out.tabs[0].kind,'riwayat');assert.equal(r.status,'baru');
  assert.equal(r.event.service_date,'2025-12-01');assert.equal(r.event.period,'Natal 2025');
  assert.equal(r.event.children_count,40);assert.equal(r.event.adults_count,12);
  assert.equal(r.contact,'Kontak Fiktif 0800000');assert.equal('partner_contact' in r.event,false);
});
test('hidden tab is skipped by default, attendance matrix and unknown tabs are refused',async()=>{
  const out=await load([sheet('Riwayat',[historyHeaders,line(good)]),sheet('pelayanan 2023',[historyHeaders,line({...good,service_date:'02/12/2023'})],true),sheet('Absen',[['No','Nama','Okt','TOTAL'],['1','Anak Fiktif','1','1']]),sheet('Lain',[['x','y']])]);
  assert.deepEqual(out.tabs.map(t=>[t.kind,t.skipped,t.reason]),[['riwayat',false,null],['riwayat',true,'hidden'],['matrix',false,'attendance-matrix'],['unknown',false,'no-header']]);
  assert.equal(out.tabs[1].rows.length,0);
});
test('errors are explicit: bad date, count, url, too long, missing name; nothing is truncated',async()=>{
  const short=await load([sheet('R',[historyHeaders,line({...good,service_name:'X'}),line({...good,service_date:'03/12/2025',theme:'Baris\nkedua'})])]);
  assert.deepEqual(short.tabs[0].rows.map(r=>r.errors.map(e=>e.code)),[['text-too-short'],['text-invalid']]);
  const bad=line({...good,service_date:'31/02/2025',children_count:-3,adults_count:'abc',documentation_url:'javascript:alert(1)',service_name:'x'.repeat(121)});
  const none=line({...good,service_name:''});
  const out=await load([sheet('Riwayat',[historyHeaders,bad,none])]);
  const [a,b]=out.tabs[0].rows;
  assert.equal(a.status,'galat');assert.deepEqual(a.errors.map(e=>e.code).sort(),['count-invalid','count-invalid','date-invalid','text-too-long','url-invalid']);
  assert.deepEqual(b.errors,[{column:'service_name',code:'required'}]);
});
test('missing date and period mismatch need review; empty participants stay null',async()=>{
  const out=await load([sheet('R',[historyHeaders,line({...good,service_date:'',children_count:''}),line({...good,service_date:'05/12/2025',period:'Natal 2024',service_name:'Natal B',partner_name:'Lain'})])]);
  const [a,b]=out.tabs[0].rows;
  assert.equal(a.status,'perlu-ditinjau');assert.equal(a.event.children_count,null);assert.equal(a.event.period,null);
  assert.equal(b.status,'perlu-ditinjau');assert.deepEqual(b.review,[{column:'period',code:'period-mismatch'}]);
});
test('a count typed as text with a separator is refused, never read as another number',async()=>{
  const count=async value=>{const r=(await load([sheet('R',[historyHeaders,line({...good,children_count:value})])])).tabs[0].rows[0];return r.errors[0]?.code??r.event.children_count;};
  assert.deepEqual([await count(1000),await count('1000'),await count('1.000'),await count('1.0'),await count('1.500'),await count('1,000')],[1000,1000,'count-invalid','count-invalid','count-invalid','count-invalid']);
});
test('rows carry the spreadsheet row number when the file leaves blank rows out',async()=>{
  const file=await buildWorkbook([],{sheets:[sheet('R',[historyHeaders,[],line(good),[],[],line({...good,service_date:'2/2/2026',service_name:''})])]});
  const out=parseHistoryWorkbook(await readWorkbook(file,{parseXml:text=>parseWorkbookXml(text.replace(/<row r="\d+"><\/row>/g,'')),cellTypes:true,allSheets:true}));
  assert.deepEqual(out.tabs[0].rows.map(r=>[r.row,r.status]),[[3,'baru'],[6,'galat']]);
});
test('duplicates by date and place within a tab, across tabs and against existing keys',async()=>{
  const row=line(good);
  const out=await load([sheet('A',[historyHeaders,row,row]),sheet('B',[historyHeaders,row])]);
  assert.deepEqual(out.tabs.flatMap(t=>t.rows.map(r=>r.status)),['baru','duplikat','duplikat']);
  assert.equal(out.summary.duplikat,2);
  const wb=await readWorkbook(await buildWorkbook([],{sheets:[sheet('A',[historyHeaders,row])]}),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true});
  const existing=parseHistoryWorkbook(wb,{existingKeys:new Set(['2025-12-01|gereja contoh'])});
  assert.equal(existing.tabs[0].rows[0].status,'duplikat');
});
test('date, time and period helpers',()=>{
  assert.deepEqual(parseDate({type:'n',value:'45992'}),{value:'2025-12-01'});
  assert.deepEqual(parseDate({type:'s',value:'1/2/2025'}),{value:'2025-02-01'});
  assert.equal(parseDate({type:'s',value:'2025-02-01'}).error,'date-invalid');
  assert.deepEqual(parseDate({type:'formula',cachedType:'n',value:'45992'}),{value:'2025-12-01'});
  assert.deepEqual(parseDate({type:'formula',cachedType:'s',value:'01/12/2025'}),{value:'2025-12-01'});
  assert.deepEqual(parseTime({type:'n',value:'0.5'}),{value:'12:00'});
  assert.deepEqual(parseTime({type:'formula',cachedType:'n',value:'0.5'}),{value:'12:00'});
  assert.deepEqual(parseTime({type:'formula',cachedType:'str',value:'09:30'}),{value:'09:30'});
  assert.equal(parseTime({type:'n',value:'1'}).error,'time-invalid');
  assert.deepEqual(parseTime({type:'s',value:'9:30'}),{value:'09:30'});
  assert.deepEqual(derivePeriod('2026-01-10','Natal'),{value:'Natal 2025'});
  assert.equal(derivePeriod('2026-03-10','Natal').review,'period-natal-month');
  assert.equal(derivePeriod('2025-08-01','ABC Goes to School').value,'TA 2025/2026');
  assert.equal(derivePeriod('2026-02-01','Goes to School').value,'TA 2025/2026');
  assert.equal(derivePeriod('2026-02-01','Pojok Ceria').value,'2026');
});
test('a service noted as cancelled needs a choice and does not make its replacement a duplicate',async()=>{
  const day={...good,location:'Aula Fiktif'},rows=[line({...day,notes:'Dibatalkan. Hujan'}),line({...day,service_name:'Pengganti'}),line({...day,service_name:'Kembar'})];
  const [batal,ganti,kembar]=(await load([sheet('Riwayat',[historyHeaders,...rows])])).tabs[0].rows;
  assert.equal(batal.status,'perlu-ditinjau');assert.deepEqual(batal.review,[{column:'notes',code:'cancelled'}]);assert.equal(ganti.status,'baru');assert.equal(kembar.status,'duplikat');
  const tabs=(await load([sheet('Satu',[historyHeaders,rows[0]]),sheet('Dua',[historyHeaders,rows[1]])])).tabs;assert.deepEqual(tabs.map(t=>t.rows[0].status),['perlu-ditinjau','baru']);
});

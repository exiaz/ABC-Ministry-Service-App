import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildWorkbook} from '../xlsx.js';
import {readWorkbook} from '../xlsx-reader.js';
import {parseWorkbookXml} from '../backend/workbook-xml.mjs';
import {buildMsaTemplate,templateSheets,historyHeaders,columnName} from '../backend/msa-sheet-templates.mjs';

async function parts(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer),decoder=new TextDecoder(),files=new Map();
  let at=0;
  while(view.getUint32(at,true)===0x04034b50){
    const size=view.getUint32(at+18,true),n=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),start=at+30+n+extra;
    const name=decoder.decode(bytes.slice(at+30,at+30+n)),xml=decoder.decode(bytes.slice(start,start+size));
    parseWorkbookXml(xml);files.set(name,xml);at=start+size;
  }
  return files;
}

test('Multi-sheet XLSX preserves literal text, typed cells, relationships and print settings',async()=>{
  const blob=buildWorkbook([],{definedNames:{Choices:"'Pilihan'!$A$1:$A$10"},sheets:[
    {name:'Fiktif',rows:[['001','=1+1',3,false,new Date('2026-11-15T00:00:00Z'),{formula:'SUM(C1,2)'}]],formats:[{range:'E1',format:'date'}],freeze:{rows:1,columns:2},widths:[20,25,12,12,16,20],validations:[{range:'A2:A9',type:'list',values:'Choices'}],print:{area:'A1:F9',repeatRows:'$1:$1',orientation:'landscape'}},
    {name:'Pilihan',hidden:true,rows:[['Aktif']]}
  ]});
  const files=await parts(blob),main=files.get('xl/worksheets/sheet1.xml'),workbook=files.get('xl/workbook.xml');
  assert.equal(files.size,7);
  assert.match(main,/<c r="A1"[^>]*t="inlineStr"/);
  assert.match(main,/>=1\+1<\/t>/);
  assert.match(main,/<c r="C1"[^>]*><v>3<\/v>/);
  assert.match(main,/<c r="D1"[^>]*t="b"><v>0<\/v>/);
  assert.match(main,/<c r="E1" s="1"><v>46341<\/v>/);
  assert.match(main,/<f>SUM\(C1,2\)<\/f>/);
  assert.match(main,/xSplit="2" ySplit="1" topLeftCell="C2"/);
  assert.match(main,/<formula1>Choices<\/formula1>/);
  assert.match(main,/paperSize="9" orientation="landscape" fitToWidth="1"/);
  assert.match(workbook,/&apos;Fiktif&apos;!\$A\$1:\$F\$9/);
  assert.match(workbook,/_xlnm.Print_Titles/);
  assert.match(files.get('xl/_rels/workbook.xml.rels'),/worksheets\/sheet2.xml/);
  await assert.rejects(readWorkbook(blob,{parseXml:parseWorkbookXml}),/formula/);
});

test('XLSX rejects invalid names, cell types and non-finite values',()=>{
  for(const sheets of [[],[{name:'x',rows:[],hidden:true}],[{name:'x',rows:[]},{name:'X',rows:[]}],[{name:'a/b',rows:[]}],[{name:'x',rows:[[NaN]]}],[{name:'x',rows:[[{formula:''}]]}],[{name:'x',rows:[[new Date('invalid')]]}]])assert.throws(()=>buildWorkbook([],{sheets}));
});

test('Template CLI generates all three files and refuses to overwrite an existing output',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'test-msa-template-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const script=new URL('../generate-msa-templates.mjs',import.meta.url);
  const first=spawnSync(process.execPath,[fileURLToPath(script),directory],{encoding:'utf8',windowsHide:true});
  assert.equal(first.status,0,first.stderr);
  const original=await readFile(join(directory,'msa-planning-v2.xlsx'));
  const second=spawnSync(process.execPath,[fileURLToPath(script),directory],{encoding:'utf8',windowsHide:true});
  assert.notEqual(second.status,0);
  assert.match(second.stderr,/EEXIST/);
  assert.deepEqual(await readFile(join(directory,'msa-planning-v2.xlsx')),original);
  for(const kind of ['planning','history','attendance'])assert.ok((await readFile(join(directory,`msa-${kind}-v2.xlsx`))).length>1000);
});

test('All three templates package valid XML and preserve cross-workbook schema',async()=>{
  for(const kind of ['planning','history','attendance']){
    const spec=templateSheets(kind),files=await parts(buildMsaTemplate(kind));
    assert.doesNotMatch(JSON.stringify(spec),/\bBL-\d{3}\b/);
    assert.equal(files.size,spec.sheets.length+5);
    assert.equal(spec.schemaVersion,'sheets-v1');
    assert.ok(spec.sheets.find(s=>s.name==='DAFTAR').hidden);
    assert.match(files.get('xl/workbook.xml'),/fullCalcOnLoad="1"/);
    for(const [i,s] of spec.sheets.entries()){
      const xml=files.get(`xl/worksheets/sheet${i+1}.xml`);
      assert.ok(xml.includes('<sheetData>'),s.name);
      for(const f of parseWorkbookXml(xml).getElementsByTagNameNS('*','f'))assert.ok(f.textContent.split('"').every((part,i)=>i%2||!part.includes(';')),s.name);
    }
  }
  const plan=templateSheets('planning'),history=templateSheets('history'),attendance=templateSheets('attendance');
  assert.deepEqual(plan.sheets.find(s=>s.name==='REKAP').rows[16],historyHeaders);
  assert.deepEqual(history.sheets.find(s=>s.name==='Riwayat').rows[0].slice(0,23),historyHeaders);
  assert.deepEqual(plan.sheets.find(s=>s.name==='DAFTAR').rows[0].slice(10,33),historyHeaders);
  const rundown=plan.sheets.find(s=>s.name==='RUNDOWN');
  assert.match(rundown.rows[84][8].formula,/SUMIFS/);
  assert.match(rundown.rows[84][8].formula,/"<"&A85/);
  assert.equal(rundown.rows.length,1008);
  assert.equal(rundown.headerRow,8);
  assert.deepEqual(rundown.rows[7].slice(0,11),['URUT','AGENDA','BREAKDOWN / INSTRUKSI DETAIL','PIC','SUPPORT','MENIT','NEEDS / PERLENGKAPAN','FIELD CUE / TRANSISI','MULAI AUTO','SELESAI AUTO','BRIEF SESI']);
  const field=plan.sheets.find(s=>s.name==='FIELD');
  assert.equal(field.headerRow,7);
  assert.equal(field.rows[6].length,7);
  assert.deepEqual(field.hiddenColumns,[7]);
  assert.match(field.rows[7][7].formula,/SMALL\(RUNDOWN!\$R\$9:\$R\$1008/);
  assert.match(field.rows[7][4].formula,/Pojok Ceria/);
  assert.match(field.rows[7][4].formula,/Mentoring/);
  // &"" keeps an empty brief empty; a formula shows an empty cell as 0.
  assert.match(field.rows[7][4].formula,/="",INDEX\(RUNDOWN!C\$9:C\$1008,\$H8\)&"",/);
  assert.match(rundown.rows[8][17].formula,/Dilewati/);
  assert.match(rundown.rows[8][8].formula,/RINGKASAN!\$B\$22/);
  // Start times and the service total follow the PERSIAPAN column (old: the agenda name "Persiapan Tim").
  assert.equal(rundown.rows[7][18],'PERSIAPAN');assert.match(rundown.rows[8][18].formula,/B9="Persiapan Tim","Ya"/);
  assert.match(rundown.rows[8][8].formula,/IF\(S9="Ya"/);assert.doesNotMatch(rundown.rows[8][8].formula,/Persiapan Tim/);
  assert.match(plan.sheets.find(s=>s.name==='RINGKASAN').rows[28][1].formula,/RUNDOWN!S9:S1008,"<>Ya"/);
  assert.match(rundown.rows[8][10].formula,/KELOMPOK!\$E\$4:\$E\$103/);
  assert.match(plan.sheets.find(s=>s.name==='RINGKASAN').rows[30][1].formula,/LEN\(RUNDOWN!B9:B1008\)/);
  const choices=plan.sheets.find(s=>s.name==='DAFTAR');
  assert.equal(choices.rows[1][33],'Persiapan Tim');
  assert.equal(choices.rows[1][34],30);
  assert.equal(choices.rows[8][35],'Bagi Kelas Kecil');
  assert.equal(choices.rows[9][35],'Mentoring');
  const planned=await parts(buildMsaTemplate('planning'));
  assert.match(planned.get('xl/worksheets/sheet4.xml'),/<col min="8" max="8"[^>]*hidden="1"/);
  const matrix=attendance.sheets.find(s=>s.name==='Absen Pacar Keling');
  assert.equal(columnName(111),'DH');
  assert.match(matrix.rows[5][5].formula,/ISNUMBER\(\$I\$5:\$DH\$5\)/);
  assert.match(matrix.rows[5][5].formula,/\$I\$3:\$DH\$3<>""/);
  assert.ok(!matrix.rows.slice(5).some(row=>row[0]||row[1]));
  assert.equal(matrix.validations.find(v=>v.type==='boolean').range,'I6:DH305');
  assert.throws(()=>templateSheets('unknown'));
});

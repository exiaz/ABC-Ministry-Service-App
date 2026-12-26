import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCells,parseRundownSheet,mergeSheet} from '../rundown-sheet.js';
import {readRundownSheet,sheetLink} from '../backend/msa-sheet-source.mjs';

// Layout of the team's MASTER / FIELD tabs with fictional names only.
const MASTER=`ABC MOVEMENT / GOES TO SCHOOL,,,,,,,,,,,,,,,,,,
MASTER RUNDOWN | SEKOLAH FIKTIF (29 JAN 2027),,,,,,,,,,,,PANEL RAPAT,,,,,PENGATURAN WAKTU,
Tanggal,29 Jan 2027,,Sekolah,SEKOLAH FIKTIF,,,Status,REVIEW,,,,,,,,,Prepare sampai,Welcoming
Tema,Tema Fiktif,,Ayat,Lukas 1:1-2,,,,,,,,,,,,,,
Mulai pelayanan,09:00,"Total pelayanan: 40 menit
Selesai: 09:40",Timekeeper,,,,Perhatikan,,,,,,,,,,,
Berangkat,08:30,,,,,,,,,,,,,,,,,
PIC,,,Dokumentasi,Kak Foto,,,Anggota tim,,,,,,,,,,,
NO. AUTO,AGENDA,BREAKDOWN,PIC,SUPPORT,MENIT,PERLENGKAPAN,CUE / TRANSISI,MULAI AUTO,SELESAI AUTO,BRIEF SESI,,CEK PER SESI,STATUS,,PILIHAN AGENDA,,,
1,Persiapan Tim,Rapikan ruang,ALL,,20,"Sound, mic",,08:30,08:50,Cek alat,,OK,Approved,,Persiapan Tim,,CARA GANTI,
2,Welcoming,,ALL,,10,,,08:50,09:00,Sambut anak,,OK,Approved,,Welcoming,,,
3,PAW,,"WL : Kak A & Kak B, Gitar : Kak C",,10,Gitar,,09:00,09:10,,,OK,,,Games,,,
,Games,,Kak A,,15,,,,,,,OK,Skip,,PAW,,,
4,Mentoring,,MENTOR,Kak D,30,,Mentor ke kelompok,09:10,09:40,"Hosea (Kak A) | Amos (Kak B)
Obaja (Kak C)",,OK,Approved,,Mentoring,,,
,,,,,,,,,,Teks tanpa agenda,,,Approved,,,,,
,,,,,,,,,,,,,,,Penutup,,,
PERSIAPAN BARANG,,,,,,,,KELOMPOK & MENTOR,,,,,,,,,,
NO,BARANG / KEPERLUAN,,PREPARE,,SIAP,BRING / TRANSPORT,,KELOMPOK,,,MENTOR,,,,,,,
1,"Sound, kabel",,Kak A,,TRUE,Kak B,,Hosea,,,Kak A,,,,,,,
2,,,,,FALSE,,,Amos,,,Kak B,,,,,,,
EVALUASI PELAYANAN | SEKOLAH FIKTIF,,,,,,,,,,,,,,,,,,
NO,ASPEK,,CATATAN EVALUASI,,,,TINDAK LANJUT,,,,,,,,,,,
1,Waktu,,Mundur 5 menit,,,,Mulai lebih awal,,,,,,,,,,,
2,,,,,,,,,,,,,,,,,,`;
const FIELD=`ABC MOVEMENT / GOES TO SCHOOL,,,,,,,PENGATURAN SUMBER FIELD,
FIELD RUNDOWN | SEKOLAH FIKTIF (29 JAN 2027),,,,,,,Sumber Master,SEKOLAH MASTER
Tema: Tema Fiktif | Lukas 1:1-2,,,,,Status: REVIEW,,,
Mulai: 09:00   |   Total pelayanan: 40 menit   |   Selesai: 09:40   |   Berangkat Castle: 08:30,,,,,,,,
PIC: Belum diisi   |   Dokumentasi: Belum diisi   |   Tim: Belum diisi,,,,,,,,
,,,,,,,,
MULAI,SELESAI,MENIT,AGENDA,BREAKDOWN,PIC,CUE / TRANSISI,,
08:30,08:50,20,Persiapan Tim,Cek alat,ALL,,,
08:50,09:00,10,Welcoming,Sambut anak,ALL,,,
09:00,09:10,10,PAW,,Kak A,,,
,,,NOTE,Baju merah,,,,`;
const read=t=>parseRundownSheet(parseCells(t));
const empty=()=>({header:{},prep:null,items:[],groups:[],supplies:[],evaluation:[]});
const counter=()=>{let n=0;return ()=>'new-'+(++n);};

test('MASTER tab: agenda, times, status, supplies, groups and evaluation',()=>{
  const s=read(MASTER);
  assert.equal(s.kind,'master');assert.equal(s.date,'2027-01-29');assert.equal(s.start,'09:00');assert.equal(s.prepIndex,1);
  assert.deepEqual(s.header,{verse:'Lukas 1:1-2',notice:'',departureTime:'08:30',timekeeper:'',documentation:'Kak Foto'});
  assert.deepEqual(s.items.map(i=>[i.agenda,i.minutes,i.approval]),[['Persiapan Tim',20,'approved'],['Welcoming',10,'approved'],['PAW',10,'pending'],['Games',15,'skipped'],['Mentoring',30,'approved']]);
  assert.deepEqual(s.items[2].pics,['WL : Kak A & Kak B','Gitar : Kak C']);assert.equal(s.items[4].brief,'Hosea (Kak A) | Amos (Kak B)\nObaja (Kak C)');
  assert.deepEqual(s.supplies,[{item:'Sound, kabel',preparedBy:'Kak A',ready:true,broughtBy:'Kak B'}]);
  assert.deepEqual(s.groups,[{name:'Hosea',mentor:'Kak A'},{name:'Amos',mentor:'Kak B'}]);
  assert.deepEqual(s.evaluation,[{aspect:'Waktu',note:'Mundur 5 menit',followUp:'Mulai lebih awal'}]);
});
test('FIELD tab: header line, preparation from the clock, note row; pasted TSV gives the same result',()=>{
  const s=read(FIELD);
  assert.equal(s.kind,'field');assert.equal(s.master,'SEKOLAH MASTER');assert.equal(s.prepIndex,1);assert.equal(s.items.length,3);
  assert.deepEqual(s.header,{verse:'Lukas 1:1-2',notice:'Baju merah',departureTime:'08:30',timekeeper:'',documentation:''});
  const tsv=parseCells(MASTER).map(r=>r.map(c=>/\n/.test(c)?'"'+c+'"':c).join('\t')).join('\r\n');
  assert.deepEqual(read(tsv),read(MASTER));
});
test('unknown layout and empty tab are refused; long text is cut and counted',()=>{
  assert.throws(()=>read('Tema,Natal,Needs,PIC,Durasi\nPersiapan,x,y,z,10'),/tidak dikenali/);
  assert.throws(()=>read('MULAI,SELESAI,MENIT,AGENDA,BREAKDOWN,PIC\n,,,,,'),/belum berisi agenda/);
  const s=read('MULAI,SELESAI,MENIT,AGENDA,BREAKDOWN,PIC\n08:00,08:10,10,'+'a'.repeat(90)+',,X');assert.equal(s.items[0].agenda.length,80);assert.equal(s.cuts,1);
});
test('merge keeps IDs and MSA-only values, follows the sheet order, and is stable on a second pull',()=>{
  const first=mergeSheet(empty(),read(MASTER),counter());
  assert.equal(first.report.added.length,5);assert.equal(first.doc.prep,first.doc.items[1].key);
  const stored={...first.doc,header:{...first.doc.header,departurePlace:'Castle'},items:first.doc.items.map((i,n)=>({...i,key:'item-'+n,pics:i.pics.map(p=>p.label==='Kak A'?{...p,membershipId:'m1'}:p)})),groups:first.doc.groups.map((g,n)=>({...g,id:'grp-'+n}))};stored.prep='item-1';
  const again=mergeSheet(stored,read(MASTER),counter());
  assert.deepEqual(again.report,{added:[],changed:[],removed:[],moved:false,other:false});
  assert.deepEqual(again.doc.items.map(i=>i.key),['item-0','item-1','item-2','item-3','item-4']);assert.equal(again.doc.items[3].pics[0].membershipId,'m1');
  assert.deepEqual(again.doc.groups.map(g=>g.id),['grp-0','grp-1']);assert.equal(again.doc.header.departurePlace,'Castle');
  // FIELD has no support, status, supplies or groups: those stay. Items that are gone from the tab are reported as removed.
  const field=mergeSheet(stored,read(FIELD),counter());
  assert.equal(field.doc.items[0].detail,'Rapikan ruang');assert.equal(field.doc.items[0].approval,'approved');assert.equal(field.doc.groups.length,2);assert.equal(field.doc.supplies.length,1);
  assert.deepEqual(field.report.removed,['Games','Mentoring']);assert.deepEqual(field.report.changed,['PAW']);
});

const URL_FIELD='https://docs.google.com/spreadsheets/d/FictionalSheet_0123456789/edit?gid=11#gid=11';
const csv=t=>new Response(t,{headers:{'content-type':'text/csv; charset=utf-8'}});
const move=to=>new Response(null,{status:307,headers:{location:to}});
test('a column that the tab does not have keeps the MSA value; the exported FIELD header is read as the brief',()=>{
  const stored=mergeSheet(empty(),read(MASTER),counter()).doc,rows='08:30,08:50,20,Persiapan Tim,Bawa sound,ALL\n09:00,09:10,10,PAW,Naikkan pujian,Kak A';
  const brief=d=>d.items.map(i=>i.brief);
  assert.deepEqual(brief(mergeSheet(stored,read('MULAI,SELESAI,MENIT,AGENDA,DETAILS / TOOLS,PIC\n'+rows),counter()).doc),['Bawa sound','Naikkan pujian']);
  const none=mergeSheet(stored,read('MULAI,SELESAI,MENIT,AGENDA,PIC\n08:30,08:50,20,Persiapan Tim,ALL\n10:00,10:05,5,Doa Baru,Kak B'),counter()).doc;
  assert.deepEqual(none.items.map(i=>[i.agenda,i.brief,i.cue]),[['Persiapan Tim','Cek alat',''],['Doa Baru','','']]);
  const master=mergeSheet(stored,read('AGENDA,PIC,MENIT,STATUS\nPersiapan Tim,ALL,20,Approved'),counter()).doc.items[0];
  assert.deepEqual([master.brief,master.detail,master.needs],['Cek alat','Rapikan ruang','Sound, mic']);
});
test('a service past midnight: only the rows above the start of the service are preparation',()=>{
  const night=read('Mulai: 22:00 | Berangkat: 20:30\nMULAI,SELESAI,MENIT,AGENDA,BREAKDOWN,PIC\n20:30,22:00,90,Persiapan,,ALL\n22:00,00:00,120,Ibadah,,Kak A\n00:00,00:30,30,Doa tahun baru,,Kak B');
  assert.equal(night.start,'22:00');assert.equal(night.prepIndex,0);
});
test('the PERSIAPAN column of the MSA workbook decides the preparation, not the start times',()=>{
  const tab=marks=>[['Mulai pelayanan','09:00'],['URUT','AGENDA','PIC','MENIT','MULAI AUTO','STATUS','PERSIAPAN'],...['08:30','09:00','09:00'].map((start,i)=>[String(i+1),'Agenda '+i,'','10',start,'Draf',marks[i]])];
  assert.equal(parseRundownSheet(tab(['Ya','Ya','Tidak'])).prepIndex,1);assert.equal(parseRundownSheet(tab(['Tidak','Tidak','Tidak'])).prepIndex,-1);
  assert.equal(parseRundownSheet(tab(['','',''])).prepIndex,0,'without values the start times still decide');
});
test('sheet link: only a Google Sheets tab link is accepted',()=>{
  assert.equal(sheetLink(URL_FIELD).url,'https://docs.google.com/spreadsheets/d/FictionalSheet_0123456789/edit#gid=11');
  for(const bad of ['http://docs.google.com/spreadsheets/d/FictionalSheet_0123456789/edit#gid=1','https://docs.google.com.evil.test/spreadsheets/d/FictionalSheet_0123456789/edit#gid=1','https://evil.test/?u=https://docs.google.com/spreadsheets/d/FictionalSheet_0123456789/edit#gid=1','https://docs.google.com/spreadsheets/d/FictionalSheet_0123456789/edit',null])assert.throws(()=>sheetLink(bad),e=>e.status===400);
});
test('reader follows Google redirects only, prefers the MASTER named by FIELD, and falls back to FIELD',async()=>{
  const calls=[],page='items.push({name: "SEKOLAH MASTER", pageUrl: "https:\\/\\/docs.google.com\\/x&gid=22", gid: "22",initialSheet: 1});';
  const google=preview=>async url=>{calls.push(url.hostname);if(url.hostname==='docs.google.com'&&url.pathname.endsWith('/export'))return move('https://doc-0k-sheets.googleusercontent.com/export/'+url.searchParams.get('gid'));if(url.pathname.endsWith('/htmlview'))return preview();return csv(url.pathname.endsWith('/22')?MASTER:FIELD);};
  assert.equal((await readRundownSheet(URL_FIELD,{fetcher:google(()=>new Response(page))})).sheet.kind,'master');
  assert.equal((await readRundownSheet(URL_FIELD,{fetcher:google(()=>new Response('',{status:500}))})).sheet.kind,'field');
  assert.ok(calls.every(h=>h==='docs.google.com'||h.endsWith('.googleusercontent.com')));
  const refused=async(fetcher,status)=>assert.rejects(readRundownSheet(URL_FIELD,{fetcher}),e=>e.status===status);
  for(const to of ['https://accounts.google.com/login','http://doc.googleusercontent.com/x','https://127.0.0.1/x','https://evilgoogleusercontent.com/x']){let n=0;await refused(async()=>{n++;return move(to);},409);assert.equal(n,1);}
  await refused(async()=>new Response('<html>',{headers:{'content-type':'text/html'}}),409);
  await refused(async()=>csv('x'.repeat(1024*1024+1)),409);
  await refused(async()=>{throw new TypeError('offline');},502);
});

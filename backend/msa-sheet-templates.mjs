// Shared template specification. See docs/msa-plan/schema-sheets-v1.md.
import {buildWorkbook} from '../xlsx.js';

export const schemaVersion='sheets-v1';
export const historyHeaders=['Tanggal','Jam mulai','Organisasi','Program','Periode','Nama pelayanan','Mitra / yang mengundang','PIC mitra (kontak)','Lokasi','Tema','Cerita panggung boneka','Jenis kegiatan','PIC ABC','Tim','Jumlah tim','Peserta anak','Peserta dewasa','Dokumentasi','Tautan workbook','Catatan','ID event MSA','Keterangan jam','ID sesi'];
export const organizations=['ABC Movement','Yayasan Anak Bintang Cemerlang'];
export const programs=['Goes to School','Pojok Ceria','Natal','Bangkit Indonesia','Mission Trip','Pelayanan Khusus'];
export const locations=['Pacar Keling','Airlangga','Kertajaya','Pojok Ceria Bulak'];
// Editable starting points from the user-selected MASTER tabs, not mandatory program rules.
const gtsAgenda=['Persiapan Tim','Welcoming','PAW','Activity','Firman Tuhan','Mentoring','Ayat Hafalan','Birthday Party','Penutup'];
const gtsMinutes=[30,15,10,15,20,15,5,5,5];
const pokcerAgenda=['Persiapan Tim','Welcoming','PAW','Senam Bersama','Ice Breaker','Activity','Firman Tuhan','Bagi Kelas Kecil','Mentoring','Ayat Hafalan','Birthday Party','Absen & Bagi Milo','Penutup'];
const last=1001,childLast=305,sessionFirst=8,sessionLast=111;
export const columnName=index=>{let s='';for(index++;index;index=Math.floor((index-1)/26))s=String.fromCharCode(65+(index-1)%26)+s;return s;};
const formula=(value,format)=>({formula:value,...format?{format}:{}});
const at=(sheet,row,col,values)=>{sheet.rows[row-1]??=[];while(sheet.rows[row-1].length<col-1)sheet.rows[row-1].push(null);sheet.rows[row-1].splice(col-1,values.length,...values);};
const sheet=(name,headerRow,headers,widths)=>({name,headerRow,rows:[],widths,freeze:{rows:headerRow,columns:0},validations:[],formats:[],formulaRanges:[],merges:[],hidden:false,...headers?{rows:Array.from({length:headerRow},(_,i)=>i===headerRow-1?headers:[])}:{}});
const validation=(s,range,type,values)=>s.validations.push({range,type,values});
const list=(s,range,name)=>validation(s,range,'list',name);
const number=(s,range)=>validation(s,range,'decimal',['0','1E+12']);
const integer=(s,range)=>validation(s,range,'whole',['0','1000000000']);
const date=(s,range)=>{validation(s,range,'date',['1','2958465']);s.formats.push({range,format:'date'});};
const time=(s,range)=>{validation(s,range,'decimal',['0','0.999999999']);s.formats.push({range,format:'time'});};
function lists(planning=false,customAgendas=[]){
  const cols=[['Segmen rundown','Persiapan','Doa','Welcoming','Gerak & Lagu','PAW','Ice Breaker','Aktivitas','Firman Tuhan','Mentoring','Kelas Besar','Games','Birthday Party','Makan','Foto Bersama'],['Program',...programs],['Organisasi',...organizations],['Status pelayanan','DRAF','FINAL'],['Status butir','Perlu diperiksa','Siap'],['Konfirmasi tim','Belum dihubungi','Menunggu','Ya','Tidak'],['Sumber kebutuhan','Inventaris','Beli','Pinjam','Donasi'],['Status kebutuhan','Belum','Disiapkan','Dibawa','Kembali'],['Status anak','Aktif','Tidak aktif']];
  const s=sheet('DAFTAR',1,cols.map(c=>c[0]),Array(9).fill(25));s.hidden=true;
  cols.forEach((col,j)=>col.forEach((v,i)=>at(s,i+1,j+1,[v])));
  at(s,1,11,historyHeaders);
  if(planning){
  const agenda=[...new Set([...gtsAgenda,...pokcerAgenda,...cols[0].slice(1),...customAgendas])];
  agenda.forEach((v,i)=>at(s,i+2,1,[v]));
  ['Draf','Disetujui','Dilewati'].forEach((v,i)=>at(s,i+4,5,[v]));
  at(s,1,34,['Agenda Goes to School','Menit contoh GtS','Agenda Pojok Ceria']);
  gtsAgenda.forEach((v,i)=>at(s,i+2,34,[v,gtsMinutes[i]]));
  pokcerAgenda.forEach((v,i)=>at(s,i+2,36,[v]));
  }
  return s;
}
const names={Segments:"'DAFTAR'!$A$2:$A$1000",Programs:"'DAFTAR'!$B$2:$B$1000",Organizations:"'DAFTAR'!$C$2:$C$1000",EventStatus:"'DAFTAR'!$D$2:$D$1000",ItemStatus:"'DAFTAR'!$E$2:$E$1000",Confirmation:"'DAFTAR'!$F$2:$F$1000",Sources:"'DAFTAR'!$G$2:$G$1000",RequirementStatus:"'DAFTAR'!$H$2:$H$1000",ChildStatus:"'DAFTAR'!$I$2:$I$1000"};
function intro(kind,steps){
  const s=sheet('MULAI',1,[`MSA · ${kind} v2`],[28,100]);
  at(s,2,1,['Skema',`msa-schema=${schemaVersion} · docs/msa-plan/schema-sheets-v1.md`]);
  steps.forEach((step,i)=>at(s,i+4,1,[String(i+1),step]));
  at(s,steps.length+5,1,['Warna','Putih: input · kuning: pilihan · abu-abu: rumus (peringatan saat diedit).']);
  return s;
}
function sessions(){
  const s=sheet('SESI',1,['ID event MSA','ID sesi','Tanggal','Lokasi','Namespace asal','ID sekolah','ID kelompok','Catatan sesi','Perlu dicek'],[25,25,15,28,25,25,25,45,50]);
  date(s,`C2:C${last}`);
  for(let r=2;r<=last;r++)at(s,r,9,[formula(`IF(COUNTA(A${r}:H${r})=0,"",IF(OR(A${r}="",B${r}="",C${r}="",D${r}=""),"Lengkapi ID event, ID sesi, tanggal dan lokasi",IF(COUNTIF(B$2:B$${last},B${r})>1,"ID sesi duplikat","")))`)]);
  return s;
}
function planning(customAgendas=[]){
  const start=intro('Perencanaan',[
    'Buat salinan per event. Daftarkan ID event literal unik di Riwayat, lalu salin ke RINGKASAN B26. Reschedule tidak mengganti ID.',
    'Pilih Program di RINGKASAN B6 sebelum mengisi rundown. Agenda Goes to School/Pojok Ceria muncul dari DAFTAR. Agenda dan menit contoh GtS dapat ditimpa; periksa kembali jika mengganti program setelah menyunting.',
    'Periode dihitung dari program/tanggal: Natal Des–Jan; GtS Juli–Juni; lainnya tahun kalender. Natal di bulan lain perlu diperiksa.',
    'Isi URL workbook sekali di RINGKASAN B39 bila diperlukan; ID event tetap pengait utama. Tidak perlu Apps Script.',
    'Setelah pelayanan, isi REKAP. Salin A18:W18 sebagai nilai ke Riwayat v2 A:W; tempel header Riwayat v2 ke REKAP A21:W21 untuk pemeriksaan otomatis.',
    'FIELD: tujuh kolom seperti referensi. Pilih A1:G sampai butir terakhir → Cetak > Sel terpilih > A4 > Lanskap > Sesuaikan lebar > ulangi 7 baris dibekukan. XLSX: area awal A1:G41 (34 agenda), perluas sesuai isi.',
    'Tersedia 1.000 agenda (baris 9–1008). Untuk lebih banyak, salin baris terakhir beserta rumus/validasi dan perluas rentang serta area cetak. Tambah pilihan di DAFTAR (Tampilan > Sheet tersembunyi).',
    'Daftarkan ID sesi di SESI pada workbook Absensi. Salin satu ID sesi utama ke B41; untuk beberapa sesi gunakan SESI, jangan gandakan baris event.',
    'Ubah URUT, bukan ID butir (kolom O). Dilewati = Skip: tidak masuk waktu/FIELD. Butir dengan PERSIAPAN = Ya (kolom S, bawaannya Persiapan Tim) memakai Jam berangkat B22 dan tidak menggeser Mulai pelayanan B10. Isi PIC, brief, support dan cue; periksa panel rapat.',
    'KELOMPOK: isi mentor dan aktivitas kelas. Pojok Ceria menyiapkan Orang Tua, PG/TK/Kelas 1, Kelas 2–3 SD, Kelas 4–6 SD. Kelas berjalan paralel; menit Mentoring diisi sekali, ringkasan kelas muncul di FIELD.'
  ]);
  const summary=sheet('RINGKASAN',4,['Data pelayanan','Isi'],[48,80]);
  at(summary,1,1,['Perencanaan Pelayanan']);at(summary,2,1,['Isi sel putih/kuning; rumus abu-abu. ID literal tidak berubah saat reschedule.']);summary.merges=['A1:B1','A2:B2'];
  const labels=['Organisasi','Program','Periode','Nama pelayanan','Tanggal','Jam mulai','Mitra (gereja, sekolah, komunitas)','PIC mitra (kontak; berizin)','Lokasi (bila berbeda dari mitra)','PIC pelayanan','Timekeeper','Dokumentasi','Tema','Sub-tema','Ayat','Tujuan','Berangkat dari','Jam berangkat','Target peserta anak','Target peserta dewasa','Status','ID event MSA'];
  labels.forEach((v,i)=>at(summary,i+5,1,[v]));at(summary,5,2,['ABC Movement']);at(summary,6,2,['Goes to School']);at(summary,25,2,['DRAF']);
  at(summary,7,2,[formula('IF(B9="","",IF(B6="Natal",IF(OR(MONTH(B9)=12,MONTH(B9)=1),"Natal "&(YEAR(B9)-IF(MONTH(B9)=1,1,0)),"Perlu diperiksa: musim Natal"),IF(B6="Goes to School","TA "&(YEAR(B9)-IF(MONTH(B9)<7,1,0))&"/"&(YEAR(B9)+IF(MONTH(B9)>=7,1,0)),TEXT(B9,"yyyy"))))')]);
  ['Terhitung otomatis','Durasi pelayanan tanpa persiapan (menit)','Jam selesai pelayanan','Agenda perlu diperiksa','Jumlah anggota tim','Anggaran estimasi (Rp)','Anggaran realisasi (Rp)'].forEach((v,i)=>at(summary,i+28,1,[v]));
  [[29,'SUMIFS(RUNDOWN!F9:F1008,RUNDOWN!R9:R1008,">0",RUNDOWN!S9:S1008,"<>Ya")'],[30,'IF(B10="","",B10+B29/1440)'],[31,'SUMPRODUCT(--(LEN(RUNDOWN!B9:B1008)>0),--(RUNDOWN!M9:M1008<>"OK"),--(RUNDOWN!N9:N1008<>"Dilewati"))'],[32,'COUNTA(TIM!B4:B1003)'],[33,'SUM(ANGGARAN!C4:C1003)'],[34,'SUM(ANGGARAN!D4:D1003)']].forEach(([r,f])=>at(summary,r,2,[formula(f,r===30?'time':undefined)]));
  ['Detail program (semua program)','Cerita panggung boneka','Jenis kegiatan','Tautan workbook','Keterangan jam','ID sesi utama (opsional)','Zona waktu','Nama gereja / mitra (dari B11)','PIC gereja / mitra (dari B12)'].forEach((v,i)=>at(summary,36+i,1,[v]));
  at(summary,42,2,['Asia/Jakarta']);at(summary,43,2,[formula('B11&""')]);at(summary,44,2,[formula('B12&""')]);
  list(summary,'B5','Organizations');list(summary,'B6','Programs');list(summary,'B25','EventStatus');date(summary,'B9');time(summary,'B10');time(summary,'B22');integer(summary,'B23:B24');
  const groups=sheet('KELOMPOK',3,['No','Kelas / kelompok','Mentor / PIC','Aktivitas / catatan','Ringkasan FIELD'],[7,32,30,55,65]);groups.hiddenColumns=[4];
  at(groups,1,1,['Pembagian kelompok / kelas kecil']);groups.merges=['A1:E1'];
  ['Orang Tua','PG / TK / Kelas 1','Kelas 2–3 SD','Kelas 4–6 SD'].forEach((label,i)=>at(groups,i+4,2,[formula(`IF(RINGKASAN!$B$6="Pojok Ceria","${label}","")`)]));
  for(let r=4;r<=103;r++){at(groups,r,1,[formula(`IF(B${r}="","",ROW()-3)`)]);at(groups,r,5,[formula(`IF(B${r}="","",B${r}&": "&IF(C${r}="","Mentor belum ditentukan",C${r})&IF(D${r}="",""," — "&D${r}))`)]);}
  const rundown=sheet('RUNDOWN',8,['URUT','AGENDA','BREAKDOWN / INSTRUKSI DETAIL','PIC','SUPPORT','MENIT','NEEDS / PERLENGKAPAN','FIELD CUE / TRANSISI','MULAI AUTO','SELESAI AUTO','BRIEF SESI','LOKASI','CEK PER SESI','STATUS','ID BUTIR','EVALUASI','SOLUSI','URUT FIELD','PERSIAPAN'],[8,24,55,26,30,12,38,38,14,14,55,25,32,22,27,35,35,15,15]);rundown.hiddenColumns=[17];
  at(rundown,1,1,[formula('RINGKASAN!B5&" • "&RINGKASAN!B6')]);at(rundown,2,1,[formula('"MASTER RUNDOWN | "&RINGKASAN!B8')]);
  at(rundown,3,1,['Tanggal',formula('IF(RINGKASAN!B9="","",RINGKASAN!B9)','date')]);at(rundown,3,4,['Mitra / lokasi',formula('RINGKASAN!B11&IF(RINGKASAN!B13="",""," — "&RINGKASAN!B13)')]);at(rundown,3,8,['Status',formula('RINGKASAN!B25&""')]);
  at(rundown,4,1,['Tema',formula('RINGKASAN!B17&""')]);at(rundown,4,4,['Ayat / nilai',formula('RINGKASAN!B19&""')]);
  at(rundown,5,1,['Mulai pelayanan',formula('IF(RINGKASAN!B10="","",RINGKASAN!B10)','time')]);at(rundown,5,4,['Timekeeper',formula('RINGKASAN!B15&""')]);
  at(rundown,6,1,['Berangkat',formula('IF(RINGKASAN!B22="","",RINGKASAN!B22)','time')]);at(rundown,6,4,['Dari',formula('RINGKASAN!B21&""')]);
  at(rundown,7,1,['PIC',formula('RINGKASAN!B14&""')]);at(rundown,7,4,['Dokumentasi',formula('RINGKASAN!B16&""')]);at(rundown,7,8,['Anggota tim',formula('TEXTJOIN(", ",TRUE,TIM!B4:B1003)')]);
  at(rundown,2,13,['PANEL RAPAT']);at(rundown,3,13,[formula('RINGKASAN!B31&" agenda perlu diperiksa"')]);at(rundown,4,13,[formula('"Pelayanan: "&RINGKASAN!B29&" menit | Selesai: "&IF(RINGKASAN!B30="","—",TEXT(RINGKASAN!B30,"hh:mm"))')]);at(rundown,5,13,[formula('"Belum disetujui: "&SUMPRODUCT(--(LEN(B9:B1008)>0),--(N9:N1008<>"Disetujui"),--(N9:N1008<>"Siap"),--(N9:N1008<>"Dilewati"))')]);
  rundown.merges=['A1:K1','A2:K2','M2:Q2','M3:Q3','M4:Q4','M5:Q5'];
  for(let r=9;r<=1008;r++){
    at(rundown,r,1,[formula(`IF(B${r}="","",ROW()-8)`),formula(`IF(RINGKASAN!$B$6="Goes to School",IF(INDEX(DAFTAR!$AH$2:$AH$1001,ROW()-8)="","",INDEX(DAFTAR!$AH$2:$AH$1001,ROW()-8)),IF(RINGKASAN!$B$6="Pojok Ceria",IF(INDEX(DAFTAR!$AJ$2:$AJ$1001,ROW()-8)="","",INDEX(DAFTAR!$AJ$2:$AJ$1001,ROW()-8)),""))`)]);
    at(rundown,r,6,[formula(`IF(AND(RINGKASAN!$B$6="Goes to School",ROW()-8<=9),INDEX(DAFTAR!$AI$2:$AI$10,ROW()-8),"")`)]);
    const prior=`$A$9:$A$1008,"<"&A${r},$R$9:$R$1008,">0"`;
    at(rundown,r,9,[formula(`IF(OR(A${r}="",NOT(ISNUMBER(A${r})),A${r}<=0,B${r}="",F${r}="",NOT(ISNUMBER(F${r})),F${r}<0,N${r}="Dilewati",IF(S${r}="Ya",RINGKASAN!$B$22,RINGKASAN!$B$10)=""),"",IF(S${r}="Ya",RINGKASAN!$B$22+SUMIFS($F$9:$F$1008,${prior},$S$9:$S$1008,"Ya")/1440,RINGKASAN!$B$10+SUMIFS($F$9:$F$1008,${prior},$S$9:$S$1008,"<>Ya")/1440))`,'time'),formula(`IF(I${r}="","",I${r}+F${r}/1440)`,'time'),formula(`IF(B${r}="Mentoring",TEXTJOIN(CHAR(10),TRUE,KELOMPOK!$E$4:$E$103),"")`)]);
    at(rundown,r,13,[formula(`IF(B${r}="","",IF(N${r}="Dilewati","Dilewati",IF(OR(A${r}="",NOT(ISNUMBER(A${r})),A${r}<=0),"Urutan kosong / tidak valid",IF(OR(F${r}="",NOT(ISNUMBER(F${r})),F${r}<0),"Durasi kosong / tidak valid",IF(COUNTIFS($A$9:$A$1008,A${r},$R$9:$R$1008,">0")>1,"Urutan ganda",IF(D${r}="","PIC belum diisi",IF(AND(RINGKASAN!$B$25="FINAL",O${r}=""),"ID butir belum diisi",IF(I${r}="","Jam belum diisi","OK"))))))))`)]);
    at(rundown,r,18,[formula(`IF(OR(B${r}="",NOT(ISNUMBER(A${r})),A${r}<=0,N${r}="Dilewati"),"",A${r}+ROW()/1000000)`),formula(`IF(B${r}="","",IF(B${r}="Persiapan Tim","Ya","Tidak"))`)]);
    at(rundown,r,14,[formula(`IF(B${r}="","","Draf")`)]);
  }
  integer(rundown,'A9:A1008');number(rundown,'F9:F1008');list(rundown,'B9:B1008','Segments');list(rundown,'N9:N1008','ItemStatus');
  const field=sheet('FIELD',7,['MULAI','SELESAI','MENIT','AGENDA','BRIEF SESI / DETAILS & TOOLS','PIC','CUE / TRANSISI'],[14,14,10,24,70,28,42,12]);field.hiddenColumns=[7];
  at(field,7,5,[formula('IF(RINGKASAN!B6="Pojok Ceria","DETAILS / TOOLS","BRIEF SESI")')]);
  at(field,1,1,[formula('RINGKASAN!B5&" • "&RINGKASAN!B6')]);at(field,2,1,[formula('"FIELD RUNDOWN | "&RINGKASAN!B8')]);
  at(field,3,1,[formula('"Tanggal: "&IF(RINGKASAN!B9="","Belum diisi",TEXT(RINGKASAN!B9,"dd/mm/yyyy"))&" | Lokasi: "&RINGKASAN!B13')]);
  at(field,4,1,[formula('"Tema: "&RINGKASAN!B17&" | Ayat / nilai: "&RINGKASAN!B19')]);at(field,5,1,[formula('"Mulai: "&IF(RINGKASAN!B10="","—",TEXT(RINGKASAN!B10,"hh:mm"))&" | Selesai: "&IF(RINGKASAN!B30="","—",TEXT(RINGKASAN!B30,"hh:mm"))&" | Berangkat: "&IF(RINGKASAN!B22="","—",TEXT(RINGKASAN!B22,"hh:mm"))')]);
  at(field,6,1,[formula('"PIC: "&RINGKASAN!B14&" | Timekeeper: "&RINGKASAN!B15&" | Tim: "&TEXTJOIN(", ",TRUE,TIM!B4:B1003)')]);field.merges=['A1:G1','A2:G2','A3:G3','A4:G4','A5:G5','A6:G6'];
  for(let r=8;r<=1007;r++){
    const get=c=>`INDEX(RUNDOWN!${c}$9:${c}$1008,$H${r})`;
    at(field,r,8,[formula(`IFERROR(MATCH(SMALL(RUNDOWN!$R$9:$R$1008,ROW()-7),RUNDOWN!$R$9:$R$1008,0),"")`)]);
    ['I','J','F','B',null,'D','H'].forEach((c,i)=>at(field,r,i+1,[formula(`IF($H${r}="","",${c?`IF(${get(c)}="","",${get(c)})`:`IF(RINGKASAN!$B$6="Pojok Ceria",IF(${get('B')}="Mentoring",${get('K')}&"",${get('C')}&IF(${get('G')}="","",CHAR(10)&"Perlengkapan: "&${get('G')})&IF(${get('K')}="","",CHAR(10)&${get('K')})),IF(${get('K')}="",${get('C')}&"",${get('K')}))`})`,i<2?'time':undefined)]));
  }
  // shortcut: initial print area covers 34 activities; extend Print Area for longer XLSX rundowns.
  field.print={area:'A1:G41',repeatRows:'$1:$7',orientation:'landscape'};
  const team=sheet('TIM',3,['No','Mover','Divisi / peran','Tugas','Konfirmasi','ID penugasan'],[7,28,25,45,23,26]);
  const needs=sheet('KEBUTUHAN',3,['No','Barang','Jumlah','Satuan','Sumber','PIC','Status','ID kebutuhan','Dibawa oleh'],[7,35,14,16,22,28,22,26,28]);
  const budget=sheet('ANGGARAN',3,['No','Pos','Estimasi (Rp)','Realisasi (Rp)','Tautan nota','Catatan','ID anggaran'],[7,35,22,22,45,45,26]);
  for(const s of [team,needs,budget]){at(s,1,1,[s.name]);s.merges=[`A1:${columnName(s.widths.length-1)}1`];for(let r=4;r<=1003;r++)at(s,r,1,[formula(`IF(B${r}="","",COUNTA(B$4:B${r}))`)]);}
  list(team,'E4:E1003','Confirmation');number(needs,'C4:C1003');list(needs,'E4:E1003','Sources');list(needs,'G4:G1003','RequirementStatus');number(budget,'C4:D1003');
  const recap=sheet('REKAP',4,['Hasil pelayanan','Isi'],[44,65,...Array(21).fill(25)]);
  at(recap,1,1,['Rekap setelah pelayanan']);at(recap,2,1,['Isi hasil aktual; salin A18:W18 sebagai nilai ke Riwayat v2.']);recap.merges=['A1:W1','A2:W2','A16:W16','A20:W20'];
  ['Peserta anak (aktual)','Peserta dewasa (aktual)','Total peserta','Jumlah anggota tim','Cerita panggung boneka (Detail program)','Jenis kegiatan (Detail program)','Evaluasi umum','Tindak lanjut','Tautan dokumentasi','Diisi oleh'].forEach((v,i)=>at(recap,i+5,1,[v]));
  [[7,'IF(AND(B5="",B6=""),"",SUM(B5:B6))'],[8,'RINGKASAN!B32'],[9,'RINGKASAN!B37&""'],[10,'RINGKASAN!B38&""']].forEach(([r,f])=>at(recap,r,2,[formula(f)]));integer(recap,'B5:B6');
  at(recap,16,1,['Baris untuk Riwayat v2 — A18:W18. Tempel hanya nilai; header A17:W17 harus sama dengan Riwayat A1:W1.']);at(recap,17,1,historyHeaders);
  const values=['IF(RINGKASAN!B9="","",RINGKASAN!B9)','IF(RINGKASAN!B10="","",RINGKASAN!B10)',...['B5','B6','B7','B8','B11','B12','B13','B17','B37','B38','B14'].map(c=>`RINGKASAN!${c}&""`),'TEXTJOIN(", ",TRUE,TIM!B4:B1003)','B8','IF(B5="","",B5)','IF(B6="","",B6)','B13&""','RINGKASAN!B39&""','B11&""','RINGKASAN!B26&""','RINGKASAN!B40&""','RINGKASAN!B41&""'];
  at(recap,18,1,values.map((f,i)=>formula(f,i===0?'date':i===1?'time':undefined)));
  at(recap,20,1,['Pemeriksaan header: tempel header Riwayat tujuan ke A21:W21 (hanya nilai).']);
  at(recap,23,1,['Pemeriksaan internal',formula('IF(SUMPRODUCT(--(A17:W17=DAFTAR!K1:AG1))=23,"Cocok","PERINGATAN: header berubah")')]);
  at(recap,24,1,['Pemeriksaan tujuan',formula('IF(COUNTA(A21:W21)=0,"Belum diperiksa: tempel header tujuan",IF(SUMPRODUCT(--(A17:W17=A21:W21))=23,"Cocok","PERINGATAN: header tujuan berbeda"))')]);
  return [start,summary,rundown,field,team,needs,budget,recap,lists(true,customAgendas),groups];
}
function history(){
  const start=intro('Riwayat',[
    'Template kosong. Data v1 tetap di berkas asal; migrasi memerlukan permintaan pengguna. Satu baris per event.',
    'Daftarkan ID event literal unik; salin ke perencanaan. Jam mulai berupa waktu, Keterangan jam menyimpan teks sumber tanpa menebak.',
    'Tanggal belum pasti: kosongkan, isi Catatan, lihat Perlu dilengkapi. Nol peserta berbeda dari belum diketahui (kosong).',
    'Natal = Des–Jan; Goes to School = tahun ajaran Juli–Juni; lainnya tahun kalender. Lokasi hanya bila menambah informasi dibanding Mitra.',
    'Organisasi/Program dari DAFTAR; peserta bilangan bulat ≥0. Perlu dicek memberi peringatan tanggal+mitra dan ID event duplikat, tanpa menghapus baris.',
    'Rekap Tahunan: pilih tahun dan organisasi (kosong = semua). Rekap Natal: satu baris per gereja/periode lintas tahun; tidak menggabungkan event.',
    'Salin REKAP A18:W18 dari perencanaan v2 sebagai nilai ke Riwayat A:W. Header harus identik. Tambah pilihan di DAFTAR.',
    'Tersedia 1.000 event. Tambah baris dengan menyalin baris terakhir lengkap, termasuk rumus/validasi; perluas rentang XLSX bila melewati kapasitas.'
  ]);
  const main=sheet('Riwayat',1,[...historyHeaders,'Tahun','Hari','Total peserta','Perlu dicek'],historyHeaders.map((_,i)=>[0,1,14,15,16].includes(i)?16:30).concat([12,16,16,55]));main.freeze.columns=1;
  date(main,`A2:A${last}`);time(main,`B2:B${last}`);list(main,`C2:C${last}`,'Organizations');list(main,`D2:D${last}`,'Programs');integer(main,`O2:Q${last}`);
  for(let r=2;r<=last;r++)at(main,r,24,[formula(`IF(A${r}="","",YEAR(A${r}))`),formula(`IF(A${r}="","",CHOOSE(WEEKDAY(A${r}),"Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"))`),formula(`IF(AND(P${r}="",Q${r}=""),"",SUM(P${r}:Q${r}))`),formula(`IF(COUNTA(A${r}:W${r})=0,"",IF(A${r}="","Perlu dilengkapi: tanggal; ","")&IF(OR(C${r}="",F${r}="",U${r}=""),"Lengkapi organisasi, nama dan ID event; ","")&IF(AND(U${r}<>"",COUNTIF(U$2:U$${last},U${r})>1),"ID event duplikat; ","")&IF(AND(A${r}<>"",G${r}<>"",COUNTIFS(A$2:A$${last},A${r},G$2:G$${last},G${r})>1),"Periksa tanggal+mitra; ",""))`)]);
  main.rows[0].push('Mitra (tautan)');main.widths.push(35);
  for(let r=2;r<=last;r++)at(main,r,28,[formula(`IF(G${r}="","",IF(S${r}="",G${r},HYPERLINK(S${r},G${r})))`)]);
  const incomplete=sheet('Perlu dilengkapi',1,[...main.rows[0]],main.widths);
  at(incomplete,2,1,[formula(`IFERROR(FILTER(Riwayat!A2:AB${last},Riwayat!AA2:AA${last}<>""),"Tidak ada baris perlu dilengkapi")`)]);
  const annual=sheet('Rekap Tahunan',6,['Program','Jumlah pelayanan','Peserta anak','Peserta dewasa','Total peserta'],[30,25,25,25,25]);
  at(annual,1,1,['Rekap pelayanan tahunan']);at(annual,2,1,['Tahun',2026]);at(annual,3,1,['Organisasi (kosong = semua)']);list(annual,'B3','Organizations');integer(annual,'B2');
  programs.forEach((p,i)=>{const r=i+7;at(annual,r,1,[p,...['count','P','Q'].map(c=>formula(c==='count'?`IF($B$3="",COUNTIFS(Riwayat!$X$2:$X$${last},$B$2,Riwayat!$D$2:$D$${last},A${r}),COUNTIFS(Riwayat!$X$2:$X$${last},$B$2,Riwayat!$D$2:$D$${last},A${r},Riwayat!$C$2:$C$${last},$B$3))`:`IF($B$3="",SUMIFS(Riwayat!$${c}$2:$${c}$${last},Riwayat!$X$2:$X$${last},$B$2,Riwayat!$D$2:$D$${last},A${r}),SUMIFS(Riwayat!$${c}$2:$${c}$${last},Riwayat!$X$2:$X$${last},$B$2,Riwayat!$D$2:$D$${last},A${r},Riwayat!$C$2:$C$${last},$B$3))`)),formula(`SUM(C${r}:D${r})`)]);});
  const annualFormulas=annual.rows[6].slice(1).map(v=>v.formula);
  for(let r=7;r<=1005;r++)at(annual,r,1,[formula(`IF(DAFTAR!B${r-5}="","",DAFTAR!B${r-5}&"")`),...annualFormulas.map(f=>formula(`IF(A${r}="","",${f.replace(/\b([ACD])7\b/g,(_,c)=>c+r)})`))]);
  const natal=sheet('Rekap Natal',4,['Gereja / mitra','Periode','Jumlah pelayanan','Peserta anak','Peserta dewasa'],[40,23,23,23,23]);
  at(natal,1,1,['Pelayanan Natal berulang lintas periode']);at(natal,2,1,['Isi pasangan nama gereja dan periode di A:B. C:E menghitung; gunakan beberapa periode untuk gereja yang sama.']);natal.merges=['A1:E1','A2:E2'];
  for(let r=5;r<=204;r++)at(natal,r,3,[formula(`IF(OR(A${r}="",B${r}=""),"",COUNTIFS(Riwayat!G$2:G$${last},A${r},Riwayat!E$2:E$${last},B${r},Riwayat!D$2:D$${last},"Natal"))`),...['P','Q'].map(c=>formula(`IF(OR(A${r}="",B${r}=""),"",SUMIFS(Riwayat!${c}$2:${c}$${last},Riwayat!G$2:G$${last},A${r},Riwayat!E$2:E$${last},B${r},Riwayat!D$2:D$${last},"Natal"))`))]);
  const byProgram=sheet('Rekap per Program',1,['Program','Jumlah pelayanan','Peserta anak','Peserta dewasa','Total peserta'],[30,25,25,25,25]);
  for(let r=2;r<=1000;r++)at(byProgram,r,1,[formula(`IF(DAFTAR!B${r}="","",DAFTAR!B${r}&"")`),formula(`IF(A${r}="","",COUNTIF(Riwayat!D$2:D$${last},A${r}))`),...['P','Q'].map(c=>formula(`IF(A${r}="","",SUMIF(Riwayat!D$2:D$${last},A${r},Riwayat!${c}$2:${c}$${last}))`)),formula(`IF(A${r}="","",SUM(C${r}:D${r}))`)]);
  return [start,main,annual,natal,incomplete,lists(),byProgram];
}
function attendance(){
  const start=intro('Absensi Anak',[
    'PRIVASI: berkas operasional berisi data anak. Template ini kosong. Hanya admin berwenang boleh mengakses; batasi berbagi secara manual, jangan publikasikan tautan.',
    'Daftarkan event dan ID sesi literal di SESI. Salin ID sesi ke baris 3 matriks lokasi, tanggal ke baris 5. Isi ID anak stabil; jangan ubah karena pindah/nonaktif.',
    '104 kolom sesi kosong siap pakai (I:DH). Centang = hadir. Isi tanggal dan ID sesi sebelum mencentang. Sesi nol hadir tetap dihitung; kolom kosong tidak masuk rekap.',
    'Anak pindah/berhenti: isi Tanggal nonaktif dan Alasan nonaktif, lalu pilih Tidak aktif. Jangan hapus baris atau centang historis. Catat koreksi/reaktivasi pada versi berkas.',
    'Perlu dicek menampilkan ID duplikat/nama sama, lifecycle, tanggal lahir dan sesi bermasalah. Nama mirip dan pasangan H2 memerlukan tinjauan manual; jangan digabung otomatis.',
    'PERINGATAN H2: Bulak Oktober 2025 memakai 01/10 sebagai penanda; Pacar Keling Kamis vs rundown Jumat belum dikonfirmasi. Tidak ada tanggal sumber yang diperbaiki di sini.',
    'Kasus duplikat dan tanggal lahir H2 tetap diperiksa di workbook operasional v1; daftar ID anak tidak disertakan dalam generator. Data v1 belum dipindah.',
    'Rekap per bulan: pilih tahun. Persentase anak = hadir / seluruh sesi terdaftar di matriks, tanpa penyesuaian tanggal masuk/nonaktif; bukan penilaian keaktifan.',
    'Untuk >104 sesi, salin kolom terakhir lengkap (header/validasi/rumus), perluas total dan rekap. Untuk >300 anak, salin baris lengkap dan perluas rentang XLSX. Jangan hapus histori.'
  ]);
  const check=sheet('PEMERIKSAAN',1,['Lokasi','ID / kolom','Pemeriksaan','Tindak lanjut'],[30,30,65,65]);check.hidden=true;
  const review=sheet('Perlu dicek',1,check.rows[0],[30,30,65,65]);
  at(review,2,1,[formula('IFERROR(FILTER(PEMERIKSAAN!A2:D1925,PEMERIKSAAN!C2:C1925<>""),"Tidak ada pemeriksaan tertunda")')]);
  at(check,2,1,['H2','Tanggal sumber','Bulak Oktober 2025: 01/10 penanda; Pacar Keling Kamis vs Jumat.','Konfirmasi pengguna; jangan ubah tanggal otomatis.']);
  at(check,3,1,['H2','Pasangan dan tanggal lahir','Lihat MULAI untuk daftar ID; data v1 tidak dipindah.','Tinjau di berkas v1, tanpa merge otomatis.']);
  const sheets=locations.map((location,i)=>{
    const name='Absen '+location,s=sheet(name,5,['ID anak','Nama','Kelas / kelompok','Status','Total hadir','% hadir','Tanggal nonaktif','Alasan nonaktif'],[20,30,25,20,16,16,22,35,...Array(104).fill(16)]);
    at(s,1,1,[name]);at(s,2,3,['Isi ID sesi baris 3 dan tanggal baris 5 dari SESI. Centang hanya setelah sesi terdaftar.']);s.merges=['A1:B1','C2:H2'];s.freeze.columns=2;
    at(s,3,1,['ID sesi']);at(s,4,1,['Jumlah hadir']);
    list(s,`D6:D${childLast}`,'ChildStatus');date(s,`G6:G${childLast}`);date(s,`I5:DH5`);validation(s,`I6:DH${childLast}`,'boolean',[]);
    for(let c=sessionFirst;c<=sessionLast;c++){
      const col=columnName(c);at(s,4,c+1,[formula(`IF(OR(${col}3="",${col}5=""),"",COUNTIF(${col}6:${col}${childLast},TRUE))`)]);
      at(check,5+i*104+c-sessionFirst,1,[location,col,formula(`IF(AND('${name}'!${col}3="",'${name}'!${col}5=""),"",IF(OR('${name}'!${col}3="",'${name}'!${col}5=""),"Lengkapi ID sesi/tanggal",IF(COUNTIF('${name}'!$I$3:$DH$3,'${name}'!${col}3)>1,"ID sesi duplikat dalam lokasi",IF(COUNTIFS(SESI!$B$2:$B$${last},'${name}'!${col}3,SESI!$C$2:$C$${last},'${name}'!${col}5,SESI!$D$2:$D$${last},"${location}")<>1,"Periksa register SESI",IF(COUNTIF(SESI!$B$2:$B$${last},'${name}'!${col}3)<>1,"ID sesi duplikat di register","")))))`),'Periksa sumber; jangan koreksi otomatis.']);
    }
    for(let r=6;r<=childLast;r++){
      at(s,r,5,[formula(`IF(A${r}="","",SUMPRODUCT(--(I${r}:DH${r}=TRUE),--($I$3:$DH$3<>""),--ISNUMBER($I$5:$DH$5)))`),formula(`IF(A${r}="","",IFERROR(E${r}/SUMPRODUCT(--($I$3:$DH$3<>""),--ISNUMBER($I$5:$DH$5)),0))`,'percent')]);
      at(check,425+i*300+r-6,1,[location,formula(`'${name}'!A${r}&""`),formula(`IF('${name}'!A${r}="","",IF(COUNTIF('${name}'!A$6:A$${childLast},'${name}'!A${r})>1,"ID anak duplikat; ","")&IF(AND('${name}'!B${r}<>"",COUNTIF('${name}'!B$6:B$${childLast},'${name}'!B${r})>1),"Nama sama, periksa manual; ","")&IF(AND('${name}'!D${r}="Tidak aktif",OR('${name}'!G${r}="",'${name}'!H${r}="")),"Lengkapi tanggal/alasan nonaktif; ","")&IF('${name}'!D${r}="","Lengkapi status; ",""))`),'Tinjau; jangan hapus atau gabungkan histori.']);
    }
    return s;
  });
  const birthdays=sheet('Ulang Tahun',4,['ID anak','Nama','Lokasi','Tanggal lahir','Perlu dicek'],[22,30,28,20,55]);at(birthdays,1,1,['Tanggal lahir · data privat, admin berwenang']);date(birthdays,`D5:D${childLast}`);
  for(let r=5;r<=childLast;r++){
    at(birthdays,r,5,[formula(`IF(A${r}="","",IF(OR(D${r}="",NOT(ISNUMBER(D${r})),D${r}>TODAY(),D${r}<1),"Periksa tanggal lahir",IF(COUNTIF(A$5:A$${childLast},A${r})>1,"ID anak duplikat","")))`)]);
    at(check,1625+r-5,1,['Ulang Tahun',formula(`'Ulang Tahun'!A${r}&""`),formula(`'Ulang Tahun'!E${r}&""`),'Periksa sumber; jangan mengarang tanggal.']);
  }
  const recap=sheet('Rekap',4,['Lokasi','Bulan','Jumlah sesi','Total kehadiran','Rata-rata hadir','Anak aktif'],[30,12,20,25,25,20]);at(recap,1,1,['Rekap kehadiran per bulan']);at(recap,2,1,['Tahun',2026]);integer(recap,'B2');
  locations.forEach((location,i)=>{for(let m=1;m<=12;m++){
    const r=5+i*12+m-1,n=`'Absen ${location}'`,condition=`--(${n}!$I$3:$DH$3<>""),--(${n}!$I$5:$DH$5>=DATE($B$2,B${r},1)),--(${n}!$I$5:$DH$5<DATE($B$2,B${r}+1,1))`;
    at(recap,r,1,[location,m,formula(`SUMPRODUCT(${condition})`),formula(`SUMPRODUCT(${condition},${n}!$I$4:$DH$4)`),formula(`IFERROR(D${r}/C${r},0)`),formula(`COUNTIFS(${n}!$A$6:$A$${childLast},"<>",${n}!$D$6:$D$${childLast},"Aktif")`)]);
  }});
  return [start,...sheets,sessions(),recap,birthdays,check,lists(),review];
}

export function templateSheets(kind){
  if(!['planning','history','attendance'].includes(kind))throw Error('Jenis template tidak valid.');
  return {schemaVersion,format:`${kind==='history'?'riwayat':kind==='attendance'?'absensi':'planning'}-v2`,definedNames:names,sheets:({planning,history,attendance})[kind]()};
}

// Typed cells, so a spreadsheet sorts and counts them and the history import reads them back.
export const timeCell=v=>{const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(v??'');return m?{value:(Number(m[1])*60+Number(m[2]))/1440,format:'time'}:null;};
export const dateCell=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v??'');return m?new Date(Date.UTC(+m[1],+m[2]-1,+m[3])):null;};
// Fills the planning template with one event (spec 2H-b §2). Pure: no Firestore, no contact data is ever read.
// data: {event, organizationName, programName, picLabel, storyNames[], rundown|null, team|null}
//   event: msaServiceEvents fields (id,name,startDate,startTime,timezone,venue,theme,partnerSnapshot{name},documentationUrl,activityType,targetChildren,targetAdults,childrenServed,adultsServed,evaluation,followUp,timeNotes)
//   rundown: {header,prepUntilItemId,itemOrder,items,groups,supplies,evaluation}; team: [{name,role,id}]
export function planningWorkbook(data){
  const txt=v=>typeof v==='string'&&v.trim()?v:null,num=v=>Number.isFinite(v)&&v>=0?v:null;
  const put=(s,r,c,v)=>at(s,r,c,[v===undefined||v===''?null:v]);
  const e=data.event??{},r=data.rundown,h=r?.header??{};
  const order=r?.itemOrder??[];
  const customAgendas=order.map(id=>txt(r.items[id]?.agenda)).filter(Boolean);
  const sheets=planning(customAgendas),by=n=>sheets.find(s=>s.name===n);
  const sum=by('RINGKASAN');
  [[5,txt(data.organizationName)],[6,txt(data.programName)],[8,txt(e.name)],[9,dateCell(e.startDate)],[10,timeCell(e.startTime)],[11,txt(e.partnerSnapshot?.name)],[12,null],[13,txt(e.venue)],[14,txt(data.picLabel)],[15,txt(h.timekeeper)],[16,txt(h.documentation)],[17,txt(e.theme)],[19,txt(h.verse)],[21,txt(h.departurePlace)],[22,timeCell(h.departureTime)],[23,num(e.targetChildren)],[24,num(e.targetAdults)],[25,'DRAF'],[26,txt(e.id)],[37,(data.storyNames??[]).filter(txt).join(', ')],[38,txt(e.activityType)],[40,txt(e.timeNotes)],[42,txt(e.timezone)??'Asia/Jakarta']].forEach(([row,v])=>put(sum,row,2,v));
  const run=by('RUNDOWN'),status={pending:'Draf',approved:'Disetujui',skipped:'Dilewati'},boundary=order.indexOf(r?.prepUntilItemId);
  for(let row=9;row<=1008;row++){
    const i=row-9,item=i<order.length?r.items[order[i]]:null;
    if(!item){[1,2,6,14].forEach(c=>put(run,row,c,null));continue;}
    put(run,row,1,i+1);put(run,row,2,txt(item.agenda));put(run,row,3,txt(item.detail));put(run,row,4,(item.pics??[]).map(p=>p.label).filter(txt).join(', '));put(run,row,5,txt(item.support));put(run,row,6,num(item.minutes));put(run,row,7,txt(item.needs));put(run,row,8,txt(item.cue));put(run,row,11,txt(item.brief));put(run,row,14,status[item.approval]??'Draf');put(run,row,15,order[i]);
    // MSA marks preparation by its last item, not by the agenda name. Where both agree the formula stays, so a later edit in the sheet still counts.
    if((i<=boundary)!==(txt(item.agenda)==='Persiapan Tim'))put(run,row,19,i<=boundary?'Ya':'Tidak');
  }
  const groups=by('KELOMPOK'),g=r?.groups??[];
  g.forEach((x,i)=>{put(groups,4+i,2,txt(x.name));put(groups,4+i,3,txt(x.mentor));});
  for(let row=4+g.length;row<=7;row++)put(groups,row,2,null);
  (data.team??[]).forEach((m,i)=>{const s=by('TIM');put(s,4+i,2,txt(m.name));put(s,4+i,3,txt(m.role));put(s,4+i,6,txt(m.id));});
  (r?.supplies??[]).forEach((x,i)=>{const s=by('KEBUTUHAN');put(s,4+i,2,txt(x.item));put(s,4+i,6,txt(x.preparedBy));put(s,4+i,7,x.ready?'Disiapkan':'Belum');put(s,4+i,8,txt(x.id));put(s,4+i,9,txt(x.broughtBy));});
  const recap=by('REKAP'),ev=r?.evaluation??[];
  const joined=(first,lines)=>[txt(first),...lines].filter(Boolean).join('\n');
  [[5,num(e.childrenServed)],[6,num(e.adultsServed)],[11,joined(e.evaluation,ev.map(x=>txt(x.aspect)&&txt(x.note)?`${x.aspect}: ${x.note}`:txt(x.aspect)??txt(x.note)))],[12,joined(e.followUp,ev.map(x=>txt(x.followUp)))],[13,txt(e.documentationUrl)]].forEach(([row,v])=>put(recap,row,2,v));
  return buildWorkbook([],{sheets,definedNames:names});
}
export function buildMsaTemplate(kind){const spec=templateSheets(kind);return buildWorkbook([],{sheets:spec.sheets,definedNames:spec.definedNames});}

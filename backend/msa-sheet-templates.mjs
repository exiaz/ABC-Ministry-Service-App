// Shared template specification. See docs/msa-plan/schema-sheets-v1.md.
import {buildWorkbook} from '../xlsx.js';

export const schemaVersion='sheets-v1';
export const historyHeaders=['Tanggal','Jam mulai','Organisasi','Program','Periode','Nama pelayanan','Mitra / yang mengundang','PIC mitra (kontak)','Lokasi','Tema','Cerita panggung boneka','Jenis kegiatan','PIC ABC','Tim','Jumlah tim','Peserta anak','Peserta dewasa','Dokumentasi','Tautan workbook','Catatan','ID event MSA','Keterangan jam','ID sesi'];
export const organizations=['ABC Movement','Yayasan Anak Bintang Cemerlang'];
export const programs=['Goes to School','Pojok Ceria','Natal','Bangkit Indonesia','Mission Trip','Pelayanan Khusus'];
export const locations=['Pacar Keling','Airlangga','Kertajaya','Pojok Ceria Bulak'];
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
function lists(){
  const cols=[['Segmen rundown','Persiapan','Doa','Welcoming','Gerak & Lagu','PAW','Ice Breaker','Aktivitas','Firman Tuhan','Mentoring','Kelas Besar','Games','Birthday Party','Makan','Foto Bersama'],['Program',...programs],['Organisasi',...organizations],['Status pelayanan','DRAF','FINAL'],['Status butir','Perlu diperiksa','Siap'],['Konfirmasi tim','Belum dihubungi','Menunggu','Ya','Tidak'],['Sumber kebutuhan','Inventaris','Beli','Pinjam','Donasi'],['Status kebutuhan','Belum','Disiapkan','Dibawa','Kembali'],['Status anak','Aktif','Tidak aktif']];
  const s=sheet('DAFTAR',1,cols.map(c=>c[0]),Array(9).fill(25));s.hidden=true;
  cols.forEach((col,j)=>col.forEach((v,i)=>at(s,i+1,j+1,[v])));
  at(s,1,11,historyHeaders);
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
function planning(){
  const start=intro('Perencanaan',[
    'Buat salinan per event. Daftarkan ID event literal unik di Riwayat, lalu salin ke RINGKASAN B26. Reschedule tidak mengganti ID.',
    'Isi RINGKASAN, Detail program, TIM, KEBUTUHAN dan RUNDOWN. Contoh fiktif: 09:00 + 15 menit → 09:15. Hapus contoh sebelum digunakan.',
    'Periode dihitung dari program/tanggal: Natal Des–Jan; GtS Juli–Juni; lainnya tahun kalender. Natal di bulan lain perlu diperiksa.',
    'Isi URL workbook sekali di RINGKASAN B39 bila diperlukan; ID event tetap pengait utama. Tidak perlu Apps Script.',
    'Setelah pelayanan, isi REKAP. Salin A18:W18 sebagai nilai ke Riwayat v2 A:W; tempel header Riwayat v2 ke REKAP A21:W21 untuk pemeriksaan otomatis.',
    'FIELD: pilih A1:E sampai butir terakhir → File > Cetak > Sel terpilih > A4 > Lanskap > Sesuaikan lebar > ulangi 6 baris dibekukan. XLSX: area awal A1:E40 (34 baris kegiatan), perluas area cetak sesuai isi. Periksa pratinjau.',
    'Tersedia 1.000 butir (baris 5–1004). Untuk lebih banyak, salin baris terakhir lengkap beserta rumus/validasi, lalu perluas area cetak XLSX. Tambah pilihan di DAFTAR (Tampilan > Sheet tersembunyi).',
    'Daftarkan ID sesi di SESI pada workbook Absensi. Salin satu ID sesi utama ke B41; untuk beberapa sesi gunakan SESI, jangan gandakan baris event.',
    'Contoh visual fiktif: RUNDOWN [15 | Persiapan | Doa tim] → FIELD [09:00–09:15 | Persiapan | Doa tim]. ID butir di kolom N diisi sekali.'
  ]);
  const summary=sheet('RINGKASAN',4,['Data pelayanan','Isi'],[48,80]);
  at(summary,1,1,['Perencanaan Pelayanan']);at(summary,2,1,['Isi sel putih/kuning; rumus abu-abu. ID literal tidak berubah saat reschedule.']);summary.merges=['A1:B1','A2:B2'];
  const labels=['Organisasi','Program','Periode','Nama pelayanan','Tanggal','Jam mulai','Mitra (gereja, sekolah, komunitas)','PIC mitra (kontak; berizin)','Lokasi (bila berbeda dari mitra)','PIC pelayanan','Timekeeper','Dokumentasi','Tema','Sub-tema','Ayat','Tujuan','Berangkat dari','Jam berangkat','Target peserta anak','Target peserta dewasa','Status','ID event MSA'];
  labels.forEach((v,i)=>at(summary,i+5,1,[v]));at(summary,25,2,['DRAF']);
  at(summary,7,2,[formula('IF(B9="","",IF(B6="Natal",IF(OR(MONTH(B9)=12,MONTH(B9)=1),"Natal "&(YEAR(B9)-IF(MONTH(B9)=1,1,0)),"Perlu diperiksa: musim Natal"),IF(B6="Goes to School","TA "&(YEAR(B9)-IF(MONTH(B9)<7,1,0))&"/"&(YEAR(B9)+IF(MONTH(B9)>=7,1,0)),TEXT(B9,"yyyy"))))')]);
  ['Terhitung otomatis','Total durasi rundown (menit)','Jam selesai','Butir rundown perlu diperiksa','Jumlah anggota tim','Anggaran estimasi (Rp)','Anggaran realisasi (Rp)'].forEach((v,i)=>at(summary,i+28,1,[v]));
  [[29,'SUM(RUNDOWN!D5:D1004)'],[30,'IF(B10="","",B10+B29/1440)'],[31,'COUNTIF(RUNDOWN!K5:K1004,"Perlu diperiksa")'],[32,'COUNTA(TIM!B4:B1003)'],[33,'SUM(ANGGARAN!C4:C1003)'],[34,'SUM(ANGGARAN!D4:D1003)']].forEach(([r,f])=>at(summary,r,2,[formula(f,r===30?'time':undefined)]));
  ['Detail program (semua program)','Cerita panggung boneka','Jenis kegiatan','Tautan workbook','Keterangan jam','ID sesi utama (opsional)','Zona waktu','Nama gereja / mitra (dari B11)','PIC gereja / mitra (dari B12)'].forEach((v,i)=>at(summary,36+i,1,[v]));
  at(summary,42,2,['Asia/Jakarta']);at(summary,43,2,[formula('B11&""')]);at(summary,44,2,[formula('B12&""')]);
  list(summary,'B5','Organizations');list(summary,'B6','Programs');list(summary,'B25','EventStatus');date(summary,'B9');time(summary,'B10');time(summary,'B22');integer(summary,'B23:B24');
  const rundown=sheet('RUNDOWN',4,['No','Mulai','Selesai','Durasi (menit)','Segmen','Kegiatan / detail','Lokasi','Kebutuhan','PIC','Catatan','Status butir','Evaluasi','Solusi','ID butir'],[7,12,12,14,22,48,24,32,24,35,22,35,35,26]);
  at(rundown,1,1,['Rundown Master']);at(rundown,2,1,['Isi kegiatan dan durasi; waktu dihitung. ID butir tetap saat urutan berubah.']);rundown.merges=['A1:N1','A2:N2'];
  for(let r=5;r<=1004;r++)at(rundown,r,1,[formula(`IF(F${r}="","",COUNTA(F$5:F${r}))`),formula(`IF(OR(F${r}="",D${r}="",RINGKASAN!$B$10=""),"",RINGKASAN!$B$10+SUM(D$4:D${r-1})/1440)`,'time'),formula(`IF(B${r}="","",B${r}+D${r}/1440)`,'time')]);
  number(rundown,'D5:D1004');list(rundown,'E5:E1004','Segments');list(rundown,'K5:K1004','ItemStatus');
  const field=sheet('FIELD',6,['Waktu','Segmen','Kegiatan','PIC','Kebutuhan'],[19,22,48,25,35]);
  at(field,1,1,[formula('"FIELD RUNDOWN: "&RINGKASAN!B8')]);at(field,2,1,['Tanggal',formula('IF(RINGKASAN!B9="","",RINGKASAN!B9)','date'),'Mulai',formula('IF(RINGKASAN!B10="","",RINGKASAN!B10)','time')]);
  at(field,3,1,['Tema',formula('RINGKASAN!B17&""'),'PIC',formula('RINGKASAN!B14&""')]);at(field,4,1,['Lokasi',formula('RINGKASAN!B13&""'),'Timekeeper',formula('RINGKASAN!B15&""')]);field.merges=['A1:E1'];
  for(let r=7;r<=1006;r++){const q=r-2;at(field,r,1,[formula(`IF(RUNDOWN!F${q}="","",IF(RUNDOWN!B${q}="","Jam belum diisi",TEXT(RUNDOWN!B${q},"hh:mm")&"–"&TEXT(RUNDOWN!C${q},"hh:mm")))`),...[['E'],['F'],['I'],['H']].map(([c])=>formula(`IF(RUNDOWN!F${q}="","",RUNDOWN!${c}${q}&"")`))]);}
  // shortcut: initial print area covers 34 activities; extend Print Area for longer XLSX rundowns.
  field.print={area:'A1:E40',repeatRows:'$1:$6',orientation:'landscape'};
  const team=sheet('TIM',3,['No','Mover','Divisi / peran','Tugas','Konfirmasi','ID penugasan'],[7,28,25,45,23,26]);
  const needs=sheet('KEBUTUHAN',3,['No','Barang','Jumlah','Satuan','Sumber','PIC','Status','ID kebutuhan'],[7,35,14,16,22,28,22,26]);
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
  return [start,summary,rundown,field,team,needs,budget,recap,lists()];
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
export function buildMsaTemplate(kind){const spec=templateSheets(kind);return buildWorkbook([],{sheets:spec.sheets,definedNames:spec.definedNames});}

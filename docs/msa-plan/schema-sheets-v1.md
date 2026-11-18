# Kamus Sheets MSA v1 — template workbook v2

Tanggal: 14 November 2026. Paket H3/2H-b. Acuan konseptual: `MSA_PRODUCT_VISION.md` §4 dan grand plan §2H. Ini kontrak **template interim**, bukan schema database/API yang sudah diimplementasikan. Generator: `backend/msa-sheet-templates.mjs`. Semua template mencantumkan `msa-schema=sheets-v1`; format workbook `planning-v2`, `riwayat-v2`, `absensi-v2`.

## Identitas dan periode

- `event_id`: teks literal unik dalam register Riwayat, contoh fiktif `evt_contoh_0001`. Dibuat sekali oleh admin saat mendaftarkan event; salin ke RINGKASAN dan Riwayat. Gunakan ID MSA yang sudah ada bila tersedia. Jangan memakai rumus acak/ROW/tanggal sebagai ID. Salinan template wajib mendapat ID baru; reschedule mempertahankan ID.
- `attendance_session_id`: ID literal sesi absensi, contoh fiktif `ses_contoh_0001`; berbeda dari ID butir rundown dan event. Salin dari register ke baris ID sesi matriks. Satu event boleh tidak memiliki absensi. Untuk beberapa sesi per event, gunakan tab SESI (satu baris per tautan), bukan menggandakan baris event Riwayat. Kolom ID sesi pada Riwayat hanya untuk satu sesi utama; semua tautan dicatat di SESI.
- Sesi legacy mempertahankan `serviceSessionId` dan namespace asal, sekolah/kelompok serta batch. ID Sheets tidak otomatis memberi izin atau membuat sesi di backend. Pemetaan ke `eventAttendanceLinks` memerlukan verifikasi; satu sesi legacy hanya boleh menuju satu event kanonik. Jangan menautkan otomatis berdasarkan tanggal/nama.
- `period`: Natal = `Natal YYYY`, musim Desember YYYY–Januari YYYY+1 (Januari masuk tahun sebelumnya); bulan lain ditandai perlu diperiksa, periode manual tidak ditebak. Goes to School = `TA YYYY/YYYY+1`, Juli–Juni. Program lain = `YYYY` tahun kalender. Tanggal belum pasti: kosongkan tanggal dan periode, isi catatan. Jangan memperbaiki periode/data v1 otomatis; keputusan H2 tetap menunggu pengguna.
- `service_date`: tanggal lokal WIB, `dd/mm/yyyy`; model kelak date-only atau waktu ter-normalisasi + `Asia/Jakarta` sesuai kontrak final. Jam mulai adalah angka pecahan hari; `time_notes` menampung “Pagi” atau rentang sumber, bukan konversi spekulatif.
- `partner_name` = pihak pengundang. `location` hanya untuk venue/alamat yang berbeda atau menambah informasi; kosongkan bila hanya mengulang nama mitra. Kontak eksternal hanya untuk pengguna berwenang; jangan memasukkan nomor telepon relawan dalam ekspor.

## Event, perencanaan dan baris Riwayat

Urutan A:W berikut adalah kontrak identik `REKAP!A17:W18` ↔ `Riwayat!A1:W`. A:U mempertahankan posisi v1; B berubah dari teks Jam menjadi waktu Jam mulai. V/W adalah tambahan. Tidak ada migrasi v1 dalam paket ini.

| ID stabil | Label sheet | Tipe | Wajib | Nilai diizinkan / sumber | Padanan model usulan §4 |
|---|---|---|---|---|---|
| service_date | Tanggal | date | FINAL | tanggal valid; input | serviceEvents.localDate |
| start_time | Jam mulai | time | opsional | 0 ≤ angka < 1; input | serviceEvents.startAt + timeZone |
| organization_name | Organisasi | text | ya | DAFTAR organisasi; input | organizations.name, resolve ke organizationId |
| program_name | Program | text | opsional | DAFTAR program; input | programs.name, resolve ke programId |
| period | Periode | text | saat tanggal pasti | aturan periode di atas; rumus perencanaan / nilai di Riwayat | serviceEvents.period (usulan) |
| service_name | Nama pelayanan | text | ya | teks; input | serviceEvents.name |
| partner_name | Mitra / yang mengundang | text | opsional | nama resmi; input | mitra, snapshot event |
| partner_contact | PIC mitra (kontak) | text privat | opsional | nama/kontak, akses terbatas; input | kontak mitra berizin |
| location | Lokasi | text | opsional | venue berbeda dari mitra; input | venue, snapshot event |
| theme | Tema | text | opsional | input | rundown event / dokumen |
| puppet_story | Cerita panggung boneka | text | opsional | input Detail program | rundown event / dokumen |
| activity_type | Jenis kegiatan | text | opsional | input; metode bukan program | template/metode rundown |
| internal_pic | PIC ABC | text | FINAL | nama; input | serviceAssignments (resolve profil) |
| team_names | Tim | text | opsional | rumus TEXTJOIN dari TIM / snapshot Riwayat | serviceAssignments, bukan identitas |
| team_count | Jumlah tim | integer | opsional | ≥0; rumus TIM / nilai Riwayat | agregat serviceAssignments |
| children_count | Peserta anak | integer | opsional | ≥0; input aktual, kosong ≠ nol | hasil event / agregat absensi terverifikasi |
| adults_count | Peserta dewasa | integer | opsional | ≥0; input aktual | hasil event |
| documentation_url | Dokumentasi | URL | opsional | tautan berizin; input | dokumen pelayanan |
| workbook_url | Tautan workbook | URL | opsional | input sekali URL berkas; ID adalah pengait utama | job/proyeksi Sheets |
| notes | Catatan | text | opsional | sumber/ketidakpastian/evaluasi; input | dokumen/evaluasi pelayanan |
| event_id | ID event MSA | text | FINAL | literal unik, tidak berubah; input | serviceEvents.id |
| time_notes | Keterangan jam | text | opsional | jam sumber bebas; input | serviceEvents.timeNotes (usulan) |
| attendance_session_id | ID sesi | text | bila absensi tunggal | literal dari SESI; input | eventAttendanceLinks.serviceSessionId |

Field perencanaan tambahan (bukan kolom Riwayat):

| ID stabil | Label | Tipe | Wajib | Nilai / sumber | Padanan model |
|---|---|---|---|---|---|
| time_zone | Zona waktu | text | ya | Asia/Jakarta, konstanta | serviceEvents.timeZone |
| event_status | Status | enum | ya | DRAF/FINAL; input | serviceEvents.status (pemetaan final belum ditetapkan) |
| timekeeper | Timekeeper | text | opsional | input | serviceAssignments |
| subtitle | Sub-tema | text | opsional | input | rundown/dokumen |
| scripture | Ayat | text | opsional | input | rundown/dokumen |
| objective | Tujuan | text | opsional | input | rundown/dokumen |
| departure_place | Berangkat dari | text | opsional | input | logistik event (usulan) |
| departure_time | Jam berangkat | time | opsional | 0 ≤ angka <1; input | logistik event (usulan) |
| target_children | Target peserta anak | integer | opsional | ≥0; input, bukan jumlah aktual | serviceEvents target (usulan) |
| target_adults | Target peserta dewasa | integer | opsional | ≥0; input | serviceEvents target (usulan) |
| evaluation | Evaluasi umum | text | opsional | input setelah event | dokumen/evaluasi |
| follow_up | Tindak lanjut | text | opsional | input | dokumen/evaluasi |
| recorded_by | Diisi oleh | text | opsional | input; bukan bukti actor server | dokumen/provenance |
| duration_minutes | Total durasi | number | rumus | SUM durasi butir | versi rundown |
| end_time | Jam selesai | time | rumus | mulai + durasi /1440 | versi rundown |
| review_count | Butir perlu diperiksa | integer | rumus | COUNTIF status | versi rundown |

## Butir rundown, tim, kebutuhan, anggaran

Semua ID diisi sekali saat item didaftarkan; tidak berubah saat urutan/tanggal berubah. Nomor tampilan hanya rumus. Nama relawan tidak otomatis ditautkan ke akun/profil berdasarkan kesamaan nama.

| Entitas · ID field | Label | Tipe | Wajib | Nilai / sumber | Padanan §4 |
|---|---|---|---|---|---|
| rundown · item_id | ID butir | text | saat terdaftar | literal unik dalam event; input | rundown event, item.id |
| rundown · display_order | No | integer | rumus | urutan baris tampilan | ordered item IDs; urutan disimpan eksplisit kelak |
| rundown · start_time / end_time | Mulai / Selesai | time | rumus | jam event + durasi kumulatif | versi rundown |
| rundown · duration_minutes | Durasi (menit) | number | ya | ≥0; input | item.durationMinutes |
| rundown · segment | Segmen | enum | opsional | DAFTAR, bisa ditambah; input | template/metode rundown |
| rundown · activity | Kegiatan / detail | text | ya | input | item.content |
| rundown · location | Lokasi | text | opsional | input | item.location |
| rundown · requirements | Kebutuhan | text | opsional | input | item.requirements |
| rundown · pic | PIC | text | opsional | input | penugasan item |
| rundown · notes | Catatan | text | opsional | input | item.notes |
| rundown · item_status | Status butir | enum | ya | Perlu diperiksa/Siap; input | versi rundown |
| rundown · evaluation / solution | Evaluasi / Solusi | text | opsional | input | dokumen/evaluasi |
| team · assignment_id | ID penugasan | text | saat terdaftar | literal unik; input | serviceAssignments.id |
| team · volunteer_name | Mover | text | ya | input, tanpa telepon | volunteerProfiles (resolve terverifikasi) |
| team · role / task | Divisi / peran / Tugas | text | opsional | input | serviceAssignments |
| team · confirmation | Konfirmasi | enum | ya | Belum dihubungi/Menunggu/Ya/Tidak; input | serviceAssignments.status |
| requirement · requirement_id | ID kebutuhan | text | saat terdaftar | literal unik; input | logistik event, belum entitas §4 |
| requirement · item_name | Barang | text | ya | input | logistik event (usulan) |
| requirement · quantity | Jumlah | number | ya | ≥0; input | logistik event (usulan) |
| requirement · unit | Satuan | text | opsional | input | logistik event (usulan) |
| requirement · source | Sumber | enum | ya | Inventaris/Beli/Pinjam/Donasi; input | inventaris Fase 3, belum diimplementasikan |
| requirement · pic | PIC | text | opsional | input | serviceAssignments |
| requirement · status | Status | enum | ya | Belum/Disiapkan/Dibawa/Kembali; input | logistik event (usulan) |
| budget · budget_item_id | ID anggaran | text | saat terdaftar | literal unik; input | keuangan Fase 4, belum entitas §4 |
| budget · category | Pos | text | ya | input | keuangan Fase 4 |
| budget · estimate / actual | Estimasi / Realisasi | number IDR | opsional | ≥0; input | keuangan Fase 4 |
| budget · receipt_url | Tautan nota | URL | opsional | berizin; input | dokumen/keuangan Fase 4 |
| budget · notes | Catatan | text | opsional | input | dokumen/keuangan Fase 4 |

## Sesi absensi, anak dan kehadiran

Template kosong; tidak mengimpor atau menyalin data anak H2. Sesi yang selesai dengan nol hadir tetap dihitung sebagai sesi: penyebut = kolom dengan tanggal **dan** ID sesi. Kolom tanggal tanpa ID tidak masuk rekap dan muncul di Perlu dicek. Centang di kolom kosong tidak dihitung. Persentase merupakan rasio seluruh sesi terdaftar pada matriks, bukan ukuran keaktifan individual berdasarkan tanggal masuk/keluar.

| ID field | Label | Tipe | Wajib | Nilai / sumber | Padanan model |
|---|---|---|---|---|---|
| event_id | ID event MSA (SESI) | text | ya | input dari Riwayat | eventAttendanceLinks.eventId |
| attendance_session_id | ID sesi (SESI/baris 3) | text | ya | literal unik; input | serviceSessionId legacy / link |
| service_date | Tanggal (SESI/baris 5) | date | ya | tanggal pasti; input | sesi lama date-only WIB |
| location | Lokasi / tab absensi | text | ya | tab lokasi yang sama; input | snapshot sesi/link |
| legacy_namespace | Namespace asal | text | bila legacy | input, bukan tenant | eventAttendanceLinks namespace |
| school_id / group_id | ID sekolah / ID kelompok | text | bila legacy | ID lama; input | scope legacy, tidak digabung |
| session_notes | Catatan sesi | text | opsional | input ketidakpastian | dokumen/provenance |
| child_id | ID anak | text | ya | ID stabil, tidak dipakai ulang; input | students.id legacy |
| child_name | Nama | text privat | ya | input terbatas | students.name |
| school_class | Kelas / kelompok | text | opsional | input | students.schoolClass / snapshot |
| child_status | Status | enum | ya | Aktif/Tidak aktif; input | lifecycle siswa, bukan menghapus histori |
| inactive_date | Tanggal nonaktif | date | saat nonaktif | input | lifecycle/snapshot (usulan) |
| inactive_reason | Alasan nonaktif | text privat | saat nonaktif | Pindah/Berhenti/lainnya; input | lifecycle/audit (usulan) |
| present | Hadir | boolean | per sesi | centang = hadir; kosong/FALSE = belum ditandai/tidak hadir, tidak membedakan izin/sakit | attendance record; importer wajib review |
| attendance_total / attendance_ratio | Total hadir / % hadir | number | rumus | hanya sesi bertanggal+ber-ID | agregat, bukan record baru |
| birth_date | Tanggal lahir | date privat | opsional | tanggal valid ≤ hari ini; input Ulang Tahun | students private data, admin berwenang |
| review_reason | Perlu dicek | text | rumus | ID/nama duplikat, lifecycle, tanggal lahir/sesi | indikator, bukan koreksi |

Nonaktif: isi tanggal/alasan, ubah status; jangan hapus baris, ID, checkbox atau versi historis. Reaktivasi/koreksi wajib dicatat manual dalam catatan versi sampai audit MSA tersedia. Warning protection bukan kontrol akses: batasi berbagi secara manual ke admin berwenang; jangan publikkan link. Data privat anak tidak boleh masuk repo/fixture/log/ekspor publik.

## Batas kompatibilitas dan kapasitas

- Sheets locale `in_ID`: rumus `;`, array kolom `\`. XLSX menyimpan rumus OOXML dalam bahasa Inggris dengan `,` (bukan sintaks locale Sheets).
- Generator menyiapkan 1.000 butir rundown, 1.000 event, 300 anak/lokasi, 104 kolom sesi/lokasi. Tambah baris/kolom dengan menyalin baris/kolom terakhir lengkap (termasuk rumus/validasi) dan memperluas seluruh rentang ringkasan terkait di XLSX maupun Sheets. Ini bukan kapasitas aplikasi produksi.
- Dropdown Sheets merujuk kolom DAFTAR terbuka; XLSX memakai defined names sampai baris 1.000. Tambahkan pilihan dalam batas itu; perluas defined names bila melewatinya.
- FIELD XLSX: area awal A1:E40 (34 baris kegiatan), A4 landscape, fit lebar 1 halaman, header baris 1–6 berulang. Perluas Print Area bila kegiatan melewati baris 40; tidak otomatis mengikuti isian baru. Google Sheets API tidak menyediakan pengaturan cetak tersebut; MULAI memberi langkah File > Cetak > Sel terpilih > A4 > Lanskap > Sesuaikan lebar > Ulangi baris dibekukan. Hasil cetak harus diperiksa di pratinjau.
- Penulis XLSX tidak mengevaluasi rumus: Excel/Sheets menghitung saat dibuka; tampilan FILTER memerlukan Excel yang mendukung dynamic arrays (Microsoft 365/Excel 2021 atau lebih baru). Boolean + validasi TRUE/FALSE adalah fallback portabel checkbox; checkbox native ditambahkan di Sheets. Importer siswa tetap menolak formula dan hanya membaca sheet pertama: generator template tidak mengubah kontrak impor siswa.
- Pembuatan lokal: `node generate-msa-templates.mjs DIREKTORI_KELUARAN`. Tiga template kosong dibuat; berkas yang sudah ada tidak ditimpa. Tidak ada endpoint baru atau aktivasi modul MSA. Rekap Tahunan mengikuti pilihan Program di DAFTAR sampai baris 1.000, bukan hanya enam nilai awal.

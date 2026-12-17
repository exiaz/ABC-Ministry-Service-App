# Grand plan MSA: kerangka kerja, fase dan antrean (Claude, orkestrator)

Agen: Claude Opus 5.5 (orkestrator/arsitek) · Branch: development · Baseline: e939077 · Tanggal: 2026-11-14
Acuan arah: brief terkonsolidasi pengguna, terdaftar sebagai [docs/msa-plan/BRIEF.md](../msa-plan/BRIEF.md) (salinan utuh, 14 November 2026). Dasar fakta: [audit brief](2026-11-14-claude-audit-brief-msa.md).
Status: **RENCANA, bukan izin implementasi.** Tiap paket kerja tetap dimulai atas persetujuan pengguna. P7 (audit akhir UI) dikerjakan di sesi lain; rencana ini tidak menyentuh berkasnya. Produksi: NO-GO.

## 1. Prinsip yang mengikat seluruh rencana

1. **Fondasi izin dulu.** Semua modul baru (relawan, inventaris, keuangan, Assignment Manager) bergantung pada izin bercakupan. Membangunnya di atas empat model izin sekarang berarti model kelima. Fase 1 menyatukannya; UI Role Editor penuh baru di Fase 5.
2. **Aditif dan berflag.** Modul baru masuk sebagai modul `backend/msa-*.mjs` + halaman `msa-*.html/js`, di balik flag `ABC_MSA_*` mati default, data fiktif `test-*`. Tidak ada rewrite, framework, bundler atau dependensi baru tanpa persetujuan.
3. **Satu sistem tampilan.** Halaman baru memakai komponen `ui-*` dan token Pil. Mockup dibuat sebelum implementasi, bukan sambil jalan.
4. **Rancang satu fase di depan, bangun satu fase sekarang.** Spesifikasi dan mockup fase N+1 disiapkan selama fase N dikerjakan; fase N+2 belum dirancang rinci agar tidak terbuang.
5. **Yang butuh data nyata berhenti di gerbang.** Foto anak, lokasi staf, dokumen keuangan, kontak relawan dan pengiriman pesan nyata menunggu gate Production Readiness dan keputusan pemilik data.

## 2. Pembagian peran

| Pihak | Tanggung jawab | Tidak melakukan |
|---|---|---|
| **Orkestrator (sesi ini)** | ADR, spesifikasi, matriks izin, model data, brief worker, brief mockup, tinjauan diff/tangkapan layar, integrasi ke `development`, laporan, usulan commit | Implementasi besar sendiri tanpa pilihan pengguna; menyentuh berkas P7 |
| **Codex** | Default `backend/`, auth/sesi/otorisasi, `firestore.rules`, model data, tes emulator | Teks/markup UI kecuali ditugaskan |
| **Worker UI (Sonnet 5.5 / Antigravity)** | Halaman `msa-*.html/js/css` dari spesifikasi dan mockup yang disetujui | Mengubah kontrak API |
| **Sesi mockup (chat Artifact)** | Mockup layar dari brief mockup; beberapa varian bila arah belum jelas | Kode produksi |
| **Pengguna** | Memilih arah, memilih worker tiap paket, menyetujui commit/push/hapus, menyediakan contoh data/sheet | — |

Pilihan worker ditanyakan ke pengguna sebelum tiap paket non-perencanaan (rekomendasi diberikan beserta alasan kuota/kecocokan). Opsi yang disetujui pengguna: **Sonnet 5.5 (medium)** atau **Codex 6.1 Sol (medium/high)**, ditambah Antigravity dan orkestrator sendiri.

## 3. Siklus satu paket kerja

```
G0 Spek ── G1 Mockup* ── G2 Brief worker ── G3 Implementasi ── G4 Verifikasi ── G5 Tinjauan ── G6 Integrasi
(orkes.)   (sesi chat,   (orkestrator,       (worker, worktree  (orkestrator:     (independen;      (orkestrator:
           dipilih       prompt di           ../abc-msa-wt/     check, test,      adversarial bila  git apply, ulang
           pengguna)     docs/msa-plan/)     <agen>-<paket>)    emulator, layar)  auth/data)        tes, laporan, commit
                                                                                                    atas izin)
* G1 hanya untuk paket yang punya layar baru.
```

- **Kriteria masuk G3:** spek + matriks izin paket disetujui; mockup dipilih (bila ada); daftar berkas yang boleh ditulis tertulis di brief.
- **Kriteria keluar G4:** `npm.cmd run check`, `npm.cmd test`, suite emulator paket, tes batas izin (termasuk penolakan), tangkapan 360/390/768/1365 untuk layar; tidak ada assertion yang dilemahkan.
- **Paralelisme (diputuskan 14 November 2026):** maksimal **dua penulis bersamaan**, masing-masing di worktree sendiri dengan himpunan berkas yang tidak beririsan (biasanya satu backend + satu UI). Alasan: integrasi tetap satu per satu oleh orkestrator, sehingga penulis ketiga hanya menambah antrean tinjauan dan risiko konflik, tidak mempercepat hasil. Riset dan rancangan baca-saja boleh berjalan bersamaan tanpa batas. Integrasi ke workspace bersama tetap satu per satu oleh orkestrator.
- **Titik tabrakan bersama** (`msa-session.js`, `msa-portal.js`, `backend/msa-portal-session.mjs`, `server.mjs`, `admin-server.mjs`, `package.json`): worker **tidak** menyuntingnya; worker mencatat kebutuhan di laporan, orkestrator menerapkannya saat integrasi.

### Alur mockup (sesi Artifact)

1. Orkestrator menulis **brief mockup** di `docs/msa-plan/mockup/Mx-<nama>.md`: tujuan layar, pengguna dan izin yang melihatnya, data nyata yang tersedia dari API (tidak menampilkan yang tidak didukung), keadaan (kosong, memuat, galat, ditolak, berhasil), lebar 360 dan 1365, token Pil, teks Indonesia.
2. Pengguna membawa brief ke sesi mockup Artifact; hasilnya varian layar.
3. Pengguna memilih varian; orkestrator meninjau terhadap aksesibilitas (target 48 px, kontras AA, status ikon + teks) dan izin, lalu menulis spesifikasi UI yang dirujuk brief worker.
4. Tautan Artifact terpilih dicatat di brief mockup sebagai acuan; mockup tidak disalin ke repositori kecuali pengguna meminta.

## 4. Fase (disesuaikan dengan keadaan repositori)

Fase brief dipertahankan urutannya. Penyesuaian: Fase 0 kini singkat karena audit sudah selesai; **Rundown/BibleMax (Stage 10 lama) masuk Fase 2** sebagai field "Rundown" pada event (brief §4), dan **proyeksi Google Sheets (Stage 11 lama) masuk Fase 5** sebagai integrasi. Stage 12 Relawan lama menjadi bagian Fase 2.

### Fase 0 — Stabilisasi (sekarang, sebagian di sesi lain)
- P7 selesai dan ter-commit (sesi lain).
- ✅ Brief didaftarkan sebagai `docs/msa-plan/BRIEF.md`; rujukan di `AGENTS.md`. Roadmap lama di `MSA_PRODUCT_VISION.md` §11, `MASTER_BRIEF.md`, README dan `MSA_ACCOUNT_ARCHITECTURE.md` diganti rujukan ke rencana ini (14 November 2026, belum di-commit).
- `PROJECT_STATUS.md`: entri arah baru sudah ditambahkan; entri P4–P7 menyusul setelah P7 ter-commit (integrator).
- Pembersihan 24 worktree/branch `agent/*` yang sudah termuat (butuh izin per daftar).
- **Selesai bila:** `development` bersih, semua suite hijau, brief dirujuk, tidak ada worktree kedaluwarsa.

### Fase 1 — Fondasi izin dan organisasi (prioritas tertinggi)
| Paket | Isi | Pemilik | Mockup |
|---|---|---|---|
| 1A ADR-001 | Model izin terpadu: katalog izin di kode, peran sebagai data (ID tetap + label), pemberian peran bercakupan dan berjangka, penugasan tanggung jawab berpaket izin, tolak-default, tanpa hierarki numerik. Pemetaan empat model lama ke peran sistem bawaan. Matriks izin (brief bagian F) dan model data (bagian G) | Orkestrator | — |
| 1B Tinjauan ADR | Tinjauan adversarial atas ADR (eskalasi hak, pencabutan, lintas organisasi) | Codex (baca-saja) | — |
| 1C Modul `msa-authz` | Implementasi aditif di balik `ABC_MSA_AUTHZ`: penyimpanan peran/pemberian/penugasan, fungsi `can(actor, izin, sumber daya)` transaksional, kedaluwarsa, audit penolakan, penjaga Superadmin terakhir. Adapter: Stage 8/9 membaca dari model baru tanpa mengubah perilaku | Codex | — |
| 1D Inspektor akses efektif | API baca-saja + layar Superadmin "Akses efektif": pilih pengguna, lihat izin efektif per organisasi dan alasan izin yang hilang. Langkah pertama "Preview Access as User" | Codex (API) + worker UI | **M1** |
| 1E Konteks organisasi | Pemilih organisasi di kerangka portal (hanya organisasi berizin), konteks dikirim per permintaan, label peran teknis tidak dikirim ke klien non-Superadmin (`describe()` kini mengirim `role`) | Codex + orkestrator (navigasi inti) | **M1** |
- **Tes penerimaan:** skenario brief 1, 3, 4, 5, 8 lulus pada emulator (skenario 2 butuh 2C).
- **Selesai bila:** semua pemeriksaan izin modul baru lewat `msa-authz`; modul lama tetap lulus regresi tanpa perubahan kontrak.

### Fase 2 — Pelayanan dan relawan
| Paket | Isi | Mockup |
|---|---|---|
| 2A Direktori mitra | Organisasi mitra (gereja/sekolah/yayasan/komunitas), banyak kontak, riwayat pelayanan | M2 |
| 2B Event diperluas | Mitra + kontak, tema, cerita boneka (katalog), tim, peserta anak/dewasa terpisah dari ukuran tim, catatan/evaluasi | M2 |
| 2C Assignment Manager | Layar supervisor: "Tugaskan Mentor", "Tugaskan PIC Pelayanan", periode, status; tanpa akses Role Editor | **M3** |
| 2D Direktori relawan | Profil di atas akun A1/A2 yang ada, minat, preferensi komunikasi, catatan persetujuan, riwayat | M4 |
| 2E Undangan + RSVP | Manual/semi-manual dahulu: pratinjau pesan, buka WhatsApp click-to-chat / `mailto:` di perangkat staf, status pesan/undangan/penugasan/kehadiran terpisah. Tanpa API pengiriman | M4 |
| 2F Rundown ✅ (selesai 28 Nov, `5f5b4f7`..`9c49684`) | Editor rundown event (urutan stabil, revisi, terbit) sesuai `MSA_PRODUCT_VISION.md` §5; template BibleMax menunggu materi pemilik metodologi | M5 |
| 2G Impor riwayat Sheets | Pemetaan kolom, pratinjau, deteksi duplikat, laporan galat, rollback. Struktur sumber di bawah | M5 |
- Tes: skenario 2. Urutan internal: 2A → 2B; 2C paralel dengan 2A; 2D → 2E; 2F dan 2G terakhir.

#### Struktur sumber 2G (dibaca 14 November 2026, hanya baris judul)

Workbook "Rekap Christmas Ministry" (ID di brief pengguna), lima tab. Hanya judul kolom yang dibaca; isi baris, kontak dan dokumentasi tidak dibuka dan tidak disalin ke repositori.

| Tab | Baris judul | Kolom |
|---|---|---|
| Natal 2023, Natal 2024 | 4 (subjudul 5) | NO, HARI, TANGGAL, TEMPAT, PESERTA (Anak, Dewasa), DOKUMENTASI |
| pelayanan 2023 | 4 (subjudul 5) | sama + **Mover**; judul tab berkata "Natal 2023": perlu klarifikasi apakah duplikat |
| Natal 2025 | 3 (subjudul 4) | NO, HARI, TANGGAL, TEMPAT, PESERTA (Anak, Dewasa), What To Do, Tema Natal, Cerita PanBo, PIC, Team, DOKUMENTASI |
| Natal 2026 | 3 (subjudul 4) | seperti 2025 + **JAM** dan **CP Gereja** |

Pemetaan awal ke model Fase 2 (usulan):

| Kolom sumber | Tujuan MSA | Catatan |
|---|---|---|
| Nama tab / tahun | Program "Natal" + tahun pelayanan | Program dibuat eksplisit sekali, bukan dari nama tab otomatis |
| HARI, TANGGAL, JAM | `startDate`, `startTime`, zona Asia/Jakarta | HARI hanya validasi silang; format tanggal teks harus dipratinjau; JAM kosong sebelum 2026 |
| TEMPAT | Mitra (direktori 2A) + label tempat event | Pencocokan nama mitra ditinjau manusia, bukan otomatis |
| CP Gereja | Kontak mitra | Data pribadi: impor hanya untuk pengguna berizin, tidak ke log/laporan |
| PESERTA Anak / Dewasa | `childrenServed`, `adultsServed` | Terpisah dari ukuran tim |
| What To Do | Jenis/format kegiatan atau catatan | Perlu contoh nilai untuk memastikan |
| Tema Natal | Tema pelayanan | |
| Cerita PanBo | Katalog cerita boneka (banyak per event) | Nama cerita dinormalisasi lewat pratinjau |
| PIC, Team, Mover | PIC internal + anggota tim | Nama tidak dicocokkan otomatis ke akun; tinggal sebagai teks historis sampai ditautkan manual |
| DOKUMENTASI | Tautan dokumentasi | Disimpan sebagai tautan, tidak diunduh |
| NO | Diabaikan | Kunci duplikat: tahun + tanggal + tempat |

Jawaban pengguna (14 November 2026): "Mover" adalah sebutan relawan ("Kakak Mover"), jadi kolom Mover = tim relawan. Tab "pelayanan 2023" adalah **tab tersembunyi** (gid 681419383) di workbook Natal yang sama; pengguna tidak melihatnya karena tersembunyi. Statusnya (draf lama atau duplikat) masih perlu dipastikan sebelum diimpor.

#### Sumber lain (dibaca 14 November 2026, struktur saja)

Hanya baris judul dan contoh tata letak yang dibaca. Nama anak tidak dibaca; nama tim yang terlihat pada contoh rundown tidak disalin ke repositori.

| Workbook | Isi | Struktur | Dipakai di |
|---|---|---|---|
| Bible Max ABC Goes to School | ±40 tab rundown, satu per pelayanan (`<Sekolah> <tanggal>`, mis. Pakel, Airlangga, Kertajaya, Pondok Kasih Day 1–6, Paskah, Elyon), 3 tersembunyi termasuk "PIC" | Kepala: Tema, Ayat, Tujuan. Baris: segmen (Persiapan, Welcoming, Aktivitas, PAW, Ice Breaker, Firman Tuhan, Mentoring), Detail, Needs, Notes, PIC, Durasi, Waktu; kolom EVALUASI dan SOLUSI. Tab terbaru **MASTER** + **FIELD** (Kertajaya 13 Nov): status DRAFT/FINAL, timekeeper, mulai/total/selesai, panel rapat "x sesi perlu diperiksa", jam berangkat dari Castle, PIC/dokumentasi/tim | 2F rundown (model utama), 2G impor riwayat event |
| Bible Max Pojok Ceria 2025 | Tab per bulan (Jul 2025–Nov 2026; 2025 tersembunyi), POKSAMI, PIC, **NOV 26 MASTER/FIELD** untuk Taman Flora | Main/Sub Theme, PIC, TEAM, lalu TIME, DURATION, DETAILS, TOOLS, PIC, NOTES, EVALUASI. Tools memuat barang habis pakai (mis. dus Milo) | 2F, 2G; tautan ke inventaris/FEFO Fase 3 |
| Bangkit Indonesia 2026 (LPKA Blitar) | PANITIA, RUNDOWN, DETAIL GAME, BUDGETING, TRANSPORTASI, KELOMPOK | Rundown: Time, Duration, To Do, **Location**, Needs, PIC, Notes. Panitia: divisi → penanggung jawab. Budgeting: pos, nilai, catatan | 2F (lokasi per butir), penugasan per divisi (2C), anggaran event (Fase 4) |
| Absen ABC Movement Goes to School | Tab per sekolah (PaKel, Airlangga, Kertajaya), Report, tab Kelas 1–6 lama tersembunyi | Matriks: No, Nama, lalu kolom bulan dengan tanggal pelayanan di bawahnya, TOTAL | Hanya acuan pemetaan; **data anak nyata** |
| Absen POKCER Bulak | Data Lengkap, CSV, Absen 25/26, Ultah | Matriks: No, NAMA, kolom bulan, Poin | Hanya acuan pemetaan; **data anak nyata** |
| Mission trip Papua 2024 | Berkas Office (.xlsx) di Drive | **Belum terbaca**: Sheets API menolak berkas Office | Perlu dikonversi ke Google Sheets atau izin unduh |

Implikasi untuk rencana:
- **2F Rundown** dimodelkan dari pola nyata di atas: kepala event (tema, sub-tema, ayat, tujuan, timekeeper, jam berangkat), butir berurutan (waktu, durasi, segmen, detail, lokasi, kebutuhan, PIC, catatan) dan evaluasi/solusi per butir, status DRAFT/FINAL, serta dua tampilan: **Master** (perencanaan dan rapat) dan **Field** (lembar ringkas hari-H). Segmen BibleMax menjadi pilihan template, bukan urutan wajib (sesuai `MSA_PRODUCT_VISION.md` §5).
- **"Needs/Tools"** kelak dapat ditautkan ke inventaris (Fase 3), termasuk pemakaian Milo yang menjadi dasar FEFO.
- **Panitia per divisi** menunjukkan penugasan per event perlu peran bebas per divisi, bukan hanya PIC tunggal (masuk ADR-001 dan 2C).
- **Absensi historis anak tidak diimpor pada fase fiktif.** Formatnya matriks nama × tanggal yang tidak sejalan dengan model absensi per sesi; impor data anak nyata menunggu gate Production Readiness. Yang dipakai sekarang hanya bentuknya, untuk merancang importer dengan data tiruan.
- Pojok Ceria Taman Flora: tidak ada absensi, tetapi rundown-nya ada di tab "NOV 26 MASTER/FIELD" workbook Pojok Ceria.
- Tab tersembunyi (mis. "pelayanan 2023", file lama menurut pengguna) **dilewati secara default** oleh importer; pratinjau menampilkannya sebagai "dilewati" dan dapat disertakan manual.

### 2H — Workbook perencanaan standar dan format rekap (permintaan pengguna 14 November 2026)

Masalah: tiap tim membuat rundown dan rekap dengan format sendiri, staf admin terbatas, dan rekap lintas tahun (mis. riwayat Natal) sulit dibaca. Prinsip: **MSA menyimpan data terstruktur; workbook adalah keluaran dan alat bantu, bukan sumber data.** Rekap dihitung MSA dari event, bukan dengan menggabungkan berkas.

**Workbook perencanaan per pelayanan** (satu berkas per event, dibuat dari MSA; tab sama untuk semua program):

| Tab | Isi | Aturan |
|---|---|---|
| RINGKASAN | Organisasi, program, nama pelayanan, tanggal, jam mulai, mitra + lokasi, PIC, timekeeper, tema, sub-tema, ayat, tujuan, berangkat dari, target peserta anak/dewasa, status DRAF/FINAL, ID event | Satu nilai per sel; ID event untuk impor balik |
| RUNDOWN (Master) | No, mulai, selesai, durasi (menit, angka), segmen, kegiatan/detail, lokasi, kebutuhan, PIC, catatan, status butir (Perlu diperiksa/Siap), evaluasi, solusi | Mulai/selesai dihitung dari jam mulai + durasi kumulatif; segmen dari daftar template program |
| FIELD | Lembar ringkas hari-H: waktu, segmen, kegiatan, PIC, kebutuhan | Diturunkan dari RUNDOWN, siap cetak A4 |
| TIM | Mover, divisi/peran, tugas, konfirmasi | Tanpa nomor telepon di berkas ekspor |
| KEBUTUHAN | Barang, jumlah, satuan, sumber (inventaris/beli/pinjam), PIC, status | Kelak tertaut inventaris Fase 3 |
| ANGGARAN | Pos, estimasi, realisasi, tautan nota, catatan | Kelak tertaut nota/kas kecil Fase 4; opsional per program |
| REKAP | Peserta anak, dewasa, ukuran tim, cerita/tema, evaluasi umum, tautan dokumentasi | Diisi setelah pelayanan; jadi sumber laporan |
| DAFTAR | Pilihan segmen, peran, status | Tersembunyi; sumber dropdown |

**Format riwayat/rekap standar** (satu baris per pelayanan, kolom tetap lintas tahun dan program): Tahun · Tanggal · Hari · Jam · Organisasi · Program · Mitra · Lokasi · Kontak mitra (hanya pengguna berizin) · Tema · Cerita boneka · Jenis kegiatan · PIC · Tim (jumlah) · Peserta anak · Peserta dewasa · Dokumentasi · Catatan · ID event. Tampil di MSA sebagai tabel berfilter (tahun, program, mitra) dengan total, dan dapat diekspor XLSX dengan kolom yang sama. Riwayat Natal 2023–2026 hasil impor 2G langsung masuk format ini.

**Urutan dan ketergantungan:**
- 2H-a Spesifikasi kolom + template segmen per program (orkestrator), sekaligus menjadi skema field event/rundown di 2B/2F. Mockup tampilan Master/Field/Rekap masuk **M5**.
- 2H-b Ekspor XLSX banyak tab. Penulis XLSX yang ada (`xlsx.js`, `backend/msa-xlsx.mjs`) baru mendukung satu sheet berisi teks; perlu diperluas untuk banyak tab, angka, rumus waktu, dropdown, freeze pane dan lebar kolom, tanpa dependensi baru (Codex).
- 2H-c Tampilan rekap riwayat di MSA + ekspor (setelah 2G).
- Proyeksi langsung ke Google Sheets tetap Fase 5.

**Template interim (dibuat 14 November 2026, Drive pribadi pengguna, folder "MSA Template"):**
- "MSA – Template Perencanaan Pelayanan" (ID `1lESTEzZM9QAQ0cMVj4RodozYnkuShwr-76_7ux8Of4A`): 8 tab sesuai tabel di atas. Dipakai dengan File > Buat salinan per pelayanan. Mulai/selesai rundown, nomor baris, jumlah tim, total anggaran dan baris salin ke riwayat dihitung rumus; dropdown dari tab DAFTAR (dapat ditambah).
- "MSA – Riwayat Pelayanan" (ID `1zWOQTl9vE0bL3XWkKPEl2ALu5ceRioW-ycDidktSkik`): tab Riwayat (17 kolom isian + Tahun/Hari/Total terhitung), Rekap per tahun dan per program, DAFTAR.
- Locale `in_ID`, zona Asia/Jakarta: tanggal diketik dd/mm/yyyy, nama hari bahasa Indonesia, **rumus memakai `;` sebagai pemisah argumen**. Diverifikasi dengan baris uji (lalu dihapus): jam mulai/selesai, FIELD, hitungan "perlu diperiksa", rekap tahun/program.
- Kolom template = kolom importer 2G dan field event/rundown 2B/2F.
- **Revisi 14 November 2026 (permintaan pengguna):** template perencanaan mendapat tab MULAI (cara pakai, arti warna, tautan tab), warna tab, banding tabel, proteksi peringatan pada sel rumus, field Periode dan PIC mitra, serta metadata `msa-format=planning-v1` dan `msa-sheet=<tab>` untuk penautan MSA. Baris REKAP kini 21 kolom, sama persis dengan kolom isian Riwayat.
- Berkas Riwayat disusun ulang: tab Riwayat 21 kolom isian (termasuk Periode, PIC mitra, Cerita panggung boneka, Tim, Tautan workbook) + 4 kolom hitung (Tahun, Hari, Total, Mitra bertautan); **Rekap Tahunan** (pilih tahun; ringkasan ABC vs Yayasan dan daftar per organisasi dengan nama mitra bertautan ke worksheet); **Rekap Natal** (pilih periode; gereja, PIC gereja, tema, cerita, kegiatan, tim, peserta; tabel per periode); Rekap per Program; metadata `msa-format=riwayat-v1`.
- **Riwayat Natal 2023–2026 sudah diimpor** (94 baris; tab tersembunyi "pelayanan 2023" dilewati). Total per periode cocok dengan baris jumlah di sumber: 2023 2.676 anak/910 dewasa, 2024 3.376/1.004, 2025 3.115/170, 2026 3.360/10 (rencana). Pembersihan terbatas: jam yang tertulis di kolom tempat dipindah ke Jam; nilai "-" dikosongkan; rentang "30-50" tidak dijumlahkan dan dicatat di Catatan. Tautan tiap baris menuju tab sumber di workbook lama. Riwayat Goes to School, Pojok Ceria dan Bangkit belum diimpor.

### Fase 3 — Inventaris MVP
Lokasi berjenjang (organisasi → gedung → lantai → ruang → rak) sebagai data; registri aset tahan lama vs barang habis pakai, sumber perolehan terpisah; buku besar pergerakan stok transaksional (stok = jumlah pergerakan, tidak pernah ditimpa); transfer dengan status dalam perjalanan dan penerima; peminjaman Permintaan → Setuju → Keluar → Kembali → Inspeksi; penugasan kustodian/pemeriksa (lewat penugasan Fase 1, tanpa nama staf ditanam); batch donasi + kedaluwarsa + rekomendasi FEFO; stock opname dengan varians dan persetujuan. Paginasi wajib (batas 200 sekarang tidak cukup). Mockup **M6–M7**. Tes: skenario 6, 7.

### Fase 4 — Staf dan administrasi
Dasbor per tanggung jawab di atas kerangka yang sama; nota/kuitansi dengan status; kas kecil sebagai buku besar; riwayat pembelian terhubung ke event dan stok. Absensi kantor: **riset geofence dulu** (paket H), implementasi dengan stempel waktu server dan pengecualian berjangka teraudit, tanpa pelacakan lokasi terus-menerus. Mockup **M8–M9**.

### Fase 5 — Konfigurasi dan integrasi
Role Editor penuh (gaya Discord: daftar peran, kategori izin bertoggle, dampak sebelum simpan, riwayat), pratinjau visual dasbor sebagai pengguna, Appearance Editor (perluasan Visual Studio: tema, warna, logo, visibilitas widget, draf/terbit/rollback), template terkonfigurasi, proyeksi Sheets satu arah, WhatsApp/Gmail resmi bila riset membenarkan biayanya. Mockup **M10**.

### Fase 6 — Lanjutan
Otomasi, identifikasi berbantuan foto (setelah kajian privasi/hukum), riset 3D, provisioning tenant, kesiapan komersial.

### Lintas fase — Production Readiness
Gate tersendiri sebelum data nyata: pemilik data, hosting/TLS, sesi tahan restart, rate limit, cadangan/pemulihan teruji, kepatuhan UU PDP, biaya. Tidak terpicu otomatis oleh selesainya fitur.

## 5. Kebutuhan mockup (sesi Artifact)

| ID | Layar | Dibutuhkan sebelum | Catatan |
|---|---|---|---|
| **M1** | Pemilih organisasi di kerangka portal + inspektor "Akses efektif" Superadmin | Paket 1D/1E | Pertama dibuat; selama Fase 1 berjalan |
| **M2** | Direktori mitra + formulir/detail event diperluas | 2A/2B | |
| **M3** | Assignment Manager supervisor | 2C | Label tugas, bukan nama peran |
| **M4** | Direktori relawan + alur undangan/RSVP + pusat komunikasi | 2D/2E | |
| M5 | Editor rundown (Master/Field), tabel rekap riwayat, wizard impor Sheets | 2F/2G/2H | Mengikuti spesifikasi 2H |
| M6–M7 | Lokasi/aset/stok, peminjaman, transfer, FEFO, stock opname (mobile pemeriksa gudang + desktop) | Fase 3 | |
| M8–M9 | Absensi kantor, nota, kas kecil, dasbor per tanggung jawab | Fase 4 | |
| M10 | Role Editor penuh + Appearance Editor | Fase 5 | Arah awal dapat dieksplorasi lebih dini bila pengguna mau |

## 6. Antrean eksekusi berikutnya

### Pembaruan 15 Desember 2026

3H kustodian per lokasi dan 4D absensi kantor selesai di lingkup uji (baris 15 dan 17); demo Inventaris terisolasi tersedia (`Demo Inventaris.cmd`, K50). Langkah berikutnya yang diusulkan orkestrator: (1) uji manual pengguna lewat demo Inventaris dan di perangkat fisik (GPS nyata untuk absensi kantor); (2) sisa Fase 3: transfer/opname barang ber-batch (K14), aset per unit (K15–K16); (3) Fase 4: dasbor per tanggung jawab dan unggah nota (K23); (4) TTL dan composite index produksi saat deploy uji pertama (K42/K43). Rincian: `PROJECT_STATUS.md`, bagian 14 Desember 2026 (2).

### Pembaruan 14 Desember 2026 (riwayat)

Fase 3 Inventaris MVP (API + UI) selesai di lingkup uji; lihat baris 13–15 tabel di bawah. Langkah berikutnya yang diusulkan orkestrator: (1) pengguna mereview [log keputusan Fase 3](2026-12-14-claude-keputusan-fase3.md) dan memilih opsi 3H; (2) uji manual halaman Inventaris di perangkat; (3) Fase 4 nota/kas kecil/UI sudah selesai (baris 16); absensi kantor menunggu persetujuan usulan A1–A8 di draf SPEC-4D (baris 17).

### Antrean terbaru (21 November 2026)

Dua tabel di bawah bagian ini (14 November 2026) adalah riwayat dan digantikan oleh antrean 21 November ini. Dasar fakta: [scan Haiku](2026-11-21-claude-haiku-scan-grand-plan.md); urutan ditetapkan orkestrator. Rencana ini bukan izin implementasi: setiap paket tetap memerlukan persetujuan pengguna.

| # | Paket | Pemilik | Bergantung pada | Keterangan |
|---|---|---|---|---|
| 1 | ✅ Penutupan Fase 1: sisa backend kecil (selesai 21 Nov) | Worker Claude (scan Haiku → Sonnet) | — | Probe Mentor sudah beres di `a927335`; CSP ditutup (ikon CSS, CSP tetap ketat); halaman penyiapan `39b888a`; ATT-2 `bc2950d` (Belum Diabsen → Tidak Hadir saat finalisasi) |
| 2 | ✅ Lengkapi 2C Assignment Manager (selesai 21 Nov) | Worker Claude | — | Katalog supervisor program + `canChange` per kelompok `ee3e882`; pemetaan Kelompok→program bertanggal efektif `95c6f7b` |
| 3 | ✅ Paket "mutasi Mentor/PIC program" (label 2D, ditutup 21 Nov tanpa kode baru) | Orkestrator | — | Akses HTTP PIC program sudah ada sejak `872f5b0` (di balik flag AUTHZ + namespace `test-`); dialog PIC lengkap. Verifikasi `stage3 --program-pic` 4/4 dan `--assignments` 5/5 dengan flag ([scan](2026-11-21-claude-haiku-scan-2d.md)). Keputusan terbuka: gerbang `test-` untuk produksi; dasbor/agenda untuk PIC program |
| 4 | ✅ 2B Event diperluas (selesai 22 Nov, lingkup `test-` + flag AUTHZ) | Worker Claude | 2A (selesai) | Backend `dcf273b` (field event, katalog cerita, izin `stories:*`); UI `b0b72d4` (formulir/detail, `msa-stories.html`); verifikasi `a1d93e9`: `stage3 --stories` API 2/2 + Chrome 360 px 1/1 ([laporan](2026-11-22-claude-sonnet-2b-verify.md)). Keterbatasan: pelayanan seri mengisi field 2B lewat sunting; composite index produksi belum dibuktikan |
| 5 | ✅ Keputusan pengguna (dijawab 2 Des) | Pengguna | — | Semua usul di [daftar keputusan terbuka](2026-12-02-claude-keputusan-terbuka.md) diterima; isi, alasan dan cara mengubah: [register keputusan](../msa-plan/KEPUTUSAN.md). Flag `ABC_MSA_AUTHZ`/`ABC_MSA_AUTHZ_M3` tetap mati sampai Production Readiness (D3); penghapusan worktree `agent/*` hanya per nama dengan persetujuan (D5) |
| 6 | Uji manual pengguna | Pengguna | — | Perangkat fisik, Safari/iOS, pembaca layar; cek juga nama PIC dan tombol "Salin kode" |
| 7 | 2F Rundown | Worker per paket | Keputusan 27 Nov (selesai) | [Spesifikasi 2F](../msa-plan/SPEC-2F-rundown.md): paket 2F-1 backend → 2F-2 template/salin → 2F-3 UI Master → 2F-4 UI Field → 2F-5 verifikasi; varian M5 dipilih 27 Nov. Selesai 28 Nov (`5f5b4f7`, `da1f340`, `d8925ba`, `655725b`, `9c49684`); `stage3 --rundown` PASS (unit, HTTP, Chrome 360/1365). Belum diuji: perangkat fisik, Safari/iOS, pembaca layar, kontras terukur, berbagi/cetak native |
| 8 | ✅ 2G impor riwayat (selesai 4 Des) | Antigravity / Codex Sol | Keputusan 2 Des (B1–B6, C1) | `bbf870c`, `699b5a2`, `b8fbdc4`, `ef5eed9`, `1fb4431`; `stage3 --imports` PASS |
| 9 | ✅ 2H-c rekap riwayat (selesai 6 Des) | Worker Claude | 2G | [Spesifikasi](../msa-plan/SPEC-2H-c-rekap.md); `22c5a58`, `8f9adc3`, `9194073`, `75ee668` (pemegang `history:import` boleh membaca rekap, keputusan 6 Des); `stage3 --recap` PASS |
| 10 | ✅ 2H-b workbook per pelayanan (selesai 6 Des) | Worker Claude | 2H-c (C3) | Keputusan 6 Des: workbook terisi per pelayanan. [Spesifikasi](../msa-plan/SPEC-2H-b-workbook.md); `602a818`, `e42f642`; `stage3 --workbook` PASS. Belum: uji manual di Excel/Sheets |
| 11 | ✅ 2D/2E UI relawan + undangan (selesai 6 Des) | Antigravity / Codex | API 2DR `7523adb`, undangan `401b7e3` | `a18b30c` (halaman), `3985a23` (e2e Chrome + perbaikan sub-halaman); rapikan `dec165f` (`canWrite`, nama pelayanan; uji penerimaan Fase 2 10/10 PASS). Varian M4 belum dipilih pengguna |
| 12 | Ditunda | — | Keputusan pengguna | Fase 4, impor sisa, proyeksi langsung ke Google Sheets (Fase 5) |
| 18 | 5A laporan aktivitas organisasi: ✅ 5A-1 API `4ff5d06`, 5A-1b inventaris `4367ecb`, 5A-3 UI `3dc2050`, D2/D3 relawan dan kantor `8aa0d75`, D4 izin Pemimpin `674127c` (16–17 Des) | Claude Opus | P8 D1 (laporan gabungan lintas organisasi) dan D5 (XLSX) | [SPEC-5A](../msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md) |
| 13 | ✅ Fase 3 Inventaris MVP, API (selesai 14 Des, lingkup `test-` + flag per fitur) | Codex (3A–3D), Claude Opus (3E–3G) | — | 3A lokasi `1c00043`; 3B katalog, 3C buku besar, 3D transfer `c5b82fa`; 3E opname `1429b71`; 3F batch/FEFO `d1f703d`; 3G peminjaman `fe8a16a`. Spesifikasi `docs/msa-plan/SPEC-3A…3G`; keputusan orkestrator K1–K21 di [log keputusan Fase 3](2026-12-14-claude-keputusan-fase3.md) (menunggu review pengguna) |
| 14 | ✅ Fase 3 UI M6–M7 (selesai 14 Des) | Claude Opus | 13 | `msa-inventory.html`: 3I-a Stok/Barang/Lokasi `f5da6e0`, 3I-b Transfer/Opname/Pinjam `144ea71`; Chrome 2/2. Tanpa mockup terpisah (K20) |
| 16 | ✅ Fase 4 keuangan: 4A nota, 4B kas kecil, 4C UI (selesai 14 Des) | Claude Opus | 13 | `a84b706`, `852df7d`, `9d2a10c`; [SPEC-4A](../msa-plan/SPEC-4A-nota-pembelian.md), [SPEC-4B](../msa-plan/SPEC-4B-kas-kecil.md); Chrome 1/1. Unggah foto nota ditunda (K23) |
| 17 | ✅ 4D absensi kantor (selesai 14 Des, lingkup `test-` + flag `ABC_MSA_OFFICE_ATTENDANCE`) | Claude Opus | A1–A8 disetujui (K35) | 4D-1 API `5d99458`; 4D-1b izin/cuti dan 4D-2 UI `msa-office.html` `3e5a6e5`; UI pengecualian A5 `8625d7b` (K47/K48). TTL koordinat di `firestore.indexes.json`, belum diterapkan ke produksi (K42). Dasbor per tanggung jawab (Fase 4) belum dimulai |
| 15 | Sebagian selesai | Claude Opus | Review log keputusan | ✅ 3H kustodian per lokasi, opsi (b) (K32): `b43136a`, peminjaman K46 `8625d7b`, tampilan kustodian K49 `1e2509d`, demo K50 `8eaacbe`/`933398e`. ✅ 3F-2 transfer/opname barang ber-batch (K51–K55, 16 Des). ✅ laporan donasi/pemakaian bulanan per barang+lokasi (K57, flag `ABC_MSA_INVENTORY_REPORTS`); ✅ ringkasan saldo per lokasi (tampilan lokasi R5 `74862e9`). ✅ 3J-1 registri aset per unit (K60–K64, flag `ABC_MSA_INVENTORY_UNITS`). ✅ 3J-2 pinjam per unit (K65–K68). ✅ 3J-3 transfer unit dalam perjalanan (K71–K74); label teks tag (P7 opsi c). Masih terbuka: label QR (P7); data donor (menunggu keputusan data pribadi) |

**Selesai sejak 14 November** (paket → commit; sumber scan §2):
- 1C-M2 `msa-authz` di Stage 8/9 di balik flag → `0de3bc1`, `4bad49f`.
- 1F koleksi izin baru M3 dan Superadmin absolut → `eb7477d`; 1G uji penerimaan Fase 1 → `7a80f1c`.
- Akses event dan organisasi (1D/1E, UI M1) → `c098947`, `17e8b3f`.
- 2A Direktori mitra → `82a9929`, UI `ca710a7`.
- 2E akses event oleh PIC program → `872f5b0`; undangan + RSVP manual → `401b7e3`.
- 2DR direktori relawan (API) → `7523adb`.
- 2D/2E UI relawan dan undangan → `a18b30c`, verifikasi `3985a23`.
- Rapikan 2D/2E dan uji penerimaan Fase 2 (10 suite `stage3`) → `dec165f`.
- H3 template Sheets dan XLSX multi-tab (2H-b) → `04a2fb7`.
- UI/UX overhaul P3c–P10 → lihat `PROJECT_STATUS.md` (19–20 November).
- Perbaikan mock authz dan nama PIC → `7c3848b`.

**Sebagian (PARTIAL):** 2C Assignment Manager (`0bcde96`) dan mutasi Mentor/PIC program (`309262a`).

**Penamaan 2D:** log commit memakai "2D" untuk mutasi Mentor/PIC program (`309262a`), sedangkan `SPEC-fase2.md` §3 memakai 2D untuk Direktori relawan (`7523adb`, commit berlabel 2DR). Antrean ini memakai nama SPEC; label commit dicatat di samping.

#### Antrean 14 November 2026 (riwayat, tabel 1)

| # | Paket | Pemilik (rekomendasi) | Bergantung pada | Bisa mulai |
|---|---|---|---|---|
| 1 | **1A ADR-001 + matriks izin + model data** | Orkestrator (perencanaan) | — | Sekarang |
| 2 | **H1 Riset kelayakan** (baca-saja): WhatsApp Business Platform vs click-to-chat, Gmail API, geofence PWA dan batas anti-spoof, estimasi biaya Firebase/Storage | Sonnet 5.5 medium (rekomendasi) atau Codex 6.1 Sol medium — pilihan pengguna | — | Sekarang, paralel dengan #1 |
| 3 | **Brief mockup M1** | Orkestrator | Kerangka ADR (#1) | Setelah draf #1 |
| 4 | Commit dokumen arah baru; entri P4–P7 di `PROJECT_STATUS.md`; daftar hapus worktree | Integrator (orkestrator) | P7 ter-commit, izin pengguna | Setelah P7 |
| 5 | 1B tinjauan adversarial ADR | Codex (baca-saja) | #1 disetujui | — |
| 6 | 1C modul `msa-authz` | Codex | #5 | — |
| 7 | 1D/1E API + UI | Codex + worker UI | #6, M1 dipilih | — |
| 8 | Spesifikasi + brief mockup Fase 2 (M2–M4) | Orkestrator | #1 | Selama #6 |

#### Antrean 14 November 2026, setelah H1 dan H2 (riwayat, tabel 2)

Selesai: H1 riset kelayakan (`2026-11-14-claude-h1-riset-kelayakan.md`), H2 migrasi riwayat dan absensi ke Drive (`2026-11-14-claude-h2-jeda.md`). Migrasi data dihentikan di sini atas keputusan pengguna.

| # | Paket | Pemilik | Bergantung pada | Keterangan |
|---|---|---|---|---|
| 1 | Konfirmasi keputusan H2 (tahun absen, program Paskah dll., kemungkinan duplikat) | Pengguna | — | Daftar di laporan H2 |
| 2 | Commit dokumen arah baru + H1/H2/H3 | Orkestrator, atas izin | P7 ter-commit (sesi lain) | Path eksplisit, terpisah dari berkas P7 |
| 3 | **H3 perbaikan dan rancangan template Sheets** | Codex (akses Drive pengguna) | #1 disarankan | Brief: `docs/msa-plan/prompts/H3-codex-template-sheets.md`; T1 kamus skema menjadi acuan model data Fase 1/2 |
| 4 | **1A ADR-001 model izin + matriks + model data** | Orkestrator | — | **Arah disetujui pengguna** (K1 Superadmin absolut, K2 supervisor menugaskan mentor, K3 data privat anak untuk staf ke atas, K5 ketik ulang kata sandi + revisi dokumen, Role Editor ala Discord): `docs/msa-plan/adr/ADR-001-model-izin.md`; tinjauan Codex 1B selesai (8 temuan diterima, koreksi di ADR §12, `docs/reviews/2026-11-15-codex-1b-adr-001.md`); berikutnya 1C |
| 5 | Brief mockup M1 (pemilih organisasi + Akses efektif) | Orkestrator → sesi Artifact | Draf #4 | |
| 6 | Tinjauan hasil H3 (visual di browser, rumus, privasi) | Orkestrator | #3 | Termasuk cek tampilan yang belum dilihat pada H2 |
| 7 | 1B tinjauan adversarial ADR → 1C modul `msa-authz` | Codex | #4 disetujui | ✅ 1C ter-commit `190bfb8` (inti murni M0 + adapter M1). Tinjauan Claude: `docs/reviews/2026-11-15-claude-1c-msa-authz.md`, SIAP DENGAN CATATAN; R1/R2 diperbaiki Codex (`agent/codex-1c-fix`, diintegrasikan ke workspace, 355/355 lulus), R3 ditunda. Berikutnya: brief M2 (pemuat Firestore + pemasangan ke Stage 8/9 di balik `ABC_MSA_AUTHZ`) + brief mockup M1 |
| 7a | **1C-M2** pasang `msa-authz` ke `member`/`access` Stage 8/9 di balik `ABC_MSA_AUTHZ` | Codex (pilihan pengguna per paket) | `b7088ff` | ✅ Diimplementasikan Codex (`agent/codex-1c-m2`), diintegrasikan ke workspace: unit 361/361, emulator Stage 8/9A/9B.1/9B.2 lulus dengan flag mati dan hidup. Sisa: `platform()`, A1, M3 koleksi baru + R3, step-up, penjaga Superadmin |
| 7b | **Mockup M1** pemilih organisasi + Akses efektif | Sesi Artifact (dibawa pengguna) | — | Brief siap: `docs/msa-plan/mockup/M1-organisasi-akses-efektif.md`; paralel dengan 7a |
| 8 | Impor sisa (Pojok Ceria 2025, Mission Trip Papua setelah dikonversi) | Ditunda | Keputusan pengguna | Bukan prioritas |

Paralel yang aman: #3 (Codex di Drive) dan #4 (orkestrator, dokumen repo) tidak berbagi berkas. #7 menunggu #3 selesai bila worker Codex yang sama.

Yang sengaja **tidak** dimulai sekarang: modul inventaris/keuangan (menunggu Fase 1), Role Editor UI penuh, integrasi API pesan, apa pun yang memakai data nyata.

## 7. Keputusan pengguna

Diputuskan 14 November 2026:
1. ✅ Penyesuaian fase disetujui (Rundown dan Relawan → Fase 2, proyeksi Sheets → Fase 5).
2. ✅ Brief didaftarkan; roadmap lama di dokumen aktif diganti.
3. ✅ Opsi worker: Sonnet 5.5 medium atau Codex 6.1 Sol medium/high; dipilih per paket.
4. ✅ Workbook riwayat diberikan (struktur di §4 Fase 2).
5. ✅ Batas paralel diserahkan ke orkestrator: dua penulis.

Masih terbuka: worker untuk H1. Diputuskan 2 Desember 2026 (ikut usul orkestrator): tiga pertanyaan workbook (C1–C3, pertanyaan usulan karena teks aslinya tidak ditemukan), keputusan H2 (B1–B6) dan D1–D7; lihat [register keputusan](../msa-plan/KEPUTUSAN.md).

## Kontrak yang berubah

Tidak ada kontrak kode. Rujukan dokumen: `AGENTS.md` kini menunjuk `docs/msa-plan/BRIEF.md` sebagai arah pengembangan.

## Kebutuhan integrasi

Berkas dokumen yang diubah (belum di-commit): `AGENTS.md`, `MASTER_BRIEF.md`, `MSA_PRODUCT_VISION.md`, `MSA_ACCOUNT_ARCHITECTURE.md`, `README.md`, `PROJECT_STATUS.md`, baru `docs/msa-plan/BRIEF.md`. Commit terpisah dari lima berkas P7 milik sesi lain.

## Verifikasi aktual

Dokumen perencanaan; tidak ada kode diubah, tidak ada tes dijalankan pada langkah ini. Baseline tes terakhir pada sesi ini: `npm.cmd test` 323/323 (lihat laporan audit).

## Serah terima

Baseline `e939077`; berkas P7 yang belum di-commit tidak disentuh. Tidak ada commit, push, merge atau deploy.

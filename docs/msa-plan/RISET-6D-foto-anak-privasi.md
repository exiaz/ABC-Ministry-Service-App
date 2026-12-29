# RISET-6D — Kajian Privasi, Hukum (UU PDP), dan Arsitektur Identifikasi Anak Berbantuan Foto

Agen: Antigravity (orchestrator) + Codex Astra High (`gpt-6.3-astra`, high, read-only audit) · Branch: development · Tanggal: 2026-12-29  
Acuan: [BRIEF.md §6 & §13](BRIEF.md), [AGENTS.md](../../AGENTS.md), [Grand Plan Fase 6](../status/2026-11-14-claude-grand-plan-msa.md)  
Status: **RISET & REKOMENDASI TATA KELOLA — BUKAN IZIN IMPLEMENTASI · Produksi: NO-GO**

> **Catatan hukum:** Dokumen ini adalah kajian teknis dan tata kelola privasi awal berbasis teks UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) dan arsitektur repositori MSA. Dokumen ini **bukan nasihat hukum resmi**; sebelum memproses foto atau data anak nyata, Yayasan/ABC Movement wajib meninjau kebijakan persetujuan, DPIA, dan tata kelola dengan konsultan hukum atau Pejabat Pelindungan Data Pribadi (DPO).

---

## 1. Ringkasan Eksekutif & Rekomendasi

| Opsi / Tahap | Deskripsi | Rekomendasi | Syarat Pembuka |
|---|---|---|---|
| **Tahap 1 — Foto profil & thumbnail non-biometrik** | Foto profil anak opsional + thumbnail kecil untuk membantu Mentor mencocokkan wajah secara manual saat absensi kelompok, dengan pencarian nama/kelompok tetap utama | **GO BERSYARAT (hanya setelah Production Readiness + persetujuan orang tua/wali)** | Persetujuan tertulis orang tua/wali per anak, DPIA, penyimpanan objek terisolasi, penghapusan EXIF/GPS, izin server per kelompok, `Cache-Control: private, no-store` |
| **Tahap 2 — Pengenalan wajah otomatis (*biometric facial recognition*)** | Ekstraksi *face embedding* / pencocokan otomatis lewat kamera untuk menandai hadir secara otomatis atau memberi saran kandidat | **NO-GO / DITOLAK UNTUK SAAT INI** | Memicu kategori **Data Pribadi spesifik ganda** (data anak + data biometrik), wajib DPIA ketat & DPO, akurasi wajah anak turun cepat karena pertumbuhan (*age drift*), risiko *false positive/negative* pada absensi massal, dan ketergantungan vendor/biaya |

**Prinsip inti:** Foto anak hanya boleh menjadi **alat bantu visual opsional** bagi Mentor yang berwenang. Anak yang orang tuanya menolak foto **tetap dilayani dan diabsen penuh** dengan avatar inisial/nama tanpa diskriminasi operasional.

---

## 2. Dasar Hukum — UU No. 27 Tahun 2022 (UU PDP)

Pemrosesan foto anak dalam pelayanan ABC Movement / Yayasan Anak Bintang Cemerlang tunduk langsung pada UU PDP (masa transisi 2 tahun berakhir 17 Oktober 2024):

| Pasal UU PDP | Ketentuan Inti | Dampak Langsung ke MSA |
|---|---|---|
| **Pasal 4 ayat (2)** | **Data anak** dan **data biometrik** keduanya masuk kategori **Data Pribadi yang bersifat spesifik** (bukan data umum). | Foto profil anak terikat rezim perlindungan **data anak**. Menambahkan *face recognition* / *embedding* wajah menambah kategori **data biometrik** (risiko ganda). |
| **Pasal 25 ayat (1)–(2)** | Pemrosesan Data Pribadi anak wajib diselenggarakan secara khusus dan **wajib mendapat persetujuan orang tua anak dan/atau wali anak**. | Wajib ada pencatatan *verifiable parental consent* (siapa wali, tanggal, cakupan, bukti, status aktif/dicabut) **sebelum** foto diunggah. Persetujuan harus dapat dicabut kapan saja (*opt-out*). |
| **Pasal 34** | Kewajiban **Penilaian Dampak Pelindungan Data Pribadi (DPIA)** untuk pemrosesan berisiko tinggi, termasuk pemrosesan data spesifik (data anak/biometrik) dan pengambilan keputusan otomatis. | DPIA tertulis wajib diselesaikan dan disetujui pengurus sebelum fitur foto anak diaktifkan di luar data fiktif. |
| **Pasal 35–44** | Kewajiban keamanan teknis, pembatasan tujuan (*purpose limitation*), akurasi, retensi terbatas, serta hak penghapusan & pencabutan persetujuan. | Foto hanya untuk identifikasi absensi internal (dilarang dipakai untuk publikasi/media sosial tanpa izin terpisah), punya masa retensi otomatis, dan dapat dihapus seketika saat dicabut. |
| **Pasal 46 ayat (1)** | Kewajiban pemberitahuan tertulis kebocoran data (*data breach*) **paling lambat 3 × 24 jam** kepada Subjek Data Pribadi (orang tua/wali) dan Lembaga PDP. | Memerlukan audit log akses foto (siapa membuka, kapan), rencana respons insiden, dan kontak wali yang terkelola aman oleh Admin berwenang. |
| **Pasal 53 + Putusan MK No. 151/PUU-XXII/2024** | Kewajiban penunjukan Pejabat/Petugas Pelindungan Data Pribadi (**DPO / PPDP**) pada pemrosesan data spesifik berskala besar. Putusan MK 151/PUU-XXII/2024 mempertegas penafsiran syarat Pasal 53 ayat (1) huruf b agar perlindungan tidak longgar. | Evaluasi skala jumlah anak lintas sekolah/program bersama konsultan hukum sebelum go-live; tunjuk penanggung jawab privasi internal sejak pilot tertutup. |

---

## 3. Audit Celah pada Arsitektur Repositori Saat Ini

Berdasarkan pemeriksaan kode aktual (diverifikasi bersama audit read-only Codex Astra High):

1. **Permanensi snapshot Absensi (`backend/attendance.mjs:76–80, 129–131`):**
   - `batch.records` menyimpan snapshot permanen roster saat sesi dimulai, dan `AGENTS.md` melarang menghapus atau menimpa riwayat Absensi historis.
   - **Risiko:** Jika URL foto, *base64*, atau referensi file langsung ikut disalin ke dalam `batch.records` atau `attendanceHistory`, maka pencabutan persetujuan orang tua (hak hapus UU PDP) akan berbenturan dengan imutabilitas riwayat Absensi.
   - **Aturan rancangan wajib:** Foto **TIDAK PERNAH** disimpan atau disalin ke `sessions`/`batch.records`/`attendanceHistory`. `batch.records` hanya menyimpan `studentId` (`backend/roster.mjs:8–10`), sementara foto hidup di koleksi & penyimpanan terpisah yang dapat dihapus seketika tanpa menyentuh catatan absensi.
2. **Perbedaan header cache Mentor vs Admin (`server.mjs:42` vs `admin-server.mjs:114`):**
   - `server.mjs:42` saat ini mengirim `Cache-Control: no-cache` (browser masih boleh menyimpan salinan di *disk cache* untuk revalidasi), sedangkan `admin-server.mjs:114` mengirim `Cache-Control: no-store`. (Catatan: `sw.js` lama sudah dihapus dari repositori.)
   - **Aturan rancangan wajib:** Seluruh endpoint gambar foto anak wajib mengirim `Cache-Control: private, no-store, max-age=0`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, dan **tidak pernah** menggunakan *public bucket URL*, *signed URL* jangka panjang yang bisa dibagikan, atau `localStorage`/`IndexedDB`/`CacheStorage`.
3. **Batas rute visual publik (`backend/msa-visual-public.mjs:4–14`):**
   - Rute visual publik saat ini menyajikan aset tanpa autentikasi untuk halaman sambutan/login.
   - **Aturan rancangan wajib:** Foto anak **dilarang keras** berbagi jalur, bucket, atau middleware dengan `msa-visual-public.mjs`.
4. **Sanitizer gambar saat ini hanya mendukung PNG (`backend/msa-visual-image.mjs:3–6, 27–32`):**
   - `sanitizeVisualPng()` memvalidasi CRC/dimensi (≤5 MB, ≤4 MP, ≤4096 px) dan membuang semua *ancillary chunk* (termasuk EXIF/metadata) dengan decode/re-encode piksel murni lewat `node:zlib`, tetapi **hanya menerima PNG 8-bit RGB/RGBA**.
   - Kamera ponsel Android/iOS menghasilkan **JPEG, WebP, atau HEIC** yang membawa metadata EXIF (model perangkat, waktu, dan sering kali **koordinat GPS rumah/sekolah anak**).
   - **Aturan rancangan wajib:** Pipeline unggah foto anak kelak wajib men-decode piksel di server (atau re-encode ke format aman terukur seperti thumbnail WebP/JPEG 160×160 px & profil 320×320 px), membuang 100% EXIF/IPTC/XMP/GPS, dan menolak berkas korup/terlalu besar sebelum disimpan.
5. **Superadmin bypass pada `evaluate()` (`backend/msa-authz.mjs:189–194`):**
   - `isSuper(input)` saat ini langsung mengizinkan semua izin sebelum pemeriksaan kategori akun dan `restrictions`.
   - **Risiko:** Pada arsitektur multi-organisasi/multi-tenant, operator platform Superadmin tidak semestinya otomatis melihat foto anak milik organisasi lain tanpa mekanisme *break-glass* beralasan dan teraudit.
   - **Aturan rancangan wajib:** Untuk data anak sensitif (profil privat & foto), pisahkan peran pengelola organisasi/tenant dari operator teknis platform (lihat [DESAIN-6F](DESAIN-6F-multi-tenant-komersialisasi.md)).
6. **Pagar izin data siswa privat (`AGENTS.md`, `backend/msa-authz.mjs:23, 193`, `backend/attendance.mjs:53–58`):**
   - Saat ini `students:private:read` hanya mengizinkan kategori `staff`/`supervisor`/`leader` (bukan Mentor/Volunteer biasa), sedangkan akses absensi Mentor diotorisasi oleh perangkat berpasangan (*paired device*) dalam cakupan `schoolId + groupId + serviceSessionId`.
   - **Aturan rancangan wajib:** Jika Tahap 1 foto profil diaktifkan, diperlukan izin terpisah (mis. `students:photo:manage` khusus Admin/staf berwenang untuk unggah/hapus, dan akses baca thumbnail **ketat per sesi aktif** hanya bagi perangkat Mentor yang dipasangkan ke `groupId + serviceSessionId` pada hari pelayanan, serta **tetap memisahkan** tanggal lahir, nama wali, dan alamat anak dari jalur Mentor).

---

## 4. Perbandingan Opsi: Foto Profil Non-Biometrik vs Pengenalan Wajah Biometrik

| Dimensi | Tahap 1: Foto Profil + Thumbnail Manual | Tahap 2: Pengenalan Wajah Biometrik |
|---|---|---|
| **Klasifikasi UU PDP** | Data Pribadi spesifik (data anak) | Data Pribadi spesifik **ganda** (data anak + biometrik) |
| **Persetujuan orang tua** | Wajib (opt-in per anak, mudah dijelaskan: "hanya tampil saat absensi kelompok") | Wajib + persetujuan eksplisit biometrik + penjelasan penyimpanan *template/embedding*; penolakan wali jauh lebih tinggi |
| **Akurasi operasional pada anak** | Manusia (Mentor) memverifikasi langsung; mudah mengenali perubahan rambut/kacamata/ekspresi | Wajah anak SD berubah cepat (*age drift*), pencahayaan kelas/taman tidak seragam, anak bergerak → *false match* / *false reject* tinggi |
| **Dampak kesalahan** | Tidak ada penandaan otomatis; Mentor tetap mengetuk sendiri | Salah identifikasi anak pada catatan kehadiran atau memperlambat antrean saat gagal deteksi |
| **Keamanan bila terjadi kebocoran** | Foto bisa dihapus dan izin dicabut | *Biometric template* wajah tidak bisa "diganti seperti kata sandi" (*irrevocable*) |
| **Biaya & kompleksitas** | Sangat rendah: thumbnail ≤25 KB/anak di Cloud Storage terenkripsi | Tinggi: API pihak ketiga (transfer data anak ke luar sistem/luar negeri → Pasal 56 UU PDP) atau model *on-device* berat yang melanggar batasan zero-bundler & HP Android kelas menengah |

**Keputusan yang diusulkan:** **Tolak biometrik wajah.** Fokuskan peta jalan identifikasi anak pada **Tahap 1 (non-biometrik)**: pencarian nama cepat + filter kelompok/kelas + thumbnail foto profil opsional berizin.

---

## 5. Arsitektur Usulan Tahap 1 (Hanya Bila Disetujui Pasca Production Readiness)

Jika kelak Tahap 1 disetujui setelah gerbang Production Readiness lulus, batas teknis minimal yang mengikat:

1. **Model data terpisah (revocable, tidak menyentuh Absensi):**
   - Koleksi `studentPhotoConsents/{studentId}`: `{ studentId, organizationId, status: 'granted' | 'revoked', guardianNameRef, method, recordedBy, recordedAt, revokedAt, expiresAt }`.
   - Koleksi `studentPhotos/{studentId}`: `{ studentId, organizationId, storagePath, thumbPath, contentType, bytes, revision, updatedAt, updatedBy }` — **tidak ada** data foto di `students` publik, `sessions`, atau `attendanceHistory`.
   - Penyimpanan biner di Cloud Storage terprivat dengan aturan deny-all dari klien (`allow read, write: if false;` pada Storage Rules), diakses hanya lewat endpoint server terotorisasi.
2. **Alur unggah & sanitasi:**
   - Hanya Admin berizin (`students:photo:manage`) yang boleh mengunggah, dan server **menolak `409`** jika `studentPhotoConsents/{studentId}.status !== 'granted'`.
   - Server men-decode gambar, memangkas ke rasio 1:1, menghasilkan thumbnail kecil (160×160 px, ≤25 KB) dan tampilan profil (320×320 px, ≤80 KB), membuang 100% metadata EXIF/GPS, dan mencatat audit tanpa isi gambar.
3. **Alur baca & tampilan Mentor:**
   - Endpoint terotorisasi `GET /api/roster/students/:studentId/photo-thumb?schoolId=...&groupId=...&serviceSessionId=...` memverifikasi kredensial perangkat berpasangan + `canReadRoster(principal, scope)` + anak termasuk roster aktif sesi tersebut + `consent.status === 'granted'`.
   - Mengirim `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`.
   - Jika tidak ada foto atau izin dicabut: mengembalikan `404` dan UI menampilkan avatar inisial warna kontras WCAG AA tanpa membedakan alasan ("tanpa foto" vs "dicabut") ke Mentor.
4. **Retensi & penghapusan:**
   - Tinjauan ulang persetujuan tiap tahun ajaran (12 bulan).
   - Anak tidak aktif >12 bulan atau persetujuan dicabut → hapus biner Storage + dokumen `studentPhotos/{studentId}` secara transaksional/terverifikasi (riwayat absensi tetap utuh), catat jejak audit penghapusan.
   - Uji pengembangan tetap 100% memakai gambar sintetis/avatar fiktif — **dilarang keras** memakai foto anak nyata di repositori, emulator, atau screenshot uji (`AGENTS.md`).

---

## 6. Keputusan Terbuka yang Memerlukan Persetujuan Pengguna

| ID | Pertanyaan Keputusan | Rekomendasi |
|---|---|---|
| **P6D-1** | Menutup opsi pengenalan wajah biometrik untuk Fase 6 dan membatasi identifikasi anak pada foto profil non-biometrik opsional? | **Ya (tolak biometrik)** |
| **P6D-2** | Apakah persetujuan orang tua/wali dicatat per tahun ajaran (kedaluwarsa otomatis 12 bulan bila tidak diperbarui) atau sampai dicabut? | **Per tahun ajaran (12 bulan) + bisa dicabut kapan saja** |
| **P6D-3** | Siapa pemegang peran internal Pengendali Data / kontak DPO untuk formulir persetujuan dan prosedur 3×24 jam? | **Ditentukan pengurus Yayasan/ABC sebelum Production Readiness** |

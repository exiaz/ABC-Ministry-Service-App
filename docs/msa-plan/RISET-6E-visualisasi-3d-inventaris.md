# RISET-6E — Riset Kelayakan Visualisasi Aset 3D untuk Inventaris

Agen: Antigravity (orchestrator) + Codex Astra High (`gpt-6.3-astra`, high, read-only audit) · Branch: development · Tanggal: 2026-12-29  
Acuan: [BRIEF.md §7 & §12](BRIEF.md), [AGENTS.md](../../AGENTS.md), [Grand Plan Fase 6](../status/2026-11-14-claude-grand-plan-msa.md)  
Status: **RISET KELAYAKAN — REKOMENDASI NO-GO UNTUK OPERASIONAL HARIAN · Produksi: NO-GO**

---

## 1. Ringkasan Eksekutif & Rekomendasi

- **Keputusan yang direkomendasikan: NO-GO untuk visualisasi 3D pada inventaris MVP dan operasional harian.**
- **Alasan utama:** Untuk inventaris ABC Movement / Yayasan (boneka panggung, properti, kabel/audio, perlengkapan kelas, serta barang habis pakai seperti dus Milo), pemindaian dan rendering 3D **tidak menyelesaikan hambatan operasional utama** (mencari barang, mengecek kondisi saat pinjam/kembali, stock opname, dan FEFO), tetapi menambah biaya waktu produksi 15–45 menit/barang, ukuran file 20–100× lebih besar dari foto 2D, beban memori pada HP Android kelas menengah, serta benturan langsung dengan arsitektur zero-bundler / strict CSP repositori.
- **Prioritas pengganti yang jauh lebih bernilai (sesuai [BRIEF.md §12](BRIEF.md)):**
  1. **Foto 2D terkompresi (1–4 sudut per barang/unit)** + thumbnail cepat (40–120 KB WebP/JPEG).
  2. **Identifikasi kode & label QR per unit aset** — fondasinya **sudah tersedia** di repositori (`qrcode-generator` v2.0.4 pada [package.json](../../package.json), disajikan di `/vendor/qrcode.mjs` pada [admin-server.mjs:23](../../admin-server.mjs) untuk tag cetak unit 3J).
  3. **Pencarian teks + filter lokasi/kategori/sumber dana + pelacakan lokasi berjenjang** (sudah ada di Fase 3A–3J).

---

## 2. Evaluasi Metode Pembuatan Aset 3D

| Metode | Proses di Lapangan | Akurasi & Batasan Nyata | Perkiraan Biaya & Waktu / Aset | Kecocokan untuk Inventaris ABC |
|---|---|---|---|---|
| **Single-photo AI 3D** *(mis. image-to-3D generatif)* | 1 foto biasa diunggah ke API AI | **Tidak akurat secara dimensi maupun sisi belakang** (AI menebak/menghalusinasi bagian yang tidak terlihat); goresan, kerusakan, atau port kabel tidak autentik | Cepat (±1–2 menit), tetapi butuh API berbayar & internet | **Tidak layak** — menyesatkan untuk verifikasi kondisi pinjam/kembali (sesuai peringatan `BRIEF.md §12`) |
| **Fotografi multi-sudut + Photogrammetry** *(mis. Meshroom, RealityCapture, Polycam/Luma)* | 30–80 foto keliling dengan pencahayaan merata, latar bersih, lalu pemrosesan mesh & tekstur | Gagal atau berlubang pada **permukaan mengilap/logam** (mikrofon, speaker), **transparan/plastik**, **kabel tipis**, dan **kain berbulu/boneka** | 15–45 menit kerja staf per barang + GPU/cloud processing (gratis lokal dengan PC GPU kuat, atau langganan aplikasi scan) | **Terlalu mahal secara tenaga staf** — staf admin terbatas |
| **Pemindaian LiDAR eksternal** *(iPhone/iPad Pro)* | Pindai keliling 1–3 menit | Cocok untuk benda besar & kaku (rak, panggung, boks besar); kurang detail untuk properti kecil/aksesoris; **mewajibkan perangkat keras Apple Pro** | Hardware khusus + ekspor/optimasi manual ke `.glb` | **Tidak merata** — tidak semua petugas gudang punya perangkat LiDAR |
| **Foto 2D multi-sudut (Pembanding)** | 2–4 foto dari HP Android biasa (depan, belakang, detail kerusakan/label) | 100% autentik untuk bukti kondisi pinjam/kembali, kerusakan, dan pencocokan barang | **<30 detik** per barang, Rp0 biaya pemrosesan khusus | **Optimal** untuk seluruh kategori inventaris ABC |

---

## 3. Hambatan Teknis pada Arsitektur Repositori Saat Ini

Pemeriksaan kode aktual (diverifikasi audit read-only Codex Astra High) menunjukkan 4 batas konkret jika viewer 3D (`.glb`/glTF 2.0) dipaksakan masuk ke arsitektur saat ini:

1. **Kebijakan zero-bundler, zero-CDN, dan dependensi minimal (`AGENTS.md`, `package.json:37–44`):**
   - Repositori hanya memiliki 2 dependensi runtime (`firebase-admin`, `qrcode-generator`) tanpa bundler (Vite/Webpack/esbuild) dan tanpa CDN.
   - Viewer glTF 2.0 standar (`three.js` + `GLTFLoader` + `OrbitControls` atau Google `<model-viewer>`) berukuran ±500 KB–1 MB JS belum termasuk decoder Draco/Meshopt/KTX2 (`.wasm`), sehingga sulit di-self-host tanpa build step dan memperberat muat awal halaman 360 px.
2. **Strict Content Security Policy & allowlist statis (`admin-server.mjs:103–114`, `server.mjs:11–18, 35–42`):**
   - CSP saat ini: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`.
   - CDN eksternal terblokir penuh. Decoder kompresi Draco/KTX2 berbasis WebAssembly umumnya memerlukan `'wasm-unsafe-eval'` pada `script-src` serta `blob:` pada `connect-src`/`img-src` jika tidak dirancang ulang.
   - Ekstensi `.glb`/`.gltf` (`model/gltf-binary`) **belum terdaftar** di peta MIME maupun allowlist aset server.
3. **Skema data inventaris belum memiliki referensi media (`backend/msa-inventory-items.mjs:8, 32`, `backend/msa-inventory-units.mjs:12–13, 39`):**
   - Baik `inventoryItems` maupun `inventoryUnits` saat ini hanya menyimpan metadata teks/angka (belum ada bidang `photos[]` maupun `model3dRef`), dan belum ada pipeline penyimpanan biner Cloud Storage.
4. **Ukuran berkas, kuota seluler, dan performa HP Android 360 px:**
   - Satu model `.glb` terkompresi (Draco + tekstur WebP/KTX2) berkisar **2–8 MB** (tanpa optimasi mudah mencapai 15–40 MB), dibandingkan **40–120 KB** untuk satu foto WebP 2D (**20–100× lebih besar**).
   - Di gudang (sinyal seluler lemah, HP Android RAM 3–4 GB), membuka daftar inventaris dengan WebGL context memicu pemakaian baterai/GPU tinggi, risiko crash tab WebGL (*context lost*), dan kuota Cloud Storage / egress Firebase Blaze cepat membengkak.

---

## 4. Perbandingan Biaya & Nilai Operasional

| Aspek | Foto 2D (1–4 sudut) + QR Tag Unit | Model 3D (`.glb`/glTF 2.0) |
|---|---|---|
| **Ukuran 500 barang (est.)** | ±100–200 MB total (4 foto × 80 KB) | ±1,5–4 GB total (500 × 3–8 MB) |
| **Waktu pemotretan 500 barang** | ±4–8 jam kerja total | ±125–375 jam kerja (15–45 mnt/barang) |
| **Perlu hardware/software khusus?** | Tidak (HP petugas gudang) | Ya (LiDAR / PC GPU / lisensi scan) |
| **Mendukung bukti kondisi pinjam/kembali?** | Sangat baik (foto cepat sebelum/sesudah pinjam) | Buruk (tidak praktis memindai ulang 3D tiap barang kembali) |
| **Kompatibel zero-bundler + strict CSP?** | Ya (tag `<img>` native + sanitizer server) | Tidak tanpa vendor bundle JS/WASM + pelonggaran CSP |
| **Aksesibilitas (WCAG AA / screen reader / 200% zoom)** | Tinggi (`alt` deskriptif, tanpa gerak otomatis) | Rendah (kanvas WebGL tidak semantik, kontrol gestur 3D sulit untuk pengguna motorik/keyboard) |

---

## 5. Kapan 3D Baru Layak Ditinjau Ulang? (Pagar Opsional Masa Depan)

Visualisasi 3D hanya layak dipertimbangkan ulang pada fase jauh ke depan apabila seluruh syarat berikut terpenuhi:
1. Foto 2D inventaris + cetak/pindai label QR unit sudah berjalan stabil di produksi dan terbukti masih ada kebutuhan khusus (mis. pratinjau tata letak panggung/properti besar untuk tim kreatif atau katalog publik pameran).
2. Cakupan dibatasi ketat hanya untuk **aset pilihan tertentu** (bukan seluruh inventaris/habis pakai), dibuat di luar MSA oleh tim desain, dan diunggah sebagai lampiran `.glb` tervalidasi (batas ukuran ≤5 MB, validasi magic bytes `glTF` v2 + larangan URI eksternal/skrip di JSON chunk).
3. Viewer dibuka **hanya atas klik eksplisit** ("Lihat pratinjau 3D") di halaman/rute terisolasi dengan *fallback* gambar poster 2D wajib, kontrol keyboard (putar/zoom/reset), penghormatan `prefers-reduced-motion`, dan flag opt-in per organisasi.

---

## 6. Rekomendasi Urutan Tindak Lanjut Inventaris

1. **Prioritas 1 (tanpa dependensi baru):** Lengkapi alur **label QR + pindai QR** untuk unit aset (`3J`) memanfaatkan `/vendor/qrcode.mjs` yang sudah terpasang.
2. **Prioritas 2 (pasca Production Readiness / Cloud Storage aktif):** Tambahkan **foto 2D terkompresi** (maks. 4 foto/barang atau bukti kondisi pinjam/kembali + foto nota 4A) melalui satu pipeline penyimpanan objek terotorisasi bersama (bukan `base64` di Firestore).
3. **Prioritas 3 (arsipkan sementara):** Pertahankan 3D sebagai **riset opsional selesai (NO-GO MVP)**; tidak menambah dependensi WebGL/Three.js atau membuka CSP saat ini.

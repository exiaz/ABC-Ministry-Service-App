# P10 — prompt worker Sonnet (penutupan UI/UX overhaul)

Disusun orkestrator (Opus) 19 November 2026 dari `PROJECT_STATUS.md` entri 19 November dan `dc7e1b0`. Satu prompt = satu sesi baru. Model **Sonnet 5.5, effort low**. Urutan wajib karena berkas CSS bertumpang tindih dan workspace hanya boleh punya satu penulis: **S1 → S2 → S3**. Jangan jalankan dua sesi Sonnet bersamaan. Sesi Haiku H1 (baca-saja) boleh jalan bersamaan.

Rencana lengkap, urutan gelombang, dan daftar untuk Codex: `docs/status/2026-11-19-claude-p10-rencana-penutupan.md`.

## Aturan bersama (tempel di awal setiap prompt)

```
Workspace: D:\Work\ABC Ministry Service App\abc-ministry-service-app, branch development. Baca AGENTS.md, docs/ui-overhaul/BRIEF.md (bagian 2, 3, 7) dan docs/ui-overhaul/prompts/00-aturan-worker.md.
Mulai: git rev-parse --show-toplevel; git branch --show-current; git status --short; node .agents/hooks/coord.mjs status. Bila ada penulis lain aktif pada path yang sama: berhenti dan laporkan.
Perubahan lokal milik tugas lain (jangan disentuh, jangan di-stage): .agents/hooks/collab-guard.mjs, AGENTS.md, docs/ui-overhaul/prompts/00-aturan-worker.md, tests/collab-guard.test.mjs, serta berkas lain yang sudah berubah sebelum kamu mulai. Berkas di "mockup ui_ux/" milik pengguna: baca saja.
Tulis HANYA berkas di "Lingkup tulis". Jangan ubah backend/, *-server.mjs, local-*.mjs, firestore.rules, model data/absensi, ui/msa-tokens.css. Bila akar masalah di sana: berhenti pada butir itu, catat sebagai kebutuhan Codex, lanjut ke butir berikutnya.
Pertahankan id, name, data-*, ARIA, rute hash, URL. Teks yang dipakai assertion hanya diubah bersama tesnya (catat lama → baru). Jangan melemahkan tes.
Mobile-first 360/390/768/1365 px, tanpa overflow horizontal, target sentuh ≥48 px, isian ≥16 px, fokus terlihat, status ikon + teks, teks UI bahasa Indonesia. Data fiktif, namespace test-*, port terisolasi. Jangan menghentikan proses milik pihak lain.
Tangkapan dan skrip bantu sementara simpan di .emulator-data/p10/ (diabaikan Git).
Selesai: npm.cmd run check, npm.cmd test, plus tes di "Cek". Tulis docs/status/2026-11-19-claude-sonnet-p10-<sX>.md (template docs/status/_TEMPLATE.md; wajib "Kontrak yang berubah", "Kebutuhan integrasi", "Serah terima", usulan Summary/Description) dengan hasil tes aktual. Jangan commit, push, delegasi, atau pindah branch.
```

## S1 — Kepala halaman seragam dan residu P7 (M)

Lingkup tulis: `msa-core.html`, `msa-events.html`, bagian tampilan `msa-core.js` dan `msa-events.js` (hanya `className`/markup, bukan logika), `msa-shell.css`, `ui/msa-admin.css`, tes yang assertion-nya ikut berubah, laporan status.

Sumber: `docs/status/2026-11-10-claude-p7-audit-p4.md` bagian "Sisa yang diketahui". Untuk tiap butir: buktikan dulu masih terbuka (tangkapan atau computed style). Yang sudah beres cukup dicatat dengan bukti.
1. Tombol akun `#core-refresh`/`#core-logout` (`msa-core.html:4`, kelas `secondary`) dan `#event-refresh`/`#event-logout` (`msa-events.html:4`, `ui-btn--text`) disamakan dengan pola portal di `msa-session.js:138`: "Periksa ulang izin" = `ui-btn ui-btn--tertiary`, "Keluar" = `ui-btn ui-btn--secondary`, posisi dan jarak sama di 360 dan 1365 px. Id dan teks tetap.
2. Ringkasan `<summary>Program (opsional)</summary>` di `#draft-optional` (`msa-events.html:23`) tampil merah: ubah ke warna tinta biasa; merah hanya untuk aksi utama/fokus.
3. Ruang kosong berlebih pada baris anggota `msa-core`: rapatkan sesuai skala spasi token, baris tetap ≥48 px.
4. Label PIC anonim di halaman detail: cari asalnya. Bila API sudah mengirim nama, tampilkan nama. Bila tidak, jangan mengarang; catat kebutuhan Codex dan pastikan teks pengganti jelas (mis. "PIC belum bernama"), tanpa ID mentah.

Cek: `node tests/stage3.mjs --stage9b2`; `node --test tests/msa-portal-browser.mjs` (±11 menit, jalankan di latar, tunggu selesai). Tangkapan sebelum/sesudah 360 dan 1365 px untuk butir 1–3.

## S2 — Audit layar P7b yang belum dilihat dan tangkapan P8a (M, setelah S1 di-commit)

Lingkup tulis: `msa-shell.css`, `msa-visual.css`, `msa-intake.css`, `visual-studio.css`, `ui/msa-components.css`, `ui/msa-admin.css`, laporan status. Hanya CSS; markup/JS tidak.

Sumber: `docs/status/2026-11-10-claude-p7-audit-p4.md` bagian "Belum diaudit" dan `docs/status/2026-11-15-claude-p8a-kosmetik.md` (tangkapan belum dijalankan). `identity-review` dan Pemulihan sudah diperiksa di P9 S4 (`docs/status/2026-11-19-claude-sonnet-s4-sisa-p3c.md`); jangan ulang.

Layar: (a) `migration-readiness` judul vonis "Cutover produksi: NO-GO" (efek `text-wrap:balance`), (b) Visual Studio (`visual-studio.html`), (c) lembar filter ponsel `msa-events` dalam keadaan terbuka di 360 px, (d) keadaan galat isian (kirim formulir kosong di `msa-events` dan `msa-users`), (e) bilah info biru di layar masuk portal, (f) `<summary>Administrasi platform</summary>` di `msa-core` masih merah (`ui/msa-admin.css:44`, `body.ui-admin summary`): jadikan tinta seperti S1 butir 2.

Untuk tiap layar di 360/390/768/1365 px isi tabel: overflow horizontal, target sentuh ≥48 px, urutan fokus dengan Tab masuk akal, cincin fokus terlihat juga di latar merah/hitam, kontras AA untuk pasangan warna baru (hitung rasio dari computed style), `prefers-reduced-motion: reduce` mematikan transisi. Login dan data: ikuti pola setup `tests/msa-portal-browser.mjs` (emulator, Superadmin fiktif); skrip bantu di `.emulator-data/p10/`, bukan di `tests/`.
Perbaiki hanya cacat yang selesai dengan CSS di lingkup tulis. Cacat lain: tulis sebagai temuan (layar, lebar, bukti, usulan, pemilik).

Cek: `node tests/stage3.mjs --visual`; `node tests/msa-portal-focus-browser.mjs`; `node --test tests/msa-portal-browser.mjs` di latar.

## S2b — Temuan S2: kunci gulir filter, galat isian Indonesia, tes visual (M, setelah S2 di-commit)

Lingkup tulis: `msa-events.js`, `msa-events.html` (atribut form saja), `tests/emulator/msa-visual.test.mjs`, `visual-studio.js` (hanya bila akar T3 ada di sana, perubahan minimal), CSS di lingkup S2, tes browser yang assertion-nya ikut berubah, laporan `docs/status/2026-11-19-claude-sonnet-p10-s2b.md`.

Sumber: `docs/status/2026-11-19-claude-sonnet-p10-s2.md` bagian "Temuan".
1. **T1:** lembar filter ponsel `#calendar-filters` di 360 px tidak mengunci gulir halaman. Terapkan pola kunci yang sama dengan lembar Modul (`msa-session.js`, flag `sheetLocked`): kunci saat lembar terbuka di layar sempit, lepas saat ditutup, dan lepas juga saat jendela dilebarkan melewati breakpoint. Jangan ubah `msa-session.js`. Fokus kembali ke tombol pembuka saat ditutup.
2. **T2:** kirim formulir kosong di `msa-events` memunculkan gelembung bawaan browser berbahasa Inggris. Pasang `novalidate` pada form terkait, lalu tampilkan pesan Indonesia inline di bawah tiap isian (mis. "Nama pelayanan wajib diisi.") dengan `aria-invalid="true"` dan `aria-describedby`. Fokus ke isian galat pertama, dan ringkasan di `#feedback`. Validasi server tetap berlaku, aturan wajib tidak diubah, dan payload tidak berubah.
3. **T3:** `tests/emulator/msa-visual.test.mjs:111` gagal "element is not stable" pada `img.screenshot()` setelah `#crop-apply`, sudah gagal di HEAD `5202388`. Cari akarnya (transisi/animasi gambar, ukuran berubah setelah crop, atau `prefers-reduced-motion` tidak dihormati). Perbaiki di sumbernya. Bila akarnya memang waktu di tes, pakai penantian kondisi yang tepat (`waitForFunction` atas ukuran/`complete`), bukan menaikkan timeout atau menghapus asersi.
Cek: `npm.cmd run check`; `npm.cmd test`; `node tests/stage3.mjs --visual` lulus; `node tests/stage3.mjs --stage9b2`; `node --test tests/msa-portal-browser.mjs`. Tambah assertion untuk T1 (`body.style.overflow` saat buka/tutup/lebar) dan T2 (pesan Indonesia tampil, `aria-invalid`, tidak ada `validationMessage` bawaan yang muncul) di tes browser `msa-events` yang ada.

## S3 — Data terburuk dan tabel menjadi kartu (M–L, setelah S2b di-commit)

Lingkup tulis: CSS yang sama dengan S2, tes baru `tests/emulator/msa-worst-data-ui.mjs`, pendaftaran nama berkas itu di daftar browser default `tests/stage3.mjs` baris 64 (ikuti `mentor-attendance-72.mjs` dari `246f391`), laporan status.

Sumber: `docs/status/2026-11-10-claude-p4d-orkestrasi.md` ("Tabel-menjadi-kartu dan uji data terburuk tidak dikerjakan"). Halaman: `msa-users`, `msa-core` (anggota), `msa-partners`, `msa-assignments`, `msa-dashboard`.
Kasus fiktif `test-*`: daftar kosong; 50 baris; nama 40 karakter dengan spasi dan satu kata 40 karakter tanpa spasi; surel panjang.
Harapan: keadaan kosong berkalimat jelas; tanpa overflow horizontal di 360 px; teks panjang patah atau terpotong dengan `title` berisi teks penuh; tabel di ≤480 px tampil sebagai kartu bertumpuk dengan label kolom terlihat; tombol baris tetap ≥48 px. Data diisi lewat API/emulator yang sudah ada; bila halaman perlu data yang tidak bisa dibuat tanpa perubahan backend, lewati halaman itu dan catat.

Catatan orkestrator (20 November): `grep` menemukan tidak ada `<table>` di kelima halaman (hanya `msa-access.js`, di luar daftar), jadi butir tabel-menjadi-kartu cukup diverifikasi: daftar sudah berbentuk kartu/baris, catat di laporan. Fokus S3 adalah data terburuk. Pakai pematahan teks lewat CSS (`overflow-wrap:anywhere`, `min-width:0` pada anak flex/grid), bukan pemotongan, sehingga `title` tidak perlu dan JS tidak disentuh. Bila sebuah kasus hanya bisa diperbaiki di JS render, berhenti pada butir itu dan catat.

Cek: tes baru lulus dua kali berturut-turut (jalankan seperti tes `tests/emulator/` lain, lihat cara `stage3.mjs` memanggilnya); `node tests/stage3.mjs --from-browser`.

## S4 — Tombol aksi ke `ui-btn` (M, setelah S3 di-commit)

Lingkup tulis: `msa-users.html`, `msa-core.html`, `msa-users.js`, `msa-devices.js`, `msa-accounts.js`, `msa-dashboard.js`, `msa-registration-ui.js` (hanya `class`/`className` tombol), CSS di lingkup S2 bila kelas lama `btn`/`secondary` tidak lagi dipakai, tes yang assertion-nya ikut berubah, laporan status.

Sumber: `docs/status/2026-11-19-claude-haiku-p10-h1-inventaris.md` bagian c-1 (22 tombol). Bagian c-2 (chip, tab, baris daftar) tidak disentuh.
1. Peta kelas: aksi utama layar → `ui-btn ui-btn--primary`; aksi biasa → `ui-btn ui-btn--secondary`; aksi merusak (`btn danger`, mis. `msa-apply`, konfirmasi cabut perangkat) → varian bahaya yang sudah ada di `ui/msa-components.css` (periksa `ui-gallery.html`; bila tidak ada, pakai `ui-btn--secondary` dan catat). Maksimal satu `--primary` per layar.
2. Sebelum menghapus aturan CSS `.btn`/`.secondary`, `rg` pemakaiannya di semua `*.html`/`*.js` aktif. Aturan yang masih dipakai halaman lain tetap dipertahankan.
3. Id, `data-*`, teks tombol, dan handler tidak berubah. Tes yang mencari kelas `btn` ikut disesuaikan (catat lama → baru).
Catatan orkestrator (20 November, setelah S1–S3):
- Butir `msa-core.html:4` (`core-refresh`, `core-logout`) sudah selesai di S1 (`5202388`). Sisa di `msa-core.html`: tombol baris 3, submit login baris 6, `core-cancel`, `core-apply`.
- Tidak ada varian bahaya di `ui/msa-components.css`. Jangan menambah varian baru. Tombol konfirmasi merusak (`msa-apply`, submit cabut perangkat) menjadi `ui-btn ui-btn--primary` (merah Pil, satu-satunya primary di dialog/panel itu); tombol batal di sebelahnya `ui-btn ui-btn--secondary`. Teks tombol yang menyebut akibatnya tetap.
- Aturan `.btn` JANGAN dihapus: `admin-server.mjs` menyisipkan `<a class="btn">Beranda MSA</a>` ke halaman portal, dan `tests/pil-browser.mjs:115` serta `tests/emulator/msa-visual.test.mjs:121` memakainya. Hapus hanya aturan yang terbukti tidak dipakai lagi.
- Aturan S3 `body.a1-users .account-card button{…}` di `ui/msa-admin.css` harus tetap berlaku setelah kelas tombol "Kelola" berganti; pastikan tes `msa-worst-data-ui` tetap lulus.
- `msa-registration-ui.js:31` `<button data-account>` termasuk; bila tombol itu sebenarnya baris daftar (c-2), biarkan dan catat alasannya.

Cek: `node --test tests/emulator/msa-worst-data-ui.mjs`; `node tests/stage3.mjs --from-browser`; `node --test tests/msa-portal-browser.mjs` (bila S1/diagnosis sudah membuatnya stabil); tangkapan 360 dan 1365 px tiap halaman yang berubah di `.emulator-data/p10/`.

## Di luar P10 (jangan dikerjakan worker mana pun)

`local-account-setup` (P4d) menunggu Codex menyajikan token di `local-msa-setup.mjs`; setelah itu baru dibuat brief S4. Daftar lengkap kebutuhan Codex ada di berkas rencana.

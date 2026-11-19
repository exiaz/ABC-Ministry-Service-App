# P10 — prompt worker Haiku (scan, perbaikan mekanis, regresi, commit)

Disusun orkestrator (Opus) 19 November 2026. Satu prompt = satu sesi baru. Model **Haiku 5.5, effort low**. Rencana dan urutan: `docs/status/2026-11-19-claude-p10-rencana-penutupan.md`.

- H1 baca-saja: boleh jalan kapan saja, juga bersamaan dengan sesi Sonnet.
- H2, H4, H5 menulis: jangan jalankan bersamaan dengan sesi lain yang menulis.
- H3 hanya menjalankan tes: jangan bersamaan dengan sesi lain yang menjalankan emulator (port bentrok, lihat diagnosis S5 P9).

## Aturan bersama (tempel di awal setiap prompt)

```
Workspace: D:\Work\ABC Ministry Service App\abc-ministry-service-app, branch development. Baca AGENTS.md.
Mulai: git branch --show-current; git status --short. Berkas di "mockup ui_ux/" milik pengguna: jangan sentuh.
Perubahan lokal milik tugas lain (jangan disentuh, jangan di-stage): .agents/hooks/collab-guard.mjs, AGENTS.md, docs/ui-overhaul/prompts/00-aturan-worker.md, tests/collab-guard.test.mjs, serta berkas lain yang sudah berubah sebelum kamu mulai.
Tulis HANYA berkas di "Lingkup tulis". Jangan ubah logika, backend, atau teks lain. Bila ragu atau tes gagal karena hal di luar lingkup: berhenti dan laporkan, jangan menebak dan jangan memperbaiki.
Laporkan hasil aktual perintah; jangan mengarang angka. Jangan push, delegasi, pindah branch, reset, stash. Commit hanya di H5.
```

## H1 — Inventaris sisa (baca-saja, S)

Lingkup tulis: hanya `docs/status/2026-11-19-claude-haiku-p10-h1-inventaris.md`.

Pakai `rg -n` (atau Grep). Abaikan `docs/`, `tests/`, `node_modules/`, `.emulator-data/`, `mockup ui_ux/`, prototipe `ui/absen*`, `ui/review*`, `ui/pil*`. Tulis satu tabel per bagian: `berkas:baris | kutipan pendek | pemilik (Claude UI / Codex)`. Pemilik Codex untuk `backend/`, `*-server.mjs`, `local-*.mjs`, `server.mjs`.
a. Rujukan ke admin lama: `halaman Admin`, `admin.html`, `username.html`, `secure-admin`, `styles.css` di `backend/`, `*.mjs`, `*.js`, `*.html`, `README.md`.
b. Warna hex di CSS aktif (`msa-*.css`, `ui/msa-*.css` kecuali `ui/msa-tokens.css`, `mentor-account.css`, `msa-intake.css`) dan atribut `style=` di `msa-*.html`. `visual-studio.css` dikecualikan (disengaja).
c. Tombol di `msa-*.html`/`msa-*.js` dengan kelas `secondary` atau tanpa kelas `ui-btn`.
d. Nilai `<meta name="theme-color">` di semua `*.html` aktif.
e. `<input>`/`<select>`/`<textarea>` di `msa-*.html` tanpa `<label for>` yang cocok dan tanpa `aria-label`.
Akhiri dengan jumlah temuan per bagian. Jangan memperbaiki apa pun.

## H2 — Perbaikan mekanis dari H1 (S, setelah S3 di-commit)

Lingkup tulis: hanya berkas milik Claude UI yang tercantum di laporan H1 bagian b dan d, laporan `docs/status/2026-11-19-claude-haiku-p10-h2-mekanis.md`.

1. Bagian b: ganti hex dengan token dari `ui/msa-tokens.css` **hanya bila nilainya persis sama** dengan satu token. Bila tidak ada token yang sama persis: biarkan, catat.
2. Bagian d: samakan `theme-color` dengan nilai yang dipakai `msa-portal.html`, hanya untuk halaman `msa-*.html`.
3. Bagian a, c, e: jangan diubah; salin ke laporan sebagai daftar untuk orkestrator (c dan e) atau Codex (a, bila pemiliknya Codex).
Cek: `npm.cmd run check`; `npm.cmd test`; `git diff --check`. Laporan memuat daftar lama → baru per baris.

## H3 — Regresi akhir (jalankan tes saja, M waktu)

Lingkup tulis: hanya `docs/status/2026-11-19-claude-haiku-p10-h3-regresi.md`.

Jalankan berurutan, satu per satu, catat perintah, durasi, hasil (PASS/FAIL), dan 20 baris terakhir keluaran bila FAIL:
1. `npm.cmd run check`
2. `npm.cmd test`
3. `node tests/stage3.mjs --from-browser`
4. `node tests/stage3.mjs --visual`
5. `node tests/stage3.mjs --assignments` dengan env `ABC_MSA_AUTHZ=1` dan `ABC_MSA_AUTHZ_M3=1`
6. `node tests/msa-access-browser.mjs` dengan env `ABC_MSA_AUTHZ=1`
7. `node --test tests/msa-portal-browser.mjs` (±11 menit)
Bila emulator gagal naik karena port dipakai: jangan matikan proses apa pun; catat PID/port dari pesan galat dan lanjut ke perintah berikutnya. Jangan memperbaiki kegagalan. Laporkan juga `git status --short` di akhir.

## H4 — Entri PROJECT_STATUS P10 (S, setelah H3; hanya bila pengguna menyetujui H4)

Lingkup tulis: `PROJECT_STATUS.md` saja. Tambahkan satu entri di atas entri teratas, bertanggal hari pengerjaan, berjudul "UI/UX overhaul P10 (penutupan)". Isi hanya fakta dari laporan `docs/status/2026-11-19-claude-sonnet-p10-s1*.md`, `...-s2*.md`, `...-s3*.md`, `docs/status/2026-11-19-claude-haiku-p10-h2-mekanis.md`, `...-h3-regresi.md`. Per butir: status (IMPLEMENTED/PARTIAL), hasil tes yang tercatat, yang belum diuji, tautan laporan. Tulis bagian "Terbuka (Codex)" dan "Terbuka (pengguna: perangkat fisik, Safari/iOS, pembaca layar)" dari berkas rencana. Akhiri "Produksi: NO-GO." Ikuti gaya entri 19 November.
Cek: `git diff --check -- PROJECT_STATUS.md`; tiap tautan relatif menunjuk berkas yang ada.

## H5 — Worker commit per paket (Low; hanya bila pengguna sudah menyetujui commit untuk sesi itu)

Prasyarat (orkestrator/pengguna yang mengisi di prompt): nama paket, daftar path yang boleh di-stage, Summary dan Description dari laporan paket, bukti tes lulus, dan diff sudah ditinjau.

```
Paket: <S1|S2|S3|H2|H4>
Path boleh di-stage: <daftar>
Summary: <...>
Description: <...>
```
Langkah: `git status --short`; bandingkan dengan daftar. `git add -- <path>` hanya path itu. `git diff --cached --stat` dan `git diff --cached --check`. Bila ada path di luar daftar ter-stage, atau path di daftar tidak berubah: berhenti dan laporkan tanpa commit. Lalu `git commit` baru dengan Summary sebagai baris pertama, baris kosong, Description, baris kosong, `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Laporkan hash commit dan `git status --short`. Dilarang push, amend, merge, rebase, reset, stash, pindah branch.

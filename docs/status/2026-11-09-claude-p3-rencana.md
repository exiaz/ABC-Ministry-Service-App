# P3 Masuk, daftar, dan pemulihan: rencana dan delegasi (Claude)

Agen: Claude (orkestrator) · Branch: development @ d831b20 · Tanggal: 2026-11-09
Status: PLANNED (belum ada kode diubah, worker belum diluncurkan) · Produksi: NO-GO
Klasifikasi `msa-workflow`: perubahan substansial, lapisan tampilan saja (CSS/markup/teks UI). Bukan sensitif: handler, sesi, otorisasi, `backend/` tidak disentuh.

## Tujuan
Layar Welcome, Masuk, Daftar, Pemulihan akun (termasuk ruang peninjau) dan Masuk Mentor memakai Pil sepenuhnya: tanpa krem, tanpa warna hard-coded di luar token, tombol nonaktif benar, status tidak hanya warna.

## Temuan audit (read-only, 9 November 2026)
Sumber: detektor Impeccable pada `ui/msa-auth.css`, `register.html`, `account-recovery.html`, `msa-portal.html`, ditambah grep manual. Skor dimensi belum dihitung; belum dirender di browser.

| # | Sev | Temuan | Lokasi | Perbaikan |
|---|---|---|---|---|
| F1 | P1 | Latar krem `#fff8d6` (dilarang D0 "latar krem") di latar halaman Mentor-masuk dan bilah umpan balik | `ui/msa-auth.css:10,63` | Ganti `var(--surface-200)` (putih) dan `var(--blue-pale)` atau `--surface-soft` |
| F2 | P1 | Bilah galat/info memakai garis kiri tebal 6px pada elemen bulat (side-tab, border-accent-on-rounded) | `ui/msa-auth.css:63,125`; `account-recovery.html` | Galat D7b: tepi merah 2px penuh + ikon + teks, tanpa garis kiri tebal |
| F3 | P2 | Warna hard-coded `#fff`, `#c81e1e`, `#231f20`, `#64a4d9` | `ui/msa-auth.css:18,26,37,41,66,105,115,121,126,133` | Pakai `--surface-200`, `--primary`, `--ink`, `--accent-3` |
| F4 | P1 | Audit 5: `.btn.primary` mengalahkan `button:disabled`, tombol nonaktif tetap merah | `ui/pil.css`, `ui/msa-components.css` | Verifikasi dulu di browser pada tombol kirim; nonaktif = abu + alasan di dekat tombol. Sudah ditangani di P1 bila terbukti tidak terjadi |
| F5 | P2 | Padding sempit pada pembungkus `auth-password` | `msa-portal.html` | Beri inset 12–16 px |
| F6 | P2 | Ruang peninjau pemulihan masih gaya lama (antrean, formulir tinjau, dialog konfirmasi) | `ui/msa-auth.css:100-186`, markup `account-recovery.html`, render di `account-recovery.js` | Kartu abu radius 40, badge status berikon, keadaan kosong/memuat/galat, dialog sebagai bottom sheet |
| F7 | P2 | Teks kecil bentuk label (`<p>` "AKUN FIKTIF · PILOT TERISOLASI") dan banner pilot belum seragam dengan D-spec | `account-recovery.html` | Banner biru berikon info sesuai BRIEF 3.6 |

Positif: target sentuh 48 px sudah ada (`min-height:48px`), label isian selalu terlihat, `aria-live` pada umpan balik, komponen `ui-*` sudah dipakai.

## Batas lingkup (mengikuti BRIEF bagian 2)
Boleh: `ui/msa-auth.css`, markup `register.html`, `account-recovery.html`, `msa-portal.html` (bagian welcome/masuk), bagian masuk `mentor-account.html`, kelas/teks yang dibuat `account-recovery.js` dan `msa-registration-ui.js` (render saja).
Tidak boleh: `backend/`, handler kirim/masuk, sesi, `*-server.mjs`, `firestore.rules`, id/name/data-*/ARIA yang dipakai tes, rute hash. Perubahan teks yang dicek tes hanya bersama tesnya, dicatat lama → baru. `mentor-account.css` hanya menyangkut selektor `#account-login`.

## Langkah dan pembagian
| Langkah | Siapa | Catatan |
|---|---|---|
| A. Lunasi utang P2b: jalankan `session1a` dan `msa-visual.test.mjs`, ukur 360/768/900-1099 px | Claude, di workspace utama | Read-only; hasil ke laporan P3 |
| B. Buat worktree `../abc-msa-wt/claude-p3-masuk` dari `development` (basis d831b20) lewat `delegate.mjs`; jangan memakai `isolation: worktree` Agent tool (basis salah) | Claude | Perlu persetujuan pengguna |
| C. Worker Sonnet 5.5, effort medium: kerjakan F1–F7 sesuai brief; skill yang dipakai worker: impeccable (`polish`, `clarify`), design-skills:accessibility-audit, break-ui (data terburuk di antrean pemulihan) | Worker | Brief: [claude-p3-brief-worker](2026-11-09-claude-p3-brief-worker.md) |
| D. Tinjau tangkapan 360/390/768/1365 dan diff; putaran perbaikan bila perlu | Claude | Worker sering melewatkan sisa warna dan ukuran |
| E. `git apply` ke workspace utama (tanpa commit); jalankan `npm.cmd run check`, `npm.cmd test`, `msa-portal-focus*`, `msa-portal-browser`, `stage3 --a2-2 --visual`, `auth-pilot-browser` | Claude | `auth-pilot-browser` masih gagal di pembersihan `Stop MSA.cmd` (milik Codex), badan tes dinilai terpisah |
| F. Tinjauan independen opsional | Pengguna menjalankan `/codex:review` | Tidak otomatis |
| G. Laporan `docs/status/<tanggal>-claude-p3-orkestrasi.md` dan usulan commit | Claude | `PROJECT_STATUS.md` oleh integrator |

A dan B paralel; C menunggu B. Tidak ada pekerjaan Codex wajib; kebutuhan backend yang ditemukan dicatat dan diserahkan lewat pengguna.

## Kriteria selesai
Tanpa `#fff8d6` dan tanpa warna hard-coded baru; galat D7b penuh dengan ikon; nonaktif abu + alasan; tanpa overflow horizontal di 360/390/768/1365; target ≥48; cincin fokus terlihat di putih/merah/hitam; `prefers-reduced-motion` dihormati; seluruh tes di langkah E lulus atau kegagalan dijelaskan akarnya.

## Kontrak yang berubah
Belum ada (rencana).

## Kebutuhan integrasi
`server.mjs`: tidak. Berkas CSS baru tidak direncanakan.

## Serah terima
Menunggu persetujuan pengguna untuk langkah B–C. Tidak ada commit, push, merge, atau deploy.

Usulan commit nanti, Summary: `feat(ui): layar masuk, daftar dan pemulihan memakai Pil penuh`

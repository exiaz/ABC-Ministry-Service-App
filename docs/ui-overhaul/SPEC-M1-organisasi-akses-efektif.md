# Spesifikasi UI M1: pemilih organisasi (1E) dan inspektor "Akses efektif" (1D)

Dari: Claude (orkestrator) · Tanggal: 16 November 2026 · Status: **SPESIFIKASI, belum diimplementasi**
Acuan: brief `docs/msa-plan/mockup/M1-organisasi-akses-efektif.md`, ADR-001 §2.2/§2.3/§2.6/§12.8, `docs/ui-overhaul/BRIEF.md` (token Pil), aturan worker `docs/ui-overhaul/prompts/00-aturan-worker.md`.
Mockup acuan: berkas lokal pengguna `Mockup Akses Organisasi.html` (bukan Artifact; tidak disalin ke repositori). Audit `impeccable` 16 November 2026: 16/20, tanpa P0.

## 1. Pilihan pengguna (16 November 2026)
- **Layar A: Varian 1** "Kapsul header + lembar bawah", dengan koreksi audit (bagian 4).
- **Layar B:** rekomendasi orkestrator diterima: **Varian 1** "Alur bertahap" di <1101 px dan **Varian 2** "Tabel padat" di ≥1101 px, sebagai satu halaman responsif.

## 2. Layar A: pemilih organisasi di kerangka portal (1E)
Tempat: kerangka bersama `msa-session.js` (header halaman sesi dan Beranda). Semua halaman portal mewarisinya.

**Kapsul organisasi**
- Kapsul di header kiri atas: inisial organisasi (lingkaran 32 px), nama organisasi, ikon chevron. Tinggi ≥48 px, radius kapsul, garis 1,5 px `--control-border`, latar `--surface-100`. Nama panjang dipotong dengan elipsis; nama lengkap tersedia lewat `aria-label="Organisasi aktif: <nama>. Ganti organisasi"`.
- **Satu organisasi:** kapsul tampil sebagai label statis (tanpa chevron, bukan tombol).
- **Mode Superadmin:** kapsul memuat pil kecil "Superadmin" (ikon mata + teks), dan daftar memuat semua organisasi termasuk yang berstatus nonaktif (ikon + teks "Nonaktif").

**Lembar pilih organisasi** (<1101 px lembar bawah; ≥1101 px menu tarik turun di bawah kapsul)
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` ke judul "Pilih organisasi". Daftar `role="radiogroup"`; tiap baris `role="radio"` + `aria-checked`, tinggi ≥64 px, isi: inisial, nama, status (ikon + teks "Aktif"), jumlah modul aktif.
- **Wajib (temuan audit 2):** perilaku fokus sama dengan lembar Modul yang ada di `msa-session.js`: fokus pindah ke organisasi terpilih saat dibuka, Tab/Shift+Tab terkurung, Escape dan klik luar menutup, fokus kembali ke kapsul, gulir `body` dikunci selama terbuka di ponsel dan dilepas saat ditutup atau saat lebar berubah ≥1101 px (pola flag `sheetLocked`). Gunakan kembali kode itu; jangan menulis perangkap fokus kedua.
- Memilih organisasi menutup lembar, memperbarui kapsul, dan memuat ulang isi halaman untuk organisasi itu. Tidak ada tombol "Simpan".

**Beranda (isi di bawah kapsul)**: kartu merah "Organisasi aktif" (nama, status, jumlah modul), lalu "Penugasan aktif" dan "Modul aktif di organisasi ini" seperti mockup. Kartu tidak memuat tautan aksi turunan yang tidak dikirim server.

**Keadaan** (teks persis, bahasa Indonesia):
| Keadaan | Tampilan |
|---|---|
| Memuat | Kapsul kerangka "Memuat organisasi…" dengan `aria-busy="true"` |
| Galat jaringan | "Daftar organisasi gagal dimuat" / "Periksa sambungan internet, lalu coba lagi. Tidak ada data yang berubah." + tombol "Coba lagi"; `role="alert"` |
| Sesi berakhir | "Sesi berakhir" / "Demi keamanan, Anda perlu masuk lagi. Organisasi dan data terakhir disembunyikan sampai Anda masuk." + "Masuk lagi" (pakai alur 401 yang sudah ada) |
| Organisasi dicabut | Isi halaman dikosongkan, lembar terbuka otomatis dengan pesan "Akses ke Yayasan Contoh berakhir. Pilih organisasi lain." (`role="alert"`); lembar tidak dapat ditutup sebelum memilih |
| Tanpa organisasi | "Belum ada organisasi aktif" / "Hubungi Admin organisasi Anda." Tidak ada lembar |

**Tombol tengah navigasi tidak berubah (temuan audit 1):** `#msa-create` tetap "Buat pelayanan" bila izinnya ada. Pemilih organisasi tidak ditaruh di navigasi bawah dan tidak menggantikan FAB.

## 3. Layar B: "Akses efektif" (1D, khusus Superadmin, baca saja)
Halaman baru `msa-access.html` (nama final mengikuti brief Codex), ditautkan di menu Modul hanya bila server mengirim modulnya.

- **Kepala:** judul "Akses efektif", keterangan "Baca saja · khusus Superadmin", pil "Melihat sebagai Superadmin".
- **<1101 px (Varian 1):** penanda langkah "1 Akun · 2 Organisasi · 3 Akses". Langkah 1: kolom cari (label "Cari akun", minimal 2 huruf) + pil filter kategori (Semua/Staf/Supervisor/Pemimpin/Volunteer). Langkah 2: daftar organisasi. Langkah 3: kartu akun (nama, @username, kategori, organisasi) + pil "N diizinkan"/"N ditolak" + tautan "Pilih akun lain", lalu kelompok izin per kategori yang dapat dilipat.
- **≥1101 px (Varian 2):** kolom "Akun" dan pemilih "Organisasi" sebaris, pil filter "Semua/Diizinkan/Ditolak", lalu tabel: kolom Izin (nama manusia + kode teknis kecil monospace), Keputusan, Alasan. Baris pemisah per kategori.
- **Keputusan:** "Diizinkan" (ikon centang dalam lingkaran, pil biru pucat) atau "Ditolak" (ikon silang, garis merah). Selalu ikon + teks.
- **Alasan:** tombol pembuka `aria-expanded`; **seluruh baris alasan ≥48 px tinggi (temuan audit 5)**. Teks alasan berasal dari server, bukan disusun klien.
- **Tidak ada** tombol ubah atau ikon pensil. "Lihat riwayat perubahan" tampil nonaktif dengan pil "Belum tersedia".

**Keadaan:** belum memilih akun ("Pilih akun untuk mulai"); akun tanpa akses ("Akun ini tidak punya akses di <organisasi>."); akun Superadmin ("Superadmin absolut; pembatasan tidak berlaku."); memuat ("Menghitung akses efektif…", `aria-busy`); galat ("Akses efektif gagal dimuat" / "Server tidak menjawab. Tidak ada yang berubah pada akun ini." + "Coba lagi"); bukan Superadmin ("Halaman ini khusus Superadmin" / "Akun Anda tidak bisa membuka halaman ini. Tidak ada data akun yang ditampilkan." + "Kembali ke Beranda"; tanpa permintaan data apa pun selain sesi).

## 4. Koreksi dari audit yang wajib di implementasi
1. FAB tengah tetap aksi utama (bagian 2).
2. Perangkap fokus lembar organisasi memakai pola lembar Modul (bagian 2).
3. Penugasan hanya ditampilkan untuk organisasi yang ada di daftar pengguna; fixture uji harus konsisten.
4. Tidak ada "Terakhir dipakai" (data tidak dikirim server).
5. Baris alasan B ≥48 px.
6. Hitungan "N dari M" dan ubin kategori hanya ditampilkan bila API mengirim katalog lengkap (lihat bagian 5); bila tidak, tampilkan hanya jumlah per keputusan yang benar-benar diterima.

## 5. Kebutuhan API (Codex; belum ada di kode)
Diverifikasi 16 November 2026 di `backend/msa-portal-session.mjs` `describe()`: sesi kini mengirim `{uid, username, role, modules, expiresAt}`; **tidak ada** daftar organisasi, modul per organisasi, penugasan, atau konteks organisasi per permintaan. UI 1E/1D tidak dapat dibangun sebelum ini tersedia:
- **1E:** daftar organisasi berizin `{id, nama, status, modules[{href,label}], assignments[{label, berakhir}]}`; cara mengirim organisasi aktif per permintaan; galat khusus "organisasi dicabut"; `role` tidak dikirim ke non-Superadmin (UI tidak lagi menampilkan `msaRoleLabel(profile.role)` untuk mereka, cukup @username).
- **1D:** pencarian akun (Superadmin, `system:access:inspect`), keputusan izin per organisasi `{kode, nama, kategori, keputusan, alasan[{jenis, teks}]}`, penanda apakah katalog lengkap, dan penolakan 403 tanpa data untuk non-Superadmin.

## 6. Batas tulis worker UI (G3, setelah API tersedia)
Boleh: `msa-session.js` (bagian kapsul + lembar organisasi, atas penugasan eksplisit karena navigasi inti), `msa-shell.css`, halaman baru 1D (`*.html/js`) dan CSS-nya, `ui/msa-*.css`, tes browser terkait. Dilarang: `backend/`, kontrak request/response, autentikasi, sesi, otorisasi. Pertahankan `id`, `data-*`, ARIA dan rute yang dibaca tes.

## 7. Kriteria selesai
`npm.cmd run check`, `npm.cmd test`, tes browser portal (termasuk Escape/Tab lembar organisasi, organisasi dicabut, akses ditolak non-Superadmin), tangkapan 360/390/768/1365 tanpa overflow, target ≥48 px, kontras AA.

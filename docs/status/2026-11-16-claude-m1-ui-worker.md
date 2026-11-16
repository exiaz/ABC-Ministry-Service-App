# M1 UI: pemilih organisasi (1E) dan halaman Akses efektif (1D) — worker UI

Agen: Claude (worker Sonnet 5.5, mode write) · Branch: agent/m1-ui · Baseline: `4bad49f` · Tanggal: 2026-11-16 · Status: kode selesai, **belum dijalankan**.

## Perubahan
- `msa-session.js`: `setMsaOrganizations(profile)` / `msaActiveOrganization()` (organisasi aktif per uid di `sessionStorage`, hanya id); `msaFetch` menambah `X-MSA-Organization` hanya pada permintaan `/api/portal/dispatch/*` bila ada organisasi aktif; 403 `organization-revoked` memuat ulang daftar sesi dan membuka lembar wajib-pilih; `orgSwitcher` (kapsul + lembar `role=dialog`, radiogroup, Escape/Tab/klik luar/kunci gulir dengan pola flag `locked` seperti lembar Modul); menu akun hanya `@username` bila `organizations` ada dan `role` tidak ada; modul organisasi aktif digabung ke menu Modul; ikon `/msa-access.html`; `resumeMsaSession` menerima opsi `onDenied` dan memeriksa halaman terhadap modul global + modul organisasi.
- `msa-portal.js`: Beranda (hanya bila `organizations` ada): eyebrow disembunyikan tanpa `role`, kartu "Organisasi aktif", "Penugasan aktif" (label + "sampai <tanggal>"), "Modul aktif di organisasi ini", keadaan "Belum ada organisasi aktif".
- `msa-access.html` + `msa-access.js` (baru): alur 3 langkah di <1101 px; kolom Akun/Organisasi + tabel padat di ≥1101 px; keputusan ikon + teks; alasan `aria-expanded` ≥48 px; riwayat perubahan nonaktif "Belum tersedia"; keadaan ditolak tanpa permintaan data.
- `msa-shell.css`, `ui/msa-admin.css`: gaya kapsul, lembar, kartu Beranda, halaman akses.
- `tests/msa-access-browser.mjs` (baru).

## Kontrak yang berubah
- Flag mati: tidak ada perubahan perilaku (semua jalur baru dijaga `Array.isArray(profile.organizations)`).
- Baru (UI): header `X-MSA-Organization`; hook `#msa-org`, `#msa-org-sheet`, `#portal-org`, `#acc-*`; kelas `msa-org-active` di body. Tidak ada `id`/hook lama yang dipindah. Teks lama → baru: eyebrow Beranda dan baris akun non-Superadmin saat `organizations` ada (peran → kosong/`@username`).

## Kebutuhan integrasi
- **Daftarkan `msa-access.html` dan `msa-access.js` di `admin-server.mjs`** (aset, seperti `msa-dashboard.*`); `msa-shell.css` sudah diinjeksi server ke halaman portal. Tanpa itu tes browser baru gagal.
- Tes bergantung pada: Superadmin pilot punya ≥2 organisasi; akun fixture `Pengguna Uji Fiktif` ada di `msaAccounts` dengan `fullName` terisi; PIC pilot tidak menerima `role`.

## Keputusan yang menyimpang dari SPEC
1. Keadaan "Memuat organisasi…" dan "Daftar organisasi gagal dimuat" tidak dibuat: daftar datang bersama profil sesi (tanpa permintaan terpisah); galat sesi memakai alur 401 yang ada.
2. Memilih organisasi = simpan id + `location.reload()` (bukan muat ulang parsial) — paling sederhana dan menjamin isi halaman konsisten.
3. Langkah 2 dirender dua kali (daftar radio di ponsel, `<select>` di ≥1101) dan hasil dirender kartu + tabel; CSS memilih satu.
4. Untuk halaman akses, `profile.role!=='superadmin'` → ditolak; Superadmin tanpa modul `/msa-access.html` dari server juga mendapat keadaan ditolak. Teks "Superadmin absolut…" tidak dipakai; hanya pil "Superadmin".
5. Tanggal penugasan diformat zona `Asia/Jakarta`.
6. Pil "Superadmin" di kapsul tetap tampil di 360 px sehingga nama organisasi lebih cepat terpotong elipsis.

## Verifikasi
Tidak ada tes yang dijalankan (tanpa shell untuk `node --check`, `npm.cmd run check`, `npm.cmd test`, maupun tes browser). Sintaks hanya diperiksa dengan membaca kode. Orkestrator perlu menjalankan: `npm.cmd run check`, `npm.cmd test`, `tests/msa-portal-browser.mjs` (flag mati, tidak diubah) dan `tests/msa-access-browser.mjs`.

## Serah terima
Berkas ubah/baru: lihat Perubahan. Tidak ada commit/push, perubahan konfigurasi agen, atau pekerjaan di luar lingkup. Perubahan lokal `.agents/*`, `.codex/config.toml` tidak disentuh. Risiko utama: CSS dan tes belum pernah dijalankan (posisi `top` kapsul terhadap banner pilot dan selector tes bisa perlu penyesuaian).

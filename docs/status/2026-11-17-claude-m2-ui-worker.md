# UI 2A: halaman Mitra dan Jenis mitra

Agen: Claude, worker write `m2-ui` · Branch: `agent/m2-ui` · Tanggal: 2026-11-17.
Status: IMPLEMENTED (belum dijalankan). Worker tanpa shell: **tidak ada tes atau pemeriksaan sintaks yang dijalankan**; orkestrator menjalankan semuanya.

## Perubahan
- `msa-partners.html` + `msa-partners.js`: daftar kartu (cari dengan jeda 350 ms, chip Jenis/Area/Status, kartu jumlah aktif hanya bila API mengirim bilangan bulat), lembar Tambah/Ubah mitra, peringatan duplikat lunak dari `duplicates` respons simpan dengan tautan "Lihat <mitra>", detail di rute hash `#mitra/ID` (kontak lewat rute terpisah; 403 → kartu gembok), riwayat pelayanan, arsip/aktifkan kembali mitra dan kontak lewat lembar konfirmasi + alasan, tandai kontak utama.
- `msa-partner-kinds.html` + `.js`: Jenis mitra khusus Superadmin (tambah, ganti label, urutan naik/turun, arsip/aktifkan); tanpa DELETE. Non-Superadmin atau 403: keadaan ditolak tanpa permintaan data jenis.
- `ui/msa-partners.css`: gaya kedua halaman, dicakup `body.msa-partners` / `body.msa-partner-kinds`.
- `tests/msa-partners-browser.mjs`: satu tes pilot portal (flag authz + M3) dengan 4 lebar tangkapan.

## Kontrak yang berubah
Tidak ada kontrak lama berubah; semua berkas baru. Memakai rute `/api/stage9a/…` dari laporan 2A tanpa perubahan.

## Kebutuhan integrasi (orkestrator)
- Daftarkan aset di `admin-server.mjs`: `/msa-partners.html`, `/msa-partners.js`, `/msa-partner-kinds.html`, `/msa-partner-kinds.js`, `/ui/msa-partners.css`; `sw.js` bila memakai daftar aset.
- Backend belum mendaftarkan `/msa-partner-kinds.html` sebagai modul. Halaman memakai `onDenied` agar Superadmin tetap dilayani (server tetap menegakkan 403). Tautan navigasi "Jenis mitra" perlu modul dari server dan ikon di `msa-session.js` (`navIcons`, grup Pengelolaan); bukan lingkup worker. `/msa-partners.html` memakai ikon bawaan `info`.
- Sprite ikon tidak punya `lock`, `phone`, `mail`, `chevron-up`: kartu gembok memakai `eye-off`, ikon naik memakai `chevron-down` diputar 180°.

## Keputusan dan batas
- Alasan perubahan (5–300 huruf) diminta di setiap lembar karena API mewajibkannya; urutan jenis memakai alasan tetap "Mengubah urutan jenis mitra".
- Peringatan duplikat muncul setelah simpan (dari `duplicates` server), bukan dihitung klien. Bentuk elemen `duplicates` diasumsikan `{id,name}`.
- Tombol "Tambah mitra"/"Tambah kontak" tampil tanpa pengetahuan izin tulis; server menolak 403 dengan pesan di lembar.
- Nomor WhatsApp dari API hanya diformat menjadi `wa.me` (awalan 0 → 62).
- Urutan jenis ditukar lewat dua POST berurutan; bila server menolak nilai `order` ganda sementara, tukar gagal dan muncul toast galat (belum diverifikasi).
- Kontak yang diarsipkan menjadikan `primary:false`; kontak utama harus diganti dulu (aturan server).
- Tes belum dijalankan, termasuk asumsi bahwa `/msa-partners.html` ada di modul organisasi pilot Superadmin.

## Serah terima
Baseline: HEAD `6af207e`. Lingkup: tujuh berkas di atas saja. Perubahan lokal agen (`.agents/`, `.codex/`) tidak disentuh.

## Usulan commit (tidak dieksekusi)
Summary: `feat(ui): halaman Mitra dan Jenis mitra (2A)`
Description:
- Direktori mitra bergaya kartu dengan saringan, detail, kontak, arsip dan duplikat lunak.
- Jenis mitra khusus Superadmin; keadaan ditolak/galat/kosong; tes browser 4 lebar.

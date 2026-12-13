# Fase 4C — Halaman Keuangan (nota dan kas kecil)

Claude Opus (orkestrator, implementasi sendiri) · development · baseline `852df7d` · 14 Desember 2026. Produksi NO-GO.

## Kontrak yang berubah

- Halaman baru `/msa-finance.html` (`msa-finance.js`, `ui/msa-finance.css`), tab `#nota` dan `#kas`; dilayani `admin-server.mjs`.
- Modul portal "Keuangan" muncul bila flag M3 aktif dan (flag nota + `finance:receipts:read`) atau (flag kas + `finance:cash:read`). Navigasi: grup "Ruang kerja", ikon `file-pen`.
- `msa-inventory.js` dan `msa-finance.js`: jawaban 409 (revisi/status basi) menutup lembar, memuat ulang data dan menampilkan pesan server. Sebelumnya lembar tetap terbuka dengan revisi lama sehingga percobaan ulang selalu gagal.
- Tidak ada perubahan API.

## Isi halaman

- **Nota:** kartu tindak lanjut (menunggu diperiksa, kurang lengkap, menunggu persetujuan, belum dicocokkan, nota fisik hilang), filter status, daftar nota (penjual, total rupiah, tanggal, kategori, badge ikon+teks), tombol sesuai status (Teruskan, Minta kelengkapan, Ubah, Setujui, Tolak, Cocokkan). Formulir nota: maksimal 5 baris barang, baris kosong diabaikan, baris setengah terisi ditolak dengan pesan nomor baris; total dihitung server. Ubah nota mempertahankan `eventId` yang tidak tampil di formulir.
- **Kas kecil:** daftar dana dengan saldo dan badge "Selisih menunggu"; buku kas (saldo, entri berurutan dengan jenis/jumlah/saldo/alasan); Bayar nota (hanya nota disetujui), Isi ulang, Hitung kas; bila ada selisih tampil banner dan tombol Setujui/Tolak selisih.

## Kebutuhan integrasi

Runner `node tests/stage3.mjs --finance-ui` (API nota + kas + Chrome). Usulan indeks: "14 Desember 2026 — Fase 4C halaman Keuangan (nota dan kas kecil)."

## Verifikasi

**IMPLEMENTED dan TESTED.**
- `node tests/stage3.mjs --finance-ui`: unit 442/442, HTTP 4/4, Chrome 1/1. Alurnya: navigasi lewat menu Modul; baris setengah terisi ditolak; nota 10×3.000 → Rp30.000 dan statistik "1 Menunggu diperiksa"; akun kedua meneruskan dan menyetujui; buat dana Rp100.000 → bayar nota → saldo Rp70.000 dan nota `reconciled`; akun pertama menghitung Rp69.000 → dana terkunci; akun kedua menyetujui → saldo Rp69.000. Tanpa overflow di 360/768 px dan tanpa error halaman; akun tanpa izin melihat status ditolak tanpa tautan navigasi.
- `--inventory-ui` diulang setelah perubahan 409: Chrome 2/2 PASS.

Perbaikan selama uji:
- `receiptForm(null)` gagal karena nilai default parameter tidak berlaku untuk `null`.
- Revisi basi membuat lembar macet; diselesaikan dengan penanganan 409 di atas.

Belum diuji: perangkat fisik, Safari/iOS, pembaca layar, kontras terukur.

## Serah terima

Keterbatasan: maksimal 5 baris per nota di UI (API 50); belum ada tampilan detail/riwayat nota; nama pembeli belum ditampilkan (API hanya mengirim UID).

**Summary** `feat(finance): add finance page for receipts and petty cash`

**Description**

- Add msa-finance page with receipt follow-up, status filter and workflow actions.
- Show petty cash funds and ledger with payout, replenish, count and variance decisions.
- Reload data after 409 responses on finance and inventory sheets; verify in Chrome at 360/768 px.

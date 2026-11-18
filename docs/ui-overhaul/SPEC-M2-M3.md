# Spesifikasi UI M2/M3: mitra, cerita, event diperluas, Assignment Manager, divisi, tag

Dari: Claude (orkestrator) · Tanggal: 17 November 2026 · Status: **SPESIFIKASI, belum diimplementasi**
Acuan mengikat: `docs/msa-plan/SPEC-fase2.md` (model data, izin, keputusan §6), mockup pengguna `mockup ui_ux/MSA UI UX overhaul · Mockup M2 dan M3.html` (artboard disebut dengan kodenya, mis. M2A), audit `docs/status/2026-11-17-claude-m2-m3-audit.md`, `docs/ui-overhaul/BRIEF.md`, aturan worker `prompts/00-aturan-worker.md`.

## 1. Keputusan pengguna yang berlaku
Target ketuk ≥48 px; font Baloo 2 + Nunito Sans; M2A varian 1 (kartu); tag dua tingkat pemasangan (pengelola, supervisor); mitra per organisasi; jenis mitra dan tag dikelola Superadmin; divisi oleh staf bertag fulltimer; RSVP hibrid (M4, bukan dokumen ini).

## 2. Aturan bersama semua layar
- Halaman di kerangka portal (`mountMsaShell`), dengan kapsul organisasi M1. **Subjudul "di Yayasan Contoh" pada mockup diganti kapsul organisasi kerangka**; jangan menampilkan organisasi dua kali.
- Tombol tengah navigasi tetap "Buat pelayanan" (`#msa-create`).
- Tautan Modul: Ruang kerja → Mitra, Cerita, Penugasan; Pengelolaan (Superadmin) → Jenis mitra, Tag akun. Hanya tampil bila server mengirim modulnya.
- Satu aksi utama merah per layar (lihat koreksi K2). Aksi per kartu memakai tombol sekunder/tersier.
- Status selalu ikon + teks: Aktif (biru), Diarsipkan (garis), Berakhir (garis + jam), Dicabut (garis merah + larangan), Perlu ditugaskan ulang (kuning + peringatan).
- Keadaan wajib per halaman sesuai artboard M2/M3 "Keadaan wajib/khusus": kosong (ikon kuning + ajakan), memuat (kerangka abu), galat (ikon + "Coba lagi"), ditolak (gembok, tanpa data, "Kembali ke beranda"), berhasil (toast gelap dengan ringkasan).
- Teks kontak hanya dirender bila respons API memuatnya; varian tanpa izin memakai kartu gembok M2B.

## 3. Layar
| Kode | Halaman | Isi wajib | Catatan implementasi |
|---|---|---|---|
| M2A | `msa-partners.html` | Kartu ringkas jumlah mitra aktif, "Tambah mitra" (aksi utama), cari, filter Jenis/Area/Status (chip), kartu mitra (nama, jenis · area, status, jumlah pelayanan, terakhir) | Desktop 1365: tabel/daftar dua kolom seperti artboard; angka dari API, bukan dihitung klien dari halaman |
| M2A-tambah | lembar "Tambah mitra" | Nama, Jenis (dari `msaPartnerKinds` aktif), Area; peringatan duplikat lunak dengan tautan "Lihat <mitra>" yang membuka detail mitra itu | Duplikat tidak memblokir simpan |
| M2B | detail mitra | Kepala, Kontak (WhatsApp `wa.me`, Email `mailto:`) atau kartu gembok, Riwayat pelayanan, "Arsipkan mitra" + lembar konfirmasi | Tombol WhatsApp/Email = tautan, bukan tombol JS; tidak dicatat sebagai pengiriman |
| M2C | formulir pelayanan (`msa-events`) | Bagian Mitra, Kontak mitra, Tentang pelayanan (Tema, Cerita chip + "Tambah dari katalog", Jenis kegiatan, Target anak/dewasa), Setelah pelayanan (aktual anak/dewasa: kosong ≠ 0 dengan teks bantu, Evaluasi, Tindak lanjut, Dokumentasi), Ukuran tim baca-saja | Aditif pada formulir Stage 9; id lama dipertahankan |
| M2D | `msa-stories.html` | Daftar cerita (judul, tema, audiens, durasi, format), tambah, arsip | |
| M2E | Jenis mitra (Superadmin) | Daftar, tambah, ganti label, urutan naik/turun, arsip; jenis terpakai tidak dapat dihapus | |
| M3A | `msa-assignments.html` tab Pelayanan | Pilih pelayanan, PIC pelayanan, Divisi (kartu per divisi, dapat dilipat), Tim, aksi "Tambah ke tim"; menu `⋯` per orang: Pindahkan ke divisi lain, Akhiri penugasan | Jumlah tim dari API |
| M3B | dialog "Tugaskan …" | Cari relawan (hanya akun aktif terverifikasi), daftar hasil, Mulai (otomatis, baca-saja), Batas akhir dengan teks batas kewenangan dari server, Alasan wajib, kartu **Dampak** dari server, tombol "Tugaskan <nama>" | Penerima tidak memenuhi syarat: pesan galat dari server, tombol nonaktif |
| M3C | tab Mentor | Kelompok dalam kewenangan, Mentor tetap + tanggal efektif, "Ganti Mentor mulai tanggal…", "Pengganti untuk satu sesi", riwayat | Memakai jalur bertanggal efektif yang ada (AGENTS.md) |
| M3D | tab Program | Kartu per program: PIC, periode, sebelumnya, Ganti PIC, Akhiri penugasan, status | Koreksi K2 |
| M3E | Divisi per program | Daftar divisi, tambah/ganti label/urutan/arsip untuk staf bertag fulltimer; baca-saja untuk yang lain dengan teks "Dikelola staf fulltimer" | |
| M3F | Tag akun | Superadmin: katalog (chip berwarna, deskripsi, tingkat pemasangan: pengelola/supervisor, ubah, urutan); pengelola/supervisor: pasang/lepas tag yang diizinkan, alasan wajib, tidak pada diri sendiri | Warna tag dari palet token; kontras chip ≥4,5:1 (koreksi K4) |

## 4. Koreksi dari audit (wajib)
- **K1** Kapsul organisasi kerangka menggantikan subjudul organisasi per halaman.
- **K2** Satu aksi utama per layar: di M3D, "Tugaskan PIC Program" di kepala adalah aksi utama; "Tugaskan ulang" pada kartu memakai tombol sekunder, kecuali keadaan "perlu ditugaskan ulang" massal (banner + satu tombol utama, seperti artboard keadaan khusus).
- **K3** Tautan 24 px tinggi di beberapa artboard (tautan teks blok) diberi area ketuk ≥48 px atau dijadikan tautan sebaris.
- **K4** Warna tag dipilih dari palet terbatas (biru, kuning, hitam, merah, garis) yang sudah lolos kontras; jangan input warna bebas.
- **K5** Dampak dan batas kewenangan di M3B adalah teks dari server, bukan disusun klien (izin tidak boleh tersirat dari UI).
- **K6** Hero "24 mitra aktif" hanya bila API mengirim jumlahnya; bila tidak, hilangkan kartu.

## 5. Kebutuhan API per layar (ringkas)
M2A/M2B/M2E: daftar mitra + jumlah aktif, detail + riwayat, kontak (rute terpisah), jenis mitra. M2C/M2D: field event aditif, katalog cerita. M3A–M3F: daftar penugasan per event/program/kelompok dengan status, cari kandidat penerima (hanya yang memenuhi syarat), pratinjau dampak + batas akhir maksimum, divisi, tag + pemasangan. Semua lewat `msa-authz`; rinci di brief worker backend 2A/2C.

## 6. Kriteria selesai UI
`npm.cmd run check`, `npm.cmd test`, tes browser baru per halaman (keadaan wajib, varian izin kontak, dialog tugaskan, tag), tangkapan 360/390/768/1365 tanpa overflow, target ≥48 px, teks ≥12 px, kontras AA, tes portal lama tetap lulus dengan flag mati.

# Brief mockup M1 — Pemilih organisasi + inspektor "Akses efektif"

Dari: Claude (orkestrator) · Untuk: sesi mockup Artifact (dibawa pengguna) · Tanggal: 15 November 2026 · Dipakai oleh paket 1D/1E
Acuan: ADR-001 §2.2, §2.3, §2.6, §12.8; token dan komponen Pil (`msa-shell.css`, `msa-visual.css`, `docs/ui-overhaul/BRIEF.md`). Mockup tidak mengubah kode; hasilnya varian layar untuk dipilih pengguna.

## Aturan umum
- Bahasa Indonesia, data fiktif saja (organisasi "Yayasan Contoh", "ABC Contoh"; nama orang fiktif). Tidak ada data anak.
- Lebar wajib: **360 px** dan **1365 px** (boleh tambahan 768).
- Target sentuh ≥48 px, kontras AA, cincin fokus terlihat, status selalu ikon + teks (bukan warna saja), label kolom selalu terlihat, satu aksi utama per layar.
- Tampilan tidak boleh menyiratkan izin yang tidak ada: hanya yang dikirim server yang ditampilkan.
- 2–3 varian per layar bila arah belum jelas.

## Layar A — Pemilih organisasi di kerangka portal (paket 1E)
**Siapa:** semua pengguna portal yang masuk. **Data yang tersedia:** daftar organisasi yang boleh diakses (id, nama, status), modul aktif per organisasi dengan label (mis. "Beranda pelayanan & kalender", "Organisasi, program & keanggotaan", "Dasbor kehadiran"), penugasan aktif dengan label tugas (mis. "PIC Pelayanan Natal GBI Contoh, sampai 22 Des"). **Tidak tersedia untuk non-Superadmin:** ID peran, nama peran teknis, daftar izin (ADR §2.6).
- Posisi pemilih di kerangka (header desktop / lembar bawah atau menu di 360 px) dan cara terlihatnya organisasi aktif di setiap halaman.
- Keadaan: satu organisasi (pemilih tidak perlu tampil, cukup label), banyak organisasi, memuat, galat jaringan, sesi berakhir, organisasi dicabut saat sedang dipakai ("Akses ke Yayasan Contoh berakhir. Pilih organisasi lain.").
- Superadmin: dapat melihat semua organisasi; tandai jelas bahwa ia melihat sebagai Superadmin.

## Layar B — Inspektor "Akses efektif" (paket 1D, khusus Superadmin, baca saja)
**Siapa:** hanya pemegang `system:access:inspect` (Superadmin). **Data yang tersedia dari API rencana:** pencarian akun (username, nama tampilan, kategori: staf/supervisor/pemimpin/volunteer), lalu per organisasi: daftar izin dengan keputusan **Diizinkan / Ditolak**, dan untuk tiap keputusan alasannya:
- Sumber yang memberi: "Pemberian: Pengelola · organisasi Yayasan Contoh", "Penugasan: PIC Pelayanan Natal · berakhir 22 Des", "Sumber lama: keanggotaan Stage 8".
- Alasan penolakan: tidak ada sumber, dibatasi (pembatasan aktif), kategori akun tidak boleh membaca data privat anak, sumber kedaluwarsa, revisi akun berubah (perlu diberikan ulang), pemberi delegasi kehilangan hak ("perlu ditugaskan ulang"), izin belum tersedia (planned).
- Tampilan: pilih akun → pilih organisasi → kelompok izin per kategori (Sistem, Organisasi, Pelayanan, Penugasan, Kehadiran & data anak, Perangkat). Baris izin: nama izin dalam bahasa manusia + kode teknis kecil, keputusan (ikon + teks), alasan singkat yang dapat dibuka.
- Keadaan: belum memilih akun, akun tanpa akses sama sekali, akun Superadmin (semua diizinkan, jelaskan "Superadmin absolut; pembatasan tidak berlaku"), memuat, galat, pengguna bukan Superadmin membuka halaman (ditolak, tanpa membocorkan data).
- Tidak ada tombol ubah di layar ini (Role Editor penuh baru Fase 5). Boleh satu tautan sekunder "Lihat riwayat perubahan" sebagai placeholder nonaktif berlabel "Belum tersedia".

## Yang dikembalikan sesi mockup
Tautan Artifact per varian + catatan singkat pilihan desain. Orkestrator meninjau terhadap aturan di atas, lalu menulis spesifikasi UI untuk worker 1D/1E. Catat tautan terpilih di bawah ini.

## Varian terpilih
_(belum)_

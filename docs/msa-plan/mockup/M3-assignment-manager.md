# Brief mockup M3 — Assignment Manager supervisor

Dari: Claude (orkestrator) · Tanggal: 16 November 2026 · Paket 2C · Acuan: `docs/msa-plan/SPEC-fase2.md` §3 2C, BRIEF §3E, ADR-001 §12.2

## Aturan umum
Sama dengan brief M2 (bahasa, data fiktif, 360/1365 px, gaya Pil, aksesibilitas, varian, keadaan wajib). Tambahan: **tidak ada nama peran teknis atau daftar izin** di layar ini; semua aksi berlabel tugas.

## Layar A — Penugasan per pelayanan
Pilih pelayanan → tiga bagian: PIC pelayanan (satu), Divisi (mis. Panggung boneka, Konsumsi, Dokumentasi; tiap divisi berisi orang), Tim. Aksi: "Tugaskan PIC Pelayanan", "Tambah ke tim", "Pindahkan", "Akhiri penugasan". Status tiap penugasan: Aktif, Berakhir, Dicabut, Perlu ditugaskan ulang (ikon + teks). Jumlah tim terhitung.

## Layar B — Dialog tugaskan
Cari relawan (nama/username; hanya akun aktif terverifikasi di organisasi), periode (mulai otomatis; batas akhir dijelaskan, mis. "Paling lambat 22 Des karena batas kewenangan Anda"), alasan wajib, ringkasan dampak dalam bahasa manusia ("Rafael bisa membaca dan mengubah pelayanan Natal GBI Contoh sampai 22 Des").

## Layar C — Mentor kelompok
Kelompok dalam kewenangan supervisor, Mentor tetap saat ini + tanggal efektif; aksi "Ganti Mentor mulai tanggal…" (bertanggal efektif, riwayat tetap terlihat) dan "Pengganti untuk satu sesi".

## Layar D — Penugasan program
PIC program per program dengan periode.

## Keadaan khusus
Supervisor tanpa kewenangan di organisasi ini (ditolak, tanpa data); penerima tidak memenuhi syarat (pesan jelas); pemberi kehilangan hak (banner "3 penugasan perlu ditugaskan ulang").

## Yang dikembalikan / Varian terpilih
Seperti M2. _(belum)_

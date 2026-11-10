# P7 · Audit akhir lintas layar dan pensiun prototipe

Dua langkah. Prasyarat: P4 selesai (P7a dapat diulang setelah P5 dan P6).

## P7a · Tinjauan independen (Codex 6.1 Sol Medium, read)
Baca dulu: `AGENTS.md`, `docs/ui-overhaul/BRIEF.md`, template tinjauan di `docs/reviews/`, diff sejak commit `9b1468a`.

**Tujuan:** menemukan regresi kontrak dan pelanggaran batas lingkup yang lolos dari tinjauan visual orkestrator.

**Selesai bila laporan memuat temuan ber-severity dengan bukti `berkas:baris` untuk:**
1. Hook (`id`, `name`, `data-*`, ARIA, rute hash) yang hilang atau berpindah tanpa dicatat.
2. Perubahan di JS campuran yang melampaui render (fetch, penjaga sesi, validasi, urutan kejadian).
3. Assertion tes yang dilemahkan, timeout yang dinaikkan, atau teks tes yang diubah tanpa catatan lama → baru.
4. UI yang menyiratkan izin/data yang tidak didukung API; informasi privat siswa di tempat baru.
5. Cakupan tes yang hilang untuk alur baru.
**Batas:** tidak menyunting implementasi. Orkestrator menjawab tiap temuan (diterima / ditolak + alasan / ditunda).

## P7b · Perbaikan temuan dan audit aksesibilitas (Claude Sonnet 5.5, effort medium, write)
Baca dulu: `docs/ui-overhaul/prompts/00-aturan-worker.md`, temuan P7a yang diterima, daftar layar dari orkestrator.

**Tujuan:** semua layar operasional lulus satu daftar periksa yang sama.

**Selesai bila, untuk setiap layar di 360/390/768/1365:** tanpa overflow horizontal; target ≥48; urutan fokus logis dan cincin fokus terlihat di latar putih, merah, dan hitam; label isian selalu terlihat; status tidak hanya warna; kontras AA untuk pasangan baru (hitung dan tulis rasionya); `prefers-reduced-motion`; konten tidak tertutup nav, bilah aksi, atau keyboard; data terburuk tidak memecah tata letak. Tidak ada sisa krem, garis kiri tebal, atau tombol sekunder bergaris merah.
**Lingkup boleh:** CSS dan markup tampilan saja. **Verifikasi:** seluruh suite BRIEF bagian 7.

## Di luar worker (orkestrator dan pengguna)
- Pengguna: uji perangkat fisik Android + iPhone, TalkBack/VoiceOver, Safari.
- Keputusan pengguna lalu integrator: pensiun `ui-absen.html`, `ui-review.html`, `ui/absen*`, `ui/review*`; nasib `index.html` + `ui/pil*` setelah semua layar punya padanan operasional.
- Integrator: perbarui `PROJECT_STATUS.md` secara aditif.

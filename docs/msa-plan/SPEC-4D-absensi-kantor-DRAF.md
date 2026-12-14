# Fase 4D — Absensi kantor staf (A1–A8 disetujui; 4D-1 API diimplementasikan, flag mati)

**Pembaruan 14 Desember 2026:** Ofler menyetujui A1–A8 apa adanya (K30 → K35). 4D-1 API diimplementasikan di balik flag `ABC_MSA_OFFICE_ATTENDANCE` (mati); lihat [status 4D-1](../status/2026-12-14-claude-k19-k30.md). Nama berkas tetap agar tautan lama tidak putus.

Disusun orkestrator Claude pada 14 Desember 2026. Acuan [brief §6 Staff Office Attendance](BRIEF.md) dan [riset H1](../status/2026-11-14-claude-h1-riset-kelayakan.md). Menyangkut data lokasi pribadi staf (UU PDP); nilai A1–A8 di bawah adalah nilai yang disetujui.

## Prinsip

1. Lokasi diambil **sekali per check-in/check-out** atas tindakan staf; tidak ada pelacakan terus-menerus atau di latar belakang.
2. Waktu absensi = **waktu server**; jam perangkat diabaikan.
3. Server menghitung jarak ke titik kantor; klien hanya mengirim koordinat dan akurasi dari Geolocation API.
4. Browser/PWA **tidak dapat mencegah lokasi palsu**. Sistem menandai risiko, bukan mengklaim bukti. Keputusan akhir ada pada supervisor (review dan koreksi teraudit).
5. Koordinat mentah disimpan sesingkat mungkin; yang disimpan permanen adalah hasilnya (di dalam/di luar radius, jarak dibulatkan, akurasi).

## Keputusan (disetujui Ofler, 14 Desember 2026)

| # | Pertanyaan | Usulan | Alasan |
| --- | --- | --- | --- |
| A1 | Titik kantor | Dikonfigurasi Admin per organisasi (nama, lat/long, radius); bukan nilai di kode | Brief: lokasi tidak di-hardcode |
| A2 | Radius | *Usulan* 150 m, akurasi GPS maksimum 100 m | Akurasi GPS ponsel di dalam gedung sering 20–100 m; radius terlalu kecil memicu banyak penolakan palsu |
| A3 | Di luar radius / akurasi buruk | Absensi tetap tercatat dengan status "Perlu ditinjau", bukan ditolak | Staf tidak terhalang bekerja; supervisor memutuskan |
| A4 | Retensi koordinat mentah | *Usulan* 30 hari, lalu dihapus otomatis; hasil (status, jarak dibulatkan 10 m) disimpan selama catatan absensi | Minimalisasi data UU PDP; cukup untuk sengketa bulanan |
| A5 | Pengecualian keamanan | Superadmin memberi pengecualian per staf (mis. kerja lapangan) dengan alasan, cakupan, tanggal kedaluwarsa dan jejak audit | Brief §6 |
| A6 | Koreksi dan izin/cuti | Staf mengajukan koreksi/izin; supervisor menyetujui; versi lama dipertahankan | Sama dengan aturan koreksi Absensi Siswa (tidak menimpa riwayat) |
| A7 | Pemberitahuan privasi | Teks persetujuan singkat sebelum izin lokasi pertama, dapat dibaca ulang | Dasar pemrosesan yang jelas |
| A8 | QR berotasi | Tidak di pilot pertama; dipertimbangkan bila penyalahgunaan terlihat | Menambah perangkat di kantor; manfaat belum terbukti |

## Rencana paket (setelah disetujui)

- **4D-1 API:** konfigurasi titik kantor, check-in/out idempoten dengan waktu server, perhitungan jarak (haversine) di server, status Hadir/Perlu ditinjau, riwayat per staf, review supervisor, pengecualian berjangka, penghapusan koordinat setelah masa retensi.
- **4D-2 UI:** tombol check-in/out dengan penjelasan izin lokasi; layar riwayat staf; antrean tinjauan supervisor; laporan bulanan.
- **Tes:** waktu klien diabaikan; koordinat di luar radius → Perlu ditinjau; akurasi buruk; replay; pengecualian kedaluwarsa; retensi; isolasi organisasi; supervisor tidak dapat menyetujui absensinya sendiri.

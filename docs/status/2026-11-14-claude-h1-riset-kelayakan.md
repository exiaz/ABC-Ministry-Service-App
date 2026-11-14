# H1 riset kelayakan integrasi dan biaya (Claude, orkestrator; worker Codex)

Agen: Claude (orkestrator) · Worker: Codex, mode baca-saja (`codex-mwgbmcaj`, 147 dtk) · Branch: development · Baseline: e939077 · Tanggal: 2026-11-14
Status: **riset selesai; tidak ada berkas kode yang diubah.** Angka biaya berasal dari sumber web yang dikutip worker dan **belum diverifikasi ulang oleh orkestrator**; cek ulang sebelum keputusan anggaran. Transkrip: `.git/msa-coord/reports/codex-mwgbmcaj.log`.

## Temuan

| Topik | Opsi dan biaya (kutipan worker) | Rekomendasi | Fase |
|---|---|---|---|
| WhatsApp | Click-to-chat `wa.me`: gratis, tanpa bukti terkirim. Cloud API resmi: tarif per pesan (bukan per percakapan), kira-kira Rp586 marketing dan Rp357 utility/authentication sebelum pajak; 1.000 pesan layanan gratis per nomor per bulan. Template disetujui untuk pesan di luar jendela 24 jam; opt-in/opt-out wajib; webhook status tersedia. Nomor WhatsApp Business app yang ada dapat dipakai bersama API lewat "coexistence" bersyarat | Mulai `wa.me` + pencatatan status manual (2E). Cloud API baru setelah volume dan anggaran jelas (Fase 5). Tolak otomasi tidak resmi (risiko blokir) | 2E → 5 |
| Email | Gmail API/SMTP Workspace: sekitar 2.000 pesan/hari; OAuth API butuh verifikasi aplikasi. Google Workspace for Nonprofits US$0 bila lolos. Layanan transaksional (mis. Resend) gratis 3.000/bulan, 100/hari | `mailto:` manual dulu; bila otomatis, satu pengirim transaksional kecil | 2E → 5 |
| Absensi kantor | Geolocation API gratis, butuh HTTPS dan izin, akurasi bervariasi. Lokasi palsu tetap mungkin di Android/iOS; QR bisa dibagikan; Wi-Fi/foto bukan jaminan | Geofence dihitung di server + waktu server + QR berotasi + koreksi supervisor dan pengecualian teraudit. Tanpa pelacakan terus-menerus. UU PDP: dasar pemrosesan, akses terbatas, retensi | 4 |
| Firebase | Perkiraan asumtif US$0–10/bulan untuk skala ini: Firestore/Auth/Hosting kemungkinan dalam kuota gratis; Storage (foto, nota) butuh paket Blaze; Cloud Run berbasis pemakaian. Budget alert hanya peringatan, bukan batas | Kompres foto, paginasi, batasi ukuran unggah dan instance; budget alert sejak hari pertama | Production Readiness |

Urutan yang disarankan worker: manual → pilot absensi → API.

## Keputusan yang perlu diambil pengguna (sebelum Fase 4/5)
Nomor WhatsApp yang dipakai, alamat pengirim email, radius geofence kantor, masa retensi data lokasi, anggaran bulanan maksimal.

## Kontrak yang berubah
Tidak ada.

## Kebutuhan integrasi
Tidak ada. Temuan dirujuk dari grand plan (2E, Fase 4, Fase 5, Production Readiness).

## Serah terima
Worker selesai dan melepas klaim (`released: true`). Tidak ada commit, push atau pesan keluar.

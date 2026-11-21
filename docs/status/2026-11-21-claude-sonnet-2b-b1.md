# 2B B1 — Event diperluas, backend (Claude Sonnet)

Agen: Claude Sonnet 5.5 (write worker) · Branch: development · Tanggal: 2026-11-21 · Status: SELESAI, belum di-commit.

## Ringkasan
Field 2B ditambahkan ke `eventInput`/`save` di `backend/msa-events.mjs`; proyeksi dipisah (kalender vs editor). `msa-calendar.mjs` tidak diubah (publish memakai daftar key tetap lama; tidak perlu). Tes ditambah di `tests/msa-events.test.mjs`.

## Tes yang dijalankan
- `node --test tests/msa-events.test.mjs tests/msa-partners.test.mjs tests/msa-calendar.test.mjs tests/msa-calendar-export.test.mjs tests/msa-authz-store.test.mjs`: 42 pass, 0 fail.
- `npm.cmd run check`: lulus (280 file).
- `npm.cmd test`: 423 pass, 0 fail, 0 skipped.
- Tidak dijalankan: tes emulator dan browser. Tes `save` baru memakai stub in-memory (core authority di-stub, jalur grant legacy), bukan emulator Firestore.

## Kontrak yang berubah
Request `save` (field opsional; hanya key yang dikirim yang diproses, key absen = nilai lama tidak berubah; `null`/`""` = kosongkan):
- `partnerId` (id|null), `partnerContactId` (id|null), `theme` (≤120), `activityType` (≤80), `notes` (≤1000), `evaluation` (≤2000), `followUp` (≤1000), `timeNotes` (≤200); teks multi-baris diizinkan untuk notes/evaluation/followUp/timeNotes.
- `targetChildren`, `targetAdults`, `childrenServed`, `adultsServed`: integer 0..100000 atau `null`/`""` (kosong tetap `null`, bukan 0). String angka ditolak.
- `documentationUrl`: `https://` atau `http://`, ≤500 karakter, tanpa spasi/kontrol, tanpa user:password; `null`/`""` = kosong.
- `storyIds`: array id, maks 20, di-dedupe berurutan. Id baru (tidak ada di event lama) harus ada di `msaStories`, organisasi sama, `status==='active'`; id lama yang diarsipkan boleh tetap. Cek ini membaca dokumen `msaStories` langsung (tanpa impor kode B2).
- `teamSize`, `partnerSnapshot`: ditolak 400 bila dikirim klien (key tidak dikenal).
- Error baru: 400 "Mitra tidak ditemukan di organisasi ini." / "Kontak mitra tidak sesuai dengan mitra pelayanan." / "Pilih mitra sebelum memilih kontak mitra." / "Cerita tidak ditemukan atau sudah diarsipkan."; 409 "Mitra sudah diarsipkan. Pilih mitra yang aktif."
- Mitra: saat `partnerId` diset/berubah, mitra dibaca di transaksi (`msaPartners`, organisasi sama, harus `active`) dan `partnerSnapshot:{name}` ditulis. Tidak berubah = snapshot lama dipertahankan (rename mitra tidak mengubah event lama; mitra lama yang diarsipkan tetap boleh tersimpan). `partnerId:null` menghapus `partnerSnapshot` dan `partnerContactId`. Ganti mitra tanpa mengirim `partnerContactId` mengosongkan kontak. Kontak harus `msaPartnerContacts` aktif milik mitra itu (organisasi sama); hanya id disimpan, tidak ada data kontak disalin.
- Event lama tanpa field 2B tetap bisa dimuat dan disimpan. Event baru tanpa field 2B tidak mendapat key 2B (penjadwalan seri `msa-scheduling.mjs` tidak berubah).
- Respons: proyeksi editor (`events:edit` pada event itu lewat `access`, termasuk PIC program lewat `viaProgramPic`) = proyeksi lama + `partnerId`, `partnerContactId`, `partnerSnapshot` (`{name}`|null), `theme`, `storyIds` (`[]` bila kosong), `activityType`, `targetChildren`, `targetAdults`, `childrenServed`, `adultsServed`, `notes`, `evaluation`, `followUp`, `documentationUrl`, `timeNotes` (semua `null` bila kosong), dan `teamSize` (hanya `list`/`detail`). Pembaca tanpa `events:edit` mendapat proyeksi lama persis. Riwayat `detail` mengikuti proyeksi yang sama (tanpa `teamSize`). Kalender (`msa-calendar.mjs` agenda/detail), ICS export dan `authority.view` tidak berubah dan tidak membawa field 2B.
- `teamSize`: jumlah uid berbeda dari `msaAssignments` aktif (`type` berawalan `event-`, `resource.type==='event'`, `validFrom<=now<validUntil`, `status==='active'`) untuk event itu; `null` bila tidak ada. Hanya hitungan, tanpa nama.
- Audit: `previous`/`next` penuh, tidak berubah.

## Kebutuhan integrasi (untuk B3 UI)
- Kirim field 2B di body `save` yang sama (dengan `requestId`, `expectedRevision`, `reason`, `confirmed`). Kirim `partnerId:null` untuk "Tanpa mitra". Kirim `partnerContactId` hanya setelah memilih mitra (daftar kontak lewat rute kontak mitra yang sudah ada, bergantung `partner-contact:read`).
- Tampilkan `teamSize===null` sebagai "Belum ada tim ditugaskan"; `childrenServed`/`adultsServed` `null` sebagai kosong, bukan 0. Jangan kirim `teamSize`/`partnerSnapshot`.
- Pilihan cerita hanya dari katalog aktif (B2); chip cerita lama yang diarsipkan boleh tampil dan tetap terkirim.
- Pembaca read-only tidak menerima field 2B; UI harus menyembunyikan bagian itu bila `partnerId` tidak ada di respons (`'partnerId' in event`).

## Batas yang diketahui
- PIC program yang juga pembaca organisasi (`events:read` level organisasi tanpa `events:edit` organisasi) mendapat proyeksi lama pada `list` bila izin edit-nya hanya lewat penugasan program; `detail` benar per event.
- Menyimpan mitra/kontak tidak mensyaratkan `partners:read` / `partner-contact:read` pada pengguna event (nama mitra bukan data privat; kontak hanya id).
- `teamSize` menghitung penugasan aktif per waktu dan status, tanpa evaluasi ulang hak pemberi (berbeda dari label "Aktif" di `msa-assignments.mjs`).
- Kueri `msaAssignments` per organisasi memakai batas `bounded` (200) seperti modul penugasan.

## Serah terima
- File berubah: `backend/msa-events.mjs`, `tests/msa-events.test.mjs`, laporan ini. Tidak di-stage/commit. `.agents/hooks/collab-guard.mjs` dan `.claude/settings.json` tidak disentuh.
- Berikutnya: B3 UI setelah B2 (katalog cerita) selesai; integrator perlu tinjau.

**Summary:** feat(events): add 2B optional event fields with partner snapshot and editor projection
**Description:** Adds optional partner, theme, story, target, served-count, notes and documentation fields to the service event save path with strict validation, partner snapshot on change, computed teamSize and a separate editor-only projection. Calendar and ICS output are unchanged.

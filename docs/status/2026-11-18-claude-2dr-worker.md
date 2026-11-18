# 2DR: API direktori relawan (backend + emulator)

Agen: Claude (worker Sonnet 5.5) · Branch: development · Basis: development @ 872f5b0 · Tanggal: 2026-11-18
Status: IMPLEMENTED (tes terarah lulus; regresi lihat bagian Verifikasi) · Produksi: NO-GO

## Ringkasan
API berizin untuk direktori relawan dengan **satu profil bersama per akun** (`msaVolunteers/{uid}` + `organizationIds[]`, sesuai SPEC §2) dan kontak di dokumen/izin terpisah (`msaVolunteerContacts/{uid}`). Relawan dapat didaftarkan di beberapa organisasi (mis. ABC dan yayasan) dengan profil dan kontak yang sama. Hanya aktif dengan `ABC_MSA_AUTHZ=1`, `ABC_MSA_AUTHZ_M3=1` dan namespace `test-*`.

Catatan keputusan: brief awal memilih profil per organisasi; pengguna meralatnya (profil dan lainnya tetap sama, relawan dapat diassign di ABC maupun yayasan), sehingga model dikembalikan ke SPEC §2.

## Perubahan
- `backend/msa-authz.mjs`: `volunteers:read`, `volunteer-contact:read`, `volunteers:write` dari planned ke active (cakupan organisasi); ditambahkan ke peran sistem `org-manager`, `supervisor`, `staff`. `invitations:send` tetap planned. Aturan kategori `volunteer-contact:read` tidak diubah.
- `backend/msa-volunteers.mjs` (baru): `list`, `detail`, `candidates`, `save`, `contact`, `saveContact` (struktur seperti mitra: batas 200/409, otorisasi diperiksa ulang sebelum menulis, tanda terima idempoten, audit; audit kontak hanya fakta). Penanda persetujuan (`recordedAt`/`recordedBy`) diisi server hanya saat `consent.contact` atau `note` berubah; klien yang mengirimnya ditolak (400). Kandidat memakai syarat penerima penugasan (akun aktif, identitas terverifikasi, penyedia aktif, sumber aktif di organisasi).
- `backend/msa-route.mjs`: `volunteersRoute` dipanggil dari `partnersRoute`. `backend/msa-auth.mjs`: pemasangan `api.volunteers` (impor malas) di blok AUTHZ+M3.
- Tes: `tests/msa-volunteers.test.mjs` (4 unit), `tests/emulator/msa-volunteers.test.mjs` (2 HTTP), `tests/stage3.mjs` opsi `--volunteers` (di samping `--program-pic`).

## Kontrak yang berubah
- Rute baru di `/api/stage9a/organizations/:org/volunteers`: GET daftar (`q,status,interest,channel`), GET `/candidates?q=`, GET/POST `/:uid`, GET/POST `/:uid/contact`.
- Respons: `list` -> `{activeCount,volunteers[{id,uid,displayName,status,interests,skills,preferredChannel,contactAllowed,revision,updatedAt}]}`; `detail` -> `{volunteer{...,consent{contact,note,recordedAt,recordedByReference},createdAt},assignments[],invitations:[]}` (`recordedByReference` = 16 hex dari hash uid, bukan uid mentah); `candidates` -> `{accounts[{uid,displayName}]}`; `contact` -> `{contact{uid,whatsapp,email,revision}}`.
- Izin katalog: tiga izin relawan kini aktif. Tes lama tidak berubah (tidak ada asersi katalog yang pecah).
- Koleksi baru: `msaVolunteers/{uid}` (dengan `organizationIds[]`), `msaVolunteerContacts/{uid}`, `msaVolunteerAudit`, `msaVolunteerReceipts`. `candidates` mengembalikan `{uid,displayName,hasProfile}`; `save` menerima `listedHere` (default true).

## Kebutuhan integrasi
- `server.mjs`, `sw.js`, `package.json`: tidak. Modul portal `/msa-volunteers.html` dan UI: paket terpisah.
- Baris `PROJECT_STATUS.md` yang disarankan: "2DR: API direktori relawan per organisasi dengan kontak terpisah (flag AUTHZ+M3, uji); UI, undangan/RSVP (2E) dan preferensi mandiri belum."

## Verifikasi aktual
- `node --test tests/msa-volunteers.test.mjs`: 5/5 (model profil bersama). `node --test` untuk authz, authz-store, access, partners, assignments: 78/78.
- `node tests/stage3.mjs --volunteers` (model profil bersama): sintaks/import, unit Stage 1–6 (419/419), emulator 2/2 lulus.
- Regresi emulator `--partners`, `--assignments`, `--program-pic`, `--authz`, `--stage9a`, `--stage8`: semua PASS (dijalankan sebelum perubahan ke profil bersama; perubahan hanya di `msa-volunteers.mjs` yang dipakai rute relawan).
- Belum diuji: Chrome/UI, `npm.cmd test` penuh.

## Risiko dan pertanyaan terbuka
- Profil dan kontak dibagi antarorganisasi: staf organisasi mana pun yang mendaftarkan relawan dapat mengubah profil dan kontak yang sama (terlihat di semua organisasinya). Daftar/detail tidak menampilkan organisasi lain.
- "Mendaftarkan" (join): `save` dengan `expectedRevision:0` pada profil yang sudah ada tetapi belum terdaftar di organisasi ini hanya menambah organisasi (respons `joined:true`), tanpa menimpa minat/keahlian/persetujuan. `listedHere:false` melepas organisasi ini saja (profil tetap). `status` bersifat global, bukan per organisasi.
- `candidates` memindai `msaAccounts` (maks 200, lalu 409) seperti kandidat penugasan; perlu indeks/pencarian bila pilot melebihi itu.
- Hanya profil dengan akun yang punya sumber aktif; akun legacy-only tanpa dokumen `msaAccounts` memakai uid sebagai nama.
- Kategori akun `volunteer` dengan peran pengelola boleh mengelola profil, tetapi ditolak untuk kontak (aturan evaluator).

## Serah terima
- Penulis: worker 2DR; giliran kembali ke orkestrator untuk integrasi.
- Baseline: 872f5b0; path: berkas di Perubahan + laporan ini.
- Perubahan lokal milik tugas lain dipertahankan (`.agents/hooks/*`, `AGENTS.md`, `msa-sheet-templates`, `msa-shell.css`, `xlsx.js`, dll.), tidak disentuh.
- Pekerjaan tersisa: UI direktori, 2E Undangan + RSVP, preferensi mandiri relawan.

## Untuk peninjau
- Fokus: kontak tidak bocor ke daftar/detail/kandidat/audit; isolasi organisasi; penanda persetujuan hanya dari server; syarat kandidat.
- Diff: `git diff 872f5b0 -- backend tests/stage3.mjs`; berkas baru `backend/msa-volunteers.mjs`, `tests/msa-volunteers.test.mjs`, `tests/emulator/msa-volunteers.test.mjs`.

## Usulan commit
Summary: feat(volunteers): API direktori relawan per organisasi dengan kontak terpisah (2DR)
Description: izin volunteers:read/write dan volunteer-contact:read aktif untuk pengelola, supervisor dan staf; profil per organisasi-akun, kandidat, persetujuan dicatat server, kontak terpisah dan audit tanpa nilai; rute, pemasangan, tes unit dan emulator --volunteers.

# 2B B3 — UI event diperluas dan katalog cerita

Agent: Claude (Sonnet 5.5, delegated write worker) · Branch: development · Base: development @ dcf273b · Date: 2026-11-21
Status: IMPLEMENTED (needs integration wiring, see below) · Production: NO-GO

## Summary
Formulir dan detail pelayanan (`msa-events.js/html`) menampilkan field 2B hanya untuk editor; halaman baru `msa-stories.html/js` mengelola katalog cerita. Halaman cerita belum dapat dibuka di server nyata sampai tiga baris wiring di luar scope ditambahkan (lihat "Kebutuhan integrasi").

## Changes
- `msa-events.html`: bagian `#draft-ext` (Mitra, Kontak mitra, Tema, Cerita panggung boneka, Jenis kegiatan, Target anak/dewasa, ukuran tim baca-saja, `<details id="draft-after">` "Setelah pelayanan") dan satu blok `<style>` kecil (`ext-*`); `msa-shell.css` tidak diubah.
- `msa-events.js`: `setupExt`/`extPayload`/`extDetail`/`soft`, handler chip cerita dan mitra. Payload hanya memuat key yang berubah (edit) atau terisi (buat); angka kosong dikirim `null`; `teamSize`/`partnerSnapshot` tidak pernah dikirim. Bagian 2B tampil hanya bila `'partnerId' in event` (edit) atau, untuk pelayanan baru tanpa penjadwalan seri, bila organisasi punya `events:edit`. Pembuatan seri (`schedulingAvailable`) tidak membawa field 2B (kontrak seri tidak berubah).
  - Mitra: daftar `partners?status=active`; gagal/403 → pilihan disembunyikan, nama mitra tampil teks baca-saja, key mitra tidak dikirim. Mitra lama yang diarsipkan tetap terpilih dengan label "(diarsipkan)". Kontak hanya muncul bila daftar kontak termuat (403 → disembunyikan, `partnerContactId` tidak dikirim).
  - Cerita: satu `GET …/stories` (aktif + arsip). Pilihan tambah hanya yang aktif; chip arsip lama tampil "(diarsipkan)", bisa dihapus, tidak bisa ditambah; maksimal 20. Katalog gagal dimuat → bagian cerita disembunyikan dan `storyIds` tidak dikirim.
  - Pemuatan tambahan memakai `soft()` (tanpa `clear()`), jadi 403 izin mitra/cerita tidak mengeluarkan pengguna dari halaman.
  - Detail: bagian "Informasi tambahan" baca-saja (tim "Belum ada tim ditugaskan" / "Tim: N orang dari penugasan"; peserta aktual kosong tampil "—", bukan 0; tautan dokumentasi hanya http/https dengan `rel="noopener noreferrer"`).
- `msa-stories.html` / `msa-stories.js` (baru): daftar aktif + arsip dengan filter status (ikon + teks), tambah, ubah, arsipkan, aktifkan kembali (full replace, semua field dikirim), alasan wajib, `requestId` tetap per lembar terbuka (aman diulang), teks galat dari server. Memakai gaya `ptn-*` dari `ui/msa-partners.css` lewat `body.msa-partners`.
- `tests/msa-stories-browser.mjs` (baru, smoke manual, tidak ikut `npm test`): server statis port acak + API stub data fiktif.

## Kontrak yang berubah
none. Semua `id`/`name`/`data-*`/ARIA dan teks lama pada `msa-events.*` tidak diubah; hanya ditambah (`draft-ext`, `draft-partner`, `draft-partner-note`, `draft-contact(-wrap)`, `draft-theme`, `draft-stories(-wrap/-label)`, `draft-story-add`, `draft-story-note`, `draft-activity`, `draft-target-children/-adults`, `draft-team`, `draft-after`, `draft-children-served`, `draft-adults-served`, `draft-evaluation`, `draft-followup`, `draft-notes`, `draft-timenotes`, `draft-docurl`, `data-story-remove`). Halaman baru: `/msa-stories.html`.

## Kebutuhan integrasi (for the integrator)
Di luar scope saya, belum dikerjakan; tanpa ini `/msa-stories.html` 404 di server nyata dan tidak ada menu:
1. `admin-server.mjs:26`: tambahkan `'msa-stories.html','msa-stories.js'` ke array allowlist (di samping `'msa-partners.html','msa-partners.js'`). `ui/msa-partners.css` sudah ada di daftar.
2. `backend/msa-access.mjs:130` (daftar modul): tambahkan `if(process.env.ABC_MSA_AUTHZ_M3==='1'&&allowed.includes('stories:read'))modules.push({href:'/msa-stories.html',label:'Cerita'});` setelah baris Mitra. Tes `msa-access`/`msa-partners` yang menegaskan daftar modul perlu diperiksa bila peran mendapat `stories:read`.
3. `msa-session.js:95` (`navIcons`): tambahkan `'/msa-stories.html':'clipboard-check'` (ikon yang ada di sprite); `msa-session.js:248` (`groups`, "Ruang kerja"): tambahkan `'/msa-stories.html'` setelah `'/msa-partners.html'`.
- `sw.js` cache bump: no (`sw.js` tidak ada di repo). Modul baru di `server.mjs`: no.
- Usulan baris `PROJECT_STATUS.md`: "2B B3: UI field event diperluas + halaman katalog cerita; menunggu wiring allowlist/menu."

## Actual verification
- `npm.cmd run check`: lulus (284 file).
- `npm.cmd test`: 428/428 pass, 0 fail (dijalankan setelah perubahan `msa-events.*`/`msa-stories.*`).
- `node tests/msa-stories-browser.mjs` (Chrome headless, 360 px, API stub): OK. Memeriksa detail read-only (tim kosong, peserta kosong "—", cerita arsip berlabel), form (cerita arsip tidak ditawarkan, chip bisa dihapus/ditambah, mitra arsip berlabel, kontak muncul setelah pilih mitra), payload simpan persis (hanya key berubah; tanpa `childrenServed`/`teamSize`/`partnerSnapshot`), katalog (tambah: `expectedRevision:0`, `durationMinutes:null`, `language:'id'`; arsip: full replace), tanpa `pageerror`, tanpa overflow horizontal, target ketuk ≥48 px pada bagian 2B. Server statis dihentikan di akhir skrip.
- Tidak dijalankan: tes browser/emulator terhadap server nyata (halaman cerita belum di allowlist), varian 403 partners/contacts/stories di browser (logikanya ada, tidak diuji), lebar selain 360 px, pembaca layar, kontras warna diukur otomatis (memakai token/komponen yang ada). Nav shell disembunyikan di smoke agar klik tidak terhalang.

## Risks and open questions
- Pelayanan baru lewat jalur seri (`schedulingAvailable`) tidak bisa mengisi field 2B saat dibuat; harus disunting setelahnya. Disengaja agar kontrak seri tetap.
- Pelayanan baru (bukan seri) menampilkan bagian 2B bila organisasi punya `events:edit`; pembuat tanpa `events:edit` tidak melihatnya (ikut keputusan "hanya editor").
- Teks baris pertama form ("Lengkapi lima informasi utama…") tetap; bagian 2B opsional.
- `msa-stories.js` menyalin pola lembar dari `msa-partners.js` (kecil, tidak diekstrak agar diff minimal).

## Serah terima
- Task author: Claude worker B3; turn selesai, diserahkan ke orchestrator. Tidak di-stage/commit; `.agents/hooks/collab-guard.mjs` dan `.claude/settings.json` tidak disentuh.
- Baseline commit: dcf273b; scope: `msa-events.js`, `msa-events.html`, `msa-stories.html`, `msa-stories.js`, `tests/msa-stories-browser.mjs`, laporan ini.
- Sisa: tiga wiring integrasi di atas; browser test terhadap server nyata setelah wiring.

## For the reviewer
- Fokus: payload hanya key berubah (`extPayload`), penanganan 403 tanpa `clear()` (`soft`), pelabelan arsip, tidak ada klaim izin yang tidak didukung API.
- Diff: `git diff dcf273b -- msa-events.js msa-events.html`; baca juga file baru `msa-stories.html`, `msa-stories.js`, `tests/msa-stories-browser.mjs`.

**Summary:** feat(events): 2B event form sections and story catalogue page
**Description:** Adds editor-only 2B sections (partner, contact, theme, stories, activity, targets, post-service fields, read-only team size) to the event form and detail view, sending only changed keys, and a stories catalogue page (list, add, edit, archive, restore). Page registration in the admin allowlist and nav is left to the integrator.

## Orchestrator integration (Opus)
- Applied the three wiring items: allowlist in `admin-server.mjs`, module entry "Cerita" in `backend/msa-access.mjs` (M3 flag + `stories:read`), nav icon and "Ruang kerja" group entry in `msa-session.js`.
- After integration: `npm.cmd run check` pass (284 files), `npm.cmd test` 428/428, `node tests/msa-stories-browser.mjs` OK. Emulator and real-server browser tests not run.

# H1 — Inventaris sisa P10 (baca-saja)

- Tanggal: 19 November 2026
- Agen: Claude Haiku 5.5 (worker H1), effort low
- Workspace: `D:\Work\ABC Ministry Service App\abc-ministry-service-app`, branch `development`
- Lingkup tulis: hanya laporan ini. Tidak ada berkas aplikasi yang diubah, tidak ada commit, tidak ada push.
- Catatan: sesi Sonnet S1 sedang menulis `msa-core.*`, `msa-events.*`, `msa-shell.css`, `ui/msa-admin.css`. Temuan dari berkas itu dicatat apa adanya dan diberi tanda **[S1]**.

## Keadaan awal

`git branch --show-current` → `development`.
`git status --short` sebelum scan:

```
 M .agents/hooks/collab-guard.mjs
 M AGENTS.md
 M docs/ui-overhaul/prompts/00-aturan-worker.md
 M tests/collab-guard.test.mjs
?? docs/status/2026-11-19-claude-p10-rencana-penutupan.md
?? docs/ui-overhaul/prompts/P10-haiku.md
?? docs/ui-overhaul/prompts/P10-sonnet.md
```

Empat berkas `M` itu milik tugas lain dan tidak disentuh.

## Metode

- Pencarian memakai `rg -n` dengan pengecualian `docs/`, `tests/`, `node_modules/`, `.emulator-data/`, `mockup ui_ux/`, `.git/`, dan prototipe `ui/absen*`, `ui/review*`, `ui/pil*`.
- Pemilik: `backend/`, `*-server.mjs`, `local-*.mjs`, `server.mjs` → Codex. Markup dan CSS tampilan → Claude UI. `msa-*.js` yang mencampur UI dan logika → ditentukan pengguna per tugas.
- Bagian c dan e dicocokkan dari hasil `rg -o`; pencocokan `<label for>` dilakukan manual dari daftar.

## a. Rujukan ke admin lama

Pola: `halaman Admin`, `admin.html`, `username.html`, `secure-admin`, `styles.css`. Lingkup: `backend/`, `*.mjs`, `*.js`, `*.html`, `README.md`.

| berkas:baris | kutipan | pemilik |
|---|---|---|
| README.md:223 | `Halaman admin lama (\`/\`, \`/index.html\`, \`/username.html\`) sudah dipensiunkan` | Integrator (dokumen operasional) |
| README.md:235 | `Halaman admin lama (\`admin.html\`, port Admin 4177 …) sudah dipensiunkan` | Integrator (dokumen operasional) |
| README.md:488 | `UI login admin lama (\`admin.html\`) dipensiunkan` | Integrator (dokumen operasional) |
| local-demo.mjs:302 | `Menyiapkan halaman Admin dan Mentor…` (teks log) | Codex (`local-*.mjs`) |
| msa-accounts.js:13 | `// … seperti secure-admin.js` (komentar) | Ditentukan pengguna (`msa-*.js` campuran) |

Di luar lingkup a (CSS, dicatat saja): `ui/msa-tokens.css:3` dan `mentor-account.css:1` menyebut `styles.css` dalam komentar.

Tidak ada temuan di `backend/`. `tests/` dikecualikan sesuai aturan.

**Jumlah temuan a: 5** (tiga di README, satu log di Codex, satu komentar di `msa-*.js`).

## b. Warna hex di CSS aktif dan atribut `style=`

Lingkup CSS: `msa-*.css`, `ui/msa-*.css`, kecuali `ui/msa-tokens.css`, `mentor-account.css`, `msa-intake.css`.

| berkas:baris | kutipan | pemilik |
|---|---|---|
| ui/msa-components.css:6 | `box-shadow:0 0 0 2px #fff` (cincin fokus) | Claude UI |
| ui/msa-components.css:207 | `box-shadow:0 0 0 2px #fff` (`.ui-service-card:has(:focus-visible)`) | Claude UI |

Hasil nol:
- `msa-shell.css`, `msa-visual.css` **[S1]**, `ui/msa-admin.css` **[S1]**, `ui/msa-assignments.css`, `ui/msa-auth.css`, `ui/msa-partners.css`: tidak ada hex.
- `style=` pada `msa-*.html`: tidak ada.

Catatan untuk H2: `#fff` bernilai sama dengan `--surface-200:#ffffff` di `ui/msa-tokens.css:9`. Teksnya berbeda, jadi aturan "nilai persis sama" di H2 perlu keputusan orkestrator. Hex lain di `ui/` (`absen-kit.css`, `review-kit.css`, `pil-kit.css`, `pil.css`) berada di luar lingkup atau prototipe.

**Jumlah temuan b: 2** (keduanya `#fff` di `ui/msa-components.css`).

## c. Tombol dengan kelas `secondary` atau tanpa `ui-btn`

Pemisahan: **aksi** = tombol aksi yang seharusnya memakai `ui-btn`. **Komponen khusus** = chip, tab, atau daftar yang secara desain tidak memakai `ui-btn`; keputusan ada di orkestrator.

### c-1. Aksi tanpa `ui-btn` (22)

| berkas:baris | kutipan | pemilik |
|---|---|---|
| msa-core.html:3 | `<button>` (tanpa kelas) **[S1]** | Claude UI |
| msa-core.html:4 | `core-refresh` class `secondary` **[S1]** | Claude UI |
| msa-core.html:4 | `core-logout` class `secondary` **[S1]** | Claude UI |
| msa-core.html:6 | `<button type="submit">` (tanpa kelas) **[S1]** | Claude UI |
| msa-core.html:8 | `core-cancel` class `secondary` **[S1]** | Claude UI |
| msa-core.html:8 | `core-apply` (tanpa kelas) **[S1]** | Claude UI |
| msa-users.html:3 | `btn primary` | Claude UI |
| msa-users.html:4 | `btn` (`msa-logout`) | Claude UI |
| msa-users.html:5 | `btn` (`msa-audit`) dan `btn` | Claude UI |
| msa-users.html:6 | `btn` (`msa-cancel`) dan `btn danger` (`msa-apply`) | Claude UI |
| msa-dashboard.js:27 | `dash-retry` class `secondary` | Ditentukan pengguna (`msa-*.js`) |
| msa-accounts.js:11 | `<button class="btn" data-admin="verify">` | Ditentukan pengguna (`msa-*.js`) |
| msa-devices.js:15 | `<button class="btn" data-admin="verify">` | Ditentukan pengguna (`msa-*.js`) |
| msa-devices.js:20 | `createElement('button')` dengan `className='btn'` (Salin kode) | Ditentukan pengguna (`msa-*.js`) |
| msa-devices.js:32 | `btn` (`device-confirm-cancel`) dan `btn danger` (submit) | Ditentukan pengguna (`msa-*.js`) |
| msa-users.js:22 | `<button class="btn" data-user>` | Ditentukan pengguna (`msa-*.js`) |
| msa-users.js:27 | `<button class="btn" data-grant>` dan `btn primary` | Ditentukan pengguna (`msa-*.js`) |
| msa-registration-ui.js:31 | `<button data-account>` (tanpa kelas) | Ditentukan pengguna (`msa-*.js`) |

Catatan: kelas `btn` di `msa-users.html`, `msa-accounts.js`, `msa-devices.js`, dan `msa-users.js` bukan `ui-btn`. Asal gayanya belum diverifikasi.

### c-2. Komponen khusus, bukan `ui-btn` (16)

| berkas:baris | kutipan | pemilik |
|---|---|---|
| msa-events.html:5 | `ui-tab` ×3 (`dashboard-show`, `calendar-show`, `draft-show`) **[S1]** | Claude UI |
| msa-access.js:27, :123 | `ui-chip` ×2 | Ditentukan pengguna (`msa-*.js`) |
| msa-access.js:51, :57, :109 | `acc-account`, `acc-org`, `acc-reason-btn` | Ditentukan pengguna (`msa-*.js`) |
| msa-assignments.js:51 | `ui-tab` (`asg-tab-`) | Ditentukan pengguna (`msa-*.js`) |
| msa-assignments.js:68, :295 | `asg-more`, `asg-cand` | Ditentukan pengguna (`msa-*.js`) |
| msa-assignments.js:345 | `ui-chip` | Ditentukan pengguna (`msa-*.js`) |
| msa-events.js:73 | `calendar-week__day` **[S1]** | Ditentukan pengguna (`msa-*.js`) |
| msa-events.js:78 | `ui-chip` **[S1]** | Ditentukan pengguna (`msa-*.js`) |
| msa-partners.js:127 | `ui-chip` | Ditentukan pengguna (`msa-*.js`) |
| msa-session.js:189 | `row.className='msa-org-row'` (baris daftar) | Ditentukan pengguna (`msa-*.js`) |

Tombol yang sudah memakai `ui-btn` atau `ui-btn--secondary` (misalnya `msa-session.js:58`, `:137–138`, `:163`, dan `msa-events.html:8–26`) tidak dihitung.

**Jumlah temuan c: 38** (22 aksi + 16 komponen khusus).

## d. `<meta name="theme-color">` di HTML aktif

Nilai acuan dari `msa-portal.html`: `#ffffff`.

| berkas:baris | kutipan | pemilik |
|---|---|---|
| ui-review.html:6 | `content="#f8f8f8"` | Claude UI (berkas root, bukan `msa-*.html`; di luar H2) |

Cocok `#ffffff` (15 berkas): `index.html:6`, `identity-review.html:2`, `mentor-account.html:2`, `migration-readiness.html:1`, `register.html:2`, `msa-access.html:2`, `msa-accounts.html:2`, `msa-assignments.html:2`, `msa-dashboard.html:2`, `msa-devices.html:2`, `msa-events.html:1` **[S1]**, `msa-partner-kinds.html:2`, `msa-partners.html:2`, `msa-portal.html:2`, `msa-users.html:2`.

**Jumlah temuan d: 1**.

## e. Kontrol isian tanpa `<label for>` dan tanpa `aria-label`

Lingkup: `input`, `select`, `textarea` di `msa-*.html`. Tombol `<input type="reset">` tidak dihitung sebagai kontrol isian.

Hasil: setiap kontrol isian (39 kontrol) memiliki `<label for="…">` yang cocok, dan tidak ada yang kehilangan label.

| berkas | jumlah kontrol | hasil |
|---|---|---|
| msa-core.html **[S1]** | 7 | semua ada `<label for>` |
| msa-events.html **[S1]** | 24 | semua ada `<label for>` |
| msa-portal.html | 2 | semua ada `<label for>` |
| msa-users.html | 6 | semua ada `<label for>` (label juga membungkus kontrol) |

Catatan: `msa-events.html` memiliki dua `<input type="reset">` (baris 11 dan 15) yang tidak diberi label. Keduanya tombol, bukan isian.

**Jumlah temuan e: 0**.

## Ringkasan jumlah temuan

| Bagian | Jumlah temuan |
|---|---|
| a. Rujukan admin lama | 5 |
| b. Hex dan `style=` | 2 |
| c. Tombol `secondary` / tanpa `ui-btn` | 38 (22 aksi, 16 komponen khusus) |
| d. `theme-color` | 1 |
| e. Kontrol isian tanpa label | 0 |

## Kontrak yang berubah

Tidak ada. Laporan ini hanya membaca berkas.

## Kebutuhan integrasi

- Untuk H2 bagian b: orkestrator memutuskan apakah `#fff` (dua baris di `ui/msa-components.css`) diganti `var(--surface-200)` padahal nilainya setara, bukan persis sama secara teks.
- Untuk H2 bagian d: `ui-review.html` berada di luar aturan H2 yang hanya menyebut `msa-*.html`. Keputusan ada di orkestrator.
- Untuk orkestrator bagian c: tentukan apakah 22 aksi dipindah ke `ui-btn`, dan apakah 16 komponen khusus dikecualikan. Berkas `msa-core.html` **[S1]** dan `msa-events.html` **[S1]** sedang diubah Sonnet, jadi item di dalamnya ditunda.
- Untuk Codex bagian a: `local-demo.mjs:302` hanya teks log. Tidak ada rujukan fungsional ke admin lama.

## Serah terima

- Tidak ada berkas aplikasi yang diubah oleh H1.
- Tidak ada tes dijalankan; H1 baca-saja.
- Pekerjaan tersisa: H2 menunggu keputusan orkestrator atas kebutuhan integrasi di atas.

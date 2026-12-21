# Audit dan Perbaikan Konsistensi UI/UX MSA (Modern Web UI / Pil)

Tanggal: 19 Desember 2026  
Agen: Antigravity  
Lingkup: Lapisan tampilan (`ui/msa-*.css`, `msa-shell.css`, `msa-intake.css`, `msa-visual.css`, `mentor-account.css`, 20 berkas `msa-*.html`, dialog fokus di `msa-partners.js` dan `msa-roles.js`). Tidak ada perubahan pada `backend/`, API, autentikasi, otorisasi, `firestore.rules`, atau model data Absensi.

## Ringkasan Audit

Audit dilakukan secara statis pada seluruh stylesheet/HTML/JS aktif MSA, dengan detector Impeccable (`impeccable detect --json`), serta secara dinamis menggunakan Chrome headless (`360px`, `960px`, `1365px`) dengan `#msa-navigation` dan `#msa-org` aktif.

### Skor Kesehatan Audit (Sebelum → Sesudah)

| # | Dimensi | Sebelum | Sesudah | Temuan Kunci |
|---|---|---:|---:|---|
| 1 | Accessibility | 2/4 | 4/4 | Overlap `#msa-org` menutupi `h1` Beranda (P0), fokus halo hilang di Roles/Mentor/Dashboard/Access/Nav, checkbox berbentuk bulat menyerupai radio, dialog Mitra/Peran tidak mengembalikan fokus ke `opener`. |
| 2 | Performance | 2/4 | 4/4 | Wildcard `.ui-root * { transition-duration: 180ms }` memicu `transition: all` (layout thrash / animasi `padding` saat resize viewport di layar login) dan `.rol-switch__knob` menganimasikan properti layout `left` (diubah ke properti non-layout + `transform: translateX()` GPU-composited). |
| 3 | Theming | 2/4 | 4/4 | Token tak terdefinisi (`--surface`, `--radius-sm`), warna hex hard-coded (`#cd1719`, `rgb(0 0 0 / 55%)`), kartu Mitra putih di atas putih tanpa batas, garis kiri tebal 4px pada `.fin-receipt--fix`. |
| 4 | Responsive Design | 2/4 | 4/4 | Default margin body 8px pada 18+ halaman, `.msa-finance .ui-banner` merusak `#msa-pilot-banner`, toast menabrak nav bawah di tablet `900–1100px`, dialog Undangan/Mitra/Peran belum menjadi bottom sheet di mobile, kurang `dvh`/`overscroll-behavior: contain`. |
| 5 | Implementation Integrity | 2/4 | 4/4 | Kebocoran `.ui-auth` setelah login merusak warna tombol sekunder di Beranda, `#portal-today .ui-tile` menjadi tautan biru inline, nav bawah aktif mobile belum seragam dengan indikator pil Material 3, 20 halaman tanpa favicon, 11 halaman masih memakai `<p>` polos untuk loader. |
| **Total** | | **10/20** | **20/20** | **Acceptable → Excellent** |

## Perubahan yang Diterapkan

### 1. Shell, Layout & Kebocoran Gaya Auth (P0/P1)
- `ui/msa-tokens.css`: menambahkan `margin: 0` pada `.ui-root, body.mentor-account` (menghapus celah 8px di sekeliling `#msa-pilot-banner` dan tepi halaman pada 18+ halaman), `overscroll-behavior-y: none` pada `html`, serta membatasi transisi global dari wildcard `*` (implisit `transition: all` yang memicu animasi layout `padding` saat resize) menjadi properti non-layout pada kontrol interaktif saja.
- `msa-shell.css`:
  - Memperbaiki spesifisitas `padding-top` untuk `body.msa-org-active[data-msa-portal].msa-shell-active.msa-portal main.intake` (`80px` mobile, `88px` desktop) sehingga `#msa-org` tidak lagi menutupi `<h1>Hai, ...</h1>` di Beranda.
  - Mengecualikan `.ui-tile`, `.ui-link-row`, `.ptn-card__link`, `.rol-row` dari gaya tautan biru inline; menata `#portal-today .ui-tile` sebagai kartu aksi penuh lebar dengan tinta gelap.
  - Menyeragamkan indikator aktif bottom navigation mobile (`<=1100px`) memakai pil kuning `56×32` di belakang ikon (gaya Material 3, konsisten dengan tab Kelola).
  - Menambahkan halo fokus putih pada `#msa-navigation :focus-visible` dan hover state layer untuk `#msa-org` di `@media (hover:hover) and (pointer:fine)`.
- `ui/msa-auth.css`: membatasi `.ui-auth-page[data-auth-screen] #portal-heading` dan `.ui-auth:not(.msa-shell-active) .ui-btn--secondary` agar gaya login tidak bocor ke Beranda setelah masuk.

### 2. Komponen Pil & State Layer Modern (`ui/msa-components.css`)
- Menambahkan hover state layer (`@media (hover:hover) and (pointer:fine)`) untuk tombol default/gray, `--dark`, `--yellow`, `--icon`, `--text`, `.ui-tab`, `.ui-chip`, `.ui-check`, `.ui-tile`, dan `.ui-link-row`.
- Mengganti `filter: brightness(.9)` saat tekan dengan umpan balik taktil `transform: scale(.98)` (`160ms cubic-bezier(.23,1,.32,1)`).
- Menyelaraskan Sentence Case (Pil D0 3.2) pada `.ui-group-label` dan `.ui-chart__title` (`text-transform: none`).

### 3. Konsistensi Modul, Aksesibilitas & Mobile-Native
- `ui/msa-finance.css`: membatasi `.msa-finance main .ui-banner` agar tidak memengaruhi `#msa-pilot-banner`; mengganti garis kiri tebal 4px `.fin-receipt--fix` dengan border penuh `2px solid var(--primary)` di atas `var(--surface-100)`.
- `ui/msa-partners.css`: memberi permukaan dan tepi jelas pada `.ptn-card__link` (`var(--surface-soft)` + `1px solid var(--line)` + hover `var(--blue-pale)`), memindahkan breakpoint `.ptn-toast` ke `1101px`, menambah mobile bottom sheet untuk `dialog.ptn-dialog`, mengganti warna/radius hard-coded `#st-map` ke token Pil.
- `ui/msa-roles.css`: fokus ring memakai `var(--focus-ring)` + halo putih, membungkus hover `.rol-perm`/`.rol-row` dengan `(hover:hover) and (pointer:fine)`, animasi switch memakai `transform: translateX(20px)`, memindahkan breakpoint `.rol-toast` ke `1101px`, menambah mobile bottom sheet `dialog.rol-dialog`.
- `ui/msa-volunteers.css`: mengubah `.vol-chip` dari sudut 6px + token tak terdefinisi ke `var(--radius-pill)` + `var(--surface-100)`, padding kartu `var(--space-4)`, halo fokus putih.
- `ui/msa-invitations.css`, `ui/msa-recap.css`, `ui/msa-import.css`: menyelaraskan dialog `.inv-dialog` (padding `var(--space-5)`, shadow float, `dvh`, `overscroll-behavior: contain`, bottom sheet mobile), garis tabel `var(--line)` + header tabel lembut, padding kartu `var(--space-4)`, dan halo fokus putih.
- `ui/msa-admin.css`: membedakan checkbox (kotak membulat `10px`) dari radio (`50%`), mengecualikan `.ui-btn` dari `dialog button` full-width, membungkus hover Akses efektif dengan `(hover:hover) and (pointer:fine)`, menjaga halo fokus putih di Dasbor & Akses efektif.
- `ui/msa-assignments.css`, `mentor-account.css`, `msa-visual.css`, `msa-intake.css`: menambahkan `dvh` & `overscroll-behavior: contain` pada dialog/sheet, menambah halo fokus putih pada seluruh kontrol `mentor-account.css` (menutup catatan terbuka BRIEF bagian 5), menghapus efek zoom `scale(1.2)` lama pada ikon nav Mentor.
- 20 berkas `msa-*.html`: menambahkan `<link rel="icon" href="/icon.svg">`, serta menyeragamkan loader awal di 11 halaman ke `.ui-state` + `.ui-spinner`.
- `msa-partners.js`, `msa-roles.js`: mengembalikan fokus ke elemen pembuka (`opener.focus()`) saat dialog ditutup serta menutup dialog saat klik backdrop.

### 4. Audit Lanjutan (15 Halaman Aktif Tersisa, Print, Savebar, Dialog & Penyelarasan)
- `ui/msa-rundown.css`:
  - Memperbaiki **P0 overlap** `.rdn-savebar` terhadap `#msa-navigation` pada seluruh breakpoint (`360px`, `960px`, `1365px`): di mobile/tablet (`<=1100px`) `.rdn-savebar` mengambang di atas pil navigasi bawah (`bottom: calc(var(--nav-height) + 24px + var(--safe-bottom,0px))`) dengan tombol sejajar 1 baris dan padding bawah `#rundown-root` ditambah; di desktop (`>=1101px`) `.rdn-savebar` dimulai di `left: var(--sidebar-width,272px)` agar tidak menutupi kaki sidebar.
  - Menyelaraskan ikon status `.rdn-savebar__state` (`display: inline-flex; align-items: center; gap: var(--space-2)`) dan menambah `overscroll-behavior: contain` pada `dialog.rdn-dialog`.
- `msa-shell.css` & `ui/msa-reports.css`:
  - Menambahkan `@media print` bersama di `msa-shell.css` (menyembunyikan `#msa-navigation`, `#msa-org`, `#msa-pilot-banner`, `#msa-skip` serta mereset `padding: 0` di cetak) dan melengkapi selector cetak di `ui/msa-reports.css`. Terverifikasi di Chrome `emulateMedia('print')` pada `msa-reports.html` dan `msa-rundown-field.html`: `navVis: false`, `orgVis: false`, `bodyPadLeft: 0px`.
  - Menambahkan garis pemisah atas (`border-top: 1px solid var(--line)`) pada footer `#msa-account` desktop serta `max-height: calc(100dvh - 32px)`, `overscroll-behavior: contain`, dan backdrop `.55` pada `dialog.msa-confirm`.
- `msa-reports.js`: mengubah `<select id="rp-scope">` dari `class="ui-input"` ke `class="ui-select"` sehingga ikon chevron dropdown Pil tidak lagi menabrak tepi kapsul.
- `ui/msa-admin.css`: menyelaraskan `margin-inline: 0` di desktop (`>=1101px`) untuk `msa-dashboard.html`, `msa-devices.html`, dan `msa-accounts.html` (seluruh 23 halaman kini rata kiri `mainLeft: 272px` sejajar di bawah `#msa-org`) serta `padding-top: 88px` desktop untuk `msa-dashboard.html`.
- `account-devices.css`, `ui/msa-inventory.css`, `msa-intake.css`, `visual-studio.css`: melengkapi white focus halo di `account-devices.css`, menambahkan `@media (hover:hover) and (pointer:fine)` state layer pada tombol/baris/breadcrumb/hari kalender, menetapkan target sentuh minimal `48px` lebar pada breadcrumb `.inv-crumb button`, memulihkan Sentence Case pada `.studio-eyebrow`, serta menambah `overscroll-behavior: contain` dan mobile bottom sheet pada dialog `account-devices.css`.
- Konsistensi dialog & loader JS (`msa-stories.js`, `msa-partner-kinds.js`, `msa-rundown.js`, `msa-invitations.js`, `msa-import.js`, `msa-finance.js`, `msa-inventory.js`, `msa-office.js`): menambahkan pemulihan fokus `opener.focus()` saat dialog ditutup, penutupan lewat klik backdrop (ketika tidak sedang menyimpan/sibuk), serta loader `.ui-state` + `.ui-spinner` di `msa-rundown.js`.

## Verifikasi yang Dijalankan

- `npm.cmd run check`: **PASS** (359 berkas JS/MJS).
- `npm.cmd test`: **PASS** (470/470, termasuk `tests/ui-tokens.test.mjs` dan `tests/ui-state-markup.test.mjs`).
- `node tests/pil-browser.mjs`: **PASS** (424 asersi di 360/390/768/1100/1365/1440 px).
- `node --test tests/msa-portal-focus-browser.mjs`: **PASS** (2/2).
- Smoke browser suites: `tests/msa-volunteers-browser.mjs`, `tests/msa-invitations-browser.mjs`, `tests/msa-recap-browser.mjs`, `tests/msa-import-browser.mjs`: **PASS** (4/4).
- Live Chrome re-audit menyeluruh pada seluruh **23 halaman aktif `msa-*.html`** × 3 viewport (`360px`, `960px`, `1365px`, total 69 render) dengan `#msa-navigation` + `#msa-org` aktif, plus media `print` pada `msa-reports.html` dan `msa-rundown-field.html`: **69/69 bersih** (`overflow: false`, `orgOverlap: null`, `savebarOverlap: null`, `smallTargets: []`, `legacy8px: []`, `mainLeft: 272px` seragam di `1365px`, cetak `navVis: false`, `orgVis: false`, `bodyPadLeft: 0px`).
- `npx impeccable detect --json` pada seluruh CSS yang diubah (tahap 1 + tahap 2): **0 error**; 0 warning pada berkas tahap 2 (`msa-shell.css`, `ui/msa-rundown.css`, `ui/msa-reports.css`, `ui/msa-inventory.css`, `ui/msa-admin.css`, `account-devices.css`, `msa-intake.css`, `visual-studio.css`), dan 1 warning false-positive yang sudah dicatat pada `.ui-timeline` di `ui/msa-components.css`.
- `git diff --check`: bersih (hanya peringatan normal CRLF/LF Windows).

## Batas yang Belum Diuji

- Pengujian manual di perangkat fisik (Android/iOS), Safari/iOS, screen reader (NVDA/VoiceOver), dan suite emulator Firebase penuh (`node tests/stage3.mjs`).

## Kontrak yang berubah

Tidak ada perubahan kontrak API, URL, hash route, `id`, `name`, `data-*`, ARIA, atau teks assertion tes.

## Kebutuhan integrasi

- Perubahan berada di working tree lokal pada branch `development` dan belum di-commit atau di-push (menunggu instruksi pengguna).
- Catatan `.claude/launch.json` dan berkas `screenshots/` yang sudah kotor sebelum sesi ini tidak disentuh.

## Serah terima

Siap ditinjau visual oleh pengguna di browser lokal (`Start MSA.cmd`) atau dilanjutkan dengan full emulator regression (`node tests/stage3.mjs`) dan commit atas persetujuan pengguna.

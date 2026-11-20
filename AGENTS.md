# Aturan pengembangan ABC MSA

Acuan aturan bisnis: [MASTER_BRIEF.md](MASTER_BRIEF.md). Baca revisi terbaru [PROJECT_STATUS.md](PROJECT_STATUS.md) untuk status implementasi dan batasan; bagian riwayat bukan status terkini.

Arah pengembangan MSA berikutnya (**PLANNED / NOT IMPLEMENTED**) ada di [docs/msa-plan/BRIEF.md](docs/msa-plan/BRIEF.md), brief terkonsolidasi pengguna 14 November 2026; fase, siklus paket kerja dan antrean ada di [grand plan MSA](docs/status/2026-11-14-claude-grand-plan-msa.md). Brief ini menggantikan roadmap lama (Stage 10–13, AUTH-UX/SESSION/GOOGLE). `MASTER_BRIEF.md` tetap acuan aturan bisnis aplikasi yang sudah ada; [MSA_PRODUCT_VISION.md](MSA_PRODUCT_VISION.md) bagian 2–10 tetap rujukan rancangan konseptual, dan bila bertentangan, brief baru berlaku. Rencana tersebut bukan izin implementasi; setiap paket kerja tetap memerlukan persetujuan pengguna.

- Pertahankan arsitektur JavaScript ES modules/Node.js yang ada kecuali perubahan disetujui pengguna.
- Gunakan bahasa Indonesia untuk seluruh teks yang tampil kepada pengguna.
- Dalam percakapan, laporan, dan dokumen kerja, pakai istilah teknis coding, desain, dan tooling dalam bentuk aslinya (Inggris); jangan diterjemahkan atau dibuat padanan harfiah. Contoh: `orphan process` (bukan "proses yatim"), `worktree`, `branch`, `commit`, `diff`, `token`, `layout`, `overflow`, `focus ring`, `emulator`, `port`, `PID`, `mock`, `fixture`, `hook`. Kalimat tetap berbahasa Indonesia; hanya istilahnya yang tidak diterjemahkan. Bila istilah asli kurang jelas bagi pembaca, tambahkan penjelasan singkat dalam kurung, bukan menggantinya. Aturan ini tidak mengubah teks UI: label, pesan, dan petunjuk yang tampil kepada pengguna aplikasi tetap bahasa Indonesia.
- Pertahankan ID sekolah, kelompok, mentor, siswa, dan sesi, termasuk ID pelayanan dan batch absensi; reschedule tidak mengganti ID.
- Jangan pernah menghapus atau menimpa catatan absensi historis. Koreksi harus mempertahankan versi sebelumnya dan jejak perubahan.
- Pertahankan mentor tetap per kelompok, pengganti per sesi, dan perubahan tetap bertanggal efektif yang hanya dikelola admin; jaga snapshot riwayat.
- Jalur Mentor legacy tidak memakai login pribadi. Pilot A2.3 memakai username/password akun fiktif yang ditinjau dan ditautkan; login tidak memberi izin perangkat atau absensi. Akses produksi wajib diotorisasi secara aman di server sesuai cakupan izin; flag perangkat dan kode demo bukan keamanan produksi.
- Informasi privat siswa (tanggal lahir, wali, alamat) hanya boleh diakses admin berwenang, termasuk melalui API dan ekspor. Pemisahan tampilan/localStorage bukan kontrol akses produksi.
- Gunakan hanya data fiktif dalam tes; jangan pernah memakai data pribadi anak nyata.
- Utamakan perubahan kode minimal dan terarah; hindari refaktor di luar lingkup.
- Jalankan tes yang relevan setelah perubahan kode; gunakan `npm.cmd run check` dan `npm.cmd test` sesuai lingkup. Jika npm tidak tersedia, jalankan skrip Node ekuivalen dan laporkan batas verifikasi.
- Catat kemajuan implementasi signifikan, hasil validasi, dan batasan yang tersisa di `docs/status/<tanggal>-<agen>-<tugas>.md` (template: `docs/status/_TEMPLATE.md`). `PROJECT_STATUS.md` diperbarui oleh integrator setelah integrasi yang diminta pengguna.
- Jangan deploy, mengaktifkan billing, commit, merge, atau push tanpa persetujuan pengguna. Persetujuan berlaku untuk sesi yang memberikannya.

## Penyuntingan teks dengan No AI Slop

- Aktifkan [No AI Slop](.agents/skills/no-ai-slop/SKILL.md) hanya jika pengguna meminta penyuntingan, pemolesan, atau audit konten tertulis, atau tugas utama berupa penulisan ulang substansial teks UI Indonesia atau petunjuk penggunaan nonteknis.
- Jangan aktifkan otomatis untuk coding/refaktor, backend/Firebase, autentikasi/keamanan, tes/debugging, pembaruan `PROJECT_STATUS.md`, ringkasan commit/laporan rutin, typo kecil, atau pembaruan dokumentasi teknis biasa.
- Pembagian acuan tetap: `MASTER_BRIEF.md` untuk kebutuhan aplikasi/aturan domain; `PROJECT_STATUS.md` untuk status terverifikasi/bukti tes; `README.md` untuk petunjuk operasional pemula; `AGENTS.md` untuk aturan kerja semua agen (Codex dan Claude); skill untuk mutu bahasa. Penyuntingan wajib menjaga akurasi teknis, sintaks, keamanan, privasi, integritas data dan hasil tes. Jangan menghilangkan istilah teknis/pesan kesalahan yang perlu persis atau mengarang capaian, jumlah tes, benchmark maupun detail implementasi.

## Pelaporan pengembangan rutin

Laporkan secara ringkas dalam bahasa Indonesia (isi lengkapnya ditulis ke berkas status tugas, lihat bagian kolaborasi): perubahan, tes yang benar-benar dijalankan beserta hasilnya (atau belum dijalankan), masalah penting yang tersisa, langkah berikutnya, serta usulan **Summary** dan **Description** siap salin untuk commit di GitHub Desktop. Laporan ini tidak otomatis mengaktifkan skill editorial; usulan commit tidak memberi izin commit, push, atau deploy.

## Arsitektur dan teknologi (fakta repositori)

- Frontend: HTML, CSS, dan ES modules vanilla; tanpa framework, bundler, CDN, atau build step. Tanpa dependensi npm baru kecuali disetujui pengguna.
- Server lokal: Node.js (`server.mjs`, `mentor-server.mjs`, `admin-server.mjs`, `local-*.mjs`) dengan `backend/`, Firebase Admin, `firestore.rules`, dan emulator lokal.
- Halaman aktif memakai `msa-*.html/js` serta `msa-shell.css`/`msa-visual.css`; halaman legacy (`admin.html`, `styles.css`; PWA lama sudah dihapus) di luar lingkup kecuali disebut eksplisit.
- Jangan berasumsi stack di luar ini. Baca kode sebelum menyarankan pola baru.

## Prinsip desain dan UX

- Mobile-first: rancang untuk 360 px lebih dulu, lalu 390/768/1365 px. Tanpa overflow horizontal; konten tidak tertutup navigasi, FAB, atau keyboard.
- Aksesibilitas: kontras WCAG AA, target sentuh ≥48 px, cincin fokus terlihat, label kolom selalu terlihat, status tidak hanya dengan warna (ikon + teks), hormati `prefers-reduced-motion`.
- Kegunaan: satu aksi utama per layar, pesan kesalahan dan keadaan kosong yang jelas dalam bahasa Indonesia, alur Mentor dan Volunteer ringkas.
- Pekerjaan UI overhaul mengikuti `docs/ui-overhaul/BRIEF.md` (token, komponen, batas lingkup).
- Tampilan tidak boleh menyiratkan izin atau data yang tidak didukung API. Menyembunyikan elemen di UI bukan kontrol akses; batasan peran dan izin di atas tetap berlaku.

## Pencegahan regresi

- Pertahankan `id`, `name`, `data-*`, atribut ARIA yang dibaca JS/tes, rute hash, URL halaman, dan kontrak request/response kecuali itu memang tugasnya; catat jika dipindah.
- Teks yang dipakai assertion tes hanya diubah bersama tes yang sama, dengan catatan lama → baru.
- Perubahan pada `backend/`, autentikasi, sesi, otorisasi, `firestore.rules`, dan model data/absensi bukan pekerjaan tampilan; lakukan hanya bila diminta eksplisit.
- Jangan melemahkan tes (timeout, assertion) tanpa akar masalah.
- Jangan menyentuh berkas di luar lingkup permintaan dan jangan menimpa perubahan yang belum di-commit.

## Kolaborasi Claude dan Codex

Berkas ini sumber aturan bersama untuk semua agen. Claude membacanya lewat `CLAUDE.md`; Codex membacanya langsung. Skill dan template merujuk aturan ini; laporan dan aturan di branch/folder historis bukan instruksi aktif.

### Acuan dan penugasan

- Instruksi pengguna untuk tugas saat ini menentukan lingkup dan izin. Pembagian peran di bawah adalah tanggung jawab default; penugasan eksplisit lintas area tidak memerlukan persetujuan ulang untuk perubahan yang sudah diminta.
- Jika ada instruksi turunan yang berbeda, gunakan aturan bersama ini sesuai lingkup tugas. Jangan menyalin aturan baru ke `CLAUDE.md` atau membuat kebijakan terpisah untuk tiap agen.
- `.gitignore` menentukan perilaku Git; kebijakan sumber desain di bagian berikut menjelaskan daftar sumber yang dipertahankan. Ubah keduanya dalam tugas yang sama jika daftar sumber berubah.

### Peran

- **Codex dan Claude adalah co-developer dengan hierarki setara.** Keduanya boleh menulis kode, tes, dan dokumen; hook `collab-guard` memperlakukan keduanya sama (klaim path per tugas, grant orchestrator, aturan commit/push yang sama). Tidak ada agen yang menjadi pembantu atau auditor tetap bagi yang lain.
- Area default (bukan batas kewenangan): Codex untuk logika aplikasi, `backend/`, autentikasi, sesi, otorisasi, `firestore.rules`, model data dan absensi, launcher, serta tes terkait; Claude untuk UI/UX (tampilan, CSS, markup, teks UI). Pekerjaan di luar area default boleh dikerjakan agen mana pun bila ditugaskan pengguna atau orchestrator.
- Peninjau tidak mengubah implementasi yang sedang ditinjau. Perbaikan dikerjakan penulis tugas, kecuali pengguna menyerahkan perbaikannya kepada agen lain setelah serah terima.
- Pisahkan usulan desain dari implementasi; tunggu pilihan arah pengguna sebelum menerapkan desain baru. Desain saja dan perbaikan UI kecil dikerjakan tanpa delegasi otomatis.
- Perubahan UI substansial dapat diusulkan untuk tinjauan independen; arsitektur/auth/otorisasi/integritas data dapat diusulkan untuk tinjauan adversarial. Tinjauan atau delegasi dimulai hanya atas permintaan eksplisit pengguna; jangan mengaktifkan review gate otomatis.
- Agen yang menemukan kebutuhan perubahan di luar penugasannya mencatatnya di laporan status dan meminta penugasan, kecuali sudah termasuk permintaan pengguna. `/codex:review` dan `/codex:adversarial-review` tidak menyunting implementasi; `/codex:rescue` memerlukan permintaan pengguna dan tidak berjalan bersama penulis lain.
- Temuan tinjauan diverifikasi di kode sebelum diterapkan; jawab setiap temuan di laporan status (diterima, ditolak beserta alasan, atau ditunda). Gunakan template tinjauan untuk severity, evidence, reproduksi, koreksi dan missing coverage.

### Workspace dan branch

- Satu workspace aktif untuk Claude dan Codex (co-developer setara): `D:\Work\ABC Ministry Service App\abc-ministry-service-app`. Folder `MSA-claude`, `MSA-codex`, `MSA-codex-xlsx`, dan worktree bersarang adalah sumber historis; jangan dipakai untuk pekerjaan baru, dihapus, atau ditimpa.
- Jalankan `git rev-parse --show-toplevel`, `git branch --show-current`, dan `git status --short` sebelum menulis. Pastikan root sama dengan workspace aktif; jangan menimpa perubahan lokal milik tugas lain.
- Pertahankan branch aktif. Bekerja di `development` diizinkan untuk tugas pengguna di workspace ini; jangan membuat/berpindah branch, merge, rebase, reset, commit, atau push tanpa perintah eksplisit pengguna (commit oleh worker khusus commit: lihat aturan orchestrator di bawah). Branch historis tetap dipertahankan.
- Default: satu penulis aktif pada workspace bersama, termasuk penulisan laporan, perubahan konfigurasi oleh alat, dan operasi Git. Agen kedua membaca/meninjau tanpa menyimpan berkas atau menunggu serah terima. Pengecualian: kerja bersamaan pada scope terpisah dengan grant orchestrator (butir di bawah). Penugasan baru tidak memberi izin menimpa penulis yang masih aktif.
- Sebelum serah terima, penulis menyampaikan baseline commit, lingkup/path tugas, perubahan lokal yang dipertahankan, hasil tes dan pekerjaan tersisa di laporan status. Agen penerima membaca ulang berkas dan diff saat ini sebelum menyunting; jangan menulis dari salinan/konteks sesi lama.
- Periksa isi terbaru sebelum setiap penyuntingan. Jika muncul perubahan tak dikenal atau penulis lain masih aktif, hentikan penulisan pada path tersebut dan koordinasikan; jangan overwrite, reset, stash atau menghapus perubahan agar terlihat bersih.
- Hook aktif `collab-guard.mjs` memakai `coord.mjs`: klaim path per tugas dan worktree, dengan identitas native agen + `session_id`. Path yang bertumpang tindih ditolak; perintah baca yang dikenali tidak mengambil klaim. Shell penulis yang tidak diketahui mengambil klaim sementara seluruh worktree. Kemampuan teknis ini tidak memberi izin kerja paralel di luar penugasan pengguna.
- Orchestrator/planner non-terdelegasi boleh menjalankan commit baru dan push biasa atas hasil worker setelah worker selesai dan melepas klaimnya, dengan persetujuan pengguna untuk operasi tersebut yang berlaku pada sesi planner. Hook tetap mengambil klaim shell selama commit/push; worker terdelegasi tetap dilarang commit/push, kecuali **worker khusus commit** (Haiku atau GPT-6.1 Terra, effort Low/Light, sesuai `AGENT_WORKFLOW.md` butir 6). Worker itu boleh `git add` path yang disebut di handoff dan membuat satu commit baru di branch aktif, hanya jika pengguna sudah menyetujui commit untuk sesi tersebut, tes lulus, dan orchestrator sudah meninjau diff. Ia tetap dilarang push, amend, merge, rebase, reset, stash, membuat/berpindah branch, dan mendelegasikan lagi; bila staging atau diff tidak cocok dengan handoff, ia berhenti dan melapor. Jalur paling efisien: subagent native di sesi orchestrator (bukan bridge), yang tidak berstatus terdelegasi di hook. Bridge global menolak `--commit` di MSA; hook lokal tetap membuka `git commit` baru bila environment worker memuat `MSA_COMMIT_WORKER=1` dan mode bukan read, tetapi `push` tetap ditolak. `commit --amend`, push paksa, penghapusan ref remote, mirror/prune, merge, pergantian branch dan penulisan ulang riwayat tetap ditolak hook lokal. Push menerima opsi umum yang didaftarkan di `policy.mjs`; opsi lain ditolak. Izin teknis hook tidak menggantikan persetujuan pengguna atau permission native.
- Kerja bersamaan di worktree yang sama (sesi peer, mis. worker Haiku/Sonnet) hanya atas persetujuan orchestrator: orchestrator menjalankan `node .agents/hooks/coord.mjs grant TASK_ID --scope path1,path2 [--hours N]` (TASK_ID dari `status`/pesan SCOPE_CONFLICT; `revoke TASK_ID` untuk mencabut). Scope harus path eksplisit, tidak beririsan dengan tugas lain, dan bukan `.`/`.git`/`.agents`/`.claude`/`.codex`. Peer ber-grant hanya boleh menulis dalam scope-nya lewat tool penyunting (di luar scope: `OUT_OF_SCOPE`); shell peer dan shell tak dikenal tugas lain tidak lagi mengklaim seluruh worktree. Penulisan lewat shell tidak dapat diverifikasi, jadi peer wajib menjaga scope-nya sendiri. Agar worker tidak perlu meminta izin, daftarkan grant sebelum worker dimulai: `node .agents/hooks/coord.mjs grant next --scope path1,path2 [--agent claude|codex]`; sesi native baru berikutnya mengambilnya otomatis saat mulai (kedaluwarsa 15 menit bila tidak diambil, dan jangan mendaftarkan beberapa `next` lalu memulai banyak worker serentak). Worker tidak boleh menjalankan `grant`. Grant bertahan antar-giliran dan berakhir saat SessionEnd, `revoke`, atau kedaluwarsa (default 12 jam).
- Orkestrasi worker: orchestrator menjalankan worker sebagai sesi terpisah (`start_session`, tampil di sidebar), bukan proses background dan bukan di sesinya sendiri. Urutan: `grant next` untuk scope worker, lalu `start_session` dengan context `fresh`, model sesuai `AGENT_WORKFLOW.md`, dan brief singkat (scope, berkas acuan, kriteria selesai, nama berkas laporan). Jangan memakai context `fork` untuk worker kecuali tugasnya bergantung pada percakapan yang masih pendek, karena fork menyalin seluruh konteks. Brief menunjuk path berkas, bukan menyalin isinya. Mulai worker satu per satu (lihat batas `grant next`); hasil dilaporkan ke `docs/status/`, orchestrator meninjau diff sebelum commit.
- Periksa koordinasi aktif dengan `node .agents/hooks/coord.mjs status`. State berada di `<git-common-dir>/msa-coord/`; `.agents/.runtime/` dan `workspace-lock.mjs` adalah mekanisme lama yang tidak dipakai (jangan dijadikan dasar koordinasi).
- Orchestrator non-terdelegasi boleh menjalankan `git worktree remove <path>` langsung setelah pengguna menyetujui penghapusan target. Guard memeriksa registrasi, kebersihan, ancestry ke HEAD, dan tugas tercatat pada target. Pastikan sesi native dan proses di worktree sudah berhenti sebelum menghapus. Worktree historis yang dilindungi aturan workspace tetap dipertahankan. Jangan gunakan `--force`.
- `PostToolUse`/callback kegagalan yang terdaftar melepas klaim shell sementara; Claude juga memakai `PostToolBatch` untuk klaim tool yang selesai atau ditolak. `Stop`/`SessionEnd`/`Interrupt` yang didukung melepas tugas, kecuali masih ada tugas anak. Tunggu tool yang masih berjalan; jangan meninggalkan penulis background. Cleanup crash otomatis hanya pada transaksi berikutnya setelah lease 10 menit habis, PID pemilik mati, dan tidak ada tugas anak. Umur klaim saja tidak cukup untuk mengambil alih.
Pemulihan operator dari terminal native pengguna (bukan shell agen yang sedang diblokir) tersedia: `node .agents/hooks/coord.mjs recover TASK_ID PID --confirm-no-writers`. Baca `status` terbaru, pastikan seluruh tool dan proses turunan (termasuk pilot) telah berhenti, lalu gunakan task ID dan PID dari snapshot. Perintah mengambil mutex, menolak PID hidup/tidak cocok/tidak dapat diverifikasi dan tugas dengan anak, serta mencatat audit. Jalur ini dapat melepas pemilik mati sebelum lease habis; bukan force release atau pengganti pemeriksaan proses turunan. Jangan menghapus atau menyunting state langsung.

- Jangan menyunting state koordinasi langsung. Jika konflik tetap ada dan sesi/proses pemilik belum dapat diverifikasi berhenti, tunggu atau minta diagnosis operator; jangan memalsukan ID/PID, mematikan proses pihak lain, atau memaksa pelepasan. Hook harus aktif/trusted di agen yang digunakan; tinjau definisi baru lewat `/hooks`. Koordinasi ini bukan OS file lock dan tidak mencakup alat/manual edit yang melewati hook, mesin lain, atau network share. Kerja paralel tetap memerlukan pengaturan terpisah yang disetujui pengguna.

### Kepemilikan berkas

| Path | Penanggung jawab default |
|---|---|
| `backend/`, `*-server.mjs`, `local-*.mjs`, `firestore.rules`, kode autentikasi/sesi/otorisasi, model data dan absensi, launcher `.cmd`, tes untuk area ini | Codex |
| `ui/`, `msa-*.css`, `docs/ui-overhaul/`, markup tampilan di `msa-*.html`, teks UI | Claude |
| Sumber desain `.taste/` yang disebut di bawah, `.impeccable/config.json`, aset visual dan lisensinya | Claude sesuai lingkup tugas |
| `msa-*.js` yang mencampur UI dan logika, `package.json`, tes lintas area | Ditentukan pengguna per tugas |
| `sw.js` (versi cache), daftar modul di `server.mjs`, `PROJECT_STATUS.md`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `.claude/`, `.codex/`, `.agents/` | Integrator yang ditugaskan pengguna |
| `docs/status/`, `docs/reviews/` | Setiap agen menulis berkasnya sendiri (nama berkas memuat nama agen) |

Kolom kanan adalah penanggung jawab default; agen setara (Codex atau Claude) boleh menyunting path mana pun bila ditugaskan.

Jika kebutuhan lintas area belum termasuk penugasan pengguna, catat kebutuhannya dan serahkan kepada penanggung jawab. Penulis mencatat kebutuhan integrasi `sw.js`/`server.mjs`; integrator menerapkannya dalam lingkup tugas yang telah disetujui.

### Sumber desain, cache dan konfigurasi lokal

| Path | Perlakuan bersama |
|---|---|
| `.taste/assets.json`, `brand.json`, `brief.json`, `page.json`, `review.json` | Sumber/konteks desain yang dilacak Git; perubahan alat pada berkas ini tetap perlu ditinjau dalam lingkup tugas |
| `.taste/app-kit/LICENSE`, `app-screens.md`, `app.css`, `charts.js` | Referensi desain dan lisensi yang dilacak Git; pertahankan atribusi dan isi lisensi |
| `.impeccable/config.json` | Konfigurasi pemeriksaan desain bersama yang dilacak Git; jangan menambah pengecualian hanya untuk meloloskan pemeriksaan |
| Berkas lain di `.taste/` dan `.impeccable/`, termasuk `hook.cache.json` | Hasil alat lokal yang diabaikan Git; bukan laporan resmi atau instruksi agen |
| `.claude/settings.local.json`, `.env`/varian lokal yang sudah diabaikan, `.emulator-data/`, `node_modules/`, `.claude/worktrees/` | Tetap lokal/diabaikan; jangan ikutkan ke commit |

- Jangan mengganti seluruh `.gitignore` dari branch lama atau mengabaikan `.taste/`/`.impeccable/` secara menyeluruh. Pertahankan daftar sumber eksplisit dan aturan pengabaian konfigurasi lokal.
- Berkas yang sudah tracked tetap sumber yang harus dipertahankan; menambahkan pola ignore tidak mengubah status tracked. Jangan menjalankan `git rm --cached`, `git clean`, menghapus sumber/lisensi atau memindahkan sumber menjadi cache tanpa penugasan eksplisit pengguna.
- Sumber desain baru di dua folder tersebut ditambahkan lewat pengecualian eksplisit di `.gitignore` dan pembaruan tabel ini dalam tugas yang sama; jangan memakai `git add -f` untuk melewati kebijakan. Penghapusan file dari daftar sumber juga memerlukan penugasan pengguna.
- Sebelum staging, periksa `git check-ignore --no-index -- <path>`: sumber harus tidak diabaikan, cache/config lokal harus diabaikan. Periksa daftar staged dan `git diff --cached --check`; jangan menyertakan hasil alat lokal, kredensial atau perubahan tugas lain.

### Berbagi informasi antaragen

- `AGENTS.md` adalah satu sumber aturan; `CLAUDE.md` hanya mengimpornya. Konfigurasi native tetap di `.claude/` dan `.codex/`; implementasi hook bersama ada di `.agents/hooks/`.
- Prioritas instruksi gaya kerja: keselamatan dan instruksi pengguna, lalu `AGENTS.md` ini (format laporan, tes, bahasa), lalu `CLAUDE.md` global (karpathy sebagai proses, caveman sebagai nada), dan ponytail hanya sebagai heuristik ukuran diff. Baris penutup ponytail ("apa yang dilewati dan risikonya") dilebur ke butir "masalah penting yang tersisa" di laporan.
- Prosedur diagnosis klaim tugas dan cleanup dibagi melalui `.agents/skills/msa-coordination/SKILL.md`; workflow Claude merujuk berkas yang sama. Tidak ada server MCP, global skill atau konfigurasi global baru yang dipasang.
- Baca `git status --short`, `git diff`, dan laporan `docs/status/` sebelum melanjutkan tugas agen lain. Perubahan belum di-commit sudah terlihat di workspace yang sama; jangan menganggap branch historis sebagai pekerjaan aktif.
- Saat konsolidasi yang secara eksplisit diminta pengguna, integrator boleh menggabungkan path lintas area setelah backup, perbandingan dan serah terima; jangan mengaktifkan flag bypass hook secara permanen.
- Pengujian emulator/browser harus memakai namespace `test-*`, data fiktif, dan port terisolasi. Permintaan validasi aplikasi memberi izin menjalankan runner terisolasi yang sudah ada; di luar itu koordinasikan dengan pengguna. Jangan menghentikan proses atau mengambil alih port milik pihak lain.

### Siklus tugas

1. **Mulai:** periksa root, branch, status dan lingkup tugas; satu penulis aktif.
2. **Kerjakan:** pertahankan pekerjaan lokal dan kontrak aplikasi; perubahan minimal sesuai penugasan pengguna.
3. **Verifikasi:** jalankan tes relevan dan periksa diff. Pisahkan hasil langsung dari klaim laporan historis.
4. **Laporkan:** tulis `docs/status/<tanggal>-<agen>-<tugas>.md`, kontrak yang berubah, kebutuhan integrasi dan usulan Summary/Description. Tinjauan independen hanya bila diminta; laporan di `docs/reviews/` tidak memerlukan pergantian branch.
5. **Integrasi:** pada workspace ini, hanya atas permintaan pengguna; backup dahulu dan jangan melakukan operasi destruktif atau menyelesaikan konflik yang belum jelas tanpa persetujuan. Perbarui `PROJECT_STATUS.md` secara aditif; commit/push/merge/deploy tetap memerlukan izin eksplisit.

### Kontrak antaragen

Berkas status wajib memuat "Kontrak yang berubah", "Kebutuhan integrasi" dan "Serah terima". Agen penerima/peninjau membaca ketiganya sebelum membaca diff. Judul "Kebutuhan saat merge" pada laporan historis dibaca sebagai kebutuhan integrasi, bukan perintah merge.

### Catatan Beads

Skill Beads tersedia, tetapi repositori belum mengaktifkannya (tidak ada `.beads/`). Selama belum diaktifkan secara eksplisit oleh pengguna, gunakan laporan status dan serah terima di atas; jangan menjalankan `bd init`, `bd setup` atau meregistrasikan hook Beads. Jika kemudian diaktifkan, ikuti `.agents/skills/beads/SKILL.md` dan perbarui aturan bersama ini dalam tugas aktivasi yang sama.

<!-- codebase-memory-mcp:start -->
Untuk penelusuran struktur kode, gunakan skill `codebase-memory` dan indeks yang sudah ada. Jika tidak tersedia, laporkan batasnya lalu periksa sumber terkait; jangan re-index atau mengubah konfigurasi global otomatis.
<!-- codebase-memory-mcp:end -->

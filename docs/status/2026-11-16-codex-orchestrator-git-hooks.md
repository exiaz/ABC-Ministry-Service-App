# Izin commit dan push orchestrator pada hook lokal/global

Agen: Codex · Branch: development · Basis: development @ 46f275785c2d3b42d2d4148676004484950b450d · Tanggal: 2026-11-16
Status: IMPLEMENTED / TESTED (fixture hook) · Produksi aplikasi: tidak dievaluasi

## Ringkasan
Permintaan pengguna: beri akses orchestrator pada hook, termasuk global, untuk commit dan push hasil worker. Commit baru planner sudah diizinkan; hook lokal kini juga menerima push biasa untuk sesi non-terdelegasi. Worker tetap ditolak dan klaim penulis tetap berlaku. Tidak menjalankan commit/push di repositori proyek.

## Perubahan
- `.agents/hooks/policy.mjs`: push biasa dengan `allowPush`, daftar opsi umum eksplisit; force, delete, mirror, prune dan refspec paksa/penghapusan tetap ditolak.
- `.agents/hooks/collab-guard.mjs`: `allowPush` hanya untuk sesi non-terdelegasi; callback menggunakan konteks yang sama agar klaim shell dilepas.
- `tests/collab-hooks.test.mjs`: penerimaan push biasa, penolakan worker dan opsi destruktif, konflik klaim, serta commit/push ke bare remote sementara untuk Claude/Codex/Antigravity.
- `AGENTS.md`: aturan orchestrator diselaraskan; izin native dan persetujuan pengguna tetap berlaku.
- Global di `C:/Users/HYPE AMD/.agent-collab/`: `runtime/policy.mjs`, `runtime/guard.mjs`, `runtime/coord.test.mjs`, `PROTOCOL.md` diselaraskan. Guard global sebelumnya sudah meneruskan operasi Git planner ke permission native; perilaku tersebut dipertahankan, bukan diganti dengan larangan Git lokal MSA. Tes global kini membuktikan commit/push ke bare remote sementara.

## Kontrak yang berubah
Konteks internal classifier menambah `allowPush`; default tetap menolak push bila flag tidak diberikan. Hook lokal mengklasifikasikan push biasa planner sebagai `write`, mengambil klaim sampai callback selesai. Tidak ada kontrak aplikasi/API/UI yang berubah. Worker harus selesai dan melepas klaim sebelum orchestrator memproses hasilnya; hook tidak memeriksa isi hasil worker atau persetujuan pengguna secara semantik.

## Kebutuhan integrasi
- Tidak perlu perubahan `sw.js`, `server.mjs`, dependensi atau `PROJECT_STATUS.md`.
- Berkas runtime global berada di luar Git proyek dan tidak ikut commit proyek.
- Registrasi hook tidak diubah. Sesi yang masih memuat instruksi lama perlu dibuka ulang dan ditinjau melalui `/hooks` bila tersedia; tidak mengklaim aktivasi semua harness interaktif.

## Verifikasi aktual
- `node --test tests/collab-hooks.test.mjs tests/delegation.test.mjs`: 21/21 lulus, 0 skipped.
- `node --test "C:/Users/HYPE AMD/.agent-collab/runtime/coord.test.mjs"`: 17/17 lulus, 0 skipped.
- `node --check` atas policy dan guard lokal/global (4 berkas): lulus.
- `git diff --check`: lulus; diff path tugas ditinjau.
- Tes memakai repositori sementara, identitas fiktif dan remote filesystem lokal; tidak mengirim data ke layanan remote proyek.
- Indeks Codebase Memory diperiksa untuk tiga berkas kode/tes lokal; kode global di luar indeks proyek dibaca langsung.
- Tidak menjalankan seluruh tes aplikasi, `npm.cmd run check`, push jaringan, atau sesi interaktif baru; tidak diperlukan untuk lingkup hook dan belum diverifikasi.

## Risiko dan batasan
- Classifier bukan sandbox shell atau pengganti pemeriksaan remote/config Git, izin native dan instruksi proyek. Opsi push yang tidak tercantum ditolak hook MSA; konfigurasi implisit Git tetap perlu ditinjau orchestrator sebelum push nyata.
- Global tetap memakai kebijakan Git planner yang sudah ada: keputusan destruktif diserahkan ke permission native/instruksi proyek. Larangan eksplisit force/delete dalam laporan ini merujuk hook lokal MSA.

## Serah terima
- Penulis: Codex; implementasi dan verifikasi selesai.
- Baseline: `46f275785c2d3b42d2d4148676004484950b450d`; lingkup: empat berkas proyek di atas, laporan ini dan empat berkas global di atas.
- Perubahan lokal lain dipertahankan: `backend/msa-sheet-templates.mjs`, `docs/msa-plan/schema-sheets-v1.md`, `tests/msa-sheet-templates.test.mjs`, `xlsx.js`, `docs/msa-plan/prompts/1DE-codex-api-organisasi-akses.md`, `docs/status/2026-11-16-codex-h3-rundown-reference.md`.
- Worker `1de-api` tercatat aktif di worktree terpisah saat pemeriksaan awal; tidak disentuh, dihentikan atau diambil alih.
- Tidak staging, commit, push, merge, pergantian branch, perubahan permission native atau penyuntingan state koordinasi langsung.
- Penerima membaca ulang status, diff dan berkas terbaru sebelum menyunting.

## Usulan commit
Summary: `fix(hooks): allow orchestrator pushes after worker handoff`
Description:
- Permit ordinary planner pushes while preserving worker restrictions and claims.
- Verify commit and push handoffs against temporary local remotes.
- Align project orchestration instructions with hook behavior.

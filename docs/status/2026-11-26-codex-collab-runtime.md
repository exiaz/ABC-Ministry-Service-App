# Perbaikan koordinasi global dan MSA

Agent: Codex · Branch: development · Base: development @ 51f11825d48c53efbd18b9773250f1b5c05ec911 · Date: 2026-11-26

Status: IMPLEMENTED · Production: NO-GO

## Summary

Perbaikan menindaklanjuti delapan temuan audit runtime. Guard global dan MSA sekarang menyerialkan pemeriksaan lintas state dan pembuatan lock. Klaim terminal mengikuti working directory yang dipakai, dan klaim Agy bertahan sampai ada bukti proses selesai.

## Changes

- `.agents/hooks/coord.mjs` dan `.agents/hooks/collab-guard.mjs` memakai mutex global untuk klaim lintas state, memisahkan identitas subagent Claude, dan mencatat perubahan file terstruktur setelah hasilnya terverifikasi.
- `.agents/bin/delegate.mjs` memeriksa izin delegasi pada sesi induk, meminta scope tulis eksplisit, dan memperbarui cakupan fingerprint probe Agy.
- `.claude/settings.json` menghubungkan `SubagentStop` dengan guard MSA. `tests/collab-hooks.test.mjs` mencakup callback background, kegagalan pembatalan, dan state global terisolasi.
- Runtime global menambahkan pemilihan satu jalur delegasi per giliran Agy, mengenali panggilan utility berformat `Subagents[]`, dan memberi fast path pada perintah baca literal yang terverifikasi.

## Kontrak yang berubah

- Bridge lokal MSA memerlukan izin delegasi pada sesi induk dan scope eksplisit untuk mode tulis.
- Edit terstruktur menggunakan workspace pemilik target. Klaim shell Agy yang status akhirnya belum diketahui bertahan sampai ada konfirmasi selesai, penghentian tugas yang cocok, atau `Stop` dengan `fullyIdle: true`.
- Riwayat mencatat perubahan file terstruktur yang dikonfirmasi. Klaim shell dan file besar tetap tercatat pada audit log.

## Kebutuhan integrasi

- `sw.js` cache version: no.
- `server.mjs`: no.
- Usulan indeks `PROJECT_STATUS.md` jika perubahan diintegrasikan: «Koordinasi global–MSA — lock lintas state, izin bridge, dan probe native Agy terverifikasi».

## Actual verification

- Suite runtime global 32/32.
- Suite hook MSA 24/24 lulus.
- `npm.cmd run check` lulus untuk 286 file JS/MJS.
- Tiga pemeriksaan tambahan lulus. Empat klaim serentak global–MSA masing-masing mengizinkan satu penulis. Kasus edit gagal/no-op dan panggilan bridge tanpa izin juga lulus.
- Probe native Agy global `antigravity-1e67221e-956a-4e21-9a64-945b5b9e73e8` 6/6. Probe ulang MSA `antigravity-mwxc2c4g` 6/6.
- UI Orchestrator Agy, Orca, lifecycle subagent Claude pada sesi native, dan penggunaan token riil belum diuji.

## Risks and open questions

Guard mengandalkan scope yang terlihat di payload shell. Side effect skrip arbitrer dan shell lintas proses tetap bergantung pada batas izin native. Riwayat per file mencakup edit terstruktur terkonfirmasi hingga 4 MiB.

## Serah terima

- Codex menyelesaikan implementasi lokal pada baseline di atas.
- Scope MSA mencakup guard, coordinator, bridge, hook Claude, suite kolaborasi, dan laporan ini. Perubahan lokal yang sudah ada pada policy, skill, status, dan mockup tetap berada di working tree.
- Perubahan runtime global berada di konfigurasi lokal mesin. Integrasi Git MSA harus memperhitungkan dependensi tersebut.

## Commit proposal

Summary: fix(collab): coordinate claims across global and MSA guards

Description:

- Serialize cross-store claims and keep asynchronous write locks until completion.
- Verify delegation grants and record confirmed file edits per owner.

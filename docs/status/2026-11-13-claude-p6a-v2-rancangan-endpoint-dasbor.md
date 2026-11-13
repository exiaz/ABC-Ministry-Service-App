# P6a v2: usulan kontrak API agregat dasbor kehadiran, disesuaikan dengan mockup (Claude, dokumen saja)

Agen: Claude (worker Sonnet) · Branch: ccr-32dcad08-gdzv0f · Basis: 329603b · Tanggal: 2026-11-13
Status: USULAN, menunggu persetujuan pengguna. Tidak ada kode, tes, atau berkas lain yang diubah. Produksi: NO-GO
Menggantikan: `docs/status/2026-11-12-claude-p6a-rancangan-endpoint-dasbor.md` (v1, tidak disunting; integrator menandainya "digantikan v2" bila v2 disetujui).

## 0. Temuan verifikasi yang mengubah rancangan v1

Semua rujukan `berkas:baris` adalah pada basis 329603b.

1. **Cakupan per peran di v1 ("dugaan") ternyata salah: tidak ada aturan cakupan baca absensi untuk aktor portal.** `canReadRoster` (`backend/access-control.mjs:41-43`) hanya mencocokkan `principal.grants` dengan satu tiga serangkai (`schoolId`, `groupId`, `serviceSessionId`) dan dipakai di jalur perangkat Mentor yang mewajibkan bukti perangkat (`backend/attendance.mjs:53,55`). Itu bukan aturan Admin/PIC/portal. Rincian di bagian 4.
2. **Koreksi mengembalikan batch ke `draft`.** `backend/attendance.mjs:120` menulis `state: action==='finalize' ? 'completed' : 'draft'` dan `finalizedAt: null` untuk setiap aksi selain `finalize`, termasuk `correct`. Tes mengunci perilaku ini: `tests/emulator/stage2-concurrency.test.mjs:82-83` (setelah `correct`, `state === 'draft'`, `revision === 4`). Klaim v1 bagian 6 ("sesi yang dikoreksi langsung tercermin") tidak benar: sesi yang dikoreksi keluar dari agregat `completed` sampai diselesaikan ulang. Lihat bagian 6.
3. **Konsep "program" ada di backend, tetapi tidak terhubung ke data absensi.** Ada koleksi `msaCorePrograms` (`backend/msa-core.mjs:51-53,77-84`), `programId` nullable pada pelayanan (`backend/msa-events.mjs:16`), dan fixture `ABC Goes to School` (`tests/fixtures/msa-core.mjs:17`; nama program juga di `MASTER_BRIEF.md:71`). Namun `sessions`/`serviceSessions`/`schools`/`groups` tidak punya `programId` atau `organizationId`. Satu-satunya jembatan adalah `msaCoreLegacySources[organizationId].scopes` (`backend/msa-core.mjs:102-103`), yang hanya dibaca pemilik organisasi (izin `legacy:read`, `msa-core.mjs:5`) dan hasilnya menyatakan `attendanceAccess:false`, pemetaan `unmapped`/`requires-review`, `programId:null` (`msa-core.mjs:108`). Jadi "Goes to School" sebagai label rollup tidak dapat diturunkan dari data yang ada.
4. **Tidak ada model slot/penugasan Volunteer.** Pencarian `kuota|capacity|butuh|needed|shift|jam pelayanan|volunteerSlot` di `backend/*.mjs` tidak menemukan apa pun; `volunteer` hanya nama peran akun (`backend/msa-accounts.mjs:7`). Pelayanan hanya punya satu `picMembershipId` (`msa-events.mjs:16`).
5. **Rute `/api/stage9b2/` menolak parameter query** (`backend/msa-http.mjs:104`, `if(url.search)fail(400,...)`). Endpoint usulan butuh parameter, jadi rute harus ditambah dengan allowlist parameter sendiri (pola ada di `msa-http.mjs:114`). Dispatch portal sudah mengizinkan awalan `/api/stage9b2/` (`backend/msa-portal-session.mjs:86`) dan sengaja tidak mengizinkan jalur perangkat Mentor (`msa-portal-session.mjs:84-85`).
6. **Mockup bertentangan secara internal** pada D3 (bagian 1 tabel, catatan) sehingga angkanya tidak boleh ditiru.

## 1. Apa yang diminta mockup

Sumber: `mockup ui_ux/ABC Ministry Service App · Mockup UI-Dashboard Mentor.pdf` (halaman 1-5, `pdftotext -layout`; halaman 3 dan desktop halaman 4-5 juga dirender 60/50 dpi dan dilihat) dan `mockup ui_ux/ABC Ministry Service App · Mockup UI-Dekstop sign-in, homepage admin.pdf` (D11). Catatan: D3/D4 berada di navigasi Admin/Volunteer (Beranda, Pelayanan, Kalender, Akun) dan dibuka dari kartu "Dasbor kehadiran" di Beranda Admin (halaman 5), bukan dari navigasi Mentor (Beranda, Jadwal, Riwayat, Akun). Jadi pemanggil D3 adalah Admin, bukan Mentor.

### D3 Anak (Dashboard Mentor.pdf hlm. 3)
| Angka/komponen di mockup | Dapat dipenuhi? |
|---|---|
| Chip periode "6 pekan" (dropdown) | Ya: parameter `weeks`, bawaan 6 |
| Rata-rata kehadiran anak "82%" | Ya, dengan definisi di bagian 3 (server kirim hitungan, klien hitung persen) |
| Rentang "2 Okt-6 Nov 2026" | Ya: `summary.firstSessionDate`/`lastSessionDate` |
| Nama program "Goes to School" | **Tidak**: tidak ada tautan program ke data absensi (temuan 3). Disembunyikan |
| Chip "148 anak" | Ya, sebagai `summary.childrenCount` (siswa berbeda pada periode), tetapi lihat catatan |
| Hadir 18 (75%), Izin 2 (8%), Belum 4 (17%) | Ya untuk hadir/izin; "Belum" lihat bagian 2 |
| Tren "% anak hadir" 6 batang: 78, 84, 80, 86, 88, 75 (batang terakhir kuning) | Ya: `trend[]` per pekan |

Catatan inkonsistensi mockup (jangan ditiru): (a) 18+2+4 = 24, sedangkan chip menyebut 148 anak: dua angka itu tidak dapat berasal dari populasi yang sama; 75% (18/24) sama dengan batang terakhir, jadi baris Hadir/Izin/Belum adalah pekan terakhir, bukan periode. (b) 82% = rata-rata sederhana enam persen (78+84+80+86+88+75 = 491; 491/6 = 81,8), bukan rata-rata tertimbang. (c) "Belum 4" pada pekan yang batangnya 75% berarti pekan terakhir mengandung rekaman belum ditandai, yaitu sesi `draft`; sesi `completed` tidak mungkin punya "belum" (`attendance.mjs:113`). v2 memakai definisi server di bagian 3; P6c wajib menampilkan angka dari endpoint, bukan angka mockup.

### D4 Volunteer (hlm. 4) dan D11 panel Volunteer
Angka: 18/22 slot terisi, Terisi 18, Kosong 4, 22 slot terjadwal, rata-rata hadir 6 pekan 84%, daftar "Slot belum terisi 4 slot" (SDN Airlangga Kelompok 4 butuh 1 Volunteer; SDN Kertajaya Kelompok 2 butuh 2; Latihan drama Natal butuh 1), chip tanggal "Jum, 6 Nov". **Tidak satu pun dapat dipenuhi**: tidak ada model slot, kebutuhan Volunteer per pelayanan, atau kehadiran Volunteer (temuan 4). D4 tetap DITUNDA dan tab "Volunteer" tidak ditampilkan (bukan diisi contoh).

### Kartu Beranda Admin (hlm. 5 dan D11 hlm. 4) dan Beranda Mentor (hlm. 1)
| Kartu | Sumber | Keputusan |
|---|---|---|
| "7 Pelayanan minggu ini" | Bukan endpoint ini. `GET /api/stage9b1/calendar?from&to&status=all` (rentang maks. 93 hari, `msa-calendar.mjs:9-11`; status draft/terbit/batal sesuai izin, `msa-calendar.mjs:35-45`). `/api/stage9b2/dashboard` tidak cukup: `upcoming` membuang pelayanan yang sudah lewat (`backend/msa-scheduling.mjs:60`), jadi hari-hari awal pekan hilang | Dapat dipenuhi oleh endpoint yang ada; aturan hitung (apakah "Dibatalkan" ikut) belum ditetapkan, lihat keputusan 11 |
| "3 Draf perlu tindakan" | `/api/stage9b2/dashboard` -> `drafts.length` (`msa-scheduling.mjs:63,67`), hanya untuk aktor dengan `events:edit`/`events:publish`; draf seri yang sudah lewat tidak dihitung (`msa-scheduling.mjs:63`) | Dapat dipenuhi oleh endpoint yang ada; sembunyikan kartu bila aktor tak berizin |
| "18 Volunteer bertugas" | Tidak ada data | **Disembunyikan** |
| Daftar "Pelayanan berikutnya" (Terbit/Draf/Dibatalkan) | `dashboard.upcoming` + `drafts`; "Dibatalkan" hanya dari kalender status `cancelled`/`all` | Di luar endpoint ini |
| Kartu Mentor "Absensi terakhir · Jum 30 Okt · 22 dari 24 hadir" | Tidak dapat dilayani endpoint ini: butuh membaca batch sesi yang lalu oleh Mentor, sedangkan kredensial perangkat Mentor hanya memuat satu hibah utama (`backend/msa-mentor-devices.mjs:35`, `grants.length===1`) dan berakhir pukul 23.59 WIB pada tanggal pelayanan (`backend/device-pairing.mjs:22`, `activationAccessEnd`) | **Disembunyikan** sampai ada model izin baca riwayat per kelompok untuk Mentor (di luar P6) |

### D11 desktop (Desktop sign-in, homepage admin.pdf)
- Hlm. 4 (Beranda Admin): sapaan "Hai, Kak Rina", "Admin · pekan 2-8 November 2026", chip tanggal "Jum, 6 November 2026"; tiga kartu 7 / 3 / 18 (lihat tabel di atas); spanduk merah "Dasbor kehadiran · Anak & Volunteer · 6 pekan terakhir"; "Pelayanan berikutnya" enam kartu dengan lencana Terbit/Draf/Dibatalkan dan tautan "Lihat semua"; sidebar Beranda/Pelayanan/Kalender/Dasbor kehadiran/Akun; tombol "Buat pelayanan"; chip pengguna "Kak Rina · Admin".
- Hlm. 5 (Dasbor desktop): tab "Anak & Volunteer", "Per sekolah", dan "6 pekan". Panel kiri: "Rata-rata kehadiran anak 82%", rentang tanggal + nama program, chip "148 anak", tiga hitungan 18/2/4 dengan 75%/8%/17%. Panel kanan "Kehadiran Volunteer · pekan ini": 18/22, Terisi 18, Kosong 4, "Rata-rata hadir 6 pekan: 84%" (tidak dapat dipenuhi). Bawah: "Tren kehadiran anak" dengan "% anak hadir per pekan" enam batang (78, 84, 80, 86, 88, 75).
- Komponen "Per sekolah": dapat dipenuhi tanpa kolom server baru, karena `groups[]` membawa `schoolId` dan hitungan per kelompok; klien menjumlahkan bilangan bulat per `schoolId` (penjumlahan bilangan bulat tidak menimbulkan selisih pembulatan; persen tetap dihitung dengan rumus bagian 3 dari jumlah itu).

## 2. Kategori status: opsi untuk keputusan pengguna

Backend menyimpan empat status: `present`, `excused`, `absent`, `unmarked` (`backend/attendance.mjs:8`). Mockup hanya Hadir/Izin/Belum.
- **Opsi A (rekomendasi):** tampilkan empat kategori: Hadir, Izin, Tidak hadir, Belum ditandai ("Belum" hanya bila hitungannya lebih dari 0, praktis pada pekan `draft`). Alasan: menggabung `absent` ke "Belum" menyembunyikan data yang sudah ditandai dan memberi label keliru pada anak yang memang tidak hadir.
- **Opsi B:** gabung `absent` + `unmarked` menjadi "Belum" seperti mockup. Konsekuensi: pada sesi selesai, semua yang tidak hadir tampil sebagai "Belum", padahal `finalize` mewajibkan semua sudah ditandai (`attendance.mjs:113`).
- **Apa pun pilihannya, kontrak server tetap mengirim keempat hitungan terpisah** (`present`, `excused`, `absent`, `unmarked`) di setiap objek hitungan; penggabungan (bila Opsi B) hanya di klien.

## 3. Definisi angka (satu sumber kebenaran)

Server mengirim **hitungan bilangan bulat**; klien menghitung persen dengan rumus di bawah. Tidak ada persen yang dikirim server, sehingga tidak ada dua pembulatan berbeda.

- **Pembagi (`total`)** = jumlah rekaman (`records.length`) pada batch yang dihitung = `present + excused + absent + unmarked`. Izin ikut pembagi (anak izin dihitung bukan hadir). Pada sesi `completed`, `unmarked` praktis 0 (`attendance.mjs:113`); pada `draft` (hanya muncul di `latest` per kelompok dan `latestWeek`), `unmarked` ikut pembagi supaya persen sementara tidak menggelembung.
- **Persen** = `pct(n, total) = total > 0 ? Math.floor((200*n + total) / (2*total)) : null` (pembulatan setengah ke atas dengan bilangan bulat, tanpa galat floating point). Setiap kategori memakai pembagi yang sama; jumlah persen antarkategori boleh berbeda 1 dari 100 dan UI tidak boleh mengklaim jumlahnya 100. Cek terhadap mockup: 18/24 -> 75, 2/24 -> 8, 4/24 -> 17 (cocok).
- **Rata-rata kehadiran periode** = rata-rata tertimbang: `pct(summary.present, summary.total)`, yaitu total hadir dibagi total rekaman pada seluruh sesi `completed` yang dihitung di periode. Bukan rata-rata persen mingguan (mockup memakai rata-rata sederhana; angka 82% mockup tidak akan persis sama).
- **`total` = 0** -> tidak ada persen; klien menampilkan keadaan kosong, bukan "0%".
- **Pekan** = pekan kalender Senin-Minggu pada tanggal kalender WIB (`Asia/Jakarta`); sesi dimasukkan ke pekan dari `serviceSessions.date` (string `YYYY-MM-DD`, `access-control.mjs:6` memvalidasinya), sehingga tidak ada pergeseran zona waktu pada sesi. `weeks` = jumlah pekan, berakhir pada pekan yang memuat tanggal hari ini WIB (`asOf`). Pekan tanpa sesi tetap ada di `trend[]` dengan `total: 0`.
- **`summary.childrenCount`** = jumlah `studentId` berbeda pada seluruh batch `completed` yang dihitung di periode (ditentukan di server; `studentId` tidak dikirim). Siswa yang berpindah kelompok dihitung sekali pada rollup. Tidak sama dengan jumlah rekaman.
- **Periode bawaan 6 pekan**, rentang `1..52` (v1: bawaan 12). Nilai lain, non-bilangan bulat, atau parameter ganda -> 400.
- **Hanya sesi `completed` masuk `summary` dan `trend`.** `draft` hanya muncul di `latestWeek` dan `latest` per kelompok, dengan `state` eksplisit. Batang pekan berjalan di grafik: tidak memakai draf (keputusan 7).

## 4. Endpoint dan izin

`GET /api/stage9b2/attendance-summary?weeks=&groupId=&schoolId=` (semua parameter opsional; allowlist ketat, kunci tidak dikenal atau berulang -> 400).
- `weeks`: 1..52, bawaan 6. `groupId`/`schoolId`: mempersempit ke satu kelompok/sekolah **dalam cakupan pemanggil**; di luar cakupan -> 403 (bukan data kosong). Rollup selalu dihitung hanya dari kelompok yang boleh dibaca pemanggil, setelah filter.
- Lewat dispatch portal yang sama (`/api/portal/dispatch/api/stage9b2/...`, `msa-portal-session.mjs:86`); tanpa sesi -> 401; tanpa izin -> 403; gate mati -> 503. Rute baru perlu allowlist parameter sendiri karena `msa-http.mjs:104` menolak query (temuan 5).

### Apa yang sebenarnya ada untuk izin (diverifikasi)
| Mekanisme | Bukti | Cocok untuk dasbor? |
|---|---|---|
| Hibah perangkat Mentor: tepat satu tiga serangkai, wajib bukti perangkat, berakhir pukul 23.59 WIB hari pelayanan | `attendance.mjs:53,55`; `access-control.mjs:41-43`; `msa-mentor-devices.mjs:35`; `device-pairing.mjs:22` | **Tidak**: satu sesi saja, tidak ada riwayat lintas pekan |
| PIC lama: `adminPairingPermissions.grants` (tiga serangkai per sesi), tindakan terbatas `pairing:read/issue/revoke` | `admin-accounts.mjs:5,19,47-49,74` | **Tidak** sebagai-adanya: izin pairing, bukan izin baca absensi; hibah per sesi |
| Superadmin lama (`adminPolicy`): tindakan `accounts:manage` + pairing | `admin-accounts.mjs:13-21` | Tidak ada izin baca absensi tertulis |
| Peran akun MSA `superadmin/admin/pic/volunteer` dengan cakupan `{organizationId, programId, eventId}` | `msa-accounts.mjs:7,25,150` | Cakupan organisasi/program/pelayanan, **tanpa** sekolah/kelompok |
| Peran organisasi `owner/manager/viewer` + hibah pelayanan `events:*` | `msa-core.mjs:5`; `msa-events.mjs:6` | Tidak ada izin absensi; `legacy:read` hanya owner dan `attendanceAccess:false` (`msa-core.mjs:108`) |

**Kesimpulan:** tidak ada aturan yang memberi aktor portal (Admin/PIC/Superadmin/organisasi) hak baca hitungan absensi. P6b harus **membuat izin baru yang eksplisit** (perubahan model otorisasi, wilayah Codex, hanya atas permintaan eksplisit pengguna). Opsi cakupan (keputusan 2):
- **S1 (rekomendasi untuk pilot):** hanya Superadmin aktif (`adminPolicy(...).role==='superadmin'` dengan revisi dicek ulang di transaksi, pola `msa-accounts.mjs:40-52`) membaca seluruh sekolah/kelompok di namespace; selain itu 403. Paling sederhana dan seluruhnya ditegakkan server.
- **S2:** izin baru `attendance:summary:read` pada organisasi; cakupan = gabungan `msaCoreLegacySources[org].scopes` untuk organisasi tempat pemanggil punya izin itu. Membutuhkan pengisian `legacy sources` dan memperluas model peran (lebih besar).
- **S3:** PIC lewat hibah miliknya. Tidak direkomendasikan: hibah per sesi dan bertujuan pairing; menyalahgunakan izin pairing sebagai izin baca.
- **Mentor:** tidak dilayani endpoint ini. Mentor kelompok sendiri sudah melihat daftar namanya di layar absen. Kartu "Absensi terakhir" Mentor disembunyikan (bagian 1).
- Mentor pengganti per sesi dan snapshot riwayat mentor tidak terdampak: endpoint tidak membaca penugasan mentor.
- Tidak ada filter di klien; klien hanya menggambar apa yang dikirim.

## 5. Bentuk response v2

Kunci tingkat atas (allowlist): `schemaVersion`, `asOf`, `period`, `summary`, `latestWeek`, `trend`, `groups`, `suppression`, `notice`. Tidak ada `studentId`, nama siswa, tanggal lahir, wali, atau alamat. Batch lama dapat memuat rekaman dengan ekstra legacy (`name`, `schoolClass`; lihat komentar `attendance.mjs:33-35`), jadi server wajib membangun objek keluaran dari kunci yang diizinkan, bukan menyalin rekaman.

Contoh lengkap (data fiktif; `weeks=6`, `asOf` Jumat 2026-11-06 WIB, tiga kelompok dalam cakupan):

```json
{
  "schemaVersion": 2,
  "asOf": "2026-11-06",
  "period": {"weeks": 6, "from": "2026-09-28", "to": "2026-11-08"},
  "summary": {
    "present": 236, "excused": 22, "absent": 24, "unmarked": 0, "total": 282,
    "sessions": 16, "groupsCounted": 3, "childrenCount": 51,
    "firstSessionDate": "2026-10-02", "lastSessionDate": "2026-11-06"
  },
  "latestWeek": {
    "weekStart": "2026-11-02", "state": "in-progress",
    "completedSessions": 2, "draftSessions": 1,
    "present": 40, "excused": 3, "absent": 4, "unmarked": 4, "total": 51
  },
  "trend": [
    {"weekStart": "2026-09-28", "lastSessionDate": "2026-10-02", "sessions": 3, "present": 40, "excused": 5, "absent": 6, "unmarked": 0, "total": 51},
    {"weekStart": "2026-10-05", "lastSessionDate": "2026-10-09", "sessions": 3, "present": 43, "excused": 4, "absent": 4, "unmarked": 0, "total": 51},
    {"weekStart": "2026-10-12", "lastSessionDate": "2026-10-16", "sessions": 2, "present": 31, "excused": 4, "absent": 4, "unmarked": 0, "total": 39},
    {"weekStart": "2026-10-19", "lastSessionDate": "2026-10-23", "sessions": 3, "present": 44, "excused": 3, "absent": 4, "unmarked": 0, "total": 51},
    {"weekStart": "2026-10-26", "lastSessionDate": "2026-10-30", "sessions": 3, "present": 45, "excused": 3, "absent": 3, "unmarked": 0, "total": 51},
    {"weekStart": "2026-11-02", "lastSessionDate": "2026-11-06", "sessions": 2, "present": 33, "excused": 3, "absent": 3, "unmarked": 0, "total": 39}
  ],
  "groups": [
    {
      "groupId": "g-hosea", "groupName": "Hosea", "schoolId": "sch-kasih", "schoolName": "SD Kasih Bangsa",
      "summary": {"present": 106, "excused": 9, "absent": 11, "unmarked": 0, "total": 126, "sessions": 6},
      "latest": {"serviceSessionId": "ss-2026-11-06-kasih", "date": "2026-11-06", "state": "completed", "present": 18, "excused": 2, "absent": 1, "unmarked": 0, "total": 21, "suppressed": false},
      "trend": [
        {"date": "2026-10-02", "present": 17, "excused": 2, "absent": 2, "unmarked": 0, "total": 21, "suppressed": false},
        {"date": "2026-10-09", "present": 18, "excused": 1, "absent": 2, "unmarked": 0, "total": 21, "suppressed": false},
        {"date": "2026-10-16", "present": 16, "excused": 2, "absent": 3, "unmarked": 0, "total": 21, "suppressed": false},
        {"date": "2026-10-23", "present": 18, "excused": 1, "absent": 2, "unmarked": 0, "total": 21, "suppressed": false},
        {"date": "2026-10-30", "present": 19, "excused": 1, "absent": 1, "unmarked": 0, "total": 21, "suppressed": false},
        {"date": "2026-11-06", "present": 18, "excused": 2, "absent": 1, "unmarked": 0, "total": 21, "suppressed": false}
      ]
    },
    {
      "groupId": "g-yunus", "groupName": "Yunus", "schoolId": "sch-kasih", "schoolName": "SD Kasih Bangsa",
      "summary": {"present": 91, "excused": 9, "absent": 8, "unmarked": 0, "total": 108, "sessions": 6},
      "latest": {"serviceSessionId": "ss-2026-11-06-kasih", "date": "2026-11-06", "state": "completed", "present": 15, "excused": 1, "absent": 2, "unmarked": 0, "total": 18, "suppressed": false},
      "trend": [
        {"date": "2026-10-02", "present": 14, "excused": 2, "absent": 2, "unmarked": 0, "total": 18, "suppressed": false},
        {"date": "2026-10-09", "present": 15, "excused": 2, "absent": 1, "unmarked": 0, "total": 18, "suppressed": false},
        {"date": "2026-10-16", "present": 15, "excused": 2, "absent": 1, "unmarked": 0, "total": 18, "suppressed": false},
        {"date": "2026-10-23", "present": 16, "excused": 1, "absent": 1, "unmarked": 0, "total": 18, "suppressed": false},
        {"date": "2026-10-30", "present": 16, "excused": 1, "absent": 1, "unmarked": 0, "total": 18, "suppressed": false},
        {"date": "2026-11-06", "present": 15, "excused": 1, "absent": 2, "unmarked": 0, "total": 18, "suppressed": false}
      ]
    },
    {
      "groupId": "g-maleakhi", "groupName": "Maleakhi", "schoolId": "sch-harapan", "schoolName": "SD Harapan Baru",
      "summary": {"present": 39, "excused": 4, "absent": 5, "unmarked": 0, "total": 48, "sessions": 4},
      "latest": {"serviceSessionId": "ss-2026-11-06-harapan", "date": "2026-11-06", "state": "draft", "present": 7, "excused": 0, "absent": 1, "unmarked": 4, "total": 12, "suppressed": false},
      "trend": [
        {"date": "2026-10-02", "present": 9, "excused": 1, "absent": 2, "unmarked": 0, "total": 12, "suppressed": false},
        {"date": "2026-10-09", "present": 10, "excused": 1, "absent": 1, "unmarked": 0, "total": 12, "suppressed": false},
        {"date": "2026-10-23", "present": 10, "excused": 1, "absent": 1, "unmarked": 0, "total": 12, "suppressed": false},
        {"date": "2026-10-30", "present": 10, "excused": 1, "absent": 1, "unmarked": 0, "total": 12, "suppressed": false}
      ]
    }
  ],
  "suppression": {"threshold": 3, "suppressedCells": 0},
  "notice": null
}
```

Pemeriksaan konsistensi contoh: jumlah `groups[].summary` = `summary` (236/22/24/282); jumlah `trend[]` = `summary`; `sessions` 16 = 6+6+4 sesi `completed`; rata-rata periode `pct(236, 282)` = 84; persen tren: 78, 84, 79, 86, 88, 85; `latestWeek` `pct(40, 51)` = 78 dan memuat draf Maleakhi sehingga `unmarked: 4` ikut pembagi. Maleakhi tidak punya sesi pada 16 Okt (tidak ada baris), pekan itu `total` 39.

### Aturan bentuk
- `trend[]` selalu berisi tepat `weeks` entri, urut dari yang terlama. Pekan tanpa sesi `completed` yang boleh dihitung: hitungan 0, `total: 0`, `lastSessionDate: null`, `sessions: 0` (klien tidak menggambar batang).
- `latestWeek`: pekan terbaru di periode yang punya batch apa pun (selesai atau draf); `state` `completed` bila tanpa draf, `in-progress` bila ada draf; `null` bila periode kosong. Hanya tempat `draft` (termasuk draf akibat koreksi, bagian 6) memengaruhi angka.
- `groups[].latest`: sesi terbaru kelompok di periode (selesai atau draf), `null` bila tidak ada. `groups[].trend`: hanya sesi `completed` per kelompok, urut tanggal.
- Tidak ada `programName`/label organisasi pada response (temuan 3). Tidak ada `deltaPresentVsPrevious`/`averagePresentLast3` (di v1): keduanya turunan dari `trend[]` dan klien menghitungnya dengan rumus bagian 3 (selisih hitungan dua sesi berturut-turut; rata-rata tiga sesi sebagai `Math.floor((2*jumlah + 3) / 6)`), supaya tidak ada dua sumber angka.
- Ketika periode kosong: `summary` berhitungan 0, `firstSessionDate`/`lastSessionDate` `null`, `trend` berisi pekan kosong, `groups` tetap memuat kelompok dalam cakupan dengan `latest: null`, dan `notice` berisi kalimat Indonesia ("Belum ada absensi pada periode ini") atau `null`.

## 6. Perlakuan koreksi (direvisi dari v1)

Dokumen batch selalu versi terbaru; versi lama ada di `attendanceHistory` (`attendance.mjs:125-128`); agregat tidak membaca `attendanceHistory`. **Tetapi** `correct` mengembalikan batch ke `state: 'draft'` dengan `finalizedAt: null` (`attendance.mjs:120`; tes `tests/emulator/stage2-concurrency.test.mjs:82-83`). Akibat pada agregat:
- Sesi yang sedang dikoreksi keluar dari `summary`/`trend`/`groups[].trend` (karena bukan `completed`) dan muncul di `latestWeek`/`latest` sebagai `draft`, sampai diselesaikan ulang dengan `finalize`. Angka hitungan yang dimunculkan adalah nilai terbaru hasil koreksi, bukan baseline.
- Dari dokumen batch saja, draf akibat koreksi tidak dapat dibedakan dari draf biasa (hanya `attendanceHistory` yang membedakan). Kontrak v2 **tidak** membedakan keduanya; keduanya dihitung dalam `draftSessions`.
- Respons tidak menampilkan jejak koreksi.
- Perilaku ini dapat merupakan keputusan model absensi (pemilik: Codex). Pilihan di keputusan 6.

## 7. Privasi dan sel kecil

- Allowlist kunci pada setiap tingkat (bagian 5). Tes isi response menegaskan daftar kunci yang diizinkan (bukan membuang kunci terlarang), termasuk fixture dengan rekaman legacy yang memuat `name`/`schoolClass`.
- **Ambang sel kecil tetap usulan 3 (keputusan pengguna).** Sel = satu batch (satu kelompok pada satu sesi) dengan `total` < ambang. Untuk sel itu server mengirim `suppressed: true`, **mengosongkan semua hitungan** (`present`, `excused`, `absent`, `unmarked` bernilai `null`) dan tetap mengirim `total`. (v1 hanya menyembunyikan izin/tidak hadir; dengan `present` + `total` terkirim, sisanya dapat dihitung, jadi v2 menyembunyikan seluruh hitungan sel.)
- **Rollup dan tren tidak boleh membuka sel kecil lewat pengurangan.** Aturan: sel yang tersembunyi **tidak ikut** `summary`, `latestWeek`, `trend`, `groups[].summary`, maupun `childrenCount`. Dengan begitu `summary` dikurangi jumlah kelompok yang terlihat tidak pernah menghasilkan hitungan sel tersembunyi. Server mengirim `suppression.suppressedCells` (hanya bilangan, tanpa identitas); `total` sel kecil tidak masuk jumlah mana pun. Penyaringan `groupId`/`schoolId` atau `weeks` yang berbeda tidak mengubah keputusan, karena penyembunyian ditentukan per sel (data sel), bukan per permintaan.
- Contoh sel tersembunyi: `{"date":"2026-10-23","present":null,"excused":null,"absent":null,"unmarked":null,"total":2,"suppressed":true}`.
- Aturan sel kecil berlaku untuk semua pemanggil (tidak ada jalur Mentor di endpoint ini, jadi pengecualian "mentor kelompok sendiri" di v1 tidak diperlukan).
- Tidak ada ekspor baru dan tidak ada perubahan `firestore.rules`.

## 8. Biaya baca Firestore (perkiraan, belum diukur; diperbarui untuk rollup)

Rollup dan `childrenCount` dihitung **di memori** dari dokumen batch yang sama; tidak menambah jumlah pembacaan dibandingkan v1. Rancangan baca: (1) `serviceSessions` pada rentang `date` jendela periode, disaring ke sekolah/kelompok dalam cakupan (S dokumen; `service-calendar.mjs:25` memuat seluruh koleksi ini, jadi indeks rentang `date` perlu diperiksa saat P6b); (2) batch `sessions` per `serviceSessionId` (kueri persamaan sudah dipakai di `attendance.mjs:66`; versi `in` dipecah per batas operator, belum diverifikasi di emulator) (B dokumen, B ≤ S x kelompok per sesi); (3) dokumen `schools`/`groups` untuk nama (sekitar 2G, G kelompok) dan dokumen izin (jumlah kecil). Total sekitar S + B + 2G + O.
- Contoh: 10 kelompok x 6 pekan = 60 batch; sesi bersama per sekolah membuat S ≤ 60, jadi ≤ sekitar 140 pembacaan per muat (v1: 10 x 12 = 240).
- Batas atas: 52 pekan x 20 kelompok: S ≤ 1.040, B ≤ 1.040, sekitar 2.100 pembacaan (sama dengan v1).
- Memori sementara: hingga 1.040 dokumen batch x maks. 300 rekaman (`attendance.mjs:24`) = sekitar 312.000 objek rekaman; tidak ditahan: server hanya menyimpan penghitung dan `Set` `studentId` untuk `childrenCount` (maks. sekitar 6.000 id untuk 20 kelompok), lalu membuang rekaman.
- Mitigasi: `weeks` ≤ 52, kelompok dalam permintaan ≤ 20 (lebih -> 400, minta pilih sekolah/kelompok), batas pembacaan keras (mis. 2.500 dokumen -> 413), baca dalam satu transaksi baca-saja agar tidak mencampur kondisi sebelum/sesudah `finalize`, tanpa polling di klien (muat sekali per buka halaman dan saat periode diganti). Rollup untuk cakupan lebih dari 20 kelompok membutuhkan penghitung pra-agregat (tidak diusulkan sekarang).

## 9. Rencana tes P6b (diperbarui)

Otorisasi: tanpa sesi -> 401; aktor tanpa izin dasbor -> 403 (peran salah); `groupId`/`schoolId` di luar cakupan -> 403 (bukan data kosong); aktor sah -> 200; kredensial perangkat Mentor / cookie Mentor tidak diterima endpoint ini; gate mati -> 503; setiap peran yang diklaim punya cakupan diuji (S1: Superadmin lolos, PIC/Admin/Volunteer ditolak).
Parameter: `weeks` 0, 53, `abc`, `6.5`, ganda -> 400; tanpa `weeks` -> bawaan 6 dan `period.weeks === 6`; kunci query tidak dikenal -> 400; kelompok > 20 atau pembacaan > batas -> 400/413.
Isi dan rollup: allowlist kunci pada setiap tingkat (termasuk fixture dengan rekaman legacy `name`/`schoolClass` dan tidak ada `studentId`); keempat hitungan selalu ada; jumlah `groups[].summary` = `summary`; jumlah `trend` = `summary`; `summary.total` = pembagi dan tidak memuat `unmarked` untuk sesi `completed`; `childrenCount` memakai siswa berbeda (siswa yang pindah kelompok dihitung sekali); `draft` tidak masuk `summary`/`trend` tetapi masuk `latestWeek` dengan `unmarked` ikut `total`; pekan tanpa sesi -> entri `total: 0`; batas pekan (Minggu malam vs Senin) dan `asOf` WIB; `trend` selalu `weeks` entri.
Pembagi/persen: fixture yang menghasilkan 18/2/4 dari 24 -> klien 75/8/17; kasus setengah (mis. 1/8 -> 13) dan `total` 0 pada tes rumus klien (tes unit modul rumus `pct`); rata-rata periode tertimbang berbeda dari rata-rata persen pada fixture yang total antarpekannya tidak sama.
Sel kecil: kelompok 1 dan 2 siswa -> `suppressed:true`, hitungan `null`, tidak ikut `summary`/`trend`/`childrenCount`; uji pengurangan: `summary` - jumlah kelompok terlihat tidak mengungkap sel tersembunyi, juga dengan `groupId` berbeda; ambang tepat (total 3 tidak tersembunyi, 2 tersembunyi).
Koreksi: sesi `completed` yang dikoreksi menjadi `draft` -> keluar dari `trend`, masuk `draftSessions`/`latestWeek`, angka memakai nilai terbaru (bukan baseline); setelah `finalize` ulang masuk `trend` lagi; tidak ada pembacaan `attendanceHistory` (spy).
Kosong: periode tanpa sesi -> `trend` berisi pekan kosong, `latestWeek: null`, `latest: null`. Semua data fiktif, namespace `test-*`, port terisolasi.

## 10. Keputusan yang dibutuhkan dari pengguna

1. **Setujui kontrak v2** (atau minta perubahan). Rekomendasi: setujui, dengan keputusan 2-11 di bawah.
2. **Model izin dasbor** (menghalangi P6b, karena tidak ada izin baca absensi untuk aktor portal; bagian 4): S1 hanya Superadmin untuk pilot; S2 izin organisasi baru lewat `legacy sources`; S3 PIC lewat hibah. **Rekomendasi: S1**, lalu S2 bila Admin non-Superadmin harus melihat dasbor. Setuju bahwa Mentor tidak dilayani endpoint ini dan kartu "Absensi terakhir" Mentor disembunyikan.
3. **Kategori:** A (empat kategori termasuk "Tidak hadir") atau B (gabung ke "Belum"). **Rekomendasi: A.** Server tetap mengirim empat hitungan.
4. **Periode:** bawaan 6 pekan, rentang 1..52. **Rekomendasi: setuju.**
5. **Definisi persen:** pembagi = total rekaman (izin ikut pembagi, `unmarked` ikut pembagi pada draf), pembulatan setengah ke atas bilangan bulat, server kirim hitungan dan klien hitung persen, rata-rata periode tertimbang `pct(Σhadir, Σtotal)`, `childrenCount` = siswa berbeda pada periode. **Rekomendasi: setuju.** Catat bahwa 82% dan 148 anak di mockup tidak akan persis muncul.
6. **Sesi yang dikoreksi kembali ke draf** (`attendance.mjs:120`): (A) terima dan hitung sebagai draf sampai diselesaikan ulang (**rekomendasi untuk P6b**; tidak mengubah model absensi); (B) minta Codex menilai apakah koreksi seharusnya mempertahankan `completed` (perubahan model absensi, hanya atas permintaan eksplisit); (C) baca `attendanceHistory` untuk membedakan (biaya baca bertambah, melanggar prinsip v1). Rekomendasi tambahan: tanyakan ke pemilik model absensi apakah perilaku ini disengaja.
7. **Batang pekan berjalan:** tren hanya sesi selesai (**rekomendasi**; pekan berjalan ditampilkan di blok `latestWeek` dengan label "sementara") atau sertakan pekan berjalan berdraf pada batang terakhir bertanda "sementara".
8. **Ambang sel kecil 3** dan aturan sel tersembunyi tidak ikut rollup/tren. **Rekomendasi: ambang 3, aturan seperti bagian 7** (ambang dapat dinaikkan; ambang rendah memberi perlindungan terbatas pada kelompok kecil).
9. **Label program "Goes to School":** sembunyikan (**rekomendasi**) sampai ada pemetaan organisasi/program ke sekolah/kelompok (perubahan model data, wilayah Codex), atau minta pemetaan itu dibuat lebih dulu.
10. **D4 Volunteer tetap ditunda**; tab/kartu Volunteer dan kartu "Volunteer bertugas" disembunyikan (bukan diisi contoh). Panel tren "Per sekolah" dikerjakan klien dari `groups[]` (tanpa kolom server baru). **Rekomendasi: setuju.**
11. **Aturan hitung "Pelayanan minggu ini"** (kartu Beranda Admin; sumber `GET /api/stage9b1/calendar` dengan `status=all`): apakah pelayanan "Dibatalkan" ikut dihitung, dan apakah draf ikut. **Rekomendasi:** hitung terbit + draf, tidak termasuk dibatalkan.

## 11. Perubahan dari v1

| Butir | v1 | v2 | Alasan |
|---|---|---|---|
| Rollup tingkat program | Tidak ada (hanya `groups[]`) | `summary`, `latestWeek`, `trend[]` gabungan, tunduk pada cakupan dan sel kecil | Mockup D3/D11 |
| Periode | `weeks` bawaan 12 | Bawaan 6, rentang 1..52 | Mockup "6 pekan" |
| Kategori | `present`/`excused`/`absent`/`unmarked` tersirat | Empat hitungan selalu ada; opsi tampilan A/B | Mockup hanya tiga kategori |
| Persen | Tidak didefinisikan; `deltaPresentVsPrevious`, `averagePresentLast3` dari server | Server hanya hitungan; rumus `pct` klien; rata-rata tertimbang; dua kolom turunan dihapus | Satu sumber angka |
| Tren | Per kelompok, `present`+`total` | Per kelompok dengan empat hitungan + `suppressed`; tren gabungan per pekan | Rollup dan sel kecil |
| Bentuk response | `periodWeeks`, `groups`, `sessionsCounted`, `notice` | `schemaVersion`, `asOf`, `period`, `summary`, `latestWeek`, `trend`, `groups`, `suppression`, `notice` (`periodWeeks` -> `period.weeks`, `sessionsCounted` -> `summary.sessions`) | Struktur rollup |
| Izin/cakupan | "Dugaan" memakai `canReadRoster`/Stage 9B.2 | Terverifikasi: tidak ada izin baca absensi untuk aktor portal; izin baru wajib (S1/S2/S3) | Bagian 4 |
| Koreksi | "Langsung tercermin" | Koreksi mengembalikan batch ke `draft`; sesi keluar dari agregat sampai `finalize` ulang | `attendance.mjs:120` dan tes |
| Sel kecil | Sembunyikan izin/tidak hadir untuk Admin/PIC, `total` tetap | Semua hitungan sel disembunyikan untuk semua pemanggil; sel tidak ikut rollup/tren | Cegah pengurangan |
| Biaya baca | ~2N | S + B + 2G + O; rollup tanpa baca tambahan; batas baca keras | Rollup di memori |
| Rute | "Parameter query" tanpa catatan | Rute perlu allowlist sendiri (`msa-http.mjs:104` menolak query) | Temuan 5 |
| Mockup D4/Volunteer | "Tidak diketahui" | Diverifikasi tidak ada model; angka dirinci tidak dapat dipenuhi | Bagian 1 |
| Kartu Beranda | Tidak dibahas | Dipetakan ke sumber (kalender, dashboard) atau disembunyikan | Bagian 1 |
| Rencana tes | Otorisasi, isi, draf, koreksi, sel kecil | Ditambah rollup, pembagi/persen, kategori, pengurangan sel kecil, pekan/WIB, periode kosong | Bagian 9 |

## Kontrak yang berubah
Tidak ada kontrak aktif yang berubah (dokumen saja; tidak ada kode, `id`, `name`, `data-*`, rute, atau teks tes yang disentuh). Kontrak **usulan** v2 berbeda dari v1 pada butir-butir tabel bagian 11; `GET /api/stage9b2/attendance-summary` belum ada di backend.

## Kebutuhan integrasi
- Versi cache `sw.js`: tidak naik.
- Modul baru di `server.mjs`: tidak; P6b menambah rute di `backend/msa-http.mjs` (blok `stage9b2`, atau gate sendiri) dan modul agregasi di `backend/`, serta izin baru sesuai keputusan 2 (wilayah Codex, atas permintaan eksplisit pengguna). Dispatch portal tidak perlu diubah (`msa-portal-session.mjs:86` sudah memuat awalan).
- Baris indeks `PROJECT_STATUS.md` yang disarankan: "P6a v2 (2026-11-13): usulan kontrak agregat dasbor kehadiran direvisi (rollup, definisi persen, 4 kategori, izin baru wajib); menunggu keputusan pengguna; menggantikan v1."

## Verifikasi aktual
- Dijalankan: `git rev-parse --short HEAD` (329603b), `git branch --show-current`; `pdftotext -layout` pada kedua PDF mockup; `pdftoppm` 60 dpi (D3, hlm. 3) dan 50 dpi (D11, hlm. 4) ke `/tmp/claude-0/p6a-v2/` lalu dilihat; pembacaan `backend/attendance.mjs`, `access-control.mjs`, `msa-http.mjs`, `msa-portal-session.mjs`, `msa-scheduling.mjs`, `msa-calendar.mjs`, `msa-core.mjs`, `msa-events.mjs`, `msa-accounts.mjs`, `admin-accounts.mjs`, `device-pairing.mjs`, `msa-mentor-devices.mjs`, `msa-mentor-session.mjs`, dan `tests/emulator/stage2-concurrency.test.mjs:78-90`; pencarian `grep` untuk "program", "volunteer", slot/kuota.
- **Tes tidak dijalankan** (belum ada kode; larangan menjalankan server/emulator/tes browser pada tugas ini).
- Belum diverifikasi: perilaku batas operator `in` dan kebutuhan indeks komposit Firestore untuk kueri rentang `date` + `schoolId`; ukuran pembacaan nyata; halaman Mentor 1-2 PDF hanya dibaca sebagai teks (tidak dirender); `msa-visual`/`ui/` tidak dibaca; apakah `correct` yang mengembalikan `draft` disengaja.

## Risiko dan pertanyaan terbuka
- Tanpa izin baru (keputusan 2) endpoint tidak punya aktor yang sah; ini blok sebenarnya P6b, bukan bentuk response.
- Sel kecil dengan ambang 3 memberi perlindungan terbatas; kelompok kecil sering terjadi pada pilot.
- Dua model organisasi paralel (`msaOrganizations` di `msa-accounts.mjs:63` dan `msaCoreOrganizations` di `msa-core.mjs`) dan dua model jadwal (`serviceSessions` legacy dan `msaServiceEvents`) tanpa kunci penghubung; pemetaan absensi ke program menunggu pekerjaan data terpisah.

## Serah terima
- Penulis tugas dan status giliran: Claude (worker Sonnet), selesai; menunggu keputusan pengguna.
- Baseline commit: 329603b; lingkup/path tugas: hanya `docs/status/2026-11-13-claude-p6a-v2-rancangan-endpoint-dasbor.md`.
- Perubahan lokal milik tugas lain yang dipertahankan: tidak ada yang disentuh (v1, `PROJECT_STATUS.md`, kode, dan tes tidak disunting; tidak ada git add/commit/push/checkout/stash/reset).
- Pekerjaan tersisa: keputusan pengguna bagian 10; P6b (Codex, write, atas permintaan eksplisit) setelah persetujuan, termasuk izin baru; P6c (Sonnet atau Antigravity) setelah P6b terintegrasi. Tidak ada commit, push, merge, atau deploy.
- Agen penerima membaca ulang status, diff dan isi berkas terbaru sesuai `AGENTS.md` sebelum mulai menulis.

### Untuk sesi lokal (laptop) yang melanjutkan
Dokumen ini dibuat di sesi cloud pada branch `ccr-32dcad08-gdzv0f` (basis `329603b`), terpisah dari workspace lokal. Branch itu hanya berisi satu commit dokumen ini di atas `329603b`; tidak ada perubahan kode.
1. Ambil tanpa mengganggu pekerjaan lokal: `git fetch origin ccr-32dcad08-gdzv0f`, lalu baca dengan `git show origin/ccr-32dcad08-gdzv0f:docs/status/2026-11-13-claude-p6a-v2-rancangan-endpoint-dasbor.md`. Membawanya ke branch lokal (`git cherry-pick` atau merge) hanya atas perintah pengguna.
2. Dokumen v1 (`2026-11-12-claude-p6a-...`) tidak diubah dan kini digantikan v2 ini.
3. Langkah berikutnya: pengguna menjawab keputusan bagian 10 (terutama 2: model izin, 3: kategori status, 6: koreksi kembali ke draf). Keputusan 6 perlu dinilai Codex karena menyangkut model absensi, bukan hanya dasbor.
4. Setelah keputusan: P6b oleh Codex (izin baca absensi portal yang baru, endpoint, tes otorisasi dan isi response), disarankan tinjauan adversarial sebelum integrasi; lalu P6c (tampilan) oleh Claude.
5. Pekerjaan yang tidak terkait dan tetap terbuka: sisa cutover P5-E (Codex), lihat `2026-11-12-claude-p5e-cutover-bagian-1.md`.

## Untuk peninjau
- Fokus yang diminta: kebenaran klaim izin (bagian 4), perilaku koreksi (`attendance.mjs:120`), aturan sel kecil terhadap pengurangan, dan konsistensi contoh JSON dengan rumus bagian 3.
- Diff: hanya berkas ini (satu commit di `ccr-32dcad08-gdzv0f` di atas `329603b`); baca bersama v1.

## Usulan commit
Summary: docs(status): usulan P6a v2 kontrak API agregat dasbor kehadiran
Description: Merevisi v1 agar cocok dengan mockup D3/D4/D11: rollup dan tren gabungan, definisi persen dan pembagi, bawaan 6 pekan, opsi empat kategori. Memverifikasi bahwa tidak ada izin baca absensi untuk aktor portal, bahwa koreksi mengembalikan batch ke draf, dan bahwa tidak ada model Volunteer atau tautan program-absensi. Dokumen saja, tanpa perubahan kode; produksi NO-GO.

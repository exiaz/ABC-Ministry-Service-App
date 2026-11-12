# P6a: usulan kontrak API agregat dasbor kehadiran (Claude, dokumen saja)

Agen: Claude (orkestrator, dikerjakan sendiri, tanpa worker) · Branch: chore/pre-commit-hook · Tanggal: 2026-11-12
Status: USULAN, menunggu persetujuan pengguna. Tidak ada kode yang diubah. Produksi: NO-GO

## 1. Apa yang diminta layar (dan apa yang tidak ada)
Sumber: `ui/absen-data.js` (data contoh layar absen) dan BRIEF 3.8 (D3 Anak, D4 Volunteer, D11 desktop). **PDF mockup D3/D4/D11 belum saya buka**; daftar angka di bawah ditarik dari prototipe `ui/absen*.js`, jadi harus dicocokkan dengan PDF sebelum P6c.

| Angka di desain | Dapat dipenuhi data sekarang? |
|---|---|
| Hitungan hadir / izin / tidak hadir / belum ditandai untuk satu sesi | Ya: `records[].status` di dokumen batch |
| Total siswa pada sesi | Ya: `records.length` |
| Hadir minggu-minggu sebelumnya (tren) | Ya: dokumen batch `completed` per sesi |
| Selisih dengan minggu lalu, rata-rata 3 minggu | Ya: dihitung server dari tren |
| Ulang tahun, usia | **Tidak boleh**: data privat (tanggal lahir), di luar dasbor |
| Nama siswa per baris | **Tidak**: dasbor hanya hitungan dan nama kelompok |
| Peringkat siswa, "siswa sering absen" | **Tidak**: butuh baris per siswa lintas sesi |
| Data D4 Volunteer (jam pelayanan, dsb.) | **Tidak diketahui**: belum diperiksa di PDF; tidak ada model data jam pelayanan di backend |

## 2. Model data yang dipakai (diverifikasi di `backend/attendance.mjs`)
- Batch absensi: koleksi `sessions`, satu dokumen per (`serviceSessionId`, `groupId`), memuat `schoolId`, `groupId`, `serviceSessionId`, `state` (`draft`|`completed`), `revision`, `finalizedAt`, `records[]` (`studentId`, `status` ∈ `present|excused|absent|unmarked`).
- Tanggal sesi: koleksi `serviceSessions` (`date`, `schoolId`, `groupIds`). Dokumen batch tidak menyimpan tanggal.
- Koreksi (`correct`) menimpa `records` pada dokumen batch yang sama dan menulis versi lama ke `attendanceHistory`. **Dokumen batch selalu versi terbaru**, jadi agregat membaca `sessions` saja dan tidak menyentuh `attendanceHistory`.

## 3. Endpoint usulan
`GET /api/stage9b2/attendance-summary` (lewat dispatch portal yang sama dengan dasbor Stage 9B.2, `/api/portal/dispatch/...`).

Parameter query (semua opsional kecuali disebut):
- `groupId`: satu kelompok dalam cakupan pemanggil. Tanpa parameter: seluruh kelompok dalam cakupannya.
- `weeks`: bilangan bulat 1..52, bawaan 12.
- `schoolId`: wajib bila pemanggil punya cakupan beberapa sekolah.

Response (hanya hitungan, nama kelompok, tanggal sesi):
```json
{
  "periodWeeks": 12,
  "groups": [{
    "groupId": "…", "groupName": "Hosea", "schoolName": "…",
    "latest": {"serviceSessionId":"…","date":"2026-11-08","state":"completed","present":18,"excused":2,"absent":1,"unmarked":0,"total":21},
    "trend": [{"date":"2026-10-25","present":19,"total":21}],
    "deltaPresentVsPrevious": 2,
    "averagePresentLast3": 19
  }],
  "sessionsCounted": 11,
  "notice": null
}
```
Hanya sesi `completed` masuk `trend`. Sesi `draft` terbaru boleh dilaporkan di `latest` dengan `state:"draft"` (hitungan sementara, jangan digabung ke tren).

## 4. Izin dan cakupan (ditegakkan di server)
- Wajib sesi portal valid; tanpa sesi = 401, peran/cakupan salah = 403, kelompok di luar cakupan = 403 (bukan data kosong).
- Cakupan memakai aturan yang sama dengan `canReadRoster`/Stage 9B.2 (penugasan mentor per kelompok, cakupan sekolah/kelompok Admin/PIC, Superadmin penuh). **Dugaan, belum diverifikasi**: modul portal dan dispatch Stage 9B.2 sudah menyaring per peran; P6b harus mencocokkan kode persisnya dan menambah tes untuk tiap peran.
- Mentor hanya melihat kelompok yang ditugaskan; mentor pengganti hanya untuk sesi penggantinya. Tidak ada filter yang dilakukan di klien.

## 5. Privasi
- Response tidak memuat `studentId`, nama siswa, tanggal lahir, wali, atau alamat. Hanya angka agregat, `groupName`, `schoolName`, tanggal sesi. Tes isi response wajib menegaskan daftar kunci yang diizinkan (allowlist), bukan membuang kunci terlarang.
- **Sel kecil:** kelompok dengan `total` < 3 siswa tidak menampilkan pecahan izin/tidak hadir untuk pemanggil yang bukan mentor kelompok itu (mencegah identifikasi satu anak). Mentor kelompok sendiri sudah melihat daftar nama di layar absen, jadi aturan ini berlaku pada rangkuman lintas kelompok untuk Admin/PIC saja. `total` tetap dikirim.
- Tidak ada ekspor baru dan tidak ada perubahan `firestore.rules`.

## 6. Perlakuan koreksi
Agregat membaca versi terbaru batch. Sesi yang dikoreksi setelah selesai langsung tercermin; histori koreksi tidak dibaca, tidak diubah. Response tidak menampilkan jejak koreksi.

## 7. Biaya baca Firestore (perkiraan, belum diukur)
Untuk N sesi `completed` pada kelompok dalam cakupan: sekitar N dokumen `sessions` + N dokumen `serviceSessions` (untuk tanggal) ≈ 2N pembacaan. Contoh: 10 kelompok × 12 pekan ≈ 240 pembacaan per muat; batas 52 pekan × 20 kelompok ≈ 2.080. Mitigasi: batasi `weeks` ≤ 52 dan jumlah kelompok ≤ 20 per permintaan (413/400 di atasnya), baca dengan `getAll`, tanpa polling di klien (muat sekali per buka halaman). Ukuran dokumen batch hingga 300 rekaman tidak menambah jumlah pembacaan.

## 8. Rencana tes (P6b)
Otorisasi: tanpa sesi → 401; mentor kelompok lain → 403; Admin cakupan salah → 403; mentor sah → 200. Isi: allowlist kunci response; hitungan benar untuk sesi tanpa/dengan koreksi (nilai terbaru, bukan baseline); `draft` tidak masuk tren; sesi tanpa data → `trend: []` dan `latest: null`; kelompok 1 siswa (sel kecil); `weeks` di luar 1..52 → 400; tidak ada pembacaan `attendanceHistory` (spy). Data fiktif saja.

## 9. Keputusan yang dibutuhkan dari pengguna
1. Setujui kontrak di atas (atau minta perubahan).
2. Setuju D4 Volunteer **ditunda** sampai ada model data jam pelayanan (tidak ada di backend).
3. Setuju aturan sel kecil (ambang 3) atau tentukan ambang lain.

## Serah terima
P6b (Codex, write) menyusul setelah persetujuan; P6c (Sonnet atau Antigravity) setelah P6b terintegrasi. Dokumen ini tidak mengubah kode; tidak ada commit, push, merge, deploy.

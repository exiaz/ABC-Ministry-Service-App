import {msaFetch,resumeMsaSession} from './msa-session.js';
import {msaBrand} from './msa-brand.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),labels={ready:'Siap untuk lingkup diperiksa',review:'Perlu ditinjau',blocked:'Terblokir'};
$('migration-brand').innerHTML=msaBrand();let token='',portal='',busy=false;
// Plain wording per server code; an unknown code keeps the server text.
const words={
  'unscoped-provider':{reason:'UID di provider login belum punya pasangan di namespace ini. Bisa jadi berasal dari namespace tes lain.',remediation:'Periksa realm/asal datanya. Jangan anggap akun ini orphan di operasional, dan jangan buat peran otomatis.'},
  'owner-conflict':{reason:'Penanda Owner dan akun Superadmin aktif tidak cocok.',remediation:'Cocokkan kembali UID pemilik yang sama lewat prosedur tepercaya. Jangan buat Owner baru.'},
  'legacy-policy':{reason:'Peran, tindakan atau cakupan akun legacy tidak valid.',remediation:'Tinjau aturan di server. Jangan menambah hak lewat username.'},
  'legacy-conflict':{reason:'UID akun legacy bertentangan dengan provider atau akun personal, atau tidak ditemukan.',remediation:'Periksa UID asli dan asal datanya. Jangan merge (gabungkan) otomatis.'},
  'retained-denial':{reason:'Akses ini sudah ditutup (nonaktif, dicabut atau kedaluwarsa) dan tetap ditolak.',remediation:'Biarkan tetap ditolak. Jangan pulihkan akses lewat cutover atau rollback.'},
  'unenrolled':{reason:'Akun lama ini belum punya username terverifikasi.',remediation:'Pemilik login lama perlu login ulang (reautentikasi) lewat proses A2.1 yang tepercaya.'},
  'legacy-binding':{reason:'Tautan username akun legacy tidak konsisten.',remediation:'Tinjau registry, tautan dan revisinya tanpa mengganti UID atau izin.'},
  'legacy-scope':{reason:'Grant PIC tidak cocok dengan izin pairing.',remediation:'Cocokkan tindakan dan cakupan di server. Jangan perluas izin.'},
  'legacy-preserved':{reason:'UID, peran dan tautan akun legacy konsisten.',remediation:'Pertahankan UID, kata sandi, tindakan dan scope yang sama.'},
  'recovery-lock':{reason:'Akun terkunci oleh recovery lock yang belum dibereskan.',remediation:'Biarkan lock terpasang. Operator tepercaya harus memeriksa hasil di provider dan database.'},
  'personal-binding':{reason:'UID provider, registry dan akun personal saling bertentangan.',remediation:'Cocokkan UID dan tautannya dengan bukti independen.'},
  'identity-pending':{reason:'Verifikasi identitas atau penyiapan akun belum selesai.',remediation:'Selesaikan tinjauan secara terpisah. Jangan beri izin lewat migrasi.'},
  'personal-preserved':{reason:'Akun personal aktif, terverifikasi dan cocok dengan registry.',remediation:'Pertahankan UID, peran, status dan epoch.'},
  'role-shape':{reason:'Data role/scope tidak lengkap atau tidak cocok dengan katalog.',remediation:'Tinjau struktur dan kewenangan peran di server sebelum cutover.'},
  'username-conflict':{reason:'Data registry username tidak baku, ganda atau menunjuk akun yang salah.',remediation:'Periksa keunikan (tanpa membedakan huruf besar/kecil) dan UID tujuan. Jangan timpa klaim username yang ada.'},
  'unique-username':{reason:'Username terdaftar unik dan menunjuk akun yang benar.',remediation:'Jaga keunikan saat transaksi dan pertahankan UID asli.'},
  'possible-duplicate':{reason:'Ada profil dengan nama atau nomor yang mirip. Ini bukan bukti orang yang sama.',remediation:'Periksa orang dan asal datanya secara independen. Jangan tautkan atau merge akun secara otomatis.'},
  'mentor-conflict':{reason:'Tautan akun dengan Mentor (UID, revisi atau scope) tidak konsisten, atau akunnya diblokir.',remediation:'Tinjau bukti dan penugasan yang berlaku. Jangan klaim lewat nama atau nomor HP.'},
  'mentor-linked':{reason:'Tautan Mentor terverifikasi dan cocok dengan akun.',remediation:'Periksa lagi penugasan tetap dan yang berlaku saat dry run.'},
  'missing-mentor-link':{reason:'Akun menunjuk tautan Mentor yang hilang atau milik UID lain.',remediation:'Tinjau asal datanya. Jangan buat tautan otomatis.'},
  'unresolved-legacy':{reason:'Perangkat lama belum terbukti milik akun mana pun.',remediation:'Buktikan dulu penguasaan akun/key dan asal datanya. Retirement atau rebind butuh pekerjaan terpisah.'},
  'device-conflict':{reason:'Penanda, asosiasi dan credential perangkat tidak konsisten.',remediation:'Tetap tolak. Cocokkan tanpa mengganti ID, key atau credential.'},
  'stale-device':{reason:'Asosiasi perangkat sudah usang, scope berbeda atau akunnya diblokir.',remediation:'Login dan aktivasi baru sesuai A2.3. Jangan pulihkan asosiasi lama.'},
  'linked-device':{reason:'Perangkat cocok dengan akun, tautan dan credential.',remediation:'Proof dan sesi personal di server tetap wajib. Cutover tidak menerbitkan izin.'},
  'orphan-association':{reason:'Asosiasi menunjuk perangkat yang sudah tidak ada.',remediation:'Tetap tolak dan tinjau jejak riwayatnya.'},
  'orphan-credential':{reason:'Credential tidak punya perangkat yang bisa dicocokkan.',remediation:'Tinjau retirement secara eksplisit. Jangan klaim pemiliknya.'},
  'stale-session':{reason:'Sesi masuk (admission) lama harus tetap ditolak.',remediation:'Sesi A1/Admin yang hanya ada di memori tidak bisa didaftar. Setelah restart tetap wajib login baru.'},
  'live-admission':{reason:'Sesi masuk (admission) cocok dengan revisi akun saat diperiksa.',remediation:'Sesi A1/Admin yang hanya ada di memori tidak bisa didaftar. Setelah restart tetap wajib login baru.'},
  'uncertain-recovery':{reason:'Hasil recovery di provider/database belum pasti.',remediation:'Jangan buka lock atau challenge lewat flag atau snapshot. Proses lain tidak bisa melanjutkan worker lama.'},
  'recovery-state':{reason:'Status recovery ini masih perlu dijaga revisinya dan diputuskan lewat review.',remediation:'Jangan buka lock atau challenge lewat flag atau snapshot. Proses lain tidak bisa melanjutkan worker lama.'},
  'backup-recheck':{reason:'Grant backup perlu diperiksa per perangkat dan sesi (Stage 6).',remediation:'Cutover tidak menyalin atau memperpanjang grant. Pastikan scope dan masa berlaku persis sama saat regresi.'},
  'assignment-conflict':{reason:'Penugasan tetap atau yang berlaku tidak cocok dengan Mentor terverifikasi.',remediation:'Periksa tanggal, scope dan override. Jangan wariskan penugasan secara otomatis.'},
  'worker-fencing':{reason:'Belum ada fencing (penghalang proses lama) dan rekonsiliasi recovery antarproses.',remediation:'Tetapkan satu worker yang di-fence dan prosedur operator independen. Jangan hapus lock secara otomatis.'},
  'trusted-owner-delivery':{reason:'Jalur pengiriman, recovery Owner dan step-up (verifikasi tambahan) untuk produksi belum disetujui.',remediation:'Sahkan prosedur Owner tepercaya, verifikasi independen dan jalur pengirimannya.'},
  'external-revocation':{reason:'Belum ada sumber pencabutan akses (revocation/epoch) di luar database yang tahan rollback.',remediation:'Sebelum restore, buktikan snapshot lama tidak bisa menghidupkan lagi akses yang sudah dicabut.'},
  'legacy-retirement':{reason:'Credential legacy belum dipensiunkan dan pendaftaran operasional belum dilakukan.',remediation:'Verifikasi pemilik tiap mapping dan rencana retirement. Jangan rebind otomatis.'}
};
// The checklist reuses 'recovery-state' with another meaning, so it needs its own map.
const checks={
  'snapshot':{reason:'Pemeriksaan ini belum memvalidasi snapshot. Jalankan verifikasi tepercaya pada salinan tes yang tersegel.'},
  'mapping':{reason:'Cocokkan UID, role/scope, Mentor dan perangkat dengan baseline tepercaya.'},
  'dry-run-reconciliation':{reason:'Jalankan simulasi mapping terpisah dan bandingkan digest sebelum dan sesudahnya. Pemeriksaan ini tidak menjalankan binding.'},
  'enrollment':{reason:'Pastikan semua pengguna sasaran sudah diverifikasi dan terdaftar. Nama atau nomor HP tidak cukup.'},
  'recovery-state':{reason:'Lock tidak boleh dibuka otomatis. Kesiapan Owner dan worker antarproses tetap butuh operator tepercaya.'},
  'post-regression':{reason:'Bukti hasil regresi harus sesuai revisi kode dan data. Pemeriksaan ini tidak membuat hasil tes.'}
},plain=(b,map=words)=>({...b,...map[b.code]});
function clear(){token='';$('migration-report').hidden=true;for(const id of ['migration-records','migration-blockers','migration-checklist'])$(id).replaceChildren();$('migration-verdict').textContent='';$('migration-summary').textContent='';$('migration-consistency').textContent='';$('migration-login').hidden=false;}
async function request(path,body){const r=await msaFetch(path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)}),v=await r.json();if(!r.ok)throw Error(v.error??'Pemeriksaan belum dapat diselesaikan.');return v;}
async function load(){
  $('migration-report').hidden=true;$('feedback').textContent='Memeriksa kesiapan…';const r=await request('/api/a2-4c/preflight');
  $('migration-verdict').textContent='Cutover produksi: '+r.productionVerdict;$('migration-summary').textContent=`Pemeriksaan struktur saat ini: ${r.dryRunVerdict}. Siap ${r.summary.ready}; perlu ditinjau ${r.summary.review}; terblokir ${r.summary.blocked}.`;$('migration-consistency').textContent=r.consistency;
  $('migration-blockers').innerHTML=r.productionBlockers.map(b=>plain(b)).map(b=>`<article class="ui-card"><h3>${esc(b.reason)}</h3><p>${esc(b.remediation)}</p></article>`).join('');
  $('migration-checklist').innerHTML=r.checklist.map(b=>plain(b,{...words,...checks})).map(b=>`<article class="ui-card"><h3>${esc(labels[b.status])}</h3><p>${esc(b.reason)}</p></article>`).join('');
  // One record per account: the ready ones are folded, so what needs a look stays in reach.
  const record=r=>{const b=plain(r);return `<article class="ui-card"><h3>${esc(labels[b.status])}</h3><p>${esc(b.reference)}</p><p>${esc(b.reason)}</p><p>${esc(b.remediation)}</p></article>`;},ready=r.records.filter(b=>b.status==='ready');
  $('migration-records').innerHTML=r.records.filter(b=>b.status!=='ready').map(record).join('')+(ready.length?`<details class="fold-filter"><summary>${ready.length} catatan siap untuk lingkup diperiksa</summary>${ready.map(record).join('')}</details>`:'');$('migration-report').hidden=false;$('migration-login').hidden=true;
}
async function action(fn){if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn();$('migration-retry').hidden=true;$('feedback').textContent='Hasil baca-saja diterima. Tidak ada migrasi atau perubahan akun.';}catch(e){clear();/* The portal session outlives a failed read, so it can be repeated without a new login. */token=portal;$('migration-retry').hidden=!portal;$('feedback').textContent=e instanceof TypeError||e.name==='TimeoutError'?portal?'Koneksi terputus. Periksa jaringan, lalu coba lagi.':'Koneksi belum tersedia. Masuk kembali untuk memeriksa data terbaru.':e.message;}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);$('feedback').focus();}}
$('migration-login').onsubmit=e=>{e.preventDefault();void action(async()=>{const password=$('migration-password').value;$('migration-password').value='';const r=await request('/api/a1/login',{username:$('migration-username').value,password});token=r.token;await load();});};
$('migration-refresh').onclick=$('migration-retry').onclick=()=>void action(load);
$('migration-logout').onclick=()=>void action(async()=>{try{await request('/api/a1/logout',{});}finally{clear();location.reload();}});

void resumeMsaSession(async(_profile,marker)=>{token=portal=marker;await action(load);});

const ids=['schoolId','groupId','serviceSessionId'],key=row=>ids.map(id=>row[id]).join('|');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=value=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(value)+' WIB';
export const dayText=value=>new Date(value+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'});
const labels={pending:'Belum dipakai',redeemed:'Sudah dipakai',expired:'Kedaluwarsa',revoked:'Dicabut',invalid:'Penugasan berubah','service-ended':'Pelayanan berakhir'};
export function activationCodesFrom(value){
  if(!Array.isArray(value?.codes))throw Error();const seen=new Set();
  return value.codes.map(row=>{
    const a=row.assignment,stamp=Date.parse(a?.serviceDate+'T12:00:00Z');
    if(!/^[a-f0-9]{64}$/.test(row.pairingId)||seen.has(row.pairingId)||!Number.isSafeInteger(row.createdAt)||row.expiresAt!==row.createdAt+172800000||!Object.hasOwn(labels,row.state)||!a||![...ids,'mentorId'].every(id=>/^[A-Za-z0-9_-]{1,128}$/.test(a[id]))||!['schoolName','groupName','mentorName'].every(id=>typeof a[id]==='string'&&a[id].trim())||!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==a.serviceDate)throw Error();
    seen.add(row.pairingId);return {pairingId:row.pairingId,createdAt:row.createdAt,expiresAt:row.expiresAt,state:row.state,assignment:Object.fromEntries([...ids,'mentorId','schoolName','groupName','mentorName','serviceDate'].map(id=>[id,a[id]]))};
  });
}
export function createAdminActivation(client,notify){
  const enabled=typeof client.issueActivationCodes==='function'&&typeof client.readActivationCodes==='function';
  let rows=[],secrets=new Map(),pending=null,phase='idle',message='',generation=0,uncertain=[];
  const active=g=>g===generation&&client.state.phase==='active';
  const hide=(refresh=true)=>{secrets.clear();if(refresh)notify();};
  const fail=text=>{hide(false);phase='error';message=text;notify();};
  async function load(){
    if(!enabled)return;const g=++generation;hide(false);phase='loading';
    try{const value=activationCodesFrom(await client.readActivationCodes());if(!active(g))return;rows=value;uncertain=uncertain.filter(id=>rows.some(row=>row.pairingId===id&&row.state==='pending'));phase='ready';message=pending?'Penerbitan sebelumnya belum ada jawaban pasti. Tekan Coba lagi penerbitan 48 jam; permintaan yang sama tidak dijalankan dua kali.':'Daftar kode 48 jam dimuat dari server.';}
    catch{if(active(g)){fail('Daftar kode 48 jam belum dapat dimuat. Periksa koneksi, lalu tekan Muat ulang perangkat.');throw Error('Daftar kode belum dimuat.');}}finally{if(active(g))notify();}
  }
  async function send(){
    if(!pending||phase==='issuing')return;const g=generation;phase='issuing';hide(false);message='Menerbitkan satu kode per kelompok…';notify();
    try{
      const value=await client.issueActivationCodes(structuredClone(pending));if(!active(g))return;
      const metadata=activationCodesFrom(value),expected=new Set(pending.grants.map(key));
      if(metadata.length!==expected.size||metadata.some(row=>!expected.delete(key(row.assignment))||row.state!=='pending'||row.expiresAt<=Date.now())||value.codes.some(row=>!/^[A-Za-z0-9_-]{22}$/.test(row.code)))throw Error();
      secrets=new Map(value.codes.map(row=>[row.pairingId,row.code]));rows=[...metadata,...rows.filter(row=>!metadata.some(item=>item.pairingId===row.pairingId))];pending=null;uncertain=[];phase='ready';message=metadata.length+' kode diterbitkan. Bagikan tiap kode hanya kepada mentor pada barisnya.';notify();
    }catch(error){if(!active(g))return;if(error.duplicateSubmission&&error.codes){try{const metadata=activationCodesFrom({codes:error.codes});uncertain=metadata.map(row=>row.pairingId);pending=null;rows=[...metadata,...rows.filter(row=>!uncertain.includes(row.pairingId))];phase='ready';message='Kode sudah dibuat pada percobaan sebelumnya dan tidak dapat ditampilkan lagi. Tekan Cabut kode pada barisnya sebelum membuat pengganti.';notify();return;}catch{}}if([400,401,403,409].includes(error.status))pending=null;fail(pending?'Koneksi terputus atau jawaban server tidak jelas, jadi kode mungkin sudah atau belum dibuat. Tekan Coba lagi penerbitan 48 jam; permintaan yang sama tidak dijalankan dua kali.':'Server menolak penerbitan karena permintaan, izin atau data tidak sesuai. Tekan Muat ulang perangkat, periksa daftar kode, lalu terbitkan lagi.');}
  }
  return {
    get enabled(){return enabled;},get canIssue(){return enabled&&!this.busy&&!pending&&!uncertain.length&&!secrets.size;},get busy(){return ['loading','issuing','revoking'].includes(phase);},get rows(){return structuredClone(rows);},hide,
    reset({preserveIntent=false}={}){generation++;hide(false);rows=[];phase='idle';message='';if(!preserveIntent){pending=null;uncertain=[];}},
    load,retry:send,
    async refresh(){
      if(!enabled||phase!=='ready'||secrets.size)return;const g=generation,before=rows;
      try{const next=activationCodesFrom(await client.readActivationCodes());if(!active(g)||phase!=='ready'||rows!==before||JSON.stringify(next)===JSON.stringify(rows))return;rows=next;uncertain=uncertain.filter(id=>rows.some(row=>row.pairingId===id&&row.state==='pending'));notify();}catch{}
    },
    async issue(grants){if(!enabled||this.busy||pending||secrets.size||uncertain.length||!grants.length)return;pending={grants:grants.map(row=>Object.fromEntries(ids.map(id=>[id,row[id]]))),idempotencyKey:crypto.randomUUID()};return send();},
    async revoke(pairingId,confirmed=false){
      if(!confirmed||this.busy||!rows.some(row=>row.pairingId===pairingId&&['pending','invalid','service-ended'].includes(row.state)))return;
      const g=generation;hide(false);phase='revoking';message='Mencabut kode…';notify();
      try{const value=await client.revokePairingCode(pairingId);if(!active(g))return;if(value.pairingId!==pairingId||!['revoked','redeemed'].includes(value.state))throw Error();const updated=activationCodesFrom(await client.readActivationCodes());if(!active(g))return;if(!updated.some(row=>row.pairingId===pairingId&&['revoked','redeemed'].includes(row.state)))throw Error();rows=updated;uncertain=uncertain.filter(id=>rows.some(row=>row.pairingId===id&&row.state==='pending'));phase='ready';message=value.state==='redeemed'?'Kode sudah dipakai. Cabut perangkat melalui daftar perangkat bila diperlukan.':'Kode dicabut oleh server.';notify();}
      catch{if(active(g))fail('Pencabutan kode belum ada jawaban pasti, jadi kode mungkin sudah atau belum dicabut. Tekan Muat ulang perangkat untuk melihat statusnya.');}
    },
    expire(){let changed=false;for(const row of rows)if(row.state==='pending'&&row.expiresAt<=Date.now()){row.state='expired';secrets.delete(row.pairingId);uncertain=uncertain.filter(id=>id!==row.pairingId);changed=true;}if(changed)notify();},
    view(){if(!enabled)return '';return `<section id="admin-activation" class="panel" data-state="${phase}"><div class="panel-head"><h2>Kode aktivasi 48 jam</h2></div><p class="calendar-hint">Satu kode untuk satu kelompok dan satu perangkat. Untuk perangkat lain, terbitkan kode baru lewat form di atas.</p><div class="info-box ${phase==='error'?'warning-box':''}" role="status" aria-live="polite">${esc(message)}</div><div class="student-actions">${pending?'<button class="btn small" type="button" data-activation="retry">Coba lagi penerbitan 48 jam</button>':''}${secrets.size?'<button class="btn small" type="button" data-activation="hide">Sembunyikan semua kode</button>':''}</div>${rows.map(row=>`<article class="device-card"><strong>${esc(row.assignment.schoolName)} · ${esc(row.assignment.groupName)}</strong><p>${esc(row.assignment.mentorName)} · ${esc(dayText(row.assignment.serviceDate))}</p><span class="badge ${row.state==='pending'?'excused':'absent'}">${labels[row.state]}</span><p class="calendar-hint">Diterbitkan: ${time(row.createdAt)}<br>Batas penebusan: ${time(row.expiresAt)}</p>${secrets.has(row.pairingId)?`<div class="info-box"><strong>Kode tampil sekali</strong><p><output data-activation-code>${esc(secrets.get(row.pairingId))}</output></p><p>Bagikan secara privat. Kode tidak dapat ditampilkan ulang. Salin sekarang: kode hilang saat sesi diperiksa (tiap 45 detik) atau saat Anda pindah aplikasi.</p></div>`:''}<button class="btn danger small" type="button" data-activation="revoke" data-pairing-id="${row.pairingId}" ${this.busy||!['pending','invalid','service-ended'].includes(row.state)||client.state.role==='pic'&&!client.state.actions?.includes('pairing:revoke')?'disabled':''}>Cabut kode</button></article>`).join('')||(phase==='ready'?'<p class="calendar-hint">Belum ada kode 48 jam dalam cakupan izin.</p>':phase==='loading'?'<p class="calendar-hint">Memuat daftar kode…</p>':'')}</section>`;}
  };
}

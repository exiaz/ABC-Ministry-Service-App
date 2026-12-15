import {msaActiveOrganization,msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Absensi kantor Fase 4D-2 (UI atas API 4D-1). Lokasi diambil satu kali saat tombol ditekan; server memakai jam server,
// menghitung jarak dan menegakkan izin. Tab Tinjauan dan Titik kantor hanya muncul bila API mengizinkan. Gaya: ptn-* (msa-partners.css).
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const STATUS={present:['Hadir','circle-check','published'],review:['Perlu ditinjau','circle-alert','draft'],accepted:['Diterima','check','published'],rejected:['Ditolak','circle-x','cancelled']};
const FLAG={'outside-radius':'di luar radius kantor','low-accuracy':'akurasi lokasi rendah','no-location':'tanpa lokasi','no-site':'titik kantor belum diatur'};
const NOTICE_KEY='msa-office-notice';
let org='',uid='',tab='saya',mine=null,queue=null,sites=null,exceptions=null,policy=null,reviewer=false,seq=0;
const noticeKey=()=>NOTICE_KEY+(uid?':'+uid:'');
const noticeAccepted=()=>{try{return Boolean(policy?.noticeVersion)&&localStorage.getItem(noticeKey())===policy.noticeVersion;}catch{return false;}};
const saveNotice=()=>{try{if(policy?.noticeVersion)localStorage.setItem(noticeKey(),policy.noticeVersion);}catch{/* Penyimpanan lokal tidak tersedia. */}};
const base=resource=>API+'organizations/'+encodeURIComponent(org)+'/office-'+resource;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());
const clock=at=>at?new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(at):'—';
const dateText=value=>new Intl.DateTimeFormat('id-ID',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(value+'T00:00:00+07:00'));

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const post=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function all(path,key,extra={}){
  const rows=[];let cursor='',last=null;
  do{
    const {response,data}=await api(path+(path.includes('?')?'&':'?')+'limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
    if(!response.ok||!Array.isArray(data?.[key]))throw Object.assign(Error(data?.error??'Gagal memuat'),{status:response.status});
    rows.push(...data[key]);cursor=data.nextCursor??'';last=data;
  }while(cursor);
  Object.assign(extra,last);return rows;
}
function failText(response,data){
  if(response.status===403)return data?.error&&/berbeda|Hanya/.test(data.error)?data.error:'Akun Anda tidak punya izin untuk tindakan ini.';
  if(response.status===503)return 'Absensi kantor belum aktif di server ini.';
  return data?.error??'Perubahan belum tersimpan. Coba lagi.';
}
const spinner='<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat…</p></div>';
const stateHtml=(title,text,{alert=false,retry=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--gray" data-act="retry">'+uiIcon('refresh-cw')+'Coba lagi</button>':'')+'</div>';
const head=()=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Absensi kantor</h1><p>Check-in dan check-out staf</p></div></header>';
const badge=s=>{const [label,icon,tone]=STATUS[s]??[s,'info','draft'];return '<span class="ui-badge ui-badge--'+tone+'">'+uiIcon(icon)+uiEsc(label)+'</span>';};
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin absensi kantor. Tanyakan ke pengelola organisasi.</p><a class="ui-btn ui-btn--gray" href="/">Kembali ke Beranda</a></div>';
}
function toast(text){
  document.querySelector('.ptn-toast')?.remove();
  const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
const reasonField=hint=>field('Alasan','of-reason','<textarea id="of-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2"></textarea>',hint);
// requestId tetap selama satu lembar terbuka, sehingga kirim ulang memakai pengajuan yang sama.
function openSheet({title,text='',fields='',label,send}){
  const requestId=crypto.randomUUID(),opener=document.activeElement;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  let saving=false;
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  d.addEventListener('click',e=>{if(!saving&&e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  const form=d.querySelector('form');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(saving)return;
    const err=form.querySelector('.ptn-err'),button=form.querySelector('[type=submit]');
    saving=true;err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';form.setAttribute('aria-busy','true');
    try{
      const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
      const body=await send(values,{requestId,confirmed:true,reason:values.reason});
      if(body.error){err.textContent=body.error;err.hidden=false;return;}
      const {response,data}=await post(body.path,body.value);
      if(response.ok){body.afterOk?.(data);saving=false;d.close();toast(body.done?.(data)??label+' berhasil.');await refresh();}
      else if(response.status===409){saving=false;d.close();toast(failText(response,data)+' Data sudah dimuat ulang.');await refresh();}
      else{err.textContent=failText(response,data);err.hidden=false;}
    }catch{err.textContent='Server tidak menjawab. Tidak ada yang berubah.';err.hidden=false;}
    finally{saving=false;button.disabled=false;button.textContent=label;form.removeAttribute('aria-busy');}
  });
  document.body.append(d);d.showModal();return d;
}
function infoDialog(title,text){
  const opener=document.activeElement;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<div class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2><p class="ptn-text">'+uiEsc(text)+'</p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--primary" data-close>Tutup</button></div></div>';
  d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  document.body.append(d);d.showModal();
}
// Lokasi diambil sekali, atas tindakan staf; tidak ada watchPosition atau pelacakan latar belakang.
function locate(){
  return new Promise(resolve=>{
    if(!navigator.geolocation)return resolve(null);
    navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracyM:p.coords.accuracy}),()=>resolve(null),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  });
}
const resultText=data=>data?.status==='review'?'Tercatat, perlu ditinjau supervisor ('+data.flags.map(f=>FLAG[f]??f).join(', ')+').':'Tercatat. Status: Hadir.';
function stepSheet(record){
  const out=!!record,accepted=noticeAccepted();
  openSheet({title:out?'Check-out':'Check-in',label:out?'Check-out sekarang':'Check-in sekarang',
    text:'Lokasi perangkat diambil satu kali saat Anda menekan tombol. Jam yang dicatat adalah jam server.',
    fields:(out||accepted?'':'<div class="ui-banner" role="note">'+uiIcon('map-pin')+'<p class="ui-banner__text" id="of-notice">'+uiEsc(policy?.notice??'')+'</p></div>'
      +'<div class="ui-field"><label class="ptn-check"><input type="checkbox" name="notice" required aria-describedby="of-notice"> Saya sudah membaca pemberitahuan privasi lokasi.</label></div>')
      // Shown only after a failed location read; replaces the blocking window.confirm.
      +'<div class="ui-field of-noloc" hidden><label class="ptn-check"><input type="checkbox" name="noLocation" value="1"> Tetap catat tanpa lokasi. Absensi akan ditinjau supervisor.</label></div>',
    send:async(v,meta)=>{
      if(!out&&!policy?.noticeVersion)return {error:'Pemberitahuan privasi belum dimuat. Muat ulang halaman lalu coba lagi.'};
      const point=await locate();
      if(!point&&v.noLocation!=='1'){
        document.querySelector('dialog .of-noloc')?.removeAttribute('hidden');
        return {error:'Lokasi tidak dapat diambil. Izinkan akses lokasi di browser lalu coba lagi, atau centang "Tetap catat tanpa lokasi".'};
      }
      const reason=out?'Check-out kantor':'Check-in kantor';
      return out?{path:base('attendance')+'/'+encodeURIComponent(record.id),value:{...meta,reason,expectedRevision:record.revision,action:'check-out',...(point??{})},done:resultText}
        :{path:base('attendance'),value:{...meta,reason,expectedRevision:0,privacyNotice:policy.noticeVersion,...(point??{})},afterOk:saveNotice,done:resultText};
    }});
}
const stepText=(label,step)=>step?label+' '+clock(step.at)+(step.distanceM!==undefined?' · ± '+step.distanceM+' m':'')+(step.exceptionId?' · pengecualian':'')+(step.flags?.length?' · '+step.flags.map(f=>FLAG[f]??f).join(', '):''):label+' —';
const LEAVE={izin:'Izin',sakit:'Sakit',cuti:'Cuti'};
const recordCard=(r,actions='',who='')=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc((who?who+' · ':'')+dateText(r.date))+'</strong>'+badge(r.status)+'</span>'
  +(r.kind==='leave'?'<span class="ptn-card__meta">'+uiEsc((LEAVE[r.leave.type]??r.leave.type)+': '+r.leave.reason)+'</span>'
    :'<span class="ptn-card__meta">'+uiEsc(stepText('Masuk',r.checkIn))+'</span><span class="ptn-card__meta">'+uiEsc(stepText('Pulang',r.checkOut))+'</span>')
  +(r.correction?'<span class="ptn-card__meta">'+uiEsc('Koreksi: '+r.correction.reason)+'</span>':'')
  +(r.review?'<span class="ptn-card__meta">'+uiEsc('Catatan tinjauan: '+r.review.note)+'</span>':'')
  +(actions?'<div class="ptn-actions">'+actions+'</div>':'')+'</li>';
const act=(name,id,label,primary=false,sr='')=>'<button type="button" class="ui-btn '+(primary?'ui-btn--primary':'ui-btn--gray')+'" data-act="'+name+'" data-id="'+uiEsc(id)+'">'+uiEsc(label)+(sr?'<span class="ui-sr-only"> '+uiEsc(sr)+'</span>':'')+'</button>';

// R6: one "Hari ini" card with one main action, then one compact row per day.
const flagsOf=r=>[...new Set([...(r.checkIn?.flags??[]),...(r.checkOut?.flags??[])])].map(f=>FLAG[f]??f);
const spanOf=r=>r.kind==='leave'?(LEAVE[r.leave.type]??r.leave.type)+': '+r.leave.reason:clock(r.checkIn?.at)+'–'+(r.checkOut?clock(r.checkOut.at):'…');
function dayRow(r){
  const meta=[spanOf(r),...flagsOf(r),...(r.checkIn?.distanceM!==undefined?['± '+r.checkIn.distanceM+' m']:[]),...(r.checkIn?.exceptionId?['pengecualian']:[])].join(' · ');
  return '<li class="ui-item-row of-day"><div class="ui-item-row__body"><span class="ui-item-row__title">'+uiEsc(dateText(r.date))+'</span>'+badge(r.status)
    +'<span class="ui-item-row__meta">'+uiEsc(meta)+'</span>'
    +(r.correction?'<span class="ui-item-row__meta">'+uiEsc('Koreksi: '+r.correction.reason)+'</span>':'')
    +(r.review?'<span class="ui-item-row__meta">'+uiEsc('Catatan tinjauan: '+r.review.note)+'</span>':'')+'</div>'
    +act('correct',r.id,'Koreksi','',dateText(r.date))+'</li>';
}
function minePanel(){
  if(!mine)return spinner;
  if(mine.error)return stateHtml('Absensi tidak dapat ditampilkan',mine.error,{alert:true,retry:true});
  const now=mine.rows.find(r=>r.date===today());
  const open=now&&now.checkIn&&!now.checkOut;
  const title=!now?'Belum check-in':now.kind==='leave'?(LEAVE[now.leave.type]??now.leave.type)+' hari ini':open?'Masuk '+clock(now.checkIn.at):'Selesai '+spanOf(now);
  const main=!now?'<button type="button" class="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" data-act="step" data-id="">'+uiIcon('map-pin')+'Check-in</button>'
    :open?'<button type="button" class="ui-btn ui-btn--dark ui-btn--lg ui-btn--block" data-act="step" data-id="'+uiEsc(now.id)+'">'+uiIcon('log-out')+'Check-out</button>':'';
  const rows=[...mine.rows].sort((a,b)=>b.date.localeCompare(a.date));
  return '<section class="ptn-section of-today" aria-labelledby="of-h-today"><h2 id="of-h-today" tabindex="-1" class="ui-sr-only">Hari ini, '+uiEsc(dateText(today()))+'</h2>'
    +'<div class="of-today__card"><p class="of-today__date">'+uiEsc(dateText(today()))+'</p><p class="of-today__title">'+uiEsc(title)+'</p>'
    +(now?badge(now.status)+(flagsOf(now).length?'<p class="of-today__meta">'+uiEsc(flagsOf(now).join(' · '))+'</p>':''):'<p class="of-today__meta">Lokasi diambil satu kali saat Anda menekan tombol. Jam yang dicatat adalah jam server.</p>')
    +main+'</div>'
    +'<div class="ptn-actions">'+act('leave','','Ajukan izin, sakit atau cuti')+'<button type="button" class="ui-btn ui-btn--gray" data-act="notice">'+uiIcon('info')+'Pemberitahuan privasi</button></div></section>'
    +'<section class="ptn-section" aria-labelledby="of-h-hist"><h2 id="of-h-hist">Riwayat saya</h2>'
    +(rows.length?'<ul class="ui-item-list">'+rows.map(dayRow).join('')+'</ul>':stateHtml('Belum ada riwayat','Riwayat muncul setelah check-in pertama.'))+'</section>';
}
function queuePanel(){
  if(!queue)return spinner;
  if(queue.error)return stateHtml('Antrean tidak dapat ditampilkan',queue.error,{alert:true,retry:true});
  const rows=[...queue.rows].sort((a,b)=>b.date.localeCompare(a.date));
  return '<p class="ptn-text">Absensi di luar radius, dengan akurasi rendah, tanpa lokasi, atau dengan pengajuan koreksi. Anda tidak dapat meninjau absensi Anda sendiri.</p>'
    +(rows.length?'<ul class="ptn-list">'+rows.map(r=>recordCard(r,act('accept',r.id,'Terima',true)+act('reject',r.id,'Tolak'),queue.people?.[r.uid]??'Staf')).join('')+'</ul>'
      :stateHtml('Tidak ada yang perlu ditinjau','Semua absensi sudah diputuskan.'));
}
function sitesPanel(){
  if(!sites)return spinner;
  if(sites.error)return stateHtml('Titik kantor tidak dapat ditampilkan',sites.error,{alert:true,retry:true});
  return '<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="site-add">'+uiIcon('plus')+'Tambah titik kantor</button></div>'
    +(sites.rows.length?'<ul class="ptn-list">'+sites.rows.map(s=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(s.name)+'</strong>'
      +(s.status==='active'?'<span class="ui-badge ui-badge--published">'+uiIcon('check')+'Aktif</span>':'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Diarsipkan</span>')+'</span>'
      +'<span class="ptn-card__meta">Radius '+s.radiusM+' m</span><div class="ptn-actions">'+act('site-edit',s.id,'Ubah',false,s.name)+'</div></li>').join('')+'</ul>'
      :stateHtml('Belum ada titik kantor','Tambah titik kantor agar jarak check-in dapat diperiksa.'));
}
function siteSheet(s){
  const num=(id,name,label,value,min,max,step)=>field(label,id,'<input id="'+id+'" name="'+name+'" class="ui-input" type="number" inputmode="decimal" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+uiEsc(value??'')+'">');
  openSheet({title:s?'Ubah titik kantor':'Tambah titik kantor',label:'Simpan',text:'Radius bawaan 150 m. Koordinat dapat disalin dari peta (lintang, bujur).',
    fields:field('Nama','st-name','<input id="st-name" name="name" class="ui-input" required maxlength="120" autocomplete="off" value="'+uiEsc(s?.name??'')+'">')
      +num('st-lat','latitude','Lintang (latitude)',s?.lat,-90,90,'any')+num('st-lng','longitude','Bujur (longitude)',s?.lng,-180,180,'any')
      +num('st-radius','radiusM','Radius (meter)',s?.radiusM??policy?.radiusM??150,50,1000,'1')
      +field('Status','st-status','<select id="st-status" name="status" class="ui-select"><option value="active"'+(s?.status!=='archived'?' selected':'')+'>Aktif</option><option value="archived"'+(s?.status==='archived'?' selected':'')+'>Diarsipkan</option></select>')
      +reasonField('Minimal 5 huruf. Dicatat di riwayat.'),
    send:(v,meta)=>{const value={...meta,name:v.name,latitude:Number(v.latitude),longitude:Number(v.longitude),radiusM:Number(v.radiusM),status:v.status};
      return s?{path:base('sites')+'/'+encodeURIComponent(s.id),value:{...value,expectedRevision:s.revision}}:{path:base('sites'),value:{...value,expectedRevision:0}};}});
}

// ---------- Pengecualian (A5, hanya Superadmin) ----------
const dayOf=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(ms);
const startOf=day=>Date.parse(day+'T00:00:00+07:00');
function exceptionsPanel(){
  if(!exceptions)return spinner;
  if(exceptions.error)return stateHtml('Pengecualian tidak dapat ditampilkan',exceptions.error,{alert:true,retry:true});
  const now=Date.now(),live=x=>x.status==='active'&&x.validFrom<=now&&now<x.validUntil;
  return '<p class="ptn-text">Pengecualian membuat absensi staf tidak ditandai walau di luar radius atau tanpa lokasi, misalnya untuk kerja lapangan. Setiap pengecualian berjangka (paling lama satu tahun), beralasan, dan tercatat.</p>'
    +'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="exc-add">'+uiIcon('plus')+'Beri pengecualian</button></div>'
    +(exceptions.rows.length?'<ul class="ptn-list">'+[...exceptions.rows].sort((a,b)=>b.validUntil-a.validUntil).map(x=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(exceptions.people?.[x.uid]??'Akun')+'</strong>'
      +(live(x)?'<span class="ui-badge ui-badge--published">'+uiIcon('check')+'Berlaku</span>':x.status==='revoked'?'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Dicabut</span>':'<span class="ui-badge ui-badge--draft">'+uiIcon('history')+(now<x.validFrom?'Belum mulai':'Berakhir')+'</span>')+'</span>'
      +'<span class="ptn-card__meta">'+uiEsc(dateText(dayOf(x.validFrom))+' – '+dateText(dayOf(x.validUntil-1)))+'</span><span class="ptn-card__meta">'+uiEsc('Alasan: '+x.reason)+'</span>'
      +(x.status==='active'&&now<x.validUntil?'<div class="ptn-actions">'+act('exc-revoke',x.id,'Cabut',false,'pengecualian '+(exceptions.people?.[x.uid]??''))+'</div>':'')+'</li>').join('')+'</ul>'
      :stateHtml('Belum ada pengecualian','Beri pengecualian hanya bila staf memang bekerja di luar kantor.'));
}
async function findAccounts(q){
  const {response,data}=await api(base('exceptions')+'?q='+encodeURIComponent(q));
  if(!response.ok||!Array.isArray(data?.accounts))throw Error(data?.error??'Akun belum dapat dicari.');
  return data.accounts;
}
function exceptionSheet(){
  const d=openSheet({title:'Beri pengecualian absensi',label:'Simpan pengecualian',text:'Cari akun staf, lalu isi masa berlaku. Anda tidak dapat memberi pengecualian untuk diri sendiri.',
    fields:'<div class="ui-field"><label class="ui-field__label" for="ex-q">Cari akun (nama atau username)</label><div class="ptn-actions"><input id="ex-q" class="ui-input" minlength="2" maxlength="120" autocomplete="off"><button type="button" class="ui-btn ui-btn--gray" data-find>'+uiIcon('search')+'Cari</button></div></div>'
      +field('Akun','ex-uid','<select id="ex-uid" name="uid" class="ui-select" required><option value="">Belum ada hasil pencarian</option></select>')
      +field('Mulai','ex-from','<input id="ex-from" name="from" class="ui-input" type="date" required value="'+today()+'">')
      +field('Sampai dengan','ex-until','<input id="ex-until" name="until" class="ui-input" type="date" required>','Termasuk tanggal ini. Paling lama satu tahun.')
      +reasonField('Minimal 5 huruf, misalnya "Kerja lapangan proyek X". Dicatat di riwayat.'),
    send:(v,meta)=>{
      if(!v.uid)return {error:'Cari dan pilih akun staf dulu.'};
      const validFrom=startOf(v.from),validUntil=startOf(v.until)+86400000;
      if(!(validUntil>validFrom))return {error:'Tanggal berakhir harus sama dengan atau setelah tanggal mulai.'};
      return {path:base('exceptions'),value:{...meta,expectedRevision:0,uid:v.uid,validFrom,validUntil}};
    }});
  const find=async()=>{
    const q=d.querySelector('#ex-q').value.trim(),pick=d.querySelector('#ex-uid'),err=d.querySelector('.ptn-err');err.hidden=true;
    if(q.length<2){err.textContent='Ketik minimal 2 huruf untuk mencari.';err.hidden=false;return;}
    try{const rows=await findAccounts(q);pick.innerHTML=rows.length?rows.map(a=>'<option value="'+uiEsc(a.uid)+'">'+uiEsc(a.displayName+(a.username?' ('+a.username+')':''))+'</option>').join(''):'<option value="">Tidak ada akun yang cocok</option>';pick.focus();}
    catch(error){err.textContent=error.message;err.hidden=false;}
  };
  d.querySelector('[data-find]').addEventListener('click',find);
  d.querySelector('#ex-q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void find();}});
}

function availableTabs(){
  return [...(mine?.status===403?[]:[['saya','Absensi saya']]),...(reviewer?[['tinjau','Tinjauan']]:[]),...(sites&&!sites.error?[['kantor','Titik kantor']]:[]),...(exceptions&&!exceptions.error?[['kecuali','Pengecualian']]:[])];
}
function render(){
  root.removeAttribute('aria-busy');
  const tabs=availableTabs();
  if(!tabs.length)return denied();
  if(!tabs.some(([k])=>k===tab))tab=tabs[0][0];
  root.innerHTML=head()+(tabs.length>1?'<div class="ui-tabs" role="tablist" aria-label="Bagian absensi kantor">'+tabs.map(([k,l])=>'<button type="button" role="tab" class="ui-tab" id="of-tab-'+k+'" aria-controls="of-panel" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+l+'</button>').join('')+'</div>':'')
    +'<div id="of-panel"'+(tabs.length>1?' role="tabpanel" aria-labelledby="of-tab-'+tab+'"':'')+'>'+(tab==='tinjau'?queuePanel():tab==='kantor'?sitesPanel():tab==='kecuali'?exceptionsPanel():minePanel())+'</div>';
}
const reason=error=>error.status===403?'Akun Anda belum punya izin melihat bagian ini.':error.status===503?'Absensi kantor belum aktif di server ini.':'Server tidak menjawab. Tidak ada yang berubah.';
async function loadAll(){
  try{const extra={};const rows=await all(base('attendance'),'records',extra);policy=extra.policy;reviewer=extra.reviewer===true;mine={rows};}catch(error){mine={error:reason(error),status:error.status};}
  if(reviewer){try{const extra={};queue={rows:await all(base('attendance')+'?status=review','records',extra)};queue.people=extra.people;}catch(error){queue={error:reason(error)};}}
  // Only an account that may manage office points sees that tab; a 403 here is not an error for staff.
  try{sites={rows:await all(base('sites'),'sites')};}catch(error){sites=error.status===403?null:{error:reason(error)};}
  // Exceptions are Superadmin-only; a 403 simply hides the tab.
  try{const extra={};exceptions={rows:await all(base('exceptions'),'exceptions',extra),people:extra.people};}catch(error){exceptions=error.status===403?null:{error:reason(error)};}
}
async function refresh(){const n=++seq;await loadAll();if(n===seq)render();}
root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;history.replaceState(null,'','#'+tab);render();document.getElementById('of-tab-'+tab)?.focus();return;}
  const a=t.dataset.act,id=t.dataset.id;
  const r=[...(mine?.rows??[]),...(queue?.rows??[])].find(x=>x.id===id);
  if(a==='retry')return void refresh();
  if(a==='step')return stepSheet(r??null);
  if(a==='notice')return infoDialog('Pemberitahuan privasi lokasi',policy?.notice??'');
  if(a==='correct'){if(!r)return;return openSheet({title:'Ajukan koreksi absensi',label:'Ajukan',text:'Tulis apa yang perlu dikoreksi (misalnya lupa check-out atau rapat di luar kantor). Supervisor akan meninjau; catatan lama tetap tersimpan.',fields:reasonField('Minimal 5 huruf.'),
    send:(v,meta)=>({path:base('attendance')+'/'+encodeURIComponent(r.id),value:{...meta,expectedRevision:r.revision,action:'request-correction'}})});}
  if(a==='accept'||a==='reject'){if(!r)return;return openSheet({title:a==='accept'?'Terima absensi':'Tolak absensi',label:a==='accept'?'Terima':'Tolak',fields:reasonField('Minimal 5 huruf. Catatan terlihat oleh staf.'),
    send:(v,meta)=>({path:base('attendance')+'/'+encodeURIComponent(r.id),value:{...meta,expectedRevision:r.revision,action:'review',outcome:a==='accept'?'accepted':'rejected'}})});}
  if(a==='leave')return openSheet({title:'Ajukan izin, sakit atau cuti',label:'Ajukan',text:'Supervisor akan meninjau pengajuan ini. Satu tanggal hanya dapat memuat satu catatan.',
    fields:field('Tanggal','lv-date','<input id="lv-date" name="date" class="ui-input" type="date" required value="'+today()+'">')
      +field('Jenis','lv-type','<select id="lv-type" name="leaveType" class="ui-select"><option value="izin">Izin</option><option value="sakit">Sakit</option><option value="cuti">Cuti</option></select>')
      +reasonField('Minimal 5 huruf. Terlihat oleh supervisor.'),
    send:(v,meta)=>({path:base('attendance'),value:{...meta,expectedRevision:0,action:'leave',date:v.date,leaveType:v.leaveType}})});
  if(a==='exc-add')return exceptionSheet();
  if(a==='exc-revoke'){const x=exceptions?.rows?.find(y=>y.id===id);if(!x)return;return openSheet({title:'Cabut pengecualian',label:'Cabut',text:'Absensi berikutnya kembali diperiksa radius dan lokasinya.',fields:reasonField('Minimal 5 huruf.'),
    send:(v,meta)=>({path:base('exceptions')+'/'+encodeURIComponent(x.id),value:{...meta,expectedRevision:x.revision,action:'revoke'}})});}
  if(a==='site-add')return siteSheet(null);
  if(a==='site-edit'){const s=sites?.rows?.find(y=>y.id===id);if(s)return siteSheet(s);}
});
tab=['saya','tinjau','kantor','kecuali'].includes(location.hash.slice(1))?location.hash.slice(1):'saya';
addEventListener('hashchange',()=>{
  const next=location.hash.slice(1);
  if(!org||next===tab||!availableTabs().some(([k])=>k===next))return;
  tab=next;render();
});
void resumeMsaSession(async profile=>{
  uid=profile?.uid??'';org=msaActiveOrganization()?.id??'';
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=head()+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  await loadAll();
  if(mine?.status===403&&!reviewer&&(!sites||sites.error)&&(!exceptions||exceptions.error))return denied();
  render();
},{onDenied:()=>denied()});

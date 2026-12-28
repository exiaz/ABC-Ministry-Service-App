import {msaActiveOrganization,msaConflictText,msaFetch,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Absensi kantor Fase 4D-2 (UI atas API 4D-1). Lokasi diambil satu kali saat tombol ditekan; server memakai jam server,
// menghitung jarak dan menegakkan izin. Tab Tinjauan dan Titik kantor hanya muncul bila API mengizinkan. Gaya: ptn-* (msa-partners.css).
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const STATUS={present:['Hadir','circle-check','published'],review:['Perlu ditinjau','circle-alert','draft'],accepted:['Diterima','check','published'],rejected:['Ditolak','circle-x','cancelled']};
// Older records may still carry the review flags used before 18 Dec 2026; new readings are rejected instead.
const FLAG={'outside-radius':'di luar radius kantor','low-accuracy':'akurasi lokasi rendah','no-location':'tanpa lokasi','no-site':'titik kantor belum diatur','suspected-mock':'dugaan lokasi palsu'};
const SUSPECT={'repeated-coordinates':'koordinat sama persis dengan absen lain','perfect-accuracy':'akurasi tidak wajar','impossible-travel':'perpindahan terlalu cepat'};
const suspectOf=r=>[...new Set([...(r.checkIn?.suspect??[]),...(r.checkOut?.suspect??[])])];
const NOTICE_KEY='msa-office-notice';
let org='',orgName='',uid='',day='',tab='saya',mine=null,queue=null,sites=null,exceptions=null,policy=null,reviewer=false,seq=0;
const noticeKey=()=>NOTICE_KEY+(uid?':'+uid:'');
const noticeAccepted=()=>{try{return Boolean(policy?.noticeVersion)&&localStorage.getItem(noticeKey())===policy.noticeVersion;}catch{return false;}};
const saveNotice=()=>{try{if(policy?.noticeVersion)localStorage.setItem(noticeKey(),policy.noticeVersion);}catch{/* Penyimpanan lokal tidak tersedia. */}};
const base=resource=>API+'organizations/'+encodeURIComponent(org)+'/office-'+resource;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());
const clock=at=>at?new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(at):'—';
const dateText=value=>new Intl.DateTimeFormat('id-ID',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(value+'T00:00:00+07:00'));

async function api(path,options={}){
  const response=await msaFetch(path,{...options,organization:org,signal:AbortSignal.timeout(15000)});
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
  if(response.status===409&&data?.error)return msaConflictText(data.error);
  return data?.error??'Perubahan belum tersimpan. Coba lagi.';
}
const spinner='<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat…</p></div>';
const stateHtml=(title,text,{alert=false,retry=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--gray" data-act="retry">'+uiIcon('refresh-cw')+'Coba lagi</button>':'')+'</div>';
const head=()=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Absensi kantor</h1>'+(orgName?'<p>'+uiEsc(orgName)+'</p>':'')+'</div></header>';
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
const reasonField=(hint,optional=false)=>field(optional?'Catatan (opsional)':'Alasan','of-reason','<textarea id="of-reason" name="reason" class="ui-textarea"'+(optional?'':' required')+' minlength="5" maxlength="300" rows="2"></textarea>',hint);
// requestId tetap selama satu lembar terbuka, sehingga kirim ulang memakai pengajuan yang sama.
function openSheet({title,text='',fields='',label,send}){
  const requestId=crypto.randomUUID(),opener=document.activeElement;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  let saving=false,unsure=false;
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  d.addEventListener('click',e=>{if(!saving&&(e.target===d||e.target.closest('[data-close]')))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('ptn-h1'))?.focus();if(unsure)void refresh();});
  const form=d.querySelector('form');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(saving)return;
    const err=form.querySelector('.ptn-err'),button=form.querySelector('[type=submit]');
    saving=true;err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';form.setAttribute('aria-busy','true');
    try{
      const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
      const body=await send(values,{requestId,confirmed:true,reason:values.reason});
      if(body.error){err.textContent=body.error;err.hidden=false;return;}
      button.textContent='Menyimpan…';
      const {response,data}=await post(body.path,body.value);
      if(response.ok){body.afterOk?.(data);saving=unsure=false;d.close();toast(body.done?.(data)??'Berhasil disimpan.');await refresh();
        // The redraw removes the button that opened the dialog; keep the keyboard on this page part, not at the top.
        if(document.activeElement===document.body)(document.getElementById('of-tab-'+tab)??document.getElementById('ptn-h1'))?.focus({preventScroll:true});}
      // The location is read again for every press, so a used request ID only means that the first press was recorded.
      else if(body.repeat&&response.status===409&&/ID pengajuan telah digunakan/.test(data?.error??'')){saving=unsure=false;d.close();toast(body.repeat);await refresh();}
      // Keep the sheet open: what was typed stays readable. After a conflict the page behind it loads the current data.
      else{
        err.textContent=failText(response,data);err.hidden=false;err.scrollIntoView({block:'nearest'});if(response.status===409)refresh().catch(()=>{});
        const jump=d.querySelector('[data-open-sites]');
        if(jump&&sites&&!sites.error&&/radius kantor|Titik kantor belum diatur/i.test(err.textContent))jump.hidden=false;
      }
    }catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{saving=false;button.disabled=false;button.textContent=label;form.removeAttribute('aria-busy');refocus(button);}
  });
  document.body.append(d);d.showModal();return d;
}
function infoDialog(title,text){
  const opener=document.activeElement;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<div class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2><p class="ptn-text">'+uiEsc(text)+'</p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--primary" data-close>Tutup</button></div></div>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  document.body.append(d);d.showModal();
}
// Lokasi diambil sekali, atas tindakan staf; tidak ada watchPosition atau pelacakan latar belakang.
function locate(){
  return new Promise(resolve=>{
    if(!navigator.geolocation)return resolve({error:'Browser ini tidak mendukung lokasi.'});
    navigator.geolocation.getCurrentPosition(
      p=>resolve({point:{latitude:p.coords.latitude,longitude:p.coords.longitude,accuracyM:p.coords.accuracy}}),
      e=>resolve({error:e.code===1?'Izinkan lokasi di setelan situs, lalu coba lagi.':e.code===3?'Lokasi belum ditemukan. Coba lagi.':'Aktifkan lokasi perangkat, lalu coba lagi.'}),
      {enableHighAccuracy:true,timeout:15000,maximumAge:0}
    );
  });
}
const resultText=data=>data?.status==='review'?'Tercatat, perlu ditinjau supervisor'+(data.flags?.length?' ('+data.flags.map(f=>FLAG[f]??f).join(', ')+')':'')+'.':'Tercatat. Status: Hadir.';
function stepSheet(record){
  const out=!!record,accepted=noticeAccepted();
  const dialog=openSheet({title:out?'Check-out':'Check-in',label:out?'Check-out':'Check-in',
    text:out||accepted?'Lokasi diperiksa sekali saat absen.':'',
    fields:(out||accepted?'':'<p class="ptn-text" id="of-notice">Lokasi diperiksa sekali untuk mengukur jarak ke kantor. Koordinat dihapus setelah '+uiEsc(policy?.rawRetentionDays)+' hari.</p>'
      +'<details class="of-privacy"><summary>Detail privasi</summary><p class="ptn-text">'+uiEsc(policy?.notice??'')+'</p></details>'
      +'<div class="ui-field"><label class="ptn-check"><input type="checkbox" name="notice" required aria-describedby="of-notice"> Saya setuju menggunakan lokasi.</label></div>')
      // Shown only after a failed location read; replaces the blocking window.confirm.
      +'<div class="ui-field of-noloc" hidden><label class="ptn-check"><input type="checkbox" name="noLocation" value="1"> Absen tanpa lokasi (hanya untuk staf dengan pengecualian kerja lapangan).</label></div>'
      +(sites&&!sites.error?'<button type="button" class="ui-btn ui-btn--secondary" data-open-sites hidden>Atur titik kantor</button>':''),
    send:async(v,meta)=>{
      if(!out&&!policy?.noticeVersion)return {error:'Pemberitahuan privasi belum dimuat. Muat ulang halaman lalu coba lagi.'};
      let point;
      if(v.noLocation!=='1'){
        dialog.querySelector('[type=submit]').textContent='Mencari lokasi…';
        const result=await locate();
        if(result.error){
          dialog.querySelector('.of-noloc').hidden=false;
          return {error:result.error};
        }
        point=result.point;
      }
      const reason=out?'Check-out kantor':'Check-in kantor',repeat=(out?'Check-out':'Check-in')+' tadi sudah tercatat. Statusnya ada di halaman ini.';
      return out?{repeat,path:base('attendance')+'/'+encodeURIComponent(record.id),value:{...meta,reason,expectedRevision:record.revision,action:'check-out',...(point??{})},done:resultText}
        :{repeat,path:base('attendance'),value:{...meta,reason,expectedRevision:0,privacyNotice:policy.noticeVersion,...(point??{})},afterOk:saveNotice,done:resultText};
    }});
  dialog.querySelector('[data-open-sites]')?.addEventListener('click',()=>{
    dialog.close();tab='kantor';history.replaceState(null,'','#kantor');render();document.getElementById('of-tab-kantor')?.focus();
  });
}
const stepText=(label,step)=>step?label+' '+clock(step.at)+(step.distanceM!==undefined?' · ± '+step.distanceM+' m':'')+(step.exceptionId?' · pengecualian':'')+(step.flags?.length?' · '+step.flags.map(f=>FLAG[f]??f).join(', '):'')+(step.suspect?.length?' ('+step.suspect.map(x=>SUSPECT[x]??x).join(', ')+')':''):label+' —';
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
  // Until 05.00 WIB an evening that is still open can be closed here; after that a forgotten check-out goes through Koreksi.
  const late=!now&&Date.now()-Date.parse(today()+'T00:00:00+07:00')<5*3600000&&mine.rows.find(r=>r.date===dayOf(Date.now()-86400000)&&r.checkIn&&!r.checkOut);
  const title=late?'Masuk kemarin '+clock(late.checkIn.at):!now?'Belum check-in':now.kind==='leave'?(LEAVE[now.leave.type]??now.leave.type)+(now.status==='rejected'?' tidak disetujui':' hari ini'):open?'Masuk '+clock(now.checkIn.at):'Selesai '+spanOf(now);
  const main=late?'<button type="button" class="ui-btn ui-btn--dark ui-btn--lg ui-btn--block" data-act="step" data-id="'+uiEsc(late.id)+'">'+uiIcon('log-out')+'Check-out kemarin</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--block" data-act="step" data-id="">'+uiIcon('map-pin')+'Check-in hari ini</button>'
    :!now?'<button type="button" class="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" data-act="step" data-id="">'+uiIcon('map-pin')+'Check-in</button>'
    :open?'<button type="button" class="ui-btn ui-btn--dark ui-btn--lg ui-btn--block" data-act="step" data-id="'+uiEsc(now.id)+'">'+uiIcon('log-out')+'Check-out</button>'
    :now.kind==='leave'&&now.status==='rejected'?'<p class="of-today__meta">Tanggal ini sudah tercatat, jadi check-in belum bisa dilakukan. Hubungi supervisor Anda.</p>':'';
  const rows=[...mine.rows].sort((a,b)=>b.date.localeCompare(a.date));
  return '<section class="ptn-section of-today" aria-labelledby="of-h-today"><h2 id="of-h-today" tabindex="-1" class="ui-sr-only">Hari ini, '+uiEsc(dateText(today()))+'</h2>'
    +'<div class="of-today__card"><p class="of-today__date">'+uiEsc(dateText(today()))+'</p><p class="of-today__title">'+uiEsc(title)+'</p>'
    +(now?badge(now.status)+(flagsOf(now).length?'<p class="of-today__meta">'+uiEsc(flagsOf(now).join(' · '))+'</p>':''):'')
    +main+'</div>'
    +'<div class="ptn-actions">'+act('leave','','Izin, sakit, cuti')+'<button type="button" class="ui-btn ui-btn--gray" data-act="notice">'+uiIcon('info')+'Privasi lokasi</button></div></section>'
    +'<section class="ptn-section" aria-labelledby="of-h-hist"><h2 id="of-h-hist">Riwayat saya</h2>'
    +(rows.length?'<ul class="ui-item-list">'+rows.map(dayRow).join('')+'</ul>':'<p class="ptn-text">Belum ada absensi.</p>')+'</section>';
}
function queuePanel(){
  if(!queue)return spinner;
  if(queue.error)return stateHtml('Antrean tidak dapat ditampilkan',queue.error,{alert:true,retry:true});
  // Suspected mock locations go first so Supervisor and Superadmin see them before routine reviews.
  const rows=queue.rows.filter(row=>row.uid!==uid).sort((a,b)=>(suspectOf(b).length>0)-(suspectOf(a).length>0)||b.date.localeCompare(a.date));
  const suspects=rows.filter(r=>suspectOf(r).length).length;
  return (suspects?'<div class="ui-banner" role="status">'+uiIcon('circle-alert')+'<p class="ui-banner__text">'+suspects+' absensi dengan dugaan lokasi palsu. Periksa sebelum menerima.</p></div>':'')
    +(rows.length?'<ul class="ptn-list">'+rows.map(r=>recordCard(r,act('accept',r.id,'Terima',true)+act('reject',r.id,'Tolak'),queue.people?.[r.uid]??'Staf')).join('')+'</ul>'
      :stateHtml('Tidak ada yang perlu ditinjau',''));
}
function sitesPanel(){
  if(!sites)return spinner;
  if(sites.error)return stateHtml('Titik kantor tidak dapat ditampilkan',sites.error,{alert:true,retry:true});
  return '<p class="ptn-text">Atur titik lokasi dan radius kantor yang menjadi acuan absensi seluruh staf.</p>'
    +'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="site-add">'+uiIcon('plus')+'Tambah titik kantor</button></div>'
    +(sites.rows.length?'<ul class="ptn-list">'+sites.rows.map(s=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(s.name)+'</strong>'
      +(s.status==='active'?'<span class="ui-badge ui-badge--published">'+uiIcon('check')+'Aktif</span>':'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Diarsipkan</span>')+'</span>'
      +'<span class="ptn-card__meta">Radius '+s.radiusM+' m'+(Number.isFinite(s.lat)&&Number.isFinite(s.lng)?' · '+s.lat.toFixed(4)+', '+s.lng.toFixed(4):'')+'</span><div class="ptn-actions">'+act('site-edit',s.id,'Ubah',false,s.name)+act('site-delete',s.id,'Hapus',false,s.name)+'</div></li>').join('')+'</ul>'
      :stateHtml('Belum ada titik kantor','Tambahkan titik lokasi kantor agar staf dapat melakukan absensi.'));
}
function siteSheet(s){
  const num=(id,name,label,value,min,max,step)=>field(label,id,'<input id="'+id+'" name="'+name+'" class="ui-input" type="number" inputmode="decimal" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+uiEsc(value??'')+'">');
  const dialog=openSheet({title:s?'Ubah titik kantor':'Tambah titik kantor',label:'Simpan',
    text:'Tentukan titik lokasi kantor sebagai acuan jarak absensi staf. Gunakan posisi Anda sekarang atau pilih di peta.',
    fields:field('Nama','st-name','<input id="st-name" name="name" class="ui-input" required maxlength="120" autocomplete="off" value="'+uiEsc(s?.name??'')+'">')
      +'<div class="of-site-tools"><button type="button" class="ui-btn ui-btn--dark" id="st-open" aria-controls="st-panel" aria-expanded="false">Pilih di peta</button><button type="button" class="ui-btn ui-btn--secondary" id="st-gps">'+uiIcon('map-pin')+'Lokasi saya</button></div>'
      +'<div id="st-panel" hidden><div id="st-map" role="group" tabindex="0" aria-label="Pilih titik dengan mengetuk peta atau tombol panah"></div>'
      +'<div class="of-map-tools"><button class="ui-btn ui-btn--icon" type="button" aria-label="Perkecil" id="st-minus">−</button><button class="ui-btn ui-btn--icon" type="button" aria-label="Perbesar" id="st-plus">+</button><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></div></div>'
      +'<span id="st-msg" role="status"></span><div class="of-coords">'+num('st-lat','latitude','Lintang',s?.lat,-90,90,'any')+num('st-lng','longitude','Bujur',s?.lng,-180,180,'any')+'</div>'
      +num('st-radius','radiusM','Radius (meter)',s?.radiusM??policy?.radiusM??150,50,1000,'1')
      +field('Status','st-status','<select id="st-status" name="status" class="ui-select"><option value="active"'+(s?.status!=='archived'?' selected':'')+'>Aktif</option><option value="archived"'+(s?.status==='archived'?' selected':'')+'>Diarsipkan</option></select>')
      +reasonField('Minimal 5 huruf. Dicatat di riwayat.'),
    send:(v,meta)=>{const value={...meta,name:v.name,latitude:Number(v.latitude),longitude:Number(v.longitude),radiusM:Number(v.radiusM),status:v.status};
      return s?{path:base('sites')+'/'+encodeURIComponent(s.id),value:{...value,expectedRevision:s.revision}}:{path:base('sites'),value:{...value,expectedRevision:0}};}});
  siteMap(dialog);
}

// Web Mercator, 256 px raster tiles. Only the office editor loads the map, on request.
function siteMap(dialog){
  const byId=id=>dialog.querySelector('#'+id);
  const lat=byId('st-lat'),lng=byId('st-lng'),panel=byId('st-panel'),map=byId('st-map'),msg=byId('st-msg');
  let zoom=16,x,y,drag;
  const size=()=>256*2**zoom;
  const clamp=(v,max)=>Math.max(0,Math.min(max,v));
  function center(){
    const valid=lat.value&&lng.value&&lat.validity.valid&&lng.validity.valid;
    const a=valid?Number(lat.value):-6.2,b=valid?Number(lng.value):106.8166;
    map.classList.toggle('is-empty',!valid);
    if(!valid)zoom=11;
    x=(b+180)/360*size();
    y=(1-Math.asinh(Math.tan(a*Math.PI/180))/Math.PI)*size()/2;
    draw();
  }
  function draw(){
    const n=size(),w=map.clientWidth,h=map.clientHeight;
    if(!w||!h)return;
    x=clamp(x,n);y=clamp(y,n);
    const left=x-w/2,top=y-h/2;
    const tiles=[];
    for(let i=Math.max(0,Math.floor(left/256));i*256<Math.min(n,left+w);i++){
      for(let j=Math.max(0,Math.floor(top/256));j*256<Math.min(n,top+h);j++){
        const img=new Image(256,256);
        img.alt='';img.draggable=false;img.referrerPolicy='origin';
        img.style.left=Math.round(i*256-left)+'px';img.style.top=Math.round(j*256-top)+'px';
        img.onerror=()=>{if(img.isConnected)msg.textContent='Peta gagal dimuat. Isi koordinat manual.';};
        img.src='https://tile.openstreetmap.org/'+zoom+'/'+i+'/'+j+'.png';
        tiles.push(img);
      }
    }
    map.replaceChildren(...tiles);
    byId('st-plus').disabled=zoom===19;byId('st-minus').disabled=zoom===2;
  }
  // Picked on the map or by GPS counts as typed: closing the sheet asks first.
  const typedPoint=()=>{lat.dataset.edited=lng.dataset.edited='';};
  function select(dx,dy){
    map.classList.remove('is-empty');
    msg.textContent='';x+=dx;y+=dy;draw();
    lat.value=(Math.atan(Math.sinh(Math.PI*(1-2*y/size())))*180/Math.PI).toFixed(6);
    lng.value=(x/size()*360-180).toFixed(6);typedPoint();
  }
  byId('st-open').onclick=e=>{
    panel.hidden=!panel.hidden;e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));
    e.currentTarget.textContent=panel.hidden?'Pilih di peta':'Tutup peta';
    if(!panel.hidden){center();panel.scrollIntoView({block:'nearest'});}
  };
  byId('st-gps').onclick=async e=>{
    const button=e.currentTarget,previous=[lat.value,lng.value];button.disabled=true;msg.textContent='Mencari lokasi…';
    const {point,error}=await locate();button.disabled=false;refocus(button);
    if(!dialog.open||previous[0]!==lat.value||previous[1]!==lng.value){msg.textContent='';return;}
    if(!point){msg.textContent=error;return;}
    lat.value=point.latitude.toFixed(6);lng.value=point.longitude.toFixed(6);typedPoint();zoom=17;
    msg.textContent='Titik diisi dari lokasi Anda sekarang (akurasi ±'+Math.round(point.accuracyM)+' m).';
    if(!panel.hidden)center();
  };
  for(const input of [lat,lng])input.onchange=()=>{if(!panel.hidden)center();};
  for(const [id,step] of [['st-plus',1],['st-minus',-1]])byId(id).onclick=()=>{
    zoom+=step;x*=2**step;y*=2**step;draw();
  };
  map.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    map.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];
  };
  map.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    map.style.setProperty('--dx',e.clientX-drag[0]+'px');map.style.setProperty('--dy',e.clientY-drag[1]+'px');
  };
  map.onpointerup=e=>{
    if(!drag||!e.isPrimary)return;
    const dx=drag[0]-e.clientX,dy=drag[1]-e.clientY,r=map.getBoundingClientRect();
    map.style.cssText='';drag=null;
    if(Math.hypot(dx,dy)>5)select(dx,dy);
    else select(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  };
  map.onpointercancel=()=>{drag=null;map.style.cssText='';};
  map.onkeydown=e=>{
    const move={ArrowLeft:[-32,0],ArrowRight:[32,0],ArrowUp:[0,-32],ArrowDown:[0,32],Enter:[0,0]}[e.key];
    if(move){e.preventDefault();select(...move);}
  };
}

// ---------- Pengecualian (A5, hanya Superadmin) ----------
const dayOf=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(ms);
const startOf=day=>Date.parse(day+'T00:00:00+07:00');
function exceptionsPanel(){
  if(!exceptions)return spinner;
  if(exceptions.error)return stateHtml('Pengecualian tidak dapat ditampilkan',exceptions.error,{alert:true,retry:true});
  const now=Date.now(),live=x=>x.status==='active'&&x.validFrom<=now&&now<x.validUntil;
  return '<p class="ptn-text">Pengecualian mengizinkan staf absen di luar radius atau tanpa lokasi, misalnya untuk kerja lapangan. Setiap pengecualian berjangka (paling lama satu tahun), beralasan, dan tercatat.</p>'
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
    fields:'<div class="ui-field"><label class="ui-field__label" for="ex-q">Cari akun (nama atau username)</label><div class="ptn-actions"><input id="ex-q" class="ui-input" minlength="2" maxlength="80" autocomplete="off"><button type="button" class="ui-btn ui-btn--gray" data-find>'+uiIcon('search')+'Cari</button></div></div>'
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
  let search=0;
  const find=async()=>{
    const q=d.querySelector('#ex-q').value.trim(),pick=d.querySelector('#ex-uid'),err=d.querySelector('.ptn-err'),mine=++search;err.hidden=true;
    if(q.length<2){err.textContent='Ketik minimal 2 huruf untuk mencari.';err.hidden=false;return;}
    pick.innerHTML='<option value="">Mencari akun…</option>';
    try{const rows=await findAccounts(q);if(mine!==search)return;pick.innerHTML=rows.length?rows.map(a=>'<option value="'+uiEsc(a.uid)+'">'+uiEsc(a.displayName+(a.username?' ('+a.username+')':''))+'</option>').join(''):'<option value="">Tidak ada akun yang cocok</option>';pick.focus();}
    catch(error){if(mine!==search)return;pick.innerHTML='<option value="">Belum ada hasil pencarian</option>';err.textContent=error instanceof TypeError||error.name==='TimeoutError'?'Server tidak menjawab. Coba lagi.':error.message;err.hidden=false;}
  };
  d.querySelector('[data-find]').addEventListener('click',find);
  d.querySelector('#ex-q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void find();}});
}

function availableTabs(){
  // A tab that got no answer stays, with its own "Coba lagi"; only a refusal hides it. When nothing loads, one message is enough.
  const shown=x=>x&&(!x.error||x.failed&&!mine?.failed);
  return [...(mine?.status===403?[]:[['saya','Saya']]),...(reviewer?[['tinjau','Tinjau']]:[]),...(shown(sites)?[['kantor','Titik kantor']]:[]),...(shown(exceptions)?[['kecuali','Pengecualian']]:[])];
}
function render(){
  root.removeAttribute('aria-busy');day=today();
  const tabs=availableTabs();
  if(!tabs.length)return denied();
  if(!tabs.some(([k])=>k===tab))tab=tabs[0][0];
  root.innerHTML=head()+(tabs.length>1?'<div class="ui-tabs" role="tablist" aria-label="Bagian absensi kantor">'+tabs.map(([k,l])=>'<button type="button" role="tab" class="ui-tab" id="of-tab-'+k+'" aria-controls="of-panel" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+l+'</button>').join('')+'</div>':'')
    +'<div id="of-panel"'+(tabs.length>1?' role="tabpanel" aria-labelledby="of-tab-'+tab+'"':'')+'>'+(tab==='tinjau'?queuePanel():tab==='kantor'?sitesPanel():tab==='kecuali'?exceptionsPanel():minePanel())+'</div>';
}
// The server also answers 503 when the feature is switched off or not set up; that is not a failed load.
const inactive=error=>error.status===503&&/absensi kantor/i.test(error.message);
const reason=error=>error.status===403?'Akun Anda belum punya izin melihat bagian ini.':inactive(error)?'Absensi kantor belum aktif di server ini.':'Server tidak menjawab. Coba lagi.';
async function loadAll(){
  async function read(path,key){
    const extra={};
    try{const rows=await all(path,key,extra);return {rows,people:extra.people,policy:extra.policy,reviewer:extra.reviewer};}
    catch(error){return {error:reason(error),status:error.status,failed:(!error.status||error.status===429||error.status>=500)&&!inactive(error)};}
  }
  [mine,sites,exceptions]=await Promise.all([
    read(base('attendance')+'?uid='+encodeURIComponent(uid),'records'),
    read(base('sites'),'sites'),read(base('exceptions'),'exceptions')
  ]);
  policy=mine.policy;reviewer=mine.reviewer===true;
  queue=reviewer?await read(base('attendance')+'?status=review','records'):null;
}
async function refresh(){
  // "Belum check-in" must not stay next to "Tercatat" while the new state loads.
  const n=++seq,card=root.querySelector('.of-today__card');if(card)card.innerHTML=spinner;
  await loadAll();if(n===seq)render();
}
root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;history.replaceState(null,'','#'+tab);render();document.getElementById('of-tab-'+tab)?.focus();return;}
  const a=t.dataset.act,id=t.dataset.id;
  const r=[...(mine?.rows??[]),...(queue?.rows??[])].find(x=>x.id===id);
  if(a==='retry')return void refresh().then(()=>{if(document.activeElement===document.body)(document.getElementById('of-tab-'+tab)??root.querySelector('button'))?.focus({preventScroll:true});});
  if(a==='step')return stepSheet(r??null);
  if(a==='notice')return infoDialog('Pemberitahuan privasi lokasi',policy?.notice??'');
  if(a==='correct'){if(!r)return;return openSheet({title:'Ajukan koreksi absensi',label:'Ajukan',text:dateText(r.date)+'. Tulis apa yang perlu dikoreksi (misalnya lupa check-out atau rapat di luar kantor). Supervisor akan meninjau; catatan lama tetap tersimpan.',fields:reasonField('Minimal 5 huruf.'),
    send:(v,meta)=>({path:base('attendance')+'/'+encodeURIComponent(r.id),value:{...meta,expectedRevision:r.revision,action:'request-correction'}})});}
  // The sheet covers the list, so it names the record that the button belongs to.
  if(a==='accept'||a==='reject'){if(!r)return;return openSheet({title:a==='accept'?'Terima absensi':'Tolak absensi',label:a==='accept'?'Terima':'Tolak',
    text:(queue?.people?.[r.uid]??'Staf')+' · '+dateText(r.date)+' · '+spanOf(r)+'.'+(suspectOf(r).length?' Ada dugaan lokasi palsu.':''),fields:reasonField(a==='accept'?'Terlihat oleh staf. Bila diisi, minimal 5 huruf.':'Minimal 5 huruf. Catatan terlihat oleh staf.',a==='accept'),
    send:(v,meta)=>({path:base('attendance')+'/'+encodeURIComponent(r.id),value:{...meta,reason:meta.reason||'Diterima tanpa catatan',expectedRevision:r.revision,action:'review',outcome:a==='accept'?'accepted':'rejected'}})});}
  if(a==='leave')return openSheet({title:'Ajukan izin, sakit atau cuti',label:'Ajukan',text:'Supervisor akan meninjau pengajuan ini. Satu tanggal hanya dapat memuat satu catatan.',
    fields:field('Tanggal','lv-date','<input id="lv-date" name="date" class="ui-input" type="date" required value="'+today()+'">')
      +field('Jenis','lv-type','<select id="lv-type" name="leaveType" class="ui-select"><option value="izin">Izin</option><option value="sakit">Sakit</option><option value="cuti">Cuti</option></select>')
      +reasonField('Minimal 5 huruf. Terlihat oleh supervisor.'),
    send:(v,meta)=>({path:base('attendance'),value:{...meta,expectedRevision:0,action:'leave',date:v.date,leaveType:v.leaveType}})});
  if(a==='exc-add')return exceptionSheet();
  if(a==='exc-revoke'){const x=exceptions?.rows?.find(y=>y.id===id);if(!x)return;return openSheet({title:'Cabut pengecualian',label:'Cabut',text:(exceptions.people?.[x.uid]??'Staf')+'. Absensi berikutnya kembali wajib berada di dalam radius kantor.',fields:reasonField('Minimal 5 huruf.'),
    send:(v,meta)=>({path:base('exceptions')+'/'+encodeURIComponent(x.id),value:{...meta,expectedRevision:x.revision,action:'revoke'}})});}
  if(a==='site-add')return siteSheet(null);
  if(a==='site-edit'){const s=sites?.rows?.find(y=>y.id===id);if(s)return siteSheet(s);}
  if(a==='site-delete'){const s=sites?.rows?.find(y=>y.id===id);if(!s)return;return openSheet({title:'Hapus titik kantor?',label:'Hapus',
    text:`"${s.name}" akan dihapus dari daftar titik absensi aktif. Riwayat absensi lama yang pernah memakai titik ini tetap tersimpan.`,
    fields:reasonField('Minimal 5 huruf. Dicatat di riwayat.'),
    send:(v,meta)=>({path:base('sites')+'/'+encodeURIComponent(s.id),value:{...meta,expectedRevision:s.revision,action:'delete'},done:()=>'Titik kantor dihapus.'})});}
});
tab=['saya','tinjau','kantor','kecuali'].includes(location.hash.slice(1))?location.hash.slice(1):'saya';
addEventListener('hashchange',()=>{
  const next=location.hash.slice(1);
  if(!org||next===tab||!availableTabs().some(([k])=>k===next))return;
  tab=next;render();
});
// A page left open past midnight (WIB) would keep offering yesterday's card.
setInterval(()=>{if(day&&day!==today()&&!document.querySelector('dialog[open]')){day=today();void refresh();}},30000);
void resumeMsaSession(async profile=>{
  uid=profile?.uid??'';
  const allowed=o=>o?.status==='active'&&o.modules?.some(m=>m.href==='/msa-office.html');
  const active=msaActiveOrganization();
  const usable=profile.organizations?.filter(allowed)??[],chosen=allowed(active)?active:usable[0];
  org=chosen?.id;if(!org)return denied();
  // This page has no organization switch, so it says where a check-in goes when there is more than one.
  if(profile.organizations.length>1)orgName=chosen.name;
  await loadAll();
  render();
},{onDenied:()=>denied()});

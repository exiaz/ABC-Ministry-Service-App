import {backToList,hasUnsaved,lockControls,mayLeave,msaActiveOrganization,msaAnnounce,msaFetch,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

const root=document.getElementById('partners-root');
const NETWORK_ERROR='Server tidak menjawab. Silakan coba lagi.';
const DENIED='Akun Anda tidak punya izin untuk melihat direktori Volunteer.';
const CONTACT_DENIED='Kontak hanya untuk akun berizin.';

const STATUS_BADGE={
  active:['Aktif','circle-check','published'],
  inactive:['Nonaktif','ban','cancelled']
};
const CHANNEL_LABELS={whatsapp:'WhatsApp',email:'Email',none:'Tidak ada'};
const MSG_STATUS={
  draft:'Draf',
  'opened-by-staff':'Dibuka staf',
  'marked-sent':'Ditandai terkirim',
  failed:'Gagal'
};
const INV_STATUS={
  pending:'Menunggu',
  accepted:'Bersedia',
  declined:'Tidak bisa',
  tentative:'Mungkin',
  expired:'Kedaluwarsa'
};
const DUTY_TYPES={
  'event-pic':'PIC pelayanan',
  'event-team':'Tim pelayanan',
  'event-division':'Tim divisi',
  'program-pic':'PIC program',
  'inventory-custodian':'Penjaga gudang'
};
// A past duty keeps the stored status "active". The API does not say whether a running duty must be assigned again, so this is not "Aktif".
const dutyStatus=a=>a.status==='revoked'?'Dicabut':a.status==='ended'||a.validUntil<=Date.now()?'Berakhir':'Belum berakhir';

let org,canWrite=false,seq=0;
// The view (seq) whose form is being saved. The user can leave it; the save then no longer blocks what they see.
let saving=0;
let filters={q:'',status:'',channel:'',interest:''};
let listData={activeCount:0,volunteers:[]};
let view='list',selectedUid=null,detailData=null;
let contactState={status:'idle',data:null,error:''};
let addState={query:'',accounts:null,loading:false,error:'',selected:null};
let saveFeedback=null,contactFeedback=null;
let requestIds={profile:crypto.randomUUID(),contact:crypto.randomUUID()};

const base=()=>'/api/stage9a/organizations/'+encodeURIComponent(org)+'/volunteers';
const badge=(label,icon,style)=>`<span class="ui-badge ui-badge--${style}">${uiIcon(icon)}${uiEsc(label)}</span>`;
const stateHtml=(title,text='',error=false)=>`<div class="ui-state${error?' ui-state--error':''}" role="${error?'alert':'status'}"><span class="ui-state__icon">${uiIcon(error?'circle-alert':'info')}</span><h2 class="ui-state__title">${uiEsc(title)}</h2>${text?`<p class="ui-state__text">${uiEsc(text)}</p>`:''}</div>`;
const loading=(text='Memuat data Volunteer…')=>`<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">${uiEsc(text)}</p></div>`;
// A save that fails after the user left its form has no message box there; the page they are on shows it until their next tap.
let leftError='';
const head=inner=>`<header class="ptn-head">${inner?`<button type="button" class="ui-btn ui-btn--icon" data-act="back-list" aria-label="Kembali ke daftar">${uiIcon('arrow-left')}</button>`:`<a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">${uiIcon('arrow-left')}</a>`}<div class="ptn-title"><h1>Volunteer</h1><p>Direktori Volunteer organisasi ini.</p></div></header>`+(leftError?feedbackHtml({type:'error',message:leftError},'vol-left-feedback'):'');
const failText=error=>error instanceof TypeError||error.name==='TimeoutError'?NETWORK_ERROR:error.message;

function formatDate(ms,withTime=false){
  if(ms==null||ms==='')return '—';
  const d=new Date(ms);
  if(Number.isNaN(d.getTime()))return '—';
  return new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',...(withTime?{timeStyle:'short'}:{})}).format(d)+(withTime?' WIB':'');
}

function formatPeriod(from,until){
  const f=formatDate(from),u=formatDate(until);
  if(f==='—'&&u==='—')return '—';
  if(u==='—')return `Mulai ${f}`;
  if(f==='—')return `Sampai ${u}`;
  return `${f} – ${u}`;
}

function contactAllowedHtml(allowed){
  const icon=allowed?'circle-check':'ban';
  const label=allowed?'Boleh dihubungi: Ya':'Boleh dihubungi: Tidak';
  return `<span class="vol-inline-status">${uiIcon(icon)}<span>${label}</span></span>`;
}

function chipsHtml(items,emptyText='—'){
  if(!items?.length)return `<span class="vol-muted">${emptyText}</span>`;
  return `<ul class="vol-chips">${items.map(t=>`<li class="vol-chip">${uiEsc(t)}</li>`).join('')}</ul>`;
}

function buildQuery(){
  const params=new URLSearchParams();
  for(const key of ['q','status','interest','channel']){
    const val=(filters[key]??'').trim();
    if(val)params.set(key,val);
  }
  return params.toString();
}

const hasFilter=()=>['q','status','interest','channel'].some(k=>(filters[k]??'').trim()!=='');

async function api(path,options={}){
  const response=await msaFetch(base()+path,{...options,signal:AbortSignal.timeout(30000)});
  const body=await response.json().catch(()=>null);
  if(!response.ok){
    const err=new Error(body?.error||(response.status===403||response.status===401?DENIED:'Permintaan gagal. Silakan coba lagi.'));
    err.status=response.status;
    err.denied=response.status===403||response.status===401;
    throw err;
  }
  return body;
}

function parseHashUid(){
  const m=/^#relawan=(.+)$/.exec(location.hash);
  if(!m)return null;
  try{return decodeURIComponent(m[1]);}catch{return null;}
}

function setHashUid(uid){
  const next='#relawan='+encodeURIComponent(uid);
  // The saved Volunteer takes the place of the form, so Back does not open an empty form.
  if(location.hash==='#tambah')history.replaceState(history.state,'',next);
  else if(location.hash!==next)location.hash=next;
}

function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+stateHtml('Halaman ini tidak dapat Anda buka',DENIED,true);
}

function filtersHtml(){
  if(!listData.volunteers.length&&!hasFilter())return '';
  const more=matchMedia('(min-width:768px)').matches||['status','channel','interest'].some(k=>filters[k]);
  return `<form class="vol-filterform" data-form="filters" aria-label="Filter Volunteer">
    <div class="ui-field"><label class="ui-field__label" for="vol-q">Cari nama</label>
      <input class="ui-input" id="vol-q" name="q" type="search" value="${uiEsc(filters.q)}"></div>
    <details class="ptn-filter"${more?' open':''}><summary>Filter lain</summary><div class="vol-filters">
    <div class="ui-field"><label class="ui-field__label" for="vol-status">Status</label>
      <select class="ui-select" id="vol-status" name="status">
        <option value="">Semua</option>
        <option value="active"${filters.status==='active'?' selected':''}>Aktif</option>
        <option value="inactive"${filters.status==='inactive'?' selected':''}>Nonaktif</option>
      </select></div>
    <div class="ui-field"><label class="ui-field__label" for="vol-channel">Kanal</label>
      <select class="ui-select" id="vol-channel" name="channel">
        <option value="">Semua</option>
        <option value="whatsapp"${filters.channel==='whatsapp'?' selected':''}>WhatsApp</option>
        <option value="email"${filters.channel==='email'?' selected':''}>Email</option>
        <option value="none"${filters.channel==='none'?' selected':''}>Tidak ada</option>
      </select></div>
    <div class="ui-field"><label class="ui-field__label" for="vol-interest">Minat</label>
      <input class="ui-input" id="vol-interest" name="interest" type="text" value="${uiEsc(filters.interest)}"></div>
    </div></details>
    <div class="vol-filter-actions">
      <button type="submit" class="ui-btn ui-btn--secondary">Terapkan filter</button>
    </div>
  </form>`;
}

function cardHtml(v){
  const statusInfo=STATUS_BADGE[v.status]??STATUS_BADGE.inactive;
  return `<li class="vol-card">
    <div class="ptn-card__top">
      <strong>${uiEsc(v.displayName||v.uid)}</strong>
      ${badge(...statusInfo)}
    </div>
    <dl class="vol-facts">
      <div><dt>Kanal pilihan</dt><dd>${uiEsc(CHANNEL_LABELS[v.preferredChannel]??v.preferredChannel??'—')}</dd></div>
      <div><dt>Persetujuan kontak</dt><dd>${contactAllowedHtml(v.contactAllowed)}</dd></div>
      <div><dt>Minat</dt><dd>${chipsHtml(v.interests)}</dd></div>
      <div><dt>Keahlian</dt><dd>${chipsHtml(v.skills)}</dd></div>
    </dl>
    <div class="ptn-actions">
      <button type="button" class="ui-btn ui-btn--secondary" data-act="detail" data-uid="${uiEsc(v.uid)}">Detail<span class="ui-sr-only"> ${uiEsc(v.displayName||v.uid)}</span></button>
    </div>
  </li>`;
}

function listResultsHtml(){
  if(!listData.volunteers.length){
    return hasFilter()
      ?stateHtml('Tidak ada Volunteer yang cocok dengan filter.')
      :stateHtml('Belum ada Volunteer di organisasi ini.',canWrite?'Tambahkan akun terverifikasi yang sudah punya akses di organisasi ini.':'');
  }
  return `<ul class="vol-list">${listData.volunteers.map(cardHtml).join('')}</ul>`;
}

function renderList(){
  root.removeAttribute('aria-busy');
  const addBtn=canWrite?`<button type="button" class="ui-btn ui-btn--primary" data-act="open-add">${uiIcon('plus')}Tambah Volunteer</button>`:'';
  root.innerHTML=head()
    +`<div class="vol-toolbar"><p class="vol-summary"><strong>${uiEsc(listData.activeCount??0)}</strong> Volunteer aktif</p>${addBtn}</div>`
    +filtersHtml()
    +`<div id="vol-results">${listResultsHtml()}</div>`;
}

function feedbackHtml(fb,id,reloadAct=''){
  if(!fb)return `<div id="${id}" class="vol-feedback" tabindex="-1"></div>`;
  const isErr=fb.type==='error'||fb.type==='conflict';
  const box=isErr
    ?stateHtml('Perubahan gagal',fb.message,true)
    :`<div class="ui-state" role="status"><span class="ui-state__icon">${uiIcon('circle-check')}</span><h2 class="ui-state__title">Berhasil</h2><p class="ui-state__text">${uiEsc(fb.message)}</p></div>`;
  const reloadBtn=fb.type==='conflict'&&reloadAct
    ?`<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="${reloadAct}">Muat ulang</button></div>`:'';
  return `<div id="${id}" class="vol-feedback" tabindex="-1">${box}${reloadBtn}</div>`;
}

function profileFormHtml({uid,initial,isNew}){
  const v=initial??{status:'active',interests:[],skills:[],preferredChannel:'none',consent:{contact:false,note:''}};
  const prefix=isNew?'add':'edit';
  return `<form class="ptn-form vol-panel" data-form="profile" data-guard data-uid="${uiEsc(uid)}" data-new="${isNew?'1':'0'}">
    <h3>${isNew?'Daftarkan Volunteer':'Ubah profil Volunteer'}</h3>
    ${feedbackHtml(saveFeedback,'vol-profile-feedback',isNew?'':'reload-detail')}
    <div class="ui-field"><label class="ui-field__label" for="${prefix}-status">Status</label>
      <select class="ui-select" id="${prefix}-status" name="status">
        <option value="active"${v.status==='active'?' selected':''}>Aktif</option>
        <option value="inactive"${v.status==='inactive'?' selected':''}>Nonaktif</option>
      </select></div>
    <div class="ui-field"><label class="ui-field__label" for="${prefix}-interests">Minat (pisahkan dengan koma)</label>
      <input class="ui-input" id="${prefix}-interests" name="interests" type="text" value="${uiEsc((v.interests??[]).join(', '))}">
      <p class="ui-field__hint">Maksimal 20 item, masing-masing paling banyak 60 karakter.</p></div>
    <div class="ui-field"><label class="ui-field__label" for="${prefix}-skills">Keahlian (pisahkan dengan koma)</label>
      <input class="ui-input" id="${prefix}-skills" name="skills" type="text" value="${uiEsc((v.skills??[]).join(', '))}">
      <p class="ui-field__hint">Maksimal 20 item, masing-masing paling banyak 60 karakter.</p></div>
    <div class="ui-field"><label class="ui-field__label" for="${prefix}-channel">Kanal pilihan</label>
      <select class="ui-select" id="${prefix}-channel" name="preferredChannel">
        <option value="whatsapp"${v.preferredChannel==='whatsapp'?' selected':''}>WhatsApp</option>
        <option value="email"${v.preferredChannel==='email'?' selected':''}>Email</option>
        <option value="none"${v.preferredChannel==='none'?' selected':''}>Tidak ada</option>
      </select></div>
    <label class="vol-check"><input type="checkbox" name="consentContact"${v.consent?.contact?' checked':''}><span>Volunteer setuju dihubungi</span></label>
    <div class="ui-field"><label class="ui-field__label" for="${prefix}-note">Catatan persetujuan</label>
      <textarea class="ui-textarea" id="${prefix}-note" name="consentNote" rows="2" maxlength="300">${uiEsc(v.consent?.note??'')}</textarea></div>
    <div class="ui-field"><label class="ui-field__label" for="${prefix}-reason">Alasan perubahan</label>
      <textarea class="ui-textarea" id="${prefix}-reason" name="reason" rows="2" required minlength="5" maxlength="300" aria-describedby="${prefix}-reason-hint">${isNew?'Volunteer baru':''}</textarea>
      <p class="ui-field__hint" id="${prefix}-reason-hint">Minimal 5 karakter. Alasan dicatat di jejak perubahan.</p></div>
    <label class="vol-check"><input type="checkbox" name="confirmed" required><span>Saya mengonfirmasi perubahan data Volunteer ini.</span></label>
    <div class="ptn-actions">
      <button type="submit" class="ui-btn ui-btn--primary"${saving===seq?' disabled':''}>Simpan profil</button>
    </div>
  </form>`;
}

function contactBlockHtml(uid){
  if(contactState.status==='idle'){
    return `<section class="vol-panel" aria-labelledby="vol-contact-heading">
      <h3 id="vol-contact-heading" tabindex="-1">Kontak Volunteer</h3>
      <p class="vol-muted">Kontak pribadi tidak dimuat otomatis.</p>
      <div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="load-contact">Tampilkan kontak</button></div>
    </section>`;
  }
  if(contactState.status==='loading'){
    return `<section class="vol-panel" aria-labelledby="vol-contact-heading"><h3 id="vol-contact-heading" tabindex="-1">Kontak Volunteer</h3>${loading('Memuat kontak Volunteer…')}</section>`;
  }
  if(contactState.status==='denied'){
    return `<section class="vol-panel" aria-labelledby="vol-contact-heading">
      <h3 id="vol-contact-heading" tabindex="-1">Kontak Volunteer</h3>
      ${stateHtml('Akses kontak dibatasi',CONTACT_DENIED,true)}
    </section>`;
  }
  if(contactState.status==='error'){
    return `<section class="vol-panel" aria-labelledby="vol-contact-heading">
      <h3 id="vol-contact-heading" tabindex="-1">Kontak Volunteer</h3>
      ${stateHtml('Kontak gagal dimuat',contactState.error,true)}
      <div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="load-contact">Coba lagi</button></div>
    </section>`;
  }
  const c=contactState.data;
  const editContact=canWrite?`<form class="ptn-form" data-form="contact" data-guard data-uid="${uiEsc(uid)}">
    <h4>Ubah kontak</h4>
    ${feedbackHtml(contactFeedback,'vol-contact-feedback','load-contact')}
    <div class="ui-field"><label class="ui-field__label" for="contact-wa">Nomor WhatsApp</label>
      <input class="ui-input" id="contact-wa" name="whatsapp" type="tel" maxlength="30" autocomplete="off" value="${uiEsc(c.whatsapp??'')}" aria-describedby="contact-wa-hint">
      <p class="ui-field__hint" id="contact-wa-hint">Isi 7–20 angka, boleh diawali +. Kosongkan bila tidak ada.</p></div>
    <div class="ui-field"><label class="ui-field__label" for="contact-email">Email</label>
      <input class="ui-input" id="contact-email" name="email" type="email" maxlength="180" value="${uiEsc(c.email??'')}"></div>
    <div class="ui-field"><label class="ui-field__label" for="contact-reason">Alasan perubahan kontak</label>
      <textarea class="ui-textarea" id="contact-reason" name="reason" rows="2" required minlength="5" maxlength="300" aria-describedby="contact-reason-hint"></textarea>
      <p class="ui-field__hint" id="contact-reason-hint">Minimal 5 karakter. Alasan dicatat di jejak perubahan.</p></div>
    <label class="vol-check"><input type="checkbox" name="confirmed" required><span>Saya mengonfirmasi perubahan kontak Volunteer ini.</span></label>
    <div class="ptn-actions"><button type="submit" class="ui-btn ui-btn--primary"${saving===seq?' disabled':''}>Simpan kontak</button></div>
  </form>`:'';
  return `<section class="vol-panel" aria-labelledby="vol-contact-heading">
    <h3 id="vol-contact-heading" tabindex="-1">Kontak Volunteer</h3>
    <dl class="vol-facts">
      <div><dt>WhatsApp</dt><dd>${uiEsc(c.whatsapp||'—')}</dd></div>
      <div><dt>Email</dt><dd>${uiEsc(c.email||'—')}</dd></div>
    </dl>
    ${editContact}
  </section>`;
}

// The period is how long a duty is valid, up to a week past the service, so the day itself is a separate fact.
const serviceDate=date=>date?`<div><dt>Tanggal pelayanan</dt><dd>${uiEsc(formatDate(date))}</dd></div>`:'';

function assignmentsHtml(assignments){
  if(!assignments?.length)return `<p class="vol-muted">Belum ada riwayat penugasan.</p>`;
  const list=rows=>`<ul class="vol-list">${rows.map(a=>`<li class="vol-card">
    ${a.name?`<strong>${uiEsc(a.name)}</strong>`:''}
    <dl class="vol-facts">
      <div><dt>Jenis</dt><dd>${uiEsc(DUTY_TYPES[a.type]??'Penugasan lain')}</dd></div>
      <div><dt>Status</dt><dd>${uiEsc(dutyStatus(a))}</dd></div>
      ${serviceDate(a.date)}
      <div><dt>Periode</dt><dd>${uiEsc(formatPeriod(a.validFrom,a.validUntil))}</dd></div>
    </dl>
  </li>`).join('')}</ul>`;
  // Newest first; years of duties must not push the invitations out of reach.
  return list(assignments.slice(0,10))+(assignments.length>10?`<details><summary>Lihat ${assignments.length-10} penugasan sebelumnya</summary>${list(assignments.slice(10))}</details>`:'');
}

function invitationsHtml(invitations){
  if(!invitations?.length)return `<p class="vol-muted">Belum ada riwayat undangan.</p>`;
  return `<ul class="vol-list">${invitations.map(inv=>{
    const href=`/msa-invitations.html?org=${encodeURIComponent(org)}&event=${encodeURIComponent(inv.eventId)}`;
    return `<li class="vol-card">
      ${inv.eventName?`<strong>${uiEsc(inv.eventName)}</strong>`:''}
      <dl class="vol-facts">
        ${serviceDate(inv.eventDate)}
        <div><dt>Status pesan</dt><dd>${uiEsc(MSG_STATUS[inv.messageStatus]??inv.messageStatus??'—')}</dd></div>
        <div><dt>Status undangan</dt><dd>${uiEsc(INV_STATUS[inv.invitationStatus]??inv.invitationStatus??'—')}</dd></div>
        <div><dt>Kanal</dt><dd>${uiEsc(CHANNEL_LABELS[inv.channel]??inv.channel??'—')}</dd></div>
        <div><dt>Diperbarui</dt><dd>${uiEsc(formatDate(inv.updatedAt,true))}</dd></div>
      </dl>
      <div><a class="vol-link" href="${uiEsc(href)}">Buka undangan pelayanan</a></div>
    </li>`;
  }).join('')}</ul>`;
}

function renderDetail(focusId=''){
  root.removeAttribute('aria-busy');
  const {volunteer:v,assignments,invitations}=detailData;
  const statusInfo=STATUS_BADGE[v.status]??STATUS_BADGE.inactive;
  root.innerHTML=head(true)
    +`<section class="vol-section" aria-labelledby="vol-detail-name">
      <div class="vol-panel">
        <div class="ptn-card__top"><h2 id="vol-detail-name" tabindex="-1">${uiEsc(v.displayName||v.uid)}</h2>${badge(...statusInfo)}</div>
        <dl class="vol-facts">
          <div><dt>Kanal pilihan</dt><dd>${uiEsc(CHANNEL_LABELS[v.preferredChannel]??v.preferredChannel??'—')}</dd></div>
          <div><dt>Persetujuan kontak</dt><dd>${contactAllowedHtml(v.contactAllowed)}</dd></div>
          <div><dt>Minat</dt><dd>${chipsHtml(v.interests)}</dd></div>
          <div><dt>Keahlian</dt><dd>${chipsHtml(v.skills)}</dd></div>
          <div><dt>Catatan persetujuan</dt><dd>${uiEsc(v.consent?.note||'—')}</dd></div>
          <div><dt>Tanggal persetujuan</dt><dd>${uiEsc(formatDate(v.consent?.recordedAt,true))}</dd></div>
        </dl>
      </div>
      ${contactBlockHtml(v.uid)}
      ${canWrite?profileFormHtml({uid:v.uid,initial:v,isNew:false}):''}
      <section class="vol-section" aria-labelledby="vol-assignments-heading">
        <h3 id="vol-assignments-heading">Riwayat penugasan</h3>
        ${assignmentsHtml(assignments)}
      </section>
      <section class="vol-section" aria-labelledby="vol-invitations-heading">
        <h3 id="vol-invitations-heading">Riwayat undangan</h3>
        ${invitationsHtml(invitations)}
      </section>
    </section>`;
  if(focusId)root.querySelector('#'+focusId)?.focus();
}

function renderAdd(){
  root.removeAttribute('aria-busy');
  let resultsHtml='';
  if(addState.loading){
    resultsHtml=loading('Mencari akun Volunteer…');
  }else if(addState.error){
    resultsHtml=stateHtml('Pencarian gagal',addState.error,true);
  }else if(addState.accounts){
    resultsHtml=addState.accounts.length
      ?`<ul class="vol-candidates">${addState.accounts.map(a=>`<li class="vol-card">
          <div class="ptn-card__top"><strong>${uiEsc(a.displayName)}</strong><span class="vol-muted">${a.hasProfile?'Sudah punya profil di organisasi lain':'Belum punya profil'}</span></div>
          <div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="pick-candidate" data-uid="${uiEsc(a.uid)}">Pilih<span class="ui-sr-only"> ${uiEsc(a.displayName)}</span></button></div>
        </li>`).join('')}</ul>`
      :stateHtml('Tidak ada akun yang cocok.','Yang muncul hanya akun terverifikasi yang sudah punya akses di organisasi ini dan belum terdaftar sebagai Volunteer.');
  }
  root.innerHTML=head(true)
    +`<section class="vol-section" aria-labelledby="vol-add-heading">
      <h2 id="vol-add-heading" tabindex="-1">Tambah Volunteer</h2>
      ${addState.selected?`<div class="ptn-card__top"><p>Akun dipilih: <strong>${uiEsc(addState.selected.displayName)}</strong></p><button type="button" class="ui-btn ui-btn--gray" data-act="change-candidate">Ganti akun</button></div>`
      +profileFormHtml({uid:addState.selected.uid,initial:null,isNew:true}):`<form class="ptn-form vol-panel" data-form="candidates">
        <div class="ui-field"><label class="ui-field__label" for="vol-cand-q">Cari akun Volunteer</label>
          <input class="ui-input" id="vol-cand-q" name="q" type="search" minlength="2" required value="${uiEsc(addState.query)}" aria-describedby="vol-cand-hint">
          <p class="ui-field__hint" id="vol-cand-hint">Isi minimal 2 karakter nama atau username.</p></div>
        <div class="ptn-actions"><button type="submit" class="ui-btn ui-btn--primary"${addState.loading?' disabled':''}>Cari akun</button></div>
      </form>
      ${resultsHtml}`}
    </section>`;
}

async function loadList(){
  const mine=++seq;
  view='list';
  selectedUid=null;
  const target=root.querySelector('#vol-results');
  if(target){
    target.setAttribute('aria-busy','true');
    target.innerHTML=loading();
  }else{
    root.setAttribute('aria-busy','true');
    root.innerHTML=head()+loading();
  }
  try{
    const q=buildQuery();
    const next=await api(q?'?'+q:'');
    if(mine!==seq)return;
    listData=next;
    canWrite=next.canWrite===true;
    renderList();msaAnnounce(next.volunteers.length?next.volunteers.length+' Volunteer':'Tidak ada Volunteer');
  }catch(error){
    if(mine!==seq)return;
    if(error.denied)return denied();
    root.removeAttribute('aria-busy');
    const out=root.querySelector('#vol-results');
    const errHtml=stateHtml('Direktori Volunteer gagal dimuat',failText(error),true)
      +`<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="retry-list">Coba lagi</button></div>`;
    if(out){out.removeAttribute('aria-busy');out.innerHTML=errHtml;}
    else root.innerHTML=head()+errHtml;
  }
}

// The result redraws the pressed button; the keyboard stays there.
const reloadList=()=>void loadList().then(()=>{if(document.activeElement===document.body)root.querySelector('.vol-filterform [type=submit],[data-act="retry-list"]')?.focus({preventScroll:true});});

async function openDetail(uid,{keepFeedback=false,focusId=''}={}){
  const mine=++seq;
  view='detail';
  selectedUid=uid;
  setHashUid(uid);
  if(!keepFeedback){
    saveFeedback=null;
    contactFeedback=null;
    contactState={status:'idle',data:null,error:''};
    requestIds={profile:crypto.randomUUID(),contact:crypto.randomUUID()};
  }
  root.setAttribute('aria-busy','true');
  // After a save the page stays until the new data is there, so an unsaved contact change stays guarded.
  if(!keepFeedback)root.innerHTML=head(true)+loading('Memuat detail Volunteer…');
  try{
    const next=await api('/'+encodeURIComponent(uid));
    if(mine!==seq)return;
    detailData=next;
    canWrite=next.canWrite===true;
    renderDetail(focusId);
  }catch(error){
    if(mine!==seq)return;
    if(error.denied)return denied();
    root.removeAttribute('aria-busy');
    root.innerHTML=head(true)
      +stateHtml('Detail Volunteer gagal dimuat',failText(error),true)
      +`<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="reload-detail">Coba lagi</button></div>`;
  }
}

// Leaving stays possible during a save, with the arrow as with Android Back.
const LOCKED='#partners-root button:not([data-act="back-list"])';
const CONTACT_BLOCK='section[aria-labelledby="vol-contact-heading"]';
// Only this block is redrawn: a full redraw would empty the profile form.
function renderContact(focusId=''){
  const block=root.querySelector(CONTACT_BLOCK);
  if(!block)return;
  block.outerHTML=contactBlockHtml(selectedUid);
  if(focusId)root.querySelector('#'+focusId)?.focus();
}

async function loadContact(){
  if(!selectedUid)return;
  const mine=seq;
  contactState={status:'loading',data:null,error:''};
  renderContact();
  try{
    const res=await api('/'+encodeURIComponent(selectedUid)+'/contact');
    if(mine!==seq)return;
    contactState={status:'loaded',data:res.contact,error:''};
    requestIds.contact=crypto.randomUUID();
  }catch(error){
    if(mine!==seq)return;
    if(error.denied){
      contactState={status:'denied',data:null,error:CONTACT_DENIED};
    }else{
      contactState={status:'error',data:null,error:failText(error)};
    }
  }
  renderContact();refocus(root.querySelector('#vol-contact-heading'));
}

function parseTags(raw){
  return [...new Set(String(raw??'').split(',').map(s=>s.trim()).filter(Boolean))];
}

// Only the message box changes: a full render would drop what the user typed.
function showError(id,feedback,reloadAct){
  const box=root.querySelector('#'+id);if(!box)return;
  box.outerHTML=feedbackHtml(feedback,id,reloadAct);
  root.querySelector('#'+id).focus();
}
const showProfileError=(message,type='error')=>showError('vol-profile-feedback',saveFeedback={type,message},view==='add'?'':'reload-detail');
const showContactError=(message,type='error')=>showError('vol-contact-feedback',contactFeedback={type,message},'load-contact');
function reportLeft(message){
  leftError=message;root.querySelector('#vol-left-feedback')?.remove();
  root.querySelector('.ptn-head')?.insertAdjacentHTML('afterend',feedbackHtml({type:'error',message},'vol-left-feedback'));
  if(!inField())root.querySelector('#vol-left-feedback')?.focus();
}
const inField=()=>document.activeElement?.matches('#partners-root :is(input,textarea,select)');
// A save that arrives after the user left its form: what they see may be older than that save. What they type is left alone.
function refreshLeft(uid){
  if(view==='list'){if(!inField())void loadList();}
  else if(view==='detail'&&selectedUid===uid&&!hasUnsaved())void openDetail(uid);
}
async function submitProfile(form){
  if(saving===seq)return;
  const uid=form.dataset.uid;
  const isNew=form.dataset.new==='1';
  const data=new FormData(form);
  const reason=String(data.get('reason')??'').trim();
  const interests=parseTags(data.get('interests'));
  const skills=parseTags(data.get('skills'));
  const note=String(data.get('consentNote')??'').trim();

  if(reason.length<5||reason.length>300){
    return showProfileError('Tulis alasan perubahan 5 sampai 300 karakter.');
  }
  if(interests.length>20||interests.some(t=>t.length>60)||skills.length>20||skills.some(t=>t.length>60)){
    return showProfileError('Minat dan keahlian maksimal 20 item, masing-masing 60 karakter.');
  }
  if(!data.get('confirmed')){
    return showProfileError('Centang kotak konfirmasi sebelum menyimpan.');
  }

  // One save at a time: every button waits, so a tap on the other form is not lost without a word.
  const mine=saving=seq,unlock=lockControls(LOCKED);
  // What is being sent is not lost by leaving; the other form still asks.
  form.removeAttribute('data-guard');
  try{
    const payload={
      requestId:requestIds.profile,
      expectedRevision:isNew?0:detailData.volunteer.revision,
      reason,
      confirmed:true,
      status:String(data.get('status')??'active'),
      interests,
      skills,
      preferredChannel:String(data.get('preferredChannel')??'none'),
      consent:{contact:Boolean(data.get('consentContact')),note},
      ...(isNew?{listedHere:true}:{})
    };
    const saved=await api('/'+encodeURIComponent(uid),{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    // The user left while the save was on its way.
    if(mine!==seq)return refreshLeft(uid);
    requestIds.profile=crypto.randomUUID();
    saveFeedback={type:'success',message:saved?.joined?'Volunteer ditambahkan ke organisasi ini. Profil lamanya dipakai, jadi isian Anda tidak disimpan. Periksa datanya di bawah.':'Data Volunteer berhasil disimpan.'};
    addState={query:'',accounts:null,loading:false,error:'',selected:null};
    // The page is redrawn; the contact block goes back as it was, with an unsaved contact change.
    const contact=root.querySelector(CONTACT_BLOCK);
    await openDetail(uid,{keepFeedback:true,focusId:'vol-profile-feedback'});
    if(contact)root.querySelector(CONTACT_BLOCK)?.replaceWith(contact);
    if(contactState.status==='loading')void loadContact();
  }catch(error){
    form.setAttribute('data-guard','');
    if(mine===seq)showProfileError(failText(error),error.status===409?'conflict':'error');
    else reportLeft('Perubahan data Volunteer tadi belum pasti tersimpan. '+failText(error));
  }finally{
    if(saving===mine)saving=0;
    unlock();
    // Also a button that was drawn disabled during the save.
    if(!saving)root.querySelectorAll('form button[type="submit"]').forEach(b=>{b.disabled=false;});
  }
}

async function submitContact(form){
  if(saving===seq)return;
  const uid=form.dataset.uid;
  const data=new FormData(form);
  const whatsapp=String(data.get('whatsapp')??'').replace(/[\s().-]/g,'');
  const email=String(data.get('email')??'').trim();
  const reason=String(data.get('reason')??'').trim();

  if(whatsapp&&!/^\+?[0-9]{7,20}$/.test(whatsapp)){
    return showContactError('Nomor WhatsApp harus 7–20 angka, misalnya 0812-3456-7890.');
  }
  // Excel drops the first 0; without it the WhatsApp link opens a number in Japan (+81).
  if(whatsapp.startsWith('8'))return showContactError('Awali nomor WhatsApp dengan 0 atau +62, misalnya 0'+whatsapp+'.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
    return showContactError('Format email tidak valid.');
  }
  if(reason.length<5||reason.length>300){
    return showContactError('Tulis alasan perubahan kontak 5 sampai 300 karakter.');
  }
  if(!data.get('confirmed')){
    return showContactError('Centang kotak konfirmasi sebelum menyimpan.');
  }

  const mine=saving=seq,unlock=lockControls(LOCKED);form.removeAttribute('data-guard');
  try{
    const res=await api('/'+encodeURIComponent(uid)+'/contact',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        requestId:requestIds.contact,
        expectedRevision:contactState.data.revision,
        reason,
        confirmed:true,
        whatsapp,
        email
      })
    });
    if(mine!==seq)return refreshLeft(uid);
    requestIds.contact=crypto.randomUUID();
    contactState={status:'loaded',data:{uid,whatsapp,email,revision:res.revision},error:''};
    contactFeedback={type:'success',message:'Kontak Volunteer berhasil disimpan.'};
    renderContact('vol-contact-feedback');
  }catch(error){
    form.setAttribute('data-guard','');
    if(mine===seq)showContactError(failText(error),error.status===409?'conflict':'error');
    else reportLeft('Perubahan kontak Volunteer tadi belum pasti tersimpan. '+failText(error));
  }finally{
    if(saving===mine)saving=0;
    unlock();
    if(!saving)root.querySelectorAll('form button[type="submit"]').forEach(b=>{b.disabled=false;});
  }
}

async function searchCandidates(form){
  const q=String(new FormData(form).get('q')??'').trim();
  addState={...addState,query:q,error:'',selected:null};
  if(q.length<2){
    addState.error='Isi pencarian minimal 2 karakter.';
    renderAdd();
    return;
  }
  addState.loading=true;
  renderAdd();
  // Leaving the view replaces or drops this search; its late answer must not bring the form back.
  const mine=addState;
  try{
    const res=await api('/candidates?q='+encodeURIComponent(q));
    if(view!=='add'||addState!==mine)return;
    addState={...addState,loading:false,accounts:res.accounts??[]};
    renderAdd();
  }catch(error){
    if(view!=='add'||addState!==mine)return;
    addState={...addState,loading:false};
    if(error.denied){
      canWrite=false;
      await loadList();
      return;
    }
    addState.error=failText(error);
    renderAdd();
  }
}

root.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target;
  const kind=form.dataset.form;
  if(kind==='filters'){
    const data=new FormData(form);
    filters={
      q:String(data.get('q')??''),
      status:String(data.get('status')??''),
      channel:String(data.get('channel')??''),
      interest:String(data.get('interest')??'')
    };
    reloadList();
  }else if(kind==='profile'){
    void submitProfile(form);
  }else if(kind==='contact'){
    void submitContact(form);
  }else if(kind==='candidates'){
    void searchCandidates(form);
  }
});

root.addEventListener('click',event=>{
  const control=event.target.closest('button[data-act]');
  if(!control||saving===seq&&control.dataset.act!=='back-list')return;
  leftError='';
  const act=control.dataset.act;
  if(act==='detail'){
    void openDetail(control.dataset.uid,{focusId:'vol-detail-name'});
  }else if(act==='back-list'){
    backToList();
  }else if(act==='retry-list'){
    reloadList();
  }else if(act==='reload-detail'&&selectedUid){
    void openDetail(selectedUid);
  }else if(act==='load-contact'){
    contactFeedback=null;
    void loadContact();
  }else if(act==='open-add'){
    // A history entry of its own: Android Back returns to the list instead of leaving the page.
    location.hash='#tambah';openAdd();
  }else if(act==='pick-candidate'){
    const picked=addState.accounts?.find(a=>a.uid===control.dataset.uid)??null;
    addState={...addState,selected:picked};
    saveFeedback=null;
    requestIds.profile=crypto.randomUUID();
    renderAdd();root.querySelector('#vol-add-heading').focus();
  }else if(act==='change-candidate'){
    addState={...addState,selected:null};saveFeedback=null;
    renderAdd();root.querySelector('#vol-cand-q').focus();
  }
});

function openAdd(){
  view='add';
  saveFeedback=null;
  addState={query:'',accounts:null,loading:false,error:'',selected:null};
  requestIds.profile=crypto.randomUUID();
  renderAdd();root.querySelector('#vol-add-heading').focus();
}

window.addEventListener('hashchange',async e=>{
  if(!await mayLeave(e,hasUnsaved,()=>root.querySelectorAll('form[data-guard]').forEach(f=>f.reset())))return;
  const uid=parseHashUid();
  if(location.hash==='#tambah'){
    if(view!=='add'&&canWrite)openAdd();
    return;
  }
  if(uid&&uid!==selectedUid){
    void openDetail(uid);
  }else if(!uid&&view!=='list'){
    const from=selectedUid;
    // Focus returns to the control that opened the view.
    void loadList().then(()=>{if(view==='list')([...root.querySelectorAll('[data-act="detail"]')].find(b=>b.dataset.uid===from)??root.querySelector('[data-act="open-add"]'))?.focus();});
  }
});

async function initialize(){
  root.setAttribute('aria-busy','true');
  root.innerHTML=head()+loading();
  try{
    const active=msaActiveOrganization();
    org=active?.id;
    if(!org)throw new Error('Pilih organisasi di bagian atas halaman, lalu muat ulang.');
    const hashUid=parseHashUid();
    if(hashUid){
      await openDetail(hashUid);
    }else{
      await loadList();
      if(location.hash==='#tambah'&&canWrite)openAdd();
    }
  }catch(error){
    if(error.denied)return denied();
    root.removeAttribute('aria-busy');
    root.innerHTML=head()+stateHtml('Direktori Volunteer gagal dimuat',failText(error),true)
      +(org?`<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="retry-list">Coba lagi</button></div>`:'');
  }
}

void resumeMsaSession(initialize,{onDenied:denied});

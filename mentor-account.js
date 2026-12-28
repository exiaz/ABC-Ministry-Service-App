import {msaBrand} from './msa-brand.js';
import {createPairingClient} from './pairing-client.js';
import {createSecureMentor} from './secure-mentor.js';
import {createAccountDevicesUI} from './account-devices-ui.js';
import {mountVisuals} from './msa-visual.js';
import {renewalPlan,renewalFailure} from './mentor-session-schedule.js';
import {jakartaToday} from './dates.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=document.querySelector('meta[name="abc-api-origin"]').content;
const devicesUI=createAccountDevicesUI({root:$('account-device-management'),request:(path,body)=>request(path,body),base:()=> 'devices',changed:()=>verify()});devicesUI.reset();
const persistentMode=document.body.dataset.mentorSession==='1';let sessionExpiresAt=0;
let token='',profile=null,busy=false,message='',infoTone=false,generation=0,wasActive=false,modalHandler,devicesOpen=false,checking=persistentMode,checkMessage='Mohon tunggu.',logoutPending=false,accessExpiresAt=0,renewTimer,expirationTimer,deniedCheckPending=false;
if(persistentMode)$('account-remember-option').hidden=false;
$('account-brand').innerHTML=msaBrand();
void mountVisuals();
if(document.body.dataset.adminOrigin){const home=document.createElement('a');home.href=document.body.dataset.adminOrigin+'/';home.className='btn';home.textContent='Beranda aplikasi';$('account-brand').append(home);}
$('account-show-password').onclick=()=>{const show=$('account-password').type==='password';$('account-password').type=show?'text':'password';$('account-show-password').textContent=show?'Sembunyikan':'Tampilkan';$('account-show-password').setAttribute('aria-label',show?'Sembunyikan kata sandi':'Tampilkan kata sandi');$('account-show-password').setAttribute('aria-pressed',String(show));};
const closeModal=()=>{$('account-modal').close();$('account-modal-title').textContent='';$('account-modal-form').replaceChildren();modalHandler=undefined;};
function showAssignmentWeek(groups){
  const root=$('account-dates');root.replaceChildren();
  const first=groups[0]?.serviceDate;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(first??''))return;
  const date=new Date(first+'T12:00:00Z');if(Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==first)return;
  const heading=document.createElement('p');heading.className='account-week-heading';heading.textContent='Minggu penugasan pertama · '+date.toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'});root.append(heading);
  const list=document.createElement('ol');list.className='account-week ui-week';
  const days=[...new Set(groups.map(g=>g.serviceDate))].filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
  for(const day of days){const d=new Date(day+'T12:00:00Z');if(Number.isNaN(d.valueOf())||d.toISOString().slice(0,10)!==day)continue;const item=document.createElement('li'),name=document.createElement('span'),dot=document.createElement('strong');name.textContent=d.toLocaleDateString('id-ID',{weekday:'short',timeZone:'UTC'});dot.className='ui-week__dot';dot.textContent=String(d.getUTCDate());item.append(name,dot);if(day===first){item.className='account-week-selected';item.setAttribute('aria-label',d.toLocaleDateString('id-ID',{dateStyle:'full',timeZone:'UTC'})+', penugasan pertama');}list.append(item);}
  root.append(list);
}
function markNavigation(){const links=[...$('account-navigation').querySelectorAll('a:not([hidden])')],active=links.find(a=>a.hash===location.hash)||links[0];for(const link of links){if(link===active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');}}
$('account-navigation').addEventListener('click',e=>{const link=e.target.closest('a');if(link){for(const other of $('account-navigation').querySelectorAll('a'))other.removeAttribute('aria-current');link.setAttribute('aria-current','location');}});
// Satu layar per hash. Absensi hanya tampil bila aturan izin di render() membukanya (#account-attendance tidak hidden); selain itu kembali ke Beranda.
function applyScreen(){const hash=location.hash;document.body.dataset.screen=hash==='#account-device'?'device':hash==='#account-attendance'&&!$('account-attendance').hidden?'attendance':'home';}
window.addEventListener('hashchange',()=>{if($('account-modal').open)closeModal();markNavigation();if(devicesOpen&&location.hash!=='#account-device'){devicesOpen=false;render();}else applyScreen();
  // The target was hidden when the browser tried to jump to it, so the page would keep the old scroll position.
  const screen=document.body.dataset.screen,target=$(screen==='attendance'?'account-attendance':screen==='device'?'account-device':'account-profile');
  if(screen==='attendance')target.scrollIntoView({block:'start'});else window.scrollTo(0,0);
  // The tapped link is gone or hidden now: continue from the new screen, not from the top of the document.
  if(token)target.focus({preventScroll:true});});
// The attendance view is redrawn as a whole. Remember the focused control there, so a redraw (also one with a loading step in between) can give focus back. Text inputs are left out: a phone keyboard must not open by itself.
let heldFocus='';
document.addEventListener('focusin',({target})=>{if(target.closest('dialog'))return;const {action,id}=target.dataset;
  // ':scope' never matches a descendant, so focus on the screen itself goes back to the screen.
  heldFocus=target===$('account-attendance')?':scope':action&&target.matches('button,select,a')&&$('account-attendance').contains(target)?'[data-action="'+CSS.escape(action)+'"]'+(id===undefined?':not([data-id])':'[data-id="'+CSS.escape(id)+'"]'):'';});
const icon=name=>{const paths={check:'m5 12 4 4L19 6',back:'m14 6-6 6 6 6M8 12h13',arrow:'m10 6 6 6-6 6M3 12h13',more:'M5 12h1m5 0h1m5 0h1',search:'m16 16 5 5M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14',edit:'m4 16 12-12 4 4-12 12H4z',calendar:'M4 5h16v15H4zM4 10h16M8 2v6m8-6v6',users:'M6 21v-4h12v4M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0',pin:'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',phone:'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',off:'m2 2 20 20M8.5 16.4a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5-2.7M12 20h.01',wait:'M12 6v6l4 2M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0'};return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]??paths.arrow}"/></svg>`;};
const client=createPairingClient(api,state=>{
  if(!token)return;
  if(state.phase==='active'&&!wasActive){wasActive=true;void secure.refresh();}
  if(state.phase!=='active'){wasActive=false;secure.reset();}
  if(persistentMode&&state.phase==='revoked'&&!deniedCheckPending){deniedCheckPending=true;setTimeout(checkDeniedAccount,0);}
  render();
},{personalSession:()=>token});
const openModal=(title,body,buttons,handler)=>{$('account-modal-title').textContent=title;$('account-modal-form').innerHTML=body+'<div class="modal-actions">'+buttons+'</div>';modalHandler=handler;$('account-modal').showModal();};
const secure=createSecureMentor({client,render,icon,personal:true,steps:()=>'',art:()=>'',closeModal,openModal});
const feedback=(text,tone)=>{const el=$('account-feedback');el.textContent=text;if(text&&tone)el.setAttribute('data-tone',tone);else el.removeAttribute?.('data-tone');};
function reset(text,tone='error'){infoTone=tone==='info';generation++;clearTimeout(renewTimer);clearTimeout(expirationTimer);token='';profile=null;accessExpiresAt=0;sessionExpiresAt=0;wasActive=false;secure.reset();client.resetAccount();message=text;render();}
function unavailable(text){checking=true;checkMessage=text;reset('');$('account-session-retry').hidden=false;}
async function sessionRequest(path,body={}){
  const response=await fetch(api+'/api/mentor-session/'+path,{method:'POST',credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json','X-MSA-Mentor-Session':'1'},body:JSON.stringify(body)});
  const value=await response.json();if(!response.ok){const error=Error(value.error??'Sesi belum dapat diperiksa.');error.status=response.status;throw error;}return value;
}
// sessionExpiresAt from the server is the final limit: when the access token is already bounded by it there is nothing left to renew.
function scheduleRenewal(){
  clearTimeout(renewTimer);clearTimeout(expirationTimer);const current=generation,plan=renewalPlan({now:Date.now(),accessExpiresAt,sessionExpiresAt});
  expirationTimer=setTimeout(()=>{if(current!==generation||!token||Date.now()<accessExpiresAt)return;if(plan.onExpire==='signed-out'){checking=false;reset('Sesi berakhir. Masuk kembali.');}else unavailable('Sesi belum dapat diperiksa. Periksa koneksi lalu coba lagi.');},plan.expireIn);
  if(plan.renewIn===null)return;
  renewTimer=setTimeout(()=>{if(busy){renewTimer=setTimeout(scheduleRenewal,5000);return;}void action(renewSession);},plan.renewIn);
}
function retryRenewal(delay){clearTimeout(renewTimer);const current=generation;renewTimer=setTimeout(()=>{if(current!==generation||!token)return;if(busy){retryRenewal(1000);return;}void action(renewSession);},delay);}
const validSession=p=>validProfile(p)&&/^[-\w]{43}$/.test(p.token??'')&&Number.isSafeInteger(p.accessExpiresAt)&&p.accessExpiresAt>Date.now()&&Number.isSafeInteger(p.sessionExpiresAt)&&p.sessionExpiresAt>Date.now();
async function acceptSession(p,current){
  if(current!==generation)return;if(!validSession(p))throw Error('Respons akun belum dapat diperiksa.');
  profile=p;token=p.token;accessExpiresAt=p.accessExpiresAt;sessionExpiresAt=p.sessionExpiresAt;checking=false;message='';$('account-session-retry').hidden=true;render();scheduleRenewal();await client.restore();
}
// "first" is the check when the page opens: someone who never signed in has done nothing wrong.
async function restoreSession(first=false){
  const current=++generation;checking=true;checkMessage='Memeriksa sesi akun…';reset('');const expected=generation;
  try{const p=await sessionRequest('restore');if(current+1!==generation)return;await acceptSession(p,expected);}
  catch(e){if(expected!==generation)return;if(e.status===401||e.status===403){checking=false;reset(first?'':'Sesi tidak berlaku. Masuk kembali.');}else unavailable(e.status===429?'Terlalu banyak pemeriksaan sesi. Tunggu beberapa menit lalu coba lagi.':'Sesi belum dapat diperiksa. Periksa koneksi lalu coba lagi.');}
}
async function renewSession(){
  if(!token||Date.now()>=accessExpiresAt)return restoreSession();
  const current=generation;
  try{const p=await sessionRequest('restore');if(current!==generation)return;if(!validSession(p))throw Error('Respons akun belum dapat diperiksa.');const changed=JSON.stringify([profile.fullName,profile.mentorId,profile.groups,profile.deviceManagement])!==JSON.stringify([p.fullName,p.mentorId,p.groups,p.deviceManagement]);profile=p;token=p.token;accessExpiresAt=p.accessExpiresAt;sessionExpiresAt=p.sessionExpiresAt;message='';scheduleRenewal();if(changed)render();else feedback('');}
  catch(e){
    if(current!==generation)return;const failure=renewalFailure({status:e.status,now:Date.now(),accessExpiresAt});
    if(failure.action==='signed-out'){checking=false;reset('Sesi tidak berlaku. Masuk kembali.');}
    else if(failure.action==='keep'){message='Pemeriksaan sesi ditunda. Mencoba lagi sebentar lagi.';infoTone=true;feedback(message,'info');retryRenewal(failure.retryIn);}
    else unavailable('Sesi belum dapat diperiksa. Periksa koneksi lalu coba lagi.');
  }
}
async function logoutSession(){
  logoutPending=true;checking=true;checkMessage='Memastikan Anda keluar…';reset('');
  try{await sessionRequest('logout');logoutPending=false;checking=false;reset('Anda telah keluar. Izin perangkat tetap memerlukan login akun yang sah.','info');}
  catch{unavailable('Keluar belum dapat dipastikan. Periksa koneksi lalu coba lagi.');}
}
async function request(path,body){
  const response=await fetch(api+'/api/a2-3/'+path,{method:body===undefined?'GET':'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json',...(token?{'X-MSA-Session':'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const value=await response.json();if(!response.ok){if([401,403].includes(response.status)&&token){if(persistentMode){unavailable('Memeriksa kembali sesi akun…');$('account-session-retry').hidden=true;setTimeout(()=>{if(checking&&!logoutPending)void action(restoreSession);},0);}else reset('Akses akun atau penugasan tidak berlaku. Masuk kembali atau hubungi Admin.');}const error=Error(value.error??'Permintaan belum dapat diproses.');error.status=response.status;throw error;}return value;
}
function validProfile(p){return p&&typeof p.fullName==='string'&&typeof p.mentorId==='string'&&Array.isArray(p.groups)&&p.groups.every(g=>['schoolId','groupId','serviceSessionId','groupName','schoolName','mentorName','serviceDate'].every(k=>typeof g[k]==='string'));}
const dayParts=iso=>{const d=new Date(iso+'T12:00:00+07:00'),f=o=>d.toLocaleDateString('id-ID',{...o,timeZone:'Asia/Jakarta'});return {weekday:f({weekday:'short'}),day:f({day:'numeric'}),month:f({month:'short'}),long:f({dateStyle:'long'})};};
function groupCard(g,{backup=false,focus=false,cta=''}={}){
  const part=dayParts(g.serviceDate),today=g.serviceDate===jakartaToday(),tag=backup?'h3':'h2';
  return `<article class="account-group ui-service-card${backup?' mentor-backup-card':''}${focus?' mentor-focus-card':''}"><div class="ui-service-card__stub"><span>${esc(part.weekday)}</span><strong>${esc(part.day)}</strong><span>${esc(part.month)}</span></div><div class="ui-service-card__body"><div class="ui-service-card__top"><p class="eyebrow ui-service-card__org">${backup?'KELOMPOK BACKUP':'KELOMPOK UTAMA'}</p>${today?'<span class="ui-badge ui-badge--draft">Hari ini</span>':''}</div><${tag} class="ui-service-card__title">${esc(g.groupName)}</${tag}><p class="mentor-subtitle ui-service-card__meta">${esc(g.mentorName)}</p><p class="ui-service-card__meta">${icon('pin')}${esc(g.schoolName)} · ${esc(part.long)}</p>${cta}</div></article>`;
}
function startCta(state,offline,g){
  const {other,canOpen,locked,done}=secure.selection(g);
  const go='<span class="mentor-go" aria-hidden="true">'+icon('arrow')+'</span>',link=`<a class="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" href="#account-attendance"${other?` data-action="select-group" data-id="${esc(g.groupId)}" data-visit="${esc(g.serviceSessionId)}"`:''}>${done?'Lihat absensi':'Mulai absensi'}${go}</a>`;
  const off=reason=>`<button class="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" type="button" disabled>Mulai absensi${go}</button><p class="ui-btn__reason">${esc(reason)}</p>`;
  if(offline)return off('Hubungkan internet dulu. Absensi tidak tersedia saat offline.');
  if(['checking','pairing','associating'].includes(state.phase))return off('Memeriksa perangkat…');
  // The card leads to the step that is still missing instead of showing a dead button.
  if(state.phase!=='active')return `<a class="ui-btn ui-btn--primary ui-btn--lg ui-btn--block" href="#account-device">${state.phase==='association-required'?'Konfirmasi perangkat ini':'Aktifkan perangkat ini'}${go}</a>`;
  if(devicesOpen)return off('Tutup halaman Perangkat saya untuk membuka absensi.');
  if(!canOpen)return off('Perangkat ini belum diaktifkan untuk kelompok ini.');
  if(other&&locked)return off('Selesaikan atau muat ulang absensi kelompok yang sedang dipilih dulu.');
  return link;
}
function renderHome(state,offline){
  const chip=$('account-device-chip'),active=state.phase==='active',checking=['checking','pairing','associating'].includes(state.phase);
  const [name,text]=offline?['off','Offline · absensi tidak tersedia']:active?['phone','Perangkat terverifikasi']:checking?['wait','Memeriksa perangkat…']:state.phase==='association-required'?['phone','Perangkat perlu dikonfirmasi']:['phone','Perangkat belum aktif'];
  chip.innerHTML=icon(name)+'<span>'+esc(text)+'</span>';chip.dataset.state=offline?'offline':state.phase;chip.hidden=false;
  const focusGroup=profile.groups.find(g=>g.serviceDate===jakartaToday());
  $('account-groups').innerHTML=profile.groups.map(g=>groupCard(g,{focus:g===focusGroup,cta:startCta(state,offline,g)})).join('')||'<p>Belum ada penugasan yang sesuai. Hubungi Admin sebelum mengaktifkan perangkat.</p>';
  const backups=active&&!offline?secure.backupGroups():[];
  $('account-backup').hidden=!backups.length;
  $('account-backup').innerHTML=backups.map(g=>groupCard(g,{backup:true,cta:'<p class="ui-service-card__meta">Pilih di bagian Absensi.</p>'})).join('');
}
let lastAttendanceState='',lastDone='',typedCode='',typing=false;
function render(){
  // The redraw after a permission check must not end typing in the search field.
  const search=document.activeElement?.id==='secure-student-search'?document.activeElement:null,caret=search&&[search.selectionStart,search.selectionEnd];
  if(document.activeElement?.id==='account-code')typing=true;
  paint();applyScreen();
  // The code is typed over from a chat app; the check on the way back redraws the field. Kept in memory only.
  if($('account-code')){$('account-code').value=typedCode;if(typing&&document.activeElement===document.body)$('account-code').focus({preventScroll:true});typing=false;}
  if(search){const field=$('secure-student-search');field?.focus({preventScroll:true});field?.setSelectionRange(...caret);}
  // A failed save, a finished attendance and a reopened draft are reported at the top; in a long class the Mentor is further down and would miss it.
  const status=document.getElementById('attendance-status'),state=status?.dataset.state??'',done=status?.dataset.done??'';
  const failed=state!==lastAttendanceState&&['error','conflict'].includes(state),switched=lastAttendanceState==='saving'&&state==='saved'&&done!==lastDone;
  if((failed||switched)&&document.body.dataset.screen==='attendance')(document.querySelector('#account-attendance .success-panel')??status).scrollIntoView({block:'center'});
  lastAttendanceState=state;lastDone=done;
  if(!heldFocus||document.activeElement!==document.body)return;
  // Once saving or loading is over, a control that no longer exists (such as the status buttons) hands focus to the screen itself.
  const settled=['ready','saved','error','conflict'].includes(state);
  ($('account-attendance').querySelector(heldFocus)??(settled?$('account-attendance'):null))?.focus({preventScroll:true});
}
function paint(){
  if(!token)devicesOpen=false;if(!token||client.state.phase==='active')typedCode='';
  $('account-device-management').hidden=!token||!profile?.deviceManagement||!devicesOpen;
  $('account-manage-devices').hidden=!token||!profile?.deviceManagement;
  $('account-manage-devices').textContent=devicesOpen?'Kembali':'Perangkat saya';
  if(!token)devicesUI.reset();
  document.body.classList.toggle('account-authorized',!!token&&client.state.phase==='active');
  document.body.classList.toggle('account-signed-in',!!token);
  $('account-navigation').hidden=!token;
  $('account-nav-attendance').hidden=!token||client.state.phase!=='active'||devicesOpen||!navigator.onLine;
  $('account-session-check').hidden=!checking;$('account-session-message').textContent=checkMessage;
  $('account-login').hidden=!!token||checking;$('account-profile').hidden=!token;feedback(message,infoTone?'info':'error');
  $('account-device').hidden=!token;$('account-attendance').hidden=true;
  if(!token){$('account-name').textContent='';$('account-dates').replaceChildren();$('account-groups').replaceChildren();$('account-backup').replaceChildren();$('account-backup').hidden=true;$('account-device-chip').hidden=true;$('account-device').replaceChildren();$('account-attendance').replaceChildren();return;}
  $('account-name').textContent=profile.fullName;
  showAssignmentWeek(profile.groups);markNavigation();
  const state=client.state,offline=!navigator.onLine;renderHome(state,offline);
  if(offline){$('account-device').innerHTML=`<section class="panel mentor-offline" role="status">${icon('off')}<div><h2>Anda sedang offline</h2><p>Hubungkan internet atau jaringan lokal, lalu periksa akses kembali. Absensi tidak dikirim atau disimpan otomatis saat offline.</p></div></section>`;return;}
  if(!profile.groups.length){$('account-device').innerHTML='';return;}
  if(state.phase==='active'){
    $('account-device').innerHTML='<p class="info-box account-verified" role="status">Perangkat dan akun terverifikasi untuk pelayanan ini.</p>';$('account-attendance').hidden=devicesOpen;$('account-attendance').innerHTML=secure.view();return;
  }
  // The check on every return to the page leaves a form in use alone, so the keyboard stays open.
  if(state.phase==='checking'&&$('account-activation')&&(typing||typedCode))return;
  const deviceChecking=['checking','pairing','associating'].includes(state.phase);
  $('account-device').innerHTML=`<section class="panel account-activation-panel"><p class="eyebrow">AKSES PERANGKAT</p><h2>${state.phase==='association-required'?'Gunakan perangkat berizin ini':deviceChecking?'Memeriksa perangkat…':'Aktivasi perangkat diperlukan'}</h2><p role="status" aria-live="polite">${esc(state.message)}</p>${state.phase==='association-required'?'<p>Konfirmasikan pemakaian perangkat ini dengan akun Anda. Absensi terbuka setelah pemeriksaan berhasil.</p><button class="btn primary" data-account-action="associate">Gunakan perangkat ini</button>':deviceChecking?'':`<p>Setiap perangkat memerlukan aktivasi sendiri untuk penugasan di atas. Masuk saja belum membuka akses absensi.</p><form id="account-activation"><label for="account-code">Kode aktivasi<input id="account-code" type="password" required maxlength="22" autocomplete="one-time-code" autocapitalize="none" spellcheck="false"></label><button class="btn primary">Aktifkan perangkat</button></form>`}<div class="pairing-actions"><button class="btn" data-account-action="verify" ${deviceChecking?'disabled':''}>Periksa akses</button></div>${!deviceChecking?'<details class="account-device-help"><summary>Kode tidak berfungsi?</summary><p>Hapus izin lokal, lalu minta kode baru kepada Admin.</p><button class="btn" data-account-action="remove">Hapus izin lokal perangkat</button></details>':''}</section>`;
}
async function action(fn){if(busy)return;busy=true;try{await fn();}catch(e){if(persistentMode&&(e.name==='TimeoutError'||e instanceof TypeError||e.status>=500))unavailable('Sesi belum dapat diperiksa. Periksa koneksi lalu coba lagi.');else{infoTone=false;message=e.name==='TimeoutError'||e instanceof TypeError?'Koneksi belum tersedia. Periksa jaringan lalu coba lagi.':e.message;secure.reset();render();}}finally{busy=false;}}
function checkDeniedAccount(){if(!token){deniedCheckPending=false;return;}if(busy){setTimeout(checkDeniedAccount,100);return;}void action(async()=>{try{await request('context');}finally{deniedCheckPending=false;}});}
$('account-login-form').onsubmit=e=>{e.preventDefault();void action(async()=>{
  const current=++generation,username=$('account-username').value,password=$('account-password').value;$('account-password').value='';const submit=$('account-login-form').querySelector('button[type=submit]');submit.disabled=true;submit.textContent='Memeriksa akun…';$('account-login-form').setAttribute('aria-busy','true');
  $('account-password').type='password';$('account-show-password').textContent='Tampilkan';$('account-show-password').setAttribute('aria-label','Tampilkan kata sandi');$('account-show-password').setAttribute('aria-pressed','false');
  try{const p=persistentMode?await sessionRequest('login',{username,password,persistent:$('account-remember').checked}):await request('login',{username,password});if(current!==generation)return;if(persistentMode)await acceptSession(p,current);else{if(!validProfile(p)||!/^[-\w]{43}$/.test(p.token??''))throw Error('Respons akun belum dapat diperiksa.');profile=p;token=p.token;message='';render();await client.restore();}}
  finally{submit.disabled=false;submit.textContent='Masuk';$('account-login-form').removeAttribute('aria-busy');}
// The reason for a refused sign-in is above the form; on a small phone it is out of view.
}).then(()=>{if(message)$('account-feedback').scrollIntoView?.({block:'nearest'});});};
// A press during the permission check waits for it, also when that check fails. "sure" answers the question about unsent attendance, so what is marked while waiting is asked about as well.
let logoutTimer=0;
const logout=(sure=false)=>{
  const waiting=logoutTimer;clearTimeout(waiting);logoutTimer=0;
  if(!sure&&token&&secure.unsent()){logoutPending=false;return void askLogout();}
  if(busy){if(!waiting)feedback('Keluar sesudah pemeriksaan selesai…','info');logoutPending=persistentMode;logoutTimer=setTimeout(()=>{if(token||logoutPending)logout(sure);},100);return;}
  void action(async()=>{if(persistentMode){secure.reset(true);await logoutSession();}else{await request('logout',{});secure.reset(true);reset('Anda telah keluar. Izin perangkat tetap memerlukan login akun yang sah.','info');}});
};
$('account-logout').onclick=()=>logout();
function askLogout(){
  openModal('Keluar sekarang?','<p class="modal-copy">Ada absensi yang belum pasti tersimpan. Bila Anda keluar, absensi itu tidak dikirim ulang.</p>','<button class="btn" type="button" data-action="close-modal">Batal</button><button class="btn primary" type="submit">Keluar</button>',()=>{closeModal();logout(true);});
}
$('account-session-retry').onclick=()=>void action(logoutPending?logoutSession:restoreSession);
$('account-manage-devices').onclick=()=>{devicesOpen=!devicesOpen;render();if(devicesOpen)void devicesUI.load().then(()=>$('account-device-management').scrollIntoView({block:'start'}));};
// The Mentor confirms a device in order to record attendance, so continue there.
async function associate(){await client.associate();if(token&&client.state.phase==='active')location.hash='#account-attendance';}
async function verify(){const current=generation,p=await request('context');if(current!==generation)return;if(!validProfile(p))throw Error('Penugasan belum dapat diperiksa.');profile=p;message='';await client.restore();if(client.state.phase==='active')await secure.refresh({quiet:true});render();}
$('account-device').onsubmit=e=>{if(e.target.id!=='account-activation')return;e.preventDefault();if(e.submitter)e.submitter.textContent='Memeriksa…';activate($('account-code').value.trim());};
// A press during the permission check waits for it; the code is cleared only when it is really sent.
let activating=0;
function activate(code){
  clearTimeout(activating);if(busy){activating=setTimeout(activate,100,code);return;}
  if(!token||!$('account-code'))return;
  $('account-code').value=typedCode='';devicesOpen=false;void action(()=>client.activate(code));
}
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-account-action]')?.dataset.accountAction;if(a){void action(()=>a==='associate'?associate():a==='remove'?client.remove():verify());return;}
  const node=e.target.closest('[data-action]');if(!node)return;if(node.dataset.action==='close-modal'){closeModal();return;}secure.action(node.dataset.action,node.dataset.id,node.dataset.visit);
});
document.addEventListener('change',e=>{if(e.target.matches('[data-secure-status-id]'))secure.input(e.target);});
document.addEventListener('input',e=>{if(e.target.id==='secure-student-search')secure.input(e.target);if(e.target.id==='account-code')typedCode=e.target.value;});
$('account-modal-form').onsubmit=e=>{e.preventDefault();modalHandler?.(new FormData(e.target));};
window.addEventListener('offline',()=>{if(persistentMode)unavailable('Koneksi terputus. Hubungkan kembali untuk memeriksa sesi.');else{secure.reset();infoTone=false;message='Koneksi terputus. Periksa akses kembali setelah terhubung.';render();}});
window.addEventListener('online',()=>{if(persistentMode&&checking)void action(logoutPending?logoutSession:restoreSession);else if(token)void action(verify);});
window.addEventListener('focus',()=>{if(token&&!busy)void action(persistentMode&&Date.now()>=accessExpiresAt-60000?renewSession:verify);});
window.addEventListener('pagehide',e=>{if(persistentMode&&e.persisted){checking=true;checkMessage='Memeriksa sesi akun…';reset('');}});
window.addEventListener('pageshow',e=>{if(persistentMode&&e.persisted)void action(restoreSession);});
render();
if(persistentMode)void action(()=>restoreSession(true));

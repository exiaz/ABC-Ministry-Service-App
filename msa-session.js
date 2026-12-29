import {msaBrand} from './msa-brand.js';
import {loadPublishedAppearance} from './msa-appearance-runtime.js';
// This marker only controls local UI state. It is never accepted as a bearer;
// the opt-in launcher server authenticates its HttpOnly cookie independently.
export const portalMarker='portal-session';
export const isMsaPortal=()=>typeof document!=='undefined'&&document.body.dataset.msaPortal==='true';
// Organisasi aktif (hanya ada bila profil sesi memuat `organizations`). Disimpan per uid di sessionStorage sebagai petunjuk tampilan, bukan kontrol akses.
let orgs=[],activeOrg='',sessionUid='',orgUi,orgRevokedNote='';
const orgKey=uid=>'msa-org:'+uid;
export function setMsaOrganizations(profile){
  orgRevokedNote='';sessionUid=profile?.uid??'';
  if(!Array.isArray(profile?.organizations)){orgs=[];activeOrg='';return;}
  orgs=profile.organizations;let saved='';
  try{saved=sessionStorage.getItem(orgKey(profile.uid))??'';}catch{/* Hanya petunjuk tampilan. */}
  activeOrg=(orgs.find(o=>o.id===saved)??orgs.find(o=>o.status==='active')??orgs[0])?.id??'';
  try{if(activeOrg)sessionStorage.setItem(orgKey(profile.uid),activeOrg);}catch{/* Hanya petunjuk tampilan. */}
}
export const msaActiveOrganization=()=>orgs.find(o=>o.id===activeOrg);
export const msaOrganizations=()=>orgs.slice();
// Daftar halaman yang diizinkan server: modul global ditambah modul per organisasi.
// Sub-pages without their own module tile open under their parent module; the server still checks each request.
const subPages={'/msa-rundown.html':'/msa-events.html','/msa-rundown-field.html':'/msa-events.html','/msa-invitations.html':'/msa-events.html'};
const profilePaths=(profile,pathname=typeof location!=='undefined'?location.pathname:'',search=typeof location!=='undefined'?location.search:'')=>{
  const orgs=profile.organizations??[];
  const basePaths=profile.modules.map(m=>m.href);
  if(pathname==='/msa-invitations.html'&&Array.isArray(profile.organizations)){
    const targetOrg=new URLSearchParams(search).get('org')?.trim()||activeOrg;
    const scoped=targetOrg?orgs.filter(o=>o.id===targetOrg):orgs;
    const orgPaths=scoped.flatMap(o=>o.modules??[]).map(m=>m.href);
    const extras=Object.keys(subPages).filter(p=>orgPaths.includes(subPages[p]));
    if(scoped.some(o=>o.invitations===true)&&!orgPaths.includes('/msa-invitations.html')&&!extras.includes('/msa-invitations.html'))extras.push('/msa-invitations.html');
    return [...orgPaths,...extras];
  }
  const paths=[...basePaths,...orgs.flatMap(o=>o.modules??[])].map(m=>m.href);
  const extras=Object.keys(subPages).filter(p=>paths.includes(subPages[p]));
  if(orgs.some(o=>o.invitations===true)&&!paths.includes('/msa-invitations.html')&&!extras.includes('/msa-invitations.html'))extras.push('/msa-invitations.html');
  return [...paths,...extras];
};
async function orgRevoked(){
  const gone=msaActiveOrganization();
  let fresh;try{const r=await msaFetch('/api/portal/session',{signal:AbortSignal.timeout(15000)});if(r.ok)fresh=await r.json();}catch{/* Daftar lokal dipakai. */}
  orgs=Array.isArray(fresh?.organizations)?fresh.organizations:orgs.filter(o=>o.id!==activeOrg);activeOrg='';
  orgRevokedNote='Akses ke '+(gone?.name??'organisasi ini')+' berakhir.'+(orgs.length?' Pilih organisasi lain.':'');
  orgUi?.revoke(orgRevokedNote);
}
export async function msaFetch(path,options={}){
  if(!isMsaPortal())return fetch(path,options);
  const url=new URL(path,location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return fetch(path,options);
  const headers=new Headers(options.headers);
  if(headers.get('Authorization')==='Bearer '+portalMarker)headers.delete('Authorization');
  if(headers.has('Authorization'))return fetch(path,options);
  // Public submission must not require a management session.
  if(['/api/a2-2/register','/api/a2-4b/request','/api/a2-4b/reset'].includes(url.pathname))return fetch(path,options);
  if(['/api/a1/logout','/api/admin/logout'].includes(url.pathname))path='/api/portal/logout';
  if(url.pathname==='/api/a1/login')path='/api/portal/login';
  if(!String(path).startsWith('/api/portal/'))path='/api/portal/dispatch'+url.pathname+url.search;
  headers.set('X-MSA-Portal','1');
  const dispatched=String(path).startsWith('/api/portal/dispatch/');
  // Konteks organisasi hanya petunjuk; server memeriksa ulang terhadap daftar terkini.
  // options.organization: one request for another listed organization (5A D1 combined report); the server checks it the same way.
  const org=options.organization??activeOrg;
  if(dispatched&&org)headers.set('X-MSA-Organization',org);
  const response=await fetch(path,{...options,headers,credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(dispatched&&activeOrg&&org===activeOrg&&response.status===403)response.clone().json().then(v=>{if(v?.code==='organization-revoked')void orgRevoked();}).catch(()=>{});
  if(url.pathname==='/api/a1/login'&&response.ok){const profile=await response.json();return new Response(JSON.stringify({...profile,token:portalMarker}),{status:200,headers:{'Content-Type':'application/json'}});}
  return response;
}
// Kapsul sementara selama daftar organisasi dimuat; hanya bila sesi ini pernah memilih organisasi (petunjuk di sessionStorage). Dilepas removeShell saat shell terpasang.
const orgHint=()=>{try{return Object.keys(sessionStorage).some(k=>k.startsWith('msa-org:'));}catch{return false;}};
function orgPlaceholder(failed){
  document.getElementById('msa-org')?.remove();
  const root=document.createElement('div');root.id='msa-org';root.className='msa-org';
  const trigger=document.createElement('div');trigger.className='msa-org-trigger';
  trigger.innerHTML='<span class="msa-org-initial" aria-hidden="true">'+(failed?'!':'…')+'</span><span class="msa-org-name">'+(failed?'Daftar organisasi gagal dimuat':'Memuat organisasi…')+'</span>';
  if(failed){
    const box=document.createElement('div'),text=document.createElement('p'),retry=document.createElement('button');
    box.className='msa-org-sheet msa-org-sheet--inline';box.id='msa-org-error';text.className='msa-org-note';text.setAttribute('role','alert');text.textContent='Periksa sambungan internet, lalu coba lagi. Tidak ada data yang berubah.';
    retry.type='button';retry.className='ui-btn ui-btn--secondary';retry.textContent='Coba lagi';retry.onclick=()=>location.reload();box.append(text,retry);root.append(trigger,box);
  }else{trigger.setAttribute('aria-busy','true');trigger.setAttribute('role','status');root.append(trigger);}
  document.body.append(root);void ensureUiStyles();
}
// options.onDenied: halaman yang menampilkan keadaan "ditolak" sendiri (tanpa permintaan data) alih-alih kembali ke Beranda.
export async function resumeMsaSession(ready,{redirect=true,onDenied}={}){
  if(!isMsaPortal())return;
  const pending=document.querySelector('main > [aria-busy="true"]');
  if(pending?.textContent.trim()==='Memeriksa sesi MSA…'){
    const status=document.createElement('span');status.className='ui-sr-only';status.setAttribute('role','status');status.textContent=pending.textContent;
    const preview=document.createElement('div');preview.className='msa-page-preview';
    if(!document.querySelector('main h1')){
      const back=document.createElement('a'),title=document.createElement('h1');
      back.className='ui-btn ui-btn--icon';back.href=subPages[location.pathname]??'/';
      back.setAttribute('aria-label',subPages[location.pathname]?'Kembali ke pelayanan':'Kembali ke Beranda');
      back.append(icon('arrow-left'));title.textContent=document.title.split('·').at(-1).trim();
      preview.append(back,title);
    }
    pending.replaceChildren(status,preview);
  }
  const hinted=location.pathname!=='/msa-office.html'&&orgHint();if(hinted)orgPlaceholder(false);
  let reachable=false;
  try{
    const response=await msaFetch('/api/portal/session',{signal:AbortSignal.timeout(15000)});
    reachable=response.status<500;
    if(!response.ok)throw Error();
    const profile=await response.json();setMsaOrganizations(profile);
    if(location.pathname!=='/'&&!profilePaths(profile).includes(location.pathname)){
      if(onDenied){await onDenied(profile);await mountMsaShell(profile);return;}
      if(redirect)location.replace('/');return;
    }
    if(isMsaPortal())void loadPublishedAppearance();
    // The page's own "Periksa ulang izin" and "Keluar" buttons move into the Akun menu instead of being shown twice.
    await Promise.all([ready(profile,portalMarker),mountMsaShell(profile,{accountActions:document.querySelector('.event-account-actions,.core-account-actions')??undefined})]);
    const hideMain=()=>{const m=document.getElementById('admin-root')??document.querySelector('main');if(m)m.hidden=true;};
    warnSessionEnd(profile.expiresAt);
    if(Number.isFinite(profile.expiresAt))setTimeout(()=>{stored(endedKey,true);window.dispatchEvent(new Event('msa-session-ended'));clearMsaShell();hideMain();location.replace('/');},Math.max(0,profile.expiresAt-Date.now()));
    const verify=async()=>{
      try{const r=await msaFetch('/api/portal/session',{signal:AbortSignal.timeout(15000)});const fresh=r.ok?await r.json():null;
        // Another account signed in from another tab: this page still shows the data of the first one.
        if(fresh&&fresh.uid!==profile.uid){window.dispatchEvent(new Event('msa-session-ended'));hideMain();location.reload();return;}
        const allowed=!!fresh&&profilePaths(fresh).includes(location.pathname);if(r.status===401||r.status===403||r.ok&&!allowed){if(r.status===401)stored(endedKey,true);window.dispatchEvent(new Event('msa-session-ended'));hideMain();location.replace('/');}}catch{/* Existing page requests still fail closed on connectivity loss. */}
    };
    window.addEventListener('focus',verify);
    window.addEventListener('pageshow',e=>{if(e.persisted){hideMain();location.reload();}});
  }catch{
    // Galat jaringan/server (bukan 401/403): tampilkan keadaan galat dengan "Coba lagi" alih-alih kembali ke Beranda.
    if(hinted&&!reachable){orgPlaceholder(true);return;}
    document.getElementById('msa-org')?.remove();if(redirect)location.replace('/');
  }
}


export const msaRoleLabel=role=>({superadmin:'Superadmin',admin:'Admin',pic:'Admin',volunteer:'Mentor / Volunteer'}[role]??'Akun pelayanan');
// Kerangka bersama halaman portal: sidebar terang (desktop), bilah bawah Beranda · Pelayanan · tombol tengah · Kelola · Akun (ponsel), banner pilot.
const spriteHref='/assets/icons/ui-sprite.svg#ui-i-',createKey='msa-can-create',bannerKey='msa-pilot-banner-closed';
const navIcons={'/':'house','/msa-roles.html':'key','/msa-appearance.html':'file-pen','/msa-templates.html':'list-checks','/msa-events.html':'handshake','/msa-events.html#kalender':'calendar-days','/msa-partners.html':'school','/msa-stories.html':'book-open','/msa-recap.html':'chart-column','/msa-core.html':'layers','/msa-dashboard.html':'layout-dashboard','/msa-volunteers.html':'users','/msa-assignments.html':'arrow-left-right','/msa-inventory.html':'package','/msa-finance.html':'banknote','/msa-office.html':'map-pin','/msa-reports.html':'chart-column','/msa-users.html':'shield','/msa-devices.html':'phone','/msa-accounts.html':'key','/msa-access.html':'lock','/msa-partner-kinds.html':'list-checks','/msa-import.html':'upload','/identity-review.html':'eye','/account-recovery.html':'history','/migration-readiness.html':'clipboard-check','/visual-studio.html':'file-pen'};
let navigationMedia,navigationMediaChange,shellCleanup,createCleanup,shellToken=0,actionList=[];
const stored=(key,value)=>{try{if(value===undefined)return sessionStorage.getItem(key)==='1';value?sessionStorage.setItem(key,'1'):sessionStorage.removeItem(key);}catch{/* Hanya petunjuk tampilan; server tetap memeriksa izin. */}return false;};
// Display only: the server sets the end of the session. The home page reads the note once to explain why it shows the sign-in form.
const endedKey='msa-session-over',WARN_MS=180000;
export const takeSessionEnded=()=>{const ended=stored(endedKey);stored(endedKey,false);return ended;};
function warnSessionEnd(expiresAt){
  if(!Number.isFinite(expiresAt))return;
  setTimeout(()=>{
    const box=document.createElement('div'),text=document.createElement('p'),close=document.createElement('button');
    box.id='msa-session-warning';box.setAttribute('role','alert');box.popover='manual';
    text.textContent='Sesi berakhir pukul '+new Date(expiresAt).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})+'. Simpan isian Anda sekarang, lalu masuk kembali.';
    close.type='button';close.className='ui-btn ui-btn--secondary';close.textContent='Mengerti';close.onclick=()=>box.remove();box.append(text,close);
    // Everything outside an open dialog is inert, so the message goes inside it and moves back out when the dialog closes.
    const show=()=>{
      const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);(dialog??document.body).append(box);box.showPopover?.();
      dialog?.addEventListener('close',()=>{if(box.parentNode===dialog)show();},{once:true});
    };
    show();
  },Math.max(0,expiresAt-Date.now()-WARN_MS));
}
function icon(name,small){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('class','ui-icon'+(small?' ui-icon--sm':''));svg.setAttribute('aria-hidden','true');use.setAttribute('href',spriteHref+name);svg.append(use);return svg;
}
function ensureUiStyles(){
  return Promise.all(['/ui/msa-tokens.css','/ui/msa-components.css'].map(href=>document.querySelector('link[href="'+href+'"]')?undefined:new Promise(resolve=>{
    const link=document.createElement('link');link.rel='stylesheet';link.href=href;link.onload=link.onerror=resolve;document.head.append(link);
  })));
}
// Disabling the pressed button drops keyboard focus to the page. Give it back, unless the action moved focus or closed the sheet.
export function refocus(button){if(button?.isConnected&&[document.body,null].includes(document.activeElement))button.focus({preventScroll:true});}
// Locks page controls while a request runs. data-locked keeps their normal look, so short loads do not flash grey.
// Shell controls stay usable. The returned function unlocks only what this call locked.
export function lockControls(selector){
  const nodes=[...document.querySelectorAll(selector)].filter(n=>!n.disabled&&!n.closest('#msa-navigation,#msa-pilot-banner,#msa-org'));
  // Text inputs are left out so a phone keyboard stays closed.
  const pressed=nodes.find(n=>n===document.activeElement&&n.matches('button,select'));
  for(const n of nodes){n.disabled=true;n.dataset.locked='';}
  return ()=>{for(const n of nodes){n.disabled=false;delete n.dataset.locked;}refocus(pressed);};
}
function removeShell(){
  shellCleanup?.();shellCleanup=undefined;
  if(navigationMediaChange)navigationMedia.removeEventListener('change',navigationMediaChange);navigationMediaChange=undefined;
  document.getElementById('msa-navigation')?.remove();document.getElementById('msa-skip')?.remove();document.getElementById('msa-pilot-banner')?.remove();document.getElementById('msa-org')?.remove();document.body.classList.remove('msa-shell-active','msa-org-active');
}
export function clearMsaShell(){shellToken++;actionList=[];orgs=[];activeOrg='';orgRevokedNote='';rememberActions([]);removeShell();}
function updateMsaNavigation(){
  const current=location.pathname==='/'?(location.hash==='#modul'?'/#modul':'/'):location.pathname;
  if(location.hash==='#modul'){const menu=document.getElementById('modul');if(menu)menu.open=true;}
  document.querySelectorAll('#msa-navigation a').forEach(a=>{if(a.getAttribute('href')===current)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  const menu=document.getElementById('modul');if(menu)menu.dataset.current=String(Boolean(menu.querySelector('a[aria-current]')));
}
if(typeof window!=='undefined')window.addEventListener('hashchange',updateMsaNavigation);
// A page that opens a detail with #hash: a detail opened from the list is marked, so its back arrow really goes back and the
// phone's Back button does not reopen what was just closed. A detail opened directly makes room for the list.
if(typeof window!=='undefined')window.addEventListener('hashchange',e=>{if(location.hash&&!new URL(e.oldURL).hash)history.replaceState({...history.state,fromList:true},'');});
export const backToList=()=>{if(history.state?.fromList)history.back();else location.replace('#');};
// The page of one service; without a service the services module itself.
export const serviceHref=(org,event)=>'/msa-events.html'+(org&&event?'#organization='+encodeURIComponent(org)+'&event='+encodeURIComponent(event):'');
// Keep the service shortcut and the invitation queue on the same eligibility rule.
export function invitationFollowUp(row,closed){
  if(closed||!['pending','tentative'].includes(row.invitationStatus))return '';
  if(row.messageStatus==='failed')return 'Periksa pesan yang gagal.';
  if(row.messageStatus==='marked-sent')return 'Periksa jawaban sebelum mengingatkan Volunteer.';
  if(row.messageKind==='reminder')return row.messageStatus==='draft'?'Buka draf pengingat.':'Periksa apakah pengingat sudah dikirim.';
  return '';
}
function fillNavItem(el,label,iconName){
  const glyph=document.createElement('span'),text=document.createElement('span');
  glyph.className='ui-nav__icon msa-nav-icon';glyph.setAttribute('aria-hidden','true');glyph.append(icon(iconName));text.textContent=label;el.append(glyph,text);return el;
}
function navItem(href,label,iconName,extra){
  const a=document.createElement('a');a.className='ui-nav__item'+(extra?' '+extra:'');a.href=href;return fillNavItem(a,label,iconName);
}
// Ubin menu (komponen R0): ikon dalam lingkaran + label satu tautan.
// Label pendek untuk menu (gaya pengaturan ponsel); nama aksesibel tetap label lengkap dari server dan memuat teks pendek (WCAG 2.5.3).
const shortLabels={'/msa-core.html':'Organisasi','/msa-users.html':'Pengguna & izin','/identity-review.html':'Identitas & perangkat','/account-recovery.html':'Pemulihan akun','/migration-readiness.html':'Kesiapan migrasi'};
function menuTile(item,tone){
  const a=document.createElement('a'),disc=document.createElement('span'),label=document.createElement('span'),short=shortLabels[item.href];a.className='ui-tile';a.href=item.href;
  disc.className='ui-disc ui-disc--sm'+(tone?' ui-disc--'+tone:'');disc.setAttribute('aria-hidden','true');disc.append(icon(item.icon??navIcons[item.href]??'info'));
  label.className='msa-tile-label';label.textContent=short??item.label;if(short)a.setAttribute('aria-label',item.label);
  const chevron=icon('chevron-right',true);chevron.classList.add('msa-tile-chevron');a.append(disc,label,chevron);return a;
}
// Android Back closes a sheet that is not a dialog, instead of leaving the page behind it. Returns the function that ends the watch.
export function closeOnBack(close){
  if(!('CloseWatcher' in window))return ()=>{};
  const watcher=new CloseWatcher();watcher.onclose=close;return ()=>watcher.destroy();
}
// Lembar menu (Kelola dan tombol tengah): Escape menutup, Tab terkurung, gulir halaman dikunci di bawah 1101 px, fokus kembali ke tombol.
// `always`: lembar tetap berlaku di desktop (tombol tengah); Kelola menjadi daftar tetap terbuka di desktop.
function syncScrollLock(){document.body.style.overflow=!navigationMedia?.matches&&document.querySelector('#msa-navigation .msa-sheet[open]')?'hidden':'';}
function sheetBehavior(menu,always){
  const summary=menu.querySelector('summary'),panel=menu.querySelector('.msa-nav-panel'),active=()=>menu.open&&(always||!navigationMedia.matches);
  const key=e=>{
    if(!active())return;
    if(e.key==='Escape'){menu.open=false;summary.focus();return;}
    if(e.key!=='Tab')return;
    const items=[summary,...Array.from(panel.querySelectorAll('a,button,input')).filter(el=>el.getClientRects().length)],at=items.indexOf(document.activeElement);
    if(at<0||(e.shiftKey&&at===0)||(!e.shiftKey&&at===items.length-1)){e.preventDefault();items[e.shiftKey?items.length-1:0].focus();}
  };
  const outside=e=>{if(active()&&!menu.contains(e.target))menu.open=false;};
  let endWatch;
  const toggle=()=>{
    endWatch?.();endWatch=undefined;syncScrollLock();
    if(!active())return;
    panel.querySelector('button,a')?.focus();
    endWatch=closeOnBack(()=>{menu.open=false;summary.focus();});
  };
  menu.addEventListener('toggle',toggle);
  // Tautan ke halaman yang sama (hash) tidak memuat ulang halaman: tutup lembar sendiri.
  panel.addEventListener('click',e=>{if(active()&&e.target.closest('a'))menu.open=false;});
  document.addEventListener('keydown',key);document.addEventListener('click',outside);
  return ()=>{endWatch?.();menu.removeEventListener('toggle',toggle);document.removeEventListener('keydown',key);document.removeEventListener('click',outside);};
}
// Last action list for this account and organization, so the centre button looks the same on every page.
// A display hint only: the server checks each action.
function rememberActions(list){try{if(list.length)sessionStorage.setItem(createKey,JSON.stringify({uid:sessionUid,org:activeOrg,list}));else sessionStorage.removeItem(createKey);}catch{/* Display hint only. */}}
function rememberedActions(){try{const v=JSON.parse(sessionStorage.getItem(createKey));return v.uid===sessionUid&&v.org===activeOrg?validActions(v.list):[];}catch{return [];}}
const validActions=actions=>(Array.isArray(actions)?actions:[]).filter(a=>a&&typeof a.href==='string'&&/^\/(?!\/)/.test(a.href)&&typeof a.label==='string'&&a.label);
const createAction={href:'/msa-events.html#baru',label:'Buat pelayanan',icon:'plus'};
// Tombol tengah: 0 aksi = tidak tampil (bilah 4 kolom), 1 aksi = tautan langsung, 2+ aksi = lembar "Buat atau catat".
// Daftar aksi berasal dari server; menyembunyikan tombol bukan kontrol akses.
export function setMsaActions(actions){
  actionList=validActions(actions);rememberActions(actionList);renderCreate();
}
// Pages that only know the create permission keep the other remembered actions.
export const setMsaCreate=allowed=>setMsaActions([...(allowed===true?[createAction]:[]),...(actionList.length?actionList:rememberedActions()).filter(a=>a.href!==createAction.href)]);
function renderCreate(){
  const nav=document.querySelector('#msa-navigation nav');if(!nav)return;
  createCleanup?.();createCleanup=undefined;nav.querySelector('[data-msa-center]')?.remove();syncScrollLock();
  if(!actionList.length)return;
  if(actionList.length===1){const [a]=actionList,fab=navItem(a.href,a.label,a.icon??'plus','ui-nav__item--fab');fab.id='msa-create';fab.dataset.msaCenter='';nav.append(fab);return;}
  const menu=document.createElement('details'),summary=document.createElement('summary'),panel=document.createElement('div'),tiles=document.createElement('div');
  menu.className='msa-nav-create msa-sheet';menu.dataset.msaCenter='';summary.id='msa-create';summary.className='ui-nav__item ui-nav__item--fab';fillNavItem(summary,'Buat atau catat','plus');
  panel.className='msa-nav-panel';tiles.className='ui-tiles';tiles.append(...actionList.map(a=>menuTile(a,'yellow')));panel.append(tiles);menu.append(summary,panel);nav.append(menu);
  createCleanup=sheetBehavior(menu,true);
}
// Shown inside a form sheet when the server refuses an outdated revision; the page behind it is reloaded, so reopening shows the current data.
export const msaStaleText='Data ini sudah berubah sejak lembar dibuka. Tutup lembar ini, lalu buka lagi untuk melihat versi terbaru.';
// A lost answer does not tell whether the server saved. A sheet keeps one request ID while it is open, so pressing again cannot record twice.
export const msaUnsureText=label=>'Server tidak menjawab, jadi belum pasti tersimpan. Tekan '+label+' lagi; tidak akan tercatat dua kali.';
// 409 inside a sheet. A used request ID means the lost answer was a success and the input was changed after it.
export const msaConflictText=(error='sudah berubah')=>/sudah berubah/.test(error)?msaStaleText:/ID pengajuan telah digunakan/.test(error)?'Kiriman pertama tadi sudah tersimpan. Isian yang Anda ubah sesudahnya belum. Tutup lembar ini, lalu periksa datanya.':error;
// Shared confirmation dialog. Resolves true only for the action button; Batal, Escape and an outside tap resolve false.
export function msaConfirm(title,text,action){
  return new Promise(resolve=>{
    const d=document.createElement('dialog');d.className='msa-confirm ui-tokens';d.setAttribute('aria-labelledby','msa-confirm-title');
    d.innerHTML='<h2 id="msa-confirm-title">'+uiEsc(title)+'</h2><p>'+uiEsc(text)+'</p><div class="msa-confirm-actions"><button type="button" class="ui-btn ui-btn--gray" value="0">Batal</button><button type="button" class="ui-btn ui-btn--primary" value="1">'+uiEsc(action)+'</button></div>';
    d.addEventListener('click',e=>{const b=e.target.closest('button');if(b)d.close(b.value);else if(e.target===d)d.close('0');});
    d.addEventListener('close',()=>{d.remove();resolve(d.returnValue==='1');});
    document.body.append(d);d.showModal();d.querySelector('button').focus();
  });
}
// Something opened inside a page has no address of its own. One history step lets Back (browser or phone) close it instead of
// leaving the module. close() returns null when nothing is open, true when it stays open (the user is asked first), false when closed.
// Steps are numbered: open(true) gives a part inside an opened part its own step, made by the tap that opens it. Chrome skips a step
// that the page adds back by itself, so without this a second Back without a touch in between would leave the module.
export function historyStep(close){
  const at=()=>Number(history.state?.msaStep)||0;
  let depth,url;
  const add=step=>{history.pushState({msaStep:step},'');open.sync();},open=nested=>{if(!at()||nested===true)add(at()+1);};
  // For a page that replaces the address or the state of its current entry itself.
  open.sync=()=>{depth=at();url=location.href;};
  open.sync();
  window.addEventListener('popstate',()=>{
    const was=depth,from=url;open.sync();
    // Another address is another view; the page follows its hash.
    if(depth>=was||url!==from)return;
    const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);
    if(dialog){add(was);dialog.requestClose?.();return;}
    const stays=close();
    // Already closed on the page itself: this step is spent, so go on to where the user wants to go.
    if(stays===null)history.back();else if(stays)add(was);
  });
  return open;
}
// True after Back or a reload. The menu link of the same address keeps history.state as well, but it means the page itself.
export const reopened=()=>performance.getEntriesByType('navigation')[0]?.type!=='navigate';
// For close(): asks before typed input is dropped, and keeps the opened part (and its step) until then.
export function askThenClose(close){void msaConfirm('Buang isian?','Isian yang belum disimpan akan hilang.','Buang isian').then(ok=>{if(ok)close();});return true;}
// Form sheets: Android Back, Batal and an outside tap ask first when the sheet holds unsaved input.
// Marks live on the controls, so a sheet that re-renders after saving is clean again. A saving sheet keeps its own rules.
const unsavedSheet=d=>d?.localName==='dialog'&&d.querySelector('[data-close]')&&!d.querySelector('[aria-busy="true"]')&&[...d.querySelectorAll('[data-edited]')].some(n=>n.value.trim()!==''&&n.value!==n.defaultValue);
// A save on its way cannot be taken back, so its sheet stays open until the server answers.
const savingSheet=d=>d?.localName==='dialog'&&!!d.querySelector('form[aria-busy="true"]');
const markEdited=e=>{const n=e.target;if(n.matches?.(':is(dialog,form[data-guard]) :is(input:not([type=search],[type=checkbox],[type=radio]),textarea,select)')){n.dataset.edited='';leaving=false;}};
// Reloading or leaving the page asks as well, also for page forms marked data-guard. Selects in those keep their value after a reset, so typed text decides.
const unsavedForm=f=>[...f.querySelectorAll(':is(input,textarea)[data-edited]')].some(n=>n.getClientRects().length&&n.value.trim()!==''&&n.value!==n.defaultValue);
export const hasUnsaved=()=>[...document.querySelectorAll('dialog[open]')].some(unsavedSheet)||[...document.querySelectorAll('form[data-guard]')].some(unsavedForm);
// For views with their own hash. The address has already changed when the page hears of Back or a link; with unsaved input it goes
// back until the user answers. discard() must make unsaved() false, because leaving is one more step back.
let askingLeave=false;
export async function mayLeave(e,unsaved,discard,ask=()=>msaConfirm('Buang isian?','Isian yang belum disimpan akan hilang.','Buang isian')){
  if(!unsaved())return true;
  history.pushState(location.hash?null:{fromList:true},'',e.oldURL);
  if(askingLeave)return false;
  askingLeave=true;const ok=await ask();askingLeave=false;
  if(ok){discard();history.back();}
  return false;
}
// Exits the app itself makes (session ended, confirmed sign-out, organization switch) are never held up.
let leaving=false;
const askDiscard=(d,e)=>{e.preventDefault();e.stopImmediatePropagation();void msaConfirm('Buang isian?','Isian yang belum disimpan akan hilang.','Buang isian').then(ok=>{if(ok)d.close();});};
// The browser writes its own validation bubbles in the phone's language; the app is Indonesian.
function invalidText(n){
  const v=n.validity;
  if(v.valueMissing)return n.localName==='select'?'Pilih salah satu.':n.type==='checkbox'?'Centang untuk melanjutkan.':'Wajib diisi.';
  if(v.tooShort)return 'Isi minimal '+n.minLength+' karakter.';
  if(v.rangeUnderflow&&n.type==='number')return 'Isi angka '+n.min+' atau lebih.';
  if(v.rangeOverflow&&n.type==='number')return 'Isi angka '+n.max+' atau kurang.';
  if(v.rangeUnderflow||v.rangeOverflow)return 'Pilih tanggal dalam rentang yang diizinkan.';
  if(v.stepMismatch)return 'Angka tidak sesuai kelipatan yang diizinkan.';
  if((v.patternMismatch||v.typeMismatch)&&n.title)return n.title;
  return 'Periksa format isian ini.';
}
const clearInvalid=n=>{if(n?.dataset?.invalidText!==undefined){delete n.dataset.invalidText;n.setCustomValidity('');}};
// The browser counts spaces as text; the server trims them and then refuses without naming the field.
const checkBlank=n=>{
  if(!['text','textarea'].includes(n.type)||!n.value||n.value===n.value.trim())return;
  const length=n.value.trim().length,least=n.minLength>0?n.minLength:1;
  if(length<least&&(length||n.required)){n.dataset.invalidText='';n.setCustomValidity(length?'Isi minimal '+least+' karakter.':'Wajib diisi.');}
};
// Android can resize the viewport after focus without revealing the form actions.
function revealMobileField(){
  const field=document.activeElement;
  if(!field?.matches('input,textarea')||!matchMedia('(max-width:1100px) and (max-height:500px)').matches)return;
  if(field.matches('#vol-q,#msa-query')){
    if(field.form.getBoundingClientRect().bottom>innerHeight)field.form.scrollIntoView({block:'start'});
    return;
  }
  const actions=field.closest('.ptn-dialog')?.querySelector('.ui-sheet__actions');
  if(actions&&field.getBoundingClientRect().bottom+8>actions.getBoundingClientRect().top){
    field.scrollIntoView({block:'center'});
  }
}
if(typeof document!=='undefined'){
  window.addEventListener('resize',revealMobileField);
  document.addEventListener('focusin',revealMobileField);
  document.addEventListener('input',e=>{markEdited(e);clearInvalid(e.target);checkNumber(e.target);},true);
  document.addEventListener('change',e=>{markEdited(e);clearInvalid(e.target);checkNumber(e.target,true);},true);
  window.addEventListener('msa-session-ended',()=>{leaving=true;});
  window.addEventListener('beforeunload',e=>{if(!leaving&&hasUnsaved())e.preventDefault();});
  document.addEventListener('cancel',e=>{if(savingSheet(e.target)){e.preventDefault();e.stopImmediatePropagation();}else if(unsavedSheet(e.target))askDiscard(e.target,e);},true);
  document.addEventListener('invalid',e=>{const n=e.target;if(n.validity.customError)return;n.dataset.invalidText='';n.setCustomValidity(invalidText(n));},true);
  document.addEventListener('click',e=>{
    const t=e.target;if(!t.closest)return;
    // Our message must not block the next submit after the value was changed by script.
    for(const n of t.closest('button,input[type=submit]')?.form?.elements??[]){clearInvalid(n);checkBlank(n);}
    const d=t.closest('dialog');if(!d||t!==d&&!t.closest('[data-close]'))return;
    if(savingSheet(d)){e.preventDefault();e.stopImmediatePropagation();}else if(unsavedSheet(d))askDiscard(d,e);
  },true);
  // Until a retry is answered the old error stays on screen, so the pressed button shows that something happens. The page draws it again when the load ends.
  document.addEventListener('click',e=>{const t=e.target.closest?.('button[data-act^=retry]');if(t)t.textContent='Memuat…';});
}
// Konfirmasi Keluar (hanya portal): satu penangkap fase capture untuk semua tombol Keluar halaman (id berakhiran "logout").
// Mencegah keluar tak sengaja, misalnya ketukan saat gestur kembali di ponsel. Batal, Escape atau ketuk luar = tetap masuk.
const confirmLogout=()=>msaConfirm('Keluar dari MSA?',(hasUnsaved()?'Isian yang belum disimpan akan hilang. ':'')+'Anda perlu masuk lagi untuk melanjutkan.','Keluar');
// Back-forward cache memulihkan snapshot lama (mis. layar masuk sebelum login) tanpa menjalankan skrip: muat ulang agar sesi diperiksa lagi.
if(typeof window!=='undefined')window.addEventListener('pageshow',e=>{if(e.persisted&&isMsaPortal())location.reload();});
if(typeof document!=='undefined')document.addEventListener('click',e=>{
  const b=e.target.closest?.('button[id$="logout"]');if(!b||!isMsaPortal()||b.dataset.msaConfirmed)return;
  e.preventDefault();e.stopImmediatePropagation();
  void confirmLogout().then(ok=>{if(!ok)return;leaving=true;b.dataset.msaConfirmed='1';b.click();delete b.dataset.msaConfirmed;});
},true);
function accountActions(options){
  if(options.accountActions)return options.accountActions;
  const box=document.createElement('div'),refresh=document.createElement('button'),logout=document.createElement('button');box.className='portal-actions';
  refresh.type=logout.type='button';logout.id='msa-default-logout';refresh.className='ui-btn ui-btn--tertiary';logout.className='ui-btn ui-btn--secondary';refresh.textContent='Periksa ulang izin';logout.textContent='Keluar';
  refresh.onclick=()=>location.reload();
  logout.onclick=async()=>{
    logout.disabled=true;
    try{const r=await msaFetch('/api/portal/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();window.dispatchEvent(new Event('msa-session-ended'));location.replace('/');}
    catch{logout.disabled=false;logout.textContent='Keluar belum berhasil. Coba lagi.';}
  };
  box.append(refresh,logout);return box;
}
function accountMenu(profile,options){
  const menu=document.createElement('details'),summary=document.createElement('summary'),avatar=document.createElement('span'),who=document.createElement('span'),role=document.createElement('strong'),name=document.createElement('span'),panel=document.createElement('div'),line=document.createElement('p');
  menu.id='msa-account';menu.className='msa-account-menu';summary.setAttribute('aria-label','Menu akun '+profile.username);
  avatar.className='msa-avatar';avatar.setAttribute('aria-hidden','true');avatar.textContent=String(profile.username??'?').replace(/^@/,'').charAt(0).toUpperCase()||'?';
  // Dengan konteks organisasi, non-Superadmin tidak menerima `role`: tampilkan hanya @username.
  const roleText=profile.organizations&&!profile.role?'':msaRoleLabel(profile.role);
  who.className='msa-account-who';role.textContent='@'+profile.username;name.textContent=roleText;who.append(role,name);
  const chevron=icon('chevron-down',true);chevron.classList.add('msa-account-chevron');
  // Di bawah 1101 px menu akun menjadi kolom "Akun" pada bilah bawah (ikon + label); avatar dan nama hanya di sidebar.
  const bar=fillNavItem(document.createElement('span'),'Akun','user');bar.className='msa-account-bar';summary.append(avatar,bar,who,chevron);
  panel.className='msa-account-panel';line.className='msa-account-line';line.textContent=(roleText?roleText+' · ':'')+'@'+profile.username;panel.append(line);
  const actions=accountActions(options);
  panel.addEventListener('click',e=>{if(e.target.closest('button:not([id$="logout"])'))menu.open=false;});
  panel.append(actions);menu.append(summary,panel);return menu;
}
function pilotBanner(){
  if(stored(bannerKey))return undefined;
  const banner=document.createElement('div'),text=document.createElement('span'),close=document.createElement('button');
  banner.id='msa-pilot-banner';banner.className='ui-banner ui-tokens';text.className='ui-banner__text';text.textContent='Pilot lokal · data fiktif';
  close.type='button';close.className='ui-btn ui-btn--icon';close.setAttribute('aria-label','Tutup banner pilot');close.append(icon('x'));
  close.onclick=()=>{stored(bannerKey,true);banner.remove();};banner.append(text,close);return banner;
}
// Kapsul organisasi + lembar pilih (hanya bila profil memuat `organizations`). Pola lembar sama dengan menu Kelola:
// Escape/klik luar menutup, Tab terkurung, gulir dikunci di bawah 1101 px (flag `locked`) dan dilepas saat lebar berubah.
function orgSwitcher(profile,media,main){
  const root=document.createElement('div'),sheetEl=document.createElement('div'),backdrop=document.createElement('div'),title=document.createElement('h2'),note=document.createElement('p'),group=document.createElement('div');
  const superadmin=profile.role==='superadmin',initial=o=>String(o?.name??'?').trim().charAt(0).toUpperCase()||'?',activeLabel=()=>msaActiveOrganization()?.name??(orgs.length?'Pilih organisasi':'Belum ada organisasi aktif');
  root.id='msa-org';root.className='msa-org';backdrop.className='msa-org-backdrop';backdrop.hidden=true;
  sheetEl.id='msa-org-sheet';sheetEl.className='msa-org-sheet';sheetEl.setAttribute('role','dialog');sheetEl.setAttribute('aria-modal','true');sheetEl.setAttribute('aria-labelledby','msa-org-title');sheetEl.tabIndex=-1;sheetEl.hidden=true;
  title.id='msa-org-title';title.textContent='Pilih organisasi';note.className='msa-org-note';note.hidden=true;note.setAttribute('role','alert');
  group.className='msa-org-list';group.setAttribute('role','radiogroup');group.setAttribute('aria-labelledby','msa-org-title');
  sheetEl.append(title,note,group);
  let trigger,locked=false,forced=false;
  const pill=()=>superadmin?'<span class="msa-org-pill">'+uiIcon('eye')+'Superadmin</span>':'';
  const renderTrigger=()=>{
    const multi=orgs.length>1||forced;
    trigger?.remove();trigger=document.createElement(multi?'button':'div');trigger.className='msa-org-trigger';
    const o=msaActiveOrganization();
    trigger.innerHTML='<span class="msa-org-initial" aria-hidden="true">'+uiEsc(o?initial(o):'?')+'</span><span class="msa-org-name">'+uiEsc(activeLabel())+'</span>'+pill()+(multi?uiIcon('chevron-down'):'');
    if(multi){trigger.type='button';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded',String(!sheetEl.hidden));trigger.setAttribute('aria-controls','msa-org-sheet');trigger.setAttribute('aria-label','Organisasi aktif: '+activeLabel()+'. Ganti organisasi');trigger.onclick=()=>sheetEl.hidden?open():close();}
    root.prepend(trigger);
  };
  const renderRows=()=>{
    group.replaceChildren(...orgs.map(o=>{
      const row=document.createElement('button'),active=o.status==='active',count=(o.modules??[]).length;
      row.type='button';row.className='msa-org-row';row.setAttribute('role','radio');row.setAttribute('aria-checked',String(o.id===activeOrg));row.dataset.org=o.id;
      row.innerHTML='<span class="msa-org-initial" aria-hidden="true">'+uiEsc(initial(o))+'</span><span class="msa-org-row__body"><strong>'+uiEsc(o.name)+'</strong><span class="msa-org-row__meta"><span class="msa-org-status'+(active?'':' msa-org-status--off')+'">'+uiIcon(active?'circle-check':'ban')+(active?'Aktif':'Nonaktif')+'</span><span>'+count+' modul aktif</span></span></span>';
      row.onclick=()=>choose(o);return row;
    }));
    if(!orgs.length){const none=document.createElement('p');none.className='msa-org-empty';none.textContent='Belum ada organisasi aktif. Hubungi Admin organisasi Anda.';
      // Nothing to choose, and this sheet cannot be closed: Beranda has the account menu.
      const home=document.createElement('a');home.className='ui-btn ui-btn--primary';home.href='/';home.textContent='Ke Beranda';home.onclick=()=>{leaving=true;};group.append(none,home);}
  };
  const rows=()=>[...group.querySelectorAll('[role=radio],a')],sheetMode=()=>!sheetEl.hidden&&!media.matches;
  let endWatch;
  function open(text){
    renderRows();note.hidden=!text;note.textContent=text??'';sheetEl.hidden=false;backdrop.hidden=false;trigger?.setAttribute('aria-expanded','true');
    locked=sheetMode();document.body.style.overflow=locked?'hidden':'';
    (rows().find(r=>r.getAttribute('aria-checked')==='true')??rows()[0]??sheetEl).focus();
    endWatch?.();endWatch=forced?undefined:closeOnBack(close);
  }
  function close(){
    if(forced)return;
    endWatch?.();endWatch=undefined;
    sheetEl.hidden=true;backdrop.hidden=true;trigger?.setAttribute('aria-expanded','false');
    if(locked){locked=false;document.body.style.overflow='';}trigger?.focus();
  }
  function choose(o){
    if(o.id===activeOrg){close();return;}
    try{sessionStorage.setItem(orgKey(profile.uid),o.id);}catch{/* Hanya petunjuk tampilan. */}
    locked=false;document.body.style.overflow='';leaving=true;
    // Address and history entry can still name a service or a person of the organization that is left.
    location.replace(subPages[location.pathname]??location.pathname);
  }
  const key=e=>{
    if(sheetEl.hidden)return;
    if(e.key==='Escape'){close();return;}
    const items=rows();
    if(e.key==='Tab'){const at=items.indexOf(document.activeElement);if(!items.length||at<0||(e.shiftKey&&at===0)||(!e.shiftKey&&at===items.length-1)){e.preventDefault();(items[e.shiftKey?items.length-1:0]??sheetEl).focus();}return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const at=items.indexOf(document.activeElement);items[(at+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}
  };
  const outside=e=>{if(!sheetEl.hidden&&!root.contains(e.target))close();};
  const widen=()=>{if(locked&&!sheetMode()){locked=false;document.body.style.overflow='';}};
  backdrop.onclick=()=>close();
  document.addEventListener('keydown',key);document.addEventListener('click',outside);media.addEventListener('change',widen);
  root.append(backdrop,sheetEl);renderTrigger();
  const ui={
    // Organisasi dicabut: isi halaman dikosongkan dan lembar menjadi wajib-pilih (tidak dapat ditutup).
    revoke(text){forced=true;main.hidden=true;renderTrigger();open(text);},
    cleanup(){document.removeEventListener('keydown',key);document.removeEventListener('click',outside);media.removeEventListener('change',widen);document.body.style.overflow='';if(forced)main.hidden=false;}
  };
  if(orgRevokedNote){forced=true;main.hidden=true;renderTrigger();queueMicrotask(()=>open(orgRevokedNote));}
  return {root,ui};
}
// Older pages have a plain heading: give them the same back link as the newer pages. Pelayanan is a main tab and needs none.
function addBackLink(main){
  const title=main.querySelector(':scope>h1,:scope>header>h1,:scope>header>div>h1');
  if(!title||['/','/msa-events.html'].includes(location.pathname)||main.querySelector('a.ui-btn--icon'))return;
  const head=document.createElement('div'),back=document.createElement('a');
  head.className='msa-page-head';back.className='ui-btn ui-btn--icon';back.href='/';back.setAttribute('aria-label','Kembali ke Beranda');back.append(icon('arrow-left'));
  title.replaceWith(head);head.append(back,title);
}
// Everyday words that people search for but that are not in the menu labels.
const menuKeywords={'/msa-events.html#kalender':'jadwal agenda acara','/msa-partners.html':'sekolah gereja kontak','/msa-stories.html':'boneka materi','/msa-volunteers.html':'relawan','/msa-assignments.html':'tim mentor pic divisi','/msa-office.html':'check-in izin sakit cuti','/msa-inventory.html':'barang stok pinjam opname transfer gudang','/msa-finance.html':'kas nota uang dana belanja','/msa-devices.html':'hp kode aktivasi','/msa-import.html':'excel xlsx unggah','/msa-reports.html':'cetak bulanan'};
// Navigasi hanya proyeksi modul yang diotorisasi server, bukan otoritas.
// options.accountActions: elemen berisi tombol "Periksa ulang izin" dan "Keluar" milik halaman; dipinjam ke menu akun dan dikembalikan saat shell dilepas.
export async function mountMsaShell(profile,options={}){
  if(!isMsaPortal())return;removeShell();const token=++shellToken;
  await ensureUiStyles();if(token!==shellToken)return;
  const main=document.getElementById('admin-root')??document.querySelector('main');if(!main)return;main.id||='msa-main';main.setAttribute('tabindex','-1');
  addBackLink(main);
  // The on-screen keyboard shrinks the page, so sheet buttons stay above it.
  const viewport=document.querySelector('meta[name=viewport]');if(viewport&&!/interactive-widget/.test(viewport.content))viewport.content+=',interactive-widget=resizes-content';
  const skip=document.createElement('a');skip.id='msa-skip';skip.href='#'+main.id;skip.textContent='Langsung ke isi';
  const shell=document.createElement('aside');shell.id='msa-navigation';shell.className='ui-nav ui-tokens';
  const logo=document.createElement('div');logo.className='msa-shell-brand ui-nav__brand';logo.innerHTML=msaBrand();
  const nav=document.createElement('nav');nav.setAttribute('aria-label','Navigasi utama MSA');
  // Modul organisasi aktif (dikirim server) ditambahkan ke modul global tanpa duplikat.
  const navModules=[...profile.modules,...(msaActiveOrganization()?.modules??[]).filter(m=>!profile.modules.some(g=>g.href===m.href))];
  const office=profile.organizations?.flatMap(o=>o.status==='active'?o.modules??[]:[]).find(m=>m.href==='/msa-office.html');
  if(office&&!navModules.some(m=>m.href===office.href))navModules.push(office);
  const events=navModules.some(m=>m.href==='/msa-events.html');
  const primary=document.createElement('div');primary.className='msa-nav-primary';
  primary.append(navItem('/','Beranda',navIcons['/']));if(events)primary.append(navItem('/msa-events.html','Pelayanan',navIcons['/msa-events.html']));nav.append(primary);
  const menu=document.createElement('details');menu.id='modul';menu.className='msa-nav-menu msa-sheet';
  const summary=fillNavItem(document.createElement('summary'),'Kelola','layout-grid');summary.className='ui-nav__item';menu.append(summary);
  const panel=document.createElement('div');panel.className='msa-nav-panel';menu.append(panel);
  // Kepala lembar (hanya ponsel): judul + tombol tutup agar lembar terpisah jelas dari halaman.
  const head=document.createElement('div'),headTitle=document.createElement('h2'),closeSheet=document.createElement('button');head.className='msa-sheet-head';headTitle.textContent='Kelola';
  closeSheet.type='button';closeSheet.className='ui-btn ui-btn--icon';closeSheet.setAttribute('aria-label','Tutup menu Kelola');closeSheet.append(icon('x'));closeSheet.onclick=()=>{menu.open=false;summary.focus();};head.append(headTitle,closeSheet);panel.append(head);
  const groups=[
    ['Pelayanan','yellow',['/msa-events.html#kalender','/msa-partners.html','/msa-stories.html']],
    ['Tim pelayanan','blue',['/msa-volunteers.html','/msa-assignments.html']],
    ['Kantor & sumber daya','red',['/msa-office.html','/msa-inventory.html','/msa-finance.html']],
    ['Kehadiran & laporan','blue',['/msa-dashboard.html','/msa-recap.html','/msa-reports.html']],
    ['Organisasi','yellow',['/msa-core.html','/msa-partner-kinds.html']],
    ['Akun & hak akses','dark',['/msa-users.html','/msa-accounts.html','/msa-roles.html','/msa-access.html']],
    ['Keamanan & perangkat','blue',['/identity-review.html','/msa-devices.html','/account-recovery.html']],
    ['Data & sistem','dark',['/msa-import.html','/migration-readiness.html','/visual-studio.html','/msa-appearance.html','/msa-templates.html']]
  ];
  // Kalender pindah ke kelompok Pelayanan; tautannya tetap /msa-events.html#kalender dan hanya ada bila modul pelayanan ada.
  const remaining=[...(events?[{href:'/msa-events.html#kalender',label:'Kalender'}]:[]),...navModules.filter(m=>m.href!=='/msa-events.html')];menu.hidden=remaining.length===0;
  const group=(title,tone,items)=>{const box=document.createElement('div'),tiles=document.createElement('div');box.className='msa-nav-group';tiles.className='ui-tiles';
    if(title){const heading=document.createElement('h3');heading.className='ui-group-label';heading.textContent=title;box.append(heading);}
    tiles.append(...items.map(item=>menuTile(item,tone)));box.append(tiles);panel.append(box);};
  for(const [title,tone,paths] of groups){const items=paths.map(path=>remaining.find(m=>m.href===path)).filter(Boolean);if(items.length)group(title,tone,items);}
  const other=remaining.filter(m=>!groups.some(([,,paths])=>paths.includes(m.href)));if(other.length)group('Lainnya','',other);
  let resetSearch;
  if(remaining.length>6){
    const search=document.createElement('input'),empty=document.createElement('p');
    search.type='search';search.placeholder='Cari menu';search.setAttribute('aria-label',search.placeholder);
    empty.setAttribute('role','status');empty.hidden=true;empty.textContent='Menu tidak ditemukan.';
    head.append(search);panel.append(empty);
    const filter=()=>{
      const query=search.value.trim().toLowerCase();
      for(const box of panel.querySelectorAll('.msa-nav-group')){
        const category=box.querySelector('h3').textContent.toLowerCase();
        for(const link of box.querySelectorAll('a')){
          link.hidden=!category.includes(query)&&!(link.textContent+' '+(link.getAttribute('aria-label')??'')+' '+(menuKeywords[link.getAttribute('href')]??'')).toLowerCase().includes(query);
        }
        box.hidden=!box.querySelector('a:not([hidden])');
      }
      empty.hidden=Boolean(panel.querySelector('a:not([hidden])'));
      panel.scrollTop=0;
    };
    search.oninput=filter;
    const viewport=window.visualViewport;
    const fitKeyboard=()=>{
      const overlap=panel.getBoundingClientRect().bottom-viewport.offsetTop-viewport.height;
      panel.style.setProperty('--menu-overlap',Math.max(0,overlap)+'px');
    };
    search.onfocus=()=>{if(viewport){viewport.addEventListener('resize',fitKeyboard);fitKeyboard();}};
    resetSearch=()=>{
      viewport?.removeEventListener('resize',fitKeyboard);
      panel.style.removeProperty('--menu-overlap');
      search.value='';filter();
    };
    menu.addEventListener('toggle',()=>{if(!menu.open)resetSearch();});
  }
  nav.append(menu);navigationMedia=matchMedia('(min-width: 1101px)');menu.open=navigationMedia.matches||location.hash==='#modul';
  // toggle tidak terpicu bila status open tak berubah (lembar terbuka lalu jendela dilebarkan): lepas kunci gulir secara eksplisit.
  navigationMediaChange=()=>{resetSearch?.();menu.open=navigationMedia.matches;const create=document.querySelector('#msa-navigation .msa-nav-create');if(create)create.open=false;syncScrollLock();};navigationMedia.addEventListener('change',navigationMediaChange);
  const menuCleanup=sheetBehavior(menu,false);
  const actions=options.accountActions,home=actions?.parentNode,after=actions?.nextSibling,account=accountMenu(profile,options);
  const close=e=>{if(!account.open)return;if(e.type==='keydown'){if(e.key==='Escape'){account.open=false;account.querySelector('summary').focus();}return;}if(!account.contains(e.target))account.open=false;};
  document.addEventListener('click',close);document.addEventListener('keydown',close);
  const orgPart=location.pathname!=='/msa-office.html'&&Array.isArray(profile.organizations)?orgSwitcher(profile,navigationMedia,main):undefined;orgUi=orgPart?.ui;
  shellCleanup=()=>{resetSearch?.();menuCleanup();createCleanup?.();createCleanup=undefined;orgUi?.cleanup();orgUi=undefined;document.removeEventListener('click',close);document.removeEventListener('keydown',close);document.body.style.overflow='';if(actions&&home)home.insertBefore(actions,after?.parentNode===home?after:null);};
  const banner=pilotBanner();shell.append(logo,nav,account);
  document.body.prepend(...[skip,shell,banner].filter(Boolean));
  if(orgPart)document.body.append(orgPart.root);
  document.body.classList.add('msa-shell-active');if(orgPart)document.body.classList.add('msa-org-active');
  if(!actionList.length)actionList=rememberedActions();renderCreate();updateMsaNavigation();
  if(navigationMedia.matches)menu.querySelector('a[aria-current]')?.scrollIntoView({block:'center'});
}

// Komponen tampilan bersama beranda, daftar pelayanan dan kalender (U6a). Hanya membangun markup dari data yang sudah dikirim API.
// Whole numbers are typed the Indonesian way ("150.000"). A type=number field takes that as 150, so these are text fields.
export const readNumber=text=>{const m=/^(?:rp\.?\s*)?([1-9]\d{0,2}([.,])\d{3}(?:\2\d{3})*|\d+)(?:,00)?$/i.exec(String(text).trim());return m?Number(m[1].replace(/\D/g,'')):NaN;};
const groupNumber=n=>String(n).replace(/\B(?=(\d{3})+$)/g,'.');
export const uiNumber=(id,name,{min=1,max,value='',required=true}={})=>'<input id="'+id+'" name="'+name+'" class="ui-input" type="text" inputmode="numeric" maxlength="20" autocomplete="off" data-number="'+min+'"'+(max?' data-max="'+max+'"':'')+(required?' required':'')+' value="'+uiEsc(value===''?'':groupNumber(value))+'">';
function checkNumber(n,done=false){
  if(n?.dataset?.number===undefined)return;
  const value=readNumber(n.value),bad=n.value.trim()===''?'':Number.isNaN(value)?'Tulis angka bulat, misalnya 1.500.':value<Number(n.dataset.number)?'Isi angka '+n.dataset.number+' atau lebih.':value>Number(n.dataset.max??Infinity)?'Isi angka paling banyak '+groupNumber(n.dataset.max)+'.':'';
  n.setCustomValidity(bad);if(done&&!bad&&n.value.trim())n.value=groupNumber(value);
}
// Form values as trimmed text; number fields without their thousand separators.
export const uiFormValues=form=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,form.elements.namedItem(k)?.dataset?.number===undefined||!v.trim()?String(v).trim():String(readNumber(v))]));
// One short sentence for a screen reader. A live region around a whole list would read every card after each filter change.
export function msaAnnounce(text){
  let line=document.getElementById('msa-announce');
  if(!line){line=document.createElement('p');line.id='msa-announce';line.className='ui-sr-only';line.setAttribute('role','status');document.body.append(line);}
  // The same sentence twice is only read again when the text really changes.
  line.textContent='';setTimeout(()=>{line.textContent=text;},150);
}
// After "load more" the first added entry takes focus, so reading goes on where the list ended.
export function msaFocusAdded(root,selector,shown,more){
  const next=root.querySelectorAll(selector)[shown]??root.querySelector(more);if(!next)return;
  if(next.tabIndex<0)next.tabIndex=-1;next.focus();
}
export const uiEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const uiIcon=name=>'<svg class="ui-icon" aria-hidden="true"><use href="'+spriteHref+name+'"/></svg>';
const statusView={draft:['Draf','file-pen'],published:['Terbit','circle-check'],cancelled:['Dibatalkan','circle-x']};
export const statusBadge=(status,extra='')=>{const [label,name]=statusView[status]??statusView.draft;return '<span class="ui-badge ui-badge--'+uiEsc(status)+' draft-badge" data-status="'+uiEsc(status)+'">'+uiIcon(name)+uiEsc(label)+uiEsc(extra)+'</span>';};
// Indonesian zone names instead of IANA codes in visible text.
export const zoneName=zone=>({'Asia/Jakarta':'WIB','Asia/Makassar':'WITA','Asia/Jayapura':'WIT'}[zone]??zone);
// Kartu boarding-pass. `action` adalah HTML tombol/tautan tepercaya milik pemanggil; seluruh kartu menjadi area klik lewat CSS.
export function serviceCardHtml(e,{action='',className=''}={}){
  const day=new Date(e.startDate+'T12:00:00Z'),part=o=>day.toLocaleDateString('id-ID',{timeZone:'UTC',...o}),status=e.status==='cancelled'||e.status==='draft'?' ui-service-card--'+e.status:'';
  // The year shows only when it is not the current one (WIB).
  const thisYear=String(new Date(Date.now()+7*3600000).getUTCFullYear());
  const org=[e.organizationName,e.programName].filter(Boolean).map(uiEsc).join(' · ');
  return '<article class="ui-service-card'+status+(className?' '+className:'')+'"><span class="ui-service-card__stub" aria-hidden="true">'+uiEsc(part({weekday:'short'}))+'<strong>'+uiEsc(part({day:'numeric'}))+'</strong>'+uiEsc(part({month:'short'}))+'</span><div class="ui-service-card__body"><div class="ui-service-card__top"><span class="ui-service-card__org">'+(org||'&nbsp;')+'</span>'+statusBadge(e.status)+'</div><h4 class="ui-service-card__title">'+uiEsc(e.name)+'</h4><p class="ui-service-card__meta">'+uiIcon('calendar')+uiEsc(part({weekday:'long',day:'numeric',month:'long',...(e.startDate.slice(0,4)===thisYear?{}:{year:'numeric'})}))+' · '+(e.startTime?uiEsc(e.startTime+' '+zoneName(e.timezone)):'jam belum dicatat')+'</p><p class="ui-service-card__meta">'+uiIcon('map-pin')+uiEsc(e.venue)+'</p>'+(e.teamStatus?'<p class="ui-service-card__meta"><span class="ui-badge ui-badge--'+(e.teamStatus.withoutMentor===0?'published':'draft')+'">'+(e.teamStatus.withoutMentor===0?uiIcon('circle-check')+'Tim lengkap':uiIcon('circle-alert')+uiEsc(e.teamStatus.withoutMentor)+' Kelompok tanpa Mentor')+'</span></p>':'')+(e.contentType==='kristen'||e.contentType==='umum'?'<p class="ui-service-card__meta">'+uiIcon('book-open')+'Materi '+(e.contentType==='kristen'?'Kristen':'umum')+'</p>':'')+(action?'<div class="ui-service-card__action">'+action+'</div>':'')+'</div></article>';
}

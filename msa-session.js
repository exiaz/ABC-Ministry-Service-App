import {msaBrand} from './msa-brand.js';
// This marker only controls local UI state. It is never accepted as a bearer;
// the opt-in launcher server authenticates its HttpOnly cookie independently.
export const portalMarker='portal-session';
export const isMsaPortal=()=>typeof document!=='undefined'&&document.body.dataset.msaPortal==='true';
// Organisasi aktif (hanya ada bila profil sesi memuat `organizations`). Disimpan per uid di sessionStorage sebagai petunjuk tampilan, bukan kontrol akses.
let orgs=[],activeOrg='',orgUi,orgRevokedNote='';
const orgKey=uid=>'msa-org:'+uid;
export function setMsaOrganizations(profile){
  orgRevokedNote='';
  if(!Array.isArray(profile?.organizations)){orgs=[];activeOrg='';return;}
  orgs=profile.organizations;let saved='';
  try{saved=sessionStorage.getItem(orgKey(profile.uid))??'';}catch{/* Hanya petunjuk tampilan. */}
  activeOrg=(orgs.find(o=>o.id===saved)??orgs.find(o=>o.status==='active')??orgs[0])?.id??'';
  try{if(activeOrg)sessionStorage.setItem(orgKey(profile.uid),activeOrg);}catch{/* Hanya petunjuk tampilan. */}
}
export const msaActiveOrganization=()=>orgs.find(o=>o.id===activeOrg);
// Daftar halaman yang diizinkan server: modul global ditambah modul per organisasi.
// Sub-pages without their own module tile open under their parent module; the server still checks each request.
const subPages={'/msa-rundown.html':'/msa-events.html','/msa-rundown-field.html':'/msa-events.html','/msa-invitations.html':'/msa-events.html'};
const profilePaths=profile=>{const paths=[...profile.modules,...(profile.organizations??[]).flatMap(o=>o.modules??[])].map(m=>m.href);return [...paths,...Object.keys(subPages).filter(p=>paths.includes(subPages[p]))];};
async function orgRevoked(){
  const gone=msaActiveOrganization();
  let fresh;try{const r=await msaFetch('/api/portal/session',{signal:AbortSignal.timeout(15000)});if(r.ok)fresh=await r.json();}catch{/* Daftar lokal dipakai. */}
  orgs=Array.isArray(fresh?.organizations)?fresh.organizations:orgs.filter(o=>o.id!==activeOrg);activeOrg='';
  orgRevokedNote='Akses ke '+(gone?.name??'organisasi ini')+' berakhir. Pilih organisasi lain.';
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
  if(dispatched&&activeOrg)headers.set('X-MSA-Organization',activeOrg);
  const response=await fetch(path,{...options,headers,credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(dispatched&&activeOrg&&response.status===403)response.clone().json().then(v=>{if(v?.code==='organization-revoked')void orgRevoked();}).catch(()=>{});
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
    box.className='msa-org-sheet';box.id='msa-org-error';text.className='msa-org-note';text.setAttribute('role','alert');text.textContent='Periksa sambungan internet, lalu coba lagi. Tidak ada data yang berubah.';
    retry.type='button';retry.className='ui-btn ui-btn--secondary';retry.textContent='Coba lagi';retry.onclick=()=>location.reload();box.append(text,retry);root.append(trigger,box);
  }else{trigger.setAttribute('aria-busy','true');trigger.setAttribute('role','status');root.append(trigger);}
  document.body.prepend(root);void ensureUiStyles();
}
// options.onDenied: halaman yang menampilkan keadaan "ditolak" sendiri (tanpa permintaan data) alih-alih kembali ke Beranda.
export async function resumeMsaSession(ready,{redirect=true,onDenied}={}){
  if(!isMsaPortal())return;
  const hinted=orgHint();if(hinted)orgPlaceholder(false);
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
    await ready(profile,portalMarker);
    mountMsaShell(profile);
    const hideMain=()=>{const m=document.getElementById('admin-root')??document.querySelector('main');if(m)m.hidden=true;};
    if(Number.isFinite(profile.expiresAt))setTimeout(()=>{window.dispatchEvent(new Event('msa-session-ended'));clearMsaShell();hideMain();location.replace('/');},Math.max(0,profile.expiresAt-Date.now()));
    const verify=async()=>{
      try{const r=await msaFetch('/api/portal/session',{signal:AbortSignal.timeout(15000)});const allowed=r.ok&&profilePaths(await r.json()).includes(location.pathname);if(r.status===401||r.status===403||r.ok&&!allowed){window.dispatchEvent(new Event('msa-session-ended'));hideMain();location.replace('/');}}catch{/* Existing page requests still fail closed on connectivity loss. */}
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
// Kerangka bersama halaman portal: sidebar terang (desktop), navigasi bawah + FAB (ponsel), menu akun, banner pilot.
const spriteHref='/assets/icons/ui-sprite.svg#ui-i-',createKey='msa-can-create',bannerKey='msa-pilot-banner-closed';
const navIcons={'/':'house','/msa-events.html':'clipboard-check','/msa-stories.html':'clipboard-check','/msa-events.html#kalender':'calendar-days','/msa-core.html':'school','/msa-users.html':'users','/msa-devices.html':'list-checks','/msa-accounts.html':'users','/msa-dashboard.html':'chart-column','/identity-review.html':'user','/account-recovery.html':'history','/migration-readiness.html':'list-checks','/visual-studio.html':'file-pen','/msa-access.html':'eye','/msa-partners.html':'school','/msa-partner-kinds.html':'list-checks','/msa-assignments.html':'users','/msa-volunteers.html':'users','/msa-recap.html':'chart-column','/msa-import.html':'file-pen','/msa-inventory.html':'list-checks','/msa-finance.html':'file-pen','/msa-office.html':'map-pin'};
// Ikon modul dipakai bersama oleh navigasi dan ubin modul di Beranda; href tak dikenal memakai ikon info.
export const msaModuleIcon=href=>navIcons[href]??'info';
let navigationMedia,navigationMediaChange,shellCleanup,shellToken=0,createAllowed=false;
const stored=(key,value)=>{try{if(value===undefined)return sessionStorage.getItem(key)==='1';value?sessionStorage.setItem(key,'1'):sessionStorage.removeItem(key);}catch{/* Hanya petunjuk tampilan; server tetap memeriksa izin. */}return false;};
function icon(name,small){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('class','ui-icon'+(small?' ui-icon--sm':''));svg.setAttribute('aria-hidden','true');use.setAttribute('href',spriteHref+name);svg.append(use);return svg;
}
function ensureUiStyles(){
  return Promise.all(['/ui/msa-tokens.css','/ui/msa-components.css'].map(href=>document.querySelector('link[href="'+href+'"]')?undefined:new Promise(resolve=>{
    const link=document.createElement('link');link.rel='stylesheet';link.href=href;link.onload=link.onerror=resolve;document.head.append(link);
  })));
}
function removeShell(){
  shellCleanup?.();shellCleanup=undefined;
  if(navigationMediaChange)navigationMedia.removeEventListener('change',navigationMediaChange);navigationMediaChange=undefined;
  document.getElementById('msa-navigation')?.remove();document.getElementById('msa-skip')?.remove();document.getElementById('msa-pilot-banner')?.remove();document.getElementById('msa-org')?.remove();document.body.classList.remove('msa-shell-active','msa-org-active');
}
export function clearMsaShell(){shellToken++;createAllowed=false;orgs=[];activeOrg='';orgRevokedNote='';stored(createKey,false);removeShell();}
function updateMsaNavigation(){
  const current=location.pathname==='/'?(location.hash==='#modul'?'/#modul':'/'):location.pathname==='/msa-events.html'&&location.hash==='#kalender'?'/msa-events.html#kalender':location.pathname;
  if(location.hash==='#modul'){const menu=document.getElementById('modul');if(menu)menu.open=true;}
  document.querySelectorAll('#msa-navigation a').forEach(a=>{if(a.getAttribute('href')===current)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  const menu=document.getElementById('modul');if(menu)menu.dataset.current=String(Boolean(menu.querySelector('a[aria-current]')));
}
if(typeof window!=='undefined')window.addEventListener('hashchange',updateMsaNavigation);
function navItem(href,label,iconName,extra){
  const a=document.createElement('a'),glyph=document.createElement('span'),text=document.createElement('span');
  a.className='ui-nav__item'+(extra?' '+extra:'');a.href=href;glyph.className='ui-nav__icon msa-nav-icon';glyph.setAttribute('aria-hidden','true');glyph.append(icon(iconName));text.textContent=label;a.append(glyph,text);return a;
}
// Tombol "Buat" hanya muncul bila server menyatakan canCreate; menyembunyikannya bukan kontrol akses.
export function setMsaCreate(allowed){
  createAllowed=allowed===true;stored(createKey,createAllowed);renderCreate();
}
function renderCreate(){
  const nav=document.querySelector('#msa-navigation nav');if(!nav)return;
  const current=document.getElementById('msa-create');
  if(!createAllowed){current?.remove();return;}
  if(current)return;
  const fab=navItem('/msa-events.html#baru','Buat pelayanan','plus','ui-nav__item--fab');fab.id='msa-create';nav.append(fab);
}
function accountActions(options){
  if(options.accountActions)return options.accountActions;
  const box=document.createElement('div'),refresh=document.createElement('button'),logout=document.createElement('button');box.className='portal-actions';
  refresh.type=logout.type='button';refresh.className='ui-btn ui-btn--tertiary';logout.className='ui-btn ui-btn--secondary';refresh.textContent='Periksa ulang izin';logout.textContent='Keluar';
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
  const chevron=icon('chevron-down',true);chevron.classList.add('msa-account-chevron');summary.append(avatar,who,chevron);
  panel.className='msa-account-panel';line.className='msa-account-line';line.textContent=(roleText?roleText+' · ':'')+'@'+profile.username;panel.append(line);
  const actions=accountActions(options);
  panel.append(actions);menu.append(summary,panel);return menu;
}
function pilotBanner(){
  if(stored(bannerKey))return undefined;
  const banner=document.createElement('div'),text=document.createElement('span'),close=document.createElement('button');
  banner.id='msa-pilot-banner';banner.className='ui-banner ui-tokens';text.className='ui-banner__text';text.textContent='Pilot lokal · data fiktif';
  close.type='button';close.className='ui-btn ui-btn--icon';close.setAttribute('aria-label','Tutup banner pilot');close.append(icon('x'));
  close.onclick=()=>{stored(bannerKey,true);banner.remove();};banner.append(text,close);return banner;
}
// Kapsul organisasi + lembar pilih (hanya bila profil memuat `organizations`). Pola lembar sama dengan menu Modul:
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
    if(!orgs.length){const none=document.createElement('p');none.className='msa-org-empty';none.textContent='Belum ada organisasi aktif. Hubungi Admin organisasi Anda.';group.append(none);}
  };
  const rows=()=>[...group.querySelectorAll('[role=radio]')],sheetMode=()=>!sheetEl.hidden&&!media.matches;
  function open(text){
    renderRows();note.hidden=!text;note.textContent=text??'';sheetEl.hidden=false;backdrop.hidden=false;trigger?.setAttribute('aria-expanded','true');
    locked=sheetMode();document.body.style.overflow=locked?'hidden':'';
    (rows().find(r=>r.getAttribute('aria-checked')==='true')??rows()[0]??sheetEl).focus();
  }
  function close(){
    if(forced)return;
    sheetEl.hidden=true;backdrop.hidden=true;trigger?.setAttribute('aria-expanded','false');
    if(locked){locked=false;document.body.style.overflow='';}trigger?.focus();
  }
  function choose(o){
    if(o.id===activeOrg){close();return;}
    try{sessionStorage.setItem(orgKey(profile.uid),o.id);}catch{/* Hanya petunjuk tampilan. */}
    locked=false;document.body.style.overflow='';location.reload();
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
    cleanup(){document.removeEventListener('keydown',key);document.removeEventListener('click',outside);media.removeEventListener('change',widen);document.body.style.overflow='';}
  };
  if(orgRevokedNote){forced=true;main.hidden=true;renderTrigger();queueMicrotask(()=>open(orgRevokedNote));}
  return {root,ui};
}
// Navigasi hanya proyeksi modul yang diotorisasi server, bukan otoritas.
// options.accountActions: elemen berisi tombol "Periksa ulang izin" dan "Keluar" milik halaman; dipinjam ke menu akun dan dikembalikan saat shell dilepas.
export async function mountMsaShell(profile,options={}){
  if(!isMsaPortal())return;removeShell();const token=++shellToken;
  await ensureUiStyles();if(token!==shellToken)return;
  const main=document.getElementById('admin-root')??document.querySelector('main');if(!main)return;main.id||='msa-main';main.setAttribute('tabindex','-1');
  const skip=document.createElement('a');skip.id='msa-skip';skip.href='#'+main.id;skip.textContent='Langsung ke isi';
  const shell=document.createElement('aside');shell.id='msa-navigation';shell.className='ui-nav ui-tokens';
  const logo=document.createElement('div');logo.className='msa-shell-brand ui-nav__brand';logo.innerHTML=msaBrand();
  const nav=document.createElement('nav');nav.setAttribute('aria-label','Navigasi utama MSA');
  // Modul organisasi aktif (dikirim server) ditambahkan ke modul global tanpa duplikat.
  const navModules=[...profile.modules,...(msaActiveOrganization()?.modules??[]).filter(m=>!profile.modules.some(g=>g.href===m.href))];
  const events=navModules.some(m=>m.href==='/msa-events.html');
  const add=(parent,item)=>parent.append(navItem(item.href,item.label,navIcons[item.href]??'info'));
  const primary=document.createElement('div');primary.className='msa-nav-primary';
  add(primary,{href:'/',label:'Beranda'});if(events){add(primary,{href:'/msa-events.html',label:'Pelayanan'});add(primary,{href:'/msa-events.html#kalender',label:'Kalender'});}nav.append(primary);
  const menu=document.createElement('details');menu.id='modul';menu.className='msa-nav-menu';
  const summary=document.createElement('summary'),summaryIcon=document.createElement('span'),summaryText=document.createElement('span');summary.className='ui-nav__item';summaryIcon.className='ui-nav__icon msa-nav-icon';summaryIcon.setAttribute('aria-hidden','true');summaryIcon.append(icon('layout-dashboard'));summaryText.textContent='Modul';summary.append(summaryIcon,summaryText);menu.append(summary);
  const panel=document.createElement('div');panel.className='msa-nav-panel';menu.append(panel);
  const groups=[['Ruang kerja',['/msa-core.html','/msa-dashboard.html','/msa-partners.html','/msa-stories.html','/msa-volunteers.html','/msa-assignments.html','/msa-recap.html','/msa-inventory.html','/msa-finance.html','/msa-office.html']],['Pengelolaan',['/msa-users.html','/msa-devices.html','/msa-accounts.html','/identity-review.html','/account-recovery.html','/migration-readiness.html','/visual-studio.html','/msa-access.html','/msa-partner-kinds.html','/msa-import.html']]];
  const remaining=navModules.filter(m=>m.href!=='/msa-events.html');menu.hidden=remaining.length===0;
  for(const [title,paths] of groups){const items=remaining.filter(m=>paths.includes(m.href));if(!items.length)continue;const group=document.createElement('div'),heading=document.createElement('p');group.className='msa-nav-group';heading.textContent=title;group.append(heading);items.forEach(item=>add(group,item));panel.append(group);}
  const other=remaining.filter(m=>!groups.some(([,paths])=>paths.includes(m.href)));if(other.length){const group=document.createElement('div');group.className='msa-nav-group';other.forEach(item=>add(group,item));panel.append(group);}
  nav.append(menu);navigationMedia=matchMedia('(min-width: 1101px)');menu.open=navigationMedia.matches||location.hash==='#modul';
  // toggle tidak terpicu bila status open tak berubah (lembar terbuka lalu jendela dilebarkan): lepas hanya kunci gulir yang dipasang lembar ini.
  let sheetLocked=false;navigationMediaChange=()=>{menu.open=navigationMedia.matches;if(sheetLocked&&!sheet()){sheetLocked=false;document.body.style.overflow='';}};navigationMedia.addEventListener('change',navigationMediaChange);
  // Di bawah 1101 px menu Modul berperan sebagai lembar menu: Escape menutup, Tab terkurung, gulir halaman dikunci, fokus kembali ke tombol.
  const sheet=()=>menu.open&&!navigationMedia.matches;
  const sheetKey=e=>{
    if(!sheet())return;
    if(e.key==='Escape'){menu.open=false;summary.focus();return;}
    if(e.key!=='Tab')return;
    const items=[summary,...panel.querySelectorAll('a')],at=items.indexOf(document.activeElement);
    if(at<0||(e.shiftKey&&at===0)||(!e.shiftKey&&at===items.length-1)){e.preventDefault();items[e.shiftKey?items.length-1:0].focus();}
  };
  const sheetOutside=e=>{if(sheet()&&!menu.contains(e.target))menu.open=false;};
  menu.addEventListener('toggle',()=>{sheetLocked=sheet();document.body.style.overflow=sheetLocked?'hidden':'';if(sheetLocked)panel.querySelector('a')?.focus();});
  document.addEventListener('keydown',sheetKey);document.addEventListener('click',sheetOutside);
  const actions=options.accountActions,home=actions?.parentNode,after=actions?.nextSibling,account=accountMenu(profile,options);
  const close=e=>{if(!account.open)return;if(e.type==='keydown'){if(e.key==='Escape'){account.open=false;account.querySelector('summary').focus();}return;}if(!account.contains(e.target))account.open=false;};
  document.addEventListener('click',close);document.addEventListener('keydown',close);
  const orgPart=Array.isArray(profile.organizations)?orgSwitcher(profile,navigationMedia,main):undefined;orgUi=orgPart?.ui;
  shellCleanup=()=>{orgUi?.cleanup();orgUi=undefined;document.removeEventListener('click',close);document.removeEventListener('keydown',close);document.removeEventListener('keydown',sheetKey);document.removeEventListener('click',sheetOutside);document.body.style.overflow='';if(actions&&home)home.insertBefore(actions,after?.parentNode===home?after:null);};
  const banner=pilotBanner();shell.append(logo,nav,account);
  document.body.prepend(...[skip,shell,banner,orgPart?.root].filter(Boolean));document.body.classList.add('msa-shell-active');if(orgPart)document.body.classList.add('msa-org-active');
  createAllowed=stored(createKey);renderCreate();updateMsaNavigation();
}

// Komponen tampilan bersama beranda, daftar pelayanan dan kalender (U6a). Hanya membangun markup dari data yang sudah dikirim API.
export const uiEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const uiIcon=name=>'<svg class="ui-icon" aria-hidden="true"><use href="'+spriteHref+name+'"/></svg>';
const statusView={draft:['Draf','file-pen'],published:['Terbit','circle-check'],cancelled:['Dibatalkan','circle-x']};
export const statusBadge=(status,extra='')=>{const [label,name]=statusView[status]??statusView.draft;return '<span class="ui-badge ui-badge--'+uiEsc(status)+' draft-badge" data-status="'+uiEsc(status)+'">'+uiIcon(name)+uiEsc(label)+uiEsc(extra)+'</span>';};
// Kartu boarding-pass. `action` adalah HTML tombol/tautan tepercaya milik pemanggil; seluruh kartu menjadi area klik lewat CSS.
export function serviceCardHtml(e,{action='',className=''}={}){
  const day=new Date(e.startDate+'T12:00:00Z'),part=o=>day.toLocaleDateString('id-ID',{timeZone:'UTC',...o}),status=e.status==='cancelled'||e.status==='draft'?' ui-service-card--'+e.status:'';
  const org=[e.organizationName,e.programName].filter(Boolean).map(uiEsc).join(' · ');
  return '<article class="ui-service-card'+status+(className?' '+className:'')+'"><span class="ui-service-card__stub" aria-hidden="true">'+uiEsc(part({weekday:'short'}))+'<strong>'+uiEsc(part({day:'numeric'}))+'</strong>'+uiEsc(part({month:'short'}))+'</span><div class="ui-service-card__body"><div class="ui-service-card__top"><span class="ui-service-card__org">'+(org||'&nbsp;')+'</span>'+statusBadge(e.status)+'</div><h4 class="ui-service-card__title">'+uiEsc(e.name)+'</h4><p class="ui-service-card__meta">'+uiIcon('calendar')+uiEsc(part({weekday:'long',day:'numeric',month:'long'}))+' · '+uiEsc(e.startTime)+' '+uiEsc(e.timezone)+'</p><p class="ui-service-card__meta">'+uiIcon('map-pin')+uiEsc(e.venue)+'</p>'+(action?'<div class="ui-service-card__action">'+action+'</div>':'')+'</div></article>';
}

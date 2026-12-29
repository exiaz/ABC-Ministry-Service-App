import {msaBrand} from './msa-brand.js';
import {takeSessionEnded,msaFetch,mountMsaShell,clearMsaShell,setMsaActions,setMsaOrganizations,msaActiveOrganization,msaRoleLabel,serviceCardHtml,uiEsc,uiIcon} from './msa-session.js';
import {mountVisuals} from './msa-visual.js';
import {applyWidgetVisibility,getPublishedAppearance,loadPublishedAppearance} from './msa-appearance-runtime.js';
const $=id=>document.getElementById(id);
$('portal-brand').innerHTML=msaBrand();
let welcomeVisuals;
let busy=false,expiry,generation=0,canCreate=false,homeActions=[],shown='',homeShown='',dashboardShown='';
// Tombol tengah: "Buat pelayanan" dari API pelayanan + aksi dari ringkasan beranda (R2). Keduanya diputuskan server.
const createAction={href:'/msa-events.html#baru',label:'Buat pelayanan',icon:'plus'};
const applyActions=()=>setMsaActions([...(canCreate?[createAction]:[]),...homeActions]);
const setCreate=value=>{canCreate=value;applyActions();};
// Teks kartu "Perlu tindakan" per jenis dari GET /api/stage9a/organizations/:org/home. Jenis yang tidak dikenal diabaikan.
const TASKS={
  'office-review':{icon:'map-pin',title:n=>n+' absensi kantor',meta:'Perlu ditinjau'},
  'receipts-waiting':{icon:'receipt',title:n=>n+' nota',meta:'Menunggu pemeriksaan atau persetujuan Anda'},
  'receipt-fix':{icon:'receipt',title:n=>n+' nota Anda perlu dilengkapi',meta:'Lengkapi data atau keterangan nota'},
  'count-variance':{icon:'scale',title:n=>n+' opname',meta:'Ada selisih, menunggu persetujuan'},
  'group-no-mentor':{icon:'users',title:n=>n+' Kelompok tanpa Mentor',meta:'Tetapkan Mentor tetap'},
  'invitations-followup':{icon:'users',title:n=>n+' tindak lanjut undangan',meta:'Periksa pesan gagal, pengingat, atau jawaban Volunteer'},
  'transfer-incoming':{icon:'truck',title:n=>n+' transfer',meta:'Dalam perjalanan, menunggu diterima'},
  'unit-incoming':{icon:'truck',title:n=>n+' unit aset menuju gudang',meta:'Konfirmasi penerimaan di lokasi Anda'},
  'batch-expiring':{icon:'clock',title:n=>n+' batch segera kedaluwarsa',meta:'Bagikan lebih dulu (FEFO) atau musnahkan'},
  'loan-approval':{icon:'hand',title:n=>n+' pengajuan pinjaman',meta:'Menunggu persetujuan'},
  'loan-overdue':{icon:'hand',title:n=>n+' pinjaman terlambat',meta:'Lewat tanggal kembali, perlu ditindaklanjuti'},
  'my-loan-overdue':{icon:'hand',title:n=>n+' pinjaman Anda terlambat',meta:'Segera kembalikan ke petugas inventaris'}
};
const fmtNum=n=>new Intl.NumberFormat('id-ID').format(n??0);
const fmtTime=ms=>typeof ms==='number'?new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(ms):'';
const fmtMonth=m=>typeof m==='string'&&/^\d{4}-\d{2}$/.test(m)?new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(m+'-15T00:00:00+07:00')):'';
const LEAVE_LABEL={izin:'Izin',sakit:'Sakit',cuti:'Cuti'};
const officeStatusText=o=>{
  if(!o)return '';
  if(o.state==='none')return 'Belum check-in hari ini';
  if(o.state==='checked_in')return 'Sudah check-in '+fmtTime(o.checkInAt)+' · Belum check-out';
  if(o.state==='checked_out')return 'Selesai hari ini · '+fmtTime(o.checkInAt)+'–'+fmtTime(o.checkOutAt);
  if(o.state==='leave'){
    const kind=LEAVE_LABEL[o.leaveType]??'Izin';
    return o.status==='accepted'?kind+' disetujui':o.status==='rejected'?kind+' tidak disetujui · Bisa check-in':kind+' · Menunggu tinjauan';
  }
  return '';
};
const leaderEntityKey=(x,text)=>{const list=x?.byEntity?Object.values(x.byEntity):x?[x]:[];return list.length===1?text(list[0]):list.length?fmtNum(list.length)+' badan hukum':'Belum ada';};
const note=(text,tone)=>{const el=$('portal-feedback');el.textContent=text;if(text&&tone)el.setAttribute('data-tone',tone);else el.removeAttribute?.('data-tone');};
function route(){
  if(!$('portal-workspace').hidden)return;
  welcomeVisuals??=mountVisuals();
  void loadPublishedAppearance();
  const login=location.hash==='#masuk'||location.hash==='#portal-login';
  $('portal-welcome').hidden=login;$('portal-heading').hidden=!login;$('portal-login').hidden=!login;document.body.dataset.authScreen=login?'login':'welcome';
  document.title='ABC Ministry Service App | '+(login?'Masuk':'Selamat datang');
}
function clear(){
  if(!$('portal-workspace').hidden)history.replaceState(null,'',location.pathname+'#masuk');
  generation++;clearTimeout(expiry);clearMsaShell();$('portal-org')?.remove();$('portal-eyebrow').hidden=false;
  $('portal-workspace').hidden=true;$('portal-account').textContent='';$('portal-personal').hidden=true;
  canCreate=false;homeActions=[];$('portal-today').hidden=true;$('portal-today').replaceChildren();$('portal-tasks').hidden=true;$('portal-tasks').replaceChildren();if($('portal-leader')){$('portal-leader').hidden=true;$('portal-leader').replaceChildren();}
  $('portal-schedule').replaceChildren();$('portal-schedule').className='';$('portal-stats').replaceChildren();$('portal-services').hidden=true;$('portal-new').hidden=true;
  $('portal-title').textContent='Selamat datang kembali';$('portal-eyebrow').textContent='SELAMAT DATANG';$('portal-back').hidden=false;
  $('portal-intro').textContent='Masuk untuk melihat jadwal dan ruang pelayanan Anda.';
  $('portal-local').hidden=false;$('portal-password').value='';$('portal-password').removeAttribute?.('aria-invalid');route();
  $('portal-password').type='password';$('portal-show').textContent='Tampilkan';$('portal-show').setAttribute('aria-label','Tampilkan kata sandi');$('portal-show').setAttribute('aria-pressed','false');
}
// Kartu organisasi (hanya bila profil memuat `organizations`). Teks penugasan/modul dipakai apa adanya dari server.
function renderOrg(profile){
  $('portal-org')?.remove();if(!Array.isArray(profile.organizations))return;
  const org=msaActiveOrganization(),sec=document.createElement('section');sec.id='portal-org';sec.className='portal-org';sec.setAttribute('aria-label','Organisasi aktif');
  if(!org){sec.innerHTML='<div class="ui-state portal-empty"><span class="ui-state__icon">'+uiIcon('info')+'</span><h3 class="ui-state__title">Belum ada organisasi aktif</h3><p class="ui-state__text">Hubungi Admin organisasi Anda.</p></div>';}
  else{
    const active=org.status==='active',mods=org.modules??[],asg=org.assignments??[],date=iso=>new Date(iso).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'});
    sec.innerHTML='<div class="msa-org-card"><p class="msa-org-card__label">Organisasi aktif</p><h2 class="msa-org-card__name">'+uiEsc(org.name)+'</h2><p class="msa-org-card__meta"><span>'+uiIcon(active?'circle-check':'ban')+(active?'Aktif':'Nonaktif')+'</span><span>'+mods.length+' modul aktif</span></p></div>'
      +'<section aria-labelledby="portal-asg-title"><h3 id="portal-asg-title">Penugasan aktif</h3>'+(asg.length?'<ul class="portal-org-list">'+asg.map(a=>'<li><strong>'+uiEsc(a.label)+'</strong><span>sampai '+uiEsc(date(a.until))+'</span>'+(typeof a.href==='string'&&a.href.startsWith('/msa-')?'<a class="ui-btn ui-btn--tertiary" href="'+uiEsc(a.href)+'">Lihat pelayanan<span class="ui-sr-only"> '+uiEsc(a.label)+'</span></a>':'')+'</li>').join('')+'</ul>':'<p class="msa-empty">Belum ada penugasan aktif.</p>')+'</section>';
    // The module links were removed here: the Kelola menu already lists the same modules; the card keeps the count.
  }
  $('portal-services').before(sec);
}
// R3: "Hari ini" (check-in kantor) dan "Perlu tindakan" untuk organisasi aktif. Gagal memuat tidak menghalangi beranda.
async function renderHome(current){
  const org=msaActiveOrganization();if(!org||org.status!=='active')return;
  let r,denied=false;
  try{const response=await msaFetch('/api/stage9a/organizations/'+encodeURIComponent(org.id)+'/home',{signal:AbortSignal.timeout(15000)});denied=[401,403].includes(response.status);if(response.ok)r=await response.json();}catch{/* Reported below. */}
  if(current!==generation)return;
  if(denied){homeShown='';homeActions=[];applyActions();$('portal-today').hidden=$('portal-tasks').hidden=true;if($('portal-leader'))$('portal-leader').hidden=true;return;}
  if(!r||r.organizationId!==org.id){
    // Without this the missing section reads as "no tasks". A list that is already shown stays.
    if(!$('portal-tasks').querySelector('.ui-action-list,.portal-empty'))$('portal-tasks').innerHTML='<div class="ui-section-head"><h2 id="portal-tasks-title" class="ui-section-head__title">Perlu tindakan</h2></div><div class="ui-state ui-state--error" role="alert"><span class="ui-state__icon">'+uiIcon('circle-alert')+'</span><p class="ui-state__text">Daftar tugas belum dapat dimuat. Periksa koneksi Anda.</p><button type="button" class="ui-btn ui-btn--secondary" data-act="retry-tasks">Coba lagi</button></div>';
    $('portal-tasks').hidden=false;return;
  }
  // Coming back with the same answer leaves the links, and the keyboard focus on them, alone.
  const text=JSON.stringify(r);if(text===homeShown)return;homeShown=text;
  homeActions=(Array.isArray(r.actions)?r.actions:[]).filter(a=>typeof a?.href==='string'&&typeof a.label==='string').map(({href,label,icon})=>({href,label,icon}));
  const checkin=homeActions.find(a=>a.href==='/msa-office.html#saya');
  const todayTiles=[];
  if(checkin){
    checkin.label='Absensi kantor';
    const sub=officeStatusText(r.today?.office);
    todayTiles.push('<a class="ui-tile" href="'+uiEsc(checkin.href)+'"><span class="ui-disc ui-disc--yellow">'+uiIcon('map-pin')+'</span><span class="ui-action-card__body"><span class="portal-tile-title">Absensi kantor</span>'+(sub?'<span class="portal-tile-meta">'+uiEsc(sub)+'</span>':'')+'</span>'+uiIcon('chevron-right')+'</a>');
  }
  if(r.custody?.locations>0){
    todayTiles.push('<a class="ui-tile" href="/msa-inventory.html#stok"><span class="ui-disc ui-disc--yellow">'+uiIcon('package')+'</span><span class="ui-action-card__body"><span class="portal-tile-title">Gudang yang Anda jaga</span><span class="portal-tile-meta">'+uiEsc(fmtNum(r.custody.locations)+' lokasi aktif')+'</span></span>'+uiIcon('chevron-right')+'</a>');
  }
  if(r.personal?.activeLoans>0){
    const sub=fmtNum(r.personal.activeLoans)+' pinjaman aktif'+(r.personal.overdueLoans?' · '+fmtNum(r.personal.overdueLoans)+' terlambat':'');
    todayTiles.push('<a class="ui-tile" href="/msa-inventory.html#pinjam"><span class="ui-disc ui-disc--yellow">'+uiIcon('hand')+'</span><span class="ui-action-card__body"><span class="portal-tile-title">Pinjaman barang Anda</span><span class="portal-tile-meta">'+uiEsc(sub)+'</span></span>'+uiIcon('chevron-right')+'</a>');
  }
  $('portal-today').hidden=!todayTiles.length;
  $('portal-today').innerHTML=todayTiles.length?'<h2 id="portal-today-title" class="ui-sr-only">Hari ini</h2><div class="portal-today-grid">'+todayTiles.join('')+'</div>':'';
  applyActions();
  const leaderHost=$('portal-leader');
  if(leaderHost){
    if(r.leader?.sections?.length){
      const l=r.leader,tiles=[];
      if(l.services)tiles.push(['Pelayanan',fmtNum(l.services.count),'']);
      if(l.volunteers)tiles.push(['Volunteer melayani',fmtNum(l.volunteers.distinct),'yellow']);
      if(l.receipts)tiles.push(['Nota disetujui',leaderEntityKey(l.receipts,x=>'Rp '+fmtNum(x.approvedTotal)),'']);
      if(l.office)tiles.push(['Check-in kantor',fmtNum(l.office.checkIns),'dark']);
      const reportLink=(org.modules??[]).some(m=>m.href==='/msa-reports.html')?'<a class="ui-btn ui-btn--secondary" href="/msa-reports.html">Buka laporan lengkap</a>':'';
      leaderHost.innerHTML='<div class="ui-section-head"><h2 id="portal-leader-title" class="ui-section-head__title">Ringkasan '+uiEsc(fmtMonth(l.month)||'bulan ini')+'</h2></div>'
        +(tiles.length?'<div class="ui-stat-row portal-leader-stats" role="group" aria-label="Ringkasan bulan berjalan">'+tiles.map(([label,val,tone])=>'<div class="ui-stat'+(tone?' ui-stat--'+tone:'')+'"><p class="ui-stat__value">'+uiEsc(val)+'</p><p class="ui-stat__label">'+uiEsc(label)+'</p></div>').join('')+'</div>':'')
        +(reportLink?'<div class="portal-leader-foot">'+reportLink+'</div>':'');
      leaderHost.hidden=!tiles.length;
    }else{leaderHost.hidden=true;leaderHost.replaceChildren();}
  }
  const tasks=(Array.isArray(r.tasks)?r.tasks:[]).filter(t=>TASKS[t?.kind]&&Number.isSafeInteger(t.count)&&t.count>0&&typeof t.href==='string'&&t.href.startsWith('/msa-'));
  if(!tasks.length){
    // R9: say so plainly instead of hiding the section; link to the schedule only when the events module is active.
    const events=(org.modules??[]).some(m=>m.href==='/msa-events.html');
    $('portal-tasks').innerHTML='<div class="ui-section-head"><h2 id="portal-tasks-title" class="ui-section-head__title">Perlu tindakan</h2></div><div class="ui-state portal-empty"><span class="ui-state__icon">'+uiIcon('circle-check')+'</span><h3 class="ui-state__title">Tidak ada tugas</h3><p class="ui-state__text">Belum ada yang menunggu tindakan Anda.</p>'+(events?'<a class="ui-btn ui-btn--secondary" href="/msa-events.html">Lihat jadwal</a>':'')+'</div>';
    $('portal-tasks').hidden=false;applyWidgetVisibility(getPublishedAppearance());return;
  }
  const total=tasks.reduce((sum,t)=>sum+t.count,0),more=tasks.some(t=>t.more);
  $('portal-tasks').innerHTML='<div class="ui-section-head"><h2 id="portal-tasks-title" class="ui-section-head__title">Perlu tindakan <span class="ui-count" aria-label="'+total+(more?' lebih':'')+' item">'+total+(more?'+':'')+'</span></h2></div><ul class="ui-action-list">'
    +tasks.map(t=>{const v=TASKS[t.kind],n=t.count+(t.more?'+':'');return '<li class="ui-action-card"><span class="ui-disc ui-disc--yellow">'+uiIcon(v.icon)+'</span><div class="ui-action-card__body"><p class="ui-action-card__title">'+uiEsc(v.title(n))+'</p><p class="ui-action-card__meta">'+uiEsc(v.meta)+'</p></div><a class="ui-btn ui-btn--secondary" href="'+uiEsc(t.href)+'">Tinjau<span class="ui-sr-only"> '+uiEsc(v.title(n))+'</span></a></li>';}).join('')+'</ul>';
  $('portal-tasks').hidden=false;applyWidgetVisibility(getPublishedAppearance());
}
// "back" is a return to the open page: with the same profile only changed data is drawn again, so the menu, the schedule and the keyboard focus stay.
async function show(profile,back=false){
  const current=++generation;clearTimeout(expiry);setMsaOrganizations(profile);
  const key=JSON.stringify([{...profile,expiresAt:0},msaActiveOrganization()?.id]),same=back&&key===shown;shown=key;if(!same){homeShown='';homeActions=[];for(const id of ['portal-today','portal-tasks','portal-leader']){if($(id)){$(id).hidden=true;$(id).replaceChildren();}}}
  $('portal-login').hidden=true;$('portal-welcome').hidden=true;$('portal-heading').hidden=false;$('portal-back').hidden=true;$('portal-workspace').hidden=false;$('portal-local').hidden=true;delete document.body.dataset.authScreen;
  $('portal-title').textContent='Hai, '+(profile.fullName??profile.username);const noRole=Array.isArray(profile.organizations)&&!profile.role;$('portal-eyebrow').textContent=noRole?'':msaRoleLabel(profile.role);$('portal-eyebrow').hidden=noRole;
  $('portal-intro').textContent=new Date().toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',weekday:'long',day:'numeric',month:'long',year:'numeric'});$('portal-account').textContent='@'+profile.username;
  document.title='ABC Ministry Service App | Beranda';if(!same){void mountMsaShell(profile,{accountActions:$('portal-actions')});renderOrg(profile);void loadPublishedAppearance().then(c=>c&&applyWidgetVisibility(c));}void renderHome(current);
  const modules=profile.modules,hasModules=modules.length>0||(profile.organizations??[]).some(o=>(o.modules?.length??0)>0);
  note(hasModules?'':'Belum ada modul pengelolaan yang diizinkan. Hubungi Admin.');
  $('portal-personal').hidden=hasModules;
  expiry=setTimeout(()=>{clear();note('Sesi berakhir. Masuk kembali.');},Math.max(0,profile.expiresAt-Date.now()));
  // The permission for services ended: what an earlier answer showed must not stay on the page.
  if(!modules.some(m=>m.href==='/msa-events.html')){dashboardShown='';$('portal-services').hidden=$('portal-new').hidden=true;$('portal-schedule').replaceChildren();$('portal-stats').replaceChildren();setCreate(false);return;}
  const keep=same&&$('portal-stats').children.length>0;
  $('portal-services').hidden=false;applyWidgetVisibility(getPublishedAppearance());$('portal-stats').setAttribute('aria-busy','true');
  if(!keep){dashboardShown='';$('portal-service-state').textContent='Memuat jadwal pelayanan…';$('portal-schedule').replaceChildren();$('portal-stats').replaceChildren();$('portal-new').hidden=true;}
  try{
    const r=await request('dispatch/api/stage9b2/dashboard');if(current!==generation)return;
    const text=JSON.stringify({...r,asOf:0});if(text===dashboardShown)return;dashboardShown=text;
    const create=r.organizations.some(o=>o.canCreate);$('portal-new').hidden=!create;setCreate(create);
    $('portal-service-state').textContent='Jadwal mendatang dalam '+r.horizonDays+' hari.';
    const groups=[['Mendatang',r.upcoming,'Belum ada pelayanan terbit mendatang.',''],['Tanggung jawab Anda',r.assigned,'Belum ada pelayanan yang menugaskan Anda.','yellow'],['Draf perlu ditinjau',r.drafts,'Tidak ada draf yang perlu Anda tindak lanjuti.','dark']];
    // Ubin hanya menghitung baris yang sudah dikirim API beranda; tidak ada angka lain.
    $('portal-stats').innerHTML=groups.map(([title,rows,,tone])=>'<div class="ui-stat'+(tone?' ui-stat--'+tone:'')+'"><p class="ui-stat__value">'+rows.length+'</p><p class="ui-stat__label">'+uiEsc(title)+'</p></div>').join('');
    const none=groups.every(([,rows])=>!rows.length);$('portal-schedule').classList.toggle('portal-schedule--empty',none);
    $('portal-schedule').replaceChildren(...(none?[(()=>{const state=document.createElement('div');state.className='ui-state portal-empty';state.innerHTML='<span class="ui-state__icon">'+uiIcon('calendar-days')+'</span><h3 class="ui-state__title">Belum ada pelayanan</h3><p class="ui-state__text">Pelayanan terbit, tugas Anda, dan draf yang perlu ditinjau akan tampil di sini.</p><a class="ui-btn ui-btn--secondary" href="/msa-events.html#kalender">Buka kalender</a>';return state;})()]:[]),...groups.map(([title,rows,empty])=>{
      const section=document.createElement('section'),heading=document.createElement('h3');heading.textContent=title;section.append(heading);
      if(!rows.length){const p=document.createElement('p');p.className='msa-empty';p.textContent=empty;section.append(p);}
      section.insertAdjacentHTML('beforeend',rows.slice(0,2).map(row=>serviceCardHtml(row,{className:'portal-event',action:'<a class="ui-btn ui-btn--tertiary" href="/msa-events.html#'+uiEsc(new URLSearchParams({organization:row.organizationId,event:row.id}))+'">Lihat pelayanan<span class="ui-sr-only"> '+uiEsc(row.name)+'</span></a>'})).join(''));
      if(rows.length>2){const a=document.createElement('a');a.className='ui-btn ui-btn--text';a.href='/msa-events.html';a.textContent='Lihat semua '+rows.length+' pelayanan';section.append(a);}
      return section;
    }));
  }catch(e){if(current===generation){setCreate(false);}if(current===generation){dashboardShown='';$('portal-stats').replaceChildren();$('portal-service-state').textContent='Jadwal belum dapat dimuat. '+(e.name==='TimeoutError'||e instanceof TypeError?'Server tidak menjawab.':e.message);$('portal-schedule').innerHTML='<button id="portal-schedule-retry" class="ui-btn ui-btn--secondary" type="button">Coba lagi</button>';$('portal-schedule-retry').onclick=()=>void action(async()=>{await show(await request('session'),true);$('portal-services-title').focus();});}}
  finally{if(current===generation)$('portal-stats').removeAttribute('aria-busy');}
}
async function request(path,body){
  const r=await msaFetch('/api/portal/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
  let v={};try{v=await r.json();}catch{/* Badan bukan JSON. */}
  if(!r.ok){if(r.status===401)clear();throw Object.assign(Error(v.error??'Permintaan belum berhasil.'),{status:r.status});}return v;
}
async function action(fn,onError){
  if(busy)return;busy=true;$('portal-login').setAttribute('aria-busy','true');$('portal-workspace').setAttribute('aria-busy','true');
  document.querySelectorAll('main button,#msa-account button').forEach(n=>n.disabled=true);$('portal-submit').textContent='Memeriksa…';
  try{await fn();}catch(e){const offline=e.name==='TimeoutError'||e instanceof TypeError;note(offline?'Koneksi belum tersedia. Coba lagi.':e.message,'error');(onError?.(offline)??$('portal-feedback')).focus();}
  finally{busy=false;document.querySelectorAll('main button,#msa-account button').forEach(n=>n.disabled=false);$('portal-submit').textContent='Masuk';$('portal-login').setAttribute('aria-busy','false');$('portal-workspace').setAttribute('aria-busy','false');}
}
$('portal-show').onclick=()=>{const show=$('portal-password').type==='password';$('portal-password').type=show?'text':'password';$('portal-show').textContent=show?'Sembunyikan':'Tampilkan';$('portal-show').setAttribute('aria-label',show?'Sembunyikan kata sandi':'Tampilkan kata sandi');$('portal-show').setAttribute('aria-pressed',String(show));};
// P6 port (claude/login-logistik-ux 5c20b76): a rejected sign-in marks the password field and returns focus there, so it can be retyped
// at once (WCAG 3.3.1). #portal-feedback still announces the message; a connection failure keeps focus on the message.
function invalidLogin(offline){const field=$('portal-password');if(offline||!$('portal-workspace').hidden)return $('portal-feedback');field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','portal-feedback');return field;}
for(const id of ['portal-username','portal-password'])$(id).oninput=()=>{$('portal-password').removeAttribute?.('aria-invalid');$('portal-password').removeAttribute?.('aria-describedby');};
$('portal-login').onsubmit=e=>{e.preventDefault();void action(async()=>{note('Memeriksa akun dan izin…');let password=$('portal-password').value;$('portal-password').value='';try{await show(await request('login',{username:$('portal-username').value,password}));}finally{password='';}},invalidLogin);};
// The page closes only when the server refuses the session (see request()), not when the connection is down.
$('portal-refresh').onclick=()=>void action(async()=>{await show(await request('session'));});
$('portal-tasks').onclick=e=>{if(e.target.closest('[data-act=retry-tasks]'))void renderHome(generation).then(()=>{const title=$('portal-tasks-title');if(title){title.tabIndex=-1;title.focus({preventScroll:true});}});};
$('portal-logout').onclick=()=>void action(async()=>{await request('logout',{});clear();note('Anda sudah keluar.');});
const mentorOrigin=document.body.dataset.mentorOrigin;
if(mentorOrigin){
  const link=document.createElement('a');link.href=mentorOrigin+'/';link.textContent='Buka akun Mentor / Volunteer';$('portal-mentor').append(link);
  const mentorEntry=link.cloneNode(true);mentorEntry.textContent='Masuk sebagai Mentor';$('portal-mentor-entry').append(mentorEntry);
  const mentorLogin=mentorEntry.cloneNode(true);$('portal-mentor-login').append(mentorLogin);
  const personal=link.cloneNode(true);$('portal-personal').append('Untuk akses Mentor, masuk kembali di halaman perangkat. Aktivasi dan bukti kunci tetap wajib. ',personal);
}else{
  $('portal-mentor').hidden=true;$('portal-mentor-entry').hidden=true;$('portal-mentor-login').hidden=true;
  $('portal-personal').append('Untuk akses Mentor, masuk kembali di halaman perangkat Mentor.');
}
void action(async()=>{
  try{
    const profile=await request('session');
    $('portal-pending').hidden=true;takeSessionEnded();
    await show(profile);
  }catch(e){
    $('portal-pending').hidden=true;
    if(e.status!==401){$('portal-retry').hidden=false;throw e;}
    const ended=takeSessionEnded();if(ended){history.replaceState(null,'',location.pathname+'#masuk');route();}
    note(ended?'Sesi berakhir. Masuk kembali.':'Gunakan username dan kata sandi akun fiktif Anda.');
  }
});
$('portal-retry').onclick=()=>location.reload();
// Outside action(): a check in the background must not lock the buttons, or the first tap after coming back (such as "Keluar") is lost.
let checking=false;
window.addEventListener('focus',()=>{
  if(busy||checking||$('portal-workspace').hidden)return;checking=true;const current=generation;
  void request('session').then(profile=>current===generation&&!busy?show(profile,true):undefined).catch(e=>{
    // Signed out or signed in again meanwhile: this answer says nothing about the page of now.
    if(busy||generation>current+1)return;
    note(e.name==='TimeoutError'||e instanceof TypeError?'Koneksi belum tersedia. Coba lagi.':e.message,'error');
    if($('portal-workspace').hidden)$('portal-feedback').focus();
  }).finally(()=>{checking=false;});
});
window.addEventListener('pageshow',e=>{if(e.persisted){$('portal-welcome').hidden=$('portal-login').hidden=$('portal-workspace').hidden=$('portal-heading').hidden=true;$('portal-retry').hidden=true;$('portal-pending').hidden=false;}});
window.addEventListener('hashchange',()=>{route();note('');if($('portal-workspace').hidden)$(location.hash==='#masuk'||location.hash==='#portal-login'?'portal-title':'welcome-title').focus();});

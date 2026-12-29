import {historyStep,lockControls,msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Halaman baca-saja "Akses efektif" (khusus Superadmin). Semua keputusan dan alasan dipakai apa adanya dari server;
// menyembunyikan halaman bagi non-Superadmin bukan kontrol akses, server tetap menolak dengan 403.
const root=document.getElementById('access-root');
const CATEGORIES=[['','Semua'],['staff','Staf'],['supervisor','Supervisor'],['leader','Pemimpin'],['volunteer','Volunteer']];
const categoryLabel=value=>CATEGORIES.find(([v])=>v===value)?.[1]??'Akun pelayanan';
const FILTERS=[['all','Semua'],['allowed','Diizinkan'],['denied','Ditolak']];
let orgs=[],query='',category='',account,orgId='',filter='all',viewTab='perms',seqSearch=0,seqLoad=0,lastResult;
const $=id=>document.getElementById(id);

function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state acc-denied" role="alert"><span class="ui-state__icon">'+uiIcon('ban')+'</span><h1 class="ui-state__title">Halaman ini khusus Superadmin</h1><p class="ui-state__text">Akun Anda tidak bisa membuka halaman ini. Tidak ada data akun yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function stateBox(host,title,text,{alert=false,retry}={}){
  host.removeAttribute('aria-busy');
  host.innerHTML='<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h3 class="ui-state__title">'+uiEsc(title)+'</h3><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="'+retry+'">Coba lagi</button>':'')+'</div>';
}
const busyHtml=text=>'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">'+uiEsc(text)+'</p></div>';
const noteHtml=text=>'<div class="ui-state"><span class="ui-state__icon">'+uiIcon('info')+'</span><p class="ui-state__text">'+uiEsc(text)+'</p></div>';
function shell(){
  root.removeAttribute('aria-busy');
  root.dataset.step='1';
  root.innerHTML='<header class="acc-head"><a class="acc-back ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="acc-title"><h1>Akses efektif</h1><p>Baca saja · khusus Superadmin</p></div><span class="acc-pill">'+uiIcon('eye')+'Melihat sebagai Superadmin</span></header>'
    +'<ol class="acc-steps" aria-label="Langkah"><li data-step="1">1 Akun</li><li data-step="2">2 Organisasi</li><li data-step="3">3 Akses</li></ol>'
    +'<div class="acc-layout"><section class="acc-step" data-n="1" aria-labelledby="acc-h1"><h2 id="acc-h1" tabindex="-1">Akun</h2>'
    +'<form id="acc-search" class="acc-search" novalidate><div class="ui-field"><label class="ui-field__label" for="acc-q">Cari akun</label><span class="ui-search">'+uiIcon('search')+'<input id="acc-q" class="ui-input" type="search" autocomplete="off" minlength="2" maxlength="120" aria-describedby="acc-q-hint"></span><p class="ui-field__hint" id="acc-q-hint">Minimal 2 huruf dari nama atau username.</p></div>'
    +'<div class="ui-chip-row" role="group" aria-label="Kategori akun">'+CATEGORIES.map(([v,l])=>'<button type="button" class="ui-chip" data-category="'+v+'" aria-pressed="'+(v===category)+'">'+l+'</button>').join('')+'</div>'
    +'<button type="submit" class="ui-btn ui-btn--primary">Cari</button></form><div id="acc-accounts" aria-live="polite"></div></section>'
    +'<section class="acc-step" data-n="2" aria-labelledby="acc-h2"><h2 id="acc-h2" tabindex="-1">Organisasi</h2><div id="acc-orgs"></div></section>'
    +'<section class="acc-step acc-result-step" data-n="3" aria-labelledby="acc-h3"><h2 id="acc-h3" tabindex="-1">Akses</h2><div id="acc-result" aria-live="polite"></div></section></div>';
  $('acc-search').addEventListener('submit',e=>{e.preventDefault();void search();});
  $('acc-q').addEventListener('input',e=>{query=e.target.value;});
  root.addEventListener('click',onClick);
  setStep(1);renderAccounts();renderOrgs();renderEmptyResult();
}
function setStep(n,focus){
  root.dataset.step=String(n);
  root.querySelectorAll('.acc-steps li').forEach(li=>{if(Number(li.dataset.step)===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');});
  if(focus)$('acc-h'+n)?.focus();
}
function renderEmptyResult(){
  const host=$('acc-result');host.removeAttribute('aria-busy');
  host.innerHTML='<div class="ui-state"><span class="ui-state__icon">'+uiIcon('users')+'</span><h3 class="ui-state__title">Pilih akun untuk mulai</h3><p class="ui-state__text">Cari akun, pilih organisasi, lalu lihat keputusan izin dari server.</p></div>';
}
function renderAccounts(list,message){
  const host=$('acc-accounts');
  if(message){stateBox(host,message.title,message.text,{alert:message.alert,retry:message.retry});return;}
  if(!list){host.innerHTML='';return;}
  renderAccounts.list=list;
  if(!list.length){stateBox(host,'Tidak ada akun','Tidak ada akun yang cocok. Coba kata lain atau kategori lain.');return;}
  host.innerHTML='<ul class="acc-list">'+list.map(a=>'<li><button type="button" class="acc-account'+(account?.uid===a.uid?' is-selected':'')+'" data-account="'+uiEsc(a.uid)+'" aria-pressed="'+(account?.uid===a.uid)+'"><span class="acc-avatar" aria-hidden="true">'+uiEsc(String(a.displayName||a.username||'?').charAt(0).toUpperCase())+'</span><span class="acc-account__body"><strong>'+uiEsc(a.displayName)+'</strong><span>@'+uiEsc(a.username)+' · '+uiEsc(categoryLabel(a.category))+'</span></span></button></li>').join('')+'</ul>';
}
function renderOrgs(){
  const host=$('acc-orgs');
  if(!orgs.length){host.innerHTML=noteHtml('Belum ada organisasi yang dapat dipilih.');return;}
  const state=o=>o.status==='active'?'Aktif':'Nonaktif';
  host.innerHTML='<div class="acc-orgs-list" role="radiogroup" aria-label="Organisasi">'+orgs.map(o=>'<button type="button" class="acc-org" role="radio" aria-checked="'+(o.id===orgId)+'" data-org="'+uiEsc(o.id)+'"><span class="acc-avatar" aria-hidden="true">'+uiEsc(String(o.name).charAt(0).toUpperCase())+'</span><span class="acc-account__body"><strong>'+uiEsc(o.name)+'</strong><span>'+uiIcon(o.status==='active'?'circle-check':'ban')+state(o)+'</span></span></button>').join('')+'</div>'
    +'<div class="ui-field acc-org-select"><label class="ui-field__label" for="acc-org">Organisasi</label><select id="acc-org" class="ui-select"><option value="">Pilih organisasi…</option>'+orgs.map(o=>'<option value="'+uiEsc(o.id)+'"'+(o.id===orgId?' selected':'')+'>'+uiEsc(o.name)+(o.status==='active'?'':' (Nonaktif)')+'</option>').join('')+'</select></div>'
    +(account?'<button type="button" class="ui-btn ui-btn--text" data-act="restart">Pilih akun lain</button>':'');
  $('acc-org').addEventListener('change',e=>{if(e.target.value)void pickOrg(e.target.value);});
}

async function api(path,signal){
  const response=await msaFetch(path,{signal:signal??AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
async function search(){
  const q=query.trim(),mine=++seqSearch;
  if(q.length<2){renderAccounts(undefined,{title:'Isi pencarian terlalu pendek',text:'Ketik minimal 2 huruf, lalu cari lagi.',alert:true});$('acc-q').setAttribute('aria-invalid','true');$('acc-q').focus();return;}
  $('acc-q').removeAttribute('aria-invalid');
  $('acc-accounts').setAttribute('aria-busy','true');$('acc-accounts').innerHTML=busyHtml('Mencari akun…');
  try{
    const {response,data}=await api('/api/portal/access/accounts?q='+encodeURIComponent(q)+(category?'&category='+encodeURIComponent(category):''));
    if(mine!==seqSearch)return;$('acc-accounts').removeAttribute('aria-busy');
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!Array.isArray(data?.accounts))return renderAccounts(undefined,{title:'Akun belum dapat dicari',text:data?.error??'Server tidak menjawab. Tidak ada yang berubah pada akun ini.',alert:true,retry:'search'});
    // The filters push the result below a phone screen, so bring it into view.
    renderAccounts(data.accounts);$('acc-q').blur();$('acc-accounts').scrollIntoView({block:'nearest'});
  }catch{if(mine===seqSearch){$('acc-accounts').removeAttribute('aria-busy');renderAccounts(undefined,{title:'Akun belum dapat dicari',text:'Server tidak menjawab. Tidak ada yang berubah pada akun ini.',alert:true,retry:'search'});}}
}
function pickAccount(uid){
  account=(renderAccounts.list??[]).find(a=>a.uid===uid);if(!account)return;
  seqLoad++;lastResult=undefined;renderAccounts(renderAccounts.list);renderOrgs();
  if(orgs.length===1)return void pickOrg(orgs[0].id);
  if(orgId)return void load();
  renderEmptyResult();setStep(2,true);
}
function restart(){
  const uid=account?.uid;seqLoad++;account=undefined;orgId='';lastResult=undefined;renderAccounts(renderAccounts.list);renderOrgs();renderEmptyResult();setStep(1,true);
  if(uid)root.querySelector('[data-account="'+CSS.escape(uid)+'"]')?.focus();
}
// Back goes one step up: access, organization (when there is a choice), account.
const pickStep=historyStep(()=>{
  if(!account)return null;
  if(root.dataset.step==='3'&&orgs.length>1){seqLoad++;setStep(2,true);return true;}
  restart();return false;
});
async function pickOrg(id){orgId=id;renderOrgs();await load();}
async function load(){
  if(!account||!orgId)return;
  const mine=++seqLoad,host=$('acc-result');setStep(3,true);
  host.setAttribute('aria-busy','true');host.innerHTML=busyHtml('Menghitung akses efektif…');
  try{
    const {response,data}=await api('/api/portal/access/accounts/'+encodeURIComponent(account.uid)+'/organizations/'+encodeURIComponent(orgId));
    if(mine!==seqLoad)return;host.removeAttribute('aria-busy');
    if([401,403].includes(response.status))return denied();
    if(response.status===404)return stateBox(host,'Akun atau organisasi tidak ditemukan',data?.error??'Pilih akun atau organisasi lain.',{alert:true});
    if(!response.ok||!Array.isArray(data?.permissions))return stateBox(host,'Akses efektif gagal dimuat',data?.error??'Server tidak menjawab. Tidak ada yang berubah pada akun ini.',{alert:true,retry:'load'});
    lastResult=data;renderResult();
  }catch{if(mine===seqLoad)stateBox(host,'Akses efektif gagal dimuat','Server tidak menjawab. Tidak ada yang berubah pada akun ini.',{alert:true,retry:'load'});}
}

const decisionPill=ok=>'<span class="acc-decision acc-decision--'+(ok?'ok':'no')+'">'+uiIcon(ok?'circle-check':'circle-x')+(ok?'Diizinkan':'Ditolak')+'</span>';
let reasonId=0;
function reasonBlock(p,view){
  const rs=Array.isArray(p.reasons)?p.reasons:[];
  if(!rs.length)return '<span class="acc-noreason">Tidak ada keterangan dari server.</span>';
  const id='acc-r-'+view+'-'+(reasonId++);
  return '<button type="button" class="acc-reason-btn" data-reason="'+id+'" aria-expanded="false" aria-controls="'+id+'">Alasan'+uiIcon('chevron-down')+'</button><ul class="acc-reasons" id="'+id+'" hidden>'+rs.map(r=>'<li>'+uiEsc(r.text)+'</li>').join('')+'</ul>';
}
function renderPreviewPanel(data,acc,org){
  const pv=data.preview;
  if(!pv)return noteHtml('Pratinjau visual belum tersedia untuk respons ini.');
  const simBanner='<div class="acc-sim-banner" role="note">'+uiIcon('eye')+'<div><strong>Mode simulasi baca-saja</strong><span>Anda tidak masuk sebagai @'+uiEsc(acc.username)+'. Tidak ada aksi nyata atau data pribadi anak/keuangan yang dibuka.</span></div></div>';
  const navHtml='<ul class="acc-sim-nav">'+pv.bottomNav.map(n=>'<li class="acc-sim-pill'+(n.available?' is-on':' is-off')+'">'+uiIcon(n.available?'circle-check':'circle-x')+'<span>'+uiEsc(n.label)+'</span></li>').join('')+'</ul>';
  const modHtml=pv.modules.length?'<ul class="acc-sim-grid">'+pv.modules.map(m=>'<li class="acc-sim-tile">'+uiIcon('layers')+'<span>'+uiEsc(m.label)+'</span></li>').join('')+'</ul>':'<p class="acc-noreason">Tidak ada modul di menu Kelola pada '+uiEsc(org)+'.</p>';
  const actHtml=pv.centerActions.length?'<ul class="acc-sim-nav">'+pv.centerActions.map(a=>'<li class="acc-sim-pill is-on">'+uiIcon('plus')+'<span>'+uiEsc(a.label)+'</span></li>').join('')+'</ul>':'<p class="acc-noreason">Tombol cepat (+) tidak menampilkan aksi.</p>';
  const secHtml='<ul class="acc-sim-list">'+pv.dashboardSections.map(s=>'<li class="acc-sim-row"><div class="acc-sim-row__body"><strong>'+uiEsc(s.label)+'</strong>'+(s.available?'<span>Tampil di Beranda</span>':'<span>Tersembunyi · perlu izin: '+uiEsc((s.missing??[]).join(', '))+'</span>')+'</div>'+decisionPill(s.available)+'</li>').join('')+'</ul>';
  const asgHtml=pv.assignments.length?'<ul class="acc-sim-list">'+pv.assignments.map(a=>'<li class="acc-sim-row"><div class="acc-sim-row__body"><strong>'+uiEsc(a.label)+'</strong><span>Aktif sampai '+uiEsc(new Date(a.until).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}))+'</span></div></li>').join('')+'</ul>':'<p class="acc-noreason">Belum ada penugasan aktif.</p>';
  const opts=data.permissions.filter(p=>!p.code.startsWith('system:')&&!p.reasons?.some(r=>r.kind==='planned'));
  const whatIf='<details class="acc-group acc-whatif"><summary>Simulasi dampak perubahan izin (baca-saja)'+uiIcon('chevron-down')+'</summary><div class="acc-whatif-body">'
    +'<div class="ui-field"><label class="ui-field__label" for="acc-sim-add">Coba tambah izin (opsional)</label><select id="acc-sim-add" class="ui-select"><option value="">— Tidak menambah —</option>'+opts.map(p=>'<option value="'+uiEsc(p.code)+'">'+uiEsc(p.name)+' ('+uiEsc(p.category)+')</option>').join('')+'</select></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="acc-sim-rem">Coba cabut izin (opsional)</label><select id="acc-sim-rem" class="ui-select"><option value="">— Tidak mencabut —</option>'+opts.map(p=>'<option value="'+uiEsc(p.code)+'">'+uiEsc(p.name)+' ('+uiEsc(p.category)+')</option>').join('')+'</select></div>'
    +'<button type="button" class="ui-btn ui-btn--secondary" data-act="run-sim">Jalankan simulasi</button>'
    +'<div id="acc-sim-output"></div></div></details>';
  return '<section class="acc-sim" aria-label="Simulasi tampilan pengguna">'+simBanner
    +(!pv.accessible?'<p class="acc-note" role="status">Akun ini tidak dapat membuka organisasi '+uiEsc(org)+'.</p>':'')
    +'<h3>Navigasi utama</h3>'+navHtml
    +'<h3>Menu Kelola ('+pv.modules.length+' modul)</h3>'+modHtml
    +'<h3>Aksi cepat tombol tengah</h3>'+actHtml
    +'<h3>Bagian Beranda</h3>'+secHtml
    +'<h3>Penugasan aktif</h3>'+asgHtml
    +whatIf+'</section>';
}
function simulationHtml(simResult){
  return '<div class="acc-sim-diff" role="status"><h4>Hasil simulasi perubahan (tidak disimpan)</h4><p>Izin aktif: <strong>'+simResult.before.allowedCount+' → '+simResult.after.allowedCount+'</strong></p>'
    +(simResult.diff.gainedPermissions.length?'<p>Bertambah: '+simResult.diff.gainedPermissions.map(p=>uiEsc(p.name)).join(', ')+'</p>':'')
    +(simResult.diff.lostPermissions.length?'<p>Berkurang: '+simResult.diff.lostPermissions.map(p=>uiEsc(p.name)).join(', ')+'</p>':'')
    +(simResult.diff.gainedModules.length?'<p>Modul terbuka: '+simResult.diff.gainedModules.map(m=>uiEsc(m.label)).join(', ')+'</p>':'')
    +(simResult.diff.lostModules.length?'<p>Modul tertutup: '+simResult.diff.lostModules.map(m=>uiEsc(m.label)).join(', ')+'</p>':'')
    +(!simResult.diff.gainedPermissions.length&&!simResult.diff.lostPermissions.length?'<p>Tidak ada perubahan izin efektif (periksa kategori akun atau pembatasan).</p>':'')+'</div>';
}
async function runSimulation(button){
  if(!account||!orgId||button.disabled)return;
  const add=$('acc-sim-add').value,rem=$('acc-sim-rem').value,output=$('acc-sim-output');
  const error=text=>stateBox(output,'Simulasi belum berhasil',text,{alert:true});
  if(!add&&!rem)return error('Pilih izin yang ingin ditambah atau dicabut.');
  const unlock=lockControls('.acc-whatif select,.acc-whatif button');
  output.innerHTML=busyHtml('Menghitung simulasi…');
  try{
    const response=await msaFetch('/api/portal/access/accounts/'+encodeURIComponent(account.uid)+'/organizations/'+encodeURIComponent(orgId)+'/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({addPermissions:add?[add]:[],removePermissions:rem?[rem]:[]}),signal:AbortSignal.timeout(15000)});
    const data=await response.json().catch(()=>null);
    if([401,403].includes(response.status))return denied();
    if(!output.isConnected)return;
    if(!response.ok||!data?.simulation)return error(data?.error??'Coba lagi.');
    output.innerHTML=simulationHtml(data);
  }catch{error('Server tidak menjawab. Coba lagi.');}
  finally{unlock();}
}
function renderResult(){
  const data=lastResult,host=$('acc-result');if(!data)return;
  reasonId=0;
  const all=data.permissions,allowed=all.filter(p=>p.decision==='allowed').length,rejected=all.length-allowed;
  const view=all.filter(p=>filter==='all'||(filter==='allowed')===(p.decision==='allowed'));
  const org=orgs.find(o=>o.id===orgId)?.name??data.organization?.name??'';
  const groups=new Map();for(const p of view){const g=groups.get(p.category)??[];g.push(p);groups.set(p.category,g);}
  const acc=data.account??account;
  const card='<div class="acc-card"><span class="acc-avatar" aria-hidden="true">'+uiEsc(String(acc.displayName||acc.username||'?').charAt(0).toUpperCase())+'</span><div class="acc-card__body"><strong>'+uiEsc(acc.displayName)+'</strong><span>@'+uiEsc(acc.username)+' · '+uiEsc(categoryLabel(acc.category))+'</span><span>'+uiEsc(org)+'</span></div>'
    +(data.superadmin?'<span class="acc-pill acc-pill--small">'+uiIcon('eye')+'Superadmin</span>':'')+'</div>'
    +'<button type="button" class="ui-btn ui-btn--text acc-again" data-act="restart">Pilih akun lain</button>'
    +'<div class="acc-counts" role="group" aria-label="Ringkasan keputusan"><span class="acc-decision acc-decision--ok">'+uiIcon('circle-check')+allowed+' diizinkan</span><span class="acc-decision acc-decision--no">'+uiIcon('circle-x')+rejected+' ditolak</span></div>'
    +(data.preview?'<div class="ui-tabs acc-view-tabs" role="tablist" aria-label="Tampilan pemeriksaan"><button type="button" class="ui-tab" role="tab" data-view="perms" aria-selected="'+(viewTab==='perms')+'">Izin efektif</button><button type="button" class="ui-tab" role="tab" data-view="preview" aria-selected="'+(viewTab==='preview')+'">Simulasi tampilan</button></div>':'');
  if(viewTab==='preview'&&data.preview){
    host.innerHTML=card+renderPreviewPanel(data,acc,org);
    host.querySelector('.acc-whatif').onchange=()=>{
      const add=$('acc-sim-add'),rem=$('acc-sim-rem');
      // Android can truncate the selected permission in a native select.
      $('acc-sim-output').textContent=[
        add.value&&'Coba tambah '+add.selectedOptions[0].text+'.',
        rem.value&&'Coba cabut '+rem.selectedOptions[0].text+'.'
      ].filter(Boolean).join(' ');
    };
    return;
  }
  const permsHead=(allowed===0?'<p class="acc-note" role="status">Akun ini tidak punya akses di '+uiEsc(org)+'.</p>':'')
    +'<div class="acc-filters ui-chip-row" role="group" aria-label="Saring keputusan">'+FILTERS.map(([v,l])=>'<button type="button" class="ui-chip" data-filter="'+v+'" aria-pressed="'+(v===filter)+'">'+l+'</button>').join('')+'</div>';
  const cards=[...groups].map(([name,list])=>'<details class="acc-group"><summary>'+uiEsc(name)+'<span>'+list.filter(p=>p.decision==='allowed').length+' dari '+list.length+' diizinkan'+uiIcon('chevron-down')+'</span></summary><ul>'+list.map(p=>'<li class="acc-perm"><div class="acc-perm__name"><strong>'+uiEsc(p.name)+'</strong><code>'+uiEsc(p.code)+'</code></div>'+decisionPill(p.decision==='allowed')+reasonBlock(p,'m')+'</li>').join('')+'</ul></details>').join('');
  const table='<table class="acc-table"><thead><tr><th scope="col">Izin</th><th scope="col">Keputusan</th><th scope="col">Alasan</th></tr></thead><tbody>'+[...groups].map(([name,list])=>'<tr class="acc-cat"><th scope="rowgroup" colspan="3">'+uiEsc(name)+'</th></tr>'+list.map(p=>'<tr><td><strong>'+uiEsc(p.name)+'</strong><code>'+uiEsc(p.code)+'</code></td><td>'+decisionPill(p.decision==='allowed')+'</td><td>'+reasonBlock(p,'d')+'</td></tr>').join('')).join('')+'</tbody></table>';
  host.innerHTML=card+permsHead+(view.length?'<div class="acc-cards">'+cards+'</div><div class="acc-tablewrap">'+table+'</div>':noteHtml('Tidak ada izin pada saringan ini.'))
    +'<div class="acc-history"><button type="button" class="ui-btn ui-btn--tertiary" disabled aria-disabled="true">Lihat riwayat perubahan</button><span class="acc-pill acc-pill--small acc-pill--muted">Belum tersedia</span></div>';
}

function onClick(e){
  const t=e.target.closest('button,a');if(!t)return;
  if(t.dataset.category!==undefined&&t.closest('#acc-search')){category=t.dataset.category;root.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));return;}
  if(t.dataset.view){viewTab=t.dataset.view;renderResult();$('acc-result').querySelector('[data-view="'+viewTab+'"]')?.focus({preventScroll:true});return;}
  if(t.dataset.filter){filter=t.dataset.filter;renderResult();$('acc-result').querySelector('[data-filter="'+filter+'"]').focus({preventScroll:true});return;}
  if(t.dataset.account){pickAccount(t.dataset.account);pickStep();return;}
  if(t.dataset.org){void pickOrg(t.dataset.org);return;}
  if(t.dataset.reason){const open=t.getAttribute('aria-expanded')!=='true';t.setAttribute('aria-expanded',String(open));document.getElementById(t.dataset.reason).hidden=!open;return;}
  if(t.dataset.act==='run-sim'){void runSimulation(t);return;}
  if(t.dataset.act==='search'){void search();return;}
  if(t.dataset.act==='load'){void load();return;}
  if(t.dataset.act==='restart')restart();
}

void resumeMsaSession(async profile=>{
  // Non-Superadmin: keadaan ditolak tanpa permintaan data apa pun selain sesi.
  if(profile.role!=='superadmin')return denied();
  orgs=Array.isArray(profile.organizations)?profile.organizations:[];
  shell();
},{onDenied:()=>denied()});

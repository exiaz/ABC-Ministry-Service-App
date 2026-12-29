import {closeOnBack,historyStep,invitationFollowUp,isMsaPortal,lockControls,mayLeave,msaActiveOrganization,msaAnnounce,msaConfirm,msaFetch,msaFocusAdded,reopened,resumeMsaSession,setMsaCreate,serviceCardHtml,statusBadge,uiIcon,zoneName} from './msa-session.js';
import {msaBrand} from './msa-brand.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$('event-brand').innerHTML=msaBrand();let token='',busy=false,organizations=[],options={programs:[],pics:[]},editing=null,pending,focusAfter,calendarOrganizations=[],calendarEvents=[],calendarCurrent,calendarPending,calendarAvailable=false,schedulingAvailable=false,seriesPending;
const calendarWide=matchMedia('(min-width:900px)');$('calendar-filter-details').open=$('event-filter-details').open=calendarWide.matches;calendarWide.addEventListener('change',e=>{$('calendar-filter-details').open=$('event-filter-details').open=e.matches;syncFilterLock();});
// Di bawah 900 px filter menjadi lembar: kunci gulir halaman hanya selama lembar terbuka; lepas saat ditutup atau jendela dilebarkan (toggle tidak terpicu bila status open tetap).
let filterLocked=false;const filterSheet=()=>$('calendar-filter-details').open&&!calendarWide.matches;
function syncFilterLock(){const on=filterSheet();if(on&&!filterLocked){filterLocked=true;document.body.style.overflow='hidden';}else if(!on&&filterLocked){filterLocked=false;document.body.style.overflow='';}}
$('calendar-filter-details').addEventListener('toggle',syncFilterLock);
const statuses={draft:'Draf',published:'Terbit',cancelled:'Dibatalkan'};
// The chosen organization when it allows new services, otherwise the first one that does.
const creatable=()=>[org(),...organizations].find(o=>o?.permissions.includes('events:create'));
const org=()=>organizations.find(o=>o.id===$('event-org').value),base=()=>'/api/stage9a/organizations/'+$('event-org').value;
const note=message=>{$('feedback').textContent=message;};
// The view of the address without a hash, for Back from #kalender or #baru.
let plainView='';
const setView=id=>{if(!['#baru','#kalender'].includes(location.hash))plainView=id;['dashboard-show','calendar-show','draft-show'].forEach(key=>$(key).setAttribute('aria-pressed',String(key===id)));};
const displayDate=value=>value?new Date(value+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}):'—';
// ---------- 2B: field pelayanan diperluas (hanya editor; server mengirimnya hanya pada proyeksi editor) ----------
// Pemuatan mitra/kontak/cerita memakai soft(): 403 pada izin lain tidak boleh mengeluarkan pengguna dari halaman (request() memanggil clear()).
const ext={seq:0,ids:[],stories:[],storiesOk:false};
async function soft(path){try{const r=await msaFetch(path,{method:'GET',headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});return r.ok?await r.json().catch(()=>null):null;}catch{return null;}}
const storyLabel=s=>s?s.title+(s.status==='archived'?' (diarsipkan)':''):'Cerita tidak ditemukan';
function renderStories(){
  const byId=new Map(ext.stories.map(s=>[s.id,s])),free=ext.stories.filter(s=>s.status==='active'&&!ext.ids.includes(s.id));
  $('draft-stories').innerHTML=ext.ids.length?ext.ids.map(id=>{const l=storyLabel(byId.get(id));return `<li>${esc(l)}<button type="button" class="ui-btn ui-btn--icon" data-story-remove="${esc(id)}" aria-label="Hapus cerita ${esc(l)}">${uiIcon('x')}</button></li>`;}).join(''):'<li class="ext-none">Belum ada cerita dipilih.</li>';
  $('draft-story-add').innerHTML='<option value="">Tambah cerita…</option>'+free.map(s=>`<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('');
  $('draft-story-add').disabled=ext.ids.length>=20||!free.length;
  $('draft-story-note').textContent=ext.ids.length>=20?'Maksimal 20 cerita.':!free.length?'Tidak ada cerita aktif lain di katalog.':'';
}
async function fillContacts(partnerId,current){
  const wrap=$('draft-contact-wrap'),sel=$('draft-contact'),mine=ext.seq;wrap.hidden=true;sel.innerHTML='<option value="">Tanpa kontak</option>';if(!partnerId)return;
  const r=await soft(base()+'/partners/'+encodeURIComponent(partnerId)+'/contacts');if(mine!==ext.seq||$('draft-partner').value!==partnerId||!Array.isArray(r?.contacts))return;
  const list=r.contacts.filter(c=>c.status==='active'||c.id===current);
  sel.innerHTML='<option value="">Tanpa kontak</option>'+list.map(c=>`<option value="${esc(c.id)}">${esc(c.name+(c.role?' · '+c.role:'')+(c.status==='archived'?' (diarsipkan)':''))}</option>`).join('');
  if(current&&![...sel.options].some(o=>o.value===current))sel.add(new Option('Kontak sebelumnya',current));
  sel.value=current??'';wrap.hidden=false;
}
async function setupExt(row){
  const box=$('draft-ext'),mine=++ext.seq;
  box.hidden=!(row?'partnerId' in row:!schedulingAvailable&&org().permissions.includes('events:edit'));if(box.hidden)return;
  const r=row??{},set=(id,v)=>{$(id).value=v??'';};
  for(const [id,key] of [['theme','theme'],['activity','activityType'],['target-children','targetChildren'],['target-adults','targetAdults'],['children-served','childrenServed'],['adults-served','adultsServed'],['evaluation','evaluation'],['followup','followUp'],['notes','notes'],['timenotes','timeNotes'],['docurl','documentationUrl']])set('draft-'+id,r[key]);
  $('draft-team').hidden=!row||row.teamSize===undefined;$('draft-team').textContent=row?.teamSize==null?'Belum ada tim ditugaskan':'Tim: '+row.teamSize+' orang dari penugasan';
  const open=r.partnerId?[new Option(r.partnerSnapshot?.name??'Mitra sebelumnya',r.partnerId)]:[];
  $('draft-partner').replaceChildren(new Option('Tanpa mitra',''),...open);$('draft-partner').value=r.partnerId??'';$('draft-partner').hidden=false;$('draft-partner-note').hidden=true;$('draft-contact-wrap').hidden=true;
  ext.ids=[...(r.storyIds??[])];ext.stories=[];ext.storiesOk=false;$('draft-stories-wrap').hidden=false;renderStories();
  const [p,s]=await Promise.all([soft(base()+'/partners?status=active'),soft(base()+'/stories')]);if(mine!==ext.seq)return;
  if(Array.isArray(p?.partners)){
    const keep=$('draft-partner').value;$('draft-partner').replaceChildren(new Option('Tanpa mitra',''),...(r.partnerId&&!p.partners.some(x=>x.id===r.partnerId)?[new Option((r.partnerSnapshot?.name??'Mitra sebelumnya')+' (diarsipkan)',r.partnerId)]:[]),...p.partners.map(x=>new Option(x.name,x.id)));$('draft-partner').value=keep;
    await fillContacts($('draft-partner').value,r.partnerId&&$('draft-partner').value===r.partnerId?r.partnerContactId:null);
  }else{$('draft-partner').hidden=true;$('draft-partner-note').textContent='Mitra: '+(r.partnerSnapshot?.name??'Tanpa mitra')+'. Akun Anda tidak dapat mengubah mitra.';$('draft-partner-note').hidden=false;}
  if(Array.isArray(s?.stories)){ext.stories=s.stories;ext.storiesOk=true;renderStories();}else{$('draft-stories-wrap').hidden=true;}
}
// Kunci hanya yang berubah (edit) atau terisi (buat); angka kosong = null, bukan 0. teamSize dan partnerSnapshot tidak pernah dikirim.
function extPayload(){
  if($('draft-ext').hidden)return {};
  const n=id=>{const v=$(id).value.trim();return v===''?null:Number(v);},s=id=>$(id).value.trim()||null,next={theme:s('draft-theme'),activityType:s('draft-activity'),targetChildren:n('draft-target-children'),targetAdults:n('draft-target-adults'),childrenServed:n('draft-children-served'),adultsServed:n('draft-adults-served'),evaluation:s('draft-evaluation'),followUp:s('draft-followup'),notes:s('draft-notes'),timeNotes:s('draft-timenotes'),documentationUrl:s('draft-docurl')};
  if(!$('draft-partner').hidden){next.partnerId=$('draft-partner').value||null;if(!$('draft-contact-wrap').hidden)next.partnerContactId=$('draft-contact').value||null;}
  if(ext.storiesOk)next.storyIds=ext.ids;
  return Object.fromEntries(Object.entries(next).filter(([k,v])=>editing?JSON.stringify(v)!==JSON.stringify(editing[k]??(k==='storyIds'?[]:null)):v!==null&&!(Array.isArray(v)&&!v.length)));
}
// Paket 4: the content type sits with the main fields, so drafts and series both send it; only a change (edit) or a choice (create) is sent.
function contentPayload(){
  if($('draft-content-wrap').hidden)return {};const v=$('draft-content').value||null;
  return v===(editing?editing.contentType??null:null)?{}:{contentType:v};
}
async function extDetail(e){
  const [s,c]=await Promise.all([e.storyIds.length?soft(base()+'/stories'):null,e.partnerId&&e.partnerContactId?soft(base()+'/partners/'+encodeURIComponent(e.partnerId)+'/contacts'):null]);
  const titles=Array.isArray(s?.stories)?e.storyIds.map(id=>storyLabel(s.stories.find(x=>x.id===id))):null,contact=Array.isArray(c?.contacts)?c.contacts.find(x=>x.id===e.partnerContactId):null;
  const fields=[
    ['Mitra',e.partnerSnapshot?.name],
    ...(contact?[['Kontak mitra',contact.name+(contact.role?' · '+contact.role:'')]]:[]),
    ['Tema',e.theme],['Cerita panggung boneka',e.storyIds.length?(titles?titles.join(', '):e.storyIds.length+' cerita'):null],
    ['Jenis kegiatan',e.activityType],...(e.contentType===undefined?[]:[['Jenis materi',{kristen:'Kristen',umum:'Umum'}[e.contentType]??null]]),['Target anak',e.targetChildren],['Target dewasa',e.targetAdults],
    ...(e.teamSize===undefined?[]:[['Tim',e.teamSize===null?'Belum ada tim ditugaskan':'Tim: '+e.teamSize+' orang dari penugasan']]),
    ['Peserta anak (aktual)',e.childrenServed],['Peserta dewasa (aktual)',e.adultsServed],['Evaluasi',e.evaluation],
    ['Tindak lanjut',e.followUp],['Catatan',e.notes],['Keterangan jam',e.timeNotes],
    ['Dokumentasi',/^https?:\/\//.test(e.documentationUrl??'')?e.documentationUrl:null]
  ];
  const empty=[],rows=[];
  for(const [name,value] of fields){
    if(value==null||value===''){empty.push('<dt>'+name+'</dt><dd>—</dd>');continue;}
    const text=esc(String(value));
    rows.push('<dt>'+name+'</dt><dd>'+(name==='Dokumentasi'?'<a href="'+text+'" target="_blank" rel="noopener noreferrer">'+text+'</a>':text)+'</dd>');
  }
  return '<h3>Informasi tambahan</h3>'+(rows.length?'<dl class="ext-dl">'+rows.join('')+'</dl>':'')+
    (empty.length?'<details><summary>'+empty.length+' kolom belum diisi</summary><dl class="ext-dl">'+empty.join('')+'</dl></details>':'');
}
// P4: optional Kelompok checkboxes, built only when the server returned options.groups (flag on). Checkbox rows keep a 48 px touch height.
const groupsBox=()=>$('draft-groups');
function renderGroups(row){
  // New services go through the series preview, which has no groups yet; they are chosen when the draft is edited.
  groupsBox()?.remove();if(!Array.isArray(options.groups)||!row&&schedulingAvailable)return;
  const chosen=new Set(row?.groupIds??[]),box=document.createElement('fieldset');box.id='draft-groups';box.className='ui-field';
  box.innerHTML='<legend class="ui-field__label">Kelompok yang melayani</legend>'+(options.groups.length?options.groups.map(g=>`<label style="display:flex;align-items:center;gap:.5rem;min-height:48px;overflow-wrap:anywhere"><input type="checkbox" name="groupIds" value="${esc(g.id)}"${chosen.has(g.id)?' checked':''}>${esc(g.name)}</label>`).join(''):'<p>Belum ada Kelompok di organisasi ini.</p>');
  $('draft-optional').after(box);
}
// Unsaved input in the full-page form. Browser Back, links and reload get the browser's own warning; Batal asks with the MSA dialog.
let edited=false,formOrg='';
// Where Batal in the form and the back button of a calendar detail return to, when that is not the list next to them.
let formBack,fromDashboard=false,fromList=false,dashboardPart;
const mayDiscard=async()=>!edited||await msaConfirm('Buang isian?','Isian yang belum disimpan akan hilang.','Buang isian');
// The view tabs close the form as well, so they ask first.
const leaveFor=fn=>async()=>{if(!busy&&await mayDiscard())void action(fn);};
function closeForm(){edited=false;formBack=undefined;groupsBox()?.remove();clearRecurrence();if(org())$('event-new').hidden=!org().permissions.includes('events:create');editing=null;pending=undefined;$('event-form').reset();$('event-form').hidden=true;$('event-conflict').hidden=true;$('event-reload').hidden=true;$('draft-optional').open=false;$('draft-ext').hidden=true;$('draft-after').open=false;ext.seq++;}
function clearOrganization(){closeForm();options={programs:[],pics:[]};$('event-organization').hidden=true;$('event-list').replaceChildren();listRows=[];listStatus='';listShown=LIST_STEP;$('event-status').hidden=true;$('event-status').replaceChildren();$('event-detail').replaceChildren();$('event-detail').hidden=true;$('draft-pic').replaceChildren();$('draft-program').replaceChildren();$('draft-org').value='';$('event-filters').reset();$('filter-program').innerHTML='<option value="*">Semua program</option><option value="">Tanpa program</option>';}
function clearCalendar(){calendarEvents=[];calendarCurrent=undefined;calendarPending=undefined;$('calendar-confirm').close();$('calendar-confirm-form').reset();$('calendar-confirm-copy').textContent='';$('calendar-confirm-title').textContent='';$('calendar-operation-feedback').textContent='';$('calendar-detail').replaceChildren();$('calendar-detail').hidden=true;$('calendar-list').replaceChildren();$('calendar-result').textContent='';}
function clearDashboard(){document.body.classList.remove('dashboard-active');$('dashboard-workspace').hidden=true;$('dashboard-content').replaceChildren();$('dashboard-result').textContent='';}
function clear(){schedulingAvailable=false;$('dashboard-show').hidden=true;clearDashboard();token='';organizations=[];clearOrganization();clearCalendar();calendarOrganizations=[];$('calendar-org').replaceChildren();$('calendar-program').replaceChildren();$('calendar-workspace').hidden=true;$('calendar-nav').hidden=true;$('event-org').replaceChildren();$('event-workspace').hidden=true;$('event-login').hidden=false;}
async function request(path,body){const r=await msaFetch(path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)}),v=await r.json();if(!r.ok){/* A refused save keeps what was typed; the next read closes the page when the right has ended. The calendar copy is a read as well. */if(r.status===401||r.status===403&&(body===undefined||path.endsWith('/export')))clear();throw Object.assign(Error(v.error??'Permintaan belum dapat diproses.'),{status:r.status});}return v;}
let destinationPending=false,closePending=false;
async function action(fn){if(busy)return;busy=true;let failed=false;const unlock=lockControls('input,button,select,textarea');$('event-workspace').setAttribute('aria-busy','true');try{await fn();}catch(e){failed=true;note(e.name==='TimeoutError'||e instanceof TypeError?$('event-form').hidden?'Koneksi terputus. Periksa jaringan, lalu coba lagi.':'Koneksi terputus. Isian tetap ada. Tekan '+$('event-save').textContent+' lagi; pelayanan tidak tersimpan dua kali.':e.message);if(e.status===409&&!$('event-form').hidden){$('event-conflict').hidden=$('event-reload').hidden=!editing;}($('recurrence-confirm').open?$('recurrence-feedback'):$('calendar-confirm').open?$('calendar-operation-feedback'):$('feedback')).focus();}finally{busy=false;unlock();$('event-workspace').setAttribute('aria-busy','false');if(calendarPending?.sent)$('calendar-dismiss').disabled=true;if(seriesPending)$('recurrence-back').disabled=!!seriesPending.sent;if(focusAfter){(typeof focusAfter==='string'?$(focusAfter):focusAfter).focus();focusAfter=undefined;}
    // The address changed while this was loading: what is on screen does not belong to it.
    if(destinationPending){destinationPending=closePending=false;void action(goDestination);}
    else{
      // After a failure the address and its step still name the service, for Coba lagi and a reload.
      if(!failed)keepOpen();
      // Back pressed while the service was still loading.
      if(closePending){closePending=false;closeOpened();}
    }
  }
}
function fillOptions(){
  const programs=options.programs.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');$('draft-program').innerHTML='<option value="">Tanpa program</option>'+programs;$('filter-program').innerHTML='<option value="*">Semua program</option><option value="">Tanpa program</option>'+programs;
  $('draft-pic').innerHTML='<option value="">Pilih anggota</option>'+options.pics.map(p=>`<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('');
  // Paket 4: content type (Kristen/umum) only when the server offers it (flag on).
  const types=Array.isArray(options.contentTypes);$('draft-content-wrap').hidden=!types;$('filter-content-wrap').hidden=!types;if(!types)$('filter-content').value='*';
}
const programName=id=>id===null?'Tanpa program':options.programs.find(p=>p.id===id)?.name??'Program sebelumnya (tidak aktif)';
const picName=id=>options.pics.find(p=>p.id===id)?.label??(options.pics.length?'Penanggung jawab sebelumnya · perlu peninjauan':'');
const emptyState=(icon,text)=>`<div class="ui-state"><span class="ui-state__icon">${uiIcon(icon)}</span><p class="ui-state__text">${esc(text)}</p></div>`;
const picText=label=>!label?'':/^Anggota [0-9a-f]{8}$/.test(label)?'':/^Anggota [0-9a-f]{8} \(Anda\)$/.test(label)?'PIC Anda':'PIC '+label;
// Server hanya mengirim "Anggota <8 hex>" (backend/msa-calendar.mjs:26); nama PIC menunggu Codex. Jangan tampilkan potongan ID mentah.
const picDetail=label=>!label||/^Anggota [0-9a-f]{8}$/.test(label)?'Nama PIC tidak tersedia':/^Anggota [0-9a-f]{8} \(Anda\)$/.test(label)?'Anda':label;
const eventCard=(e,settings)=>serviceCardHtml({...e,venue:[e.venue,picText(e.picLabel)].filter(Boolean).join(' · ')},settings);
const when=r=>new Date(r.startDate+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · '+(r.startTime?r.startTime+' '+zoneName(r.timezone):'jam belum dicatat');
const listFilters=()=>[$('filter-program').value!=='*',!!$('filter-from').value,!!$('filter-to').value,!$('filter-content-wrap').hidden&&$('filter-content').value!=='*'].filter(Boolean).length;
async function list(){
  const active=listFilters();$('event-filter-n').textContent=active?' · '+active+' aktif':'';
  $('event-list').textContent='Memuat draf pelayanan…';const filter=new URLSearchParams();if($('filter-program').value!=='*')filter.set('programId',$('filter-program').value);if($('filter-from').value)filter.set('from',$('filter-from').value);if($('filter-to').value)filter.set('to',$('filter-to').value);if(!$('filter-content-wrap').hidden&&$('filter-content').value!=='*')filter.set('contentType',$('filter-content').value);
  let r;try{r=await request(base()+'/events'+(filter.size?'?'+filter:''));}catch(e){$('event-list').innerHTML='<div class="ui-state ui-state--error"><span class="ui-state__icon">'+uiIcon('circle-alert')+'</span><h3 class="ui-state__title">Daftar belum dapat dimuat</h3><p class="ui-state__text">'+(e.status===409?esc(e.message):'Periksa koneksi atau filter, lalu coba lagi.')+'</p><button type="button" data-list-retry class="ui-btn ui-btn--secondary">Coba lagi</button></div>';throw e;}listRows=r.events;renderList();
}
// R8: status chips filter the loaded list on the client; the server filter (program, dates) is unchanged.
const LIST_STATUS=[['','Semua'],['draft','Draf'],['published','Terbit'],['cancelled','Dibatalkan']];
// A phone draws a hundred cards at a time; imported history may hold thousands.
const LIST_STEP=100;
let listRows=[],listStatus='',listShown=LIST_STEP;
function renderList(){
  const count=k=>listRows.filter(e=>e.status===k).length;
  $('event-status').hidden=!listRows.length;
  $('event-status').innerHTML=LIST_STATUS.map(([k,l])=>`<button type="button" class="ui-chip" data-list-status="${k}" aria-pressed="${k===listStatus}">${l}${k==='draft'&&count(k)?' · '+count(k):''}</button>`).join('');
  const rows=listRows.filter(e=>!listStatus||e.status===listStatus);msaAnnounce(rows.length?rows.length+' pelayanan':'Tidak ada pelayanan');
  $('event-list').innerHTML=rows.length?rows.slice(0,listShown).map(e=>eventCard({...e,organizationName:org().name,programName:programName(e.programId),picLabel:options.pics.find(p=>p.id===e.picMembershipId)?.label},{className:'event-card',action:`<button class="ui-btn ui-btn--text" data-event="${esc(e.id)}">Lihat detail<span class="sr-only"> ${esc(e.name)}</span></button>`})).join('')+(rows.length>listShown?`<button type="button" class="ui-btn ui-btn--secondary" data-list-more>Tampilkan ${Math.min(LIST_STEP,rows.length-listShown)} lagi dari ${rows.length} pelayanan</button>`:''):emptyState('calendar',listRows.length?'Tidak ada pelayanan dengan status ini.':'Belum ada pelayanan yang sesuai dengan filter dan izin Anda.');
}
$('event-status').onclick=e=>{const b=e.target.closest('[data-list-status]');if(!b||b.dataset.listStatus===listStatus)return;listStatus=b.dataset.listStatus;listShown=LIST_STEP;renderList();$('event-status').querySelector(`[data-list-status="${listStatus}"]`)?.focus();};
let listOrg='';
async function openOrganization({creating=false}={}){
  setView('draft-show');
  // Coming back from another tab keeps the filters of the same organization.
  const kept=listOrg===$('event-org').value?{status:listStatus,values:['filter-program','filter-from','filter-to','filter-content'].map(id=>[id,$(id).value])}:null;
  clearOrganization();if(!org())return;note(creating?'Menyiapkan formulir…':'Memuat pilihan organisasi…');options=await request(base()+'/options');fillOptions();listOrg=$('event-org').value;if(kept){listStatus=kept.status;for(const [id,value] of kept.values){const n=$(id);if(!n.options||[...n.options].some(o=>o.value===value))n.value=value;}}$('event-organization').hidden=false;$('event-new').hidden=!org().permissions.includes('events:create');$('event-read-only').hidden=org().permissions.includes('events:create')||org().permissions.includes('events:edit');
  if(creating)form();else await list();
  note('');
}
async function load(initial=false){
  // First open without a destination ends on the dashboard: request it together with the organization list.
  const early=initial&&!location.hash&&!history.state?.service?soft('/api/stage9b2/dashboard'):undefined;
  clearDashboard();const selected=$('event-org').value;clearOrganization();clearCalendar();calendarOrganizations=[];$('calendar-workspace').hidden=true;$('event-org').replaceChildren();note('');const r=await request('/api/stage9a/organizations');organizations=r.organizations;calendarAvailable=r.publishAvailable===true;schedulingAvailable=r.schedulingAvailable===true;$('dashboard-show').hidden=!schedulingAvailable;$('event-org').innerHTML=organizations.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');const preferred=[selected,msaActiveOrganization()?.id].find(id=>organizations.some(o=>o.id===id));if(preferred)$('event-org').value=preferred;$('event-org-wrap').hidden=organizations.length<2;$('event-login').hidden=true;$('event-workspace').hidden=false;
  if(calendarAvailable){$('event-heading').textContent=schedulingAvailable?'Pelayanan':'Pelayanan dan kalender';$('event-intro').textContent=schedulingAvailable?'Pilot lokal · data fiktif.':'Pilot lokal · data fiktif. Jadwal terbit hanya untuk pengguna MSA berwenang.';$('calendar-show').textContent=schedulingAvailable?'Kalender':'Agenda gabungan';if(!schedulingAvailable)calendarOrganizations=(await request('/api/stage9b1/catalog')).organizations;
    fillCalendarFilters();currentWeek();
  }
  $('calendar-nav').hidden=!calendarAvailable;$('draft-show').hidden=!organizations.length;$('event-empty').hidden=!!(organizations.length||calendarOrganizations.length);if(schedulingAvailable)setMsaCreate(organizations.some(o=>o.permissions.includes('events:create')));
  if(initial&&await portalDestination())return;
  if(schedulingAvailable)await showDashboard(early);
  else if(calendarAvailable&&calendarOrganizations.length)await showCalendar();
  else{await openOrganization();if(!organizations.length)note('');}
}
function form(row=null){
  closeForm();$('event-detail').hidden=true;editing=row;formOrg=$('event-org').value;$('draft-org').value=org().name;$('event-form-title').textContent=row?.status==='published'?'Sunting pelayanan terbit':row?'Sunting draf pelayanan':'Buat Pelayanan Baru';$('draft-state').textContent=statuses[row?.status??'draft'];$('draft-state').className='ui-badge ui-badge--'+(row?.status??'draft');$('event-save').textContent=row?.status==='published'?'Simpan perubahan':'Simpan draf';
  // Remove placeholders for stale references from an earlier edit.
  $('draft-pic').querySelectorAll('[data-stale]').forEach(n=>n.remove());$('draft-program').querySelectorAll('[data-stale]').forEach(n=>n.remove());
  if(row){for(const [key,value] of Object.entries({name:row.name,date:row.startDate,time:row.startTime,timezone:row.timezone,venue:row.venue,pic:row.picMembershipId,program:row.programId??''})){
    const n=$('draft-'+key);if(n.tagName==='SELECT'&&value&&![...n.options].some(o=>o.value===value)){const option=new Option(key==='pic'?'Pilih ulang penanggung jawab yang berizin':'Pilih ulang program / Tanpa program',value);option.dataset.stale='true';option.disabled=true;n.add(option);}n.value=value;
  }$('draft-optional').open=row.programId!==null;}
  // A program PIC creates only inside its own programs; editing keeps the full list.
  const own=row?undefined:options.createPrograms;
  for(const o of $('draft-program').options)if(!o.dataset.stale)o.hidden=o.disabled=!!own&&!!o.value&&!own.includes(o.value);
  $('draft-program').options[0].textContent=own?'Pilih program':'Tanpa program';$('draft-program').required=!!own;$('draft-optional').querySelector('summary').textContent=own?'Program':'Program (opsional)';
  if(own){$('draft-program').value=own.length===1?own[0]:'';$('draft-optional').open=true;}
  $('draft-content').value=row?.contentType??'';renderGroups(row);$('recurrence-controls').hidden=!schedulingAvailable||!!row;$('recurrence-weekly').hidden=true;$('recurrence-weekday').required=false;$('recurrence-end').required=false;if(schedulingAvailable&&!row)$('event-save').textContent='Tinjau tanggal';$('event-new').hidden=true;$('event-form').hidden=false;if(busy)focusAfter='draft-name';else $('draft-name').focus();void setupExt(row);
}
async function detail(id,edit=false){
  $('event-detail').hidden=true;$('event-detail').replaceChildren();note('Memuat detail pelayanan…');const r=await request(base()+'/events/'+id),e=r.event;
  if(edit){form(e);note(edit==='reload'?'Versi terbaru dimuat. Silakan sunting kembali.':'');return;}
  // Publishing lives on the calendar detail; a draft names that next step.
  const late=e.status==='draft'&&!!e.seriesId&&e.startAt<=Date.now(),toPublish=e.status==='draft'&&!late&&org().permissions.includes('events:publish');
  // The server sends the optional fields (partnerId) only to someone who may edit this service.
  closeForm();const extra='partnerId' in e?await extDetail(e):'',canEdit=!(e.seriesId&&e.startAt<=Date.now())&&'partnerId' in e&&e.status!=='cancelled'&&(e.status==='draft'||calendarAvailable&&org().permissions.includes('events:publish'));$('event-detail').innerHTML=`<button type="button" class="ui-btn ui-btn--text calendar-back event-back" id="event-back">${uiIcon('arrow-left')}Kembali ke daftar</button>${statusBadge(e.status,' · Revisi '+e.revision)}<h2 class="ui-h-title">${esc(e.name)}</h2><dl><dt>Penyelenggara</dt><dd>${esc(org().name)}</dd><dt>Program</dt><dd>${esc(programName(e.programId))}</dd><dt>Mulai</dt><dd>${esc(when(e))}</dd><dt>Tempat</dt><dd>${esc(e.venue)}</dd><dt>Penanggung Jawab Pelayanan</dt><dd>${esc(picDetail(picName(e.picMembershipId)))}</dd></dl>${late?'<p>Jam mulai draf ini sudah lewat, jadi draf ini tidak dapat disunting atau diterbitkan lagi.</p>':''}${canEdit?'<button class="ui-btn ui-btn--secondary" id="event-edit">'+(e.status==='draft'?'Sunting draf':'Sunting pelayanan')+'</button>':''}${calendarAvailable?'<button class="ui-btn ui-btn--'+(toPublish?'primary':'tertiary')+'" id="event-calendar-open">'+(toPublish?'Lanjut terbitkan':'Lihat di kalender')+'</button>':''}${extra}<section id="event-rundown" data-id="${esc(e.id)}" aria-label="Susunan acara"></section><section id="event-invitations" data-id="${esc(e.id)}" aria-label="Undangan Volunteer"></section><p>ID pelayanan: ${esc(e.id)}</p><details><summary>Riwayat perubahan (${r.history.length})</summary>${r.history.map(h=>`<p>Revisi ${h.revision} · ${esc(new Date(h.at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))} WIB${h.actorName?' · '+esc(h.actorName):''} · ${esc(statuses[h.next.status])}<br>${esc(when(h.next))}</p>`).join('')}</details>`;
  $('event-detail').hidden=false;$('event-detail').focus();if($('event-edit'))$('event-edit').onclick=()=>void action(()=>detail(id,true));note('');
  if($('event-calendar-open'))$('event-calendar-open').onclick=()=>void action(async()=>{await showCalendar();fromList=true;await calendarDetail(e.organizationId,e.id);});
  $('event-back').onclick=()=>{
    if(busy)return;
    $('event-detail').hidden=true;$('event-detail').replaceChildren();keepOpen();
    if(!$('event-list').hasChildNodes())void action(list);
    const card=[...$('event-list').querySelectorAll('[data-event]')].find(b=>b.dataset.event===id)??$('event-filter-details').querySelector('summary');
    card.focus({preventScroll:true});card.scrollIntoView({block:'center'});
  };
  void rundownCard(e);
  void invitationsCard(e);
}
const eventBase=e=>'/api/stage9a/organizations/'+encodeURIComponent(e.organizationId);
// No answer or a server error is not "no access": say so, otherwise the card just goes missing on a bad signal.
const noAnswer=r=>!r||r.status>=500||r.status===429;
function cardFailed(e,boxId,title,again){
  const box=$(boxId);if(!box||box.dataset.id!==e.id)return;
  box.innerHTML='<h3>'+title+'</h3><p role="status">Belum dapat dimuat.</p><button type="button" class="ui-btn ui-btn--secondary">Coba lagi<span class="ui-sr-only"> memuat '+title+'</span></button>';
  box.querySelector('button').onclick=async event=>{
    event.currentTarget.disabled=true;box.querySelector('p').textContent='Memuat…';await again();
    if(box.isConnected&&document.activeElement===document.body)(box.querySelector('a,button')??box.closest('[tabindex="-1"]'))?.focus({preventScroll:true});
  };
}
// Invitations card (2E-UI): shown only when the server answers 200 (actor holds invitations:send on this event).
async function invitationsCard(e,boxId='event-invitations'){
  let r;try{r=await msaFetch(eventBase(e)+'/events/'+e.id+'/invitations',{method:'GET',headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});}catch{/* Reported below. */}
  const failed=()=>cardFailed(e,boxId,'Undangan Volunteer',()=>invitationsCard(e,boxId));if(noAnswer(r))return failed();
  const box=$(boxId);if(!box||box.dataset.id!==e.id||!r.ok)return;
  const d=await r.json().catch(()=>null);if(!d)return failed();
  const q=`?org=${encodeURIComponent(e.organizationId)}&event=${encodeURIComponent(e.id)}`;
  const follow=d.invitations.filter(row=>invitationFollowUp(row,d.event?.closed)).length;
  box.innerHTML='<h3>Undangan Volunteer</h3><p>'+(d.invitations.length?d.invitations.length+' undangan':'Belum ada undangan')+'</p><a class="ui-btn ui-btn--secondary" href="/msa-invitations.html'+q+'">Kelola undangan</a>'+
    (follow?' <a class="ui-btn ui-btn--secondary" href="/msa-invitations.html'+q+'&amp;filter=follow">Tindak lanjut ('+follow+')</a>':'');
}
// Kartu susunan acara (2F-3): 200 = editor dengan draf, 404 = editor tanpa draf, selain itu kartu tidak ditampilkan (server yang memutuskan akses).
async function rundownCard(e,boxId='event-rundown'){
  const get=path=>msaFetch(eventBase(e)+'/events/'+e.id+'/rundown'+path,{method:'GET',headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  let r;try{r=await get('');}catch{/* Reported below. */}
  const failed=()=>cardFailed(e,boxId,'Susunan acara',()=>rundownCard(e,boxId));if(noAnswer(r))return failed();
  const box=$(boxId);if(!box||box.dataset.id!==e.id||e.status==='cancelled'&&r.status===404)return;
  const q=`?org=${encodeURIComponent(e.organizationId)}&event=${encodeURIComponent(e.id)}`,link=(label,cls)=>`<a class="ui-btn ${cls}" href="/msa-rundown.html${q}">${label}</a>`;
  // Field (2F-4): hanya versi terbit; "Bagikan" membuka bagian berbagi di halaman Field.
  const field=n=>`<a class="ui-btn ui-btn--secondary" href="/msa-rundown-field.html${q}">Buka Field versi ${n}</a><a class="ui-btn ui-btn--tertiary" href="/msa-rundown-field.html${q}#bagikan">Bagikan Field ke grup</a>`;
  if(r.status===404)box.innerHTML='<h3>Susunan acara</h3><p>Belum dibuat.</p>'+link('Buat susunan acara','ui-btn--secondary');
  else if(r.ok){const d=await r.json().catch(()=>null);if(!d)return failed();box.innerHTML='<h3>Susunan acara</h3><p>'+(d.publishedVersion?'Versi terbit '+d.publishedVersion+' · ':'Draf belum terbit · ')+'revisi draf '+d.revision+'</p>'+link('Lanjutkan Master','ui-btn--secondary')+(d.publishedVersion?field(d.publishedVersion):'');}
  else if(r.status===403){let f;try{f=await get('/field');}catch{/* Reported below. */}if(noAnswer(f))return failed();const d=f.ok?await f.json().catch(()=>null):null;if(!d?.version)return;box.innerHTML='<h3>Susunan acara</h3><p>Versi terbit '+d.version+'</p>'+field(d.version);}
}
const calendarPath=(organizationId,eventId)=>'/api/stage9b1/organizations/'+organizationId+'/events/'+eventId;
const shiftDate=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
function currentWeek(){const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());$('calendar-from').value=date;$('calendar-to').value=shiftDate(date,6);}
function calendarPrograms(){
  const selected=$('calendar-program').value,organizationId=$('calendar-org').value,programs=calendarOrganizations.filter(o=>!organizationId||o.id===organizationId).flatMap(o=>o.programs.map(p=>({...p,organizationName:o.name})));
  $('calendar-program').innerHTML='<option value="*">Semua program</option><option value="">Tanpa program</option>'+programs.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.organizationName)}${p.status==='inactive'?' · Nonaktif':''}</option>`).join('');if([...$('calendar-program').options].some(o=>o.value===selected))$('calendar-program').value=selected;
}
async function calendarData(path){
  if(calendarOrganizations.length)return request(path);
  // Commit the catalog only after both authorized reads succeed.
  const [catalog,data]=await Promise.all([request('/api/stage9b1/catalog'),request(path)]);
  calendarOrganizations=catalog.organizations;
  // Paket 4: content type filter only when the server offers it (flag on).
  $('calendar-content-wrap').hidden=!Array.isArray(catalog.contentTypes);if(!Array.isArray(catalog.contentTypes))$('calendar-content').value='*';
  fillCalendarFilters();
  return data;
}
function fillCalendarFilters(){
  const selected=$('calendar-org').value;$('calendar-org').innerHTML='<option value="">Semua organisasi Anda</option>'+calendarOrganizations.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');if(calendarOrganizations.some(o=>o.id===selected))$('calendar-org').value=selected;$('calendar-org-wrap').hidden=calendarOrganizations.length<2;calendarPrograms();
  $('calendar-status').innerHTML='<option value="published">Terbit</option><option value="cancelled">Dibatalkan</option><option value="all">Semua status yang diizinkan</option>'+(calendarOrganizations.some(o=>o.permissions.includes('events:read'))?'<option value="draft">Draf (izin internal)</option>':'');
}
const dayTitle=date=>new Date(date+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'});
const jakartaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function renderWeek(){
  const from=$('calendar-from').value,today=jakartaToday();if(!from){$('calendar-week').replaceChildren();return;}
  const counts=new Map();for(const e of calendarEvents)counts.set(e.startDate,(counts.get(e.startDate)??0)+1);
  $('calendar-week').innerHTML=Array.from({length:7},(_,i)=>{
    const date=shiftDate(from,i),n=counts.get(date)??0,d=new Date(date+'T12:00:00Z'),short=d.toLocaleDateString('id-ID',{timeZone:'UTC',weekday:'short'}),label=dayTitle(date).replace(/ \d{4}$/,'')+(date===today?', hari ini':'')+', '+(n?n+' pelayanan':'tidak ada pelayanan');
    return `<li><button type="button" class="calendar-week__day" data-week-date="${date}"${date===today?' aria-current="date"':''} aria-label="${esc(label)}"><span>${esc(short)}</span><span class="ui-week__dot${n?'':' ui-week__dot--open'}">${d.getUTCDate()}</span><span class="calendar-week__marker${n?' is-marked':''}" aria-hidden="true"></span></button></li>`;
  }).join('');
}
function renderChips(){
  const text=id=>$(id).selectedOptions[0]?.textContent??'';
  $('calendar-chips').innerHTML=[...($('calendar-org-wrap').hidden?[]:[['calendar-org','Organisasi','']]),['calendar-program','Program','*'],['calendar-status','Status','all'],...($('calendar-content-wrap').hidden?[]:[['calendar-content','Jenis materi','*']])].map(([id,label,neutral])=>`<button type="button" class="ui-chip${$(id).selectedIndex>0?' is-selected':''}" data-chip-field="${id}" aria-expanded="${$('calendar-filter-details').open}" aria-controls="calendar-filters" aria-label="${label}: ${esc(text(id))}. Buka filter.">${$(id).selectedIndex>0?uiIcon('check'):''}${label}${$(id).selectedIndex>0?' · 1':''}${uiIcon('chevron-down')}</button>`).join('');
}
function renderCalendar(){
  const groups=new Map();for(const e of calendarEvents){if(!groups.has(e.startDate))groups.set(e.startDate,[]);groups.get(e.startDate).push(e);}
  $('calendar-list').className=$('calendar-view').value==='days'?'calendar-days':'';
  $('calendar-list').innerHTML=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,rows])=>`<section class="calendar-day" data-day="${date}"><h3 class="ui-label-caps" tabindex="-1">${esc(dayTitle(date))}<span class="calendar-day__count">${rows.length} pelayanan</span></h3>${rows.map(e=>eventCard(e,{className:'calendar-card',action:`<button class="ui-btn ui-btn--text" data-calendar-org="${esc(e.organizationId)}" data-calendar-event="${esc(e.id)}">Lihat detail<span class="sr-only"> ${esc(e.name)}</span></button>`})).join('')}</section>`).join('');
  renderWeek();renderChips();
}
async function calendarList(){
  $('calendar-range').textContent=displayDate($('calendar-from').value)+' – '+displayDate($('calendar-to').value);
  calendarEvents=[];$('calendar-list').replaceChildren();renderWeek();renderChips();$('calendar-result').textContent='Memuat jadwal pelayanan…';$('calendar-detail').replaceChildren();$('calendar-detail').hidden=true;calendarCurrent=undefined;
  const filter=new URLSearchParams({from:$('calendar-from').value,to:$('calendar-to').value,status:$('calendar-status').value});if($('calendar-org').value)filter.set('organizationId',$('calendar-org').value);if($('calendar-program').value!=='*')filter.set('programId',$('calendar-program').value);if(!$('calendar-content-wrap').hidden&&$('calendar-content').value!=='*')filter.set('contentType',$('calendar-content').value);
  try{const r=await calendarData('/api/stage9b1/calendar?'+filter);calendarEvents=r.events;renderCalendar();$('calendar-result').textContent=r.events.length?r.events.length+' pelayanan sesuai izin Anda.':'Belum ada pelayanan yang sesuai dengan tanggal, filter, dan izin Anda.';if(!r.events.length)$('calendar-list').innerHTML='<div class="ui-state"><span class="ui-state__icon">'+uiIcon('calendar')+'</span><h3 class="ui-state__title">Belum ada pelayanan</h3><p class="ui-state__text">Coba pekan lain atau ubah filter.</p>'+ (schedulingAvailable&&organizations.some(o=>o.permissions.includes('events:create'))?'<a class="ui-btn ui-btn--primary" href="#baru">'+uiIcon('plus')+'Buat pelayanan</a>':'')+'<a class="ui-btn ui-btn--text" href="#kalender" data-calendar-reset>Atur ulang filter</a></div>';note('');}catch(e){$('calendar-result').textContent='Jadwal belum dapat dimuat. Periksa filter atau coba lagi.';$('calendar-list').innerHTML='<div class="ui-state ui-state--error"><span class="ui-state__icon">'+uiIcon('circle-alert')+'</span><h3 class="ui-state__title">Jadwal belum dapat dimuat</h3><p class="ui-state__text">'+(e.status===409?esc(e.message):'Periksa koneksi atau filter, lalu coba lagi.')+'</p><button type="button" id="calendar-retry" class="ui-btn ui-btn--secondary">Coba lagi</button></div>';throw e;}
}
async function showCalendar(){fromDashboard=fromList=false;setView('calendar-show');clearDashboard();closeForm();$('event-organization').hidden=true;$('calendar-workspace').hidden=false;await calendarList();}
async function calendarDetail(organizationId,eventId,source){
  setView('calendar-show');
  $('calendar-detail').hidden=true;$('calendar-detail').replaceChildren();calendarCurrent=undefined;note('Memuat detail pelayanan…');const r=await calendarData(calendarPath(organizationId,eventId)),e=r.event;calendarCurrent=r;
  $('calendar-detail').innerHTML=`${statusBadge(e.status,' · Revisi '+e.revision)}<h2 class="ui-h-title">${esc(e.name)}</h2><dl><dt>Penyelenggara</dt><dd>${esc(e.organizationName)}</dd><dt>Program</dt><dd>${esc(e.programName??'Tanpa program')}</dd><dt>Mulai</dt><dd>${esc(when(e))}</dd><dt>Tempat</dt><dd>${esc(e.venue)}</dd><dt>Penanggung Jawab Pelayanan</dt><dd id="calendar-pic">${esc(picDetail(e.picLabel))}</dd></dl>${e.status==='cancelled'?'<p>Alasan pembatalan: '+esc(e.cancellationReason)+'</p>':''}${r.capabilities.publish?'<button class="ui-btn ui-btn--primary ui-btn--lg" id="calendar-publish">Terbitkan pelayanan</button>':''}${r.capabilities.edit?'<button id="calendar-edit" class="ui-btn ui-btn--secondary">Sunting pelayanan</button>':''}${r.capabilities.cancel?'<button id="calendar-cancel" class="ui-btn ui-btn--secondary">Batalkan pelayanan</button>':''}<section id="calendar-rundown" class="calendar-next" data-id="${esc(e.id)}" aria-label="Susunan acara"></section><section id="calendar-invitations" class="calendar-next" data-id="${esc(e.id)}" aria-label="Undangan Volunteer"></section>`;
  if(organizations.some(o=>o.id===organizationId)&&e.picMembershipId){
    const target=$('calendar-pic');
    void soft('/api/stage9a/organizations/'+encodeURIComponent(organizationId)+'/options').then(data=>{
      const pic=data?.pics?.find(p=>p.id===e.picMembershipId);
      if(pic&&calendarCurrent===r)target.textContent=picDetail(pic.label);
    });
  }
  $('calendar-detail').insertAdjacentHTML('afterbegin','<button type="button" class="ui-btn ui-btn--text calendar-back" id="calendar-back">'+uiIcon('arrow-left')+(fromDashboard?'Kembali ke Beranda':fromList?'Kembali ke daftar':'Kembali ke agenda')+'</button>');
  $('calendar-back').onclick=()=>{
    if(busy)return;
    if(source?.isConnected&&calendarEvents.some(row=>row.organizationId===organizationId&&row.id===eventId&&row.revision===e.revision)){
      calendarCurrent=undefined;$('calendar-detail').hidden=true;$('calendar-detail').replaceChildren();keepOpen();
      source.focus({preventScroll:true});source.scrollIntoView({block:'center'});
      return;
    }
    void action(async()=>{
      if(fromDashboard)return toDashboard(eventId);
      if(fromList){await showDrafts();focusAfter=[...$('event-list').querySelectorAll('[data-event]')].find(b=>b.dataset.event===eventId)??'draft-show';return;}
      await showCalendar();focusAfter='calendar-show';
      // An empty agenda is a dead end (a draft or another week); the dashboard still lists the service.
      if(schedulingAvailable&&!calendarEvents.length){$('calendar-workspace').hidden=true;await showDashboard();focusAfter='dashboard-show';}
    });
  };
  $('calendar-detail').hidden=false;$('calendar-detail').focus();note('');
  if(e.status==='published'){
    $('calendar-detail').insertAdjacentHTML('beforeend','<details id="calendar-export"><summary><h3 id="calendar-export-title">Tambahkan ke kalender</h3></summary><p>Salinan manual ini tidak otomatis mengikuti perubahan atau pembatalan di MSA. Periksa MSA untuk jadwal terbaru.</p><form id="calendar-export-form"><label for="calendar-export-duration">Durasi untuk salinan kalender (menit)</label><input class="ui-input" id="calendar-export-duration" type="number" inputmode="numeric" required min="1" step="1" aria-describedby="calendar-export-help"><p id="calendar-export-help">Isi durasi yang sudah Anda pastikan. Waktu selesai dihitung dari durasi ini; tidak ada durasi bawaan dan event MSA tidak diubah. Nama dan tempat memakai data pelayanan terbit, tanpa kontak penanggung jawab atau catatan internal.</p><button class="ui-btn ui-btn--tertiary" type="submit" name="format" value="google">Tambahkan ke Google Calendar</button><button class="ui-btn ui-btn--secondary" type="submit" name="format" value="ics">Unduh .ics</button><p id="calendar-export-result" role="status" aria-live="polite"></p></form></details>');
    $('calendar-export-form').onsubmit=exportCalendar;
  }
  $('calendar-detail').insertAdjacentHTML('beforeend','<p>ID pelayanan: '+esc(e.id)+'</p>');
  // The same next steps as in Kelola pelayanan; each card shows itself only when the server allows it.
  void rundownCard(e,'calendar-rundown');void invitationsCard(e,'calendar-invitations');
  if($('calendar-publish'))$('calendar-publish').onclick=()=>confirmLifecycle('publish');if($('calendar-cancel'))$('calendar-cancel').onclick=()=>confirmLifecycle('cancel');
  if($('calendar-edit'))$('calendar-edit').onclick=()=>void action(async()=>{backStep(true);$('calendar-workspace').hidden=true;$('event-org').value=e.organizationId;await openOrganization();await detail(e.id,true);
    formBack=async()=>{$('event-organization').hidden=true;$('calendar-workspace').hidden=false;await calendarDetail(organizationId,eventId,source);};
  });
}
function exportCalendar(event){
  event.preventDefault();if(busy||!calendarCurrent)return;const row=calendarCurrent.event,format=event.submitter?.value;if(!['google','ics'].includes(format))return;
  let popup;if(format==='google'){
    popup=window.open('about:blank','_blank');if(!popup){note('Browser memblokir tab baru. Izinkan tab baru untuk membuka Google Calendar.');$('feedback').focus();return;}popup.opener=null;
  }
  void action(async()=>{
    try{
      const v=await request(calendarPath(row.organizationId,row.id)+'/export',{expectedRevision:row.revision,durationMinutes:Number($('calendar-export-duration').value),format});
      if(format==='google')popup.location.replace(v.googleUrl);
      else{const url=URL.createObjectURL(new Blob([v.ics],{type:'text/calendar;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=v.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),0);}
      note('');
      $('calendar-export-result').textContent='Salinan disiapkan sampai '+new Date(v.endAt).toLocaleString('id-ID',{timeZone:v.timezone})+' '+zoneName(v.timezone)+'. Perubahan MSA tidak tersinkron otomatis.';
    }catch(error){popup?.close();throw error;}
  });
}
function confirmLifecycle(operation){
  if(busy||!calendarCurrent)return;calendarPending={row:calendarCurrent.event,operation};$('calendar-confirm-form').reset();$('calendar-reason').readOnly=false;$('calendar-reason').value=operation==='publish'?'Pelayanan telah diperiksa dan siap diterbitkan.':'';$('calendar-dismiss').disabled=false;$('calendar-operation-feedback').textContent='';$('calendar-confirm-title').textContent=operation==='publish'?'Terbitkan pelayanan?':'Batalkan pelayanan?';$('calendar-confirm-copy').textContent=calendarCurrent.event.name+(operation==='publish'?'. Jadwal hanya terlihat oleh pengguna MSA berwenang.':'. Riwayat tetap disimpan dan pelayanan tidak dipulihkan otomatis.');$('calendar-apply').textContent=operation==='publish'?'Terbitkan pelayanan':'Batalkan pelayanan';$('calendar-confirm').showModal();$('calendar-dismiss').focus();
}
$('calendar-show').onclick=leaveFor(showCalendar);const showDrafts=async()=>{clearDashboard();clearCalendar();$('calendar-workspace').hidden=true;await openOrganization();};$('draft-show').onclick=leaveFor(showDrafts);
$('calendar-filters').onsubmit=e=>{e.preventDefault();void action(async()=>{await calendarList();if(!calendarWide.matches){$('calendar-filter-details').open=false;filterSummary.focus();}});};$('calendar-org').onchange=()=>{calendarPrograms();void action(calendarList);};$('calendar-view').onchange=renderCalendar;
for(const [button,days] of [['calendar-prev',-7],['calendar-next',7]])$(button).onclick=()=>void action(async()=>{if(!$('calendar-from').value||!$('calendar-to').value)currentWeek();$('calendar-from').value=shiftDate($('calendar-from').value,days);$('calendar-to').value=shiftDate($('calendar-to').value,days);await calendarList();});$('calendar-today').onclick=()=>void action(async()=>{currentWeek();await calendarList();});
const filterDetails=$('calendar-filter-details'),filterSummary=filterDetails.querySelector('summary');
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&filterSheet()){filterDetails.open=false;filterSummary.focus();}});
$('calendar-filters').addEventListener('reset',()=>queueMicrotask(()=>{currentWeek();calendarPrograms();renderChips();}));
document.addEventListener('click',e=>{
  const close=e.target.closest('[data-filter-close]');if(close){filterDetails.open=false;filterSummary.focus();}
});
// Formulir memakai novalidate: pesan galat Indonesia inline, bukan gelembung bawaan browser. Aturan wajib dan payload tidak berubah.
const fieldLabel=field=>document.querySelector('label[for="'+field.id+'"]')?.textContent.trim()||'Isian ini';
function fieldMessage(field){const v=field.validity,l=fieldLabel(field);return v.valueMissing||v.customError&&!field.value.trim()?l+' wajib diisi.':v.tooShort||v.customError?l+' terlalu pendek; minimal '+field.minLength+' karakter.':v.tooLong?l+' terlalu panjang; maksimal '+field.maxLength+' karakter.':l+': periksa format dan batas yang diminta.';}
function markInvalid(field){
  field.setAttribute('aria-invalid','true');let error=$(field.id+'-error');
  if(!error){error=document.createElement('p');error.id=field.id+'-error';error.className='ui-field__error';field.after(error);field.setAttribute('aria-describedby',[field.getAttribute('aria-describedby'),error.id].filter(Boolean).join(' '));}
  error.textContent=fieldMessage(field);
}
$('event-form').addEventListener('invalid',e=>{e.preventDefault();markInvalid(e.target);},true);
function validateEventForm(){
  const bad=[...$('event-form').elements].filter(f=>f.willValidate&&!f.validity.valid);if(!bad.length)return true;
  bad.forEach(markInvalid);note(bad.length===1?'Satu isian perlu dilengkapi: '+fieldLabel(bad[0])+'.':bad.length+' isian perlu dilengkapi: '+bad.map(fieldLabel).join(', ')+'.');bad[0].focus();return false;
}
function clearFieldError(field){field.removeAttribute('aria-invalid');$(field.id+'-error')?.remove();const described=(field.getAttribute('aria-describedby')??'').split(' ').filter(id=>id!==field.id+'-error').join(' ');if(described)field.setAttribute('aria-describedby',described);else field.removeAttribute('aria-describedby');}
$('event-form').addEventListener('input',e=>{if(e.target.validity.valid)clearFieldError(e.target);});
$('event-form').addEventListener('reset',()=>{$('event-form').querySelectorAll('[aria-invalid="true"]').forEach(clearFieldError);});
$('calendar-chips').onclick=e=>{const b=e.target.closest('[data-chip-field]');if(b){filterDetails.open=true;$(b.dataset.chipField).focus();}};
let endWatch;filterDetails.addEventListener('toggle',()=>{endWatch?.();endWatch=filterSheet()?closeOnBack(()=>{filterDetails.open=false;filterSummary.focus();}):undefined;for(const chip of $('calendar-chips').children)chip.setAttribute('aria-expanded',String(filterDetails.open));if(filterDetails.open&&!calendarWide.matches&&!$('calendar-filters').contains(document.activeElement))$($('calendar-org-wrap').hidden?'calendar-program':'calendar-org').focus();});
filterDetails.addEventListener('click',e=>{if(e.target===filterDetails&&!calendarWide.matches){filterDetails.open=false;filterSummary.focus();}});
// Sheet <900 px bersifat modal: Escape menutup, Tab/Shift+Tab berputar di dalam form agar fokus tidak keluar ke latar.
document.addEventListener('keydown',e=>{
  if(!filterDetails.open||calendarWide.matches)return;
  if(e.key==='Escape'){e.preventDefault();filterDetails.open=false;filterSummary.focus();return;}
  if(e.key!=='Tab')return;
  const items=[...$('calendar-filters').querySelectorAll('select,input,button')].filter(n=>!n.disabled),first=items[0],last=items.at(-1);
  if(!$('calendar-filters').contains(document.activeElement)||(e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last)){e.preventDefault();(e.shiftKey?last:first).focus();}
});
$('calendar-week').onclick=e=>{const b=e.target.closest('[data-week-date]'),day=b&&$('calendar-list').querySelector('[data-day="'+b.dataset.weekDate+'"] h3');if(day){day.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});day.focus({preventScroll:true});}};
$('calendar-list').onclick=e=>{if(e.target.closest('[data-calendar-reset]')){e.preventDefault();$('calendar-filters').reset();queueMicrotask(()=>void action(calendarList));return;}if(e.target.closest('#calendar-retry')){void action(calendarList);return;}const b=e.target.closest('[data-calendar-event]');if(b)void action(async()=>{backStep();await calendarDetail(b.dataset.calendarOrg,b.dataset.calendarEvent,b);});};
$('calendar-dismiss').onclick=()=>{if(!busy&&!calendarPending?.sent){calendarPending=undefined;$('calendar-confirm').close();$('calendar-detail').focus();}};
$('calendar-confirm').addEventListener('cancel',e=>{if(busy||calendarPending?.sent)e.preventDefault();else calendarPending=undefined;});
$('calendar-confirm-form').onsubmit=e=>{e.preventDefault();void action(async()=>{
  const p=calendarPending;if(!p)return;if(!p.value)p.value={requestId:crypto.randomUUID(),expectedRevision:p.row.revision,reason:$('calendar-reason').value,confirmed:true};p.sent=true;$('calendar-reason').readOnly=true;
  try{await request(calendarPath(p.row.organizationId,p.row.id)+'/'+p.operation,p.value);}catch(error){if(calendarPending){if(error.status&&error.status<500){p.sent=false;p.value=undefined;$('calendar-reason').readOnly=false;$('calendar-dismiss').disabled=false;}$('calendar-operation-feedback').textContent=error.status&&error.status<500?error.message:'Hasil belum dapat dipastikan. Tekan '+$('calendar-apply').textContent+' lagi; tindakan tidak dijalankan dua kali.';}throw error;}
  calendarPending=undefined;$('calendar-confirm').close();await calendarList();await calendarDetail(p.row.organizationId,p.row.id);note(p.operation==='publish'?'Pelayanan terbit di kalender MSA.':'Pelayanan dibatalkan. Riwayat tetap tersimpan.');
});};
$('event-login').onsubmit=e=>{e.preventDefault();void action(async()=>{const password=$('event-password').value;$('event-password').value='';const r=await request('/api/a1/login',{username:$('event-username').value,password});token=r.token;await load();});};
$('event-org').onchange=async()=>{if(await mayDiscard())void action(openOrganization);else $('event-org').value=formOrg;};$('event-refresh').onclick=leaveFor(load);$('event-logout').onclick=()=>void action(async()=>{
  // The portal signs in on Beranda. A failed logout keeps the page and the input, because the session is still valid.
  if(isMsaPortal()){
    try{await request('/api/a1/logout',{});}catch(e){if(e.status!==401)throw Error('Keluar belum berhasil. Coba lagi.');}
    window.dispatchEvent(new Event('msa-session-ended'));location.replace('/');return;
  }
  try{await request('/api/a1/logout',{});}finally{clear();note('Anda sudah keluar.');}});
$('draft-partner').onchange=()=>void fillContacts($('draft-partner').value,null);
$('draft-story-add').onchange=()=>{const id=$('draft-story-add').value;if(id&&!ext.ids.includes(id)&&ext.ids.length<20){ext.ids.push(id);renderStories();}$('draft-story-add').focus();};
$('draft-stories').onclick=e=>{const b=e.target.closest('[data-story-remove]');if(b){ext.ids=ext.ids.filter(id=>id!==b.dataset.storyRemove);edited=true;renderStories();$('draft-story-add').focus();}};
$('event-new').onclick=()=>{if(!busy){backStep();form();note('');}};for(const type of ['input','change'])$('event-form').addEventListener(type,()=>{edited=true;});
// Logout and an expired session must not be held up by the warning.
window.addEventListener('msa-session-ended',()=>{edited=false;});
window.addEventListener('beforeunload',e=>{if(edited&&!$('event-form').hidden)e.preventDefault();});
$('event-cancel').onclick=async()=>{if(!busy){
  if(!await mayDiscard())return;
  const back=formBack;closeForm();if(back)return void action(back);
  $('event-new').focus();
  if(!$('event-list').hasChildNodes())void action(list);
}};
$('event-filters').onsubmit=e=>{e.preventDefault();void action(async()=>{listShown=LIST_STEP;await list();if(!calendarWide.matches){$('event-filter-details').open=false;$('event-filter-details').querySelector('summary').focus();}});};$('event-list').onclick=e=>{if(e.target.closest('[data-list-more]')){const shown=listShown;listShown+=LIST_STEP;renderList();msaFocusAdded($('event-list'),'.event-card',shown,'[data-list-more]');return;}if(e.target.closest('[data-list-retry]')){void action(list);return;}const button=e.target.closest('[data-event]');if(button)void action(async()=>{backStep();await detail(button.dataset.event);});};
$('event-reload').onclick=()=>{if(editing)void action(async()=>{const back=formBack;await detail(editing.id,'reload');formBack=back;});};
$('event-form').onsubmit=e=>{e.preventDefault();if(!validateEventForm())return;void action(async()=>{
  if(schedulingAvailable&&!editing){await previewSeries();return;}
  const value={name:$('draft-name').value,startDate:$('draft-date').value,startTime:$('draft-time').value,timezone:$('draft-timezone').value,venue:$('draft-venue').value,picMembershipId:$('draft-pic').value,programId:$('draft-program').value||null,expectedRevision:editing?.revision??0,reason:editing?.status==='published'?'Perubahan rincian pelayanan terbit oleh pengguna berwenang':editing?'Penyuntingan draf pelayanan oleh pengguna berwenang':'Pembuatan draf pelayanan oleh pengguna berwenang',confirmed:true,...extPayload(),...contentPayload(),...(groupsBox()?{groupIds:[...groupsBox().querySelectorAll('input:checked')].map(i=>i.value)}:{})},key=JSON.stringify([$('event-org').value,editing?.id,value]);
  // A new draft keeps its ID after a lost answer, also when a field changes: the server then refuses instead of storing a second draft.
  if(pending?.key!==key)pending={key,id:editing?.id??pending?.id??'event-'+crypto.randomUUID(),value:{...value,requestId:crypto.randomUUID()}};const p=pending,published=editing?.status==='published';
  await request(base()+'/events/'+p.id,p.value).catch(e=>{if(!editing&&e.status===409&&/^Draf sudah berubah/.test(e.message))e.message='Kiriman pertama tadi sudah tersimpan sebagai draf. Isian yang Anda ubah sesudahnya belum. Tekan Batal, muat ulang halaman, lalu sunting draf itu.';throw e;});
  closeForm();await list();await detail(p.id);note(published?'Perubahan pelayanan terbit tersimpan.':'Draf pelayanan tersimpan. Anda dapat menyuntingnya kembali.');
});};

function clearRecurrence(){seriesPending=undefined;$('recurrence-confirm').close();$('recurrence-dates').replaceChildren();$('recurrence-copy').textContent='';$('recurrence-feedback').textContent='';}
$('recurrence-frequency').onchange=()=>{const weekly=$('recurrence-frequency').value==='weekly';$('recurrence-weekly').hidden=!weekly;$('recurrence-weekday').required=weekly;$('recurrence-end').required=weekly;};
const schedulingPath=()=>'/api/stage9b2/organizations/'+$('event-org').value;
async function previewSeries(){
  note('');
  const weekly=$('recurrence-frequency').value==='weekly',schedule={name:$('draft-name').value,startDate:$('draft-date').value,startTime:$('draft-time').value,timezone:$('draft-timezone').value,venue:$('draft-venue').value,picMembershipId:$('draft-pic').value,programId:$('draft-program').value||null,...contentPayload(),frequency:weekly?'weekly':'once',weekday:weekly?Number($('recurrence-weekday').value):new Date($('draft-date').value+'T00:00:00Z').getUTCDay(),endDate:weekly?$('recurrence-end').value:$('draft-date').value};
  const r=await request(schedulingPath()+'/preview',schedule).catch(e=>{if(e.status===403)e.message='Akun Anda belum boleh membuat pelayanan di sini. Isian tetap ada. Hubungi Admin organisasi Anda.';throw e;});seriesPending={path:schedulingPath()+'/series/series-'+crypto.randomUUID(),value:{requestId:crypto.randomUUID(),expectedRevision:0,reason:'Pembuatan seri draf setelah pratinjau dan konfirmasi pengguna',confirmed:true,schedule,previewToken:r.previewToken}};
  $('recurrence-copy').textContent=schedule.name+' · '+org().name+' · '+schedule.startTime+' '+zoneName(r.timezone)+' · '+schedule.venue;
  $('recurrence-dates').innerHTML=r.dates.map(date=>'<li>'+esc(new Date(date+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</li>').join('');$('recurrence-title').textContent='Tinjau '+r.dates.length+' tanggal pelayanan';$('recurrence-feedback').textContent='';$('recurrence-back').disabled=false;$('recurrence-confirm').showModal();focusAfter='recurrence-back';
}
$('recurrence-back').onclick=()=>{if(!busy&&!seriesPending?.sent){clearRecurrence();$('event-save').focus();}};
$('recurrence-confirm').addEventListener('cancel',e=>{if(busy||seriesPending?.sent)e.preventDefault();else{clearRecurrence();$('event-save').focus();}});
$('recurrence-apply').onclick=()=>void action(async()=>{
  const p=seriesPending;if(!p)return;p.sent=true;
  try{const r=await request(p.path,p.value);clearRecurrence();closeForm();await list();await detail(r.events[0].id);note(r.events.length+' draf pelayanan tersimpan. Setiap tanggal dapat dikelola sendiri.');}
  catch(e){if(seriesPending){if(e.status&&e.status<500)p.sent=false;$('recurrence-feedback').textContent=e.status&&e.status<500?e.message:'Hasil belum dapat dipastikan. Tekan Konfirmasi & buat draf lagi; draf tidak dibuat dua kali.';}throw e;}
});
function dashboardCards(rows){return rows.map(e=>serviceCardHtml(e,{className:'calendar-card',action:`<button class="ui-btn ui-btn--tertiary" data-dashboard-org="${esc(e.organizationId)}" data-dashboard-event="${esc(e.id)}">Lihat detail<span class="sr-only"> ${esc(e.name)}</span></button>`})).join('');}
async function showDashboard(early){
  setView('dashboard-show');
  document.body.classList.add('dashboard-active');closeForm();clearCalendar();$('calendar-workspace').hidden=true;$('event-organization').hidden=true;$('dashboard-workspace').hidden=false;$('dashboard-content').replaceChildren();$('dashboard-new').hidden=true;$('dashboard-result').textContent='Memuat pelayanan sesuai izin Anda…';
  try{const r=await early??await request('/api/stage9b2/dashboard');{const canCreate=r.organizations.some(o=>o.canCreate);$('dashboard-new').hidden=!canCreate;setMsaCreate(canCreate);}$('dashboard-result').textContent='Jadwal mendatang · 90 hari. Tampil sesuai izin Anda.';
    $('dashboard-content').innerHTML=[['Mendatang',r.upcoming,'Belum ada pelayanan terbit mendatang.'],['Tanggung jawab Anda',r.assigned,'Belum ada pelayanan mendatang yang menugaskan Anda sebagai penanggung jawab.'],['Draf perlu ditinjau',r.drafts,'Tidak ada draf yang memerlukan tindakan sesuai izin Anda.']].map(([title,rows,empty])=>`<section><h3 class="ui-h-title">${title}</h3>${rows.length?dashboardCards(rows.slice(0,3))+(rows.length>3?'<details><summary>Lihat '+(rows.length-3)+' pelayanan lainnya</summary>'+dashboardCards(rows.slice(3,3+LIST_STEP))+(rows.length>3+LIST_STEP?'<p class="msa-empty">'+LIST_STEP+' pertama ditampilkan. Selengkapnya ada di '+$('draft-show').textContent.trim()+'.</p>':'')+'</details>':''):'<p class="msa-empty">'+empty+'</p>'}</section>`).join('');note('');
  }catch(e){$('dashboard-result').textContent='Beranda belum dapat dimuat. Periksa koneksi atau izin, lalu muat ulang. Kalender tetap tersedia untuk mempersempit hasil.';throw e;}
}
// Back from a service returns to its card, also inside "pelayanan lainnya"; one service can stand in two parts.
const toDashboard=async eventId=>{
  await showDashboard();
  const card=[...($('dashboard-content').children[dashboardPart]??$('dashboard-content')).querySelectorAll('[data-dashboard-event]')].find(b=>b.dataset.dashboardEvent===eventId);
  if(card?.closest('details'))card.closest('details').open=true;
  focusAfter=card??'dashboard-title';
};
// This button hides itself with the dashboard open; the title takes focus, and a reload stays on the dashboard.
$('dashboard-show').onclick=leaveFor(async()=>{if(location.hash==='#kalender')history.replaceState(null,'',location.pathname+location.search);await toDashboard();});$('dashboard-retry').onclick=()=>void action(()=>showDashboard());
$('dashboard-new').onclick=()=>void action(async()=>{const first=creatable();if(!first)return;backStep();clearDashboard();clearCalendar();$('calendar-workspace').hidden=true;$('event-org').value=first.id;await openOrganization({creating:true});formBack=toDashboard;note('Pastikan organisasi penyelenggara sesuai sebelum menyimpan.');});
$('dashboard-content').onclick=e=>{const b=e.target.closest('[data-dashboard-event]');if(b)void action(async()=>{const part=[...$('dashboard-content').children].indexOf(b.closest('section'));backStep();clearDashboard();$('calendar-workspace').hidden=false;fromDashboard=true;fromList=false;dashboardPart=part;await calendarDetail(b.dataset.dashboardOrg,b.dataset.dashboardEvent);});};

// Back presses the page's own back or cancel button, unsaved-input question included.
const backControl=()=>['event-cancel','event-back','calendar-back'].map($).find(b=>b?.getClientRects().length);
function closeOpened(){
  const control=backControl();if(control){const asks=control.id==='event-cancel'&&edited;control.click();return asks;}
  // A service opened on Beranda that failed to load leaves an empty page.
  if(!fromDashboard||[...document.querySelectorAll('#dashboard-workspace,#event-organization')].some(n=>!n.hidden))return null;
  void action(toDashboard);return false;
}
const backStep=historyStep(()=>{
  // A form that is being saved stays; a service that is still loading closes as soon as it is there.
  if(busy){if(!$('event-form').hidden)return true;closePending=true;return false;}
  return closeOpened();
});
// The opened service belongs to its history step: Back from Susunan acara, Field or Undangan, or a reload, opens it again.
function keepOpen(){
  const row=$('calendar-detail').getClientRects().length?calendarCurrent?.event:undefined,listed=$('event-detail').hidden?'':$('event-rundown')?.dataset.id;
  const service=row?{organization:row.organizationId,event:row.id,home:fromDashboard,drafts:fromList}:listed?{organization:$('event-org').value,event:listed,list:true}:undefined;
  // A link to one service says nothing any more once that service is closed.
  const url=!service&&$('event-form').hidden&&location.hash.startsWith('#organization=')?location.pathname+location.search:'';
  if(url||JSON.stringify(service)!==JSON.stringify(history.state?.service))history.replaceState({...history.state,service},'',url);
  backStep.sync();
}

async function portalDestination(){
  destinationPending=false;
  if(!token)return false;
  // Never navigate away from an edit or unresolved mutation through a hash. An untouched form just closes.
  if(!$('event-form').hidden&&edited||calendarPending||seriesPending){note('Selesaikan atau batalkan perubahan sebelum berpindah tampilan.');return;}
  if(!$('event-form').hidden)closeForm();
  const open=history.state?.service;
  if(open?.list&&organizations.some(o=>o.id===open.organization)){clearDashboard();$('event-org').value=open.organization;await showDrafts();await detail(open.event);return true;}
  if(open&&!open.list&&calendarAvailable){clearDashboard();$('event-organization').hidden=true;$('calendar-workspace').hidden=false;fromDashboard=open.home===true;fromList=open.drafts===true;await calendarDetail(open.organization,open.event);return true;}
  if(location.hash==='#kalender'&&calendarAvailable){await showCalendar();return true;}
  const target=new URLSearchParams(location.hash.slice(1));
  if(target.has('event')&&target.has('organization')&&calendarAvailable){
    clearDashboard();$('calendar-workspace').hidden=false;fromDashboard=fromList=false;await calendarDetail(target.get('organization'),target.get('event'));
    return true;
  }
  if(location.hash==='#baru'&&schedulingAvailable){
    const allowed=creatable();
    if(!allowed){await showDashboard();note('Anda belum memiliki izin membuat pelayanan.');return true;}
    clearDashboard();clearCalendar();$('calendar-workspace').hidden=true;$('event-org').value=allowed.id;
    await openOrganization({creating:true});
    return true;
  }
  return false;
}
async function goDestination(){
  if(!token||await portalDestination()!==false)return;
  await ({'calendar-show':showCalendar,'draft-show':showDrafts}[plainView||(schedulingAvailable?'':calendarAvailable?'calendar-show':'draft-show')]??toDashboard)();
}
async function followDestination(e){
  // The link of this address was pressed again: go to the view itself, not to the service opened from it.
  if(!e)history.replaceState({...history.state,service:undefined},'');
  if(busy){destinationPending=true;return;}
  if(e&&!$('event-form').hidden&&!seriesPending?.sent&&!await mayLeave(e,()=>edited,()=>{edited=false;if(seriesPending)clearRecurrence();}))return;
  void action(goDestination);
}
window.addEventListener('hashchange',followDestination);
// Tapping the same hash after cancelling a form does not fire hashchange.
document.addEventListener('click',e=>{
  const link=e.target.closest?.('#msa-navigation a');
  if(!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&link?.href===location.href&&['#baru','#kalender'].includes(location.hash)){
    e.preventDefault();void followDestination();
  }
});
void resumeMsaSession(async(_profile,marker)=>{
  token=marker;
  if(!reopened())history.replaceState({...history.state,service:undefined},'');
  try{await action(()=>load(true));}finally{$('event-pending').hidden=true;}
  // The first load failed but the session is valid. "Periksa ulang izin" sits in the closed account menu, so offer a visible button.
  if(token&&$('event-workspace').hidden){
    $('event-login').hidden=true;$('feedback').insertAdjacentHTML('afterend','<button type="button" id="event-load-retry" class="ui-btn ui-btn--secondary">Coba lagi</button>');
    $('event-load-retry').onclick=()=>void action(async()=>{try{await load(true);}finally{if(!token||!$('event-workspace').hidden)$('event-load-retry').remove();}});
  }
});

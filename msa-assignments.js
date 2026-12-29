import {msaActiveOrganization,msaConflictText,msaFetch,msaStaleText,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Halaman Penugasan (2C): PIC, tim, divisi, tag. Semua keputusan izin, batas akhir, dampak dan label status datang dari server;
// menyembunyikan tombol bukan kontrol akses, server tetap menolak (403) dan pesannya ditampilkan apa adanya.
const $=id=>document.getElementById(id),enc=encodeURIComponent;
const root=$('asg-root'),dlg=$('asg-dialog'),toastEl=$('asg-toast');
const TABS=[['pelayanan','Pelayanan'],['program','Program'],['mentor','Mentor'],['divisi','Divisi'],['tag','Tag']];
const COLORS=[['blue','Biru'],['yellow','Kuning'],['black','Hitam'],['red','Merah'],['outline','Garis']];
const LEVELS={supervisor:'Supervisor dan pengelola',manager:'Pengelola',superadmin:'Superadmin saja'};
const BADGE={'Aktif':['published','circle-check'],'Berakhir':['cancelled','history'],'Dicabut':['revoked','ban'],'Perlu ditugaskan ulang':['draft','circle-alert']};
const STALE='Perlu ditugaskan ulang',DOWN='Server tidak menjawab. Coba lagi.';
let me='',orgId='',tab='pelayanan',catalog={programs:[],events:[]},seq=0,seqSearch=0,opener,toastTimer;
const st={eventId:'',list:[],divs:[],teamSize:0,programs:[],programFilter:'',tagData:undefined,account:undefined};

const fmtDate=ms=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(ms);
const isoDay=ms=>new Date(ms+7*3600000).toISOString().slice(0,10);
const endOfDay=day=>Date.parse(day+'T23:59:59.999+07:00');
const badge=label=>{const [c,i]=BADGE[label]??['cancelled','info'];return '<span class="ui-badge ui-badge--'+c+'">'+uiIcon(i)+uiEsc(label)+'</span>';};
const initial=v=>uiEsc(String(v||'?').charAt(0).toUpperCase());
const programName=id=>catalog.programs.find(p=>p.id===id)?.name??'';

async function call(path,{method='GET',body}={}){
  try{
    const r=await msaFetch('/api/stage9a/organizations/'+enc(orgId)+path,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
    let data=null;try{data=await r.json();}catch{/* Badan bukan JSON. */}
    return {ok:r.ok,status:r.status,data};
  }catch{return {ok:false,status:0,data:null};}
}
// Both IDs stay the same while a dialog is open, so sending again after a lost answer cannot record twice.
let requestId='',newId='';
const renewIds=()=>{requestId=crypto.randomUUID();newId=crypto.randomUUID();};
const mutation=(reason,expectedRevision,extra)=>({requestId,expectedRevision,reason:reason.trim(),confirmed:true,...extra});
const errText=res=>res.status===409&&res.data?.error?msaConflictText(res.data.error):res.data?.error??DOWN;

function stateBox(host,{title,text,icon='info',alert=false,retry,home=false}){
  host.removeAttribute('aria-busy');
  host.innerHTML='<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(icon)+'</span><h3 class="ui-state__title">'+uiEsc(title)+'</h3><p class="ui-state__text">'+uiEsc(text)+'</p>'
    +(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+(home?'<a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a>':'')+'</div>';
}
const deniedBox=host=>stateBox(host,{title:'Bagian ini tidak dapat Anda buka',text:'Akun Anda tidak punya akses ke bagian ini. Tidak ada data yang ditampilkan.',icon:'ban',alert:true,home:true});
function failView(host,res){
  if([401,403].includes(res.status))return deniedBox(host);
  stateBox(host,{title:'Data belum dapat dimuat',text:errText(res),icon:'circle-alert',alert:true,retry:true});
}
const loading=host=>{host.setAttribute('aria-busy','true');host.innerHTML='<span class="ui-skeleton" role="status" aria-label="Memuat"></span><span class="ui-skeleton"></span>';};
function toast(text){
  toastEl.textContent=text;toastEl.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toastEl.hidden=true;},5000);
}

/* ---------- Kerangka dan tab ---------- */
function shell(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<header class="asg-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div><h1>Penugasan</h1><p class="ui-caption">Atur siapa bertugas di pelayanan dan program.</p></div></header>'
    +'<nav class="ui-tabs asg-tabs" role="tablist" aria-label="Bagian penugasan">'+TABS.map(([k,l])=>'<button type="button" class="ui-tab" role="tab" id="asg-tab-'+k+'" data-tab="'+k+'" aria-selected="false" aria-controls="asg-panel">'+l+'</button>').join('')+'</nav>'
    +'<section id="asg-panel" role="tabpanel" tabindex="-1" aria-labelledby="asg-tab-pelayanan"></section>';
  root.addEventListener('click',onClick);
  window.addEventListener('hashchange',()=>{void setTab(location.hash.slice(1));});
}
async function setTab(name){
  tab=TABS.some(([k])=>k===name)?name:'pelayanan';
  const mine=++seq,host=$('asg-panel');
  root.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.setAttribute('aria-selected',String(on));if(on)host.setAttribute('aria-labelledby',b.id);});
  await loaders[tab](host,mine);
}
const stale=mine=>mine!==seq;

/* ---------- Baris orang ---------- */
function rowHtml(a,{menu=true}={}){
  const current=a.statusLabel==='Aktif'||a.statusLabel===STALE,movable=a.statusLabel==='Aktif'&&['event-team','event-division'].includes(a.type);
  return '<li class="asg-row"><span class="asg-avatar" aria-hidden="true">'+initial(a.displayName)+'</span><div class="asg-row__body"><strong>'+uiEsc(a.displayName)+'</strong><span>'+(current?'Sampai ':'Berakhir ')+uiEsc(fmtDate(a.validUntil))+'</span></div>'+badge(a.statusLabel)
    +(menu&&current?'<button type="button" class="asg-more" data-more="'+uiEsc(a.id)+'" aria-expanded="false" aria-controls="asg-m-'+uiEsc(a.id)+'" aria-label="Menu untuk '+uiEsc(a.displayName)+'"><span aria-hidden="true">⋯</span></button><div class="asg-menu" id="asg-m-'+uiEsc(a.id)+'" hidden>'
      +(movable?'<button type="button" class="ui-btn ui-btn--secondary" data-move="'+uiEsc(a.id)+'">Pindahkan ke divisi lain</button>':'')
      +'<button type="button" class="ui-btn ui-btn--tertiary" data-end="'+uiEsc(a.id)+'">Akhiri penugasan</button></div>':'')+'</li>';
}
const listHtml=(rows,empty)=>rows.length?'<ul class="asg-list">'+rows.map(a=>rowHtml(a)).join('')+'</ul>':'<p class="asg-empty">'+uiEsc(empty)+'</p>';
const alertHtml=(n,act)=>n?'<div class="asg-alert" role="status">'+uiIcon('circle-alert')+'<p><strong>'+n+' penugasan perlu ditugaskan ulang</strong><span>Akun atau masa penugasannya tidak lagi memenuhi syarat dari server.</span></p><button type="button" class="ui-btn ui-btn--primary" data-act="'+act+'">Tugaskan ulang</button></div>':'';

/* ---------- Tab Pelayanan (M3A) ---------- */
// Katalog pelayanan/program wajib untuk tab Pelayanan, Program dan filter Divisi; tab Mentor dan Tag memuat sendiri.
function gate(host){
  if(catalog.denied){deniedBox(host);return true;}
  if(catalog.failed){stateBox(host,{title:'Data belum dapat dimuat',text:catalog.failed,icon:'circle-alert',alert:true,retry:true});return true;}
  return false;
}
async function tabPelayanan(host,mine){
  if(gate(host))return;
  if(!catalog.events.length)return stateBox(host,{title:'Belum ada pelayanan',text:'Buat pelayanan lebih dulu, lalu atur timnya di sini.',icon:'calendar-days'});
  if(!catalog.events.some(e=>e.id===st.eventId))st.eventId=catalog.events[0].id;
  host.removeAttribute('aria-busy');
  host.innerHTML='<div class="ui-field asg-pick"><label class="ui-field__label" for="asg-event-select">Pelayanan</label><select id="asg-event-select" class="ui-select">'+catalog.events.map(e=>'<option value="'+uiEsc(e.id)+'"'+(e.id===st.eventId?' selected':'')+'>'+uiEsc(e.name)+(e.startAt?' · '+uiEsc(fmtDate(e.startAt)):'')+'</option>').join('')+'</select></div><div id="asg-event" aria-live="polite"></div>';
  $('asg-event-select').addEventListener('change',e=>{st.eventId=e.target.value;void loadEvent();});
  await loadEvent(mine);
}
async function loadEvent(mine=seq){
  const ev=catalog.events.find(e=>e.id===st.eventId),box=$('asg-event');if(!ev||!box)return;loading(box);
  const [list,divs]=await Promise.all([call('/assignments?resourceType=event&resourceId='+enc(ev.id)),call('/divisions'+(ev.programId?'?programId='+enc(ev.programId):''))]);
  if(stale(mine)||st.eventId!==ev.id)return;
  if(!list.ok)return failView(box,list);
  // Without the divisions, members would seem to have none and could be moved out of theirs by accident.
  if(!divs.ok&&(!divs.status||divs.status===429||divs.status>=500))return failView(box,divs);
  st.list=list.data.assignments??[];st.teamSize=list.data.teamSize??0;st.divs=divs.ok?(divs.data.divisions??[]).filter(d=>d.status==='active'):[];
  renderEvent();
}
function renderEvent(){
  const box=$('asg-event');if(!box)return;box.removeAttribute('aria-busy');
  const ev=catalog.events.find(e=>e.id===st.eventId),live=a=>a.statusLabel==='Aktif'||a.statusLabel===STALE;
  const current=st.list.filter(live),past=st.list.filter(a=>!live(a)),nStale=current.filter(a=>a.statusLabel===STALE).length;
  const pics=current.filter(a=>a.type==='event-pic'),team=current.filter(a=>a.type!=='event-pic');
  const groups=[...st.divs.map(d=>[d.label,team.filter(a=>a.type==='event-division'&&a.divisionId===d.id)]),['Tanpa divisi',team.filter(a=>a.type==='event-team')]];
  const known=new Set(st.divs.map(d=>d.id)),other=team.filter(a=>a.type==='event-division'&&!known.has(a.divisionId));
  if(other.length)groups.push(['Divisi lain',other]);
  const addCls=nStale?'ui-btn--secondary':'ui-btn--primary';
  box.innerHTML=alertHtml(nStale,'reassign')
    +'<div class="asg-card asg-summary"><div><h2>'+uiEsc(ev.name)+'</h2><p class="ui-caption">'+(ev.programId&&programName(ev.programId)?uiEsc(programName(ev.programId))+' · ':'')+'<strong>'+Number(st.teamSize)+'</strong> orang di tim</p></div><button type="button" class="ui-btn '+addCls+'" data-act="add-team">'+uiIcon('plus')+'Tambah ke tim</button></div>'
    +'<section class="asg-card" aria-labelledby="asg-h-pic"><div class="asg-card__head"><h3 id="asg-h-pic">PIC pelayanan</h3><button type="button" class="ui-btn ui-btn--secondary" data-act="add-pic">Tugaskan PIC</button></div>'+listHtml(pics,'Belum ada PIC pelayanan.')+'</section>'
    +'<section class="asg-card" aria-labelledby="asg-h-team"><h3 id="asg-h-team">Divisi dan tim</h3>'+groups.map(([label,rows])=>'<details class="asg-div" open><summary><span>'+uiEsc(label)+'</span><span class="asg-count">'+rows.length+' orang</span>'+uiIcon('chevron-down')+'</summary>'+listHtml(rows,'Belum ada orang di sini.')+'</details>').join('')+'</section>'
    +(past.length?'<details class="asg-card asg-past"><summary>Riwayat penugasan ('+past.length+')'+uiIcon('chevron-down')+'</summary><ul class="asg-list">'+past.map(a=>rowHtml(a,{menu:false})).join('')+'</ul></details>':'');
}

/* ---------- Tab Program (M3D) ---------- */
async function tabProgram(host,mine){
  if(gate(host))return;
  if(!catalog.programs.length)return stateBox(host,{title:'Belum ada program',text:'Program yang dapat Anda kelola akan tampil di sini.',icon:'school'});
  loading(host);
  const results=await Promise.all(catalog.programs.map(p=>call('/assignments?resourceType=program&resourceId='+enc(p.id))));
  if(stale(mine))return;
  const bad=results.find(r=>!r.ok);if(bad)return failView(host,bad);
  st.programs=catalog.programs.map((p,i)=>({...p,list:results[i].data.assignments??[]}));
  const all=st.programs.flatMap(p=>p.list),nStale=all.filter(a=>a.statusLabel===STALE).length;
  host.removeAttribute('aria-busy');
  host.innerHTML=alertHtml(nStale,'reassign-program')
    +'<div class="asg-card asg-summary"><div><h2>PIC program</h2><p class="ui-caption">Masa PIC program ditetapkan server. Bila belum ditetapkan, server menolak penugasan dan alasannya ditampilkan.</p></div><button type="button" class="ui-btn '+(nStale?'ui-btn--secondary':'ui-btn--primary')+'" data-act="add-program-pic">Tugaskan PIC Program</button></div>'
    +st.programs.map(p=>{
      const cur=p.list.filter(a=>a.statusLabel==='Aktif'||a.statusLabel===STALE),prev=p.list.filter(a=>!cur.includes(a)).sort((a,b)=>b.validUntil-a.validUntil)[0];
      return '<article class="asg-card" aria-labelledby="asg-p-'+uiEsc(p.id)+'"><div class="asg-card__head"><h3 id="asg-p-'+uiEsc(p.id)+'">'+uiEsc(p.name)+'</h3></div>'+listHtml(cur,'Belum ada PIC program.')
        +(prev?'<p class="ui-caption asg-prev">Sebelumnya: '+uiEsc(prev.displayName)+' · berakhir '+uiEsc(fmtDate(prev.validUntil))+'</p>':'')
        +'<div class="asg-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="swap-pic" data-program="'+uiEsc(p.id)+'">'+(cur.length?'Ganti PIC':'Tugaskan PIC')+'</button></div></article>';
    }).join('');
}

/* ---------- Tab Mentor (M3C) ---------- */
// Mentor tetap per kelompok bertanggal efektif dan pengganti per sesi. Server memutuskan izin (403), tanggal dan konflik revisi (409);
// pesan galatnya ditampilkan apa adanya. Riwayat tidak pernah ditimpa: mengganti Mentor menambah baris bertanggal baru.
const fmtDay=d=>fmtDate(Date.parse(d+'T12:00:00+07:00'));
const mentorName=id=>st.mentorData?.mentors?.find(m=>m.id===id)?.name??'Mentor tidak diketahui';
async function tabMentor(host,mine){
  loading(host);const res=await call('/assignments/mentors');if(stale(mine))return;
  if(!res.ok)return failView(host,res);
  st.mentorData=res.data;const groups=res.data.groups??[],by=k=>(a,b)=>String(a[k]).localeCompare(String(b[k])),canChange=res.data.canChange===true,canLink=res.data.canLink===true,mentors=res.data.mentors??[],today=isoDay(Date.now());host.removeAttribute('aria-busy');
  // The server sends these in ID order.
  for(const g of groups){g.sessions?.sort(by('date'));g.history?.sort(by('effectiveFrom'));g.programLinks?.sort(by('effectiveFrom'));}
  const why=(gid,kind,text)=>'<p class="ui-caption asg-why" id="asg-why-'+kind+'-'+uiEsc(gid)+'">'+uiIcon('info')+uiEsc(text)+'</p>';
  host.innerHTML='<div class="asg-card asg-summary"><div><h2>Mentor tetap per kelompok</h2><p class="ui-caption">'+(canChange?'Mentor tetap berlaku mulai tanggal efektif; pengganti hanya untuk satu sesi. Riwayat lama tetap tersimpan.':'Anda dapat melihat penugasan Mentor, tetapi tidak dapat mengubahnya.')+'</p></div>'+(canChange?'':'<span class="asg-pill">'+uiIcon('eye')+'Hanya baca</span>')+'</div>'
    +(res.data.notice?'<p class="asg-note" role="note">'+uiIcon('info')+uiEsc(res.data.notice)+'</p>':'')
    +(groups.length?'<ul class="asg-list asg-cards">'+groups.map(g=>{
      const can=canChange&&g.canChange!==false,link=canLink&&g.canChange!==false,sessions=g.sessions??[],noMentor=!mentors.length,noSession=!sessions.length;
      const planned=(g.history??[]).filter(h=>h.effectiveFrom>today&&!h.disabledFrom),overrides=sessions.filter(s=>(s.override??[]).length);
      return '<li class="asg-card asg-mentor" data-group="'+uiEsc(g.id)+'"><strong>'+uiEsc(g.name)+'</strong><span>Mentor tetap: '+uiEsc(g.mentor?.name||'Belum ada Mentor')+'</span><span class="ui-caption">'+(g.mentor?.effectiveFrom?'Berlaku sejak '+uiEsc(fmtDay(g.mentor.effectiveFrom)):'Belum ada tanggal berlaku')+'</span>'
        +(canLink||g.programName?'<span>Program: '+uiEsc(g.programName||'Belum dipetakan')+'</span>':'')
        +(link?'<div class="asg-actions"><button type="button" class="ui-btn ui-btn--secondary" data-program-link="'+uiEsc(g.id)+'">Tetapkan program mulai tanggal…</button></div>':'')
        +(can?'<div class="asg-actions"><button type="button" class="ui-btn ui-btn--secondary" data-mentor-perm="'+uiEsc(g.id)+'"'+(noMentor?' disabled aria-describedby="asg-why-perm-'+uiEsc(g.id)+'"':'')+'>Ganti Mentor mulai tanggal…</button>'
          +'<button type="button" class="ui-btn ui-btn--secondary" data-mentor-temp="'+uiEsc(g.id)+'"'+(noMentor||noSession?' disabled aria-describedby="asg-why-temp-'+uiEsc(g.id)+'"':'')+'>Pengganti untuk satu sesi</button></div>'
          +(noMentor?why(g.id,'perm','Belum ada Mentor yang dapat dipilih.')+why(g.id,'temp','Belum ada Mentor yang dapat dipilih.'):noSession?why(g.id,'temp','Belum ada sesi mendatang untuk kelompok ini.'):''):'')
        +(planned.length?'<div><h4>Rencana pergantian</h4><ul class="asg-list">'+planned.map(h=>'<li class="asg-row"><div class="asg-row__body"><strong>'+uiEsc(mentorName(h.mentorId))+'</strong><span>Mulai '+uiEsc(fmtDay(h.effectiveFrom))+'</span></div>'+(can?'<button type="button" class="ui-btn ui-btn--tertiary" data-mentor-perm="'+uiEsc(g.id)+'" data-existing="'+uiEsc(h.id)+'">Ubah rencana</button>':'')+'</li>').join('')+'</ul></div>':'')
        +(overrides.length?'<div><h4>Pengganti per sesi</h4><ul class="asg-list">'+overrides.map(s=>'<li class="asg-row"><div class="asg-row__body"><strong>'+uiEsc(mentorName(s.override[0].mentorId))+'</strong><span>Sesi '+uiEsc(fmtDay(s.date))+'</span></div>'+(can?'<button type="button" class="ui-btn ui-btn--tertiary" data-mentor-temp="'+uiEsc(g.id)+'" data-session="'+uiEsc(s.id)+'">Ubah pengganti</button>':'')+'</li>').join('')+'</ul></div>':'')
        +((g.programLinks??[]).length?'<details class="asg-past"><summary>Riwayat program ('+g.programLinks.length+')'+uiIcon('chevron-down')+'</summary><ul>'+g.programLinks.map(l=>'<li>'+uiEsc(l.programId?programName(l.programId)||'Program tidak diketahui':'Tanpa program')+' · mulai '+uiEsc(fmtDay(l.effectiveFrom))+'</li>').join('')+'</ul></details>':'')
        +((g.history??[]).length?'<details class="asg-past"><summary>Riwayat ('+g.history.length+')'+uiIcon('chevron-down')+'</summary><ul>'+g.history.map(h=>'<li>'+uiEsc(mentorName(h.mentorId))+' · mulai '+uiEsc(fmtDay(h.effectiveFrom))+(h.disabledFrom?' · berhenti '+uiEsc(fmtDay(h.disabledFrom)):'')+'</li>').join('')+'</ul></details>':'')+'</li>';
    }).join('')+'</ul>':'<p class="asg-empty">Belum ada kelompok dalam kewenangan Anda.</p>');
}
// Dialog ganti Mentor. Konfirmasi eksplisit sebelum simpan; revisi diambil dari baris yang diubah (0 untuk baris baru).
function mentorDialog(g,type,existingId,sessionId){
  const perm=type==='permanent',today=isoDay(Date.now()),mentors=(st.mentorData.mentors??[]).map(m=>[m.id,m.name]);
  const sessions=g.sessions??[],sess=id=>sessions.find(s=>s.id===id);
  const old=perm?(g.history??[]).find(h=>h.id===existingId):sess(sessionId)?.override?.[0];
  const sessionOptions=sessions.map(s=>[s.id,fmtDay(s.date)+((s.override??[]).length?' · sudah ada pengganti':'')]);
  openDialog({title:perm?(old?'Ubah rencana Mentor':'Ganti Mentor tetap'):(old?'Ubah pengganti sesi':'Pengganti untuk satu sesi'),
    intro:perm?'Kelompok '+g.name+'. Mentor baru berlaku mulai tanggal efektif; riwayat sebelumnya tetap tersimpan.':'Kelompok '+g.name+'. Pengganti hanya berlaku pada satu sesi mendatang.',
    submit:'Simpan',
    fields:selectField('asg-mentor','Mentor',mentors,old?.mentorId??mentors[0]?.[0],'')
      +(perm?field('asg-eff','Berlaku mulai','<input id="asg-eff" class="ui-input" type="date" min="'+today+'" required value="'+uiEsc(old?.effectiveFrom??today)+'" aria-describedby="asg-eff-hint">','Tidak boleh sebelum hari ini (WIB).')
        :selectField('asg-sess','Sesi',sessionOptions,sessionId??sessions.find(s=>!(s.override??[]).length)?.id??sessions[0]?.id,'Hanya sesi mendatang.'))
      +reasonField()
      +'<label class="ui-check-label"><input type="checkbox" id="asg-confirm"> <span>Saya sudah memeriksa Mentor dan tanggalnya.</span></label>',
    async onSubmit(){
      const mentorId=$('asg-mentor').value;
      if(!$('asg-confirm').checked)return {error:'Centang konfirmasi sebelum menyimpan.'};
      const eff=perm&&$('asg-eff').value,sid=!perm&&$('asg-sess').value,row=perm?old:sess(sid)?.override?.[0];
      if(perm&&!eff)return {error:'Pilih tanggal efektif.'};
      const extra={mentorId,...(perm?{effectiveFrom:eff}:{}),...(row?{existingId:row.id}:{})};
      const res=await call('/assignments/mentors/'+enc(g.id)+(perm?'/permanent':'/sessions/'+enc(sid)+'/temporary'),{method:'POST',body:mutation($('asg-reason').value,row?.revision??0,extra)});
      if(!res.ok){if(res.status===409)void tabMentor($('asg-panel'),++seq);return {error:errText(res)};}
      return {done:perm?'Mentor tetap '+mentorName(mentorId)+' berlaku mulai '+fmtDay(eff)+'.':'Pengganti '+mentorName(mentorId)+' disimpan untuk sesi '+fmtDay(sess(sid).date)+'.',reload:()=>tabMentor($('asg-panel'),++seq)};
    }});
}

// Dialog program kelompok (hanya Admin organisasi). Pemetaan bertanggal efektif dan hanya menambah baris; program dan hak akses diputuskan server.
function programDialog(g){
  const today=isoDay(Date.now()),cur=g.programLinks?.at(-1)?.programId??'';
  openDialog({title:'Tetapkan program '+g.name,intro:'Pemetaan berlaku mulai tanggal efektif dan menentukan supervisor program yang dapat mengatur Mentor kelompok ini. Riwayat tetap tersimpan.',submit:'Simpan',
    fields:selectField('asg-prog','Program',[['','Belum dipetakan (akhiri pemetaan)'],...catalog.programs.map(p=>[p.id,p.name])],cur,'')
      +field('asg-eff','Berlaku mulai','<input id="asg-eff" class="ui-input" type="date" min="'+today+'" required value="'+today+'" aria-describedby="asg-eff-hint">','Tidak boleh sebelum hari ini (WIB).')
      +reasonField()+'<label class="ui-check-label"><input type="checkbox" id="asg-confirm"> <span>Saya sudah memeriksa program dan tanggalnya.</span></label>',
    async onSubmit(){
      const eff=$('asg-eff').value;
      if(!$('asg-confirm').checked)return {error:'Centang konfirmasi sebelum menyimpan.'};if(!eff)return {error:'Pilih tanggal efektif.'};
      const res=await call('/assignments/groups/'+enc(g.id)+'/program',{method:'POST',body:mutation($('asg-reason').value,g.programRevision??0,{programId:$('asg-prog').value||null,effectiveFrom:eff})});
      if(!res.ok){if(res.status===409)void tabMentor($('asg-panel'),++seq);return {error:errText(res)};}
      return {done:'Program kelompok '+g.name+' disimpan, berlaku mulai '+fmtDay(eff)+'.',reload:()=>tabMentor($('asg-panel'),++seq)};
    }});
}

/* ---------- Tab Divisi (M3E) ---------- */
async function tabDivisi(host,mine){
  loading(host);
  const q=st.programFilter?'?programId='+enc(st.programFilter):'',res=await call('/divisions'+q);if(stale(mine))return;
  if(!res.ok)return failView(host,res);
  const {divisions=[],canManage=false,notice='Dikelola staf fulltimer'}=res.data;st.divisionsData=res.data;host.removeAttribute('aria-busy');
  host.innerHTML='<div class="asg-card asg-summary"><div><h2>Divisi</h2><p class="ui-caption">Pengelompokan tim di dalam pelayanan.</p></div>'+(canManage?'<button type="button" class="ui-btn ui-btn--primary" data-act="add-division">'+uiIcon('plus')+'Tambah divisi</button>':'<span class="asg-pill">'+uiIcon('eye')+uiEsc(notice)+'</span>')+'</div>'
    +'<div class="ui-field asg-pick"><label class="ui-field__label" for="asg-div-program">Program</label><select id="asg-div-program" class="ui-select"><option value="">Semua divisi</option>'+catalog.programs.map(p=>'<option value="'+uiEsc(p.id)+'"'+(p.id===st.programFilter?' selected':'')+'>'+uiEsc(p.name)+'</option>').join('')+'</select></div>'
    +(divisions.length?'<ul class="asg-list">'+divisions.map(d=>'<li class="asg-row"><span class="asg-avatar" aria-hidden="true">'+d.order+'</span><div class="asg-row__body"><strong>'+uiEsc(d.label)+'</strong><span>'+uiEsc(d.programId?programName(d.programId)||'Program tertentu':'Semua program')+'</span></div>'+badge(d.status==='active'?'Aktif':'Berakhir').replace('Berakhir','Diarsipkan')+(canManage?'<button type="button" class="ui-btn ui-btn--secondary" data-edit-division="'+uiEsc(d.id)+'">Ubah</button>':'')+'</li>').join('')+'</ul>':'<p class="asg-empty">Belum ada divisi.</p>');
  $('asg-div-program').addEventListener('change',e=>{st.programFilter=e.target.value;void tabDivisi(host,mine=++seq);});
}

/* ---------- Tab Tag (M3F) ---------- */
async function tabTag(host,mine){
  loading(host);const res=await call('/tags');if(stale(mine))return;
  if(!res.ok)return failView(host,res);
  st.tagData=res.data;const {tags=[],canDefine=false}=res.data,assignable=tags.some(t=>t.canAssign||t.canRevoke);host.removeAttribute('aria-busy');
  host.innerHTML='<div class="asg-card asg-summary"><div><h2>Tag akun</h2><p class="ui-caption">Tag hanya penanda; tag tidak memberi izin.</p></div>'+(canDefine?'<button type="button" class="ui-btn ui-btn--primary" data-act="add-tag">'+uiIcon('plus')+'Tambah tag</button>':'')+'</div>'
    +'<section class="asg-card" aria-labelledby="asg-h-tags"><h3 id="asg-h-tags">Katalog tag</h3>'+(tags.length?'<ul class="asg-list">'+tags.map(t=>'<li class="asg-row"><span class="asg-tag asg-tag--'+uiEsc(t.color)+'">'+uiEsc(t.label)+'</span><div class="asg-row__body"><span>'+uiEsc(t.description||'Tanpa deskripsi')+'</span><span>Dipasang oleh: '+uiEsc(LEVELS[t.assignableBy]??'')+'</span></div>'+badge(t.status==='active'?'Aktif':'Berakhir').replace('Berakhir','Diarsipkan')+(canDefine?'<button type="button" class="ui-btn ui-btn--secondary" data-edit-tag="'+uiEsc(t.id)+'">Ubah</button>':'')+'</li>').join('')+'</ul>':'<p class="asg-empty">Belum ada tag.</p>')+'</section>'
    +(assignable?'<section class="asg-card" aria-labelledby="asg-h-pasang"><h3 id="asg-h-pasang">Pasang atau lepas tag</h3><form id="asg-tag-search" novalidate><div class="ui-field"><label class="ui-field__label" for="asg-tag-q">Cari akun</label><span class="ui-search">'+uiIcon('search')+'<input id="asg-tag-q" class="ui-input" type="search" autocomplete="off" minlength="2" maxlength="120" aria-describedby="asg-tag-q-hint"></span><p class="ui-field__hint" id="asg-tag-q-hint">Minimal 2 huruf dari nama atau username. Anda tidak dapat memasang tag pada diri sendiri.</p></div><button type="submit" class="ui-btn ui-btn--secondary">Cari</button></form><div id="asg-tag-people" aria-live="polite"></div><div id="asg-tag-account" aria-live="polite"></div></section>':'<p class="asg-note" role="note">'+uiIcon('info')+'Akun Anda tidak dapat memasang tag.</p>');
  $('asg-tag-search')?.addEventListener('submit',e=>{e.preventDefault();void searchTagPeople();});
}
async function searchTagPeople(){
  const q=$('asg-tag-q').value.trim(),box=$('asg-tag-people'),mine=++seqSearch;$('asg-tag-account').innerHTML='';
  if(q.length<2){$('asg-tag-q').setAttribute('aria-invalid','true');box.innerHTML='<p class="ui-field__error" role="alert">Ketik minimal 2 huruf, lalu cari lagi.</p>';return;}
  $('asg-tag-q').removeAttribute('aria-invalid');loading(box);
  const res=await call('/assignments/candidates?q='+enc(q));
  if(mine!==seqSearch)return;
  if(!res.ok)return failView(box,res);
  const people=(res.data.accounts??[]).filter(a=>a.uid!==me);
  box.removeAttribute('aria-busy');box.innerHTML=people.length?'<ul class="asg-list">'+people.map(a=>'<li class="asg-row"><span class="asg-avatar" aria-hidden="true">'+initial(a.displayName)+'</span><div class="asg-row__body"><strong>'+uiEsc(a.displayName)+'</strong><span>@'+uiEsc(a.username)+'</span></div><button type="button" class="ui-btn ui-btn--secondary" data-tag-person="'+uiEsc(a.uid)+'" data-name="'+uiEsc(a.displayName)+'">Pilih</button></li>').join('')+'</ul>':'<p class="asg-empty">Tidak ada akun yang cocok. Coba kata lain.</p>';
}
async function loadAccountTags(uid,name){
  const box=$('asg-tag-account');loading(box);const res=await call('/account-tags/'+enc(uid));
  if(!res.ok)return failView(box,res);
  st.account={uid,name,accountRevision:res.data.account.accountRevision,tags:res.data.tags??[]};renderAccountTags();
}
function renderAccountTags(){
  const box=$('asg-tag-account'),a=st.account;if(!box||!a)return;box.removeAttribute('aria-busy');
  const rows=(st.tagData.tags??[]).filter(t=>t.canAssign||a.tags.some(x=>x.tagId===t.id&&x.status==='active'));
  box.innerHTML='<h4>Tag untuk '+uiEsc(a.name)+'</h4>'+(rows.length?'<ul class="asg-list">'+rows.map(t=>{
    const on=a.tags.some(x=>x.tagId===t.id&&x.status==='active'),allowed=on?(t.canRevoke??t.canAssign):t.canAssign;
    return '<li class="asg-row"><span class="asg-tag asg-tag--'+uiEsc(t.color)+'">'+uiEsc(t.label)+'</span><div class="asg-row__body"><span>'+(on?(t.status==='archived'?'Terpasang · Diarsipkan':'Terpasang'):'Belum dipasang')+'</span></div>'+(allowed?'<button type="button" class="ui-btn ui-btn--secondary" data-tag-toggle="'+uiEsc(t.id)+'" data-on="'+on+'">'+(on?'Lepas':'Pasang')+'</button>':'<span class="asg-pill">'+uiIcon('ban')+'Tidak diizinkan</span>')+'</li>';
  }).join('')+'</ul>':'<p class="asg-empty">Belum ada tag yang dapat dipasang.</p>');
}

const loaders={pelayanan:tabPelayanan,program:tabProgram,mentor:tabMentor,divisi:tabDivisi,tag:tabTag};

/* ---------- Dialog ---------- */
const field=(id,label,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
const reasonField=()=>field('asg-reason','Alasan','<textarea id="asg-reason" class="ui-textarea" required minlength="5" maxlength="300" aria-describedby="asg-reason-hint"></textarea>','Wajib diisi. Alasan dicatat pada jejak perubahan.');
const selectField=(id,label,options,value,hint)=>field(id,label,'<select id="asg-'+id.replace(/^asg-/,'')+'" class="ui-select">'+options.map(([v,l])=>'<option value="'+uiEsc(v)+'"'+(v===value?' selected':'')+'>'+uiEsc(l)+'</option>').join('')+'</select>',hint);
// Urutan: angka tetap ada; tombol naik/turun hanya mengubah angka itu (naik = angka lebih kecil, tampil lebih dulu).
const orderField=value=>field('asg-order','Urutan','<div class="asg-order"><input id="asg-order" class="ui-input" type="number" min="0" step="1" inputmode="numeric" value="'+Number(value)+'" aria-describedby="asg-order-hint"><button type="button" class="ui-btn ui-btn--secondary" data-order="-1" aria-label="Naikkan urutan: angka urutan dikurangi satu"><span aria-hidden="true">↑</span> Naik</button><button type="button" class="ui-btn ui-btn--secondary" data-order="1" aria-label="Turunkan urutan: angka urutan ditambah satu"><span aria-hidden="true">↓</span> Turun</button></div>','Angka lebih kecil tampil lebih dulu.');
function wireOrder(){
  $('asg-form').querySelectorAll('[data-order]').forEach(b=>b.addEventListener('click',()=>{const i=$('asg-order'),n=Number(i.value);i.value=Math.max(0,(Number.isSafeInteger(n)?n:0)+Number(b.dataset.order));}));
}
function closeDialog(){if(dlg.open)dlg.close();}
let unsure=false;
dlg.addEventListener('close',()=>{(opener?.isConnected?opener:$('asg-panel'))?.focus();opener=undefined;if(unsure){unsure=false;void loaders[tab]($('asg-panel'),++seq);}});
dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('[data-close]'))closeDialog();});
function openDialog({title,intro='',fields='',submit,onSubmit,ready=true,onOpen}){
  opener=document.activeElement;unsure=false;renewIds();
  dlg.innerHTML='<form id="asg-form" novalidate><div class="ui-sheet__grip"></div><h2 id="asg-dialog-title" class="ui-h-title" tabindex="-1">'+uiEsc(title)+'</h2>'+(intro?'<p class="ui-caption">'+uiEsc(intro)+'</p>':'')+fields
    +'<p id="asg-form-msg" class="ui-field__error" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary" id="asg-submit"'+(ready?'':' disabled')+'>'+uiEsc(submit)+'</button></div></form>';
  const form=$('asg-form'),btn=$('asg-submit');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(btn.disabled)return;
    // Fields are checked from top to bottom, so the first empty one gets the message.
    const label=$('asg-label');label?.removeAttribute('aria-invalid');
    if(label&&!label.value.trim()){label.setAttribute('aria-invalid','true');dialogMsg(form.querySelector('label[for=asg-label]').textContent+' wajib diisi.',label);label.focus();return;}
    const reason=$('asg-reason');
    if(reason&&reason.value.trim().length<5){reason.setAttribute('aria-invalid','true');reason.focus();dialogMsg('Alasan wajib diisi, minimal 5 huruf.');return;}reason?.removeAttribute('aria-invalid');
    const text=btn.textContent;btn.disabled=true;btn.textContent='Menyimpan…';form.setAttribute('aria-busy','true');dialogMsg('');
    let out;try{out=await onSubmit();}finally{btn.textContent=text;form.removeAttribute('aria-busy');}
    if(out.error===DOWN){unsure=true;out.error=msaUnsureText(text);}
    if(out.error){btn.disabled=false;refocus(btn);dialogMsg(out.error);if(out.error===msaStaleText)void loaders[tab]($('asg-panel'),++seq);return;}
    unsure=false;renewIds();closeDialog();toast(out.done);await out.reload?.();
    // The reload redraws the button that opened the dialog.
    if(document.activeElement===document.body)$('asg-panel')?.focus({preventScroll:true});
  });
  dlg.showModal();onOpen?.();$('asg-dialog-title').focus();
}
// near: show the message under the field it is about; otherwise it stays above the actions.
function dialogMsg(text,near){const m=$('asg-form-msg');if(!m)return;if(near)near.closest('.ui-field').append(m);else $('asg-form').querySelector('.ui-sheet__actions').before(m);m.textContent=text;m.hidden=!text;}

// Dialog tugaskan (M3B): kandidat, pratinjau dan batas dari server; klien tidak menyusun teks batas atau dampak.
function assignDialog({type,resourceType,resources,resourceId,title,divisions=[],after}){
  const hasDivision=['event-team','event-division'].includes(type);let timer,seqPreview=0,pick,pv,lastDay,untilTouched=false,reasonOk=false;
  const currentResource=()=>resources?$('asg-res').value:resourceId;
  openDialog({title,submit:'Tugaskan',ready:false,
    fields:(resources?selectField('asg-res','Program',resources.map(r=>[r.id,r.name]),resources[0]?.id):'')
      +field('asg-q','Cari Volunteer','<span class="ui-search">'+uiIcon('search')+'<input id="asg-q" class="ui-input" type="search" autocomplete="off" minlength="2" maxlength="120" aria-describedby="asg-q-hint"></span>','Minimal 2 huruf dari nama atau username. Hanya akun aktif terverifikasi.')
      +'<div id="asg-cands" aria-live="polite"></div>'
      +(hasDivision?selectField('asg-div','Divisi (opsional)',[['','Tanpa divisi'],...divisions.map(d=>[d.id,d.label])],'', 'Tanpa divisi berarti anggota tim biasa.'):'')
      +field('asg-from','Mulai','<input id="asg-from" class="ui-input" readonly value="Otomatis saat disimpan" aria-describedby="asg-from-hint">','Mulai ditetapkan otomatis dan tidak dapat diubah.')
      +field('asg-until','Batas akhir','<input id="asg-until" class="ui-input" type="date" disabled aria-describedby="asg-limit">','')
      +'<p class="ui-field__hint" id="asg-limit">Pilih penerima untuk melihat batas dari server.</p>'
      +'<div class="asg-impact" id="asg-impact" aria-live="polite"><strong>Dampak</strong><p>Pilih penerima untuk melihat dampak dari server.</p></div>'+reasonField(),
    onOpen(){
      const sync=()=>{const btn=$('asg-submit');btn.disabled=!(pick&&pv&&reasonOk);btn.textContent=!pick?'Tugaskan':pv&&!reasonOk?'Isi alasan dulu':'Tugaskan '+pick.displayName;};
      const body=()=>({uid:pick.uid,type:hasDivision&&$('asg-div').value?'event-division':type,resourceId:currentResource(),...(hasDivision&&$('asg-div').value?{divisionId:$('asg-div').value}:{})});
      async function preview(){
        pv=undefined;sync();if(!pick)return;const mine=++seqPreview,until=$('asg-until');
        const extra=untilTouched&&until.value?{validUntil:Math.min(endOfDay(until.value),lastDay)}:{};
        const res=await call('/assignments/preview',{method:'POST',body:{...body(),...extra}});
        if(mine!==seqPreview)return;
        if(!res.ok){$('asg-impact').innerHTML='<strong>Dampak</strong><p>Penerima ini belum dapat ditugaskan.</p>';$('asg-limit').textContent=errText(res);$('asg-limit').classList.add('is-error');until.disabled=true;dialogMsg(errText(res));return;}
        dialogMsg('');$('asg-limit').classList.remove('is-error');pv=res.data;lastDay=pv.maxValidUntil;
        $('asg-from').value=fmtDate(pv.validFrom);$('asg-limit').textContent=pv.limitText;
        until.disabled=false;until.max=isoDay(pv.maxValidUntil);until.min=isoDay(pv.validFrom);if(!untilTouched)until.value=isoDay(pv.maxValidUntil);
        $('asg-impact').innerHTML='<strong>Dampak</strong><ul>'+(pv.impact??[]).map(t=>'<li>'+uiEsc(t)+'</li>').join('')+'</ul>';sync();
      }
      async function search(){
        // The search runs while typing: only the answer to the latest text may fill the list.
        const q=$('asg-q').value.trim(),box=$('asg-cands'),mine=++seqSearch;if(q.length<2){box.innerHTML='';return;}
        loading(box);const res=await call('/assignments/candidates?q='+enc(q)+'&resourceType='+resourceType+'&resourceId='+enc(currentResource()));
        if(mine!==seqSearch)return;
        if(!res.ok)return failView(box,res);
        const people=res.data.accounts??[];box.removeAttribute('aria-busy');
        box.innerHTML=people.length?'<div class="asg-list" role="radiogroup" aria-label="Hasil pencarian">'+people.map(a=>'<button type="button" class="asg-cand" role="radio" aria-checked="false" data-uid="'+uiEsc(a.uid)+'" data-name="'+uiEsc(a.displayName)+'"><span class="asg-avatar" aria-hidden="true">'+initial(a.displayName)+'</span><span class="asg-row__body"><strong>'+uiEsc(a.displayName)+'</strong><span>@'+uiEsc(a.username)+'</span></span></button>').join('')+'</div>':'<p class="asg-empty">Tidak ada akun yang memenuhi syarat. Coba kata lain.</p>';
      }
      $('asg-q').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>void search(),300);});
      $('asg-q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);void search();}});
      $('asg-cands').addEventListener('click',e=>{
        if(e.target.closest('[data-act=retry]')){void search();return;}
        const b=e.target.closest('.asg-cand');if(!b)return;
        $('asg-cands').querySelectorAll('.asg-cand').forEach(n=>n.setAttribute('aria-checked',String(n===b)));
        pick={uid:b.dataset.uid,displayName:b.dataset.name};untilTouched=false;void preview();});
      $('asg-until').addEventListener('change',()=>{untilTouched=true;void preview();});
      $('asg-div')?.addEventListener('change',()=>void preview());
      $('asg-res')?.addEventListener('change',()=>{pick=undefined;pv=undefined;$('asg-cands').innerHTML='';void search();sync();});
      $('asg-reason').addEventListener('input',e=>{reasonOk=e.target.value.trim().length>=5;e.target.removeAttribute('aria-invalid');sync();});
    },
    async onSubmit(){
      const b={...{uid:pick.uid,type:hasDivision&&$('asg-div').value?'event-division':type,resourceId:currentResource()},...(hasDivision&&$('asg-div').value?{divisionId:$('asg-div').value}:{}),...($('asg-until').value&&untilTouched?{validUntil:Math.min(endOfDay($('asg-until').value),pv.maxValidUntil)}:{})};
      const res=await call('/assignments/'+enc(newId),{method:'POST',body:mutation($('asg-reason').value,0,b)});
      return res.ok?{done:pick.displayName+' ditugaskan.',reload:after}:{error:errText(res)};
    }});
}
const assignmentBody=(a,extra)=>({uid:a.uid,type:a.type,resourceId:a.resource.id,...(a.divisionId?{divisionId:a.divisionId}:{}),...extra});
// The new duty is stored; the one it replaces ends right after it.
async function endReplaced(old){
  const res=await call('/assignments/'+enc(old.id),{method:'POST',body:mutation('Diganti oleh penugasan baru',old.revision,assignmentBody(old,{status:'ended'}))});
  if(!res.ok)toast('Penugasan baru tersimpan, tetapi penugasan '+old.displayName+' belum diakhiri: '+errText(res));
}
function endDialog(a,after){
  openDialog({title:'Akhiri penugasan '+a.displayName,intro:'Penugasan berakhir sekarang. Riwayat tetap tersimpan.',fields:reasonField(),submit:'Akhiri penugasan',
    async onSubmit(){const res=await call('/assignments/'+enc(a.id),{method:'POST',body:mutation($('asg-reason').value,a.revision,assignmentBody(a,{status:'ended'}))});return res.ok?{done:'Penugasan '+a.displayName+' diakhiri.',reload:after}:{error:errText(res)};}});
}
function moveDialog(a,after){
  openDialog({title:'Pindahkan '+a.displayName,intro:'Pilih divisi tujuan. Penugasan dan riwayatnya tetap sama.',submit:'Pindahkan',
    fields:selectField('asg-div','Divisi tujuan',[['','Tanpa divisi'],...st.divs.map(d=>[d.id,d.label])],a.divisionId??'')+reasonField(),
    async onSubmit(){const to=$('asg-div').value,res=await call('/assignments/'+enc(a.id),{method:'POST',body:mutation($('asg-reason').value,a.revision,{uid:a.uid,type:to?'event-division':'event-team',resourceId:a.resource.id,...(to?{divisionId:to}:{})})});return res.ok?{done:a.displayName+' dipindahkan.',reload:after}:{error:errText(res)};}});
}
function divisionDialog(d){
  const programs=[['','Semua program'],...catalog.programs.map(p=>[p.id,p.name])];
  openDialog({title:d?'Ubah divisi':'Tambah divisi',submit:'Simpan',
    fields:field('asg-label','Nama divisi','<input id="asg-label" class="ui-input" maxlength="80" required value="'+uiEsc(d?.label??'')+'">')
      +(d?'':selectField('asg-prog','Program',programs,st.programFilter,'Program tidak dapat dipindah setelah dibuat.'))
      +orderField(d?.order??(st.divisionsData?.divisions.length??0))
      +(d?selectField('asg-status','Status',[['active','Aktif'],['archived','Diarsipkan']],d.status):'')+reasonField(),
    onOpen:wireOrder,
    async onSubmit(){
      const label=$('asg-label').value.trim(),order=Number($('asg-order').value);
      if(!Number.isSafeInteger(order)||order<0)return {error:'Urutan harus bilangan bulat 0 atau lebih.'};
      const res=await call('/divisions/'+enc(d?.id??newId),{method:'POST',body:mutation($('asg-reason').value,d?.revision??0,{programId:d?d.programId:($('asg-prog').value||null),label,order,status:d?$('asg-status').value:'active'})});
      return res.ok?{done:'Divisi disimpan.',reload:()=>tabDivisi($('asg-panel'),++seq)}:{error:errText(res)};
    }});
}
function tagDialog(t){
  let color=t?.color??'blue';
  openDialog({title:t?'Ubah tag':'Tambah tag',submit:'Simpan',
    fields:field('asg-label','Nama tag','<input id="asg-label" class="ui-input" maxlength="80" required value="'+uiEsc(t?.label??'')+'">')
      +field('asg-desc','Deskripsi (opsional)','<input id="asg-desc" class="ui-input" maxlength="300" value="'+uiEsc(t?.description??'')+'">')
      +'<fieldset class="asg-fieldset"><legend>Warna</legend><div class="ui-chip-row" id="asg-colors" role="group" aria-label="Warna tag">'+COLORS.map(([v,l])=>'<button type="button" class="ui-chip" data-color="'+v+'" aria-pressed="'+(v===color)+'"><span class="asg-tag asg-tag--'+v+'">'+l+'</span></button>').join('')+'</div></fieldset>'
      +selectField('asg-level','Dapat dipasang oleh',Object.entries(LEVELS),t?.assignableBy??'supervisor')
      +orderField(t?.order??(st.tagData?.tags.length??0))
      +selectField('asg-status','Status',[['active','Aktif'],['archived','Diarsipkan']],t?.status??'active')+reasonField(),
    onOpen(){wireOrder();$('asg-colors').addEventListener('click',e=>{const b=e.target.closest('[data-color]');if(!b)return;color=b.dataset.color;$('asg-colors').querySelectorAll('[data-color]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));});},
    async onSubmit(){
      const label=$('asg-label').value.trim(),order=Number($('asg-order').value);
      if(!Number.isSafeInteger(order)||order<0)return {error:'Urutan harus bilangan bulat 0 atau lebih.'};
      const res=await call('/tags/'+enc(t?.id??newId),{method:'POST',body:mutation($('asg-reason').value,t?.revision??0,{label,color,description:$('asg-desc').value.trim(),assignableBy:$('asg-level').value,order,status:$('asg-status').value})});
      return res.ok?{done:'Tag disimpan.',reload:()=>tabTag($('asg-panel'),++seq)}:{error:errText(res)};
    }});
}
function tagToggleDialog(tag,on){
  const a=st.account;
  openDialog({title:(on?'Lepas ':'Pasang ')+tag.label+(on?' dari ':' pada ')+a.name,intro:'Tag hanya penanda dan tidak memberi izin.',fields:reasonField(),submit:on?'Lepas tag':'Pasang tag',
    async onSubmit(){
      const known=a.tags.find(x=>x.tagId===tag.id);
      const res=await call('/account-tags/'+enc(a.uid)+'/'+enc(tag.id),{method:'POST',body:mutation($('asg-reason').value,known?.revision??0,{status:on?'revoked':'active',accountRevision:a.accountRevision})});
      return res.ok?{done:on?'Tag dilepas.':'Tag dipasang.',reload:()=>loadAccountTags(a.uid,a.name)}:{error:errText(res)};
    }});
}

/* ---------- Aksi ---------- */
const reloadEvent=()=>loadEvent();
const reloadProgram=()=>tabProgram($('asg-panel'),++seq);
function currentEvent(){return catalog.events.find(e=>e.id===st.eventId);}
function onClick(e){
  const t=e.target.closest('button,a');if(!t)return;
  if(t.dataset.tab){location.hash=t.dataset.tab;return;}
  if(t.dataset.more){const open=t.getAttribute('aria-expanded')!=='true';t.setAttribute('aria-expanded',String(open));$('asg-m-'+t.dataset.more).hidden=!open;return;}
  const a=[...st.list,...st.programs.flatMap(p=>p.list)].find(x=>x.id===(t.dataset.end??t.dataset.move));
  if(t.dataset.end&&a)return endDialog(a,a.resource.type==='program'?reloadProgram:reloadEvent);
  if(t.dataset.move&&a)return moveDialog(a,reloadEvent);
  if(t.dataset.mentorPerm||t.dataset.mentorTemp){const g=st.mentorData?.groups.find(x=>x.id===(t.dataset.mentorPerm??t.dataset.mentorTemp));if(g&&!t.disabled)mentorDialog(g,t.dataset.mentorPerm?'permanent':'temporary',t.dataset.existing,t.dataset.session);return;}
  if(t.dataset.programLink){const g=st.mentorData?.groups.find(x=>x.id===t.dataset.programLink);if(g)programDialog(g);return;}
  if(t.dataset.editDivision)return divisionDialog(st.divisionsData.divisions.find(d=>d.id===t.dataset.editDivision));
  if(t.dataset.editTag)return tagDialog(st.tagData.tags.find(x=>x.id===t.dataset.editTag));
  if(t.dataset.tagPerson){void loadAccountTags(t.dataset.tagPerson,t.dataset.name);return;}
  if(t.dataset.tagToggle){const tag=st.tagData.tags.find(x=>x.id===t.dataset.tagToggle);if(tag)tagToggleDialog(tag,t.dataset.on==='true');return;}
  const ev=currentEvent();
  switch(t.dataset.act){
    case 'retry':void(catalog.failed?boot():setTab(tab)).then(()=>{if(document.activeElement===document.body)$('asg-panel')?.focus({preventScroll:true});});break;
    case 'add-pic':assignDialog({type:'event-pic',resourceType:'event',resourceId:ev.id,title:'Tugaskan PIC pelayanan',after:reloadEvent});break;
    case 'add-team':assignDialog({type:'event-team',resourceType:'event',resourceId:ev.id,title:'Tambah ke tim',divisions:st.divs,after:reloadEvent});break;
    case 'reassign':{const first=st.list.find(x=>x.statusLabel===STALE);if(first)assignDialog({type:first.type==='event-division'?'event-team':first.type,resourceType:'event',resourceId:ev.id,title:'Tugaskan pengganti '+first.displayName,divisions:st.divs,after:async()=>{await endReplaced(first);await reloadEvent();}});break;}
    case 'add-program-pic':assignDialog({type:'program-pic',resourceType:'program',resources:catalog.programs,title:'Tugaskan PIC Program',after:reloadProgram});break;
    // The alert acts on the program that needs a new PIC; the dialog names it.
    case 'reassign-program':case 'swap-pic':{
      const stale=x=>x.statusLabel===STALE,again=t.dataset.act==='reassign-program',p=st.programs.find(x=>again?x.list.some(stale):x.id===t.dataset.program),old=p.list.find(x=>stale(x)||!again&&x.statusLabel==='Aktif');
      assignDialog({type:'program-pic',resourceType:'program',resourceId:p.id,title:(again?'Tugaskan ulang PIC ':old?'Ganti PIC ':'Tugaskan PIC ')+p.name,after:async()=>{
        if(old)await endReplaced(old);
        await reloadProgram();}});break;}
    case 'add-division':divisionDialog();break;
    case 'add-tag':tagDialog();break;
  }
}

function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ui-state--error asg-denied" role="alert"><span class="ui-state__icon">'+uiIcon('ban')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda tidak punya akses ke Penugasan. Tidak ada data yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}

void resumeMsaSession(async profile=>{
  me=profile.uid??'';orgId=msaActiveOrganization()?.id??'';
  if(!orgId){root.removeAttribute('aria-busy');return stateBox(root,{title:'Pilih organisasi',text:'Pilih organisasi aktif dari kapsul di atas, lalu muat ulang halaman.',icon:'info'});}
  shell();await boot();
},{onDenied:()=>denied()});
async function boot(){
  loading($('asg-panel'));const res=await call('/assignments/catalog');
  catalog=res.ok?{programs:res.data.programs??[],events:res.data.events??[]}:[401,403].includes(res.status)?{programs:[],events:[],denied:true}:{programs:[],events:[],failed:errText(res)};
  await setTab(location.hash.slice(1));
}

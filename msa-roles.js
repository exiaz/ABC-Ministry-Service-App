import {backToList,mayLeave,msaConfirm,msaFetch,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Peran, izin peran, dan pemberian peran per akun (khusus Superadmin, R10 + 5B-1).
// Menyembunyikan halaman bukan kontrol akses: server memeriksa Superadmin dan kata sandi pada setiap simpan.
const root=document.getElementById('roles-root'),API='/api/portal/roles';
let roles=[],catalog=[],templates=[],organizations=[],detail=null,draft=null,accountView=null,accountSearch={q:'',category:'',results:null},seq=0,find='',pendingClone=null;
const $=id=>document.getElementById(id);
const date=v=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(v);
const dayDate=v=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(v);
const people=(n,capped)=>capped?'200+ akun':n+' akun';
const CATEGORIES=[['','Semua'],['staff','Staf'],['supervisor','Supervisor'],['leader','Pemimpin'],['volunteer','Volunteer']];
const categoryLabel=v=>CATEGORIES.find(([k])=>k===v)?.[1]??'Akun pelayanan';
const newReqId=()=>typeof crypto?.randomUUID==='function'?crypto.randomUUID():'req-'+Date.now()+'-'+Math.random().toString(16).slice(2,10);
const tabsHtml=active=>'<div class="ui-tabs rol-tabs" role="tablist" aria-label="Bagian peran"><a class="ui-tab" role="tab" href="#" aria-selected="'+(active==='roles')+'">Peran</a><a class="ui-tab" role="tab" href="#akun" aria-selected="'+(active==='accounts')+'">Peran per akun</a></div>';

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const stateHtml=(title,text,{alert=false,retry}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="'+retry+'">Coba lagi</button>':'')+'</div>';
const head=(title,sub,back)=>'<header class="rol-head"><a class="ui-btn ui-btn--icon" href="'+back+'" aria-label="'+(back==='/'?'Kembali ke Beranda':'Kembali ke daftar peran')+'">'+uiIcon('arrow-left')+'</a><div class="rol-title"><h1 id="rol-h1" tabindex="-1">'+uiEsc(title)+'</h1><p>'+uiEsc(sub)+'</p></div></header>';
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state rol-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini khusus Superadmin</h1><p class="ui-state__text">Akun Anda tidak bisa membuka halaman ini. Tidak ada data peran yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function failed(title,text,retry){root.removeAttribute('aria-busy');root.innerHTML=head('Peran','Khusus Superadmin','/')+stateHtml(title,text,{alert:true,retry});}
function toast(text){
  document.querySelector('.rol-toast')?.remove();
  const t=document.createElement('div');t.className='rol-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}
const badge=r=>r.builtIn?'<span class="ui-badge rol-badge">Bawaan</span>':r.migration?'<span class="ui-badge rol-badge">Migrasi</span>':'<span class="ui-badge rol-badge rol-badge--ink">Khusus</span>';
const archived=r=>r.status==='archived'?'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Diarsipkan</span>':'';

const searchBox=label=>'<label class="ui-search rol-search">'+uiIcon('search')+'<input type="search" id="rol-search" class="ui-input" aria-label="'+label+'" placeholder="'+label+'"></label>';
const noMatch='<p id="rol-empty" role="status" hidden>Tidak ada hasil yang cocok.</p>';
function renderList(){
  root.removeAttribute('aria-busy');detail=null;draft=null;accountView=null;
  const sections=[['Peran khusus',roles.filter(r=>r.editable)],['Hanya baca',roles.filter(r=>!r.editable)]];
  root.innerHTML=head('Peran',roles.length+' peran · Khusus Superadmin','/')+tabsHtml('roles')
    +'<div class="rol-tools">'+searchBox('Cari peran')+'<button type="button" class="ui-btn ui-btn--primary" data-act="create">'+uiIcon('plus')+'Buat peran</button></div>'
    +sections.filter(([,list])=>list.length).map(([title,list])=>'<section><h2 class="rol-group">'+title+'</h2><ul class="rol-list">'+list.map(r=>'<li><a class="rol-row" href="#peran/'+encodeURIComponent(r.id)+'"><span class="ui-disc ui-disc--'+(r.builtIn?'dark':'blue')+' ui-disc--sm" aria-hidden="true">'+uiIcon(r.builtIn?'shield':'key')+'</span><span class="rol-row__body"><strong>'+uiEsc(r.label)+'</strong><span>'+people(r.memberCount,r.memberCountCapped)+' · '+r.permissionCount+' izin</span></span><span class="rol-row__tags">'+badge(r)+archived(r)+'</span>'+uiIcon('chevron-right')+'</a></li>').join('')+'</ul></section>').join('')+noMatch;
  // The search stays when a role was opened in between.
  const search=$('rol-search'),apply=()=>{
    const q=(find=search.value).trim().toLowerCase();
    for(const item of root.querySelectorAll('.rol-list li'))item.hidden=![...item.querySelectorAll('strong,.rol-row__tags')].some(el=>el.textContent.toLowerCase().includes(q));
    for(const section of root.querySelectorAll('section'))section.hidden=!section.querySelector('li:not([hidden])');
    $('rol-empty').hidden=Boolean(root.querySelector('li:not([hidden])'));
  };
  search.value=find;search.oninput=apply;apply();
}
async function loadList(){
  const mine=++seq;root.setAttribute('aria-busy','true');
  try{
    const {response,data}=await api(API);if(mine!==seq)return false;
    if([401,403].includes(response.status)){denied();return false;}
    if(!response.ok||!Array.isArray(data?.roles)||!Array.isArray(data?.catalog)){failed('Peran gagal dimuat',data?.error??'Server tidak menjawab. Tidak ada yang berubah.','list');return false;}
    roles=data.roles;catalog=data.catalog;templates=Array.isArray(data.templates)?data.templates:[];organizations=Array.isArray(data.organizations)?data.organizations:[];return true;
  }catch{if(mine===seq)failed('Peran gagal dimuat','Server tidak menjawab. Tidak ada yang berubah.','list');return false;}
}

const fresh=()=>'peran-'+[...crypto.getRandomValues(new Uint8Array(4))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function openRole(id){
  accountView=null;
  if(id==='baru'){
    const clone=pendingClone;pendingClone=null;
    detail={role:{id:fresh(),label:'',description:'',status:'active',revision:0,permissions:[],editable:true,builtIn:false},memberCount:0,members:[],history:[],isNew:true,cloneNote:clone?.note??''};
    draft={label:clone?.label??'',description:clone?.description??'',status:'active',permissions:new Set(clone?.permissions??[])};return renderEditor();
  }
  const mine=++seq;root.setAttribute('aria-busy','true');
  try{
    const {response,data}=await api(API+'/'+encodeURIComponent(id));if(mine!==seq)return;
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!data?.role)return failed(response.status===404?'Peran tidak ditemukan':'Peran gagal dimuat',data?.error??'Server tidak menjawab. Tidak ada yang berubah.',response.status===404?'':'role');
    detail=data;draft={label:data.role.label,description:data.role.description,status:data.role.status,permissions:new Set(data.role.permissions)};renderEditor();
  }catch{if(mine===seq)failed('Peran gagal dimuat','Server tidak menjawab. Tidak ada yang berubah.','role');}
}
function changes(){
  const before=new Set(detail.role.permissions),perms=[...new Set([...before,...draft.permissions])].filter(p=>before.has(p)!==draft.permissions.has(p));
  const fields=['label','description','status'].filter(k=>(detail.role[k]??'')!==(k==='status'?draft.status:draft[k].trim()));
  return {perms,fields,total:perms.length+fields.length};
}
function summaryText(){
  const c=changes();
  if(!c.total)return '<strong>Belum ada perubahan</strong>';
  return '<strong>'+(c.fields.length?c.total+' perubahan':c.perms.length+' izin diubah')+'</strong>belum disimpan';
}
function permRow(p,i,locked){
  const on=draft.permissions.has(p.code);
  return '<li><button type="button" class="rol-perm" role="switch" aria-checked="'+on+'" data-perm="'+uiEsc(p.code)+'" aria-describedby="rol-hint-'+i+'"'+(locked?' disabled':'')+'><span class="rol-perm__body"><span class="rol-perm__name">'+uiEsc(p.name)+'</span><span class="rol-perm__hint" id="rol-hint-'+i+'">'+uiEsc(p.hint)+'</span></span><span class="rol-switch" aria-hidden="true"><span class="rol-switch__state">'+(on?'Aktif':'Nonaktif')+'</span><span class="rol-switch__track"><span class="rol-switch__knob"></span></span></span></button></li>';
}
function statusHint(){
  if(draft.status!==detail.role.status)return draft.status==='archived'?'Peran ini akan diarsipkan saat disimpan.':'Peran ini akan aktif kembali saat disimpan.';
  return draft.status==='archived'?'Peran ini sudah diarsipkan.':'Peran yang diarsipkan langsung berhenti berlaku untuk semua pemegangnya. Peran tidak dihapus.';
}
function renderEditor(){
  root.removeAttribute('aria-busy');
  const r=detail.role,locked=!r.editable,groups=new Map();
  catalog.forEach((p,i)=>{if(locked?!r.permissions.includes(p.code):!p.selectable)return;const g=groups.get(p.category)??[];g.push(permRow(p,i,locked));groups.set(p.category,g);});
  const title=detail.isNew?'Peran baru':r.label;
  const sub=locked?(r.builtIn?'Peran bawaan · hanya bisa dilihat':'Peran migrasi · hanya bisa dilihat'):people(detail.memberCount,detail.memberCountCapped)+' memegang peran ini';
  const presetHtml=detail.isNew&&templates.length?'<div class="rol-presets"><p class="ui-field__label">Mulai dari templat (opsional)</p><div class="ui-chip-row" role="group" aria-label="Templat peran">'+templates.map(t=>'<button type="button" class="ui-chip" data-template="'+uiEsc(t.id)+'">'+uiEsc(t.label)+'</button>').join('')+'</div></div>':'';
  const dupBtn=!detail.isNew?'<div class="rol-actions-inline"><button type="button" class="ui-btn ui-btn--secondary" data-act="duplicate">Duplikat jadi peran khusus</button></div>':'';
  root.innerHTML=head(title,sub,'#')
    +(detail.cloneNote?'<p class="rol-note" role="status">'+uiIcon('info')+uiEsc(detail.cloneNote)+'</p>':'')
    +dupBtn+presetHtml
    +(locked?'<p class="rol-note">'+uiIcon('lock')+'Izin peran ini dilindungi sistem dan tidak bisa diubah di sini.</p>'
      :'<details class="rol-profile"'+(detail.isNew?' open':'')+'><summary>Nama dan deskripsi'+uiIcon('chevron-down')+'</summary><div class="rol-fields"><div class="ui-field"><label class="ui-field__label" for="rol-label">Nama peran</label><input id="rol-label" aria-describedby="rol-label-error" class="ui-input" maxlength="60" autocomplete="off" required value="'+uiEsc(draft.label)+'"><p id="rol-label-error" class="ui-field__error" role="alert" hidden>Isi nama peran dulu.</p></div>'
      +'<div class="ui-field"><label class="ui-field__label" for="rol-desc">Deskripsi <span class="rol-optional">(opsional)</span></label><input id="rol-desc" class="ui-input" maxlength="160" autocomplete="off" value="'+uiEsc(draft.description)+'"></div></div>'
      +'<p class="rol-note">'+uiIcon('info')+'Peran khusus berlaku di tingkat organisasi. Izin sistem, platform dan perangkat tidak tersedia untuk peran khusus.</p></details>')
    +'<div class="rol-heading"><h2>Izin</h2><span id="rol-count"></span></div>'
    +(groups.size?'<div class="rol-tools">'+searchBox('Cari izin')+(locked?'':'<select id="rol-filter" class="ui-select" aria-label="Saring izin"><option value="">Semua izin</option><option value="active">Aktif</option><option value="changed">Diubah</option></select>')+'</div>':'')
    +[...groups].map(([name,rows])=>'<details class="rol-category"><summary><span>'+uiEsc(name)+'</span><span class="rol-tally"></span>'+uiIcon('chevron-down')+'</summary><ul class="rol-perms">'+rows.join('')+'</ul></details>').join('')
    +(groups.size?noMatch:'<p>Peran ini tidak memiliki izin.</p>')
    +(!locked&&!detail.isNew?'<div class="rol-archive"><button type="button" class="ui-btn ui-btn--gray" data-act="status">'+(draft.status==='active'?'Arsipkan peran':'Aktifkan kembali peran')+'</button><p class="ui-field__hint">'+statusHint()+'</p></div>':'')
    +(detail.history?.length?'<h2 class="ui-group-label rol-group">Riwayat</h2><ol class="ui-timeline rol-history">'+detail.history.map((h,i)=>'<li class="ui-timeline__item'+(i===0?' ui-timeline__item--current':'')+'"><span class="ui-timeline__title">Revisi '+h.revision+' · '+uiEsc(h.actorName)+'</span><span class="ui-timeline__meta">'+date(h.at)+' · +'+h.added.length+' / −'+h.removed.length+' izin'+(h.status==='archived'?' · diarsipkan':'')+'</span><span class="ui-timeline__meta">'+uiEsc(h.reason)+'</span>'+(!locked&&i>0&&Array.isArray(h.permissions)?'<button type="button" class="ui-btn ui-btn--text rol-restore" data-restore="'+h.revision+'">Muat revisi '+h.revision+' ke draf</button>':'')+'</li>').join('')+'</ol>':'')
    +(locked?'':'<div class="ui-savebar rol-savebar" hidden><p class="rol-sum" id="rol-sum" aria-live="polite">'+summaryText()+'</p><button type="button" class="ui-btn ui-btn--gray" data-act="reset">Urungkan</button><button type="button" class="ui-btn ui-btn--primary" data-act="save">Simpan</button></div>');
  $('rol-label')?.addEventListener('input',e=>{
    draft.label=e.target.value;
    if(draft.label.trim()){
      e.target.removeAttribute('aria-invalid');
      $('rol-label-error').hidden=true;
    }
    updateBar();
  });
  $('rol-desc')?.addEventListener('input',e=>{draft.description=e.target.value;updateBar();});
  $('rol-search')?.addEventListener('input',()=>filterPermissions(true));
  $('rol-filter')?.addEventListener('change',()=>filterPermissions(true));
  filterPermissions(false);
  if(!locked)updateBar();
  $('rol-h1').focus();
}
function revealField(){
  const input=document.activeElement;
  if(input.closest('.rol-dialog')){
    input.closest('.ui-field')?.scrollIntoView({block:'nearest'});
    return;
  }
  if(!root.contains(input)||!input.matches('input,select'))return;
  // Leave room for matches between the search field and the sticky bars.
  if(input.id==='rol-search'&&matchMedia('(max-width:1100px) and (max-height:500px)').matches){
    window.scrollBy(0,input.getBoundingClientRect().top-12);
    return;
  }
  const field=input.closest('.ui-field')??input;
  const bar=root.querySelector('.rol-savebar:not([hidden])')??$('msa-navigation');
  if(bar&&field.getBoundingClientRect().bottom>bar.getBoundingClientRect().top&&matchMedia('(max-width:1100px)').matches){
    field.scrollIntoView({block:'nearest'});
  }
}
window.addEventListener('resize',revealField);
root.addEventListener('focusin',revealField);
function updateBar(){
  const bar=$('rol-sum').parentElement,wasHidden=bar.hidden;
  $('rol-sum').innerHTML=summaryText();
  bar.hidden=!changes().total;
  if(wasHidden&&!bar.hidden)revealField();
}
function filterPermissions(expand){
  const query=$('rol-search')?.value.trim().toLowerCase()??'',filter=$('rol-filter')?.value;
  const changed=new Set(changes().perms);
  $('rol-count').textContent=draft.permissions.size+' aktif';
  for(const group of root.querySelectorAll('.rol-category')){
    const buttons=group.querySelectorAll('[data-perm]'),name=group.querySelector('summary span').textContent;
    let active=0,shown=0;
    for(const button of buttons){
      const code=button.dataset.perm,on=draft.permissions.has(code),modified=changed.has(code);
      if(on)active++;
      const matches=(name+' '+button.querySelector('.rol-perm__name').textContent+' '+button.querySelector('.rol-perm__hint').textContent).toLowerCase().includes(query);
      button.parentElement.hidden=!matches||(filter==='active'&&!on)||(filter==='changed'&&!modified);
      button.classList.toggle('rol-modified',modified);
      if(!button.parentElement.hidden)shown++;
    }
    group.querySelector('.rol-tally').textContent=active+' / '+buttons.length;
    group.hidden=!shown;
    if(expand&&(query||filter)){
      group.dataset.wasOpen??=String(group.open);
      group.open=true;
    }else if(expand&&group.dataset.wasOpen){
      group.open=group.dataset.wasOpen==='true';
      delete group.dataset.wasOpen;
    }
  }
  if($('rol-empty'))$('rol-empty').hidden=Boolean(root.querySelector('.rol-category:not([hidden])'));
}
function toggle(button){
  const code=button.dataset.perm,on=!draft.permissions.has(code);
  on?draft.permissions.add(code):draft.permissions.delete(code);
  button.setAttribute('aria-checked',String(on));button.querySelector('.rol-switch__state').textContent=on?'Aktif':'Nonaktif';
  updateBar();
  filterPermissions(false);
  if(button.parentElement.hidden)$('rol-filter').focus();
  else button.scrollIntoView({block:'nearest'});
}
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
function openSave(){
  const c=changes(),label=draft.label.trim();
  // Freeze the target and the payload now: a later hash change must not redirect this save.
  const opened=detail,target={id:detail.role.id,revision:detail.role.revision},payload={label,description:draft.description.trim(),permissions:[...draft.permissions],status:draft.status};
  if(!label){
    root.querySelector('.rol-profile').open=true;
    $('rol-label-error').hidden=false;
    $('rol-label').setAttribute('aria-invalid','true');
    $('rol-label').focus();
    return;
  }
  if(!c.total){toast('Belum ada perubahan untuk disimpan.');return;}
  const holderNames=[...new Set((detail.members??[]).map(m=>m.displayName).filter(Boolean))];
  const holderHint=holderNames.length?' ('+holderNames.slice(0,5).join(', ')+(holderNames.length>5?', dan '+(holderNames.length-5)+' lainnya':'')+')':'';
  const impact=detail.isNew?'Peran baru belum dipegang akun mana pun.':'Berlaku langsung untuk '+people(detail.memberCount,detail.memberCountCapped)+holderHint+' yang memegang peran ini.';
  const labels={label:'Nama peran',description:'Deskripsi',status:draft.status==='archived'?'Arsipkan peran':'Aktifkan kembali peran'};
  const review=[...c.fields.map(key=>labels[key]),...c.perms.map(code=>(draft.permissions.has(code)?'Tambahkan izin: ':'Cabut izin: ')+(catalog.find(p=>p.code===code)?.name??code))];
  const delegation=c.perms.includes('assignments:manage')?'<p class="rol-text">Penugasan yang diberikan pemegang peran ini bisa ikut berhenti atau berlaku lagi, karena izin Kelola penugasan berubah.</p>':'';
  const opener=document.activeElement;
  const d=document.createElement('dialog');d.className='rol-dialog';d.setAttribute('aria-labelledby','rol-dt');
  d.innerHTML='<form class="rol-form" novalidate><div class="rol-form-body"><h2 id="rol-dt" tabindex="-1" autofocus>Simpan peran '+uiEsc(label)+'?</h2><p class="rol-text">'+uiEsc(impact)+'</p>'+delegation
    +'<ul class="rol-review">'+review.map(line=>'<li>'+uiEsc(line)+'</li>').join('')+'</ul>'
    +field('Alasan perubahan','rol-reason','<textarea id="rol-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3" aria-describedby="rol-reason-hint"></textarea>','Minimal 5 huruf. Alasan dicatat di riwayat peran.')
    +field('Kata sandi Anda','rol-password','<input id="rol-password" name="password" type="password" class="ui-input" required maxlength="128" autocomplete="current-password" aria-describedby="rol-password-hint">','Ketik ulang kata sandi untuk mengonfirmasi perubahan izin.')
    +'<p class="ui-field__error rol-err" role="alert" hidden></p></div><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">Simpan perubahan</button></div></form>';
  d.addEventListener('input',e=>{
    const error=e.target.closest('.ui-field')?.querySelector('.rol-err');
    if(error)error.hidden=true;
  });
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  const from=location.hash,leave=()=>d.close();window.addEventListener('hashchange',leave);
  d.addEventListener('close',()=>{window.removeEventListener('hashchange',leave);d.remove();if(opener?.isConnected)opener.focus();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.rol-err'),button=f.querySelector('[type=submit]'),pw=$('rol-password'),reason=$('rol-reason').value.trim();
    // Without an input the error concerns the whole save, so it goes below all fields.
    const show=(text,input)=>{
      input?input.after(err):f.querySelector('.rol-form-body').append(err);
      err.textContent=text;err.hidden=false;
      (input?.closest('.ui-field')??err).scrollIntoView({block:'nearest'});
    };
    err.hidden=true;
    if(reason.length<5){show('Tulis alasan minimal 5 huruf.',$('rol-reason'));$('rol-reason').focus();return;}
    if(!pw.value){show('Ketik kata sandi Anda.',pw);pw.focus();return;}
    button.disabled=true;
    const body={...payload,expectedRevision:target.revision,reason,password:pw.value};
    pw.value='';
    try{
      const {response,data}=await api(API+'/'+encodeURIComponent(target.id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      body.password='';
      if(response.ok){
        d.close();toast('Peran disimpan · revisi '+data.revision+'.');
        // The user moved on while the save was in flight: keep their current screen and draft.
        if(location.hash!==from){catalog=[];return;}
        // The saved values are the new baseline while the role reloads.
        Object.assign(detail.role,payload);updateBar();filterPermissions(false);
        const target='#peran/'+encodeURIComponent(data.id);
        // The saved role takes the place of the empty form, so Back does not open that form again.
        if(location.hash!==target){catalog=[];history.replaceState(history.state,'',target);await route();}else if(await loadList())await openRole(data.id);
        return;
      }
      if(response.status===403&&data?.code==='reauth-failed'){show(data.error,pw);pw.focus();return;}
      if([401,403].includes(response.status)){d.close();return denied();}
      // Only the revision conflict is fixed by reloading; other 409 answers keep the form.
      if(response.status===409&&/sudah berubah/.test(data?.error??'')){
        // The typed password and reason leave the page together with the form fields. After a lost answer the change may be the user's own.
        const [title,text]=opened.unsure?['Peran sudah berubah','Kiriman pertama Anda mungkin sudah tersimpan, atau orang lain mengubah peran ini. Muat versi terbaru untuk memeriksanya.']:['Peran sudah diubah orang lain','Tidak ada yang disimpan. Perubahan Anda di sini tidak ikut ke versi terbaru.'];
        f.innerHTML='<div class="rol-form-body"><h2 id="rol-dt" tabindex="-1">'+title+'</h2><p class="ui-field__error rol-err" role="alert">'+text+'</p><p class="rol-text">Pilih Batal jika ingin melihat isian Anda dulu.</p></div><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="button" class="ui-btn ui-btn--primary" data-reload>Muat versi terbaru</button></div>';
        const reload=f.querySelector('[data-reload]');
        reload.onclick=async()=>{
          d.close();
          const before=detail;
          await openRole(target.id);
          // detail changes only when the load succeeded; a failed load shows its own error state.
          if(detail!==before)toast('Versi terbaru dimuat · revisi '+detail.role.revision+'.');
        };
        reload.focus();return;
      }
      show(data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.');
    }catch{opened.unsure=true;show('Server tidak menjawab, jadi belum pasti tersimpan. Ketik kata sandi, lalu coba lagi.');}
    finally{body.password='';button.disabled=false;refocus(button);}
  });
  document.body.append(d);d.showModal();
}

// 5B-1: Tab "Peran per akun" — pemberian peran (msaRoleGrants) dan pembatasan (msaRestrictions) dengan K5.
function renderAccountSearch(){
  root.removeAttribute('aria-busy');detail=null;draft=null;accountView=null;
  const list=accountSearch.results;
  const bodyHtml=list===null?'<p class="rol-note">'+uiIcon('info')+'Cari nama atau username akun untuk melihat atau mengubah pemberian peran dan pembatasannya.</p>'
    :list.length?'<ul class="rol-list">'+list.map(a=>'<li><a class="rol-row" href="#akun/'+encodeURIComponent(a.uid)+'"><span class="ui-disc ui-disc--blue ui-disc--sm" aria-hidden="true">'+uiIcon('user')+'</span><span class="rol-row__body"><strong>'+uiEsc(a.displayName)+'</strong><span>@'+uiEsc(a.username)+' · '+uiEsc(categoryLabel(a.category))+'</span></span>'+uiIcon('chevron-right')+'</a></li>').join('')+'</ul>'
    :stateHtml('Tidak ada akun','Tidak ada akun yang cocok. Coba kata atau kategori lain.');
  root.innerHTML=head('Peran','Pemberian peran per akun · Khusus Superadmin','/')+tabsHtml('accounts')
    +'<search><form id="rol-acc-form" class="rol-acc-form" novalidate><div class="ui-field"><label class="ui-field__label" for="rol-acc-q">Cari akun</label><span class="ui-search">'+uiIcon('search')+'<input id="rol-acc-q" class="ui-input" type="search" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="2" maxlength="120" value="'+uiEsc(accountSearch.q)+'" aria-describedby="rol-acc-hint"></span><p class="ui-field__hint" id="rol-acc-hint">Ketik minimal 2 huruf nama atau username.</p></div>'
    +'<div class="ui-chip-row" role="group" aria-label="Kategori akun">'+CATEGORIES.map(([v,l])=>'<button type="button" class="ui-chip" data-acc-cat="'+v+'" aria-pressed="'+(v===accountSearch.category)+'">'+l+'</button>').join('')+'</div>'
    +'<button type="submit" class="ui-btn ui-btn--primary">Cari akun</button></form></search>'
    +'<div id="rol-acc-results" aria-live="polite">'+bodyHtml+'</div>';
  $('rol-acc-form').addEventListener('submit',e=>{e.preventDefault();void searchAccounts();});
  $('rol-acc-q').addEventListener('input',e=>{accountSearch.q=e.target.value;});
  $('rol-h1')?.focus();
}
async function searchAccounts(){
  const q=accountSearch.q.trim(),host=$('rol-acc-results');
  if(q.length<2){host.innerHTML=stateHtml('Isi pencarian terlalu pendek','Ketik minimal 2 huruf, lalu cari lagi.',{alert:true});$('rol-acc-q').setAttribute('aria-invalid','true');$('rol-acc-q').focus();return;}
  $('rol-acc-q').removeAttribute('aria-invalid');
  const mine=++seq;host.setAttribute('aria-busy','true');host.innerHTML='<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Mencari akun…</p></div>';
  try{
    const {response,data}=await api(API+'/accounts?q='+encodeURIComponent(q)+(accountSearch.category?'&category='+encodeURIComponent(accountSearch.category):''));
    if(mine!==seq)return;host.removeAttribute('aria-busy');
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!Array.isArray(data?.accounts)){host.innerHTML=stateHtml('Akun belum dapat dicari',data?.error??'Server tidak menjawab.',{alert:true,retry:'acc-search'});return;}
    accountSearch.results=data.accounts;renderAccountSearch();$('rol-acc-results')?.scrollIntoView({block:'nearest'});
  }catch{if(mine===seq){host.removeAttribute('aria-busy');host.innerHTML=stateHtml('Akun belum dapat dicari','Server tidak menjawab.',{alert:true,retry:'acc-search'});}}
}
async function openAccount(uid){
  detail=null;draft=null;const mine=++seq;root.setAttribute('aria-busy','true');
  try{
    const {response,data}=await api(API+'/accounts/'+encodeURIComponent(uid));if(mine!==seq)return;
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!data?.account)return failed(response.status===404?'Akun tidak ditemukan':'Data akun gagal dimuat',data?.error??'Server tidak menjawab.',response.status===404?'':'acc-detail');
    accountView=data;renderAccountDetail();
  }catch{if(mine===seq)failed('Data akun gagal dimuat','Server tidak menjawab.','acc-detail');}
}
function grantStatusBadge(g){
  if(g.status!=='active')return '<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Dicabut</span>';
  if(g.expired)return '<span class="ui-badge ui-badge--cancelled">'+uiIcon('clock')+'Kedaluwarsa</span>';
  if(g.staleRevision)return '<span class="ui-badge rol-badge">'+uiIcon('circle-alert')+'Perlu diberikan ulang</span>';
  return '<span class="ui-badge ui-badge--active">'+uiIcon('circle-check')+'Aktif</span>';
}
function renderAccountDetail(){
  root.removeAttribute('aria-busy');
  const {account:a,grants,restrictions}=accountView;
  const activeGrants=grants.filter(g=>g.status==='active'),pastGrants=grants.filter(g=>g.status!=='active');
  const activeRest=restrictions.filter(r=>r.status==='active');
  root.innerHTML=head(a.displayName,'@'+a.username+' · '+categoryLabel(a.category),'#akun')
    +'<div class="rol-actions-inline"><a class="ui-btn ui-btn--secondary" href="/msa-access.html">Buka Akses efektif</a>'
    +(a.active?'<button type="button" class="ui-btn ui-btn--primary" data-act="add-grant">'+uiIcon('plus')+'Berikan peran</button>':'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Akun belum aktif</span>')
    +'<button type="button" class="ui-btn ui-btn--gray" data-act="add-restriction">Tambah pembatasan</button></div>'
    +'<h2 class="rol-group">Pemberian peran ('+activeGrants.length+')</h2>'
    +(activeGrants.length?'<ul class="rol-list rol-grant-list">'+activeGrants.map(g=>'<li class="rol-grant-card"><div class="rol-row__body"><strong>'+uiEsc(g.roleLabel)+'</strong><span>'+uiEsc(g.scopeLabel)+(g.validUntil?' · berakhir '+dayDate(g.validUntil):' · tanpa batas waktu')+'</span>'+(g.reason?'<span class="rol-grant-reason">'+uiEsc(g.reason)+'</span>':'')+'</div><div class="rol-grant-end">'+grantStatusBadge(g)+'<button type="button" class="ui-btn ui-btn--gray" data-revoke-grant="'+uiEsc(g.id)+'">Cabut</button></div></li>').join('')+'</ul>'
      :'<p class="rol-note">'+uiIcon('info')+'Belum ada pemberian peran model baru yang aktif.</p>')
    +(pastGrants.length?'<details class="rol-category"><summary><span>Riwayat pemberian dicabut ('+pastGrants.length+')</span>'+uiIcon('chevron-down')+'</summary><ul class="rol-list">'+pastGrants.slice(0,20).map(g=>'<li class="rol-grant-card"><div class="rol-row__body"><strong>'+uiEsc(g.roleLabel)+'</strong><span>'+uiEsc(g.scopeLabel)+'</span></div>'+grantStatusBadge(g)+'</li>').join('')+'</ul></details>':'')
    +'<h2 class="rol-group">Pembatasan akses ('+activeRest.length+')</h2>'
    +(activeRest.length?'<ul class="rol-list rol-grant-list">'+activeRest.map(r=>'<li class="rol-grant-card"><div class="rol-row__body"><strong>'+uiEsc(r.permissionName)+'</strong><span>'+uiEsc(r.scopeLabel)+(r.validUntil?' · berakhir '+dayDate(r.validUntil):' · tetap berlaku')+'</span><span class="rol-grant-reason">'+uiEsc(r.reason)+'</span></div><div class="rol-grant-end">'+(r.expired?'<span class="ui-badge ui-badge--cancelled">Kedaluwarsa</span>':'<span class="ui-badge ui-badge--cancelled">Dibatasi</span>')+'<button type="button" class="ui-btn ui-btn--gray" data-revoke-rest="'+uiEsc(r.id)+'">Cabut</button></div></li>').join('')+'</ul>'
      :'<p class="rol-note">'+uiIcon('info')+'Tidak ada pembatasan akses aktif pada akun ini.</p>');
  $('rol-h1')?.focus();
}
function openGrantDialog(){
  const a=accountView.account,orgs=accountView.organizations??[],reqId=newReqId(),opener=document.activeElement;
  const grantable=roles.filter(r=>r.status==='active'&&!r.migration&&r.id!=='legacy-admin-pic');
  const d=document.createElement('dialog');d.className='rol-dialog';d.setAttribute('aria-labelledby','rol-dt');
  d.innerHTML='<form class="rol-form" novalidate><div class="rol-form-body"><h2 id="rol-dt" tabindex="-1" autofocus>Berikan peran ke '+uiEsc(a.displayName)+'</h2>'
    +field('Peran','rol-g-role','<select id="rol-g-role" class="ui-select" required>'+grantable.map(r=>'<option value="'+uiEsc(r.id)+'">'+uiEsc(r.label)+(r.builtIn?' (Bawaan)':' (Khusus)')+'</option>').join('')+'</select>')
    +'<div id="rol-g-scope-box">'
    +field('Organisasi','rol-g-org','<select id="rol-g-org" class="ui-select">'+orgs.map(o=>'<option value="'+uiEsc(o.id)+'">'+uiEsc(o.name)+'</option>').join('')+'</select>')
    +'<div id="rol-g-prog-wrap" hidden>'+field('Program (opsional)','rol-g-prog','<select id="rol-g-prog" class="ui-select"><option value="">Seluruh organisasi</option></select>')+'</div>'
    +'</div>'
    +'<div id="rol-g-until-wrap">'+field('Berakhir pada (opsional)','rol-g-until','<input id="rol-g-until" type="date" class="ui-input">','Kosongkan jika tanpa batas waktu.')+'</div>'
    +field('Alasan','rol-reason','<textarea id="rol-reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2"></textarea>','Minimal 5 huruf. Dicatat di audit otorisasi.')
    +field('Kata sandi Anda','rol-password','<input id="rol-password" type="password" class="ui-input" required maxlength="128" autocomplete="current-password">','Ketik ulang kata sandi Superadmin.')
    +'<p class="ui-field__error rol-err" role="alert" hidden></p></div><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">Berikan peran</button></div></form>';
  const syncScope=()=>{
    const rid=$('rol-g-role').value,isPlat=rid==='platform-superadmin',canProg=['supervisor','staff'].includes(rid);
    $('rol-g-scope-box').hidden=isPlat;$('rol-g-until-wrap').hidden=isPlat;
    $('rol-g-prog-wrap').hidden=!canProg;
    if(canProg){
      const org=orgs.find(o=>o.id===$('rol-g-org').value);
      $('rol-g-prog').innerHTML='<option value="">Seluruh organisasi</option>'+(org?.programs??[]).map(p=>'<option value="'+uiEsc(p.id)+'">'+uiEsc(p.name)+'</option>').join('');
    }
  };
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.rol-err'),btn=f.querySelector('[type=submit]'),pw=$('rol-password'),reason=$('rol-reason').value.trim();
    const show=(t,el)=>{err.textContent=t;err.hidden=false;(el??err).focus();};
    err.hidden=true;
    if(reason.length<5)return show('Tulis alasan minimal 5 huruf.',$('rol-reason'));
    if(!pw.value)return show('Ketik kata sandi Anda.',pw);
    const roleId=$('rol-g-role').value,orgId=$('rol-g-org').value,progId=$('rol-g-prog').value;
    const scope=roleId==='platform-superadmin'?{type:'platform'}:progId&&!$('rol-g-prog-wrap').hidden?{type:'program',organizationId:orgId,programId:progId}:{type:'organization',organizationId:orgId};
    let validUntil;
    if(roleId!=='platform-superadmin'&&$('rol-g-until').value){validUntil=Date.parse($('rol-g-until').value+'T23:59:59+07:00');if(!Number.isSafeInteger(validUntil))return show('Tanggal batas waktu tidak valid.',$('rol-g-until'));}
    btn.disabled=true;
    const body={action:'grant',requestId:reqId,roleId,scope,...(validUntil?{validUntil}:{}),expectedAccountRevision:a.accountRevision,expectedIdentityRevision:a.identityRevision,reason,password:pw.value};
    pw.value='';
    try{
      const {response,data}=await api(API+'/accounts/'+encodeURIComponent(a.uid)+'/grants',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      body.password='';
      if(response.ok){d.close();toast('Peran berhasil diberikan.');await openAccount(a.uid);return;}
      if(response.status===403&&data?.code==='reauth-failed')return show(data.error,pw);
      if([401,403].includes(response.status)){d.close();return denied();}
      show(data?.error??'Pemberian peran gagal disimpan.');
    }catch{show('Server tidak menjawab, jadi belum pasti tersimpan. Ketik kata sandi, lalu coba lagi.');}
    finally{body.password='';btn.disabled=false;}
  });
  document.body.append(d);syncScope();
  $('rol-g-role').addEventListener('change',syncScope);$('rol-g-org').addEventListener('change',syncScope);
  d.showModal();
}
function openRevokeDialog({kind,item}){
  const a=accountView.account,reqId=newReqId(),opener=document.activeElement;
  const title=kind==='grant'?'Cabut peran '+item.roleLabel+'?':'Cabut pembatasan '+item.permissionName+'?';
  const d=document.createElement('dialog');d.className='rol-dialog';d.setAttribute('aria-labelledby','rol-dt');
  d.innerHTML='<form class="rol-form" novalidate><div class="rol-form-body"><h2 id="rol-dt" tabindex="-1" autofocus>'+uiEsc(title)+'</h2><p class="rol-text">Akun: '+uiEsc(a.displayName)+' · '+uiEsc(item.scopeLabel)+'</p>'
    +field('Alasan pencabutan','rol-reason','<textarea id="rol-reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2"></textarea>','Minimal 5 huruf. Dicatat di audit otorisasi.')
    +field('Kata sandi Anda','rol-password','<input id="rol-password" type="password" class="ui-input" required maxlength="128" autocomplete="current-password">','Ketik ulang kata sandi Superadmin.')
    +'<p class="ui-field__error rol-err" role="alert" hidden></p></div><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">Cabut sekarang</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.rol-err'),btn=f.querySelector('[type=submit]'),pw=$('rol-password'),reason=$('rol-reason').value.trim();
    const show=(t,el)=>{err.textContent=t;err.hidden=false;(el??err).focus();};
    err.hidden=true;
    if(reason.length<5)return show('Tulis alasan minimal 5 huruf.',$('rol-reason'));
    if(!pw.value)return show('Ketik kata sandi Anda.',pw);
    btn.disabled=true;
    const body=kind==='grant'?{action:'revoke',requestId:reqId,grantId:item.id,expectedRevision:item.revision,reason,password:pw.value}:{action:'revoke',requestId:reqId,restrictionId:item.id,expectedRevision:item.revision,reason,password:pw.value};
    pw.value='';
    try{
      const {response,data}=await api(API+'/accounts/'+encodeURIComponent(a.uid)+'/'+(kind==='grant'?'grants':'restrictions'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      body.password='';
      if(response.ok){d.close();toast(kind==='grant'?'Peran dicabut.':'Pembatasan dicabut.');await openAccount(a.uid);return;}
      if(response.status===403&&data?.code==='reauth-failed')return show(data.error,pw);
      if([401,403].includes(response.status)){d.close();return denied();}
      show(data?.error??'Pencabutan belum tersimpan.');
    }catch{show('Server tidak menjawab, jadi belum pasti tersimpan. Ketik kata sandi, lalu coba lagi.');}
    finally{body.password='';btn.disabled=false;}
  });
  document.body.append(d);d.showModal();
}
function openRestrictionDialog(){
  const a=accountView.account,orgs=accountView.organizations??[],reqId=newReqId(),opener=document.activeElement;
  const restrictable=catalog.filter(p=>p.selectable);
  const d=document.createElement('dialog');d.className='rol-dialog';d.setAttribute('aria-labelledby','rol-dt');
  d.innerHTML='<form class="rol-form" novalidate><div class="rol-form-body"><h2 id="rol-dt" tabindex="-1" autofocus>Tambah pembatasan untuk '+uiEsc(a.displayName)+'</h2><p class="rol-text">Pembatasan selalu menang atas peran dan tetap berlaku walau akun diperbarui.</p>'
    +field('Izin yang dibatasi','rol-r-perm','<select id="rol-r-perm" class="ui-select" required>'+restrictable.map(p=>'<option value="'+uiEsc(p.code)+'">'+uiEsc(p.name)+' ('+uiEsc(p.category)+')</option>').join('')+'</select>')
    +field('Organisasi','rol-r-org','<select id="rol-r-org" class="ui-select">'+orgs.map(o=>'<option value="'+uiEsc(o.id)+'">'+uiEsc(o.name)+'</option>').join('')+'</select>')
    +field('Berakhir pada (opsional)','rol-r-until','<input id="rol-r-until" type="date" class="ui-input">','Kosongkan jika tetap berlaku sampai dicabut.')
    +field('Alasan pembatasan','rol-reason','<textarea id="rol-reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2"></textarea>','Minimal 5 huruf. Ditampilkan pada Akses efektif.')
    +field('Kata sandi Anda','rol-password','<input id="rol-password" type="password" class="ui-input" required maxlength="128" autocomplete="current-password">','Ketik ulang kata sandi Superadmin.')
    +'<p class="ui-field__error rol-err" role="alert" hidden></p></div><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">Simpan pembatasan</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.rol-err'),btn=f.querySelector('[type=submit]'),pw=$('rol-password'),reason=$('rol-reason').value.trim();
    const show=(t,el)=>{err.textContent=t;err.hidden=false;(el??err).focus();};
    err.hidden=true;
    if(reason.length<5)return show('Tulis alasan minimal 5 huruf.',$('rol-reason'));
    if(!pw.value)return show('Ketik kata sandi Anda.',pw);
    let validUntil;
    if($('rol-r-until').value){validUntil=Date.parse($('rol-r-until').value+'T23:59:59+07:00');if(!Number.isSafeInteger(validUntil))return show('Tanggal batas waktu tidak valid.',$('rol-r-until'));}
    btn.disabled=true;
    const body={action:'add',requestId:reqId,permission:$('rol-r-perm').value,scope:{type:'organization',organizationId:$('rol-r-org').value},...(validUntil?{validUntil}:{}),reason,password:pw.value};
    pw.value='';
    try{
      const {response,data}=await api(API+'/accounts/'+encodeURIComponent(a.uid)+'/restrictions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      body.password='';
      if(response.ok){d.close();toast('Pembatasan disimpan.');await openAccount(a.uid);return;}
      if(response.status===403&&data?.code==='reauth-failed')return show(data.error,pw);
      if([401,403].includes(response.status)){d.close();return denied();}
      show(data?.error??'Pembatasan belum tersimpan.');
    }catch{show('Server tidak menjawab, jadi belum pasti tersimpan. Ketik kata sandi, lalu coba lagi.');}
    finally{body.password='';btn.disabled=false;}
  });
  document.body.append(d);d.showModal();
}

async function route(){
  if(location.hash==='#akun'){if(!catalog.length&&!await loadList())return;renderAccountSearch();return;}
  const acc=/^#akun\/([A-Za-z0-9_-]{1,128})$/.exec(location.hash);
  if(acc){if(!catalog.length&&!await loadList())return;await openAccount(decodeURIComponent(acc[1]));return;}
  const match=/^#peran\/([a-z0-9-]{3,48}|baru)$/.exec(location.hash);
  if(!match){if(await loadList())renderList();$('rol-h1')?.focus();return;}
  if(!catalog.length&&!await loadList())return;
  await openRole(decodeURIComponent(match[1]));
}
root.addEventListener('click',async e=>{
  if(e.target.closest('a[href="#"]')){e.preventDefault();return backToList();}
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.perm&&!t.disabled)return toggle(t);
  if(t.dataset.template&&detail?.isNew){
    const tpl=templates.find(x=>x.id===t.dataset.template);if(!tpl)return;
    draft={label:tpl.label,description:tpl.description,status:'active',permissions:new Set(tpl.permissions)};
    renderEditor();toast('Templat "'+tpl.label+'" dimuat ke draf.');return;
  }
  if(t.dataset.restore&&detail&&!detail.isNew){
    const h=(detail.history??[]).find(x=>String(x.revision)===t.dataset.restore);if(!h)return;
    draft={label:h.label??detail.role.label,description:h.description??'',status:h.status??'active',permissions:new Set((h.permissions??[]).filter(p=>catalog.some(c=>c.code===p&&c.selectable)))};
    renderEditor();toast('Revisi '+h.revision+' dimuat ke draf. Tekan Simpan untuk membuat revisi baru.');return;
  }
  if(t.dataset.accCat!==undefined){accountSearch.category=t.dataset.accCat;root.querySelectorAll('[data-acc-cat]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.accCat===accountSearch.category)));return;}
  if(t.dataset.revokeGrant&&accountView){const item=accountView.grants.find(g=>g.id===t.dataset.revokeGrant);if(item)openRevokeDialog({kind:'grant',item});return;}
  if(t.dataset.revokeRest&&accountView){const item=accountView.restrictions.find(r=>r.id===t.dataset.revokeRest);if(item)openRevokeDialog({kind:'restriction',item});return;}
  const act=t.dataset.act;
  if(act==='create'){pendingClone=null;location.hash='#peran/baru';return;}
  if(act==='duplicate'&&detail?.role){
    const selSet=new Set(catalog.filter(c=>c.selectable).map(c=>c.code));
    const kept=detail.role.permissions.filter(p=>selSet.has(p));
    const skipped=detail.role.permissions.length-kept.length;
    pendingClone={label:('Salinan '+detail.role.label).slice(0,60),description:detail.role.description??'',permissions:kept,note:skipped?'Menyalin '+kept.length+' izin organisasi ('+skipped+' izin sistem/platform tidak tersedia untuk peran khusus).':'Menyalin izin dari "'+detail.role.label+'". Sesuaikan lalu simpan.'};
    location.hash='#peran/baru';return;
  }
  if(act==='add-grant'&&accountView)return openGrantDialog();
  if(act==='add-restriction'&&accountView)return openRestrictionDialog();
  if(act==='acc-search')return void searchAccounts();
  if(act==='list'||act==='role'||act==='acc-detail')return void route();
  if(act==='reset'){
    if(!await msaConfirm('Urungkan perubahan?','Semua perubahan yang belum disimpan akan hilang.','Urungkan'))return;
    const r=detail.role;
    draft={label:r.label,description:r.description??'',status:r.status,permissions:new Set(r.permissions)};
    return renderEditor();
  }
  if(act==='status'){
    draft.status=draft.status==='active'?'archived':'active';
    const archive=draft.status==='archived';
    t.textContent=archive?'Aktifkan kembali peran':'Arsipkan peran';
    t.nextElementSibling.textContent=statusHint();
    updateBar();t.scrollIntoView({block:'nearest'});return;
  }
  if(act==='save')return openSave();
});
// A visible save bar means unsaved changes; a page hidden by an ended session never blocks leaving.
const unsaved=()=>Boolean(root.querySelector('.rol-savebar')?.getClientRects().length);
const discard=()=>{const bar=root.querySelector('.rol-savebar');if(bar)bar.hidden=true;};
// The editor URL stays while asking, so a save in flight still matches its role.
window.addEventListener('hashchange',async e=>{
  if(await mayLeave(e,unsaved,discard,()=>msaConfirm('Tinggalkan halaman ini?','Perubahan yang belum disimpan akan hilang.','Tinggalkan')))void route();
});
window.addEventListener('beforeunload',e=>{if(unsaved())e.preventDefault();});
window.addEventListener('msa-session-ended',discard);
void resumeMsaSession(()=>route(),{onDenied:()=>denied()});

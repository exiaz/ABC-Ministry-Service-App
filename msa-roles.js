import {backToList,msaConfirm,msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Peran dan izin peran (khusus Superadmin, R10). Daftar, jumlah akun dan izin dipakai apa adanya dari server;
// menyembunyikan halaman bukan kontrol akses: server memeriksa Superadmin dan kata sandi pada setiap simpan.
const root=document.getElementById('roles-root'),API='/api/portal/roles';
let roles=[],catalog=[],detail=null,draft=null,seq=0,find='';
const $=id=>document.getElementById(id);
const date=v=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(v);
const people=(n,capped)=>capped?'200+ akun':n+' akun';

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
  root.removeAttribute('aria-busy');detail=null;draft=null;
  const sections=[['Peran khusus',roles.filter(r=>r.editable)],['Hanya baca',roles.filter(r=>!r.editable)]];
  root.innerHTML=head('Peran',roles.length+' peran · Khusus Superadmin','/')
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
    roles=data.roles;catalog=data.catalog;return true;
  }catch{if(mine===seq)failed('Peran gagal dimuat','Server tidak menjawab. Tidak ada yang berubah.','list');return false;}
}

const fresh=()=>'peran-'+[...crypto.getRandomValues(new Uint8Array(4))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function openRole(id){
  if(id==='baru'){
    detail={role:{id:fresh(),label:'',description:'',status:'active',revision:0,permissions:[],editable:true,builtIn:false},memberCount:0,history:[],isNew:true};
    draft={label:'',description:'',status:'active',permissions:new Set()};return renderEditor();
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
  root.innerHTML=head(title,sub,'#')
    +(locked?'<p class="rol-note">'+uiIcon('lock')+'Izin peran ini dilindungi sistem dan tidak bisa diubah di sini.</p>'
      :'<details class="rol-profile"'+(detail.isNew?' open':'')+'><summary>Nama dan deskripsi'+uiIcon('chevron-down')+'</summary><div class="rol-fields"><div class="ui-field"><label class="ui-field__label" for="rol-label">Nama peran</label><input id="rol-label" aria-describedby="rol-label-error" class="ui-input" maxlength="60" autocomplete="off" required value="'+uiEsc(draft.label)+'"><p id="rol-label-error" class="ui-field__error" role="alert" hidden>Isi nama peran dulu.</p></div>'
      +'<div class="ui-field"><label class="ui-field__label" for="rol-desc">Deskripsi <span class="rol-optional">(opsional)</span></label><input id="rol-desc" class="ui-input" maxlength="160" autocomplete="off" value="'+uiEsc(draft.description)+'"></div></div>'
      +'<p class="rol-note">'+uiIcon('info')+'Peran khusus berlaku di tingkat organisasi. Izin sistem, platform dan perangkat tidak tersedia untuk peran khusus.</p></details>')
    +'<div class="rol-heading"><h2>Izin</h2><span id="rol-count"></span></div>'
    +(groups.size?'<div class="rol-tools">'+searchBox('Cari izin')+(locked?'':'<select id="rol-filter" class="ui-select" aria-label="Saring izin"><option value="">Semua izin</option><option value="active">Aktif</option><option value="changed">Diubah</option></select>')+'</div>':'')
    +[...groups].map(([name,rows])=>'<details class="rol-category"><summary><span>'+uiEsc(name)+'</span><span class="rol-tally"></span>'+uiIcon('chevron-down')+'</summary><ul class="rol-perms">'+rows.join('')+'</ul></details>').join('')
    +(groups.size?noMatch:'<p>Peran ini tidak memiliki izin.</p>')
    +(!locked&&!detail.isNew?'<div class="rol-archive"><button type="button" class="ui-btn ui-btn--gray" data-act="status">'+(draft.status==='active'?'Arsipkan peran':'Aktifkan kembali peran')+'</button><p class="ui-field__hint">'+statusHint()+'</p></div>':'')
    +(detail.history?.length?'<h2 class="ui-group-label rol-group">Riwayat</h2><ol class="ui-timeline rol-history">'+detail.history.map((h,i)=>'<li class="ui-timeline__item'+(i===0?' ui-timeline__item--current':'')+'"><span class="ui-timeline__title">Revisi '+h.revision+' · '+uiEsc(h.actorName)+'</span><span class="ui-timeline__meta">'+date(h.at)+' · +'+h.added.length+' / −'+h.removed.length+' izin'+(h.status==='archived'?' · diarsipkan':'')+'</span><span class="ui-timeline__meta">'+uiEsc(h.reason)+'</span></li>').join('')+'</ol>':'')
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
  const impact=detail.isNew?'Peran baru belum dipegang akun mana pun.':'Berlaku langsung untuk '+people(detail.memberCount,detail.memberCountCapped)+' yang memegang peran ini.';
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
        // A new role changes the hash (hashchange reloads); an edited role reloads here.
        if(location.hash!==target){catalog=[];location.hash=target;}else if(await loadList())await openRole(data.id);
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
    finally{body.password='';button.disabled=false;}
  });
  document.body.append(d);d.showModal();
}

async function route(){
  const match=/^#peran\/([a-z0-9-]{3,48}|baru)$/.exec(location.hash);
  if(!match){if(await loadList())renderList();$('rol-h1')?.focus();return;}
  if(!catalog.length&&!await loadList())return;
  await openRole(decodeURIComponent(match[1]));
}
root.addEventListener('click',async e=>{
  if(e.target.closest('a[href="#"]')){e.preventDefault();return backToList();}
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.perm&&!t.disabled)return toggle(t);
  const act=t.dataset.act;
  if(act==='create'){location.hash='#peran/baru';return;}
  if(act==='list'||act==='role')return void route();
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
let asking=false;
window.addEventListener('hashchange',async e=>{
  if(unsaved()){
    // Stay on the editor URL while asking, so a save in flight still matches its role.
    const list=!location.hash;
    history.pushState(list?{fromList:true}:null,'',e.oldURL);
    if(asking)return;
    asking=true;
    const leave=await msaConfirm('Tinggalkan halaman ini?','Perubahan yang belum disimpan akan hilang.','Tinggalkan');
    asking=false;
    if(!leave)return;
    // The list is the step below the editor: go back to it, so it is not in the history twice.
    if(list){root.querySelector('.rol-savebar').hidden=true;history.back();return;}
    history.replaceState(null,'',e.newURL);
  }
  void route();
});
window.addEventListener('beforeunload',e=>{if(unsaved())e.preventDefault();});
window.addEventListener('msa-session-ended',()=>{const bar=root.querySelector('.rol-savebar');if(bar)bar.hidden=true;});
void resumeMsaSession(()=>route(),{onDenied:()=>denied()});

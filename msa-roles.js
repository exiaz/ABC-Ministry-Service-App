import {msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Peran dan izin peran (khusus Superadmin, R10). Daftar, jumlah akun dan izin dipakai apa adanya dari server;
// menyembunyikan halaman bukan kontrol akses: server memeriksa Superadmin dan kata sandi pada setiap simpan.
const root=document.getElementById('roles-root'),API='/api/portal/roles';
let roles=[],catalog=[],detail=null,draft=null,seq=0;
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

function renderList(){
  root.removeAttribute('aria-busy');detail=null;draft=null;
  root.innerHTML=head('Peran','Khusus Superadmin · izin tetap diperiksa server','/')
    +'<div class="rol-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="create">'+uiIcon('plus')+'Buat peran</button></div>'
    +'<ul class="rol-list">'+roles.map(r=>'<li><a class="rol-row" href="#peran/'+encodeURIComponent(r.id)+'"><span class="ui-disc ui-disc--'+(r.builtIn?'dark':'blue')+' ui-disc--sm" aria-hidden="true">'+uiIcon(r.builtIn?'shield':'key')+'</span><span class="rol-row__body"><strong>'+uiEsc(r.label)+'</strong><span>'+people(r.memberCount,r.memberCountCapped)+' · '+r.permissionCount+' izin</span></span><span class="rol-row__tags">'+badge(r)+archived(r)+'</span>'+uiIcon('chevron-right')+'</a></li>').join('')+'</ul>';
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
function renderEditor(){
  root.removeAttribute('aria-busy');
  const r=detail.role,locked=!r.editable,groups=new Map();
  catalog.forEach((p,i)=>{if(locked?!r.permissions.includes(p.code):!p.selectable)return;const g=groups.get(p.category)??[];g.push(permRow(p,i,locked));groups.set(p.category,g);});
  const title=detail.isNew?'Peran baru':r.label;
  const sub=locked?(r.builtIn?'Peran bawaan · hanya bisa dilihat':'Peran migrasi · hanya bisa dilihat'):people(detail.memberCount,detail.memberCountCapped)+' memegang peran ini';
  root.innerHTML=head(title,sub,'#')
    +(locked?'<p class="rol-note">'+uiIcon('lock')+'Izin peran ini dilindungi sistem dan tidak bisa diubah di sini.</p>'
      :'<div class="rol-fields"><div class="ui-field"><label class="ui-field__label" for="rol-label">Nama peran</label><input id="rol-label" class="ui-input" maxlength="60" autocomplete="off" required value="'+uiEsc(draft.label)+'"></div>'
      +'<div class="ui-field"><label class="ui-field__label" for="rol-desc">Deskripsi <span class="rol-optional">(opsional)</span></label><input id="rol-desc" class="ui-input" maxlength="160" autocomplete="off" value="'+uiEsc(draft.description)+'"></div></div>'
      +'<p class="rol-note">'+uiIcon('info')+'Peran khusus berlaku di tingkat organisasi. Izin sistem, platform dan perangkat tidak tersedia untuk peran khusus.</p>')
    +[...groups].map(([name,rows])=>'<h2 class="ui-group-label rol-group">'+uiEsc(name)+'</h2><ul class="rol-perms">'+rows.join('')+'</ul>').join('')
    +(!locked&&!detail.isNew?'<div class="rol-archive"><button type="button" class="ui-btn ui-btn--gray" data-act="status">'+(draft.status==='active'?'Arsipkan peran':'Aktifkan kembali peran')+'</button><p class="ui-field__hint">'+(draft.status==='active'?'Peran yang diarsipkan langsung berhenti berlaku untuk semua pemegangnya. Peran tidak dihapus.':'Peran ini akan diarsipkan saat disimpan.')+'</p></div>':'')
    +(detail.history?.length?'<h2 class="ui-group-label rol-group">Riwayat</h2><ol class="ui-timeline rol-history">'+detail.history.map((h,i)=>'<li class="ui-timeline__item'+(i===0?' ui-timeline__item--current':'')+'"><span class="ui-timeline__title">Revisi '+h.revision+' · '+uiEsc(h.actorName)+'</span><span class="ui-timeline__meta">'+date(h.at)+' · +'+h.added.length+' / −'+h.removed.length+' izin'+(h.status==='archived'?' · diarsipkan':'')+'</span><span class="ui-timeline__meta">'+uiEsc(h.reason)+'</span></li>').join('')+'</ol>':'')
    +(locked?'':'<div class="ui-savebar rol-savebar"><p class="rol-sum" id="rol-sum" aria-live="polite">'+summaryText()+'</p><button type="button" class="ui-btn ui-btn--primary" data-act="save">Simpan</button></div>');
  $('rol-label')?.addEventListener('input',e=>{draft.label=e.target.value;$('rol-sum').innerHTML=summaryText();});
  $('rol-desc')?.addEventListener('input',e=>{draft.description=e.target.value;$('rol-sum').innerHTML=summaryText();});
  $('rol-h1').focus();
}
function toggle(button){
  const code=button.dataset.perm,on=!draft.permissions.has(code);
  on?draft.permissions.add(code):draft.permissions.delete(code);
  button.setAttribute('aria-checked',String(on));button.querySelector('.rol-switch__state').textContent=on?'Aktif':'Nonaktif';
  $('rol-sum').innerHTML=summaryText();
}
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
function openSave(){
  const c=changes(),label=draft.label.trim();
  // Freeze the target and the payload now: a later hash change must not redirect this save.
  const target={id:detail.role.id,revision:detail.role.revision},payload={label,description:draft.description.trim(),permissions:[...draft.permissions],status:draft.status};
  if(!label){toast('Isi nama peran dulu.');$('rol-label')?.focus();return;}
  if(!c.total){toast('Belum ada perubahan untuk disimpan.');return;}
  const impact=detail.isNew?'Peran baru belum dipegang akun mana pun.':'Berlaku langsung untuk '+people(detail.memberCount,detail.memberCountCapped)+' yang memegang peran ini.';
  const delegation=c.perms.includes('assignments:manage')?'<p class="rol-text">Penugasan yang diberikan pemegang peran ini bisa ikut berhenti atau berlaku lagi, karena izin Kelola penugasan berubah.</p>':'';
  const opener=document.activeElement;
  const d=document.createElement('dialog');d.className='rol-dialog';d.setAttribute('aria-labelledby','rol-dt');
  d.innerHTML='<form class="rol-form" novalidate><h2 id="rol-dt" tabindex="-1">Simpan peran '+uiEsc(label)+'?</h2><p class="rol-text">'+uiEsc(impact)+'</p>'+delegation
    +field('Alasan perubahan','rol-reason','<textarea id="rol-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3" aria-describedby="rol-reason-hint"></textarea>','Minimal 5 huruf. Alasan dicatat di riwayat peran.')
    +field('Kata sandi Anda','rol-password','<input id="rol-password" name="password" type="password" class="ui-input" required maxlength="128" autocomplete="current-password" aria-describedby="rol-password-hint">','Ketik ulang kata sandi untuk mengonfirmasi perubahan izin.')
    +'<p class="ui-field__error rol-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">Simpan perubahan</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  const from=location.hash,leave=()=>d.close();window.addEventListener('hashchange',leave);
  d.addEventListener('close',()=>{window.removeEventListener('hashchange',leave);d.remove();if(opener?.isConnected)opener.focus();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.rol-err'),button=f.querySelector('[type=submit]'),pw=$('rol-password'),reason=$('rol-reason').value.trim();
    const show=text=>{err.textContent=text;err.hidden=false;};
    err.hidden=true;
    if(reason.length<5){show('Tulis alasan minimal 5 huruf.');$('rol-reason').focus();return;}
    if(!pw.value){show('Ketik kata sandi Anda.');pw.focus();return;}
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
        const target='#peran/'+encodeURIComponent(data.id);
        // A new role changes the hash (hashchange reloads); an edited role reloads here.
        if(location.hash!==target){catalog=[];location.hash=target;}else if(await loadList())await openRole(data.id);
        return;
      }
      if(response.status===403&&data?.code==='reauth-failed'){show(data.error);pw.focus();return;}
      if([401,403].includes(response.status)){d.close();return denied();}
      show(data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.');
    }catch{show('Server tidak menjawab. Tidak ada yang berubah.');}
    finally{body.password='';button.disabled=false;}
  });
  document.body.append(d);d.showModal();$('rol-reason').focus();
}

async function route(){
  const match=/^#peran\/([a-z0-9-]{3,48}|baru)$/.exec(location.hash);
  if(!match){if(await loadList())renderList();$('rol-h1')?.focus();return;}
  if(!catalog.length&&!await loadList())return;
  await openRole(decodeURIComponent(match[1]));
}
root.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.perm)return toggle(t);
  const act=t.dataset.act;
  if(act==='create'){location.hash='#peran/baru';return;}
  if(act==='list'||act==='role')return void route();
  if(act==='status'){draft.status=draft.status==='active'?'archived':'active';const y=scrollY;renderEditor();scrollTo(0,y);return;}
  if(act==='save')return openSave();
});
window.addEventListener('hashchange',()=>void route());
void resumeMsaSession(()=>route(),{onDenied:()=>denied()});

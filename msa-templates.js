import {msaActiveOrganization,msaConflictText,msaFetch,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// 5D Katalog templat terkonfigurasi per organisasi.
// ID internal templat tetap (immutable) dan templat hanya diarsipkan, tidak pernah dihapus.
const root=document.getElementById('templates-root');
let org='',orgName='',canWrite=false,kinds=[],templates=[],activeKind='inventory-category',showArchived=false,seq=0;
const newReqId=()=>typeof crypto?.randomUUID==='function'?crypto.randomUUID():'req-'+Date.now()+'-'+Math.random().toString(16).slice(2,10);
const baseUrl=()=>'/api/stage9a/organizations/'+encodeURIComponent(org)+'/templates';
const CHANNELS={whatsapp:'WhatsApp',email:'Email',any:'WhatsApp / Email'};
const SCOPES={event:'Pelayanan',inventory:'Gudang / Inventaris',loan:'Peminjaman barang'};
const TPL_ID=/^[a-z][a-z0-9-]{2,47}$/;
const slugify=v=>{
  const s=String(v??'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48);
  return /^[a-z]/.test(s)?s:s?'t-'+s.slice(0,46):'';
};

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
function toast(text){
  document.querySelector('.tpl-toast')?.remove();
  const t=document.createElement('div');t.className='tpl-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}
function failText(response,data){
  if(response.status===403)return 'Akun Anda tidak memiliki izin untuk mengubah templat.';
  if(response.status===409)return msaConflictText(data?.error);
  return data?.error??'Perubahan templat belum tersimpan. Periksa isian lalu coba lagi.';
}
const badge=active=>'<span class="ui-badge ui-badge--'+(active?'published':'cancelled')+'">'+uiIcon(active?'circle-check':'ban')+(active?'Aktif':'Diarsipkan')+'</span>';
const headHtml=()=>'<header class="tpl-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="tpl-title"><h1 id="tpl-h1" tabindex="-1">Templat &amp; katalog</h1><p>'+uiEsc(orgName||'Organisasi aktif')+(canWrite?' · Dapat dikelola':' · Hanya baca')+'</p></div></header>';
const stateHtml=(title,text,{alert=false,retry}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="'+retry+'">Coba lagi</button>':'')+'</div>';
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state tpl-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Akses katalog templat ditolak</h1><p class="ui-state__text">Akun Anda tidak memiliki izin untuk membuka katalog templat pada organisasi ini.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}

function renderCardBody(t){
  const c=t.config??{};
  if(t.kind==='inventory-category'){
    const attrs=Array.isArray(c.attributes)?c.attributes:[];
    return '<div class="tpl-body"><div class="tpl-card__meta"><span>Atribut barang</span></div>'
      +(attrs.length?'<ul class="tpl-tags">'+attrs.map(a=>'<li class="tpl-tag">'+uiEsc(a)+'</li>').join('')+'</ul>':'<p class="tpl-hint">Tidak ada atribut tambahan.</p>')+'</div>';
  }
  if(t.kind==='receipt-category'){
    return '<div class="tpl-body"><div class="tpl-card__meta"><span>Catatan bukti bawaan</span></div><p class="tpl-msg">'
      +uiEsc(c.defaultProofNote||'Tidak ada catatan bukti bawaan.')+'</p></div>';
  }
  if(t.kind==='communication-template'){
    return '<div class="tpl-body"><div class="tpl-card__meta"><span class="ui-badge ui-badge--active">'+uiIcon('mail')+uiEsc(CHANNELS[c.channel]??c.channel)+'</span>'
      +(c.subject?'<span>Subjek: <strong>'+uiEsc(c.subject)+'</strong></span>':'')+'</div>'
      +'<p class="tpl-msg">'+uiEsc(c.body??'')+'</p></div>';
  }
  const items=Array.isArray(c.items)?c.items:[];
  return '<div class="tpl-body"><div class="tpl-card__meta"><span class="ui-badge ui-badge--active">'+uiIcon('clipboard-check')+uiEsc(SCOPES[c.scope]??c.scope)+'</span><span>'+items.length+' butir</span></div>'
    +'<ol class="tpl-steps">'+items.map(i=>'<li>'+uiEsc(i)+'</li>').join('')+'</ol></div>';
}

function render(){
  root.removeAttribute('aria-busy');
  const currentKind=kinds.find(k=>k.id===activeKind)??kinds[0];
  if(currentKind)activeKind=currentKind.id;
  const visible=templates.filter(t=>t.kind===activeKind&&(showArchived||t.status==='active'));
  root.innerHTML=headHtml()
    +'<p class="tpl-note">'+uiIcon('info')+'<span>ID internal templat tetap agar catatan lama tidak rusak. Templat yang tidak lagi dipakai cukup diarsipkan dan dapat diaktifkan kembali.</span></p>'
    +'<div class="ui-tabs" role="tablist" aria-label="Jenis templat">'
    +kinds.map(k=>{
      const count=templates.filter(t=>t.kind===k.id&&t.status==='active').length;
      return '<button type="button" role="tab" class="ui-tab" data-kind="'+uiEsc(k.id)+'" aria-selected="'+(k.id===activeKind)+'">'+uiEsc(k.label)+' <span class="ui-tab__count">('+count+')</span></button>';
    }).join('')+'</div>'
    +(currentKind?'<p class="tpl-hint">'+uiEsc(currentKind.hint)+'</p>':'')
    +'<div class="tpl-toolbar"><div class="tpl-filters" role="group" aria-label="Filter status">'
    +'<button type="button" class="ui-chip" data-filter="active" aria-pressed="'+(!showArchived)+'">Aktif saja</button>'
    +'<button type="button" class="ui-chip" data-filter="all" aria-pressed="'+showArchived+'">Semua (termasuk arsip)</button>'
    +'</div>'+(canWrite?'<button type="button" class="ui-btn ui-btn--primary" data-act="add">'+uiIcon('plus')+'Tambah templat</button>':'')+'</div>'
    +(visible.length?'<ul class="tpl-list">'+visible.map(t=>{
      const on=t.status==='active';
      return '<li class="tpl-card'+(on?'':' tpl-card--archived')+'">'
        +'<div class="tpl-card__top"><div class="tpl-card__head"><h2 class="tpl-card__title">'+uiEsc(t.label)+'</h2>'
        +'<div class="tpl-card__meta"><span class="tpl-id">ID: '+uiEsc(t.id)+'</span><span>Urutan '+t.order+'</span><span>Revisi '+t.revision+'</span></div></div>'+badge(on)+'</div>'
        +(t.description?'<p class="tpl-card__desc">'+uiEsc(t.description)+'</p>':'')
        +renderCardBody(t)
        +'<div class="tpl-actions">'
        +(t.kind==='communication-template'?'<button type="button" class="ui-btn ui-btn--secondary" data-act="copy" data-id="'+uiEsc(t.id)+'">'+uiIcon('copy')+'Salin teks</button>':'')
        +(canWrite?'<button type="button" class="ui-btn ui-btn--gray" data-act="edit" data-id="'+uiEsc(t.id)+'">'+uiIcon('pencil')+'Ubah</button>'
          +'<button type="button" class="ui-btn ui-btn--gray" data-act="'+(on?'archive':'reactivate')+'" data-id="'+uiEsc(t.id)+'">'+(on?'Arsipkan':'Aktifkan kembali')+'</button>':'')
        +'</div></li>';
    }).join('')+'</ul>':stateHtml('Belum ada templat pada kategori ini',canWrite?'Tambahkan templat pertama untuk kategori ini dengan tombol Tambah templat.':'Belum ada templat aktif yang tersedia untuk kategori ini.'));
}

function kindFields(kind,existing){
  const c=existing?.config??{};
  if(kind==='inventory-category'){
    const val=Array.isArray(c.attributes)?c.attributes.join('\n'):'';
    return '<div class="ui-field"><label class="ui-field__label" for="tpl-attrs">Atribut tambahan (opsional)</label>'
      +'<textarea id="tpl-attrs" name="attributes" class="ui-textarea" rows="4" aria-describedby="tpl-attrs-hint">'+uiEsc(val)+'</textarea>'
      +'<p class="ui-field__hint" id="tpl-attrs-hint">Satu baris per atribut, maksimal 10 butir (contoh: Daya, Kabel, Ukuran).</p></div>';
  }
  if(kind==='receipt-category'){
    return '<div class="ui-field"><label class="ui-field__label" for="tpl-proof">Catatan bukti bawaan (opsional)</label>'
      +'<input id="tpl-proof" name="defaultProofNote" class="ui-input" maxlength="120" value="'+uiEsc(c.defaultProofNote??'')+'" aria-describedby="tpl-proof-hint">'
      +'<p class="ui-field__hint" id="tpl-proof-hint">Petunjuk singkat jenis bukti yang diharapkan (maks. 120 huruf).</p></div>';
  }
  if(kind==='communication-template'){
    const ch=c.channel??'whatsapp';
    return '<fieldset class="tpl-fieldset"><legend class="ui-field__label">Kanal komunikasi</legend>'
      +Object.entries(CHANNELS).map(([id,label])=>'<label class="tpl-radio"><input type="radio" name="channel" value="'+id+'"'+(ch===id?' checked':'')+'><span>'+uiEsc(label)+'</span></label>').join('')
      +'</fieldset>'
      +'<div class="ui-field"><label class="ui-field__label" for="tpl-subject">Subjek (opsional)</label>'
      +'<input id="tpl-subject" name="subject" class="ui-input" maxlength="120" value="'+uiEsc(c.subject??'')+'"></div>'
      +'<div class="ui-field"><label class="ui-field__label" for="tpl-body">Isi pesan</label>'
      +'<textarea id="tpl-body" name="body" class="ui-textarea" rows="5" required maxlength="800" aria-describedby="tpl-body-hint">'+uiEsc(c.body??'')+'</textarea>'
      +'<p class="ui-field__hint" id="tpl-body-hint">1–800 karakter. Dapat memakai penanda {nama}, {pelayanan}, {tanggal}, {jam}, {lokasi}. Templat tidak mengirim pesan otomatis.</p></div>';
  }
  const sc=c.scope??'event';
  const lines=Array.isArray(c.items)?c.items.join('\n'):'';
  return '<fieldset class="tpl-fieldset"><legend class="ui-field__label">Cakupan checklist</legend>'
    +Object.entries(SCOPES).map(([id,label])=>'<label class="tpl-radio"><input type="radio" name="scope" value="'+id+'"'+(sc===id?' checked':'')+'><span>'+uiEsc(label)+'</span></label>').join('')
    +'</fieldset>'
    +'<div class="ui-field"><label class="ui-field__label" for="tpl-items">Butir checklist</label>'
    +'<textarea id="tpl-items" name="items" class="ui-textarea" rows="6" required aria-describedby="tpl-items-hint">'+uiEsc(lines)+'</textarea>'
    +'<p class="ui-field__hint" id="tpl-items-hint">Satu baris per butir (1–30 butir, masing-masing 1–120 huruf).</p></div>';
}

function readConfig(kind,form){
  const fd=new FormData(form);
  if(kind==='inventory-category'){
    const attributes=String(fd.get('attributes')??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(attributes.length>10)return {error:'Atribut maksimal 10 butir.',focus:'tpl-attrs'};
    return {config:{attributes}};
  }
  if(kind==='receipt-category')return {config:{defaultProofNote:String(fd.get('defaultProofNote')??'').trim()}};
  if(kind==='communication-template'){
    const body=String(fd.get('body')??'').trim();
    if(!body)return {error:'Isi templat pesan wajib diisi.',focus:'tpl-body'};
    return {config:{channel:String(fd.get('channel')??'whatsapp'),subject:String(fd.get('subject')??'').trim(),body}};
  }
  const items=String(fd.get('items')??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(items.length<1||items.length>30)return {error:'Butir checklist harus antara 1 sampai 30 baris.',focus:'tpl-items'};
  return {config:{scope:String(fd.get('scope')??'event'),items}};
}

function openEditor(existing){
  const isNew=!existing,kind=existing?.kind??activeKind,opener=document.activeElement,requestId=newReqId();
  const nextOrder=templates.filter(t=>t.kind===kind).reduce((m,x)=>Math.max(m,x.order??0),0)+1;
  let idTouched=false,unsure=false;
  const d=document.createElement('dialog');d.className='tpl-dialog';d.setAttribute('aria-labelledby','tpl-dt');
  d.innerHTML='<form class="tpl-form" novalidate><h2 id="tpl-dt" tabindex="-1">'+(isNew?'Tambah templat baru':'Ubah templat')+'</h2>'
    +(isNew
      ?'<div class="ui-field"><label class="ui-field__label" for="tpl-id">ID internal templat</label><input id="tpl-id" name="id" class="ui-input" required maxlength="48" autocapitalize="none" spellcheck="false" aria-describedby="tpl-id-hint"><p class="ui-field__hint" id="tpl-id-hint">Huruf kecil, angka, tanda hubung (3–48 karakter). Tidak dapat diubah setelah disimpan.</p></div>'
      :'<p class="tpl-dtext">ID internal tetap: <span class="tpl-id">'+uiEsc(existing.id)+'</span></p>')
    +'<div class="ui-field"><label class="ui-field__label" for="tpl-label">Nama tampilan</label><input id="tpl-label" name="label" class="ui-input" required maxlength="60" value="'+uiEsc(existing?.label??'')+'"></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="tpl-desc">Keterangan singkat (opsional)</label><input id="tpl-desc" name="description" class="ui-input" maxlength="160" value="'+uiEsc(existing?.description??'')+'"></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="tpl-order">Urutan tampil</label><input id="tpl-order" name="order" type="number" min="0" max="9999" step="1" class="ui-input" required value="'+(existing?.order??nextOrder)+'"></div>'
    +kindFields(kind,existing)
    +'<div class="ui-field"><label class="ui-field__label" for="tpl-reason">Alasan perubahan</label><textarea id="tpl-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2" aria-describedby="tpl-reason-hint"></textarea><p class="ui-field__hint" id="tpl-reason-hint">Minimal 5 huruf. Dicatat di riwayat perubahan templat.</p></div>'
    +'<p class="ui-field__error tpl-err" id="tpl-err" role="alert" hidden></p>'
    +'<div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">Simpan templat</button></div></form>';
  if(isNew){
    const idInp=d.querySelector('#tpl-id'),lblInp=d.querySelector('#tpl-label');
    idInp.addEventListener('input',()=>{idTouched=true;});
    lblInp.addEventListener('input',()=>{if(!idTouched)idInp.value=slugify(lblInp.value);});
  }
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('tpl-h1'))?.focus();if(unsure)void load();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.tpl-err'),btn=f.querySelector('[type=submit]');
    f.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
    err.hidden=true;
    const setErr=(msg,focusId)=>{err.textContent=msg;err.hidden=false;const el=focusId&&f.querySelector('#'+focusId);if(el){el.setAttribute('aria-invalid','true');el.focus();}};
    const tplId=isNew?f.querySelector('#tpl-id').value.trim():existing.id;
    const label=f.querySelector('#tpl-label').value.trim();
    const description=f.querySelector('#tpl-desc').value.trim();
    const order=Number(f.querySelector('#tpl-order').value);
    const reason=f.querySelector('#tpl-reason').value.trim();
    if(!TPL_ID.test(tplId))return setErr('ID templat harus huruf kecil, diawali huruf, 3–48 karakter (huruf, angka, tanda hubung).','tpl-id');
    if(!label)return setErr('Nama tampilan wajib diisi.','tpl-label');
    if(!Number.isInteger(order)||order<0||order>9999)return setErr('Urutan harus angka bulat 0 sampai 9999.','tpl-order');
    const parsed=readConfig(kind,f);
    if(parsed.error)return setErr(parsed.error,parsed.focus);
    if(reason.length<5)return setErr('Tulis alasan minimal 5 huruf.','tpl-reason');
    btn.disabled=true;btn.textContent='Menyimpan…';f.setAttribute('aria-busy','true');
    try{
      const payload={kind,label,description,order,status:existing?.status??'active',config:parsed.config,expectedRevision:existing?.revision??0,requestId,reason,confirmed:true};
      const {response,data}=await api(baseUrl()+'/'+encodeURIComponent(tplId),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      if(response.ok){unsure=false;d.close();toast(isNew?'Templat baru disimpan.':'Perubahan templat disimpan.');await load();}
      else{setErr(failText(response,data));if(response.status===409)void load();}
    }catch{unsure=true;setErr(msaUnsureText('Simpan templat'));}
    finally{btn.disabled=false;btn.textContent='Simpan templat';f.removeAttribute('aria-busy');refocus(btn);}
  });
  document.body.append(d);d.showModal();
}

function openStatusDialog(existing,nextStatus){
  const archiving=nextStatus==='archived',opener=document.activeElement,requestId=newReqId();let unsure=false;
  const d=document.createElement('dialog');d.className='tpl-dialog';d.setAttribute('aria-labelledby','tpl-st');
  d.innerHTML='<form class="tpl-form" novalidate><h2 id="tpl-st" tabindex="-1">'+(archiving?'Arsipkan ':'Aktifkan kembali ')+uiEsc(existing.label)+'?</h2>'
    +'<p class="tpl-dtext">'+(archiving?'Templat diarsipkan, bukan dihapus. Catatan yang sudah merujuk ID '+uiEsc(existing.id)+' tetap utuh.':'Templat akan muncul kembali dalam daftar aktif organisasi.')+'</p>'
    +'<div class="ui-field"><label class="ui-field__label" for="tpl-s-reason">Alasan perubahan</label><textarea id="tpl-s-reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2"></textarea></div>'
    +'<p class="ui-field__error tpl-err" role="alert" hidden></p>'
    +'<div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+(archiving?'Arsipkan':'Aktifkan kembali')+'</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('tpl-h1'))?.focus();if(unsure)void load();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.tpl-err'),btn=f.querySelector('[type=submit]'),reason=f.querySelector('#tpl-s-reason').value.trim();
    err.hidden=true;
    if(reason.length<5){err.textContent='Tulis alasan minimal 5 huruf.';err.hidden=false;f.querySelector('#tpl-s-reason').focus();return;}
    btn.disabled=true;
    try{
      const payload={kind:existing.kind,label:existing.label,description:existing.description??'',order:existing.order,status:nextStatus,config:existing.config,expectedRevision:existing.revision,requestId,reason,confirmed:true};
      const {response,data}=await api(baseUrl()+'/'+encodeURIComponent(existing.id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      if(response.ok){unsure=false;d.close();toast(archiving?'Templat diarsipkan.':'Templat diaktifkan kembali.');await load();}
      else{err.textContent=failText(response,data);err.hidden=false;if(response.status===409)void load();}
    }catch{unsure=true;err.textContent=msaUnsureText(archiving?'Arsipkan':'Aktifkan kembali');err.hidden=false;}
    finally{btn.disabled=false;}
  });
  document.body.append(d);d.showModal();
}

async function load(){
  const mine=++seq;
  root.setAttribute('aria-busy','true');
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=headHtml()+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  try{
    const {response,data}=await api(baseUrl());
    if(mine!==seq)return;
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!Array.isArray(data?.templates)){root.removeAttribute('aria-busy');root.innerHTML=headHtml()+stateHtml('Katalog templat gagal dimuat',data?.error??'Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry'});return;}
    canWrite=Boolean(data.canWrite);kinds=data.kinds??[];templates=data.templates;
    render();
  }catch{if(mine===seq){root.removeAttribute('aria-busy');root.innerHTML=headHtml()+stateHtml('Katalog templat gagal dimuat','Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry'});}}
}

root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.kind){activeKind=t.dataset.kind;render();return;}
  if(t.dataset.filter){showArchived=t.dataset.filter==='all';render();return;}
  const act=t.dataset.act;
  if(act==='retry')return void load();
  if(act==='add'&&canWrite)return openEditor(null);
  const item=templates.find(x=>x.id===t.dataset.id);if(!item)return;
  if(act==='copy'){
    const text=(item.config?.subject?item.config.subject+'\n\n':'')+(item.config?.body??'');
    try{await navigator.clipboard.writeText(text);toast('Teks templat disalin ke papan klip.');}
    catch{toast('Gagal menyalin otomatis. Pilih teks templat secara manual.');}
    return;
  }
  if(!canWrite)return;
  if(act==='edit')return openEditor(item);
  if(act==='archive')return openStatusDialog(item,'archived');
  if(act==='reactivate')return openStatusDialog(item,'active');
});

function start(){
  const active=msaActiveOrganization();
  org=active?.id??'';orgName=active?.name??'';
  return load();
}
void resumeMsaSession(start,{onDenied:start});

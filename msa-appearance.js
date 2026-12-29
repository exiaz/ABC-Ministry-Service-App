import {msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';
import {applyAppearanceConfig} from './msa-appearance-runtime.js';

// 5C Appearance Editor (khusus Superadmin dengan izin system:appearance:manage).
// Mengatur token tampilan, merek, teks sambutan, branding organisasi, dan visibilitas widget Beranda.
const root=document.getElementById('appearance-root'),API='/api/portal/appearance';
let state=null,draft=null,previewMode='mobile',seq=0;
const $=id=>document.getElementById(id);
const newReqId=()=>typeof crypto?.randomUUID==='function'?crypto.randomUUID():'req-'+Date.now()+'-'+Math.random().toString(16).slice(2,10);
const date=v=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'}).format(v);
const contrastWithWhite=hex=>{
  if(!/^#[0-9a-f]{6}$/i.test(hex))return 0;
  const ch=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4);
  return 1.05/(0.2126*ch[0]+0.7152*ch[1]+0.0722*ch[2]+0.05);
};
const WIDGETS=[
  ['today','Kartu Hari ini (Absensi kantor / gudang / pinjaman)'],
  ['tasks','Daftar Perlu tindakan'],
  ['leader','Kartu Ringkasan bulanan Pemimpin'],
  ['services','Jadwal & kartu Pelayanan Anda'],
  ['organization','Kartu Organisasi & Penugasan aktif']
];

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
function toast(text){
  document.querySelector('.apr-toast')?.remove();
  const t=document.createElement('div');t.className='apr-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state apr-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini khusus Superadmin</h1><p class="ui-state__text">Akun Anda tidak memiliki izin Kelola tampilan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function failed(title,text){
  root.removeAttribute('aria-busy');
  root.innerHTML='<header class="apr-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="apr-title"><h1 id="apr-h1" tabindex="-1">Tampilan &amp; merek</h1><p>Khusus Superadmin</p></div></header>'
    +'<div class="ui-state ui-state--error" role="alert"><span class="ui-state__icon">'+uiIcon('circle-alert')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p><button type="button" class="ui-btn ui-btn--secondary" data-act="reload">Coba lagi</button></div>';
}

function updatePreview(){
  const box=$('apr-preview');if(!box||!draft)return;
  applyAppearanceConfig(draft,box);
  box.dataset.mode=previewMode;
  const pc=contrastWithWhite(draft.primaryColor),ac=contrastWithWhite(draft.accentTextColor);
  const badge=(el,ratio)=>{if(!el)return;el.textContent=(ratio>=4.5?'AA ✓ ':'Kontras rendah ')+ratio.toFixed(1)+':1';el.className='ui-badge '+(ratio>=4.5?'ui-badge--active':'ui-badge--cancelled');};
  if($('apr-primary-hex').validity.valid)badge($('apr-pc-ratio'),pc);
  if($('apr-accent-hex').validity.valid)badge($('apr-ac-ratio'),ac);
  const logo=$('apr-pv-logo');if(logo)logo.hidden=draft.logoMode==='text-only';
  $('apr-pv-brand').textContent=draft.brandTitle+(draft.brandSubtitle?' · '+draft.brandSubtitle:'');
  $('apr-pv-kicker').textContent=draft.welcomeKicker||' ';
  $('apr-pv-headline').textContent=draft.welcomeHeadline||'Selamat datang';
  $('apr-pv-lead').textContent=draft.welcomeLead||'';
  $('apr-pv-widgets').innerHTML=WIDGETS.map(([k,label])=>'<li class="apr-pv-w'+(draft.widgets[k]?' is-on':' is-off')+'">'+uiIcon(draft.widgets[k]?'circle-check':'eye-off')+'<span>'+uiEsc(label)+'</span></li>').join('');
}

function render(){
  root.removeAttribute('aria-busy');
  const pubRev=state.published?.revision??0,hasDraft=Boolean(state.draft);
  const statusLine=hasDraft?'Ada draf privat (belum diterbitkan) · Publikasi revisi '+pubRev:pubRev?'Terbit · revisi '+pubRev:'Memakai tampilan bawaan';
  root.innerHTML='<header class="apr-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="apr-title"><h1 id="apr-h1" tabindex="-1">Tampilan &amp; merek</h1><p>'+uiEsc(statusLine)+'</p></div><a class="ui-btn ui-btn--tertiary" href="/visual-studio.html">Foto &amp; slot media</a></header>'
    +'<div class="apr-layout"><form id="apr-form" class="apr-editor" novalidate>'
    +'<section class="apr-card"><h2>Tema &amp; warna merek</h2><div class="apr-presets" role="group" aria-label="Pilihan tema">'+state.presets.map(p=>'<button type="button" class="ui-chip" data-preset="'+uiEsc(p.id)+'" aria-pressed="'+(draft.theme===p.id)+'"><span class="apr-dot" style="background:'+uiEsc(p.primaryColor)+'" aria-hidden="true"></span>'+uiEsc(p.label)+'</button>').join('')+'</div>'
    +'<div class="apr-colors"><div class="ui-field"><label class="ui-field__label" for="apr-primary">Warna utama tombol</label><div class="apr-color-row"><input id="apr-primary" type="color" class="apr-swatch" value="'+uiEsc(draft.primaryColor)+'"><input id="apr-primary-hex" type="text" class="ui-input" maxlength="7" autocapitalize="none" spellcheck="false" aria-label="Kode hex warna utama" value="'+uiEsc(draft.primaryColor)+'"><span id="apr-pc-ratio" class="ui-badge"></span></div></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-accent">Warna tautan &amp; fokus</label><div class="apr-color-row"><input id="apr-accent" type="color" class="apr-swatch" value="'+uiEsc(draft.accentTextColor)+'"><input id="apr-accent-hex" type="text" class="ui-input" maxlength="7" autocapitalize="none" spellcheck="false" aria-label="Kode hex warna aksen" value="'+uiEsc(draft.accentTextColor)+'"><span id="apr-ac-ratio" class="ui-badge"></span></div></div></div>'
    +'<fieldset class="apr-fieldset"><legend class="ui-field__label">Pilihan font</legend>'+state.fonts.map(f=>'<label class="apr-radio"><input type="radio" name="font" value="'+uiEsc(f.id)+'"'+(draft.font===f.id?' checked':'')+'><span>'+uiEsc(f.label)+'</span></label>').join('')+'</fieldset></section>'
    +'<section class="apr-card"><h2>Merek &amp; halaman sambutan</h2>'
    +'<fieldset class="apr-fieldset"><legend class="ui-field__label">Tampilan logo</legend><label class="apr-radio"><input type="radio" name="logoMode" value="abc-default"'+(draft.logoMode==='abc-default'?' checked':'')+'><span>Logo ABC + teks</span></label><label class="apr-radio"><input type="radio" name="logoMode" value="text-only"'+(draft.logoMode==='text-only'?' checked':'')+'><span>Teks saja</span></label></fieldset>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-brand-title">Nama aplikasi / organisasi</label><input id="apr-brand-title" class="ui-input" maxlength="40" required value="'+uiEsc(draft.brandTitle)+'"></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-brand-sub">Subjudul merek (opsional)</label><input id="apr-brand-sub" class="ui-input" maxlength="40" value="'+uiEsc(draft.brandSubtitle)+'"></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-kicker">Label atas sambutan</label><input id="apr-kicker" class="ui-input" maxlength="40" value="'+uiEsc(draft.welcomeKicker)+'"></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-headline">Judul sambutan</label><input id="apr-headline" class="ui-input" maxlength="120" required value="'+uiEsc(draft.welcomeHeadline)+'"></div>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-lead">Kalimat pembuka</label><textarea id="apr-lead" class="ui-textarea" maxlength="300" rows="2">'+uiEsc(draft.welcomeLead)+'</textarea></div></section>'
    +(state.organizations?.length?'<section class="apr-card"><h2>Penyesuaian tampilan per organisasi</h2><p class="ui-field__hint">Hanya mengubah label tampilan; ID organisasi dan badan hukum tetap.</p>'+state.organizations.map(o=>{
      const cur=draft.organizations?.[o.id]??{displayName:'',tagline:''};
      return '<div class="apr-org-box"><h3>'+uiEsc(o.name)+'</h3><div class="ui-field"><label class="ui-field__label" for="apr-org-n-'+uiEsc(o.id)+'">Nama tampilan (opsional)</label><input id="apr-org-n-'+uiEsc(o.id)+'" class="ui-input" data-org-field="displayName" data-org-id="'+uiEsc(o.id)+'" maxlength="80" value="'+uiEsc(cur.displayName??'')+'"></div>'
        +'<div class="ui-field"><label class="ui-field__label" for="apr-org-t-'+uiEsc(o.id)+'">Slogan singkat (opsional)</label><input id="apr-org-t-'+uiEsc(o.id)+'" class="ui-input" data-org-field="tagline" data-org-id="'+uiEsc(o.id)+'" maxlength="120" value="'+uiEsc(cur.tagline??'')+'"></div></div>';
    }).join('')+'</section>':'')
    +'<section class="apr-card"><fieldset class="apr-fieldset"><legend class="ui-field__label">Visibilitas widget Beranda</legend><p class="ui-field__hint">Menyembunyikan widget di Beranda tidak mengubah izin pengguna.</p>'
    +WIDGETS.map(([k,label])=>'<label class="apr-check"><input type="checkbox" data-widget="'+k+'"'+(draft.widgets[k]?' checked':'')+'><span>'+uiEsc(label)+'</span></label>').join('')+'</fieldset></section>'
    +'<div class="apr-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="save-draft">Simpan draf</button>'
    +'<button type="button" class="ui-btn ui-btn--primary" data-act="publish"'+(hasDraft?'':' disabled')+'>Terbitkan draf</button>'
    +'<button type="button" class="ui-btn ui-btn--gray" data-act="restore">Kembalikan bawaan</button></div>'
    +'</form>'
    +'<aside class="apr-side" aria-label="Pratinjau dan riwayat"><section class="apr-card"><div class="apr-pv-head"><h2>Pratinjau langsung</h2><div class="ui-chip-row" role="group" aria-label="Ukuran pratinjau"><button type="button" class="ui-chip" data-pv="mobile" aria-pressed="'+(previewMode==='mobile')+'">Ponsel</button><button type="button" class="ui-chip" data-pv="desktop" aria-pressed="'+(previewMode==='desktop')+'">Desktop</button></div></div>'
    +'<div id="apr-preview" class="apr-preview" data-mode="'+previewMode+'"><div class="apr-pv-top"><img id="apr-pv-logo" src="/assets/abc-movement-logo.png" alt="" width="56" height="24"><strong id="apr-pv-brand"></strong></div><p id="apr-pv-kicker" class="apr-pv-kicker"></p><h3 id="apr-pv-headline" class="apr-pv-h"></h3><p id="apr-pv-lead" class="apr-pv-lead"></p><div class="apr-pv-btns"><span class="apr-pv-btn-pri">Tombol utama</span><span class="apr-pv-link">Tautan aksen</span></div><p class="apr-pv-sub">Widget Beranda:</p><ul id="apr-pv-widgets" class="apr-pv-widgets"></ul></div></section>'
    +(state.history?.length?'<section class="apr-card"><h2>Riwayat publikasi</h2><ol class="ui-timeline">'+state.history.map((h,i)=>'<li class="ui-timeline__item'+(i===0?' ui-timeline__item--current':'')+'"><span class="ui-timeline__title">Revisi '+h.revision+' · '+uiEsc(h.actorName)+(h.defaulted?' (Bawaan)':'')+'</span><span class="ui-timeline__meta">'+date(h.at)+' · tema '+uiEsc(h.theme??'-')+'</span><span class="ui-timeline__meta">'+uiEsc(h.reason)+'</span>'+(i>0?'<button type="button" class="ui-btn ui-btn--text apr-rollback" data-revert="'+h.revision+'">Pulihkan revisi '+h.revision+'</button>':'')+'</li>').join('')+'</ol></section>':'')
    +'</aside></div>';
  bindForm();updatePreview();
  $('apr-h1')?.focus();
}

function bindForm(){
  const form=$('apr-form');if(!form)return;
  const syncColor=(inputId,hexId,key,badgeId)=>{
    const picker=$(inputId),hex=$(hexId),badge=$(badgeId);
    hex.setAttribute('aria-describedby',badgeId);
    picker.addEventListener('input',()=>{hex.value=picker.value;sync();});
    hex.addEventListener('input',sync);
    function sync(){
      const value=hex.value.toLowerCase(),valid=/^#[0-9a-f]{6}$/.test(value);
      hex.setCustomValidity(valid?'':'Masukkan kode warna seperti #da2032.');
      hex.setAttribute('aria-invalid',String(!valid));
      if(!valid){badge.className='ui-field__error';badge.textContent=hex.validationMessage;return;}
      picker.value=value;draft[key]=value;updatePreview();
    }
  };
  syncColor('apr-primary','apr-primary-hex','primaryColor','apr-pc-ratio');
  syncColor('apr-accent','apr-accent-hex','accentTextColor','apr-ac-ratio');
  form.querySelectorAll('input[name=font]').forEach(r=>r.addEventListener('change',e=>{draft.font=e.target.value;updatePreview();}));
  form.querySelectorAll('input[name=logoMode]').forEach(r=>r.addEventListener('change',e=>{draft.logoMode=e.target.value;updatePreview();}));
  for(const [id,key] of [['apr-brand-title','brandTitle'],['apr-brand-sub','brandSubtitle'],['apr-kicker','welcomeKicker'],['apr-headline','welcomeHeadline'],['apr-lead','welcomeLead']]){
    $(id).addEventListener('input',e=>{draft[key]=e.target.value;updatePreview();});
  }
  form.querySelectorAll('[data-org-field]').forEach(inp=>inp.addEventListener('input',e=>{
    const oid=e.target.dataset.orgId,f=e.target.dataset.orgField;
    draft.organizations[oid]={displayName:'',tagline:'',...(draft.organizations[oid]??{}),[f]:e.target.value};
  }));
  form.querySelectorAll('[data-widget]').forEach(cb=>cb.addEventListener('change',e=>{draft.widgets[e.target.dataset.widget]=e.target.checked;updatePreview();}));
}

function openConfirm({title,text,endpoint,extra={},submitLabel,doneText}){
  const reqId=newReqId(),opener=document.activeElement;
  const d=document.createElement('dialog');d.className='apr-dialog';d.setAttribute('aria-labelledby','apr-dt');
  d.innerHTML='<form class="apr-dform" novalidate><h2 id="apr-dt" tabindex="-1" autofocus>'+uiEsc(title)+'</h2><p class="apr-dtext">'+uiEsc(text)+'</p>'
    +'<div class="ui-field"><label class="ui-field__label" for="apr-reason">Alasan perubahan</label><textarea id="apr-reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2"></textarea><p class="ui-field__hint">Minimal 5 huruf. Dicatat pada riwayat tampilan.</p></div>'
    +'<p class="ui-field__error apr-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(submitLabel)+'</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.apr-err'),btn=f.querySelector('[type=submit]'),reason=$('apr-reason').value.trim();
    err.hidden=true;
    if(reason.length<5){err.textContent='Tulis alasan minimal 5 huruf.';err.hidden=false;$('apr-reason').focus();return;}
    btn.disabled=true;
    try{
      const {response,data}=await api(API+'/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:state.revision,requestId:reqId,reason,...extra})});
      if(response.ok){d.close();toast(doneText);await load();return;}
      if([401,403].includes(response.status)){d.close();return denied();}
      err.textContent=data?.error??'Perubahan tampilan belum tersimpan.';err.hidden=false;
      if(response.status===409)void load();
    }catch{err.textContent='Server tidak menjawab. Coba lagi.';err.hidden=false;}
    finally{btn.disabled=false;}
  });
  document.body.append(d);d.showModal();
}

async function load(){
  const mine=++seq;root.setAttribute('aria-busy','true');
  try{
    const {response,data}=await api(API);if(mine!==seq)return;
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!data?.defaults)return failed('Tampilan gagal dimuat',data?.error??'Server tidak menjawab.');
    state=data;
    draft=structuredClone(data.draft??data.published?.config??data.defaults);
    draft.organizations??={};
    render();
  }catch{if(mine===seq)failed('Tampilan gagal dimuat','Server tidak menjawab.');}
}

root.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.preset&&state){
    const p=state.presets.find(x=>x.id===t.dataset.preset);if(!p)return;
    draft.theme=p.id;draft.primaryColor=p.primaryColor;draft.accentTextColor=p.accentTextColor;
    render();return;
  }
  if(t.dataset.pv){previewMode=t.dataset.pv;root.querySelectorAll('[data-pv]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pv===previewMode)));updatePreview();return;}
  if(t.dataset.revert){
    const rev=Number(t.dataset.revert);
    return openConfirm({title:'Pulihkan publikasi revisi '+rev+'?',text:'Tampilan publik akan diganti dengan konfigurasi dari revisi '+rev+' sebagai revisi baru.',endpoint:'revert',extra:{targetRevision:rev},submitLabel:'Pulihkan sekarang',doneText:'Revisi '+rev+' berhasil dipulihkan.'});
  }
  const act=t.dataset.act;
  if(act==='reload')return void load();
  if(act==='save-draft'&&(!$('apr-primary-hex').reportValidity()||!$('apr-accent-hex').reportValidity()))return;
  if(act==='save-draft')return openConfirm({title:'Simpan draf tampilan?',text:'Draf disimpan secara privat dan belum mengubah tampilan pengguna sebelum diterbitkan.',endpoint:'draft',extra:{config:draft},submitLabel:'Simpan draf',doneText:'Draf tampilan disimpan.'});
  if(act==='publish')return openConfirm({title:'Terbitkan draf tampilan?',text:'Perubahan warna, font, teks merek, dan widget akan berlaku untuk seluruh pengguna.',endpoint:'publish',submitLabel:'Terbitkan sekarang',doneText:'Tampilan baru berhasil diterbitkan.'});
  if(act==='restore')return openConfirm({title:'Kembalikan ke tampilan bawaan?',text:'Semua warna, font, teks, dan widget akan kembali ke setelan bawaan Pil ABC.',endpoint:'restore',submitLabel:'Kembalikan bawaan',doneText:'Tampilan dikembalikan ke bawaan.'});
});

void resumeMsaSession(()=>load(),{onDenied:()=>denied()});

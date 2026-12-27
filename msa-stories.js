import {msaActiveOrganization,msaConflictText,msaFetch,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Katalog cerita panggung boneka (2B). Semua data dipakai apa adanya dari API; menyembunyikan elemen bukan kontrol akses, server tetap menolak dengan 403.
// Simpan = full replace (semua field dikirim); arsip/pulihkan = simpan ulang dengan status lain. Tidak ada hapus.
// Halaman memakai gaya ptn-* dari ui/msa-partners.css (body.msa-partners).
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const $=id=>document.getElementById(id);
const AUDIENCE={children:'Anak',family:'Keluarga',adult:'Dewasa'};
const STATUS=[['','Semua'],['active','Aktif'],['archived','Diarsipkan']];
let org='',stories=[],status='',seq=0;
const base=()=>API+'organizations/'+encodeURIComponent(org)+'/stories';
const opt=(k,v)=>v?{[k]:v}:{};

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const post=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function failText(response,data){
  if(response.status===403)return 'Akun Anda tidak punya izin untuk tindakan ini.';
  if(response.status===409)return msaConflictText(data?.error);
  return data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.';
}
// Status selalu berupa ikon + teks, bukan warna saja.
const badge=s=>s==='archived'?'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+'Diarsipkan</span>':'<span class="ui-badge ui-badge--published">'+uiIcon('circle-check')+'Aktif</span>';
const stateHtml=(title,text,{alert=false,retry}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+'</div>';
const head=sub=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Katalog cerita</h1><p>'+uiEsc(sub)+'</p></div></header>';
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin melihat katalog cerita. Tidak ada data cerita yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function toast(text){
  document.querySelector('.ptn-toast')?.remove();
  const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}

// ---------- Lembar (dialog) ----------
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
// The API stores a language code; an unlisted code from older data stays selectable.
const LANGUAGES=[['id','Indonesia'],['jv','Jawa'],['en','Inggris'],['zh','Mandarin']];
const languages=code=>LANGUAGES.some(([v])=>v===code)?LANGUAGES:[...LANGUAGES,[code,code]];
// New records get a ready reason (editable); changes to existing data still need a written one.
function openSheet({title,text='',fields='',label,reason='',send}){
  const opener=document.activeElement;let unsure=false;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +field('Alasan perubahan','ptn-reason','<textarea id="ptn-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3" aria-describedby="ptn-reason-hint">'+uiEsc(reason)+'</textarea>','Minimal 5 huruf. Alasan dicatat di jejak perubahan.')
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('ptn-h1'))?.focus();if(unsure)void load();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.ptn-err'),button=f.querySelector('[type=submit]');
    err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';f.setAttribute('aria-busy','true');
    try{
      const values=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()]));
      const {response,data}=await send(values);
      if(response.ok){unsure=false;d.close();toast(label+' berhasil.');await load();refocus(root.querySelector('[data-act="'+opener.dataset.act+'"][data-id="'+opener.dataset.id+'"]')??document.getElementById('ptn-h1'));}
      else{err.textContent=failText(response,data);err.hidden=false;if(response.status===409)void load();}
    }catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{button.disabled=false;button.textContent=label;f.removeAttribute('aria-busy');refocus(button);}
  });
  document.body.append(d);d.showModal();return d;
}

// ---------- Simpan ----------
// requestId tetap selama satu lembar terbuka, sehingga mengirim ulang setelah koneksi putus memakai pengajuan yang sama (id cerita baru diturunkan dari requestId). revision 0 = buat.
function saveStory(s,v,over={}){
  const n={...s,...v,...over},isNew=!s.revision;
  const body={requestId:s.requestId,expectedRevision:s.revision??0,reason:v.reason,confirmed:true,title:n.title,audience:n.audience,status:n.status??'active',language:n.language||'id',durationMinutes:n.durationMinutes?Number(n.durationMinutes):null,...opt('theme',n.theme),...opt('format',n.format),...opt('equipmentNote',n.equipmentNote)};
  return post(base()+(isNew?'':'/'+encodeURIComponent(s.id)),body);
}
function storySheet(story){
  const s={...story,requestId:crypto.randomUUID()};
  const isNew=!s.revision;
  openSheet({
    title:isNew?'Tambah cerita':'Ubah cerita',label:'Simpan cerita',reason:isNew?'Cerita baru':'',
    fields:field('Judul cerita','st-title','<input id="st-title" name="title" class="ui-input" required maxlength="120" autocomplete="off" value="'+uiEsc(s.title)+'">')
      +field('Audiens','st-aud','<select id="st-aud" name="audience" class="ui-select" required><option value="">Pilih audiens…</option>'+Object.entries(AUDIENCE).map(([k,l])=>'<option value="'+k+'"'+(k===s.audience?' selected':'')+'>'+l+'</option>').join('')+'</select>')
      +field('Tema (opsional)','st-theme','<input id="st-theme" name="theme" class="ui-input" maxlength="120" autocomplete="off" value="'+uiEsc(s.theme)+'">')
      +field('Durasi, menit (opsional)','st-dur','<input id="st-dur" name="durationMinutes" class="ui-input" type="number" inputmode="numeric" min="1" max="600" step="1" value="'+uiEsc(s.durationMinutes)+'">')
      +field('Format (opsional)','st-format','<input id="st-format" name="format" class="ui-input" maxlength="60" autocomplete="off" value="'+uiEsc(s.format)+'">')
      +field('Bahasa','st-lang','<select id="st-lang" name="language" class="ui-select">'+languages(s.language||'id').map(([v,l])=>'<option value="'+uiEsc(v)+'"'+(v===(s.language||'id')?' selected':'')+'>'+uiEsc(l)+'</option>').join('')+'</select>','')
      +field('Catatan peralatan (opsional)','st-equip','<textarea id="st-equip" name="equipmentNote" class="ui-textarea" maxlength="300" rows="2">'+uiEsc(s.equipmentNote)+'</textarea>'),
    send:v=>saveStory(s,v)
  });
}
const archiveSheet=(story,to)=>{const s={...story,requestId:crypto.randomUUID()};return openSheet({
  title:(to==='archived'?'Arsipkan ':'Aktifkan kembali ')+s.title+'?',
  text:to==='archived'?'Cerita diarsipkan, bukan dihapus. Pelayanan lama tetap menampilkan cerita ini; cerita tidak dapat dipilih untuk pelayanan baru sampai diaktifkan kembali.':'Cerita dapat dipilih lagi untuk pelayanan baru.',
  label:to==='archived'?'Arsipkan cerita':'Aktifkan kembali',send:v=>saveStory(s,v,{status:to})
});};

// ---------- Daftar ----------
const chips=()=>'<div class="ptn-group"><p class="ptn-group__label" id="st-g">Status</p><div class="ui-chip-row" role="group" aria-labelledby="st-g">'+STATUS.map(([v,l])=>'<button type="button" class="ui-chip" data-filter="'+v+'" aria-pressed="'+(v===status)+'">'+l+'</button>').join('')+'</div></div>';
function render(){
  const rows=stories.filter(s=>!status||s.status===status);
  root.removeAttribute('aria-busy');
  root.innerHTML=head('Cerita panggung boneka untuk pelayanan')+'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="add">'+uiIcon('plus')+'Tambah cerita</button>'+chips()+'</div>'
    +(rows.length?'<ul class="ptn-list">'+rows.map(s=>{
      const meta=[AUDIENCE[s.audience]??s.audience,s.theme,s.durationMinutes?s.durationMinutes+' menit':'',s.format].filter(Boolean).join(' · ');
      return '<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(s.title)+'</strong>'+badge(s.status)+'</span><span class="ptn-card__meta">'+uiEsc(meta)+'</span>'
        +'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--gray" data-act="edit" data-id="'+uiEsc(s.id)+'">Ubah<span class="ui-sr-only"> '+uiEsc(s.title)+'</span></button><button type="button" class="ui-btn ui-btn--gray" data-act="'+(s.status==='archived'?'restore':'archive')+'" data-id="'+uiEsc(s.id)+'">'+(s.status==='archived'?'Aktifkan kembali':'Arsipkan')+'<span class="ui-sr-only"> '+uiEsc(s.title)+'</span></button></div></li>';
    }).join('')+'</ul>':stateHtml(stories.length?'Tidak ada cerita dengan status ini':'Belum ada cerita','Tambahkan cerita pertama dengan tombol Tambah cerita di atas.'));
}
async function load(){
  const mine=++seq;
  root.setAttribute('aria-busy','true');
  if(!org){root.innerHTML=head('')+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  try{
    const {response,data}=await api(base());
    if(mine!==seq)return;
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!Array.isArray(data?.stories)){root.removeAttribute('aria-busy');root.innerHTML=head('')+stateHtml('Katalog gagal dimuat',data?.error??'Server tidak menjawab. Coba lagi.',{alert:true,retry:true});return;}
    stories=data.stories;render();
  }catch{if(mine===seq){root.removeAttribute('aria-busy');root.innerHTML=head('')+stateHtml('Katalog gagal dimuat','Server tidak menjawab. Coba lagi.',{alert:true,retry:true});}}
}
root.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.hasAttribute('data-filter')){status=t.dataset.filter;render();root.querySelector('[data-filter="'+status+'"]')?.focus();return;}
  const s=stories.find(x=>x.id===t.dataset.id);
  if(t.dataset.act==='add')return storySheet({revision:0,status:'active',language:'id'});
  if(t.dataset.act==='retry')return void load();
  if(!s)return;
  if(t.dataset.act==='edit')return storySheet(s);
  if(t.dataset.act==='archive')return archiveSheet(s,'archived');
  if(t.dataset.act==='restore')return archiveSheet(s,'active');
});
void resumeMsaSession(async()=>{org=msaActiveOrganization()?.id??'';await load();},{onDenied:()=>denied()});

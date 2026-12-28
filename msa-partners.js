import {backToList,msaActiveOrganization,msaAnnounce,msaConflictText,msaFetch,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Direktori mitra (2A). Semua data, hitungan dan kontak dipakai apa adanya dari API; menyembunyikan elemen bukan kontrol akses,
// server tetap menolak dengan 403. Detail mitra memakai rute hash (#mitra/ID) di halaman yang sama.
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const $=id=>document.getElementById(id);
const STATUS=[['','Semua'],['active','Aktif'],['archived','Diarsipkan']];
let org='',kinds=[],kindsReady,kindsFailed=false,activeCount,filters={q:'',kind:'',area:'',status:''},seqList=0,seqDetail=0,detail,timer;
const areas=new Set();
const kindLabel=id=>kinds.find(k=>k.id===id)?.label??(kinds.length?id:'');
const dateText=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}):'';
const base=()=>API+'organizations/'+encodeURIComponent(org)+'/partners';
const route=()=>{const m=/^#mitra\/(.+)$/.exec(location.hash);return m?decodeURIComponent(m[1]):'';};
const opt=(k,v)=>v?{[k]:v}:{};
const meta=(revision,{requestId,reason})=>({requestId,expectedRevision:revision,reason,confirmed:true});
// WhatsApp: hanya mengubah format nomor dari API menjadi tautan wa.me (0812… atau 812… → 62812…); nilai nomor tidak disusun dari sumber lain.
const waLink=n=>{const d=String(n).replace(/\D/g,'');return 'https://wa.me/'+d.replace(/^\s*\+/.test(n)?/^0/:/^0?(?=8)|^0/,'62');};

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

const badge=status=>{
  const [label,icon,cls]=({active:['Aktif','circle-check','published'],archived:['Diarsipkan','ban','cancelled'],published:['Terbit','circle-check','published'],draft:['Draf','file-pen','draft'],cancelled:['Dibatalkan','circle-x','cancelled']})[status]??[String(status??''),'info','cancelled'];
  return '<span class="ui-badge ui-badge--'+cls+'">'+uiIcon(icon)+uiEsc(label)+'</span>';
};
const stateHtml=(title,text,{alert=false,retry,icon}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(icon??(alert?'circle-alert':'info'))+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="'+retry+'">Coba lagi</button>':'')+'</div>';
const head=(title,sub,back)=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="'+back+'" aria-label="'+(back==='/'?'Kembali ke Beranda':'Kembali ke daftar mitra')+'">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">'+uiEsc(title)+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div></header>';
const loading=label=>'<div aria-busy="true"><p class="ui-sr-only" role="status">'+label+'</p><span class="ui-skeleton" aria-hidden="true"></span><span class="ui-skeleton" aria-hidden="true"></span><span class="ui-skeleton" aria-hidden="true"></span></div>';
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin melihat daftar mitra. Tidak ada data mitra yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function toast(text){
  document.querySelector('.ptn-toast')?.remove();
  const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}

// ---------- Lembar (dialog) ----------
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
// send(values) → {response,data}; after(data,dialog) boleh mengembalikan true agar lembar tetap terbuka (mis. peringatan duplikat).
// New records get a ready reason (editable); changes to existing data still need a written one.
function openSheet({title,text='',fields='',label,reason='',send,after}){
  // One request ID while the sheet is open, so sending again after a lost answer cannot record twice.
  const opener=document.activeElement,requestId=crypto.randomUUID();let unsure=false;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +field('Alasan perubahan','ptn-reason','<textarea id="ptn-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3" aria-describedby="ptn-reason-hint">'+uiEsc(reason)+'</textarea>','Minimal 5 huruf. Alasan dicatat di jejak perubahan.')
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('ptn-h1'))?.focus();if(unsure)void reload();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.ptn-err'),button=f.querySelector('[type=submit]');
    err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';f.setAttribute('aria-busy','true');
    try{
      const values={...Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()])),requestId};
      const {response,data}=await send(values);
      if(response.ok){unsure=false;if(!(await after(data,d)))d.close();}
      else{err.textContent=failText(response,data);err.hidden=false;if(response.status===409)void reload();}
    }catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{button.disabled=false;button.textContent=label;f.removeAttribute('aria-busy');refocus(button);}
  });
  document.body.append(d);d.showModal();return d;
}
const reload=async()=>{if(route())await showDetail(route());else await loadList();};

// ---------- Simpan ----------
function savePartner(p,v,over={}){
  const n={name:p.name,kind:p.kind,area:p.area,addressNote:p.addressNote,status:p.status??'active',...v,...over};
  return post(base()+'/'+encodeURIComponent(p.id),{...meta(p.revision??0,v),name:n.name,kind:n.kind,area:n.area,...opt('addressNote',n.addressNote),status:n.status});
}
function saveContact(c,v,over={}){
  const n={name:c.name,role:c.role,whatsapp:c.whatsapp,email:c.email,primary:Boolean(c.primary),status:c.status??'active',...v,...over};
  if(n.status==='archived')n.primary=false;
  return post(base()+'/'+encodeURIComponent(detail.partner.id)+'/contacts/'+encodeURIComponent(c.id),{...meta(c.revision??0,v),name:n.name,...opt('role',n.role),...opt('whatsapp',n.whatsapp?.replace(/[\s().-]/g,'')),...opt('email',n.email),primary:n.primary,status:n.status});
}

function partnerSheet(p){
  const isNew=!p.name,options=kinds.filter(k=>k.status==='active'||k.id===p.kind);
  openSheet({
    title:isNew?'Tambah mitra':'Ubah mitra',label:'Simpan mitra',reason:isNew?'Mitra baru':'',
    fields:field('Nama mitra','ptn-name','<input id="ptn-name" name="name" class="ui-input" required minlength="2" maxlength="120" autocomplete="off" value="'+uiEsc(p.name)+'">')
      +field('Jenis','ptn-kind','<select id="ptn-kind" name="kind" class="ui-select" required><option value="">Pilih jenis…</option>'+options.map(k=>'<option value="'+uiEsc(k.id)+'"'+(k.id===p.kind?' selected':'')+'>'+uiEsc(k.label)+'</option>').join('')+'</select>')
      +field('Area','ptn-area','<input id="ptn-area" name="area" class="ui-input" required maxlength="80" autocomplete="off" value="'+uiEsc(p.area)+'">')
      +field('Catatan alamat (opsional)','ptn-addr','<textarea id="ptn-addr" name="addressNote" class="ui-textarea" maxlength="300" rows="2">'+uiEsc(p.addressNote)+'</textarea>'),
    send:v=>savePartner(p,v),
    after:async(data,d)=>{
      toast(isNew?'Mitra disimpan.':'Perubahan mitra disimpan.');
      await reload();
      const dups=(Array.isArray(data?.duplicates)?data.duplicates:[]).filter(x=>x?.id);
      if(!isNew||!dups.length)return false;
      d.querySelector('form').innerHTML='<h2 id="ptn-dt" tabindex="-1">Mitra tersimpan</h2><p class="ptn-text" role="status">Ada mitra yang mirip. Penyimpanan tetap berhasil; periksa agar data tidak ganda.</p><ul class="ptn-dups">'+dups.map(x=>'<li><a class="ui-btn ui-btn--text" href="#mitra/'+encodeURIComponent(x.id)+'" data-close>Lihat '+uiEsc(x.name)+'</a></li>').join('')+'</ul><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--primary" data-close>Selesai</button></div>';
      d.querySelector('#ptn-dt').focus();return true;
    }
  });
}
function contactSheet(c){
  const isNew=!c.name;
  openSheet({
    title:isNew?'Tambah kontak':'Ubah kontak',label:'Simpan kontak',reason:isNew?'Kontak baru':'',
    fields:field('Nama kontak','ptn-c-name','<input id="ptn-c-name" name="name" class="ui-input" required maxlength="120" autocomplete="off" value="'+uiEsc(c.name)+'">')
      +field('Peran (opsional)','ptn-c-role','<input id="ptn-c-role" name="role" class="ui-input" maxlength="80" autocomplete="off" value="'+uiEsc(c.role)+'">')
      +field('WhatsApp (opsional)','ptn-c-wa','<input id="ptn-c-wa" name="whatsapp" class="ui-input" type="tel" inputmode="tel" maxlength="30" pattern="\\s*\\+?(?:[\\s\\(\\).\\-]*[0-9]){7,20}[\\s\\(\\).\\-]*" title="Isi 7–20 angka, boleh diawali +." autocomplete="off" value="'+uiEsc(c.whatsapp)+'">','Contoh: 081234567890')
      +field('Email (opsional)','ptn-c-mail','<input id="ptn-c-mail" name="email" class="ui-input" type="email" maxlength="180" pattern="[^\\s@]+@[^\\s@]+\\.[^\\s@]+" title="Tulis email lengkap, misalnya nama@contoh.id." autocomplete="off" value="'+uiEsc(c.email)+'">'),
    send:v=>saveContact(c,v),after:async()=>{toast('Kontak disimpan.');await reload();return false;}
  });
}
// Konfirmasi dengan alasan wajib: arsip/aktifkan mitra, jadikan utama, arsip/aktifkan kontak.
const confirmSheet=(title,text,label,send,done)=>openSheet({title,text,label,send,after:async()=>{toast(done);await reload();return false;}});

// ---------- Daftar ----------
function showList(){
  detail=undefined;seqDetail++;
  root.removeAttribute('aria-busy');
  root.innerHTML=head('Mitra','Direktori mitra pelayanan','/')+'<div id="ptn-hero"></div>'
    +'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="add">'+uiIcon('plus')+'Tambah mitra</button>'
    +'<div class="ui-field" role="search"><label class="ui-field__label" for="ptn-q">Cari mitra</label><span class="ui-search">'+uiIcon('search')+'<input id="ptn-q" class="ui-input" type="search" autocomplete="off" maxlength="120" placeholder="Nama mitra" value="'+uiEsc(filters.q)+'"></span></div><details id="ptn-filter" class="ptn-filter"'+(matchMedia('(min-width:768px)').matches||filtered()?' open':'')+'><summary>Filter<span id="ptn-filter-n"></span></summary><div id="ptn-chips"></div></details></div><div id="ptn-list"></div>';
  $('ptn-q').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{filters.q=$('ptn-q').value.trim();void loadList();},350);});
  // After Back the list is loaded again; it returns to the partner that was opened.
  const from=opened;opened='';
  renderChips();void loadList().then(()=>{
    const card=from&&[...root.querySelectorAll('#ptn-list a[href^="#mitra/"]')].find(a=>a.getAttribute('href')==='#mitra/'+encodeURIComponent(from));
    if(card&&!document.activeElement?.matches('input,select')){card.focus({preventScroll:true});card.scrollIntoView({block:'center'});}
  });
}
const chipGroup=(group,label,list,current)=>'<div class="ptn-group"><p class="ptn-group__label" id="ptn-g-'+group+'">'+label+'</p><div class="ui-chip-row" role="group" aria-labelledby="ptn-g-'+group+'">'+list.map(([v,l])=>'<button type="button" class="ui-chip" data-filter="'+group+'" data-value="'+uiEsc(v)+'" aria-pressed="'+(v===current)+'">'+uiEsc(l)+'</button>').join('')+'</div></div>';
function renderChips(){
  const host=$('ptn-chips');if(!host)return;
  const held=host.contains(document.activeElement)?{...document.activeElement.dataset}:null;
  const k=kinds.filter(x=>x.status==='active').map(x=>[x.id,x.label]);
  host.innerHTML=(k.length?chipGroup('kind','Jenis',[['','Semua'],...k],filters.kind):'')+(areas.size?chipGroup('area','Area',[['','Semua'],...[...areas].sort().map(a=>[a,a])],filters.area):'')+chipGroup('status','Status',STATUS,filters.status);
  if(held)[...host.querySelectorAll('[data-filter]')].find(n=>n.dataset.filter===held.filter&&n.dataset.value===held.value)?.focus();
  const n=['kind','area','status'].filter(g=>filters[g]).length;$('ptn-filter-n').textContent=n?' · '+n+' aktif':'';
}
const filtered=()=>Object.values(filters).some(Boolean);
async function loadList(){
  const mine=++seqList,host=$('ptn-list');if(!host)return;
  if(!org){host.innerHTML=stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  host.setAttribute('aria-busy','true');host.innerHTML=loading('Memuat mitra…');
  const qs=new URLSearchParams();for(const k of ['q','kind','area','status'])if(filters[k])qs.set(k,filters[k]);
  try{
    const {response,data}=await api(base()+(qs.toString()?'?'+qs:''));await kindsReady;
    if(mine!==seqList)return;host.removeAttribute('aria-busy');
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!Array.isArray(data?.partners)){host.innerHTML=stateHtml('Daftar mitra gagal dimuat',data?.error??'Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry-list'});return;}
    activeCount=Number.isInteger(data.activeCount)?data.activeCount:undefined;
    data.partners.forEach(p=>{if(p.area)areas.add(p.area);});
    $('ptn-hero').innerHTML=activeCount===undefined?'':'<div class="ui-card ptn-hero" role="status"><strong class="ptn-hero__n">'+activeCount+'</strong><span>mitra aktif</span></div>';
    renderChips();renderList(data.partners);msaAnnounce(data.partners.length?data.partners.length+' mitra':'Tidak ada mitra');
  }catch{if(mine===seqList){host.removeAttribute('aria-busy');host.innerHTML=stateHtml('Daftar mitra gagal dimuat','Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry-list'});}}
}
function renderList(list){
  const host=$('ptn-list');
  if(!list.length){
    host.innerHTML=filtered()?'<div class="ptn-empty">'+stateHtml('Tidak ada mitra yang cocok','Coba kata lain atau lepas saringan.')+'<button type="button" class="ui-btn ui-btn--gray" data-act="clear">Lepas saringan</button></div>'
      :stateHtml('Belum ada mitra','Tambahkan mitra pertama dengan tombol Tambah mitra di atas.');
    return;
  }
  host.innerHTML='<ul class="ptn-list">'+list.map(p=>{
    const n=Number.isInteger(p.serviceCount)?p.serviceCount:undefined;
    const last=n===undefined?'':n===0?'Belum ada pelayanan':n+' pelayanan'+(p.lastServiceDate?' · Terakhir '+dateText(p.lastServiceDate):'');
    return '<li class="ui-card ptn-card"><a class="ptn-card__link" href="#mitra/'+encodeURIComponent(p.id)+'"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(p.name)+'</strong>'+badge(p.status)+'</span><span class="ptn-card__meta">'+uiEsc([kindLabel(p.kind),p.area].filter(Boolean).join(' · '))+'</span>'+(last?'<span class="ptn-card__meta">'+uiEsc(last)+'</span>':'')+'</a></li>';
  }).join('')+'</ul>';
}

// ---------- Detail ----------
async function showDetail(id){
  const mine=++seqDetail,url=base()+'/'+encodeURIComponent(id);
  root.setAttribute('aria-busy','true');root.innerHTML=head('Mitra','','#')+loading('Memuat mitra…');
  let p,c;
  try{[p,c]=await Promise.all([api(url),api(url+'/contacts'),kindsReady]);}
  catch{if(mine===seqDetail){root.removeAttribute('aria-busy');root.innerHTML=head('Mitra','','#')+stateHtml('Mitra gagal dimuat','Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry-detail'});}return;}
  if(mine!==seqDetail)return;root.removeAttribute('aria-busy');
  if([401,403].includes(p.response.status))return denied();
  if(p.response.status===404){root.innerHTML=head('Mitra','','#')+stateHtml('Mitra tidak ditemukan','Mitra ini tidak ada di organisasi aktif. Kembali ke daftar untuk memilih mitra lain.',{alert:true});return;}
  if(!p.response.ok||!p.data?.partner){root.innerHTML=head('Mitra','','#')+stateHtml('Mitra gagal dimuat',p.data?.error??'Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry-detail'});return;}
  detail={partner:p.data.partner,history:Array.isArray(p.data.history)?p.data.history:[],contacts:c};
  renderDetail();$('ptn-h1')?.focus();
}
function contactsHtml(){
  const {response,data}=detail.contacts,p=detail.partner;
  if(response.status===403)return '<section class="ptn-section" aria-labelledby="ptn-h-kontak"><h2 id="ptn-h-kontak">Kontak</h2><div class="ui-card ptn-lock" role="status"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><div><strong>Kontak tidak dapat Anda lihat</strong><p>Akun Anda belum punya izin melihat kontak mitra. Hubungi admin organisasi bila Anda perlu menghubungi mitra ini.</p></div></div></section>';
  if(!response.ok||!Array.isArray(data?.contacts))return '<section class="ptn-section" aria-labelledby="ptn-h-kontak"><h2 id="ptn-h-kontak">Kontak</h2>'+stateHtml('Kontak gagal dimuat',data?.error??'Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry-detail'})+'</section>';
  const list=data.contacts;
  return '<section class="ptn-section" aria-labelledby="ptn-h-kontak"><div class="ptn-section__head"><h2 id="ptn-h-kontak">Kontak</h2>'+(p.status==='active'?'<button type="button" class="ui-btn ui-btn--dark" data-act="contact-add">'+uiIcon('plus')+'Tambah kontak</button>':'')+'</div>'
    +(list.length?'<ul class="ptn-contacts">'+list.map(c=>{
      const off=c.status==='archived';
      return '<li class="ptn-contact"><div class="ptn-contact__top"><strong>'+uiEsc(c.name)+'</strong>'+(c.role?'<span>'+uiEsc(c.role)+'</span>':'')+(c.primary?'<span class="ui-badge ui-badge--published">'+uiIcon('circle-check')+'Kontak utama</span>':'')+(off?badge('archived'):'')+'</div>'
        +(!off&&(c.whatsapp||c.email)?'<div class="ptn-actions">'+(c.whatsapp?'<a class="ui-btn ui-btn--yellow" href="'+uiEsc(waLink(c.whatsapp))+'" target="_blank" rel="noopener noreferrer">WhatsApp '+uiEsc(c.whatsapp)+'</a>':'')+(c.email?'<a class="ui-btn ui-btn--yellow" href="mailto:'+uiEsc(c.email)+'">Email '+uiEsc(c.email)+'</a>':'')+'</div>':'')
        +'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--gray" data-act="contact-edit" data-contact="'+uiEsc(c.id)+'">Ubah</button>'
        +(!off&&!c.primary?'<button type="button" class="ui-btn ui-btn--gray" data-act="contact-primary" data-contact="'+uiEsc(c.id)+'">Jadikan kontak utama</button>':'')
        +'<button type="button" class="ui-btn ui-btn--gray" data-act="'+(off?'contact-reactivate':'contact-archive')+'" data-contact="'+uiEsc(c.id)+'">'+(off?'Aktifkan kembali':'Arsipkan')+'</button></div></li>';
    }).join('')+'</ul>':'<p class="ptn-text">Belum ada kontak untuk mitra ini.</p>')+'</section>';
}
function renderDetail(){
  const {partner:p,history}=detail,archived=p.status==='archived';
  root.innerHTML=head(p.name,badge(p.status)+' '+uiEsc([kindLabel(p.kind),p.area].filter(Boolean).join(' · ')),'#')
    +(p.addressNote?'<p class="ptn-text ptn-note">'+uiIcon('map-pin')+uiEsc(p.addressNote)+'</p>':'')
    +'<div class="ptn-actions ptn-actions--head"><button type="button" class="ui-btn ui-btn--dark" data-act="edit">'+uiIcon('pencil')+'Ubah mitra</button>'
    +(archived?'<button type="button" class="ui-btn ui-btn--primary" data-act="reactivate">Aktifkan kembali</button>':'<button type="button" class="ui-btn ui-btn--gray" data-act="archive">Arsipkan mitra</button>')+'</div>'
    +contactsHtml()
    +'<section class="ptn-section" aria-labelledby="ptn-h-riwayat"><h2 id="ptn-h-riwayat">Riwayat pelayanan</h2>'
    +(history.length?'<ul class="ptn-history">'+history.map(h=>'<li class="ptn-history__item"><div><strong>'+uiEsc(h.name)+'</strong><span>'+uiEsc(dateText(h.startDate))+'</span></div>'+badge(h.status)+'</li>').join('')+'</ul>':'<p class="ptn-text">Belum ada pelayanan dengan mitra ini.</p>')+'</section>';
}

// ---------- Aksi ----------
const findContact=id=>detail?.contacts.data?.contacts?.find(c=>c.id===id);
root.addEventListener('click',e=>{
  if(e.target.closest('a[href="#"]')){e.preventDefault();return backToList();}
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.filter){filters[t.dataset.filter]=t.dataset.value;renderChips();void loadList();return;}
  const act=t.dataset.act,p=detail?.partner,c=findContact(t.dataset.contact);
  if(act==='add')return void openPartner({id:crypto.randomUUID(),revision:0,status:'active'});
  if(act==='clear'){filters={q:'',kind:'',area:'',status:''};const q=$('ptn-q');if(q)q.value='';renderChips();void loadList();return;}
  if(act==='retry-list')return void loadList();
  if(act==='retry-detail')return void showDetail(route());
  if(act==='edit')return void openPartner(p);
  if(act==='archive')return confirmSheet('Arsipkan '+p.name+'?','Mitra diarsipkan, bukan dihapus. Riwayat pelayanan tidak berubah dan mitra dapat diaktifkan kembali.','Arsipkan mitra',v=>savePartner(p,v,{status:'archived'}),'Mitra diarsipkan.');
  if(act==='reactivate')return confirmSheet('Aktifkan kembali '+p.name+'?','Mitra akan tampil lagi sebagai mitra aktif.','Aktifkan kembali',v=>savePartner(p,v,{status:'active'}),'Mitra diaktifkan kembali.');
  if(act==='contact-add')return contactSheet({id:crypto.randomUUID(),revision:0,status:'active'});
  if(!c)return;
  if(act==='contact-edit')return contactSheet(c);
  if(act==='contact-primary')return confirmSheet('Jadikan '+c.name+' kontak utama?','Kontak utama sebelumnya menjadi kontak biasa.','Jadikan kontak utama',v=>saveContact(c,v,{primary:true}),'Kontak utama diperbarui.');
  if(act==='contact-archive')return confirmSheet('Arsipkan kontak '+c.name+'?','Kontak diarsipkan, bukan dihapus. Kontak utama tidak dapat diarsipkan sebelum diganti.','Arsipkan kontak',v=>saveContact(c,v,{status:'archived',primary:false}),'Kontak diarsipkan.');
  if(act==='contact-reactivate')return confirmSheet('Aktifkan kembali kontak '+c.name+'?','Kontak akan tampil lagi di daftar kontak aktif.','Aktifkan kembali',v=>saveContact(c,v,{status:'active'}),'Kontak diaktifkan kembali.');
});
window.addEventListener('hashchange',()=>{if(org)void render();});
let opened='';
async function render(){const id=route();if(id){opened=id;await showDetail(id);}else showList();}

async function loadKinds(){
  kindsFailed=true;
  try{
    const {response,data}=await api(API+'partner-kinds?organizationId='+encodeURIComponent(org));
    if(response.ok&&Array.isArray(data?.kinds)){kinds=[...data.kinds].sort((a,b)=>a.order-b.order);kindsFailed=false;}
  }catch{/* The list still shows, without the kind. */}
}
// The form requires a kind, so a list that did not arrive is asked for again first.
async function openPartner(p){
  await kindsReady;
  if(!kinds.length){kindsReady=loadKinds();await kindsReady;renderChips();}
  if(kindsFailed)return toast('Jenis mitra belum dapat dimuat. Periksa koneksi, lalu coba lagi.');
  // A second press while the kinds were loading.
  if(!document.querySelector('dialog[open]'))partnerSheet(p);
}
void resumeMsaSession(async()=>{
  org=msaActiveOrganization()?.id??'';
  if(org)kindsReady=loadKinds();
  await render();
},{onDenied:()=>denied()});

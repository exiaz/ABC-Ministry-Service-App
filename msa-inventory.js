import {msaActiveOrganization,msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Inventaris Fase 3 (3I-a): lokasi, katalog barang dan stok per barang+lokasi (saldo, batch FEFO, riwayat, catat masuk/keluar).
// Server memeriksa izin pada setiap permintaan; tombol yang tampil bukan jaminan izin, jawaban 403 ditampilkan sebagai teks.
// Gaya memakai ptn-* (ui/msa-partners.css) dan inv-* (ui/msa-inventory.css).
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const LEVELS=['building','floor','room','rack'];
const LEVEL={building:'Gedung',floor:'Lantai',room:'Ruang/Gudang',rack:'Rak'};
const TYPE={durable:'Tahan lama',consumable:'Habis pakai'};
const SOURCE={purchased:'Dibeli',donated:'Donasi',transferred:'Pindahan',other:'Lainnya'};
const PURPOSE={distribute:'Dibagikan',dispose:'Dimusnahkan'};
const TABS=[['stok','Stok'],['barang','Barang'],['lokasi','Lokasi']];
let org='',tab='stok',locations=[],items=[],pick={itemId:'',locationId:''},ledger=null,seq=0;
const base=resource=>API+'organizations/'+encodeURIComponent(org)+'/inventory-'+resource;
const dateText=value=>value?new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(typeof value==='string'?new Date(value+'T00:00:00+07:00'):value):'';

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const post=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function all(path,key){
  const rows=[];let cursor='';
  do{
    const {response,data}=await api(path+(path.includes('?')?'&':'?')+'limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
    if(!response.ok||!Array.isArray(data?.[key]))throw Object.assign(Error(data?.error??'Gagal memuat'),{status:response.status});
    rows.push(...data[key]);cursor=data.nextCursor??'';
  }while(cursor);
  return rows;
}
function failText(response,data){
  if(response.status===403)return 'Akun Anda tidak punya izin untuk tindakan ini.';
  if(response.status===503)return 'Fitur inventaris uji belum aktif di server ini.';
  return data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.';
}
const badge=(ok,yes,no)=>ok?'<span class="ui-badge ui-badge--published">'+uiIcon('circle-check')+yes+'</span>':'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+no+'</span>';
const stateHtml=(title,text,{alert=false,retry=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+'</div>';
const head=()=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Inventaris</h1><p>Lokasi, barang dan stok organisasi</p></div></header>';
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin melihat inventaris. Tidak ada data inventaris yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function toast(text){
  document.querySelector('.ptn-toast')?.remove();
  const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}

// ---------- Lembar (dialog) ----------
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
const select=(id,name,options,value='',extra='')=>'<select id="'+id+'" name="'+name+'" class="ui-select" required'+extra+'>'+options.map(([k,l])=>'<option value="'+uiEsc(k)+'"'+(k===value?' selected':'')+'>'+uiEsc(l)+'</option>').join('')+'</select>';
// requestId tetap selama satu lembar terbuka, sehingga kirim ulang setelah koneksi putus memakai pengajuan yang sama.
function openSheet({title,text='',fields='',label,send,setup}){
  const requestId=crypto.randomUUID();
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +field('Alasan','inv-reason','<textarea id="inv-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2" aria-describedby="inv-reason-hint"></textarea>','Minimal 5 huruf. Alasan dicatat di riwayat.')
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>d.remove());
  const form=d.querySelector('form');
  setup?.(form);
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const err=form.querySelector('.ptn-err'),button=form.querySelector('[type=submit]');
    err.hidden=true;button.disabled=true;
    try{
      const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
      const {response,data}=await send({...values,meta:{requestId,confirmed:true,reason:values.reason}});
      if(response.ok){d.close();toast(label+' berhasil.');await refresh();}
      else{err.textContent=failText(response,data);err.hidden=false;}
    }catch{err.textContent='Server tidak menjawab. Tidak ada yang berubah.';err.hidden=false;}
    finally{button.disabled=false;}
  });
  document.body.append(d);d.showModal();return d;
}

// ---------- Lokasi ----------
const pathOf=location=>{const names=[];for(let l=location;l;l=locations.find(x=>x.id===l.parentId))names.unshift(l.name);return names.join(' › ');};
async function loadLocations(){
  // Pohon kecil pada pilot: muat gedung lalu anak per tingkat. Rak tidak memiliki anak.
  const rows=await all(base('locations'),'locations');
  for(let i=0;i<rows.length;i++){
    if(rows[i].type!=='rack'&&rows[i].status==='active')rows.push(...await all(base('locations')+'?parentId='+encodeURIComponent(rows[i].id),'locations'));
  }
  const order=new Map();const key=l=>order.get(l.id)??(order.set(l.id,(l.parentId?key(rows.find(x=>x.id===l.parentId)??{id:''}):'')+'/'+l.name.toLocaleLowerCase('id')+'#'+l.id),order.get(l.id));
  locations=rows.sort((a,b)=>key(a).localeCompare(key(b),'id'));
}
function locationSheet(parent){
  const type=parent?LEVELS[LEVELS.indexOf(parent.type)+1]:'building';
  openSheet({title:'Tambah '+LEVEL[type].toLowerCase()+(parent?' di '+parent.name:''),label:'Simpan lokasi',
    fields:field('Nama '+LEVEL[type].toLowerCase(),'loc-name','<input id="loc-name" name="name" class="ui-input" required maxlength="120" autocomplete="off">'),
    send:v=>post(base('locations'),{...v.meta,expectedRevision:0,name:v.name,type,parentId:parent?.id??null,status:'active'})});
}
const archiveLocation=l=>openSheet({title:'Arsipkan '+l.name+'?',text:'Lokasi diarsipkan, bukan dihapus; riwayat tetap terbaca. Lokasi yang masih menyimpan barang, memiliki anak aktif, atau sedang dipakai transfer, opname atau pinjaman tidak dapat diarsipkan.',label:'Arsipkan lokasi',
  send:v=>post(base('locations')+'/'+encodeURIComponent(l.id),{...v.meta,expectedRevision:l.revision,name:l.name,type:l.type,parentId:l.parentId,status:'archived'})});
function locationsPanel(){
  return '<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="loc-add">'+uiIcon('plus')+'Tambah gedung</button></div>'
    +(locations.length?'<ul class="ptn-list">'+locations.map(l=>'<li class="ui-card ptn-card inv-depth-'+LEVELS.indexOf(l.type)+'"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(l.name)+'</strong>'+badge(l.status==='active','Aktif','Diarsipkan')+'</span><span class="ptn-card__meta">'+uiEsc(LEVEL[l.type]+' · '+pathOf(l))+'</span>'
      +(l.status==='active'?'<div class="ptn-actions">'+(l.type!=='rack'?'<button type="button" class="ui-btn ui-btn--gray" data-act="loc-child" data-id="'+uiEsc(l.id)+'">Tambah '+LEVEL[LEVELS[LEVELS.indexOf(l.type)+1]].toLowerCase()+'<span class="ui-sr-only"> di '+uiEsc(l.name)+'</span></button>':'')+'<button type="button" class="ui-btn ui-btn--gray" data-act="loc-archive" data-id="'+uiEsc(l.id)+'">Arsipkan<span class="ui-sr-only"> '+uiEsc(l.name)+'</span></button></div>':'')+'</li>').join('')+'</ul>'
      :stateHtml('Belum ada lokasi','Mulai dengan menambah gedung, lalu lantai, ruang/gudang dan rak di dalamnya.'));
}

// ---------- Barang ----------
function itemSheet(){
  openSheet({title:'Tambah barang',label:'Simpan barang',
    fields:field('Nama barang','it-name','<input id="it-name" name="name" class="ui-input" required maxlength="120" autocomplete="off">')
      +field('Kategori','it-cat','<input id="it-cat" name="category" class="ui-input" required maxlength="120" autocomplete="off">','Misalnya Audio, Alat peraga, Konsumsi.')
      +field('Keterangan (opsional)','it-desc','<textarea id="it-desc" name="description" class="ui-textarea" maxlength="1000" rows="2"></textarea>')
      +field('Jenis','it-type',select('it-type','type',Object.entries(TYPE)))
      +field('Satuan','it-unit','<input id="it-unit" name="unit" class="ui-input" required maxlength="40" autocomplete="off">','Misalnya buah, dus, set.')
      +field('Sumber perolehan awal','it-src',select('it-src','acquisitionSource',Object.entries(SOURCE)))
      +'<label class="ui-check-label inv-check"><input type="checkbox" class="ui-check" name="expiryTracked" value="1" id="it-exp"> Lacak batch dan tanggal kedaluwarsa (FEFO)</label><p class="ui-field__hint">Hanya untuk barang habis pakai seperti susu atau makanan. Pilihan jenis, satuan dan pelacakan tidak dapat diubah setelah disimpan.</p>',
    setup:form=>{const sync=()=>{const ok=form.type.value==='consumable';form.expiryTracked.disabled=!ok;if(!ok)form.expiryTracked.checked=false;};form.type.addEventListener('change',sync);sync();},
    send:v=>post(base('items'),{...v.meta,expectedRevision:0,name:v.name,category:v.category,description:v.description,type:v.type,unit:v.unit,
      tracking:'quantity',acquisitionSource:v.acquisitionSource,status:'active',expiryTracked:v.expiryTracked==='1'})});
}
const archiveItem=i=>openSheet({title:'Arsipkan '+i.name+'?',text:'Barang diarsipkan, bukan dihapus; riwayat stok tetap terbaca. Barang yang masih punya stok, sedang dipinjam atau dalam perjalanan tidak dapat diarsipkan.',label:'Arsipkan barang',
  send:v=>post(base('items')+'/'+encodeURIComponent(i.id),{...v.meta,expectedRevision:i.revision,name:i.name,category:i.category,description:i.description,type:i.type,unit:i.unit,tracking:i.tracking,acquisitionSource:i.acquisitionSource,status:'archived',expiryTracked:i.expiryTracked})});
function itemsPanel(){
  return '<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="item-add">'+uiIcon('plus')+'Tambah barang</button></div>'
    +(items.length?'<ul class="ptn-list">'+items.map(i=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(i.name)+'</strong>'+badge(i.status==='active','Aktif','Diarsipkan')+'</span><span class="ptn-card__meta">'+uiEsc([i.category,TYPE[i.type],'satuan '+i.unit,i.tracking==='individual'?'per unit (belum didukung stok)':'',i.expiryTracked?'batch & kedaluwarsa':''].filter(Boolean).join(' · '))+'</span>'
      +(i.status==='active'?'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--gray" data-act="item-stock" data-id="'+uiEsc(i.id)+'">Lihat stok<span class="ui-sr-only"> '+uiEsc(i.name)+'</span></button><button type="button" class="ui-btn ui-btn--gray" data-act="item-archive" data-id="'+uiEsc(i.id)+'">Arsipkan<span class="ui-sr-only"> '+uiEsc(i.name)+'</span></button></div>':'')+'</li>').join('')+'</ul>'
      :stateHtml('Belum ada barang','Tambahkan barang ke katalog sebelum mencatat stok.'));
}

// ---------- Stok ----------
const item=()=>items.find(i=>i.id===pick.itemId);
async function loadLedger(more=false){
  if(!pick.itemId||!pick.locationId){ledger=null;return;}
  const cursor=more&&ledger?.nextCursor?'&cursor='+encodeURIComponent(ledger.nextCursor):'';
  const {response,data}=await api(base('stock')+'?itemId='+encodeURIComponent(pick.itemId)+'&locationId='+encodeURIComponent(pick.locationId)+'&limit=20'+cursor);
  if(!response.ok){ledger={error:failText(response,data)};return;}
  ledger=more?{...data,movements:[...ledger.movements,...data.movements]}:data;
}
function inSheet(){
  const i=item(),exp=i.expiryTracked;
  openSheet({title:'Catat barang masuk',text:i.name+' di '+pathOf(locations.find(l=>l.id===pick.locationId)),label:'Catat masuk',
    fields:field('Jumlah ('+i.unit+')','st-qty','<input id="st-qty" name="quantity" class="ui-input" type="number" inputmode="numeric" min="1" step="1" required>')
      +field('Sumber','st-src',select('st-src','acquisitionSource',Object.entries(SOURCE),i.acquisitionSource))
      +(exp?field('Kode batch/lot','st-lot','<input id="st-lot" name="code" class="ui-input" required maxlength="60" autocomplete="off">','Tertulis pada kemasan. Jika tidak ada, pakai tanggal terima.')+field('Tanggal kedaluwarsa','st-exp','<input id="st-exp" name="expiresOn" class="ui-input" type="date" required>'):''),
    send:v=>post(base('stock'),{...v.meta,expectedRevision:ledger.revision,itemId:pick.itemId,locationId:pick.locationId,direction:'in',quantity:Number(v.quantity),acquisitionSource:v.acquisitionSource,...(exp?{batch:{code:v.code,expiresOn:v.expiresOn}}:{})})});
}
function outSheet(){
  const i=item(),exp=i.expiryTracked,batches=ledger.batches??[],recommended=batches.find(b=>b.recommended);
  if(exp&&!batches.length)return toast('Tidak ada batch bersaldo di lokasi ini.');
  openSheet({title:'Catat barang keluar',text:i.name+' di '+pathOf(locations.find(l=>l.id===pick.locationId)),label:'Catat keluar',
    fields:field('Jumlah ('+i.unit+')','st-qty','<input id="st-qty" name="quantity" class="ui-input" type="number" inputmode="numeric" min="1" step="1" required>')
      +(exp?field('Batch','st-batch',select('st-batch','batchId',batches.map(b=>[b.batchId,b.code+' · kedaluwarsa '+dateText(b.expiresOn)+' · sisa '+b.balance+(b.recommended?' · disarankan FEFO':b.expired?' · sudah kedaluwarsa':'')]),recommended?.batchId??batches[0].batchId))
        +field('Tujuan','st-purpose',select('st-purpose','purpose',Object.entries(PURPOSE)))
        +'<div class="inv-fefo" hidden><label class="ui-check-label inv-check"><input type="checkbox" class="ui-check" name="fefoException" value="1"> Saya sengaja tidak memakai batch yang disarankan (pengecualian FEFO)</label><p class="ui-field__hint">Pengecualian dicatat bersama alasan Anda.</p></div>':''),
    setup:form=>{if(!exp)return;const box=form.querySelector('.inv-fefo');const sync=()=>{const chosen=batches.find(b=>b.batchId===form.batchId.value);const need=form.purpose.value==='distribute'&&recommended&&chosen&&chosen.expiresOn!==recommended.expiresOn&&!chosen.expired;box.hidden=!need;form.fefoException.required=!!need;};form.batchId.addEventListener('change',sync);form.purpose.addEventListener('change',sync);sync();},
    send:v=>post(base('stock'),{...v.meta,expectedRevision:ledger.revision,itemId:pick.itemId,locationId:pick.locationId,direction:'out',quantity:Number(v.quantity),
      ...(exp?{batchId:v.batchId,purpose:v.purpose,...(v.fefoException==='1'?{fefoException:true}:{})}:{})})});
}
function batchBadge(b){
  if(b.expired)return '<span class="ui-badge ui-badge--cancelled">'+uiIcon('circle-alert')+'Kedaluwarsa</span>';
  return (b.recommended?'<span class="ui-badge ui-badge--published">'+uiIcon('circle-check')+'Pakai dulu (FEFO)</span>':'')
    +(b.expiringSoon?'<span class="ui-badge ui-badge--draft">'+uiIcon('history')+'Segera kedaluwarsa</span>':'');
}
function movementText(m){
  const kind=m.countId?'Penyesuaian opname':m.transferId?(m.direction==='in'?'Terima transfer':'Kirim transfer'):m.loanId?(m.direction==='in'?'Kembali dari pinjaman':'Dipinjam'):m.direction==='in'?'Masuk':'Keluar';
  const extra=[m.acquisitionSource?SOURCE[m.acquisitionSource]:'',m.purpose?PURPOSE[m.purpose]:'',m.batchCode?'batch '+m.batchCode:'',m.fefoException?'pengecualian FEFO':''].filter(Boolean).join(' · ');
  return '<li class="ptn-history__item"><div><strong>'+(m.direction==='in'?'+':'−')+m.quantity+' · '+uiEsc(kind)+'</strong><span>'+uiEsc(dateText(m.at)+(extra?' · '+extra:'')+' · saldo '+m.balance)+'</span><span>'+uiEsc(m.reason)+'</span></div></li>';
}
function stockPanel(){
  const activeLocations=locations.filter(l=>l.status==='active'),activeItems=items.filter(i=>i.status==='active'&&i.tracking==='quantity');
  const picker='<div class="inv-pick">'+field('Lokasi','pick-loc',select('pick-loc','locationId',[['','Pilih lokasi…'],...activeLocations.map(l=>[l.id,pathOf(l)])],pick.locationId,' data-pick="locationId"'))
    +field('Barang','pick-item',select('pick-item','itemId',[['','Pilih barang…'],...activeItems.map(i=>[i.id,i.name+' ('+i.unit+')'])],pick.itemId,' data-pick="itemId"'))+'</div>';
  if(!pick.itemId||!pick.locationId)return picker+stateHtml('Pilih lokasi dan barang','Saldo, batch dan riwayat tampil setelah keduanya dipilih.');
  if(!ledger)return picker;
  if(ledger.error)return picker+stateHtml('Stok gagal dimuat',ledger.error,{alert:true,retry:true});
  const i=item();
  return picker+'<section class="ptn-section" aria-labelledby="inv-h-saldo"><h2 id="inv-h-saldo" class="ui-sr-only">Saldo</h2><div class="ui-stat-row"><div class="ui-stat ui-stat--blue"><span class="ui-stat__label">Saldo</span><span class="ui-stat__value">'+ledger.balance+' '+uiEsc(i.unit)+'</span></div></div>'
    +'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--primary" data-act="stock-in">'+uiIcon('plus')+'Catat masuk</button><button type="button" class="ui-btn ui-btn--dark" data-act="stock-out">Catat keluar</button></div></section>'
    +(ledger.batches?'<section class="ptn-section" aria-labelledby="inv-h-batch"><h2 id="inv-h-batch">Batch (urut kedaluwarsa)</h2>'+(ledger.batches.length?'<ul class="ptn-history">'+ledger.batches.map(b=>'<li class="ptn-history__item"><div><strong>'+uiEsc(b.code)+' · '+b.balance+' '+uiEsc(i.unit)+'</strong><span>Kedaluwarsa '+uiEsc(dateText(b.expiresOn))+(b.expired?' ('+(-b.daysLeft)+' hari lalu)':' ('+b.daysLeft+' hari lagi)')+'</span></div>'+'<span class="inv-badges">'+batchBadge(b)+'</span></li>').join('')+'</ul>':'<p class="ptn-text">Belum ada batch bersaldo.</p>')+'</section>':'')
    +'<section class="ptn-section" aria-labelledby="inv-h-riwayat"><h2 id="inv-h-riwayat">Riwayat pergerakan</h2>'+(ledger.movements.length?'<ul class="ptn-history">'+ledger.movements.map(movementText).join('')+'</ul>'+(ledger.nextCursor?'<button type="button" class="ui-btn ui-btn--secondary" data-act="stock-more">Muat riwayat lebih lama</button>':''):'<p class="ptn-text">Belum ada pergerakan untuk barang ini di lokasi ini.</p>')+'</section>';
}

// ---------- Kerangka ----------
function render(){
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+'<div class="ui-tabs" role="tablist" aria-label="Bagian inventaris">'+TABS.map(([k,l])=>'<button type="button" role="tab" class="ui-tab" id="inv-tab-'+k+'" aria-controls="inv-panel" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+l+'</button>').join('')+'</div>'
    +'<div id="inv-panel" role="tabpanel" aria-labelledby="inv-tab-'+tab+'">'+(tab==='stok'?stockPanel():tab==='barang'?itemsPanel():locationsPanel())+'</div>';
}
async function refresh(){
  const mine=++seq;
  if(tab==='stok'){await loadLedger();}else{await Promise.all([loadLocations(),all(base('items'),'items').then(rows=>{items=rows;})]);}
  if(mine===seq)render();
}
async function load(){
  const mine=++seq;
  root.setAttribute('aria-busy','true');
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=head()+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  try{
    const [rows]=await Promise.all([all(base('items'),'items'),loadLocations()]);
    if(mine!==seq)return;
    items=rows;await loadLedger();render();
  }catch(error){
    if(mine!==seq)return;
    if([401,403].includes(error.status))return denied();
    root.removeAttribute('aria-busy');
    root.innerHTML=head()+stateHtml('Inventaris gagal dimuat',error.status===503?'Fitur inventaris uji belum aktif di server ini.':'Server tidak menjawab. Tidak ada yang berubah pada data inventaris.',{alert:true,retry:true});
  }
}
root.addEventListener('change',async e=>{
  const key=e.target.dataset?.pick;if(!key)return;
  pick[key]=e.target.value;ledger=null;render();await loadLedger();render();
  document.getElementById(key==='itemId'?'pick-item':'pick-loc')?.focus();
});
root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;history.replaceState(null,'','#'+tab);render();document.getElementById('inv-tab-'+tab)?.focus();return;}
  const act=t.dataset.act,byId=list=>list.find(x=>x.id===t.dataset.id);
  if(act==='retry')return void load();
  if(act==='loc-add')return locationSheet(null);
  if(act==='loc-child')return locationSheet(byId(locations));
  if(act==='loc-archive')return archiveLocation(byId(locations));
  if(act==='item-add')return itemSheet();
  if(act==='item-archive')return archiveItem(byId(items));
  if(act==='item-stock'){pick.itemId=t.dataset.id;tab='stok';history.replaceState(null,'','#stok');await loadLedger();render();return;}
  if(act==='stock-in')return inSheet();
  if(act==='stock-out')return outSheet();
  if(act==='stock-more'){await loadLedger(true);render();}
});
tab=TABS.some(([k])=>'#'+k===location.hash)?location.hash.slice(1):'stok';
void resumeMsaSession(async()=>{org=msaActiveOrganization()?.id??'';await load();},{onDenied:()=>denied()});

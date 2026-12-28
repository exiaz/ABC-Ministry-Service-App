import {msaActiveOrganization,msaAnnounce,msaConflictText,msaFetch,msaFocusAdded,msaUnsureText,reopened,refocus,resumeMsaSession,uiEsc,uiFormValues,uiIcon,uiNumber} from './msa-session.js';

// Inventaris Fase 3 (3I-a): lokasi, katalog barang dan stok per barang+lokasi (saldo, batch FEFO, riwayat, catat masuk/keluar).
// Server memeriksa izin pada setiap permintaan; tombol yang tampil bukan jaminan izin, jawaban 403 ditampilkan sebagai teks.
// Gaya memakai ptn-* (ui/msa-partners.css) dan inv-* (ui/msa-inventory.css).
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const LEVELS=['building','floor','room','rack'];
const LEVEL={building:'Gedung',floor:'Lantai',room:'Ruang/Gudang',rack:'Rak'};
const TYPE={durable:'Tahan lama',consumable:'Habis pakai'};
const SOURCE={purchased:'Dibeli',donated:'Donasi',transferred:'Pindahan',other:'Lainnya'};
// P5 (a): donor category only, never a donor name (shown when the server reports donorCategories).
const DONOR={individual:'Perorangan',church:'Gereja',institution:'Lembaga atau yayasan',business:'Usaha',unrecorded:'Tidak dicatat'};
const PURPOSE={distribute:'Dibagikan',dispose:'Dimusnahkan'};
// R5: 'stok' is the location browser (label Lokasi); 'lokasi' manages the tree (Atur lokasi). Hash keys stay the same.
const TABS=[['stok','Lokasi'],['barang','Barang'],['transfer','Transfer'],['opname','Opname'],['pinjam','Pinjam'],['lokasi','Atur lokasi']];
// Bagian alur kerja (3I-b): sumber API, kunci daftar dan izin baca yang dibutuhkan.
const FLOWS={transfer:['transfers','transfers'],opname:['counts','counts'],pinjam:['loans','loans']};
// custody: K49 view for a location custodian without organization inventory permissions.
let custody=false,org='',tab='stok',locations=[],items=[],pick={itemId:'',locationId:''},ledger=null,here=null,spread=null,flows={},seq=0,report=null;
// Funding source filter of the unit list: '' is all, 'none' is not recorded; fundAt is the location it was chosen for.
let fund='',fundAt='';
const base=resource=>API+'organizations/'+encodeURIComponent(org)+'/inventory-'+resource;
const dateText=value=>value?new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(typeof value==='string'?new Date(value+'T00:00:00+07:00'):value):'';

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
// Reads that fill one part of the page: a lost connection becomes an error with a retry instead of an endless spinner.
const read=path=>api(path).catch(()=>({response:{ok:false,status:0},data:{error:'Server tidak menjawab. Coba lagi.'}}));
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
  if(response.status===403)return data?.error&&/berbeda|Hanya/.test(data.error)?data.error:'Akun Anda tidak punya izin untuk tindakan ini.';
  if(response.status===503)return 'Fitur inventaris uji belum aktif di server ini.';
  if(response.status===409&&data?.error)return msaConflictText(data.error);
  return data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.';
}
const badge=(ok,yes,no)=>ok?'<span class="ui-badge ui-badge--published">'+uiIcon('circle-check')+yes+'</span>':'<span class="ui-badge ui-badge--cancelled">'+uiIcon('ban')+no+'</span>';
const stateHtml=(title,text,{alert=false,retry=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+'</div>';
const tabs=()=>custody?TABS.filter(([k])=>['stok','opname','pinjam'].includes(k)):TABS;
// P6 port (69694d1): a custodian sees which top-level places they keep.
const guardedText=()=>{const ids=new Set(locations.map(l=>l.id)),names=locations.filter(l=>l.status==='active'&&!ids.has(l.parentId)).map(l=>l.name);
  return names.length?'Lokasi yang Anda jaga: '+names.slice(0,3).join(', ')+(names.length>3?' dan '+(names.length-3)+' lainnya':''):'Lokasi yang Anda jaga';};
const head=()=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Inventaris</h1><p>'+uiEsc(custody?guardedText():'Lokasi, barang dan stok organisasi')+'</p></div></header>';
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
// Paket 3: funding source of a purchase (shown when the server reports fundingSources); grant fields only for Hibah.
const FUNDING={hibah:'Hibah',operasional:'Operasional',donasi:'Dana donasi'};
const fundingFields=(id,label,hint)=>field(label,id,select(id,'fundingSource',[['','Tidak dicatat'],...Object.entries(FUNDING)]).replace(' required',''),hint)
  +'<div data-grant hidden>'+field('Nama program hibah',id+'-name','<input id="'+id+'-name" name="grantName" class="ui-input" maxlength="80" autocomplete="off">')
  +field('Tahun hibah',id+'-year','<input id="'+id+'-year" name="grantYear" class="ui-input" type="number" inputmode="numeric" min="2000" step="1">')+'</div>';
const fundingSetup=form=>{
  const source=form.elements.fundingSource,grant=form.querySelector('[data-grant]'),acquired=form.elements.acquisitionSource;if(!source)return;
  // Disabled grant inputs are neither validated nor sent, so a hidden or stale value never blocks the form.
  const sync=()=>{const on=source.value==='hibah'&&(!acquired||acquired.value==='purchased');grant.hidden=!on;grant.querySelectorAll('input').forEach(input=>{input.required=on;input.disabled=!on;});};
  form.addEventListener('change',sync);sync();
};
const fundingValue=v=>!v.fundingSource?{}:{funding:v.fundingSource==='hibah'?{source:'hibah',grantName:v.grantName,grantYear:Number(v.grantYear)}:{source:v.fundingSource}};
const fundingText=f=>f?FUNDING[f.source]+(f.source==='hibah'?' '+f.grantName+' '+f.grantYear:''):'';
// requestId tetap selama satu lembar terbuka, sehingga kirim ulang setelah koneksi putus memakai pengajuan yang sama.
// New records get a ready reason (editable); changes to existing data still need a written one.
function openSheet({title,text='',fields='',label,reason='',send,setup}){
  const requestId=crypto.randomUUID(),opener=document.activeElement;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +field('Alasan','inv-reason','<textarea id="inv-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2" aria-describedby="inv-reason-hint">'+uiEsc(reason)+'</textarea>','Minimal 5 huruf. Alasan dicatat di riwayat.')
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  let saving=false,unsure=false;
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  d.addEventListener('click',e=>{if(!saving&&(e.target===d||e.target.closest('[data-close]')))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('ptn-h1'))?.focus();if(unsure)void refresh();});
  const form=d.querySelector('form');
  setup?.(form);
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(saving)return;
    const err=form.querySelector('.ptn-err'),button=form.querySelector('[type=submit]');
    saving=true;err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';form.setAttribute('aria-busy','true');
    try{
      const values=uiFormValues(form);
      const {response,data}=await send({...values,meta:{requestId,confirmed:true,reason:values.reason}});
      if(response.ok){saving=unsure=false;d.close();toast('Berhasil disimpan.');await refresh();
        // The redraw removes the button that opened the dialog; keep the keyboard on this page part, not at the top.
        if(document.activeElement===document.body)(document.getElementById('inv-tab-'+tab)??document.getElementById('ptn-h1'))?.focus({preventScroll:true});}
      // Keep the sheet open: what was typed stays readable. After a conflict the page behind it loads the current data.
      else{err.textContent=failText(response,data);err.hidden=false;err.scrollIntoView({block:'nearest'});if(response.status===409)void refresh();}
    }catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{saving=false;button.disabled=false;button.textContent=label;form.removeAttribute('aria-busy');refocus(button);}
  });
  document.body.append(d);d.showModal();return d;
}

// ---------- Lokasi ----------
const pathOf=location=>{const names=[],seen=new Set();for(let l=location;l&&!seen.has(l.id);l=locations.find(x=>x.id===l.parentId)){seen.add(l.id);names.unshift(l.name);}return names.join(' › ');};
async function loadLocations(progress){
  // Pohon kecil pada pilot: muat gedung lalu anak per tingkat secara paralel. Rak tidak memiliki anak.
  const rows=await all(base('locations'),'locations');
  let wave=rows.filter(l=>l.type!=='rack'&&l.status==='active');
  while(wave.length){
    const children=(await Promise.all(wave.map(l=>all(base('locations')+'?parentId='+encodeURIComponent(l.id),'locations')))).flat();
    rows.push(...children);locations=sortLocations([...rows]);progress?.();
    wave=children.filter(l=>l.type!=='rack'&&l.status==='active');
  }
  locations=sortLocations(rows);
}
function sortLocations(rows){
  const byId=new Map(rows.map(r=>[r.id,r])),order=new Map(),visiting=new Set();
  const key=l=>{
    if(order.has(l.id))return order.get(l.id);
    if(visiting.has(l.id))return '';
    visiting.add(l.id);
    const parent=l.parentId?byId.get(l.parentId):null;
    const value=(parent?key(parent):'')+'/'+String(l.name??'').toLocaleLowerCase('id')+'#'+l.id;
    visiting.delete(l.id);order.set(l.id,value);return value;
  };
  return rows.sort((a,b)=>key(a).localeCompare(key(b),'id'));
}
function locationSheet(parent){
  const type=parent?LEVELS[LEVELS.indexOf(parent.type)+1]:'building';
  openSheet({title:'Tambah '+LEVEL[type].toLowerCase()+(parent?' di '+parent.name:''),label:'Simpan lokasi',reason:'Lokasi baru',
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
  openSheet({title:'Tambah barang',label:'Simpan barang',reason:'Barang baru',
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
async function loadLedger(more=false,mine=seq){
  if(!pick.itemId||!pick.locationId){ledger=null;return;}
  const current=ledger,itemId=pick.itemId,locationId=pick.locationId;
  const cursor=more&&current?.nextCursor?'&cursor='+encodeURIComponent(current.nextCursor):'';
  const {response,data}=await read(base('stock')+'?itemId='+encodeURIComponent(itemId)+'&locationId='+encodeURIComponent(locationId)+'&limit=20'+cursor);
  if(mine!==seq||pick.itemId!==itemId||pick.locationId!==locationId)return;
  if(!response.ok){if(cursor)toast(failText(response,data));else ledger={error:failText(response,data)};return;}
  ledger=more&&current?.movements?{...data,movements:[...current.movements,...data.movements]}:data;
}
// R5: items with stock at the open location (GET inventory-stock?locationId=). Only while no item is open.
async function loadHere(mine=seq){
  const locationId=pick.locationId;
  if(locationId!==fundAt){fundAt=locationId;fund='';}
  if(!locationId||pick.itemId){here=null;return;}
  const [{response,data},unitRows,incoming]=await Promise.all([read(base('stock')+'?locationId='+encodeURIComponent(locationId)),loadUnits(locationId),loadUnits(locationId,'toLocationId')]);
  if(mine!==seq||pick.locationId!==locationId)return;
  here=response.ok&&Array.isArray(data?.items)?{locationId,items:data.items,units:unitRows,incoming:incoming??[],funding:data.fundingSources===true}:{locationId,error:failText(response,data)};
}
// Where one item is kept, while an item is picked without a location.
async function loadSpread(mine=seq){
  const i=item();
  if(!i||pick.locationId){spread=null;return;}
  const places=activeLocations(),id=encodeURIComponent(i.id);let next;
  try{
    const rows=[];
    if(i.tracking==='individual'){
      const units=(await all(base('units')+'?itemId='+id,'units')).filter(u=>u.status==='active');
      rows.push(...places.map(l=>({place:l,balance:units.filter(u=>u.locationId===l.id).length})));
    }
    // shortcut: one request per location, six at a time; add an item filter on the server when an organization has hundreds of locations.
    else for(let n=0;n<places.length&&mine===seq;n+=6)rows.push(...await Promise.all(places.slice(n,n+6).map(async place=>{
      const {response,data}=await api(base('stock')+'?itemId='+id+'&locationId='+encodeURIComponent(place.id)+'&limit=1');
      if(!response.ok)throw Error(failText(response,data));
      return {place,balance:data.balance};
    })));
    next={itemId:i.id,rows:rows.filter(r=>r.balance>0)};
  }catch(error){next={itemId:i.id,error:error.status===403?'Akun Anda belum punya izin melihat bagian ini.':error.status===503?'Fitur ini belum aktif di server uji.':error.name==='TimeoutError'||error instanceof TypeError?'Server tidak menjawab. Coba lagi.':error.message};}
  if(mine===seq&&pick.itemId===i.id&&!pick.locationId)spread=next;
}
// 3J-1: units at a location; null hides the section (registry switched off or not permitted), so the UI implies nothing the API refuses.
async function loadUnits(locationId,filter='locationId'){
  try{return await all(base('units')+'?'+filter+'='+encodeURIComponent(locationId),'units');}catch{return null;}
}
const CONDITION={good:'Baik',damaged:'Rusak',maintenance:'Perbaikan'};
const unitItems=()=>items.filter(i=>i.status==='active'&&i.type==='durable'&&i.tracking==='individual');
const fundKey=u=>u.funding?.source??'none';
// Active units after the funding filter, plus its chips; no chips (and no filter) while there is only one value.
function unitFilter(){
  const rows=(here?.units??[]).filter(u=>u.status==='active');
  const found=Object.entries({...FUNDING,none:'Tidak dicatat'}).map(([k,l])=>[k,l,rows.filter(u=>fundKey(u)===k).length]).filter(([,,n])=>n);
  if(found.length<2||!found.some(([k])=>k===fund))fund='';
  return {rows:fund?rows.filter(u=>fundKey(u)===fund):rows,chips:found.length<2?[]:[['','Semua',rows.length],...found]};
}
function unitSection(){
  if(!Array.isArray(here?.units))return '';
  const add=unitItems().length?'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--secondary" data-act="unit-add">'+uiIcon('plus')+'Daftarkan unit</button></div>':'';
  const {rows,chips}=unitFilter();
  const filter=chips.length?'<div class="ptn-group"><p class="ptn-group__label" id="inv-fund-g">Sumber dana</p><div class="ui-chip-row" role="group" aria-labelledby="inv-fund-g">'+chips.map(([k,l,n])=>'<button type="button" class="ui-chip" data-fund="'+uiEsc(k)+'" aria-pressed="'+(k===fund)+'">'+uiEsc(l+' '+n)+'</button>').join('')+'</div></div>':'';
  const labels=rows.length?'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--gray" data-act="unit-labels">Cetak label tag</button></div>':'';
  return '<section class="ptn-section" aria-labelledby="inv-h-unit"><h2 id="inv-h-unit">Unit aset di sini</h2>'+add+filter+labels
    +(rows.length?'<ul class="ptn-list">'+rows.map(u=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(u.tag+' · '+(u.itemSnapshot?.name??nameOf(u.itemId)))+'</strong>'
      +badge(u.condition==='good','Baik',CONDITION[u.condition]??u.condition)+'</span>'+(u.serial?'<span class="ptn-card__meta">'+uiEsc('Serial '+u.serial)+'</span>':'')
      +(u.funding?'<span class="ptn-card__meta">'+uiEsc('Dana: '+fundingText(u.funding))+'</span>':'')
      +(u.loanId?'<span class="ptn-card__meta">Sedang dipinjam</span>':'')
      +(u.transit?'<span class="ptn-card__meta">'+uiEsc('Dalam perjalanan ke '+pathText(u.transit.locationPath))+'</span>':u.loanId?'':'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--gray" data-act="unit-send" data-id="'+uiEsc(u.id)+'">Kirim<span class="ui-sr-only"> '+uiEsc(u.tag)+'</span></button>'
      +'<button type="button" class="ui-btn ui-btn--gray" data-act="unit-move" data-id="'+uiEsc(u.id)+'">Pindahkan<span class="ui-sr-only"> '+uiEsc(u.tag)+'</span></button>'
      +'<button type="button" class="ui-btn ui-btn--gray" data-act="unit-cond" data-id="'+uiEsc(u.id)+'">Ubah kondisi<span class="ui-sr-only"> '+uiEsc(u.tag)+'</span></button>'
      +'<button type="button" class="ui-btn ui-btn--gray" data-act="unit-retire" data-id="'+uiEsc(u.id)+'">Pensiunkan<span class="ui-sr-only"> '+uiEsc(u.tag)+'</span></button></div>')+'</li>').join('')+'</ul>'
      :'<p class="ptn-text">Belum ada unit aset di lokasi ini.</p>')+'</section>'
    // 3J-3: units sent here wait for a receiver other than the sender.
    +(here.incoming?.length?'<section class="ptn-section" aria-labelledby="inv-h-unit-in"><h2 id="inv-h-unit-in">Unit menuju lokasi ini</h2><ul class="ptn-list">'+here.incoming.map(u=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(u.tag+' · '+(u.itemSnapshot?.name??nameOf(u.itemId)))+'</strong></span>'
      +'<span class="ptn-card__meta">'+uiEsc('Dari '+pathText(u.locationPath))+'</span><div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="unit-receive" data-id="'+uiEsc(u.id)+'">Terima<span class="ui-sr-only"> '+uiEsc(u.tag)+'</span></button></div></li>').join('')+'</ul></section>':'');
}
// P7 option (c): printable text labels with the tag only (no QR encoder in the repo yet). Only the label sheet prints.
// P7: each label carries a QR code of the tag only (no URL, no personal data); without the encoder the text label still prints.
async function printLabels(){
  let qr=null;try{({qrcode:qr}=await import('/vendor/qrcode.mjs'));}catch{/* Text labels only. */}
  const code=tag=>{if(!qr)return '';const q=qr(0,'M');q.addData(tag);q.make();return '<span class="inv-label__qr" aria-hidden="true">'+q.createSvgTag({cellSize:2,margin:8,scalable:true})+'</span>';};
  const {rows}=unitFilter(),loc=locations.find(l=>l.id===pick.locationId);
  document.getElementById('inv-print')?.remove();
  const sheet=document.createElement('div');sheet.id='inv-print';sheet.className='inv-print';
  sheet.innerHTML=rows.map(u=>'<div class="inv-label">'+code(u.tag)+'<span class="inv-label__tag">'+uiEsc(u.tag)+'</span><span>'+uiEsc(u.itemSnapshot?.name??nameOf(u.itemId))+'</span>'
    +(u.serial?'<span>'+uiEsc('SN '+u.serial)+'</span>':'')+'<span>'+uiEsc(loc?pathOf(loc):'')+'</span></div>').join('');
  document.body.append(sheet);
  window.addEventListener('afterprint',()=>sheet.remove(),{once:true});
  window.print();
}
function unitAction(kind,id){
  if(kind==='unit-labels')return void printLabels();
  const u=[...(here?.units??[]),...(here?.incoming??[])].find(x=>x.id===id),step=(action,extra)=>v=>post(base('units')+'/'+encodeURIComponent(u.id),{...v.meta,expectedRevision:u.revision,action,...extra(v)});
  const conditionField=field('Kondisi','un-cond',select('un-cond','condition',Object.entries(CONDITION)));
  if(kind==='unit-add')return openSheet({title:'Daftarkan unit aset',label:'Daftarkan',setup:fundingSetup,
    send:v=>post(base('units'),{...v.meta,expectedRevision:0,itemId:v.itemId,locationId:pick.locationId,tag:v.tag,...(v.serial?{serial:v.serial}:{}),condition:v.condition,...fundingValue(v)}),
    fields:field('Barang','un-item',select('un-item','itemId',[['','Pilih barang…'],...unitItems().map(i=>[i.id,i.name])]))
      +field('Tag aset','un-tag','<input id="un-tag" name="tag" class="ui-input" required maxlength="40" pattern="\\s*[A-Za-z0-9][A-Za-z0-9._\\-]*\\s*" title="Awali dengan huruf atau angka, tanpa spasi." autocomplete="off" aria-describedby="un-tag-hint">','Kode unik yang ditempel pada barang, misalnya PRJ-001. Huruf, angka, titik, garis bawah atau tanda hubung.')
      +field('Nomor seri (opsional)','un-serial','<input id="un-serial" name="serial" class="ui-input" maxlength="80" autocomplete="off">')+conditionField
      +(here?.funding?fundingFields('un-fund','Sumber dana pembelian','Pilih bila unit ini dibeli.'):'')});
  if(!u)return;
  if(kind==='unit-move')return openSheet({title:'Pindahkan '+u.tag,label:'Pindahkan',send:step('move',v=>({locationId:v.locationId})),
    fields:field('Lokasi tujuan','un-loc',select('un-loc','locationId',locationOptions().filter(([k])=>k!==u.locationId)))});
  if(kind==='unit-send')return openSheet({title:'Kirim '+u.tag,label:'Kirim',send:step('dispatch',v=>({locationId:v.locationId})),
    text:'Unit berstatus dalam perjalanan sampai akun lain di lokasi tujuan menerimanya.',
    fields:field('Lokasi tujuan','un-dest',select('un-dest','locationId',locationOptions().filter(([k])=>k!==u.locationId)))});
  if(kind==='unit-receive')return openSheet({title:'Terima '+u.tag,label:'Terima',send:step('receive',()=>({})),text:'Pastikan tag pada barang sama dengan '+u.tag+'.'});
  if(kind==='unit-cond')return openSheet({title:'Kondisi '+u.tag,label:'Simpan kondisi',send:step('condition',v=>({condition:v.condition})),fields:conditionField});
  if(kind==='unit-retire')return openSheet({title:'Pensiunkan '+u.tag,label:'Pensiunkan',send:step('retire',()=>({})),text:'Unit tidak dapat diubah lagi. Tag tetap tercatat dan tidak dapat dipakai unit lain.'});
}
const loadStock=mine=>Promise.all([loadLedger(false,mine),loadHere(mine),loadSpread(mine)]);
// The revision and place are fixed when the sheet opens, so a reload behind it cannot make an outdated entry pass.
const stockTarget=()=>({expectedRevision:ledger.revision,itemId:pick.itemId,locationId:pick.locationId});
function inSheet(){
  const i=item(),exp=i.expiryTracked,target=stockTarget();
  openSheet({title:'Catat barang masuk',text:i.name+' di '+pathOf(locations.find(l=>l.id===pick.locationId)),label:'Catat masuk',setup:fundingSetup,
    fields:field('Jumlah ('+i.unit+')','st-qty',uiNumber('st-qty','quantity'))
      +field('Sumber','st-src',select('st-src','acquisitionSource',Object.entries(SOURCE),i.acquisitionSource))
      +(ledger.donorCategories?field('Kategori donor (bila sumber Donasi)','st-donor',select('st-donor','donorCategory',[['','Pilih bila donasi…'],...Object.entries(DONOR)]).replace(' required',''),'Tanpa nama donor. Diabaikan bila sumber bukan Donasi.'):'')
      +(ledger.fundingSources?fundingFields('st-fund','Sumber dana (bila Dibeli)','Diabaikan bila sumber bukan Dibeli.'):'')
      +(exp?field('Kode batch/lot','st-lot','<input id="st-lot" name="code" class="ui-input" required maxlength="60" autocomplete="off">','Tertulis pada kemasan. Jika tidak ada, pakai tanggal terima.')+field('Tanggal kedaluwarsa','st-exp','<input id="st-exp" name="expiresOn" class="ui-input" type="date" required>'):''),
    send:v=>post(base('stock'),{...v.meta,...target,direction:'in',quantity:Number(v.quantity),acquisitionSource:v.acquisitionSource,...(v.acquisitionSource==='donated'&&v.donorCategory?{donorCategory:v.donorCategory}:{}),...(v.acquisitionSource==='purchased'?fundingValue(v):{}),...(exp?{batch:{code:v.code,expiresOn:v.expiresOn}}:{})})});
}
function outSheet(){
  const i=item(),target=stockTarget(),exp=i.expiryTracked,batches=ledger.batches??[],recommended=batches.find(b=>b.recommended);
  if(exp&&!batches.length)return toast('Tidak ada batch bersaldo di lokasi ini.');
  openSheet({title:'Catat barang keluar',text:i.name+' di '+pathOf(locations.find(l=>l.id===pick.locationId)),label:'Catat keluar',
    fields:field('Jumlah ('+i.unit+')','st-qty',uiNumber('st-qty','quantity'))
      +(exp?field('Batch','st-batch',select('st-batch','batchId',batches.map(b=>[b.batchId,b.code+' · kedaluwarsa '+dateText(b.expiresOn)+' · sisa '+b.balance+(b.recommended?' · disarankan FEFO':b.expired?' · sudah kedaluwarsa':'')]),recommended?.batchId??batches[0].batchId))
        +field('Tujuan','st-purpose',select('st-purpose','purpose',Object.entries(PURPOSE)))
        +'<div class="inv-fefo" hidden><label class="ui-check-label inv-check"><input type="checkbox" class="ui-check" name="fefoException" value="1"> Saya sengaja tidak memakai batch yang disarankan (pengecualian FEFO)</label><p class="ui-field__hint">Pengecualian dicatat bersama alasan Anda.</p></div>':''),
    setup:form=>{if(!exp)return;const box=form.querySelector('.inv-fefo');const sync=()=>{const chosen=batches.find(b=>b.batchId===form.batchId.value);const need=form.purpose.value==='distribute'&&recommended&&chosen&&chosen.expiresOn!==recommended.expiresOn&&!chosen.expired;box.hidden=!need;form.fefoException.required=!!need;};form.batchId.addEventListener('change',sync);form.purpose.addEventListener('change',sync);sync();},
    send:v=>post(base('stock'),{...v.meta,...target,direction:'out',quantity:Number(v.quantity),
      ...(exp?{batchId:v.batchId,purpose:v.purpose,...(v.fefoException==='1'?{fefoException:true}:{})}:{})})});
}
// 3F-R: monthly donation and usage report for the open item+location (flag ABC_MSA_INVENTORY_REPORTS on the server).
const pairKey=()=>pick.itemId+'|'+pick.locationId;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(new Date()),thisMonth=()=>today().slice(0,7);
const ISSUED={distribute:'Dibagikan',dispose:'Dimusnahkan',transfer:'Ditransfer',loan:'Dipinjamkan',other:'Lainnya'};
const parts=(labels,group)=>Object.entries(group).filter(([,n])=>n>0).map(([k,n])=>(labels[k]??k)+' '+n).join(' · ')||'tidak ada';
function reportSection(i){
  const mine=report?.key===pairKey()?report:null,month=mine?.month??thisMonth(),r=mine?.data;
  const row=(title,text)=>'<li class="ptn-history__item"><div><strong>'+uiEsc(title)+'</strong><span>'+uiEsc(text)+'</span></div></li>';
  const body=!mine?'':mine.loading?'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat laporan…</p></div>'
    :mine.error?stateHtml('Laporan tidak dapat ditampilkan',mine.error,{alert:true})
    :'<ul class="ptn-history" aria-live="polite">'+row('Saldo '+r.opening+' → '+r.closing+' '+i.unit,r.movements+' pergerakan bulan ini')
      +row('Diterima',parts(SOURCE,r.received))+row('Dikeluarkan',parts(ISSUED,r.issued))
      +(r.adjustments.in||r.adjustments.out?row('Penyesuaian opname','+'+r.adjustments.in+' · −'+r.adjustments.out):'')
      +(r.loanReturns?row('Kembali dari pinjaman',String(r.loanReturns)):'')+(r.fefoExceptions?row('Pengecualian FEFO',r.fefoExceptions+' kali'):'')
      +r.batches.map(b=>row('Batch '+b.code,'masuk '+b.in+' · keluar '+b.out+' · kedaluwarsa '+dateText(b.expiresOn))).join('')+'</ul>';
  return '<section class="ptn-section" aria-labelledby="inv-h-lapor"><h2 id="inv-h-lapor">Laporan bulanan</h2><div class="ptn-actions">'
    +field('Bulan','inv-month','<input id="inv-month" type="month" class="ui-input" value="'+uiEsc(month)+'">')
    +'<button type="button" class="ui-btn ui-btn--secondary" data-act="stock-report">Tampilkan laporan</button></div>'+body+'</section>';
}
async function loadReport(){
  const month=document.getElementById('inv-month')?.value??'';
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return toast('Pilih bulan laporan.');
  const key=pairKey(),mine={key,month,loading:true};let next;report=mine;render();
  try{
    const {response,data}=await api(base('stock')+'?itemId='+encodeURIComponent(pick.itemId)+'&locationId='+encodeURIComponent(pick.locationId)+'&month='+month);
    next=response.ok&&data?.report?{key,month,data:data.report}:{key,month,error:response.status===503?'Laporan bulanan belum aktif di server uji.':response.status===403?'Akun Anda belum punya izin melihat laporan ini.':data?.error??'Laporan gagal dimuat.'};
  }catch{next={key,month,error:'Server tidak menjawab. Coba lagi.'};}
  if(report!==mine)return;
  report=next;if(tab==='stok'&&pairKey()===key)render();
}
function batchBadge(b){
  if(b.expired)return '<span class="ui-badge ui-badge--cancelled">'+uiIcon('circle-alert')+'Kedaluwarsa</span>';
  return (b.recommended?'<span class="ui-badge ui-badge--published">'+uiIcon('circle-check')+'Pakai dulu (FEFO)</span>':'')
    +(b.expiringSoon?'<span class="ui-badge ui-badge--draft">'+uiIcon('history')+'Segera kedaluwarsa</span>':'');
}
function movementText(m){
  const kind=m.countId?'Penyesuaian opname':m.transferId?(m.direction==='in'?'Terima transfer':'Kirim transfer'):m.loanId?(m.direction==='in'?'Kembali dari pinjaman':'Dipinjam'):m.direction==='in'?'Masuk':'Keluar';
  const extra=[m.acquisitionSource?SOURCE[m.acquisitionSource]+(m.donorCategory?' ('+DONOR[m.donorCategory]+')':''):'',m.funding?'dana '+fundingText(m.funding):'',m.purpose?PURPOSE[m.purpose]:'',m.batchCode?'batch '+m.batchCode:'',m.fefoException?'pengecualian FEFO':''].filter(Boolean).join(' · ');
  return '<li class="ptn-history__item"><div><strong>'+(m.direction==='in'?'+':'−')+m.quantity+' · '+uiEsc(kind)+'</strong><span>'+uiEsc(m.reason)+'</span></div><div class="ptn-history__side"><span>'+uiEsc(dateText(m.at)+(extra?' · '+extra:''))+'</span><span class="ui-badge ui-badge--published">Saldo '+m.balance+'</span></div></li>';
}
function stockPanel(){
  const activeLocations=locations.filter(l=>l.status==='active'),activeItems=items.filter(i=>i.status==='active'&&i.tracking==='quantity');
  const picker='<div class="inv-pick">'+field('Lokasi','pick-loc',select('pick-loc','locationId',[['','Pilih lokasi…'],...activeLocations.map(l=>[l.id,pathOf(l)])],pick.locationId,' data-pick="locationId"'))
    +field('Barang','pick-item',select('pick-item','itemId',[['','Pilih barang…'],...activeItems.map(i=>[i.id,i.name+' ('+i.unit+')'])],pick.itemId,' data-pick="itemId"'))+'</div>';
  if(!pick.locationId)return item()?crumbView()+picker+spreadView():picker+browseView();
  if(!pick.itemId)return crumbView()+picker+browseView();
  if(!ledger)return picker+'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat stok…</p></div>';
  if(ledger.error)return picker+stateHtml('Stok gagal dimuat',ledger.error,{alert:true,retry:true});
  const i=item(),loc=locations.find(l=>l.id===pick.locationId);
  if(!i)return picker+stateHtml('Barang tidak ditemukan','Pilih barang aktif dari daftar untuk melihat saldo.');
  return crumbView()+picker+'<section class="ptn-section" aria-labelledby="inv-h-saldo"><h2 id="inv-h-saldo" class="ui-sr-only">Saldo</h2><div class="inv-summary"><div class="inv-summary__metric"><span class="inv-summary__label">Saldo</span><p class="inv-summary__value">'+ledger.balance+' '+uiEsc(i.unit)+'</p><span class="inv-summary__context">'+uiEsc(i.name+(loc?' · '+pathOf(loc):''))+'</span></div>'
    +'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--primary" data-act="stock-in">'+uiIcon('plus')+'Catat masuk</button><button type="button" class="ui-btn ui-btn--dark" data-act="stock-out">Catat keluar</button></div></div></section>'
    +(ledger.batches?'<section class="ptn-section" aria-labelledby="inv-h-batch"><h2 id="inv-h-batch">Batch (urut kedaluwarsa)</h2>'+(ledger.batches.length?'<ul class="ptn-history">'+ledger.batches.map(b=>'<li class="ptn-history__item"><div><strong>'+uiEsc(b.code)+' · '+b.balance+' '+uiEsc(i.unit)+'</strong><span>Kedaluwarsa '+uiEsc(dateText(b.expiresOn))+(b.expired?' ('+(-b.daysLeft)+' hari lalu)':' ('+b.daysLeft+' hari lagi)')+'</span></div>'+'<span class="inv-badges">'+batchBadge(b)+'</span></li>').join('')+'</ul>':'<p class="ptn-text">Belum ada batch bersaldo.</p>')+'</section>':'')
    +reportSection(i)
    +'<section class="ptn-section" aria-labelledby="inv-h-riwayat"><h2 id="inv-h-riwayat">Riwayat pergerakan</h2>'+(ledger.movements.length?'<ul class="ptn-history">'+ledger.movements.map(movementText).join('')+'</ul>'+(ledger.nextCursor?'<button type="button" class="ui-btn ui-btn--secondary" data-act="stock-more">Muat riwayat lebih lama</button>':''):'<p class="ptn-text">Belum ada pergerakan untuk barang ini di lokasi ini.</p>')+'</section>';
}


// R5: breadcrumb, child locations and the items stored at the open location.
const shown=l=>l&&locations.includes(l);
function crumbView(){
  const trail=[],seen=new Set();
  for(let l=locations.find(x=>x.id===pick.locationId);shown(l)&&!seen.has(l.id);l=locations.find(x=>x.id===l.parentId)){seen.add(l.id);trail.unshift(l);}
  const last=trail.at(-1),open=!!pick.itemId;
  return '<nav aria-label="Lokasi"><ol class="ui-crumb inv-crumb"><li><button type="button" data-act="loc-open" data-id="">Semua lokasi</button></li>'
    +trail.map(l=>'<li>'+(l===last&&!open?'<span aria-current="page">'+uiEsc(l.name)+'</span>':'<button type="button" data-act="loc-open" data-id="'+uiEsc(l.id)+'">'+uiEsc(l.name)+'</button>')+'</li>').join('')+'</ol></nav>';
}
function locationRows(rows){
  return '<ul class="ui-item-list">'+rows.map(l=>{const kids=locations.filter(c=>c.parentId===l.id&&c.status==='active').length;
    return '<li class="ui-item-row"><button type="button" class="inv-row" data-act="loc-open" data-id="'+uiEsc(l.id)+'"><span class="ui-disc ui-disc--sm ui-disc--yellow">'+uiIcon('map-pin')+'</span><span class="ui-item-row__body"><span class="ui-item-row__title">'+uiEsc(l.name)+'</span><span class="ui-item-row__meta">'+uiEsc(LEVEL[l.type]+(kids?' · '+kids+' di dalamnya':''))+'</span></span>'+uiIcon('chevron-right')+'</button></li>';}).join('')+'</ul>';
}
function spreadView(){
  const i=item(),unit=i.tracking==='individual'?'unit':i.unit,ready=spread?.itemId===i.id;
  const body=!ready?'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat stok…</p></div>'
    :spread.error?stateHtml('Stok gagal dimuat',spread.error,{alert:true,retry:true})
    :spread.rows.length?'<p class="ptn-text">Total '+spread.rows.reduce((n,r)=>n+r.balance,0)+' '+uiEsc(unit)+' di '+spread.rows.length+' lokasi.</p><ul class="ui-item-list">'+spread.rows.map(({place:l,balance})=>'<li class="ui-item-row"><button type="button" class="inv-row" data-act="'+(i.tracking==='individual'?'loc-open':'place-open')+'" data-id="'+uiEsc(l.id)+'"><span class="ui-item-row__body"><span class="ui-item-row__title">'+uiEsc(l.name)+'</span><span class="ui-item-row__meta">'+uiEsc(l.parentId?pathOf(l):LEVEL[l.type])+'</span></span><span class="ui-item-row__qty">'+balance+'<small>'+uiEsc(unit)+'</small></span></button></li>').join('')+'</ul>'
    :'<p class="ptn-text">Belum ada stok di lokasi mana pun. '+(i.tracking==='individual'?'Buka lokasinya untuk mendaftarkan unit.':'Pilih lokasi di atas untuk mencatat barang masuk.')+'</p>';
  return '<section class="ptn-section" aria-labelledby="inv-h-sebar"><h2 id="inv-h-sebar" tabindex="-1">Stok '+uiEsc(i.name)+'</h2>'+body+'</section>';
}
function browseView(){
  const active=locations.filter(l=>l.status==='active');
  if(!pick.locationId){
    // Roots: no parent, or a parent this account cannot see (custodian view).
    const roots=active.filter(l=>!l.parentId||!active.some(p=>p.id===l.parentId));
    return '<section class="ptn-section" aria-labelledby="inv-h-semua"><h2 id="inv-h-semua">Semua lokasi</h2>'+(roots.length?locationRows(roots):stateHtml('Belum ada lokasi',custody?'Belum ada lokasi yang Anda pegang.':'Belum ada lokasi aktif yang bisa Anda lihat.'))+'</section>';
  }
  const kids=active.filter(l=>l.parentId===pick.locationId);
  const list=!here||here.locationId!==pick.locationId?'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat barang…</p></div>'
    :here.error?stateHtml('Barang di lokasi ini gagal dimuat',here.error,{alert:true,retry:true})
    :here.items.length?'<ul class="ui-item-list">'+here.items.map(r=>{const i=items.find(x=>x.id===r.itemId);return '<li class="ui-item-row"><button type="button" class="inv-row" data-act="item-open" data-id="'+uiEsc(r.itemId)+'"><span class="ui-item-row__body"><span class="ui-item-row__title">'+uiEsc(i?.name??'Barang tidak aktif')+'</span><span class="ui-item-row__meta">'+uiEsc(i?TYPE[i.type]??'':'')+'</span></span><span class="ui-item-row__qty">'+r.balance+'<small>'+uiEsc(i?.unit??'')+'</small></span></button></li>';}).join('')+'</ul>'
    :'<p class="ptn-text">Belum ada barang di lokasi ini.</p>';
  return (kids.length?'<section class="ptn-section" aria-labelledby="inv-h-anak"><h2 id="inv-h-anak">Di dalam lokasi ini</h2>'+locationRows(kids)+'</section>':'')
    +'<section class="ptn-section" aria-labelledby="inv-h-sini"><h2 id="inv-h-sini">Barang di sini</h2>'+list+'</section>'+unitSection();
}

// ---------- Transfer, opname, pinjam (3I-b) ----------
// An archived room hides the shelves inside it, so an old loan can point to a place that is not in the list.
const nameOf=id=>items.find(i=>i.id===id)?.name??'Barang tidak ada di daftar';
const unitOf=id=>items.find(i=>i.id===id)?.unit??'';
const placeOf=id=>{const l=locations.find(x=>x.id===id);return l?pathOf(l):'Lokasi tidak ada di daftar';};
const pathText=path=>Array.isArray(path)?path.map(p=>p.name).join(' › '):'';
const STATUS={
  requested:['Diminta','history','draft'],in_transit:['Dalam perjalanan','arrow-right','draft'],received:['Diterima','circle-check','published'],
  open:['Sedang dihitung','list-checks','draft'],submitted:['Menunggu persetujuan','history','draft'],approved:['Disetujui','circle-check','published'],
  rejected:['Ditolak','circle-x','cancelled'],cancelled:['Dibatalkan','ban','cancelled'],checked_out:['Sedang dipinjam','arrow-right','draft'],closed:['Selesai','circle-check','published']
};
const statusBadge=s=>{const [label,icon,tone]=STATUS[s]??[s,'info','draft'];return '<span class="ui-badge ui-badge--'+tone+'">'+uiIcon(icon)+uiEsc(label)+'</span>';};
async function loadFlow(name){
  const [resource,key]=FLOWS[name];
  // A custodian may list only per location, so merge one list per location it guards.
  // shortcut: one request per location, fine for a few rooms; add a server-side subtree filter when custodians guard many.
  try{flows[name]={rows:custody?[...new Map((await Promise.all(activeLocations().map(l=>all(base(resource)+'?locationId='+encodeURIComponent(l.id),key)))).flat().map(r=>[r.id,r])).values()]:await all(base(resource),key)};}
  catch(error){flows[name]={error:error.status===403?'Akun Anda belum punya izin melihat bagian ini.':error.status===503?'Fitur ini belum aktif di server uji.':'Server tidak menjawab. Coba lagi.'};}
}
const activeLocations=()=>locations.filter(l=>l.status==='active');
const plainItems=durable=>items.filter(i=>i.status==='active'&&i.tracking==='quantity'&&(!durable||i.type==='durable'));
// 3F-2: a batch item picks a batch with stock at the chosen location; the select stays disabled (not sent) for plain items.
const batchField=id=>'<div class="inv-batch" hidden>'+field('Batch',id,select(id,'batchId',[['','Pilih batch…']],'',' disabled'))+'</div>';
function batchPicker(form,location){
  const box=form.querySelector('.inv-batch'),list=box.querySelector('select');let ask=0;
  const fill=(text,rows=[])=>{list.innerHTML='<option value="">'+uiEsc(text)+'</option>'+rows.map(b=>'<option value="'+uiEsc(b.batchId)+'">'+uiEsc(b.code+' · kedaluwarsa '+dateText(b.expiresOn)+' · sisa '+b.balance)+'</option>').join('');};
  const sync=async()=>{
    const i=items.find(x=>x.id===form.itemId.value),place=location(),mine=++ask,need=!!i?.expiryTracked&&!!place;
    box.hidden=!i?.expiryTracked;list.disabled=!need;fill(need?'Memuat…':'Pilih lokasi dulu');
    if(!need)return;
    let rows=null;
    try{const {response,data}=await api(base('stock')+'?itemId='+encodeURIComponent(i.id)+'&locationId='+encodeURIComponent(place)+'&limit=1');if(response.ok)rows=data?.batches??[];}catch{/* Ditampilkan sebagai gagal muat. */}
    if(mine!==ask)return;
    fill(!rows?'Batch tidak dapat dimuat':rows.length?'Pilih batch…':'Tidak ada batch bersaldo di lokasi ini',rows??[]);
  };
  form.itemId.addEventListener('change',sync);form.sourceId?.addEventListener('change',sync);sync();
}
// Shows the stock at the chosen location, so a request is not sent for a place without the item.
function stockHint(form,place){
  const hint=document.createElement('p');hint.className='ui-field__hint';hint.setAttribute('role','status');form.quantity.closest('.ui-field').append(hint);let ask=0;
  const sync=async()=>{
    const i=items.find(x=>x.id===form.itemId.value),mine=++ask;hint.textContent='';
    if(!i||i.tracking!=='quantity'||!place.value)return;
    let text='Stok di lokasi ini tidak dapat dimuat.';
    try{const {response,data}=await api(base('stock')+'?itemId='+encodeURIComponent(i.id)+'&locationId='+encodeURIComponent(place.value)+'&limit=1');if(response.ok)text=data.balance?'Tersedia di lokasi ini: '+data.balance+' '+i.unit+'.':'Tidak ada stok barang ini di lokasi yang dipilih.';}catch{/* Ditampilkan sebagai gagal muat. */}
    if(mine===ask)hint.textContent=text;
  };
  form.itemId.addEventListener('change',sync);place.addEventListener('change',sync);
}
const batchText=b=>b?.batchCode??b?.code?' · batch '+(b.batchCode??b.code):'';
const locationOptions=()=>[['','Pilih lokasi…'],...activeLocations().map(l=>[l.id,pathOf(l)])];
const itemOptions=durable=>[['','Pilih barang…'],...plainItems(durable).map(i=>[i.id,i.name+' ('+i.unit+')'])];
// 3J-2: loans also list durable items tracked per unit; those pick free units in good condition instead of a quantity.
const loanItemOptions=()=>[...itemOptions(true),...items.filter(i=>i.status==='active'&&i.type==='durable'&&i.tracking==='individual').map(i=>[i.id,i.name+' (per unit)'])];
function unitPicker(form){
  const box=form.querySelector('.inv-units'),qtyBox=form.querySelector('#ln-qty').closest('.ui-field');let ask=0;
  const sync=async()=>{
    const i=items.find(x=>x.id===form.itemId.value),perUnit=i?.tracking==='individual',place=form.locationId.value,mine=++ask;
    box.hidden=!perUnit;qtyBox.hidden=perUnit;form.quantity.disabled=perUnit;
    form.locationId.setCustomValidity('');
    if(!perUnit){box.replaceChildren();return;}
    box.innerHTML='<p class="ptn-text">'+(place?'Memuat unit…':'Pilih lokasi dulu.')+'</p>';
    if(!place)return;
    const rows=await loadUnits(place);
    if(mine!==ask)return;
    const free=(rows??[]).filter(u=>u.itemId===i.id&&u.status==='active'&&!u.loanId&&u.condition==='good');
    box.innerHTML='<fieldset class="ui-field"><legend class="ui-field__label">Unit yang dipinjam</legend>'+(free.length?free.map(u=>'<label class="ui-check-label inv-check"><input type="checkbox" class="ui-check" name="unitIds" value="'+uiEsc(u.id)+'"> '+uiEsc(u.tag+(u.serial?' · '+u.serial:''))+'</label>').join(''):'<p class="ptn-text">'+(rows?'Tidak ada unit baik yang tersedia di lokasi ini.':'Unit tidak dapat dimuat.')+'</p>')+'</fieldset>';
    const first=box.querySelector('input'),check=()=>first.setCustomValidity(box.querySelector(':checked')?'':'Pilih minimal satu unit.');
    if(first){check();box.onchange=check;}else form.locationId.setCustomValidity(rows?'Tidak ada unit baik yang tersedia di lokasi ini.':'Unit tidak dapat dimuat. Pilih lokasi lagi.');
  };
  form.itemId.addEventListener('change',sync);form.locationId.addEventListener('change',sync);sync();
}
const checkedUnits=()=>[...document.querySelectorAll('dialog input[name=unitIds]:checked')].map(x=>x.value);
const OUTCOME={good:'Kembali baik',damaged:'Kembali rusak',lost:'Hilang'};
const qty=(id,name='quantity',label='Jumlah',min=1)=>field(label,id,uiNumber(id,name,{min,value:min?'':0}));
const act=(flow,id,label,primary)=>'<button type="button" class="ui-btn '+(primary?'ui-btn--primary':'ui-btn--gray')+'" data-flow="'+flow+'" data-id="'+uiEsc(id)+'">'+uiEsc(label)+'</button>';
function transferCard(t){
  const actions=t.status==='requested'?act('dispatch',t.id,'Kirim',true):t.status==='in_transit'?act('receive',t.id,'Terima',true)+act('report',t.id,'Laporkan selisih'):'';
  return '<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(t.itemSnapshot?.name??nameOf(t.itemId))+' · '+t.quantity+' '+uiEsc(t.itemSnapshot?.unit??'')+uiEsc(batchText(t.batch))+'</strong>'+statusBadge(t.status)+'</span>'
    +'<span class="ptn-card__meta">'+uiEsc(pathText(t.sourcePath)+' → '+pathText(t.destinationPath))+'</span>'
    +(t.status!=='requested'?'<span class="ptn-card__meta">Diterima '+t.received+' dari '+t.quantity+(t.status==='in_transit'?' · dalam perjalanan '+(t.quantity-t.received):'')+'</span>':'')
    +(actions?'<div class="ptn-actions">'+actions+'</div>':'')+'</li>';
}
function countCard(c){
  const lines=Object.values(c.lines??{});
  const actions=c.status==='open'?act('count-record',c.id,'Catat hitungan',true)+(lines.length?act('count-submit',c.id,'Ajukan'):'')+act('count-cancel',c.id,'Batalkan'):c.status==='submitted'&&!custody?act('count-approve',c.id,'Setujui',true)+act('count-reject',c.id,'Tolak'):'';
  return '<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(pathText(c.locationPath))+'</strong>'+statusBadge(c.status)+'</span>'
    +(lines.length?'<ul class="inv-lines">'+lines.map(l=>'<li><span>'+uiEsc((l.itemSnapshot?.name??nameOf(l.itemId))+batchText(l))+'</span><span>hitung '+l.counted+' · buku '+l.expected+' · <strong>'+(l.variance===0?'sesuai':(l.variance>0?'lebih ':'kurang ')+Math.abs(l.variance))+'</strong></span></li>').join('')+'</ul>':'<span class="ptn-card__meta">Belum ada barang dihitung.</span>')
    +(actions?'<div class="ptn-actions">'+actions+'</div>':'')+'</li>';
}
function loanCard(l){
  // A custodian hands out and inspects returns only; requests, approvals and cancellations stay with the organization.
  const actions=l.status==='requested'?(custody?'':act('loan-approve',l.id,'Setujui',true)+act('loan-reject',l.id,'Tolak')+act('loan-cancel',l.id,'Batalkan')):l.status==='approved'?act('loan-checkout',l.id,'Keluarkan',true)+(custody?'':act('loan-cancel',l.id,'Batalkan')):l.status==='checked_out'?act('loan-return',l.id,'Terima kembali',true):'';
  const back=l.good+l.damaged+l.lost;
  return '<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(nameOf(l.itemId))+' · '+l.quantity+' '+uiEsc(unitOf(l.itemId))+'</strong>'+statusBadge(l.status)+'</span>'
    +'<span class="ptn-card__meta">'+uiEsc(placeOf(l.locationId)+' · kembali paling lambat '+dateText(l.dueOn))+'</span>'
    +(l.unitTags?'<span class="ptn-card__meta">'+uiEsc('Unit: '+l.unitIds.map(u=>(l.unitTags[u]??u)+(l.unitResults?.[u]?' ('+OUTCOME[l.unitResults[u]].toLowerCase()+')':'')).join(', '))+'</span>':'')
    +(back?'<span class="ptn-card__meta">Kembali baik '+l.good+' · rusak '+l.damaged+' · hilang '+l.lost+'</span>':'')
    +(actions?'<div class="ptn-actions">'+actions+'</div>':'')+'</li>';
}
function flowPanel(){
  const data=flows[tab];
  const add={transfer:['transfer-add','Minta transfer'],opname:['count-add','Mulai opname'],pinjam:['loan-add','Ajukan pinjaman']}[tab];
  const tools=custody&&tab==='pinjam'?'':'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-flow="'+add[0]+'">'+uiIcon('plus')+add[1]+'</button></div>';
  if(!data)return '<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat…</p></div>';
  if(data.error)return stateHtml('Bagian ini tidak dapat ditampilkan',data.error,{alert:true,retry:true});
  const rows=[...data.rows].sort((a,b)=>(b.updatedAt??0)-(a.updatedAt??0));
  const card=tab==='transfer'?transferCard:tab==='opname'?countCard:loanCard;
  const empty={transfer:['Belum ada transfer','Transfer memindahkan barang antarlokasi; penerima harus orang lain dari pengirim.'],opname:['Belum ada opname','Opname mencocokkan hitungan fisik dengan buku stok; penyetuju harus orang lain dari penghitung.'],pinjam:['Belum ada pinjaman','Pinjaman untuk barang tahan lama; pemeriksa harus orang lain dari peminjam.']}[tab];
  return tools+(rows.length?'<ul class="ptn-list">'+rows.map(card).join('')+'</ul>':stateHtml(...empty));
}
function flowAction(kind,id){
  const t=flows.transfer?.rows?.find(x=>x.id===id),c=flows.opname?.rows?.find(x=>x.id===id),l=flows.pinjam?.rows?.find(x=>x.id===id);
  const step=(resource,row,action,extra={})=>v=>post(base(resource)+'/'+encodeURIComponent(row.id),{...v.meta,expectedRevision:row.revision,action,...extra(v)});
  // The sheet covers the list, so it names the record that the button belongs to.
  const about=t?(t.itemSnapshot?.name??nameOf(t.itemId))+' · '+t.quantity+' '+(t.itemSnapshot?.unit??'')+batchText(t.batch)+' · '+pathText(t.sourcePath)+' → '+pathText(t.destinationPath)
    :c?pathText(c.locationPath):l?nameOf(l.itemId)+' · '+l.quantity+' '+unitOf(l.itemId)+' · '+placeOf(l.locationId):'';
  const sheet=(title,label,send,fields='',text='')=>openSheet({title,label,send,fields,text:[about,text].filter(Boolean).join('. ')});
  const none=()=>({});
  switch(kind){
    case 'transfer-add':return openSheet({title:'Minta transfer',label:'Kirim permintaan',send:v=>post(base('transfers'),{...v.meta,expectedRevision:0,itemId:v.itemId,sourceId:v.sourceId,destinationId:v.destinationId,quantity:Number(v.quantity),...(v.batchId?{batchId:v.batchId}:{})}),
      fields:field('Barang','tr-item',select('tr-item','itemId',itemOptions(false)))+field('Dari','tr-src',select('tr-src','sourceId',locationOptions()))+batchField('tr-batch')+field('Ke','tr-dst',select('tr-dst','destinationId',locationOptions()))+qty('tr-qty'),
      text:'Barang ber-batch dipindah per batch. Aturan FEFO tidak berlaku untuk transfer.',setup:form=>{
        batchPicker(form,()=>form.sourceId.value);stockHint(form,form.sourceId);
        const {sourceId,destinationId}=form,differ=()=>destinationId.setCustomValidity(destinationId.value&&destinationId.value===sourceId.value?'Pilih lokasi yang berbeda dari lokasi asal.':'');
        sourceId.addEventListener('change',differ);destinationId.addEventListener('change',differ);}});
    case 'dispatch':if(!t)return;return sheet('Kirim '+t.quantity+' '+(t.itemSnapshot?.name??''),'Kirim',step('transfers',t,'dispatch',none),'','Stok di lokasi asal berkurang sekarang dan barang tercatat dalam perjalanan.');
    case 'receive':if(!t)return;return sheet('Terima barang','Catat penerimaan',step('transfers',t,'receive',v=>({quantity:Number(v.quantity)})),qty('tr-rcv','quantity','Jumlah diterima'),'Sisa dalam perjalanan: '+(t.quantity-t.received)+'. Pengirim tidak dapat mencatat penerimaan.');
    case 'report':if(!t)return;return sheet('Laporkan selisih','Kirim laporan',step('transfers',t,'report',v=>({quantity:Number(v.quantity)})),qty('tr-rep','quantity','Jumlah belum ditemukan'),'Laporan dicatat di riwayat; stok tidak berubah dan sisa tetap dalam perjalanan.');
    case 'count-add':return sheet('Mulai opname','Mulai',v=>post(base('counts'),{...v.meta,expectedRevision:0,locationId:v.locationId}),field('Lokasi','ct-loc',select('ct-loc','locationId',locationOptions())));
    case 'count-record':if(!c)return;return openSheet({title:'Catat hitungan fisik',label:'Simpan hitungan',send:step('counts',c,'record',v=>({itemId:v.itemId,counted:Number(v.counted),...(v.batchId?{batchId:v.batchId}:{})})),
      fields:field('Barang','ct-item',select('ct-item','itemId',itemOptions(false)))+batchField('ct-batch')+field('Jumlah terhitung','ct-n',uiNumber('ct-n','counted',{min:0})),
      text:about+'. Server membandingkan dengan saldo buku saat ini. Barang ber-batch dihitung per batch. Menghitung ulang barang yang sama mengganti hitungan sebelumnya.',setup:form=>batchPicker(form,()=>c.locationId)});
    case 'count-submit':if(!c)return;return sheet('Ajukan opname','Ajukan',step('counts',c,'submit',none),'','Setelah diajukan, hitungan tidak dapat diubah. Penyetuju harus orang lain dari penghitung.');
    case 'count-cancel':if(!c)return;return sheet('Batalkan opname','Batalkan opname',step('counts',c,'cancel',none),'','Stok tidak berubah.');
    case 'count-approve':if(!c)return;return sheet('Setujui opname','Setujui',step('counts',c,'approve',none),'','Selisih dicatat sebagai penyesuaian stok. Jika stok bergerak setelah dihitung, persetujuan ditolak dan barang perlu dihitung ulang.');
    case 'count-reject':if(!c)return;return sheet('Tolak opname','Tolak',step('counts',c,'reject',none),'','Stok tidak berubah.');
    case 'loan-add':return openSheet({title:'Ajukan pinjaman',label:'Kirim pengajuan',send:v=>{
        const unitIds=items.find(x=>x.id===v.itemId)?.tracking==='individual'?checkedUnits():null;
        return post(base('loans'),{...v.meta,expectedRevision:0,itemId:v.itemId,locationId:v.locationId,dueOn:v.dueOn,...(unitIds?{unitIds,quantity:unitIds.length}:{quantity:Number(v.quantity)})});},
      fields:field('Barang','ln-item',select('ln-item','itemId',loanItemOptions()))+field('Lokasi','ln-loc',select('ln-loc','locationId',locationOptions()))+qty('ln-qty')+'<div class="inv-units" hidden></div>'+field('Kembali paling lambat','ln-due','<input id="ln-due" name="dueOn" class="ui-input" type="date" min="'+today()+'" required>'),
      setup:form=>{unitPicker(form);stockHint(form,form.locationId);}});
    case 'loan-approve':if(!l)return;return sheet('Setujui pinjaman','Setujui',step('loans',l,'approve',none),'','Peminjam tidak dapat menyetujui pinjamannya sendiri.');
    case 'loan-reject':if(!l)return;return sheet('Tolak pinjaman','Tolak',step('loans',l,'reject',none));
    case 'loan-cancel':if(!l)return;return sheet('Batalkan pinjaman','Batalkan pinjaman',step('loans',l,'cancel',none),'','Hanya peminjam yang dapat membatalkan.');
    case 'loan-checkout':if(!l)return;return sheet('Keluarkan barang','Keluarkan',step('loans',l,'checkout',none),'','Stok di lokasi berkurang sekarang.');
    case 'loan-return':if(!l)return;if(l.unitIds){
      const out=l.unitIds.filter(u=>!l.unitResults?.[u]);
      return openSheet({title:'Terima kembali dan periksa',label:'Simpan pemeriksaan',fields:out.map((u,n)=>field(uiEsc(l.unitTags?.[u]??u),'ln-u'+n,select('ln-u'+n,'unit-'+u,[['','Belum kembali'],...Object.entries(OUTCOME)],'',' data-unit="'+uiEsc(u)+'"').replace(' required',''))).join(''),
        text:about+'. Pilih hasil untuk setiap unit yang kembali. Unit rusak kembali ke lokasi dengan kondisi Rusak; unit hilang tidak lagi aktif.',
        send:v=>{const unitResults=Object.fromEntries(out.map(u=>[u,v['unit-'+u]]).filter(([,r])=>r));const n=k=>Object.values(unitResults).filter(r=>r===k).length;
          return step('loans',l,'return',()=>({good:n('good'),damaged:n('damaged'),lost:n('lost'),unitResults}))(v);}});
    }
    return sheet('Terima kembali dan periksa','Simpan pemeriksaan',step('loans',l,'return',v=>({good:Number(v.good),damaged:Number(v.damaged),lost:Number(v.lost)})),
      qty('ln-good','good','Kembali baik',0)+qty('ln-dmg','damaged','Kembali rusak',0)+qty('ln-lost','lost','Hilang',0),'Belum kembali: '+(l.quantity-l.good-l.damaged-l.lost)+'. Barang baik dan rusak kembali ke stok; yang hilang tidak.');
  }
}
// ---------- Kerangka ----------
function render(){
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+'<div class="ui-tabs" role="tablist" aria-label="Bagian inventaris">'+tabs().map(([k,l])=>'<button type="button" role="tab" class="ui-tab" id="inv-tab-'+k+'" aria-controls="inv-panel" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+l+'</button>').join('')+'</div>'
    +'<div id="inv-panel" role="tabpanel" aria-labelledby="inv-tab-'+tab+'">'+(tab==='stok'?stockPanel():tab==='barang'?itemsPanel():tab==='lokasi'?locationsPanel():flowPanel())+'</div>';
}
async function refresh(){
  const mine=++seq;
  try{if(tab==='stok'){await loadStock(mine);}else if(FLOWS[tab]){await loadFlow(tab);}else{await Promise.all([loadLocations(),all(base('items'),'items').then(rows=>{items=rows;})]);}}
  catch(error){if(mine===seq)loadFailed(error);return;}
  if(mine!==seq)return;
  render();
  // An open monthly report shows balances too, so it follows the new entry.
  if(tab==='stok'&&ledger&&!ledger.error&&report?.key===pairKey())await loadReport();
}
function loadFailed(error){
  if([401,403].includes(error.status))return denied();
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+stateHtml('Inventaris gagal dimuat',error.status===503?'Fitur inventaris uji belum aktif di server ini.':'Server tidak menjawab. Coba lagi.',{alert:true,retry:true});
}
let loads=0;
async function load(){
  const mine=++seq;loads++;
  root.setAttribute('aria-busy','true');
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=head()+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  try{
    let rows,ready=false;
    // Show the top levels as soon as they are known; deeper levels fill in while the user can already browse.
    const progress=()=>{
      if(!ready||tab!=='stok'||document.querySelector('dialog[open]'))return;
      const focus=document.activeElement?.id;render();if(focus)document.getElementById(focus)?.focus();
    };
    try{[rows]=await Promise.all([all(base('items'),'items').then(list=>{items=list;ready=true;return list;}),loadLocations(progress)]);progress();}
    catch(error){
      if(error.status!==403)throw error;
      // No organization inventory read: try the custodian view before showing the denied state.
      const {response,data}=await api(base('stock')+'?custody=1');
      if(!response.ok||!Array.isArray(data?.locations))throw error;
      custody=true;locations=sortLocations(data.locations);rows=data.items;
      if(!tabs().some(([k])=>k===tab))tab='stok';
    }
    if(mine!==seq)return;
    items=rows;await loadStock(mine);if(FLOWS[tab])await loadFlow(tab);if(mine===seq)render();
  }catch(error){
    if(mine===seq)loadFailed(error);
  }finally{loads--;}
}
// The opened place belongs to its history step, so it is open again after a reload or Back from another page. A place of another organization is ignored.
const pickState=()=>({pick:{...pick},org}),pickOf=state=>state?.org===org&&state.pick?{...state.pick}:{itemId:'',locationId:''};
root.addEventListener('change',async e=>{
  const key=e.target.dataset?.pick;if(!key)return;
  const mine=++seq;
  pick[key]=e.target.value;history.pushState(pickState(),'');ledger=null;here=null;render();await loadStock(mine);if(mine!==seq)return;render();
  document.getElementById(key==='itemId'?'pick-item':'pick-loc')?.focus();
});
root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.tab){const mine=++seq;tab=t.dataset.tab;history.replaceState(history.state,'','#'+tab);if(FLOWS[tab]){if(!flows[tab]){render();document.getElementById('inv-tab-'+tab)?.focus();}await loadFlow(tab);}else if(tab==='stok')await loadStock(mine);if(mine!==seq)return;render();document.getElementById('inv-tab-'+tab)?.focus();return;}
  if(t.dataset.flow)return flowAction(t.dataset.flow,t.dataset.id);
  if(t.dataset.fund!==undefined){fund=t.dataset.fund;render();root.querySelector('[data-fund="'+fund+'"]')?.focus({preventScroll:true});msaAnnounce(unitFilter().rows.length+' unit');return;}
  const act=t.dataset.act,byId=list=>list.find(x=>x.id===t.dataset.id);
  // Only the failed part is loaded again; load() would also rebuild the location tree and shrink it for a moment.
  if(act==='retry')return void(tab==='stok'&&[ledger,here,spread].some(x=>x?.error)?refresh():load());
  if(act==='loc-open'||act==='item-open'||act==='place-open'){
    const mine=++seq;if(act==='item-open')pick.itemId=t.dataset.id;else{pick.locationId=t.dataset.id;if(act==='loc-open')pick.itemId='';}
    history.pushState(pickState(),'');
    ledger=null;here=null;render();await loadStock(mine);if(mine!==seq)return;render();
    (pick.itemId?document.getElementById('pick-item'):root.querySelector('.inv-crumb [aria-current],.inv-crumb button'))?.focus();return;}
  if(act==='loc-add')return locationSheet(null);
  if(act==='loc-child'){const l=byId(locations);if(l)return locationSheet(l);return;}
  if(act==='loc-archive'){const l=byId(locations);if(l)return archiveLocation(l);return;}
  if(act==='item-add')return itemSheet();
  if(act==='item-archive'){const i=byId(items);if(i)return archiveItem(i);return;}
  if(act==='item-stock'){const mine=++seq;pick={itemId:t.dataset.id,locationId:''};ledger=null;here=null;spread=null;tab='stok';history.pushState(pickState(),'','#stok');render();await loadStock(mine);if(mine!==seq)return;render();const title=document.getElementById('inv-h-sebar');title?.focus();title?.scrollIntoView({block:'start'});return;}
  if(act?.startsWith('unit-'))return unitAction(act,t.dataset.id);
  if(act==='stock-report')return loadReport();
  if(act==='stock-in')return inSheet();
  if(act==='stock-out')return outSheet();
  if(act==='stock-more'){if(t.disabled)return;const mine=++seq,shown=ledger?.movements?.length??0;t.disabled=true;t.textContent='Memuat…';await loadLedger(true,mine);if(mine===seq){render();msaFocusAdded(root,'[aria-labelledby=inv-h-riwayat] .ptn-history__item',shown,'[data-act=stock-more]');}}
});
tab=TABS.some(([k])=>'#'+k===location.hash)?location.hash.slice(1):'stok';
// Android Back walks up through the opened locations and items before it leaves the page.
addEventListener('popstate',async e=>{
  const next=pickOf(e.state);
  if(!org||next.itemId===pick.itemId&&next.locationId===pick.locationId)return;
  pick=next;ledger=null;here=null;
  // Back during the first load: the page is loaded for the other place.
  if(loads)return void load();
  // Back from another tab: hashchange follows and draws the tab.
  if(tab!=='stok')return;
  const mine=++seq;render();await loadStock(mine);if(mine===seq)render();
});
// Back/forward and links that change only the hash switch the tab without a page reload. The page opened without a hash shows the first tab.
addEventListener('hashchange',async()=>{
  const next=location.hash.slice(1)||'stok';if(!tabs().some(([k])=>k===next)||next===tab||!org)return;
  const mine=++seq;tab=next;if(FLOWS[tab]){if(!flows[tab])render();await loadFlow(tab);}else if(tab==='stok')await loadStock(mine);if(mine===seq)render();
});
void resumeMsaSession(async()=>{org=msaActiveOrganization()?.id??'';pick=pickOf(reopened()?history.state:null);await load();},{onDenied:()=>denied()});

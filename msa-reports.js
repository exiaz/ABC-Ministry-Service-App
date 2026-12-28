import {msaActiveOrganization,msaFetch,msaOrganizations,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';
import {buildWorkbook} from './xlsx.js';

// 5A-3: monthly organization activity report (API 5A-1/5A-1b). Counts only; the server leaves out each section
// the account may not read, so the page shows only the sections it receives. Style: ptn-* (msa-partners.css) + msa-reports.css.
const root=document.getElementById('partners-root');
// scope: one organization id, or ALL (5A D1: combine the reports of every listed organization the account may already read).
const ALL='__all__';
let org='',scope='',orgs=[],skipped=[],month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()).slice(0,7),report=null,error='',seq=0;
const num=n=>new Intl.NumberFormat('id-ID').format(n??0);
const rupiah=n=>'Rp '+num(n);
const monthText=m=>new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(m+'-15T00:00:00+07:00'));
const head=()=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Laporan organisasi</h1><p>Ringkasan bulanan, hanya angka</p></div></header>';
const stateHtml=(title,text,alert=false)=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(alert&&org?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+'</div>';
const rows=list=>'<dl class="rp-list">'+list.filter(([,v])=>v!==null).map(([k,v])=>'<div class="rp-row"><dt>'+uiEsc(k)+'</dt><dd>'+uiEsc(v)+'</dd></div>').join('')+'</dl>';
// On phones each section starts folded to its title and key figure, so the month fits one screen. Opened ones stay open for another month.
const wide=matchMedia('(min-width:768px)'),opened=new Set();
const cardHtml=(id,title,key,body)=>'<details class="ptn-section rp-card" aria-labelledby="rp-h-'+id+'" data-section="'+id+'"'+(wide.matches||opened.has(title)?' open':'')+'><summary><h2 id="rp-h-'+id+'">'+uiEsc(title)+'</h2><span class="rp-key">'+uiEsc(key)+'</span></summary>'+body+'</details>';
// Blank is not zero (2H-c): show how many services have no count yet.
const served=c=>num(c.total)+(c.blank?' ('+num(c.blank)+' pelayanan belum diisi)':'');
// Paket 2: finance per legal entity, each under its own heading; entities are never added together.
const ENTITY={'abc-movement':'ABC Movement','yayasan-abc':'Yayasan ABC',unrecorded:'Badan hukum belum dicatat'};
const perEntity=(byEntity,list)=>Object.entries(byEntity??{}).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>'<h3 class="rp-sub">'+uiEsc(ENTITY[k]??k)+'</h3>'+rows(list(v))).join('');
// The key figure of a finance section names one legal entity's amount, or how many entities there are; never a sum.
const entityKey=(x,text)=>{const list=x.byEntity?Object.values(x.byEntity):[x];return list.length===1?text(list[0]):list.length?num(list.length)+' badan hukum':'Belum ada';};
const receiptRows=n=>[['Disetujui',num(n.approved)],['Total disetujui',rupiah(n.approvedTotal)],['Masih diproses',num(n.waiting)],['Ditolak',num(n.rejected)]];
const cashRows=c=>[['Jumlah dana',num(c.funds)],['Uang masuk',rupiah(c.in)],['Uang keluar',rupiah(c.out)]];

function sections(r,label=''){
  const out=[],card=(id,title,key,body)=>cardHtml(id,label?title+' · '+label:title,key,body);
  if(r.services){const s=r.services;
    out.push(card('services','Pelayanan',num(s.count)+' pelayanan',rows([['Jumlah pelayanan',num(s.count)],['Dari impor riwayat',s.imported?num(s.imported):null],['Anak terlayani',served(s.children)],['Dewasa terlayani',served(s.adults)]])
      +(s.byProgram.length?'<h3 class="rp-sub">Per program</h3>'+rows(s.byProgram.map(p=>[p.name??'Tanpa program',num(p.count)])):'')
      // Paket 4: services per content type (Kristen/umum).
      +(s.byContentType&&Object.keys(s.byContentType).length?'<h3 class="rp-sub">Per jenis materi</h3>'+rows(Object.entries(s.byContentType).map(([k,n])=>[{kristen:'Kristen',umum:'Umum',unrecorded:'Belum dipilih'}[k]??k,num(n)])):'')));}
  if(r.volunteers){const v=r.volunteers;
    out.push(card('volunteers','Volunteer',num(v.distinct)+' melayani',rows([['Volunteer yang melayani',num(v.distinct)],['Tugas tim terisi',num(v.slots)],['Pelayanan dengan tim',num(v.events)]])
      +'<p class="ptn-text">Hanya jumlah; nama Volunteer ada di halaman Volunteer.</p>'));}
  if(r.office){const o=r.office,trio=x=>num(x.review)+' ditinjau · '+num(x.accepted)+' diterima · '+num(x.rejected)+' ditolak';
    out.push(card('office','Absensi kantor',num(o.checkIns)+' check-in',rows([['Hari dengan check-in',num(o.daysWithCheckIn)],['Check-in',num(o.checkIns)],['Hadir tanpa catatan',num(o.present)],
      ['Perlu ditinjau',trio(o.review)],['Koreksi',trio(o.corrections)],['Izin, sakit, cuti',trio(o.leave)]])
      +'<p class="ptn-text">Hanya jumlah; tanpa nama staf dan tanpa lokasi.</p>'));}
  if(r.receipts){const n=r.receipts;
    out.push(card('receipts','Nota pembelian',entityKey(n,x=>rupiah(x.approvedTotal)+' disetujui'),(n.byEntity?perEntity(n.byEntity,receiptRows):rows(receiptRows(n)))
      +'<p class="ptn-text">Hanya nota yang disetujui yang dihitung sebagai pengeluaran.</p>'));}
  if(r.cash){const c=r.cash;
    out.push(card('cash','Kas kecil',entityKey(c,x=>rupiah(x.out)+' keluar'),c.byEntity?perEntity(c.byEntity,cashRows):rows(cashRows(c))));}
  if(r.inventory){const v=r.inventory;
    const units=v.byUnit.map(u=>'<h3 class="rp-sub">'+uiEsc('Satuan '+u.unit)+'</h3>'+rows([
      ['Masuk: dibeli',num(u.received.purchased)],['Masuk: donasi',num(u.received.donated)],['Masuk: transfer',num(u.received.transferred)],['Masuk: lainnya',u.received.other?num(u.received.other):null],
      ['Keluar: dibagikan',num(u.issued.distribute)],['Keluar: dimusnahkan',num(u.issued.dispose)],['Keluar: transfer',num(u.issued.transfer)],['Keluar: dipinjam',num(u.issued.loan)],['Keluar: lainnya',u.issued.other?num(u.issued.other):null],
      ...Object.entries(u.donors??{}).map(([k,n])=>['Donasi dari '+(DONOR[k]??k),num(n)]),
      ...Object.entries(u.funding??{}).map(([k,n])=>['Dibeli dengan '+(FUNDING[k]??k),num(n)]),
      ...Object.entries(u.grants??{}).sort(([a],[b])=>a.localeCompare(b,'id')).map(([k,n])=>['Hibah '+k,num(n)]),
      ['Kembali dari pinjaman',num(u.loanReturns)],['Penyesuaian opname (+/−)',num(u.adjustments.in)+' / '+num(u.adjustments.out)]])).join('');
    out.push(card('inventory','Inventaris',num(v.movements)+' pergerakan',rows([['Pergerakan',num(v.movements)]])+(units||'<p class="ptn-text">Tidak ada pergerakan barang bulan ini.</p>')
      +'<p class="ptn-text">Jumlah dijumlahkan per satuan; satuan yang berbeda tidak digabung.</p>'));}
  return out;
}
// D1 combined view: services and inventory add up across organizations; finance stays per organization (separate legal
// entities), as do volunteer counts. Show the shared office only once.
const plus=(a,b)=>typeof (a??b)==='number'?(a??0)+(b??0):Object.fromEntries([...new Set([...Object.keys(a??{}),...Object.keys(b??{})])].map(k=>[k,plus(a?.[k],b?.[k])]));
const DONOR={individual:'perorangan',church:'gereja',institution:'lembaga atau yayasan',business:'usaha',unrecorded:'tidak dicatat'};
// Paket 3: purchased quantity per funding source.
const FUNDING={hibah:'dana hibah',operasional:'dana operasional',donasi:'dana donasi',unrecorded:'dana tidak dicatat'};
function combined(parts){
  const merged={sections:[]},services=parts.map(p=>p.report.services).filter(Boolean),stock=parts.map(p=>p.report.inventory).filter(Boolean);
  if(services.length){
    const programs=new Map();
    for(const v of services)for(const p of v.byProgram)programs.set(p.name??null,(programs.get(p.name??null)??0)+p.count);
    const {byProgram:_,...first}=services[0];
    merged.services={...services.slice(1).reduce((sum,{byProgram:__,...v})=>plus(sum,v),first),
      byProgram:[...programs].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||String(a.name).localeCompare(String(b.name),'id'))};
  }
  if(stock.length){
    const units=new Map();
    for(const v of stock)for(const {unit,...u} of v.byUnit)units.set(unit,units.has(unit)?plus(units.get(unit),u):u);
    merged.inventory={pairs:stock.reduce((n,v)=>n+v.pairs,0),movements:stock.reduce((n,v)=>n+v.movements,0),byUnit:[...units].map(([unit,u])=>({unit,...u}))};
  }
  merged.office=parts.find(p=>p.report.office?.sharedOffice)?.report.office;
  const perOrg=parts.flatMap(({name,report:r})=>sections(Object.fromEntries(['volunteers','office','receipts','cash'].filter(k=>r[k]&&!(k==='office'&&r.office.sharedOffice)).map(k=>[k,r[k]])),name));
  // A sum says which organizations are not in it.
  const gaps=[['Pelayanan','services'],['Inventaris','inventory']].flatMap(([label,key])=>{
    const names=merged[key]?parts.filter(p=>!p.report[key]).map(p=>p.name):[];
    return names.length?[label+' belum menghitung: '+names.join(', ')+' (tanpa izin atau modulnya belum aktif).']:[];
  });
  return {cards:[...sections(merged),...perOrg],any:parts.some(p=>p.report.sections.length),gaps};
}
function render(){
  root.removeAttribute('aria-busy');
  // The answer redraws the form: a month or organization changed while waiting must stay as the user set it.
  const changed=[...root.querySelectorAll('#rp-month,#rp-scope')].filter(el=>el.options?!el.selectedOptions[0]?.defaultSelected:el.value!==el.defaultValue).map(el=>[el.id,el.value]);
  const tools='<form class="ptn-tools rp-tools" id="rp-form"><div class="ui-field"><label class="ui-field__label" for="rp-month">Bulan</label><input id="rp-month" name="month" class="ui-input" type="month" required value="'+uiEsc(month)+'"></div>'
    +(orgs.length>1?'<div class="ui-field"><label class="ui-field__label" for="rp-scope">Organisasi</label><select id="rp-scope" name="scope" class="ui-select">'
      +orgs.map(o=>'<option value="'+uiEsc(o.id)+'"'+(scope===o.id?' selected':'')+'>'+uiEsc(o.name)+'</option>').join('')
      +'<option value="'+ALL+'"'+(scope===ALL?' selected':'')+'>Gabungan semua organisasi</option></select></div>':'')
    +'<button type="submit" class="ui-btn ui-btn--secondary">Tampilkan</button>'+(report?.any?'<button type="button" class="ui-btn ui-btn--gray" data-act="print">Cetak</button><button type="button" class="ui-btn ui-btn--gray" data-act="xlsx">Unduh XLSX</button>':'')+'</form>';
  let body;
  if(error)body=stateHtml('Laporan belum dapat dimuat',error,true);
  else if(!report)body='<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat laporan…</p></div>';
  else if(!report.any)body=stateHtml('Tidak ada bagian yang dapat ditampilkan','Modul sumber laporan belum aktif atau akun Anda tidak punya izin membaca bagian mana pun.');
  else body='<p class="ptn-text rp-period">'+uiEsc(monthText(month)+(scope===ALL?' · gabungan '+(orgs.length-skipped.length)+' organisasi':''))+'</p>'
    +(scope===ALL?'<p class="ptn-text">Pelayanan dan inventaris dijumlahkan. Keuangan, Volunteer dan absensi kantor ditampilkan per organisasi.'
      +notCounted().map(t=>' '+uiEsc(t)).join('')+'</p>':'')
    +'<div class="rp-grid">'+report.cards.join('')+'</div>';
  root.innerHTML=head()+tools+'<div id="rp-body" aria-live="polite">'+body+'</div>';
  for(const [id,value] of changed){const el=document.getElementById(id);if(el)el.value=value;}
}
const notCounted=()=>[...(skipped.length?['Tidak termasuk: '+skipped.join(', ')+' (tanpa izin laporan).']:[]),...(report?.gaps??[])];
async function fetchReport(id){
  const response=await msaFetch('/api/stage9a/organizations/'+encodeURIComponent(id)+'/reports?month='+encodeURIComponent(month),{organization:id,signal:AbortSignal.timeout(20000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  if(response.ok&&Array.isArray(data?.report?.sections))return data.report;
  throw Object.assign(new Error(data?.error??''),{status:response.status});
}
const failText=e=>e.status===403?'Akun Anda tidak punya izin membaca laporan organisasi ini.':e.status===503?'Laporan organisasi belum aktif di server ini.':e.message||'Coba lagi beberapa saat lagi.';
async function load(){
  const mine=++seq;report=null;error='';skipped=[];render();
  try{
    let result;
    if(scope===ALL){
      // Each organization is read with its own organization header; one the account may not read is left out and named.
      const parts=[],denied=[];
      for(const o of orgs){
        try{parts.push({name:o.name,report:await fetchReport(o.id)});}
        catch(e){if(e.status!==403)throw e;denied.push(o.name);}
      }
      result=combined(parts);skipped=denied;
    }else{const r=await fetchReport(scope);result={cards:sections(r),any:r.sections.length>0};}
    if(mine===seq)report=result;
  }catch(e){if(mine===seq)error=e.status?failText(e):'Koneksi terputus. Coba lagi.';}
  if(mine===seq)render();
}
// D5: the XLSX holds exactly the rows on screen (same permission as the report; nothing extra is fetched).
function downloadXlsx(){
  const value=t=>{const n=t.replace(/^Rp\s?/,'').replace(/\./g,'');return /^\d+$/.test(n)?Number(n):t;};
  const rows=[['Laporan organisasi'],['Bulan',monthText(month)],['Lingkup',scope===ALL?'Gabungan semua organisasi':orgs.find(o=>o.id===scope)?.name??scope],...notCounted().map(t=>['Catatan',t]),[],['Bagian','Rincian','Keterangan','Nilai']];
  for(const section of root.querySelectorAll('#rp-body [data-section]')){
    const title=section.querySelector('h2').textContent;let sub='';
    for(const el of section.querySelectorAll('h3, .rp-row')){
      if(el.tagName==='H3'){sub=el.textContent;continue;}
      rows.push([title,sub,el.querySelector('dt').textContent,value(el.querySelector('dd').textContent)]);
    }
  }
  const url=URL.createObjectURL(buildWorkbook([],{sheets:[{name:'Laporan',rows}]})),link=document.createElement('a');
  link.href=url;link.download='laporan-'+(scope===ALL?'gabungan':scope)+'-'+month+'.xlsx';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
root.addEventListener('submit',e=>{
  if(e.target.id!=='rp-form')return;
  e.preventDefault();
  const value=e.target.month.value;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))return;
  month=value;if(e.target.scope)scope=e.target.scope.value;void load().then(()=>{if(document.activeElement===document.body)root.querySelector('#rp-form [type=submit]')?.focus();});
});
root.addEventListener('toggle',e=>{const title=e.target.querySelector?.('h2')?.textContent;if(title)opened[e.target.open?'add':'delete'](title);},true);
// Paper shows every section; the folds return afterwards.
let unfolded=[];
addEventListener('beforeprint',()=>{unfolded=[...root.querySelectorAll('.rp-card:not([open])')];for(const d of unfolded)d.open=true;});
addEventListener('afterprint',()=>{for(const d of unfolded)d.open=false;unfolded=[];});
root.addEventListener('click',e=>{if(e.target.closest('[data-act=retry]'))void load().then(()=>(root.querySelector('[data-act=retry]')??document.getElementById('ptn-h1')).focus({preventScroll:true}));else if(e.target.closest('[data-act=print]'))window.print();else if(e.target.closest('[data-act=xlsx]'))downloadXlsx();});
void resumeMsaSession(async()=>{
  org=msaActiveOrganization()?.id??'';
  // Only listed, active organizations that show the Laporan module; the server still decides each request.
  orgs=msaOrganizations().filter(o=>o.status==='active'&&(o.modules??[]).some(m=>m.href==='/msa-reports.html')).map(o=>({id:o.id,name:o.name}));
  scope=org;
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=head()+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',true);return;}
  await load();
},{onDenied:()=>{root.removeAttribute('aria-busy');root.innerHTML=head()+stateHtml('Halaman ini tidak dapat Anda buka','Masuk dengan akun yang punya izin laporan.',true);}});

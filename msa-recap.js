import {msaActiveOrganization,msaAnnounce,msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

const root=document.getElementById('partners-root');
const NETWORK_ERROR='Server tidak menjawab. Silakan coba lagi.';
const DENIED='Akun Anda tidak punya izin untuk melihat rekap riwayat.';
const ALL='',NONE='__none';
const FIELDS=[['year','Tahun','year'],['programId','Program','program'],['period','Periode','period'],['partner','Mitra','partner'],['organization','Organisasi','organization'],['contentType','Jenis materi','content-type']];
let org,data,filters={year:ALL,programId:ALL,period:ALL,partner:ALL,organization:ALL,contentType:ALL},seq=0,exporting=false;
const base=()=>'/api/stage9a/organizations/'+encodeURIComponent(org)+'/recap';
const badge=(label,icon,style)=>`<span class="ui-badge ui-badge--${style}">${uiIcon(icon)}${label}</span>`;
const stateHtml=(title,text='',error=false)=>`<div class="ui-state${error?' ui-state--error':''}" role="${error?'alert':'status'}"><span class="ui-state__icon">${uiIcon(error?'circle-alert':'info')}</span><h2 class="ui-state__title">${title}</h2>${text?`<p class="ui-state__text">${uiEsc(text)}</p>`:''}</div>`;
const loading=()=>'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat rekap riwayat…</p></div>';
const head=()=>`<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">${uiIcon('arrow-left')}</a><div class="ptn-title"><h1 tabindex="-1">Rekap riwayat</h1><p>Riwayat pelayanan dari data MSA dan hasil impor.</p></div></header>`;
const failText=error=>error instanceof TypeError||error.name==='TimeoutError'?NETWORK_ERROR:error.message;

// Only active filters are sent; NONE is sent as '' ("tanpa program" / jenis materi "belum dipilih").
function query(){
  const params=new URLSearchParams();
  for(const [key] of FIELDS){
    const value=filters[key];
    if(value===ALL)continue;
    params.set(key,value===NONE?'':value);
  }
  return params.toString();
}
const hasFilter=()=>FIELDS.some(([key])=>filters[key]!==ALL);

async function request(path){
  const response=await msaFetch(base()+path,{signal:AbortSignal.timeout(30000)});
  if(response.status===403||response.status===401)throw Object.assign(new Error(DENIED),{denied:true});
  if(!response.ok){
    const body=await response.json().catch(()=>null);
    throw new Error(body?.error||'Permintaan gagal. Silakan coba lagi.');
  }
  return response;
}

const blank=label=>`<span aria-hidden="true">—</span><span class="ui-sr-only">${label} belum diisi</span>`;
const count=(value,label)=>value==null?blank(label):uiEsc(value);
const link=url=>/^https?:\/\//i.test(url??'')?`<a href="${uiEsc(url)}" target="_blank" rel="noopener noreferrer">Buka dokumentasi<span class="ui-sr-only"> (tab baru)</span></a>`:uiEsc(url??'');
const text=value=>value?uiEsc(value):'';
const badges=row=>(row.imported?badge('Hasil impor','circle-check','published'):'')+(row.status==='cancelled'?badge('Dibatalkan','ban','cancelled'):'');
const day=value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?new Date(value+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}):value;
// The server sends "Anggota <8 hex>" when it has no PIC name; never show that ID fragment.
const pic=value=>/^Anggota [0-9a-f]{8}$/.test(value??'')?'Nama tidak tersedia':text(value);
const when=row=>[day(row.date),row.weekday,row.time].filter(Boolean).map(uiEsc).join(' · ');

function totalLine(label,total){
  const note=`dari ${total.recorded} pelayanan yang tercatat${total.blank?`; ${total.blank} belum diisi`:''}`;
  return `<div><dt>${label}</dt><dd>${uiEsc(total.sum)} <span>(${note})</span></dd></div>`;
}

// Services made in MSA have a count of people but no names.
const team=row=>row.team?`${uiEsc(row.team)}${row.teamCount?` (${uiEsc(row.teamCount)})`:''}`:row.teamCount?`${uiEsc(row.teamCount)} orang`:'';

function card(row){
  const details=[['Tema',text(row.theme)],['Cerita boneka',text(row.puppetStory)],['Jenis kegiatan',text(row.activityType)],['Jenis materi',text({kristen:'Kristen',umum:'Umum'}[row.contentType])],
    ['Tim',team(row)],['Dokumentasi',row.documentationUrl?link(row.documentationUrl):''],
    ['Catatan',text(row.notes)],['Kontak mitra',row.partnerContact?uiEsc(row.partnerContact.name):'']].filter(([,value])=>value);
  return `<li class="recap-card"><div class="ptn-card__top"><strong>${uiEsc(row.name||'Tanpa nama')}</strong><span class="recap-badges">${badges(row)}</span></div>
    <p class="recap-when">${when(row)}</p>
    <dl class="recap-facts"><div><dt>Program</dt><dd>${text(row.program)||'—'}</dd></div><div><dt>Mitra</dt><dd>${text(row.partner)||'—'}</dd></div>
    <div><dt>Lokasi</dt><dd>${text(row.location)||'—'}</dd></div><div><dt>PIC</dt><dd>${pic(row.pic)||'—'}</dd></div>
    <div><dt>Anak</dt><dd>${count(row.children,'Anak')}</dd></div><div><dt>Dewasa</dt><dd>${count(row.adults,'Dewasa')}</dd></div></dl>
    ${details.length?`<details class="recap-details"><summary>Detail</summary><dl class="recap-facts">${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></details>`:''}</li>`;
}

function cards(rows){
  const years=[...new Set(rows.map(row=>row.year))];
  return `<div class="recap-cards">${years.map(year=>`<section aria-labelledby="recap-year-${uiEsc(year??'x')}"><h2 class="recap-year" id="recap-year-${uiEsc(year??'x')}">${year==null?'Tanpa tahun':uiEsc(year)}</h2>
    <ul class="recap-list">${rows.filter(row=>row.year===year).map(card).join('')}</ul></section>`).join('')}</div>`;
}

function table(rows,contacts){
  const cols=['Tahun','Tanggal','Hari','Jam','Organisasi','Program','Mitra','Lokasi','Tema','Cerita boneka','Jenis kegiatan','PIC','Tim','Anak','Dewasa','Dokumentasi','Catatan',...contacts?['Kontak mitra']:[]];
  return `<div class="recap-table-wrap" tabindex="0" role="region" aria-label="Tabel rekap riwayat"><table class="recap-table"><thead><tr>${cols.map(col=>`<th scope="col">${col}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>{
    const cells=[text(row.year),text(day(row.date))+badges(row),text(row.weekday),text(row.time),text(row.organization),text(row.program),text(row.partner),text(row.location),
      text(row.theme),text(row.puppetStory),text(row.activityType),pic(row.pic),team(row),
      count(row.children,'Anak'),count(row.adults,'Dewasa'),link(row.documentationUrl),text(row.notes)];
    if(contacts)cells.push(row.partnerContact?uiEsc(row.partnerContact.name):'');
    return `<tr>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table></div>`;
}

function results(){
  // The server sends the oldest first, for the file; on the page the latest service comes first.
  const {totals,contactsIncluded}=data,rows=[...data.rows].reverse();
  if(!rows.length)return stateHtml(hasFilter()?'Tidak ada hasil':'Belum ada riwayat pelayanan',hasFilter()?'Tidak ada pelayanan yang cocok dengan filter.':'');
  return `<section class="ui-card recap-totals" aria-label="Total"><dl><div><dt>Pelayanan</dt><dd>${uiEsc(totals.services)}${totals.cancelled?` <span>(${uiEsc(totals.cancelled)} dibatalkan tidak dihitung)</span>`:''}</dd></div>${totalLine('Anak',totals.children)}${totalLine('Dewasa',totals.adults)}</dl></section>
    ${cards(rows)}${table(rows,contactsIncluded)}`;
}

function select(key,label,id,options){
  const value=filters[key];
  const extra=key==='programId'?[[NONE,'Tanpa program']]:key==='contentType'?[[NONE,'Belum dipilih']]:[];
  return `<div class="ui-field"><label class="ui-field__label" for="recap-${id}">${label}</label><select class="ui-select" id="recap-${id}" name="${key}"><option value="">Semua</option>${[...extra,...options].map(([v,l])=>`<option value="${uiEsc(v)}"${String(v)===value?' selected':''}>${uiEsc(l)}</option>`).join('')}</select></div>`;
}

const filterCount=()=>{const n=FIELDS.filter(([key])=>filters[key]!==ALL).length;return n?` · ${n} aktif`:'';};
function formHtml(f){
  const opts={year:f.years.map(v=>[String(v),v]).reverse(),programId:f.programs.map(p=>[p.id,p.name]),period:f.periods.map(v=>[v,v]),partner:f.partners.map(v=>[v,v]),organization:f.organizations.map(v=>[v,v]),contentType:(f.contentTypes??[]).map(v=>[v,{kristen:'Kristen',umum:'Umum'}[v]??v])};
  // Paket 4: the content type filter only exists when the server offers it (flag on).
  return `<details class="ptn-filter"${matchMedia('(min-width:768px)').matches?' open':''}><summary>Filter<span id="recap-filter-n">${filterCount()}</span></summary><form class="recap-filters" aria-label="Filter rekap">${FIELDS.filter(([key])=>key!=='contentType'||f.contentTypes).map(([key,label,id])=>select(key,label,id,opts[key])).join('')}</form></details>`;
}

function exportBar(){
  return `<div class="ptn-actions recap-export"><button type="button" class="ui-btn ui-btn--secondary" data-act="export"${exporting?' disabled':''}>Ekspor XLSX</button><p class="recap-note">Kontak mitra tidak ikut diekspor.</p></div><div class="recap-feedback"></div>`;
}

function showError(error,target){
  target.innerHTML=stateHtml('Rekap riwayat gagal dimuat',failText(error),true)+`<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button></div>`;
}

function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+stateHtml('Halaman ini tidak dapat Anda buka',DENIED,true);
}

async function loadRows(){
  const mine=++seq,out=root.querySelector('#recap-results');
  out.setAttribute('aria-busy','true');
  out.innerHTML=loading();
  try{
    const response=await request('?'+query());
    const next=await response.json();
    if(mine!==seq)return;
    data=next;
    out.innerHTML=results();msaAnnounce(data.rows.length?data.rows.length+' pelayanan':'Tidak ada hasil');
  }catch(error){
    if(mine!==seq)return;
    if(error.denied)return denied();
    showError(error,out);
  }finally{
    if(mine===seq)out.removeAttribute('aria-busy');
  }
}

async function initialize(){
  root.setAttribute('aria-busy','true');
  root.innerHTML=head()+loading();
  try{
    if(!org)throw new Error('Pilih organisasi di bagian atas halaman, lalu muat ulang.');
    const response=await request('?'+query());
    data=await response.json();
    root.removeAttribute('aria-busy');
    root.innerHTML=head()+formHtml(data.filters)+exportBar()+`<div id="recap-results">${results()}</div>`;
  }catch(error){
    if(error.denied)return denied();
    root.removeAttribute('aria-busy');
    root.innerHTML=head()+stateHtml('Rekap riwayat gagal dimuat',failText(error),true)+(org?`<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button></div>`:'');
  }
}

async function exportXlsx(button){
  if(exporting)return;
  exporting=true;
  button.disabled=true;
  const feedback=root.querySelector('.recap-feedback');
  feedback.innerHTML='';
  try{
    const blob=await (await request('/export?'+query())).blob();
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download='rekap-riwayat.xlsx';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(error){
    feedback.innerHTML=stateHtml('Ekspor gagal',error.denied?DENIED:failText(error),true);
  }finally{
    exporting=false;
    button.disabled=false;
    if(document.activeElement===document.body)button.focus();
  }
}

root.addEventListener('change',event=>{
  const input=event.target;
  if(!(input.name in filters))return;
  filters[input.name]=input.value;
  root.querySelector('#recap-filter-n').textContent=filterCount();
  void loadRows();
});

root.addEventListener('submit',event=>event.preventDefault());

root.addEventListener('click',event=>{
  const control=event.target.closest('button[data-act]');
  if(!control)return;
  if(control.dataset.act==='export')void exportXlsx(control);
  // The retry replaces its own button; put the focus back unless the user already moved it.
  else if(control.dataset.act==='retry')void(root.querySelector('#recap-results')?loadRows():initialize()).then(()=>{
    if(document.activeElement===document.body)(root.querySelector('[data-act=retry]')??root.querySelector('h1'))?.focus({preventScroll:true});
  });
});

void resumeMsaSession(async()=>{org=msaActiveOrganization()?.id;await initialize();},{onDenied:denied});

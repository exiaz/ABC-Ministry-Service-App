import {lockControls,msaActiveOrganization,msaConflictText,msaFetch,msaUnsureText,refocus,resumeMsaSession,serviceHref,uiEsc,uiIcon} from './msa-session.js';
import {mergeSheet,parseCells,parseRundownSheet} from './rundown-sheet.js';

// Master susunan acara (2F-3). Semua waktu, total dan cek berasal dari respons server; klien tidak pernah menghitungnya.
// Menyembunyikan tombol bukan kontrol akses: server tetap menolak dengan 403. Simpan = full replace dengan expectedRevision.
// Butir susunan acara bukan sesi absensi: memindahkan butir tidak menyentuh sesi, Mentor atau data siswa.
const root=document.getElementById('rundown-root'),API='/api/stage9a/';
const esc=uiEsc,$=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const HEADER=[['verse','Ayat (opsional)','area',300],['notice','Perhatikan (opsional)','area',300],['departureTime','Jam berangkat','time'],['departurePlace','Tempat berangkat','input',80],['timekeeper','Pengatur waktu','input',80],['documentation','Dokumentasi','input',80]];
const LISTS={
  groups:{title:'Kelompok & mentor',add:'Tambah kelompok',max:30,empty:'Belum ada kelompok. Daftar ini hanya label; tidak mengubah Mentor tetap atau absensi.',fields:[['name','Nama kelompok','input',80],['mentor','Mentor (label)','input',80]]},
  supplies:{title:'Barang',add:'Tambah barang',max:60,empty:'Belum ada barang yang perlu disiapkan.',fields:[['item','Barang','input',80],['preparedBy','Disiapkan oleh','input',80],['ready','Sudah siap','check'],['broughtBy','Dibawa oleh','input',80]]},
  evaluation:{title:'Evaluasi',add:'Tambah aspek',max:30,empty:'Belum ada aspek evaluasi.',fields:[['aspect','Aspek','input',80],['note','Evaluasi','area',1000],['followUp','Tindak lanjut','area',1000]]}
};
const APPROVAL={pending:['Belum disetujui','circle-alert'],approved:['Disetujui','circle-check'],skipped:['Dilewati','ban']};
const wide=matchMedia('(min-width:1100px)');
let org='',eventId='',event=null,eventFailed=false,doc=null,srv=null,dirty=false,tab='rundown',phase='loading',flags={offline:false,conflict:false,denied:false,busy:false,message:''},canPublish=true,seq=0,tmp=0,focusKey='',createData=null;
const base=()=>API+'organizations/'+encodeURIComponent(org)+'/events/'+encodeURIComponent(eventId)+'/rundown';
const tplBase=()=>API+'organizations/'+encodeURIComponent(org)+'/rundown-templates';
const dots=t=>t?String(t).replace(':','.'):'—';
const longDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
const when=iso=>iso?new Date(iso).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' WIB':'—';
const readOnly=()=>event?.status==='cancelled';
// Workbook download (2H-b-2): exports the stored draft, so it is blocked while the form has unsaved edits.
let wbBusy=false,wbError='';
const wbHtml=()=>'<div id="rdn-wb" class="rdn-wb"><button type="button" class="ui-btn ui-btn--gray" data-act="workbook"'+(dirty||wbBusy?' disabled':'')+'>'+icon('chevron-down')+(wbBusy?'Menyiapkan workbook…':'Unduh workbook (XLSX)')+'</button><p class="ptn-text">Kontak mitra tidak ikut diekspor.'+(dirty?' Simpan perubahan sebelum mengunduh workbook.':'')+'</p><div role="alert">'+(wbError?esc(wbError):'')+'</div></div>';
async function downloadWorkbook(){
  if(wbBusy||dirty)return;
  wbBusy=true;wbError='';refreshWb();
  try{
    const response=await msaFetch(base()+'/workbook',{signal:AbortSignal.timeout(30000)});
    if(!response.ok){
      const data=await response.json().catch(()=>null);
      wbError=response.status===403||response.status===401?'Akun Anda tidak punya izin untuk mengunduh workbook.':data?.error||'Workbook gagal diunduh. Silakan coba lagi.';
    }else{
      const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');
      a.href=url;a.download='perencanaan-'+eventId+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }
  }catch{wbError='Server tidak menjawab. Silakan coba lagi.';}
  wbBusy=false;refreshWb();$('rdn-wb')?.querySelector('button')?.focus();
}
function refreshWb(){const old=$('rdn-wb');if(old)old.outerHTML=wbHtml();}

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const post=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
// requestId tetap selama isi pengajuan sama, sehingga kirim ulang setelah koneksi putus memakai pengajuan yang sama.
const rids=new Map();
function rid(op,body){const j=JSON.stringify(body),old=rids.get(op);if(old?.j===j)return old.id;const id=crypto.randomUUID();rids.set(op,{j,id});return id;}
// A save whose answer was lost: its request ID, what was sent, and which row each item was.
let unsure=null;
// No clear answer from the server: the save may or may not be stored.
const isLost=(r,d)=>r.status>=500||r.ok&&!d?.rundown;
const isConflict=(r,d)=>r.status===409&&(d?.currentRevision!==undefined||/Data sudah berubah/.test(d?.error??''));

const icon=uiIcon;
const chip=(text,ic,cls='')=>'<span class="rdn-chip'+(cls?' rdn-chip--'+cls:'')+'">'+icon(ic)+esc(text)+'</span>';
const notice=(text,ic,cls='',extra='')=>'<div class="rdn-notice'+(cls?' rdn-notice--'+cls:'')+'" role="'+(cls==='error'?'alert':'status')+'"><span>'+icon(ic)+'</span><span>'+esc(text)+extra+'</span></div>';
const stateHtml=(title,text,{alert=false,retry,back=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+icon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+esc(title)+'</h2><p class="ui-state__text">'+esc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+(back?'<a class="ui-btn ui-btn--secondary" href="/msa-events.html">Kembali ke pelayanan</a>':'')+'</div>';
function toast(text){document.querySelector('.ptn-toast')?.remove();const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);}
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';

// ---------- Data kerja ----------
const ITEM_TEXT=['detail','support','needs','brief','cue'];
function fromServer(data){
  const d=data.rundown;srv=data;
  doc={header:{...d.header},prep:d.prepUntilItemId??null,items:d.itemOrder.map(k=>{const {approvedBy,approvedAt,...i}=d.items[k];return {...i,key:k,pics:(i.pics??[]).map(p=>({...p})),minutes:i.minutes??null};}),groups:d.groups.map(g=>({...g})),supplies:d.supplies.map(s=>({...s})),evaluation:d.evaluation.map(e=>({...e}))};
  dirty=false;phase='ready';
}
const timesOf=()=>new Map((srv?.rundown.times?.items??[]).map(t=>[t.id,t]));
const isTmp=k=>String(k).startsWith('tmp-');
function buildBody(){
  const items=doc.items.map(it=>{
    const o={agenda:it.agenda,pics:it.pics.map(p=>({label:p.label,...(p.membershipId?{membershipId:p.membershipId}:{})})),minutes:it.minutes??null,briefAuto:!!it.briefAuto,approval:it.approval??'pending'};
    if(!isTmp(it.key))o.id=it.key;
    // Brief otomatis dikomposisi server dari daftar kelompok; kirim teks hanya bila diketik.
    for(const f of ITEM_TEXT)if(it[f]&&!(f==='brief'&&it.briefAuto))o[f]=it[f];
    return o;
  });
  const clean=(list,fields)=>list.map(r=>({...(r.id?{id:r.id}:{}),...Object.fromEntries(fields.map(([f,,kind])=>[f,kind==='check'?!!r[f]:r[f]??'']))}));
  return {expectedRevision:srv.revision,header:{...Object.fromEntries(HEADER.map(([k])=>[k,doc.header[k]??''])),...(doc.header.sheetUrl?{sheetUrl:doc.header.sheetUrl}:{})},prepUntilIndex:doc.items.findIndex(x=>x.key===doc.prep),items,
    groups:clean(doc.groups,LISTS.groups.fields),supplies:clean(doc.supplies,LISTS.supplies.fields),evaluation:clean(doc.evaluation,LISTS.evaluation.fields)};
}

// The answer to a save or reload replaces what is on screen. Until then nothing may be typed or opened, or it would be lost.
const lock=()=>lockControls('#rundown-root :is(button,input,select,textarea)');
// A redraw replaces the focused control. Give focus to its new copy, else to the next step (publishing) or the page title.
let lost='';
function noteFocus(){const a=document.activeElement;if(a!==root&&root.contains(a))lost=a.dataset.k?'[data-k="'+a.dataset.k+'"]':a.id?'#'+a.id:a.dataset.act?'[data-act="'+a.dataset.act+'"]':'h1';}
function giveFocus(){if(lost)refocus(root.querySelector(lost+':not([disabled])')??root.querySelector('[data-act=review]')??root.querySelector('h1'));lost='';}

// ---------- Memuat ----------
async function loadEvent(){
  try{const {response,data}=await api(API+'organizations/'+encodeURIComponent(org)+'/events/'+encodeURIComponent(eventId));event=response.ok?data?.event??null:null;eventFailed=response.status===429||response.status>=500;}catch{event=null;eventFailed=true;}
}
async function load(){
  noteFocus();const mine=++seq;phase='loading';root.setAttribute('aria-busy','true');lock();
  if(!org||!eventId){phase='missing';return render();}
  try{
    const [r]=await Promise.all([api(base()),loadEvent()]);
    if(mine!==seq)return;
    if([401,403].includes(r.response.status))phase='denied';
    else if(r.response.status===503&&r.data?.error==='Susunan acara uji tidak aktif.')phase='inactive';
    else if(r.response.status===404){phase='create';createData=null;}
    else if(r.response.ok&&r.data?.rundown){fromServer(r.data);flags={...flags,offline:false,conflict:false,denied:false,message:''};}
    else{phase='error';flags.message=r.data?.error??'';}
  }catch{if(mine!==seq)return;phase='error';flags.message='';}
  render();
  if(phase==='create')void loadCreateData(mine);
}

// ---------- Tampilan ----------
const RELOAD='<button type="button" class="ui-btn ui-btn--secondary" data-act="reload">Muat ulang</button>';
const titleOf=()=>event?.name??(eventFailed?'Nama pelayanan belum dimuat':'Susunan acara');
function head(){
  const st=srv?(srv.publishedVersion?chip('Terbit versi '+srv.publishedVersion,'circle-check','ok'):chip('Draf, belum terbit','file-pen')):'';
  const sub=event?[event.startDate?longDate(event.startDate):'',event.startTime?'mulai '+dots(event.startTime):'',event.venue].filter(Boolean).join(' · '):'';
  return '<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="'+esc(serviceHref(org,eventId))+'" aria-label="Kembali ke pelayanan">'+icon('arrow-left')+'</a><div class="ptn-title"><h1 id="rdn-h1" tabindex="-1">Susunan acara</h1><p>'+esc(titleOf())+(sub?' · '+esc(sub):'')+'</p></div></header>'+(eventFailed?notice('Tanggal, jam, dan tempat pelayanan ini belum dapat dimuat.','circle-alert','warn','<br>'+RELOAD):'')+(st?'<div class="rdn-tags">'+st+(srv?chip('Revisi draf '+srv.revision,'history'):'')+(srv?.publishedVersion?'<a class="ui-btn ui-btn--gray" href="/msa-rundown-field.html?org='+encodeURIComponent(org)+'&event='+encodeURIComponent(eventId)+'">Buka Field versi '+srv.publishedVersion+'</a>':'')+'</div>':'');
}
const offlineNotice=()=>notice('Koneksi terputus atau server tidak menjawab. Perubahan Anda masih ada di layar, tetapi belum pasti tersimpan.','circle-x','error','<br><button type="button" class="ui-btn ui-btn--secondary" data-act="save">Coba simpan lagi</button>');
function banners(){
  let h='';
  if(readOnly())h+=notice('Pelayanan ini dibatalkan. Susunan acara hanya dapat dibaca.','ban','warn');
  if(flags.offline)h+=offlineNotice();
  if(flags.denied)h+=notice('Akun Anda tidak punya izin untuk tindakan ini. Perubahan Anda masih ada di layar dan belum tersimpan.','eye-off','error');
  if(flags.conflict)h+=notice('Susunan acara sudah diubah orang lain. Perubahan Anda masih ada di layar, tetapi tidak dapat disimpan di atas versi baru. Muat ulang untuk melihat versi terbaru; perubahan Anda di layar akan dibuang.','circle-alert','error','<br><button type="button" class="ui-btn ui-btn--primary" data-act="reload">Muat ulang versi terbaru</button>');
  if(flags.message&&!flags.conflict&&!flags.offline&&!flags.denied)h+=notice(flags.message,'circle-alert','error');
  return h+'<div id="rdn-dirty">'+dirtyNote()+'</div>';
}
const dirtyNote=()=>dirty&&!flags.conflict?notice('Ada perubahan yang belum disimpan. Waktu, total dan cek dihitung server dan baru diperbarui setelah Anda menyimpan.','info'):'';
function summary(){
  const tm=srv.rundown.times,tt=tm.totals,checks=tm.items.filter(i=>['Durasi kosong','PIC belum diisi'].includes(i.check)).length;
  return '<section class="ui-panel ui-panel--pale" aria-labelledby="rdn-sum"><h2 id="rdn-sum" class="ui-h-title">Ringkasan rapat</h2><dl class="rdn-stats"><div><dt>Total pelayanan</dt><dd>'+(tt.serviceMinutes??0)+' menit</dd></div><div><dt>Selesai</dt><dd>'+dots(tt.end)+'</dd></div><div><dt>Persiapan selesai</dt><dd>'+dots(tt.prepEnd)+'</dd></div><div><dt>Perlu dicek</dt><dd>'+checks+' butir</dd></div></dl>'
    +(tm.warnings.length?'<ul class="rdn-warn">'+tm.warnings.map(w=>'<li>'+icon('circle-alert')+'<span>'+esc(w)+'</span></li>').join('')+'</ul>':'')+(dirty?'<p class="rdn-stale">Angka dari penyimpanan terakhir.</p>':'')+'</section>';
}
const checkChip=c=>c==='OK'?chip('OK','circle-check','ok'):c==='Dilewati'?chip('Dilewati','ban'):chip(c,'circle-alert','warn');
const apprChip=a=>{const [l,i]=APPROVAL[a]??APPROVAL.pending;return chip(l,i,a==='approved'?'ok':a==='pending'?'warn':'');};
const range=t=>!t||!t.start?'—':dots(t.start)+'–'+(t.end?dots(t.end):'?');
const picsText=it=>it.pics.length?it.pics.map(p=>p.label).join(', '):'—';
function actions(it,i,n){
  const nm='<span class="ui-sr-only"> '+esc(it.agenda)+'</span>',k=esc(it.key),off=readOnly()?' disabled':'';
  const b=(act,label,ic,cls='',dis='')=>'<button type="button" class="ui-btn ui-btn--gray'+cls+'" data-act="'+act+'" data-key="'+k+'" data-k="'+act+':'+k+'"'+dis+off+'>'+(ic?icon(ic):'')+label+nm+'</button>';
  return '<div class="rdn-actions">'+b('up','<span class="ui-sr-only">Naik</span>','chevron-down',' rdn-move rdn-up',i===0?' disabled':'')+b('down','<span class="ui-sr-only">Turun</span>','chevron-down',' rdn-move',i===n-1?' disabled':'')
    +b('edit','Ubah','pencil')+b('skip',it.approval==='skipped'?'Aktifkan lagi':'Lewati','ban')+b('approve',it.approval==='approved'?'Batalkan setuju':'Setujui','check')+'</div>';
}
function prepControl(){
  return '<div class="ui-field rdn-prep"><label class="ui-field__label" for="rdn-prep">Persiapan sampai</label><select id="rdn-prep" class="ui-select" data-prep'+(readOnly()?' disabled':'')+'><option value="">Tanpa blok persiapan</option>'+doc.items.map((it,i)=>'<option value="'+esc(it.key)+'"'+(it.key===doc.prep?' selected':'')+'>'+(i+1)+'. '+esc(it.agenda||'(tanpa nama)')+'</option>').join('')+'</select><p class="ui-field__hint">Butir sampai dengan pilihan ini berjalan dari jam berangkat; butir sesudahnya dari jam mulai pelayanan.</p></div>';
}
function blocks(){
  const cut=doc.items.findIndex(x=>x.key===doc.prep),tm=timesOf(),n=doc.items.length,rows=[];
  doc.items.forEach((it,i)=>rows.push({it,i,block:cut>=0&&i<=cut?'Persiapan':'Pelayanan'}));
  if(!n)return '<p class="ptn-text">Belum ada butir. Tambahkan butir pertama dengan tombol di bawah.</p>';
  return wide.matches?table(rows,tm,n):['Persiapan','Pelayanan'].map(name=>{
    const part=rows.filter(r=>r.block===name);if(!part.length)return '';
    return '<h3 class="rdn-block">'+name+'</h3><ol class="rdn-list" start="'+(part[0].i+1)+'">'+part.map(({it,i})=>{
      const t=tm.get(it.key),sk=it.approval==='skipped';
      return '<li class="ui-card rdn-item'+(sk?' is-skipped':'')+'"><div class="rdn-item__top"><span class="rdn-item__no">'+(i+1)+'.</span><strong class="rdn-item__name">'+esc(it.agenda)+'</strong></div>'
        +'<p class="rdn-item__time"><span class="ui-sr-only">Waktu </span>'+range(t)+' · '+(it.minutes==null?'durasi kosong':it.minutes+' menit')+'</p>'
        +'<p class="rdn-item__meta">PIC: '+esc(picsText(it))+'</p><div class="rdn-tags">'+(t&&!(sk&&t.check==='Dilewati')?checkChip(t.check):'')+apprChip(it.approval)+'</div>'+actions(it,i,n)+'</li>';
    }).join('')+'</ol>';
  }).join('');
}
function table(rows,tm,n){
  const th=(l,f)=>'<th scope="col"'+(f?' data-field="1"':'')+'>'+l+(f?'<span class="rdn-fieldmark">Masuk Field</span>':'')+'</th>';
  let cur='',body='';
  for(const {it,i,block} of rows){
    if(block!==cur){cur=block;body+='<tr class="rdn-blockrow"><th scope="colgroup" colspan="13">'+block+'</th></tr>';}
    const t=tm.get(it.key);
    body+='<tr'+(it.approval==='skipped'?' class="is-skipped"':'')+'><td>'+(i+1)+'</td><th scope="row">'+esc(it.agenda)+'</th><td>'+esc(it.detail??'—')+'</td><td>'+esc(picsText(it))+'</td><td>'+esc(it.support??'—')+'</td><td>'+(it.minutes==null?'—':it.minutes)+'</td><td>'+esc(it.needs??'—')+'</td><td>'+range(t)+'</td><td>'+esc(it.brief??'—')+'</td><td>'+esc(it.cue??'—')+'</td><td>'+(t?checkChip(t.check):'—')+'</td><td>'+apprChip(it.approval)+'</td><td>'+actions(it,i,n)+'</td></tr>';
  }
  return '<p class="rdn-item__meta">Kolom bertanda “Masuk Field” ikut tampil di halaman Field; kolom lain hanya untuk rapat. Tabel dapat digulir ke samping di dalam kotaknya.</p><div class="rdn-scroll" role="region" aria-label="Tabel susunan acara untuk rapat" tabindex="0"><table class="rdn-table"><thead><tr>'
    +th('No')+th('Agenda',1)+th('Rincian')+th('PIC',1)+th('Pendukung')+th('Menit',1)+th('Kebutuhan')+th('Waktu',1)+th('Brief sesi',1)+th('Isyarat lapangan',1)+th('Cek')+th('Status')+th('Aksi')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function headerPanel(){
  return '<details class="rdn-info"><summary>Info Master (jam berangkat, ayat, pengatur waktu)</summary>'+HEADER.map(([k,l,kind,max])=>field(l,'rdn-h-'+k,kind==='area'?'<textarea id="rdn-h-'+k+'" class="ui-textarea" data-head="'+k+'" maxlength="'+max+'" rows="2">'+esc(doc.header[k])+'</textarea>':'<input id="rdn-h-'+k+'" class="ui-input" data-head="'+k+'" '+(kind==='time'?'type="time"':'maxlength="'+max+'" autocomplete="off"')+' value="'+esc(doc.header[k])+'">',k==='departureTime'?'Dipakai untuk blok Persiapan. Kosongkan bila tidak ada.':'')).join('')+'</details>';
}
function listPanel(name){
  const c=LISTS[name],rows=doc[name],ed=!readOnly();
  return '<h2 class="rdn-block">'+c.title+'</h2>'+(rows.length?'<ul class="rdn-rows">'+rows.map((r,i)=>'<li class="ui-card rdn-row">'+c.fields.map(([f,l,kind,max])=>{
    const id='rdn-'+name+'-'+i+'-'+f,a=' data-list="'+name+'" data-i="'+i+'" data-f="'+f+'"'+(ed?'':' disabled');
    return kind==='check'?'<label class="ui-check-label"><input type="checkbox" id="'+id+'"'+a+(r[f]?' checked':'')+'>'+l+'</label>':field(l,id,kind==='area'?'<textarea id="'+id+'" class="ui-textarea" rows="2" maxlength="'+max+'"'+a+'>'+esc(r[f])+'</textarea>':'<input id="'+id+'" class="ui-input" maxlength="'+max+'" autocomplete="off"'+a+' value="'+esc(r[f])+'">');
  }).join('')+(ed?'<button type="button" class="ui-btn ui-btn--gray" data-act="list-del" data-list="'+name+'" data-i="'+i+'">'+icon('x')+'Hapus baris '+(i+1)+'</button>':'')+'</li>').join('')+'</ul>':'<p class="ptn-text">'+c.empty+'</p>')
    +(ed?'<div class="rdn-bar"><button type="button" class="ui-btn ui-btn--secondary" data-act="list-add" data-list="'+name+'"'+(rows.length>=c.max?' disabled':'')+'>'+icon('plus')+c.add+'</button></div>'+(rows.length>=c.max?'<p class="ptn-text">Batas '+c.max+' baris tercapai.</p>':''):'');
}
function main(){
  const tabs=[['rundown','Rundown'],['groups','Kelompok & mentor'],['supplies','Barang'],['evaluation','Evaluasi']];
  // The agenda comes first; version, template and download actions are rare, so they follow it.
  return head()+banners()+summary()+sheetBar()
    +'<div class="ui-tabs" role="tablist" aria-label="Bagian susunan acara">'+tabs.map(([k,l])=>'<button type="button" role="tab" class="ui-tab" id="rdn-tab-'+k+'" aria-controls="rdn-panel" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+l+'</button>').join('')+'</div>'
    +'<div id="rdn-panel" role="tabpanel" aria-labelledby="rdn-tab-'+tab+'">'+(tab==='rundown'?headerPanel()+prepControl()+blocks()+(readOnly()?'':'<div class="rdn-bar"><button type="button" class="ui-btn ui-btn--secondary" data-act="add">'+icon('plus')+'Tambah butir</button></div>'):listPanel(tab))+'</div><div class="rdn-bar rdn-more"><button type="button" class="ui-btn ui-btn--gray" data-act="history">'+icon('history')+'Riwayat versi</button>'+(srv?.canSaveTemplate?'<button type="button" class="ui-btn ui-btn--gray" data-act="template">'+icon('file-pen')+'Simpan sebagai template</button>':'')+'</div>'+wbHtml()+savebar();
}
const sheetBar=()=>readOnly()?'':'<div class="rdn-sheet">'+(doc.header.sheetUrl?'<p class="ptn-text">'+icon('circle-check')+' Terhubung ke Google Sheets.</p><div class="rdn-bar"><button type="button" class="ui-btn ui-btn--secondary" data-act="sheet-pull">'+icon('history')+'Tarik perubahan sheet</button><button type="button" class="ui-btn ui-btn--gray" data-act="sheet">Ganti tautan</button></div>':'<div class="rdn-bar"><button type="button" class="ui-btn ui-btn--secondary" data-act="sheet">'+icon('plus')+'Ambil dari Google Sheets</button></div>')+'</div>';
function savebar(){
  if(readOnly())return '';
  // One red button: save while there are edits, then publish while the saved draft is not published yet.
  const due=!dirty&&!flags.busy&&doc.items.length>0&&(!srv.publishedVersion||flags.saved);
  const st=flags.busy?['Menyimpan…','loader-circle']:dirty?['Belum disimpan','circle-alert']:['Tersimpan · revisi '+srv.revision,'circle-check'];
  return '<div class="rdn-savebar" id="rdn-savebar"><span class="rdn-savebar__state" role="status">'+icon(st[1])+' '+esc(st[0])+'</span><button type="button" class="ui-btn ui-btn--'+(due?'primary':'gray')+'" data-act="review">Tinjau & terbitkan</button><button type="button" class="ui-btn ui-btn--'+(due?'gray':'primary')+'" data-act="save"'+(dirty&&!flags.busy&&!flags.conflict?'':' disabled')+'>Simpan</button></div>';
}
function render(){
  noteFocus();const infoOpen=root.querySelector('.rdn-info')?.open;root.removeAttribute('aria-busy');
  if(phase==='loading')root.innerHTML='<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat susunan acara…</p></div>';
  else if(phase==='missing')root.innerHTML='<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/msa-events.html" aria-label="Kembali ke pelayanan">'+icon('arrow-left')+'</a><div class="ptn-title"><h1 tabindex="-1">Susunan acara</h1></div></header>'+stateHtml('Pelayanan belum dipilih','Buka halaman ini dari detail pelayanan, lewat tombol susunan acara.',{alert:true,back:true});
  else if(phase==='denied')root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+icon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin menyunting susunan acara pelayanan ini. Tidak ada data yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/msa-events.html">Kembali ke pelayanan</a></div>';
  else if(phase==='inactive')root.innerHTML='<div class="ui-state" role="status"><h1 class="ui-state__title">Susunan acara belum aktif</h1><p class="ui-state__text">Fitur ini belum tersedia di pilot lokal.</p><a class="ui-btn ui-btn--primary" href="'+esc(serviceHref(org,eventId))+'">Kembali ke pelayanan</a></div>';
  else if(phase==='error')root.innerHTML='<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="'+esc(serviceHref(org,eventId))+'" aria-label="Kembali ke pelayanan">'+icon('arrow-left')+'</a><div class="ptn-title"><h1 tabindex="-1">Susunan acara</h1></div></header>'+stateHtml('Susunan acara gagal dimuat',flags.message||'Server tidak menjawab. Coba lagi.',{alert:true,retry:true});
  else if(phase==='create')root.innerHTML=createHtml();
  else root.innerHTML=main();
  if(infoOpen&&root.querySelector('.rdn-info'))root.querySelector('.rdn-info').open=true;
  const f=focusKey&&root.querySelector('[data-k="'+focusKey+'"]:not([disabled])');focusKey='';
  if(f)f.focus();
  if(flags.busy)lock();else giveFocus();
}
// Perbarui hanya bilah simpan (saat mengetik) agar fokus isian tidak hilang.
const showProblem=()=>root.querySelector('.rdn-notice--error')?.scrollIntoView({block:'center'});
function refreshBar(){
  const old=$('rdn-savebar');if(!old)return;
  old.outerHTML=savebar();
  const n=$('rdn-dirty');if(n)n.innerHTML=dirtyNote();
  refreshWb();
}

// ---------- Layar F: buat ----------
async function loadCreateData(mine){
  const [ev,tp]=await Promise.all([api(API+'organizations/'+encodeURIComponent(org)+'/events').catch(()=>null),api(tplBase()+'?eventId='+encodeURIComponent(eventId)).catch(()=>null)]);
  if(mine!==seq||phase!=='create')return;
  createData={events:ev?.response.ok?(ev.data?.events??[]).filter(e=>e.id!==eventId&&e.status!=='cancelled').sort((a,b)=>(b.startAt??0)-(a.startAt??0)):null,templates:tp?.response.ok?tp.data?.templates??[]:null};
  render();
}
function createHtml(){
  const c=createData,ro=readOnly()?' disabled':'';
  const evOpt=c?.events?.length?c.events.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.name+(e.startDate?' · '+longDate(e.startDate):''))+'</option>').join(''):'';
  return head()+(readOnly()?notice('Pelayanan ini dibatalkan. Susunan acara tidak dapat dibuat.','ban','warn'):'')+'<div class="rdn-create"><p class="ptn-text" id="rdn-create-msg" role="status"></p>'
    +'<section class="ui-card" aria-labelledby="rdn-c0"><h2 id="rdn-c0">Ambil dari Google Sheets</h2><p class="ptn-text">Pakai tab MASTER atau FIELD yang biasa diisi tim. Agenda, menit, PIC, brief, kelompok dan barang ikut terisi.</p><button type="button" class="ui-btn ui-btn--primary" data-act="sheet"'+ro+'>Ambil dari sheet</button></section>'
    +'<section class="ui-card" aria-labelledby="rdn-c1"><h2 id="rdn-c1">Salin dari pelayanan sebelumnya</h2>'+(c===null?'<p class="ptn-text">Memuat daftar pelayanan…</p>':!c.events?'<p class="ptn-text">Daftar pelayanan tidak dapat dimuat.</p>'+RELOAD:'<form id="rdn-copy" class="ptn-form">'
    +field('Pelayanan sumber','rdn-src','<select id="rdn-src" class="ui-select" required><option value="">Pilih pelayanan…</option>'+evOpt+'</select>','Hanya pelayanan yang susunan acaranya sudah terbit yang dapat disalin. Semua persetujuan dikembalikan ke Belum disetujui.')
    +'<label class="ui-check-label"><input type="checkbox" id="rdn-keep" checked>Bawa PIC, pendukung, kelompok dan mentor</label><button type="submit" class="ui-btn ui-btn--secondary"'+ro+'>Salin susunan acara</button></form>')+'</section>'
    +'<section class="ui-card" aria-labelledby="rdn-c2"><h2 id="rdn-c2">Pakai template</h2>'+(c===null?'<p class="ptn-text">Memuat template…</p>':!c.templates?'<p class="ptn-text">Template tidak dapat dimuat atau Anda belum berwenang melihatnya.</p>':!c.templates.length?'<p class="ptn-text">Belum ada template di organisasi ini.</p>'
    :'<ul class="rdn-rows">'+c.templates.map(t=>'<li class="rdn-row"><strong>'+esc(t.name)+'</strong><span class="rdn-item__meta">'+t.items.length+' butir · versi template '+t.version+'</span><button type="button" class="ui-btn ui-btn--secondary" data-act="use-template" data-id="'+esc(t.id)+'"'+ro+'>Pakai template<span class="ui-sr-only"> '+esc(t.name)+'</span></button></li>').join('')+'</ul>')+'</section>'
    +'<section class="ui-card" aria-labelledby="rdn-c3"><h2 id="rdn-c3">Mulai kosong</h2><p class="ptn-text">Susun butir satu per satu.</p><button type="button" class="ui-btn ui-btn--gray" data-act="blank"'+ro+'>Mulai kosong</button></section></div>';
}
async function createFrom(source,extra={}){
  const msg=$('rdn-create-msg'),body={source,...extra};
  // The message stands above the cards; the pressed button may be far below it.
  const fail=text=>{if(!msg)return;msg.textContent=text;msg.tabIndex=-1;msg.focus({preventScroll:true});msg.scrollIntoView({block:'center'});};
  if(msg)msg.textContent='Membuat susunan acara…';
  try{
    const {response,data}=await post(base()+'/create',{requestId:rid('create',body),...body});
    if(response.ok&&data?.rundown){rids.delete('create');fromServer(data);tab='rundown';render();toast('Susunan acara dibuat. Periksa dan simpan perubahan Anda.');$('rdn-h1')?.focus();return;}
    if(response.status===409&&/sudah ada/.test(data?.error??''))return void await load();
    fail(response.status===403?'Akun Anda tidak punya izin membuat susunan acara.':data?.error??'Susunan acara belum dibuat. Coba lagi.');
  }catch{fail('Server tidak menjawab, jadi belum pasti dibuat. Coba lagi; susunan acara tidak akan dibuat dua kali.');}
}

// ---------- Google Sheets ----------
// One direction: sheet -> MSA. Nothing is written until the user confirms the preview; then it is a normal save.
const emptyDoc=()=>({header:{},prep:null,items:[],groups:[],supplies:[],evaluation:[]});
const newKey=()=>'tmp-'+(++tmp);
async function readLink(url){
  const {response,data}=await post(base()+'/sheet',{url});
  if(response.ok&&data?.sheet)return data;
  throw Error(response.status===403?'Akun Anda tidak punya izin menyunting susunan acara ini.':data?.error??'Sheet belum dapat dibaca. Coba lagi.');
}
function openSheet(){
  if(dirty)return toast('Simpan perubahan Anda dulu sebelum mengambil dari sheet.');
  const d=sheet('Ambil dari Google Sheets',
    field('Tautan tab rundown','rdn-sh-url','<input id="rdn-sh-url" name="url" class="ui-input" type="url" inputmode="url" autocomplete="off" maxlength="500" placeholder="https://docs.google.com/spreadsheets/…" value="'+esc(doc?.header.sheetUrl)+'">','Buka tab MASTER atau FIELD, lalu salin tautannya. Sheet harus bisa dilihat siapa saja yang memiliki link.')
    +'<details class="rdn-info"><summary>Sheet tidak dibagikan? Tempel isinya</summary>'+field('Isi tab','rdn-sh-text','<textarea id="rdn-sh-text" name="text" class="ui-textarea" rows="4"></textarea>','Di sheet, pilih semua sel, salin, lalu tempel di sini. Isi tempelan tidak bisa ditarik ulang otomatis.')+'</details>',
    {label:'Periksa isi sheet',onSubmit:async f=>{
      const v=new FormData(f),pasted=String(v.get('text')),url=String(v.get('url')).trim();
      if(!pasted.trim()&&!url)return 'Isi tautan sheet atau tempel isi tabnya.';
      let result;try{result=pasted.trim()?{sheet:parseRundownSheet(parseCells(pasted))}:await readLink(url);}
      catch(e){return e instanceof TypeError||e.name==='TimeoutError'?'Server tidak menjawab. Coba lagi.':e.message;}
      d.close();sheetPreview(result);
    }});
}
async function pullSheet(button){
  if(dirty)return toast('Simpan perubahan Anda dulu sebelum menarik perubahan sheet.');
  button.disabled=true;toast('Membaca sheet…');
  try{const result=await readLink(doc.header.sheetUrl);document.querySelector('.ptn-toast')?.remove();sheetPreview(result);}
  catch(e){toast(e instanceof TypeError||e.name==='TimeoutError'?'Server tidak menjawab. Coba lagi.':e.message);}
  finally{button.disabled=false;refocus(button);}
}
function sheetPreview({sheet:data,url}){
  const {report}=mergeSheet(doc??emptyDoc(),data,()=>'preview'),linked=!url||doc?.header.sheetUrl===url;
  const same=!report.added.length&&!report.changed.length&&!report.removed.length&&!report.moved&&!report.other;
  if(same&&linked)return toast('Susunan acara sudah sama dengan sheet.');
  const warn=[
    data.date&&event?.startDate&&data.date!==event.startDate&&'Tanggal di sheet '+longDate(data.date)+', sedangkan pelayanan ini '+longDate(event.startDate)+'. Pastikan tabnya benar.',
    data.start&&event?.startTime&&data.start!==event.startTime&&'Jam mulai di sheet '+dots(data.start)+', sedangkan di MSA '+dots(event.startTime)+'. Waktu dihitung dari jam di MSA; ubah lewat Sunting pelayanan bila perlu.',
    data.kind==='field'&&'Tab FIELD tidak memuat pendukung, kebutuhan, status, kelompok dan barang. Isi MSA untuk bagian itu tetap.',
    data.cuts&&data.cuts+' teks terlalu panjang dan akan dipotong.'].filter(Boolean);
  const row=(label,names)=>names.length?'<div><dt>'+label+' ('+names.length+')</dt><dd>'+esc(names.join(', '))+'</dd></div>':'';
  const d=sheet('Periksa sebelum disimpan',(warn.length?'<ul class="rdn-warn">'+warn.map(w=>'<li>'+icon('circle-alert')+'<span>'+esc(w)+'</span></li>').join('')+'</ul>':'')
    +'<dl class="rdn-changes">'+row('Butir baru',report.added)+row('Butir berubah',report.changed)+row('Dihapus dari draf',report.removed)+'</dl>'
    +(report.moved?'<p class="ptn-text">Urutan mengikuti sheet.</p>':'')+(report.other?'<p class="ptn-text">Info Master, batas persiapan, kelompok, barang atau evaluasi ikut diperbarui.</p>':'')+(same?'<p class="ptn-text">Isinya sudah sama. Tautan sheet akan disimpan.</p>':'')
    +'<p class="ptn-text">Yang sudah terbit tidak berubah sampai Anda menerbitkan versi baru.</p>',
    {label:'Terapkan dan simpan',onSubmit:async()=>{
      if(!doc){const body={source:{type:'blank'}},{response,data:made}=await post(base()+'/create',{requestId:rid('create',body),...body});
        if(!response.ok||!made?.rundown)return response.status===403?'Akun Anda tidak punya izin membuat susunan acara.':made?.error??'Susunan acara belum dibuat. Coba lagi.';
        rids.delete('create');fromServer(made);}
      doc=mergeSheet(doc,data,newKey).doc;if(url)doc.header.sheetUrl=url;
      dirty=true;tab='rundown';d.close();render();await save();
    }});
}

// ---------- Lembar ----------
function sheet(title,html,{label,onSubmit}={}){
  const opener=document.activeElement;let unsure=false;
  const d=document.createElement('dialog');d.className='ptn-dialog rdn-dialog';d.setAttribute('aria-labelledby','rdn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="rdn-dt" tabindex="-1">'+esc(title)+'</h2>'+html+'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>'+(label?'Batal':'Tutup')+'</button>'+(label?'<button type="submit" class="ui-btn ui-btn--primary">'+esc(label)+'</button>':'')+'</div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();if(opener?.isConnected)opener.focus();if(unsure&&!dirty)void load();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();if(!onSubmit)return;
    const f=e.currentTarget,err=f.querySelector('.ptn-err'),b=f.querySelector('[type=submit]');err.hidden=true;b.disabled=true;b.textContent='Memproses…';f.setAttribute('aria-busy','true');
    try{unsure=false;const m=await onSubmit(f,d);if(m){err.textContent=m;err.hidden=false;}}
    catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{b.disabled=false;b.textContent=label;f.removeAttribute('aria-busy');refocus(b);}
  });
  document.body.append(d);d.showModal();d.querySelector('#rdn-dt').focus();return d;
}
const picRow=(p={})=>'<div class="rdn-picrow"><input class="ui-input" name="pic" maxlength="80" autocomplete="off" aria-label="Nama atau peran PIC" data-m="'+esc(p.membershipId??'')+'" value="'+esc(p.label)+'"><button type="button" class="ui-btn ui-btn--icon" data-pic-del aria-label="Hapus PIC ini">'+icon('x')+'</button></div>';
function openItem(item,pos){
  const isNew=pos!==undefined;
  const d=sheet(isNew?'Tambah butir':'Ubah butir',
    field('Agenda','rdn-i-agenda','<input id="rdn-i-agenda" name="agenda" class="ui-input" required maxlength="80" autocomplete="off" value="'+esc(item.agenda)+'">')
    +field('Menit (kosong = durasi kosong)','rdn-i-min','<input id="rdn-i-min" name="minutes" class="ui-input" type="number" inputmode="numeric" min="0" max="600" step="1" value="'+esc(item.minutes??'')+'">')
    +'<fieldset class="rdn-group"><legend>Masuk Field</legend><div id="rdn-pics" role="group" aria-label="PIC butir">'+item.pics.map(picRow).join('')+'</div><button type="button" class="ui-btn ui-btn--gray" data-pic-add>'+icon('plus')+'Tambah PIC</button><p class="ui-field__hint">Isi nama anggota tim atau peran bebas. Tidak dicocokkan dengan akun.</p>'
    +field('Brief sesi','rdn-i-brief','<textarea id="rdn-i-brief" name="brief" class="ui-textarea" rows="3" maxlength="500"'+(item.briefAuto?' disabled':'')+'>'+esc(item.brief)+'</textarea>','Jangan menulis nama anak.')
    +'<label class="ui-check-label"><input type="checkbox" name="briefAuto"'+(item.briefAuto?' checked':'')+'>Susun otomatis dari Kelompok & mentor</label>'
    +field('Isyarat lapangan','rdn-i-cue','<input id="rdn-i-cue" name="cue" class="ui-input" maxlength="200" autocomplete="off" value="'+esc(item.cue)+'">')+'</fieldset>'
    +'<fieldset class="rdn-group"><legend>Hanya untuk rapat</legend>'+field('Rincian','rdn-i-detail','<textarea id="rdn-i-detail" name="detail" class="ui-textarea" rows="3" maxlength="1000">'+esc(item.detail)+'</textarea>')
    +field('Pendukung','rdn-i-support','<input id="rdn-i-support" name="support" class="ui-input" maxlength="200" autocomplete="off" value="'+esc(item.support)+'">')
    +field('Kebutuhan','rdn-i-needs','<textarea id="rdn-i-needs" name="needs" class="ui-textarea" rows="2" maxlength="300">'+esc(item.needs)+'</textarea>')
    +field('Status rapat','rdn-i-appr','<select id="rdn-i-appr" name="approval" class="ui-select">'+Object.entries(APPROVAL).map(([k,[l]])=>'<option value="'+k+'"'+((item.approval??'pending')===k?' selected':'')+'>'+l+'</option>').join('')+'</select>','Yang menyetujui dicatat server.')+'</fieldset>'
    +(isNew?'':'<div class="rdn-actions"><button type="button" class="ui-btn ui-btn--gray" data-insert>'+icon('plus')+'Sisipkan butir di bawah</button><button type="button" class="ui-btn ui-btn--gray" data-delete>'+icon('x')+'Hapus butir…</button></div>'),
    {label:'Terapkan',onSubmit:f=>{d.close();apply(f);}});
  function apply(f){
    const v=new FormData(f),text=k=>String(v.get(k)??'').trim()||undefined,min=String(v.get('minutes')??'').trim();
    const pics=[...f.querySelectorAll('[name=pic]')].map(i=>({label:i.value.trim(),...(i.dataset.m&&item.pics.some(p=>p.membershipId===i.dataset.m&&p.label===i.value.trim())?{membershipId:i.dataset.m}:{})})).filter(p=>p.label);
    Object.assign(item,{agenda:String(v.get('agenda')).trim(),minutes:min===''?null:Number(min),pics,briefAuto:v.has('briefAuto'),approval:String(v.get('approval')),detail:text('detail'),support:text('support'),needs:text('needs'),cue:text('cue')});
    item.brief=item.briefAuto?item.brief:text('brief');
    if(isNew){item.key='tmp-'+(++tmp);doc.items.splice(pos,0,item);}
    dirty=true;focusKey='edit:'+item.key;render();
  }
  d.addEventListener('click',e=>{
    if(e.target.closest('[data-pic-add]')){const box=d.querySelector('#rdn-pics');if(box.children.length<10){box.insertAdjacentHTML('beforeend',picRow());box.lastElementChild.querySelector('input').focus();}}
    const del=e.target.closest('[data-pic-del]');if(del)del.parentElement.remove();
    if(e.target.closest('[data-insert]')){const f=d.querySelector('form');if(!f.reportValidity())return;d.close();apply(f);openItem({agenda:'',minutes:null,pics:[],approval:'pending',briefAuto:false},doc.items.findIndex(x=>x===item)+1);}
    if(e.target.closest('[data-delete]'))confirmDelete(item,d);
  });
  d.addEventListener('change',e=>{if(e.target.name==='briefAuto')d.querySelector('#rdn-i-brief').disabled=e.target.checked;});
}
function confirmDelete(item,parent){
  const d=sheet('Hapus butir “'+item.agenda+'”?',
    '<p class="ptn-text">Butir dihapus dari draf ini dan baru hilang setelah Anda menyimpan. Versi yang sudah terbit tidak berubah, dan riwayatnya tetap ada. Tidak ada sesi absensi yang ikut terhapus karena butir bukan sesi absensi.</p>',
    {label:'Hapus butir',onSubmit:()=>{
      const at=doc.items.indexOf(item);doc.items=doc.items.filter(x=>x!==item);if(doc.prep===item.key)doc.prep=null;
      focusKey='edit:'+(doc.items[at]??doc.items[at-1])?.key;
      dirty=true;d.close();parent.close();render();
      if(!doc.items.length)root.querySelector('[data-act=add]')?.focus();
      toast('Butir dihapus dari draf. Simpan untuk menerapkan.');
    }});
}

// ---------- Simpan ----------
async function save(){
  if(!dirty||flags.busy||flags.conflict||readOnly())return;
  const empty=doc.items.some(i=>!i.agenda?.trim())||['groups','supplies','evaluation'].some(n=>doc[n].some(r=>!String(r[LISTS[n].fields[0][0]]??'').trim()));
  if(empty){flags.message='Isi nama pada semua butir, kelompok, barang dan aspek evaluasi, atau hapus baris yang kosong.';render();return showProblem();}
  noteFocus();let body=buildBody();flags={...flags,busy:true,offline:false,denied:false,message:''};refreshBar();lock();
  try{
    // After more typing, first ask for the result of the lost save. If it was stored, the draft has a new revision, and saving on the old one would look like a change by someone else.
    if(unsure&&JSON.stringify(unsure.body)!==JSON.stringify(body)){
      const {response,data}=await post(base(),{requestId:unsure.id,...unsure.body});
      if(isLost(response,data))throw Error();
      if(response.ok){
        const ids=new Map(unsure.keys.map((key,n)=>[key,data.rundown.itemOrder[n]])),now=key=>ids.get(key)??key;
        for(const item of doc.items)item.key=now(item.key);
        doc.prep=now(doc.prep);srv=data;body=buildBody();
      }
    }
    unsure={id:rid('save',body),body,keys:doc.items.map(item=>item.key)};
    const {response,data}=await post(base(),{requestId:unsure.id,...body});
    if(isLost(response,data))throw Error();
    flags.busy=false;unsure=null;
    if(response.ok){rids.delete('save');fromServer(data);flags.conflict=false;flags.saved=true;render();toast('Tersimpan. Waktu dan total diperbarui dari server.');return;}
    if(isConflict(response,data))flags.conflict=true;
    else if(response.status===403)flags.denied=true;
    else flags.message=data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.';
  }catch{flags.busy=false;flags.offline=true;}
  // The save bar is fixed at the bottom; the reason is at the top of a long page.
  render();showProblem();
}
async function reload(){
  // In-app confirmation instead of window.confirm, so it matches the other sheets and works in installed PWAs.
  if(dirty)return void sheet('Buang perubahan dan muat ulang?','<p class="ptn-text">Perubahan Anda yang belum tersimpan akan dibuang, lalu versi terbaru dari server dimuat.</p>',{label:'Buang dan muat ulang',onSubmit:async(_f,d)=>{d.close();dirty=false;await reload();}});
  dirty=false;flags={...flags,conflict:false,offline:false,denied:false,message:''};rids.clear();unsure=null;await load();
}

// ---------- D: tinjau dan terbitkan ----------
const CHANGEABLE=['agenda','detail','support','minutes','needs','brief','cue','approval'];
// Times follow the start of the service, also when no item changed.
const timesMoved=prev=>{const now=new Map(srv.rundown.times.items.map(t=>[t.id,t.start]));return prev.times.items.some(t=>t.start&&now.get(t.id)&&now.get(t.id)!==t.start);};
function diffText(prev){
  const pi=prev.items,pk=prev.itemOrder,cur=doc.items;
  const sig=i=>JSON.stringify([...CHANGEABLE.map(f=>i[f]??null),(i.pics??[]).map(p=>p.label)]);
  const added=cur.filter(x=>!pi[x.key]).length,removed=pk.filter(k=>!cur.some(x=>x.key===k)).length,changed=cur.filter(x=>pi[x.key]&&sig(pi[x.key])!==sig(x)).length;
  const shared=cur.map(x=>x.key).filter(k=>pi[k]),moved=JSON.stringify(shared)!==JSON.stringify(pk.filter(k=>shared.includes(k)));
  const parts=[added&&added+' butir ditambah',removed&&removed+' butir dihapus',changed&&changed+' butir diubah',moved&&'urutan berubah'].filter(Boolean);
  if(!parts.length&&timesMoved(prev))return 'Butir tidak berubah, tetapi jamnya berubah. Terbitkan ulang agar Field memakai jam yang baru.';
  return parts.length?parts.join(', ')+'.':'Tidak ada perubahan butir dibanding versi terbit.';
}
async function review(){
  if(dirty)return toast('Simpan perubahan Anda dulu sebelum meninjau dan menerbitkan.');
  const next=(srv.publishedVersion??0)+1,tm=srv.rundown.times,perms=msaActiveOrganization()?.permissions;
  const may=canPublish&&(!Array.isArray(perms)||perms.includes('rundown:publish'));
  const warn=[...tm.warnings,...(tm.items.filter(i=>['Durasi kosong','PIC belum diisi'].includes(i.check)).length?['Perlu dicek: '+tm.items.filter(i=>['Durasi kosong','PIC belum diisi'].includes(i.check)).length+' butir']:[])];
  const html='<h3 class="rdn-block">Peringatan</h3>'+(warn.length?'<ul class="rdn-warn">'+warn.map(w=>'<li>'+icon('circle-alert')+'<span>'+esc(w)+(/^Belum disetujui/.test(w)?' · '+esc(doc.items.filter(i=>i.approval==='pending').map(i=>i.agenda).join(', ')):'')+'</span></li>').join('')+'</ul><p class="ptn-text">Peringatan tidak menghalangi penerbitan.</p>':'<p class="ptn-text">'+icon('circle-check')+' Tidak ada peringatan.</p>')
    +'<h3 class="rdn-block">Perubahan dari versi terbit</h3><p class="ptn-text" id="rdn-diff" role="status">'+(srv.publishedVersion?'Memuat versi '+srv.publishedVersion+'…':'Belum ada versi terbit. Semua butir baru.')+'</p>'
    +(may?field('Alasan penerbitan','rdn-pub-reason','<textarea id="rdn-pub-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3">'+(srv.publishedVersion?'':'Terbitan pertama')+'</textarea>','5–300 karakter. Dicatat di jejak perubahan.')+'<label class="ui-check-label"><input type="checkbox" name="confirmed" required>Saya sudah memeriksa peringatan di atas.</label>'
      :notice('Penerbitan hanya untuk pengguna berwenang.','eye-off','warn'));
  const d=sheet('Tinjau dan terbitkan',html,may?{label:'Terbitkan versi '+next,onSubmit:async f=>{
    const body={expectedRevision:srv.revision,reason:String(new FormData(f).get('reason')).trim(),confirmed:true};
    const again=rids.has('publish'),{response,data}=await post(base()+'/publish',{requestId:rid('publish',body),...body});
    if(response.ok&&data?.published){rids.delete('publish');flags.saved=false;d.close();toast('Versi '+data.version+' diterbitkan.');await load();return;}
    if(response.status===403){canPublish=false;d.close();return void review();}
    // An earlier press without an answer may have published it; there are no unsaved changes here to lose.
    if(again&&isConflict(response,data)){rids.delete('publish');d.close();await load();toast('Susunan acara sudah berubah; versi tadi mungkin sudah terbit. Data terbaru dimuat.');return;}
    if(isConflict(response,data)){flags.conflict=true;d.close();return render();}
    if(response.status===409&&/dibatalkan/.test(data?.error??'')){if(event)event.status='cancelled';d.close();return render();}
    return data?.error??'Penerbitan gagal. Coba lagi.';
  }}:{});
  if(srv.publishedVersion){try{const {response,data}=await api(base()+'/versions/'+srv.publishedVersion);const t=d.querySelector('#rdn-diff');if(t)t.textContent=response.ok&&data?.version?diffText(data.version):'Versi terbit tidak dapat dimuat untuk perbandingan.';}catch{const t=d.querySelector('#rdn-diff');if(t)t.textContent='Perbandingan tidak dapat dimuat (koneksi).';}}
}
async function history(){
  const d=sheet('Riwayat versi','<div id="rdn-hist" role="status">Memuat riwayat…</div>');
  const box=d.querySelector('#rdn-hist');
  try{
    const {response,data}=await api(base()+'/versions');
    if(!response.ok)return void(box.textContent=data?.error??'Riwayat tidak dapat dimuat.');
    if(data.versions.length)box.removeAttribute('role');
    box.innerHTML=data.versions.length?'<ul class="rdn-versions">'+data.versions.map(v=>'<li><strong>Versi '+v.version+'</strong><span class="rdn-item__meta">'+esc(when(v.publishedAt))+' · '+(v.totals?.serviceMinutes??0)+' menit, selesai '+dots(v.totals?.end)+'</span><span>'+esc(v.reason)+'</span><div class="rdn-actions"><button type="button" class="ui-btn ui-btn--gray" data-view="'+v.version+'">Lihat<span class="ui-sr-only"> versi '+v.version+'</span></button>'+(readOnly()?'':'<button type="button" class="ui-btn ui-btn--secondary" data-restore="'+v.version+'">Pulihkan versi ini<span class="ui-sr-only"> '+v.version+'</span></button>')+'</div></li>').join('')+'</ul>':'<p class="ptn-text">Belum ada versi terbit.</p>';
  }catch{box.textContent='Server tidak menjawab. Riwayat tidak dapat dimuat.';}
  d.addEventListener('click',e=>{
    const v=e.target.closest('[data-view]'),r=e.target.closest('[data-restore]');
    if(v)void viewVersion(Number(v.dataset.view));
    if(r){d.close();if(dirty)return toast('Simpan atau buang perubahan Anda dulu sebelum memulihkan versi.');restore(Number(r.dataset.restore));}
  });
}
async function viewVersion(n){
  const d=sheet('Versi '+n,'<div id="rdn-ver" role="status">Memuat…</div>'),box=d.querySelector('#rdn-ver');
  try{
    const {response,data}=await api(base()+'/versions/'+n);
    if(!response.ok||!data?.version)return void(box.textContent=data?.error??'Versi tidak dapat dimuat.');
    const v=data.version,tm=new Map(v.times.items.map(t=>[t.id,t]));box.removeAttribute('role');
    box.innerHTML='<p class="ptn-text">'+esc(v.reason)+' · '+esc(when(v.publishedAt))+'</p><div class="rdn-scroll rdn-scroll--mini" role="region" aria-label="Butir versi '+n+'" tabindex="0"><table class="rdn-mini"><thead><tr><th scope="col">Agenda</th><th scope="col">Waktu</th><th scope="col">PIC</th><th scope="col">Cek</th></tr></thead><tbody>'
      +v.itemOrder.map(k=>{const i=v.items[k],t=tm.get(k);return '<tr><th scope="row">'+esc(i.agenda)+'</th><td>'+range(t)+'</td><td>'+esc((i.pics??[]).map(p=>p.label).join(', ')||'—')+'</td><td>'+esc(t?.check??'—')+'</td></tr>';}).join('')+'</tbody></table></div><p class="ptn-text">Total '+(v.totals.serviceMinutes??0)+' menit, selesai '+dots(v.totals.end)+'.</p>';
  }catch{box.textContent='Server tidak menjawab. Versi tidak dapat dimuat.';}
}
function restore(n){
  const d=sheet('Pulihkan versi '+n+'?','<p class="ptn-text">Isi draf diganti dengan versi '+n+' sebagai revisi baru. Semua versi terbit dan riwayat tetap ada.</p>'
    +field('Alasan pemulihan','rdn-rs-reason','<textarea id="rdn-rs-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3"></textarea>','5–300 karakter.')+'<label class="ui-check-label"><input type="checkbox" name="confirmed" required>Saya mengerti draf saat ini akan diganti.</label>',
    {label:'Pulihkan versi ini',onSubmit:async f=>{
      const body={version:n,expectedRevision:srv.revision,reason:String(new FormData(f).get('reason')).trim(),confirmed:true};
      const {response,data}=await post(base()+'/restore',{requestId:rid('restore',body),...body});
      if(response.ok&&data?.rundown){rids.delete('restore');d.close();fromServer(data);flags.conflict=false;flags.saved=true;render();toast('Versi '+n+' dipulihkan ke draf.');return;}
      if(isConflict(response,data)){d.close();await load();return;}
      return response.status===403?'Akun Anda tidak punya izin memulihkan versi.':data?.error??'Pemulihan gagal. Coba lagi.';
    }});
}
function templateSheet(){
  if(dirty)return toast('Simpan perubahan Anda dulu sebelum menyimpan template.');
  const d=sheet('Simpan sebagai template',
    '<p class="ptn-text">Template menyimpan agenda, menit, rincian, kebutuhan, brief, isyarat lapangan dan batas persiapan. Yang tidak ikut tersimpan:</p><ul class="rdn-warn"><li>'+icon('x')+'<span>PIC dan pendukung</span></li><li>'+icon('x')+'<span>Kelompok dan mentor</span></li><li>'+icon('x')+'<span>Barang</span></li><li>'+icon('x')+'<span>Evaluasi</span></li><li>'+icon('x')+'<span>Brief otomatis (menyebut mentor)</span></li></ul>'
    +field('Nama template','rdn-tpl-name','<input id="rdn-tpl-name" name="name" class="ui-input" required maxlength="80" autocomplete="off">','Hanya untuk pengguna berwenang di tingkat organisasi.'),
    {label:'Simpan template',onSubmit:async f=>{
      const body={name:String(new FormData(f).get('name')).trim(),fromEventId:eventId};
      const {response,data}=await post(tplBase(),{requestId:rid('template',srv.revision),...body});
      if(response.ok&&data?.saved){rids.delete('template');d.close();toast('Template “'+data.template.name+'” disimpan.');return;}
      // The name changed after a lost answer, and the first template is stored.
      if(response.status===409){rids.delete('template');return msaConflictText(data?.error);}
      return response.status===403?'Penyimpanan template hanya untuk pengguna berwenang.':data?.error??'Template belum tersimpan.';
    }});
}

// ---------- Aksi ----------
const find=key=>doc.items.findIndex(x=>x.key===key);
function move(key,by){const i=find(key),j=i+by;if(i<0||j<0||j>=doc.items.length)return;const [it]=doc.items.splice(i,1);doc.items.splice(j,0,it);dirty=true;focusKey=(by<0?'up:':'down:')+key;render();}
root.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t||!doc&&!['retry','reload','blank','use-template','sheet'].includes(t.dataset.act))return;
  if(t.dataset.tab){tab=t.dataset.tab;render();$('rdn-tab-'+tab)?.focus();return;}
  const a=t.dataset.act,key=t.dataset.key,it=key?doc?.items[find(key)]:null;
  if(a==='retry')return void load();
  if(a==='reload')return void reload();
  if(a==='save')return void save();
  if(a==='review')return void review();
  if(a==='history')return void history();
  if(a==='template')return templateSheet();
  if(a==='workbook')return void downloadWorkbook();
  if(a==='sheet')return openSheet();
  if(a==='sheet-pull')return void pullSheet(t);
  if(a==='blank')return void createFrom({type:'blank'});
  if(a==='use-template')return void createFrom({type:'template',id:t.dataset.id});
  if(a==='add')return openItem({agenda:'',minutes:null,pics:[],approval:'pending',briefAuto:false},doc.items.length);
  if(a==='list-add'){const name=t.dataset.list;doc[name].push({});dirty=true;render();root.querySelector('[data-list="'+name+'"][data-i="'+(doc[name].length-1)+'"]')?.focus();return;}
  if(a==='list-del'){const name=t.dataset.list;doc[name].splice(Number(t.dataset.i),1);dirty=true;render();root.querySelector('[data-act=list-add][data-list="'+name+'"]')?.focus();return;}
  if(!it)return;
  if(a==='up')return move(key,-1);
  if(a==='down')return move(key,1);
  if(a==='approve'){it.approval=it.approval==='approved'?'pending':'approved';dirty=true;focusKey='approve:'+key;return render();}
  if(a==='skip'){it.approval=it.approval==='skipped'?'pending':'skipped';dirty=true;focusKey='skip:'+key;return render();}
  if(a==='edit')return openItem(it);
});
root.addEventListener('submit',e=>{
  if(e.target.id!=='rdn-copy')return;
  e.preventDefault();createFrom({type:'event',eventId:$('rdn-src').value},{keepPeople:$('rdn-keep').checked});
});
root.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.head!==undefined){doc.header[t.dataset.head]=t.value;dirty=true;return refreshBar();}
  if(t.dataset.list){const r=doc[t.dataset.list][Number(t.dataset.i)];r[t.dataset.f]=t.type==='checkbox'?t.checked:t.value;dirty=true;refreshBar();}
});
root.addEventListener('change',e=>{
  if(e.target.dataset.prep!==undefined){doc.prep=e.target.value||null;dirty=true;render();}
});
root.addEventListener('keydown',e=>{
  const t=e.target.closest?.('[role=tab]');if(!t||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  const tabs=[...root.querySelectorAll('[role=tab]')],n=tabs[(tabs.indexOf(t)+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];n.click();root.querySelector('#'+n.id).focus();
});
wide.addEventListener('change',()=>{if(phase==='ready')render();});
// Only the notice is added: a redraw would take the keyboard away in the middle of a word.
window.addEventListener('offline',()=>{if(dirty&&!flags.offline){flags.offline=true;$('rdn-dirty')?.insertAdjacentHTML('beforebegin',offlineNotice());}});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});

// Opens as a sub-page of the events module (msa-session.js subPages); the server decides rundown access (403 = denied state).
const start=()=>{org=params.get('org')||msaActiveOrganization()?.id||'';eventId=params.get('event')||'';return load();};
void resumeMsaSession(start);

import {historyStep,msaActiveOrganization,msaConflictText,msaFetch,msaFocusAdded,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiFormValues,uiIcon,uiNumber} from './msa-session.js';

// Keuangan Fase 4 (4C): nota pembelian (4A) dan kas kecil (4B). Server menegakkan izin, pemisahan tugas dan status;
// tombol yang tampil bukan jaminan izin, jawaban 403/409 ditampilkan sebagai teks. Gaya: ptn-* (msa-partners.css) dan inv-* (msa-inventory.css).
const root=document.getElementById('partners-root'),API='/api/stage9a/';
const TABS=[['nota','Nota'],['kas','Kas kecil']];
const STATUS={submitted:['Diajukan','history','draft'],missing_info:['Kurang lengkap','circle-alert','draft'],pending_verification:['Menunggu persetujuan','history','draft'],
  approved:['Disetujui','circle-check','published'],rejected:['Ditolak','circle-x','cancelled'],reconciled:['Sudah dicocokkan','check','published']};
// Third value: the status filter that shows those receipts (no status means there is no filter for it).
const FOLLOW=[['submitted','Menunggu diperiksa','submitted'],['missingInfo','Kurang lengkap','missing_info'],['pendingVerification','Menunggu persetujuan','pending_verification'],['approvedUnreconciled','Belum dicocokkan','approved'],['missingProof','Nota fisik hilang']];
const KIND={opening:'Saldo awal',replenish:'Isi ulang',payout:'Bayar nota',count:'Hitung kas (sesuai)','count-pending':'Hitung kas (ada selisih)',adjust:'Penyesuaian selisih','reject-variance':'Selisih ditolak'};
const LINES=5,MAX_LINES=50;
// Paket 2: money stays per legal entity (shown only when the server reports legalEntities).
const ENTITY={'abc-movement':'ABC Movement','yayasan-abc':'Yayasan ABC'};
const entityField=(id,value='')=>field('Badan hukum',id,select(id,'legalEntity',[['','Pilih…'],...Object.entries(ENTITY)],value),'Uang ABC Movement dan Yayasan ABC dicatat terpisah.');
let org='',tab='nota',status='',entity='',receipts=null,funds=null,fund=null,seq=0;
const base=resource=>API+'organizations/'+encodeURIComponent(org)+'/finance-'+resource;
const rupiah=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const signed=n=>(n>0?'+':'−')+rupiah(Math.abs(n));
const dateText=value=>value?new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(typeof value==='string'?new Date(value+'T00:00:00+07:00'):value):'';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const post=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function all(path,key,extra={}){
  const rows=[];let cursor='',last=null;
  do{
    const {response,data}=await api(path+(path.includes('?')?'&':'?')+'limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
    if(!response.ok||!Array.isArray(data?.[key]))throw Object.assign(Error(data?.error??'Gagal memuat'),{status:response.status});
    rows.push(...data[key]);cursor=data.nextCursor??'';last=data;
  }while(cursor);
  Object.assign(extra,last);return rows;
}
function failText(response,data){
  if(response.status===403)return data?.error&&/berbeda|Hanya/.test(data.error)?data.error:'Akun Anda tidak punya izin untuk tindakan ini.';
  if(response.status===503)return 'Fitur keuangan uji belum aktif di server ini.';
  if(response.status===409&&data?.error)return msaConflictText(data.error);
  return data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.';
}
const stateHtml=(title,text,{alert=false,retry=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+'</div>';
const head=()=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Keuangan</h1><p>Nota pembelian dan kas kecil</p></div></header>';
const statusBadge=s=>{const [label,icon,tone]=STATUS[s]??[s,'info','draft'];return '<span class="ui-badge ui-badge--'+tone+'">'+uiIcon(icon)+uiEsc(label)+'</span>';};
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin melihat keuangan. Tidak ada data keuangan yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function toast(text){
  document.querySelector('.ptn-toast')?.remove();
  const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
const select=(id,name,options,value='')=>'<select id="'+id+'" name="'+name+'" class="ui-select" required>'+options.map(([k,l])=>'<option value="'+uiEsc(k)+'"'+(k===value?' selected':'')+'>'+uiEsc(l)+'</option>').join('')+'</select>';
const money=(id,name,label,min=1)=>field(label+' (rupiah)',id,uiNumber(id,name,{min}));
// requestId tetap selama satu lembar terbuka, sehingga kirim ulang setelah koneksi putus memakai pengajuan yang sama.
function openSheet({title,text='',fields='',label,send}){
  const requestId=crypto.randomUUID(),opener=document.activeElement;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +field('Alasan','fin-reason','<textarea id="fin-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="2" aria-describedby="fin-reason-hint"></textarea>','Minimal 5 huruf. Alasan dicatat di riwayat.')
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  let saving=false,unsure=false;
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  d.addEventListener('click',e=>{if(!saving&&(e.target===d||e.target.closest('[data-close]')))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('ptn-h1'))?.focus();if(unsure)void refresh();});
  const form=d.querySelector('form');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(saving)return;
    const err=form.querySelector('.ptn-err'),button=form.querySelector('[type=submit]');
    saving=true;err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';form.setAttribute('aria-busy','true');
    try{
      const values=uiFormValues(form);
      const body=send(values,{requestId,confirmed:true,reason:values.reason});
      if(body.error){err.textContent=body.error;err.hidden=false;return;}
      const {response,data}=await post(body.path,body.value);
      if(response.ok){saving=unsure=false;d.close();toast('Berhasil disimpan.');await refresh();
        // The redraw removes the button that opened the dialog; keep the keyboard on this page part, not at the top.
        if(document.activeElement===document.body)(document.getElementById('fin-tab-'+tab)??document.getElementById('ptn-h1'))?.focus({preventScroll:true});}
      // Keep the sheet open: what was typed stays readable. After a conflict the page behind it loads the current data.
      else{err.textContent=failText(response,data);err.hidden=false;err.scrollIntoView({block:'nearest'});if(response.status===409)refresh().catch(()=>{});}
    }catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{saving=false;button.disabled=false;button.textContent=label;form.removeAttribute('aria-busy');refocus(button);}
  });
  document.body.append(d);d.showModal();return d;
}

// ---------- Nota ----------
// The limits are the server's (backend/msa-finance-receipts.mjs).
const receiptLine=(i,l={})=>'<div class="fin-line">'
  +field('Uraian '+(i+1),'rc-d'+i,'<input id="rc-d'+i+'" name="d'+i+'" class="ui-input" maxlength="120" autocomplete="off" value="'+uiEsc(l.description??'')+'">')
  +field('Jumlah','rc-q'+i,uiNumber('rc-q'+i,'q'+i,{max:100000,value:l.quantity??'',required:false}))
  +field('Harga satuan','rc-p'+i,uiNumber('rc-p'+i,'p'+i,{min:0,max:1000000000,value:l.unitPrice??'',required:false}))+'</div>';
function receiptForm(r={}){
  const lines=r.lines??[],count=Math.max(LINES,lines.length);
  return (receipts?.legalEntities?entityField('rc-entity',r.legalEntity):'')+field('Penjual','rc-vendor','<input id="rc-vendor" name="vendor" class="ui-input" required maxlength="120" autocomplete="off" value="'+uiEsc(r.vendor??'')+'">')
    +field('Tanggal beli','rc-date','<input id="rc-date" name="purchaseDate" class="ui-input" type="date" required max="'+today()+'" value="'+uiEsc(r.purchaseDate??today())+'">')
    +field('Kategori biaya','rc-cat','<input id="rc-cat" name="category" class="ui-input" required maxlength="60" autocomplete="off" value="'+uiEsc(r.category??'')+'">','Misalnya Konsumsi, Transportasi, Perlengkapan.')
    +'<fieldset class="fin-lines"><legend>Barang (isi minimal satu baris)</legend>'+Array.from({length:count},(_,i)=>receiptLine(i,lines[i])).join('')
      +'<button type="button" class="ui-btn ui-btn--gray" data-add-line'+(count<MAX_LINES?'':' hidden')+'>'+uiIcon('plus')+'Tambah baris</button></fieldset><p id="rc-total" class="fin-total"></p>'
    +field('Nota fisik','rc-proof',select('rc-proof','proof',[['kept','Asli disimpan'],['missing','Tidak tersedia']],r.proof??'kept'),'Pilih “Tidak tersedia” jika nota hilang atau belum ada.')
    +field('Catatan (opsional)','rc-notes','<textarea id="rc-notes" name="notes" class="ui-textarea" maxlength="1000" rows="2">'+uiEsc(r.notes??'')+'</textarea>');
}
// Shown while typing, so a missing or extra zero is seen before the receipt is sent. The server still calculates the real total.
const typedTotal=v=>Object.keys(v).reduce((sum,k)=>/^q\d+$/.test(k)?sum+(Number(v[k])||0)*(Number(v['p'+k.slice(1)])||0):sum,0);
function receiptBody(v){
  const lines=[],count=Math.max(LINES,...Object.keys(v).map(k=>/^d(\d+)$/.exec(k)?.[1]).filter(Boolean).map(n=>Number(n)+1));
  for(let i=0;i<count;i++){
    if(!v['d'+i]&&!v['q'+i]&&!v['p'+i])continue;
    if(!v['d'+i]||!v['q'+i]||v['p'+i]==='')return {error:'Lengkapi uraian, jumlah dan harga pada baris '+(i+1)+'.'};
    lines.push({description:v['d'+i],quantity:Number(v['q'+i]),unitPrice:Number(v['p'+i])});
  }
  if(!lines.length)return {error:'Isi minimal satu baris barang.'};
  return {vendor:v.vendor,purchaseDate:v.purchaseDate,category:v.category,lines,notes:v.notes,proof:v.proof,...(v.legalEntity?{legalEntity:v.legalEntity}:{})};
}
function receiptSheet(r){
  const form=openSheet({title:r?'Ubah nota':'Catat nota pembelian',label:r?'Simpan perubahan':'Ajukan nota',fields:receiptForm(r??{}),
    // Edit replaces the whole receipt; keep the linked service event that this form does not show.
    send:(v,meta)=>{const body=receiptBody(v);if(body.error)return body;if(r?.eventId)body.eventId=r.eventId;
      return r?{path:base('receipts')+'/'+encodeURIComponent(r.id),value:{...meta,expectedRevision:r.revision,action:'edit',...body}}:{path:base('receipts'),value:{...meta,expectedRevision:0,...body}};}}).querySelector('form');
  const show=()=>{form.querySelector('#rc-total').textContent='Total nota: '+rupiah(typedTotal(uiFormValues(form)));};
  form.addEventListener('input',show);show();
  const add=form.querySelector('[data-add-line]');
  add.addEventListener('click',()=>{const i=form.querySelectorAll('.fin-line').length;add.insertAdjacentHTML('beforebegin',receiptLine(i));add.hidden=i+1>=MAX_LINES;form.querySelector('#rc-d'+i).focus();});
}
function receiptAction(r,action){
  const sheets={
    'request-info':['Minta kelengkapan nota','Kirim permintaan','Tulis di alasan apa yang kurang. Pembeli lalu mengubah dan mengajukan ulang.'],
    forward:['Teruskan untuk persetujuan','Teruskan',''],
    approve:['Setujui nota','Setujui','Pembeli tidak dapat menyetujui notanya sendiri.'],
    reject:['Tolak nota','Tolak','Penolakan bersifat final; pembelian lain dicatat sebagai nota baru.'],
    reconcile:['Cocokkan dengan pembayaran','Simpan',"Isi referensi pembayaran, misalnya nomor transfer. Pembayaran dari kas kecil mencocokkan nota secara otomatis."]
  }[action];
  // The sheet covers the list, so it names the receipt that the button belongs to.
  openSheet({title:sheets[0],label:sheets[1],text:[r.vendor+' · '+dateText(r.purchaseDate)+' · '+rupiah(r.total),sheets[2]].filter(Boolean).join('. '),fields:action==='reconcile'?field('Referensi pembayaran','rc-ref','<input id="rc-ref" name="reconcileRef" class="ui-input" required maxlength="120" autocomplete="off">'):'',
    send:(v,meta)=>({path:base('receipts')+'/'+encodeURIComponent(r.id),value:{...meta,expectedRevision:r.revision,action,...(action==='reconcile'?{reconcileRef:v.reconcileRef}:{})}})});
}
const act=(name,id,label,primary)=>'<button type="button" class="ui-btn '+(primary?'ui-btn--primary':'ui-btn--gray')+'" data-act="'+name+'" data-id="'+uiEsc(id)+'">'+uiEsc(label)+'</button>';
function receiptCard(r){
  const actions={submitted:act('rc-forward',r.id,'Teruskan',true)+act('rc-request-info',r.id,'Minta kelengkapan')+act('rc-edit',r.id,'Ubah'),missing_info:act('rc-edit',r.id,'Ubah dan ajukan ulang',true),
    pending_verification:act('rc-approve',r.id,'Setujui',true)+act('rc-reject',r.id,'Tolak'),approved:act('rc-reconcile',r.id,'Cocokkan')}[r.status]??'';
  // The checker decides on these lines, so they open in place.
  const detail='<details class="fin-detail"><summary>Lihat barang dan catatan</summary><ul>'+r.lines.map(l=>'<li>'+uiEsc(l.description)+' · '+uiEsc(l.quantity)+' × '+rupiah(l.unitPrice)+'</li>').join('')+'</ul>'+(r.notes?'<p>Catatan: '+uiEsc(r.notes)+'</p>':'')+'</details>';
  // R7: vendor as title, then date · total · category, then status (icon + text).
  return '<li class="ui-card ptn-card fin-receipt'+(r.status==='missing_info'?' fin-receipt--fix':'')+'"><strong class="ptn-card__name">'+uiEsc(r.vendor)+'</strong>'
    +'<span class="ptn-card__meta">'+uiEsc([ENTITY[r.legalEntity]??'',dateText(r.purchaseDate),rupiah(r.total),r.category,r.lines.length+' baris',r.proof==='missing'?'nota fisik hilang':'',r.reconcileRef?'ref '+r.reconcileRef:''].filter(Boolean).join(' · '))+'</span>'
    +'<span class="fin-receipt__status">'+statusBadge(r.status)+'</span>'
    +(r.status==='missing_info'?'<span class="ptn-card__meta">Pemeriksa meminta kelengkapan. Ubah nota sesuai alasan pemeriksa, lalu ajukan ulang.</span>':'')+detail
    +(actions?'<div class="ptn-actions">'+actions+'</div>':'')+'</li>';
}
function receiptsPanel(){
  if(!receipts)return '<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat…</p></div>';
  if(receipts.error)return stateHtml('Nota tidak dapat ditampilkan',receipts.error,{alert:true,retry:true});
  const f=receipts.followUp??{};
  const open=FOLLOW.filter(([k])=>f[k]>0),stats=open.length?'<ul class="fin-follow" aria-label="Tindak lanjut nota">'+open.map(([k,l,s])=>{const text='<span class="fin-follow__n">'+f[k]+'</span><span>'+l+'</span>';return '<li class="ui-card">'+(s?'<button type="button" class="ui-btn ui-btn--gray" data-filter="'+s+'" aria-pressed="'+(s===status)+'">'+text+uiIcon('chevron-right')+'</button>':text)+'</li>';}).join('')+'</ul>':'';
  // Folded on phones because seven chips take three rows; a re-render keeps what the user opened.
  const active=(status?1:0)+(receipts.legalEntities&&entity?1:0);
  const unfold=root.querySelector('#rc-filter')?.open??(active>0||matchMedia('(min-width:768px)').matches);
  const hasUnrecorded=receipts.legalEntities&&receipts.rows.some(r=>!r.legalEntity);
  const entityGroup=receipts.legalEntities?'<div class="ptn-group"><p class="ptn-group__label" id="rc-e">Badan hukum</p><div class="ui-chip-row" role="group" aria-labelledby="rc-e">'+[['','Semua'],...Object.entries(ENTITY),...(hasUnrecorded?[['unrecorded','Belum dicatat']]:[])].map(([v,l])=>'<button type="button" class="ui-chip" data-entity-filter="'+v+'" aria-pressed="'+(v===entity)+'">'+l+'</button>').join('')+'</div></div>':'';
  const chips='<details id="rc-filter" class="ptn-filter"'+(unfold?' open':'')+'><summary>Filter'+(active?' · '+active+' aktif':'')+'</summary><div class="ptn-group"><p class="ptn-group__label" id="rc-g">Status</p><div class="ui-chip-row" role="group" aria-labelledby="rc-g">'+[['','Semua'],...Object.entries(STATUS).map(([k,[l]])=>[k,l])].map(([v,l])=>'<button type="button" class="ui-chip" data-filter="'+v+'" aria-pressed="'+(v===status)+'">'+l+'</button>').join('')+'</div></div>'+entityGroup+'</details>';
  // Notes to complete come first; then newest change first.
  const matchEntity=r=>!receipts.legalEntities||!entity||(entity==='unrecorded'?!r.legalEntity:r.legalEntity===entity);
  const rows=receipts.rows.filter(r=>(!status||r.status===status)&&matchEntity(r)).sort((a,b)=>(b.status==='missing_info')-(a.status==='missing_info')||(b.updatedAt??0)-(a.updatedAt??0));
  const emptyTitle=!receipts.rows.length?'Belum ada nota':entity&&status?'Tidak ada nota yang sesuai dengan filter ini':entity?'Tidak ada nota untuk badan hukum ini':'Tidak ada nota dengan status ini';
  return '<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="rc-add">'+uiIcon('plus')+'Catat nota</button></div>'+stats+chips
    +(rows.length?'<ul class="ptn-list">'+rows.map(receiptCard).join('')+'</ul>':stateHtml(emptyTitle,'Catat nota pembelian dengan tombol Catat nota.'));
}

// ---------- Kas kecil ----------
function fundsPanel(){
  if(!funds)return '<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat…</p></div>';
  if(funds.error)return stateHtml('Kas kecil tidak dapat ditampilkan',funds.error,{alert:true,retry:true});
  const list='<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="fund-add">'+uiIcon('plus')+'Buat dana kas</button></div>'
    +(funds.rows.length?'<ul class="ptn-list">'+funds.rows.map(x=>'<li class="ui-card ptn-card"><span class="ptn-card__top"><strong class="ptn-card__name">'+uiEsc(x.name)+'</strong>'
      +(x.pendingCount?'<span class="ui-badge ui-badge--draft">'+uiIcon('circle-alert')+'Selisih menunggu</span>':'')+'</span><span class="ptn-card__meta">'+uiEsc((ENTITY[x.legalEntity]?ENTITY[x.legalEntity]+' · ':'')+'Saldo ')+rupiah(x.balance)+'</span>'
      +'<div class="ptn-actions"><button type="button" class="ui-btn ui-btn--gray" data-act="fund-open" data-id="'+uiEsc(x.id)+'" aria-pressed="'+(fund?.fund?.id===x.id)+'">Buka buku kas<span class="ui-sr-only"> '+uiEsc(x.name)+'</span></button></div></li>').join('')+'</ul>'
      :stateHtml('Belum ada dana kas','Buat dana kas dengan saldo awal; setiap perubahan saldo tercatat sebagai entri buku.'));
  if(!fund)return list;
  if(fund.loading)return list+'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat buku kas…</p></div>';
  if(fund.error)return list+stateHtml('Buku kas gagal dimuat',fund.error,{alert:true,retry:true});
  const x=fund.fund,p=x.pendingCount;
  const actions=p?act('cash-approve',x.id,'Setujui selisih',true)+act('cash-reject',x.id,'Tolak selisih'):act('cash-pay',x.id,'Bayar nota',true)+act('cash-replenish',x.id,'Isi ulang')+act('cash-count',x.id,'Hitung kas');
  return list+'<section class="ptn-section" aria-labelledby="fin-h-buku"><h2 id="fin-h-buku" tabindex="-1">Buku kas: '+uiEsc(x.name)+'</h2>'
    +'<div class="fin-summary"><div class="fin-summary__metric"><span class="fin-summary__label">Saldo</span><p class="fin-summary__value">'+rupiah(x.balance)+'</p></div>'
    +'<div class="ptn-actions">'+actions+'</div></div>'
    +(p?'<div class="ui-banner" role="status">'+uiIcon('circle-alert')+'<p class="ui-banner__text">Hitung kas '+rupiah(p.counted)+' vs buku '+rupiah(p.expected)+' (selisih '+signed(p.variance)+'). Dana terkunci sampai orang lain menyetujui atau menolak.</p></div>':'')
    +(fund.entries.length?'<ul class="ptn-history">'+fund.entries.map(e=>'<li class="ptn-history__item"><div><strong>'+uiEsc(KIND[e.kind]??e.kind)+(e.amount?' · '+(e.direction==='in'?'+':'−')+rupiah(e.amount):'')+'</strong><span>'+uiEsc(e.reason)+'</span></div><div class="ptn-history__side"><span>'+uiEsc(dateText(e.at)+(e.receiptId?' · nota':''))+'</span><span class="ui-badge ui-badge--published">Saldo '+rupiah(e.balance)+'</span></div></li>').join('')+'</ul>':'')
    +(fund.nextCursor?'<button type="button" class="ui-btn ui-btn--secondary" data-act="fund-more">Muat riwayat lebih lama</button>':'')
    +'</section>';
}
const fundStep=historyStep(()=>{
  if(tab!=='kas'||!fund)return null;
  const id=fund.fund.id;fund=null;render();root.querySelector('[data-act=fund-open][data-id="'+CSS.escape(id)+'"]')?.focus();return false;
});
// before: the open book whose older entries are added.
async function openFund(id,mine=seq,before=null){
  let next;
  try{const {response,data}=await api(base('cash')+'?fundId='+encodeURIComponent(id)+'&limit=50'+(before?'&cursor='+encodeURIComponent(before.nextCursor):''));next=response.ok?data:{fund:{id},error:failText(response,data)};}
  catch{next={fund:{id},error:'Server tidak menjawab. Coba lagi.'};}
  if(mine!==seq||!fund)return;
  if(before&&next.error)return toast(next.error);
  fund=before?{...next,entries:[...before.entries,...next.entries]}:next;
}
async function payoutSheet(x){
  const mine=seq;let approved;
  try{approved=await all(base('receipts')+'?status=approved','receipts');}catch(error){return toast(reason(error));}
  if(mine!==seq)return;
  // Paket 2: only receipts of the fund's own legal entity (the server refuses the others); every page is read first.
  const ready=approved.filter(r=>(r.legalEntity??null)===(x.legalEntity??null));
  if(!ready.length)return toast(x.legalEntity?'Belum ada nota '+ENTITY[x.legalEntity]+' yang disetujui dan belum dicocokkan.':'Belum ada nota yang disetujui dan belum dicocokkan.');
  openSheet({title:'Bayar nota dari '+x.name,label:'Bayar',text:'Saldo '+rupiah(x.balance)+'. Nota yang dibayar otomatis tercatat sudah dicocokkan, sehingga tidak dapat dibayar dua kali.',
    fields:field('Nota','cash-rc',select('cash-rc','receiptId',ready.map(r=>[r.id,r.vendor+' · '+rupiah(r.total)+' · '+dateText(r.purchaseDate)]))),
    send:(v,meta)=>({path:base('cash')+'/'+encodeURIComponent(x.id),value:{...meta,expectedRevision:x.revision,action:'payout',receiptId:v.receiptId}})});
}

// ---------- Kerangka ----------
function render(){
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+'<div class="ui-tabs" role="tablist" aria-label="Bagian keuangan">'+TABS.map(([k,l])=>'<button type="button" role="tab" class="ui-tab" id="fin-tab-'+k+'" aria-controls="fin-panel" aria-selected="'+(tab===k)+'" data-tab="'+k+'">'+l+'</button>').join('')+'</div>'
    +'<div id="fin-panel" role="tabpanel" aria-labelledby="fin-tab-'+tab+'">'+(tab==='nota'?receiptsPanel():fundsPanel())+'</div>';
}
const reason=error=>error.status===403?'Akun Anda belum punya izin melihat bagian ini.':error.status===503?'Fitur ini belum aktif di server uji.':'Server tidak menjawab. Coba lagi.';
async function loadTab(mine=seq){
  if(tab==='nota'){try{const extra={};const rows=await all(base('receipts'),'receipts',extra);if(mine===seq)receipts={rows,followUp:extra.followUp,legalEntities:extra.legalEntities===true};}catch(error){if(mine===seq)receipts={error:reason(error),status:error.status};}}
  else{try{const extra={};const rows=await all(base('cash'),'funds',extra);if(mine===seq)funds={rows,legalEntities:extra.legalEntities===true};if(mine===seq&&fund?.fund?.id)await openFund(fund.fund.id,mine);}catch(error){if(mine===seq)funds={error:reason(error),status:error.status};}}
}
async function refresh(){const mine=++seq;await loadTab(mine);if(mine===seq)render();}
async function load(){
  const mine=++seq;
  root.setAttribute('aria-busy','true');
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=head()+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  await loadTab(mine);if(mine!==seq)return;
  const current=tab==='nota'?receipts:funds;
  if(current?.status===403){
    // The page is denied only when neither section is readable.
    const asked=location.hash==='#'+tab?TABS.find(([k])=>k===tab)[1]:'',other=tab==='nota'?'kas':'nota';tab=other;await loadTab(mine);if(mine!==seq)return;
    if((tab==='nota'?receipts:funds)?.status===403)return denied();
    if(asked)toast('Akun Anda belum punya izin melihat '+asked+'.');
  }
  render();
}
root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.tab){
    const next=t.dataset.tab,mine=++seq;
    tab=next;history.replaceState(null,'','#'+tab);render();document.getElementById('fin-tab-'+tab)?.focus();
    await loadTab(mine);if(mine!==seq)return;
    const keep=document.activeElement?.id==='fin-tab-'+tab;
    render();if(keep)document.getElementById('fin-tab-'+tab)?.focus();return;
  }
  if(t.hasAttribute('data-filter')){status=t.dataset.filter;render();root.querySelector('[data-filter="'+status+'"]')?.focus();return;}
  if(t.hasAttribute('data-entity-filter')){entity=t.dataset.entityFilter;render();root.querySelector('[data-entity-filter="'+entity+'"]')?.focus();return;}
  const a=t.dataset.act,r=receipts?.rows?.find(x=>x.id===t.dataset.id),
    // The open book is read again when it is opened, so its balance and revision are newer than those of the list.
    x=fund?.fund?.revision&&fund.fund.id===t.dataset.id?fund.fund:funds?.rows?.find(y=>y.id===t.dataset.id);
  if(a==='retry')return void refresh();
  if(a==='rc-add')return receiptSheet(null);
  if(a==='rc-edit'){if(r)return receiptSheet(r);return;}
  if(a?.startsWith('rc-')){if(r)return receiptAction(r,a.slice(3));return;}
  if(a==='fund-add')return openSheet({title:'Buat dana kas',label:'Buat dana',fields:(funds?.legalEntities?entityField('fd-entity'):'')+field('Nama dana','fd-name','<input id="fd-name" name="name" class="ui-input" required maxlength="120" autocomplete="off">','Misalnya Kas Kantor.')+money('fd-open','openingBalance','Saldo awal',0),
    send:(v,meta)=>({path:base('cash'),value:{...meta,expectedRevision:0,name:v.name,openingBalance:Number(v.openingBalance),...(v.legalEntity?{legalEntity:v.legalEntity}:{})}})});
  if(a==='fund-open'){const mine=++seq;fund={fund:{id:t.dataset.id},loading:true};render();fundStep();await openFund(t.dataset.id,mine);if(mine!==seq||!fund)return;render();document.getElementById('fin-h-buku')?.focus();return;}
  if(a==='fund-more'){
    if(!fund?.nextCursor||t.disabled)return;
    const mine=++seq,before=fund;t.disabled=true;t.textContent='Memuat…';
    await openFund(before.fund.id,mine,before);if(mine!==seq||!fund)return;
    render();msaFocusAdded(root,'[aria-labelledby=fin-h-buku] .ptn-history__item',before.entries.length,'[data-act=fund-more]');return;
  }
  if(a==='cash-replenish'){if(!x)return;return openSheet({title:'Isi ulang '+x.name,label:'Isi ulang',fields:money('cs-amt','amount','Jumlah'),send:(v,meta)=>({path:base('cash')+'/'+encodeURIComponent(x.id),value:{...meta,expectedRevision:x.revision,action:'replenish',amount:Number(v.amount)}})});}
  if(a==='cash-count'){if(!x)return;return openSheet({title:'Hitung kas '+x.name,label:'Simpan hitungan',text:'Hitung uang fisik. Bila berbeda dari buku ('+rupiah(x.balance)+'), dana terkunci sampai orang lain memutuskan selisihnya.',fields:money('cs-n','counted','Uang terhitung',0),
    send:(v,meta)=>({path:base('cash')+'/'+encodeURIComponent(x.id),value:{...meta,expectedRevision:x.revision,action:'count',counted:Number(v.counted)}})});}
  if(a==='cash-approve'||a==='cash-reject'){if(!x)return;return openSheet({title:a==='cash-approve'?'Setujui selisih kas':'Tolak selisih kas',label:a==='cash-approve'?'Setujui':'Tolak',
    text:x.name+(x.pendingCount?' · selisih '+signed(x.pendingCount.variance):'')+'. '+(a==='cash-approve'?'Selisih dicatat sebagai entri penyesuaian.':'Saldo buku tetap; hitung ulang bila perlu.'),send:(v,meta)=>({path:base('cash')+'/'+encodeURIComponent(x.id),value:{...meta,expectedRevision:x.revision,action:a==='cash-approve'?'approve-variance':'reject-variance'}})});}
  if(a==='cash-pay'){
    // The approved receipts are read first; a second tap meanwhile must not open a second sheet.
    if(!x||t.getAttribute('aria-busy'))return;
    const text=t.textContent;t.setAttribute('aria-busy','true');t.textContent='Memuat nota…';
    try{await payoutSheet(x);}finally{t.removeAttribute('aria-busy');t.textContent=text;}
  }
});
tab=TABS.some(([k])=>'#'+k===location.hash)?location.hash.slice(1):'nota';
addEventListener('hashchange',async()=>{const next=location.hash.slice(1);if(!TABS.some(([k])=>k===next)||next===tab||!org)return;tab=next;render();await refresh();});
void resumeMsaSession(async()=>{org=msaActiveOrganization()?.id??'';await load();},{onDenied:()=>denied()});

import {msaActiveOrganization,msaFetch,resumeMsaSession,serviceHref,uiEsc,uiIcon,zoneName} from './msa-session.js';

// Field susunan acara (2F-4): hanya versi TERBIT terbaru dari GET …/rundown/field. Waktu, total dan PIC dipakai persis seperti dari server.
// Penanda "sekarang/berikutnya" hanya membaca jam perangkat; tidak mengubah data dan tidak membuat permintaan. Saat halaman dibuka lagi, versi terbit terbaru diperiksa ke server.
// Berbagi (gambar, PDF, teks) terjadi di perangkat pengguna; tidak ada tautan tamu. Menyembunyikan tombol bukan kontrol akses: server menolak dengan 403.
const root=document.getElementById('field-root'),API='/api/stage9a/';
const esc=uiEsc,icon=uiIcon,$=id=>document.getElementById(id),params=new URLSearchParams(location.search);
let org='',eventId='',d=null,phase='loading',seq=0,timer=0,confirmed=false,shown='',updated='';
const base=()=>API+'organizations/'+encodeURIComponent(org)+'/events/'+encodeURIComponent(eventId)+'/rundown/field';
const dots=t=>t?String(t).replace(':','.'):'—';
const when=iso=>iso?new Date(iso).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' WIB':'—';
const dateText=s=>s?new Date(s+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}):'';
const range=i=>i.start?dots(i.start)+(i.end?'–'+dots(i.end):''):'—';
const mins=i=>i.minutes==null?'':i.minutes+' menit';
const chip=(text,ic,cls='')=>'<span class="rdn-chip'+(cls?' rdn-chip--'+cls:'')+'">'+icon(ic)+esc(text)+'</span>';
const stateHtml=(title,text,{alert=false,retry=false,back=false}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+icon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+esc(title)+'</h2><p class="ui-state__text">'+esc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="retry">Coba lagi</button>':'')+(back?'<a class="ui-btn ui-btn--secondary" href="/msa-events.html">Kembali ke pelayanan</a>':'')+'</div>';
const backHead=sub=>'<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="'+esc(serviceHref(org,eventId))+'" aria-label="Kembali ke pelayanan">'+icon('arrow-left')+'</a><div class="ptn-title"><h1 id="fld-h1" tabindex="-1">Field</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div></header>';

// ---------- Memuat ----------
// "quiet" is a return to the open page: it stays as it is unless the answer changed or the access is refused. The date, the start and the PIC come from the service itself, so they can change without a new version.
async function load(quiet=false){
  const mine=++seq,before=quiet?JSON.stringify(d):'';if(!quiet){phase='loading';root.setAttribute('aria-busy','true');}
  if(!org||!eventId){phase='missing';return render();}
  try{
    const response=await msaFetch(base(),{signal:AbortSignal.timeout(15000)});
    let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
    if(mine!==seq||quiet&&(![200,401,403,404].includes(response.status)||JSON.stringify(data)===before))return;
    if([401,403].includes(response.status))phase='denied';
    else if(response.status===503&&data?.error==='Susunan acara uji tidak aktif.')phase='inactive';
    else if(response.status===404)phase='none';
    else if(response.ok&&data?.version&&data.header&&Array.isArray(data.items)){updated=!quiet?'':data.version===d?.version?'Data pelayanan diperbarui. Periksa lagi tanggal, waktu dan PIC.':'Susunan acara diperbarui ke versi '+data.version+'.';d=data;phase='ready';/* The check for names belongs to what was read. */if(quiet)confirmed=false;}
    else phase='error';
  }catch{if(mine!==seq||quiet)return;phase='error';}
  render();
  // The notice stands at the top; someone further down the list sees it here.
  if(quiet&&phase==='ready')toast(updated);
}
function toast(text){document.querySelector('.ptn-toast')?.remove();const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);}

// ---------- E2: sekarang / berikutnya (jam perangkat) ----------
// The times of the rundown are local to the service, so the clock is too.
const zone=()=>d.header.timezone??'Asia/Jakarta';
function deviceNow(){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone(),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
const minute=t=>{const [h,m]=String(t).split(':');return Number(h)*60+Number(m);};
// The start comes from the service itself, the times of the items and the end from the published version. Without an end (an item has no duration) the first item after the preparation still starts at the start of that time.
const moved=()=>{const h=d.header;return h.end&&h.total!=null?(minute(h.end)-h.total-minute(h.start))%1440!==0:d.items.some(i=>i.start)&&!d.items.some(i=>i.start===h.start);};
const movedText=()=>'Jam mulai pelayanan sekarang '+dots(d.header.start)+', tetapi jam butir dan jam selesai di versi ini masih memakai jam lama. Minta PIC menerbitkan ulang susunan acara.';
function marks(){
  // The server sends only the time of day. A jump back of more than 12 hours is midnight; a smaller one is preparation that runs late.
  let last=minute(d.header.start);const near=t=>{let m=minute(t);while(m<last-720)m+=1440;while(m>last+720)m-=1440;return last=m;};
  const n=deviceNow(),days=(Date.parse(n.date)-Date.parse(d.header.startDate))/86400000,at=days*1440+minute(n.time);
  const timed=d.items.filter(i=>i.start).map(i=>({id:i.id,start:near(i.start),end:i.end?near(i.end):null}));
  const out={now:null,next:null,time:n.time,sameDay:days===0||timed.length>0&&timed[0].start<=at&&at<last};
  if(!out.sameDay)return out;
  out.now=timed.find((i,k)=>i.start<=at&&at<(i.end??timed[k+1]?.start??Infinity))?.id??null;
  out.next=timed.find(i=>i.start>at)?.id??null;
  return out;
}
function nowHtml(m){
  const row=(label,ic,item)=>'<p class="fld-now__row">'+chip(label,ic,'ok')+'<span>'+(item?'<button type="button" class="ui-btn ui-btn--text fld-jump" data-jump="'+esc(item.id)+'">'+esc(item.agenda)+'</button> <span class="fld-range">'+range(item)+'</span>':'tidak ada')+'</span></p>';
  const by=id=>d.items.find(i=>i.id===id);
  return '<div class="rdn-notice" role="status"><span>'+icon('history')+'</span><span><strong>Menurut jam perangkat (<span id="fld-clock" aria-live="off">'+dots(m.time)+'</span> '+esc(zoneName(zone()))+')</strong>'
    +(moved()?'<br>Penanda sekarang dan berikutnya tidak ditampilkan karena jam mulai pelayanan berubah.':m.sameDay?row('Sekarang','history',by(m.now))+row('Berikutnya','chevron-right',by(m.next)):'<br>Tanggal pelayanan bukan hari ini, jadi penanda sekarang dan berikutnya tidak ditampilkan.')+'</span></div>';
}

// ---------- E1: Field ----------
function metaHtml(h){
  // [label, value, wide, alwaysShown]
  const rows=[['Tanggal',dateText(h.startDate),1],['Tema',h.theme,1],['Ayat',h.verse,1],['Mulai',dots(h.start),0,1],['Total',h.total==null?'—':h.total+' menit',0,1],['Selesai',dots(h.end),0,1],['Berangkat',h.departure?dots(h.departure):''],['PIC acara',h.picLabel],['Dokumentasi',h.documentation],['Pengatur waktu',h.timekeeper]];
  return '<dl class="fld-meta">'+rows.filter(r=>r[1]||r[3]).map(([l,v,w])=>'<div'+(w?' class="fld-wide"':'')+'><dt>'+l+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
}
function listHtml(m){
  if(moved())m={now:null,next:null};
  if(!d.items.length)return '<p class="ptn-text">Versi terbit ini tidak punya butir.</p>';
  return '<ol class="fld-list">'+d.items.map(i=>{
    const cls=i.id===m.now?' is-now':i.id===m.next?' is-next':'',mark=i.id===m.now?chip('Sekarang','history','ok'):i.id===m.next?chip('Berikutnya','chevron-right','ok'):'';
    return '<li class="fld-item'+cls+'" tabindex="-1" data-id="'+esc(i.id)+'"><div class="fld-time"><span class="ui-sr-only">Waktu </span>'+range(i)+(i.minutes==null?'':'<br><small>'+mins(i)+'</small>')+(mark?'<div class="fld-mark">'+mark+'</div>':'')+'</div>'
      +'<div><h3 class="fld-agenda">'+esc(i.agenda)+'</h3>'+(i.brief?'<p class="fld-text">'+esc(i.brief)+'</p>':'')+'</div>'
      +'<div><span class="fld-label">PIC</span><p class="fld-text">'+esc(i.pics?.length?i.pics.join(', '):'—')+'</p></div>'
      +'<div'+(i.cue?'':' class="fld-blank"')+'><span class="fld-label">Isyarat lapangan</span><p class="fld-text">'+esc(i.cue||'—')+'</p></div></li>';
  }).join('')+'</ol>';
}
function sheetHtml(m){
  return '<section id="fld-sheet" class="fld-sheet" aria-label="Field versi '+d.version+'"><h2 class="fld-title">'+esc(d.header.eventName)+'</h2><p class="fld-text">Versi '+d.version+' · diterbitkan '+esc(when(d.publishedAt))+'</p>'+(moved()?'<div id="fld-moved" class="rdn-notice rdn-notice--warn"><span>'+icon('circle-alert')+'</span><span>'+esc(movedText())+'</span></div>':'')+metaHtml(d.header)+'<div id="fld-list">'+listHtml(m)+'</div></section>';
}

// ---------- Unduh workbook (2H-b-2): versi terbit terbaru, tanpa kontak mitra ----------
let wbBusy=false,wbError='';
const wbHtml=()=>'<div id="fld-wb" class="fld-wb"><button type="button" class="ui-btn ui-btn--secondary" data-act="workbook"'+(wbBusy?' disabled':'')+'>'+icon('chevron-down')+(wbBusy?'Menyiapkan workbook…':'Unduh workbook (XLSX)')+'</button><p class="ptn-text">Kontak mitra tidak ikut diekspor.</p><div role="alert">'+(wbError?esc(wbError):'')+'</div></div>';
const refreshWb=()=>{const old=$('fld-wb');if(old)old.outerHTML=wbHtml();};
async function downloadWorkbook(){
  if(wbBusy)return;
  wbBusy=true;wbError='';refreshWb();
  try{
    const response=await msaFetch(base().replace(/\/field$/,'/workbook?source=published'),{signal:AbortSignal.timeout(30000)});
    if(!response.ok){
      const data=await response.json().catch(()=>null);
      wbError=response.status===403||response.status===401?'Akun Anda tidak punya izin untuk mengunduh workbook.':data?.error||'Workbook gagal diunduh. Silakan coba lagi.';
    }else{
      const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');
      a.href=url;a.download='perencanaan-'+eventId+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }
  }catch{wbError='Server tidak menjawab. Silakan coba lagi.';}
  wbBusy=false;refreshWb();$('fld-wb')?.querySelector('button')?.focus();
}

// ---------- E3: bagikan ----------
const canShareFiles=()=>{try{return typeof navigator.canShare==='function'&&typeof navigator.share==='function'&&navigator.canShare({files:[new File(['x'],'field.png',{type:'image/png'})]});}catch{return false;}};
function shareHtml(){
  const b=(act,label,ic)=>'<button type="button" class="ui-btn ui-btn--secondary" data-share="'+act+'" disabled>'+icon(ic)+label+'</button>';
  return '<section id="bagikan" class="ui-card fld-share" aria-labelledby="fld-sh"><h2 id="fld-sh" class="ui-h-title">Bagikan ke grup</h2><p class="ptn-text">Hanya versi terbit '+d.version+' yang dibagikan. Anda memilih grupnya sendiri lewat menu bagikan di perangkat; tidak ada tautan untuk tamu.</p>'
    +'<label class="ui-check-label"><input type="checkbox" id="fld-confirm"'+(confirmed?' checked':'')+'>Saya sudah memeriksa tidak ada nama lengkap atau data pribadi anak</label>'
    +'<div class="rdn-actions">'+b('image','Bagikan gambar','arrow-right')+b('download','Unduh gambar','chevron-down')+b('pdf','Unduh PDF','file-pen')+b('copy','Salin teks','clipboard-check')+'</div>'
    +'<p class="ui-field__hint" id="fld-share-hint">'+(canShareFiles()?'':'Perangkat atau peramban ini tidak dapat membagikan gambar langsung. Gunakan “Unduh gambar”, lalu kirim dari galeri.')+'</p>'
    +'<p class="ptn-text" id="fld-msg" role="status"></p><textarea id="fld-fallback" class="ui-textarea" rows="8" readonly hidden aria-label="Teks untuk disalin manual"></textarea></section>';
}
function syncShare(){
  confirmed=!!$('fld-confirm')?.checked;
  root.querySelectorAll('[data-share]').forEach(b=>{b.disabled=!confirmed||b.dataset.share==='image'&&!canShareFiles();});
}
const say=text=>{const m=$('fld-msg');if(m)m.textContent=text;};

function plainText(){
  const h=d.header,top=[h.eventName,[dateText(h.startDate),h.theme].filter(Boolean).join(' · '),h.verse?'Ayat: '+h.verse:'',['Mulai '+dots(h.start),h.total==null?'':'Total '+h.total+' menit','Selesai '+dots(h.end)].join(' · '),h.departure?'Berangkat: '+dots(h.departure):'',h.picLabel?'PIC acara: '+h.picLabel:'',h.documentation?'Dokumentasi: '+h.documentation:'',h.timekeeper?'Pengatur waktu: '+h.timekeeper:''].filter(Boolean);
  const items=d.items.map(i=>[range(i)+(i.minutes==null?'':' ('+mins(i)+')')+' '+i.agenda,i.pics?.length?'PIC: '+i.pics.join(', '):'',i.brief?'Brief: '+i.brief:'',i.cue?'Isyarat: '+i.cue:''].filter(Boolean).join('\n'));
  return [top.join('\n'),...(moved()?['Perhatian: '+movedText()]:[]),...items,'Versi '+d.version+' · diterbitkan '+when(d.publishedAt)].join('\n\n');
}

// Gambar A4 landscape (1754 px lebar, tinggi mengikuti isi). paint(draw=false) hanya mengukur tinggi.
function wrap(c,text,w){
  const out=[];
  for(const para of String(text||'').split('\n')){
    let cur='';
    for(let word of para.split(/\s+/).filter(Boolean)){
      while(c.measureText(word).width>w){let n=word.length;while(n>1&&c.measureText(word.slice(0,n)).width>w)n--;if(cur){out.push(cur);cur='';}out.push(word.slice(0,n));word=word.slice(n);}
      const t=cur?cur+' '+word:word;
      if(c.measureText(t).width<=w)cur=t;else{out.push(cur);cur=word;}
    }
    out.push(cur);
  }
  return out;
}
function paint(c,draw){
  const W=1754,P=48,LH=32,SANS='system-ui,"Segoe UI",Roboto,Arial,sans-serif',h=d.header,inner=W-2*P;
  const cols=[['Waktu',220],['Agenda',330],['Brief sesi',520],['PIC',300],['Isyarat lapangan',288]];
  let y=P;c.textBaseline='alphabetic';
  const text=(s,font,color,x,w,lh=LH)=>{c.font=font;const ls=wrap(c,s,w);if(draw){c.fillStyle=color;ls.forEach((l,k)=>c.fillText(l,x,y+lh*(k+1)-9));}return ls.length*lh;};
  y+=text(h.eventName,'700 44px '+SANS,'#111',P,inner,54);
  y+=text([dateText(h.startDate),h.theme].filter(Boolean).join(' · '),'28px '+SANS,'#333',P,inner);
  const facts=[['Ayat',h.verse],['Mulai',dots(h.start)],['Total',h.total==null?'—':h.total+' menit'],['Selesai',dots(h.end)],['Berangkat',h.departure?dots(h.departure):''],['PIC acara',h.picLabel],['Dokumentasi',h.documentation],['Pengatur waktu',h.timekeeper]].filter(([,v])=>v);
  y+=text(facts.map(([l,v])=>l+': '+v).join('   ·   '),'26px '+SANS,'#111',P,inner);
  if(moved())y+=text('Perhatian: '+movedText(),'700 26px '+SANS,'#111',P,inner);
  y+=16;
  let x=P;const heads=cols.map(([l,w])=>{const o=x;x+=w;return [l,o,w];});
  if(draw){c.fillStyle='#e3e8f2';c.fillRect(P,y,inner,LH+16);}
  y+=8;heads.forEach(([l,cx,w])=>text(l,'700 24px '+SANS,'#111',cx+10,w-20));
  y+=LH+8;
  for(const i of d.items){
    const cells=[range(i)+(i.minutes==null?'':'\n'+mins(i)),i.agenda,i.brief||'—',i.pics?.length?i.pics.join(', '):'—',i.cue||'—'];
    c.font='24px '+SANS;
    const rows=Math.max(...cells.map((s,k)=>wrap(c,s,cols[k][1]-20).length)),top=y;
    cells.forEach((s,k)=>{const save=y;y=top+8;text(s,(k===1?'700 ':'')+'24px '+SANS,'#111',heads[k][1]+10,cols[k][1]-20,LH);y=save;});
    y=top+rows*LH+20;
    if(draw){c.fillStyle='#9aa3b5';c.fillRect(P,y-1,inner,2);}
  }
  y+=14;
  y+=text('Versi '+d.version+' · diterbitkan '+when(d.publishedAt),'22px '+SANS,'#444',P,inner,28);
  return Math.max(1240,y+P);
}
async function imageBlob(){
  const probe=document.createElement('canvas').getContext('2d'),H=paint(probe,false),cv=document.createElement('canvas');
  cv.width=1754;cv.height=H;const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,cv.width,H);paint(c,true);
  return new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(new Error('png')),'image/png'));
}
const fileName=()=>'field-'+(String(d.header.eventName).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'pelayanan')+'-v'+d.version+'.png';

async function share(act){
  try{
    if(act==='pdf'){say('Pilih “Simpan sebagai PDF” di jendela cetak. Hanya Field yang dicetak.');return void window.print();}
    if(act==='copy'){
      const text=plainText();
      try{await navigator.clipboard.writeText(text);say('Teks disalin. Tempel di grup WhatsApp.');$('fld-fallback').hidden=true;}
      catch{const t=$('fld-fallback');t.value=text;t.hidden=false;t.focus();t.select();say('Penyalinan otomatis tidak diizinkan. Teks sudah dipilih di bawah; salin secara manual.');}
      return;
    }
    say('Menyiapkan gambar…');
    const blob=await imageBlob(),name=fileName();
    if(act==='download'){
      const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
      return say('Gambar diunduh.');
    }
    const file=new File([blob],name,{type:'image/png'});
    if(!navigator.canShare?.({files:[file]}))return say('Perangkat ini tidak dapat membagikan gambar. Gunakan “Unduh gambar”.');
    await navigator.share({files:[file],title:d.header.eventName});say('Gambar dibagikan.');
  }catch(e){say(e?.name==='AbortError'?'Berbagi dibatalkan. Tidak ada yang dikirim.':'Gagal menyiapkan atau membagikan. Coba “Unduh gambar” atau “Salin teks”.');}
}

// ---------- Tampilan ----------
function render(){
  clearInterval(timer);root.removeAttribute('aria-busy');
  if(phase==='loading')root.innerHTML='<p>Memuat Field…</p>';
  else if(phase==='missing')root.innerHTML=backHead()+stateHtml('Pelayanan belum dipilih','Buka halaman ini dari detail pelayanan, lewat tombol Field.',{alert:true,back:true});
  else if(phase==='denied')root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+icon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini tidak dapat Anda buka</h1><p class="ui-state__text">Akun Anda belum punya izin membaca susunan acara pelayanan ini. Tidak ada data yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/msa-events.html">Kembali ke pelayanan</a></div>';
  else if(phase==='inactive')root.innerHTML=backHead()+stateHtml('Susunan acara belum aktif','Fitur ini belum tersedia di pilot lokal.',{back:true});
  else if(phase==='none')root.innerHTML=backHead()+stateHtml('Belum ada versi terbit','Field hanya menampilkan versi yang sudah diterbitkan. Minta pengguna berwenang menerbitkan susunan acara lebih dulu.',{back:true});
  else if(phase==='error')root.innerHTML=backHead()+stateHtml('Field gagal dimuat','Server tidak menjawab. Tidak ada yang berubah.',{alert:true,retry:true,back:true});
  else{
    const m=marks();shown=markKey(m);
    root.innerHTML=backHead(d.header.eventName)+(updated?'<div id="fld-updated" class="rdn-notice"><span>'+icon('info')+'</span><span>'+esc(updated)+'</span></div>':'')+'<div id="fld-now" class="fld-now">'+nowHtml(m)+'</div><button type="button" class="ui-btn ui-btn--gray" data-act="to-share">Bagikan ke grup</button>'+sheetHtml(m)+wbHtml()+shareHtml();
    syncShare();timer=setInterval(tick,30000);
    // Only on the first open: a later refresh must not move the reader.
    if(location.hash==='#bagikan'&&!jumped){jumped=true;jump($('fld-sh'));}
  }
}
let jumped=false;
const jump=el=>{if(!el)return;el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'center'});};
const markKey=m=>JSON.stringify([m.sameDay,m.now,m.next]);
// Only a changed marker draws the list again: a redraw takes the keyboard focus and a text selection, and is read out loud.
function tick(){
  if(phase!=='ready'||!$('fld-now'))return;
  const m=marks(),key=markKey(m);$('fld-clock').textContent=dots(m.time);
  if(key===shown)return;
  shown=key;$('fld-now').innerHTML=nowHtml(m);$('fld-list').innerHTML=listHtml(m);
}

root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.act==='retry')return void load();
  if(b.dataset.act==='workbook')return void downloadWorkbook();
  if(b.dataset.act==='to-share')return jump($('fld-sh'));
  if(b.dataset.jump)return jump([...root.querySelectorAll('.fld-item')].find(x=>x.dataset.id===b.dataset.jump));
  if(b.dataset.share&&!b.disabled)void share(b.dataset.share);
});
root.addEventListener('change',e=>{if(e.target.id==='fld-confirm')syncShare();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;tick();if(phase==='ready')void load(true);});

// Opens as a sub-page of the events module (msa-session.js subPages); the server decides rundown:read access (403 = denied state).
const start=()=>{org=params.get('org')||msaActiveOrganization()?.id||'';eventId=params.get('event')||'';return load();};
void resumeMsaSession(start);

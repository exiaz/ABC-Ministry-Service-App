import {msaActiveOrganization,msaConflictText,msaFetch,msaUnsureText,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

// Jenis mitra (khusus Superadmin). Menyembunyikan halaman bagi non-Superadmin bukan kontrol akses; server tetap menolak dengan 403.
// Jenis tidak punya DELETE: hanya diarsipkan, sehingga mitra lama tetap merujuk jenisnya.
const root=document.getElementById('kinds-root'),API='/api/stage9a/partner-kinds';
let org='',kinds=[],seq=0;
const sorted=()=>[...kinds].sort((a,b)=>a.order-b.order);
const meta=(revision,{requestId=crypto.randomUUID(),reason})=>({requestId,expectedRevision:revision,reason,confirmed:true});
const kindUrl=id=>API+'/'+encodeURIComponent(id)+'?organizationId='+encodeURIComponent(org);

async function api(path,options={}){
  const response=await msaFetch(path,{...options,signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await response.json();}catch{/* Badan bukan JSON. */}
  return {response,data};
}
const send=(k,fields,v)=>api(kindUrl(k.id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...meta(k.revision??0,v),...fields})});
function failText(response,data){
  if(response.status===403)return 'Akun Anda tidak punya izin untuk tindakan ini.';
  if(response.status===409)return msaConflictText(data?.error);
  return data?.error??'Perubahan belum tersimpan. Periksa isian lalu coba lagi.';
}
const badge=active=>'<span class="ui-badge ui-badge--'+(active?'published':'cancelled')+'">'+uiIcon(active?'circle-check':'ban')+(active?'Aktif':'Diarsipkan')+'</span>';
const stateHtml=(title,text,{alert=false,retry}={})=>'<div class="ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><h2 class="ui-state__title">'+uiEsc(title)+'</h2><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" class="ui-btn ui-btn--secondary" data-act="'+retry+'">Coba lagi</button>':'')+'</div>';
const head='<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><div class="ptn-title"><h1 id="ptn-h1" tabindex="-1">Jenis mitra</h1><p>Dikelola Superadmin</p></div></header>';
function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<div class="ui-state ptn-denied" role="alert"><span class="ui-state__icon">'+uiIcon('eye-off')+'</span><h1 class="ui-state__title">Halaman ini khusus Superadmin</h1><p class="ui-state__text">Akun Anda tidak bisa membuka halaman ini. Tidak ada data jenis mitra yang ditampilkan.</p><a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a></div>';
}
function toast(text){
  document.querySelector('.ptn-toast')?.remove();
  const t=document.createElement('div');t.className='ptn-toast';t.setAttribute('role','status');t.textContent=text;document.body.append(t);setTimeout(()=>t.remove(),5000);
}
const field=(label,id,control,hint)=>'<div class="ui-field"><label class="ui-field__label" for="'+id+'">'+label+'</label>'+control+(hint?'<p class="ui-field__hint" id="'+id+'-hint">'+hint+'</p>':'')+'</div>';
function openSheet({title,text='',fields='',label,run,done}){
  // One request ID while the sheet is open, so sending again after a lost answer cannot record twice.
  const opener=document.activeElement,requestId=crypto.randomUUID();let unsure=false;
  const d=document.createElement('dialog');d.className='ptn-dialog';d.setAttribute('aria-labelledby','ptn-dt');
  d.innerHTML='<form class="ptn-form"><h2 id="ptn-dt" tabindex="-1">'+uiEsc(title)+'</h2>'+(text?'<p class="ptn-text">'+uiEsc(text)+'</p>':'')+fields
    +field('Alasan perubahan','ptn-reason','<textarea id="ptn-reason" name="reason" class="ui-textarea" required minlength="5" maxlength="300" rows="3" aria-describedby="ptn-reason-hint"></textarea>','Minimal 5 huruf. Alasan dicatat di jejak perubahan.')
    +'<p class="ui-field__error ptn-err" role="alert" hidden></p><div class="ui-sheet__actions"><button type="button" class="ui-btn ui-btn--gray" data-close>Batal</button><button type="submit" class="ui-btn ui-btn--primary">'+uiEsc(label)+'</button></div></form>';
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});
  d.addEventListener('close',()=>{d.remove();(opener?.isConnected?opener:document.getElementById('ptn-h1'))?.focus();if(unsure)void load();});
  d.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=e.currentTarget,err=f.querySelector('.ptn-err'),button=f.querySelector('[type=submit]');
    err.hidden=true;button.disabled=true;button.textContent='Menyimpan…';f.setAttribute('aria-busy','true');
    try{
      const values={...Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()])),requestId};
      const {response,data}=await run(values);
      if(response.ok){unsure=false;d.close();toast(done);await load();}
      else{err.textContent=failText(response,data);err.hidden=false;if(response.status===409)void load();}
    }catch{unsure=true;err.textContent=msaUnsureText(label);err.hidden=false;}
    finally{button.disabled=false;button.textContent=label;f.removeAttribute('aria-busy');refocus(button);}
  });
  document.body.append(d);d.showModal();
}

function render(){
  root.removeAttribute('aria-busy');
  const list=sorted();
  root.innerHTML=head+'<p class="ptn-text ptn-note">'+uiIcon('info')+'Jenis mitra tidak dihapus. Jenis yang sudah dipakai mitra hanya dapat diarsipkan.</p>'
    +'<div class="ptn-tools"><button type="button" class="ui-btn ui-btn--primary" data-act="add">'+uiIcon('plus')+'Tambah jenis</button></div>'
    +(list.length?'<ul class="ptn-kinds">'+list.map((k,i)=>{
      const on=k.status==='active';
      return '<li class="ptn-kind" data-kind="'+uiEsc(k.id)+'"><div class="ptn-kind__body"><strong>'+uiEsc(k.label)+'</strong>'+badge(on)+'</div><div class="ptn-actions">'
        +'<button type="button" class="ui-btn ui-btn--icon ptn-up" data-act="up" data-kind="'+uiEsc(k.id)+'" aria-label="Naikkan urutan '+uiEsc(k.label)+'"'+(i===0?' disabled':'')+'>'+uiIcon('chevron-down')+'</button>'
        +'<button type="button" class="ui-btn ui-btn--icon" data-act="down" data-kind="'+uiEsc(k.id)+'" aria-label="Turunkan urutan '+uiEsc(k.label)+'"'+(i===list.length-1?' disabled':'')+'>'+uiIcon('chevron-down')+'</button>'
        +'<button type="button" class="ui-btn ui-btn--gray" data-act="rename" data-kind="'+uiEsc(k.id)+'">Ganti label</button>'
        +'<button type="button" class="ui-btn ui-btn--gray" data-act="'+(on?'archive':'reactivate')+'" data-kind="'+uiEsc(k.id)+'">'+(on?'Arsipkan':'Aktifkan kembali')+'</button></div></li>';
    }).join('')+'</ul>':stateHtml('Belum ada jenis mitra','Tambahkan jenis pertama dengan tombol Tambah jenis.'));
}
async function load(){
  const mine=++seq;
  root.setAttribute('aria-busy','true');
  if(!org){root.removeAttribute('aria-busy');root.innerHTML=head+stateHtml('Organisasi belum dipilih','Pilih organisasi di bagian atas halaman, lalu muat ulang.',{alert:true});return;}
  try{
    const {response,data}=await api(API+'?organizationId='+encodeURIComponent(org));
    if(mine!==seq)return;
    if([401,403].includes(response.status))return denied();
    if(!response.ok||!Array.isArray(data?.kinds)){root.removeAttribute('aria-busy');root.innerHTML=head+stateHtml('Jenis mitra gagal dimuat',data?.error??'Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry'});return;}
    kinds=data.kinds;render();
  }catch{if(mine===seq){root.removeAttribute('aria-busy');root.innerHTML=head+stateHtml('Jenis mitra gagal dimuat','Server tidak menjawab. Coba lagi.',{alert:true,retry:'retry'});}}
}
async function move(id,dir){
  const list=sorted(),i=list.findIndex(k=>k.id===id),a=list[i],o=list[i+dir];if(!a||!o)return;
  // Tukar nilai urutan dua jenis bersebelahan; bila sama, geser jenis ini satu langkah.
  const v={reason:'Mengubah urutan jenis mitra'};
  try{for(const [k,order] of [[a,a.order===o.order?o.order+dir:o.order],[o,a.order]]){
    const {response,data}=await send(k,{label:k.label,order,status:k.status},v);
    if(!response.ok){toast(failText(response,data));break;}
  }}catch{toast('Server tidak menjawab, jadi urutan belum pasti tersimpan.');}
  await load();
  // Keep the moved row in hand; at either end only the opposite arrow is enabled.
  const arrows=[...root.querySelectorAll('.ptn-kind')].find(n=>n.dataset.kind===id);
  (arrows?.querySelector('[data-act='+(dir<0?'up':'down')+']:not([disabled])')??arrows?.querySelector('[data-act=up]:not([disabled]),[data-act=down]:not([disabled])'))?.focus();
}
root.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  const act=t.dataset.act,k=kinds.find(x=>x.id===t.dataset.kind);
  if(act==='retry')return void load();
  if(act==='up')return void move(k.id,-1);
  if(act==='down')return void move(k.id,1);
  if(act==='add'){
    const fresh={id:crypto.randomUUID(),revision:0},order=kinds.reduce((m,x)=>Math.max(m,x.order),0)+1;
    return openSheet({title:'Tambah jenis mitra',label:'Simpan jenis',fields:field('Label jenis','ptn-k-label','<input id="ptn-k-label" name="label" class="ui-input" required maxlength="80" autocomplete="off">'),run:v=>send(fresh,{label:v.label,order,status:'active'},v),done:'Jenis mitra disimpan.'});
  }
  if(!k)return;
  if(act==='rename')return openSheet({title:'Ganti label jenis',label:'Simpan label',fields:field('Label jenis','ptn-k-label','<input id="ptn-k-label" name="label" class="ui-input" required maxlength="80" autocomplete="off" value="'+uiEsc(k.label)+'">'),run:v=>send(k,{label:v.label,order:k.order,status:k.status},v),done:'Label jenis diganti.'});
  if(act==='archive')return openSheet({title:'Arsipkan '+k.label+'?',text:'Jenis diarsipkan, bukan dihapus. Mitra yang sudah memakainya tetap memakai jenis ini; jenis tidak muncul untuk mitra baru.',label:'Arsipkan jenis',run:v=>send(k,{label:k.label,order:k.order,status:'archived'},v),done:'Jenis diarsipkan.'});
  if(act==='reactivate')return openSheet({title:'Aktifkan kembali '+k.label+'?',text:'Jenis akan tersedia lagi untuk mitra baru.',label:'Aktifkan kembali',run:v=>send(k,{label:k.label,order:k.order,status:'active'},v),done:'Jenis diaktifkan kembali.'});
});

// Non-Superadmin: keadaan ditolak tanpa permintaan data. Halaman ini belum tentu terdaftar sebagai modul, jadi Superadmin
// tetap dilayani lewat onDenied; server memeriksa izin pada setiap permintaan.
function start(profile){
  if(profile.role!=='superadmin')return denied();
  org=msaActiveOrganization()?.id??'';
  return load();
}
void resumeMsaSession(start,{onDenied:start});

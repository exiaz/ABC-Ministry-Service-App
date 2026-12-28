import {askThenClose,historyStep,lockControls,msaFetch,resumeMsaSession} from './msa-session.js';
import {msaBrand} from './msa-brand.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$('recovery-brand').innerHTML=msaBrand();
const api=document.querySelector('meta[name=recovery-api]').content,personal=!!api,states={pending:'Menunggu pemeriksaan',approved:'Disetujui · menunggu pemulihan oleh pemilik',rejected:'Ditolak',revoked:'Dibatalkan',resetting:'Pemulihan sedang berlangsung · akses ditutup',completed:'Selesai · pemilik perlu masuk dan aktivasi baru'};
const stateIcon={pending:'history',approved:'circle-check',rejected:'circle-x',revoked:'ban',resetting:'refresh-cw',completed:'circle-check'},stateTone={rejected:'cancelled',revoked:'cancelled'};
let token='',selected,pending,busy=false,requestId=crypto.randomUUID(),requestName='';
// In the portal a reviewer signs in on Beranda; the entry on this page would open empty.
const noEntry=personal||!!document.body.dataset.msaPortal;
$('reviewer-entry').hidden=noEntry;
if(!personal)$('recovery-back').href=$('recovery-home').href=document.body.dataset.msaPortal?'/#masuk':'/msa-users.html';
function feedback(text,tone){const el=$('feedback');el.textContent=text;if(tone)el.dataset.tone=tone;else delete el.dataset.tone;el.focus();}
async function request(path,body){const r=await msaFetch(api+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)}),v=await r.json();if(!r.ok){/* 403 is also the answer to one refused decision; only a refused queue ends the right to review. */if(token&&(r.status===401||r.status===403&&path.endsWith('/queue'))){token='';selected=undefined;pending=undefined;$('recovery-confirm').close();$('review-workspace').hidden=true;$('recovery-queue').replaceChildren();$('recovery-review').reset();$('review-title').textContent='';$('review-state').textContent='';$('recovery-review').hidden=true;$('reviewer-entry').hidden=noEntry;$('recovery-login').hidden=false;}throw Error(v.error??'Permintaan belum dapat diproses.');}return v;}
async function action(fn){if(busy)return;busy=true;const unlock=lockControls('button'),inDialog=$('recovery-confirm-feedback');if(inDialog)inDialog.hidden=true;try{await fn();}catch(e){/* An open dialog covers the page message. */const say=$('recovery-confirm')?.open?text=>{inDialog.textContent=text;inDialog.hidden=false;}:feedback;say(e.name==='TimeoutError'||e instanceof TypeError?'Koneksi terputus. Periksa jaringan, lalu coba lagi.':e.message,'error');}finally{busy=false;unlock();}}
$('recovery-request').onsubmit=e=>{e.preventDefault();void action(async()=>{const username=$('recovery-username').value;if(username!==requestName){requestId=crypto.randomUUID();requestName=username;}const r=await request(personal?'/api/a2-3/recovery-request':'/api/a2-4b/request',{username,requestId});$('recovery-request').hidden=true;$('request-pending').hidden=false;feedback(r.message);});};
const waiting='Memuat antrean…';
async function load(){if(!$('recovery-queue').children.length)$('feedback').textContent=waiting;$('recovery-queue').setAttribute('aria-busy','true');let r;try{r=await request('/api/a2-4b/queue');if($('feedback').textContent===waiting)$('feedback').textContent='';}catch(e){/* The session is valid: show the reload button. */if(token)$('review-workspace').hidden=false;throw e;}finally{$('recovery-queue').removeAttribute('aria-busy');}$('recovery-delegate').disabled=!r.superadmin;$('review-workspace').hidden=false;$('recovery-queue').innerHTML=r.requests.map(a=>`<article class="ui-card"><h3 class="ui-h-title">@${esc(a.username)}</h3><p><span class="review-state ui-badge ui-badge--${stateTone[a.state]||'published'}"><svg class="ui-icon" aria-hidden="true"><use href="/assets/icons/ui-sprite.svg#ui-i-${stateIcon[a.state]||'info'}"/></svg>${esc(states[a.state])}</span></p><button class="ui-btn ui-btn--tertiary ui-btn--block" data-recovery-id="${a.id}">Tinjau permintaan</button></article>`).join('')||'<div class="ui-state"><span class="ui-state__icon"><svg class="ui-icon" aria-hidden="true"><use href="/assets/icons/ui-sprite.svg#ui-i-users"/></svg></span><p class="ui-state__title">Belum ada permintaan</p><p class="ui-state__text">Belum ada permintaan dalam cakupan Anda.</p></div>';return r.requests;}
const typed=()=>!!selected&&['recovery-reason','recovery-reference','recovery-reviewer'].some(id=>$(id).value.trim());
// keep: a reload of the same request leaves the draft; the evidence is confirmed again when the request has changed.
function select(row,keep=false){
  const draft=keep?['recovery-decision','recovery-reason','recovery-method','recovery-reference','recovery-reviewer'].map(id=>[id,$(id).value]):[],confirmed=keep&&selected.revision===row.revision&&$('recovery-evidence-confirmed').checked;
  selected=row;$('recovery-review').hidden=false;$('review-title').textContent='@'+row.username;$('review-state').textContent=states[row.state];$('recovery-review').reset();
  for(const [id,value] of draft)$(id).value=value;$('recovery-evidence-confirmed').checked=confirmed;operation();
}
function operation(){const op=$('recovery-decision').value;$('recovery-evidence').hidden=op!=='approve';$('recovery-reference').required=op==='approve';$('recovery-evidence-confirmed').required=op==='approve';$('recovery-delegate-field').hidden=op!=='delegate';$('recovery-reviewer').required=op==='delegate';}
$('recovery-decision').onchange=operation;
function closeReview(){const id=selected.id;selected=undefined;$('recovery-review').hidden=true;$('recovery-queue').querySelector('[data-recovery-id="'+CSS.escape(id)+'"]')?.focus();}
const reviewStep=historyStep(()=>{
  if(busy)return true;
  if(!selected)return null;
  return typed()?askThenClose(closeReview):(closeReview(),false);
});
$('recovery-login').onsubmit=e=>{e.preventDefault();void action(async()=>{const r=await request('/api/a1/login',{username:$('review-username').value,password:$('review-password').value});token=r.token;$('review-password').value='';await load();$('recovery-login').hidden=true;$('reviewer-entry').hidden=true;$('request-screen').hidden=true;document.querySelector('h1').textContent='Tinjau pemulihan akun';feedback('Cakupan tinjauan diperiksa oleh server.');});};
const openRequest=id=>void action(async()=>{
  reviewStep();const row=(await load()).find(r=>r.id===id);if(!row)return feedback('Permintaan ini tidak ada lagi di antrean Anda.');
  // The form opens below the queue, often outside the screen of a phone.
  select(row);const title=$('review-title');title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'center'});
});
// Ask outside action() so lockControls() does not disable the dialog buttons.
$('recovery-queue').onclick=e=>{const id=e.target.closest('[data-recovery-id]')?.dataset.recoveryId;if(!id||busy)return;if(typed())askThenClose(()=>openRequest(id));else openRequest(id);};
$('recovery-refresh').onclick=()=>void action(async()=>{const rows=await load();$('feedback').textContent='';if(selected){const row=rows.find(r=>r.id===selected.id);if(row)select(row,typed());}});
$('recovery-logout').onclick=()=>void action(async()=>{try{await request('/api/a1/logout',{});}finally{location.reload();}});
$('recovery-review').onsubmit=e=>{e.preventDefault();if(busy||!selected)return;const decision=$('recovery-decision').value,value={requestId:crypto.randomUUID(),expectedRevision:selected.revision,expectedAccountRevision:selected.accountRevision,decision,reason:$('recovery-reason').value,confirmed:true};if(decision==='approve')value.evidence={method:$('recovery-method').value,reference:$('recovery-reference').value,confirmed:$('recovery-evidence-confirmed').checked};if(decision==='delegate')value.reviewerUid=$('recovery-reviewer').value;const key=JSON.stringify([selected.id,{...value,requestId:null}]);if(pending?.key!==key)pending={key,id:selected.id,value};$('recovery-confirm-copy').textContent=$('recovery-decision').selectedOptions[0].textContent+' untuk @'+selected.username+'. '+value.reason;$('recovery-confirm').showModal();$('recovery-cancel').focus();};
$('recovery-cancel').onclick=()=>{$('recovery-confirm').close();pending=undefined;};
$('recovery-confirm').addEventListener('cancel',e=>{if(busy)e.preventDefault();else pending=undefined;});
$('recovery-apply').onclick=()=>void action(async()=>{if(!pending)return;const p=pending;await request('/api/a2-4b/requests/'+p.id+'/review',p.value);pending=undefined;$('recovery-confirm').close();const rows=await load();select(rows.find(r=>r.id===p.id));feedback('Keputusan tersimpan. Kata sandi dan rahasia pemulihan tidak diberikan kepada peninjau.');});

if(!personal)void resumeMsaSession(async(_profile,marker)=>{token=marker;$('recovery-home').href='/';await action(load);if(!token)return;$('recovery-login').hidden=true;$('reviewer-entry').hidden=true;$('request-screen').hidden=true;document.querySelector('h1').textContent='Tinjau pemulihan akun';},{redirect:false});

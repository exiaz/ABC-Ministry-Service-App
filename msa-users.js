import {askThenClose,historyStep,msaAnnounce,msaFetch,resumeMsaSession,uiIcon} from './msa-session.js';
import {msaBrand} from './msa-brand.js';
import {usernameFields} from './username-login.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stateHtml=(text,{alert=false,busy=false}={})=>`<div class="ui-state${alert?' ui-state--error':''}" role="${alert?'alert':'status'}">${busy?'<span class="ui-spinner" aria-hidden="true"></span>':`<span class="ui-state__icon">${uiIcon(alert?'circle-alert':'info')}</span>`}<p class="ui-state__text">${esc(text)}</p>${alert?'<button type="button" class="ui-btn ui-btn--secondary" data-retry>Coba lagi</button>':''}</div>`;
$('msa-brand').innerHTML=msaBrand();
const legacyFields=$('msa-fields').innerHTML;
$('msa-mode').onchange=()=>{$('msa-fields').innerHTML=$('msa-mode').value==='username'?usernameFields({nameId:'msa-name',passwordId:'msa-password'}):legacyFields;};
const labels={superadmin:'Superadmin',admin:'Admin (tim)',pic:'Admin',volunteer:'Mentor / Volunteer',active:'Aktif',pending:'Menunggu',rejected:'Ditolak',suspended:'Ditangguhkan',disabled:'Nonaktif',revoked:'Dicabut'};
let token='',data={accounts:[],organizations:[]},selected='',current=null,busy=false,pending;
const feedback=text=>{$('msa-feedback').textContent=text;};
const typed=()=>Boolean($('msa-reason')?.value.trim()),draftIds=['msa-kind','msa-role','msa-user-org','msa-program','msa-event','msa-grant-state','msa-account-state','msa-reason'];
async function request(path,body){
  const response=await msaFetch(path,{method:body===undefined?'GET':'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const value=await response.json();
  if(!response.ok){if(response.status===401&&token){token='';$('msa-management').hidden=true;$('msa-session').hidden=true;$('msa-login').hidden=false;$('msa-detail').innerHTML='';$('msa-history').innerHTML='';data={accounts:[],organizations:[]};selected='';current=null;}throw Object.assign(Error(value.error??'Permintaan gagal.'),{status:response.status});}return value;
}
const orgName=id=>id===null?'Seluruh sistem':data.organizations.find(o=>o.id===id)?.name??id;
const scopeText=s=>`${orgName(s.organizationId)}${s.programId?' · Program '+s.programId:''}${s.eventId?' · Pelayanan '+s.eventId:''}`;
async function load(){
  const params=new URLSearchParams({search:$('msa-query').value,state:$('msa-state-filter').value,role:$('msa-role-filter').value});
  const active=['state','role'].filter(k=>params.get(k)).length;$('msa-filter-n').textContent=active?' · '+active+' aktif':'';
  $('msa-list').innerHTML=stateHtml('Memuat daftar pengguna…',{busy:true});
  // The list is inside the hidden part until the first answer, so the wait is shown above it.
  const first=$('msa-management').hidden;if(first)feedback('Memuat daftar pengguna…');
  try{data=await request('/api/a1/accounts?'+params);}catch(e){$('msa-list').innerHTML=stateHtml('Daftar belum dapat dimuat. Periksa koneksi atau izin, lalu coba lagi.',{alert:true});if(!typed()){$('msa-detail').replaceChildren();selected='';current=null;}if(![401,403].includes(e.status))$('msa-management').hidden=false;throw e;}$('msa-management').hidden=false;if(first)feedback('');
  $('msa-list').innerHTML=data.accounts.map(a=>`<article class="account-card ui-card"><h3>${esc(a.fullName)}</h3><p>@${esc(a.username)} · <span class="msa-user-status ui-badge" data-state="${esc(a.state)}">${esc(labels[a.state]??a.state)}</span></p><p>Identitas: ${a.identity.state==='verified'?'Terverifikasi':'Belum terverifikasi'}</p><ul>${a.roles.filter(g=>g.status==='active').map(g=>`<li>${esc(labels[g.role])} · ${esc(scopeText(g.scope))}</li>`).join('')||'<li>Belum memiliki peran aktif</li>'}</ul><button class="ui-btn ui-btn--secondary" data-user="${esc(a.uid)}">Kelola ${esc(a.username)}</button></article>`).join('')||stateHtml('Tidak ada akun yang cocok.');
  msaAnnounce(data.accounts.length?data.accounts.length+' pengguna':'Tidak ada hasil');
  // Keep typed edits across filter/search reloads.
  if(selected){
    const keep=typed();
    if(data.accounts.some(a=>a.uid===selected)){
      const saved=keep?Object.fromEntries(draftIds.map(id=>[id,$(id).value])):null;
      detail(selected);
      if(saved){const state=saved['msa-kind']==='state';$('msa-kind').value=saved['msa-kind'];$('msa-role-fields').hidden=state;$('msa-state-label').hidden=!state;$('msa-role').value=saved['msa-role'];$('msa-user-org').value=saved['msa-user-org'];updateScopes();$('msa-program').value=saved['msa-program'];updateEvents();$('msa-event').value=saved['msa-event'];$('msa-grant-state').value=saved['msa-grant-state'];$('msa-account-state').value=saved['msa-account-state'];$('msa-reason').value=saved['msa-reason'];$('msa-reason').dataset.edited='';}
    }else if(!keep)detail(selected);
  }
}
function detail(uid,focus=false){
  selected=uid;$('msa-list').querySelectorAll('[data-user]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.user===uid))); const a=data.accounts.find(a=>a.uid===uid);if(!a){selected='';current=null;$('msa-detail').innerHTML='';return;}current=a;
  $('msa-detail').innerHTML=`<article class="ui-card"><h2>Profil ${esc(a.fullName)}</h2><p>@${esc(a.username)} · <span class="msa-user-status ui-badge" data-state="${esc(a.state)}">${esc(labels[a.state]??a.state)}</span> · Revisi ${a.revision}</p><p>Identitas: ${a.identity.state==='verified'?'Terverifikasi':'Belum terverifikasi'} · Nomor HP: ${a.phoneState==='supplied'?'Diberikan, belum terverifikasi':a.phoneState==='verified'?'Terverifikasi':'Belum diberikan'}</p><p>Kelayakan: ${esc(a.eligibleRoles.map(r=>labels[r]).join(', ')||'Belum ditetapkan')}</p><p>Akses Mentor dan perangkat memerlukan otorisasi terpisah.</p>${a.state==='pending'?'<p>Pendaftaran ini menunggu tinjauan identitas.</p><p><a class="ui-btn ui-btn--primary" href="/identity-review.html">Tinjau identitas</a></p>':''}<h3>Izin saat ini</h3><ul>${a.roles.map(g=>`<li>${esc(labels[g.role])} · ${esc(scopeText(g.scope))} · ${esc(labels[g.status])} <button class="ui-btn ui-btn--secondary" data-grant="${esc(g.id)}">Pilih penugasan ini</button></li>`).join('')||'<li>Belum ada penugasan</li>'}</ul><form id="msa-change" data-guard><fieldset><legend>Kontrol izin</legend><label for="msa-kind">Jenis perubahan<select id="msa-kind"><option value="role">Penugasan peran</option><option value="state">Status akun</option></select></label><div id="msa-role-fields" class="grid"><label for="msa-role">Peran<select id="msa-role">${Object.keys(labels).slice(0,4).map(r=>`<option value="${r}"${r==='pic'?' selected':''}>${esc(labels[r])}</option>`).join('')}</select></label><label for="msa-user-org">Organisasi<select id="msa-user-org"><option value="">Pilih organisasi</option>${data.organizations.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label for="msa-program">Program<select id="msa-program"></select></label><label for="msa-event">Pelayanan<select id="msa-event"></select></label><label for="msa-grant-state">Status penugasan<select id="msa-grant-state"><option value="active">Berikan / aktifkan</option><option value="revoked">Cabut / turunkan</option></select></label></div><label for="msa-account-state" id="msa-state-label" hidden>Status akun<select id="msa-account-state">${['pending','active','rejected','suspended','disabled'].map(s=>`<option value="${s}"${s===a.state?' selected':''}>${labels[s]}</option>`).join('')}</select></label><label for="msa-reason">Alasan perubahan<textarea id="msa-reason" required minlength="5" maxlength="300"></textarea></label><button class="ui-btn ui-btn--primary">Tinjau perubahan</button></fieldset></form></article>`;
  // The card is taller than a phone screen; the view starts at the name.
  updateScopes();if(focus){$('msa-detail').focus({preventScroll:true});$('msa-detail').scrollIntoView({block:'start'});}
}
function closeDetail(){const uid=selected;selected='';current=null;$('msa-detail').replaceChildren();$('msa-list').querySelectorAll('[data-user]').forEach(b=>{b.setAttribute('aria-pressed','false');if(b.dataset.user===uid)b.focus();});}
const detailStep=historyStep(()=>{
  if(!selected)return null;
  if(busy)return true;
  return typed()?askThenClose(closeDetail):(closeDetail(),false);
});
function updateScopes(){
  const global=$('msa-role').value==='superadmin',org=data.organizations.find(o=>o.id===$('msa-user-org').value);
  $('msa-user-org').disabled=global;$('msa-program').disabled=global;$('msa-event').disabled=global;
  $('msa-program').innerHTML='<option value="">Semua program</option>'+(org?.programIds??[]).map(id=>`<option value="${esc(id)}">${esc(id)}</option>`).join('');updateEvents();
}
function updateEvents(){const org=data.organizations.find(o=>o.id===$('msa-user-org').value),program=$('msa-program').value;$('msa-event').innerHTML='<option value="">Semua pelayanan</option>'+(org?.events??[]).filter(e=>!program||e.programId===program).map(e=>`<option value="${esc(e.id)}">${esc(e.id)}</option>`).join('');}
async function action(fn){if(busy)return;busy=true;$('msa-management').setAttribute('aria-busy','true');try{await fn();}catch(e){if([401,403].includes(e.status)){data={accounts:[],organizations:[]};selected='';current=null;$('msa-list').replaceChildren();$('msa-detail').replaceChildren();$('msa-history').replaceChildren();$('msa-management').hidden=true;$('msa-confirm').close();$('msa-confirm-copy').textContent='';$('msa-confirm-feedback').textContent='';pending=undefined;}const message=e.name==='TimeoutError'||e instanceof TypeError?'Koneksi belum tersedia. Periksa jaringan lalu coba lagi.':e.status===409?e.message+' Batalkan dan muat ulang daftar sebelum meninjau kembali.':e.message;if($('msa-confirm').open){$('msa-confirm-feedback').textContent=message;$('msa-confirm-feedback').focus();}else{feedback(message);$('msa-feedback').focus();}}finally{busy=false;$('msa-management').setAttribute('aria-busy','false');}}
$('msa-login-form').onsubmit=e=>{e.preventDefault();void action(async()=>{const name=$('msa-name').value,password=$('msa-password').value;$('msa-password').value='';const legacy=$('msa-mode').value==='legacy';const result=await request(legacy?'/api/admin/login':'/api/a1/login',legacy?{email:name,password}:{username:name,password});token=result.token;const actor=await request('/api/a1/session');$('msa-actor').textContent=actor.legacy?'Sesi Admin lama · '+(labels[actor.role]??actor.role):'Sesi @'+actor.username;$('msa-login').hidden=true;$('msa-session').hidden=false;await load();feedback('Daftar pengguna diperiksa oleh server.');});};
$('msa-logout').onclick=()=>void action(async()=>{try{await request('/api/a1/logout',{});}finally{token='';location.reload();}});
// Folded on phones so the list starts on the first screen.
const wide=matchMedia('(min-width:721px)'),foldFilter=()=>{$('msa-filter-details').open=wide.matches;};
foldFilter();wide.addEventListener('change',foldFilter);
$('msa-search').onsubmit=e=>{e.preventDefault();void action(load);};
$('msa-list').onclick=e=>{if(e.target.closest('[data-retry]'))return void action(async()=>{await load();$('msa-list').querySelector('[data-user]')?.focus({preventScroll:true});});const id=e.target.closest('[data-user]')?.dataset.user;if(!id)return;const open=()=>{detail(id,true);detailStep();};if(typed())askThenClose(open);else open();};
$('msa-detail').onchange=e=>{if(e.target.id==='msa-kind'){$('msa-role-fields').hidden=e.target.value==='state';$('msa-state-label').hidden=e.target.value!=='state';}if(['msa-role','msa-user-org'].includes(e.target.id))updateScopes();if(e.target.id==='msa-program')updateEvents();};
$('msa-detail').onclick=e=>{const key=e.target.closest('[data-grant]')?.dataset.grant;if(!key||!current)return;const g=current.roles.find(g=>g.id===key);$('msa-kind').value='role';$('msa-role-fields').hidden=false;$('msa-state-label').hidden=true;$('msa-role').value=g.role;$('msa-user-org').value=g.scope.organizationId??'';updateScopes();$('msa-program').value=g.scope.programId??'';updateEvents();$('msa-event').value=g.scope.eventId??'';$('msa-grant-state').value='revoked';$('msa-reason').focus();};
$('msa-detail').onsubmit=e=>{e.preventDefault();if(busy||!current)return;const a=current,scope=$('msa-role').value==='superadmin'?{organizationId:null}:{organizationId:$('msa-user-org').value,...($('msa-program').value?{programId:$('msa-program').value}:{}),...($('msa-event').value?{eventId:$('msa-event').value}:{})};
  const value={expectedRevision:a.revision,requestId:crypto.randomUUID(),reason:$('msa-reason').value,...($('msa-kind').value==='state'?{state:$('msa-account-state').value}:{role:$('msa-role').value,scope,status:$('msa-grant-state').value})};
  pending={uid:a.uid,value};$('msa-confirm-feedback').textContent='';$('msa-confirm-copy').textContent=`${a.fullName} (@${a.username}): ${value.state?'ubah status menjadi '+labels[value.state]:labels[value.status]+' — '+labels[value.role]+' — '+scopeText(scope)}. Alasan: ${value.reason}`;$('msa-confirm').showModal();
};
// A change on its way cannot be taken back: Batal and Android Back wait for the answer.
$('msa-confirm').addEventListener('cancel',e=>{if(busy)e.preventDefault();else pending=undefined;});
$('msa-cancel').onclick=()=>{if(busy)return;$('msa-confirm').close();pending=undefined;$('msa-change')?.querySelector('button')?.focus();};
$('msa-apply').onclick=()=>void action(async()=>{if(!pending)return;const p=pending;await request('/api/a1/accounts/'+p.uid+'/change',p.value);pending=undefined;$('msa-confirm').close();if($('msa-reason'))$('msa-reason').value='';await load();feedback('Perubahan tersimpan. Sesi lama akun tersebut tidak berlaku lagi.');$('msa-feedback').focus();});
const auditTitles={'legacy-username-bound':'Username ditautkan','role-created':'Peran dibuat','role-updated':'Peran diubah','role-archived':'Peran diarsipkan','role-restored':'Peran dipakai lagi','role-change-denied':'Perubahan peran ditolak'};
const denials={'not-superadmin':'bukan Superadmin','reauth-failed':'kata sandi tidak cocok','rate-limited':'terlalu banyak percobaan','read-only':'peran bawaan tidak dapat diubah','identity-changed':'identitas akun berubah'};
// An account event holds status and roles, a role event the role itself. Only what changed is shown.
const auditFields=[['Status akun',v=>labels[v.state]??v.state],['Peran aktif',v=>v.roles?.filter(g=>g.status==='active').map(g=>labels[g.role]+' · '+scopeText(g.scope)).join(', ')||'tidak ada'],['Username',v=>v.username],['Nama peran',v=>v.label],['Keterangan',v=>v.description]];
function auditChanges(e){
  const from=e.previous??{},to=e.next??{},missing=(list,other)=>(list??[]).filter(p=>!(other??[]).includes(p)).length;
  const lines=auditFields.map(([label,read])=>[label,read(from),read(to)]).filter(([,a,b])=>(a??'')!==(b??'')).map(([label,a,b])=>`${label}: ${a?'dari '+a+' menjadi ':''}${b||'kosong'}`);
  const added=missing(to.permissions,from.permissions),removed=missing(from.permissions,to.permissions);
  if(added||removed)lines.push(`Izin: ${added} ditambah, ${removed} dicabut`);
  if(e.cause)lines.push(`Sebab: ${denials[e.cause]??'tidak diizinkan'}${e.count>1?' · '+e.count+' kali':''}`);
  return lines.map(line=>`<li>${esc(line)}</li>`).join('');
}
$('msa-audit').onclick=()=>void action(async()=>{const result=await request('/api/a1/audit');$('msa-history').innerHTML='<h3>Audit perubahan terakhir</h3>'+result.events.map(e=>{const changes=auditChanges(e);return `<article class="ui-card"><h4>${esc(auditTitles[e.event]??'Akun diubah')}</h4><p>${esc(new Date(e.at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))} WIB</p><p>Oleh: ${esc(e.actorName)}<br>${e.targetName?(e.targetUid?'Akun: ':'Peran: ')+esc(e.targetName):''}</p>${e.reason?`<p>Alasan: ${esc(e.reason)}</p>`:''}${changes?`<ul>${changes}</ul>`:''}</article>`;}).join('');});
// Runs in the background, so only a refused session is shown: a lost connection must not take the focus out of a field, and a tap is not held up.
const verify=()=>{if(token&&!busy)void request('/api/a1/session').catch(e=>{if([401,403].includes(e.status))void action(()=>{throw e;});});};
window.addEventListener('focus',verify);setInterval(verify,45000);

void resumeMsaSession(async(profile,marker)=>{token=marker;$('msa-actor').textContent='@'+profile.username;$('msa-login').hidden=true;$('msa-session').hidden=false;await action(load);});

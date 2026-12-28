import {askThenClose,lockControls,msaFetch,resumeMsaSession,uiIcon} from './msa-session.js';
import {msaBrand} from './msa-brand.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),roles={owner:'Pemilik organisasi',manager:'Pengelola program',viewer:'Pembaca'};
$('core-brand').innerHTML=msaBrand();let token='',busy=false,organizations=[],programs=[],pending,shown='';
const stateHtml=text=>`<div class="ui-state" role="status"><span class="ui-state__icon">${uiIcon('info')}</span><p class="ui-state__text">${esc(text)}</p></div>`;
function clearOrganization(){programs=[];$('core-organization').hidden=true;$('core-member-list').replaceChildren();$('core-program').replaceChildren();$('core-program-form').hidden=true;$('core-org-name').textContent='';$('core-org-note').textContent='';$('core-role').textContent='';$('core-program-info').textContent='';$('core-program-list').replaceChildren();$('core-program-access').textContent='';}
function clear(){token='';organizations=[];pending=undefined;$('core-confirm').close();$('core-program-form').reset();clearOrganization();$('core-platform-list').replaceChildren();$('core-platform').hidden=true;$('core-org').replaceChildren();$('core-workspace').hidden=true;$('core-login').hidden=false;}
async function request(path,body){const r=await msaFetch(path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)}),v=await r.json();if(!r.ok){if([401,403].includes(r.status))clear();throw Error(v.error??'Permintaan belum dapat diproses.');}return v;}
async function action(fn){if(busy)return;busy=true;$('core-workspace').setAttribute('aria-busy','true');const unlock=lockControls('button,select');$('core-confirm-feedback').hidden=true;try{await fn();}catch(e){/* An open dialog covers the page message. */const el=$($('core-confirm').open?'core-confirm-feedback':'feedback');el.hidden=false;el.textContent=e.name==='TimeoutError'||e instanceof TypeError?'Koneksi terputus. Isian tetap tersedia; periksa jaringan lalu coba lagi.':e.message;if(el.id==='feedback')el.focus();}finally{busy=false;unlock();$('core-workspace').setAttribute('aria-busy','false');}}
const base=()=>'/api/stage8/organizations/'+$('core-org').value;
function programInfo(){const p=programs.find(p=>p.id===$('core-program').value);$('core-program-info').textContent=p?p.name+' · '+(p.status==='active'?'Aktif':'Nonaktif')+(p.description?' · '+p.description:''):'Tanpa program. Pilihan ini tidak membuat data pelayanan.';}
async function openOrganization(){
  const organizationId=shown=$('core-org').value,current=organizations.find(o=>o.id===organizationId);clearOrganization();if(!current){$('feedback').textContent='';return;}
  $('feedback').textContent='Memuat organisasi dan izin…';const members=current.permissions.includes('memberships:read'),[data,r]=await Promise.all([request('/api/stage8/organizations/'+organizationId+'/programs'),members?request('/api/stage8/organizations/'+organizationId+'/memberships'):undefined]);programs=data.programs;$('core-org-name').textContent=data.organization.name;$('core-org-note').textContent=data.organization.metadata?.note??'';$('core-role').textContent=(roles[current.role]??'Izin organisasi')+(data.organization.status==='active'?' · Organisasi aktif':data.organization.status==='inactive'?' · Organisasi nonaktif':'');
  $('core-program').innerHTML='<option value="">Tanpa program</option>'+programs.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.status==='inactive'?' · Nonaktif':''}</option>`).join('');programInfo();$('core-program-form').hidden=!data.canWrite;
  $('core-program-access').textContent=data.canWrite?'Anda dapat menambahkan program.':'Akses baca saja. Anda tidak dapat menambahkan program.';
  $('core-program-list').innerHTML=programs.length?'<ul>'+programs.map(p=>`<li><span>${esc(p.name)}</span><span class="core-status ui-badge">${p.status==='active'?'Aktif':'Nonaktif'}</span></li>`).join('')+'</ul>':stateHtml('Belum ada program untuk organisasi ini.');
  if(members){$('core-member-list').innerHTML=r.memberships.map((m,i)=>`<article class="core-member ui-card"><h4>Anggota ${i+1}</h4><p>${esc(roles[m.role]??m.role)}</p><p class="core-status ui-badge" data-state="${m.status==='revoked'?'revoked':m.effective?'active':'review'}">${m.status==='revoked'?'Izin dicabut':m.effective?'Izin aktif':'Perlu peninjauan ulang'}</p></article>`).join('')||stateHtml('Belum ada anggota.');}
  else $('core-member-list').innerHTML=stateHtml('Anda tidak memiliki izin melihat daftar anggota.');
  $('core-organization').hidden=false;$('feedback').textContent='';
}
async function load(){
  // clear() empties the token when access is gone; then the login form shows and a retry would not help.
  $('core-retry').hidden=true;
  try{await loadAll();}catch(e){$('core-retry').hidden=!token;throw e;}
}
async function loadAll(){
  const selected=$('core-org').value;clearOrganization();$('core-platform').hidden=true;$('core-platform-list').replaceChildren();$('feedback').textContent='Memuat organisasi dan izin…';const r=await request('/api/stage8/organizations');organizations=r.organizations;$('core-workspace').hidden=false;$('core-empty').hidden=!!organizations.length;$('core-login').hidden=true;
  $('core-org').innerHTML=organizations.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');if(organizations.some(o=>o.id===selected))$('core-org').value=selected;
  if($('core-org').value!==selected){pending=undefined;$('core-program-form').reset();}
  $('core-platform').hidden=!r.platform;$('core-platform-list').innerHTML=r.platformOrganizations.map(o=>`<article class="ui-card"><h3>${esc(o.name)}</h3><p>${o.status==='active'?'Aktif':'Nonaktif'}</p></article>`).join('');await openOrganization();
}
$('core-login').onsubmit=e=>{e.preventDefault();void action(async()=>{const password=$('core-password').value;$('core-password').value='';const r=await request('/api/a1/login',{username:$('core-username').value,password});token=r.token;await load();$('feedback').textContent='Izin organisasi diperiksa oleh server.';});};
$('core-org').onchange=()=>{
  const next=$('core-org').value,open=()=>{$('core-org').value=next;pending=undefined;$('core-program-form').reset();void action(openOrganization);};
  if(!['core-program-name','core-program-description','core-reason'].some(id=>$(id).value.trim()))return open();
  // The typed program belongs to the organization on screen, so that one stays chosen until the user answers.
  $('core-org').value=shown;askThenClose(open);
};
$('core-program').onchange=programInfo;
$('core-refresh').onclick=()=>void action(load);$('core-retry').onclick=()=>void action(async()=>{await load();$('core-org-name').focus();});$('core-logout').onclick=()=>void action(async()=>{try{await request('/api/a1/logout',{});}finally{clear();location.reload();}});
$('core-program-form').onsubmit=e=>{e.preventDefault();if(busy)return;const value={name:$('core-program-name').value,description:$('core-program-description').value,reason:$('core-reason').value,status:'active',expectedRevision:0,confirmed:true},key=JSON.stringify([$('core-org').value,value]);if(pending?.key!==key)pending={key,organizationId:$('core-org').value,id:'program-'+crypto.randomUUID(),value:{...value,requestId:crypto.randomUUID()}};/* Names often start with the word already. */$('core-confirm-copy').textContent=(/^\s*program\b/i.test(value.name)?'':'Program ')+value.name+' untuk '+$('core-org').selectedOptions[0].textContent+'. '+value.reason;$('core-confirm').showModal();$('core-cancel').focus();};
$('core-confirm').addEventListener('cancel',e=>{if(busy)e.preventDefault();else pending=undefined;});$('core-cancel').onclick=()=>{pending=undefined;$('core-confirm').close();$('core-program-form').querySelector('button').focus();};
$('core-apply').onclick=()=>void action(async()=>{if(!pending)return;const p=pending;await request('/api/stage8/organizations/'+p.organizationId+'/programs/'+p.id,p.value);pending=undefined;$('core-confirm').close();$('core-program-form').reset();await openOrganization();$('feedback').textContent='Program tersimpan. Izin anggota dan data absensi tidak berubah.';});

void resumeMsaSession(async(_profile,marker)=>{token=marker;await action(load);});

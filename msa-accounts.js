import {resumeMsaSession} from './msa-session.js';
import {createAdminClient} from './admin-client.js';
import {createAccountPanel} from './admin-accounts.js';
const root=document.getElementById('accounts-root');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let accountPanel;
function render(state){
  root.setAttribute('aria-busy',String(['loading','checking','signing-out'].includes(state.phase)));
  if(state.phase!=='active'){
    const wait=state.phase==='signed-out';
    root.innerHTML=`<article class="ui-card" role="${['invalid','error','expired','logout-error'].includes(state.phase)?'alert':'status'}"><p>${esc(wait?'Memeriksa sesi MSA…':state.message)}</p>${state.canVerify?'<button class="ui-btn ui-btn--secondary" data-admin="verify">Periksa kembali sesi</button>':''}${wait?'':'<a class="btn" href="/">Beranda MSA / Masuk</a>'}</article>`;return;
  }
  // Hanya penyembunyian tampilan; server tetap penegak izin (seperti secure-admin.js).
  if(state.role!=='superadmin'){root.innerHTML='<article class="ui-card" role="status"><p>Izin Anda tidak mencakup pengelolaan akun Admin.</p></article>';return;}
  const key=root.contains(document.activeElement)&&document.activeElement.id?'#'+document.activeElement.id:'';
  root.innerHTML=accountPanel.view()+(state.msaA1===true?'<a class="btn" href="/msa-users.html">Pengelolaan pengguna MSA · Uji A1</a>':'');
  if(key)root.querySelector(key)?.focus();
}
const client=createAdminClient(state=>{
  if(state.phase!=='active')accountPanel?.reset();
  render(state);
  if(state.phase==='active'&&state.role==='superadmin'&&accountPanel.phase==='idle')void accountPanel.load();
});
accountPanel=createAccountPanel(client,()=>render(client.state));render(client.state);
root.addEventListener('submit',e=>{if(e.target.id==='account-form'){e.preventDefault();void accountPanel.submit(e.target);}});
root.addEventListener('click',e=>{
  if(e.target.closest('[data-admin="verify"]')){void client.verify();return;}
  const act=e.target.closest('[data-account]');
  if(act&&client.state.phase==='active'&&client.state.role==='superadmin')void accountPanel.click(act);
});
root.addEventListener('input',e=>{if(e.target.closest('#account-form'))accountPanel.input(e.target);});
for(const ev of ['focus','online','offline'])window.addEventListener(ev,()=>void client.verify());
setInterval(()=>{if(!document.hidden&&client.state.phase==='active')void client.verify();},45000);
void resumeMsaSession(()=>client.resumePortal());

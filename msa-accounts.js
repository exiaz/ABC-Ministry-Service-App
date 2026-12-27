import {isMsaPortal,msaConfirm,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';
import {createAdminClient} from './admin-client.js';
import {createAccountPanel} from './admin-accounts.js';
const root=document.getElementById('accounts-root');
let accountPanel;
const stateHtml=(text,{alert=false,actions=''}={})=>`<div class="ui-state${alert?' ui-state--error':''}" role="${alert?'alert':'status'}"><span class="ui-state__icon">${uiIcon(alert?'circle-alert':'info')}</span><p class="ui-state__text">${uiEsc(text)}</p>${actions}</div>`;
function render(state){
  root.setAttribute('aria-busy',String(['loading','checking','signing-out'].includes(state.phase)));
  if(state.phase!=='active'){
    const wait=state.phase==='signed-out',alert=['invalid','error','expired','logout-error'].includes(state.phase);
    const actions=(state.canVerify?'<button type="button" class="ui-btn ui-btn--secondary" data-admin="verify">Periksa kembali sesi</button>':'')+(wait?'':'<a class="ui-btn ui-btn--secondary" href="/">Beranda MSA / Masuk</a>');
    root.innerHTML=stateHtml(wait?'Memeriksa sesi MSA…':state.message,{alert,actions});return;
  }
  // Hanya penyembunyian tampilan; server tetap penegak izin (seperti secure-admin.js).
  if(state.role!=='superadmin'){root.innerHTML=stateHtml('Izin Anda tidak mencakup pengelolaan akun Admin.');return;}
  const key=root.contains(document.activeElement)&&document.activeElement.id?'#'+document.activeElement.id:'';
  root.innerHTML=accountPanel.view()+(state.msaA1===true?'<a class="btn" href="/msa-users.html">Pengelolaan pengguna MSA</a>':'');
  if(key)root.querySelector(key)?.focus();
}
const client=createAdminClient(state=>{
  if(state.phase!=='active')accountPanel?.reset(['error','checking'].includes(state.phase));
  render(state);
  if(state.phase==='active'&&state.role==='superadmin'&&accountPanel.phase==='idle')void accountPanel.load();
});
accountPanel=createAccountPanel(client,()=>render(client.state),msaConfirm);render(client.state);
// Loading redraws or disables the pressed button; put the keyboard on the result instead of the page start.
const keepFocus=()=>{if(document.activeElement===document.body)(document.querySelector('#account-feedback:not(:empty)')??root.querySelector('[data-account=reload]:enabled'))?.focus({preventScroll:true});};
root.addEventListener('submit',e=>{if(e.target.id==='account-form'){e.preventDefault();void accountPanel.submit(e.target).then(keepFocus);}});
root.addEventListener('click',e=>{
  if(e.target.closest('[data-admin="verify"]')){void client.verify().then(()=>root.focus({preventScroll:true}));return;}
  const act=e.target.closest('[data-account]');
  if(act&&client.state.phase==='active'&&client.state.role==='superadmin')void Promise.resolve(accountPanel.click(act)).then(keepFocus);
});
root.addEventListener('input',e=>{if(e.target.closest('#account-form'))accountPanel.input(e.target);});
for(const ev of ['focus','online','offline'])window.addEventListener(ev,()=>void client.verify());
setInterval(()=>{if(!document.hidden&&client.state.phase==='active')void client.verify();},45000);
// The admin session read runs alongside the portal session check instead of after it.
const adminSession=isMsaPortal()?client.prefetchPortal():undefined;
void resumeMsaSession(()=>client.resumePortal(adminSession));

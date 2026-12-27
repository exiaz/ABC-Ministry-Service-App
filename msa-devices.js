import {isMsaPortal,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';
import {createAdminClient} from './admin-client.js';
import {createAdminDevices} from './admin-devices.js';
import {createBackupPanel} from './admin-backup.js';
import {createAdminCalendar} from './admin-calendar.js';
const $=id=>document.getElementById(id),root=$('devices-root'),dialog=$('admin-device-dialog'),note=$('devices-status');
// Fixed on the screen: the panels are long, and the place where something happened is often out of view.
let noteTimer;
const say=text=>{clearTimeout(noteTimer);note.textContent=text;noteTimer=setTimeout(()=>{note.textContent='';},8000);};
let devicePanel,backupPanel,calendarPanel,trigger='',editedService='',acted='';
// Schedule and backup start folded on phones; the choice survives a redraw, and a failed panel is never hidden.
const openFolds=new Set(matchMedia('(min-width:900px)').matches?['schedule','backup']:[]);
const fold=(id,title,panel)=>`<details class="dev-fold" data-fold="${id}"${openFolds.has(id)||panel.phase==='error'?' open':''}><summary id="fold-${id}"><h2>${title}</h2></summary>${panel.view()}</details>`;
// Fokus kembali ke kontrol yang sama setelah panel menggambar ulang.
const focusKey=el=>el.id?'#'+el.id:el.type==='submit'&&el.form?.id?`#${el.form.id} [type=submit]`
  :[...el.attributes].filter(a=>a.name==='value'||a.name.startsWith('data-')).map(a=>`[${a.name}="${CSS.escape(a.value)}"]`).join('');
let held='';
const stateHtml=(text,{alert=false,actions=''}={})=>`<div class="ui-state${alert?' ui-state--error':''}" role="${alert?'alert':'status'}"><span class="ui-state__icon">${uiIcon(alert?'circle-alert':'info')}</span><p class="ui-state__text">${uiEsc(text)}</p>${actions}</div>`;
function render(state){
  root.setAttribute('aria-busy',String(['loading','checking','signing-out'].includes(state.phase)));
  if(state.phase!=='active'){
    const wait=state.phase==='signed-out',alert=['invalid','error','expired','logout-error'].includes(state.phase);
    const actions=(state.canVerify?'<button type="button" class="ui-btn ui-btn--secondary" data-admin="verify">Periksa kembali sesi</button>':'')+(wait?'':'<a class="ui-btn ui-btn--secondary" href="/">Beranda MSA / Masuk</a>');
    root.innerHTML=stateHtml(wait?'Memeriksa sesi MSA…':state.message,{alert,actions});return;
  }
  const failed=()=>[...root.querySelectorAll('section[data-state=error]')],before=failed().map(s=>s.id);
  const codes='#pairing-code-once,[data-activation-code]',hadCode=!!root.querySelector(codes);
  const focused=document.activeElement,key=focused!==root&&root.contains(focused)?focusKey(focused):focused===document.body?held:'',reason=$('backup-reason')?.value;
  // Jadwal pelayanan di antara perangkat dan cadangan: jadwal menentukan cakupan kode aktivasi.
  root.innerHTML=devicePanel.view()+fold('schedule','Jadwal pelayanan',calendarPanel)+fold('backup','Backup Mentor / Gabung Kelompok Sementara',backupPanel);
  if(navigator.clipboard?.writeText)root.querySelectorAll(codes).forEach(code=>{const b=document.createElement('button');b.type='button';b.className='ui-btn ui-btn--secondary';b.dataset.copy='';b.textContent='Salin kode';code.parentElement.after(b);});
  // The backup form keeps this text only in the field itself.
  if(reason&&$('backup-reason'))$('backup-reason').value=reason;
  // A button that is off while its request runs gets the focus back in the redraw that turns it on.
  const control=key&&root.querySelector(key);if(control)control.focus({preventScroll:true});held=control?.disabled?key:'';
  // The code is shown once and sits below the form: bring it into view.
  if(!hadCode&&root.querySelector(codes)){root.querySelector(codes).scrollIntoView({block:'center'});refocus(root.querySelector('[data-copy]'));}
  // The reason of a failure is at the top of its panel, often above the pressed button.
  const near=acted&&root.querySelector('#'+acted);
  if(near)failed().find(s=>!before.includes(s.id)&&near.contains(s))?.querySelector('.info-box,[role=status]')?.scrollIntoView({block:'center'});
}
const client=createAdminClient(state=>{
  // After a failed check the same session can go on, so a request without an answer can still be sent again.
  const keep={preserveIntent:['checking','error'].includes(state.phase)};
  if(state.phase!=='active'){devicePanel?.reset(keep);backupPanel?.reset(keep);calendarPanel?.reset(keep);if(dialog.open)dialog.close();}
  render(state);
  if(state.phase==='active'){if(devicePanel.state.phase==='idle')void devicePanel.load();if(backupPanel.phase==='idle')void backupPanel.load();if(calendarPanel.phase==='idle')void calendarPanel.load();}
});
calendarPanel=createAdminCalendar(client,()=>render(client.state));devicePanel=createAdminDevices(client,()=>render(client.state));backupPanel=createBackupPanel(client,()=>render(client.state),({title,copy,yes,from,run,reason})=>ask(title,copy,yes,from,run,reason));render(client.state);
// Lembar konfirmasi bawah; teks dan urutan tindakan sama dengan alur lama (pencabutan perangkat tanpa alasan).
function ask(title,copy,yes,from,run,reason=false){
  trigger=from;
  dialog.innerHTML=`<div class="modal-top"><h2 id="device-dialog-title">${title}</h2></div><form id="device-confirm"><p class="modal-copy">${copy}</p>${reason?'<div class="ui-field"><label class="ui-field__label" for="device-confirm-reason">Alasan</label><textarea class="ui-input" id="device-confirm-reason" name="reason" rows="2" maxlength="500" required></textarea></div>':''}<div class="modal-actions"><button class="ui-btn ui-btn--secondary" type="button" id="device-confirm-cancel" data-close>Batal</button><button class="ui-btn ui-btn--primary" type="submit">${yes}</button></div></form>`;
  dialog.querySelector('#device-confirm-cancel').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const why=e.target.elements.reason?.value.trim();if(reason&&!why)return;dialog.close();if(client.state.phase==='active')run(why);};
  dialog.showModal();
}
dialog.addEventListener('close',()=>(trigger&&document.querySelector(trigger)||root).focus());
function confirmDevice(kind,id){
  const s=devicePanel.state,pairingId=s.issued?.pairingId;
  if(s.phase!=='ready'||kind==='revoke'&&!s.devices.some(d=>d.deviceId===id)||kind==='cancel-code'&&!pairingId)return;
  if(kind==='revoke')return ask('Cabut akses perangkat?',`Perangkat ${uiEsc(id)} akan kehilangan akses pada permintaan berikutnya. Catatan absensi dan riwayat tetap tersimpan. Untuk mengaktifkan kembali, lakukan pairing baru.`,'Ya, cabut akses',`[data-device="revoke"][data-device-id="${id}"]`,()=>void devicePanel.revoke(id,true));
  ask('Batalkan kode aktivasi?','Kode yang belum ditebus akan dibatalkan. Jika sudah ditebus, cabut akses perangkat dari daftar.','Ya, batalkan kode','[data-device="cancel-code"]',()=>{if(devicePanel.state.issued?.pairingId===pairingId)void devicePanel.cancelCode(true);});
}
function confirmActivation(pairingId){
  const row=devicePanel.activation.rows.find(r=>r.pairingId===pairingId);if(!row||devicePanel.activation.busy||!['pending','invalid','service-ended'].includes(row.state))return;
  ask('Cabut kode aktivasi?',`Kode untuk ${uiEsc(row.assignment.groupName)} · ${uiEsc(row.assignment.mentorName)} akan dicabut. Akses perangkat yang sudah aktif dan riwayat absensi tetap; cabut perangkat melalui daftar bila diperlukan.`,'Ya, cabut kode',`[data-activation="revoke"][data-pairing-id="${pairingId}"]`,()=>void devicePanel.activation.revoke(pairingId,true));
}
for(const type of ['submit','click'])root.addEventListener(type,e=>{acted=e.target.closest('section[data-state]')?.id??'';},true);
root.addEventListener('submit',e=>{
  if(e.target.id==='backup-form'){e.preventDefault();backupPanel.submit(e.target);}
  if(e.target.id==='admin-service-form'){e.preventDefault();void calendarPanel.save();}
  if(e.target.id==='device-issue-form'){e.preventDefault();void(['superadmin','pic'].includes(client.state.role)?devicePanel.issueActivation():devicePanel.issue());}
});
root.addEventListener('click',e=>{
  const copy=e.target.closest('[data-copy]');
  if(copy){navigator.clipboard.writeText(copy.previousElementSibling.querySelector('output').textContent).then(()=>say('Kode disalin. Bagikan secara privat.'),()=>say('Kode belum dapat disalin. Pilih kode lalu salin manual.'));return;}
  if(e.target.closest('[data-admin="verify"]')){void client.verify().then(()=>root.focus({preventScroll:true}));return;}
  if(client.state.phase!=='active')return;
  const backup=e.target.closest('[data-backup]');if(backup){void backupPanel.click(backup);return;}
  const cal=e.target.closest('[data-calendar]')?.dataset.calendar;
  if(cal){const id=e.target.closest('[data-calendar]').dataset.serviceId;if(cal==='reload')void calendarPanel.load();if(cal==='retry')void calendarPanel.retry();
    // The form sits above the list: go there when editing starts, and back to the row after cancelling.
    if(cal==='edit'){calendarPanel.edit(id);editedService=id;root.querySelector('#admin-service-form')?.scrollIntoView({block:'start'});root.querySelector('#service-date')?.focus({preventScroll:true});}
    if(cal==='cancel'){calendarPanel.cancel();const row=[...root.querySelectorAll('[data-calendar=edit]')].find(b=>b.dataset.serviceId===editedService);row?.focus({preventScroll:true});row?.scrollIntoView({block:'center'});}
    return;}
  const act=e.target.closest('[data-activation]')?.dataset;
  if(act){if(act.activation==='retry')void devicePanel.activation.retry();if(act.activation==='hide')devicePanel.activation.hide();if(act.activation==='revoke')confirmActivation(act.pairingId);return;}
  const dev=e.target.closest('[data-device]')?.dataset;
  if(dev){if(dev.device==='reload')void devicePanel.load();if(dev.device==='retry-issue')void devicePanel.retryIssue();if(dev.device==='hide-code')devicePanel.hideCode();if(['revoke','cancel-code'].includes(dev.device))confirmDevice(dev.device,dev.deviceId);}
});
root.addEventListener('change',e=>{
  if(client.state.phase!=='active')return;
  if(e.target.dataset.backupField)backupPanel.choose(e.target.dataset.backupField,e.target.value,e.target.checked);
  else if(e.target.dataset.calendarField)calendarPanel.choose(e.target.dataset.calendarField,e.target.value,e.target.checked);
  else if(e.target.dataset.deviceField)devicePanel.choose(e.target.dataset.deviceField,e.target.value,e.target.checked);
});
root.addEventListener('toggle',e=>{const id=e.target.dataset?.fold;if(id)openFolds[e.target.open?'add':'delete'](id);},true);
setInterval(()=>devicePanel.expireCode(),1000);
// A session check hides a code that is still shown (README, M2B.5B); everything else on the page stays.
const check=()=>{if(client.state.phase==='active'&&root.querySelector('#pairing-code-once,[data-activation-code]')){devicePanel.hideCode();say('Kode disembunyikan. Bila belum sempat dibagikan, cabut kode itu lalu terbitkan lagi.');}return client.verify();};
for(const ev of ['online','offline'])window.addEventListener(ev,check);
// Back from WhatsApp: show whether the Mentor used the code meanwhile.
window.addEventListener('focus',()=>void check().then(()=>devicePanel.refresh()));
setInterval(()=>{if(!document.hidden)check();},45000);
// The admin session read runs alongside the portal session check instead of after it.
const adminSession=isMsaPortal()?client.prefetchPortal():undefined;
void resumeMsaSession(()=>client.resumePortal(adminSession));

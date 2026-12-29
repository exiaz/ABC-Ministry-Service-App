import {invitationFollowUp,msaActiveOrganization,msaFetch,msaStaleText,resumeMsaSession,serviceHref,uiEsc,uiIcon,zoneName} from './msa-session.js';

const root=document.getElementById('partners-root');
const params=new URLSearchParams(location.search);
const org=params.get('org')?.trim(),eventId=params.get('event')?.trim(),viewMode=params.get('view')==='queue'?'queue':'event';
const base='/api/stage9a/organizations/'+encodeURIComponent(org)+'/events/'+encodeURIComponent(eventId)+'/invitations';
const templatesUrl='/api/stage9a/organizations/'+encodeURIComponent(org)+'/invitations/templates?eventId='+encodeURIComponent(eventId);
const denied='Akun Anda tidak punya izin mengelola undangan pelayanan ini.';
const contactDenied='Akun Anda tidak punya izin membuka kontak Volunteer.';
const genericError='Permintaan gagal. Silakan coba lagi.';
const messages={draft:'Draf','opened-by-staff':'Dibuka staf','marked-sent':'Ditandai terkirim',failed:'Gagal'};
const statuses={pending:'Menunggu',accepted:'Bersedia',declined:'Tidak bisa',tentative:'Mungkin',expired:'Kedaluwarsa'};
const channels={whatsapp:'WhatsApp',email:'Email'};
const actions={'set-template':'Ubah templat','mark-sent':'Tandai sudah dikirim','mark-failed':'Tandai gagal',remind:'Siapkan pengingat',rsvp:'Catat jawaban'};
const labels=['Pesan','Undangan','Penugasan','Kehadiran'];
const esc=uiEsc;
const pathFor=uid=>'/'+encodeURIComponent(uid);
const button=(label,attrs='')=>`<button type="button" class="ui-btn ui-btn--secondary" ${attrs}>${label}</button>`;
const icon=name=>`<span aria-hidden="true">${uiIcon(name)}</span>`;
const state=(message,error=false,action='')=>`<div class="ui-state${error?' ui-state--error':''}" role="${error?'alert':'status'}">
  <span class="ui-state__icon">${uiIcon(error?'circle-alert':'info')}</span><p class="ui-state__text">${esc(message)}</p>${action}</div>`;
const loading=message=>`<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span>
  <p class="ui-state__text">${message}</p></div>`;
const badge=(label,symbol)=>`<span class="inv-status">${icon(symbol)}${label}</span>`;
const reload=label=>button(label,'data-reload');
const requested=params.get('filter');
let invitations=[],counts={},closed='',filter=requested==='follow'||Object.hasOwn(statuses,requested)?requested:'all',sessionProfile=null,availableTemplates=[];
const compatibleTemplates=(list,channel)=>list.filter(t=>t.channel==='any'||t.channel===channel);
const templateOptions=(list,selectedId='')=>['<option value="">Bawaan sistem</option>',
  ...list.map(t=>`<option value="${esc(t.id)}"${t.id===selectedId?' selected':''}>${esc(t.label)}</option>`)].join('');
const previewPath=(uid,channel,{templateId='',kind=''}={})=>{
  const q=new URLSearchParams({channel});
  if(kind==='reminder')q.set('kind','reminder');
  if(templateId)q.set('templateId',templateId);
  return pathFor(uid)+'/preview?'+q;
};
const timestamp=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'});
const formatDay=d=>/^\d{4}-\d{2}-\d{2}$/.test(d??'')?new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')):'';
function when(at){
  if(!Number.isFinite(at))return '';
  const date=new Date(at);
  return Number.isFinite(date.getTime())?`<time datetime="${date.toISOString()}">${timestamp.format(date)} WIB</time>`:'';
}
function historyLabel(entry){
  if(!entry||typeof entry!=='object')return '';
  const channel=channels[entry.channel];
  const via=channel?' ('+channel+')':'';
  const tpl=entry.templateId?' · templat '+entry.templateId:'';
  const reminderNo=Number.isSafeInteger(entry.reminderCount)&&entry.reminderCount>0?' ke-'+entry.reminderCount:'';
  const subject=entry.messageKind==='reminder'?'Pengingat'+reminderNo:'Pesan';
  if(entry.action==='create')return 'Undangan dibuat'+via+tpl;
  if(entry.action==='open')return subject+' dibuka staf'+via;
  if(entry.action==='mark-sent')return subject+' ditandai terkirim';
  if(entry.action==='mark-failed')return subject+' ditandai gagal';
  if(entry.action==='remind')return 'Pengingat'+reminderNo+' disiapkan'+via+tpl;
  if(entry.action==='set-template')return entry.templateId?'Templat pesan diperbarui ('+entry.templateId+')':entry.templateReset?'Templat pesan dikembalikan ke bawaan':'Templat pesan diperbarui';
  if(entry.action==='rsvp')return 'Jawaban dicatat: '+(statuses[entry.invitationStatus]??'—');
  return '';
}
function historyHtml(row){
  const entries=Array.isArray(row.history)?row.history.filter(entry=>historyLabel(entry)&&when(entry.at)):[];
  if(!entries.length)return '';
  const items=[...entries].reverse().map(entry=>`<li class="inv-history__item"><span class="inv-history__action">${esc(historyLabel(entry))}</span><span class="inv-history__time">${when(entry.at)}</span></li>`).join('');
  return `<details class="inv-history"><summary><span class="inv-history__chevron" aria-hidden="true">${uiIcon('chevron-right')}</span><span>Riwayat tindak lanjut (${esc(entries.length)})</span><span class="ui-sr-only"> untuk ${esc(row.displayName)}</span></summary><ol class="inv-history__list" aria-label="${esc('Riwayat tindak lanjut untuk '+row.displayName)}">${items}</ol></details>`;
}

root.innerHTML=`<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="${esc(serviceHref(org,eventId))}" aria-label="Kembali ke pelayanan">${uiIcon('arrow-left')}</a>
  <div class="ptn-title"><h1 tabindex="-1">Undangan Volunteer</h1></div></header>
  <div class="inv-feedback" tabindex="-1" aria-live="polite"></div><div id="inv-content"></div>`;
const content=root.querySelector('#inv-content'),feedback=root.querySelector('.inv-feedback');

async function request(path='',body){
  const response=await msaFetch(base+path,{
    signal:AbortSignal.timeout(30000),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok){
    const permissionMessage=path.endsWith('/open')&&response.status===403?contactDenied:denied;
    const message=[401,403].includes(response.status)?permissionMessage:data?.error||genericError;
    throw Object.assign(new Error(message),{status:response.status});
  }
  if(!data)throw new Error(genericError);
  return data;
}

async function loadTemplates(){
  try{
    const response=await msaFetch(templatesUrl,{organization:org,signal:AbortSignal.timeout(15000)});
    if([403,404].includes(response.status))return {ok:true,enabled:false,templates:[]};
    const data=await response.json().catch(()=>null);
    if(!response.ok)return {ok:false,error:Object.assign(new Error(data?.error||genericError),{status:response.status})};
    return {ok:true,enabled:Boolean(data?.enabled),templates:data?.enabled&&Array.isArray(data.templates)?data.templates:[]};
  }catch(error){return {ok:false,error};}
}

const errorText=error=>error instanceof TypeError||error.name==='TimeoutError'?'Server tidak menjawab. Silakan coba lagi.':
  error.status===409&&/sudah berubah/.test(error.message)?(/Templat pesan/.test(error.message)?error.message:msaStaleText):error.message;
const permissionError=error=>[401,403].includes(error.status);

function rowActions(row,index,task){
  if(closed)return '';
  const {messageStatus:message,channel,displayName}=row;
  const allowed=[];
  const obsoleteReminder=row.messageKind==='reminder'&&!task;
  if(!obsoleteReminder&&['draft','opened-by-staff','failed'].includes(message))allowed.push(['open',channel==='email'?'Buka email':'Buka WhatsApp']);
  if(!obsoleteReminder&&['draft','failed'].includes(message)&&(row.templateId||compatibleTemplates(availableTemplates,channel).length>0))allowed.push(['set-template',actions['set-template']]);
  if(message==='opened-by-staff')allowed.push(['mark-sent',actions['mark-sent']]);
  if(['opened-by-staff','marked-sent'].includes(message))allowed.push(['mark-failed',actions['mark-failed']]);
  if(task&&['marked-sent','failed'].includes(message))allowed.push(['remind',actions.remind]);
  allowed.push(['rsvp',actions.rsvp]);
  return `<div class="inv-actions">${allowed.map(([action,label])=>button(label,
    `data-action="${action}" data-row="${index}" aria-label="${esc(label+' untuk '+displayName)}"`)).join('')}</div>`;
}

function rowDetails(row){
  const active=row.assignment?.status==='active';
  return [
    badge(messages[row.messageStatus]??'—',row.messageStatus==='failed'?'circle-alert':row.messageStatus==='marked-sent'?'circle-check':'info'),
    badge(statuses[row.invitationStatus]??'—',row.invitationStatus==='accepted'?'circle-check':'info'),
    badge(active?'Aktif':'—',active?'circle-check':'info'),
    badge('Belum dicatat','info')
  ];
}

function renderList(){
  if(closed&&filter==='follow')filter='all';
  if((params.get('filter')||'all')!==filter){
    if(filter==='all')params.delete('filter');else params.set('filter',filter);
    history.replaceState(history.state,'','?'+params+location.hash);
  }
  const items=invitations.map((row,index)=>({row,index,task:invitationFollowUp(row,closed)}));
  const queue=items.filter(item=>item.task);
  const visible=filter==='all'?items:filter==='follow'
    ?queue.sort((a,b)=>Number(b.row.messageStatus==='failed')-Number(a.row.messageStatus==='failed')||a.row.updatedAt-b.row.updatedAt)
    :items.filter(({row})=>row.invitationStatus===filter);
  const cards=[],rows=[];
  for(const {row,index,task} of visible){
    const values=rowDetails(row),controls=rowActions(row,index,task),name=esc(row.displayName);
    const updated=when(row.updatedAt),answered=when(row.rsvp?.recordedAt);
    const rsvpNote=row.rsvp?.note?.trim()?`<p class="inv-note">Catatan jawaban: ${esc(row.rsvp.note.trim())}</p>`:'';
    const hint=(filter==='follow'?`<p class="inv-task">${task}</p>`:'')+
      (updated&&row.updatedAt!==row.rsvp?.recordedAt?`<p class="inv-task">Diperbarui ${updated}</p>`:'')+
      (answered?`<p class="inv-task">Jawaban dicatat ${answered}</p>`:'')+rsvpNote;
    const history=historyHtml(row);
    const channel=channels[row.channel]??'—';
    const tplMeta=row.templateId?`<br>Templat: ${esc(row.templateLabel||row.templateId)}`:'';
    const reminder=row.reminderCount>0?`<br>Pengingat ke-${esc(row.reminderCount)}`:'';
    cards.push(`<li class="ui-card inv-card"><h2>${name}</h2>${hint}<div><strong>Kanal</strong> ${channel}${tplMeta}${reminder}</div>
      <dl class="inv-facts">${labels.map((label,i)=>`<div><dt>${label}</dt><dd>${values[i]}</dd></div>`).join('')}</dl>${history}${controls}</li>`);
    rows.push(`<tr><th scope="row">${name}${hint}${history}</th><td>${channel}${tplMeta}${reminder}</td>${values.map(value=>`<td>${value}</td>`).join('')}${closed?'':`<td>${controls}</td>`}</tr>`);
  }
  const filters=[['all','Semua',items.length]];
  if(!closed)filters.push(['follow','Tindak lanjut',queue.length]);
  for(const [key,label] of Object.entries(statuses)){
    const count=counts[key]??0;
    if(count||filter===key)filters.push([key,label,count]);
  }
  const summary=`<div class="inv-summary" role="group" aria-label="Saring undangan">${filters.map(([key,label,count])=>
    `<button type="button" class="ui-chip" data-inv-filter="${key}" aria-pressed="${filter===key}">${label} (${esc(count)})</button>`).join('')}</div>`;
  content.innerHTML=(items.length?summary:'')+(closed?`<p>Pelayanan ini ${closed}. Undangan hanya dapat dibaca.</p>`:button('Undang Volunteer','data-invite'))+
    (rows.length?`<ul class="inv-list" aria-label="Daftar undangan">${cards.join('')}</ul>
      <div class="inv-table-wrap" tabindex="0" role="region" aria-label="Tabel undangan"><table class="inv-table"><thead><tr>
        ${['Volunteer','Kanal',...labels,...(closed?[]:['Tindakan'])].map(label=>`<th scope="col">${label}</th>`).join('')}
      </tr></thead><tbody>${rows.join('')}</tbody></table></div>`:state(!items.length?'Belum ada undangan untuk pelayanan ini.':
        filter==='follow'?'Tidak ada undangan yang perlu ditindaklanjuti.':'Tidak ada undangan dengan status ini.'));
}

function showEvent(event){
  if(!event?.name)return;
  const date=formatDay(event.startDate);
  const title=root.querySelector('.ptn-title');
  title.querySelector('p')?.remove();
  title.insertAdjacentHTML('beforeend',`<p>${esc([event.name,date].filter(Boolean).join(' · '))}</p>`);
}

function setHeader({heading,subtitle='',backHref,backLabel}){
  const back=root.querySelector('.ptn-head a');
  if(back&&backHref){back.href=backHref;back.setAttribute('aria-label',backLabel);}
  const h1=root.querySelector('.ptn-title h1');
  if(h1&&heading)h1.textContent=heading;
  const title=root.querySelector('.ptn-title');
  title.querySelector('p')?.remove();
  if(subtitle)title.insertAdjacentHTML('beforeend',`<p>${esc(subtitle)}</p>`);
}

const hasEventsModule=(profile,targetOrg)=>{
  if(Array.isArray(profile?.organizations)){
    const scoped=targetOrg?profile.organizations.filter(o=>o.id===targetOrg):profile.organizations;
    return scoped.some(o=>(o.modules??[]).some(m=>m.href==='/msa-events.html'));
  }
  return (profile?.modules??[]).some(m=>m.href==='/msa-events.html');
};

async function loadQueue(profile=sessionProfile){
  sessionProfile=profile;
  const queueOrg=org||msaActiveOrganization()?.id||'';
  const canEvents=hasEventsModule(profile,queueOrg);
  const backHref=canEvents?'/msa-events.html':'/',backLabel=canEvents?'Kembali ke pelayanan':'Kembali ke Beranda';
  setHeader({heading:'Tindak lanjut undangan',backHref,backLabel});
  if(!queueOrg){
    root.removeAttribute('aria-busy');
    content.innerHTML=state('Pilih organisasi aktif di Beranda terlebih dahulu.',true,'<a class="ui-btn ui-btn--secondary" href="/">Kembali ke Beranda</a>');
    return;
  }
  content.setAttribute('aria-busy','true');
  content.innerHTML=loading('Memuat antrean tindak lanjut…');
  try{
    const response=await msaFetch('/api/stage9a/organizations/'+encodeURIComponent(queueOrg)+'/invitations/follow-ups',{
      organization:queueOrg,
      signal:AbortSignal.timeout(30000)
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok){
      const message=[401,403].includes(response.status)?'Akun Anda tidak punya izin mengelola undangan organisasi ini.':data?.error||genericError;
      throw Object.assign(new Error(message),{status:response.status});
    }
    if(!data||!Array.isArray(data.events))throw new Error(genericError);
    const subtitle=data.total
      ?`${data.total}${data.more?'+':''} undangan di ${data.eventCount} pelayanan mendatang`
      :'Semua pelayanan mendatang';
    setHeader({heading:'Tindak lanjut undangan',subtitle,backHref,backLabel});
    const cards=data.events.map(item=>{
      const day=formatDay(item.startDate);
      const time=item.startTime?`${item.startTime} ${zoneName(item.timezone)}`.trim():'';
      const whenLine=[day,time].filter(Boolean).join(' · ');
      const badges=[];
      if(item.failed>0)badges.push(badge(`${esc(item.failed)} pesan gagal`,'circle-alert'));
      if(item.reminderDraft>0)badges.push(badge(`${esc(item.reminderDraft)} draf pengingat`,'clock'));
      if(item.reminderOpened>0)badges.push(badge(`${esc(item.reminderOpened)} pengingat dibuka`,'info'));
      if(item.awaitingReply>0)badges.push(badge(`${esc(item.awaitingReply)} menunggu jawaban`,'info'));
      const oldest=when(item.oldestUpdatedAt);
      const openHref=typeof item.href==='string'&&item.href.startsWith('/msa-invitations.html?')
        ?item.href:`/msa-invitations.html?org=${encodeURIComponent(queueOrg)}&event=${encodeURIComponent(item.eventId)}&filter=follow`;
      return `<li class="ui-card inv-card"><h2>${esc(item.name)}</h2>${whenLine?`<p class="inv-task">${esc(whenLine)}</p>`:''}
        ${oldest?`<p class="inv-task">Pembaruan terlama ${oldest}</p>`:''}
        <div class="inv-queue-badges">${badges.join('')}</div>
        <div class="inv-actions"><a class="ui-btn ui-btn--primary" href="${esc(openHref)}">Buka tindak lanjut (${esc(item.total)})</a>
          ${canEvents?`<a class="ui-btn ui-btn--secondary" href="${esc(serviceHref(queueOrg,item.eventId))}">Detail pelayanan</a>`:''}</div></li>`;
    });
    const moreNote=data.more?'<p class="inv-task">Menampilkan 25 pelayanan mendatang pertama. Buka daftar Pelayanan untuk jadwal lainnya.</p>':'';
    content.innerHTML=moreNote+(cards.length
      ?`<ul class="inv-queue" aria-label="Antrean tindak lanjut lintas pelayanan">${cards.join('')}</ul>`
      :state('Tidak ada undangan yang perlu ditindaklanjuti saat ini.',false,`<a class="ui-btn ui-btn--secondary" href="${esc(backHref)}">${canEvents?'Buka pelayanan':'Kembali ke Beranda'}</a>`));
  }catch(error){
    if(permissionError(error))showDenied(error.message);
    else if(error.status===503&&error.message==='Undangan uji tidak aktif.'){
      content.innerHTML=state('Undangan Volunteer belum aktif di pilot lokal.')+
        `<a class="ui-btn ui-btn--primary" href="${esc(backHref)}">${esc(backLabel)}</a>`;
    }else content.innerHTML=state(errorText(error),true)+reload(error.status===409?'Muat ulang':'Coba lagi');
  }finally{
    content.removeAttribute('aria-busy');
    root.removeAttribute('aria-busy');
  }
}

function showDenied(message=denied){
  content.innerHTML=state(message,true);
  root.removeAttribute('aria-busy');
}

async function loadList(){
  content.setAttribute('aria-busy','true');
  content.innerHTML=loading('Memuat undangan…');
  try{
    const [data,tplRes]=await Promise.all([request(),loadTemplates()]);
    invitations=data.invitations;counts=data.counts;availableTemplates=tplRes.ok?tplRes.templates:[];
    // The server refuses every change once the service has started; the answer names only the day.
    const why=data.event?.closed;closed=!why?'':why==='cancelled'?'dibatalkan':data.event.startDate<new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'})?'sudah lewat':'sudah dimulai';
    showEvent(data.event);
    renderList();
  }catch(error){
    if(permissionError(error))showDenied();
    else if(error.status===503&&error.message==='Undangan uji tidak aktif.'){
      content.innerHTML=state('Undangan Volunteer belum aktif di pilot lokal.')+
        `<a class="ui-btn ui-btn--primary" href="${esc(serviceHref(org,eventId))}">Kembali ke pelayanan</a>`;
    }else content.innerHTML=state(errorText(error),true)+reload(error.status===409?'Muat ulang':'Coba lagi');
  }finally{
    content.removeAttribute('aria-busy');
    root.removeAttribute('aria-busy');
  }
}

// Routine steps start with a ready reason (editable); a failed message still needs a written one.
const reasons={create:'Undangan pelayanan',open:'Kirim undangan',remind:'Kirim pengingat','set-template':'Perbarui templat pesan','mark-sent':'Pesan sudah dikirim',rsvp:'Jawaban dari Volunteer'};
const confirmation=action=>`<label class="ui-field"><span class="ui-field__label">Alasan (5–300 karakter)</span>
  <textarea class="ui-input" name="reason" required minlength="5" maxlength="300" rows="2">${reasons[action]??''}</textarea></label>
  <label class="inv-choice"><input type="checkbox" name="confirm" required> Saya mengonfirmasi tindakan ini.</label>`;

function dialogFor(title){
  const opener=document.activeElement;
  const dialog=document.createElement('dialog');
  dialog.className='inv-dialog';
  dialog.setAttribute('aria-labelledby','inv-dialog-title');
  dialog.innerHTML=`<h2 id="inv-dialog-title" tabindex="-1" autofocus>${esc(title)}</h2><form class="inv-form">
    <div class="inv-dialog-feedback" role="alert"></div><fieldset class="inv-fields" aria-label="Detail tindakan"></fieldset>
    <div class="inv-actions"><button type="button" class="ui-btn ui-btn--gray" data-cancel data-close>Batal</button><button class="ui-btn ui-btn--primary" type="submit"></button></div></form>`;
  const form=dialog.querySelector('form'),fields=form.querySelector('.inv-fields');
  const localFeedback=form.querySelector('.inv-dialog-feedback'),submit=form.querySelector('[type="submit"]');
  const cancel=form.querySelector('[data-cancel]');
  let busy=false,blocked=false;
  const syncSubmit=()=>{submit.disabled=busy||blocked;};
  const setBusy=value=>{
    busy=value;
    fields.disabled=cancel.disabled=value;
    syncSubmit();
    form.setAttribute('aria-busy',String(value));
  };
  const setBlocked=value=>{
    blocked=value;
    syncSubmit();
  };
  const onSubmit=handler=>{form.onsubmit=async event=>{
    event.preventDefault();
    if(busy||blocked)return;
    const values=new FormData(form);
    const reason=values.get('reason')?.trim();
    if(values.has('reason')&&reason.length<5){
      localFeedback.textContent='Tulis alasan minimal 5 karakter.';
      form.elements.reason.focus();
      return;
    }
    localFeedback.textContent='';
    setBusy(true);
    try{await handler(values,reason);}
    catch(error){localFeedback.textContent=errorText(error);}
    finally{setBusy(false);}
  };};
  cancel.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(!busy&&event.target===dialog)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus();},{once:true});
  root.append(dialog);
  dialog.showModal();
  return {dialog,fields,submit,onSubmit,setBusy,setBlocked,localFeedback};
}

const previewMarkup=preview=>`${preview.subject?`<p><strong>Subjek</strong> ${esc(preview.subject)}</p>`:''}<p class="inv-message">${esc(preview.text)}</p>`;

function bindPreviewStates(container,entries,setBlocked){
  const states=entries.map(entry=>({
    uid:entry.uid,channel:entry.channel,kind:entry.kind||'',
    templateId:entry.templateId||'',
    templateRevision:Number.isSafeInteger(entry.templateRevision)?entry.templateRevision:null,
    status:entry.initialPreview?'ready':'loading',
    seq:0
  }));
  const sync=()=>setBlocked(states.some(s=>s.status!=='ready'));
  const refresh=async index=>{
    const item=states[index],box=container.querySelector(`[data-preview-body="${index}"]`);
    if(!item||!box)return;
    const mine=++item.seq;
    item.status='loading';item.templateRevision=null;
    sync();
    box.setAttribute('aria-busy','true');
    box.innerHTML='<p class="inv-task">Memuat pratinjau pesan…</p>';
    try{
      const data=await request(previewPath(item.uid,item.channel,{templateId:item.templateId,kind:item.kind}));
      if(mine!==item.seq||!box.isConnected)return;
      if(item.templateId&&(!Number.isSafeInteger(data.templateRevision)||data.templateRevision<1||data.templateId&&data.templateId!==item.templateId)){
        throw new Error('Pratinjau templat tidak lengkap. Muat ulang pratinjau.');
      }
      item.templateRevision=item.templateId?data.templateRevision:null;
      item.status='ready';
      box.removeAttribute('aria-busy');
      box.innerHTML=previewMarkup(data);
    }catch(error){
      if(mine!==item.seq||!box.isConnected)return;
      item.status='error';item.templateRevision=null;
      box.removeAttribute('aria-busy');
      box.innerHTML=`<p class="inv-preview-error" role="alert">${esc(errorText(error))}</p>${button('Coba lagi',`data-preview-retry="${index}"`)}`;
    }
    sync();
  };
  container.addEventListener('change',event=>{
    const select=event.target.closest('select[data-preview-tpl]');
    if(!select)return;
    const index=Number(select.dataset.previewTpl);
    if(!states[index])return;
    states[index].templateId=select.value;
    void refresh(index);
  });
  container.addEventListener('click',event=>{
    const retry=event.target.closest('button[data-preview-retry]');
    if(!retry)return;
    void refresh(Number(retry.dataset.previewRetry));
  });
  sync();
  return {states,refresh};
}

async function finish(dialog,html,{refresh=false,conflict=false}={}){
  dialog.close();
  feedback.innerHTML=html+(conflict?reload('Muat ulang'):'');
  if(refresh)await loadList();
  feedback.focus();
}

function openExternal(url){
  let target;
  try{target=new URL(url);}catch{throw new Error('Tautan pesan tidak valid.');}
  if(target.protocol==='mailto:')location.href=url;
  else if(target.origin==='https://wa.me'&&!target.username&&!target.password)window.open(url,'_blank','noopener');
  else throw new Error('Tautan pesan tidak valid.');
}

function act(row,action,label){
  const {dialog,fields,submit,onSubmit,setBlocked}=dialogFor(label+' untuk '+row.displayName);
  submit.textContent=label;
  let previewCtrl=null;
  const setupPreview=async(kind,initialTemplateId)=>{
    setBlocked(true);
    fields.innerHTML=loading('Memuat pilihan templat…');
    const tplRes=await loadTemplates();
    if(!dialog.isConnected)return;
    if(!tplRes.ok){
      fields.innerHTML=state(errorText(tplRes.error),true)+button('Coba lagi','data-templates-retry');
      fields.querySelector('[data-templates-retry]')?.addEventListener('click',()=>void setupPreview(kind,initialTemplateId));
      return;
    }
    const tpls=tplRes.templates;
    availableTemplates=tpls;
    const compatible=compatibleTemplates(tpls,row.channel);
    if(action==='remind'&&!compatible.length){
      fields.innerHTML=confirmation(action);
      setBlocked(false);
      return;
    }
    const selectedId=initialTemplateId&&compatible.some(t=>t.id===initialTemplateId)?initialTemplateId:'';
    const staleNotice=action==='set-template'&&initialTemplateId&&!selectedId
      ?'<p class="inv-task">Templat sebelumnya tidak lagi aktif atau tidak sesuai kanal. Pilih templat lain atau gunakan bawaan sistem.</p>':'';
    const selectId=action==='set-template'?'inv-set-tpl':'inv-remind-tpl';
    const selectLabel=action==='set-template'?'Templat pesan':'Templat pesan pengingat';
    fields.innerHTML=`${staleNotice}<section class="ui-card inv-preview-card">
      <div class="ui-field"><label class="ui-field__label" for="${selectId}">${selectLabel}</label>
      <select id="${selectId}" class="ui-select" name="templateId" data-preview-tpl="0">${templateOptions(compatible,selectedId)}</select></div>
      <div class="inv-preview-body" data-preview-body="0" aria-live="polite"></div></section>${confirmation(action)}`;
    previewCtrl=bindPreviewStates(fields,[{uid:row.volunteerUid,channel:row.channel,kind,templateId:selectedId}],setBlocked);
    void previewCtrl.refresh(0);
  };
  if(action==='remind')void setupPreview('reminder','');
  else if(action==='set-template')void setupPreview(row.messageKind==='reminder'?'reminder':'invitation',row.templateId||'');
  else{
    fields.innerHTML=(action==='rsvp'?`<fieldset><legend>Jawaban Volunteer</legend>${['accepted','declined','tentative']
      .map(answer=>`<label class="inv-choice"><input type="radio" name="answer" value="${answer}" required> ${statuses[answer]}</label>`).join('')}</fieldset>
      <label class="ui-field"><span class="ui-field__label">Catatan (opsional)</span>
      <textarea class="ui-input" name="note" maxlength="300" rows="2"></textarea></label>`:
      action==='open'?`<p>Pesan dibuka di perangkat Anda. Anda yang mengirimnya.</p>${row.templateId?`<p class="inv-task">Templat pesan: ${esc(row.templateLabel||row.templateId)}</p>`:''}`:'')+confirmation(action);
  }
  onSubmit(async(values,reason)=>{
    const picked=previewCtrl?.states[0];
    if(picked&&picked.status!=='ready')throw new Error('Pratinjau pesan belum siap. Muat ulang pratinjau terlebih dahulu.');
    if((action==='remind'||action==='set-template')&&picked?.templateId&&(!Number.isSafeInteger(picked.templateRevision)||picked.templateRevision<1)){
      throw new Error('Pratinjau templat tidak lengkap. Muat ulang pratinjau terlebih dahulu.');
    }
    const body={requestId:crypto.randomUUID(),expectedRevision:row.revision,reason,confirmed:true};
    if(action!=='open')body.action=action;
    if((action==='remind'||action==='set-template')&&picked?.templateId){
      body.templateId=picked.templateId;
      body.templateRevision=picked.templateRevision;
    }
    if(action==='rsvp'){
      body.answer=values.get('answer');
      const note=values.get('note').trim();
      if(note)body.note=note;
    }
    let result;
    try{
      result=await request(pathFor(row.volunteerUid)+(action==='open'?'/open':''),body);
    }catch(error){
      if(error.status===409){
        void loadList().catch(()=>{});
        if(/Templat pesan/.test(error.message)&&previewCtrl)void previewCtrl.refresh(0);
        else if(/Undangan sudah berubah/.test(error.message))setBlocked(true);
      }
      throw error;
    }
    if(action==='open'){
      try{openExternal(result.url);}
      catch(error){
        await finish(dialog,state(errorText(error),true));
        return;
      }
    }
    const message=action==='open'?'Pembukaan pesan dicatat. Kirim pesan dari aplikasi di perangkat Anda.':
      action==='remind'?'Draf pengingat siap. Buka pesan untuk mengirimnya dari perangkat Anda.':
      action==='set-template'?(picked?.templateId?'Templat pesan diperbarui.':'Templat pesan dikembalikan ke bawaan sistem.'):'Perubahan undangan disimpan.';
    await finish(dialog,state(message),{refresh:true});
  });
}

const candidateLabel=candidate=>[candidate.invited?'Sudah diundang':'',
  candidate.reason==='inactive'?'Tidak aktif':candidate.reason==='consent'?'Belum setuju dihubungi':''].filter(Boolean).join(' · ');

async function invite(){
  const {dialog,fields,submit,onSubmit,setBusy,setBlocked,localFeedback}=dialogFor('Undang Volunteer');
  const loadCandidates=async()=>{
    fields.innerHTML=loading('Memuat calon Volunteer…');
    localFeedback.textContent='';
    setBusy(true);
    let candidates,tplRes;
    try{
      [{candidates},tplRes]=await Promise.all([request('/candidates'),loadTemplates()]);
      if(!tplRes.ok)throw tplRes.error;
      availableTemplates=tplRes.templates;
    }
    catch(error){
      setBusy(false);
      submit.hidden=true;
      fields.innerHTML=state(errorText(error),true)+(permissionError(error)?'':button(error.status===409?'Muat ulang':'Coba lagi','data-candidates-retry'));
      fields.querySelector('[data-candidates-retry]')?.addEventListener('click',loadCandidates);
      return;
    }
    setBusy(false);
    submit.hidden=!candidates.some(candidate=>candidate.eligible&&!candidate.invited);
    submit.textContent='Pratinjau pesan';
    fields.innerHTML=candidates.length?candidates.map((candidate,i)=>{
      const available=candidate.eligible&&!candidate.invited;
      const name=esc(candidate.displayName),status=candidateLabel(candidate);
      return `<div class="ui-card"><label class="inv-choice"><input type="checkbox" name="candidate" value="${i}" ${available?'':'disabled'}>
        <span>${name}${status?` <span class="inv-status">${icon('info')}${status}</span>`:''}</span></label>
        ${available?`<label class="ui-field"><span class="ui-field__label">Kanal untuk ${name}</span><select class="ui-select" name="channel-${i}">
          <option value="whatsapp">WhatsApp</option><option value="email"${candidate.preferredChannel==='email'?' selected':''}>Email</option></select></label>`:''}</div>`;
    }).join(''):state('Belum ada Volunteer di direktori. Tambahkan dulu, lalu buka undangan lagi.',false,'<a class="ui-btn ui-btn--secondary" href="/msa-volunteers.html">Buka direktori Volunteer</a>');
    onSubmit(async values=>{
      const selected=values.getAll('candidate').map(i=>({...candidates[Number(i)],channel:values.get('channel-'+i)}));
      if(!selected.length)throw new Error('Pilih minimal satu Volunteer.');
      const previews=[];
      for(const person of selected){
        try{previews.push(await request(previewPath(person.uid,person.channel)));}
        catch(error){
          localFeedback.textContent=person.displayName+' — '+errorText(error);
          return;
        }
      }
      fields.innerHTML=`<div class="inv-previews">${previews.map((preview,i)=>{
        const person=selected[i],compatible=compatibleTemplates(availableTemplates,person.channel);
        const selectId='inv-tpl-'+i;
        return `<section class="ui-card inv-preview-card">
          <h3>${esc(person.displayName)} · ${channels[person.channel]}</h3>
          ${compatible.length?`<div class="ui-field"><label class="ui-field__label" for="${selectId}">Templat pesan untuk ${esc(person.displayName)}</label>
            <select id="${selectId}" class="ui-select" name="template-${i}" data-preview-tpl="${i}">${templateOptions(compatible)}</select></div>`:''}
          <div class="inv-preview-body" data-preview-body="${i}" aria-live="polite">${previewMarkup(preview)}</div></section>`;
      }).join('')}</div>`+confirmation('create');
      const ctrl=bindPreviewStates(fields,selected.map((person,i)=>({
        uid:person.uid,channel:person.channel,kind:'',templateId:'',initialPreview:previews[i]
      })),setBlocked);
      submit.textContent='Buat undangan';
      onSubmit(async(_values,reason)=>{
        if(ctrl.states.some(s=>s.status!=='ready'))throw new Error('Pratinjau pesan belum siap. Muat ulang pratinjau terlebih dahulu.');
        if(ctrl.states.some(s=>s.templateId&&(!Number.isSafeInteger(s.templateRevision)||s.templateRevision<1))){
          throw new Error('Pratinjau templat tidak lengkap. Muat ulang pratinjau terlebih dahulu.');
        }
        const results=[];
        let conflict=false;
        for(let i=0;i<selected.length;i++){
          const person=selected[i],picked=ctrl.states[i];
          let message='Undangan dibuat.';
          try{
            const payload={requestId:crypto.randomUUID(),expectedRevision:0,reason,confirmed:true,action:'create',channel:person.channel};
            if(picked.templateId){payload.templateId=picked.templateId;payload.templateRevision=picked.templateRevision;}
            await request(pathFor(person.uid),payload);
          }catch(error){message=errorText(error);conflict ||= error.status===409;}
          results.push(`<li><strong>${esc(person.displayName)}</strong> — ${esc(message)}</li>`);
        }
        filter='all';
        await finish(dialog,`<ul aria-label="Hasil pembuatan undangan">${results.join('')}</ul>`,{refresh:true,conflict});
      });
      submit.focus();
    });
  };
  await loadCandidates();
}

root.addEventListener('click',event=>{
  const control=event.target.closest('button');
  if(!control)return;
  if(control.dataset.invFilter){
    filter=control.dataset.invFilter;
    renderList();
    content.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  }else if(control.hasAttribute('data-reload')){
    feedback.innerHTML='';
    // The pressed button is gone after the load.
    const load=org&&eventId?loadList:()=>loadQueue(sessionProfile);
    void load().then(()=>{if(document.activeElement===document.body)(content.querySelector('[data-reload]')??root.querySelector('h1')).focus({preventScroll:true});});
  }else if(control.hasAttribute('data-invite'))void invite();
  else if(control.dataset.action)act(invitations[Number(control.dataset.row)],control.dataset.action,control.textContent);
});

if(org&&eventId)void resumeMsaSession(profile=>{sessionProfile=profile;if(!hasEventsModule(profile,org))setHeader({backHref:'/',backLabel:'Kembali ke Beranda'});return loadList();},{onDenied:()=>showDenied()});
else if(viewMode==='queue')void resumeMsaSession(loadQueue,{onDenied:()=>showDenied('Akun Anda tidak punya izin mengelola undangan organisasi ini.')});
else void resumeMsaSession(()=>{
  root.removeAttribute('aria-busy');
  content.innerHTML=state('Buka halaman ini dari detail pelayanan.',true,'<a class="ui-btn ui-btn--secondary" href="/msa-events.html">Kembali ke pelayanan</a>');
},{onDenied:()=>showDenied()});

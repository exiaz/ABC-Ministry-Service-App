import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput,authProvider} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';

// 2E: undangan manual per pelayanan + relawan. MSA tidak mengirim pesan: staf membuka tautan wa.me/mailto di perangkatnya sendiri.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const tplIdOk=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{2,47}$/.test(v);
const uidOk=v=>typeof v==='string'&&/^[-\w]{1,128}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses undangan ditolak.');
const channels=['whatsapp','email'],answers=['accepted','declined','tentative'],zones={'Asia/Jakarta':'WIB','Asia/Makassar':'WITA','Asia/Jayapura':'WIT'};
const historyActions=new Set(['create','open','mark-sent','mark-failed','remind','rsvp','set-template']);
const messageStatuses=new Set(['draft','opened-by-staff','marked-sent','failed']);
const invitationStatuses=new Set(['pending','accepted','declined','tentative']);
const TEMPLATE_READ_PERMISSIONS=['programs:write','organization:read','events:read','inventory:items:read','finance:receipts:read','volunteers:read'];
const TEMPLATE_LIMIT=200;
const templatesEnabled=()=>process.env.ABC_MSA_TEMPLATES==='1';
const templateDigest=cfg=>hash(JSON.stringify([cfg.channel,cfg.subject??'',cfg.body]));
const obsoleteReminder=inv=>inv?.messageKind==='reminder'&&!['pending','tentative'].includes(inv.invitationStatus);
const historyView=(list,{includeTemplate=false}={})=>Array.isArray(list)?list
  .filter(e=>e&&typeof e==='object'&&historyActions.has(e.action)&&Number.isFinite(e.at))
  .slice(-50)
  .map(e=>({
    action:e.action,
    messageStatus:messageStatuses.has(e.messageStatus)?e.messageStatus:null,
    invitationStatus:invitationStatuses.has(e.invitationStatus)?e.invitationStatus:null,
    ...(channels.includes(e.channel)?{channel:e.channel}:{}),
    ...(e.messageKind==='invitation'||e.messageKind==='reminder'?{messageKind:e.messageKind}:{}),
    ...(Number.isSafeInteger(e.reminderCount)&&e.reminderCount>0?{reminderCount:e.reminderCount}:{}),
    ...(includeTemplate&&tplIdOk(e.templateId)?{templateId:e.templateId}:{}),
    ...(includeTemplate&&e.action==='set-template'&&!tplIdOk(e.templateId)?{templateReset:true}:{}),
    at:e.at
  })):[];
const TEMPLATE_VERSION='server-v1';
const templates={
  invitation:{body:'Halo {nama}, kami mengundang Anda melayani di {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon balas pesan ini dengan Bersedia, Tidak bisa, atau Mungkin. Terima kasih.',subject:'Undangan pelayanan: {pelayanan}'},
  reminder:{body:'Halo {nama}, pengingat untuk {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon kabari kami apakah Anda bersedia. Terima kasih.',subject:'Pengingat pelayanan: {pelayanan}'}
};
export function renderMessage(kind,event,name,customTemplate=null){
  const preset=Object.hasOwn(templates,kind)?templates[kind]:null;
  if(!preset)fail(400,'Jenis pesan undangan tidak valid.');
  const date=new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:event.timezone}).format(new Date(event.startAt));
  const values=Object.assign(Object.create(null),{
    nama:String(name??''),
    pelayanan:String(event.name??''),
    tanggal:date,
    jam:[event.startTime,zones[event.timezone]].filter(Boolean).join(' '),
    lokasi:String(event.venue??'')
  });
  const fill=(s,multiline=false)=>{
    const replaced=String(s??'').replace(/\{(\w+)\}/g,(_,k)=>Object.hasOwn(values,k)?values[k]:'');
    return multiline
      ?replaced.replace(/\r\n?/g,'\n').replace(/[^\S\n]+/g,' ').replace(/ *\n */g,'\n').trim()
      :replaced.replace(/[\r\n]+/g,' ').replace(/ +/g,' ').trim();
  };
  if(customTemplate){
    const renderedBody=fill(customTemplate.body,true);
    if(!renderedBody)fail(409,'Isi pesan templat kosong setelah penanda diisi.');
    const renderedSubject=customTemplate.subject?fill(customTemplate.subject,false):'';
    return {text:renderedBody,subject:renderedSubject||fill(preset.subject,false)};
  }
  return {text:fill(preset.body,false),subject:fill(preset.subject,false)};
}
export const expiredStatus=(inv,event,at)=>['pending','tentative'].includes(inv.invitationStatus)&&at>=event.startAt?'expired':inv.invitationStatus;
export function followUpKind(inv,event,at){
  if(!event||!['draft','published'].includes(event.status)||at>=event.startAt)return null;
  const status=expiredStatus(inv,event,at);
  if(!['pending','tentative'].includes(status))return null;
  if(inv.messageStatus==='failed')return 'failed';
  if(inv.messageStatus==='marked-sent')return 'awaiting-reply';
  if(inv.messageKind==='reminder')return inv.messageStatus==='draft'?'reminder-draft':'reminder-opened';
  return null;
}
const MAX_FOLLOWUP_EVENTS=25,EVENT_SCAN_BATCH=100,EVENT_SCAN_MAX_BATCHES=5;
const jakartaDate=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(ms);
const invitationId=(org,eventId,uid)=>hash('invitation:'+org+':'+eventId+':'+uid).slice(0,40);
const ineligible=()=>fail(409,'Volunteer belum setuju dihubungi atau tidak aktif.');

export function createMsaInvitations({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),provider=authProvider(auth);
  const enabled=()=>{assertLocal();if(!m3Enabled(root))fail(503,'Undangan uji tidak aktif.');core.enabled();};
  async function rows(tx,q){const r=await tx.get(q.limit(201));if(r.size>200)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');return r.docs.map(d=>({...d.data(),id:d.id}));}
  // invitations:send is evaluated on the event; volunteer permissions stay organization-level.
  async function gate(tx,actor,org,eventId,at,orgPermissions=[]){
    enabled();if(!id(org)||!id(eventId)||!await actor.check()||!await provider(actor.uid))denied();
    const {input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:provider}),orgResource=input.resource;
    const event=(await tx.get(col('msaServiceEvents').doc(eventId))).data();if(!event||event.id!==eventId||event.organizationId!==org)denied();
    const program=event.programId?(await tx.get(col('msaCorePrograms').doc(event.programId))).data():undefined;
    const eventInput={...input,resource:{type:'event',id:eventId,organizationId:org,organization:orgResource.organization,programId:event.programId,event,program}};
    if(!evaluate({...eventInput,permission:'invitations:send'}).allowed)denied();
    for(const permission of orgPermissions)if(!evaluate({...input,resource:orgResource,permission}).allowed)denied();
    const canReadTemplates=TEMPLATE_READ_PERMISSIONS.some(p=>evaluate({...input,resource:orgResource,permission:p}).allowed);
    return {event,canReadTemplates};
  }
  const templatesCol=org=>col('msaCoreOrganizations').doc(org).collection('msaTemplates');
  // Resolves an org-scoped 5D communication template inside the active transaction.
  // Selection (preview/create/remind/set-template) requires active status + exact revision when supplied.
  // Opening an existing invitation allows archive-only status if the config digest matches what was pinned.
  async function resolveTemplate(tx,org,channel,templateId,{allowArchived=false,expectedRevision=null,expectedDigest=null}={}){
    if(templateId===undefined||templateId===null)return null;
    if(!tplIdOk(templateId))fail(400,'ID templat pesan tidak valid.');
    if(!templatesEnabled())fail(503,'Katalog templat uji tidak aktif.');
    const snap=await tx.get(templatesCol(org).doc(templateId));
    const tpl=snap.data();
    const validStatus=tpl?.status==='active'||(allowArchived&&tpl?.status==='archived');
    if(!tpl||tpl.id!==templateId||tpl.organizationId!==org||tpl.kind!=='communication-template'||!validStatus
      ||!tpl.config||typeof tpl.config.body!=='string'||!['whatsapp','email','any'].includes(tpl.config.channel)
      ||!(tpl.config.channel==='any'||tpl.config.channel===channel)){
      fail(409,'Templat pesan tidak tersedia atau tidak sesuai kanal undangan.');
    }
    const digest=templateDigest(tpl.config);
    if(expectedRevision!==null&&tpl.revision!==expectedRevision){
      const contentUnchanged=allowArchived&&expectedDigest&&digest===expectedDigest;
      if(!contentUnchanged)fail(409,'Templat pesan sudah berubah. Muat ulang pratinjau atau ubah templat sebelum melanjutkan.');
    }else if(expectedDigest&&digest!==expectedDigest){
      fail(409,'Templat pesan sudah berubah. Muat ulang pratinjau atau ubah templat sebelum melanjutkan.');
    }
    return {...tpl,digest};
  }
  // Why invitations can only be read: the list tells the page, every write refuses.
  const closedBy=(event,at)=>!['draft','published'].includes(event.status)?'cancelled':at>=event.startAt?'started':null;
  const writable=(event,at)=>{if(closedBy(event,at))fail(409,'Pelayanan sudah dibatalkan atau dimulai.');};
  async function volunteer(tx,org,uid){
    const p=(await tx.get(col('msaVolunteers').doc(uid))).data();
    if(!p||p.uid!==uid||!p.organizationIds?.includes(org)||p.status!=='active'||p.consent?.contact!==true)ineligible();return p;
  }
  // Contact leaves the server only here, as a link for the staff member's own device.
  async function link(tx,org,event,uid,inv){
    const p=await volunteer(tx,org,uid),c=(await tx.get(col('msaVolunteerContacts').doc(uid))).data();
    const tpl=inv.templateId?await resolveTemplate(tx,org,inv.channel,inv.templateId,{
      allowArchived:true,
      expectedRevision:Number.isSafeInteger(inv.templateRevision)?inv.templateRevision:null,
      expectedDigest:typeof inv.templateDigest==='string'?inv.templateDigest:null
    }):null;
    const message=renderMessage(inv.messageKind,event,p.displayName,tpl?.config??null);
    if(inv.channel==='email'){if(!c?.email)fail(409,'Kontak Volunteer untuk kanal ini belum ada.');return 'mailto:'+c.email+'?subject='+encodeURIComponent(message.subject)+'&body='+encodeURIComponent(message.text);}
    if(!c?.whatsapp)fail(409,'Kontak Volunteer untuk kanal ini belum ada.');
    const digits=c.whatsapp.replace(/^\+?0|^(?=8)/,'62').replace(/^\+/,'');if(!/^[1-9][0-9]{6,19}$/.test(digits))fail(409,'Nomor WhatsApp Volunteer tidak valid.');
    return 'https://wa.me/'+digits+'?text='+encodeURIComponent(message.text);
  }
  async function mutate(actor,org,eventId,uid,value,action,orgPermissions,fn){
    enabled();if(!id(org)||!id(eventId)||!uidOk(uid))fail(400,'ID tidak valid.');const key=invitationId(org,eventId,uid);
    return db.runTransaction(async tx=>{
      const at=now();let {event}=await gate(tx,actor,org,eventId,at,orgPermissions);
      const receipt=col('msaInvitationReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,eventId,uid,action,stable(value)])),prior=(await tx.get(receipt)).data(),ref=col('msaInvitations').doc(key),old=(await tx.get(ref)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        ({event}=await gate(tx,actor,org,eventId,at,orgPermissions));
        // Replay rebuilds the link from current data and consent; the receipt never holds it.
        if(action==='open'){
          if(!old||old.organizationId!==org||old.eventId!==eventId||old.volunteerUid!==uid)denied();
          writable(event,at);
          if(old.revision!==prior.result.revision||old.messageStatus!=='opened-by-staff'||obsoleteReminder(old))fail(409,'Status undangan tidak mengizinkan aksi ini.');
          return {...prior.result,url:await link(tx,org,event,uid,old)};
        }
        return prior.result;
      }
      if(old&&(old.organizationId!==org||old.eventId!==eventId||old.volunteerUid!==uid))denied();
      if((old?.revision??0)!==value.expectedRevision)fail(409,'Undangan sudah berubah. Muat ulang sebelum mencoba lagi.');
      writable(event,at);
      const change=await fn(tx,old,event,at);
      if((old?.history?.length??0)>=50)fail(409,'Riwayat undangan penuh.');
      await gate(tx,actor,org,eventId,at,orgPermissions);enabled();if(!await actor.check())denied();
      const fields=change.fields,channel=fields.channel??old?.channel,messageKind=fields.messageKind??old?.messageKind,reminderCount=fields.reminderCount??old?.reminderCount??0;
      const nextTemplateId=Object.hasOwn(fields,'templateId')?fields.templateId:(old?.templateId??null);
      const entry={action,messageStatus:fields.messageStatus??old.messageStatus,invitationStatus:fields.invitationStatus??old.invitationStatus,channel,messageKind,reminderCount,...(nextTemplateId?{templateId:nextTemplateId}:{}),by:hash(actor.uid).slice(0,16),at,eventRevision:event.revision??null};
      const next={...(old??{}),...fields,id:key,organizationId:org,eventId,volunteerUid:uid,history:[...(old?.history??[]),entry],revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
      const result={updated:true,id:key,revision:next.revision};
      tx.set(ref,next);
      // Audit: facts only, never a note, message, link or contact.
      tx.create(col('msaInvitationAudit').doc(randomUUID()),{invitationId:key,eventId,organizationId:org,volunteerUid:uid,actorUid:actor.uid,at,action,channel:next.channel,previous:old?{messageStatus:old.messageStatus,invitationStatus:old.invitationStatus,...(old.templateId?{templateId:old.templateId}:{}),revision:old.revision}:null,next:{messageStatus:next.messageStatus,invitationStatus:next.invitationStatus,...(next.templateId?{templateId:next.templateId}:{}),revision:next.revision}});
      tx.create(receipt,{fingerprint,result});return change.url!==undefined?{...result,url:change.url}:result;
    });
  }
  const view=(inv,event,at,names,assignment,tplLabels,canReadTemplates)=>({id:inv.id,volunteerUid:inv.volunteerUid,displayName:names.get(inv.volunteerUid)??inv.volunteerUid,channel:inv.channel,messageKind:inv.messageKind,reminderCount:inv.reminderCount,...(canReadTemplates&&tplIdOk(inv.templateId)?{templateId:inv.templateId,...(tplLabels.get(inv.templateId)?{templateLabel:tplLabels.get(inv.templateId)}:{})}:{}),messageStatus:inv.messageStatus,invitationStatus:expiredStatus(inv,event,at),rsvp:inv.rsvp?{answer:inv.rsvp.answer,note:inv.rsvp.note,recordedAt:inv.rsvp.recordedAt,recordedByReference:hash(inv.rsvp.recordedBy).slice(0,16)}:null,assignment,attendance:'not-recorded',history:historyView(inv.history,{includeTemplate:canReadTemplates}),revision:inv.revision,updatedAt:inv.updatedAt});
  const channelOf=v=>{if(!channels.includes(v))fail(400,'Data undangan tidak valid.');return v;};
  return {
    enabled,
    async list(actor,org,eventId){enabled();return db.runTransaction(async tx=>{
      const at=now(),{event,canReadTemplates}=await gate(tx,actor,org,eventId,at),all=await rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',eventId)),team=await rows(tx,col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','==',eventId)),names=new Map(),assigned=new Map(),tplLabels=new Map();
      const tplIds=new Set();
      for(const inv of all){
        names.set(inv.volunteerUid,(await tx.get(col('msaVolunteers').doc(inv.volunteerUid))).data()?.displayName);
        const mine=team.filter(a=>a.uid===inv.volunteerUid&&a.resource.type==='event'&&['event-team','event-division','event-pic'].includes(a.type)).sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||(b.validFrom??0)-(a.validFrom??0))[0];
        assigned.set(inv.volunteerUid,mine?{id:mine.id,type:mine.type,status:mine.status}:null);
        if(canReadTemplates&&templatesEnabled()&&tplIdOk(inv.templateId))tplIds.add(inv.templateId);
      }
      for(const tid of tplIds){
        const raw=(await tx.get(templatesCol(org).doc(tid))).data();
        if(raw&&raw.id===tid&&raw.organizationId===org&&raw.kind==='communication-template'&&typeof raw.label==='string')tplLabels.set(tid,raw.label);
      }
      await gate(tx,actor,org,eventId,at);
      const invitations=all.map(inv=>view(inv,event,at,names,assigned.get(inv.volunteerUid),tplLabels,canReadTemplates)).sort((a,b)=>a.displayName.localeCompare(b.displayName,'id')||a.volunteerUid.localeCompare(b.volunteerUid)),counts={};
      for(const r of invitations)counts[r.invitationStatus]=(counts[r.invitationStatus]??0)+1;
      return {event:{id:event.id,name:event.name,startDate:event.startDate,closed:closedBy(event,at)},invitations,counts};
    });},
    async followUps(actor,org){enabled();if(!id(org))fail(400,'ID organisasi tidak valid.');return db.runTransaction(async tx=>{
      const at=now();if(!await actor.check()||!await provider(actor.uid))denied();
      const loadAuth=async()=>{
        const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:provider});
        if(o?.id!==org||o.status!=='active')denied();
        const orgAllowed=evaluate({...input,permission:'invitations:send'}).allowed;
        const programs=new Map(),programIds=[];
        if(!orgAllowed){
          const seen=new Set();
          for(const g of input.grants){
            if(g.scope?.type!=='program'||g.scope.organizationId!==org||!id(g.scope.programId)||seen.has(g.scope.programId))continue;
            seen.add(g.scope.programId);
            const p=(await tx.get(col('msaCorePrograms').doc(g.scope.programId))).data();
            programs.set(g.scope.programId,p);
            if(p?.id===g.scope.programId&&p.organizationId===org&&p.status==='active'&&evaluate({...input,resource:{type:'event',id:'_pending',organizationId:org,organization:input.resource.organization,programId:p.id,event:{id:'_pending',organizationId:org,programId:p.id},program:p},permission:'invitations:send'}).allowed){
              programIds.push(p.id);
            }
          }
          if(!programIds.length)denied();
        }
        return {input,orgAllowed,programs,programIds};
      };
      const {input,orgAllowed,programs,programIds}=await loadAuth();
      const since=jakartaDate(at-86400000),orgResource=input.resource;
      const canSendEvent=async ev=>{
        let program;
        if(ev.programId){
          if(!programs.has(ev.programId))programs.set(ev.programId,(await tx.get(col('msaCorePrograms').doc(ev.programId))).data());
          program=programs.get(ev.programId);
        }
        return evaluate({...input,resource:{type:'event',id:ev.id,organizationId:org,organization:orgResource.organization,programId:ev.programId??null,event:ev,program},permission:'invitations:send'}).allowed;
      };
      // Scan upcoming open events through existing (organizationId[, programId], status, startDate) composite indexes,
      // counting only authorized events toward the 25-event window and finishing the boundary startDate so same-day
      // earlier startAt events are never dropped and forbidden events never flip `more`.
      const scanQuery=async baseQuery=>{
        const picked=[];let cursor=null,cutoffDate=null;
        for(let step=0;step<EVENT_SCAN_MAX_BATCHES;step++){
          const paged=cursor&&typeof baseQuery.startAfter==='function'?baseQuery.startAfter(cursor):baseQuery;
          const snap=await tx.get(paged.limit(EVENT_SCAN_BATCH));
          for(const doc of snap.docs){
            const raw=doc.data();
            if(!raw||raw.id!==doc.id||raw.organizationId!==org||!['draft','published'].includes(raw.status)||!(at<raw.startAt))continue;
            if(cutoffDate&&raw.startDate>cutoffDate)return picked;
            if(await canSendEvent(raw)){
              picked.push(raw);
              if(!cutoffDate&&picked.length>MAX_FOLLOWUP_EVENTS)cutoffDate=raw.startDate;
            }
          }
          if(snap.docs.length<EVENT_SCAN_BATCH||typeof baseQuery.startAfter!=='function')break;
          cursor=snap.docs[snap.docs.length-1];
        }
        return picked;
      };
      const queries=orgAllowed
        ?['published','draft'].map(st=>col('msaServiceEvents').where('organizationId','==',org).where('status','==',st).where('startDate','>=',since))
        :programIds.flatMap(pid=>['published','draft'].map(st=>col('msaServiceEvents').where('organizationId','==',org).where('programId','==',pid).where('status','==',st).where('startDate','>=',since)));
      const scanned=await Promise.all(queries.map(scanQuery));
      const byId=new Map();
      for(const part of scanned){
        for(const ev of part)if(!byId.has(ev.id))byId.set(ev.id,ev);
      }
      const authorized=[...byId.values()].sort((a,b)=>(a.startAt??0)-(b.startAt??0)||a.id.localeCompare(b.id));
      const more=authorized.length>MAX_FOLLOWUP_EVENTS;
      const selected=authorized.slice(0,MAX_FOLLOWUP_EVENTS);
      const lists=await Promise.all(selected.map(ev=>rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',ev.id))));
      await loadAuth();if(!await actor.check())denied();
      const events=[];let grandTotal=0;
      for(let i=0;i<selected.length;i++){
        const ev=selected[i];
        let total=0,failed=0,awaitingReply=0,reminderDraft=0,reminderOpened=0,oldestUpdatedAt=Infinity;
        for(const inv of lists[i]){
          const kind=followUpKind(inv,ev,at);
          if(!kind)continue;
          total++;
          if(kind==='failed')failed++;
          else if(kind==='awaiting-reply')awaitingReply++;
          else if(kind==='reminder-draft')reminderDraft++;
          else if(kind==='reminder-opened')reminderOpened++;
          if(Number.isFinite(inv.updatedAt)&&inv.updatedAt<oldestUpdatedAt)oldestUpdatedAt=inv.updatedAt;
        }
        if(!total)continue;
        grandTotal+=total;
        events.push({
          eventId:ev.id,name:ev.name,startDate:ev.startDate,startTime:ev.startTime,timezone:ev.timezone,
          total,failed,awaitingReply,reminderDraft,reminderOpened,
          oldestUpdatedAt:Number.isFinite(oldestUpdatedAt)?oldestUpdatedAt:null,
          href:'/msa-invitations.html?org='+encodeURIComponent(org)+'&event='+encodeURIComponent(ev.id)+'&filter=follow',
          _startAt:ev.startAt??0
        });
      }
      events.sort((a,b)=>Number(b.failed>0)-Number(a.failed>0)||(a._startAt-b._startAt)||((a.oldestUpdatedAt??Infinity)-(b.oldestUpdatedAt??Infinity))||a.eventId.localeCompare(b.eventId));
      return {organizationId:org,total:grandTotal,eventCount:events.length,more,events:events.map(({_startAt,...row})=>row)};
    });},
    async candidates(actor,org,eventId){enabled();return db.runTransaction(async tx=>{
      const at=now();await gate(tx,actor,org,eventId,at,['volunteers:read']);
      const profiles=await rows(tx,col('msaVolunteers').where('organizationIds','array-contains',org)),invited=new Set((await rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',eventId))).map(r=>r.volunteerUid));
      await gate(tx,actor,org,eventId,at,['volunteers:read']);
      return {candidates:profiles.map(p=>{const reason=p.status!=='active'?'inactive':p.consent?.contact!==true?'consent':null;return {uid:p.uid,displayName:p.displayName,preferredChannel:p.preferredChannel,eligible:reason===null,reason,invited:invited.has(p.uid)};}).sort((a,b)=>a.displayName.localeCompare(b.displayName,'id')||a.uid.localeCompare(b.uid))};
    });},
    async templates(actor,org,eventId){enabled();return db.runTransaction(async tx=>{
      const at=now();await gate(tx,actor,org,eventId,at,['volunteers:read']);
      if(!templatesEnabled())return {enabled:false,templates:[]};
      const snap=await tx.get(templatesCol(org).limit(TEMPLATE_LIMIT+1));
      if(snap.size>TEMPLATE_LIMIT)fail(409,'Batas templat organisasi tercapai.');
      const list=snap.docs.map(d=>({id:d.id,raw:d.data()}))
        .filter(({id:docId,raw})=>raw&&raw.id===docId&&raw.organizationId===org&&raw.kind==='communication-template'&&raw.status==='active'&&raw.config&&['whatsapp','email','any'].includes(raw.config.channel)&&typeof raw.config.body==='string')
        .map(({raw})=>({
          id:raw.id,label:String(raw.label??''),description:String(raw.description??''),
          channel:raw.config.channel,hasSubject:Boolean(raw.config.subject),revision:raw.revision??1,order:raw.order??0
        }))
        .sort((a,b)=>a.order-b.order||a.label.localeCompare(b.label,'id-ID')||a.id.localeCompare(b.id))
        .map(({order,...row})=>row);
      await gate(tx,actor,org,eventId,at,['volunteers:read']);
      return {enabled:true,templates:list};
    });},
    async preview(actor,org,eventId,uid,{channel,templateId,kind:requestedKind}={}){enabled();channelOf(channel);if(!uidOk(uid))fail(400,'Data undangan tidak valid.');
      if(requestedKind!==undefined&&!['invitation','reminder'].includes(requestedKind))fail(400,'Data undangan tidak valid.');
      if(templateId!==undefined&&!tplIdOk(templateId))fail(400,'ID templat pesan tidak valid.');
      return db.runTransaction(async tx=>{
      const at=now(),{event}=await gate(tx,actor,org,eventId,at,['volunteers:read']),p=await volunteer(tx,org,uid),inv=(await tx.get(col('msaInvitations').doc(invitationId(org,eventId,uid)))).data(),kind=requestedKind??inv?.messageKind??'invitation';
      const tpl=templateId!==undefined?await resolveTemplate(tx,org,channel,templateId,{allowArchived:false}):null;
      const message=renderMessage(kind,event,p.displayName,tpl?.config??null);
      await gate(tx,actor,org,eventId,at,['volunteers:read']);
      return {templateVersion:tpl?'org-template-v'+tpl.revision:TEMPLATE_VERSION,...(tpl?{templateId:tpl.id,templateLabel:tpl.label,templateRevision:tpl.revision}:{}),kind,channel,...(channel==='email'?{subject:message.subject}:{}),text:message.text,recipient:{uid,displayName:p.displayName}};
    });},
    async save(actor,org,eventId,uid,value){enabled();coreMutationInput(value,['action','channel','answer','note','templateId','templateRevision']);
      const {action}=value,used={create:['channel','templateId','templateRevision'],'mark-sent':[],'mark-failed':[],remind:['channel','templateId','templateRevision'],'set-template':['templateId','templateRevision'],rsvp:['answer','note']}[Object.hasOwn({create:1,'mark-sent':1,'mark-failed':1,remind:1,'set-template':1,rsvp:1},action??'')?action:''];
      const hasTpl=value.templateId!==undefined,hasTplRev=value.templateRevision!==undefined;
      if(!used||['channel','answer','note','templateId','templateRevision'].some(k=>value[k]!==undefined&&!used.includes(k))
        ||hasTpl&&!tplIdOk(value.templateId)||hasTplRev&&(!hasTpl||!Number.isSafeInteger(value.templateRevision)||value.templateRevision<1)
        ||hasTpl&&!hasTplRev
        ||action==='create'&&!channels.includes(value.channel)||action==='remind'&&value.channel!==undefined&&!channels.includes(value.channel)
        ||action==='rsvp'&&(!answers.includes(value.answer)||value.note!==undefined&&!text(value.note,0,300)))fail(400,'Data undangan tidak valid.');
      const wrong=()=>fail(409,'Status undangan tidak mengizinkan aksi ini.');
      return mutate(actor,org,eventId,uid,value,action,['create','remind','set-template'].includes(action)?['volunteers:read']:[],async(tx,old,event,at)=>{
        if(action==='create'){
          if(old)fail(409,'Undangan untuk Volunteer ini sudah ada.');
          const p=await volunteer(tx,org,uid);if((await rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',eventId))).length>=200)fail(409,'Batas undangan per pelayanan tercapai.');
          const tpl=hasTpl?await resolveTemplate(tx,org,value.channel,value.templateId,{allowArchived:false,expectedRevision:value.templateRevision}):null;
          if(tpl)renderMessage('invitation',event,p.displayName,tpl.config);
          return {fields:{channel:value.channel,messageKind:'invitation',reminderCount:0,messageStatus:'draft',invitationStatus:'pending',rsvp:null,...(tpl?{templateId:tpl.id,templateRevision:tpl.revision,templateDigest:tpl.digest}:{})}};
        }
        if(!old)fail(409,'Undangan belum dibuat.');
        if(action==='mark-sent'){if(old.messageStatus!=='opened-by-staff')wrong();return {fields:{messageStatus:'marked-sent'}};}
        if(action==='mark-failed'){if(!['opened-by-staff','marked-sent'].includes(old.messageStatus))wrong();return {fields:{messageStatus:'failed'}};}
        if(action==='remind'){
          if(!['pending','tentative'].includes(old.invitationStatus)||!['marked-sent','failed'].includes(old.messageStatus))wrong();
          const p=await volunteer(tx,org,uid),nextChannel=value.channel??old.channel;
          const tpl=hasTpl?await resolveTemplate(tx,org,nextChannel,value.templateId,{allowArchived:false,expectedRevision:value.templateRevision}):null;
          if(tpl)renderMessage('reminder',event,p.displayName,tpl.config);
          return {fields:{messageKind:'reminder',messageStatus:'draft',reminderCount:old.reminderCount+1,channel:nextChannel,templateId:tpl?tpl.id:null,templateRevision:tpl?tpl.revision:null,templateDigest:tpl?tpl.digest:null}};
        }
        if(action==='set-template'){
          if(!['draft','failed'].includes(old.messageStatus)||obsoleteReminder(old))wrong();
          const p=await volunteer(tx,org,uid);
          const tpl=hasTpl?await resolveTemplate(tx,org,old.channel,value.templateId,{allowArchived:false,expectedRevision:value.templateRevision}):null;
          if(tpl)renderMessage(old.messageKind,event,p.displayName,tpl.config);
          return {fields:{templateId:tpl?tpl.id:null,templateRevision:tpl?tpl.revision:null,templateDigest:tpl?tpl.digest:null}};
        }
        return {fields:{invitationStatus:value.answer,rsvp:{answer:value.answer,note:(value.note??'').trim(),recordedAt:at,recordedBy:actor.uid,via:'staff'}}};
      });
    },
    async open(actor,org,eventId,uid,value){enabled();coreMutationInput(value,[]);
      return mutate(actor,org,eventId,uid,value,'open',['volunteers:read','volunteer-contact:read'],async(tx,old,event)=>{
        if(!old)fail(409,'Undangan belum dibuat.');
        if(!['draft','opened-by-staff','failed'].includes(old.messageStatus)||obsoleteReminder(old))fail(409,'Status undangan tidak mengizinkan aksi ini.');
        return {fields:{messageStatus:'opened-by-staff'},url:await link(tx,org,event,uid,old)};
      });
    }
  };
}

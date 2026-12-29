import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput,authProvider} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';

// 2E: undangan manual per pelayanan + relawan. MSA tidak mengirim pesan: staf membuka tautan wa.me/mailto di perangkatnya sendiri.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const uidOk=v=>typeof v==='string'&&/^[-\w]{1,128}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses undangan ditolak.');
const channels=['whatsapp','email'],answers=['accepted','declined','tentative'],zones={'Asia/Jakarta':'WIB','Asia/Makassar':'WITA','Asia/Jayapura':'WIT'};
const historyActions=new Set(['create','open','mark-sent','mark-failed','remind','rsvp']);
const messageStatuses=new Set(['draft','opened-by-staff','marked-sent','failed']);
const invitationStatuses=new Set(['pending','accepted','declined','tentative']);
const obsoleteReminder=inv=>inv?.messageKind==='reminder'&&!['pending','tentative'].includes(inv.invitationStatus);
const historyView=list=>Array.isArray(list)?list
  .filter(e=>e&&typeof e==='object'&&historyActions.has(e.action)&&Number.isFinite(e.at))
  .slice(-50)
  .map(e=>({
    action:e.action,
    messageStatus:messageStatuses.has(e.messageStatus)?e.messageStatus:null,
    invitationStatus:invitationStatuses.has(e.invitationStatus)?e.invitationStatus:null,
    ...(channels.includes(e.channel)?{channel:e.channel}:{}),
    ...(e.messageKind==='invitation'||e.messageKind==='reminder'?{messageKind:e.messageKind}:{}),
    ...(Number.isSafeInteger(e.reminderCount)&&e.reminderCount>0?{reminderCount:e.reminderCount}:{}),
    at:e.at
  })):[];
const TEMPLATE_VERSION='server-v1';
const templates={
  invitation:{body:'Halo {nama}, kami mengundang Anda melayani di {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon balas pesan ini dengan Bersedia, Tidak bisa, atau Mungkin. Terima kasih.',subject:'Undangan pelayanan: {pelayanan}'},
  reminder:{body:'Halo {nama}, pengingat untuk {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon kabari kami apakah Anda bersedia. Terima kasih.',subject:'Pengingat pelayanan: {pelayanan}'}
};
export function renderMessage(kind,event,name){
  const date=new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:event.timezone}).format(new Date(event.startAt));
  const values={nama:name,pelayanan:event.name,tanggal:date,jam:event.startTime+' '+(zones[event.timezone]??''),lokasi:event.venue},fill=s=>s.replace(/\{(\w+)\}/g,(_,k)=>values[k]??'').replace(/ +/g,' ').trim();
  return {text:fill(templates[kind].body),subject:fill(templates[kind].subject)};
}
export const expiredStatus=(inv,event,at)=>['pending','tentative'].includes(inv.invitationStatus)&&at>=event.startAt?'expired':inv.invitationStatus;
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
    return event;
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
    const p=await volunteer(tx,org,uid),c=(await tx.get(col('msaVolunteerContacts').doc(uid))).data(),message=renderMessage(inv.messageKind,event,p.displayName);
    if(inv.channel==='email'){if(!c?.email)fail(409,'Kontak Volunteer untuk kanal ini belum ada.');return 'mailto:'+c.email+'?subject='+encodeURIComponent(message.subject)+'&body='+encodeURIComponent(message.text);}
    if(!c?.whatsapp)fail(409,'Kontak Volunteer untuk kanal ini belum ada.');
    const digits=c.whatsapp.replace(/^\+?0|^(?=8)/,'62').replace(/^\+/,'');if(!/^[1-9][0-9]{6,19}$/.test(digits))fail(409,'Nomor WhatsApp Volunteer tidak valid.');
    return 'https://wa.me/'+digits+'?text='+encodeURIComponent(message.text);
  }
  async function mutate(actor,org,eventId,uid,value,action,orgPermissions,fn){
    enabled();if(!id(org)||!id(eventId)||!uidOk(uid))fail(400,'ID tidak valid.');const key=invitationId(org,eventId,uid);
    return db.runTransaction(async tx=>{
      const at=now();let event=await gate(tx,actor,org,eventId,at,orgPermissions);
      const receipt=col('msaInvitationReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,eventId,uid,action,stable(value)])),prior=(await tx.get(receipt)).data(),ref=col('msaInvitations').doc(key),old=(await tx.get(ref)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        event=await gate(tx,actor,org,eventId,at,orgPermissions);
        // Replay rebuilds the link from current data and consent; the receipt never holds it.
        if(action==='open'){
          if(!old)denied();
          writable(event,at);
          if(obsoleteReminder(old))fail(409,'Status undangan tidak mengizinkan aksi ini.');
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
      const entry={action,messageStatus:fields.messageStatus??old.messageStatus,invitationStatus:fields.invitationStatus??old.invitationStatus,channel,messageKind,reminderCount,by:hash(actor.uid).slice(0,16),at,eventRevision:event.revision??null};
      const next={...(old??{}),...fields,id:key,organizationId:org,eventId,volunteerUid:uid,history:[...(old?.history??[]),entry],revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
      const result={updated:true,id:key,revision:next.revision};
      tx.set(ref,next);
      // Audit: facts only, never a note, message, link or contact.
      tx.create(col('msaInvitationAudit').doc(randomUUID()),{invitationId:key,eventId,organizationId:org,volunteerUid:uid,actorUid:actor.uid,at,action,channel:next.channel,previous:old?{messageStatus:old.messageStatus,invitationStatus:old.invitationStatus,revision:old.revision}:null,next:{messageStatus:next.messageStatus,invitationStatus:next.invitationStatus,revision:next.revision}});
      tx.create(receipt,{fingerprint,result});return change.url!==undefined?{...result,url:change.url}:result;
    });
  }
  const view=(inv,event,at,names,assignment)=>({id:inv.id,volunteerUid:inv.volunteerUid,displayName:names.get(inv.volunteerUid)??inv.volunteerUid,channel:inv.channel,messageKind:inv.messageKind,reminderCount:inv.reminderCount,messageStatus:inv.messageStatus,invitationStatus:expiredStatus(inv,event,at),rsvp:inv.rsvp?{answer:inv.rsvp.answer,note:inv.rsvp.note,recordedAt:inv.rsvp.recordedAt,recordedByReference:hash(inv.rsvp.recordedBy).slice(0,16)}:null,assignment,attendance:'not-recorded',history:historyView(inv.history),revision:inv.revision,updatedAt:inv.updatedAt});
  const channelOf=v=>{if(!channels.includes(v))fail(400,'Data undangan tidak valid.');return v;};
  return {
    enabled,
    async list(actor,org,eventId){enabled();return db.runTransaction(async tx=>{
      const at=now(),event=await gate(tx,actor,org,eventId,at),all=await rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',eventId)),team=await rows(tx,col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','==',eventId)),names=new Map(),assigned=new Map();
      for(const inv of all){
        names.set(inv.volunteerUid,(await tx.get(col('msaVolunteers').doc(inv.volunteerUid))).data()?.displayName);
        const mine=team.filter(a=>a.uid===inv.volunteerUid&&a.resource.type==='event'&&['event-team','event-division','event-pic'].includes(a.type)).sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||(b.validFrom??0)-(a.validFrom??0))[0];
        assigned.set(inv.volunteerUid,mine?{id:mine.id,type:mine.type,status:mine.status}:null);
      }
      await gate(tx,actor,org,eventId,at);
      const invitations=all.map(inv=>view(inv,event,at,names,assigned.get(inv.volunteerUid))).sort((a,b)=>a.displayName.localeCompare(b.displayName,'id')||a.volunteerUid.localeCompare(b.volunteerUid)),counts={};
      for(const r of invitations)counts[r.invitationStatus]=(counts[r.invitationStatus]??0)+1;
      return {event:{id:event.id,name:event.name,startDate:event.startDate,closed:closedBy(event,at)},invitations,counts};
    });},
    async candidates(actor,org,eventId){enabled();return db.runTransaction(async tx=>{
      const at=now();await gate(tx,actor,org,eventId,at,['volunteers:read']);
      const profiles=await rows(tx,col('msaVolunteers').where('organizationIds','array-contains',org)),invited=new Set((await rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',eventId))).map(r=>r.volunteerUid));
      await gate(tx,actor,org,eventId,at,['volunteers:read']);
      return {candidates:profiles.map(p=>{const reason=p.status!=='active'?'inactive':p.consent?.contact!==true?'consent':null;return {uid:p.uid,displayName:p.displayName,preferredChannel:p.preferredChannel,eligible:reason===null,reason,invited:invited.has(p.uid)};}).sort((a,b)=>a.displayName.localeCompare(b.displayName,'id')||a.uid.localeCompare(b.uid))};
    });},
    async preview(actor,org,eventId,uid,{channel}={}){enabled();channelOf(channel);if(!uidOk(uid))fail(400,'Data undangan tidak valid.');return db.runTransaction(async tx=>{
      const at=now(),event=await gate(tx,actor,org,eventId,at,['volunteers:read']),p=await volunteer(tx,org,uid),inv=(await tx.get(col('msaInvitations').doc(invitationId(org,eventId,uid)))).data(),kind=inv?.messageKind??'invitation',message=renderMessage(kind,event,p.displayName);
      await gate(tx,actor,org,eventId,at,['volunteers:read']);
      return {templateVersion:TEMPLATE_VERSION,kind,channel,...(channel==='email'?{subject:message.subject}:{}),text:message.text,recipient:{uid,displayName:p.displayName}};
    });},
    async save(actor,org,eventId,uid,value){enabled();coreMutationInput(value,['action','channel','answer','note']);
      const {action}=value,used={create:['channel'],'mark-sent':[],'mark-failed':[],remind:['channel'],rsvp:['answer','note']}[Object.hasOwn({create:1,'mark-sent':1,'mark-failed':1,remind:1,rsvp:1},action??'')?action:''];
      if(!used||['channel','answer','note'].some(k=>value[k]!==undefined&&!used.includes(k))||action==='create'&&!channels.includes(value.channel)||action==='remind'&&value.channel!==undefined&&!channels.includes(value.channel)||action==='rsvp'&&(!answers.includes(value.answer)||value.note!==undefined&&!text(value.note,0,300)))fail(400,'Data undangan tidak valid.');
      const wrong=()=>fail(409,'Status undangan tidak mengizinkan aksi ini.');
      return mutate(actor,org,eventId,uid,value,action,['create','remind'].includes(action)?['volunteers:read']:[],async(tx,old,event,at)=>{
        if(action==='create'){
          if(old)fail(409,'Undangan untuk Volunteer ini sudah ada.');
          await volunteer(tx,org,uid);if((await rows(tx,col('msaInvitations').where('organizationId','==',org).where('eventId','==',eventId))).length>=200)fail(409,'Batas undangan per pelayanan tercapai.');
          return {fields:{channel:value.channel,messageKind:'invitation',reminderCount:0,messageStatus:'draft',invitationStatus:'pending',rsvp:null}};
        }
        if(!old)fail(409,'Undangan belum dibuat.');
        if(action==='mark-sent'){if(old.messageStatus!=='opened-by-staff')wrong();return {fields:{messageStatus:'marked-sent'}};}
        if(action==='mark-failed'){if(!['opened-by-staff','marked-sent'].includes(old.messageStatus))wrong();return {fields:{messageStatus:'failed'}};}
        if(action==='remind'){
          if(!['pending','tentative'].includes(old.invitationStatus)||!['marked-sent','failed'].includes(old.messageStatus))wrong();
          await volunteer(tx,org,uid);return {fields:{messageKind:'reminder',messageStatus:'draft',reminderCount:old.reminderCount+1,channel:value.channel??old.channel}};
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

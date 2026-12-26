import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput,authProvider,serviceLimit} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate,hasOrganizationSource} from './msa-authz.mjs';
import {expiredStatus} from './msa-invitations.mjs';

// 2DR: direktori relawan per organisasi (satu profil per pasangan organisasi-akun) dengan kontak terpisah.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const uidOk=v=>typeof v==='string'&&/^[-\w]{1,128}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const normalized=v=>String(v).normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses direktori Volunteer ditolak.');
const channels=['whatsapp','email','none'];
const tags=v=>Array.isArray(v)&&v.length<=20&&v.every(t=>text(t,1,60))&&new Set(v.map(t=>t.trim())).size===v.length;
const listView=r=>({id:r.id,uid:r.uid,displayName:r.displayName,status:r.status,interests:r.interests,skills:r.skills,preferredChannel:r.preferredChannel,contactAllowed:r.consent?.contact===true,revision:r.revision,updatedAt:r.updatedAt});
const assignmentView=a=>Object.fromEntries(['id','type','resource','validFrom','validUntil','status'].filter(k=>a[k]!==undefined).map(k=>[k,a[k]]));

export function createMsaVolunteers({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),provider=authProvider(auth);
  const enabled=()=>{assertLocal();if(!m3Enabled(root))fail(503,'Direktori Volunteer uji tidak aktif.');core.enabled();};
  async function rows(tx,q,max=200){const r=await tx.get(q.limit(max+1));if(r.size>max)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');return r.docs.map(d=>({...d.data(),id:d.id}));}
  async function context(tx,actor,org,at){
    enabled();if(!id(org)||!await actor.check()||!await provider(actor.uid))denied();
    return (await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:provider})).input;
  }
  async function access(tx,actor,org,permission,at){const input=await context(tx,actor,org,at);if(!evaluate({...input,permission}).allowed)denied();return input;}
  // Same eligibility as assignment recipients: active, verified account with an active source in this organization.
  async function target(tx,uid,org,at){
    if(!uidOk(uid))fail(400,'Akun Volunteer tidak valid.');
    let s;try{s=await core.authority.subject(tx,uid);}catch(e){if(e.status===403)fail(403,'Volunteer harus akun aktif dengan identitas terverifikasi.');throw e;}
    if(!await provider(uid))fail(403,'Akun Volunteer tidak aktif.');
    const as={uid,revision:s.accountRevision,check:()=>provider(uid)},input=await context(tx,as,org,at);
    let sourced=hasOrganizationSource(input);
    if(!sourced)for(const g of input.grants.filter(g=>g.scope?.type==='program'&&g.scope.organizationId===org)){
      const program=(await tx.get(col('msaCorePrograms').doc(g.scope.programId))).data();
      if(program?.id===g.scope.programId&&program.organizationId===org&&program.status==='active'&&hasOrganizationSource({...input,resource:{...input.resource,type:'program',id:program.id,program}})){sourced=true;break;}
    }
    if(!sourced)fail(403,'Volunteer belum mempunyai sumber aktif di organisasi ini.');
    return s;
  }
  const account=async(tx,uid)=>(await tx.get(col('msaAccounts').doc(uid))).data();
  const nameOf=(a,fallback)=>a?.fullName??a?.username??fallback;
  async function mutate(actor,org,collection,uid,value,permissions,prepare,{contact=false}={}){
    enabled();if(!id(org)||!uidOk(uid))fail(400,'ID tidak valid.');const key=uid;
    return db.runTransaction(async tx=>{
      const at=now(),authorize=async()=>{for(const p of permissions)await access(tx,actor,org,p,at);};
      await authorize();
      const receipt=col('msaVolunteerReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,collection,key,stable(value)])),prior=(await tx.get(receipt)).data();
      if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await authorize();return prior.result;}
      const ref=col(collection).doc(key),old=(await tx.get(ref)).data();
      if(old&&old.uid!==uid)denied();
      const change=await prepare(tx,old,at);
      // A join (profile exists, not yet listed here) is blind to the profile's revision and changes nothing but the organization list.
      if(!change.join&&(old?.revision??0)!==value.expectedRevision)fail(409,'Data sudah berubah. Muat ulang sebelum mencoba lagi.');
      const next={...(old??{}),...change.fields,id:key,uid,revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
      await authorize();enabled();if(!await actor.check())denied();
      const result={updated:true,id:key,revision:next.revision,...(change.join?{joined:true}:{})};
      tx.set(ref,next);
      // Contact audits keep facts only: no number, e-mail or free-text reason.
      const audit=contact?{previousRevision:old?.revision??0,revision:next.revision,hasWhatsapp:!!next.whatsapp,hasEmail:!!next.email}:{reason:value.reason.trim(),previous:old??null,next};
      tx.create(col('msaVolunteerAudit').doc(randomUUID()),{collection,targetId:key,organizationId:org,actorUid:actor.uid,at,...audit});
      tx.create(receipt,{fingerprint,result});return result;
    });
  }
  async function profile(tx,org,uid){
    if(!uidOk(uid))fail(400,'Akun Volunteer tidak valid.');
    const r=(await tx.get(col('msaVolunteers').doc(uid))).data();if(!r||r.uid!==uid||!r.organizationIds?.includes(org))denied();return r;
  }
  return {
    enabled,
    // 5A D2 (user decision 16 Dec): month counts of team and division assignments for the organization report. Never uids or names.
    async aggregate(actor,org,filter={}){enabled();
      if(Object.keys(filter).length!==1||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Filter rangkuman Volunteer tidak valid.');
      return db.runTransaction(async tx=>{const at=now();
        // D4: leaders read these counts through reports:organization:read; volunteer rows stay closed to them.
        const check=async()=>{try{await access(tx,actor,org,'volunteers:read',at);}catch(e){if(e.status!==403)throw e;await access(tx,actor,org,'reports:organization:read',at);}};
        await check();
        const keys=(await rows(tx,col('msaServiceEvents').where('organizationId','==',org),serviceLimit)).filter(e=>e.status!=='cancelled'&&e.startDate?.startsWith(filter.month)).map(e=>e.id),duties=[];
        for(let i=0;i<keys.length;i+=30)duties.push(rows(tx,col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','in',keys.slice(i,i+30)),30*200));
        const inMonth=(await Promise.all(duties)).flat().filter(a=>(a.type==='event-team'||a.type==='event-division')&&a.resource?.type==='event'&&a.status!=='revoked');
        await check();
        return {month:filter.month,distinct:new Set(inMonth.map(a=>a.uid)).size,slots:inMonth.length,events:new Set(inMonth.map(a=>a.resource.id)).size};
      });
    },
    async list(actor,org,filter={}){enabled();
      if(!filter||Object.keys(filter).some(k=>!['q','status','interest','channel'].includes(k))||Object.values(filter).some(v=>!text(v,0,120))||filter.status&&!['active','inactive'].includes(filter.status)||filter.channel&&!channels.includes(filter.channel))fail(400,'Parameter Volunteer tidak valid.');
      return db.runTransaction(async tx=>{const at=now();await access(tx,actor,org,'volunteers:read',at);
        const all=await rows(tx,col('msaVolunteers').where('organizationIds','array-contains',org));const input=await access(tx,actor,org,'volunteers:read',at);
        return {activeCount:all.filter(r=>r.status==='active').length,canWrite:evaluate({...input,permission:'volunteers:write'}).allowed,volunteers:all.filter(r=>(!filter.q||normalized(r.displayName).includes(normalized(filter.q)))&&(!filter.status||r.status===filter.status)&&(!filter.channel||r.preferredChannel===filter.channel)&&(!filter.interest||r.interests.some(i=>normalized(i)===normalized(filter.interest)))).map(listView).sort((a,b)=>a.displayName.localeCompare(b.displayName,'id')||a.uid.localeCompare(b.uid))};
      });
    },
    async detail(actor,org,uid){enabled();return db.runTransaction(async tx=>{
      const at=now();await access(tx,actor,org,'volunteers:read',at);const r=await profile(tx,org,uid),assigned=await rows(tx,col('msaAssignments').where('uid','==',uid).where('resource.organizationId','==',org),serviceLimit);
      // 2E: read-only invitation summary (no message text, note or contact); "expired" is derived from the event start.
      const invited=(await rows(tx,col('msaInvitations').where('volunteerUid','==',uid))).filter(i=>i.organizationId===org).sort((a,b)=>b.updatedAt-a.updatedAt);
      const docs=async(name,ids)=>{const keys=[...new Set(ids)].filter(k=>id(k)),found=keys.length?await tx.getAll(...keys.map(k=>col(name).doc(k))):[];return new Map(keys.map((k,i)=>[k,found[i].data()]));};
      const held=type=>assigned.filter(a=>a.resource.type===type).map(a=>a.resource.id);
      const events=await docs('msaServiceEvents',[...held('event'),...invited.map(i=>i.eventId)]),programs=await docs('msaCorePrograms',[...held('program'),...[...events.values()].map(e=>e?.programId)]);
      const input=await access(tx,actor,org,'volunteers:read',at);
      // A name or date appears only for a reader who may see it elsewhere: in the service list, the invitations or the program list.
      const may=(permission,resource)=>evaluate({...input,permission,resource:{...input.resource,...resource}}).allowed;
      // Those two lists need the permission for the whole organization; the second check keeps a restriction on one program.
      const lists=may('organization:read')&&may('events:read'),programLists=may('programs:read');
      // An archived program still names its own history; restrictions on it keep working.
      const program=key=>programs.get(key)&&{...programs.get(key),status:'active'};
      const service=key=>{const event=events.get(key),on={type:'event',id:key,event,programId:event?.programId,program:program(event?.programId)};return may('invitations:send',on)||lists&&may('events:read',on)?{name:event.name,date:event.startDate}:{};};
      const programName=key=>programLists&&may('programs:read',{type:'program',id:key,program:program(key)})?programs.get(key).name:undefined;
      const about=({type,id})=>type==='event'?service(id):type==='program'?{name:programName(id)}:{};
      const invitations=invited.map(inv=>{const {name:eventName,date:eventDate}=service(inv.eventId);return {id:inv.id,eventId:inv.eventId,eventName,eventDate,channel:inv.channel,messageStatus:inv.messageStatus,invitationStatus:events.get(inv.eventId)?expiredStatus(inv,events.get(inv.eventId),at):inv.invitationStatus,updatedAt:inv.updatedAt};});
      return {canWrite:evaluate({...input,permission:'volunteers:write'}).allowed,volunteer:{...listView(r),consent:{contact:r.consent.contact,note:r.consent.note,recordedAt:r.consent.recordedAt,recordedByReference:hash(r.consent.recordedBy).slice(0,16)},createdAt:r.createdAt},assignments:assigned.sort((a,b)=>(b.validFrom??0)-(a.validFrom??0)).map(a=>({...assignmentView(a),...about(a.resource)})),invitations};
    });},
    async candidates(actor,org,{q=''}={}){enabled();if(!text(q,2,120))fail(400,'Isi pencarian minimal dua karakter.');
      return db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,'volunteers:write',at);
        const accounts=await rows(tx,col('msaAccounts')),profiled=new Set((await rows(tx,col('msaVolunteers').where('organizationIds','array-contains',org))).map(r=>r.uid)),result=[],needle=q.trim().toLocaleLowerCase('id-ID');
        for(const a of accounts){
          if(profiled.has(a.uid)||![a.username,a.fullName].some(s=>typeof s==='string'&&s.toLocaleLowerCase('id-ID').includes(needle)))continue;
          try{await target(tx,a.uid,org,at);result.push({uid:a.uid,displayName:nameOf(a,a.uid),hasProfile:!!(await tx.get(col('msaVolunteers').doc(a.uid))).data()});}catch(e){if(e.status!==403)throw e;}
          if(result.length===20)break;
        }
        await access(tx,actor,org,'volunteers:write',at);return {accounts:result};
      });
    },
    async save(actor,org,uid,value){enabled();coreMutationInput(value,['status','interests','skills','preferredChannel','consent','listedHere']);
      const consent=value.consent,listed=value.listedHere??true;
      if(typeof listed!=='boolean'||!['active','inactive'].includes(value.status)||!tags(value.interests)||!tags(value.skills)||!channels.includes(value.preferredChannel)||!consent||typeof consent!=='object'||Array.isArray(consent)||Object.keys(consent).some(k=>!['contact','note'].includes(k))||typeof consent.contact!=='boolean'||consent.note!==undefined&&!text(consent.note,0,300))fail(400,'Data Volunteer tidak valid.');
      return mutate(actor,org,'msaVolunteers',uid,value,['volunteers:write'],async(tx,old,at)=>{
        const listedNow=!!old?.organizationIds?.includes(org),orgIds=new Set(old?.organizationIds??[]);
        if(!old&&!listed)fail(400,'Volunteer baru harus didaftarkan di organisasi ini.');
        if(!old||!listedNow||value.status==='active'&&old.status!=='active')await target(tx,uid,org,at);
        if(!listedNow&&listed&&(await rows(tx,col('msaVolunteers').where('organizationIds','array-contains',org))).length>=200)fail(409,'Batas Volunteer pilot tercapai.');
        // Join: the profile is shared, so another organization's data is never overwritten; only this organization is added.
        if(old&&!listedNow){
          if(!listed||value.expectedRevision!==0)fail(409,'Volunteer belum terdaftar di organisasi ini. Daftarkan dahulu (revisi 0).');
          return {join:true,fields:{organizationIds:[...orgIds,org]}};
        }
        if(listed)orgIds.add(org);else orgIds.delete(org);
        const note=(consent.note??'').trim(),changed=!old||old.consent.contact!==consent.contact||old.consent.note!==note;
        return {fields:{organizationIds:[...orgIds],displayName:nameOf(await account(tx,uid),old?.displayName??uid),status:value.status,interests:value.interests.map(t=>t.trim()),skills:value.skills.map(t=>t.trim()),preferredChannel:value.preferredChannel,consent:changed?{contact:consent.contact,note,recordedAt:at,recordedBy:actor.uid}:old.consent}};
      });
    },
    async contact(actor,org,uid){enabled();return db.runTransaction(async tx=>{
      const at=now();await access(tx,actor,org,'volunteer-contact:read',at);await profile(tx,org,uid);
      const c=(await tx.get(col('msaVolunteerContacts').doc(uid))).data();await access(tx,actor,org,'volunteer-contact:read',at);
      return {contact:{uid,whatsapp:c?.whatsapp??'',email:c?.email??'',revision:c?.revision??0}};
    });},
    async saveContact(actor,org,uid,value){enabled();coreMutationInput(value,['whatsapp','email']);
      if(!text(value.whatsapp??'',0,24)||value.whatsapp&&!/^\+?[0-9]{7,20}$/.test(value.whatsapp)||!text(value.email??'',0,180)||value.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))fail(400,'Kontak Volunteer tidak valid.');
      return mutate(actor,org,'msaVolunteerContacts',uid,value,['volunteers:write','volunteer-contact:read'],async tx=>{await profile(tx,org,uid);return {fields:{whatsapp:value.whatsapp??'',email:value.email??''}};},{contact:true});
    }
  };
}

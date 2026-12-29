import {randomUUID} from 'node:crypto';
import {hash,fail,personNames} from './msa-accounts.mjs';
import {accountDutyLimit,coreMembershipId,coreMutationInput,authProvider,serviceLimit} from './msa-core.mjs';
import {validRosterScope} from './access-control.mjs';
import {defaultMentorAt} from '../assignments.js';

// Provisional trusted grants only; lifecycle powers require their own gate.
export const eventPermissions=Object.freeze(['events:read','events:create','events:edit','events:pic']);
export const calendarPermissions=Object.freeze(['events:calendar:read','events:publish','events:cancel']);
export const eventTimezones=Object.freeze({'Asia/Jakarta':7,'Asia/Makassar':8,'Asia/Jayapura':9});
// Long lists open at what comes next: from yesterday on in date order, then the past from the most recent one back.
export function nextFirst(rows,at){
  const sorted=[...rows].sort((a,b)=>(a.startAt??0)-(b.startAt??0)||a.id.localeCompare(b.id)),next=sorted.filter(r=>r.startAt>=at-86400000);
  return [...next,...sorted.slice(0,sorted.length-next.length).reverse()];
}
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const clean=(v,max)=>typeof v==='string'&&v.trim().length>=2&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
// Display name only (never profile or phone); falls back to the masked membership ID when the membership or account is gone.
export async function picName(tx,root,id){if(!id)return null;const m=(await tx.get(root.collection('msaCoreMemberships').doc(id))).data(),a=m?.uid&&(await tx.get(root.collection('msaAccounts').doc(m.uid))).data();return a?.fullName??a?.username??'Anggota '+id.slice(0,8);}
export function eventDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2000-01-01'||value>'2100-12-31'||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)fail(400,'Tanggal pelayanan tidak valid (2000–2100).');return value;
}
// 2B optional fields: only keys present in the request are returned, so a save without them leaves the stored values untouched.
const extraKeys=['partnerId','partnerContactId','theme','storyIds','activityType','targetChildren','targetAdults','childrenServed','adultsServed','notes','evaluation','followUp','documentationUrl','timeNotes','groupIds','contentType'];
// Optional Kelompok link (P4); off by default, so a request with groupIds is rejected until the flag is on.
const groupsOn=()=>process.env.ABC_MSA_EVENT_GROUPS==='1';
// Paket 4, user decision 18 Dec 2026: services are not split ABC/Yayasan; they differ by content type (Kristen or umum).
export const CONTENT_TYPES=Object.freeze(['kristen','umum']);
export const contentTypesOn=()=>process.env.ABC_MSA_EVENT_CONTENT_TYPE==='1';
const note=(v,max)=>typeof v==='string'&&v.length<=max&&!/[^\P{Cc}\n\r\t]|[\p{Cf}\p{Cs}]/u.test(v);
function extraInput(value){
  const out={},bad=()=>fail(400,'Data tambahan pelayanan tidak valid.'),blank=v=>v===null||v==='';
  for(const [k,max,multi] of [['theme',120],['activityType',80],['notes',1000,1],['evaluation',2000,1],['followUp',1000,1],['timeNotes',200,1]]){const v=value[k];if(v===undefined)continue;if(blank(v)){out[k]=null;continue;}if(typeof v!=='string'||!v.trim()||!(multi?note(v,max):clean(v,max)))bad();out[k]=v.trim();}
  for(const k of ['partnerId','partnerContactId']){const v=value[k];if(v===undefined)continue;if(!blank(v)&&!id(v))bad();out[k]=blank(v)?null:v;}
  for(const k of ['targetChildren','targetAdults','childrenServed','adultsServed']){const v=value[k];if(v===undefined)continue;if(blank(v)){out[k]=null;continue;}if(!Number.isSafeInteger(v)||v<0||v>100000)bad();out[k]=v;}
  if(value.documentationUrl!==undefined){const v=value.documentationUrl;if(blank(v))out.documentationUrl=null;else{let u;try{u=new URL(v);}catch{bad();}if(typeof v!=='string'||v.length>500||/[\s\p{Cc}]/u.test(v)||!['https:','http:'].includes(u.protocol)||u.username||u.password)bad();out.documentationUrl=v;}}
  if(value.storyIds!==undefined){if(!Array.isArray(value.storyIds)||value.storyIds.length>20||!value.storyIds.every(id))bad();out.storyIds=[...new Set(value.storyIds)];}
  if(value.contentType!==undefined){if(!contentTypesOn()||!(blank(value.contentType)||CONTENT_TYPES.includes(value.contentType)))bad();out.contentType=blank(value.contentType)?null:value.contentType;}
  if(value.groupIds!==undefined){if(!groupsOn()||!Array.isArray(value.groupIds)||value.groupIds.length>20||!value.groupIds.every(id))bad();out.groupIds=[...new Set(value.groupIds)];}
  return out;
}
export function eventInput(value){
  coreMutationInput(value,['name','startDate','startTime','timezone','venue','picMembershipId','programId',...extraKeys]);
  if(!clean(value.name,120)||!clean(value.venue,180)||typeof value.startTime!=='string'||!/^\d{2}:\d{2}$/.test(value.startTime)||value.startTime>'23:59'||value.startTime.slice(3)>'59'||value.timezone!==undefined&&typeof value.timezone!=='string'||!Object.hasOwn(eventTimezones,value.timezone??'Asia/Jakarta')||typeof value.picMembershipId!=='string'||!/^[a-f0-9]{64}$/.test(value.picMembershipId)||value.programId!==null&&!id(value.programId))fail(400,'Lengkapi nama, waktu, zona waktu, tempat, PIC internal dan pilihan program yang valid.');
  const startDate=eventDate(value.startDate),timezone=value.timezone??'Asia/Jakarta',startAt=Date.parse(startDate+'T'+value.startTime+':00Z')-eventTimezones[timezone]*3600000;
  return {name:value.name.trim(),startDate,startTime:value.startTime,timezone,startAt,venue:value.venue.trim(),picMembershipId:value.picMembershipId,programId:value.programId,...extraInput(value)};
}
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Izin pelayanan atau PIC organisasi belum diizinkan.');
const view=r=>({id:r.id,organizationId:r.organizationId,name:r.name,startDate:r.startDate,startTime:r.startTime,timezone:r.timezone,startAt:r.startAt,venue:r.venue,picMembershipId:r.picMembershipId,programId:r.programId,status:r.status,revision:r.revision,createdAt:r.createdAt,updatedAt:r.updatedAt,...(r.seriesId?{seriesId:r.seriesId,occurrenceIndex:r.occurrenceIndex}:{}),...(contentTypesOn()&&r.contentType?{contentType:r.contentType}:{}),...(r.publishedAt===undefined?{}:{publishedAt:r.publishedAt}),...(r.cancelledAt===undefined?{}:{cancelledAt:r.cancelledAt,cancellationReason:r.cancellationReason})});
// Editor projection (events:edit only): the calendar projection plus 2B fields. teamSize is computed by the caller, never stored.
const editorView=(r,teamSize)=>({...view(r),...Object.fromEntries(extraKeys.filter(k=>k!=='storyIds'&&k!=='groupIds'&&k!=='contentType').map(k=>[k,r[k]??null])),...(contentTypesOn()?{contentType:r.contentType??null}:{}),storyIds:r.storyIds??[],...(groupsOn()?{groupIds:r.groupIds??[]}:{}),partnerSnapshot:r.partnerSnapshot??null,...(teamSize===undefined?{}:{teamSize})});

export function createMsaEvents({db,root,auth,core,now=Date.now}){
  const col=n=>root.collection(n),events=col('msaServiceEvents'),grants=col('msaEventGrants'),{member,bound,bounded,selectedProgram}=core.authority;
  const enabled=()=>{core.enabled();if(process.env.ABC_MSA_STAGE9A!=='1'||!root.id.startsWith('test-'))fail(503,'Draf pelayanan uji tidak aktif.');};
  const calendarEnabled=()=>{enabled();if(process.env.ABC_MSA_STAGE9B1!=='1')fail(503,'Kalender pelayanan uji tidak aktif.');};
  // Duties made in "Penugasan" (PIC program, and PIC, team or division of one event) reach events only through an event-shaped resource; flags AUTHZ+M3 and a test-* namespace only.
  const programAuthz=()=>process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_MSA_AUTHZ_M3==='1'&&root.id.startsWith('test-');
  const PENDING='_pending'; // reserved authz id: never a valid event id, so it cannot match a real event assignment
  async function authzSnapshot(tx,actor,org){
    if(!id(org)||!await actor.check())denied();
    const [{loadSnapshot},{evaluate}]=await Promise.all([import('./msa-authz-store.mjs'),import('./msa-authz.mjs')]);
    return {...await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now,eventGrants:true,calendar:process.env.ABC_MSA_STAGE9B1==='1',providerCheck:authProvider(auth)}),evaluate};
  }
  // Existing row: programId comes from the stored document (§12.4). Otherwise a not-yet-existing event in a program (create or move target).
  async function eventResource(tx,snap,org,{row,programId},programs=new Map()){
    const pid=row?row.programId??null:programId;
    if(pid!==null&&!id(pid))denied();
    if(pid!==null&&!programs.has(pid))programs.set(pid,(await tx.get(col('msaCorePrograms').doc(pid))).data());
    const event=row??{id:PENDING,organizationId:org,programId:pid};
    return {type:'event',id:event.id,organizationId:org,organization:snap.o,event,programId:pid,program:pid===null?undefined:programs.get(pid)};
  }
  // Only these assignment types may widen access here (no organization:read needed); other sources stay on the old path.
  const eventDuties=['event-pic','event-team','event-division'],dutyTypes=['program-pic',...eventDuties];
  const viaDuty=(snap,resource,permission)=>{const d=snap.evaluate({...snap.input,resource,permission});return d.allowed&&d.reasons.some(r=>r.startsWith('Penugasan: ')&&snap.input.assignments.some(a=>a.id===r.slice(11)&&dutyTypes.includes(a.type)));};
  async function dutyAccess(tx,actor,org,action,ctx){
    const snap=await authzSnapshot(tx,actor,org),actions=Array.isArray(action)?action:[action];let row;
    if(ctx.eventId!==undefined){if(!id(ctx.eventId))denied();row=(await tx.get(events.doc(ctx.eventId))).data();if(row&&(row.id!==ctx.eventId||row.organizationId!==org))denied();}
    if(!row&&!(ctx.programId!==undefined&&(ctx.create===true||ctx.eventId===undefined)))denied();
    const resource=await eventResource(tx,snap,org,row?{row}:{programId:ctx.programId}),granted=p=>p!=='events:pic'&&viaDuty(snap,resource,p);
    if(!actions.some(granted))denied();
    return {s:snap.s,o:snap.o,m:snap.m??{role:null,permissions:[]},g:{permissions:[...eventPermissions,...(process.env.ABC_MSA_STAGE9B1==='1'?calendarPermissions:[])].filter(granted)}};
  }
  async function heldPrograms(tx,actor,org,permission='events:read'){
    if(!programAuthz())return [];
    const snap=await authzSnapshot(tx,actor,org),programs=new Map(),held=[];
    for(const programId of new Set(snap.input.assignments.filter(a=>a.type==='program-pic'&&a.resource?.type==='program'&&a.resource.organizationId===org).map(a=>a.resource.id)))if(viaDuty(snap,await eventResource(tx,snap,org,{programId},programs),permission))held.push(programId);
    return held;
  }
  // Stored events this account is PIC, team or division of, while the server honors that duty.
  async function heldEvents(tx,actor,org){
    if(!programAuthz())return [];
    const snap=await authzSnapshot(tx,actor,org),programs=new Map(),held=[];
    for(const eventId of new Set(snap.input.assignments.filter(a=>eventDuties.includes(a.type)&&a.resource?.type==='event'&&a.resource.organizationId===org&&id(a.resource.id)).map(a=>a.resource.id))){
      const row=(await tx.get(events.doc(eventId))).data();if(row?.id!==eventId||row.organizationId!==org)continue;
      const resource=await eventResource(tx,snap,org,{row},programs);if(viaDuty(snap,resource,'events:read'))held.push({row,program:resource.program,organization:snap.o,edit:viaDuty(snap,resource,'events:edit')});
    }
    return held;
  }
  // Programs in which this account may create services although it may not for the whole organization; null = no such limit.
  async function createPrograms(tx,actor,org){
    try{await access(tx,actor,org,'events:create');return null;}catch(e){if(e.status!==403)throw e;return heldPrograms(tx,actor,org,'events:create');}
  }
  // null = whole organization may be read; otherwise only those programs (program PIC) and events (PIC, team, division); 403 without any.
  async function readScope(tx,actor,org){
    try{await access(tx,actor,org,'events:read');return null;}
    catch(e){if(e.status!==403)throw e;const scope={programs:await heldPrograms(tx,actor,org),events:await heldEvents(tx,actor,org)};if(!scope.programs.length&&!scope.events.length)throw e;return scope;}
  }
  // Organizations where this account holds an active duty; every duty is still evaluated afterwards.
  async function dutyOrganizations(tx,actor){
    if(!programAuthz())return [];
    return [...new Set((await bounded(tx,col('msaAssignments').where('uid','==',actor.uid).where('status','==','active'),accountDutyLimit)).filter(a=>dutyTypes.includes(a.type)&&a.resource?.type===(a.type==='program-pic'?'program':'event')&&id(a.resource.organizationId)).map(a=>a.resource.organizationId))];
  }
  // The only row filter for a partial scope: list, calendar agenda and history recap share it.
  async function dutyRows(tx,actor,org,scope,rows){
    const snap=await authzSnapshot(tx,actor,org),programs=new Map(),visible=[],editable=new Set();
    for(const r of rows){
      if(!scope.programs.includes(r.programId)&&!scope.events.some(e=>e.row.id===r.id))continue;
      const resource=await eventResource(tx,snap,org,{row:r},programs);
      if(viaDuty(snap,resource,'events:read')){visible.push(r);if(viaDuty(snap,resource,'events:edit'))editable.add(r.id);}
    }
    return {visible,editable};
  }
  // Catalog entry of an organization reached only through duties. The permissions are the union over all duties, for the page only; every request is checked again for its own event.
  async function dutyOrganization(tx,actor,org){
    const scope=await readScope(tx,actor,org);
    if(scope===null){const v=await access(tx,actor,org,'events:read');return {id:org,name:v.o.name,permissions:v.g.permissions.filter(p=>p!=='events:pic'),scope};}
    // One snapshot for all duties: loading it again per duty reads the whole duty history of the account each time.
    const snap=await authzSnapshot(tx,actor,org),programs=new Map(),resources=[];
    for(const duty of [...scope.programs.slice(0,1).map(programId=>({programId})),...scope.events.map(e=>({row:e.row}))])resources.push(await eventResource(tx,snap,org,duty,programs));
    return {id:org,name:snap.o.name,permissions:[...eventPermissions,...(process.env.ABC_MSA_STAGE9B1==='1'?calendarPermissions:[])].filter(p=>p!=='events:pic'&&resources.some(r=>viaDuty(snap,r,p))),scope};
  }
  // ctx ({eventId} | {programId} | {eventId,programId,create}) adds the duty path after the unchanged organization path denies.
  async function access(tx,actor,org,action,ctx){
    if(ctx&&programAuthz()){
      try{return await access(tx,actor,org,action);}catch(e){if(e.status!==403)throw e;}
      return dutyAccess(tx,actor,org,action,ctx);
    }
    if(process.env.ABC_MSA_AUTHZ==='1'&&root.id.startsWith('test-')){
      enabled();const v=await member(tx,actor,org,'organization:read');
      const [{loadSnapshot},{evaluate}]=await Promise.all([import('./msa-authz-store.mjs'),import('./msa-authz.mjs')]);
      const {g,input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now,eventGrants:true,calendar:process.env.ABC_MSA_STAGE9B1==='1',providerCheck:authProvider(auth)});
      if(!(Array.isArray(action)?action:[action]).some(permission=>permission==='events:pic'?input.eligibilities.some(e=>e.organizationId===org&&e.membershipId===v.m.id):evaluate({...input,permission}).allowed))denied();
      // Same as Stage 8: without a legacy event grant, expose the evaluated permissions (events:pic stays legacy eligibility only).
      return {...v,g:g??{permissions:[...eventPermissions,...(process.env.ABC_MSA_STAGE9B1==='1'?calendarPermissions:[])].filter(permission=>permission!=='events:pic'&&evaluate({...input,permission}).allowed)}};
    }
    enabled();const v=await member(tx,actor,org,'organization:read'),g=(await tx.get(grants.doc(coreMembershipId(org,actor.uid)))).data();
    const allowed=[...eventPermissions,...(process.env.ABC_MSA_STAGE9B1==='1'?calendarPermissions:[])];
    if(!bound(g,v.s)||g.organizationId!==org||g.membershipRevision!==v.m.revision||!Array.isArray(g.permissions)||!g.permissions.length||new Set(g.permissions).size!==g.permissions.length||g.permissions.some(p=>!allowed.includes(p))||!(Array.isArray(action)?action:[action]).some(p=>g.permissions.includes(p)))denied();return {...v,g};
  }
  const canEdit=async(tx,actor,org,ctx)=>{try{await access(tx,actor,org,'events:edit',ctx);return true;}catch(e){if(e.status!==403)throw e;return false;}};
  // Distinct holders of an active event-level assignment (count only, never names); null = no team assigned.
  async function teamSizes(tx,org,services){
    const at=now(),sizes=new Map(),keys=services.map(r=>r.id),duties=[];
    for(let i=0;i<keys.length;i+=30)duties.push(bounded(tx,col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','in',keys.slice(i,i+30)),30*200));
    for(const a of (await Promise.all(duties)).flat())if(a.resource?.type==='event'&&typeof a.type==='string'&&a.type.startsWith('event-')&&a.status==='active'&&(typeof a.validFrom!=='number'||a.validFrom<=at)&&a.validUntil>at){if(!sizes.has(a.resource.id))sizes.set(a.resource.id,new Set());sizes.get(a.resource.id).add(a.uid);}
    return sizes;
  }
  const teamOf=(sizes,eventId)=>sizes.get(eventId)?.size||null;
  // Partner and story references are checked against stored docs inside the transaction (reads only, before any write).
  async function partnerFields(tx,org,old,fields){
    const extra={},cleared='partnerId' in fields&&fields.partnerId===null;
    if('partnerId' in fields&&fields.partnerId!==(old?.partnerId??null)){
      if(cleared)Object.assign(extra,{partnerSnapshot:null,partnerContactId:null});
      else{const p=(await tx.get(col('msaPartners').doc(fields.partnerId))).data();if(!p||p.organizationId!==org)fail(400,'Mitra tidak ditemukan di organisasi ini.');if(p.status!=='active')fail(409,'Mitra sudah diarsipkan. Pilih mitra yang aktif.');extra.partnerSnapshot={name:p.name};if(!('partnerContactId' in fields))extra.partnerContactId=null;}
    }
    const partnerId=cleared?null:fields.partnerId??old?.partnerId??null,contactId=cleared?null:fields.partnerContactId;
    if(contactId){
      if(!partnerId)fail(400,'Pilih mitra sebelum memilih kontak mitra.');
      if(contactId!==old?.partnerContactId||partnerId!==old?.partnerId){const c=(await tx.get(col('msaPartnerContacts').doc(contactId))).data();if(!c||c.organizationId!==org||c.partnerId!==partnerId||c.status!=='active')fail(400,'Kontak mitra tidak sesuai dengan mitra pelayanan.');}
    }
    // Archived stories may stay on old events; only newly added stories must exist in this organization and be active.
    const newGroups=(fields.groupIds??[]).filter(x=>!(old?.groupIds??[]).includes(x));
    if(newGroups.length){const scopes=await sourceScopes(tx,org)??[];for(const gid of newGroups)if(!scopes.some(s=>s.groupId===gid)||!(await tx.get(col('groups').doc(gid))).data())fail(400,'Kelompok tidak ditemukan di organisasi ini.');}
    for(const sid of (fields.storyIds??[]).filter(x=>!(old?.storyIds??[]).includes(x))){const st=(await tx.get(col('msaStories').doc(sid))).data();if(!st||st.organizationId!==org||st.status!=='active')fail(400,'Cerita tidak ditemukan atau sudah diarsipkan.');}
    return extra;
  }
  // Groups of this organization's active legacy source (scopes validated like the mentor assignments); null when there is no active source.
  async function sourceScopes(tx,org){
    const source=(await tx.get(col('msaCoreLegacySources').doc(org))).data();
    if(source?.status!=='active'||source.namespace!==root.id||source.organizationId!==org||!Array.isArray(source.scopes))return null;
    return source.scopes.filter(validRosterScope);
  }
  // Teams are never read for names: only whether a fixed Mentor exists on the event date. Session substitutes are out of scope (fixed Mentor only).
  async function teamStatuses(tx,rows){
    const wanted=[...new Set(rows.flatMap(r=>r.groupIds??[]))];
    if(wanted.length>200)fail(409,'Terlalu banyak Kelompok untuk dihitung.');
    const models=new Map();
    for(const gid of wanted){const group=(await tx.get(col('groups').doc(gid))).data();models.set(gid,{groups:group?[group]:[],mentors:[],defaultMentorAssignments:await bounded(tx,col('defaultMentorAssignments').where('groupId','==',gid))});}
    return new Map(rows.filter(r=>r.groupIds?.length).map(r=>[r.id,{groups:r.groupIds.length,withoutMentor:r.groupIds.filter(gid=>!defaultMentorAt(models.get(gid),gid,r.startDate).mentorId).length}]));
  }
  const targetActor=uid=>({uid,check:async()=>{try{return !(await auth.getUser(uid)).disabled;}catch{return false;}}});
  async function eligible(tx,org,membershipId){
    const m=(await tx.get(col('msaCoreMemberships').doc(membershipId))).data();if(m?.id!==membershipId||m.organizationId!==org||coreMembershipId(org,m.uid)!==membershipId)denied();
    // Resolve the actual verified identity and grant, never a name/phone match.
    const a=targetActor(m.uid);a.revision=m.accountRevision;await access(tx,a,org,'events:pic');return {m,a};
  }
  return {
    enabled,
    calendarEnabled,
    // Internal transaction helpers, never public permission-management routes.
    authority:{access,eligible,view,createPrograms,heldPrograms,heldEvents,readScope,dutyRows,dutyOrganizations,dutyOrganization},
    async catalog(actor){
      enabled();const catalog=await core.catalog(actor);const organizations=[];
      for(const o of catalog.organizations){try{const v=await db.runTransaction(tx=>access(tx,actor,o.id,'events:read'));organizations.push({id:o.id,name:o.name,permissions:v.g.permissions.filter(p=>p!=='events:pic')});}catch(e){if(e.status!==403)throw e;}}
      if(programAuthz()){
        const known=new Set(organizations.map(o=>o.id)),orgIds=await db.runTransaction(tx=>dutyOrganizations(tx,actor));
        for(const orgId of orgIds){
          if(known.has(orgId)){
            // A reader of the organization may also be PIC of one program; the form then offers only that program.
            const reader=organizations.find(o=>o.id===orgId);if(!reader.permissions.includes('events:create')&&(await db.runTransaction(tx=>createPrograms(tx,actor,orgId)))?.length)reader.permissions.push('events:create');continue;
          }
          try{const {id,name,permissions}=await db.runTransaction(tx=>dutyOrganization(tx,actor,orgId));organizations.push({id,name,permissions});}catch(e){if(e.status!==403)throw e;}
        }
      }
      enabled();if(!await actor.check())denied();return {organizations,policy:'provisional-fictional',publishAvailable:process.env.ABC_MSA_STAGE9B1==='1',schedulingAvailable:process.env.ABC_MSA_STAGE9B1==='1'&&process.env.ABC_MSA_STAGE9B2==='1'};
    },
    async options(actor,org){return db.runTransaction(async tx=>{
      const scope=await readScope(tx,actor,org),programs=await bounded(tx,col('msaCorePrograms').where('organizationId','==',org)),members=await bounded(tx,col('msaCoreMemberships').where('organizationId','==',org)),pics=[];
      // Names of possible PICs only for people who may edit; a team member just reads.
      if(scope===null||scope.programs.length||scope.events.some(e=>e.edit))for(const m of members){try{await eligible(tx,org,m.id);pics.push({id:m.id,label:await picName(tx,root,m.id)+(m.uid===actor.uid?' (Anda)':'')});}catch(e){if(e.status!==403)throw e;}}
      await readScope(tx,actor,org);const own=await createPrograms(tx,actor,org),groups=[];
      if(groupsOn())for(const gid of new Set((await sourceScopes(tx,org)??[]).map(s=>s.groupId))){const g=(await tx.get(col('groups').doc(gid))).data();if(g)groups.push({id:gid,name:String(g.name??gid)});}
      return {programs:programs.filter(p=>p.status==='active'&&(scope===null||scope.programs.includes(p.id)||scope.events.some(e=>e.row.programId===p.id))).map(p=>({id:p.id,name:p.name})),pics,
        // Without the organization right a new service must belong to a program this account is PIC of.
        ...(own===null?{}:{createPrograms:own}),...(groupsOn()?{groups:groups.sort((a,b)=>a.name.localeCompare(b.name,'id'))}:{}),...(contentTypesOn()?{contentTypes:[...CONTENT_TYPES]}:{})};
    });},
    async list(actor,org,filter={}){
      if(!filter||Object.keys(filter).some(k=>!['programId','from','to','contentType'].includes(k)))fail(400,'Filter pelayanan tidak valid.');
      // Paket 4: contentType '' means not recorded yet.
      if(filter.contentType!==undefined&&(!contentTypesOn()||!['',...CONTENT_TYPES].includes(filter.contentType)))fail(400,'Filter jenis materi tidak valid.');
      if(filter.from!==undefined)eventDate(filter.from);if(filter.to!==undefined)eventDate(filter.to);if(filter.from&&filter.to&&filter.from>filter.to)fail(400,'Rentang tanggal tidak valid.');
      return db.runTransaction(async tx=>{
        await readScope(tx,actor,org);if(filter.programId!==undefined)await selectedProgram(tx,org,filter.programId===''?null:filter.programId);
        let rows=await bounded(tx,events.where('organizationId','==',org),serviceLimit);const scope=await readScope(tx,actor,org);
        let editable=new Set();
        if(scope!==null)({visible:rows,editable}=await dutyRows(tx,actor,org,scope,rows));
        else if(await canEdit(tx,actor,org))rows.forEach(r=>editable.add(r.id));
        // No duty grants anything later than seven days after its service starts (eventGraceDays), so the list reads no teams of older services.
        const shown=nextFirst(rows.filter(r=>(filter.programId===undefined||r.programId===(filter.programId||null))&&(!filter.from||r.startDate>=filter.from)&&(!filter.to||r.startDate<=filter.to)&&(filter.contentType===undefined||(r.contentType??'')===filter.contentType)),now()),sizes=await teamSizes(tx,org,shown.filter(r=>editable.has(r.id)&&!(r.startAt<now()-7*86400000))),teams=groupsOn()?await teamStatuses(tx,shown):new Map();
        return {events:shown.map(r=>({...(editable.has(r.id)?editorView(r,teamOf(sizes,r.id)):view(r)),...(teams.has(r.id)?{teamStatus:teams.get(r.id)}:{})}))};
      });
    },
    // Whole organization, or only rows of held programs (program PIC). Used by the history recap, which reads unbounded rows itself and
    // shows internal notes, so a duty on one event does not open it.
    async readableRows(tx,actor,org,rows){
      const scope=await readScope(tx,actor,org);if(scope===null)return rows;if(!scope.programs.length)denied();
      return (await dutyRows(tx,actor,org,{programs:scope.programs,events:[]},rows)).visible;
    },
    async detail(actor,org,eventId){
      if(!id(eventId))fail(400,'ID pelayanan tidak valid.');return db.runTransaction(async tx=>{await access(tx,actor,org,'events:read',{eventId});const row=(await tx.get(events.doc(eventId))).data();if(!row||row.organizationId!==org)denied();const history=await bounded(tx,col('msaEventAudit').where('eventId','==',eventId));await access(tx,actor,org,'events:read',{eventId});
        const editor=await canEdit(tx,actor,org,{eventId}),project=editor?editorView:view,own=history.filter(h=>h.organizationId===org),names=editor?await personNames(tx,root,own.map(h=>h.actorUid)):new Map();
        return {event:editor?editorView(row,teamOf(await teamSizes(tx,org,[row]),eventId)):view(row),// Only an editor sees who made a change.
          history:own.sort((a,b)=>a.next.revision-b.next.revision).map(h=>({revision:h.next.revision,actorReference:hash(h.actorUid).slice(0,16),...(editor?{actorName:names.get(h.actorUid)?.name}:{}),at:h.at,previous:h.previous?project(h.previous):null,next:project(h.next)}))};});
    },
    async save(actor,org,eventId,value){
      enabled();if(!id(eventId))fail(400,'ID pelayanan tidak valid.');const fields=eventInput(value),action=value.expectedRevision===0?'events:create':'events:edit';
      const ctx={eventId,programId:fields.programId,create:action==='events:create'};
      return db.runTransaction(async tx=>{
        // A move needs the action on the new program too (program PIC must hold both).
        const moved=old=>old&&old.programId!==fields.programId?access(tx,actor,org,action,{programId:fields.programId}):undefined;
        await access(tx,actor,org,action,ctx);const receipt=col('msaEventReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,eventId,stable(value)])),oldReceipt=(await tx.get(receipt)).data();
        if(oldReceipt){if(oldReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await access(tx,actor,org,action,ctx);if(oldReceipt.publishedEdit){calendarEnabled();await access(tx,actor,org,'events:publish');}return oldReceipt.result;}
        const ref=events.doc(eventId),old=(await tx.get(ref)).data();if(old&&old.organizationId!==org)denied();await moved(old);if((old?.revision??0)!==value.expectedRevision)fail(409,'Draf sudah berubah. Muat ulang detail sebelum menyunting lagi.');
        if(old?.seriesId&&old.startAt<=now())fail(409,'Pelayanan dalam seri yang sudah dimulai tidak dapat disunting.');
        if(old?.seriesId&&fields.startAt<=now())fail(409,'Pelayanan dalam seri tidak dapat dipindahkan ke masa lalu.');
        if(old?.status==='published'){calendarEnabled();await access(tx,actor,org,'events:publish');}else if(old&&old.status!=='draft')fail(409,'Pelayanan yang dibatalkan tidak dapat disunting.');
        await selectedProgram(tx,org,fields.programId);const pic=await eligible(tx,org,fields.picMembershipId);
        const extra=await partnerFields(tx,org,old,fields),at=now(),next={...(old??{}),id:eventId,organizationId:org,...fields,...extra,status:old?.status??'draft',revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
        await access(tx,actor,org,action,ctx);await moved(old);await eligible(tx,org,pic.m.id);enabled();if(!await actor.check())denied();
        if(old?.status==='published'){calendarEnabled();await access(tx,actor,org,'events:publish');}
        const result={updated:true,id:eventId,revision:next.revision};tx.set(ref,next);tx.create(col('msaEventAudit').doc(randomUUID()),{eventId,organizationId:org,actorUid:actor.uid,operation:old?.status==='published'?'published-edited':old?'draft-edited':'draft-created',reason:value.reason.trim(),previous:old??null,next,at});tx.create(receipt,{fingerprint,result,...(old?.status==='published'?{publishedEdit:true}:{})});return result;
      });
    }
  };
}

import {randomBytes,randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {authProvider} from './msa-core.mjs';
import {picName} from './msa-events.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';
import {planningWorkbook} from './msa-sheet-templates.mjs';
import {readRundownSheet,sheetLink} from './msa-sheet-source.mjs';
const teamRoles={'event-pic':'PIC pelayanan','event-team':'Tim pelayanan','event-division':'Divisi'};

export const LIMITS=Object.freeze({items:60,groups:30,supplies:60,evaluation:30,pics:10});
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const uuid=v=>typeof v==='string'&&/^\w{8}-\w{4}-4\w{3}-[89ab]\w{3}-\w{12}$/i.test(v);
const hhmm=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses susunan acara ditolak.');
const bad=()=>fail(400,'Data susunan acara tidak valid.');
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const clock=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const dots=t=>t.replace(':','.');
const hex=prefix=>prefix+randomBytes(8).toString('hex');
const exact=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
// Same control-character rule as extraInput in msa-events.mjs: single-line text vs text that may hold line breaks.
const line=(v,max)=>typeof v==='string'&&v.trim().length>=1&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const multi=(v,max)=>typeof v==='string'&&v.length<=max&&!/[^\P{Cc}\n\r\t]|[\p{Cf}\p{Cs}]/u.test(v);

// Optional text: absent/null/'' clears the field (returns undefined); anything else must pass the rule.
function opt(v,max,m){if(v===undefined||v===null||v==='')return undefined;if(typeof v!=='string'||!v.trim()||!(m?multi(v,max):line(v,max)))bad();return v.trim();}
const keep=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined));

// Mentoring auto brief (spec §5): "Name (mentor)" pairs, two per line, joined by " | ".
export function composeBrief(groups){
  const parts=(groups??[]).map(g=>g.mentor?`${g.name} (${g.mentor})`:g.name),lines=[];
  for(let i=0;i<parts.length;i+=2)lines.push(parts.slice(i,i+2).join(' | '));
  return lines.join('\n').slice(0,500);
}

// Pure time and check rules (spec §4). draft needs itemOrder, items, prepUntilItemId and header.departureTime; event needs startTime.
export function computeRundown(draft,event){
  const order=draft.itemOrder??[],boundary=draft.prepUntilItemId==null?-1:order.indexOf(draft.prepUntilItemId);
  const items=[];let prep=boundary>=0&&hhmm(draft.header?.departureTime)?mins(draft.header.departureTime):null,service=mins(event.startTime),serviceMinutes=0,prepEnd=null;
  order.forEach((itemId,index)=>{
    const item=draft.items[itemId],inPrep=index<=boundary,skipped=item.approval==='skipped';
    let start=null,end=null,check;
    if(skipped)check='Dilewati';
    else{
      const cursor=inPrep?prep:service;
      if(cursor!==null){start=cursor;if(item.minutes!==null&&item.minutes!==undefined)end=cursor+item.minutes;}
      if(inPrep)prep=end;else{service=end;if(item.minutes!=null)serviceMinutes+=item.minutes;}
      check=item.minutes==null?'Durasi kosong':!item.pics?.length?'PIC belum diisi':'OK';
    }
    items.push({id:itemId,start:start===null?null:clock(start),end:end===null?null:clock(end),minutes:skipped?null:item.minutes??null,check});
  });
  if(boundary>=0)prepEnd=prep;
  const warnings=[],pending=order.filter(k=>draft.items[k].approval==='pending').length;
  if(prepEnd!==null&&prepEnd>mins(event.startTime))warnings.push(`Persiapan selesai ${dots(clock(prepEnd))}, melewati jam mulai pelayanan ${dots(event.startTime)}`);
  if(pending)warnings.push(`Belum disetujui: ${pending}`);
  return {items,totals:{serviceMinutes,end:service===null?null:clock(service),prepEnd:prepEnd===null?null:clock(prepEnd)},warnings,pending};
}

// ids: existing ids of the previous list; a client id must be one of them, a missing id is generated (never reused).
function withIds(list,prevIds,prefix,max,each){
  if(!Array.isArray(list))bad();if(list.length>max)fail(409,'Batas data susunan acara tercapai.');
  const seen=new Set();
  return list.map(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row))bad();
    if(row.id!==undefined&&(!id(row.id)||!prevIds.has(row.id)||seen.has(row.id)))bad();
    let key=row.id;if(key===undefined)do key=hex(prefix);while(prevIds.has(key)||seen.has(key));
    seen.add(key);return [key,row];
  }).map(([key,row],index)=>[key,each(row,key,index)]);
}

function pic(p){if(!exact(p,['label','membershipId'])||!line(p.label,80)||p.membershipId!==undefined&&!/^[a-f0-9]{64}$/.test(p.membershipId))bad();return keep({label:p.label.trim(),membershipId:p.membershipId});}

// Validates and normalizes a full draft body. previous = stored draft (or null). Returns the content fields only.
export function sanitizeDraft(body,previous,at,uid){
  if(!exact(body,['requestId','expectedRevision','header','prepUntilItemId','prepUntilIndex','items','groups','supplies','evaluation'])||!Array.isArray(body.items))bad();
  const h=body.header??{};if(!exact(h,['verse','notice','departureTime','departurePlace','timekeeper','documentation','sheetUrl']))bad();
  if(h.departureTime!==undefined&&h.departureTime!==null&&h.departureTime!==''&&!hhmm(h.departureTime))bad();
  const header=keep({verse:opt(h.verse,300,1),notice:opt(h.notice,300,1),departureTime:h.departureTime||undefined,departurePlace:opt(h.departurePlace,80),timekeeper:opt(h.timekeeper,80),documentation:opt(h.documentation,80),sheetUrl:h.sheetUrl?sheetLink(h.sheetUrl).url:undefined});
  const groups=withIds(body.groups??[],new Set((previous?.groups??[]).map(g=>g.id)),'grp-',LIMITS.groups,(g,key)=>{if(!exact(g,['id','name','mentor'])||!line(g.name,80))bad();return keep({id:key,name:g.name.trim(),mentor:opt(g.mentor,80)});}).map(([,v])=>v);
  const supplies=withIds(body.supplies??[],new Set((previous?.supplies??[]).map(g=>g.id)),'sup-',LIMITS.supplies,(s,key)=>{if(!exact(s,['id','item','preparedBy','ready','broughtBy'])||!line(s.item,80)||s.ready!==undefined&&typeof s.ready!=='boolean')bad();return keep({id:key,item:s.item.trim(),preparedBy:opt(s.preparedBy,80),ready:s.ready===true,broughtBy:opt(s.broughtBy,80)});}).map(([,v])=>v);
  const evaluation=withIds(body.evaluation??[],new Set((previous?.evaluation??[]).map(g=>g.id)),'evl-',LIMITS.evaluation,(e,key)=>{if(!exact(e,['id','aspect','note','followUp'])||!line(e.aspect,80))bad();return keep({id:key,aspect:e.aspect.trim(),note:opt(e.note,1000,1),followUp:opt(e.followUp,1000,1)});}).map(([,v])=>v);
  const auto=composeBrief(groups),old=previous?.items??{};
  const rows=withIds(body.items,new Set(Object.keys(old)),'item-',LIMITS.items,(it,key)=>{
    if(!exact(it,['id','agenda','detail','pics','support','minutes','needs','brief','briefAuto','cue','approval'])||!line(it.agenda,80)||!['pending','approved','skipped'].includes(it.approval??'pending'))bad();
    if(it.minutes!==undefined&&it.minutes!==null&&(!Number.isSafeInteger(it.minutes)||it.minutes<0||it.minutes>600)||it.briefAuto!==undefined&&typeof it.briefAuto!=='boolean')bad();
    const pics=it.pics??[];if(!Array.isArray(pics)||pics.length>LIMITS.pics)bad();
    const previousItem=old[key],approval=it.approval??'pending';
    let brief=opt(it.brief,500,1),briefAuto=it.briefAuto===true;
    // A brief that differs from the stored one is typed text and turns auto off; otherwise the server recomposes it.
    if(briefAuto&&brief!==undefined&&brief!==previousItem?.brief)briefAuto=false;
    if(briefAuto)brief=auto||undefined;
    const stamp=approval==='approved'?(previousItem?.approval==='approved'?{approvedBy:previousItem.approvedBy,approvedAt:previousItem.approvedAt}:{approvedBy:uid,approvedAt:at}):{};
    return keep({agenda:it.agenda.trim(),detail:opt(it.detail,1000,1),pics:pics.map(pic),support:opt(it.support,200),minutes:it.minutes??null,needs:opt(it.needs,300,1),brief,briefAuto,cue:opt(it.cue,200),approval,...stamp});
  });
  const itemOrder=rows.map(([key])=>key);
  let prepUntilItemId=body.prepUntilItemId??null;
  if(body.prepUntilIndex!==undefined){if(prepUntilItemId!==null||!Number.isSafeInteger(body.prepUntilIndex)||body.prepUntilIndex<-1||body.prepUntilIndex>=itemOrder.length)bad();prepUntilItemId=body.prepUntilIndex<0?null:itemOrder[body.prepUntilIndex];}
  if(prepUntilItemId!==null&&!itemOrder.includes(prepUntilItemId))bad();
  return {header,prepUntilItemId,itemOrder,items:Object.fromEntries(rows),groups,supplies,evaluation};
}

// Template items keep only the spec §3 fields; people, groups, supplies and evaluation never enter a template.
const TPL_ITEM=['agenda','minutes','detail','needs','brief','cue'];
function tplItem(it){
  if(!exact(it,TPL_ITEM)||!line(it.agenda,80)||it.minutes!==undefined&&it.minutes!==null&&(!Number.isSafeInteger(it.minutes)||it.minutes<0||it.minutes>600))bad();
  return keep({agenda:it.agenda.trim(),minutes:it.minutes??null,detail:opt(it.detail,1000,1),needs:opt(it.needs,300,1),brief:opt(it.brief,500,1),cue:opt(it.cue,200)});
}
function tplItems(list,prep){
  if(!Array.isArray(list))bad();if(list.length>LIMITS.items)fail(409,'Batas data susunan acara tercapai.');
  const items=list.map(tplItem);
  if(prep!==undefined&&prep!==null&&(!Number.isSafeInteger(prep)||prep<0||prep>=items.length))bad();
  return {items,prepUntilIndex:prep??undefined};
}
// Items of a stored draft as template input; an auto brief names mentors, so it is dropped.
const tplFrom=d=>tplItems(d.itemOrder.map(k=>{const i=d.items[k];return Object.fromEntries(TPL_ITEM.filter(f=>i[f]!==undefined&&!(f==='brief'&&i.briefAuto)).map(f=>[f,i[f]]));}),d.prepUntilItemId==null?undefined:d.itemOrder.indexOf(d.prepUntilItemId));
// Fresh server ids for copied rows; every copy starts pending and unprepared.
function freshIds(){const used=new Set();return prefix=>{let k;do k=hex(prefix);while(used.has(k));used.add(k);return k;};}
function draftFromTemplate(t){
  const fresh=freshIds(),itemOrder=t.items.map(()=>fresh('item-'));
  return {header:{},prepUntilItemId:t.prepUntilIndex==null?null:itemOrder[t.prepUntilIndex]??null,itemOrder,items:Object.fromEntries(t.items.map((i,n)=>[itemOrder[n],keep({...i,pics:[],briefAuto:false,approval:'pending'})])),groups:[],supplies:[],evaluation:[]};
}
function draftFromVersion(v,keepPeople){
  const fresh=freshIds(),map=new Map(v.itemOrder.map(k=>[k,fresh('item-')]));
  const groups=v.groups.map(g=>keep({id:fresh('grp-'),name:g.name,mentor:keepPeople?g.mentor:undefined}));
  const supplies=v.supplies.map(s=>keep({id:fresh('sup-'),item:s.item,preparedBy:keepPeople?s.preparedBy:undefined,ready:false,broughtBy:keepPeople?s.broughtBy:undefined}));
  const auto=composeBrief(groups);
  const items=Object.fromEntries(v.itemOrder.map(k=>{const {approvedBy,approvedAt,...i}=v.items[k];return [map.get(k),keep({...i,pics:keepPeople?i.pics:[],support:keepPeople?i.support:undefined,brief:i.briefAuto?auto||undefined:i.brief,approval:'pending'})];}));
  // The sheet tab belongs to the source service; a later sync must not pull last week's tab into the copy.
  const {sheetUrl,...header}=v.header;
  return {header,prepUntilItemId:v.prepUntilItemId===null?null:map.get(v.prepUntilItemId)??null,itemOrder:v.itemOrder.map(k=>map.get(k)),items,groups,supplies,evaluation:[]};
}
const templateView=t=>keep({id:t.id,name:t.name,programId:t.programId,version:t.version,revision:t.revision,status:t.status,prepUntilIndex:t.prepUntilIndex,items:t.items});

// Field projection: only what the group leader needs (spec §5). Never detail, support, needs, checks, approvals, supplies or evaluation.
export function fieldView(version,event,picLabel){
  const times=new Map(version.times.items.map(t=>[t.id,t]));
  return {
    version:version.version,publishedAt:version.publishedAt,
    header:keep({eventName:event.name,startDate:event.startDate,timezone:event.timezone,theme:event.theme??undefined,verse:version.header.verse,start:event.startTime,total:version.times.totals.serviceMinutes,end:version.times.totals.end,departure:version.header.departureTime,picLabel,documentation:version.header.documentation,timekeeper:version.header.timekeeper}),
    items:version.itemOrder.filter(k=>version.items[k].approval!=='skipped').map(k=>{const i=version.items[k],t=times.get(k);return keep({id:k,start:t.start??undefined,end:t.end??undefined,minutes:i.minutes??undefined,agenda:i.agenda,brief:i.brief,pics:(i.pics??[]).map(p=>p.label),cue:i.cue});})
  };
}

export function createMsaRundown({db,root,auth,core,assertLocal=()=>{},now=Date.now,fetcher=fetch}){
  const col=n=>root.collection(n);
  const enabled=()=>{assertLocal();if(!m3Enabled(root))fail(503,'Susunan acara uji tidak aktif.');core.enabled();};
  // Reads the event and its program inside the transaction and builds the event resource the evaluator expects.
  async function snapshot(tx,actor,org,at){
    enabled();if(!id(org)||!await actor.check()||!await authProvider(auth)(actor.uid))denied();
    return loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:authProvider(auth)});
  }
  // Organization-scope check, used for templates (the same resource shape msa-stories evaluates).
  async function orgAccess(tx,actor,org,permission,at){
    const snap=await snapshot(tx,actor,org,at);
    if(!evaluate({...snap.input,resource:{type:'organization',id:org,organizationId:org,organization:snap.o},permission}).allowed)denied();
  }
  async function access(tx,actor,org,eventId,permission,at){
    if(!id(eventId))denied();const snap=await snapshot(tx,actor,org,at);
    const row=(await tx.get(col('msaServiceEvents').doc(eventId))).data();
    if(!row||row.organizationId!==org)fail(404,'Pelayanan tidak ditemukan.');
    const programId=row.programId??null,program=programId===null?undefined:(await tx.get(col('msaCorePrograms').doc(programId))).data();
    const event={...row,id:eventId,programId};
    const resource={type:'event',id:eventId,organizationId:org,organization:snap.o,event,programId,program};
    if(!evaluate({...snap.input,resource,permission}).allowed)denied();
    // Saving a template is an organization right (orgAccess in saveTemplate); the page only offers it when this is true.
    return {event,canSaveTemplate:evaluate({...snap.input,resource:{type:'organization',id:org,organizationId:org,organization:snap.o},permission:'rundown:publish'}).allowed};
  }
  const expected=(old,value)=>{if(old.revision!==value.expectedRevision)throw Object.assign(Error(`Data sudah berubah (revisi ${old.revision}). Muat ulang sebelum mencoba lagi.`),{status:409,adminAccountError:true,currentRevision:old.revision});};
  function head(value,allowed,{revision=true,reason=false}={}){
    if(!exact(value,['requestId',...(revision?['expectedRevision']:[]),...(reason?['reason','confirmed']:[]),...allowed])||!uuid(value.requestId)||revision&&(!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<1))fail(400,'ID pengajuan atau revisi tidak valid.');
    if(reason&&(!line(value.reason,300)||value.reason.trim().length<5||value.confirmed!==true))fail(400,'Isi alasan (5–300 karakter) dan konfirmasi.');
  }
  const view=(draft,event)=>({...draft,times:computeRundown(draft,event)});
  // One write path: receipt replay, authorize, revision check, authorize again, then draft + audit + receipt in the same transaction.
  // body(tx,ctx) runs after all reads and returns {draft?,version?,extra,result}.
  async function mutate(actor,org,eventId,operation,permission,value,plan){
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,eventId,permission,at);
      const ctx=await authorize();
      const receipt=col('msaRundownReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([operation,org,eventId,stable(value)])),oldReceipt=(await tx.get(receipt)).data();
      if(oldReceipt){if(oldReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await authorize();return oldReceipt.result;}
      const ref=col('msaRundowns').doc(eventId),old=(await tx.get(ref)).data();
      if(old&&old.organizationId!==org)denied();
      const planned=await plan({tx,old,at,...ctx,ref});
      await authorize();enabled();if(!await actor.check())denied();
      const next=planned.draft,previousRevision=old?.revision??0;
      if(next)tx.set(ref,next);
      if(planned.version)tx.create(col('msaRundownVersions').doc(eventId+'__v'+planned.version.version),planned.version);
      tx.create(col('msaRundownAudit').doc(randomUUID()),{eventId,organizationId:org,operation,previousRevision,revision:next?.revision??previousRevision,actorUid:actor.uid,at,...(planned.reason?{reason:planned.reason}:{})});
      tx.create(receipt,{fingerprint,result:planned.result});return planned.result;
    });
  }
  const stampDraft=(old,fields,org,eventId,uid,at,basedOn)=>({...(old??{}),organizationId:org,eventId,...fields,basedOn:old?.basedOn??basedOn,publishedVersion:old?.publishedVersion??null,revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??uid,updatedAt:at,updatedBy:uid});
  const draftOut=(d,{event,canSaveTemplate})=>({rundown:view(d,event),revision:d.revision,publishedVersion:d.publishedVersion,canSaveTemplate});
  return {
    enabled,
    async get(actor,org,eventId){enabled();
      return db.runTransaction(async tx=>{const at=now(),ctx=await access(tx,actor,org,eventId,'rundown:edit',at),d=(await tx.get(col('msaRundowns').doc(eventId))).data();
        if(!d||d.organizationId!==org)fail(404,'Susunan acara belum dibuat.');await access(tx,actor,org,eventId,'rundown:edit',at);return draftOut(d,ctx);});
    },
    // Preview only: returns the parsed tab. The editor merges it and saves through save(), so there is no second write path.
    async sheet(actor,org,eventId,value){enabled();
      if(!exact(value,['url']))bad();
      const check=()=>db.runTransaction(tx=>access(tx,actor,org,eventId,'rundown:edit',now()));
      await check();const result=await readRundownSheet(value.url,{fetcher});await check();return result;
    },
    async create(actor,org,eventId,value){enabled();
      head(value,['source','keepPeople'],{revision:false});
      const src=value.source,type=src?.type,size=src&&typeof src==='object'?Object.keys(src).length:0;
      if(!exact(src,['type','id','eventId'])||!(type==='blank'&&size===1||type==='template'&&id(src.id)&&size===2||type==='event'&&id(src.eventId)&&src.eventId!==eventId&&size===2))fail(400,'Sumber tidak valid.');
      if(value.keepPeople!==undefined&&typeof value.keepPeople!=='boolean')bad();
      return mutate(actor,org,eventId,'create','rundown:edit',value,async({tx,old,at,event,canSaveTemplate})=>{
        if(old)fail(409,'Susunan acara sudah ada.');
        let fields={header:{},prepUntilItemId:null,itemOrder:[],items:{},groups:[],supplies:[],evaluation:[]},basedOn={type};
        // Source reads come before any write.
        if(type==='template'){
          const t=(await tx.get(col('msaRundownTemplates').doc(src.id))).data();
          if(!t||t.organizationId!==org)fail(404,'Template tidak ditemukan.');if(t.status!=='active')fail(409,'Template sudah diarsipkan.');
          fields=draftFromTemplate(t);basedOn={type,id:src.id,version:t.version};
        }else if(type==='event'){
          await access(tx,actor,org,src.eventId,'rundown:read',at);
          const d=(await tx.get(col('msaRundowns').doc(src.eventId))).data(),n=d?.organizationId===org?d.publishedVersion:null,v=n?(await tx.get(col('msaRundownVersions').doc(src.eventId+'__v'+n))).data():null;
          if(!v)fail(409,'Pelayanan sumber belum punya susunan acara terbit.');
          fields=draftFromVersion(v,value.keepPeople!==false);basedOn={type,id:src.eventId,version:n};
        }
        const draft=stampDraft(null,fields,org,eventId,actor.uid,at,basedOn);
        return {draft,result:{created:true,...draftOut(draft,{event,canSaveTemplate})}};
      });
    },
    async templates(actor,org,eventId){enabled();
      if(!id(eventId))fail(400,'Pilih pelayanan.');
      return db.runTransaction(async tx=>{const at=now();await access(tx,actor,org,eventId,'rundown:edit',at);
        const r=await tx.get(col('msaRundownTemplates').where('organizationId','==',org).limit(201));
        await access(tx,actor,org,eventId,'rundown:edit',at);
        return {templates:r.docs.map(d=>({...d.data(),id:d.id})).filter(t=>t.status==='active').map(templateView).sort((a,b)=>a.name.localeCompare(b.name,'id')||a.id.localeCompare(b.id))};});
    },
    // templateId===undefined creates; otherwise changes name, status or items. One write path: receipt, audit and a second authorization.
    async saveTemplate(actor,org,templateId,value){enabled();
      const creating=templateId===undefined;
      if(!creating&&!id(templateId))fail(400,'ID template tidak valid.');
      head(value,creating?['name','programId','fromEventId','items','prepUntilIndex']:['name','status','items','prepUntilIndex'],{revision:!creating});
      if(value.name!==undefined&&!line(value.name,80)||value.programId!==undefined&&!id(value.programId)||value.fromEventId!==undefined&&!id(value.fromEventId)||creating&&(value.name===undefined||(value.fromEventId===undefined)===(value.items===undefined))||!creating&&value.status!==undefined&&!['active','archived'].includes(value.status))bad();
      if(value.fromEventId!==undefined&&value.prepUntilIndex!==undefined)bad();
      const key=creating?hex('tpl-'):templateId;
      return db.runTransaction(async tx=>{
        const at=now(),authorize=()=>orgAccess(tx,actor,org,'rundown:publish',at);
        await authorize();
        const receipt=col('msaRundownReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify(['template',org,templateId??null,stable(value)])),oldReceipt=(await tx.get(receipt)).data();
        if(oldReceipt){if(oldReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await authorize();return oldReceipt.result;}
        const ref=col('msaRundownTemplates').doc(key),old=(await tx.get(ref)).data();
        let next;
        if(creating){
          let source;
          if(value.fromEventId!==undefined){
            await access(tx,actor,org,value.fromEventId,'rundown:edit',at);
            const d=(await tx.get(col('msaRundowns').doc(value.fromEventId))).data();if(!d||d.organizationId!==org)fail(404,'Susunan acara sumber tidak ditemukan.');
            source=tplFrom(d);
          }else source=tplItems(value.items,value.prepUntilIndex);
          if(value.programId!==undefined){const p=(await tx.get(col('msaCorePrograms').doc(value.programId))).data();if(!p||p.organizationId!==org)fail(404,'Program tidak ditemukan.');}
          if((await tx.get(col('msaRundownTemplates').where('organizationId','==',org).limit(200))).size>=200)fail(409,'Batas template tercapai.');
          next=keep({organizationId:org,programId:value.programId,name:value.name.trim(),version:1,items:source.items,prepUntilIndex:source.prepUntilIndex,status:'active',revision:1,createdAt:at,createdBy:actor.uid,updatedAt:at,updatedBy:actor.uid});
        }else{
          if(!old||old.organizationId!==org)fail(404,'Template tidak ditemukan.');expected(old,value);
          const source=value.items!==undefined?tplItems(value.items,value.prepUntilIndex):tplItems(old.items,value.prepUntilIndex??old.prepUntilIndex);
          next=keep({...old,name:value.name?.trim()??old.name,status:value.status??old.status,items:source.items,prepUntilIndex:source.prepUntilIndex,version:old.version+1,revision:old.revision+1,updatedAt:at,updatedBy:actor.uid});
        }
        await authorize();enabled();if(!await actor.check())denied();
        const result={saved:true,template:templateView({...next,id:key})};
        tx.set(ref,next);
        tx.create(col('msaRundownAudit').doc(randomUUID()),{templateId:key,organizationId:org,operation:creating?'template-create':'template-save',previousRevision:old?.revision??0,revision:next.revision,actorUid:actor.uid,at});
        tx.create(receipt,{fingerprint,result});return result;
      });
    },
    async save(actor,org,eventId,value){enabled();
      if(!value||typeof value!=='object')bad();
      if(!uuid(value.requestId)||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<1)fail(400,'ID pengajuan atau revisi tidak valid.');
      return mutate(actor,org,eventId,'save','rundown:edit',value,async({old,at,event,canSaveTemplate})=>{
        if(!old)fail(404,'Susunan acara belum dibuat.');expected(old,value);
        const draft=stampDraft(old,sanitizeDraft(value,old,at,actor.uid),org,eventId,actor.uid,at);
        return {draft,result:{saved:true,...draftOut(draft,{event,canSaveTemplate})}};
      });
    },
    async publish(actor,org,eventId,value){enabled();
      head(value,[],{reason:true});
      return mutate(actor,org,eventId,'publish','rundown:publish',value,async({old,at,event})=>{
        if(!old)fail(404,'Susunan acara belum dibuat.');expected(old,value);
        if(event.status==='cancelled')fail(409,'Pelayanan sudah dibatalkan.');
        const version=(old.publishedVersion??0)+1,times=computeRundown(old,event);
        const draft={...old,publishedVersion:version,revision:old.revision+1,updatedAt:at,updatedBy:actor.uid};
        const frozen={organizationId:org,eventId,version,reason:value.reason.trim(),publishedAt:at,publishedBy:actor.uid,header:old.header,prepUntilItemId:old.prepUntilItemId,itemOrder:old.itemOrder,items:old.items,groups:old.groups,supplies:old.supplies,evaluation:old.evaluation,times,totals:times.totals,checks:{warnings:times.warnings,pending:times.pending,items:times.items.map(i=>({id:i.id,check:i.check}))}};
        return {draft,version:frozen,reason:frozen.reason,result:{published:true,version,revision:draft.revision}};
      });
    },
    async versions(actor,org,eventId){enabled();
      return db.runTransaction(async tx=>{const at=now();await access(tx,actor,org,eventId,'rundown:edit',at);
        const d=(await tx.get(col('msaRundowns').doc(eventId))).data(),list=[];
        for(let n=d?.publishedVersion??0;n>=1;n--){const v=(await tx.get(col('msaRundownVersions').doc(eventId+'__v'+n))).data();if(v)list.push({version:n,reason:v.reason,publishedAt:v.publishedAt,publishedBy:v.publishedBy,totals:v.totals});}
        await access(tx,actor,org,eventId,'rundown:edit',at);return {versions:list};});
    },
    async version(actor,org,eventId,n){enabled();if(!Number.isSafeInteger(n)||n<1)fail(400,'Nomor versi tidak valid.');
      return db.runTransaction(async tx=>{const at=now();await access(tx,actor,org,eventId,'rundown:edit',at);
        const v=(await tx.get(col('msaRundownVersions').doc(eventId+'__v'+n))).data();if(!v||v.organizationId!==org)fail(404,'Versi tidak ditemukan.');
        await access(tx,actor,org,eventId,'rundown:edit',at);return {version:v};});
    },
    async restore(actor,org,eventId,value){enabled();
      head(value,['version'],{reason:true});if(!Number.isSafeInteger(value.version)||value.version<1)bad();
      return mutate(actor,org,eventId,'restore','rundown:edit',value,async({tx,old,at,event,canSaveTemplate})=>{
        if(!old)fail(404,'Susunan acara belum dibuat.');expected(old,value);
        const v=(await tx.get(col('msaRundownVersions').doc(eventId+'__v'+value.version))).data();if(!v||v.organizationId!==org)fail(404,'Versi tidak ditemukan.');
        const draft=stampDraft(old,{header:v.header,prepUntilItemId:v.prepUntilItemId,itemOrder:v.itemOrder,items:v.items,groups:v.groups,supplies:v.supplies,evaluation:v.evaluation},org,eventId,actor.uid,at);
        return {draft,reason:value.reason.trim(),result:{restored:true,...draftOut(draft,{event,canSaveTemplate})}};
      });
    },
    async field(actor,org,eventId){enabled();
      return db.runTransaction(async tx=>{const at=now(),ctx=await access(tx,actor,org,eventId,'rundown:read',at),d=(await tx.get(col('msaRundowns').doc(eventId))).data();
        const n=d?.organizationId===org?d.publishedVersion:null,v=n?(await tx.get(col('msaRundownVersions').doc(eventId+'__v'+n))).data():null;
        if(!v)fail(404,'Susunan acara belum terbit.');const label=ctx.event.picMembershipId?await picName(tx,root,ctx.event.picMembershipId):undefined;await access(tx,actor,org,eventId,'rundown:read',at);
        return fieldView(v,ctx.event,label);});
    },
    // Read-only planning workbook (spec 2H-b). Editors get the draft, readers the published version; TIM needs team:read. Contacts are never read.
    async workbook(actor,org,eventId,{published=false}={}){enabled();
      const data=await db.runTransaction(async tx=>{const at=now(),ctx=await access(tx,actor,org,eventId,'rundown:read',at);
        const can=async p=>{try{await access(tx,actor,org,eventId,p,at);return true;}catch(e){if(e.status===403)return false;throw e;}};
        const editor=await can('rundown:edit'),team=await can('team:read'),event=ctx.event;
        const d=(await tx.get(col('msaRundowns').doc(eventId))).data(),own=d?.organizationId===org?d:null;
        let rundown=null;
        if(editor&&!published)rundown=own;
        else{const n=own?.publishedVersion,v=n?(await tx.get(col('msaRundownVersions').doc(eventId+'__v'+n))).data():null;if(!v||v.organizationId!==org)fail(404,'Susunan acara belum terbit.');rundown=v;}
        const name=async(c,key)=>key?(await tx.get(col(c).doc(key))).data()?.name:undefined;
        const storyNames=[];for(const s of Array.isArray(event.storyIds)?event.storyIds.slice(0,50):[]){const n=id(s)?(await tx.get(col('msaStories').doc(s))).data()?.title:undefined;if(typeof n==='string')storyNames.push(n);}
        const out={event,organizationName:await name('msaCoreOrganizations',org),programName:event.programId?await name('msaCorePrograms',event.programId):undefined,picLabel:event.picMembershipId?await picName(tx,root,event.picMembershipId):undefined,storyNames,rundown,team:null};
        if(team){
          const q=col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','==',eventId),rows=await tx.get(q.limit(201));
          if(rows.size>200)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');
          const live=rows.docs.map(x=>({...x.data(),id:x.id})).filter(a=>a.resource?.type==='event'&&typeof a.type==='string'&&a.type.startsWith('event-')&&a.status==='active'&&(typeof a.validFrom!=='number'||a.validFrom<=at)&&a.validUntil>at);
          const accounts=new Map();for(const a of live)if(!accounts.has(a.uid))accounts.set(a.uid,(await tx.get(col('msaAccounts').doc(a.uid))).data());
          out.team=live.map(a=>{const x=accounts.get(a.uid);return {name:x?.fullName??x?.username??'Anggota '+String(a.uid).slice(0,8),role:teamRoles[a.type]??a.type,id:a.id};}).sort((a,b)=>a.name.localeCompare(b.name,'id')||a.id.localeCompare(b.id));
        }
        await access(tx,actor,org,eventId,'rundown:read',at);return out;});
      return Buffer.from(await planningWorkbook(data).arrayBuffer());
    }
  };
}

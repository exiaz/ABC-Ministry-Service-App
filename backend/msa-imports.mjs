// 2G-3: history import (preview, commit, rollback). Spec: docs/msa-plan/SPEC-2G-impor.md.
// Flags AUTHZ + M3 and a test-* namespace only. Permission history:import (org-manager, Superadmin).
// The server re-parses the uploaded file on every call; client rows are never trusted.
import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput,authProvider} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';
import {readWorkbook} from '../xlsx-reader.js';
import {parseWorkbookXml} from './workbook-xml.mjs';
import {parseHistoryWorkbook} from './msa-import-parser.mjs';

export const importLimits=Object.freeze({bytes:5*1024*1024,tabs:40,rows:2000,existingEvents:5000,chunk:100});
const PERMISSION='history:import';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const norm=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase();
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses impor riwayat ditolak.');
const rowRef=(tab,row)=>tab+'|'+row;
const batchView=b=>({id:b.id,status:b.status,fileName:b.fileName??null,created:b.created??0,kept:b.kept??[],keptEvents:b.keptEvents??[],removed:b.removed??0,notImported:b.notImported??0,contactsSkipped:b.contactsSkipped??0,revision:b.revision,createdAt:b.createdAt,updatedAt:b.updatedAt});

// Venue is required by the event model (2+ chars): location, then partner, then service name.
const venueOf=e=>[e.location,e.partner_name,e.service_name].find(v=>typeof v==='string'&&v.trim().length>=2);
const jakartaStart=(date,time)=>Date.parse(date+'T'+(time??'00:00')+':00Z')-7*3600000;
function eventDoc(e,{org,programId,batchId,tab,row,at,uid}){
  const pick=(k,v)=>v===null||v===undefined||v===''?{}:{[k]:v};
  return {
    organizationId:org,name:e.service_name,startDate:e.service_date,startTime:e.start_time??null,timezone:'Asia/Jakarta',startAt:jakartaStart(e.service_date,e.start_time),
    venue:venueOf(e),picMembershipId:null,programId,partnerId:null,partnerContactId:null,storyIds:[],
    theme:e.theme??null,activityType:e.activity_type??null,childrenServed:e.children_count??null,adultsServed:e.adults_count??null,
    documentationUrl:e.documentation_url??null,notes:e.notes??null,timeNotes:e.time_notes??null,
    // Historical text that has no field in the event model yet (2H-c). Contact is never stored here.
    importedFields:{...pick('period',e.period),...pick('organizationName',e.organization_name),...pick('programName',e.program_name),...pick('partnerName',e.partner_name),...pick('location',e.location),
      ...pick('puppetStory',e.puppet_story),...pick('internalPic',e.internal_pic),...pick('teamNames',e.team_names),...pick('teamCount',e.team_count),
      ...pick('workbookUrl',e.workbook_url),...pick('sourceEventId',e.event_id),...pick('attendanceSessionId',e.attendance_session_id)},
    imported:{batchId,tab,row,at},status:'draft',revision:1,createdAt:at,createdBy:uid,updatedAt:at,updatedBy:uid
  };
}

export function createMsaImports({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),events=col('msaServiceEvents'),batches=col('msaImportBatches');
  const enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||!m3Enabled(root))fail(503,'Impor riwayat uji tidak aktif.');core.enabled();};
  async function access(tx,actor,org,at){
    enabled();if(!id(org)||!await actor.check()||!await authProvider(auth)(actor.uid))denied();
    const {input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:authProvider(auth)});
    if(!evaluate({...input,permission:PERMISSION}).allowed)denied();
  }
  function fileBytes(file){
    if(typeof file!=='string'||!file||file.length>Math.ceil(importLimits.bytes/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(file))fail(400,'Berkas impor tidak valid atau lebih dari 5 MB.');
    const bytes=Buffer.from(file,'base64');if(bytes.length>importLimits.bytes)fail(413,'Berkas impor lebih dari 5 MB.');return bytes;
  }
  async function workbook(bytes){
    try{return await readWorkbook(new Blob([bytes]),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true,allowFormulas:true,maxBytes:importLimits.bytes,maxSheets:importLimits.tabs,maxRows:importLimits.rows});}
    catch(e){if(e.status)throw e;fail(400,e.message||'Berkas XLSX tidak valid.');}
  }
  function options(value){
    const hidden=value.includeHidden??[],programs=value.programs??{},confirm=value.confirm??[];
    if(!Array.isArray(hidden)||hidden.length>importLimits.tabs||!hidden.every(v=>typeof v==='string'&&v.length<=100))fail(400,'Pilihan tab tersembunyi tidak valid.');
    if(!programs||typeof programs!=='object'||Array.isArray(programs)||Object.keys(programs).length>importLimits.tabs||Object.values(programs).some(v=>v!==null&&!id(v)))fail(400,'Pemetaan program tidak valid.');
    if(!Array.isArray(confirm)||confirm.length>importLimits.rows||!confirm.every(v=>typeof v==='string'&&v.length<=120))fail(400,'Konfirmasi baris tidak valid.');
    return {includeHidden:new Set(hidden),programs,confirm:new Set(confirm)};
  }
  // Existing events give duplicate keys (date + venue) and source ids. Reads more than the 200 pilot cap on purpose: an incomplete set would hide duplicates.
  async function existing(tx,org){
    const r=await tx.get(events.where('organizationId','==',org).limit(importLimits.existingEvents+1));
    if(r.size>importLimits.existingEvents)fail(409,'Data pelayanan organisasi melebihi batas pemeriksaan duplikat impor.');
    const keys=new Set(),ids=new Set();
    for(const d of r.docs){const e=d.data();ids.add(d.id);if(e.startDate)keys.add(e.startDate+'|'+norm(e.venue));}
    return {keys,ids};
  }
  async function programList(tx,org){
    const r=await tx.get(col('msaCorePrograms').where('organizationId','==',org).limit(201));
    if(r.size>200)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');
    return r.docs.map(d=>({...d.data(),id:d.id})).filter(p=>p.status==='active').map(p=>({id:p.id,name:p.name}));
  }
  function analyse(book,known,opts){
    const parsed=parseHistoryWorkbook(book,{includeHidden:opts.includeHidden,existingKeys:known.keys});
    for(const tab of parsed.tabs)for(const r of tab.rows)if(r.status!=='galat'&&r.event.event_id&&known.ids.has(r.event.event_id)){parsed.summary[r.status]--;r.status='duplikat';parsed.summary.duplikat++;}
    return parsed;
  }
  // Rows to create: baru, plus confirmed perlu-ditinjau rows that have a date (the event model needs one). Everything else is counted, never dropped silently.
  function plan(parsed,opts){
    const create=[],notImported=[];let contactsSkipped=0;
    for(const tab of parsed.tabs){
      if(tab.kind!=='riwayat'||tab.skipped)continue;
      if(tab.rows.length&&!Object.hasOwn(opts.programs,tab.name))fail(400,'Pilih program (atau tanpa program) untuk tab "'+tab.name+'".');
      for(const r of tab.rows){
        const ref=rowRef(tab.name,r.row),ok=r.status==='baru'||r.status==='perlu-ditinjau'&&opts.confirm.has(ref)&&r.event.service_date;
        if(ok){create.push({tab:tab.name,row:r.row,event:r.event,programId:opts.programs[tab.name]});if(r.contact)contactsSkipped++;}
        else notImported.push({tab:tab.name,row:r.row,status:r.status});
      }
    }
    return {create,notImported,contactsSkipped};
  }
  async function checkPrograms(tx,org,programs){
    const active=new Set((await programList(tx,org)).map(p=>p.id));
    for(const p of new Set(Object.values(programs)))if(p!==null&&!active.has(p))fail(400,'Program tidak ditemukan atau tidak aktif.');
  }
  const publicRows=parsed=>parsed.tabs.map(t=>({name:t.name,hidden:t.hidden,kind:t.kind,reason:t.reason,skipped:t.skipped,
    rows:t.rows.map(r=>({row:r.row,ref:rowRef(t.name,r.row),status:r.status,event:r.event,hasContact:Boolean(r.contact),errors:r.errors,review:r.review}))}));

  return {
    enabled,
    async preview(actor,org,value){
      enabled();if(!value||typeof value!=='object')fail(400,'Data impor tidak valid.');
      const opts=options(value),book=await workbook(fileBytes(value.file));
      return db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,at);
        const known=await existing(tx,org),programs=await programList(tx,org),parsed=analyse(book,known,opts);
        await access(tx,actor,org,at);
        return {tabs:publicRows(parsed),summary:parsed.summary,programs,limits:importLimits};
      });
    },
    async commit(actor,org,value){
      enabled();coreMutationInput(value,['file','fileName','includeHidden','programs','confirm']);
      if(value.expectedRevision!==0)fail(400,'Impor baru harus memakai revisi 0.');
      if(value.fileName!==undefined&&(typeof value.fileName!=='string'||value.fileName.length>200||/[\p{Cc}\p{Cf}]/u.test(value.fileName)))fail(400,'Nama berkas tidak valid.');
      const bytes=fileBytes(value.file),opts=options(value),book=await workbook(bytes);
      const batchId='imp-'+hash(actor.uid+':'+value.requestId).slice(0,24),ref=batches.doc(batchId);
      // 'baris-berkas': planned rows are named by the row number of the spreadsheet. An unfinished batch planned by position must not resume with other rows.
      const fingerprint=hash(JSON.stringify(['baris-berkas',org,hash(bytes),value.fileName??null,stable({includeHidden:[...opts.includeHidden].sort(),programs:opts.programs,confirm:[...opts.confirm].sort()})]));
      // Step 1: fix the plan once and store it, so a retry after a failed chunk resumes the same rows (own events would otherwise look like duplicates).
      const batch=await db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,at);
        const old=(await tx.get(ref)).data();
        if(old){if(old.organizationId!==org)denied();if(old.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');return old;}
        await checkPrograms(tx,org,opts.programs);
        const p=plan(analyse(book,await existing(tx,org),opts),opts);
        if(!p.create.length)fail(400,'Tidak ada baris yang dapat diimpor.');
        const next={id:batchId,organizationId:org,status:'committing',fingerprint,fileName:value.fileName??null,reason:value.reason.trim(),
          planned:p.create.map(c=>({id:'evt-imp-'+hash(batchId+':'+rowRef(c.tab,c.row)).slice(0,24),tab:c.tab,row:c.row})),
          created:0,notImported:p.notImported.length,contactsSkipped:p.contactsSkipped,revision:1,createdAt:at,createdBy:actor.uid,updatedAt:at};
        await access(tx,actor,org,at);tx.create(ref,next);return next;
      });
      if(batch.status!=='committing')return {batchId,...batchView(batch)};
      // Step 2: write in chunks (Firestore transaction write limit). Rows come from the re-parsed file, matched by tab and row number.
      const rows=new Map();for(const t of parseHistoryWorkbook(book,{includeHidden:opts.includeHidden}).tabs)for(const r of t.rows)rows.set(rowRef(t.name,r.row),r.event);
      for(let i=0;i<batch.planned.length;i+=importLimits.chunk){
        const part=batch.planned.slice(i,i+importLimits.chunk);
        await db.runTransaction(async tx=>{
          const at=now();await access(tx,actor,org,at);
          const docs=await tx.getAll(...part.map(p=>events.doc(p.id)));
          await access(tx,actor,org,at);
          part.forEach((p,n)=>{
            const old=docs[n].data();
            if(old){if(old.imported?.batchId!==batchId)fail(409,'ID pelayanan impor bertabrakan dengan data lain.');return;}
            const e=rows.get(rowRef(p.tab,p.row));if(!e?.service_date)fail(409,'Isi berkas berubah selama impor.');
            const next={id:p.id,...eventDoc(e,{org,programId:opts.programs[p.tab],batchId,tab:p.tab,row:p.row,at,uid:actor.uid})};
            tx.create(events.doc(p.id),next);
            tx.create(col('msaEventAudit').doc(randomUUID()),{eventId:p.id,organizationId:org,actorUid:actor.uid,operation:'imported',reason:batch.reason,previous:null,next,at});
          });
        });
      }
      // Step 3: close the batch.
      return db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,at);const old=(await tx.get(ref)).data();
        if(old.status!=='committing')return {batchId,...batchView(old)};
        const next={...old,status:'committed',created:old.planned.length,revision:old.revision+1,updatedAt:at};
        tx.set(ref,next);tx.create(col('msaImportAudit').doc(randomUUID()),{batchId,organizationId:org,actorUid:actor.uid,operation:'committed',reason:old.reason,created:next.created,notImported:next.notImported,contactsSkipped:next.contactsSkipped,at});
        return {batchId,...batchView(next)};
      });
    },
    // Removes only events of this batch that nobody changed after the import (revision 1). Edited events stay and are listed.
    async rollback(actor,org,batchId,value){
      enabled();if(!id(batchId))fail(400,'ID impor tidak valid.');coreMutationInput(value,[]);
      const ref=batches.doc(batchId);
      const batch=await db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,at);const b=(await tx.get(ref)).data();
        if(!b||b.organizationId!==org)fail(404,'Impor tidak ditemukan.');
        if(b.status==='rolled-back')return b;
        if(b.revision!==value.expectedRevision)fail(409,'Data impor sudah berubah. Muat ulang sebelum mencoba lagi.');
        const next={...b,status:'rolling-back',rollbackReason:value.reason.trim(),revision:b.revision+1,updatedAt:at};tx.set(ref,next);return next;
      });
      if(batch.status==='rolled-back')return {batchId,...batchView(batch)};
      let removed=0;const kept=[];
      for(let i=0;i<batch.planned.length;i+=importLimits.chunk){
        const part=batch.planned.slice(i,i+importLimits.chunk);
        // Counted per attempt: Firestore runs the body again after a conflict.
        const done=await db.runTransaction(async tx=>{
          const at=now(),result={removed:0,kept:[]};await access(tx,actor,org,at);
          const docs=await tx.getAll(...part.map(p=>events.doc(p.id)));
          await access(tx,actor,org,at);
          part.forEach((p,n)=>{
            const old=docs[n].data();if(!old||old.imported?.batchId!==batchId)return;
            if(old.revision!==1||old.status!=='draft'){result.kept.push({id:p.id,name:old.name,startDate:old.startDate});return;}
            tx.delete(events.doc(p.id));result.removed++;
            tx.create(col('msaEventAudit').doc(randomUUID()),{eventId:p.id,organizationId:org,actorUid:actor.uid,operation:'import-rolled-back',reason:batch.rollbackReason,previous:old,next:null,at});
          });
          return result;
        });
        removed+=done.removed;kept.push(...done.kept);
      }
      return db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,at);const old=(await tx.get(ref)).data();
        const next={...old,status:'rolled-back',removed,kept:kept.map(e=>e.id),keptEvents:kept,revision:old.revision+1,updatedAt:at};
        tx.set(ref,next);tx.create(col('msaImportAudit').doc(randomUUID()),{batchId,organizationId:org,actorUid:actor.uid,operation:'rolled-back',reason:old.rollbackReason,removed,kept:kept.length,at});
        return {batchId,...batchView(next)};
      });
    },
    async list(actor,org){
      enabled();
      return db.runTransaction(async tx=>{
        const at=now();await access(tx,actor,org,at);
        const r=await tx.get(batches.where('organizationId','==',org).limit(201));if(r.size>200)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');
        await access(tx,actor,org,at);
        return {imports:r.docs.map(d=>batchView({...d.data(),id:d.id})).sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id))};
      });
    }
  };
}

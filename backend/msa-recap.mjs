// 2H-c-1: history recap (JSON list and XLSX export) over msaServiceEvents, live and imported.
// Spec: docs/msa-plan/SPEC-2H-c-rekap.md. Read only. Flags AUTHZ + M3 + STAGE9A and a test-* namespace.
// Read scope is delegated to events.readableRows (same logic as events.list). Contacts: JSON only, never in the XLSX.
import {buildWorkbook} from '../xlsx.js';
import {fail} from './msa-accounts.mjs';
import {authProvider} from './msa-core.mjs';
import {loadSnapshot} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';
import {CONTENT_TYPES,contentTypesOn,picName} from './msa-events.mjs';
import {historyHeaders,dateCell,timeCell} from './msa-sheet-templates.mjs';
import {derivePeriod} from './msa-import-parser.mjs';

export const recapLimits=Object.freeze({events:5000});
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const norm=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase();
const days=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const weekday=date=>/^\d{4}-\d{2}-\d{2}$/.test(date??'')?days[new Date(date+'T00:00:00Z').getUTCDay()]:null;
const contactKeys=['id','partnerId','organizationId','name','role','whatsapp','email','primary','status','revision'];
const text=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
// Formula injection guard for text cells; same idea as safeCell in msa-xlsx.mjs.
const safe=v=>v===null||v===undefined?'':typeof v==='number'?v:/^\s*[=+\-@]/u.test(String(v))?"'"+v:String(v);
const bad=()=>fail(400,'Filter rekap tidak valid.');
function parseFilter(filter){
  if(!filter||typeof filter!=='object'||Array.isArray(filter)||Object.keys(filter).some(k=>!['year','programId','period','partner','organization','contentType'].includes(k)||typeof filter[k]!=='string'))bad();
  const {year,programId,period,partner,organization,contentType}=filter;
  // Paket 4: '' means no content type recorded; only while ABC_MSA_EVENT_CONTENT_TYPE is on.
  if(contentType!==undefined&&(!contentTypesOn()||!['',...CONTENT_TYPES].includes(contentType)))bad();
  if(year!==undefined&&!/^\d{4}$/.test(year)||programId!==undefined&&programId!==''&&!id(programId))bad();
  if(period!==undefined&&!text(period,100)||partner!==undefined&&!text(partner,120)||organization!==undefined&&!text(organization,120))bad();
  return {year:year===undefined?undefined:Number(year),programId,period:period===undefined?undefined:norm(period),partner:partner===undefined?undefined:norm(partner),organization:organization===undefined?undefined:norm(organization),contentType};
}
const distinct=values=>[...new Set(values.filter(v=>typeof v==='string'&&v))].sort((a,b)=>a.localeCompare(b,'id'));
function total(rows,key){
  let sum=0,recorded=0,blank=0;
  for(const r of rows){if(typeof r[key]==='number'){sum+=r[key];recorded++;}else blank++;}
  return {sum,recorded,blank};
}

export function createMsaRecap({db,root,auth,core,events,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n);
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Rekap riwayat uji tidak aktif.');
    core.enabled();events.enabled();
  };
  async function orgAllows(tx,actor,org,permission){
    const {input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now,providerCheck:authProvider(auth)});
    return evaluate({...input,permission}).allowed;
  }
  // Event read scope, plus whole-organization read for history:import holders (user decision 6 Dec 2026: an importer may review the recap).
  async function readableRows(tx,actor,org,rows){
    try{return await events.readableRows(tx,actor,org,rows);}
    catch(e){if(e.status!==403||!await actor.check()||!await orgAllows(tx,actor,org,'history:import'))throw e;return rows;}
  }
  // One transaction: reads only. Returns the readable rows (with the event id), the display rows and the contact flag.
  async function load(tx,actor,org){
    if(!id(org))fail(403,'Akses rekap riwayat ditolak.');
    await readableRows(tx,actor,org,[]);
    const snap=await tx.get(col('msaServiceEvents').where('organizationId','==',org).limit(recapLimits.events+1));
    if(snap.size>recapLimits.events)fail(409,'Data pelayanan organisasi melebihi batas rekap.');
    const all=snap.docs.map(d=>({...d.data(),id:d.id}));
    const readable=await readableRows(tx,actor,org,all);
    const programs=new Map((await core.authority.bounded(tx,col('msaCorePrograms').where('organizationId','==',org))).map(p=>[p.id,p.name]));
    // Contacts need partner-contact:read at organization scope; a program PIC (partial scope) never gets them.
    let contacts=false;
    if(readable===all){
      contacts=await orgAllows(tx,actor,org,'partner-contact:read');
    }
    // A service made in MSA has no imported text: its organization, period and stories come from its own fields.
    const organizationName=(await tx.get(col('msaCoreOrganizations').doc(org))).data()?.name??null;
    const storyIds=[...new Set(readable.flatMap(e=>Array.isArray(e.storyIds)?e.storyIds.filter(id):[]))];
    const stories=new Map((storyIds.length?await tx.getAll(...storyIds.map(s=>col('msaStories').doc(s))):[]).map((d,i)=>[storyIds[i],d.data()?.title]));
    const pics=new Map(),rows=[];
    for(const e of readable.sort((a,b)=>(a.startAt??0)-(b.startAt??0)||a.id.localeCompare(b.id))){
      const f=e.importedFields??{},program=programs.get(e.programId)??f.programName??null,made=!e.imported;
      if(e.picMembershipId&&!pics.has(e.picMembershipId))pics.set(e.picMembershipId,await picName(tx,root,e.picMembershipId));
      const row={
        id:e.id,year:/^\d{4}/.test(e.startDate??'')?Number(e.startDate.slice(0,4)):null,date:e.startDate??null,weekday:weekday(e.startDate),time:e.startTime??null,
        organization:f.organizationName??(made?organizationName:null),program,programId:e.programId??null,period:f.period??(made&&e.startDate?derivePeriod(e.startDate,program).value:null),name:e.name??null,
        partner:e.partnerSnapshot?.name??f.partnerName??null,location:f.location??e.venue??null,theme:e.theme??null,puppetStory:f.puppetStory??(e.storyIds?.map(s=>stories.get(s)).filter(Boolean).join(', ')||null),activityType:e.activityType??null,
        pic:f.internalPic??pics.get(e.picMembershipId)??null,team:f.teamNames??null,teamCount:f.teamCount??null,
        children:typeof e.childrenServed==='number'?e.childrenServed:null,adults:typeof e.adultsServed==='number'?e.adultsServed:null,
        documentationUrl:e.documentationUrl??null,notes:e.notes??null,workbookUrl:f.workbookUrl??null,timeNotes:e.timeNotes??null,sessionId:f.attendanceSessionId??null,imported:Boolean(e.imported),status:e.status??null,
        ...(contentTypesOn()?{contentType:e.contentType??null}:{})
      };
      if(contacts&&e.partnerContactId){
        const c=(await tx.get(col('msaPartnerContacts').doc(e.partnerContactId))).data();
        if(c&&c.organizationId===org)row.partnerContact=Object.fromEntries(contactKeys.map(k=>[k,c[k]]));
      }
      rows.push(row);
    }
    return {rows,contacts,programs};
  }
  function apply(rows,f){
    return rows.filter(r=>(f.year===undefined||r.year===f.year)&&(f.programId===undefined||r.programId===(f.programId||null))
      &&(f.period===undefined||norm(r.period)===f.period)&&(f.partner===undefined||norm(r.partner)===f.partner)&&(f.organization===undefined||norm(r.organization)===f.organization)&&(f.contentType===undefined||(r.contentType??'')===f.contentType));
  }
  // Internal columns (programId, workbookUrl, timeNotes, sessionId) feed filters and the XLSX only.
  const publicRow=({programId,workbookUrl,timeNotes,sessionId,...r})=>r;
  // Services made in MSA have no team text: count the different people on their team and divisions. Never return who they are.
  async function countTeams(tx,org,rows){
    const made=rows.filter(r=>!r.imported),queries=[];
    for(let i=0;i<made.length;i+=30)queries.push(core.authority.bounded(tx,col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','in',made.slice(i,i+30).map(r=>r.id)),30*200));
    const people=new Map();
    for(const a of (await Promise.all(queries)).flat())if((a.type==='event-team'||a.type==='event-division')&&a.resource.type==='event'&&a.status!=='revoked')people.set(a.resource.id,(people.get(a.resource.id)??new Set()).add(a.uid));
    for(const r of made)r.teamCount=people.get(r.id)?.size??null;
  }
  async function query(actor,org,filter){
    enabled();const f=parseFilter(filter);
    return db.runTransaction(async tx=>{
      const {rows,contacts,programs}=await load(tx,actor,org),shown=apply(rows,f);
      await countTeams(tx,org,shown);
      await readableRows(tx,actor,org,[]);
      return {rows:shown,contacts,filters:{
        years:[...new Set(rows.map(r=>r.year).filter(Number.isInteger))].sort((a,b)=>a-b),
        programs:[...new Set(rows.map(r=>r.programId).filter(Boolean))].map(pid=>({id:pid,name:programs.get(pid)??rows.find(r=>r.programId===pid)?.program??pid})).sort((a,b)=>a.name.localeCompare(b.name,'id')),
        periods:distinct(rows.map(r=>r.period)),partners:distinct(rows.map(r=>r.partner)),organizations:distinct(rows.map(r=>r.organization)),...(contentTypesOn()?{contentTypes:[...CONTENT_TYPES]}:{})}};
    });
  }
  // 5A: month counts for the organization report; never rows, names or contacts. Readers see their event read scope;
  // reports:organization:read (D4, leaders) counts every event of the organization.
  async function aggregate(actor,org,filter={}){
    enabled();
    if(!id(org)||Object.keys(filter).length!==1||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Bulan laporan tidak valid.');
    const {month}=filter;
    return db.runTransaction(async tx=>{
      let rows;
      if(await orgAllows(tx,actor,org,'reports:organization:read')){
        const snap=await tx.get(col('msaServiceEvents').where('organizationId','==',org).limit(recapLimits.events+1));
        if(snap.size>recapLimits.events)fail(409,'Data pelayanan organisasi melebihi batas rekap.');
        const programs=new Map((await core.authority.bounded(tx,col('msaCorePrograms').where('organizationId','==',org))).map(p=>[p.id,p.name]));
        rows=snap.docs.map(d=>d.data()).map(e=>({date:e.startDate??null,program:programs.get(e.programId)??e.importedFields?.programName??null,
          children:typeof e.childrenServed==='number'?e.childrenServed:null,adults:typeof e.adultsServed==='number'?e.adultsServed:null,imported:Boolean(e.imported),contentType:e.contentType??null,status:e.status}));
        if(!await actor.check()||!await orgAllows(tx,actor,org,'reports:organization:read'))fail(403,'Akses rekap riwayat ditolak.');
      }else{rows=(await load(tx,actor,org)).rows;await readableRows(tx,actor,org,[]);}
      // A cancelled service did not take place.
      const held=rows.filter(r=>r.status!=='cancelled'&&typeof r.date==='string'&&r.date.startsWith(month)),byProgram=new Map();
      for(const r of held)byProgram.set(r.program??null,(byProgram.get(r.program??null)??0)+1);
      const counted=key=>{const values=held.map(r=>r[key]),recorded=values.filter(v=>typeof v==='number');return {total:recorded.reduce((a,b)=>a+b,0),recorded:recorded.length,blank:values.length-recorded.length};};
      return {count:held.length,imported:held.filter(r=>r.imported).length,
        byProgram:[...byProgram].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||String(a.name).localeCompare(String(b.name),'id')),
        children:counted('children'),adults:counted('adults'),
        // Paket 4: service count per content type; services recorded before the field (and imports) count as unrecorded.
        ...(contentTypesOn()?{byContentType:Object.fromEntries(['unrecorded',...CONTENT_TYPES].map(k=>[k,held.filter(r=>(CONTENT_TYPES.includes(r.contentType)?r.contentType:'unrecorded')===k).length]).filter(([,n])=>n))}:{})};
    });
  }
  return {
    enabled,
    aggregate,
    async list(actor,org,filter={}){
      const {rows,contacts,filters}=await query(actor,org,filter);
      const held=rows.filter(r=>r.status!=='cancelled');
      return {rows:rows.map(publicRow),totals:{services:held.length,cancelled:rows.length-held.length,children:total(held,'children'),adults:total(held,'adults')},filters,contactsIncluded:contacts};
    },
    // Contacts are never exported: column H stays blank. The columns are exactly those of the Riwayat template, so a cancelled service says so in Catatan.
    async exportXlsx(actor,org,filter={}){
      const {rows}=await query(actor,org,filter);
      const sheetRows=rows.map(r=>[dateCell(r.date),timeCell(r.time),...[r.organization,r.program,r.period,r.name,r.partner,null,r.location,r.theme,r.puppetStory,r.activityType,r.pic,r.team,r.teamCount,r.children,r.adults,r.documentationUrl,r.workbookUrl,r.status==='cancelled'?['Dibatalkan',r.notes].filter(Boolean).join('. '):r.notes,r.id,r.timeNotes,r.sessionId].map(safe)]);
      const book=await buildWorkbook([],{sheets:[{name:'Riwayat',rows:[historyHeaders,...sheetRows]}]});
      return Buffer.from(await book.arrayBuffer());
    }
  };
}

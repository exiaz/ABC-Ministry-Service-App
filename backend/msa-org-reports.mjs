import {fail} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot} from './msa-authz-store.mjs';
import {authProvider} from './msa-core.mjs';

// 5A-1: monthly organization activity report (docs/msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md). Read only, counts only.
// Each section reads through its own module's list(), so per-item authorization stays there; a section the actor may not read is left out.
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const SECTION_PERMISSIONS={services:'events:read',receipts:'finance:receipts:read',cash:'finance:cash:read',inventory:'inventory:stock:read',office:'office:attendance:review',volunteers:'volunteers:read'};
// shortcut: each section pages through at most 2000 source rows; past that the report fails with 409. Add a monthly projection when an organization grows past it.
const MAX_ROWS=2000;
const tooMany=()=>fail(409,'Data terlalu banyak untuk laporan satu bulan.');
const WAITING=['submitted','missing_info','pending_verification'];
const counted=(rows,key)=>{const values=rows.map(r=>r[key]),recorded=values.filter(v=>typeof v==='number');return {total:recorded.reduce((a,b)=>a+b,0),recorded:recorded.length,blank:values.length-recorded.length};};

export async function buildOrgReport({month,can,api,monthStart,monthEnd}){
  const sections=[],report={};
  // The source module has the last word: a 403 there (for example events:read without a core membership, or a custodian with
  // location-scoped stock access) or a 503 (a report flag of that module is off) leaves the section out.
  const section=async(name,build)=>{try{report[name]=await build();sections.push(name);}catch(e){if(e.status!==403&&e.status!==503)throw e;}};
  if(can('events:read')&&api.recap)await section('services',async()=>{
    const {rows}=await api.recap.list({year:month.slice(0,4)});
    const held=rows.filter(r=>typeof r.date==='string'&&r.date.startsWith(month));
    const programs=new Map();
    for(const r of held){const key=r.program??null;programs.set(key,(programs.get(key)??0)+1);}
    return {count:held.length,imported:held.filter(r=>r.imported).length,
      byProgram:[...programs].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||String(a.name).localeCompare(String(b.name),'id')),
      children:counted(held,'children'),adults:counted(held,'adults')};
  });
  if(can('finance:receipts:read')&&api.financeReceipts)await section('receipts',async()=>{
    const rows=[];let cursor;
    do{
      const page=await api.financeReceipts.list({limit:'100',...(cursor?{cursor}:{})});
      rows.push(...page.receipts);cursor=page.nextCursor;
      if(rows.length>MAX_ROWS)tooMany();
    }while(cursor);
    const inMonth=rows.filter(r=>typeof r.purchaseDate==='string'&&r.purchaseDate.startsWith(month));
    // Brief: "Approved financial reporting"; reconciled receipts were approved first.
    const approved=inMonth.filter(r=>r.status==='approved'||r.status==='reconciled');
    return {approved:approved.length,approvedTotal:approved.reduce((sum,r)=>sum+r.total,0),waiting:inMonth.filter(r=>WAITING.includes(r.status)).length,rejected:inMonth.filter(r=>r.status==='rejected').length};
  });
  if(can('finance:cash:read')&&api.financeCash)await section('cash',async()=>{
    const funds=[];let cursor,read=0;
    do{const page=await api.financeCash.list({limit:'100',...(cursor?{cursor}:{})});funds.push(...page.funds);cursor=page.nextCursor;}while(cursor&&funds.length<=MAX_ROWS);
    if(funds.length>MAX_ROWS)tooMany();
    let cashIn=0,cashOut=0;
    for(const fund of funds){
      // Entries come newest first; stop once a page reaches entries from before the month.
      let page,next;
      do{
        page=await api.financeCash.list({fundId:fund.id,limit:'100',...(next?{cursor:next}:{})});
        read+=page.entries.length;if(read>MAX_ROWS)tooMany();
        for(const e of page.entries)if(e.at>=monthStart&&e.at<monthEnd&&e.amount>0){if(e.direction==='in')cashIn+=e.amount;else cashOut+=e.amount;}
        next=page.nextCursor;
      }while(next&&page.entries.at(-1)?.at>=monthStart);
    }
    return {funds:funds.length,in:cashIn,out:cashOut};
  });
  if(can('inventory:stock:read')&&api.inventoryStock)await section('inventory',async()=>{
    const {organizationReport:{pairs,movements,byUnit}}=await api.inventoryStock.list({month});
    return {pairs,movements,byUnit};
  });
  // D2: counts only; the volunteers module checks volunteers:read itself.
  if(can('volunteers:read')&&api.volunteers?.aggregate)await section('volunteers',async()=>{const {month:_,...counts}=await api.volunteers.aggregate({month});return counts;});
  // D3: counts only (no uids, names or coordinates); the office module checks office:attendance:review itself.
  if(can('office:attendance:review')&&api.officeAttendance?.aggregate)await section('office',async()=>{const {month:_,...counts}=await api.officeAttendance.aggregate({month});return counts;});
  return {sections,...report};
}

export function createMsaOrgReports({db,root,auth,core,api,now=Date.now}){
  const providerCheck=authProvider(auth);
  const enabled=()=>{core.enabled();if(process.env.ABC_MSA_ORG_REPORTS!=='1'||!root.id.startsWith('test-'))fail(503,'Laporan organisasi uji tidak aktif.');};
  async function report(actor,org,filter={}){
    enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    const keys=Object.keys(filter);
    if(keys.some(k=>k!=='month')||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Bulan laporan tidak valid.');
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))fail(403,'Akses laporan organisasi ditolak.');
    const at=now();
    const {input,o}=await db.runTransaction(tx=>loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck}));
    if(o?.id!==org||o.status!=='active')fail(403,'Akses laporan organisasi ditolak.');
    const allowed=new Set(Object.values(SECTION_PERMISSIONS).filter(permission=>evaluate({...input,permission}).allowed));
    if(!allowed.size)fail(403,'Akses laporan organisasi ditolak.');
    // A section whose module is switched off is left out instead of failing the whole report.
    const live={};
    for(const name of ['recap','financeReceipts','financeCash','inventoryStock','officeAttendance','volunteers']){
      const m=api[name];
      try{if(m){await m.enabled();live[name]={list:f=>m.list(actor,org,f),...(typeof m.aggregate==='function'?{aggregate:f=>m.aggregate(actor,org,f)}:{})};}}catch(e){if(e.status!==503)throw e;}
    }
    // Month bounds in Asia/Jakarta (UTC+7, no daylight saving).
    const [y,m]=filter.month.split('-').map(Number);
    const monthStart=Date.UTC(y,m-1,1)-7*3600e3,monthEnd=Date.UTC(y,m,1)-7*3600e3;
    const result=await buildOrgReport({month:filter.month,can:p=>allowed.has(p),api:live,monthStart,monthEnd});
    if(!await actor.check())fail(401,'Sesi berakhir. Masuk kembali.');
    return {report:{organizationId:org,month:filter.month,generatedAt:at,...result}};
  }
  return {enabled,report};
}

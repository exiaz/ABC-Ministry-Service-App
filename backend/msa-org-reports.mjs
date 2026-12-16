import {fail} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot} from './msa-authz-store.mjs';
import {authProvider} from './msa-core.mjs';

// 5A-1: monthly organization activity report (docs/msa-plan/SPEC-5A-laporan-aktivitas-DRAF.md). Read only, counts only.
// Each section comes from its module's aggregate(), which checks the module's own read permission or reports:organization:read (D4)
// and never returns rows; a section the actor may not read is left out.
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const REPORT_PERMISSION='reports:organization:read';
const SECTIONS=[['services','recap','events:read'],['receipts','financeReceipts','finance:receipts:read'],['cash','financeCash','finance:cash:read'],
  ['inventory','inventoryStock','inventory:stock:read'],['volunteers','volunteers','volunteers:read'],['office','officeAttendance','office:attendance:review']];
const SECTION_PERMISSIONS=[...SECTIONS.map(([,,permission])=>permission),REPORT_PERMISSION];

export async function buildOrgReport({month,can,api}){
  const sections=[],report={};
  for(const [name,module,permission] of SECTIONS){
    if(!(can(permission)||can(REPORT_PERMISSION))||!api[module]?.aggregate)continue;
    // The source module has the last word: a 403 there (for example events:read without a core membership, or a custodian with
    // location-scoped stock access) or a 503 (a report flag of that module is off) leaves the section out.
    try{const {month:_,...counts}=await api[module].aggregate({month});report[name]=counts;sections.push(name);}
    catch(e){if(e.status!==403&&e.status!==503)throw e;}
  }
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
    const allowed=new Set(SECTION_PERMISSIONS.filter(permission=>evaluate({...input,permission}).allowed));
    if(!allowed.size)fail(403,'Akses laporan organisasi ditolak.');
    // A section whose module is switched off is left out instead of failing the whole report.
    const live={};
    for(const name of new Set(SECTIONS.map(([,module])=>module))){
      const m=api[name];
      try{if(typeof m?.aggregate==='function'){await m.enabled();live[name]={aggregate:f=>m.aggregate(actor,org,f)};}}catch(e){if(e.status!==503)throw e;}
    }
    const result=await buildOrgReport({month:filter.month,can:p=>allowed.has(p),api:live});
    if(!await actor.check())fail(401,'Sesi berakhir. Masuk kembali.');
    return {report:{organizationId:org,month:filter.month,generatedAt:at,...result}};
  }
  return {enabled,report};
}

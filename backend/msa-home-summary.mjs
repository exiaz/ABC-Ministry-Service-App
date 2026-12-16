import {fail} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot} from './msa-authz-store.mjs';
import {authProvider} from './msa-core.mjs';

// R2: read-only home summary ("Perlu tindakan" + center-button actions) for one organization.
// Counts come from the modules' own list() calls, so per-item authorization stays in those modules.
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const denied=()=>fail(403,'Akses ringkasan beranda ditolak.');
const PERMISSIONS=['organization:read','office:attendance:record','office:attendance:review','finance:receipts:read','finance:receipts:submit','finance:receipts:review','finance:receipts:approve',
  'inventory:stock:record','inventory:counts:approve','inventory:loans:request','inventory:loans:approve','inventory:loans:release','inventory:transfers:manage','assignments:manage'];
const ACTIONS=[
  {kind:'receipt-submit',label:'Ajukan nota',href:'/msa-finance.html#nota',icon:'receipt',permission:'finance:receipts:submit',api:'financeReceipts'},
  {kind:'office-checkin',label:'Check-in',href:'/msa-office.html#saya',icon:'map-pin',permission:'office:attendance:record',api:'officeAttendance'},
  {kind:'stock-record',label:'Catat barang',href:'/msa-inventory.html#stok',icon:'package',permission:'inventory:stock:record',api:'inventoryStock'},
  {kind:'loan-request',label:'Pinjam barang',href:'/msa-inventory.html#pinjam',icon:'hand',permission:'inventory:loans:request',api:'inventoryLoans'}
];

// A module that is switched off (503) or refuses this account (403) simply contributes nothing.
async function optional(run){try{return await run();}catch(e){if([403,404,503].includes(e.status))return undefined;throw e;}}

// Pure part, unit-tested: turns permission answers and module list results into the response.
// today: YYYY-MM-DD in Asia/Jakarta, used for due dates.
export async function buildHomeSummary({uid,can,api,today}){
  const tasks=[],actions=[];
  if(can('office:attendance:review')&&api.officeAttendance){
    // shortcut: counts the first 100 records under review; add a count() aggregation when review queues grow past that.
    const page=await optional(()=>api.officeAttendance.list({status:'review',limit:'100'}));
    const count=page?.records?.filter(r=>r.uid!==uid).length??0;
    if(count)tasks.push({kind:'office-review',count,more:Boolean(page.nextCursor),href:'/msa-office.html#tinjau'});
  }
  const review=can('finance:receipts:review'),approve=can('finance:receipts:approve');
  if((review||approve)&&api.financeReceipts){
    const page=await optional(()=>api.financeReceipts.list({limit:'1'}));
    const count=(review?page?.followUp?.submitted??0:0)+(approve?page?.followUp?.pendingVerification??0:0);
    if(count)tasks.push({kind:'receipts-waiting',count,more:false,href:'/msa-finance.html#nota'});
  }
  if(can('inventory:counts:approve')&&api.inventoryCounts){
    // shortcut: reads the first 100 counts of the organization; filter by status in the store when counts grow past that.
    const page=await optional(()=>api.inventoryCounts.list({limit:'100'}));
    const count=page?.counts?.filter(c=>c.status==='submitted'&&!c.counterUids?.includes(uid)&&Object.values(c.lines??{}).some(l=>l.variance!==0)).length??0;
    if(count)tasks.push({kind:'count-variance',count,more:Boolean(page.nextCursor),href:'/msa-inventory.html#opname'});
  }
  if(can('inventory:transfers:manage')&&can('inventory:stock:record')&&api.inventoryTransfers){
    // Transfers in transit that this account may receive (the sender cannot).
    // shortcut: reads the first 100 transfers of the organization; filter by status in the store when transfers grow past that.
    const page=await optional(()=>api.inventoryTransfers.list({limit:'100'}));
    const count=page?.transfers?.filter(t=>t.status==='in_transit'&&t.senderUid!==uid).length??0;
    if(count)tasks.push({kind:'transfer-incoming',count,more:Boolean(page.nextCursor),href:'/msa-inventory.html#transfer'});
  }
  if(can('inventory:stock:record')&&api.inventoryStock){
    // Batches with stock that expire within 30 days or already expired (brief §10 "Expiring goods").
    const page=await optional(()=>api.inventoryStock.list({expiring:'1'}));
    const count=page?.batches?.length??0;
    if(count)tasks.push({kind:'batch-expiring',count,more:Boolean(page.more),href:'/msa-inventory.html#stok'});
  }
  const approver=can('inventory:loans:approve'),releaser=can('inventory:loans:release')&&Boolean(today);
  if((approver||releaser)&&api.inventoryLoans){
    // shortcut: reads the first 100 loans of the organization; filter by status in the store when loans grow past that.
    const page=await optional(()=>api.inventoryLoans.list({limit:'100'}));
    const more=Boolean(page?.nextCursor),loans=page?.loans??[];
    // Brief §7 "Pending inventory/finance items": requests the account may approve (never its own, as the loans module enforces).
    const waiting=approver?loans.filter(l=>l.status==='requested'&&l.borrowerUid!==uid).length:0;
    if(waiting)tasks.push({kind:'loan-approval',count:waiting,more,href:'/msa-inventory.html#pinjam'});
    // Loans still out after their due date (brief §8 "Return verification"); the releaser follows them up.
    const late=releaser?loans.filter(l=>l.status==='checked_out'&&typeof l.dueOn==='string'&&l.dueOn<today).length:0;
    if(late)tasks.push({kind:'loan-overdue',count:late,more,href:'/msa-inventory.html#pinjam'});
  }
  if(can('assignments:manage')&&api.assignments?.mentors){
    // Groups this account may change that have no fixed Mentor today (defaultMentorAt always returns an object; mentorId is empty then).
    // shortcut: mentors() reads every group of the legacy source (pilot limit 200); add a count query when that grows.
    const view=await optional(()=>api.assignments.mentors());
    const count=view?.groups?.filter(g=>g.canChange===true&&!g.mentor?.mentorId).length??0;
    if(count)tasks.push({kind:'group-no-mentor',count,more:false,href:'/msa-assignments.html#mentor'});
  }
  for(const action of ACTIONS){
    if(!can(action.permission)||!api[action.api])continue;
    if(await optional(async()=>{await api[action.api].enabled();return true;})){const {permission,api:_,...view}=action;actions.push(view);}
  }
  return {tasks,actions};
}

export function createMsaHomeSummary({db,root,auth,core,api,now=Date.now}){
  const providerCheck=authProvider(auth);
  async function summary(actor,org){
    core.enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const at=now();
    const {input,o}=await db.runTransaction(tx=>loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck}));
    if(o?.id!==org||o.status!=='active')denied();
    const allowed=new Set(PERMISSIONS.filter(permission=>evaluate({...input,permission}).allowed));
    // Same answer as other organization endpoints for an account with no role here.
    if(!allowed.size)denied();
    const bound=Object.fromEntries(Object.entries(api).filter(([,m])=>m&&typeof m.list==='function'&&typeof m.enabled==='function')
      .map(([name,m])=>[name,{enabled:()=>m.enabled(),list:filter=>m.list(actor,org,filter),...(typeof m.mentors==='function'?{mentors:()=>m.mentors(actor,org)}:{})}]));
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);
    const result=await buildHomeSummary({uid:actor.uid,can:p=>allowed.has(p),api:bound,today});
    if(!await actor.check())fail(401,'Sesi berakhir. Masuk kembali.');
    return {organizationId:org,...result};
  }
  return {enabled:()=>core.enabled(),summary};
}

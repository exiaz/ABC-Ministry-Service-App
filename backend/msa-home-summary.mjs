import {fail,hash} from './msa-accounts.mjs';
import {custodianEnabled,evaluate} from './msa-authz.mjs';
import {loadSnapshot} from './msa-authz-store.mjs';
import {authProvider} from './msa-core.mjs';

// R2 + 4E: read-only home summary ("Hari ini", "Perlu tindakan", tanggung jawab kustodian/pribadi/pemimpin, + aksi tombol tengah).
// Every count and status comes from the owning module's own authorized call, so per-item authorization stays in those modules.
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const denied=()=>fail(403,'Akses ringkasan beranda ditolak.');
const PERMISSIONS=['organization:read','office:attendance:record','office:attendance:review','finance:receipts:read','finance:receipts:submit','finance:receipts:review','finance:receipts:approve',
  'inventory:stock:record','inventory:counts:approve','inventory:loans:read','inventory:loans:request','inventory:loans:approve','inventory:loans:release','inventory:transfers:manage','assignments:manage',
  'invitations:send','reports:organization:read','attendance:summary:read'];
const ACTIONS=[
  {kind:'receipt-submit',label:'Ajukan nota',href:'/msa-finance.html#nota',icon:'receipt',permission:'finance:receipts:submit',api:'financeReceipts'},
  {kind:'office-checkin',label:'Check-in',href:'/msa-office.html#saya',icon:'map-pin',permission:'office:attendance:record',api:'officeAttendance'},
  {kind:'stock-record',label:'Catat barang',href:'/msa-inventory.html#stok',icon:'package',permission:'inventory:stock:record',api:'inventoryStock'},
  {kind:'loan-request',label:'Pinjam barang',href:'/msa-inventory.html#pinjam',icon:'hand',permission:'inventory:loans:request',api:'inventoryLoans'}
];

// A module that is switched off (503) or refuses this account (403) simply contributes nothing.
async function optional(run){try{return await run();}catch(e){if([403,404,503].includes(e.status))return undefined;throw e;}}

// Pure part, unit-tested: turns permission answers and module list results into the response.
// today: YYYY-MM-DD in Asia/Jakarta, used for due dates, personal today status, and current-month summary.
export async function buildHomeSummary({uid,can,api,today,custodyLocations=[],orgId='',canInvitationFollowUps=false}){
  const tasks=[],actions=[];
  let officeToday;
  if(can('office:attendance:record')&&today&&api.officeAttendance){
    try{
      await api.officeAttendance.enabled();
      const own=await api.officeAttendance.list({recordId:'att-'+hash(JSON.stringify([uid,today])).slice(0,24)});
      const rec=own?.record;
      if(rec?.kind==='leave')officeToday={state:'leave',leaveType:rec.leave?.type??'izin',status:rec.status};
      else if(rec?.checkOut)officeToday={state:'checked_out',checkInAt:rec.checkIn?.at,checkOutAt:rec.checkOut.at,status:rec.status};
      else if(rec)officeToday={state:'checked_in',checkInAt:rec.checkIn?.at,status:rec.status};
    }catch(e){
      if(e.status===404)officeToday={state:'none'};
      else if(![403,503].includes(e.status))throw e;
    }
  }
  if(can('office:attendance:review')&&api.officeAttendance){
    // shortcut: counts the first 100 records under review; add a count() aggregation when review queues grow past that.
    const page=await optional(()=>api.officeAttendance.list({status:'review',limit:'100'}));
    const count=page?.records?.filter(r=>r.uid!==uid).length??0;
    if(count)tasks.push({kind:'office-review',count,more:Boolean(page.nextCursor),href:'/msa-office.html#tinjau'});
  }
  const review=can('finance:receipts:review'),approve=can('finance:receipts:approve'),submitOwn=can('finance:receipts:submit')&&can('finance:receipts:read');
  if((review||approve||submitOwn)&&api.financeReceipts){
    const page=await optional(()=>api.financeReceipts.list({limit:'1'}));
    const count=(review?page?.followUp?.submitted??0:0)+(approve?page?.followUp?.pendingVerification??0:0);
    if(count)tasks.push({kind:'receipts-waiting',count,more:false,href:'/msa-finance.html#nota'});
    if(submitOwn&&page?.followUp?.missingInfo>0){
      const missing=await optional(()=>api.financeReceipts.list({status:'missing_info',limit:'100'}));
      const mine=missing?.receipts?.filter(r=>r.purchaserUid===uid).length??0;
      if(mine)tasks.push({kind:'receipt-fix',count:mine,more:Boolean(missing.nextCursor),href:'/msa-finance.html#nota'});
    }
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
  const borrower=can('inventory:loans:request')&&can('inventory:loans:read')&&Boolean(today);
  let personal;
  if((approver||releaser||borrower)&&api.inventoryLoans){
    // shortcut: reads the first 100 loans of the organization; filter by status in the store when loans grow past that.
    const page=await optional(()=>api.inventoryLoans.list({limit:'100'}));
    const more=Boolean(page?.nextCursor),loans=page?.loans??[];
    // Brief §7 "Pending inventory/finance items": requests the account may approve (never its own, as the loans module enforces).
    const waiting=approver?loans.filter(l=>l.status==='requested'&&l.borrowerUid!==uid).length:0;
    if(waiting)tasks.push({kind:'loan-approval',count:waiting,more,href:'/msa-inventory.html#pinjam'});
    // Loans still out after their due date (brief §8 "Return verification"); the releaser follows them up.
    const late=releaser?loans.filter(l=>l.status==='checked_out'&&typeof l.dueOn==='string'&&l.dueOn<today).length:0;
    if(late)tasks.push({kind:'loan-overdue',count:late,more,href:'/msa-inventory.html#pinjam'});
    if(borrower){
      const mine=loans.filter(l=>l.borrowerUid===uid&&l.status==='checked_out');
      const myLate=mine.filter(l=>typeof l.dueOn==='string'&&l.dueOn<today).length;
      if(myLate)tasks.push({kind:'my-loan-overdue',count:myLate,more,href:'/msa-inventory.html#pinjam'});
      if(mine.length)personal={activeLoans:mine.length,overdueLoans:myLate};
    }
  }
  let custody;
  if(custodyLocations.length){
    custody={locations:custodyLocations.length};
    // shortcut: caps location-scoped custody scans at 20 locations per home load.
    const locs=custodyLocations.slice(0,20);
    if(!releaser&&today&&api.inventoryLoans){
      const seen=new Set();let more=custodyLocations.length>locs.length;
      for(const loc of locs){
        const page=await optional(()=>api.inventoryLoans.list({locationId:loc.id,limit:'100'}));
        if(page?.nextCursor)more=true;
        for(const l of page?.loans??[])if(l.status==='checked_out'&&typeof l.dueOn==='string'&&l.dueOn<today&&l.id)seen.add(l.id);
      }
      if(seen.size)tasks.push({kind:'loan-overdue',count:seen.size,more,href:'/msa-inventory.html#pinjam'});
    }
    if(api.inventoryUnits){
      const seen=new Set();let more=custodyLocations.length>locs.length;
      for(const loc of locs){
        const page=await optional(()=>api.inventoryUnits.list({toLocationId:loc.id,limit:'100'}));
        if(page?.nextCursor)more=true;
        for(const u of page?.units??[])if(u.transit?.senderUid!==uid&&u.id)seen.add(u.id);
      }
      if(seen.size)tasks.push({kind:'unit-incoming',count:seen.size,more,href:'/msa-inventory.html#stok'});
    }
  }
  if(can('assignments:manage')&&api.assignments?.mentors){
    // Groups this account may change that have no fixed Mentor today (defaultMentorAt always returns an object; mentorId is empty then).
    // shortcut: mentors() reads every group of the legacy source (pilot limit 200); add a count query when that grows.
    const view=await optional(()=>api.assignments.mentors());
    const count=view?.groups?.filter(g=>g.canChange===true&&!g.mentor?.mentorId).length??0;
    if(count)tasks.push({kind:'group-no-mentor',count,more:false,href:'/msa-assignments.html#mentor'});
  }
  if((can('invitations:send')||canInvitationFollowUps)&&api.invitations?.followUps){
    // Isolate 409 pilot overflow as well so an invitation cap never breaks the rest of Beranda.
    const queue=await optional(async()=>{try{return await api.invitations.followUps();}catch(e){if(e.status===409)return undefined;throw e;}});
    if(queue?.total>0){
      const single=queue.events?.length===1&&!queue.more&&typeof queue.events[0]?.href==='string'&&queue.events[0].href.startsWith('/msa-invitations.html')?queue.events[0]:null;
      const href=single?single.href:orgId?'/msa-invitations.html?org='+encodeURIComponent(orgId)+'&view=queue':'/msa-events.html';
      tasks.push({kind:'invitations-followup',count:queue.total,more:Boolean(queue.more),href});
    }
  }
  let leader;
  if(can('reports:organization:read')&&today&&api.orgReports?.report){
    const month=today.slice(0,7);
    const data=await optional(()=>api.orgReports.report({month}));
    const rep=data?.report;
    if(rep?.sections?.length){
      leader={month:rep.month,sections:rep.sections,
        ...(rep.services?{services:{count:rep.services.count,children:rep.services.children,adults:rep.services.adults}}:{}),
        ...(rep.volunteers?{volunteers:rep.volunteers}:{}),
        ...(rep.receipts?{receipts:rep.receipts}:{}),
        ...(rep.cash?{cash:rep.cash}:{}),
        ...(rep.office?{office:{daysWithCheckIn:rep.office.daysWithCheckIn,checkIns:rep.office.checkIns}}:{})};
    }
  }
  for(const action of ACTIONS){
    const allowedAction=can(action.permission)||(action.kind==='stock-record'&&custodyLocations.length>0);
    if(!allowedAction||!api[action.api])continue;
    if(await optional(async()=>{await api[action.api].enabled();return true;})){const {permission,api:_,...view}=action;actions.push(view);}
  }
  return {tasks,actions,...(officeToday?{today:{office:officeToday}}:{}),...(personal?{personal}:{}),...(custody?{custody}:{}),...(leader?{leader}:{})};
}

export function createMsaHomeSummary({db,root,auth,core,api,now=Date.now}){
  const providerCheck=authProvider(auth);
  async function summary(actor,org){
    core.enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const at=now();
    const {input,o,hasProgramInvitations}=await db.runTransaction(async tx=>{
      const snap=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
      let progInvite=false;
      if(snap.o?.id===org&&snap.o.status==='active'&&process.env.ABC_MSA_AUTHZ_M3==='1'&&!evaluate({...snap.input,permission:'invitations:send'}).allowed){
        const seen=new Set();
        for(const g of snap.input.grants){
          if(g.scope?.type!=='program'||g.scope.organizationId!==org||!validId(g.scope.programId)||seen.has(g.scope.programId))continue;
          seen.add(g.scope.programId);
          const program=(await tx.get(root.collection('msaCorePrograms').doc(g.scope.programId))).data();
          if(program?.id===g.scope.programId&&program.organizationId===org&&program.status==='active'&&evaluate({...snap.input,resource:{type:'event',id:'_pending',organizationId:org,organization:snap.input.resource.organization,programId:program.id,event:{id:'_pending',organizationId:org,programId:program.id},program},permission:'invitations:send'}).allowed){progInvite=true;break;}
        }
      }
      return {...snap,hasProgramInvitations:progInvite};
    });
    if(o?.id!==org||o.status!=='active')denied();
    const allowed=new Set(PERMISSIONS.filter(permission=>evaluate({...input,permission}).allowed));
    const hasCustodyAssignment=custodianEnabled()&&input.assignments.some(a=>a.type==='inventory-custodian'&&a.resource?.organizationId===org);
    // Same answer as other organization endpoints for an account with no role, live custody, or program invitation authority here.
    if(!allowed.size&&!hasCustodyAssignment&&!hasProgramInvitations)denied();
    const bound=Object.fromEntries(Object.entries(api).filter(([,m])=>m&&typeof m.list==='function'&&typeof m.enabled==='function')
      .map(([name,m])=>[name,{enabled:()=>m.enabled(),list:filter=>m.list(actor,org,filter),...(typeof m.mentors==='function'?{mentors:()=>m.mentors(actor,org)}:{})}]));
    if(typeof api.orgReports?.report==='function'&&typeof api.orgReports?.enabled==='function'){
      bound.orgReports={enabled:()=>api.orgReports.enabled(),report:filter=>api.orgReports.report(actor,org,filter)};
    }
    if(typeof api.invitations?.followUps==='function'&&typeof api.invitations?.enabled==='function'){
      bound.invitations={enabled:()=>api.invitations.enabled(),followUps:()=>api.invitations.followUps(actor,org)};
    }
    let custodyLocations=[];
    if(hasCustodyAssignment&&bound.inventoryStock){
      const view=await optional(()=>bound.inventoryStock.list({custody:'1'}));
      custodyLocations=Array.isArray(view?.locations)?view.locations:[];
    }
    if(!allowed.size&&!custodyLocations.length&&!hasProgramInvitations)denied();
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);
    const result=await buildHomeSummary({uid:actor.uid,can:p=>allowed.has(p),api:bound,today,custodyLocations,orgId:org,canInvitationFollowUps:hasProgramInvitations});
    if(!await actor.check())fail(401,'Sesi berakhir. Masuk kembali.');
    return {organizationId:org,...result};
  }
  return {enabled:()=>core.enabled(),summary};
}

import {evaluate,explainSources,mapLegacy,permissionCatalog,systemRoles} from './msa-authz.mjs';
import {loadSnapshot} from './msa-authz-store.mjs';
import {coreMembershipId,serviceLimit} from './msa-core.mjs';

const fail=(status,message,code)=>{throw Object.assign(Error(message),{status,...(code?{code}:{})});};
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
const categories=['volunteer','staff','supervisor','leader'];
const accountView=row=>({uid:row.uid,username:row.username??'',displayName:row.fullName??row.username??'Akun pelayanan',category:categories.includes(row.category)?row.category:'volunteer'});
export const names={
  'system:roles:manage':'Kelola peran','system:accounts:manage':'Kelola akun','system:organizations:manage':'Kelola organisasi',
  'system:access:inspect':'Periksa akses efektif','system:audit:read':'Baca audit','system:appearance:manage':'Kelola tampilan',
  'organization:read':'Baca organisasi','programs:read':'Baca program','programs:write':'Kelola program',
  'memberships:read':'Baca keanggotaan','memberships:manage':'Kelola keanggotaan',
  'events:read':'Baca pelayanan','events:calendar:read':'Baca kalender pelayanan','events:create':'Buat pelayanan',
  'events:edit':'Sunting pelayanan','events:publish':'Terbitkan pelayanan','events:cancel':'Batalkan pelayanan',
  'assignments:manage':'Kelola penugasan','attendance:summary:read':'Baca rangkuman kehadiran','students:private:read':'Baca data privat anak',
  'legacy:read':'Baca sumber lama','devices:pairing:issue':'Terbitkan kode perangkat','devices:pairing:revoke':'Cabut kode perangkat','devices:pairing:read':'Baca kode perangkat',
  'rundown:read':'Baca susunan acara','rundown:edit':'Sunting susunan acara','rundown:publish':'Terbitkan susunan acara',
  'partners:read':'Baca mitra','partners:write':'Kelola mitra','partner-contact:read':'Baca kontak mitra','stories:read':'Baca katalog cerita','stories:write':'Kelola katalog cerita','history:import':'Impor riwayat pelayanan',
  'team:read':'Baca tim pelayanan','partners:kinds:manage':'Kelola jenis mitra','divisions:manage':'Kelola divisi','tags:define':'Kelola jenis tag','tags:assign':'Pasang tag akun',
  'volunteers:read':'Baca volunteer','volunteers:write':'Kelola volunteer','volunteer-contact:read':'Baca kontak volunteer',
  'invitations:send':'Kirim undangan','inventory:*':'Kelola inventaris','finance:*':'Kelola keuangan',
  'inventory:locations:read':'Baca lokasi inventaris','inventory:locations:manage':'Kelola lokasi inventaris',
  'inventory:items:read':'Baca katalog barang','inventory:items:manage':'Kelola katalog barang',
  'inventory:stock:read':'Baca saldo dan riwayat stok','inventory:stock:record':'Catat barang masuk dan keluar',
  'inventory:transfers:read':'Baca transfer inventaris','inventory:transfers:manage':'Kelola transfer inventaris',
  'inventory:counts:read':'Baca stock opname','inventory:counts:record':'Catat stock opname','inventory:counts:approve':'Setujui stock opname',
  'inventory:loans:read':'Baca peminjaman barang','inventory:loans:request':'Ajukan peminjaman barang','inventory:loans:approve':'Setujui peminjaman barang','inventory:loans:release':'Keluarkan dan periksa barang pinjaman',
  'finance:receipts:read':'Baca nota pembelian','finance:receipts:submit':'Ajukan nota pembelian','finance:receipts:review':'Periksa dan cocokkan nota','finance:receipts:approve':'Setujui nota pembelian',
  'finance:cash:read':'Baca kas kecil','finance:cash:manage':'Kelola kas kecil','finance:cash:approve':'Setujui selisih kas kecil',
  'office:sites:manage':'Kelola titik kantor','office:attendance:record':'Catat absensi kantor sendiri','office:attendance:review':'Tinjau absensi kantor',
  'office:exceptions:manage':'Kelola pengecualian absensi kantor',
  'reports:organization:read':'Baca laporan bulanan organisasi (jumlah saja)'
};
export const category=code=>code.startsWith('office:')?'Absensi kantor':code.startsWith('inventory:')?'Inventaris':code.startsWith('finance:')?'Keuangan':code.startsWith('system:')?'Sistem':/^(organization|programs|memberships|legacy):/.test(code)?'Organisasi':code.startsWith('assignments:')?'Penugasan':/^(attendance|students):/.test(code)?'Kehadiran & data anak':code.startsWith('devices:')?'Perangkat':'Pelayanan';
const date=value=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(value);
const typeLabels={'event-pic':'PIC Pelayanan','event-team':'Tim Pelayanan',mentor:'Mentor','inventory-custodian':'Kustodian inventaris'};
const scopeText=(scope,organizationName)=>({platform:'platform',organization:'organisasi '+organizationName,program:'program '+scope?.programId,event:'pelayanan '+scope?.eventId,location:'lokasi '+scope?.locationId,group:'kelompok '+scope?.groupId,resource:'sumber daya '+scope?.id}[scope?.type]??'organisasi '+organizationName);
const eventModule={href:'/msa-events.html',label:'Beranda pelayanan & kalender'};
const coreModule={href:'/msa-core.html',label:'Organisasi, program & keanggotaan'};
const inspectorModule={href:'/msa-access.html',label:'Akses efektif'};
const rolesModule={href:'/msa-roles.html',label:'Peran'};
const appearanceModule={href:'/msa-appearance.html',label:'Tampilan & merek'};
const templatesModule={href:'/msa-templates.html',label:'Templat & katalog'};

export function inspectPermissions(input,{organizationName='organisasi ini',diagnostics=[]}={}){
  return Object.keys(permissionCatalog).map(code=>{
    const context={...input,permission:code}, {decision,details}=explainSources(context);
    const reasons=decision.reasons.map(reason=>{
      if(reason==='Izin belum tersedia.')return {kind:'planned',text:'Izin ini masih direncanakan dan belum tersedia.'};
      if(reason==='Superadmin platform aktif.')return {kind:'superadmin',text:'Superadmin absolut; pembatasan tidak berlaku.'};
      if(reason.startsWith('Kategori'))return {kind:'category',text:reason};
      if(reason.startsWith('Dibatasi:')){
        const source=(input.restrictions??[]).find(s=>s.id===reason.slice(10).trim());
        return {kind:'restricted',text:typeof source?.reason==='string'&&source.reason.trim()?'Dibatasi: '+source.reason.trim():'Akses dibatasi secara eksplisit pada organisasi '+organizationName+'.'};
      }
      if(reason.startsWith('Pemberian: ')){
        const source=input.grants.find(g=>g.id===reason.slice(11));
        if(source?.id.startsWith('stage8-'))return {kind:'legacy',text:'Sumber lama: keanggotaan Stage 8 · organisasi '+organizationName};
        if(source?.id.startsWith('stage9-'))return {kind:'legacy',text:'Sumber lama: izin pelayanan Stage 9 · organisasi '+organizationName};
        const role=systemRoles[source?.roleId]??input.roles?.find(r=>r.id===source?.roleId);
        return {kind:'grant',text:'Pemberian: '+(role?.label??'Peran aktif')+' · '+scopeText(source?.scope,organizationName)};
      }
      if(reason.startsWith('Penugasan: ')){
        const source=input.assignments.find(a=>a.id===reason.slice(11));
        return {kind:'assignment',text:'Penugasan: '+(source?.label??typeLabels[source?.type]??'PIC Pelayanan')+(source?.validUntil?' · berakhir '+date(source.validUntil):'')};
      }
      return {kind:'none',text:reason};
    });
    if(!decision.allowed&&permissionCatalog[code].status==='active')reasons.push(...details,...diagnostics.filter(d=>d.permissions.includes(code)).map(({kind,text})=>({kind,text})));
    return {code,name:names[code],category:category(code),decision:decision.allowed?'allowed':'denied',reasons};
  });
}

// Legacy collections are always read; the new model collections are read only when ABC_MSA_AUTHZ_M3=1 (see msa-authz-store).
export function createMsaAccess({db,root,auth,core,accounts,roles,appearance,assertLocal=()=>{},now=Date.now,events=false,calendar=false}){
  const enabled=()=>process.env.ABC_MSA_AUTHZ==='1'&&root.id.startsWith('test-');
  const gate=()=>{assertLocal();if(!enabled())fail(503,'Inspektor akses uji tidak aktif.');core.enabled();};
  const col=name=>root.collection(name);
  async function rows(tx,name){const result=await tx.get(col(name).limit(201));if(result.size>200)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');return result.docs.map(doc=>doc.data());}
  async function provider(uid){try{const user=await auth.getUser(uid);return user.uid===uid&&!user.disabled;}catch(e){if(e.code==='auth/user-not-found')return false;throw e;}}
  async function verified(tx,actor){
    if(!await actor.check()||!await provider(actor.uid))fail(403,'Akses ditolak.');
    const subject=await core.authority.subject(tx,actor.uid);
    if(subject.accountRevision!==actor.revision)fail(403,'Akses ditolak.');
    return subject;
  }
  async function superadmin(tx,actor){
    try{await accounts.authorizeManager(tx,actor);return true;}catch(e){if(e.status===403)return false;throw e;}
  }
  async function inspectGate(tx,actor,at){
    const subject=await verified(tx,actor);
    if(!await superadmin(tx,actor))fail(403,'Halaman ini khusus Superadmin.');
    // A1/legacy manager authority is checked transactionally above. This bridge
    // grants only the new read endpoint; Stage 8/9 inputs stay unchanged.
    const input={actor:{uid:actor.uid,status:'active',identityVerified:true,providerActive:true,accountRevision:actor.revision,identityRevision:subject.identityRevision,sessionRevision:actor.revision},now:at,resource:{type:'platform',id:'platform'},
      roles:[{id:'access-inspector',label:'Inspektor akses',kind:'custom',status:'active',permissions:['system:access:inspect'],allowedScopes:['platform']}],
      grants:[{id:'access-inspector',uid:actor.uid,status:'active',revision:1,accountRevision:actor.revision,identityRevision:subject.identityRevision,validFrom:0,roleId:'access-inspector',scope:{type:'platform'}}]};
    if(!evaluate({...input,permission:'system:access:inspect'}).allowed)fail(403,'Halaman ini khusus Superadmin.');
    return input;
  }
  async function snapshot(tx,actor,organizationId,at){
    const options={root,actor,organizationId,subject:core.authority.subject,now:()=>at,providerCheck:provider};
    // Independent reads in one transaction: run them together instead of one after another.
    const [base,event]=await Promise.all([loadSnapshot(tx,options),events?loadSnapshot(tx,{...options,eventGrants:true,calendar}):null]);
    return {base,event};
  }
  function permissions({base,event},organizationName){
    const diagnostics=[];
    for(const source of [base.m,event?.g].filter(Boolean)){
      if(source.accountRevision!==base.s.accountRevision||source.identityRevision!==base.s.identityRevision||source.membershipRevision!==undefined&&source.membershipRevision!==base.m?.revision)diagnostics.push({kind:'revision',text:'Sumber lama perlu diberikan ulang setelah perubahan revisi.',permissions:source.permissions??[]});
    }
    const baseRows=inspectPermissions(base.input,{organizationName,diagnostics});
    if(!event)return baseRows;
    const eventRows=inspectPermissions(event.input,{organizationName,diagnostics});
    const member=evaluate({...base.input,permission:'organization:read'}).allowed;
    return baseRows.map((row,i)=>row.code.startsWith('events:')?member?eventRows[i]:{...eventRows[i],decision:'denied',reasons:[{kind:'none',text:'Keanggotaan organisasi aktif diperlukan untuk membaca pelayanan.'}]}:row);
  }
  // One row per duty; two sources of the same duty keep the later end. "PIC Pelayanan" + "Pelayanan X" reads "PIC Pelayanan X".
  const keepDuty=(duties,title,key,name,until,href)=>{if(!(duties.get(title+key)?.until>=until))duties.set(title+key,{label:(title+name).replace(/(Pelayanan|Program) (?=\1\b)/i,''),until,...(href?{href}:{})});};
  const eventHref=(organization,event)=>events?'/msa-events.html#'+new URLSearchParams({organization,event}):undefined;
  // Assignments made in "Penugasan" (and warehouse custodians) that the server honors right now, one row per duty and resource.
  // Same check as the "Aktif" label there: the assignment alone must still give read access.
  async function activeDuties(tx,input,organizationId){
    const duties=new Map(),organization=input.resource.organization,program=async key=>key?(await tx.get(col('msaCorePrograms').doc(key))).data():null;
    for(const a of input.assignments){
      if(a.resource?.organizationId!==organizationId||!id(a.resource.id))continue;
      const {type,id:key}=a.resource,resource={type,id:key,organizationId,organization};
      let title,row,permission='events:read';
      if(type==='event'&&['event-pic','event-team','event-division'].includes(a.type)){
        row=(await tx.get(col('msaServiceEvents').doc(key))).data();title=(a.type==='event-pic'?'PIC':'Tim')+' Pelayanan ';
        Object.assign(resource,{event:row,programId:row?.programId,program:await program(row?.programId)});
      }else if(type==='program'&&a.type==='program-pic'){
        row=await program(key);title='PIC Program ';permission='programs:read';resource.program=row;
      }else if(type==='location'&&a.type==='inventory-custodian'){
        row=(await tx.get(col('msaCoreOrganizations').doc(organizationId).collection('inventoryLocations').doc(key))).data();title='Penjaga gudang ';permission='inventory:stock:read';
        resource.location=row&&{id:key,organizationId,status:row.status,ancestorIds:[]};
      }else continue;
      if(!row||!evaluate({...input,resource,assignments:[a],grants:[],permission}).allowed)continue;
      keepDuty(duties,title,key,row.name,a.validUntil,type==='event'?eventHref(organizationId,key):undefined);
    }
    return duties;
  }
  // Shared module derivation used by both live profile() and read-only inspect()/simulate() preview (5B-2).
  function buildModules({allowed,isSuper,managesRoles,managesAppearance=false,managesAssignments,programPic,custodian,hasEventDuty}){
    const modules=[];
    if(events&&(allowed.includes('events:read')||programPic||hasEventDuty))modules.push(eventModule);
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&allowed.includes('partners:read'))modules.push({href:'/msa-partners.html',label:'Mitra'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&allowed.includes('stories:read'))modules.push({href:'/msa-stories.html',label:'Cerita'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&allowed.includes('volunteers:read'))modules.push({href:'/msa-volunteers.html',label:'Volunteer'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&process.env.ABC_MSA_INVENTORY_LOCATIONS==='1'&&(custodian||['inventory:locations:read','inventory:items:read','inventory:stock:read'].some(p=>allowed.includes(p))))modules.push({href:'/msa-inventory.html',label:'Inventaris'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&(process.env.ABC_MSA_FINANCE_RECEIPTS==='1'&&allowed.includes('finance:receipts:read')||process.env.ABC_MSA_FINANCE_CASH==='1'&&allowed.includes('finance:cash:read')))modules.push({href:'/msa-finance.html',label:'Keuangan'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&process.env.ABC_MSA_OFFICE_ATTENDANCE==='1'&&['office:attendance:record','office:attendance:review','office:sites:manage'].some(p=>allowed.includes(p)))modules.push({href:'/msa-office.html',label:'Absensi kantor'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&process.env.ABC_MSA_ORG_REPORTS==='1'&&['events:read','finance:receipts:read','finance:cash:read','inventory:stock:read','volunteers:read','office:attendance:review','reports:organization:read'].some(p=>allowed.includes(p)))modules.push({href:'/msa-reports.html',label:'Laporan'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&allowed.includes('history:import'))modules.push({href:'/msa-import.html',label:'Impor riwayat'});
    if(events&&process.env.ABC_MSA_AUTHZ_M3==='1'&&(allowed.includes('events:read')||allowed.includes('history:import')||programPic))modules.push({href:'/msa-recap.html',label:'Rekap riwayat'});
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&managesAssignments)modules.push({href:'/msa-assignments.html',label:'Penugasan'});
    if(allowed.includes('organization:read'))modules.push(coreModule);
    if(isSuper)modules.push(inspectorModule);
    if(managesRoles)modules.push(rolesModule);
    if(managesAppearance)modules.push(appearanceModule);
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&process.env.ABC_MSA_TEMPLATES==='1'&&allowed.includes('programs:write'))modules.push(templatesModule);
    if(isSuper&&process.env.ABC_MSA_AUTHZ_M3==='1')modules.push({href:'/msa-partner-kinds.html',label:'Jenis mitra'});
    return modules;
  }
  // 5B-2: read-only visual simulation summary (navigation, center quick actions, Beranda sections). Never exposes private data.
  function buildPreview({allowed,isSuper,managesRoles,managesAssignments,programPic,custodian,canInvite=false,duties}){
    const dutyList=[...duties.values()].map(d=>({label:d.label,until:new Date(d.until).toISOString()}));
    const hasEventDuty=[...duties.values()].some(d=>Boolean(d.href));
    const modules=buildModules({allowed,isSuper,managesRoles,managesAssignments,programPic,custodian,hasEventDuty});
    const has=p=>allowed.includes(p);
    const hasEvents=modules.some(m=>m.href==='/msa-events.html');
    const centerActions=[];
    if(events&&(has('events:create')||programPic))centerActions.push({kind:'event-create',label:'Buat pelayanan',href:'/msa-events.html#baru'});
    if(process.env.ABC_MSA_FINANCE_RECEIPTS==='1'&&has('finance:receipts:submit'))centerActions.push({kind:'receipt-submit',label:'Ajukan nota',href:'/msa-finance.html#nota'});
    if(process.env.ABC_MSA_OFFICE_ATTENDANCE==='1'&&has('office:attendance:record'))centerActions.push({kind:'office-checkin',label:'Absensi kantor',href:'/msa-office.html#saya'});
    if(process.env.ABC_MSA_INVENTORY_STOCK==='1'&&(has('inventory:stock:record')||custodian))centerActions.push({kind:'stock-record',label:'Catat barang',href:'/msa-inventory.html#stok'});
    if(process.env.ABC_MSA_INVENTORY_LOANS==='1'&&has('inventory:loans:request'))centerActions.push({kind:'loan-request',label:'Pinjam barang',href:'/msa-inventory.html#pinjam'});
    const bottomNav=[{id:'home',label:'Beranda',available:true},{id:'events',label:'Pelayanan',available:hasEvents,missing:hasEvents?[]:['events:read']},{id:'center',label:'Tombol cepat (+)',available:centerActions.length>0},{id:'manage',label:'Kelola ('+modules.length+' modul)',available:modules.length>0},{id:'account',label:'Akun',available:true}];
    const taskPerms=['office:attendance:review','finance:receipts:review','finance:receipts:approve','finance:receipts:submit','inventory:counts:approve','inventory:transfers:manage','inventory:stock:record','inventory:loans:approve','inventory:loans:release','assignments:manage','invitations:send'];
    const canTasks=custodian||canInvite||taskPerms.some(has);
    const dashboardSections=[
      {id:'today-office',label:'Kartu Hari ini (Absensi kantor)',available:process.env.ABC_MSA_OFFICE_ATTENDANCE==='1'&&has('office:attendance:record'),missing:has('office:attendance:record')?[]:['office:attendance:record']},
      {id:'custody-card',label:'Kartu Gudang yang dijaga',available:custodian,missing:custodian?[]:['inventory-custodian']},
      {id:'tasks-queue',label:'Daftar Perlu tindakan',available:canTasks,missing:canTasks?[]:['office:attendance:review / finance:receipts:review / inventory:* / assignments:manage / invitations:send']},
      {id:'leader-summary',label:'Ringkasan bulanan Pemimpin',available:process.env.ABC_MSA_ORG_REPORTS==='1'&&has('reports:organization:read'),missing:has('reports:organization:read')?[]:['reports:organization:read']},
      {id:'services-schedule',label:'Jadwal & kartu Pelayanan Anda',available:hasEvents,missing:hasEvents?[]:['events:read']}
    ];
    return {simulation:true,accessible:isSuper||allowed.length>0||managesAssignments||programPic||custodian||canInvite||dutyList.length>0,invitations:canInvite,modules,bottomNav,centerActions,dashboardSections,assignments:dutyList};
  }
  async function evaluateOrgContext(tx,snap,organizationId,organization,isSuper,managesRoles,managesAppearance=false){
    const allowed=permissions(snap,organization.name).filter(p=>p.decision==='allowed').map(p=>p.code);
    let managesAssignments=allowed.includes('assignments:manage');
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&!managesAssignments){
      for(const g of snap.base.input.grants.filter(g=>g.scope?.type==='program'&&g.scope.organizationId===organizationId)){
        const program=(await tx.get(col('msaCorePrograms').doc(g.scope.programId))).data();
        if(evaluate({...snap.base.input,resource:{...snap.base.input.resource,type:'program',id:g.scope.programId,program},permission:'assignments:manage'}).allowed){managesAssignments=true;break;}
      }
    }
    let canInvite=process.env.ABC_MSA_AUTHZ_M3==='1'&&organization.status==='active'&&allowed.includes('invitations:send');
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&organization.status==='active'&&!canInvite){
      const input=snap.base.input;
      for(const g of input.grants.filter(g=>g.scope?.type==='program'&&g.scope.organizationId===organizationId)){
        const program=(await tx.get(col('msaCorePrograms').doc(g.scope.programId))).data();
        if(program?.id===g.scope.programId&&program.organizationId===organizationId&&program.status==='active'&&evaluate({...input,resource:{type:'event',id:'_pending',organizationId,organization:input.resource.organization,event:{id:'_pending',organizationId,programId:program.id},programId:program.id,program},permission:'invitations:send'}).allowed){canInvite=true;break;}
      }
    }
    let programPic=false;
    if(events&&process.env.ABC_MSA_AUTHZ_M3==='1'&&!allowed.includes('events:read')){
      const input=snap.base.input,programIds=new Set(input.assignments.filter(a=>a.type==='program-pic'&&a.resource?.type==='program'&&a.resource.organizationId===organizationId&&id(a.resource.id)).map(a=>a.resource.id));
      for(const programId of programIds){
        const program=(await tx.get(col('msaCorePrograms').doc(programId))).data(),event={id:'_pending',organizationId,programId};
        const decision=evaluate({...input,resource:{type:'event',id:event.id,organizationId,organization:input.resource.organization,event,programId,program},permission:'events:read'});
        if(decision.allowed&&decision.reasons.some(r=>r.startsWith('Penugasan: ')&&input.assignments.some(a=>a.id===r.slice(11)&&a.type==='program-pic'))){programPic=true;break;}
      }
    }
    let custodian=false;
    if(process.env.ABC_MSA_AUTHZ_M3==='1'&&process.env.ABC_MSA_INVENTORY_CUSTODIAN==='1'&&!allowed.includes('inventory:stock:read')){
      const input=snap.base.input;
      custodian=input.assignments.some(a=>a.type==='inventory-custodian'&&a.resource?.organizationId===organizationId&&id(a.resource.id)&&evaluate({...input,
        resource:{type:'location',id:a.resource.id,organizationId,organization:input.resource.organization,location:{id:a.resource.id,organizationId,status:'active',ancestorIds:[]}},permission:'inventory:stock:read'}).allowed);
    }
    const duties=process.env.ABC_MSA_AUTHZ_M3==='1'?await activeDuties(tx,snap.base.input,organizationId):new Map();
    return {allowed,managesAssignments,programPic,custodian,canInvite,duties,isSuper,managesRoles,managesAppearance};
  }
  async function organizations(tx,actor,at,isSuper,managesRoles=false,managesAppearance=false){
    // Organizations are evaluated independently and in parallel; the result keeps the stored order.
    return (await Promise.all((await rows(tx,'msaCoreOrganizations')).map(async organization=>{
      const {id:organizationId,name,status}=organization;
      if(!id(organizationId)||!['active','inactive'].includes(status))return null;
      const snap=await snapshot(tx,actor,organizationId,at);
      const ctx=await evaluateOrgContext(tx,snap,organizationId,organization,isSuper,managesRoles,managesAppearance);
      const {allowed,managesAssignments,programPic,custodian,canInvite,duties}=ctx;
      // A Volunteer role holds no permission: an active duty alone also shows the organization, with at most the events module.
      if(!isSuper&&!allowed.length&&!managesAssignments&&!programPic&&!custodian&&!canInvite&&!duties.size)return null;
      const modules=buildModules({...ctx,hasEventDuty:[...duties.values()].some(d=>Boolean(d.href))});
      // The recorded PIC needs both a membership and an event grant, and only the services that name this membership can be a duty.
      if(snap.event?.g&&snap.base.m){
        const picEvents=await core.authority.bounded(tx,col('msaServiceEvents').where('organizationId','==',organizationId).where('picMembershipId','==',coreMembershipId(organizationId,actor.uid)),serviceLimit);
        const mapped=mapLegacy({actor:snap.base.input.actor,now:at,organizations:[organization],memberships:[snap.base.m],eventGrants:[snap.event.g],picEvents,switches:{eventGrants:true,picEvents:true,calendar}});
        for(const a of mapped.assignments){
          if(a.validUntil<=at)continue;
          const event=picEvents.find(e=>e.id===a.resource.id);
          const resource={type:'event',id:event.id,organizationId,organization,event,programId:event.programId,program:event.programId?(await tx.get(col('msaCorePrograms').doc(event.programId))).data():undefined};
          const decision=evaluate({...snap.event.input,assignments:[a],resource,permission:'events:read'});
          if(decision.allowed&&decision.reasons.includes('Penugasan: '+a.id))keepDuty(duties,'PIC Pelayanan ',event.id,event.name,a.validUntil,eventHref(organizationId,event.id));
        }
      }
      return {id:organizationId,name,status,modules,...(canInvite?{invitations:true}:{}),assignments:[...duties.values()].map(d=>({...d,until:new Date(d.until).toISOString()}))};
    }))).filter(Boolean);
  }
  return {
    enabled,
    async profile(actor){gate();return db.runTransaction(async tx=>{
      const at=now();await verified(tx,actor);const isSuper=await superadmin(tx,actor);
      const managesRoles=!!roles&&await roles.canManage(tx,actor,at);
      const managesAppearance=!!appearance&&await appearance.canManage(tx,actor,at);
      const result={...(isSuper?{role:'superadmin'}:{}),organizations:await organizations(tx,actor,at,isSuper,managesRoles,managesAppearance)};
      if(!await actor.check())fail(401,'Sesi berakhir. Masuk kembali.');return result;
    });},
    async search(actor,{q='',category:filter=''}={}){gate();return db.runTransaction(async tx=>{
      const at=now();await inspectGate(tx,actor,at);
      if(typeof q!=='string'||q.trim().length<2||q.length>120||filter&&!categories.includes(filter))fail(400,'Isi pencarian minimal 2 karakter dan kategori yang valid.');
      const needle=q.trim().toLocaleLowerCase('id-ID'),result=[];
      const sources=[...await rows(tx,'msaAccounts'),...await rows(tx,'msaLegacyUsernameLinks')];
      const seen=new Set();
      for(const row of sources){const view=accountView(row);if(!id(view.uid)||seen.has(view.uid))continue;seen.add(view.uid);if((!filter||view.category===filter)&&[view.username,view.displayName].some(v=>v.toLocaleLowerCase('id-ID').includes(needle)))result.push(view);}
      await inspectGate(tx,actor,at);return {accounts:result.slice(0,20)};
    });},
    async inspect(actor,uid,organizationId){gate();return db.runTransaction(async tx=>{
      const at=now();await inspectGate(tx,actor,at);
      if(!id(uid)||!id(organizationId))fail(400,'Akun atau organisasi tidak valid.');
      const [account,link]=(await tx.getAll(col('msaAccounts').doc(uid),col('msaLegacyUsernameLinks').doc(uid))).map(d=>d.data());
      if(!account&&!link)fail(404,'Akun tidak ditemukan.');
      let subject;
      try{subject=await core.authority.subject(tx,uid);}catch(e){if(e.status!==403)throw e;}
      const target={uid,revision:subject?.accountRevision,kind:account?'msa':'legacy',check:()=>provider(uid)};
      const organization=(await tx.get(col('msaCoreOrganizations').doc(organizationId))).data();
      const invalid={actor:{uid,status:'inactive'},now:at,resource:{type:'organization',id:organizationId,organizationId,organization},grants:[],assignments:[]};
      const snap=subject?await snapshot(tx,target,organizationId,at):{base:{o:organization,input:invalid,s:{}},event:null};
      if(!snap.base.o)fail(404,'Organisasi tidak ditemukan.');
      const providerActive=await provider(uid);
      snap.base.input.actor.providerActive=providerActive;
      if(snap.event)snap.event.input.actor.providerActive=providerActive;
      // Absolute Superadmin means a valid platform-superadmin grant in the new model; A1 authority alone is not enough (D2).
      const absolute=!!subject&&evaluate({...snap.base.input,permission:'system:access:inspect'}).reasons.includes('Superadmin platform aktif.');
      const permRows=permissions(snap,snap.base.o.name);
      const targetManagesRoles=absolute&&process.env.ABC_MSA_ROLES==='1'&&process.env.ABC_MSA_AUTHZ_M3==='1';
      const ctx=await evaluateOrgContext(tx,snap,organizationId,snap.base.o,absolute,targetManagesRoles);
      const preview=buildPreview(ctx);
      const result={account:accountView(account??link),organization:{id:organizationId,name:snap.base.o.name},superadmin:absolute,complete:true,permissions:permRows,preview};
      await inspectGate(tx,actor,at);return result;
    });},
    // 5B-2: read-only what-if role delta preview (Brief §11A). Never writes to storage and never impersonates the user.
    async simulate(actor,uid,organizationId,value={}){gate();return db.runTransaction(async tx=>{
      const at=now();await inspectGate(tx,actor,at);
      if(!id(uid)||!id(organizationId))fail(400,'Akun atau organisasi tidak valid.');
      if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['addPermissions','removePermissions'].includes(k)))fail(400,'Parameter simulasi tidak valid.');
      const validList=arr=>Array.isArray(arr)&&arr.length<=60&&new Set(arr).size===arr.length&&arr.every(p=>typeof p==='string'&&permissionCatalog[p]?.status==='active'&&!p.startsWith('system:'));
      const add=value.addPermissions??[],remove=value.removePermissions??[];
      if(!validList(add)||!validList(remove))fail(400,'Daftar izin simulasi tidak valid.');
      const [account,link]=(await tx.getAll(col('msaAccounts').doc(uid),col('msaLegacyUsernameLinks').doc(uid))).map(d=>d.data());
      if(!account&&!link)fail(404,'Akun tidak ditemukan.');
      let subject;
      try{subject=await core.authority.subject(tx,uid);}catch(e){if(e.status!==403)throw e;}
      const target={uid,revision:subject?.accountRevision,kind:account?'msa':'legacy',check:()=>provider(uid)};
      const organization=(await tx.get(col('msaCoreOrganizations').doc(organizationId))).data();
      const invalid={actor:{uid,status:'inactive'},now:at,resource:{type:'organization',id:organizationId,organizationId,organization},grants:[],assignments:[]};
      const snap=subject?await snapshot(tx,target,organizationId,at):{base:{o:organization,input:invalid,s:{}},event:null};
      if(!snap.base.o)fail(404,'Organisasi tidak ditemukan.');
      const providerActive=await provider(uid);
      snap.base.input.actor.providerActive=providerActive;
      if(snap.event)snap.event.input.actor.providerActive=providerActive;
      const absolute=!!subject&&evaluate({...snap.base.input,permission:'system:access:inspect'}).reasons.includes('Superadmin platform aktif.');
      const targetManagesRoles=absolute&&process.env.ABC_MSA_ROLES==='1'&&process.env.ABC_MSA_AUTHZ_M3==='1';
      const beforeRows=permissions(snap,snap.base.o.name);
      const beforeCtx=await evaluateOrgContext(tx,snap,organizationId,snap.base.o,absolute,targetManagesRoles);
      const beforePreview=buildPreview(beforeCtx);
      // Apply hypothetical in-memory delta using the exact same evaluate() rules (category gates & restrictions stay enforced).
      const patchInput=input=>{
        const scope={type:'organization',organizationId};
        const simRole=add.length?{id:'sim-preview-role',label:'Simulasi',kind:'custom',status:'active',permissions:add,allowedScopes:['organization']}:null;
        const simGrant=add.length&&subject?{id:'sim-preview-grant',uid,roleId:'sim-preview-role',scope,status:'active',revision:1,accountRevision:subject.accountRevision,identityRevision:subject.identityRevision,validFrom:0}:null;
        const simRest=remove.map((p,i)=>({id:'sim-preview-rest-'+i,uid,permission:p,scope,status:'active',revision:1,validFrom:0,reason:'Simulasi pencabutan'}));
        return {...input,roles:[...(input.roles??[]),...(simRole?[simRole]:[])],grants:[...(input.grants??[]),...(simGrant?[simGrant]:[])],restrictions:[...(input.restrictions??[]),...simRest]};
      };
      const simSnap={base:{...snap.base,input:patchInput(snap.base.input)},event:snap.event?{...snap.event,input:patchInput(snap.event.input)}:null};
      const afterRows=permissions(simSnap,snap.base.o.name);
      const afterCtx=await evaluateOrgContext(tx,simSnap,organizationId,snap.base.o,absolute,targetManagesRoles);
      const afterPreview=buildPreview(afterCtx);
      const beforeSet=new Set(beforeRows.filter(p=>p.decision==='allowed').map(p=>p.code));
      const afterSet=new Set(afterRows.filter(p=>p.decision==='allowed').map(p=>p.code));
      const beforeMods=new Set(beforePreview.modules.map(m=>m.href)),afterMods=new Set(afterPreview.modules.map(m=>m.href));
      await inspectGate(tx,actor,at);
      return {
        simulation:true,account:accountView(account??link),organization:{id:organizationId,name:snap.base.o.name},
        before:{allowedCount:beforeSet.size,...beforePreview},
        after:{allowedCount:afterSet.size,...afterPreview},
        diff:{
          gainedPermissions:[...afterSet].filter(c=>!beforeSet.has(c)).map(c=>({code:c,name:names[c]??c})),
          lostPermissions:[...beforeSet].filter(c=>!afterSet.has(c)).map(c=>({code:c,name:names[c]??c})),
          gainedModules:afterPreview.modules.filter(m=>!beforeMods.has(m.href)),
          lostModules:beforePreview.modules.filter(m=>!afterMods.has(m.href))
        }
      };
    });},
    async context(actor,organizationId){
      if(!id(organizationId))fail(400,'Organisasi tidak valid.');
      const profile=await this.profile(actor);
      if(!profile.organizations.some(o=>o.id===organizationId))fail(403,'Akses ke organisasi ini berakhir.','organization-revoked');
    }
  };
}

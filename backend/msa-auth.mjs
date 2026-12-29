import {createMsaXlsx} from './msa-xlsx.mjs';
import {randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createMsaAccounts,normalizeUsername,hash,fail} from './msa-accounts.mjs';
import {createLegacyUsernamePilot} from './msa-legacy-usernames.mjs';
import {createMsaRegistration} from './msa-registration.mjs';
import {createMsaMentorAuthentication} from './msa-mentor-devices.mjs';
import {createMsaRecovery} from './msa-recovery.mjs';
import {createMsaMigration} from './msa-migration.mjs';
import {createMsaCore} from './msa-core.mjs';
import {createMsaEvents} from './msa-events.mjs';
import {createMsaCalendar} from './msa-calendar.mjs';
import {createMsaScheduling} from './msa-scheduling.mjs';
import {createMsaAttendanceSummary} from './msa-attendance-summary.mjs';
import {createVisualPilotGate} from './msa-visual-gate.mjs';
import {createMsaVisual} from './msa-visual.mjs';

export function createMsaAuthentication({db,root,auth,config,assertLocal,emailActor,pilotEnabled=false,registrationEnabled=false,repository,mentorAccounts,now=Date.now}){
  const sessions=new Map(),accounts=createMsaAccounts({db,root,auth,assertLocal,now});
  const prune=()=>{for(const [k,s] of sessions)if(s.expiresAt<=now())sessions.delete(k);};
  const checkToken=async token=>{
    assertLocal();const principal=await auth.verifyIdToken(token,true);assertLocal();
    if(!principal.uid||principal.firebase?.tenant||!Number.isSafeInteger(principal.exp)||principal.exp*1000<=now()||principal.iat*1000>now()||principal.auth_time*1000>now())throw Error();
    return principal;
  };
  // Emulator-only provider fence: the Auth Emulator does not reliably reject a
  // refreshed token after password/revocation changes. Never return this value.
  const mentorProviderStamp=async uid=>{
    let user;try{user=await auth.getUser(uid);}catch(e){if(e.code==='auth/user-not-found')fail(401,'Sesi akun tidak berlaku. Masuk kembali.');fail(503,'Sesi belum dapat diperiksa. Coba lagi.');}
    if(user.uid!==uid||user.disabled||typeof user.passwordHash!=='string'||!user.passwordHash)fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
    return hash(JSON.stringify([user.passwordHash,user.passwordSalt??null,user.tokensValidAfterTime??null]));
  };
  const consumeAttempt=async canonical=>{
    assertLocal();
    const throttled=await db.runTransaction(async tx=>{
      const refs=['global',hash(canonical)].map(k=>root.collection('msaLoginLimits').doc(k));
      const rows=await tx.getAll(...refs),window=Math.floor(now()/60000);
      const counts=rows.map(r=>r.data()?.window===window?r.data().count:0);
      if(counts[0]>=60||counts[1]>=8)return true;
      refs.forEach((r,i)=>tx.set(r,{window,count:counts[i]+1}));return false;
    });
    if(throttled)fail(429,'Login belum dapat diproses. Coba lagi nanti.');
  };
  const verifyPassword=async(email,password)=>{
    assertLocal();if(typeof password!=='string'||!password||password.length>128)throw Error();
    const response=await fetch('http://'+config.host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-emulator',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true}),redirect:'error',signal:AbortSignal.timeout(5000)
    });
    if(!response.ok)throw Error();
    const {idToken,refreshToken}=await response.json(),principal=await checkToken(idToken);return {...principal,idToken,refreshToken};
  };
  const assertPilot=()=>{assertLocal();if(!pilotEnabled||process.env.ABC_MSA_USERNAME_PILOT!=='1'||!root.id.startsWith('test-'))fail(503,'Pilot username hanya tersedia pada namespace tes terisolasi.');};
  const legacyPilot=pilotEnabled?createLegacyUsernamePilot({db,root,auth,assertPilot,emailActor,verifyPassword,consumeAttempt,now}):undefined;
  const registration=registrationEnabled?createMsaRegistration({db,root,auth,repository,verifyPassword,now,assertEnabled:()=>{assertLocal();if(process.env.ABC_MSA_A2_2!=='1'||!root.id.startsWith('test-'))fail(503,'Pendaftaran uji tidak aktif.');}}):undefined;
  const api={
    accounts,legacyPilot,registration,
    async login({username,password},{mentorRefresh=false}={}){
      assertLocal();if(mentorRefresh&&(process.env.ABC_MSA_SESSION_1A!=='1'||!root.id.startsWith('test-')))fail(503,'Sesi Mentor persisten tidak aktif.');prune();
      let canonical;try{canonical=normalizeUsername(username).canonical;}catch{canonical='!invalid';}
      // Shared namespace limit persists across server restarts. No forwarded IP.
      await consumeAttempt(canonical);
      const start=now();
      try{
        if(typeof password!=='string'||!password||password.length>128)throw Error();
        const claim=(await root.collection('msaUsernames').doc(canonical).get()).data();
        const bound=claim?.kind==='legacy-admin'?await legacyPilot?.resolve(canonical):null;
        if(claim?.kind==='legacy-admin'&&!bound)throw Error();
        const row=bound?null:claim?.state==='ready'?(await root.collection('msaAccounts').doc(claim.uid).get()).data():null;
        const email=bound?(await auth.getUser(bound.uid)).email:row?.providerAlias??'missing@msa.example.invalid';
        const providerStamp=mentorRefresh&&row?.uid?await mentorProviderStamp(row.uid):null;
        const principal=await verifyPassword(email,password),uid=bound?.uid??row?.uid;
        if(!uid||principal.uid!==uid||!bound&&row.canonical!==canonical)throw Error();
        if(mentorRefresh&&(!providerStamp||providerStamp!==await mentorProviderStamp(uid)))throw Error();
        if(!bound)await accounts.profile(uid,row.revision);
        if(sessions.size>=1000||mentorRefresh&&(!principal.refreshToken||bound))throw Error();
        const token=randomBytes(32).toString('base64url');
        const expiresAt=Math.min(now()+1800000,principal.exp*1000);
        sessions.set(hash(token),{uid,revision:bound?.policy.revision??row.revision,idToken:principal.idToken,expiresAt,...(mentorRefresh?{providerStamp}:{}),...(bound?{source:'legacy-admin',canonical,linkRevision:bound.linkRevision}:{})});
        return {token,uid,...(mentorRefresh?{refreshToken:principal.refreshToken,revision:row.revision,expiresAt,providerStamp}:{})};
      }catch{fail(401,'Username atau kata sandi tidak valid, atau akun belum dapat digunakan.');}
      finally{await delay(Math.max(0,150-(now()-start)));}
    },
    async refreshMentor({refreshToken,uid,revision,providerStamp,sessionExpiresAt,onRefresh}){
      assertLocal();if(process.env.ABC_MSA_SESSION_1A!=='1'||!root.id.startsWith('test-'))fail(503,'Sesi Mentor persisten tidak aktif.');prune();
      if(typeof refreshToken!=='string'||!refreshToken||typeof uid!=='string'||!Number.isSafeInteger(revision)||!/^[a-f0-9]{64}$/.test(providerStamp??'')||!Number.isSafeInteger(sessionExpiresAt)||sessionExpiresAt<=now())fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
      if(providerStamp!==await mentorProviderStamp(uid))fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
      let response;
      try{response=await fetch('http://'+config.host+'/securetoken.googleapis.com/v1/token?key=local-emulator',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:refreshToken}),redirect:'error',signal:AbortSignal.timeout(5000)});}catch{fail(503,'Sesi belum dapat diperiksa. Coba lagi.');}
      if(!response.ok){if(response.status>=500||response.status===429)fail(503,'Sesi belum dapat diperiksa. Coba lagi.');fail(401,'Sesi akun tidak berlaku. Masuk kembali.');}
      let value,principal;
      try{value=await response.json();principal=await checkToken(value.id_token);}catch(e){if(['auth/id-token-revoked','auth/id-token-expired','auth/argument-error','auth/user-disabled','auth/user-not-found'].includes(e.code))fail(401,'Sesi akun tidak berlaku. Masuk kembali.');fail(503,'Sesi belum dapat diperiksa. Coba lagi.');}
      if(principal.uid!==uid||typeof value.refresh_token!=='string'||!value.refresh_token)fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
      if(typeof onRefresh==='function')onRefresh(value.refresh_token);
      if(providerStamp!==await mentorProviderStamp(uid))fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
      try{await accounts.profile(uid,revision);}catch(e){if(e.adminAccountError&&[401,403].includes(e.status))fail(401,'Sesi akun tidak berlaku. Masuk kembali.');throw e;}
      if(sessions.size>=1000)fail(503,'Batas sesi lokal tercapai.');
      const token=randomBytes(32).toString('base64url'),expiresAt=Math.min(now()+1800000,principal.exp*1000,sessionExpiresAt);sessions.set(hash(token),{uid,revision,idToken:value.id_token,expiresAt,providerStamp});
      return {token,refreshToken:value.refresh_token,uid,revision,expiresAt};
    },
    async authorize(header){
      try{
        assertLocal();prune();
        const match=typeof header==='string'&&/^Bearer ([A-Za-z0-9_-]{43})$/.exec(header),s=match&&sessions.get(hash(match[1]));
        if(!s)fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
        const principal=await checkToken(s.idToken);if(principal.uid!==s.uid)fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
        if(s.providerStamp&&(process.env.ABC_MSA_SESSION_1A!=='1'||s.providerStamp!==await mentorProviderStamp(s.uid)))fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
        if(s.source==='legacy-admin'){
          const bound=await legacyPilot.resolve(s.canonical);
          if(bound.uid!==s.uid||bound.policy.revision!==s.revision||bound.linkRevision!==s.linkRevision)fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
          return {kind:'legacy-username',uid:s.uid,revision:s.revision,policy:bound.policy,username:bound.username};
        }
        const profile=await accounts.profile(s.uid,s.revision);
        return {kind:'msa',uid:s.uid,revision:s.revision,profile,expiresAt:s.expiresAt};
      }catch(e){
        if(e?.adminAccountError&&[401,403].includes(e.status)||['auth/id-token-revoked','auth/id-token-expired','auth/argument-error','auth/user-disabled','auth/user-not-found'].includes(e?.code))fail(401,'Sesi akun tidak berlaku. Masuk kembali.');
        // Keep the 401 client contract while keeping unexpected errors visible to actor.check().
        throw Object.assign(Error('Sesi akun tidak berlaku. Masuk kembali.',{cause:e}),{status:401,adminAccountError:true});
      }
    },
    logout(header){const token=typeof header==='string'&&/^Bearer ([A-Za-z0-9_-]{43})$/.exec(header)?.[1];return !!token&&sessions.delete(hash(token));},
    close(){sessions.clear();}
  };
  if(mentorAccounts&&process.env.ABC_MSA_A2_3==='1'&&process.env.ABC_MSA_A2_2==='1'&&root.id.startsWith('test-'))api.mentor=createMsaMentorAuthentication({a1:api,devices:mentorAccounts});
  if(api.mentor&&registration&&process.env.ABC_MSA_A2_4A==='1')api.deviceLifecycle={
    enabled:mentorAccounts.lifecycle.enabled,
    list:(actor,uid)=>mentorAccounts.lifecycle.list(uid,(tx,b)=>registration.authorizeDeviceManagement(tx,actor,uid,'pairing:read',b)),
    revoke:(actor,uid,deviceId,value)=>mentorAccounts.lifecycle.revoke(uid,deviceId,value,actor.uid,(tx,b)=>registration.authorizeDeviceManagement(tx,actor,uid,'pairing:revoke',b))
  };
  if(api.deviceLifecycle&&process.env.ABC_MSA_A2_4B==='1')api.recovery=createMsaRecovery({db,root,auth,registration,now,assertEnabled:()=>{assertLocal();mentorAccounts.lifecycle.enabled();registration.enabled();}});
  if(api.recovery&&process.env.ABC_MSA_A2_4C==='1')api.migration=createMsaMigration({db,root,auth,registration,repository,now,assertEnabled:()=>{assertLocal();api.recovery.enabled();}});
  if(registration&&process.env.ABC_MSA_STAGE8==='1')api.core=createMsaCore({db,root,auth,repository,now,assertEnabled:()=>{assertLocal();registration.enabled();}});
  if(api.core&&process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_MSA_AUTHZ_M3==='1'&&root.id.startsWith('test-')){
    let assignments;
    const assignmentsService=()=>assignments??=import('./msa-assignments.mjs').then(({createMsaAssignments})=>createMsaAssignments({db,root,auth,core:api.core,assertLocal,now}));
    api.assignments=Object.fromEntries(['catalog','preview','candidates','save','list','divisions','saveDivision','mentors','changeMentor'].map(name=>[name,async(...args)=>(await assignmentsService())[name](...args)]));
    api.assignments.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Pengelolaan penugasan uji tidak aktif.');api.core.enabled();};
    api.assignments.tags=Object.fromEntries(['catalog','save','account','assign'].map(name=>[name,async(...args)=>(await assignmentsService()).tags[name](...args)]));
    let partners;
    const service=()=>partners??=import('./msa-partners.mjs').then(({createMsaPartners})=>createMsaPartners({db,root,auth,core:api.core,assertLocal,now}));
    api.partners=Object.fromEntries(['kinds','saveKind','list','detail','save','contacts','saveContact'].map(name=>[name,async(...args)=>(await service())[name](...args)]));
    api.partners.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Direktori mitra uji tidak aktif.');api.core.enabled();};
    function inventoryService(load,methods=['enabled','list','create','save']){
      let service;
      const getService=()=>service??=load({db,root,auth,core:api.core,assertLocal,now});
      return Object.fromEntries(methods.map(name=>
        [name,async(...args)=>(await getService())[name](...args)]));
    }
    api.inventoryLocations=inventoryService(async options=>{
      const {createMsaInventoryLocations}=await import('./msa-inventory-locations.mjs');
      return createMsaInventoryLocations(options);
    });
    api.inventoryItems=inventoryService(async options=>{
      const {createMsaInventoryItems}=await import('./msa-inventory-items.mjs');
      return createMsaInventoryItems(options);
    });
    let stock;
    const stockService=async options=>{
      const {createMsaInventoryStock}=await import('./msa-inventory-stock.mjs');
      return stock??=createMsaInventoryStock(options);
    };
    api.inventoryStock=inventoryService(stockService,['enabled','list','aggregate','create']);
    api.inventoryTransfers=inventoryService(async options=>(await stockService(options)).transfers);
    api.inventoryCounts=inventoryService(async options=>(await stockService(options)).counts);
    api.inventoryLoans=inventoryService(async options=>(await stockService(options)).loans);
    api.inventoryUnits=inventoryService(async options=>(await stockService(options)).units);
    api.financeReceipts=inventoryService(async options=>{
      const {createMsaFinanceReceipts}=await import('./msa-finance-receipts.mjs');
      return createMsaFinanceReceipts(options);
    },['enabled','list','aggregate','create','save']);
    api.financeCash=inventoryService(async options=>{
      const {createMsaFinanceCash}=await import('./msa-finance-cash.mjs');
      return createMsaFinanceCash(options);
    },['enabled','list','aggregate','create','save']);
    let office;
    const officeService=async options=>{
      const {createMsaOfficeAttendance}=await import('./msa-office-attendance.mjs');
      return office??=createMsaOfficeAttendance(options);
    };
    api.officeSites=inventoryService(async options=>(await officeService(options)).sites);
    api.officeAttendance=inventoryService(async options=>(await officeService(options)).attendance,['enabled','list','aggregate','create','save']);
    api.officeExceptions=inventoryService(async options=>(await officeService(options)).exceptions);
    let home;
    const homeService=()=>home??=import('./msa-home-summary.mjs').then(({createMsaHomeSummary})=>createMsaHomeSummary({db,root,auth,core:api.core,api,now}));
    api.homeSummary={enabled:()=>{assertLocal();api.core.enabled();},summary:async(...args)=>(await homeService()).summary(...args)};
    let reports;
    const reportsService=()=>reports??=import('./msa-org-reports.mjs').then(({createMsaOrgReports})=>createMsaOrgReports({db,root,auth,core:api.core,api,now}));
    api.orgReports={enabled:async()=>{assertLocal();(await reportsService()).enabled();},report:async(...args)=>(await reportsService()).report(...args)};
    let stories;
    const storiesService=()=>stories??=import('./msa-stories.mjs').then(({createMsaStories})=>createMsaStories({db,root,auth,core:api.core,assertLocal,now}));
    api.stories=Object.fromEntries(['list','create','save'].map(name=>[name,async(...args)=>(await storiesService())[name](...args)]));
    api.stories.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Katalog cerita uji tidak aktif.');api.core.enabled();};
    let rundown;
    const rundownService=()=>rundown??=import('./msa-rundown.mjs').then(({createMsaRundown})=>createMsaRundown({db,root,auth,core:api.core,assertLocal,now}));
    api.rundown=Object.fromEntries(['get','create','save','publish','versions','version','restore','sheet','field','workbook','templates','saveTemplate'].map(name=>[name,async(...args)=>(await rundownService())[name](...args)]));
    api.rundown.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Susunan acara uji tidak aktif.');api.core.enabled();};
    let volunteers;
    const volunteersService=()=>volunteers??=import('./msa-volunteers.mjs').then(({createMsaVolunteers})=>createMsaVolunteers({db,root,auth,core:api.core,assertLocal,now}));
    api.volunteers=Object.fromEntries(['list','aggregate','detail','candidates','save','contact','saveContact'].map(name=>[name,async(...args)=>(await volunteersService())[name](...args)]));
    let invitations;
    const invitationsService=()=>invitations??=import('./msa-invitations.mjs').then(({createMsaInvitations})=>createMsaInvitations({db,root,auth,core:api.core,assertLocal,now}));
    api.invitations=Object.fromEntries(['list','followUps','candidates','templates','preview','save','open'].map(name=>[name,async(...args)=>(await invitationsService())[name](...args)]));
    api.invitations.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Undangan uji tidak aktif.');api.core.enabled();};
    api.volunteers.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Direktori Volunteer uji tidak aktif.');api.core.enabled();};
    let imports;
    const importsService=()=>imports??=import('./msa-imports.mjs').then(({createMsaImports})=>createMsaImports({db,root,auth,core:api.core,assertLocal,now}));
    api.imports=Object.fromEntries(['preview','commit','list','rollback'].map(name=>[name,async(...args)=>(await importsService())[name](...args)]));
    api.imports.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Impor riwayat uji tidak aktif.');api.core.enabled();};
    let templates;
    const templatesService=()=>templates??=import('./msa-templates.mjs').then(({createMsaTemplates})=>createMsaTemplates({db,root,auth,core:api.core,assertLocal,now}));
    api.templates=Object.fromEntries(['list','save'].map(name=>[name,async(...args)=>(await templatesService())[name](...args)]));
    api.templates.enabled=()=>{assertLocal();if(process.env.ABC_MSA_TEMPLATES!=='1'||process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Katalog templat uji tidak aktif.');api.core.enabled();};
  }
  if(api.core&&process.env.ABC_MSA_STAGE9A==='1')api.events=createMsaEvents({db,root,auth,core:api.core,now});
  if(api.events&&api.imports){
    let recap;
    const recapService=()=>recap??=import('./msa-recap.mjs').then(({createMsaRecap})=>createMsaRecap({db,root,auth,core:api.core,events:api.events,assertLocal,now}));
    api.recap=Object.fromEntries(['list','aggregate','exportXlsx'].map(name=>[name,async(...args)=>(await recapService())[name](...args)]));
    api.recap.enabled=()=>{assertLocal();if(process.env.ABC_MSA_AUTHZ!=='1'||process.env.ABC_MSA_AUTHZ_M3!=='1'||!root.id.startsWith('test-'))fail(503,'Rekap riwayat uji tidak aktif.');api.core.enabled();};
  }
  if(api.events&&process.env.ABC_MSA_STAGE9B1==='1')api.calendar=createMsaCalendar({db,root,core:api.core,events:api.events,now});
  if(api.calendar&&process.env.ABC_MSA_STAGE9B2==='1')api.scheduling=createMsaScheduling({db,root,core:api.core,events:api.events,calendar:api.calendar,now});
  if(api.scheduling)api.attendanceSummary=createMsaAttendanceSummary({db,root,accounts,enabled:()=>api.scheduling.enabled(),now});
  if(api.core&&process.env.ABC_MSA_AUTHZ==='1'&&root.id.startsWith('test-')){
    // Static import cycles through admin-auth/accounts before coreRoles is initialized.
    let access;
    let roles,appearance;
    const rolesService=()=>roles??=import('./msa-roles.mjs').then(({createMsaRoles})=>createMsaRoles({db,root,auth,core:api.core,verifyPassword,consumeAttempt,assertLocal,now}));
    const appearanceService=()=>appearance??=import('./msa-appearance.mjs').then(({createMsaAppearance})=>createMsaAppearance({db,root,auth,core:api.core,assertLocal,now}));
    // R10 + 5B-1 role editor & per-account grants/restrictions: off unless ABC_MSA_ROLES=1 and M3 (checked inside service).
    api.roles=Object.fromEntries(['enabled','canManage','list','detail','save','searchAccounts','accountDetail','saveGrant','saveRestriction'].map(name=>[name,async(...args)=>(await rolesService())[name](...args)]));
    // 5C appearance editor: off unless ABC_MSA_APPEARANCE=1 and M3 (checked inside service).
    api.appearance=Object.fromEntries(['enabled','canManage','status','saveDraft','publish','restoreDefault','revert','publicRead'].map(name=>[name,async(...args)=>(await appearanceService())[name](...args)]));
    const service=()=>access??=import('./msa-access.mjs').then(({createMsaAccess})=>createMsaAccess({db,root,auth,core:api.core,accounts,roles:api.roles,appearance:api.appearance,assertLocal,now,events:!!api.events,calendar:!!api.calendar}));
    api.access={
      enabled:()=>process.env.ABC_MSA_AUTHZ==='1'&&root.id.startsWith('test-'),
      profile:async actor=>(await service()).profile(actor),
      search:async(actor,filter)=>(await service()).search(actor,filter),
      inspect:async(actor,uid,organizationId)=>(await service()).inspect(actor,uid,organizationId),
      simulate:async(actor,uid,organizationId,value)=>(await service()).simulate(actor,uid,organizationId,value),
      context:async(actor,organizationId)=>(await service()).context(actor,organizationId)
    };
  }
  if(process.env.ABC_MSA_VISUAL_V1A==='1'){
    const gate=createVisualPilotGate();
    api.visual=createMsaVisual({db,root,accounts,now,enabled:()=>{assertLocal();gate.enabled();}});
  }
  if(repository&&process.env.ABC_MSA_XLSX==='1'&&root.id.startsWith('test-')){
    api.xlsx=createMsaXlsx({db,root,repository,accounts,now,enabled:()=>{
      assertLocal();
      if(process.env.ABC_MSA_XLSX!=='1'||!root.id.startsWith('test-'))fail(503,'API XLSX pilot tidak aktif.');
    }});
  }
  return api;
}

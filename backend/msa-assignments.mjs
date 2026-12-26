import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {accountDutyLimit,coreMutationInput,authProvider,serviceLimit} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {nextFirst} from './msa-events.mjs';
import {evaluate,checkAssignment,assignmentTypes,permissionCatalog,assignmentGrantSources,hasOrganizationSource} from './msa-authz.mjs';
import {createMsaTags} from './msa-tags.mjs';
import {defaultMentorAt,selectableMentors,setPermanentMentor,setTemporaryMentor} from '../assignments.js';
import {jakartaToday} from '../dates.js';
import {validRosterScope} from './access-control.mjs';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0;
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akun atau cakupan penugasan tidak diizinkan.');
const types=['event-pic','event-team','event-division','program-pic'];
const labels={'events:read':'Melihat pelayanan ini','events:edit':'Menyunting pelayanan ini','team:read':'Melihat tim pelayanan ini','partner-contact:read':'Melihat kontak mitra pelayanan ini bila kategori akun memenuhi syarat','programs:read':'Melihat program ini','rundown:read':'Melihat susunan acara pelayanan ini','rundown:edit':'Menyunting susunan acara pelayanan ini'};
const view=a=>Object.fromEntries(['id','uid','type','divisionId','resource','validFrom','validUntil','status','revision'].filter(k=>a[k]!==undefined).map(k=>[k,a[k]]));

export function createMsaAssignments({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),provider=authProvider(auth);
  const enabled=()=>{assertLocal();if(!m3Enabled(root))fail(503,'Pengelolaan penugasan uji tidak aktif.');core.enabled();};
  async function rows(tx,q,max=200){const r=await tx.get(q.limit(max+1));if(r.size>max)fail(409,'Batas data pilot tercapai. Persempit cakupan atau hubungi operator.');return r.docs.map(d=>({...d.data(),id:d.id}));}
  async function context(tx,actor,org,at,type='organization',key=org){
    enabled();if(!id(org)||!id(key)||!await actor.check()||!await provider(actor.uid))denied();
    const {input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:provider});
    if(type==='platform')input.resource={type:'platform',id:'platform'};
    else if(type==='program'){
      const program=(await tx.get(col('msaCorePrograms').doc(key))).data();
      if(program?.id!==key||program.organizationId!==org||program.status!=='active')denied();
      input.resource={...input.resource,type,id:key,program};
    }else if(type==='event'){
      const event=(await tx.get(col('msaServiceEvents').doc(key))).data();
      if(event?.id!==key||event.organizationId!==org)denied();
      const program=event.programId?(await tx.get(col('msaCorePrograms').doc(event.programId))).data():null;
      input.resource={...input.resource,type,id:key,event,programId:event.programId,program};
    }else if(type!=='organization')fail(400,'Jenis sumber daya tidak valid.');
    return input;
  }
  async function access(tx,actor,org,permission,at,type='organization',key=org){
    const input=await context(tx,actor,org,at,type,key);if(!evaluate({...input,permission}).allowed)denied();return input;
  }
  async function target(tx,uid,org,at){
    if(!id(uid))fail(400,'Akun penerima tidak valid.');
    let s;try{s=await core.authority.subject(tx,uid);}catch(e){if(e.status===403)fail(403,'Penerima harus akun aktif dengan identitas terverifikasi.');throw e;}
    if(!await provider(uid))fail(403,'Akun penerima tidak aktif.');
    const input=await context(tx,{uid,revision:s.accountRevision,check:()=>provider(uid)},org,at);
    let sourced=hasOrganizationSource(input);
    if(!sourced)for(const g of input.grants.filter(g=>g.scope?.type==='program'&&g.scope.organizationId===org)){
      try{const program=await context(tx,{uid,revision:s.accountRevision,check:()=>provider(uid)},org,at,'program',g.scope.programId);if(hasOrganizationSource(program)){sourced=true;break;}}catch(e){if(e.status!==403)throw e;}
    }
    if(!sourced)fail(403,'Penerima belum mempunyai sumber aktif di organisasi ini.');
    return input;
  }
  async function mutate(actor,org,collection,key,value,permission,prepare,{type='organization',resourceId=org}={}){
    enabled();if(!id(org)||!id(key))fail(400,'ID tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,permission,at,type,resourceId);
      const input=await authorize(),receipt=col('msaAssignmentReceipts').doc(hash(actor.uid+':'+value.requestId));
      const fingerprint=hash(JSON.stringify([org,collection,key,stable(value)])),prior=(await tx.get(receipt)).data();
      if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await authorize();return prior.result;}
      const ref=col(collection).doc(key),old=(await tx.get(ref)).data();
      if(old&&type!=='platform'&&(old.organizationId??old.resource?.organizationId)!==org)denied();
      if((old?.revision??0)!==value.expectedRevision)fail(409,'Data sudah berubah. Muat ulang sebelum mencoba lagi.');
      const change=await prepare(tx,old,at,input);
      const next={...old,...change.fields,id:key,...(type==='platform'?{}:{organizationId:org}),revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,updatedAt:at,updatedBy:actor.uid};
      const fresh=await authorize();await change.recheck?.(fresh);enabled();if(!await actor.check())denied();
      const result={updated:true,id:key,revision:next.revision};
      tx.set(ref,next);tx.create(col('msaAssignmentAudit').doc(randomUUID()),{collection,targetId:key,organizationId:type==='platform'?null:org,actorUid:actor.uid,reason:value.reason.trim(),previous:old??null,next,at});
      tx.create(receipt,{fingerprint,result});return result;
    });
  }
  // Every duty of one service or program, ended ones included. Nothing reads all duties of an organization, so only these and a person's own are capped.
  const resourceDuties=(tx,org,key)=>rows(tx,col('msaAssignments').where('resource.organizationId','==',org).where('resource.id','==',key));
  async function roomFor(tx,org,v){
    if((await resourceDuties(tx,org,v.resourceId)).length>=200)fail(409,'Pelayanan atau program ini sudah punya 200 penugasan, termasuk yang berakhir.');
    // Counts over all organizations, so it runs only after the recipient has proved to belong to this one.
    const held=await tx.get(col('msaAssignments').where('uid','==',v.uid).where('status','==','active').limit(accountDutyLimit));
    if(held.size>=accountDutyLimit)fail(409,'Orang ini sudah punya '+accountDutyLimit.toLocaleString('id-ID')+' penugasan, termasuk yang sudah lewat. Hubungi operator untuk merapikannya.');
  }
  function assignmentInput(v){
    if(!v||Object.keys(v).some(k=>!['type','resourceId','uid','validFrom','validUntil','divisionId'].includes(k))||!types.includes(v.type)||!id(v.resourceId)||!id(v.uid)||v.divisionId!==undefined&&!id(v.divisionId)||v.validFrom!==undefined&&!time(v.validFrom)||v.validUntil!==undefined&&!time(v.validUntil))fail(400,'Isi penugasan tidak valid.');
    return assignmentTypes[v.type].resourceType;
  }
  function plan(input,v,at){
    const spec=assignmentTypes[v.type],permissions=spec.permissions.filter(p=>permissionCatalog[p]?.status==='active');
    const superadmin=evaluate({...input,permission:'system:roles:manage'}).reasons.includes('Superadmin platform aktif.');
    const sources=assignmentGrantSources(input).sort((a,b)=>(b.validUntil??Infinity)-(a.validUntil??Infinity));
    if(!superadmin&&!sources.length)denied();
    const typeLimit=spec.eventGraceDays?input.resource.event.startAt+spec.eventGraceDays*86400000:(v.validFrom??at)+spec.reviewDays*86400000;
    if(!time(typeLimit))fail(409,'Batas akhir jenis penugasan belum ditetapkan pada program atau pelayanan.');
    const maxValidUntil=Math.min(typeLimit,superadmin?Infinity:sources[0].validUntil??Infinity);
    if(maxValidUntil<=at)fail(409,'Batas kewenangan penugasan sudah berakhir.');
    const until=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(maxValidUntil);
    const impact=v.type==='program-pic'?['Dapat membaca program, serta membaca, membuat dan mengubah pelayanan di program ini sampai '+new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(v.validUntil??maxValidUntil)]:permissions.map(p=>labels[p]);
    return {maxValidUntil,limitText:'Paling lambat '+until+(maxValidUntil<typeLimit?' karena batas kewenangan Anda.':' karena batas masa penugasan ini.'),impact,authority:superadmin?'superadmin':'delegated',grantorSourceIds:superadmin?[]:[sources[0].id]};
  }
  async function prepareAssignment(tx,input,v,at,key,revision){
    const recipient=await target(tx,v.uid,input.resource.organizationId,at),p=plan(input,v,at);
    const a={id:key,uid:v.uid,type:v.type,resource:{type:input.resource.type,id:input.resource.id,organizationId:input.resource.organizationId},scope:{type:'resource',resourceType:input.resource.type,id:input.resource.id,organizationId:input.resource.organizationId},status:'active',revision,accountRevision:recipient.actor.accountRevision,identityRevision:recipient.actor.identityRevision,validFrom:v.validFrom??at,validUntil:v.validUntil??p.maxValidUntil,authority:p.authority,grantorUid:input.actor.uid,grantorSourceIds:p.grantorSourceIds};
    if(v.type==='event-division'){
      if(!id(v.divisionId))fail(400,'Pilih divisi aktif.');
      const d=(await tx.get(col('msaDivisions').doc(v.divisionId))).data();
      if(d?.status!=='active'||d.organizationId!==input.resource.organizationId||d.programId!==null&&d.programId!==input.resource.programId)fail(403,'Divisi tidak sesuai organisasi atau program pelayanan.');
      a.divisionId=v.divisionId;
    }else if(v.divisionId!==undefined)fail(400,'Divisi hanya berlaku pada penugasan divisi.');
    const decision=checkAssignment({...input,target:recipient.actor,assignment:a,now:at});
    if(!decision.allowed)fail(403,decision.reasons.join(' '));
    return {a,p,recipient};
  }
  // Org-scope snapshot plus the active legacy source. No permission is decided here: program-only actors fail the org gate by design.
  async function mentorBase(tx,actor,org,at){
    const input=await context(tx,actor,org,at);
    const source=(await tx.get(col('msaCoreLegacySources').doc(org))).data();
    if(source?.status!=='active'||source.namespace!==root.id||source.organizationId!==org)denied();
    if(!Array.isArray(source.scopes)||source.scopes.length>200)fail(409,'Batas kelompok pilot tercapai atau sumber tidak valid.');
    return {input,source,orgAllowed:evaluate({...input,permission:'assignments:manage'}).allowed};
  }
  const linkRows=(tx,org,groupId)=>rows(tx,col('msaGroupProgramLinks').where('organizationId','==',org).where('groupId','==',groupId));
  const linkOrder=(a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom)||a.revision-b.revision;
  // Active program of a group on a Jakarta date, read from the server only. Fail closed: a missing, foreign or inactive program is "unmapped".
  async function activeProgram(tx,org,links,today){
    const row=links.filter(l=>l.effectiveFrom<=today).sort(linkOrder).at(-1);
    if(!row?.programId)return null;
    const program=(await tx.get(col('msaCorePrograms').doc(row.programId))).data();
    return program?.id===row.programId&&program.organizationId===org&&program.status==='active'?{id:program.id,name:program.name}:null;
  }
  async function mentorGroup(tx,{input,source},org,at,groupId,soft){
    const group=(await tx.get(col('groups').doc(groupId))).data();
    if(group?.id!==groupId||!source.scopes.some(s=>validRosterScope(s)&&s.schoolId===group.schoolId&&s.groupId===groupId))denied();
    const links=await linkRows(tx,org,groupId),program=await activeProgram(tx,org,links,jakartaToday(new Date(at)));
    const resource={...input.resource,type:'group',id:groupId,groupId,schoolId:group.schoolId,namespace:root.id,legacySource:source,programId:program?.id??null};
    const allowed=evaluate({...input,resource,permission:'assignments:manage'}).allowed;
    if(!allowed&&!soft)denied();
    return {...group,program,links,canChange:allowed};
  }
  const mentorSource=async(tx,actor,org,at,groupId)=>mentorGroup(tx,await mentorBase(tx,actor,org,at),org,at,groupId);
  async function mentorModel(tx,group){
    const model={groups:[group],mentors:await rows(tx,col('mentors'))};
    for(const name of ['defaultMentorAssignments','sessionMentorOverrides','mentorAssignmentSnapshots'])model[name]=await rows(tx,col(name).where('groupId','==',group.id));
    model.mentorAssignmentSnapshots.sort((a,b)=>(a.capturedAt??'').localeCompare(b.capturedAt??''));
    model.serviceSessions=(await rows(tx,col('serviceSessions').where('schoolId','==',group.schoolId))).filter(v=>Array.isArray(v.groupIds)&&v.groupIds.includes(group.id));
    model.mentorAssignmentEvents=[];
    return model;
  }
  const api={
    enabled,
    async catalog(actor,org,{programId}={}){enabled();return db.runTransaction(async tx=>{
      const at=now(),type=programId?'program':'organization',key=programId??org;
      if(programId)await access(tx,actor,org,'assignments:manage',at,type,key);
      const programs=await rows(tx,col('msaCorePrograms').where('organizationId','==',org)),events=await rows(tx,col('msaServiceEvents').where('organizationId','==',org),serviceLimit);
      // The authority is read once and judges every row; reading it again per service took a dozen reads each.
      const input=await context(tx,actor,org,at),may=resource=>evaluate({...input,resource:{...input.resource,...resource},permission:'assignments:manage'}).allowed;
      const available=programs.filter(p=>may({type:'program',id:p.id,program:p})).map(p=>({id:p.id,name:p.name}));
      const services=nextFirst(events.filter(e=>(!programId||e.programId===programId)&&may({type:'event',id:e.id,event:e,programId:e.programId,program:programs.find(p=>p.id===e.programId)})),at).map(e=>({id:e.id,name:e.name,programId:e.programId,startAt:e.startAt}));
      if(programId)await access(tx,actor,org,'assignments:manage',at,type,key);else if(!available.length&&!services.length)await access(tx,actor,org,'assignments:manage',at);else if(!await actor.check())denied();
      return {programs:available.filter(p=>!programId||p.id===programId),events:services};
    });},
    async preview(actor,org,v){enabled();const type=assignmentInput(v);return db.runTransaction(async tx=>{
      const at=now(),input=await access(tx,actor,org,'assignments:manage',at,type,v.resourceId);
      const {p}=await prepareAssignment(tx,input,v,at,'preview',1);await access(tx,actor,org,'assignments:manage',at,type,v.resourceId);
      return {validFrom:v.validFrom??at,maxValidUntil:p.maxValidUntil,limitText:p.limitText,impact:p.impact};
    });},
    async candidates(actor,org,{q='',resourceType='organization',resourceId=org}={}){enabled();if(!text(q,2,120))fail(400,'Isi pencarian minimal dua karakter.');return db.runTransaction(async tx=>{
      const at=now();await access(tx,actor,org,'assignments:manage',at,resourceType,resourceId);
      const accounts=await rows(tx,col('msaAccounts')),result=[],needle=q.trim().toLocaleLowerCase('id-ID');
      for(const a of accounts){if(![a.username,a.fullName].some(s=>typeof s==='string'&&s.toLocaleLowerCase('id-ID').includes(needle)))continue;
        try{const recipient=await target(tx,a.uid,org,at);result.push({uid:a.uid,displayName:a.fullName??a.username,username:a.username??'',accountRevision:recipient.actor.accountRevision});}catch(e){if(e.status!==403)throw e;}
        if(result.length===20)break;
      }
      await access(tx,actor,org,'assignments:manage',at,resourceType,resourceId);return {accounts:result};
    });},
    async save(actor,org,key,value){enabled();coreMutationInput(value,['uid','type','resourceId','validFrom','validUntil','divisionId','status']);
      const {requestId,expectedRevision,reason,confirmed,status='active',...v}=value,type=assignmentInput(v);
      if(!['active','revoked','ended'].includes(status))fail(400,'Status penugasan tidak valid.');
      return mutate(actor,org,'msaAssignments',key,value,'assignments:manage',async(tx,old,at,input)=>{
        if(old&&(old.uid!==v.uid||old.resource?.id!==v.resourceId||old.resource.type!==type||old.type!==v.type&&![old.type,v.type].every(t=>['event-team','event-division'].includes(t))))fail(409,'Penerima dan sumber daya tidak dapat dipindah.');
        if(status!=='active'){
          if(!old||old.status!=='active')fail(409,'Penugasan aktif tidak ditemukan.');
          return {fields:{...old,status,validUntil:Math.min(old.validUntil,at)}};
        }
        if(old&&old.status!=='active')fail(409,'Buat penugasan baru untuk penugasan yang telah berakhir.');
        const {a,recipient}=await prepareAssignment(tx,input,v,at,key,expectedRevision+1);
        if(!old)await roomFor(tx,org,v);
        return {fields:{...a,divisionId:a.divisionId??null,assignedBy:actor.uid,reason:reason.trim()},recheck:async fresh=>{if(!await provider(v.uid)||!checkAssignment({...fresh,target:recipient.actor,assignment:a}).allowed)denied();}};
      },{type,resourceId:v.resourceId});
    },
    async list(actor,org,{resourceType,resourceId}={}){enabled();if(!['event','program'].includes(resourceType)||!id(resourceId))fail(400,'Pilih pelayanan atau program.');return db.runTransaction(async tx=>{
      const at=now(),input=await context(tx,actor,org,at,resourceType,resourceId);
      const manager=evaluate({...input,permission:'assignments:manage'}).allowed;
      if(!manager&&!evaluate({...input,permission:'team:read'}).allowed)denied();
      const all=await resourceDuties(tx,org,resourceId),result=[];
      for(const a of all.filter(a=>a.resource.type===resourceType)){
        let statusLabel=a.status==='revoked'?'Dicabut':a.status==='ended'||a.validUntil<=at?'Berakhir':'Perlu ditugaskan ulang';
        if(a.status==='active'&&a.validUntil>at){try{
          const recipient=await target(tx,a.uid,org,at),permission=a.type==='program-pic'?'programs:read':'events:read';
          if(evaluate({...recipient,resource:input.resource,assignments:[a],grants:[],permission}).allowed)statusLabel='Aktif';
        }catch(e){if(e.status!==403)throw e;}}
        const account=(await tx.get(col('msaAccounts').doc(a.uid))).data();
        result.push({...view(a),displayName:account?.fullName??account?.username??'Akun pelayanan',statusLabel});
      }
      const fresh=await context(tx,actor,org,at,resourceType,resourceId);
      if(!evaluate({...fresh,permission:manager?'assignments:manage':'team:read'}).allowed)denied();
      return {assignments:result,teamSize:new Set(result.filter(a=>a.statusLabel==='Aktif'&&a.type.startsWith('event-')).map(a=>a.uid)).size};
    });},
    async divisions(actor,org,{programId}={}){enabled();return db.runTransaction(async tx=>{
      const at=now(),type=programId?'program':'organization',key=programId??org,input=await context(tx,actor,org,at,type,key);
      if(!['assignments:manage','divisions:manage'].some(permission=>evaluate({...input,permission}).allowed))denied();
      const divisions=(await rows(tx,col('msaDivisions').where('organizationId','==',org))).filter(d=>!programId||d.programId===programId||d.programId===null).map(({id,programId,label,order,status,revision})=>({id,programId,label,order,status,revision})).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
      const fresh=await context(tx,actor,org,at,type,key);if(!['assignments:manage','divisions:manage'].some(permission=>evaluate({...fresh,permission}).allowed))denied();
      return {divisions,canManage:evaluate({...fresh,permission:'divisions:manage'}).allowed,notice:'Dikelola staf fulltimer'};
    });},
    async saveDivision(actor,org,key,value){enabled();coreMutationInput(value,['programId','label','order','status']);
      if(value.programId!==null&&!id(value.programId)||!text(value.label,1,80)||!Number.isSafeInteger(value.order)||value.order<0||!['active','archived'].includes(value.status))fail(400,'Data divisi tidak valid.');
      return mutate(actor,org,'msaDivisions',key,value,'divisions:manage',async(tx,old)=>{
        if(old&&old.programId!==value.programId)fail(409,'Program divisi tidak dapat dipindah.');
        const divisions=await rows(tx,col('msaDivisions').where('organizationId','==',org));if(!old&&divisions.length>=200)fail(409,'Batas divisi pilot tercapai.');
        return {fields:{programId:value.programId,label:value.label.trim(),order:value.order,status:value.status}};
      },{type:value.programId?'program':'organization',resourceId:value.programId??org});
    },
    async mentors(actor,org){enabled();return db.runTransaction(async tx=>{
      const at=now(),base=await mentorBase(tx,actor,org,at),{source,orgAllowed}=base,groups=[],mentors=await rows(tx,col('mentors')),today=jakartaToday(new Date(at));
      // Program-only actors pass the org gate only through per-group evaluation; anyone else is denied before group reads.
      if(!orgAllowed&&!base.input.grants?.some(g=>g.scope?.type==='program'))denied();
      for(const scope of source.scopes){
        if(!validRosterScope(scope)||groups.some(g=>g.id===scope.groupId))continue;
        const group=await mentorGroup(tx,base,org,at,scope.groupId,true);if(group.schoolId!==scope.schoolId||!orgAllowed&&!group.canChange)continue;
        const model=await mentorModel(tx,group),history=model.defaultMentorAssignments,links=group.links.sort(linkOrder);
        groups.push({id:group.id,schoolId:group.schoolId,name:group.name,canChange:group.canChange,programId:group.program?.id??null,programName:group.program?.name??null,...(orgAllowed?{programLinks:links.map(l=>({id:l.id,programId:l.programId,effectiveFrom:l.effectiveFrom,revision:l.revision})),programRevision:links.at(-1)?.revision??0}:{}),mentor:defaultMentorAt(model,group.id,today),history:history.map(h=>({id:h.id,mentorId:h.mentorId,effectiveFrom:h.effectiveFrom,disabledFrom:h.disabledFrom??null,revision:h.revision??0})),sessions:model.serviceSessions.filter(v=>!v.legacy&&v.date>=today).map(v=>({id:v.id,date:v.date,override:model.sessionMentorOverrides.filter(o=>o.serviceSessionId===v.id).map(o=>({id:o.id,mentorId:o.mentorId,revision:o.revision??0}))}))});
      }
      if(!groups.length&&!orgAllowed)denied();
      await context(tx,actor,org,at);return {groups,canChange:groups.some(g=>g.canChange),canLink:orgAllowed,mentors:selectableMentors({mentors}).map(({id,name})=>({id,name}))};
    });},
    // Admin (org-scope assignments:manage) sets or ends the effective-dated Kelompok-to-program link. Rows are append-only; a later row supersedes.
    async setGroupProgram(actor,org,groupId,value){
      enabled();coreMutationInput(value,['programId','effectiveFrom']);
      if(!id(groupId)||value.programId!==null&&!id(value.programId)||typeof value.effectiveFrom!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value.effectiveFrom)||new Date(value.effectiveFrom+'T00:00:00Z').toISOString().slice(0,10)!==value.effectiveFrom)fail(400,'Data program kelompok tidak valid.');
      return db.runTransaction(async tx=>{
        const at=now(),base=await mentorBase(tx,actor,org,at),group=await mentorGroup(tx,base,org,at,groupId),today=jakartaToday(new Date(at));
        if(!base.orgAllowed)denied();
        const receipt=col('msaAssignmentReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,groupId,'program-link',stable(value)])),prior=(await tx.get(receipt)).data();
        if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');return prior.result;}
        const links=group.links.sort(linkOrder),last=links.at(-1);
        if((last?.revision??0)!==value.expectedRevision)fail(409,'Program kelompok telah berubah. Muat ulang sebelum mencoba lagi.');
        if(value.effectiveFrom<today||last&&value.effectiveFrom<last.effectiveFrom)fail(400,'Tanggal berlaku tidak boleh sebelum hari ini (WIB) atau sebelum penetapan terakhir.');
        if(links.length>=200)fail(409,'Batas riwayat program kelompok tercapai.');
        if(value.programId!==null){
          const program=(await tx.get(col('msaCorePrograms').doc(value.programId))).data();
          if(program?.id!==value.programId||program.organizationId!==org||program.status!=='active')fail(400,'Program tidak ditemukan atau tidak aktif di organisasi ini.');
        }
        const row={id:org+'__'+group.schoolId+'__'+groupId+'__r'+((last?.revision??0)+1),organizationId:org,schoolId:group.schoolId,groupId,programId:value.programId,effectiveFrom:value.effectiveFrom,revision:(last?.revision??0)+1,createdAt:at,createdBy:actor.uid};
        await mentorSource(tx,actor,org,at,groupId);enabled();if(!await actor.check())denied();
        const result={updated:true,id:row.id,revision:row.revision},audit=l=>l?{id:l.id,groupId:l.groupId,programId:l.programId,effectiveFrom:l.effectiveFrom,revision:l.revision}:null;
        tx.create(col('msaGroupProgramLinks').doc(row.id),row);
        tx.create(col('msaCoreAudit').doc(randomUUID()),{actorUid:actor.uid,operation:'group-program-linked',organizationId:org,reason:value.reason.trim(),previous:audit(last),next:audit(row),at});
        tx.create(receipt,{fingerprint,result});return result;
      });
    },
    async changeMentor(actor,org,groupId,type,value,serviceSessionId){
      enabled();
      // The auth adapter forwards only listed method names; the program-link route reaches setGroupProgram through here.
      if(type==='program')return api.setGroupProgram(actor,org,groupId,value);
      if(!id(groupId)||!['permanent','temporary'].includes(type)||type==='temporary'&&!id(serviceSessionId))fail(400,'Pilih kelompok dan jenis penugasan Mentor.');
      coreMutationInput({...value,expectedRevision:value?.expectedRevision??0},['mentorId','effectiveFrom','existingId']);
      if(!id(value.mentorId)||value.existingId!==undefined&&!id(value.existingId)||type==='temporary'&&value.effectiveFrom!==undefined)fail(400,'Data penugasan Mentor tidak valid.');
      return db.runTransaction(async tx=>{
        const at=now(),group=await mentorSource(tx,actor,org,at,groupId),model=await mentorModel(tx,group);
        const receipt=col('msaAssignmentReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,groupId,type,serviceSessionId??null,stable(value)])),prior=(await tx.get(receipt)).data();
        if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await mentorSource(tx,actor,org,at,groupId);return prior.result;}
        const collection=type==='permanent'?'defaultMentorAssignments':'sessionMentorOverrides',old=structuredClone(model[collection].find(a=>a.id===value.existingId));
        if(value.expectedRevision!==undefined&&(old?.revision??0)!==value.expectedRevision)fail(409,'Penugasan telah berubah. Muat ulang form.');
        const before=structuredClone(model);let next;
        try{next=type==='permanent'?setPermanentMentor(model,{groupId,mentorId:value.mentorId,effectiveFrom:value.effectiveFrom},value.existingId):setTemporaryMentor(model,{groupId,mentorId:value.mentorId,serviceSessionId},value.existingId);}catch(e){fail(/Muat ulang|Sudah ada|tidak ditemukan/.test(e.message)?409:400,e.message);}
        next.revision=(old?.revision??0)+1;
        model[collection].find(row=>row.id===next.id).revision=next.revision;
        const changes=[];
        for(const name of [collection,'mentorAssignmentSnapshots','mentorAssignmentEvents']){
          const original=new Map(before[name].map(row=>[row.id,JSON.stringify(row)]));
          for(const row of model[name])if(original.get(row.id)!==JSON.stringify(row))changes.push({name,row,exists:original.has(row.id)});
        }
        if(changes.length>450)fail(409,'Batas perubahan snapshot pilot tercapai.');
        await mentorSource(tx,actor,org,at,groupId);enabled();if(!await actor.check())denied();
        const result={updated:true,id:next.id,revision:next.revision};
        for(const {name,row,exists} of changes)if(exists)tx.set(col(name).doc(row.id),row);else tx.create(col(name).doc(row.id),row);
        const audit=row=>row?Object.fromEntries(['id','groupId','serviceSessionId','mentorId','effectiveFrom','disabledFrom','revision'].filter(k=>row[k]!==undefined).map(k=>[k,row[k]])):null;
        tx.create(col('msaCoreAudit').doc(randomUUID()),{actorUid:actor.uid,operation:'mentor-'+type+'-saved',organizationId:org,reason:value.reason.trim(),previous:audit(old),next:audit(next),at});
        tx.create(receipt,{fingerprint,result});return result;
      });
    }
  };
  api.tags=createMsaTags({col,db,enabled,rows,access,target,mutate,now});
  return api;
}

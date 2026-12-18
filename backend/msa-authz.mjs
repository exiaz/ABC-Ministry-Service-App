import {createHash} from 'node:crypto';
import {coreRoles,coreMembershipId} from './msa-core.mjs';
import {eventPermissions,calendarPermissions} from './msa-events.mjs';

const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const list=value=>Array.isArray(value)&&new Set(value).size===value.length;
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
const revision=value=>Number.isSafeInteger(value)&&value>0;
const time=value=>Number.isSafeInteger(value)&&value>=0;
const result=(allowed,...reasons)=>({allowed,reasons});
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])):value;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const DAY=86400000;
const scopes=['platform','organization','program','event','location','group','resource'];
const active={
  'system:roles:manage':['platform'],'system:accounts:manage':['platform'],'system:organizations:manage':['platform'],
  'system:access:inspect':['platform'],'system:audit:read':['platform'],'system:appearance:manage':['platform'],
  'organization:read':['organization'],'programs:read':['organization','program'],'programs:write':['organization'],
  'memberships:read':['organization'],'memberships:manage':['organization'],
  ...Object.fromEntries(['read','calendar:read','create','edit','publish','cancel'].map(p=>['events:'+p,['organization','program','event','resource']])),
  'assignments:manage':['organization','program'],'attendance:summary:read':['organization','group'],
  'students:private:read':['organization','group'],'legacy:read':['organization'],
  'partners:read':['organization'],'partners:write':['organization'],'partner-contact:read':['organization','event'],
  'volunteers:read':['organization'],'volunteer-contact:read':['organization'],'volunteers:write':['organization'],'invitations:send':['organization','event'],
  'stories:read':['organization'],'stories:write':['organization'],'history:import':['organization'],
  'inventory:locations:read':['organization'],'inventory:locations:manage':['organization'],
  'inventory:items:read':['organization'],'inventory:items:manage':['organization'],
  'inventory:stock:read':['organization'],'inventory:stock:record':['organization'],
  'inventory:transfers:read':['organization'],'inventory:transfers:manage':['organization'],
  'inventory:counts:read':['organization'],'inventory:counts:record':['organization'],'inventory:counts:approve':['organization'],
  'finance:receipts:read':['organization'],'finance:receipts:submit':['organization'],'finance:receipts:review':['organization'],'finance:receipts:approve':['organization'],
  'finance:cash:read':['organization'],'finance:cash:manage':['organization'],'finance:cash:approve':['organization'],
  'inventory:loans:read':['organization'],'inventory:loans:request':['organization'],'inventory:loans:approve':['organization'],'inventory:loans:release':['organization'],
  'office:sites:manage':['organization'],'office:attendance:record':['organization'],'office:attendance:review':['organization'],'office:exceptions:manage':['organization'],
  // 5A D4 (user decision 16 Dec 2026): counts-only organization report for leaders; opens no module list or row.
  'reports:organization:read':['organization'],
  ...Object.fromEntries(['read','edit','publish'].map(p=>['rundown:'+p,['organization','program','event']])),
  'team:read':['event'],'partners:kinds:manage':['platform'],'divisions:manage':['organization','program'],
  'tags:define':['platform'],'tags:assign':['organization'],
  ...Object.fromEntries(['issue','revoke','read'].map(p=>['devices:pairing:'+p,['group']]))
};
const planned={
  'inventory:*':['organization','location'],'finance:*':['organization','location']
};
export const permissionCatalog=freeze(Object.fromEntries([
  ...Object.entries(active).map(([key,allowedScopes])=>[key,{status:'active',allowedScopes}]),
  ...Object.entries(planned).map(([key,allowedScopes])=>[key,{status:'planned',allowedScopes}])
]));
const role=(id,label,permissions,allowedScopes)=>({id,label,kind:'system',status:'active',permissions,allowedScopes});
export const systemRoles=freeze({
  'platform-superadmin':role('platform-superadmin','Superadmin',Object.keys(active),['platform']),
  'org-owner':role('org-owner','Pemilik organisasi',[...coreRoles.owner,'students:private:read'],['organization']),
  'org-manager':role('org-manager','Pengelola',[...coreRoles.manager,'students:private:read','partners:read','partners:write','partner-contact:read','team:read','divisions:manage','tags:assign','volunteers:read','volunteer-contact:read','volunteers:write','invitations:send','stories:read','stories:write','history:import','rundown:read','rundown:edit','rundown:publish','inventory:locations:read','inventory:locations:manage','inventory:items:read','inventory:items:manage',
    'inventory:stock:read','inventory:stock:record','inventory:transfers:read','inventory:transfers:manage',
    'inventory:counts:read','inventory:counts:record','inventory:counts:approve',
    'inventory:loans:read','inventory:loans:request','inventory:loans:approve','inventory:loans:release',
    'finance:receipts:read','finance:receipts:submit','finance:receipts:review','finance:receipts:approve',
    'finance:cash:read','finance:cash:manage','finance:cash:approve',
    'office:attendance:record','office:attendance:review'],['organization']),
  'org-viewer':role('org-viewer','Pembaca',coreRoles.viewer.slice(),['organization']),
  // User decision 18 Dec 2026: only Superadmin and Supervisor set office points (not org-manager).
  supervisor:role('supervisor','Supervisor',['office:sites:manage','office:attendance:record','office:attendance:review',...Object.keys(active).filter(p=>p.startsWith('events:')),'programs:read','assignments:manage','attendance:summary:read','students:private:read','partners:read','partners:write','partner-contact:read','team:read','divisions:manage','tags:assign','volunteers:read','volunteer-contact:read','volunteers:write','invitations:send','stories:read','stories:write','rundown:read','rundown:edit','rundown:publish'],['organization','program']),
  staff:role('staff','Staf',['office:attendance:record','events:read','events:create','events:edit','students:private:read','partners:read','partners:write','partner-contact:read','divisions:manage','volunteers:read','volunteer-contact:read','volunteers:write','invitations:send','stories:read','stories:write','rundown:read','rundown:edit'],['organization','program']),
  leader:role('leader','Pemimpin',['events:calendar:read','attendance:summary:read','students:private:read','reports:organization:read'],['organization']),
  volunteer:role('volunteer','Volunteer',[],['organization']),
  'legacy-admin-pic':role('legacy-admin-pic','Admin legacy (PIC)',Object.keys(active).filter(p=>p.startsWith('devices:pairing:')),['group'])
});
export const assignmentTypes=freeze({
  'event-pic':{resourceType:'event',permissions:['events:read','events:edit','rundown:read','rundown:edit','team:read','partner-contact:read'],delegatable:true,eventGraceDays:7,packages:{'legacy-read':['events:read']}},
  'event-team':{resourceType:'event',permissions:['events:read','rundown:read','team:read'],delegatable:true,eventGraceDays:7},
  'event-division':{resourceType:'event',permissions:['events:read','rundown:read','team:read'],delegatable:true,eventGraceDays:7},
  'program-pic':{resourceType:'program',permissions:['programs:read','events:read','events:create','events:edit'],delegatable:true,reviewDays:365},
  mentor:{resourceType:'group',permissions:[],delegatable:true,deadline:'legacy-effective'},
  'inventory-custodian':{resourceType:'location',permissions:['inventory:*'],delegatable:true,reviewDays:365}
});
// K19 option (b), 14 Dec 2026: a custodian assignment grants this package on its location and every descendant location.
// Off unless ABC_MSA_INVENTORY_CUSTODIAN=1; approvals, transfers, loan requests, catalog and locations stay organization-scoped.
// K46: the custodian hands out and inspects returns of approved loans from its locations (inventory:loans:release).
export const custodianPermissions=freeze(['inventory:stock:read','inventory:stock:record','inventory:counts:read','inventory:counts:record','inventory:loans:read','inventory:loans:release']);
export const custodianEnabled=()=>process.env.ABC_MSA_INVENTORY_CUSTODIAN==='1';

export function validateRole(value){
  if(!value||!/^([a-z][a-z0-9-]{2,47})$/.test(value.id??'')||typeof value.label!=='string'||!value.label.trim()||!['custom','system'].includes(value.kind)||!['active','archived'].includes(value.status)||!list(value.permissions)||value.permissions.some(p=>!Object.hasOwn(active,p))||!list(value.allowedScopes)||!value.allowedScopes.length||value.allowedScopes.some(s=>!scopes.includes(s)))return result(false,'Peran tidak valid atau memuat izin yang belum tersedia.');
  if(value.kind==='system'&&(!Object.hasOwn(systemRoles,value.id)||value.status!=='active'||!same(value.permissions,systemRoles[value.id].permissions)||!same(value.allowedScopes,systemRoles[value.id].allowedScopes))||value.kind==='custom'&&Object.hasOwn(systemRoles,value.id))return result(false,'Identitas dan izin peran sistem dilindungi.');
  if(value.base===true&&value.permissions.length)return result(false,'Peran Anggota hanya boleh memuat portal pribadi.');
  if(value.permissions.some(p=>p.startsWith('system:'))&&value.allowedScopes.some(s=>s!=='platform'))return result(false,'Izin sistem hanya berlaku pada platform.');
  return result(true,'Peran valid.');
}

const accountActive=actor=>!!actor&&id(actor.uid)&&actor.status==='active'&&actor.identityVerified===true&&actor.providerActive===true&&!actor.recoveryLock&&revision(actor.accountRevision)&&revision(actor.identityRevision);
const principal=actor=>accountActive(actor)&&actor.sessionRevision===actor.accountRevision;
const bound=(source,actor)=>source?.uid===actor?.uid&&source.status==='active'&&revision(source.revision)&&source.accountRevision===actor.accountRevision&&source.identityRevision===actor.identityRevision;
const live=(source,actor,now)=>bound(source,actor)&&id(source.id)&&time(source.validFrom)&&source.validFrom<=now&&(source.validUntil===undefined||time(source.validUntil)&&now<source.validUntil&&source.validFrom<source.validUntil);
// R3 (keputusan pengguna 16 Nov 2026): pembatasan fail-closed. Terikat uid, status dan masa berlaku, bukan revisi akun/identitas;
// validFrom/validUntil yang rusak tidak melepas pembatasan.
const restrictionLive=(s,actor,now)=>s?.uid===actor?.uid&&s.status==='active'&&id(s.id)&&(!time(s.validFrom)||s.validFrom<=now)&&(!time(s.validUntil)||now<s.validUntil);

// All ancestors and legacy-source tuples must be loaded by the caller in the same transaction.
function resourceValid(r){
  if(!r||!id(r.id)||!scopes.includes(r.type)||r.type==='resource')return false;
  if(r.type==='platform')return r.id==='platform';
  if(!id(r.organizationId)||r.organization?.id!==r.organizationId||r.organization.status!=='active')return false;
  if(r.previous&&(['event','program'].includes(r.type))&&(r.previous.id!==r.id||r.previous.type!==r.type||r.previous.organizationId!==r.organizationId))return false;
  if(r.type==='organization')return r.id===r.organizationId;
  if(r.type==='program')return r.program?.id===r.id&&r.program.organizationId===r.organizationId&&r.program.status==='active';
  if(r.type==='event')return r.event?.id===r.id&&r.event.organizationId===r.organizationId&&r.event.programId===r.programId&&(r.programId===null||id(r.programId)&&r.program?.id===r.programId&&r.program.organizationId===r.organizationId&&r.program.status==='active');
  if(r.type==='location')return r.location?.id===r.id&&r.location.organizationId===r.organizationId&&r.location.status==='active'&&Array.isArray(r.location.ancestorIds)&&r.location.ancestorIds.every(id);
  return r.type==='group'&&id(r.schoolId)&&id(r.groupId)&&r.legacySource?.status==='active'&&r.legacySource.organizationId===r.organizationId&&r.legacySource.namespace===r.namespace&&typeof r.namespace==='string'&&r.legacySource.scopes?.some(s=>s.schoolId===r.schoolId&&s.groupId===r.groupId&&id(s.serviceSessionId));
}
function scopeValid(s){
  if(!s||!scopes.includes(s.type))return false;
  const fields={platform:[],organization:['organizationId'],program:['organizationId','programId'],event:['organizationId','eventId'],location:['organizationId','locationId'],group:['organizationId','namespace','schoolId','groupId'],resource:['organizationId','resourceType','id']}[s.type];
  return Object.keys(s).every(k=>k==='type'||fields.includes(k)||s.type==='event'&&k==='programId')&&fields.every(k=>id(s[k]))&&(s.programId===undefined||id(s.programId))&&(s.type!=='resource'||['event','program','location','group'].includes(s.resourceType));
}
function covers(s,r,permission){
  if(!scopeValid(s))return false;
  if(s.type==='platform')return permission.startsWith('system:');
  if(s.organizationId!==r.organizationId)return false;
  if(s.type==='organization')return true;
  if(s.type==='program')return (r.type==='program'?r.id:r.programId)===s.programId;
  if(s.type==='event')return r.type==='event'&&r.id===s.eventId&&(s.programId===undefined||s.programId===r.programId);
  if(s.type==='resource')return r.type===s.resourceType&&r.id===s.id||s.resourceType==='location'&&r.type==='location'&&r.location.ancestorIds.includes(s.id)||s.resourceType==='program'&&r.type==='event'&&r.programId===s.id&&permission.startsWith('events:');
  if(s.type==='location')return r.type==='location'&&(r.id===s.locationId||r.location.ancestorIds.includes(s.locationId));
  return r.type==='group'&&s.namespace===r.namespace&&s.schoolId===r.schoolId&&s.groupId===r.groupId;
}
function roleFor(input,g){return g&&(Object.hasOwn(systemRoles,g.roleId??'')?systemRoles[g.roleId]:input.roles?.find(r=>r?.id===g.roleId));}
function grantValid(input,g){
  const r=roleFor(input,g);
  return live(g,input.actor,input.now)&&scopeValid(g.scope)&&r?.status==='active'&&validateRole(r).allowed&&r.allowedScopes.includes(g.scope.type)&&(g.roleId!=='platform-superadmin'||g.scope.type==='platform'&&g.validUntil===undefined);
}
const isSuper=input=>(input.grants??[]).some(g=>grantValid(input,g)&&g.roleId==='platform-superadmin');
function grantSources(input,permission){return (input.grants??[]).filter(g=>grantValid(input,g)&&roleFor(input,g).permissions.includes(permission)&&covers(g.scope,input.resource,permission));}
// Only direct, currently evaluated grants can back a new delegation.
export function assignmentGrantSources(input){return grantSources(input,'assignments:manage').filter(g=>evaluate({...input,assignments:[],grants:[g],permission:'assignments:manage'}).allowed);}
export function hasOrganizationSource(input){return (input.grants??[]).some(g=>g.scope?.organizationId===input.resource.organizationId&&grantValid(input,g)&&covers(g.scope,input.resource,'organization:read'));}
function assignmentPermissions(a){
  const type=Object.hasOwn(assignmentTypes,a?.type??'')?assignmentTypes[a.type]:undefined;
  if(!type)return [];
  if(a.package!==undefined)return a.package==='legacy-read'&&a.authority==='legacy'?type.packages?.['legacy-read']??[]:[];
  if(a.type==='inventory-custodian')return custodianEnabled()?[...custodianPermissions]:[];
  return type.permissions.filter(p=>permissionCatalog[p]?.status==='active');
}
function deadline(a,r){
  const type=Object.hasOwn(assignmentTypes,a?.type??'')?assignmentTypes[a.type]:undefined;
  if(!type||r.type!==type.resourceType)return NaN;
  if(type.eventGraceDays)return time(r.event?.startAt)?r.event.startAt+type.eventGraceDays*DAY:NaN;
  if(type.deadline==='legacy-effective')return r.legacyEffectiveUntil;
  return time(a.validFrom)?a.validFrom+type.reviewDays*DAY:NaN;
}
function assignmentResource(a,r){
  if(!a?.resource||a.resource.organizationId!==r.organizationId)return null;
  if(a.resource.type===r.type&&a.resource.id===r.id)return r;
  // A descendant inherits the custodian assignment; resourceValid already required every ancestor id on r.
  if(a.type==='inventory-custodian'&&a.resource.type==='location'&&r.type==='location'&&r.location.ancestorIds.includes(a.resource.id))return r;
  if(a.type==='program-pic'&&a.resource.type==='program'&&r.type==='event'&&a.resource.id===r.programId)return {type:'program',id:r.programId,organizationId:r.organizationId,organization:r.organization,program:r.program};
  return null;
}
function delegationValid(input,a){
  if(a.authority==='superadmin'||a.authority==='legacy'&&a.package==='legacy-read')return true;
  if(a.authority!=='delegated'||!id(a.grantorUid)||!list(a.grantorSourceIds)||!a.grantorSourceIds.length)return false;
  const giver=input.grantors?.find(g=>g.actor?.uid===a.grantorUid);
  if(!giver||!accountActive(giver.actor))return false;
  const context={...giver,actor:{...giver.actor,sessionRevision:giver.actor.accountRevision},resource:input.resource,now:input.now,assignments:[],grantors:[]};
  if(!evaluate(contextFor(context,'assignments:manage')).allowed)return false;
  const sources=grantSources(context,'assignments:manage').filter(g=>a.grantorSourceIds.includes(g.id));
  return sources.length===a.grantorSourceIds.length&&sources.every(g=>g.validUntil===undefined||a.validUntil<=g.validUntil)&&assignmentPermissions(a).every(p=>evaluate(contextFor(context,p)).allowed);
}
const contextFor=(input,permission)=>({...input,permission});
// Diagnostics use the enforcement predicates; they never decide access.
export function explainSources(input){
  const decision=evaluate(input),{actor,resource,permission,now}=input;
  if(!actor||!resource)return {decision,details:[]};
  const sources=[...(input.grants??[]),...(input.assignments??[])];
  const details=[];
  for(const source of sources){
    const assignment=(input.assignments??[]).includes(source);
    if(!covers(source.scope,resource,permission)||!(assignment?assignmentPermissions(source):roleFor(input,source)?.permissions??[]).includes(permission))continue;
    if(source.accountRevision!==actor.accountRevision||source.identityRevision!==actor.identityRevision)details.push({kind:'revision',text:'Sumber izin perlu diberikan ulang setelah perubahan akun atau identitas.'});
    else if(source.validUntil!==undefined&&now>=source.validUntil)details.push({kind:'expired',text:'Masa berlaku sumber izin sudah berakhir.'});
    else if(assignment&&live(source,actor,now)&&!delegationValid(input,source))details.push({kind:'delegation',text:'Hak pemberi penugasan tidak lagi mencukupi; perlu ditugaskan ulang.'});
  }
  return {decision,details};
}
export function evaluate(input={}){
  const {actor,permission,resource,now}=input;
  if(!principal(actor)||!time(now))return result(false,'Prinsipal atau waktu evaluasi tidak valid.');
  if(!Object.hasOwn(permissionCatalog,permission??'')||!resourceValid(resource))return result(false,'Izin atau rantai sumber daya tidak valid.');
  if(permissionCatalog[permission].status!=='active')return result(false,'Izin belum tersedia.');
  if(isSuper(input))return result(true,'Superadmin platform aktif.');
  if(['partner-contact:read','volunteer-contact:read','invitations:send'].includes(permission)&&!['staff','supervisor','leader'].includes(actor.category))return result(false,'Kategori akun tidak boleh membaca kontak.');
  if(permission==='divisions:manage'&&(!['staff','supervisor','leader'].includes(actor.category)||!Array.isArray(actor.tags)||!actor.tags.includes('fulltimer')))return result(false,'Kategori staf ke atas dan tag fulltimer aktif diperlukan untuk mengelola divisi.');
  if(permission==='students:private:read'&&!['staff','supervisor','leader'].includes(actor.category))return result(false,'Kategori akun tidak boleh membaca data privat anak.');
  const restrictions=(input.restrictions??[]).filter(s=>restrictionLive(s,actor,now)&&s.permission===permission&&covers(s.scope,resource,permission));
  if(restrictions.length)return result(false,...restrictions.map(s=>'Dibatasi: '+s.id));
  const reasons=grantSources(input,permission).map(g=>'Pemberian: '+g.id);
  for(const a of input.assignments??[]){
    const assigned=assignmentResource(a,resource);
    if(!assigned||!live(a,actor,now)||!assignmentPermissions(a).includes(permission)||!time(a.validUntil)||!time(deadline(a,assigned))||a.validUntil>deadline(a,assigned)||!scopeValid(a.scope)||a.scope.type!=='resource'||a.scope.resourceType!==a.resource.type||a.scope.id!==a.resource.id||!covers(a.scope,resource,permission)||!delegationValid({...input,resource:assigned},a)||assigned!==resource&&!delegationValid(input,a))continue;
    reasons.push('Penugasan: '+a.id);
  }
  return reasons.length?result(true,...reasons):result(false,'Tidak ada sumber izin aktif yang mencakup sumber daya.');
}

export function checkGrantChange(input){
  if(!evaluate(contextFor(input,'system:roles:manage')).allowed)return result(false,'Hanya pengelola peran platform dapat mengubah pemberian.');
  const {change,target}=input,r=change&&roleFor(input,change);
  if(!accountActive(target)||!r||!validateRole(r).allowed||!scopeValid(change.scope)||!r.allowedScopes.includes(change.scope.type)||!id(change.id)||!revision(change.revision)||!['active','revoked'].includes(change.status)||!bound({...change,status:'active'},target)||!time(change.validFrom)||change.validUntil!==undefined&&(!time(change.validUntil)||change.validUntil<=change.validFrom)||change.roleId==='platform-superadmin'&&change.validUntil!==undefined)return result(false,'Pemberian, cakupan, masa berlaku atau ikatan revisi tidak valid.');
  if(change.status==='active'&&change.validUntil!==undefined&&change.validUntil<=input.now)return result(false,'Pemberian sudah kedaluwarsa.');
  return result(true,'Pemberian valid; verifikasi operasi dan penjaga Superadmin tetap wajib.');
}
export function checkAssignment(input){
  const {assignment:a,target,resource,now}=input;
  if(!principal(input.actor)||!accountActive(target)||!time(now)||!resourceValid(resource)||!a||!live(a,target,now)||!time(a.validUntil)||!time(deadline(a,resource))||a.validUntil>deadline(a,resource)||a.resource?.type!==resource.type||a.resource.id!==resource.id||a.resource.organizationId!==resource.organizationId||a.scope?.type!=='resource'||!covers(a.scope,resource,'events:read')||a.package!==undefined||!assignmentPermissions(a).length&&a.type!=='mentor')return result(false,'Penugasan, relasi atau masa berlaku tidak valid.');
  if(isSuper(input))return a.authority==='superadmin'&&a.grantorUid===input.actor.uid?result(true,'Penugasan oleh Superadmin.'):result(false,'Asal kewenangan penugasan tidak cocok.');
  if(!assignmentTypes[a.type].delegatable||!evaluate({...contextFor(input,'assignments:manage'),assignments:[]}).allowed||a.authority!=='delegated'||a.grantorUid!==input.actor.uid)return result(false,'Tidak boleh mendelegasikan penugasan ini.');
  const context={...input,actor:target,grantors:[{...input,assignments:[]}]};
  if(!delegationValid(context,a))return result(false,'Paket izin atau masa penugasan melebihi hak pemberi.');
  if(target.uid===input.actor.uid&&assignmentPermissions(a).some(p=>!evaluate({...contextFor(input,p),assignments:[]}).allowed))return result(false,'Tidak boleh memperluas hak sendiri.');
  return result(true,'Delegasi satu tingkat valid.');
}

// Caller serializes this snapshot with msaSecurity/superadmins; this function does not lock storage.
export function checkSuperadminGuard(activeSources,change){
  const {now,removeSourceIds=[],deactivateUids=[]}=change??{};
  if(!time(now)||!Array.isArray(activeSources)||!list(removeSourceIds)||!list(deactivateUids))return result(false,'Snapshot penjaga Superadmin tidak valid.');
  const remaining=new Set();
  for(const {actor,grant,model} of activeSources){
    if(!accountActive(actor)||!live(grant,actor,now)||removeSourceIds.includes(grant.id)||deactivateUids.includes(actor.uid))continue;
    if(model==='new'&&grant.roleId==='platform-superadmin'&&grant.scope?.type==='platform'&&scopeValid(grant.scope)&&grant.validUntil===undefined||model==='a1'&&grant.role==='superadmin'&&same(grant.scope,{organizationId:null}))remaining.add(actor.uid);
  }
  return remaining.size?result(true,'Superadmin aktif tersisa: '+remaining.size):result(false,'Superadmin aktif terakhir tidak boleh dinonaktifkan.');
}
export function checkRestore(currentAuth,document){
  if(!document||!['event','program','rundown','partner','volunteer','inventory','finance'].includes(document.type))return result(false,'Dokumen sistem atau penugasan tidak boleh dipulihkan.');
  const forbidden=new Set(['grants','assignments','restrictions','roles','msaRoleGrants','msaAssignments','msaRestrictions','msaRoles','defaultMentorAssignments','permissions','accountRevision','identityRevision']);
  const contains=value=>value&&typeof value==='object'&&Object.entries(value).some(([key,v])=>forbidden.has(key)||contains(v));
  if(contains(document.value))return result(false,'Pemulihan tidak boleh menyentuh sumber izin.');
  if(document.id!==currentAuth.resource?.id||document.type!==currentAuth.resource?.type||document.value?.organizationId!==currentAuth.resource?.organizationId)return result(false,'Relasi dokumen pemulihan tidak cocok.');
  if(document.type==='event'&&document.value.programId!==currentAuth.resource.programId)return result(false,'Program pemulihan harus divalidasi memakai relasi saat ini.');
  const required={event:'events:edit',program:'programs:write',rundown:'rundown:edit',partner:'partners:write',volunteer:'volunteers:write',inventory:'inventory:*',finance:'finance:*'}[document.type];
  if(document.type==='event'&&currentAuth.resource.event?.status==='published'&&!evaluate(contextFor(currentAuth,'events:publish')).allowed)return result(false,'Pemulihan pelayanan terbit memerlukan izin publikasi.');
  return evaluate(contextFor(currentAuth,required));
}

export function operationFingerprint(operation,value){
  if(typeof operation!=='string'||!operation||value===undefined)throw Error('Operasi dan isi permintaan wajib diisi.');
  const valid=v=>v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||Array.isArray(v)&&Object.keys(v).length===v.length&&Array.from(v).every(valid)||v&&Object.getPrototypeOf(v)===Object.prototype&&Object.entries(v).every(([k,x])=>!/pass(word)?|secret|token/i.test(k)&&valid(x));
  if(!valid(value))throw Error('Isi permintaan harus berupa JSON yang valid.');
  return createHash('sha256').update(JSON.stringify([operation,stable(value)])).digest('hex');
}
export function checkStepUp(token,{sessionId,uid,operation,value,now,consumed}){
  if(!token||consumed!==false||!id(token.id)||typeof sessionId!=='string'||!sessionId||!id(uid)||token.sessionId!==sessionId||token.uid!==uid||token.operation!==operation||!time(now)||!time(token.issuedAt)||!time(token.expiresAt)||token.issuedAt>now||now>=token.expiresAt||token.expiresAt-token.issuedAt>120000||token.expiresAt<=token.issuedAt)return result(false,'Token verifikasi tidak berlaku atau sudah dipakai.');
  let fingerprint;try{fingerprint=operationFingerprint(operation,value);}catch{return result(false,'Isi operasi tidak valid.');}
  return token.fingerprint===fingerprint?result(true,'Verifikasi cocok; konsumsi token atomik wajib dilakukan pemanggil.'):result(false,'Isi operasi berbeda dari verifikasi.');
}

// Switches are explicit per collection. No legacy administrative role implies Stage 8/9 permission.
export function mapLegacy({actor,now,memberships=[],organizations=[],eventGrants=[],accounts=[],legacyOrganizations=[],picEvents=[],switches={}}){
  const output={grants:[],assignments:[],roles:[],eligibilities:[],legacyRoles:[]};
  if(!principal(actor)||!time(now))return output;
  const virtual=(row,prefix)=>({...row,id:prefix+'-'+(row.id??coreMembershipId(row.organizationId,row.uid)),validFrom:row.validFrom??0});
  const memberValid=m=>{
    const org=organizations.find(o=>o.id===m.organizationId),permissions=coreRoles[m.role];
    return bound(m,actor)&&m.id===coreMembershipId(m.organizationId,m.uid)&&org?.status==='active'&&revision(org.revision)&&id(org.ownerUid)&&permissions&&same(m.permissions,permissions)&&(m.role!=='owner'||org.ownerUid===actor.uid);
  };
  const add=(g,permissions,scope,prefix)=>{
    const r={id:prefix+'-role-'+output.roles.length,label:'Sumber lama',kind:'custom',status:'active',permissions,allowedScopes:[scope.type]};
    output.roles.push(r);output.grants.push({...virtual(g,prefix),roleId:r.id,scope});
  };
  if(switches.memberships===true)for(const m of memberships)if(memberValid(m))add(m,m.permissions,{type:'organization',organizationId:m.organizationId},'stage8');
  if(switches.eventGrants===true)for(const g of eventGrants){
    const m=memberships.find(m=>m.organizationId===g.organizationId&&memberValid(m));
    const allowed=[...eventPermissions,...(switches.calendar===true?calendarPermissions:[])];
    if(!m||!bound(g,actor)||g.id!==undefined&&g.id!==coreMembershipId(g.organizationId,g.uid)||g.membershipRevision!==m.revision||!list(g.permissions)||!g.permissions.length||g.permissions.some(p=>!allowed.includes(p)))continue;
    add(g,g.permissions.filter(p=>p!=='events:pic'),{type:'organization',organizationId:g.organizationId},'stage9');
    if(g.permissions.includes('events:pic'))output.eligibilities.push({...virtual(g,'pic'),kind:'pic-eligible',organizationId:g.organizationId,membershipId:m.id});
  }
  if(switches.accounts===true)for(const account of accounts){
    if(account.uid!==actor.uid||account.state!=='active'||account.provisioning!=='ready'||account.identity?.state!=='verified'||account.recoveryLock||account.revision!==actor.accountRevision||(account.identity.revision??account.revision)!==actor.identityRevision)continue;
    for(const g of account.roles??[]){
      if(g.status!=='active'||!id(g.id)||!['superadmin','admin','pic','volunteer'].includes(g.role))continue;
      const scope=g.role==='superadmin'?{type:'platform'}:{type:g.scope?.eventId?'event':g.scope?.programId?'program':'organization',...g.scope};
      if(!scopeValid(scope)||g.role==='superadmin'&&!same(g.scope,{organizationId:null}))continue;
      if(g.role!=='superadmin'){
        const org=legacyOrganizations.find(o=>o.id===scope.organizationId&&o.state==='active');
        if(!org||scope.programId&&!org.programIds?.includes(scope.programId)||scope.eventId&&!org.events?.some(e=>e.id===scope.eventId&&(!scope.programId||e.programId===scope.programId)))continue;
      }
      const source={...virtual(g,'a1'),uid:actor.uid,accountRevision:account.revision,identityRevision:actor.identityRevision,revision:account.revision,scope,legacyRole:g.role,organizations:legacyOrganizations};
      output.legacyRoles.push(source);
      if(g.role==='superadmin')add(source,['system:accounts:manage'],scope,'a1-manager');
    }
  }
  if(switches.picEvents===true)for(const event of picEvents){
    const eligible=output.eligibilities.find(e=>e.membershipId===event.picMembershipId&&e.organizationId===event.organizationId&&live(e,actor,now));
    // Existing Stage 9 requires a separate read grant even for the recorded PIC.
    const canRead=output.grants.some(g=>g.scope.organizationId===event.organizationId&&live(g,actor,now)&&output.roles.find(r=>r.id===g.roleId)?.permissions.includes('events:read'));
    if(!eligible||!canRead||!id(event.id))continue;
    output.assignments.push({...eligible,id:'legacy-pic-'+event.id,type:'event-pic',package:'legacy-read',authority:'legacy',resource:{type:'event',id:event.id,organizationId:event.organizationId},scope:{type:'resource',resourceType:'event',id:event.id,organizationId:event.organizationId},validUntil:event.startAt+7*DAY});
  }
  return output;
}

// A1 checks roles, not event permissions. Keep that contract separate until M2 defines its consumers.
export function evaluateLegacyAccess(input,role){
  if(!principal(input.actor)||!time(input.now)||!['admin','pic','volunteer'].includes(role)||!resourceValid(input.resource))return result(false,'Akses A1 tidak valid.');
  const sources=(input.legacyRoles??[]).filter(g=>{
    if(!live(g,input.actor,input.now))return false;
    const r=input.resource,org=g.organizations?.find(o=>o.id===r.organizationId&&o.state==='active');
    if(!org||r.type==='program'&&!org.programIds?.includes(r.id)||r.type==='event'&&!org.events?.some(e=>e.id===r.id&&e.programId===r.programId))return false;
    return g.legacyRole==='superadmin'||g.legacyRole===role&&covers(g.scope,r,'legacy:read');
  });
  return sources.length?result(true,...sources.map(s=>'Peran A1: '+s.id)):result(false,'Cakupan akses A1 ditolak.');
}

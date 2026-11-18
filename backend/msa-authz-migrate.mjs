import {createHash,randomUUID} from 'node:crypto';
import {evaluate,mapLegacy,permissionCatalog,validateRole} from './msa-authz.mjs';
import {loadAuthority} from './msa-authz-store.mjs';

// Trusted migration (ADR-001 §7 M3). Operator/test tool only: no HTTP route, emulator with a test-* namespace.
// Reads active, revision-bound legacy sources through mapLegacy and writes the new model with source:'migration'.
const LIMIT=200;
const idLike=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])):value;
const digest=value=>createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));

// Deterministic IDs: re-running the migration addresses the same documents.
export const migrationId=(uid,kind,target)=>'mig-'+digest([uid,kind,target]).slice(0,32);
export const migrationRoleId=permissions=>'legacy-'+digest([...permissions].sort()).slice(0,16);

async function rows(tx,query){
  const result=await tx.get(query.limit(LIMIT+1));
  if(result.size>LIMIT)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');
  return result.docs.map(d=>d.data());
}
const present=docs=>docs.map(d=>d.data()).filter(Boolean);

async function legacyFor(tx,{root,subject,uid,at,calendar}){
  const col=name=>root.collection(name),s=await subject(tx,uid);
  const memberships=await rows(tx,col('msaCoreMemberships').where('uid','==',uid)),eventGrants=await rows(tx,col('msaEventGrants').where('uid','==',uid));
  const orgIds=[...new Set([...memberships,...eventGrants].map(r=>r.organizationId).filter(idLike))];
  const account=(await tx.get(col('msaAccounts').doc(uid))).data();
  const organizations=orgIds.length?present(await tx.getAll(...orgIds.map(o=>col('msaCoreOrganizations').doc(o)))):[];
  const events=[];
  for(const organization of organizations)events.push(...await rows(tx,col('msaServiceEvents').where('organizationId','==',organization.id)));
  const programIds=[...new Set(events.map(e=>e.programId).filter(idLike))];
  const programs=programIds.length?present(await tx.getAll(...programIds.map(p=>col('msaCorePrograms').doc(p)))):[];
  const actor={...s,status:'active',identityVerified:true,providerActive:true,sessionRevision:s.accountRevision,category:account?.category};
  const mapped=mapLegacy({actor,now:at,organizations,memberships,eventGrants,picEvents:events,switches:{memberships:true,eventGrants:true,picEvents:true,calendar}});
  return {s,account,actor,organizations,events,programs,mapped};
}

// Existing documents are read before any write (transaction rule). Revoked documents are never revived.
async function apply(tx,{root,operator,reason},uid,items,at){
  const col=name=>root.collection(name),out={written:{role:0,grant:0,assignment:0,superadmin:0},refreshed:0,unchanged:0,skipped:[]};
  const snaps=items.length?await tx.getAll(...items.map(i=>col(i.collection).doc(i.id))):[];
  const writes=[];
  items.forEach((item,index)=>{
    const old=snaps[index].data();
    if(!old){writes.push({...item,before:null,doc:item.doc,create:true});return;}
    if(item.kind==='role'){
      if(!same(old.permissions,item.doc.permissions))fail(409,'ID peran migrasi bentrok dengan peran yang berbeda.');
      out.unchanged++;return;
    }
    if(old.uid!==uid)fail(409,'ID dokumen migrasi bentrok dengan pengguna lain.');
    if(old.status!=='active'){out.skipped.push({uid,kind:item.kind,id:item.id,reason:'Sumber sudah dicabut; reaktivasi tidak menghidupkannya kembali.'});return;}
    if(old.accountRevision===item.doc.accountRevision&&old.identityRevision===item.doc.identityRevision&&old.validUntil===item.doc.validUntil){out.unchanged++;return;}
    const doc={...old,accountRevision:item.doc.accountRevision,identityRevision:item.doc.identityRevision,revision:old.revision+1};
    if(item.doc.validUntil!==undefined)doc.validUntil=item.doc.validUntil;
    writes.push({...item,before:old,doc,create:false});
  });
  for(const w of writes){
    const ref=col(w.collection).doc(w.id);
    if(w.create)tx.create(ref,w.doc);else tx.set(ref,w.doc);
    tx.create(col('msaAuthzAudit').doc(randomUUID()),{actorUid:operator,operation:'migrate-'+w.kind+(w.create?'':'-refresh'),target:{collection:w.collection,id:w.id,uid},before:w.before,after:w.doc,reason,at});
    if(w.create)out.written[w.kind]++;else out.refreshed++;
  }
  return out;
}

function sources(uid,legacy,at,{operator,reason}){
  const {s,mapped}=legacy,items=[],skipped=[];
  const base={status:'active',accountRevision:s.accountRevision,identityRevision:s.identityRevision,revision:1,reason,source:'migration'};
  const seen=new Set();
  const put=item=>{if(seen.has(item.collection+'/'+item.id))return;seen.add(item.collection+'/'+item.id);items.push(item);};
  for(const g of mapped.grants){
    const role=mapped.roles.find(r=>r.id===g.roleId);
    if(!role?.permissions.length)continue;
    const roleId=migrationRoleId(role.permissions);
    const roleDoc={id:roleId,label:'Sumber lama (migrasi)',kind:'custom',status:'active',permissions:role.permissions.slice(),allowedScopes:['organization'],revision:1,createdBy:operator,updatedAt:at,source:'migration'};
    if(!validateRole(roleDoc).allowed){skipped.push({uid,kind:'grant',id:g.id,reason:'Izin sumber lama tidak valid di model baru.'});continue;}
    put({kind:'role',collection:'msaRoles',id:roleId,doc:roleDoc});
    put({kind:'grant',collection:'msaRoleGrants',id:migrationId(uid,roleId,g.scope),doc:{...base,uid,roleId,scope:g.scope,validFrom:g.validFrom,grantedBy:operator,legacySourceId:g.id}});
  }
  for(const a of mapped.assignments)put({kind:'assignment',collection:'msaAssignments',id:migrationId(uid,a.type,a.resource),doc:{...base,uid,type:a.type,package:a.package,authority:a.authority,resource:a.resource,scope:a.scope,validFrom:a.validFrom,validUntil:a.validUntil,assignedBy:operator,legacySourceId:a.id}});
  return {items,skipped};
}

const merge=(total,part)=>{
  for(const k of Object.keys(total.written))total.written[k]+=part.written[k]??0;
  total.refreshed+=part.refreshed;total.unchanged+=part.unchanged;total.skipped.push(...part.skipped);
};

async function migrateUid(ctx,uid){
  return ctx.db.runTransaction(async tx=>{
    const at=ctx.now();let legacy;
    try{legacy=await legacyFor(tx,{...ctx,uid,at});}catch(e){if(e.status===403)return {written:{role:0,grant:0,assignment:0,superadmin:0},refreshed:0,unchanged:0,skipped:[{uid,kind:'account',reason:'Akun tidak aktif atau belum terverifikasi.'}]};throw e;}
    const {items,skipped}=sources(uid,legacy,at,ctx),out=await apply(tx,ctx,uid,items,at);
    out.skipped.push(...skipped);return out;
  });
}

// D2: only explicit UIDs that are active A1 Superadmins become platform-superadmin; no validUntil (ADR §12.5).
async function superadminUid(ctx,uid){
  return ctx.db.runTransaction(async tx=>{
    const at=ctx.now(),col=name=>ctx.root.collection(name),empty={written:{role:0,grant:0,assignment:0,superadmin:0},refreshed:0,unchanged:0};
    let s;
    try{s=await ctx.subject(tx,uid);}catch(e){if(e.status===403)return {...empty,skipped:[{uid,kind:'superadmin',reason:'Akun tidak aktif atau belum terverifikasi.'}]};throw e;}
    const account=(await tx.get(col('msaAccounts').doc(uid))).data();
    const actor={...s,status:'active',identityVerified:true,providerActive:true,sessionRevision:s.accountRevision};
    if(!account||!mapLegacy({actor,now:at,accounts:[account],switches:{accounts:true}}).legacyRoles.some(r=>r.legacyRole==='superadmin'))return {...empty,skipped:[{uid,kind:'superadmin',reason:'Bukan Superadmin A1 yang aktif.'}]};
    const scope={type:'platform'};
    const out=await apply(tx,ctx,uid,[{kind:'superadmin',collection:'msaRoleGrants',id:migrationId(uid,'platform-superadmin',scope),doc:{status:'active',accountRevision:s.accountRevision,identityRevision:s.identityRevision,revision:1,reason:ctx.reason,source:'migration',uid,roleId:'platform-superadmin',scope,validFrom:0,grantedBy:ctx.operator}}],at);
    return out;
  });
}

// Same fixture, two paths: legacy adapters vs. the migrated collections. Platform-superadmin grants are excluded (D2: no legacy equivalent).
async function reconcile(ctx,uid){
  return ctx.db.runTransaction(async tx=>{
    const at=ctx.now();let legacy;
    try{legacy=await legacyFor(tx,{...ctx,uid,at});}catch(e){if(e.status===403)return [];throw e;}
    const added=await loadAuthority(tx,{root:ctx.root,uid,subject:ctx.subject,providerCheck:async()=>true});
    const old={actor:legacy.actor,now:at,roles:legacy.mapped.roles,grants:legacy.mapped.grants,assignments:legacy.mapped.assignments};
    const next={actor:legacy.actor,now:at,roles:added.roles,grants:added.grants.filter(g=>g.roleId!=='platform-superadmin'),assignments:added.assignments,restrictions:added.restrictions,grantors:added.grantors};
    const targets=[];
    for(const organization of legacy.organizations){
      targets.push([{type:'organization',id:organization.id,organizationId:organization.id,organization},Object.entries(permissionCatalog).filter(([,v])=>v.status==='active').map(([k])=>k)]);
      for(const event of legacy.events.filter(e=>e.organizationId===organization.id))targets.push([{type:'event',id:event.id,organizationId:organization.id,organization,event,programId:event.programId,program:legacy.programs.find(p=>p.id===event.programId)},['events:read','events:edit','events:publish']]);
    }
    const differences=[];
    for(const [resource,permissions] of targets)for(const permission of permissions){
      const before=evaluate({...old,resource,permission}).allowed,after=evaluate({...next,resource,permission}).allowed;
      if(before!==after)differences.push({uid,resource:{type:resource.type,id:resource.id},permission,legacy:before,migrated:after});
    }
    return differences;
  });
}

const count=(db,root)=>db.runTransaction(async tx=>{
  const out={};
  for(const name of ['msaRoles','msaRoleGrants','msaAssignments'])out[name]=(await rows(tx,root.collection(name).where('source','==','migration'))).length;
  return out;
});

export async function migrateAuthz({db,root,subject,now=Date.now,reason,operator='migration-script',superadmins=[],calendar=false}){
  if(!String(root?.id).startsWith('test-')||!process.env.FIRESTORE_EMULATOR_HOST)fail(503,'Migrasi hanya berjalan pada emulator dengan namespace test-*.');
  if(typeof reason!=='string'||!reason.trim())fail(400,'Alasan migrasi wajib diisi.');
  if(!Array.isArray(superadmins)||superadmins.some(u=>!idLike(u))||new Set(superadmins).size!==superadmins.length)fail(400,'Daftar Superadmin tidak valid.');
  const ctx={db,root,subject,now,reason:reason.trim(),operator,calendar};
  const before=await count(db,root);
  const uids=await db.runTransaction(async tx=>{
    const found=new Set();
    for(const name of ['msaCoreMemberships','msaEventGrants'])for(const row of await rows(tx,root.collection(name)))if(idLike(row.uid))found.add(row.uid);
    return [...found].sort();
  });
  const total={written:{role:0,grant:0,assignment:0,superadmin:0},refreshed:0,unchanged:0,skipped:[]};
  for(const uid of uids)merge(total,await migrateUid(ctx,uid));
  for(const uid of superadmins)merge(total,await superadminUid(ctx,uid));
  const after=await count(db,root),differences=[];
  for(const uid of uids)differences.push(...await reconcile(ctx,uid));
  return {...total,reconciliation:{before,after,differences}};
}

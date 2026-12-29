import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {fail,hash} from './msa-accounts.mjs';
import {authProvider} from './msa-core.mjs';
import {checkGrantChange,evaluate,permissionCatalog,systemRoles,validateRole} from './msa-authz.mjs';
import {assertRemainingPlatformSuperadmin,loadAuthority,m3Enabled} from './msa-authz-store.mjs';
import {names,category} from './msa-access.mjs';

// R10 + 5B-1 role editor & per-account grants/restrictions (absolute Superadmin only, K5 re-auth on every write).
const LIMIT=200,MAX_VALIDITY=5*365*86400000;
const roleIdPattern=/^[a-z][a-z0-9-]{2,47}$/,idLike=/^[A-Za-z0-9_-]{1,128}$/,reqIdPattern=/^[A-Za-z0-9_-]{8,128}$/;
const strId=v=>typeof v==='string'&&idLike.test(v);
const strRoleId=v=>typeof v==='string'&&roleIdPattern.test(v);
const strReqId=v=>typeof v==='string'&&reqIdPattern.test(v);
// Virtual IDs never exist in Firestore; stored 'legacy-*' migration grants ARE real docs loaded by msa-authz-store.
const virtualId=/^(stage8|stage9|a1-manager)-/;
// Role IDs the editor never writes: virtual sources, migration role defs (legacy-*), inspector bridge, and route 'accounts'.
const reserved=/^(stage8|stage9|a1-manager|legacy)-|^(access-inspector|accounts)$/;
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const fold=v=>v.trim().toLocaleLowerCase('id-ID');
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const stable=v=>Array.isArray(v)?v.map(stable):plain(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const sameScope=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const CATEGORIES=['volunteer','staff','supervisor','leader'];
export const selectable=code=>permissionCatalog[code]?.status==='active'&&!code.startsWith('system:')&&permissionCatalog[code].allowedScopes.includes('organization');
const editable=r=>r.kind==='custom'&&r.source!=='migration'&&r.base!==true&&!reserved.test(r.id)&&!Object.hasOwn(systemRoles,r.id);
const ROLE_TEMPLATES=Object.freeze([
  {id:'pemeriksa-nota',label:'Pemeriksa nota',description:'Memeriksa, meminta kelengkapan, dan mencocokkan nota pembelian.',permissions:['finance:receipts:read','finance:receipts:review']},
  {id:'pengaju-nota',label:'Pengaju nota',description:'Mengajukan dan melihat nota pembelian organisasi.',permissions:['finance:receipts:read','finance:receipts:submit']},
  {id:'petugas-gudang',label:'Petugas gudang',description:'Mencatat stok, stock opname, dan menyerahkan atau memeriksa pengembalian pinjaman.',permissions:['inventory:locations:read','inventory:items:read','inventory:stock:read','inventory:stock:record','inventory:counts:read','inventory:counts:record','inventory:loans:read','inventory:loans:release']},
  {id:'koordinator-relawan',label:'Koordinator Volunteer',description:'Mengelola data Volunteer dan mengundang ke pelayanan.',permissions:['events:read','volunteers:read','volunteers:write','volunteer-contact:read','invitations:send']},
  {id:'operator-pelayanan',label:'Operator pelayanan',description:'Menyiapkan pelayanan, susunan acara, mitra, dan katalog cerita.',permissions:['events:read','events:calendar:read','events:create','events:edit','rundown:read','rundown:edit','partners:read','stories:read']}
].map(t=>Object.freeze({...t,permissions:Object.freeze(t.permissions.filter(selectable))})));
const hints={
  'organization:read':'Melihat profil organisasi','programs:read':'Melihat daftar program','programs:write':'Membuat dan mengubah program',
  'memberships:read':'Melihat anggota organisasi','memberships:manage':'Menambah dan mencabut anggota organisasi',
  'events:read':'Melihat pelayanan, termasuk draf','events:calendar:read':'Melihat kalender pelayanan yang sudah terbit','events:create':'Membuat pelayanan baru',
  'events:edit':'Mengubah isi pelayanan','events:publish':'Menerbitkan pelayanan ke kalender','events:cancel':'Membatalkan pelayanan',
  'assignments:manage':'Menugaskan orang dalam cakupan sendiri','attendance:summary:read':'Melihat rangkuman kehadiran',
  'students:private:read':'Sensitif · tanggal lahir, wali dan alamat anak; hanya untuk akun staf ke atas','legacy:read':'Melihat data dari sistem lama',
  'partners:read':'Melihat direktori mitra','partners:write':'Menambah dan mengubah mitra','partner-contact:read':'Melihat kontak mitra; hanya untuk akun staf ke atas',
  'volunteers:read':'Melihat direktori Volunteer','volunteer-contact:read':'Melihat kontak Volunteer; hanya untuk akun staf ke atas','volunteers:write':'Menambah dan mengubah Volunteer',
  'invitations:send':'Mengirim undangan pelayanan; hanya untuk akun staf ke atas','stories:read':'Melihat katalog cerita','stories:write':'Menambah dan mengubah cerita',
  'history:import':'Mengimpor riwayat pelayanan dari berkas','rundown:read':'Melihat susunan acara','rundown:edit':'Mengubah susunan acara','rundown:publish':'Menerbitkan susunan acara',
  'divisions:manage':'Mengelola divisi; perlu akun staf ke atas dengan tag fulltimer','tags:assign':'Memasang tag pada akun',
  'inventory:locations:read':'Melihat lokasi penyimpanan','inventory:locations:manage':'Membuat dan mengubah lokasi',
  'inventory:items:read':'Melihat katalog barang','inventory:items:manage':'Membuat dan mengubah katalog barang',
  'inventory:stock:read':'Saldo dan riwayat barang','inventory:stock:record':'Mencatat barang masuk dan keluar',
  'inventory:transfers:read':'Melihat transfer antarlokasi','inventory:transfers:manage':'Membuat dan menyelesaikan transfer',
  'inventory:counts:read':'Melihat hasil stock opname','inventory:counts:record':'Membuat hitungan stock opname','inventory:counts:approve':'Sensitif · tidak bisa untuk hitungan sendiri',
  'inventory:loans:read':'Melihat peminjaman barang','inventory:loans:request':'Mengajukan peminjaman barang','inventory:loans:approve':'Sensitif · menyetujui peminjaman',
  'inventory:loans:release':'Menyerahkan barang pinjaman dan memeriksa pengembalian',
  'finance:receipts:read':'Melihat nota pembelian','finance:receipts:submit':'Mengajukan nota pembelian','finance:receipts:review':'Memeriksa dan mencocokkan nota',
  'finance:receipts:approve':'Sensitif · menyetujui nota pembelian','finance:cash:read':'Melihat kas kecil','finance:cash:manage':'Mencatat transaksi kas kecil',
  'finance:cash:approve':'Sensitif · menyetujui selisih kas kecil',
  'office:sites:manage':'Mengelola titik absensi kantor','office:attendance:record':'Mencatat absensi kantor sendiri','office:attendance:review':'Meninjau absensi kantor staf',
  'office:exceptions:manage':'Mengelola pengecualian absensi kantor',
  'reports:organization:read':'Membaca laporan bulanan organisasi; hanya jumlah, tanpa nama atau baris data'
};
const catalog=()=>Object.keys(permissionCatalog).map(code=>({code,name:names[code]??code,hint:selectable(code)?hints[code]??'':'Tidak tersedia untuk peran khusus',category:category(code),selectable:selectable(code)}));

// The same absolute check gates the endpoints and the profile link: a valid new-model platform-superadmin grant (D2).
export async function canManageRoles(tx,{root,actor,subject,providerCheck,now}){
  if(!await actor.check()||!await providerCheck(actor.uid))return false;
  let s;try{s=await subject(tx,actor.uid);}catch(e){if(e.status===403)return false;throw e;}
  if(s.accountRevision!==actor.revision)return false;
  const {grants,roles,restrictions}=await loadAuthority(tx,{root,uid:s.uid,subject,providerCheck,nested:true});
  const input={actor:{...s,status:'active',identityVerified:true,providerActive:true,sessionRevision:actor.revision},now,resource:{type:'platform',id:'platform'},grants,roles,restrictions,assignments:[],permission:'system:roles:manage'};
  const decision=evaluate(input);
  return decision.allowed&&decision.reasons.includes('Superadmin platform aktif.');
}

export function createMsaRoles({db,root,auth,core,verifyPassword,consumeAttempt,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),provider=authProvider(auth);
  const enabled=()=>{assertLocal();if(process.env.ABC_MSA_ROLES!=='1'||!m3Enabled(root))fail(503,'Editor peran uji tidak aktif.');core.enabled();};
  const isManager=(tx,actor,at)=>canManageRoles(tx,{root,actor,subject:core.authority.subject,providerCheck:provider,now:at});
  // cause marks a save denial for the audit row; reads never audit.
  const deny=(cause,message)=>{throw Object.assign(Error(message),{status:403,adminAccountError:true,cause});};
  const manager=async(tx,actor,at)=>{if(!await isManager(tx,actor,at))deny('not-superadmin','Halaman ini khusus Superadmin.');};
  async function bounded(tx,query){const r=await tx.get(query.limit(LIMIT+1));if(r.size>LIMIT)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');return r.docs.map(d=>({...d.data(),id:d.id??d.data().id}));}
  async function members(tx,roleId){
    const r=await tx.get(col('msaRoleGrants').where('roleId','==',roleId).where('status','==','active').limit(LIMIT+1));
    const uids=new Set(r.docs.map(d=>({...d.data(),id:d.id??d.data().id})).filter(g=>!/^(stage8|stage9|a1-manager)-/.test(g.id??'')&&typeof g.uid==='string').map(g=>g.uid));
    return {memberCount:Math.min(uids.size,LIMIT),memberCountCapped:r.size>LIMIT};
  }
  const customRows=async tx=>(await bounded(tx,col('msaRoles'))).filter(r=>r.kind==='custom');
  const summary=(r,builtIn)=>({id:r.id,label:r.label,kind:builtIn?'system':'custom',builtIn,editable:!builtIn&&editable(r),migration:r.source==='migration',status:r.status,permissionCount:r.permissions?.length??0});
  // Separate write: a denial stays audited although the save transaction never commits (ADR 2.4). One row per actor,
  // cause and minute with a counter bounds the rows; an audit failure propagates, so a denial is never silent.
  // Every cause except rate-limited runs after the limiter (8/min per actor). shortcut: rate-limited rows are
  // deduplicated in process memory per actor and minute; move this to the shared limiter doc if the pilot runs several processes.
  const throttled=new Set();
  const denied=(actor,roleId,cause)=>{
    const key=actor.uid+':'+Math.floor(now()/60000);
    if(cause==='rate-limited'){if(throttled.has(key))return;if(throttled.size>1000)throttled.clear();throttled.add(key);}
    return audit(actor,roleId,cause);
  };
  const audit=(actor,roleId,cause)=>db.runTransaction(async tx=>{
    const at=now(),window=Math.floor(at/60000),ref=col('msaAuthorizationEvents').doc(['role-denied',actor.uid,cause,window].join('-')),row=(await tx.get(ref)).data();
    const prevTargets=Array.isArray(row?.targets)?row.targets:row?.targetRoleId?[row.targetRoleId]:[];
    const targets=prevTargets.includes(roleId)||prevTargets.length>=10?prevTargets:[...prevTargets,roleId];
    if(row)tx.set(ref,{...row,count:row.count+1,lastAt:at,targetRoleId:roleId,lastTargetId:roleId,targets});
    else tx.create(ref,{event:'role-change-denied',cause,actorUid:actor.uid,targetRoleId:roleId,lastTargetId:roleId,targets:[roleId],count:1,window,at,lastAt:at});
  });
  async function actorName(tx,uid){
    const [account,link]=(await tx.getAll(col('msaAccounts').doc(uid),col('msaLegacyUsernameLinks').doc(uid))).map(d=>d.data());
    return account?.fullName??account?.username??link?.username??'Superadmin';
  }
  async function accountSummary(tx,uid){
    const [account,link]=(await tx.getAll(col('msaAccounts').doc(uid),col('msaLegacyUsernameLinks').doc(uid))).map(d=>d.data());
    const row=account??link;
    if(!row)return null;
    return {uid,username:row.username??'',displayName:row.fullName??row.username??'Akun pelayanan',category:CATEGORIES.includes(row.category)?row.category:'volunteer',status:account?.state??link?.state??'active'};
  }
  function validateScopeInput(scope,allowPlatform=false){
    if(!plain(scope)||typeof scope.type!=='string')return null;
    const keys=Object.keys(scope);
    if(scope.type==='platform')return allowPlatform&&keys.length===1?{type:'platform'}:null;
    if(scope.type==='organization')return keys.length===2&&strId(scope.organizationId)?{type:'organization',organizationId:scope.organizationId}:null;
    if(scope.type==='program')return keys.length===3&&strId(scope.organizationId)&&strId(scope.programId)?{type:'program',organizationId:scope.organizationId,programId:scope.programId}:null;
    return null;
  }
  async function verifyScopeExists(tx,scope){
    if(scope.type==='platform')return 'Platform';
    const org=(await tx.get(col('msaCoreOrganizations').doc(scope.organizationId))).data();
    if(!org||org.status!=='active')fail(404,'Organisasi tidak ditemukan atau nonaktif.');
    if(scope.type==='organization')return org.name??scope.organizationId;
    const prog=(await tx.get(col('msaCorePrograms').doc(scope.programId))).data();
    if(!prog||prog.organizationId!==scope.organizationId||prog.status!=='active')fail(404,'Program tidak ditemukan atau nonaktif.');
    return (org.name??scope.organizationId)+' · '+(prog.name??scope.programId);
  }
  async function scopeLabel(tx,scope,orgMap,progMap){
    if(scope?.type==='platform')return 'Platform (seluruh sistem)';
    if(scope?.type==='organization')return 'Organisasi '+(orgMap.get(scope.organizationId)?.name??scope.organizationId);
    if(scope?.type==='program')return 'Program '+(progMap.get(scope.programId)?.name??scope.programId)+' · '+(orgMap.get(scope.organizationId)?.name??scope.organizationId);
    return scope?.type??'Tidak valid';
  }
  // Shared K5 re-authentication + denial audit wrapper used by all role, grant, and restriction writes.
  async function withReauth(actor,targetId,password,preCheck,runTx){
    try{await consumeAttempt('reauth:'+actor.uid);}catch(e){if(e.status===429)await denied(actor,targetId,'rate-limited');throw e;}
    if(!await db.runTransaction(tx=>isManager(tx,actor,now()))){await denied(actor,targetId,'not-superadmin');fail(403,'Halaman ini khusus Superadmin.');}
    if(preCheck)await preCheck();
    const start=Date.now();let email;
    try{
      const user=await auth.getUser(actor.uid);
      if(user.uid!==actor.uid||user.disabled||typeof user.email!=='string'||!user.email)throw Error();
      if((await verifyPassword(user.email,password)).uid!==actor.uid)throw Error();
      email=user.email;
    }catch{}
    finally{await delay(Math.max(0,150-(Date.now()-start)));}
    if(!email){await denied(actor,targetId,'reauth-failed');throw Object.assign(Error('Kata sandi tidak cocok. Perubahan tidak disimpan.'),{status:403,code:'reauth-failed'});}
    try{
      return await db.runTransaction(async tx=>{
        const at=now();await manager(tx,actor,at);
        const user=await auth.getUser(actor.uid);
        if(user.disabled||user.email!==email)deny('identity-changed','Identitas akun berubah. Perubahan tidak disimpan.');
        return runTx(tx,at,email);
      });
    }catch(e){if(e.status===403&&e.cause)await denied(actor,targetId,e.cause);throw e;}
  }
  return {
    enabled,
    async canManage(tx,actor,at){return process.env.ABC_MSA_ROLES==='1'&&m3Enabled(root)&&await isManager(tx,actor,at);},
    async list(actor){enabled();return db.runTransaction(async tx=>{
      const at=now();await manager(tx,actor,at);
      const custom=(await customRows(tx)).filter(r=>!Object.hasOwn(systemRoles,r.id)).sort((a,b)=>String(a.label).localeCompare(String(b.label),'id-ID'));
      const roles=[];
      for(const [r,builtIn] of [...Object.values(systemRoles).map(r=>[r,true]),...custom.map(r=>[r,false])])roles.push({...summary(r,builtIn),...await members(tx,r.id)});
      const orgs=(await bounded(tx,col('msaCoreOrganizations'))).filter(o=>idLike.test(o.id??'')&&['active','inactive'].includes(o.status)).map(o=>({id:o.id,name:o.name,status:o.status}));
      await manager(tx,actor,at);return {roles,catalog:catalog(),templates:ROLE_TEMPLATES,organizations:orgs};
    });},
    async detail(actor,roleId){enabled();if(!roleIdPattern.test(roleId??'')||reserved.test(roleId))fail(400,'Peran tidak valid.');return db.runTransaction(async tx=>{
      const at=now();await manager(tx,actor,at);
      const builtIn=Object.hasOwn(systemRoles,roleId),stored=builtIn?null:(await tx.get(col('msaRoles').doc(roleId))).data();
      const r=builtIn?systemRoles[roleId]:stored?.kind==='custom'?{...stored,id:roleId}:null;
      if(!r)fail(404,'Peran tidak ditemukan.');
      const history=[];
      if(!builtIn){
        // Revision docs have fixed ids ({roleId}-{revision}), so the latest ten are read directly without a query.
        const latest=Number.isSafeInteger(r.revision)?r.revision:0,ids=Array.from({length:Math.min(latest,10)},(_,i)=>roleId+'-'+(latest-i));
        const rows=ids.length?(await tx.getAll(...ids.map(i=>col('msaRoleRevisions').doc(i)))).map(d=>d.data()).filter(Boolean):[];
        for(const h of rows){
          const before=new Set(h.previous?.permissions??[]),after=new Set(h.next?.permissions??[]);
          history.push({revision:h.revision,at:h.at,actorName:await actorName(tx,h.actorUid),reason:h.reason,status:h.next?.status,
            label:h.next?.label??r.label,description:h.next?.description??'',permissions:[...(h.next?.permissions??[])],
            added:[...after].filter(p=>!before.has(p)),removed:[...before].filter(p=>!after.has(p))});
        }
      }
      const grantSnap=await tx.get(col('msaRoleGrants').where('roleId','==',roleId).where('status','==','active').limit(LIMIT+1));
      const validGrants=grantSnap.docs.map(d=>({...d.data(),id:d.id??d.data().id})).filter(g=>!virtualId.test(g.id??'')&&typeof g.uid==='string');
      const uids=[...new Set(validGrants.map(g=>g.uid))].slice(0,LIMIT);
      const peopleMap=new Map();
      for(const u of uids){const acc=await accountSummary(tx,u);peopleMap.set(u,acc??{uid:u,username:'',displayName:'Akun pelayanan'});}
      const membersList=validGrants.slice(0,LIMIT).map(g=>({grantId:g.id,uid:g.uid,displayName:peopleMap.get(g.uid)?.displayName??'Akun pelayanan',username:peopleMap.get(g.uid)?.username??'',scope:g.scope,validUntil:g.validUntil??null}));
      const result={role:{...summary(r,builtIn),description:r.description??'',revision:builtIn?0:r.revision??0,permissions:[...r.permissions]},
        memberCount:Math.min(uids.length,LIMIT),memberCountCapped:grantSnap.size>LIMIT,members:membersList,history};
      await manager(tx,actor,at);return result;
    });},
    async save(actor,roleId,value){
      enabled();
      const keys=['label','description','permissions','status','expectedRevision','reason','password'];
      if(!roleIdPattern.test(roleId??'')||!value||Object.keys(value).some(k=>!keys.includes(k))||!text(value.label,1,60)||value.description!==undefined&&!text(value.description,0,160)
        ||!Array.isArray(value.permissions)||new Set(value.permissions).size!==value.permissions.length||value.permissions.some(p=>typeof p!=='string'||!selectable(p))
        ||!['active','archived'].includes(value.status)||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<0||!text(value.reason,5,300)
        ||typeof value.password!=='string'||!value.password||value.password.length>128)fail(400,'Isi peran tidak valid.');
      const password=value.password;value.password='';
      return withReauth(actor,roleId,password,async()=>{
        if(Object.hasOwn(systemRoles,roleId)||reserved.test(roleId)){await denied(actor,roleId,'read-only');fail(403,'Peran bawaan tidak dapat diubah.');}
      },async(tx,at)=>{
        const ref=col('msaRoles').doc(roleId),stored=(await tx.get(ref)).data(),old=stored&&{...stored,id:roleId};
        if(old&&!editable(old))deny('read-only','Peran ini hanya bisa dilihat.');
        if((old?.revision??0)!==value.expectedRevision)fail(409,'Peran sudah berubah. Muat ulang sebelum mencoba lagi.');
        const custom=await customRows(tx),label=value.label.trim();
        if(!old&&custom.length>=LIMIT)fail(409,'Batas peran pilot tercapai.');
        if(value.status==='active'&&[...Object.values(systemRoles),...custom.filter(r=>r.id!==roleId&&r.status==='active')].some(r=>typeof r.label==='string'&&fold(r.label)===fold(label)))fail(409,'Nama peran sudah dipakai.');
        const next={id:roleId,label,description:(value.description??'').trim(),kind:'custom',status:value.status,permissions:[...value.permissions].sort(),allowedScopes:['organization'],source:'role-editor',
          revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
        if(!validateRole(next).allowed)fail(400,'Isi peran tidak valid.');
        if(old&&old.label===next.label&&(old.description??'')===next.description&&old.status===next.status&&JSON.stringify([...(old.permissions??[])].sort())===JSON.stringify(next.permissions))fail(409,'Tidak ada perubahan untuk disimpan.');
        await manager(tx,actor,at);
        const event=!old?'role-created':old.status===next.status?'role-updated':next.status==='archived'?'role-archived':'role-restored',reason=value.reason.trim();
        tx.set(ref,next);
        tx.create(col('msaRoleRevisions').doc(roleId+'-'+next.revision),{roleId,revision:next.revision,previous:old??null,next,actorUid:actor.uid,reason,reauth:'password',at});
        tx.create(col('msaAuthorizationEvents').doc(randomUUID()),{event,action:event,actorUid:actor.uid,targetRoleId:roleId,previous:old??null,next,reason,reauth:'password',at});
        return {saved:true,id:roleId,revision:next.revision};
      });
    },
    async searchAccounts(actor,{q='',category:filter=''}={}){enabled();return db.runTransaction(async tx=>{
      const at=now();await manager(tx,actor,at);
      if(typeof q!=='string'||q.trim().length<2||q.length>120||filter&&!CATEGORIES.includes(filter))fail(400,'Isi pencarian minimal 2 karakter dan kategori yang valid.');
      const needle=fold(q),result=[],seen=new Set();
      const sources=[...await bounded(tx,col('msaAccounts')),...await bounded(tx,col('msaLegacyUsernameLinks'))];
      for(const row of sources){
        const uid=row.uid??row.id;if(!idLike.test(uid??'')||seen.has(uid))continue;seen.add(uid);
        const view={uid,username:row.username??'',displayName:row.fullName??row.username??'Akun pelayanan',category:CATEGORIES.includes(row.category)?row.category:'volunteer'};
        if((!filter||view.category===filter)&&[view.username,view.displayName].some(v=>fold(v).includes(needle)))result.push(view);
      }
      await manager(tx,actor,at);return {accounts:result.slice(0,20)};
    });},
    async accountDetail(actor,uid){enabled();if(!strId(uid))fail(400,'Akun tidak valid.');return db.runTransaction(async tx=>{
      const at=now();await manager(tx,actor,at);
      const account=await accountSummary(tx,uid);
      if(!account)fail(404,'Akun tidak ditemukan.');
      let subject=null;
      try{subject=await core.authority.subject(tx,uid);}catch(e){if(e.status!==403)throw e;}
      const providerActive=await provider(uid);
      // Query active grants/restrictions bounded by the 200-item active cap, plus a small recent revoked slice so history never 409s.
      const [activeGrantSnap,revokedGrantSnap,activeRestSnap,revokedRestSnap,orgsRaw,progsRaw,custom]=await Promise.all([
        tx.get(col('msaRoleGrants').where('uid','==',uid).where('status','==','active').limit(LIMIT+1)),
        tx.get(col('msaRoleGrants').where('uid','==',uid).where('status','==','revoked').limit(20)),
        tx.get(col('msaRestrictions').where('uid','==',uid).where('status','==','active').limit(LIMIT+1)),
        tx.get(col('msaRestrictions').where('uid','==',uid).where('status','==','revoked').limit(20)),
        bounded(tx,col('msaCoreOrganizations')),
        bounded(tx,col('msaCorePrograms')),
        customRows(tx)
      ]);
      if(activeGrantSnap.size>LIMIT||activeRestSnap.size>LIMIT)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');
      const orgMap=new Map(orgsRaw.filter(o=>strId(o.id)).map(o=>[o.id,o]));
      const progMap=new Map(progsRaw.filter(p=>strId(p.id)).map(p=>[p.id,p]));
      const roleMap=new Map([...Object.values(systemRoles).map(r=>[r.id,r]),...custom.map(r=>[r.id,r])]);
      const grants=[];
      for(const doc of [...activeGrantSnap.docs,...revokedGrantSnap.docs]){
        const g={...doc.data(),id:doc.id??doc.data().id};
        if(virtualId.test(g.id??''))continue;
        const r=roleMap.get(g.roleId);
        const expired=g.validUntil!==undefined&&at>=g.validUntil;
        const staleRevision=Boolean(subject&&(g.accountRevision!==subject.accountRevision||g.identityRevision!==subject.identityRevision));
        grants.push({id:g.id,roleId:g.roleId,roleLabel:r?.label??g.roleId,roleStatus:r?.status??'unknown',kind:Object.hasOwn(systemRoles,g.roleId)?'system':'custom',
          status:g.status,scope:g.scope,scopeLabel:await scopeLabel(tx,g.scope,orgMap,progMap),validFrom:g.validFrom,validUntil:g.validUntil??null,
          revision:g.revision??1,reason:g.reason??'',expired,staleRevision});
      }
      grants.sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||(b.validFrom??0)-(a.validFrom??0));
      const restrictions=[];
      for(const doc of [...activeRestSnap.docs,...revokedRestSnap.docs]){
        const r={...doc.data(),id:doc.id??doc.data().id};
        if(virtualId.test(r.id??''))continue;
        const expired=r.validUntil!==undefined&&at>=r.validUntil;
        restrictions.push({id:r.id,permission:r.permission,permissionName:names[r.permission]??r.permission,status:r.status,scope:r.scope,
          scopeLabel:await scopeLabel(tx,r.scope,orgMap,progMap),validFrom:r.validFrom,validUntil:r.validUntil??null,revision:r.revision??1,reason:r.reason??'',expired});
      }
      restrictions.sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||(b.validFrom??0)-(a.validFrom??0));
      const organizations=orgsRaw.filter(o=>strId(o.id)&&o.status==='active').map(o=>({
        id:o.id,name:o.name,status:o.status,
        programs:progsRaw.filter(p=>p.organizationId===o.id&&p.status==='active').map(p=>({id:p.id,name:p.name,status:p.status}))
      }));
      await manager(tx,actor,at);
      return {
        account:{...account,active:Boolean(subject&&providerActive),accountRevision:subject?.accountRevision??null,identityRevision:subject?.identityRevision??null},
        grants,restrictions,organizations
      };
    });},
    async saveGrant(actor,uid,value){
      enabled();
      if(!strId(uid)||!plain(value)||!['grant','revoke'].includes(value.action)||!strReqId(value.requestId)
        ||!text(value.reason,5,300)||typeof value.password!=='string'||!value.password||value.password.length>128)fail(400,'Permintaan pemberian peran tidak valid.');
      const action=value.action,reason=value.reason.trim(),requestId=value.requestId;
      let scope=null,validUntil;
      if(action==='grant'){
        const allowed=['action','requestId','roleId','scope','validUntil','expectedAccountRevision','expectedIdentityRevision','reason','password'];
        if(Object.keys(value).some(k=>!allowed.includes(k))||!strRoleId(value.roleId)||reserved.test(value.roleId)||value.roleId==='legacy-admin-pic'
          ||!Number.isSafeInteger(value.expectedAccountRevision)||value.expectedAccountRevision<1||!Number.isSafeInteger(value.expectedIdentityRevision)||value.expectedIdentityRevision<1)fail(400,'Isi pemberian peran tidak valid.');
        scope=validateScopeInput(value.scope,value.roleId==='platform-superadmin');
        if(!scope)fail(400,'Cakupan pemberian peran tidak valid.');
        if(value.validUntil!==undefined&&value.validUntil!==null){
          if(value.roleId==='platform-superadmin'||!Number.isSafeInteger(value.validUntil)||value.validUntil<1)fail(400,'Batas waktu pemberian peran tidak valid.');
          validUntil=value.validUntil;
        }
      }else{
        const allowed=['action','requestId','grantId','expectedRevision','reason','password'];
        if(Object.keys(value).some(k=>!allowed.includes(k))||!strId(value.grantId)||virtualId.test(value.grantId)
          ||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<1)fail(400,'Isi pencabutan peran tidak valid.');
      }
      const password=value.password;value.password='';
      const fingerprint=hash(JSON.stringify(['grant',uid,action,action==='grant'?{roleId:value.roleId,scope,validUntil:validUntil??null,expectedAccountRevision:value.expectedAccountRevision,expectedIdentityRevision:value.expectedIdentityRevision}:{grantId:value.grantId,expectedRevision:value.expectedRevision},reason]));
      return withReauth(actor,'grant:'+uid,password,null,async(tx,at)=>{
        const receiptRef=col('msaRoleGrantReceipts').doc(hash(actor.uid+':'+requestId));
        const prior=(await tx.get(receiptRef)).data();
        if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');return prior.result;}
        if(action==='grant'){
          let targetSubject;
          try{targetSubject=await core.authority.subject(tx,uid);}catch(e){if(e.status===403)fail(409,'Akun tujuan belum aktif atau belum terverifikasi.');throw e;}
          if(!await provider(uid))fail(409,'Identitas provider akun tujuan tidak aktif.');
          if(targetSubject.accountRevision!==value.expectedAccountRevision||targetSubject.identityRevision!==value.expectedIdentityRevision)fail(409,'Revisi akun tujuan berubah. Muat ulang sebelum mencoba lagi.');
          const builtIn=Object.hasOwn(systemRoles,value.roleId);
          const storedRole=builtIn?systemRoles[value.roleId]:(await tx.get(col('msaRoles').doc(value.roleId))).data();
          const role=builtIn?storedRole:storedRole?{...storedRole,id:value.roleId}:null;
          if(!role||role.status!=='active'||role.base===true||role.source==='migration'||!validateRole(role).allowed)fail(404,'Peran tidak ditemukan atau tidak aktif.');
          if(!role.allowedScopes.includes(scope.type))fail(400,'Peran ini tidak mendukung cakupan yang dipilih.');
          if(validUntil!==undefined&&(validUntil<=at||validUntil>at+MAX_VALIDITY))fail(400,'Batas waktu harus di masa depan dan maksimal 5 tahun.');
          await verifyScopeExists(tx,scope);
          const activeSnap=await tx.get(col('msaRoleGrants').where('uid','==',uid).where('status','==','active').limit(LIMIT+1));
          if(activeSnap.size>=LIMIT)fail(409,'Batas pemberian peran per akun tercapai (maks. 200). Cabut pemberian lama terlebih dahulu.');
          if(value.roleId==='platform-superadmin'){
            await tx.get(col('msaSecurity').doc('roleChanges'));
            const globalSuper=await tx.get(col('msaRoleGrants').where('roleId','==','platform-superadmin').where('status','==','active').limit(LIMIT));
            if(globalSuper.size>=LIMIT)fail(409,'Batas pemberian Superadmin platform tercapai (maks. 200).');
          }
          const dup=activeSnap.docs.map(d=>d.data()).some(g=>g.roleId===value.roleId&&sameScope(g.scope,scope)&&g.accountRevision===targetSubject.accountRevision&&g.identityRevision===targetSubject.identityRevision&&(g.validUntil===undefined||g.validUntil>at));
          if(dup)fail(409,'Akun sudah memegang peran ini pada cakupan yang sama.');
          const grantId='grant-'+randomUUID().replace(/-/g,'').slice(0,12);
          const next={id:grantId,uid,roleId:value.roleId,scope,status:'active',revision:1,accountRevision:targetSubject.accountRevision,identityRevision:targetSubject.identityRevision,validFrom:at,...(validUntil!==undefined?{validUntil}:{}),grantedBy:actor.uid,reason,source:'role-editor',createdAt:at};
          const actorAuth=await loadAuthority(tx,{root,uid:actor.uid,subject:core.authority.subject,providerCheck:provider,now:at,nested:true});
          const actorSub=await core.authority.subject(tx,actor.uid);
          const check=checkGrantChange({
            actor:{...actorSub,status:'active',identityVerified:true,providerActive:true,sessionRevision:actor.revision},
            target:{...targetSubject,status:'active',identityVerified:true,providerActive:true},
            now:at,resource:{type:'platform',id:'platform'},
            grants:actorAuth.grants,roles:[...actorAuth.roles,...(builtIn?[]:[role])],restrictions:actorAuth.restrictions,assignments:[],change:next
          });
          if(!check.allowed)fail(400,check.reasons[0]??'Pemberian peran tidak valid.');
          await manager(tx,actor,at);
          if(value.roleId==='platform-superadmin')tx.set(col('msaSecurity').doc('roleChanges'),{at,nonce:randomUUID()});
          tx.create(col('msaRoleGrants').doc(grantId),next);
          tx.create(col('msaAuthorizationEvents').doc(randomUUID()),{event:'grant-created',action:'grant',actorUid:actor.uid,targetUid:uid,targetRoleId:value.roleId,grantId,scope,previous:null,next,reason,reauth:'password',at});
          const result={saved:true,action:'grant',grantId,revision:1};
          tx.create(receiptRef,{fingerprint,result,at});
          return result;
        }
        const ref=col('msaRoleGrants').doc(value.grantId),old=(await tx.get(ref)).data();
        if(!old||old.uid!==uid||old.status!=='active')fail(404,'Pemberian peran aktif tidak ditemukan.');
        if((old.revision??1)!==value.expectedRevision)fail(409,'Pemberian peran sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(old.roleId==='platform-superadmin'){
          await tx.get(col('msaSecurity').doc('roleChanges'));
          await assertRemainingPlatformSuperadmin(tx,{root,excludeGrantId:value.grantId,subject:core.authority.subject,providerCheck:provider,now:at});
        }
        await manager(tx,actor,at);
        const next={...old,id:value.grantId,status:'revoked',revision:(old.revision??1)+1,revokedAt:at,revokedBy:actor.uid,revokeReason:reason};
        if(old.roleId==='platform-superadmin')tx.set(col('msaSecurity').doc('roleChanges'),{at,nonce:randomUUID()});
        tx.set(ref,next);
        tx.create(col('msaAuthorizationEvents').doc(randomUUID()),{event:'grant-revoked',action:'revoke',actorUid:actor.uid,targetUid:uid,targetRoleId:old.roleId,grantId:value.grantId,scope:old.scope,previous:old,next,reason,reauth:'password',at});
        const result={saved:true,action:'revoke',grantId:value.grantId,revision:next.revision};
        tx.create(receiptRef,{fingerprint,result,at});
        return result;
      });
    },
    async saveRestriction(actor,uid,value){
      enabled();
      if(!strId(uid)||!plain(value)||!['add','revoke'].includes(value.action)||!strReqId(value.requestId)
        ||!text(value.reason,5,300)||typeof value.password!=='string'||!value.password||value.password.length>128)fail(400,'Permintaan pembatasan tidak valid.');
      const action=value.action,reason=value.reason.trim(),requestId=value.requestId;
      let scope=null,validUntil;
      if(action==='add'){
        const allowed=['action','requestId','permission','scope','validUntil','reason','password'];
        const entry=typeof value.permission==='string'?permissionCatalog[value.permission]:null;
        if(Object.keys(value).some(k=>!allowed.includes(k))||entry?.status!=='active'||value.permission.startsWith('system:'))fail(400,'Izin pembatasan tidak valid.');
        scope=validateScopeInput(value.scope,false);
        if(!scope)fail(400,'Cakupan pembatasan tidak valid.');
        // Platform-only permissions (e.g. tags:define, partners:kinds:manage) cannot be org/program-scoped; program scope requires program/event permissions.
        if(entry.allowedScopes.every(s=>s==='platform'))fail(400,'Izin tingkat platform tidak dapat dibatasi pada cakupan organisasi.');
        if(scope.type==='program'&&!entry.allowedScopes.some(s=>s==='program'||s==='event'))fail(400,'Izin ini tidak mendukung cakupan program.');
        if(value.validUntil!==undefined&&value.validUntil!==null){
          if(!Number.isSafeInteger(value.validUntil)||value.validUntil<1)fail(400,'Batas waktu pembatasan tidak valid.');
          validUntil=value.validUntil;
        }
      }else{
        const allowed=['action','requestId','restrictionId','expectedRevision','reason','password'];
        if(Object.keys(value).some(k=>!allowed.includes(k))||!strId(value.restrictionId)||virtualId.test(value.restrictionId)
          ||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<1)fail(400,'Isi pencabutan pembatasan tidak valid.');
      }
      const password=value.password;value.password='';
      const fingerprint=hash(JSON.stringify(['restriction',uid,action,action==='add'?{permission:value.permission,scope,validUntil:validUntil??null}:{restrictionId:value.restrictionId,expectedRevision:value.expectedRevision},reason]));
      return withReauth(actor,'restriction:'+uid,password,null,async(tx,at)=>{
        const receiptRef=col('msaRoleGrantReceipts').doc(hash(actor.uid+':'+requestId));
        const prior=(await tx.get(receiptRef)).data();
        if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');return prior.result;}
        if(action==='add'){
          const target=await accountSummary(tx,uid);
          if(!target)fail(404,'Akun tujuan tidak ditemukan.');
          if(validUntil!==undefined&&(validUntil<=at||validUntil>at+MAX_VALIDITY))fail(400,'Batas waktu harus di masa depan dan maksimal 5 tahun.');
          await verifyScopeExists(tx,scope);
          // ADR §2.6: restrictions never apply to active platform-superadmin; fail clearly instead of misleading Superadmin.
          let targetSubject=null;
          try{targetSubject=await core.authority.subject(tx,uid);}catch(e){if(e.status!==403)throw e;}
          if(targetSubject&&await provider(uid)){
            const tAuth=await loadAuthority(tx,{root,uid,subject:core.authority.subject,providerCheck:provider,now:at,nested:true});
            const tDec=evaluate({actor:{...targetSubject,status:'active',identityVerified:true,providerActive:true,sessionRevision:targetSubject.accountRevision},now:at,resource:{type:'platform',id:'platform'},grants:tAuth.grants,roles:tAuth.roles,restrictions:tAuth.restrictions,assignments:[],permission:'system:roles:manage'});
            if(tDec.allowed&&tDec.reasons.includes('Superadmin platform aktif.'))fail(409,'Pembatasan tidak berlaku untuk Superadmin. Cabut peran Superadmin bila perlu.');
          }
          const activeSnap=await tx.get(col('msaRestrictions').where('uid','==',uid).where('status','==','active').limit(LIMIT+1));
          if(activeSnap.size>=LIMIT)fail(409,'Batas pembatasan per akun tercapai (maks. 200). Cabut pembatasan lama terlebih dahulu.');
          const dup=activeSnap.docs.map(d=>d.data()).some(r=>r.permission===value.permission&&sameScope(r.scope,scope)&&(r.validUntil===undefined||r.validUntil>at));
          if(dup)fail(409,'Pembatasan aktif yang sama sudah ada pada cakupan ini.');
          const restrictionId='rest-'+randomUUID().replace(/-/g,'').slice(0,12);
          // R3: restrictions stay fail-closed across account/identity revision changes.
          const next={id:restrictionId,uid,permission:value.permission,scope,status:'active',revision:1,validFrom:at,...(validUntil!==undefined?{validUntil}:{}),reason,createdBy:actor.uid,createdAt:at,source:'role-editor'};
          await manager(tx,actor,at);
          tx.create(col('msaRestrictions').doc(restrictionId),next);
          tx.create(col('msaAuthorizationEvents').doc(randomUUID()),{event:'restriction-created',action:'add-restriction',actorUid:actor.uid,targetUid:uid,targetId:restrictionId,permission:value.permission,scope,previous:null,next,reason,reauth:'password',at});
          const result={saved:true,action:'add',restrictionId,revision:1};
          tx.create(receiptRef,{fingerprint,result,at});
          return result;
        }
        const ref=col('msaRestrictions').doc(value.restrictionId),old=(await tx.get(ref)).data();
        if(!old||old.uid!==uid||old.status!=='active')fail(404,'Pembatasan aktif tidak ditemukan.');
        if((old.revision??1)!==value.expectedRevision)fail(409,'Pembatasan sudah berubah. Muat ulang sebelum mencoba lagi.');
        await manager(tx,actor,at);
        const next={...old,id:value.restrictionId,status:'revoked',revision:(old.revision??1)+1,revokedAt:at,revokedBy:actor.uid,revokeReason:reason};
        tx.set(ref,next);
        tx.create(col('msaAuthorizationEvents').doc(randomUUID()),{event:'restriction-revoked',action:'revoke-restriction',actorUid:actor.uid,targetUid:uid,targetId:value.restrictionId,permission:old.permission,scope:old.scope,previous:old,next,reason,reauth:'password',at});
        const result={saved:true,action:'revoke',restrictionId:value.restrictionId,revision:next.revision};
        tx.create(receiptRef,{fingerprint,result,at});
        return result;
      });
    }
  };
}

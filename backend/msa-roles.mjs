import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {fail} from './msa-accounts.mjs';
import {authProvider} from './msa-core.mjs';
import {evaluate,permissionCatalog,systemRoles,validateRole} from './msa-authz.mjs';
import {loadAuthority,m3Enabled} from './msa-authz-store.mjs';
import {names,category} from './msa-access.mjs';

// R10 role editor (plan: docs/status/2026-12-15-claude-r10-peran-plan.md). Edits custom role definitions only, never grants.
const LIMIT=200;
const roleIdPattern=/^[a-z][a-z0-9-]{2,47}$/;
// Ids the editor never writes: virtual legacy sources, migration roles (legacy-<hash>) and the inspector bridge role.
const reserved=/^(stage8|stage9|a1-manager|legacy)-|^access-inspector$/;
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const fold=v=>v.trim().toLocaleLowerCase('id-ID');
export const selectable=code=>permissionCatalog[code]?.status==='active'&&!code.startsWith('system:')&&permissionCatalog[code].allowedScopes.includes('organization');
const editable=r=>r.kind==='custom'&&r.source!=='migration'&&r.base!==true&&!reserved.test(r.id)&&!Object.hasOwn(systemRoles,r.id);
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
    if(row)tx.set(ref,{...row,count:row.count+1,lastAt:at,targetRoleId:roleId});
    else tx.create(ref,{event:'role-change-denied',cause,actorUid:actor.uid,targetRoleId:roleId,count:1,window,at,lastAt:at});
  });
  async function actorName(tx,uid){
    const [account,link]=(await tx.getAll(col('msaAccounts').doc(uid),col('msaLegacyUsernameLinks').doc(uid))).map(d=>d.data());
    return account?.fullName??account?.username??link?.username??'Superadmin';
  }
  return {
    enabled,
    async canManage(tx,actor,at){return process.env.ABC_MSA_ROLES==='1'&&m3Enabled(root)&&await isManager(tx,actor,at);},
    async list(actor){enabled();return db.runTransaction(async tx=>{
      const at=now();await manager(tx,actor,at);
      const custom=(await customRows(tx)).filter(r=>!Object.hasOwn(systemRoles,r.id)).sort((a,b)=>String(a.label).localeCompare(String(b.label),'id-ID'));
      const roles=[];
      for(const [r,builtIn] of [...Object.values(systemRoles).map(r=>[r,true]),...custom.map(r=>[r,false])])roles.push({...summary(r,builtIn),...await members(tx,r.id)});
      await manager(tx,actor,at);return {roles,catalog:catalog()};
    });},
    async detail(actor,roleId){enabled();if(!roleIdPattern.test(roleId??''))fail(400,'Peran tidak valid.');return db.runTransaction(async tx=>{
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
          history.push({revision:h.revision,at:h.at,actorName:await actorName(tx,h.actorUid),reason:h.reason,status:h.next?.status,added:[...after].filter(p=>!before.has(p)),removed:[...before].filter(p=>!after.has(p))});
        }
      }
      const result={role:{...summary(r,builtIn),description:r.description??'',revision:builtIn?0:r.revision??0,permissions:[...r.permissions]},...await members(tx,roleId),history};
      await manager(tx,actor,at);return result;
    });},
    async save(actor,roleId,value){
      enabled();
      const keys=['label','description','permissions','status','expectedRevision','reason','password'];
      if(!roleIdPattern.test(roleId??'')||!value||Object.keys(value).some(k=>!keys.includes(k))||!text(value.label,1,60)||value.description!==undefined&&!text(value.description,0,160)
        ||!Array.isArray(value.permissions)||new Set(value.permissions).size!==value.permissions.length||value.permissions.some(p=>typeof p!=='string'||!selectable(p))
        ||!['active','archived'].includes(value.status)||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<0||!text(value.reason,5,300)
        ||typeof value.password!=='string'||!value.password||value.password.length>128)fail(400,'Isi peran tidak valid.');
      // Bounds attempts and the denial audit rows below; shares the login limiter (msaLoginLimits).
      try{await consumeAttempt('reauth:'+actor.uid);}catch(e){if(e.status===429)await denied(actor,roleId,'rate-limited');throw e;}
      if(!await db.runTransaction(tx=>isManager(tx,actor,now()))){await denied(actor,roleId,'not-superadmin');fail(403,'Halaman ini khusus Superadmin.');}
      if(Object.hasOwn(systemRoles,roleId)||reserved.test(roleId)){await denied(actor,roleId,'read-only');fail(403,'Peran bawaan tidak dapat diubah.');}
      const start=Date.now();let email;
      try{
        const user=await auth.getUser(actor.uid);
        if(user.uid!==actor.uid||user.disabled||typeof user.email!=='string'||!user.email)throw Error();
        if((await verifyPassword(user.email,value.password)).uid!==actor.uid)throw Error();
        email=user.email;
      }catch{}
      finally{value.password='';await delay(Math.max(0,150-(Date.now()-start)));}
      if(!email){await denied(actor,roleId,'reauth-failed');throw Object.assign(Error('Kata sandi tidak cocok. Perubahan tidak disimpan.'),{status:403,code:'reauth-failed'});}
      try{return await db.runTransaction(async tx=>{
        const at=now();await manager(tx,actor,at);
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
        const user=await auth.getUser(actor.uid);
        if(user.disabled||user.email!==email)deny('identity-changed','Identitas akun berubah. Perubahan tidak disimpan.');
        await manager(tx,actor,at);
        const event=!old?'role-created':old.status===next.status?'role-updated':next.status==='archived'?'role-archived':'role-restored',reason=value.reason.trim();
        tx.set(ref,next);
        tx.create(col('msaRoleRevisions').doc(roleId+'-'+next.revision),{roleId,revision:next.revision,previous:old??null,next,actorUid:actor.uid,reason,reauth:'password',at});
        tx.create(col('msaAuthorizationEvents').doc(randomUUID()),{event,actorUid:actor.uid,targetRoleId:roleId,previous:old??null,next,reason,reauth:'password',at});
        return {saved:true,id:roleId,revision:next.revision};
      });}catch(e){if(e.status===403&&e.cause)await denied(actor,roleId,e.cause);throw e;}
    }
  };
}

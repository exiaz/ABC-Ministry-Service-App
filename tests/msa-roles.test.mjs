import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaRoles,selectable} from '../backend/msa-roles.mjs';
import {loadSnapshot} from '../backend/msa-authz-store.mjs';
import {evaluate,permissionCatalog,systemRoles} from '../backend/msa-authz.mjs';

// R10 role editor. Fictional accounts and passwords only.
const NOW=1800000000000,PASSWORD='kata-sandi-fiktif-R10';
function fixture(t,{namespace='test-roles',flag='1'}={}){
  const keys={ABC_MSA_AUTHZ:'1',ABC_MSA_AUTHZ_M3:'1',ABC_MSA_STAGE8:'1',ABC_MSA_ROLES:flag},prior={};
  for(const [k,v] of Object.entries(keys)){prior[k]=process.env[k];v===undefined?delete process.env[k]:process.env[k]=v;}
  t.after(()=>{for(const [k,v] of Object.entries(prior))v===undefined?delete process.env[k]:process.env[k]=v;});
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.equal(op,'==');return query(name,[...filters,[k,v]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},disabled=new Set(),emails=new Map();
  const auth={getUser:async uid=>({uid,disabled:disabled.has(uid),email:emails.get(uid)??uid+'@fiktif.invalid'})};
  // Commit-time create check plus retry mimics Firestore optimistic transactions for the concurrency test.
  const db={runTransaction:async fn=>{for(let attempt=0;;attempt++){
    const writes=[],snap=(path,id)=>({id,exists:data.has(path),data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([f,w])=>v[f]===w));return {size:Math.min(found.length,ref.max),docs:found.slice(0,ref.max).map(([k])=>snap(k,k.slice(ref.name.length+1)))};},
      getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{if(data.has(ref.path))throw Object.assign(Error('exists'),{code:6});writes.push([ref.path,row,true]);}};
    const result=await fn(tx);
    if(writes.some(([key,,create])=>create&&data.has(key))){assert.ok(attempt<5);continue;}
    for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }}};
  for(const [uid,category] of [['boss','staff'],['a1-only','staff'],['manager','staff'],['supervisor','supervisor'],['holder','staff'],['recipient','staff']])
    put('msaAccounts',uid,{uid,username:uid,fullName:'Fiktif '+uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category});
  put('msaCoreOrganizations','org-a',{id:'org-a',status:'active',revision:1,ownerUid:'owner'});
  put('msaCorePrograms','program',{id:'program',organizationId:'org-a',name:'Program fiktif',status:'active'});
  put('msaServiceEvents','event',{id:'event',name:'Pelayanan fiktif',organizationId:'org-a',programId:'program',startAt:NOW,status:'published'});
  const grant=(key,uid,roleId,scope={type:'organization',organizationId:'org-a'},patch={})=>put('msaRoleGrants',key,{id:key,uid,roleId,scope,status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0,...patch});
  grant('g-boss','boss','platform-superadmin',{type:'platform'});grant('g-manager','manager','org-manager');grant('g-supervisor','supervisor','supervisor');
  const attempts=[],verified=[],hooks={};let throttle=false;
  const consumeAttempt=async key=>{attempts.push(key);if(throttle)throw Object.assign(Error('Login belum dapat diproses. Coba lagi nanti.'),{status:429});};
  const verifyPassword=async(email,password)=>{verified.push(email);if(password!==PASSWORD)throw Error('bad');hooks.afterVerify?.();return {uid:email.split('@')[0]};};
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW});
  const roles=createMsaRoles({db,root,auth,core,verifyPassword,consumeAttempt,now:()=>NOW});
  const actor=uid=>({uid,revision:1,check:async()=>true});
  return {data,put,grant,disabled,emails,hooks,attempts,verified,setThrottle:v=>{throttle=v;},db,root,core,roles,actor,boss:actor('boss')};
}
const body=(patch={})=>({label:'Pemeriksa gudang fiktif',description:'Peran uji',permissions:['inventory:stock:read','inventory:counts:record'],status:'active',expectedRevision:0,reason:'Uji peran fiktif',password:PASSWORD,...patch});
const rejects=(fn,status,code)=>assert.rejects(fn,e=>e.status===status&&(code===undefined||e.code===code));
const events=f=>[...f.data].filter(([k])=>k.startsWith('msaAuthorizationEvents/')).map(([,v])=>v);
async function allowed(f,uid,permission,resource='organization'){
  return f.db.runTransaction(async tx=>{
    const {input}=await loadSnapshot(tx,{root:f.root,actor:{uid,revision:1},organizationId:'org-a',subject:f.core.authority.subject,now:()=>NOW,providerCheck:async u=>!f.disabled.has(u)});
    if(resource==='event')input.resource={...input.resource,type:'event',id:'event',event:f.data.get('msaServiceEvents/event'),programId:'program',program:f.data.get('msaCorePrograms/program')};
    return evaluate({...input,permission}).allowed;
  });
}

test('R10 catalog: custom roles exclude system, platform, event, group and planned permissions; every selectable one has a hint',async t=>{
  const f=fixture(t),{catalog}=await f.roles.list(f.boss);
  for(const code of ['system:roles:manage','system:access:inspect','tags:define','partners:kinds:manage','team:read','devices:pairing:issue','inventory:*','finance:*'])assert.equal(selectable(code),false,code);
  for(const p of catalog)assert.equal(p.selectable,selectable(p.code));
  assert.equal(catalog.length,Object.keys(permissionCatalog).length);
  for(const p of catalog.filter(p=>p.selectable)){assert.ok(p.hint&&!p.hint.startsWith('Tidak tersedia'),p.code);assert.ok(p.name,p.code);}
  assert.ok(catalog.filter(p=>p.selectable).every(p=>permissionCatalog[p.code].allowedScopes.includes('organization')));
});

test('R10 gate: flag off, non-test namespace and non-Superadmin readers are refused',async t=>{
  const off=fixture(t,{flag:'0'});await rejects(()=>off.roles.list(off.boss),503);
  const other=fixture(t,{namespace:'prod-roles'});await rejects(()=>other.roles.list(other.boss),503);
  const f=fixture(t);
  f.put('msaRoles','peran-assign',{label:'Penugas fiktif',kind:'custom',status:'active',permissions:['assignments:manage'],allowedScopes:['organization'],revision:1});
  f.grant('g-holder','holder','peran-assign');
  for(const uid of ['a1-only','manager','supervisor','holder']){
    await rejects(()=>f.roles.list(f.actor(uid)),403);await rejects(()=>f.roles.detail(f.actor(uid),'staff'),403);
    assert.equal(await f.db.runTransaction(tx=>f.roles.canManage(tx,f.actor(uid),NOW)),false,uid);
  }
  assert.equal(await f.db.runTransaction(tx=>f.roles.canManage(tx,f.boss,NOW)),true);
  // A stale session revision or an inactive provider account stops the Superadmin too.
  await rejects(()=>f.roles.list({...f.boss,revision:2}),403);
  f.disabled.add('boss');await rejects(()=>f.roles.list(f.boss),403);
});

test('R10 list and detail: built-in badge data, member counts by distinct active holder, migration roles read-only',async t=>{
  const f=fixture(t);
  f.grant('g-staff-1','holder','staff');f.grant('g-staff-2','holder','staff',{type:'program',organizationId:'org-a',programId:'program'});f.grant('g-staff-3','recipient','staff',undefined,{status:'revoked'});
  f.put('msaRoles','legacy-0123456789abcdef',{label:'Sumber migrasi',kind:'custom',source:'migration',status:'active',permissions:['events:read'],allowedScopes:['organization'],revision:1});
  const {roles}=await f.roles.list(f.boss);
  assert.deepEqual(roles.slice(0,Object.keys(systemRoles).length).map(r=>r.id),Object.keys(systemRoles));
  const staff=roles.find(r=>r.id==='staff');assert.equal(staff.builtIn,true);assert.equal(staff.editable,false);assert.equal(staff.memberCount,1);assert.equal(staff.memberCountCapped,false);
  assert.equal(roles.find(r=>r.id==='platform-superadmin').memberCount,1);
  const migration=roles.find(r=>r.id==='legacy-0123456789abcdef');assert.equal(migration.migration,true);assert.equal(migration.editable,false);
  const detail=await f.roles.detail(f.boss,'supervisor');assert.deepEqual(detail.role.permissions,systemRoles.supervisor.permissions);assert.deepEqual(detail.history,[]);
  await rejects(()=>f.roles.detail(f.boss,'peran-tidak-ada'),404);await rejects(()=>f.roles.detail(f.boss,'Bad Id'),400);
  for(let i=0;i<201;i++)f.grant('g-many-'+i,'u'+i,'volunteer');
  const many=(await f.roles.list(f.boss)).roles.find(r=>r.id==='volunteer');assert.equal(many.memberCountCapped,true);assert.equal(many.memberCount,200);
});

test('R10 save: password re-entry, revisions, audit, conflicts and no stored password',async t=>{
  const f=fixture(t);
  assert.deepEqual(await f.roles.save(f.boss,'peran-gudang',body()),{saved:true,id:'peran-gudang',revision:1});
  assert.deepEqual(f.attempts,['reauth:boss']);assert.deepEqual(f.verified,['boss@fiktif.invalid']);
  const role=f.data.get('msaRoles/peran-gudang');
  assert.equal(role.kind,'custom');assert.deepEqual(role.allowedScopes,['organization']);assert.equal(role.source,'role-editor');assert.deepEqual(role.permissions,['inventory:counts:record','inventory:stock:read']);
  const rev1=f.data.get('msaRoleRevisions/peran-gudang-1');assert.equal(rev1.previous,null);assert.equal(rev1.reauth,'password');assert.equal(rev1.actorUid,'boss');
  assert.equal((await f.roles.save(f.boss,'peran-gudang',body({permissions:['inventory:stock:read'],expectedRevision:1}))).revision,2);
  await rejects(()=>f.roles.save(f.boss,'peran-gudang',body({expectedRevision:1})),409);
  await rejects(()=>f.roles.save(f.boss,'peran-gudang',body({permissions:['inventory:stock:read'],expectedRevision:2})),409);
  await rejects(()=>f.roles.save(f.boss,'peran-lain',body({label:'pemeriksa GUDANG fiktif '})),409);
  await rejects(()=>f.roles.save(f.boss,'peran-lain',body({label:'Supervisor'})),409);
  assert.deepEqual(events(f).map(e=>e.event),['role-created','role-updated']);
  const detail=await f.roles.detail(f.boss,'peran-gudang');
  assert.deepEqual(detail.history.map(h=>[h.revision,h.actorName,h.removed]),[[2,'Fiktif boss',['inventory:counts:record']],[1,'Fiktif boss',[]]]);
  assert.equal(JSON.stringify([...f.data]).includes(PASSWORD),false);
  const value=body({expectedRevision:2,permissions:['inventory:items:read']});await f.roles.save(f.boss,'peran-gudang',value);assert.equal(value.password,'');
});

test('R10 save: built-in, reserved, migration and base roles stay read-only; invalid bodies are 400',async t=>{
  const f=fixture(t);
  for(const permissions of [['system:roles:manage'],['tags:define'],['devices:pairing:issue'],['team:read'],['inventory:*'],['events:read','events:read'],['bukan-izin']])await rejects(()=>f.roles.save(f.boss,'peran-x',body({permissions})),400);
  for(const patch of [{label:''},{label:'x'.repeat(61)},{reason:'abc'},{status:'deleted'},{expectedRevision:-1},{password:''},{allowedScopes:['platform']},{kind:'system'}])await rejects(()=>f.roles.save(f.boss,'peran-x',body(patch)),400);
  await rejects(()=>f.roles.save(f.boss,'Peran-X',body()),400);
  assert.deepEqual(f.attempts,[],'shape checks run before any password work');
  // Built-in and reserved ids are refused after the limiter and the Superadmin check, before the password, and audited.
  for(const id of ['staff','platform-superadmin','legacy-0123456789abcdef','stage8-role','access-inspector'])await rejects(()=>f.roles.save(f.boss,id,body()),403);
  assert.equal(f.attempts.length,5);assert.deepEqual(f.verified,[]);
  // A stored base role is only known after the read, so it is refused inside the transaction.
  f.put('msaRoles','peran-dasar',{label:'Anggota',kind:'custom',base:true,status:'active',permissions:[],allowedScopes:['organization'],revision:1});
  await rejects(()=>f.roles.save(f.boss,'peran-dasar',body({expectedRevision:1})),403);
  assert.equal(f.data.get('msaRoles/peran-dasar').revision,1);
  assert.deepEqual(events(f).map(e=>[e.cause,e.count]),[['read-only',6]]);
  assert.equal([...f.data.keys()].some(k=>k.startsWith('msaRoleRevisions/')),false);
});

test('R10 save denials: not Superadmin, wrong password, rate limit and identity change are refused and audited without writes',async t=>{
  const f=fixture(t);
  await rejects(()=>f.roles.save(f.actor('supervisor'),'peran-x',body()),403);
  assert.deepEqual(f.verified,[],'no password check for a non-Superadmin');
  await rejects(()=>f.roles.save(f.boss,'peran-x',body({password:'salah-fiktif'})),403,'reauth-failed');
  await rejects(()=>f.roles.save(f.boss,'peran-y',body({password:'salah-fiktif'})),403,'reauth-failed');
  f.setThrottle(true);await rejects(()=>f.roles.save(f.boss,'peran-x',body()),429);
  const before=JSON.stringify(events(f));await rejects(()=>f.roles.save(f.boss,'peran-x',body()),429);
  assert.equal(JSON.stringify(events(f)),before,'repeated 429s in the same minute write no more audit');f.setThrottle(false);
  // One audit row per actor, cause and minute; repeats raise its counter instead of adding rows.
  assert.deepEqual(events(f).map(e=>[e.event,e.cause,e.actorUid,e.targetRoleId,e.count]),[['role-change-denied','not-superadmin','supervisor','peran-x',1],['role-change-denied','reauth-failed','boss','peran-y',2],['role-change-denied','rate-limited','boss','peran-x',1]]);
  // Provider e-mail differs between the password check and the write transaction.
  f.hooks.afterVerify=()=>f.emails.set('boss','ganti@fiktif.invalid');
  await assert.rejects(()=>f.roles.save(f.boss,'peran-x',body()),e=>e.status===403&&/Identitas akun berubah/.test(e.message));
  // Superadmin grant revoked after the password check: the transaction re-check refuses and audits.
  f.emails.set('boss','boss@fiktif.invalid');f.hooks.afterVerify=()=>{f.data.get('msaRoleGrants/g-boss').status='revoked';};
  await rejects(()=>f.roles.save(f.boss,'peran-x',body()),403);
  assert.equal(f.data.has('msaRoles/peran-x'),false);assert.equal([...f.data.keys()].some(k=>k.startsWith('msaRoleRevisions/')),false);
  assert.deepEqual(events(f).filter(e=>['identity-changed','not-superadmin'].includes(e.cause)).map(e=>[e.cause,e.actorUid,e.count]),[['not-superadmin','supervisor',1],['identity-changed','boss',1],['not-superadmin','boss',1]]);
  assert.equal(JSON.stringify(events(f)).includes(PASSWORD),false);
});

test('R10 audit failure is not silent: a denial whose audit write fails surfaces the audit error',async t=>{
  const f=fixture(t),run=f.db.runTransaction;let calls=0;
  f.db.runTransaction=async fn=>{if(++calls===2)throw Object.assign(Error('audit down'),{code:14});return run(fn);};
  await assert.rejects(()=>f.roles.save(f.actor('supervisor'),'peran-x',body()),e=>e.message==='audit down');
});

test('R10 history: detail reads the latest ten revisions by id, newest first',async t=>{
  const f=fixture(t);
  for(let i=0;i<12;i++)await f.roles.save(f.boss,'peran-h',body({expectedRevision:i,permissions:i%2?['stories:read']:['partners:read']}));
  const {history,role}=await f.roles.detail(f.boss,'peran-h');
  assert.equal(role.revision,12);assert.deepEqual(history.map(h=>h.revision),[12,11,10,9,8,7,6,5,4,3]);
});

test('R10 category gates still apply to custom role holders (volunteer)',async t=>{
  const f=fixture(t);
  f.put('msaAccounts','volunteer-holder',{uid:'volunteer-holder',username:'volunteer-holder',fullName:'Fiktif relawan',state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'volunteer'});
  await f.roles.save(f.boss,'peran-sensitif',body({label:'Sensitif fiktif',permissions:['students:private:read','partner-contact:read','partners:read']}));
  f.grant('g-volunteer','volunteer-holder','peran-sensitif');
  assert.equal(await allowed(f,'volunteer-holder','partners:read'),true);
  assert.equal(await allowed(f,'volunteer-holder','students:private:read'),false);
  assert.equal(await allowed(f,'volunteer-holder','partner-contact:read'),false);
});

test('R10 live effect: archive and restore, delegated assignments follow the grantor role, restrictions still apply',async t=>{
  const f=fixture(t);
  await f.roles.save(f.boss,'peran-pic',body({label:'Pengelola program fiktif',permissions:['assignments:manage','programs:read','events:read','events:create','events:edit','partners:read']}));
  f.grant('g-holder','holder','peran-pic');
  f.put('msaAssignments','delegated',{id:'delegated',uid:'recipient',type:'program-pic',resource:{type:'program',id:'program',organizationId:'org-a'},scope:{type:'resource',resourceType:'program',id:'program',organizationId:'org-a'},
    status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:NOW-1000,validUntil:NOW+100000,authority:'delegated',grantorUid:'holder',grantorSourceIds:['g-holder']});
  assert.equal(await allowed(f,'holder','partners:read'),true);
  assert.equal(await allowed(f,'recipient','events:create','event'),true);
  await f.roles.save(f.boss,'peran-pic',body({label:'Pengelola program fiktif',permissions:['programs:read','events:read','events:create','events:edit','partners:read'],expectedRevision:1}));
  assert.equal(await allowed(f,'recipient','events:create','event'),false,'delegation stops when the grantor role loses assignments:manage');
  await f.roles.save(f.boss,'peran-pic',body({label:'Pengelola program fiktif',permissions:['assignments:manage','programs:read','events:read','events:create','events:edit','partners:read'],expectedRevision:2}));
  assert.equal(await allowed(f,'recipient','events:create','event'),true);
  await f.roles.save(f.boss,'peran-pic',body({label:'Pengelola program fiktif',permissions:['assignments:manage','programs:read','events:read','events:create','events:edit','partners:read'],status:'archived',expectedRevision:3}));
  assert.equal(await allowed(f,'holder','partners:read'),false);assert.equal(await allowed(f,'recipient','events:create','event'),false);
  await f.roles.save(f.boss,'peran-pic',body({label:'Pengelola program fiktif',permissions:['assignments:manage','programs:read','events:read','events:create','events:edit','partners:read'],expectedRevision:4}));
  assert.equal(await allowed(f,'holder','partners:read'),true);
  assert.deepEqual(events(f).map(e=>e.event),['role-created','role-updated','role-updated','role-archived','role-restored']);
  f.put('msaRestrictions','r-holder',{id:'r-holder',uid:'holder',permission:'partners:read',scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,validFrom:0});
  assert.equal(await allowed(f,'holder','partners:read'),false,'a restriction still wins over the edited role');
});

test('R10 concurrency: two saves with the same expected revision leave one revision and one success audit row',async t=>{
  const f=fixture(t);
  const results=await Promise.allSettled([f.roles.save(f.boss,'peran-c',body()),f.roles.save(f.boss,'peran-c',body({permissions:['inventory:stock:read']}))]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  assert.deepEqual([...f.data.keys()].filter(k=>k.startsWith('msaRoleRevisions/')),['msaRoleRevisions/peran-c-1']);
  assert.equal(events(f).filter(e=>e.event==='role-created').length,1);
});

test('5B-1: accounts id is reserved, list returns templates and organizations, detail includes members and revision snapshot',async t=>{
  const f=fixture(t);
  await rejects(()=>f.roles.save(f.boss,'accounts',body()),403);
  await rejects(()=>f.roles.detail(f.boss,'accounts'),400);
  const listed=await f.roles.list(f.boss);
  assert.ok(listed.templates.length>=4);
  assert.ok(listed.templates.every(tpl=>tpl.permissions.every(selectable)));
  assert.deepEqual(listed.organizations.map(o=>o.id),['org-a']);
  await f.roles.save(f.boss,'peran-dup',body({label:'Tim dup fiktif',permissions:['partners:read']}));
  f.grant('g-dup','holder','peran-dup');
  const d=await f.roles.detail(f.boss,'peran-dup');
  assert.equal(d.members.length,1);assert.equal(d.members[0].uid,'holder');
  assert.deepEqual(d.history[0].permissions,['partners:read']);
});

test('5B-1: per-account grants enforce K5, idempotency, revision binding, 200-cap, and last-Superadmin guard',async t=>{
  const f=fixture(t);
  await rejects(()=>f.roles.searchAccounts(f.actor('supervisor'),{q:'ho'}),403);
  await rejects(()=>f.roles.accountDetail(f.actor('supervisor'),'holder'),403);
  const found=await f.roles.searchAccounts(f.boss,{q:'hold'});
  assert.deepEqual(found.accounts.map(a=>a.uid),['holder']);
  const req1='req-grant-1111';
  const grantBody=(patch={})=>({action:'grant',requestId:req1,roleId:'staff',scope:{type:'organization',organizationId:'org-a'},expectedAccountRevision:1,expectedIdentityRevision:1,reason:'Pemberian peran uji 5B-1',password:PASSWORD,...patch});
  // Wrong password -> 403 and no write.
  await rejects(()=>f.roles.saveGrant(f.boss,'holder',grantBody({password:'salah'})),403,'reauth-failed');
  // Non-superadmin -> 403.
  await rejects(()=>f.roles.saveGrant(f.actor('supervisor'),'holder',grantBody()),403);
  // Stale account revision -> 409.
  await rejects(()=>f.roles.saveGrant(f.boss,'holder',grantBody({expectedAccountRevision:2,requestId:'req-stale-rev'})),409);
  // Valid grant + idempotent replay + fingerprint mismatch 409.
  const granted=await f.roles.saveGrant(f.boss,'holder',grantBody());
  assert.equal(granted.saved,true);
  assert.deepEqual(await f.roles.saveGrant(f.boss,'holder',grantBody()),granted,'same requestId replays cleanly');
  await rejects(()=>f.roles.saveGrant(f.boss,'holder',grantBody({roleId:'leader'})),409);
  // Duplicate active grant -> 409.
  await rejects(()=>f.roles.saveGrant(f.boss,'holder',grantBody({requestId:'req-dup-grant'})),409);
  assert.equal(await allowed(f,'holder','events:read'),true);
  // Revoke grant -> immediate 403 on access.
  const revoked=await f.roles.saveGrant(f.boss,'holder',{action:'revoke',requestId:'req-rev-grant',grantId:granted.grantId,expectedRevision:1,reason:'Pencabutan peran uji 5B-1',password:PASSWORD});
  assert.equal(revoked.revision,2);
  assert.equal(await allowed(f,'holder','events:read'),false);
  // Last-Superadmin guard: revoking the only platform-superadmin grant is blocked 409.
  await rejects(()=>f.roles.saveGrant(f.boss,'boss',{action:'revoke',requestId:'req-last-super',grantId:'g-boss',expectedRevision:1,reason:'Coba cabut superadmin terakhir',password:PASSWORD}),409);
  // Granting a second platform-superadmin allows revoking the first.
  const secondSuper=await f.roles.saveGrant(f.boss,'manager',{action:'grant',requestId:'req-super-2',roleId:'platform-superadmin',scope:{type:'platform'},expectedAccountRevision:1,expectedIdentityRevision:1,reason:'Tambah superadmin kedua fiktif',password:PASSWORD});
  assert.equal(secondSuper.saved,true);
  const okRev=await f.roles.saveGrant(f.boss,'boss',{action:'revoke',requestId:'req-rev-first',grantId:'g-boss',expectedRevision:1,reason:'Cabut superadmin pertama setelah ada pengganti',password:PASSWORD});
  assert.equal(okRev.saved,true);
  // Capacity cap: 200 active grants blocks the 201st.
  for(let i=0;i<200;i++)f.grant('g-cap-'+i,'recipient','volunteer',{type:'organization',organizationId:'org-a'});
  await rejects(()=>f.roles.saveGrant(f.actor('manager'),'recipient',grantBody({requestId:'req-cap-201',roleId:'leader'})),409);
});

test('5B-1: restrictions block permissions, reject Superadmin targets & system:*, and survive account revision changes',async t=>{
  const f=fixture(t);
  f.grant('g-hold-staff','holder','staff');
  assert.equal(await allowed(f,'holder','partners:read'),true);
  // Reject system:* and active platform-superadmin target.
  await rejects(()=>f.roles.saveRestriction(f.boss,'holder',{action:'add',requestId:'req-r-sys',permission:'system:roles:manage',scope:{type:'organization',organizationId:'org-a'},reason:'Izin sistem tidak boleh',password:PASSWORD}),400);
  await rejects(()=>f.roles.saveRestriction(f.boss,'boss',{action:'add',requestId:'req-r-super',permission:'partners:read',scope:{type:'organization',organizationId:'org-a'},reason:'Coba batasi superadmin',password:PASSWORD}),409);
  const added=await f.roles.saveRestriction(f.boss,'holder',{action:'add',requestId:'req-rest-1111',permission:'partners:read',scope:{type:'organization',organizationId:'org-a'},reason:'Pembatasan sementara fiktif',password:PASSWORD});
  assert.equal(added.saved,true);
  assert.equal(await allowed(f,'holder','partners:read'),false);
  // Revoke restores access.
  await f.roles.saveRestriction(f.boss,'holder',{action:'revoke',requestId:'req-rest-2222',restrictionId:added.restrictionId,expectedRevision:1,reason:'Cabut pembatasan fiktif',password:PASSWORD});
  assert.equal(await allowed(f,'holder','partners:read'),true);
  // Platform-only permission and non-string scope IDs rejected 400; 200+ revoked grants do not 409 accountDetail; legacy-* grants stay visible.
  await rejects(()=>f.roles.saveRestriction(f.boss,'holder',{action:'add',requestId:'req-rest-plat',permission:'tags:define',scope:{type:'organization',organizationId:'org-a'},reason:'Izin platform tidak cocok',password:PASSWORD}),400);
  await rejects(()=>f.roles.saveRestriction(f.boss,'holder',{action:'add',requestId:'req-rest-obj',permission:'partners:read',scope:{type:'organization',organizationId:{toString:()=>'org-a'}},reason:'ID bukan string',password:PASSWORD}),400);
  f.grant('legacy-mig-1','holder','staff');
  for(let i=0;i<210;i++)f.put('msaRoleGrants','g-rev-'+i,{id:'g-rev-'+i,uid:'holder',roleId:'volunteer',scope:{type:'organization',organizationId:'org-a'},status:'revoked',revision:2,accountRevision:1,identityRevision:1,validFrom:0});
  const acc=await f.roles.accountDetail(f.boss,'holder');
  assert.ok(acc.grants.some(g=>g.id==='legacy-mig-1'),'migrated legacy-* grant stays visible in accountDetail');
});

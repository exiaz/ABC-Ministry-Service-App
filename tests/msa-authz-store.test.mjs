import test from 'node:test';
import assert from 'node:assert/strict';
import {accountDutyLimit,createMsaCore,coreRoles,coreMembershipId,authProvider} from '../backend/msa-core.mjs';
import {createMsaEvents} from '../backend/msa-events.mjs';
import {loadSnapshot,m3Enabled} from '../backend/msa-authz-store.mjs';
import {evaluate,permissionCatalog,systemRoles} from '../backend/msa-authz.mjs';
import {createMsaAccess} from '../backend/msa-access.mjs';
import {NOW,DAY,legacyFixture,resource} from './fixtures/msa-authz.mjs';

function environment(t){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_STAGE8','ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1','ABC_MSA_AUTHZ_M3'];
  const old=keys.map(k=>process.env[k]);
  keys.forEach(k=>process.env[k]='1');delete process.env.ABC_MSA_AUTHZ_M3; // these tests cover the M2 path even when the shell sets M3
  t.after(()=>keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];}));
}
function runtime(f=legacyFixture(),{legacy=false,namespace='test-authz-store'}={}){
  const rows=new Map(),reads=[],writes=[],put=(collection,key,row)=>rows.set(collection+'/'+key,structuredClone(row));
  const uid=f.actor.uid,org=f.organizations[0].id,key=coreMembershipId(org,uid);
  if(legacy){
    put('adminAccounts',uid,{uid,state:'active',revision:f.actor.accountRevision});
    put('msaLegacyUsernameLinks',uid,{uid,state:'active',revision:f.actor.identityRevision,identity:{state:'verified'}});
  }else put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:f.actor.accountRevision,identity:{state:'verified',revision:f.actor.identityRevision},category:'staff'});
  put('msaCoreOrganizations',org,f.organizations[0]);put('msaCoreMemberships',key,f.memberships[0]);put('msaEventGrants',key,f.eventGrants[0]);
  const root={id:namespace,collection:name=>({doc:id=>({path:name+'/'+id,id})})};
  const tx={get:async ref=>{reads.push(ref.path);const row=rows.get(ref.path);return {exists:row!==undefined,data:()=>structuredClone(row)};},getAll:async(...refs)=>Promise.all(refs.map(ref=>tx.get(ref))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>writes.push([ref.path,row])};
  const providerCalls=[],providerDisabled=new Set();
  const db={runTransaction:async fn=>fn(tx)},auth={getUser:async uid=>{providerCalls.push(uid);return {uid,disabled:providerDisabled.has(uid)};}};
  let ticks=0;
  const now=()=>{ticks++;return NOW;};
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now}),events=createMsaEvents({db,root,auth,core,now});
  const actor={uid,revision:f.actor.accountRevision,check:async()=>true};
  return withQueries({rows,reads,writes,root,tx,core,events,actor,org,key,now,ticks:()=>ticks,providerCalls,providerDisabled,auth});
}
async function outcome(fn){
  try{return {value:await fn()};}catch(e){if(e.status!==403&&e.status!==503)throw e;return {status:e.status,message:e.message};}
}
async function parity(r,action,event=false){
  const invoke=()=>event?r.events.authority.access(r.tx,r.actor,r.org,action):r.core.authority.member(r.tx,r.actor,r.org,action);
  delete process.env.ABC_MSA_AUTHZ;const before=await outcome(invoke);
  process.env.ABC_MSA_AUTHZ='1';const after=await outcome(invoke);
  assert.deepEqual(after,before,JSON.stringify(action));
  return after;
}

test('Stage 8 loader and wired member preserve real legacy decisions and return/error contracts',async t=>{
  environment(t);
  for(const role of ['owner','manager','viewer'])for(const change of ['active','stale-account','stale-identity','revoked','wrong-owner','inactive-org']){
    const f=legacyFixture(role);f.organizations[0].ownerUid=f.actor.uid;
    if(change==='stale-account')f.memberships[0].accountRevision--;
    if(change==='stale-identity')f.memberships[0].identityRevision--;
    if(change==='revoked')f.memberships[0].status='revoked';
    if(change==='wrong-owner')f.organizations[0].ownerUid='fictional-other';
    if(change==='inactive-org')f.organizations[0].status='inactive';
    const r=runtime(f);
    for(const permission of [...coreRoles.owner,'events:read']){
      const old=await parity(r,permission);
      const snapshot=await loadSnapshot(r.tx,{root:r.root,actor:r.actor,organizationId:r.org,subject:r.core.authority.subject,now:r.now});
      assert.equal(evaluate({...snapshot.input,permission}).allowed,!!old.value,role+' '+change+' '+permission);
    }
  }
});

test('Stage 9 read/edit/publish/PIC, stale membership revisions, calendar and OR actions preserve legacy access',async t=>{
  environment(t);
  for(const calendar of [false,true])for(const permissions of [['events:read'],['events:create','events:edit'],['events:publish','events:cancel','events:calendar:read'],['events:pic'],['events:read','events:pic'],['events:read','unknown'],['events:read','events:read'],[]])for(const patch of [{},{membershipRevision:3},{accountRevision:1},{identityRevision:1},{status:'revoked'},{organizationId:'other-org'}]){
    process.env.ABC_MSA_STAGE9B1=calendar?'1':'0';
    const f=legacyFixture('viewer',permissions);Object.assign(f.eventGrants[0],patch);
    const r=runtime(f);
    for(const action of ['events:read','events:create','events:edit','events:publish','events:cancel','events:calendar:read','events:pic',['events:read','events:calendar:read'],['events:pic','events:edit'],[]])await parity(r,action,true);
    const snapshot=await loadSnapshot(r.tx,{root:r.root,actor:r.actor,organizationId:r.org,subject:r.core.authority.subject,now:r.now,eventGrants:true,calendar});
    assert.equal(evaluate({...snapshot.input,permission:'events:pic'}).allowed,false);
    assert.equal(snapshot.input.assignments.length,0);
  }
});

test('loader uses caller transaction, one clock read, authoritative category and no new collections or cache',async t=>{
  environment(t);const r=runtime();
  const args={root:r.root,actor:{...r.actor,category:'volunteer'},organizationId:r.org,subject:r.core.authority.subject,now:r.now,eventGrants:true};
  const snapshot=await loadSnapshot(r.tx,args);
  assert.equal(r.ticks(),1);assert.equal(snapshot.input.now,NOW);assert.equal(snapshot.input.actor.category,'staff');
  assert.deepEqual(snapshot.s,{uid:r.actor.uid,accountRevision:2,identityRevision:3});
  assert.equal(evaluate({...snapshot.input,permission:'events:read'}).allowed,true);
  r.rows.get('msaEventGrants/'+r.key).status='revoked';
  const second=await loadSnapshot(r.tx,args);
  assert.equal(r.ticks(),2);assert.equal(evaluate({...second.input,permission:'events:read'}).allowed,false);
  assert.equal(evaluate({...snapshot.input,permission:'events:read'}).allowed,true);
  assert.deepEqual(new Set(r.reads.map(path=>path.split('/')[0])),new Set(['msaAccounts','adminAccounts','msaLegacyUsernameLinks','msaCoreOrganizations','msaCoreMemberships','msaEventGrants']));
  assert.equal(r.writes.length,0);
});

test('legacy linked identities, account gates and session checks retain original errors',async t=>{
  environment(t);
  for(const legacy of [false,true])for(const change of ['active','session','provider','account','identity','collision']){
    const r=runtime(legacyFixture(),{legacy});
    if(change==='session')r.actor.revision--;
    if(change==='provider')r.actor.check=async()=>false;
    if(change==='account')r.rows.get((legacy?'adminAccounts/':'msaAccounts/')+r.actor.uid).state='suspended';
    if(change==='identity'){
      const account=r.rows.get((legacy?'msaLegacyUsernameLinks/':'msaAccounts/')+r.actor.uid);account.identity.state='unverified';
    }
    if(change==='collision')r.rows.set((legacy?'msaAccounts/':'adminAccounts/')+r.actor.uid,{uid:r.actor.uid});
    await parity(r,'organization:read');await parity(r,'events:read',true);
  }
});

test('flag off avoids loader reads and namespace gates remain closed',async t=>{
  environment(t);const r=runtime();
  delete process.env.ABC_MSA_AUTHZ;
  await r.core.authority.member(r.tx,r.actor,r.org,'organization:read');
  assert.equal(r.ticks(),0);assert.equal(r.reads.filter(path=>path==='msaAccounts/'+r.actor.uid).length,1);
  const external=runtime(legacyFixture(),{namespace:'outside-test'});
  const result=await parity(external,'organization:read');assert.equal(result.status,503);assert.deepEqual(external.reads,[]);
});

test('existing mutate reauthorizes in the same transaction before any write',async t=>{
  environment(t);
  for(const flag of ['0','1']){
    process.env.ABC_MSA_AUTHZ=flag;
    const r=runtime(legacyFixture('manager')),baseGet=r.tx.get;let reads=0;
    r.tx.get=async ref=>{
      // Simulate a revoked source at the second authorization, after program preparation.
      if(ref.path==='msaCorePrograms/fictional-new')r.rows.get('msaCoreMemberships/'+r.key).status='revoked';
      if(ref.path==='msaCoreMemberships/'+r.key)reads++;
      return baseGet(ref);
    };
    const result=await outcome(()=>r.core.saveProgram(r.actor,r.org,'fictional-new',{name:'Program fiktif',description:'',status:'active',requestId:'12345678-1234-4234-8234-123456789012',expectedRevision:0,reason:'Uji fiktif',confirmed:true}));
    assert.equal(result.status,403);assert.equal(reads,2);assert.equal(r.writes.length,0);
  }
});

// ---- 1F / M3: koleksi izin baru, saklar adapter dan Superadmin absolut ----
function m3env(t,values={}){
  const all={ABC_MSA_AUTHZ:'1',ABC_MSA_STAGE8:'1',ABC_MSA_STAGE9A:'1',ABC_MSA_STAGE9B1:'1',ABC_MSA_AUTHZ_M3:'1',...values};
  const keys=[...new Set([...Object.keys(all),'ABC_MSA_AUTHZ_LEGACY_OFF'])],old=keys.map(k=>process.env[k]);
  keys.forEach(k=>{if(all[k]===undefined)delete process.env[k];else process.env[k]=all[k];});
  t.after(()=>keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];}));
}
// Adds query support (where/limit) to the in-memory store; reads of single documents are unchanged.
function withQueries(r){
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>query(name,[...filters,[k,v]],max),limit:n=>query(name,filters,n)});
  r.root.collection=name=>query(name);
  const base=r.tx.get;
  r.tx.get=async ref=>{
    if(ref.path)return base(ref);
    r.reads.push(ref.name);
    const found=[...r.rows].filter(([k,row])=>k.startsWith(ref.name+'/')&&ref.filters.every(([f,v])=>row[f]===v)).slice(0,ref.max);
    return {size:found.length,docs:found.map(([k,row])=>({id:k.slice(ref.name.length+1),data:()=>structuredClone(row)}))};
  };
  return r;
}
const put=(r,name,key,row)=>r.rows.set(name+'/'+key,structuredClone(row));
const gdoc=(patch={})=>({id:'new-grant',uid:'fictional-user',roleId:'staff',scope:{type:'organization',organizationId:'fictional-org'},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,...patch});
const snap=(r,options={})=>loadSnapshot(r.tx,{root:r.root,actor:r.actor,organizationId:r.org,subject:r.core.authority.subject,now:r.now,...options});
const can=async(r,permission,options)=>evaluate({...(await snap(r,options)).input,permission}).allowed;
const account=(r,uid,category='supervisor')=>put(r,'msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:2,identity:{state:'verified',revision:3},category});
const superRow=(patch={})=>gdoc({id:'super-grant',roleId:'platform-superadmin',scope:{type:'platform'},...patch});

test('2C active tags come from bound organization rows and live catalog, never account or request arrays',async t=>{
  m3env(t);const r=withQueries(runtime());
  put(r,'msaRoleGrants','new-grant',gdoc());
  r.rows.get('msaAccounts/'+r.actor.uid).tags=['fulltimer'];
  assert.equal(await can(r,'divisions:manage'),false);
  put(r,'msaTags','fulltimer',{status:'active',revision:1});
  const tag={uid:r.actor.uid,tagId:'fulltimer',organizationId:r.org,status:'active',accountRevision:2,revision:1};
  put(r,'msaAccountTags','fulltimer-user',tag);assert.equal(await can(r,'divisions:manage'),true);
  for(const patch of [{status:'revoked'},{accountRevision:1},{organizationId:'other'},{revision:0}]){
    put(r,'msaAccountTags','fulltimer-user',{...tag,...patch});assert.equal(await can(r,'divisions:manage'),false);
  }
  put(r,'msaAccountTags','fulltimer-user',tag);put(r,'msaTags','fulltimer',{status:'archived',revision:2});assert.equal(await can(r,'divisions:manage'),false);
});

test('M3 switch off: new collections are neither read nor used, and ABC_MSA_AUTHZ_LEGACY_OFF is ignored',async t=>{
  m3env(t,{ABC_MSA_AUTHZ_M3:undefined,ABC_MSA_AUTHZ_LEGACY_OFF:'memberships,eventGrants'});
  const r=withQueries(runtime());
  put(r,'msaRoleGrants','g1',gdoc());put(r,'msaRestrictions','r1',{id:'r1',uid:'fictional-user',permission:'organization:read',scope:{type:'organization',organizationId:'fictional-org'},status:'active'});
  const withRows=await snap(r,{eventGrants:true,calendar:true});
  const plain=withQueries(runtime()),baseline=await snap(plain,{eventGrants:true,calendar:true});
  assert.deepEqual(withRows.input,baseline.input);
  assert.equal(r.reads.some(name=>/^msa(RoleGrants|Assignments|Restrictions|Roles)/.test(name)),false);
  assert.equal(await can(r,'events:create'),false);assert.equal(await can(r,'organization:read'),true);
  // The switch needs the authorization flag and a test namespace as well.
  assert.equal(m3Enabled({id:'test-x'}),false);
  process.env.ABC_MSA_AUTHZ_M3='1';assert.equal(m3Enabled({id:'test-x'}),true);assert.equal(m3Enabled({id:'outside-test'}),false);
  delete process.env.ABC_MSA_AUTHZ;assert.equal(m3Enabled({id:'test-x'}),false);
});

test('M3 on without rows keeps every decision identical to the legacy-only loader',async t=>{
  m3env(t);const r=withQueries(runtime(legacyFixture('manager',['events:read','events:edit','events:calendar:read'])));
  const on=await snap(r,{eventGrants:true,calendar:true}),onBase=await snap(r);
  process.env.ABC_MSA_AUTHZ_M3='0';
  const off=await snap(r,{eventGrants:true,calendar:true}),offBase=await snap(r);
  for(const [a,b] of [[on,off],[onBase,offBase]])for(const permission of Object.keys(permissionCatalog))assert.equal(evaluate({...a.input,permission}).allowed,evaluate({...b.input,permission}).allowed,permission);
});

test('new grants allow; revoked, expired and revision-stale grants do not; archived or reserved roles never apply',async t=>{
  m3env(t);const r=withQueries(runtime());
  assert.equal(await can(r,'events:create'),false);
  put(r,'msaRoleGrants','new-grant',gdoc());
  assert.equal(await can(r,'events:create'),true);
  for(const patch of [{status:'revoked'},{validUntil:NOW},{accountRevision:1},{identityRevision:1},{uid:'fictional-other'},{validFrom:NOW+1}]){
    put(r,'msaRoleGrants','new-grant',gdoc(patch));
    assert.equal(await can(r,'events:create'),false,JSON.stringify(patch));
  }
  // Custom role from msaRoles: active applies, archived does not.
  const role={label:'Pemeriksa fiktif',kind:'custom',status:'active',permissions:['events:create'],allowedScopes:['organization']};
  put(r,'msaRoleGrants','new-grant',gdoc({roleId:'fictional-custom'}));
  assert.equal(await can(r,'events:create'),false);
  put(r,'msaRoles','fictional-custom',role);assert.equal(await can(r,'events:create'),true);
  put(r,'msaRoles','fictional-custom',{...role,status:'archived'});assert.equal(await can(r,'events:create'),false);
  // Stored documents cannot shadow the virtual legacy IDs.
  put(r,'msaRoles','fictional-custom',role);put(r,'msaRoleGrants','new-grant',gdoc({status:'revoked'}));
  put(r,'msaRoles','stage8-role-0',role);put(r,'msaRoleGrants','stage8-fake',gdoc({id:'stage8-fake',roleId:'stage8-role-0'}));
  assert.equal(await can(r,'events:create'),false);
});

test('restrictions beat grants and stay in force after reactivation (R3); absolute Superadmin beats restrictions',async t=>{
  m3env(t);const r=withQueries(runtime());
  put(r,'msaRoleGrants','new-grant',gdoc());
  const restriction={id:'r1',uid:'fictional-user',permission:'events:create',scope:{type:'organization',organizationId:'fictional-org'},status:'active',reason:'Uji fiktif',revision:1,accountRevision:1,identityRevision:1,validFrom:0};
  put(r,'msaRestrictions','r1',restriction);
  assert.equal(await can(r,'events:create'),false,'pembatasan dengan revisi basi tetap berlaku');
  assert.equal(await can(r,'events:edit'),true);
  put(r,'msaRestrictions','r1',{...restriction,status:'revoked'});assert.equal(await can(r,'events:create'),true);
  put(r,'msaRestrictions','r1',{...restriction,validUntil:NOW});assert.equal(await can(r,'events:create'),true);
  put(r,'msaRestrictions','r1',restriction);
  put(r,'msaRoleGrants','super-grant',superRow());
  assert.equal(await can(r,'events:create'),true);assert.equal(await can(r,'system:roles:manage'),true);
  put(r,'msaRoleGrants','super-grant',superRow({validUntil:NOW+DAY}));
  assert.equal(await can(r,'events:create'),false,'Superadmin dengan masa berlaku tidak absolut');
});

test('2D store loads program PIC grantor with no program deadline and inherits its event rights',async t=>{
  m3env(t);const r=withQueries(runtime()),event=resource();
  account(r,'fictional-supervisor');
  put(r,'msaRoleGrants','program-source',gdoc({id:'program-source',uid:'fictional-supervisor',roleId:'supervisor',scope:{type:'program',organizationId:event.organizationId,programId:event.programId}}));
  put(r,'msaAssignments','program-pic',{id:'program-pic',uid:'fictional-user',type:'program-pic',resource:{type:'program',id:event.programId,organizationId:event.organizationId},scope:{type:'resource',resourceType:'program',id:event.programId,organizationId:event.organizationId},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,validUntil:NOW+1000,authority:'delegated',grantorUid:'fictional-supervisor',grantorSourceIds:['program-source']});
  const decide=async()=>evaluate({...(await snap(r,{providerCheck:async()=>true})).input,resource:event,permission:'events:edit'}).allowed;
  assert.equal(await decide(),true);assert.equal(await can(r,'events:edit'),false);
  r.rows.get('msaRoleGrants/program-source').status='revoked';assert.equal(await decide(),false);
});

test('assignments load with their grantor; a grantor who loses rights ends the assignment (§12.2)',async t=>{
  m3env(t);const r=withQueries(runtime()),event=resource();
  const evaluateEvent=async options=>evaluate({...(await snap(r,options)).input,resource:event,permission:'events:edit'}).allowed;
  put(r,'msaRoles','supervisor-test',{id:'supervisor-test',label:'Supervisor uji',kind:'custom',status:'active',permissions:[...systemRoles.supervisor.permissions],allowedScopes:['organization']});
  const grantor=patch=>put(r,'msaRoleGrants','supervisor-source',gdoc({id:'supervisor-source',uid:'fictional-supervisor',roleId:'supervisor-test',...patch}));
  account(r,'fictional-supervisor');grantor({});
  put(r,'msaAssignments','pic-1',{id:'pic-1',uid:'fictional-user',type:'event-pic',resource:{type:'event',id:event.id,organizationId:event.organizationId},scope:{type:'resource',resourceType:'event',id:event.id,organizationId:event.organizationId},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,validUntil:NOW+1000,authority:'delegated',grantorUid:'fictional-supervisor',grantorSourceIds:['supervisor-source']});
  assert.equal(await can(r,'events:edit'),false,'sumber daya organisasi tidak dicakup penugasan event');
  assert.equal(await evaluateEvent({}),false,'tanpa verifikasi penyedia pemberi dianggap tidak aktif');
  assert.equal(await evaluateEvent({providerCheck:async()=>false}),false);
  assert.equal(await evaluateEvent({providerCheck:async()=>true}),true);
  grantor({status:'revoked'});assert.equal(await evaluateEvent({providerCheck:async()=>true}),false);
  grantor({accountRevision:1});assert.equal(await evaluateEvent({providerCheck:async()=>true}),false);
  grantor({});assert.equal(await evaluateEvent({providerCheck:async()=>true}),true);
  r.rows.get('msaAccounts/fictional-supervisor').state='suspended';
  assert.equal(await evaluateEvent({providerCheck:async()=>true}),false);
});

test('1G: wired member/access forward the Auth-provider check; delegated assignment follows the grantor provider state',async t=>{
  m3env(t);const r=withQueries(runtime()),event=resource(),provider=authProvider(r.auth);
  account(r,'fictional-supervisor');
  put(r,'msaRoles','supervisor-test',{id:'supervisor-test',label:'Supervisor uji',kind:'custom',status:'active',permissions:[...systemRoles.supervisor.permissions],allowedScopes:['organization']});
  put(r,'msaRoleGrants','supervisor-source',gdoc({id:'supervisor-source',uid:'fictional-supervisor',roleId:'supervisor-test'}));
  put(r,'msaAssignments','pic-1',{id:'pic-1',uid:'fictional-user',type:'event-pic',resource:{type:'event',id:event.id,organizationId:event.organizationId},scope:{type:'resource',resourceType:'event',id:event.id,organizationId:event.organizationId},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,validUntil:NOW+1000,authority:'delegated',grantorUid:'fictional-supervisor',grantorSourceIds:['supervisor-source']});
  const decide=async()=>evaluate({...(await snap(r,{providerCheck:provider})).input,resource:event,permission:'events:edit'}).allowed;
  assert.equal(await decide(),true,'pemberi aktif di penyedia');
  r.providerDisabled.add('fictional-supervisor');
  assert.equal(await decide(),false,'pemberi nonaktif di penyedia');
  r.providerDisabled.delete('fictional-supervisor');
  // Provider outcomes: unknown Auth user counts as inactive; other errors propagate.
  assert.equal(await authProvider({getUser:async()=>{throw Object.assign(Error('x'),{code:'auth/user-not-found'});}})('u'),false);
  await assert.rejects(()=>authProvider({getUser:async()=>{throw Object.assign(Error('x'),{code:'auth/internal-error'});}})('u'),/x/);
  // The real wiring calls the provider for the grantor (it fails closed without one).
  r.providerCalls.length=0;
  await r.core.authority.member(r.tx,r.actor,r.org,'organization:read');
  assert.ok(r.providerCalls.includes('fictional-supervisor'),'core.member meneruskan providerCheck');
  r.providerCalls.length=0;
  await r.events.authority.access(r.tx,r.actor,r.org,'events:read');
  assert.ok(r.providerCalls.includes('fictional-supervisor'),'events.access meneruskan providerCheck');
});

test('per-UID query limit is 200 (1,000 for duties) and fails explicitly with 409 instead of truncating',async t=>{
  m3env(t);
  for(const [name,limit] of [['msaRoleGrants',200],['msaAssignments',accountDutyLimit],['msaRestrictions',200]]){
    const r=withQueries(runtime());
    for(let i=0;i<limit;i++)put(r,name,'row-'+i,gdoc({id:'row-'+i}));
    await snap(r);
    put(r,name,'row-'+limit,gdoc({id:'row-'+limit}));
    await assert.rejects(()=>snap(r),e=>e.status===409,name);
  }
});

test('legacy adapters switch off per collection only when M3 is on; replacement grants keep access',async t=>{
  m3env(t,{ABC_MSA_AUTHZ_LEGACY_OFF:'memberships'});
  let r=withQueries(runtime());
  assert.equal(await can(r,'organization:read'),false,'adapter keanggotaan mati');
  assert.equal(await can(r,'events:read',{eventGrants:true}),true,'adapter grant event tetap hidup');
  put(r,'msaRoleGrants','org-viewer',gdoc({id:'org-viewer',roleId:'org-viewer'}));
  assert.equal(await can(r,'organization:read'),true);
  process.env.ABC_MSA_AUTHZ_LEGACY_OFF='eventGrants';r=withQueries(runtime());
  assert.equal(await can(r,'events:read',{eventGrants:true}),false);assert.equal(await can(r,'organization:read'),true);
  process.env.ABC_MSA_AUTHZ_LEGACY_OFF='calendar';r=withQueries(runtime(legacyFixture('viewer',['events:calendar:read'])));
  assert.equal(await can(r,'events:calendar:read',{eventGrants:true,calendar:true}),false,'grant dengan izin kalender gugur bila adapter kalender mati');
  process.env.ABC_MSA_AUTHZ_LEGACY_OFF='';
  assert.equal(await can(r,'events:calendar:read',{eventGrants:true,calendar:true}),true);
});

function accessRuntime(){
  const r=withQueries(runtime()),owner={uid:'fictional-super',revision:2,check:async()=>true};
  account(r,owner.uid,'staff');put(r,'msaCoreOrganizations',r.org,{...r.rows.get('msaCoreOrganizations/'+r.org),name:'Organisasi Fiktif'});
  const auth={getUser:async uid=>({uid,disabled:false})},accounts={authorizeManager:async(tx,a)=>{if(a.uid!==owner.uid)throw Object.assign(Error('Ditolak'),{status:403});}};
  const access=createMsaAccess({db:{runTransaction:async fn=>fn(r.tx)},root:r.root,auth,core:r.core,accounts,now:()=>NOW});
  return {...r,owner,access};
}

test('inspector: absolute Superadmin only with a valid platform-superadmin grant, never from A1 authority alone',async t=>{
  m3env(t);const r=accessRuntime(),inspect=uid=>r.access.inspect(r.owner,uid,r.org);
  const a1Only=await inspect(r.owner.uid);
  assert.equal(a1Only.superadmin,false);assert.equal(a1Only.permissions.find(p=>p.code==='system:access:inspect').decision,'denied');
  put(r,'msaRoleGrants','super-grant',superRow({uid:r.owner.uid}));
  const absolute=await inspect(r.owner.uid);
  assert.equal(absolute.superadmin,true);
  for(const row of absolute.permissions){
    const planned=permissionCatalog[row.code].status==='planned';
    assert.equal(row.decision,planned?'denied':'allowed',row.code);
    if(!planned)assert.deepEqual(row.reasons,[{kind:'superadmin',text:'Superadmin absolut; pembatasan tidak berlaku.'}],row.code);
  }
  put(r,'msaRestrictions','r1',{id:'r1',uid:r.owner.uid,permission:'events:read',scope:{type:'organization',organizationId:r.org},status:'active',reason:'Uji fiktif'});
  assert.equal((await inspect(r.owner.uid)).permissions.find(p=>p.code==='events:read').decision,'allowed');
  for(const patch of [{status:'revoked'},{validUntil:NOW+DAY},{accountRevision:1}]){
    put(r,'msaRoleGrants','super-grant',superRow({uid:r.owner.uid,...patch}));
    assert.equal((await inspect(r.owner.uid)).superadmin,false,JSON.stringify(patch));
  }
  // A non-Superadmin target is unaffected by the owner's grant.
  put(r,'msaRoleGrants','super-grant',superRow({uid:r.owner.uid}));
  assert.equal((await inspect(r.actor.uid)).superadmin,false);
});

test('inspector texts for new-model sources follow the 1D contract',async t=>{
  m3env(t);const r=accessRuntime();
  put(r,'msaRoles','fictional-custom',{label:'Pemeriksa fiktif',kind:'custom',status:'active',permissions:['events:create'],allowedScopes:['organization','program']});
  put(r,'msaRoleGrants','new-grant',gdoc({roleId:'fictional-custom'}));
  const row=async()=>(await r.access.inspect(r.owner,r.actor.uid,r.org)).permissions.find(p=>p.code==='events:create');
  assert.deepEqual((await row()).reasons,[{kind:'grant',text:'Pemberian: Pemeriksa fiktif · organisasi Organisasi Fiktif'}]);
  put(r,'msaRestrictions','r1',{id:'r1',uid:r.actor.uid,permission:'events:create',scope:{type:'organization',organizationId:r.org},status:'active',reason:'Uji fiktif'});
  const denied=await row();
  assert.equal(denied.decision,'denied');assert.deepEqual(denied.reasons,[{kind:'restricted',text:'Dibatasi: Uji fiktif'}]);
});

// ---- 2E: PIC program membaca/membuat/mengubah pelayanan di programnya saja ----
const picRow=(r,patch={})=>({id:'pic',uid:r.actor.uid,type:'program-pic',resource:{type:'program',id:'program-a',organizationId:r.org},scope:{type:'resource',resourceType:'program',id:'program-a',organizationId:r.org},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,validUntil:NOW+1000,authority:'superadmin',grantorUid:'fictional-superadmin',...patch});
function picRuntime(t,values){
  m3env(t,values);const r=withQueries(runtime()),db={runTransaction:async fn=>fn(r.tx)};
  // Layanan dibangun ulang: koleksi event diambil saat konstruksi, sedangkan dukungan query baru dipasang setelah runtime().
  r.core=createMsaCore({db,root:r.root,auth:r.auth,assertEnabled:()=>{},now:r.now});r.events=createMsaEvents({db,root:r.root,auth:r.auth,core:r.core,now:r.now});
  // Akun hanya punya penugasan program-pic: tanpa keanggotaan atau pemberian event lama.
  r.rows.delete('msaCoreMemberships/'+r.key);r.rows.delete('msaEventGrants/'+r.key);
  for(const id of ['program-a','program-b'])put(r,'msaCorePrograms',id,{id,organizationId:r.org,name:'Program '+id.slice(-1).toUpperCase(),status:'active'});
  for(const [id,programId] of [['event-a','program-a'],['event-b','program-b'],['event-none',null]])put(r,'msaServiceEvents',id,{id,organizationId:r.org,programId,name:'Pelayanan '+id,startDate:'2026-12-01',startAt:NOW,status:'draft',revision:1});
  put(r,'msaAssignments','pic',picRow(r));
  r.allowed=async(action,ctx)=>{try{await r.events.authority.access(r.tx,r.actor,r.org,action,ctx);return true;}catch(e){if(e.status!==403)throw e;return false;}};
  return r;
}

test('2E access: program PIC passes only for its own program events; publish, cancel, assignments and other programs stay denied',async t=>{
  const r=picRuntime(t),ok=r.allowed;
  for(const action of ['events:read','events:edit'])assert.equal(await ok(action,{eventId:'event-a'}),true,action);
  assert.equal(await ok(['events:read','events:calendar:read'],{eventId:'event-a'}),true,'OR-aksi kalender');
  assert.equal(await ok('events:create',{eventId:'new-a',programId:'program-a',create:true}),true);
  assert.equal(await ok('events:read'),false,'tanpa konteks tetap jalur organisasi');
  for(const eventId of ['event-b','event-none','ghost'])assert.equal(await ok('events:read',{eventId}),false,eventId);
  assert.equal(await ok('events:edit',{eventId:'event-none'}),false);
  assert.equal(await ok('events:create',{eventId:'new-b',programId:'program-b',create:true}),false,'buat di program lain');
  assert.equal(await ok('events:create',{eventId:'new-n',programId:null,create:true}),false,'buat tanpa program');
  assert.equal(await ok('events:create',{eventId:'new-a',programId:'program-a'}),false,'event belum ada tanpa tanda buat');
  assert.equal(await ok('events:edit',{programId:'program-b'}),false,'target pindah ke program lain');
  assert.equal(await ok('events:edit',{programId:'program-a'}),true);
  for(const action of ['events:publish','events:cancel','assignments:manage','events:calendar:read'])assert.equal(await ok(action,{eventId:'event-a'}),false,action);
  assert.equal(await ok('events:read',{eventId:'event-a',programId:'program-b'}),true,'programId klien diabaikan untuk event yang ada');
  const v=await r.events.authority.access(r.tx,r.actor,r.org,'events:read',{eventId:'event-a'});
  assert.deepEqual(v.g.permissions,['events:read','events:create','events:edit']);
});

test('2E access: expiry, revocation, other organization, missing assignment, inactive program and switches fail closed',async t=>{
  const r=picRuntime(t),ok=r.allowed,row=()=>r.rows.get('msaAssignments/pic'),read=()=>ok('events:read',{eventId:'event-a'});
  assert.equal(await read(),true);
  row().validUntil=NOW;assert.equal(await read(),false,'kedaluwarsa');
  row().validUntil=NOW+1000;row().status='revoked';assert.equal(await read(),false,'dicabut');
  row().status='active';row().accountRevision=1;assert.equal(await read(),false,'revisi akun basi');
  row().accountRevision=2;row().resource.organizationId='other-org';assert.equal(await read(),false,'organisasi lain');
  row().resource.organizationId=r.org;r.rows.get('msaCorePrograms/program-a').status='inactive';assert.equal(await read(),false,'program tidak aktif');
  r.rows.get('msaCorePrograms/program-a').status='active';r.rows.get('msaServiceEvents/event-a').organizationId='other-org';assert.equal(await read(),false,'event organisasi lain');
  r.rows.get('msaServiceEvents/event-a').organizationId=r.org;assert.equal(await read(),true);
  r.rows.delete('msaAssignments/pic');assert.equal(await read(),false,'tanpa penugasan');
  put(r,'msaAssignments','pic',picRow(r,{type:'event-pic',resource:{type:'event',id:'event-a',organizationId:r.org},scope:{type:'resource',resourceType:'event',id:'event-a',organizationId:r.org}}));
  assert.equal(await read(),true,'PIC pelayanan membaca pelayanannya');r.rows.get('msaServiceEvents/event-b').programId='program-a';
  assert.equal(await ok('events:read',{eventId:'event-b'}),false,'penugasan event-pic tidak melebar ke pelayanan lain di program yang sama');
  put(r,'msaAssignments','pic',picRow(r));assert.equal(await read(),true);
  delete process.env.ABC_MSA_AUTHZ_M3;assert.equal(await read(),false,'saklar M3 mati');
});

test('2E list, options, catalog and detail show a program PIC only its own program',async t=>{
  const r=picRuntime(t);
  assert.deepEqual((await r.events.list(r.actor,r.org,{})).events.map(e=>e.id),['event-a']);
  await assert.rejects(()=>r.events.list(r.actor,'other-org',{}),e=>e.status===403);
  assert.deepEqual((await r.events.options(r.actor,r.org)).programs,[{id:'program-a',name:'Program A'}]);
  assert.deepEqual((await r.events.catalog(r.actor)).organizations.map(o=>({id:o.id,permissions:o.permissions})),[{id:r.org,permissions:['events:read','events:create','events:edit']}]);
  assert.equal((await r.events.detail(r.actor,r.org,'event-a')).event.id,'event-a');
  for(const id of ['event-b','event-none'])await assert.rejects(()=>r.events.detail(r.actor,r.org,id),e=>e.status===403,id);
  r.rows.get('msaAssignments/pic').validUntil=NOW;
  await assert.rejects(()=>r.events.list(r.actor,r.org,{}),e=>e.status===403);
  assert.deepEqual((await r.events.catalog(r.actor)).organizations,[]);
});

// User decision 23 Dec 2026: PIC, team and division of one event open that event; only the PIC edits it.
const eventRow=(r,type,eventId='event-a',patch={})=>picRow(r,{type,resource:{type:'event',id:eventId,organizationId:r.org},scope:{type:'resource',resourceType:'event',id:eventId,organizationId:r.org},...patch});
test('event duties: PIC reads and edits, team and division only read, and only the assigned event',async t=>{
  for(const type of ['event-pic','event-team','event-division']){
    const r=picRuntime(t),ok=r.allowed,pic=type==='event-pic';put(r,'msaAssignments','pic',eventRow(r,type));r.rows.get('msaServiceEvents/event-b').programId='program-a';
    assert.equal(await ok('events:read',{eventId:'event-a'}),true,type);assert.equal(await ok(['events:read','events:calendar:read'],{eventId:'event-a'}),true,type);
    assert.equal(await ok('events:edit',{eventId:'event-a'}),pic,type);
    for(const eventId of ['event-b','event-none','ghost'])for(const action of ['events:read','events:edit'])assert.equal(await ok(action,{eventId}),false,type+eventId);
    for(const action of ['events:publish','events:cancel','events:create','assignments:manage','events:pic'])assert.equal(await ok(action,{eventId:'event-a'}),false,type+action);
    for(const ctx of [undefined,{programId:'program-a'},{programId:null},{eventId:'new',programId:'program-a',create:true}])assert.equal(await ok('events:edit',ctx),false,type+JSON.stringify(ctx));
    const list=(await r.events.list(r.actor,r.org,{})).events;assert.deepEqual(list.map(e=>e.id),['event-a']);assert.equal('partnerId' in list[0],pic,'editor fields only for the PIC');
    const detail=await r.events.detail(r.actor,r.org,'event-a');assert.equal('partnerId' in detail.event,pic);await assert.rejects(()=>r.events.detail(r.actor,r.org,'event-b'),e=>e.status===403);
    assert.deepEqual((await r.events.catalog(r.actor)).organizations.map(o=>[o.id,o.permissions]),[[r.org,pic?['events:read','events:edit']:['events:read']]]);
    const options=await r.events.options(r.actor,r.org);assert.deepEqual(options.programs.map(p=>p.id),['program-a']);
    await assert.rejects(()=>r.events.readableRows(r.tx,r.actor,r.org,[]),e=>e.status===403,'the history recap stays closed');
    for(const patch of [{validUntil:NOW},{status:'revoked'},{accountRevision:1}]){put(r,'msaAssignments','pic',eventRow(r,type,'event-a',patch));assert.equal(await ok('events:read',{eventId:'event-a'}),false,JSON.stringify(patch));await assert.rejects(()=>r.events.list(r.actor,r.org,{}),e=>e.status===403);}
  }
});

test('event duties: names of possible PICs go to an editor only; mixed duties keep their own rights',async t=>{
  const r=picRuntime(t),member={id:'someone'};put(r,'msaCoreMemberships','someone',{...member,organizationId:r.org,uid:'other'});
  let reads=0;const get=r.tx.get;r.tx.get=async ref=>{if(ref.path==='msaCoreMemberships/someone')reads++;return get(ref);};
  put(r,'msaAssignments','pic',eventRow(r,'event-team'));await r.events.options(r.actor,r.org);assert.equal(reads,0);
  put(r,'msaAssignments','pic-b',{...eventRow(r,'event-pic','event-b'),id:'pic-b'});await r.events.options(r.actor,r.org);assert.ok(reads>0);
  assert.equal(await r.allowed('events:edit',{eventId:'event-a'}),false);assert.equal(await r.allowed('events:edit',{eventId:'event-b'}),true);
  assert.deepEqual((await r.events.list(r.actor,r.org,{})).events.map(e=>[e.id,'partnerId' in e]),[['event-a',false],['event-b',true]]);
});

test('2E profile shows the events module for an active program PIC only',async t=>{
  m3env(t);const r=accessRuntime(),access=createMsaAccess({db:{runTransaction:async fn=>fn(r.tx)},root:r.root,auth:{getUser:async uid=>({uid,disabled:false})},core:r.core,accounts:{authorizeManager:async()=>{throw Object.assign(Error('Ditolak'),{status:403});}},now:()=>NOW,events:true,calendar:true});
  r.rows.delete('msaCoreMemberships/'+r.key);r.rows.delete('msaEventGrants/'+r.key);
  put(r,'msaCorePrograms','program-a',{id:'program-a',organizationId:r.org,name:'Program A',status:'active'});
  assert.deepEqual((await access.profile(r.actor)).organizations,[]);
  put(r,'msaAssignments','pic',picRow(r));
  assert.deepEqual((await access.profile(r.actor)).organizations.map(o=>[o.id,o.modules.map(m=>m.href)]),[[r.org,['/msa-events.html','/msa-recap.html']]]);
  put(r,'msaServiceEvents','event-a',{id:'event-a',organizationId:r.org,programId:'program-a',name:'Pelayanan A',startAt:NOW,status:'published'});put(r,'msaAssignments','pic',eventRow(r,'event-team'));
  const [own]=(await access.profile(r.actor)).organizations;assert.deepEqual(own.modules.map(m=>m.href),['/msa-events.html'],'a team member gets no recap');
  assert.deepEqual(own.assignments.map(a=>[a.label,a.href]),[['Tim Pelayanan A','/msa-events.html#organization='+r.org+'&event=event-a']]);
  r.rows.get('msaAssignments/pic').validUntil=NOW;assert.deepEqual((await access.profile(r.actor)).organizations,[]);
});

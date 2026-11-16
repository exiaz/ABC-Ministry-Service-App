import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaCore,coreRoles,coreMembershipId} from '../backend/msa-core.mjs';
import {createMsaEvents} from '../backend/msa-events.mjs';
import {loadSnapshot} from '../backend/msa-authz-store.mjs';
import {evaluate} from '../backend/msa-authz.mjs';
import {NOW,legacyFixture} from './fixtures/msa-authz.mjs';

function environment(t){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_STAGE8','ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1'];
  const old=keys.map(k=>process.env[k]);
  keys.forEach(k=>process.env[k]='1');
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
  const db={runTransaction:async fn=>fn(tx)},auth={getUser:async uid=>({uid,disabled:false})};
  let ticks=0;
  const now=()=>{ticks++;return NOW;};
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now}),events=createMsaEvents({db,root,auth,core,now});
  const actor={uid,revision:f.actor.accountRevision,check:async()=>true};
  return {rows,reads,writes,root,tx,core,events,actor,org,key,now,ticks:()=>ticks};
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

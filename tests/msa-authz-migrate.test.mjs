import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaCore,coreMembershipId} from '../backend/msa-core.mjs';
import {evaluate} from '../backend/msa-authz.mjs';
import {loadSnapshot} from '../backend/msa-authz-store.mjs';
import {migrateAuthz,migrationId,migrationRoleId} from '../backend/msa-authz-migrate.mjs';
import {NOW,legacyFixture,resource} from './fixtures/msa-authz.mjs';

function environment(t,values={}){
  const all={FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',ABC_MSA_AUTHZ:'1',ABC_MSA_AUTHZ_M3:'1',...values};
  const keys=Object.keys(all),old=keys.map(k=>process.env[k]);
  keys.forEach(k=>{if(all[k]===undefined)delete process.env[k];else process.env[k]=all[k];});
  t.after(()=>keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];}));
}
// Firestore rejects undefined field values; mimic that so migration documents stay valid.
const assertDefined=(value,path='')=>{
  if(value===undefined)throw Error('Nilai undefined tidak boleh ditulis: '+path);
  if(value&&typeof value==='object')Object.entries(value).forEach(([k,v])=>assertDefined(v,path+'/'+k));
};
// In-memory transactional store: writes apply at commit and a read after a write inside one transaction is an error (Firestore rule).
function memory(namespace='test-authz-migrate'){
  const rows=new Map();
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>query(name,[...filters,[k,v]],max),limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)};
  const db={async runTransaction(fn){
    const writes=[];
    const tx={
      get:async ref=>{
        if(writes.length)throw Error('Baca setelah tulis dalam satu transaksi.');
        if(ref.path){const row=rows.get(ref.path);return {exists:row!==undefined,data:()=>structuredClone(row)};}
        const found=[...rows].filter(([k,row])=>k.startsWith(ref.name+'/')&&ref.filters.every(([f,v])=>row[f]===v)).slice(0,ref.max);
        return {size:found.length,docs:found.map(([k,row])=>({id:k.slice(ref.name.length+1),data:()=>structuredClone(row)}))};
      },
      create:(ref,row)=>{assertDefined(row,ref.path);if(rows.has(ref.path)||writes.some(w=>w[0]===ref.path))throw Error('Dokumen sudah ada: '+ref.path);writes.push([ref.path,structuredClone(row)]);},
      set:(ref,row)=>{assertDefined(row,ref.path);writes.push([ref.path,structuredClone(row)]);}
    };
    tx.getAll=async(...refs)=>Promise.all(refs.map(ref=>tx.get(ref)));
    const value=await fn(tx);
    for(const [path,row] of writes)rows.set(path,row);
    return value;
  }};
  const auth={getUser:async uid=>({uid,disabled:false})};
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW});
  const put=(name,key,row)=>rows.set(name+'/'+key,structuredClone(row));
  const under=prefix=>[...rows].filter(([k])=>k.startsWith(prefix+'/')).map(([k,row])=>[k.slice(prefix.length+1),row]);
  return {rows,db,root,core,put,under};
}
function seed(f=legacyFixture(),namespace){
  const m=memory(namespace),uid=f.actor.uid,org=f.organizations[0].id,key=coreMembershipId(org,uid);
  m.put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:f.actor.accountRevision,identity:{state:'verified',revision:f.actor.identityRevision},category:'staff'});
  m.put('msaCoreOrganizations',org,f.organizations[0]);m.put('msaCoreMemberships',key,f.memberships[0]);m.put('msaEventGrants',key,f.eventGrants[0]);
  m.put('msaServiceEvents',f.picEvents[0].id,f.picEvents[0]);m.put('msaCorePrograms',resource().program.id,resource().program);
  const run=(options={})=>migrateAuthz({db:m.db,root:m.root,subject:m.core.authority.subject,now:()=>NOW,reason:'Migrasi uji fiktif',calendar:true,...options});
  return {...m,f,uid,org,key,run};
}
const migratedCount=r=>r.under('msaRoleGrants').length+r.under('msaAssignments').length+r.under('msaRoles').length;
const written=result=>result.written.role+result.written.grant+result.written.assignment+result.written.superadmin;

test('migration refuses non-emulator or non-test namespaces and invalid input',async t=>{
  environment(t);
  const r=seed();
  await assert.rejects(()=>r.run({reason:''}),e=>e.status===400);
  await assert.rejects(()=>r.run({superadmins:['uid-1','uid-1']}),e=>e.status===400);
  await assert.rejects(()=>r.run({superadmins:['bad uid']}),e=>e.status===400);
  assert.equal(migratedCount(r),0);
  delete process.env.FIRESTORE_EMULATOR_HOST;
  await assert.rejects(()=>r.run(),e=>e.status===503);
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
  const outside=seed(legacyFixture(),'production');
  await assert.rejects(()=>outside.run(),e=>e.status===503);
  assert.equal(migratedCount(outside),0);
  assert.equal(outside.under('msaAuthzAudit').length,0);
});

test('Stage 8/9 fixtures migrate with deterministic IDs, audit and an empty reconciliation',async t=>{
  environment(t);
  for(const role of ['owner','manager','viewer'])for(const permissions of [['events:read'],['events:create','events:edit'],['events:publish','events:cancel','events:calendar:read'],['events:pic'],['events:read','events:pic'],['events:read','events:edit','events:pic']]){
    const f=legacyFixture(role,permissions);f.organizations[0].ownerUid=f.actor.uid;
    const r=seed(f),result=await r.run(),label=role+' '+permissions;
    assert.deepEqual(result.reconciliation.differences,[],label);
    assert.deepEqual(result.reconciliation.before,{msaRoles:0,msaRoleGrants:0,msaAssignments:0},label);
    assert.deepEqual(result.reconciliation.after,{msaRoles:result.written.role,msaRoleGrants:result.written.grant,msaAssignments:result.written.assignment},label);
    assert.ok(result.written.grant>=1,label);
    for(const [id,doc] of r.under('msaRoleGrants')){
      assert.equal(id,migrationId(doc.uid,doc.roleId,doc.scope),label);
      assert.equal(doc.source,'migration');assert.equal(doc.status,'active');assert.equal(doc.revision,1);
      assert.equal(doc.accountRevision,2);assert.equal(doc.identityRevision,3);assert.equal(doc.reason,'Migrasi uji fiktif');assert.equal(Object.hasOwn(doc,'validUntil'),false);
      assert.ok(r.rows.has('msaRoles/'+doc.roleId),'peran tersedia');
    }
    for(const [id,doc] of r.under('msaRoles')){assert.equal(id,migrationRoleId(doc.permissions));assert.equal(doc.kind,'custom');assert.equal(doc.source,'migration');}
    for(const [id,doc] of r.under('msaAssignments')){assert.equal(id,migrationId(doc.uid,doc.type,doc.resource));assert.equal(doc.package,'legacy-read');assert.equal(doc.authority,'legacy');assert.equal(doc.source,'migration');}
    // One audit entry per written document, in the same transaction, with before=null for creations.
    const audit=r.under('msaAuthzAudit').map(([,a])=>a);
    assert.equal(audit.length,written(result),label);
    assert.ok(audit.every(a=>a.before===null&&a.reason==='Migrasi uji fiktif'&&a.actorUid==='migration-script'&&a.at===NOW&&r.rows.has(a.target.collection+'/'+a.target.id)),label);
    if(permissions.includes('events:read')&&permissions.includes('events:pic'))assert.equal(result.written.assignment,1,label+' PIC legacy-read');
    else assert.equal(result.written.assignment,0,label);
  }
});

test('migration is idempotent: a second run writes nothing and adds no audit',async t=>{
  environment(t);
  const r=seed(legacyFixture('viewer',['events:read','events:pic'])),first=await r.run();
  assert.ok(written(first)>=3);
  const snapshot=structuredClone([...r.rows]),second=await r.run();
  assert.equal(written(second),0);assert.equal(second.refreshed,0);assert.ok(second.unchanged>=written(first));
  assert.deepEqual([...r.rows],snapshot);
  assert.deepEqual(second.reconciliation.before,second.reconciliation.after);assert.deepEqual(second.reconciliation.differences,[]);
});

test('revoked, stale or non-bound legacy sources are never migrated; revoked migrated grants are not revived',async t=>{
  environment(t);
  for(const change of ['revoked','stale-account','stale-identity','revoked-grant-only']){
    const r=seed(legacyFixture('viewer',['events:read','events:pic'])),g=r.rows.get('msaEventGrants/'+r.key),m=r.rows.get('msaCoreMemberships/'+r.key);
    if(change==='revoked'){g.status='revoked';m.status='revoked';}
    if(change==='stale-account'){g.accountRevision--;m.accountRevision--;}
    if(change==='stale-identity'){g.identityRevision--;m.identityRevision--;}
    if(change==='revoked-grant-only')g.status='revoked';
    const result=await r.run();
    assert.deepEqual(result.reconciliation.differences,[],change);
    if(change==='revoked-grant-only'){
      // The Stage 8 membership still migrates; the revoked event grant and everything derived from it does not.
      assert.equal(result.written.assignment,0);
      assert.ok(result.written.grant>=1);
      assert.equal(r.under('msaRoleGrants').some(([,doc])=>doc.legacySourceId?.startsWith('stage9-')),false);
    }else assert.equal(written(result),0,change);
  }
  // A grant revoked in the new model stays revoked, and the reconciliation reports the divergence.
  const r=seed(legacyFixture('viewer',['events:read'])),first=await r.run();
  const [[id,doc]]=r.under('msaRoleGrants').filter(([,d])=>d.legacySourceId.startsWith('stage9-'));
  r.rows.set('msaRoleGrants/'+id,{...doc,status:'revoked'});
  const again=await r.run();
  assert.equal(r.rows.get('msaRoleGrants/'+id).status,'revoked');
  assert.ok(again.skipped.some(s=>s.id===id&&/dicabut/.test(s.reason)));
  assert.ok(again.reconciliation.differences.some(d=>d.permission==='events:read'&&d.legacy===true&&d.migrated===false));
  assert.ok(first.written.grant>=1);
});

test('account reactivation: stale legacy docs keep both paths denied; re-bound legacy docs refresh the migrated grant with audit',async t=>{
  environment(t);
  const r=seed(legacyFixture('viewer',['events:read'])),first=await r.run();
  assert.equal(first.written.grant,2);
  r.rows.get('msaAccounts/'+r.uid).revision=3;
  const stale=await r.run();
  assert.equal(written(stale),0);assert.equal(stale.refreshed,0);assert.deepEqual(stale.reconciliation.differences,[]);
  for(const [,doc] of r.under('msaRoleGrants'))assert.equal(doc.accountRevision,2);
  // Legacy sources are re-issued against the new revision; migration refreshes the same documents instead of duplicating them.
  for(const name of ['msaCoreMemberships','msaEventGrants']){const row=r.rows.get(name+'/'+r.key);row.accountRevision=3;}
  const ids=r.under('msaRoleGrants').map(([id])=>id).sort();
  const refreshed=await r.run();
  assert.equal(refreshed.refreshed,2);assert.equal(written(refreshed),0);assert.deepEqual(refreshed.reconciliation.differences,[]);
  assert.deepEqual(r.under('msaRoleGrants').map(([id])=>id).sort(),ids);
  for(const [,doc] of r.under('msaRoleGrants')){assert.equal(doc.accountRevision,3);assert.equal(doc.revision,2);}
  const audit=r.under('msaAuthzAudit').map(([,a])=>a).filter(a=>a.operation==='migrate-grant-refresh');
  assert.equal(audit.length,2);assert.ok(audit.every(a=>a.before.accountRevision===2&&a.after.accountRevision===3));
});

test('superadmins option: only explicit A1 Superadmin UIDs become platform-superadmin, without validUntil',async t=>{
  environment(t);
  const r=seed(legacyFixture('viewer',['events:read']));
  const a1=uid=>r.put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:2,identity:{state:'verified',revision:3},category:'staff',roles:[{id:'a1-super-'+uid,status:'active',role:'superadmin',scope:{organizationId:null}}]});
  a1('fictional-super-a');a1('fictional-super-b');
  r.put('msaAccounts','fictional-plain',{uid:'fictional-plain',state:'active',provisioning:'ready',revision:2,identity:{state:'verified',revision:3},category:'staff',roles:[]});
  const result=await r.run({superadmins:['fictional-super-a','fictional-plain','fictional-missing']});
  assert.equal(result.written.superadmin,1);
  assert.deepEqual(result.skipped.map(s=>s.uid).sort(),['fictional-missing','fictional-plain']);
  const supers=r.under('msaRoleGrants').filter(([,d])=>d.roleId==='platform-superadmin');
  assert.equal(supers.length,1);
  const [[id,doc]]=supers;
  assert.equal(id,migrationId('fictional-super-a','platform-superadmin',{type:'platform'}));
  assert.equal(doc.uid,'fictional-super-a');assert.deepEqual(doc.scope,{type:'platform'});assert.equal(Object.hasOwn(doc,'validUntil'),false);assert.equal(doc.source,'migration');
  assert.deepEqual(result.reconciliation.differences,[],'rekonsiliasi tidak membandingkan Superadmin');
  const again=await r.run({superadmins:['fictional-super-a']});
  assert.equal(written(again),0);assert.equal(again.refreshed,0);
  // The new loader turns exactly that grant into absolute Superadmin; the other A1 Superadmin is not promoted.
  const decide=async uid=>{
    const actor={uid,revision:2,check:async()=>true};
    const tx={get:ref=>readRef(r,ref),getAll:(...refs)=>Promise.all(refs.map(ref=>readRef(r,ref)))};
    const snap=await loadSnapshot(tx,{root:r.root,actor,organizationId:r.org,subject:r.core.authority.subject,now:()=>NOW});
    return evaluate({...snap.input,permission:'system:roles:manage'}).allowed;
  };
  assert.equal(await decide('fictional-super-a'),true);
  assert.equal(await decide('fictional-super-b'),false);
});

// Read-only transaction shim for loader checks.
async function readRef(r,ref){
  if(ref.path){const row=r.rows.get(ref.path);return {exists:row!==undefined,data:()=>structuredClone(row)};}
  const found=[...r.rows].filter(([k,row])=>k.startsWith(ref.name+'/')&&ref.filters.every(([f,v])=>row[f]===v)).slice(0,ref.max);
  return {size:found.length,docs:found.map(([k,row])=>({id:k.slice(ref.name.length+1),data:()=>structuredClone(row)}))};
}

test('migration stops with 409 when a legacy collection exceeds the pilot limit',async t=>{
  environment(t);
  const r=seed();
  for(let i=0;i<201;i++)r.put('msaCoreMemberships','extra-'+i,{uid:'fictional-extra-'+i,organizationId:r.org,status:'active'});
  await assert.rejects(()=>r.run(),e=>e.status===409);
  assert.equal(migratedCount(r),0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaStories} from '../backend/msa-stories.mjs';
import {createRosterServer} from '../backend/server.mjs';

function fixture(t,{namespace='test-stories',role='org-manager',category='staff'}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='1');
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.equal(op,'==');return query(name,[...filters,[k,v]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want])=>v[field]===want)).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{assert.ok(!data.has(ref.path));writes.push([ref.path,row]);}};
    const result=await fn(tx);for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }};
  put('msaAccounts','user',{uid:'user',state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category});
  for(const org of ['org-a','org-b'])put('msaCoreOrganizations',org,{id:org,status:'active',revision:1,ownerUid:'owner'});
  put('msaRoleGrants','grant',{id:'grant',uid:'user',roleId:role,scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}});
  return {data,put,actor:{uid:'user',revision:1,check:async()=>true},api:createMsaStories({db,root,auth,core})};
}
const value=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan data fiktif',confirmed:true,title:'Cerita Fiktif',audience:'children',language:'id',durationMinutes:20,format:'Panggung boneka',status:'active',...patch});
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);

test('stories: create, list, update, archive and restore keep a stable id and audit trail',async t=>{
  const {api:a,actor:u,data}=fixture(t);
  const made=await a.create(u,'org-a',value());assert.equal(made.revision,1);assert.match(made.id,/^story-[0-9a-f]{24}$/);
  await a.save(u,'org-a',made.id,value({expectedRevision:1,title:'Judul Baru',theme:'Kasih',equipmentNote:'Dua boneka',durationMinutes:null}));
  const list=(await a.list(u,'org-a')).stories;assert.equal(list.length,1);assert.equal(list[0].title,'Judul Baru');assert.equal(list[0].durationMinutes,null);assert.equal(list[0].id,made.id);
  await a.save(u,'org-a',made.id,value({expectedRevision:2,title:'Judul Baru',status:'archived'}));
  assert.equal((await a.list(u,'org-a')).stories[0].status,'archived');assert.equal((await a.list(u,'org-a',{status:'active'})).stories.length,0);assert.equal((await a.list(u,'org-a',{status:'archived'})).stories.length,1);
  await a.save(u,'org-a',made.id,value({expectedRevision:3,title:'Judul Baru'}));assert.equal((await a.list(u,'org-a',{status:'active'})).stories.length,1);
  assert.equal([...data.keys()].filter(k=>k.startsWith('msaStoryAudit/')).length,4);
});

test('stories: validation, stale revision, replay and unknown id',async t=>{
  const {api:a,actor:u,data}=fixture(t);
  await rejects(()=>a.create(u,'org-a',value({title:' '})),400);await rejects(()=>a.create(u,'org-a',value({title:undefined})),400);
  await rejects(()=>a.create(u,'org-a',value({audience:'teen'})),400);
  for(const d of [0,601,1.5,'20'])await rejects(()=>a.create(u,'org-a',value({durationMinutes:d})),400);
  await rejects(()=>a.create(u,'org-a',value({extra:1})),400);await rejects(()=>a.create(u,'org-a',value({expectedRevision:1})),400);
  assert.equal([...data.keys()].some(k=>k.startsWith('msaStories/')),false);
  const v=value(),first=await a.create(u,'org-a',v);assert.deepEqual(await a.create(u,'org-a',v),first);assert.equal((await a.list(u,'org-a')).stories.length,1);
  await rejects(()=>a.create(u,'org-a',{...v,title:'Lain'}),409);
  await rejects(()=>a.save(u,'org-a',first.id,value({expectedRevision:0})),409);
  await rejects(()=>a.save(u,'org-a','story-missing',value({expectedRevision:0})),404);
});

test('stories: volunteer, read-only role and other organization are denied',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,made=await a.create(u,'org-a',value());
  await rejects(()=>a.list(u,'org-b'),403);await rejects(()=>a.create(u,'org-b',value()),403);await rejects(()=>a.save(u,'org-b',made.id,value({expectedRevision:1})),403);
  f.data.get('msaRoleGrants/grant').roleId='org-viewer';await rejects(()=>a.list(u,'org-a'),403);await rejects(()=>a.create(u,'org-a',value()),403);
  f.data.get('msaRoleGrants/grant').roleId='volunteer';await rejects(()=>a.list(u,'org-a'),403);await rejects(()=>a.create(u,'org-a',value()),403);
  for(const role of ['supervisor','staff']){f.data.get('msaRoleGrants/grant').roleId=role;assert.equal((await a.list(u,'org-a')).stories.length,1);}
});

test('stories: fail closed gates and 200 cap',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  process.env.ABC_MSA_AUTHZ_M3='0';await rejects(()=>a.list(u,'org-a'),503);process.env.ABC_MSA_AUTHZ_M3='1';
  const outside=fixture(t,{namespace:'operational'});await rejects(()=>outside.api.list(outside.actor,'org-a'),503);
  for(let n=0;n<200;n++)f.put('msaStories','s'+n,{id:'s'+n,organizationId:'org-a',title:'Fiktif '+n,audience:'family',status:'active',revision:1});
  assert.equal((await a.list(u,'org-a')).stories.length,200);await rejects(()=>a.create(u,'org-a',value()),409);
});

test('stories HTTP router: list, create, update; no delete; duplicate filters rejected',async t=>{
  const f=fixture(t),authentication={authorize:async()=>({kind:'unauthenticated'}),a1:{stories:f.api,authorize:async()=>({uid:'user',revision:1})}};
  const server=createRosterServer({adminAuthentication:authentication});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/api/stage9a/organizations/org-a/stories';
  const post=(url,v)=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(v)});
  const made=await (await post(base,value())).json();assert.equal(made.revision,1);
  assert.equal((await post(base+'/'+made.id,value({expectedRevision:1,title:'Baru'}))).status,200);
  assert.equal((await (await fetch(base)).json()).stories[0].title,'Baru');
  assert.equal((await fetch(base+'?status=active&status=archived')).status,400);
  assert.equal((await fetch(base+'/'+made.id,{method:'DELETE',headers:{Origin:origin}})).status,405);
  process.env.ABC_MSA_AUTHZ='0';assert.equal((await fetch(base)).status,503);
});

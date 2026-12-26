import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaPartners} from '../backend/msa-partners.mjs';
import {createRosterServer} from '../backend/server.mjs';
import {createMsaAccess} from '../backend/msa-access.mjs';
import {createMsaAuthentication} from '../backend/msa-auth.mjs';

function fixture(t,{namespace='test-partners',role='org-manager',category='staff'}={}){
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
  put('msaRoleGrants','grant',{id:'grant',uid:'user',roleId:role,scope:role==='platform-superadmin'?{type:'platform'}:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}}),actor={uid:'user',revision:1,check:async()=>true};
  return {data,put,actor,db,root,auth,core,api:createMsaPartners({db,root,auth,core})};
}
const value=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan data fiktif',confirmed:true,name:'Gereja Fiktif',kind:'church',area:'Kota Fiktif',status:'active',...patch});
const contact=(patch={})=>value({kind:undefined,area:undefined,name:'Kontak Fiktif',role:'Penghubung',whatsapp:'+628123450000',email:'fiktif@example.test',primary:true,...patch});
const contactValue=patch=>{const v=contact(patch);delete v.kind;delete v.area;return v;};
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);

test('partners: tenant isolation, safe views, soft duplicates, history survives archival and revision/idempotency',async t=>{
  const f=fixture(t),v=value(),a=f.api,u=f.actor;
  assert.equal((await a.save(u,'org-a','p1',v)).revision,1);
  assert.deepEqual(await a.save(u,'org-a','p1',v),{updated:true,id:'p1',revision:1,duplicates:[]});
  await rejects(()=>a.save(u,'org-a','p2',{...v,name:'Nama lain'}),409);
  assert.equal((await a.save(u,'org-a','p2',value({name:'GEREJA FIKTIF!!!'}))).duplicates[0].id,'p1');
  await rejects(()=>a.list(u,'org-b'),403);await rejects(()=>a.detail(u,'org-b','p1'),403);
  f.put('msaServiceEvents','event',{id:'event',organizationId:'org-a',partnerId:'p1',name:'Pelayanan Fiktif',startDate:'2026-11-16',status:'published',email:'hidden@example.test'});
  f.data.get('msaPartners/p1').whatsapp='hidden';
  await a.saveContact(u,'org-a','p1','c1',contactValue());
  const listing=await a.list(u,'org-a',{kind:'church',q:'gereja',area:'fiktif',status:'active'});
  assert.equal(listing.activeCount,2);assert.equal(listing.partners[0].serviceCount,1);assert.ok(!JSON.stringify(listing).includes('hidden'));
  await a.save(u,'org-a','p1',value({expectedRevision:1,status:'archived'}));
  const detail=await a.detail(u,'org-a','p1');assert.equal(detail.history.length,1);assert.equal(detail.partner.lastServiceDate,'2026-11-16');assert.ok(!JSON.stringify(detail).includes('hidden'));
  // Neither a planned nor a cancelled service is the last service.
  const at=day=>Date.parse(day+'T03:00:00Z'),later=new Date(Date.now()+30*86400000).toISOString().slice(0,10);
  f.put('msaServiceEvents','rencana',{id:'rencana',organizationId:'org-a',partnerId:'p1',name:'Rencana Fiktif',startDate:later,startAt:at(later),status:'published'});
  f.put('msaServiceEvents','batal',{id:'batal',organizationId:'org-a',partnerId:'p1',name:'Batal Fiktif',startDate:'2026-11-20',startAt:at('2026-11-20'),status:'cancelled'});
  assert.deepEqual([(await a.detail(u,'org-a','p1')).partner,(await a.list(u,'org-a',{status:'archived'})).partners[0]].map(p=>[p.serviceCount,p.lastServiceDate]),[[3,'2026-11-16'],[3,'2026-11-16']]);
  assert.equal((await a.list(u,'org-a')).activeCount,1);
  await rejects(()=>a.save(u,'org-a','p1',value({expectedRevision:1})),409);
  await a.save(u,'org-a','p1',value({expectedRevision:2}));assert.equal((await a.detail(u,'org-a','p1')).partner.status,'active');
});

test('partner kinds: defaults seed idempotently; only platform authority mutates; used kinds archive without deletion',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  assert.equal((await a.kinds(u,'org-a')).kinds.length,5);assert.equal((await a.kinds(u,'org-a')).kinds.length,5);
  const kind=value({label:'Jenis Fiktif',order:10});delete kind.name;delete kind.kind;delete kind.area;
  await rejects(()=>a.saveKind(u,'org-a','custom',kind),403);
  f.data.get('msaRoleGrants/grant').roleId='platform-superadmin';f.data.get('msaRoleGrants/grant').scope={type:'platform'};
  await a.saveKind(u,'org-a','custom',kind);await a.save(u,'org-a','p1',value({kind:'custom'}));
  await a.saveKind(u,'org-a','custom',{...kind,requestId:randomUUID(),expectedRevision:1,status:'archived'});
  assert.equal((await a.kinds(u,'org-a')).kinds.length,6);assert.equal((await a.detail(u,'org-a','p1')).partner.kind,'custom');
  await rejects(()=>a.save(u,'org-a','p2',value({kind:'custom'})),409);
});

test('contacts: separate permission, category invariant, primary demotion and audits without values',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;await a.save(u,'org-a','p1',value());
  await a.saveContact(u,'org-a','p1','c1',contactValue());await a.saveContact(u,'org-a','p1','c2',contactValue({reason:'fiktif@example.test'}));
  const contacts=(await a.contacts(u,'org-a','p1')).contacts;assert.equal(contacts.filter(c=>c.primary).length,1);assert.equal(contacts.find(c=>c.id==='c1').revision,2);
  const audits=[...f.data].filter(([k,v])=>k.startsWith('msaPartnerAudit/')&&v.collection==='msaPartnerContacts');assert.equal(audits.length,3);
  for(const [,row] of audits){assert.ok(!JSON.stringify(row).includes('628123450000'));assert.ok(!JSON.stringify(row).includes('fiktif@example.test'));}
  f.data.get('msaAccounts/user').category='volunteer';await rejects(()=>a.contacts(u,'org-a','p1'),403);await rejects(()=>a.saveContact(u,'org-a','p1','c3',contactValue()),403);
  f.data.get('msaRoleGrants/grant').roleId='platform-superadmin';f.data.get('msaRoleGrants/grant').scope={type:'platform'};/* Lama: ditolak 403. Baru: Superadmin absolut (K1) boleh membaca kontak. */assert.ok(Array.isArray((await a.contacts(u,'org-a','p1')).contacts));
  f.data.get('msaAccounts/user').category='staff';f.data.get('msaRoleGrants/grant').roleId='org-viewer';f.data.get('msaRoleGrants/grant').scope={type:'organization',organizationId:'org-a'};await rejects(()=>a.contacts(u,'org-a','p1'),403);
});

test('partners: fail closed gates, 200 cap, strict validation and final authority recheck leave no partial writes',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  for(const k of ['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3']){process.env[k]='0';await rejects(()=>a.list(u,'org-a'),503);await rejects(()=>a.save(u,'org-a','p1',value()),503);process.env[k]='1';}
  const outside=fixture(t,{namespace:'operational'});await rejects(()=>outside.api.list(outside.actor,'org-a'),503);
  await rejects(()=>a.save(u,'org-a','p1',value({email:'leak@example.test'})),400);
  for(let n=0;n<200;n++)f.put('msaPartners','p'+n,{id:'p'+n,organizationId:'org-a',name:'Fiktif '+n,area:'Fiktif',status:'active'});
  assert.equal((await a.list(u,'org-a')).partners.length,200);
  f.put('msaPartners','p200',{id:'p200',organizationId:'org-a',name:'Fiktif 200',area:'Fiktif',status:'active'});
  await rejects(()=>a.list(u,'org-a'),409);await rejects(()=>a.save(u,'org-a','new',value()),409);
  f.data.clear();
  const g=fixture(t);let checks=0;g.actor.check=async()=>++checks<2;await rejects(()=>g.api.save(g.actor,'org-a','p1',value()),403);assert.equal(g.data.has('msaPartners/p1'),false);assert.equal([...g.data.keys()].some(k=>k.startsWith('msaPartnerAudit/')),false);
});

test('partner module appears only in an authorized organization profile; contact archival preserves its ID',async t=>{
  const f=fixture(t),access=createMsaAccess({...f,accounts:{authorizeManager:async()=>{throw Object.assign(Error('Ditolak'),{status:403});}}});
  let profile=await access.profile(f.actor);assert.ok(profile.organizations.find(o=>o.id==='org-a').modules.some(m=>m.href==='/msa-partners.html'));assert.equal(profile.organizations.some(o=>o.id==='org-b'),false);
  await f.api.save(f.actor,'org-a','p1',value());await f.api.saveContact(f.actor,'org-a','p1','c1',contactValue());
  await f.api.saveContact(f.actor,'org-a','p1','c1',contactValue({expectedRevision:1,status:'archived',primary:false}));
  assert.equal((await f.api.contacts(f.actor,'org-a','p1')).contacts[0].status,'archived');
  f.data.get('msaRoleGrants/grant').roleId='org-viewer';profile=await access.profile(f.actor);assert.equal(profile.organizations[0].modules.some(m=>m.href==='/msa-partners.html'),false);
});

test('partner contacts: PIC reads only contacts of its authoritative event and partner',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;await a.save(u,'org-a','p1',value());await a.save(u,'org-a','p2',value());await a.saveContact(u,'org-a','p1','c1',contactValue());
  const now=Date.now();f.put('msaServiceEvents','e1',{id:'e1',organizationId:'org-a',programId:null,partnerId:'p1',startAt:now});
  f.put('msaServiceEvents','e2',{id:'e2',organizationId:'org-a',programId:null,partnerId:'p1',startAt:now});
  f.put('msaAssignments','pic',{id:'pic',uid:'user',type:'event-pic',status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:now-1000,validUntil:now+100000,authority:'superadmin',grantorUid:'owner',resource:{type:'event',id:'e1',organizationId:'org-a'},scope:{type:'resource',resourceType:'event',id:'e1',organizationId:'org-a'}});
  f.data.delete('msaRoleGrants/grant');
  await rejects(()=>a.contacts(u,'org-a','p1'),403);
  assert.equal((await a.contacts(u,'org-a','p1',{eventId:'e1'})).contacts.length,1);
  await rejects(()=>a.contacts(u,'org-a','p2',{eventId:'e1'}),403);await rejects(()=>a.contacts(u,'org-a','p1',{eventId:'e2'}),403);
  f.data.get('msaAccounts/user').category='volunteer';await rejects(()=>a.contacts(u,'org-a','p1',{eventId:'e1'}),403);
});

test('partner HTTP router mounts on the Stage 9 listener, rejects duplicate filters and deletion, returns 503 when disabled',async t=>{
  const f=fixture(t),authentication={authorize:async()=>({kind:'unauthenticated'}),a1:{partners:f.api,authorize:async()=>({uid:'user',revision:1})}};
  const server=createRosterServer({adminAuthentication:authentication});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/api/stage9a/organizations/org-a/partners';
  const post=(url,v)=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(v)});
  assert.equal((await post(base+'/p1',value())).status,200);assert.equal((await fetch(base)).status,200);
  assert.equal((await fetch(base+'?q=one&q=two')).status,400);
  assert.equal((await fetch(base+'/p1',{method:'DELETE',headers:{Origin:origin}})).status,405);
  assert.equal((await fetch(origin+'/api/stage9a/partner-kinds?organizationId=org-a')).status,200);
  assert.equal((await fetch(origin+'/api/stage9a/partner-kinds/church?organizationId=org-a',{method:'DELETE',headers:{Origin:origin}})).status,405);
  process.env.ABC_MSA_AUTHZ='0';assert.equal((await fetch(base)).status,503);
});

test('authentication installs the lazy partner service only behind both flags',async t=>{
  const f=fixture(t),prior=process.env.ABC_MSA_A2_2;process.env.ABC_MSA_A2_2='1';t.after(()=>prior===undefined?delete process.env.ABC_MSA_A2_2:process.env.ABC_MSA_A2_2=prior);
  const create=()=>createMsaAuthentication({...f,config:{},registrationEnabled:true,assertLocal:()=>{}});
  const wired=create();t.after(()=>wired.close());assert.ok(wired.partners);assert.equal((await wired.partners.kinds(f.actor,'org-a')).kinds.length,5);
  process.env.ABC_MSA_AUTHZ_M3='0';const off=create();t.after(()=>off.close());assert.equal(off.partners,undefined);assert.throws(()=>wired.partners.enabled(),e=>e.status===503);
});

test('partners: more than 200 services keep the list, the counts and the history of one partner complete',async t=>{
  const f=fixture(t);await f.api.save(f.actor,'org-a','p1',value());
  for(let i=0;i<450;i++)f.put('msaServiceEvents','e'+i,{id:'e'+i,organizationId:'org-a',partnerId:i<250?'p1':null,name:'Pelayanan Fiktif',startDate:i===7?'2026-11-16':'2020-01-01',status:'draft'});
  const [row]=(await f.api.list(f.actor,'org-a')).partners;assert.deepEqual([row.serviceCount,row.lastServiceDate],[250,'2026-11-16']);
  const detail=await f.api.detail(f.actor,'org-a','p1');assert.deepEqual([detail.history.length,detail.history[0].id],[250,'e7']);
});

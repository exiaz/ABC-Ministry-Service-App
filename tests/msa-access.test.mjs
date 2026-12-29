import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {createMsaAccess,inspectPermissions} from '../backend/msa-access.mjs';
import {createPortalSessions} from '../backend/msa-portal-session.mjs';
import {createMsaCore,coreMembershipId,serviceLimit} from '../backend/msa-core.mjs';
import {createMsaEvents} from '../backend/msa-events.mjs';
import {createMsaAuthentication} from '../backend/msa-auth.mjs';
import {evaluate,permissionCatalog} from '../backend/msa-authz.mjs';
import {NOW,legacyFixture,context,grant,assignment} from './fixtures/msa-authz.mjs';

function environment(t){
  const values={ABC_MSA_AUTHZ:'1',ABC_MSA_A2_2:'1',ABC_MSA_STAGE8:'1',ABC_MSA_STAGE9A:'1',ABC_MSA_STAGE9B1:'1',ABC_FIRESTORE_NAMESPACE:'test-access'};
  const old={...process.env};Object.assign(process.env,values);
  t.after(()=>{for(const key of Object.keys(values)){if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key];}});
}
function runtime(){
  const f=legacyFixture(),data=new Map(),reads=[];let ticks=0,transactions=0;
  const put=(name,key,value)=>data.set(name+'/'+key,structuredClone(value));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:key=>({path:name+'/'+key}),where:(key,op,value)=>query(name,[...filters,[key,value]],max),limit:n=>query(name,filters,n)});
  const root={id:'test-access',collection:name=>query(name)};
  const tx={get:async ref=>{reads.push(ref.path??ref.name);if(ref.path)return {data:()=>structuredClone(data.get(ref.path))};const rows=[...data].filter(([key,row])=>key.startsWith(ref.name+'/')&&ref.filters.every(([k,v])=>row[k]===v)).slice(0,ref.max);return {size:rows.length,docs:rows.map(([,row])=>({data:()=>structuredClone(row)}))};},getAll:async(...refs)=>Promise.all(refs.map(ref=>tx.get(ref)))};
  const db={runTransaction:async fn=>{transactions++;return fn(tx);}},auth={getUser:async uid=>({uid,disabled:false})};
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW}),events=createMsaEvents({db,root,auth,core,now:()=>NOW});
  const actor={uid:f.actor.uid,revision:2,check:async()=>true},owner={uid:'fictional-super',revision:2,check:async()=>true};
  const accounts={authorizeManager:async(tx,a)=>{if(a.uid!==owner.uid||!await a.check())throw Object.assign(Error('Ditolak'),{status:403});}};
  for(const a of [actor,owner])put('msaAccounts',a.uid,{uid:a.uid,username:a.uid,fullName:'Nama Fiktif '+a.uid,category:'staff',state:'active',provisioning:'ready',revision:2,identity:{state:'verified',revision:3},email:'private@example.invalid',phone:'private'});
  put('msaCoreOrganizations',f.organizations[0].id,{...f.organizations[0],name:'Organisasi Fiktif'});
  put('msaCoreOrganizations','outside',{id:'outside',name:'Organisasi Lain',status:'active',ownerUid:owner.uid,revision:1});
  put('msaCoreOrganizations','inactive',{id:'inactive',name:'Organisasi Nonaktif',status:'inactive',ownerUid:owner.uid,revision:1});
  put('msaCoreMemberships',f.memberships[0].id,f.memberships[0]);put('msaEventGrants',coreMembershipId(f.organizations[0].id,actor.uid),f.eventGrants[0]);
  put('msaServiceEvents',f.picEvents[0].id,{...f.picEvents[0],programId:null,name:'Natal Fiktif'});
  const access=createMsaAccess({db,root,auth,core,accounts,events:true,calendar:true,now:()=>{ticks++;return NOW;}});
  return {access,actor,owner,core,events,data,put,tx,reads,root,auth,db,ticks:()=>ticks,transactions:()=>transactions};
}

test('authentication wires access after core/events/calendar and keeps disabled entrypoints unchanged',async t=>{
  environment(t);const r=runtime();let local=true;
  r.data.get('msaAccounts/'+r.actor.uid).roles=[];
  const create=(registrationEnabled=true)=>createMsaAuthentication({db:r.db,root:r.root,auth:r.auth,config:{},registrationEnabled,assertLocal:()=>{if(!local)throw Object.assign(Error('Local only'),{status:503});},now:()=>NOW});
  const wired=create();t.after(()=>wired.close());
  assert.ok(wired.core&&wired.events&&wired.calendar&&wired.access?.enabled());
  const profile=await wired.access.profile(r.actor);
  assert.equal(Object.hasOwn(profile,'role'),false);
  assert.deepEqual(profile.organizations.map(o=>o.id),['fictional-org']);
  assert.deepEqual(profile.organizations[0].modules.map(m=>m.href),['/msa-events.html','/msa-core.html']);
  r.data.get('msaAccounts/'+r.owner.uid).roles=[{role:'superadmin',status:'active',scope:{organizationId:null}}];
  assert.equal((await wired.access.search(r.owner,{q:'fi'})).accounts.length,2);
  assert.equal((await wired.access.inspect(r.owner,r.actor.uid,'fictional-org')).complete,true);
  await wired.access.context(r.actor,'fictional-org');
  await assert.rejects(()=>wired.access.context(r.actor,'outside'),e=>e.status===403&&e.code==='organization-revoked');
  local=false;await assert.rejects(()=>wired.access.profile(r.actor),e=>e.status===503);local=true;
  delete process.env.ABC_MSA_AUTHZ;
  const off=create();t.after(()=>off.close());assert.equal(Object.hasOwn(off,'access'),false);
  await assert.rejects(()=>wired.access.profile(r.actor),e=>e.status===503);
  process.env.ABC_MSA_AUTHZ='1';
  delete process.env.ABC_MSA_STAGE9A;
  const coreOnly=create();t.after(()=>coreOnly.close());
  assert.deepEqual((await coreOnly.access.profile(r.actor)).organizations[0].modules.map(m=>m.href),['/msa-core.html']);
  delete process.env.ABC_MSA_STAGE8;
  const noCore=create();t.after(()=>noCore.close());assert.equal(Object.hasOwn(noCore,'access'),false);
  r.root.id='outside-test';
  const outside=create(false);t.after(()=>outside.close());assert.equal(Object.hasOwn(outside,'access'),false);
  await assert.rejects(()=>wired.access.profile(r.actor),e=>e.status===503);
});

test('profile isolates organizations and assignments, hides role, and includes inactive organizations for Superadmin',async t=>{
  environment(t);const r=runtime(),profile=await r.access.profile(r.actor);
  assert.equal(Object.hasOwn(profile,'role'),false);assert.equal(JSON.stringify(profile).includes('permissions'),false);
  assert.deepEqual(profile.organizations.map(o=>o.id),['fictional-org']);
  assert.deepEqual(profile.organizations[0].assignments,[{label:'PIC Pelayanan Natal Fiktif',until:new Date(NOW+7*86400000).toISOString(),href:'/msa-events.html#organization=fictional-org&event=fictional-event'}]);
  assert.deepEqual(profile.organizations[0].modules.map(m=>m.href),['/msa-events.html','/msa-core.html']);
  assert.equal(r.ticks(),1);assert.equal(r.transactions(),1);
  const owner=await r.access.profile(r.owner);assert.equal(owner.role,'superadmin');assert.deepEqual(owner.organizations.map(o=>o.id),['fictional-org','outside','inactive']);
  assert.equal(owner.organizations[0].assignments.length,0);
  r.data.get('msaCoreMemberships/'+coreMembershipId('fictional-org',r.actor.uid)).status='revoked';
  assert.deepEqual((await r.access.profile(r.actor)).organizations,[]);
  await assert.rejects(()=>r.access.context(r.actor,'fictional-org'),e=>e.status===403&&e.code==='organization-revoked');
});

test('inspector gates before account reads, searches safe fields and returns a complete catalog in one read transaction',async t=>{
  environment(t);const r=runtime();
  await assert.rejects(()=>r.access.search(r.actor,{q:'fi'}),e=>e.status===403);
  await assert.rejects(()=>r.access.inspect(r.actor,r.owner.uid,'fictional-org'),e=>e.status===403);
  assert.equal(r.reads.includes('msaAccounts'),false);
  const found=await r.access.search(r.owner,{q:'fI',category:'staff'});
  assert.equal(found.accounts.length,2);assert.deepEqual(Object.keys(found.accounts[0]),['uid','username','displayName','category']);
  await assert.rejects(()=>r.access.search(r.owner,{q:'x'}),e=>e.status===400);
  const before=r.ticks(),transactions=r.transactions();
  const result=await r.access.inspect(r.owner,r.actor.uid,'fictional-org');
  assert.equal(r.ticks()-before,1);assert.equal(r.transactions()-transactions,1);
  assert.equal(result.complete,true);assert.equal(result.permissions.length,Object.keys(permissionCatalog).length);
  assert.ok(result.permissions.every(p=>p.name&&p.category&&p.reasons.length));
  for(const row of result.permissions){
    if(row.code.startsWith('system:'))continue;
    let allowed=false;
    try{if(row.code.startsWith('events:'))await r.events.authority.access(r.tx,r.actor,'fictional-org',row.code);else await r.core.authority.member(r.tx,r.actor,'fictional-org',row.code);allowed=true;}catch(e){assert.equal(e.status,403);}
    assert.equal(row.decision==='allowed',allowed,row.code);
  }
  assert.equal(result.permissions.find(p=>p.code==='events:read').reasons[0].kind,'legacy');
  assert.equal(result.permissions.find(p=>p.code==='finance:*').reasons[0].kind,'planned');
  r.data.get('msaEventGrants/'+coreMembershipId('fictional-org',r.actor.uid)).membershipRevision--;
  const stale=await r.access.inspect(r.owner,r.actor.uid,'fictional-org');
  assert.ok(stale.permissions.find(p=>p.code==='events:read').reasons.some(r=>r.kind==='revision'));
  const self=await r.access.inspect(r.owner,r.owner.uid,'fictional-org');
  // 1F (D2): authority A1 saja bukan Superadmin absolut; kasus grant platform-superadmin diuji di msa-authz-store.test.mjs.
  assert.equal(self.superadmin,false);assert.equal(self.permissions.find(p=>p.code==='system:access:inspect').decision,'denied');
  r.auth.getUser=async uid=>({uid,disabled:uid===r.actor.uid});
  const disabled=await r.access.inspect(r.owner,r.actor.uid,'fictional-org');
  assert.ok(disabled.permissions.every(p=>p.decision==='denied'));
  r.data.get('msaAccounts/'+r.actor.uid).state='suspended';
  const inactive=await r.access.inspect(r.owner,r.actor.uid,'fictional-org');
  assert.equal(inactive.complete,true);assert.ok(inactive.permissions.every(p=>p.decision==='denied'));
});

test('human reasons preserve evaluator decisions for restricted, expired, revision, delegation, category, planned and assignment',()=>{
  const variants=[
    [context({grants:[grant()],restrictions:[{...grant(),permission:'events:read'}]}),'events:read','restricted'],
    [context({grants:[grant('staff',{validUntil:NOW})]}),'events:read','expired'],
    [context({grants:[grant('staff',{accountRevision:1})]}),'events:read','revision'],
    [context({assignments:[assignment({authority:'delegated',grantorUid:'fictional-other',grantorSourceIds:['missing']})]}),'events:read','delegation'],
    [context({actor:{...context().actor,category:'volunteer'},grants:[grant()]}),'students:private:read','category'],
    [context(),'finance:*','planned'],
    [context({assignments:[assignment({label:'PIC Natal Fiktif'})]}),'events:read','assignment']
  ];
  for(const [input,code,kind] of variants){
    const row=inspectPermissions(input).find(p=>p.code===code);
    assert.equal(row.decision==='allowed',evaluate({...input,permission:code}).allowed);
    assert.ok(row.reasons.some(r=>r.kind===kind),JSON.stringify(row));
    assert.equal(row.reasons.some(r=>r.text.includes('fictional-grant')||r.text.includes('fictional-assignment')),false);
  }
});

async function portal(t,access){
  const a1={access,login:async()=>({token:'fictional-token'}),authorize:async()=>({uid:'fictional-user',revision:2}),accounts:{list:async()=>{throw Object.assign(Error(),{status:403});}}};
  const sessions=createPortalSessions({a1,authorize:async()=>({kind:'unauthenticated'}),revoke:()=>{}},{now:()=>NOW});
  const server=http.createServer(async(req,res)=>{if(!await sessions.handle(req,res,new URL(req.url,'http://127.0.0.1'))){res.writeHead(200);res.end('{}');}});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{sessions.close();server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const origin='http://127.0.0.1:'+server.address().port;let cookie='';
  return async(path,options={})=>{const response=await fetch(origin+path,{...options,headers:{origin,'x-msa-portal':'1','content-type':'application/json',cookie,...options.headers}});if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return {status:response.status,body:await response.json()};};
}

test('portal login/session flag contract, read routes and revoked organization error; off remains unchanged',async t=>{
  environment(t);const calls=[],access={enabled:()=>true,profile:async()=>({organizations:[{id:'fictional-org',name:'Fiktif',status:'active',modules:[],assignments:[]}]}),search:async(a,filter)=>{calls.push(filter);return {accounts:[]};},inspect:async()=>({complete:true,permissions:[]}),context:async()=>{throw Object.assign(Error('Akses ke organisasi ini berakhir.'),{status:403,code:'organization-revoked'});}};
  const api=await portal(t,access),login=()=>api('/api/portal/login',{method:'POST',body:JSON.stringify({username:'fictional-user',password:'fictional-password'})});
  const active=await login();assert.equal(active.status,200);assert.equal(Object.hasOwn(active.body,'role'),false);assert.equal(active.body.organizations.length,1);
  assert.deepEqual((await api('/api/portal/session')).body,active.body);
  assert.equal((await api('/api/portal/access/accounts?q=fi&category=staff')).status,200);assert.deepEqual(calls,[{q:'fi',category:'staff'}]);
  assert.equal((await api('/api/portal/access/accounts/fictional-user/organizations/fictional-org')).body.complete,true);
  const revoked=await api('/api/portal/dispatch/api/stage8/organizations',{headers:{'x-msa-organization':'fictional-org'}});
  assert.deepEqual(revoked,{status:403,body:{error:'Akses ke organisasi ini berakhir.',code:'organization-revoked'}});
  delete process.env.ABC_MSA_AUTHZ;
  const before=await login();assert.deepEqual(Object.keys(before.body),['uid','username','role','modules','expiresAt']);assert.equal(before.body.role,'volunteer');
  assert.equal((await api('/api/portal/access/accounts?q=fi')).status,400);
});

test('service flag and namespace are both required; disabled provider closes access',async t=>{
  environment(t);const r=runtime();delete process.env.ABC_MSA_AUTHZ;
  await assert.rejects(()=>r.access.profile(r.actor),e=>e.status===503);
  process.env.ABC_MSA_AUTHZ='1';r.root.id='outside-test';await assert.rejects(()=>r.access.profile(r.actor),e=>e.status===503);
  r.root.id='test-access';r.auth.getUser=async uid=>({uid,disabled:true});await assert.rejects(()=>r.access.profile(r.actor),e=>e.status===403);
});

test('HTTP inspector denies non-Superadmin without target data',async t=>{
  environment(t);const r=runtime(),api=await portal(t,r.access);
  await api('/api/portal/login',{method:'POST',body:JSON.stringify({username:r.actor.uid,password:'fictional-password'})});
  for(const path of ['/api/portal/access/accounts?q=fi','/api/portal/access/accounts/fictional-super/organizations/fictional-org']){
    const response=await api(path);assert.equal(response.status,403);assert.deepEqual(Object.keys(response.body),['error']);
  }
});

test('more than 200 services in one organization close neither the portal profile nor the service list',async t=>{
  environment(t);const r=runtime();
  for(let i=0;i<250;i++)for(const org of ['fictional-org','outside'])r.put('msaServiceEvents',org+'-'+i,{id:org+'-'+i,organizationId:org,picMembershipId:null,programId:null,name:'Riwayat Fiktif '+i,startDate:'2020-01-01',startAt:i,status:'draft'});
  r.put('msaServiceEvents','other-pic',{id:'other-pic',organizationId:'fictional-org',picMembershipId:coreMembershipId('fictional-org',r.owner.uid),programId:null,name:'Milik PIC lain',startDate:'2027-01-01',startAt:NOW,status:'published'});
  const profile=await r.access.profile(r.actor);
  assert.deepEqual(profile.organizations[0].assignments.map(a=>a.label),['PIC Pelayanan Natal Fiktif'],'the own duty is still found, and only that one');
  assert.equal((await r.access.profile(r.owner)).organizations.length,3);
  const list=(await r.events.list(r.actor,'fictional-org')).events;assert.equal(list.length,252);
  assert.equal((await r.events.list(r.actor,'fictional-org',{from:'2020-01-01',to:'2020-01-01'})).events.length,250);
  // The ceiling is higher, not gone: past it the list says so, and the portal still opens.
  for(let i=252;i<=serviceLimit;i++)r.put('msaServiceEvents','more-'+i,{id:'more-'+i,organizationId:'fictional-org',picMembershipId:null,programId:null,name:'Riwayat',startDate:'2020-01-01',startAt:i,status:'draft'});
  await assert.rejects(()=>r.events.list(r.actor,'fictional-org'),e=>e.status===409);assert.equal((await r.access.profile(r.actor)).organizations.length,1);
  r.data.delete('msaServiceEvents/more-252');assert.equal((await r.events.list(r.actor,'fictional-org')).events.length,serviceLimit);
});

test('5B-2: inspect includes read-only visual preview and simulate evaluates hypothetical deltas without writes',async t=>{
  environment(t);const priorM3=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='1';
  t.after(()=>{if(priorM3===undefined)delete process.env.ABC_MSA_AUTHZ_M3;else process.env.ABC_MSA_AUTHZ_M3=priorM3;});
  const r=runtime();
  const inspected=await r.access.inspect(r.owner,r.actor.uid,'fictional-org');
  assert.equal(inspected.preview?.simulation,true);
  assert.equal(inspected.preview?.accessible,true);
  assert.ok(inspected.preview.modules.some(m=>m.href==='/msa-events.html'));
  assert.equal(JSON.stringify(inspected.preview).includes('private@example.invalid'),false,'preview never exposes private email');
  // Non-Superadmin denied on simulate.
  await assert.rejects(()=>r.access.simulate(r.actor,r.actor.uid,'fictional-org',{addPermissions:['partners:read']}),e=>e.status===403);
  // Reject system:* in simulation delta.
  await assert.rejects(()=>r.access.simulate(r.owner,r.actor.uid,'fictional-org',{addPermissions:['system:roles:manage']}),e=>e.status===400);
  // Simulate adding partners:read opens Mitra module; removing events:read closes events; zero writes to r.data.
  const sizeBefore=r.data.size;
  const sim=await r.access.simulate(r.owner,r.actor.uid,'fictional-org',{addPermissions:['partners:read'],removePermissions:['events:read']});
  assert.equal(sim.simulation,true);
  assert.equal(r.data.size,sizeBefore,'simulate never mutates storage');
  assert.ok(sim.diff.gainedPermissions.some(p=>p.code==='partners:read'));
  assert.ok(sim.diff.lostPermissions.some(p=>p.code==='events:read'));
  assert.ok(sim.diff.gainedModules.some(m=>m.href==='/msa-partners.html'));
  // Category gate still enforced in simulation: volunteer cannot gain students:private:read even if added.
  r.data.get('msaAccounts/'+r.actor.uid).category='volunteer';
  const volSim=await r.access.simulate(r.owner,r.actor.uid,'fictional-org',{addPermissions:['students:private:read']});
  assert.equal(volSim.diff.gainedPermissions.some(p=>p.code==='students:private:read'),false,'category gate enforced in simulation');
});

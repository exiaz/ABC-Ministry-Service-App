import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdminClient} from '../admin-client.js';
const response=(status,value={})=>({status,ok:status>=200&&status<300,async json(){return value;}});
function fixture(){
  const calls=[],token='fictional_header.fictional_payload.',identity={uid:'fictional-admin',mode:'emulator-lokal'};
  let handler=async path=>response(200,path.endsWith('login')?{token,...identity}:path.endsWith('logout')?{signedOut:true}:identity);
  const client=createAdminClient(()=>{},{request:async(path,options)=>{calls.push({path,options});return handler(path,options);}});
  return {client,calls,token,identity,setHandler:fn=>{handler=fn;}};
}
test('Admin login is verified by the protected API, exposes no token in state and logout prevents further requests',async()=>{
  const f=fixture();await f.client.login('fictional@example.invalid','fictional-password');assert.equal(f.client.state.phase,'active');assert.equal(Object.hasOwn(f.client.state,'token'),false);
  assert.deepEqual(f.calls.map(c=>c.path),['/api/admin/login','/api/admin/session']);assert.equal(f.calls[1].options.headers.Authorization,'Bearer '+f.token);
  for(const {options} of f.calls){assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');}
  await f.client.logout();assert.equal(f.client.state.phase,'signed-out');const length=f.calls.length;await f.client.verify();assert.equal(f.calls.length,length);
});
test('Invalid credentials, unauthorized UID, expired/revoked session and API failure never activate admin',async()=>{
  for(const status of [401,403,500]){
    const f=fixture();f.setHandler(async()=>response(status));await f.client.login('fictional@example.invalid','fictional-password');assert.notEqual(f.client.state.phase,'active');assert.equal(f.calls.length,1);
  }
  for(const status of [401,403]){const f=fixture();await f.client.login('fictional@example.invalid','fictional-password');f.setHandler(async()=>response(status));await f.client.verify();assert.equal(f.client.state.phase,'expired');assert.equal(f.client.state.uid,undefined);}
  const f=fixture();await f.client.login('fictional@example.invalid','fictional-password');f.setHandler(async()=>{throw Error('API gagal');});await f.client.verify();assert.equal(f.client.state.phase,'error');assert.equal(f.client.state.uid,undefined);
});
test('A portal page opened on a slow server stays closed but can be checked again; only 401/403 ends its session',async()=>{
  const slow=async()=>{throw new DOMException('timeout','TimeoutError');};
  for(const failure of [slow,async()=>response(503)]){
    const f=fixture();f.setHandler(failure);await f.client.resumePortal();
    assert.equal(f.client.state.phase,'error');assert.equal(f.client.state.canVerify,true);assert.equal(f.client.state.uid,undefined);
    const length=f.calls.length;await assert.rejects(async()=>f.client.readDevices());assert.equal(f.calls.length,length);
    f.setHandler(async()=>response(200,f.identity));await f.client.verify();assert.equal(f.client.state.phase,'active');
  }
  for(const status of [401,403]){const f=fixture();f.setHandler(async()=>response(status));await f.client.resumePortal();assert.equal(f.client.state.phase,'expired');assert.equal(f.client.state.canVerify,undefined);const length=f.calls.length;await f.client.verify();assert.equal(f.calls.length,length);}
  const g=fixture();g.setHandler(slow);await g.client.resumePortal();g.setHandler(async()=>response(403));await g.client.verify();assert.equal(g.client.state.phase,'expired');
});
test('The routine check leaves an open page alone; a changed permission reloads it and a refusal closes it',async()=>{
  const f=fixture(),phases=[];let handler=async path=>response(200,path.endsWith('login')?{token:f.token,...f.identity}:{...f.identity,role:'pic',actions:['pairing:read']});
  const client=createAdminClient(state=>phases.push(state.phase),{request:(path,options)=>handler(path,options)});await client.login('fictional@example.invalid','fictional-password');phases.length=0;
  // An answer that is on its way when the check starts still arrives.
  let answer;const normal=handler;handler=async(path,options)=>path.endsWith('/devices')?new Promise(resolve=>{answer=()=>resolve(response(200,{devices:[]}));}):normal(path,options);
  const devices=client.readDevices();await client.verify();assert.deepEqual(phases,[]);answer();assert.deepEqual(await devices,{devices:[]});
  handler=async()=>response(200,{...f.identity,role:'pic',actions:[]});await client.verify();assert.deepEqual(phases,['checking','active']);assert.deepEqual(client.state.actions,[]);
  handler=async()=>response(403);await client.verify();assert.equal(client.state.phase,'expired');await assert.rejects(client.readDevices());
});
test('Of two overlapping checks only the newest one decides',async()=>{
  const f=fixture(),identity={...f.identity,role:'pic',actions:[]};let answers=[];
  const start=async()=>{answers=[];let first=true;const client=createAdminClient(()=>{},{request:async path=>path.endsWith('login')?response(200,{token:f.token,...f.identity}):first?(first=false,response(200,identity)):new Promise((resolve,reject)=>answers.push({ok:()=>resolve(response(200,identity)),fail:()=>reject(new TypeError('offline'))}))});
    await client.login('fictional@example.invalid','fictional-password');assert.equal(client.state.phase,'active');const checks=[client.verify(),client.verify()];await new Promise(resolve=>setImmediate(resolve));return {client,checks};};
  // The older check fails before or after the newer one succeeded: the page stays open.
  let {client,checks}=await start();answers[0].fail();await checks[0];answers[1].ok();await checks[1];assert.equal(client.state.phase,'active');
  ({client,checks}=await start());answers[1].ok();await checks[1];answers[0].fail();await checks[0];assert.equal(client.state.phase,'active');
  // Only the newest answer can close it.
  ({client,checks}=await start());answers[0].ok();await checks[0];answers[1].fail();await checks[1];assert.equal(client.state.phase,'error');
});
test('Login distinguishes credentials from setup/network failures without exposing raw backend errors',async()=>{
  for(const status of [401,403,503,500,429]){
    const f=fixture();f.setHandler(async()=>response(status,{error:'UPSTREAM_PRIVATE'}));await f.client.login('fictional@example.invalid','fictional-password');
    assert.equal(f.client.state.message.includes('UPSTREAM_PRIVATE'),false);
    assert.match(f.client.state.message,[401,403].includes(status)?/Email atau kata sandi/:status===429?/Tunggu satu menit/:/Server Admin belum siap/);
  }
  const f=fixture();f.setHandler(async()=>{throw Error('UPSTREAM_PRIVATE');});await f.client.login('fictional@example.invalid','fictional-password');assert.match(f.client.state.message,/Server Admin tidak dapat dihubungi/);assert.equal(f.client.state.canVerify,false);
});
test('A list that fails to load does not mention an email; a failed save still does',async()=>{
  const f=fixture();await f.client.login('fictional@example.invalid','fictional-password');f.setHandler(async()=>response(500,{error:'UPSTREAM_PRIVATE'}));
  await assert.rejects(f.client.readAccounts(),{message:'Data belum dapat dimuat. Periksa koneksi, lalu muat ulang.'});
  await assert.rejects(f.client.createAccount({}),/email sudah dipakai/);
});
test('Logout errors block login and protected reads until server revocation is confirmed',async()=>{
  const f=fixture();await f.client.login('fictional@example.invalid','fictional-password');f.setHandler(async()=>{throw Error();});await f.client.logout();assert.equal(f.client.state.phase,'logout-error');
  const length=f.calls.length;await f.client.verify();await f.client.login('fictional@example.invalid','fictional-password');assert.equal(f.calls.length,length);
  f.setHandler(async()=>response(200,{signedOut:true}));await f.client.logout();assert.equal(f.client.state.phase,'signed-out');assert.equal(f.calls.at(-1).options.headers.Authorization,'Bearer '+f.token);
});
test('Delayed session responses and duplicate clicks cannot reopen the dashboard after logout',async()=>{
  const f=fixture();let resume;f.setHandler(async path=>path.endsWith('login')?response(200,{token:f.token,...f.identity}):new Promise(resolve=>{resume=()=>resolve(response(200,f.identity));}));
  const login=f.client.login('fictional@example.invalid','fictional-password');await new Promise(resolve=>setImmediate(resolve));
  await f.client.login('fictional@example.invalid','fictional-password');assert.equal(f.calls.filter(c=>c.path.endsWith('login')).length,1);
  f.setHandler(async()=>response(200,{signedOut:true}));await f.client.logout();resume();await login;assert.equal(f.client.state.phase,'signed-out');
});
test('Malformed protected responses fail closed and cannot be replaced by a fresh login without closing the pending session',async()=>{
  const f=fixture();f.setHandler(async path=>response(200,path.endsWith('login')?{token:f.token,...f.identity}:{...f.identity,mode:'production',privateProfile:'PRIVAT'}));
  await f.client.login('fictional@example.invalid','fictional-password');assert.equal(f.client.state.phase,'error');assert.equal(f.client.state.uid,undefined);assert.equal(f.client.state.canVerify,true);
  const length=f.calls.length;await f.client.login('fictional@example.invalid','fictional-password');assert.equal(f.calls.length,length);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createPortalSessions} from '../backend/msa-portal-session.mjs';
import {listen} from '../local-demo.mjs';
import {createAdminServer} from '../admin-server.mjs';

test('Portal cookie preserves trusted admission, origin/CSRF boundary, revocation, expiry and logout',async()=>{
  let now=1000,valid=true,revoked=0;
  const token='a'.repeat(43),denied=()=>{throw Object.assign(Error('Ditolak'),{status:403});};
  const authentication={revoke:t=>{assert.equal(t,token);revoked++;},authorize:async()=>({kind:'ok',role:'pic',uid:'fictional-pic',revision:1}),a1:{
    login:async v=>{assert.deepEqual(v,{username:'fictional.pic',password:'fictional-password'});return {token};},
    authorize:async header=>{assert.equal(header,'Bearer '+token);if(!valid)throw Object.assign(Error('Sesi berakhir'),{status:401});return {uid:'fictional-pic',revision:1,username:'fictional.pic',profile:{fullName:'Fiktif Penanggung Jawab'}};},
    accounts:{list:denied},registration:{queue:denied},recovery:{queue:denied},
    core:{catalog:async()=>({organizations:[{}]})},events:{catalog:async()=>({organizations:[{}]})}
  }};
  const sessions=createPortalSessions(authentication,{now:()=>now});
  const server=await listen(http.createServer(async(req,res)=>{if(await sessions.handle(req,res,new URL(req.url,'http://127.0.0.1')))return;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({authorized:req.headers.authorization==='Bearer '+token&&req.rawHeaders.filter((v,i)=>i%2===0&&v.toLowerCase()==='authorization').length===1}));}),0);
  const origin='http://127.0.0.1:'+server.address().port;
  const request=(path,{cookie,body,headers={}}={})=>fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{'X-MSA-Portal':'1',Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  try{
    assert.equal((await request('/api/portal/session')).status,401);
    const login=async()=>{const r=await request('/api/portal/login',{body:{username:'fictional.pic',password:'fictional-password'}});assert.equal(r.status,200);const c=r.headers.get('set-cookie');assert.match(c,/HttpOnly; SameSite=Strict/);const profile=await r.json();assert.equal(profile.token,undefined);assert.equal(profile.role,'pic');assert.equal(profile.fullName,'Fiktif Penanggung Jawab');assert.ok(!JSON.stringify(profile).includes(token));assert.deepEqual(profile.modules.map(m=>m.href),['/msa-events.html','/msa-core.html','/msa-devices.html']);return c.split(';')[0];};
    const cookie=await login();
    const {core,events}=authentication.a1,originalCore=core.catalog,originalEvents=events.catalog;
    let started=false;
    events.catalog=async()=>{await new Promise(resolve=>setImmediate(resolve));assert.ok(started);return originalEvents();};
    core.catalog=async()=>{started=true;return originalCore();};
    const refreshed=await request('/api/portal/session',{cookie});
    assert.equal(refreshed.status,200);
    assert.deepEqual((await refreshed.json()).modules.map(m=>m.href),['/msa-events.html','/msa-core.html','/msa-devices.html']);
    core.catalog=originalCore;events.catalog=originalEvents;
    assert.deepEqual(await (await request('/api/portal/dispatch/api/stage8/organizations',{cookie})).json(),{authorized:true});
    assert.deepEqual(await (await request('/api/portal/dispatch/api/visual/login',{cookie})).json(),{authorized:true});
    assert.equal((await request('/api/portal/dispatch/api/visual/login/draft',{cookie,body:{},headers:{Origin:'http://evil.invalid'}})).status,403);
    assert.equal((await request('/api/portal/dispatch/api/visual/login/preview')).status,401);
    for(const headers of [{Origin:'http://evil.invalid'},{'Sec-Fetch-Site':'cross-site'},{'X-MSA-Portal':''},{Authorization:'Bearer portal-session'}])assert.equal((await request('/api/portal/session',{cookie,headers})).status,403);
    assert.equal((await request('/api/portal/logout',{cookie,body:{},headers:{Origin:''}})).status,403);
    assert.equal((await request('/api/portal/session?token=ignored',{cookie})).status,400);
    valid=false;assert.equal((await request('/api/portal/session',{cookie})).status,401);assert.equal((await request('/api/portal/dispatch/api/stage8/organizations',{cookie})).status,401);valid=true;
    now+=1800001;assert.equal((await request('/api/portal/session',{cookie})).status,401);assert.equal(revoked,1);
    const fresh=await login();assert.equal((await request('/api/portal/logout',{cookie:fresh,body:{}})).status,200);assert.equal((await request('/api/portal/session',{cookie:fresh})).status,401);assert.equal(revoked,2);
    assert.equal((await request('/api/portal/session',{cookie:'msa_session_'+server.address().port+'=forged'})).status,401);
  }finally{sessions.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
});

test('Devices portal serves the protected shell assets and grants its module only to legacy-authorized accounts',async()=>{
  let legacy={kind:'ok',role:'superadmin',uid:'fictional-admin',revision:1};
  const denied=async()=>{throw Object.assign(Error('Ditolak'),{status:403});};
  const authentication={revoke(){},authorize:async()=>legacy,a1:{
    login:async()=>({token:'fictional-token'}),authorize:async()=>({uid:'fictional-admin',revision:1}),
    accounts:{list:denied},legacyPilot:true
  }};
  const previous=process.env.ABC_FIRESTORE_NAMESPACE;let server;
  try{
    process.env.ABC_FIRESTORE_NAMESPACE='test-auth-pilot-devices-contract';
    server=await listen(createAdminServer({adminAuthentication:authentication,portal:true}),0);
  }finally{if(previous===undefined)delete process.env.ABC_FIRESTORE_NAMESPACE;else process.env.ABC_FIRESTORE_NAMESPACE=previous;}
  const origin='http://127.0.0.1:'+server.address().port;
  const request=(path,{cookie,body}={})=>fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'X-MSA-Portal':'1',...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  try{
    const reference=await fetch(origin+'/msa-users.html');assert.equal(reference.status,200);
    for(const file of ['/msa-devices.html','/msa-devices.js','/admin-devices.js','/admin-activation.js','/admin-backup.js','/msa-dashboard.html','/msa-dashboard.js','/ui/msa-charts.js']){
      const response=await fetch(origin+file);assert.equal(response.status,200,file);
      for(const header of ['cache-control','content-security-policy','x-content-type-options','referrer-policy','x-abc-mode'])assert.equal(response.headers.get(header),reference.headers.get(header),file+' '+header);
      if(file.endsWith('.html'))assert.match(await response.text(),/<body data-msa-portal="true"/);
    }
    assert.equal((await fetch(origin+'/username.html')).status,404);
    assert.equal((await fetch(origin+'/index.html')).status,404);
    assert.equal((await fetch(origin+'/msa-devices.html?token=ignored')).status,404);
    assert.equal((await fetch(origin+'/msa-devices.html',{method:'POST'})).status,405);
    const head=await fetch(origin+'/msa-devices.html',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
    for(const role of ['superadmin','pic','admin']){
      legacy={kind:'ok',role,uid:'fictional-admin',revision:1};
      const login=await request('/api/portal/login',{body:{username:'fictional.admin',password:'fictional-password'}});assert.equal(login.status,200);
      const expectedModules=role==='superadmin'?['/msa-devices.html','/msa-accounts.html']:['/msa-devices.html'];
      assert.deepEqual((await login.json()).modules.map(m=>m.href),expectedModules);
    }
    legacy={kind:'forbidden'};
    const login=await request('/api/portal/login',{body:{username:'fictional.volunteer',password:'fictional-password'}});assert.equal(login.status,200);
    assert.deepEqual((await login.json()).modules,[]);
    const cookie=login.headers.get('set-cookie').split(';')[0];
    for(const [path,body] of [['/api/admin/devices'],['/api/admin/pairing-codes',{}],['/api/admin/devices/fictional-device/revoke',{}]])assert.equal((await request('/api/portal/dispatch'+path,{cookie,body})).status,403);
    assert.deepEqual((await (await request('/api/portal/session',{cookie})).json()).modules,[]);
  }finally{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
});

test('Accounts portal serves the protected shell assets and grants its module only to legacy superadmin accounts',async()=>{
  let legacy={kind:'ok',role:'superadmin',uid:'fictional-admin',revision:1};
  const denied=async()=>{throw Object.assign(Error('Ditolak'),{status:403});};
  const authentication={revoke(){},authorize:async()=>legacy,a1:{
    login:async()=>({token:'fictional-token'}),authorize:async()=>({uid:'fictional-admin',revision:1}),
    accounts:{list:denied},legacyPilot:true
  }};
  const previous=process.env.ABC_FIRESTORE_NAMESPACE;let server;
  try{
    process.env.ABC_FIRESTORE_NAMESPACE='test-auth-pilot-accounts-contract';
    server=await listen(createAdminServer({adminAuthentication:authentication,portal:true}),0);
  }finally{if(previous===undefined)delete process.env.ABC_FIRESTORE_NAMESPACE;else process.env.ABC_FIRESTORE_NAMESPACE=previous;}
  const origin='http://127.0.0.1:'+server.address().port;
  const request=(path,{cookie,body}={})=>fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'X-MSA-Portal':'1',...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  try{
    const reference=await fetch(origin+'/msa-users.html');assert.equal(reference.status,200);
    for(const file of ['/msa-accounts.html','/msa-accounts.js']){
      const response=await fetch(origin+file);assert.equal(response.status,200,file);
      for(const header of ['cache-control','content-security-policy','x-content-type-options','referrer-policy','x-abc-mode'])assert.equal(response.headers.get(header),reference.headers.get(header),file+' '+header);
      if(file.endsWith('.html'))assert.match(await response.text(),/<body data-msa-portal="true"/);
    }
    assert.equal((await fetch(origin+'/msa-accounts.html?token=ignored')).status,404);
    assert.equal((await fetch(origin+'/msa-accounts.html',{method:'POST'})).status,405);
    const head=await fetch(origin+'/msa-accounts.html',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
    legacy={kind:'ok',role:'superadmin',uid:'fictional-admin',revision:1};
    const superLogin=await request('/api/portal/login',{body:{username:'fictional.admin',password:'fictional-password'}});assert.equal(superLogin.status,200);
    assert.ok((await superLogin.json()).modules.some(m=>m.href==='/msa-accounts.html'),'superadmin harus mendapat modul msa-accounts.html');
    for(const role of ['pic','admin']){
      legacy={kind:'ok',role,uid:'fictional-admin',revision:1};
      const login=await request('/api/portal/login',{body:{username:'fictional.admin',password:'fictional-password'}});assert.equal(login.status,200);
      assert.ok(!(await login.json()).modules.some(m=>m.href==='/msa-accounts.html'),role+' tidak boleh mendapat modul msa-accounts.html');
    }
    legacy={kind:'forbidden'};
    const noLegacyLogin=await request('/api/portal/login',{body:{username:'fictional.volunteer',password:'fictional-password'}});assert.equal(noLegacyLogin.status,200);
    assert.ok(!(await noLegacyLogin.json()).modules.some(m=>m.href==='/msa-accounts.html'),'akun tanpa admission legacy tidak boleh mendapat modul msa-accounts.html');
  }finally{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
});

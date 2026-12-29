import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaAttendanceSummary} from '../backend/msa-attendance-summary.mjs';
import {createMsaAccounts} from '../backend/msa-accounts.mjs';
import {msaRoute} from '../backend/msa-http.mjs';
import {partnersRoute} from '../backend/msa-route.mjs';
import {createPortalSessions} from '../backend/msa-portal-session.mjs';

function fixture(){
  const tables={schools:[{id:'test-school',name:'Sekolah Fiktif'}],groups:[{id:'test-group',schoolId:'test-school',name:'Kelompok Fiktif'}],serviceSessions:[],sessions:[],msaAccounts:[{id:'test-owner',uid:'test-owner',provisioning:'ready',state:'active',identity:{state:'verified'},revision:1,roles:[{role:'superadmin',status:'active',scope:{organizationId:null}}]}]},reads=[];
  const root={id:'test-summary',collection(name){assert.notEqual(name,'attendanceHistory');assert.notEqual(name,'students');return query(name);}};
  function query(name,filters=[],cap){return {name,filters,cap,doc(id){return {name,id};},where(...filter){return query(name,[...filters,filter],cap);},limit(n){assert.ok(n>0);return query(name,filters,n);}};}
  const snapshot=r=>({id:r?.id,exists:!!r,data:()=>r&&structuredClone(r)});
  const tx={async get(ref){reads.push(ref);const rows=tables[ref.name]??[];if(ref.id)return snapshot(rows.find(r=>r.id===ref.id));assert.ok(ref.cap,'Every query must be bounded');const selected=rows.filter(r=>ref.filters.every(([k,op,v])=>op==='=='?r[k]===v:op==='in'?v.includes(r[k]):op==='>='?r[k]>=v:r[k]<=v)).slice(0,ref.cap);return {size:selected.length,docs:selected.map(snapshot)};}};
  const db={runTransaction:fn=>fn(tx)},accounts=createMsaAccounts({db,root,auth:{},assertLocal(){}}),actor={uid:'test-owner',revision:1,check:async()=>true};
  const summary=createMsaAttendanceSummary({db,root,accounts,enabled(){},now:()=>Date.parse('2026-11-14T12:00:00Z')});
  function batch(id,date,state,statuses){tables.serviceSessions.push({id,date,schoolId:'test-school',groupIds:['test-group']});tables.sessions.push({id:'batch-'+id,schoolId:'test-school',groupId:'test-group',serviceSessionId:id,state,revision:1,records:statuses.map((status,i)=>({studentId:'test-child-'+i,status,name:'Rahasia Fiktif',guardian:'Privat'}))});}
  return {tables,reads,actor,summary,batch,accounts,tx};
}
const keys=(value,allowed)=>assert.deepEqual(Object.keys(value).sort(),allowed.split(' ').sort());
const status=n=>e=>e.status===n;

test('summary uses current batches, completed trend, draft latest and explicit response allowlists',async()=>{
  const f=fixture();f.batch('test-old','2026-10-30','completed',['present','absent','excused']);f.batch('test-new','2026-11-06','completed',['absent','absent','present']);f.batch('test-draft','2026-11-13','draft',['unmarked']);
  // Simulate the current stored revision after a correction, not a history snapshot.
  f.tables.sessions[1].records[0].status='present';f.tables.sessions[1].revision=3;
  const r=await f.summary(f.actor,new URLSearchParams()),g=r.groups[0];
  keys(r,'periodWeeks groups sessionsCounted notice schools');keys(g,'groupId groupName schoolName latest trend deltaPresentVsPrevious averagePresentLast3');keys(g.latest,'serviceSessionId date state present excused absent unmarked total');g.trend.forEach(t=>keys(t,'date present total'));
  assert.equal(r.periodWeeks,12);assert.equal(r.sessionsCounted,2);assert.equal(g.latest.state,'draft');assert.deepEqual(g.trend.map(t=>t.present),[1,2]);assert.equal(g.deltaPresentVsPrevious,1);assert.equal(g.averagePresentLast3,1.5);
  assert.equal(f.reads.filter(r=>r.name==='sessions').length,1);assert.ok(!JSON.stringify(r).includes('Rahasia'));assert.ok(!JSON.stringify(r).includes('studentId'));
});
test('summary has null latest and empty trend without batches; empty registry also works',async()=>{
  const f=fixture();let r=await f.summary(f.actor,new URLSearchParams());assert.equal(r.groups[0].latest,null);assert.deepEqual(r.groups[0].trend,[]);assert.equal(r.groups[0].averagePresentLast3,null);assert.equal(r.sessionsCounted,0);
  f.tables.schools=[];r=await f.summary(f.actor,new URLSearchParams());assert.deepEqual(r.groups,[]);
});
test('correction returning a completed batch to draft appears in latest and leaves the trend',async()=>{
  const f=fixture();f.batch('test-correction','2026-11-13','completed',['absent']);
  assert.equal((await f.summary(f.actor,new URLSearchParams())).sessionsCounted,1);
  Object.assign(f.tables.sessions[0],{state:'draft',revision:2,records:[{studentId:'test-child-0',status:'present'}]});
  const r=await f.summary(f.actor,new URLSearchParams());assert.equal(r.groups[0].latest.present,1);assert.equal(r.groups[0].latest.state,'draft');assert.deepEqual(r.groups[0].trend,[]);assert.equal(r.sessionsCounted,0);
});
test('one-child group stays unsuppressed for Superadmin; unlinked A1 roles denied before attendance reads',async()=>{
  const f=fixture();f.batch('test-one','2026-11-13','completed',['excused']);const r=await f.summary(f.actor,new URLSearchParams());assert.equal(r.groups[0].latest.total,1);assert.equal(r.groups[0].latest.excused,1);
  for(const role of ['admin','pic','mentor','volunteer']){f.tables.msaAccounts[0].roles=[{role,status:'active',scope:{organizationId:'test-org',schoolId:'test-school',groupId:'test-group'}}];f.reads.length=0;await assert.rejects(f.summary(f.actor,new URLSearchParams()),status(403));assert.ok(!f.reads.some(r=>['schools','groups','sessions'].includes(r.name)));}
});

function mentorFixture(){
  const f=fixture(),scope={schoolId:'test-school',groupId:'test-group',serviceSessionId:'test-link-session'};
  Object.assign(f.tables.msaAccounts[0],{roles:[],identity:{state:'verified',scope},mentorLink:{mentorId:'test-mentor',revision:1,scope}});
  f.tables.mentorIdentityLinks=[{id:'test-mentor',mentorId:'test-mentor',uid:f.actor.uid,state:'active',revision:1,scope}];
  f.tables.mentors=[{id:'test-mentor',name:'Mentor Fiktif'}];
  f.tables.defaultMentorAssignments=[{id:'test-assignment',groupId:'test-group',mentorId:'test-mentor',effectiveFrom:'0001-01-01'}];
  return f;
}
function picFixture(){
  const f=fixture(),grant={schoolId:'test-school',groupId:'test-group',serviceSessionId:'test-grant-session'};
  f.actor={...f.actor,kind:'legacy',uid:'test-pic'};
  f.tables.adminSecurity=[{id:'owner',uid:'test-owner'}];
  f.tables.adminAccounts=[{id:'test-pic',uid:'test-pic',createdBy:'test-owner',role:'pic',state:'active',revision:1,actions:['pairing:read'],grants:[grant]}];
  f.tables.adminPairingPermissions=[{id:'test-pic',active:true,grants:[{...grant}]}];
  return f;
}
const readSummary=(f,q='')=>f.summary(f.actor,new URLSearchParams(q));
function mutateDuringRead(f,change){
  const get=f.tx.get;let changed=false;
  f.tx.get=async ref=>{const result=await get(ref);if(ref.name==='schools'&&!changed){changed=true;change();}return result;};
}
test('Mentor reads entire period for current permanent group with unsuppressed allowlist',async()=>{
  const f=mentorFixture();f.batch('test-history','2026-09-01','completed',['excused']);
  const r=await readSummary(f),g=r.groups[0];assert.equal(r.sessionsCounted,1);assert.equal(g.latest.excused,1);
  keys(r,'periodWeeks groups sessionsCounted notice schools');keys(g,'groupId groupName schoolName latest trend deltaPresentVsPrevious averagePresentLast3');keys(g.latest,'serviceSessionId date state present excused absent unmarked total');g.trend.forEach(t=>keys(t,'date present total'));
  assert.deepEqual((await readSummary(f,'groupId=test-group')).groups.map(g=>g.groupId),['test-group']);
  await assert.rejects(readSummary(f,'groupId=test-other'),status(403));await assert.rejects(readSummary(f,'schoolId=test-other'),status(403));
});
for(const [name,change] of [
  ['missing link',f=>delete f.tables.msaAccounts[0].mentorLink],
  ['revoked link',f=>f.tables.mentorIdentityLinks[0].state='revoked'],
  ['unverified identity',f=>f.tables.msaAccounts[0].identity.state='unverified'],
  ['wrong link UID',f=>f.tables.mentorIdentityLinks[0].uid='test-other'],
  ['link revision mismatch',f=>f.tables.mentorIdentityLinks[0].revision=2],
  ['link scope mismatch',f=>f.tables.mentorIdentityLinks[0].scope={schoolId:'test-other',groupId:'test-group',serviceSessionId:'test-link-session'}],
  ['missing Mentor identity',f=>f.tables.mentors=[]],
  ['ended yesterday',f=>f.tables.defaultMentorAssignments[0].disabledFrom='2026-11-13'],
  ['ends today WIB',f=>f.tables.defaultMentorAssignments[0].disabledFrom='2026-11-14'],
  ['not yet effective',f=>f.tables.defaultMentorAssignments[0].effectiveFrom='2026-11-15'],
  ['duplicate effective assignment',f=>f.tables.defaultMentorAssignments.push({...f.tables.defaultMentorAssignments[0],id:'test-duplicate',mentorId:'test-other'})],
  ['malformed assignment date',f=>f.tables.defaultMentorAssignments[0].effectiveFrom='2026-02-30'],
  ['session substitute only',f=>{f.tables.defaultMentorAssignments=[];f.tables.sessionMentorOverrides=[{groupId:'test-group',mentorId:'test-mentor',serviceSessionId:'test-session'}];}],
])test('Mentor rejects '+name,async()=>{
  const f=mentorFixture();change(f);await assert.rejects(readSummary(f),status(403));assert.ok(!f.reads.some(r=>r.name==='sessions'));
});
test('Mentor moved today loses old group and gains new group without relinking historic identity scope',async()=>{
  const f=mentorFixture();f.tables.groups.push({id:'test-new',schoolId:'test-school',name:'Kelompok Baru Fiktif'});
  f.tables.defaultMentorAssignments.push({id:'test-replaced',groupId:'test-group',mentorId:'test-other',effectiveFrom:'2026-11-14'},{id:'test-new-assignment',groupId:'test-new',mentorId:'test-mentor',effectiveFrom:'2026-11-14'});
  await assert.rejects(readSummary(f,'groupId=test-group'),status(403));assert.deepEqual((await readSummary(f,'groupId=test-new')).groups.map(g=>g.groupId),['test-new']);
});
for(const [name,change] of [
  ['account revision',f=>f.tables.msaAccounts[0].revision++],
  ['link revoked',f=>f.tables.mentorIdentityLinks[0].state='revoked'],
  ['link revision',f=>f.tables.mentorIdentityLinks[0].revision++],
  ['assignment replaced',f=>f.tables.defaultMentorAssignments[0].mentorId='test-other'],
])test('Mentor rechecks '+name+' after reading data',async()=>{
  const f=mentorFixture();mutateDuringRead(f,()=>change(f));await assert.rejects(readSummary(f),status(403));
});
test('PIC grant pairs deduplicate sessions, filter groups and deny outside scope',async()=>{
  const f=picFixture();f.tables.groups.push({id:'test-second',schoolId:'test-school',name:'Kelompok Kedua Fiktif'},{id:'test-outside',schoolId:'test-school',name:'Di luar'});
  const grants=[...f.tables.adminAccounts[0].grants,{schoolId:'test-school',groupId:'test-group',serviceSessionId:'test-other-session'},{schoolId:'test-school',groupId:'test-second',serviceSessionId:'test-grant-session'}];
  f.tables.adminAccounts[0].grants=grants;f.tables.adminPairingPermissions[0].grants=structuredClone(grants);
  assert.deepEqual((await readSummary(f)).groups.map(g=>g.groupId),['test-group','test-second']);
  await assert.rejects(readSummary(f,'groupId=test-outside'),status(403));await assert.rejects(readSummary(f,'schoolId=test-outside'),status(403));
});
for(const total of [1,2,3])test('PIC small-cell latest allowlist with total '+total,async()=>{
  const f=picFixture();f.batch('test-current','2026-11-13','completed',Array.from({length:total},(_,i)=>i?'present':'absent'));
  const r=await readSummary(f),g=r.groups[0];keys(r,'periodWeeks groups sessionsCounted notice schools');keys(g,'groupId groupName schoolName latest trend deltaPresentVsPrevious averagePresentLast3');
  keys(g.latest,total<3?'serviceSessionId date state present total':'serviceSessionId date state present excused absent unmarked total');
  assert.equal(g.latest.total,total);assert.equal(g.latest.present,total-1);g.trend.forEach(t=>keys(t,'date present total'));
});
for(const [name,change] of [
  ['policy revoked',f=>f.tables.adminAccounts[0].state='revoked'],
  ['policy revision',f=>f.tables.adminAccounts[0].revision++],
  ['pairing permission revoked',f=>f.tables.adminPairingPermissions[0].active=false],
  ['pairing grant removed',f=>f.tables.adminPairingPermissions[0].grants=[]],
  ['grant mismatch',f=>f.tables.adminPairingPermissions[0].grants[0].serviceSessionId='test-other'],
  ['invalid tuple',f=>delete f.tables.adminAccounts[0].grants[0].schoolId],
  ['unsupported admin role',f=>f.tables.adminAccounts[0].role='admin'],
])test('PIC rejects '+name+' initially and during reads',async()=>{
  let f=picFixture();change(f);await assert.rejects(readSummary(f),status(403));
  f=picFixture();mutateDuringRead(f,()=>change(f));await assert.rejects(readSummary(f),status(403));
});
for(const make of [mentorFixture,picFixture])test(make.name+' requires school for multiple schools',async()=>{
  const f=make();f.tables.schools.push({id:'test-school2',name:'Sekolah Kedua Fiktif'});f.tables.groups.push({id:'test-group2',schoolId:'test-school2',name:'Kelompok Lintas Sekolah'});
  if(make===mentorFixture)f.tables.defaultMentorAssignments.push({id:'test-assignment2',groupId:'test-group2',mentorId:'test-mentor',effectiveFrom:'2026-11-14'});
  else{const grant={schoolId:'test-school2',groupId:'test-group2',serviceSessionId:'test-grant2'};f.tables.adminAccounts[0].grants.push(grant);f.tables.adminPairingPermissions[0].grants.push({...grant});}
  {const r=await readSummary(f);assert.deepEqual(r.groups,[]);assert.match(r.notice,/Pilih sekolah/);assert.deepEqual(r.schools.map(s=>s.id).sort(),['test-school','test-school2']);}assert.deepEqual((await readSummary(f,'schoolId=test-school2')).groups.map(g=>g.groupId),['test-group2']);await assert.rejects(readSummary(f,'schoolId=test-school&groupId=test-group2'),status(403));
});
test('summary denies missing actor and rechecks Mentor and PIC sessions',async()=>{
  const f=fixture();await assert.rejects(f.summary(null,new URLSearchParams()),status(401));
  for(const make of [mentorFixture,picFixture]){const f=make();let checks=0;f.actor.check=async()=>++checks===1;await assert.rejects(readSummary(f),status(403));}
});
test('summary rejects stale, revoked and inactive Superadmin',async()=>{
  const f=fixture();await assert.rejects(f.summary({...f.actor,revision:2},new URLSearchParams()),status(403));await assert.rejects(f.summary({...f.actor,check:async()=>false},new URLSearchParams()),status(403));f.tables.msaAccounts[0].state='suspended';await assert.rejects(f.summary(f.actor,new URLSearchParams()),status(403));
});
test('summary validates filters, school selection, scope and group cap',async()=>{
  const f=fixture();for(const q of ['weeks=0','weeks=53','weeks=-1','weeks=1.5','weeks=01','weeks=','weeks=NaN','weeks=1&weeks=2','other=x','groupId=','schoolId=a/b'])await assert.rejects(f.summary(f.actor,new URLSearchParams(q)),status(400));
  for(const q of ['schoolId=test-other','groupId=test-other'])await assert.rejects(f.summary(f.actor,new URLSearchParams(q)),status(403));
  f.tables.schools.push({id:'test-second',name:'Sekolah Fiktif 2'});{const r=await f.summary(f.actor,new URLSearchParams());assert.deepEqual(r.groups,[]);assert.match(r.notice,/Pilih sekolah/);assert.deepEqual(r.schools.map(s=>s.id),['test-school','test-second']);assert.ok(!JSON.stringify(r).includes('studentId'));}
  assert.equal((await f.summary(f.actor,new URLSearchParams('schoolId=test-school&weeks=52'))).periodWeeks,52);
  f.tables.groups[0].schoolId='test-second';await assert.rejects(f.summary(f.actor,new URLSearchParams('schoolId=test-school&groupId=test-group')),status(403));
  f.tables.groups=Array.from({length:21},(_,i)=>({id:'test-g'+i,schoolId:'test-school',name:'Fiktif'}));await assert.rejects(f.summary(f.actor,new URLSearchParams('schoolId=test-school')),status(400));
});
test('summary bounds dates and rejects duplicate batches instead of double counting',async()=>{
  const f=fixture();f.batch('test-expired','2026-11-07','completed',['present']);f.batch('test-current','2026-11-08','completed',['present']);f.batch('test-future','2026-11-15','completed',['present']);
  assert.equal((await f.summary(f.actor,new URLSearchParams('weeks=1'))).sessionsCounted,1);
  f.tables.sessions.push({...f.tables.sessions[1],id:'test-duplicate'});await assert.rejects(f.summary(f.actor,new URLSearchParams('weeks=1')),status(409));
});
test('summary rechecks authority after reads and refuses query overflow',async()=>{
  const f=fixture();let checks=0;await assert.rejects(f.summary({...f.actor,check:async()=>++checks===1},new URLSearchParams()),status(403));
  f.tables.serviceSessions=Array.from({length:2081},(_,i)=>({id:'test-v'+i,date:'2026-11-13',schoolId:'test-school',groupIds:['test-group']}));await assert.rejects(f.summary(f.actor,new URLSearchParams()),status(413));
});
test('HTTP summary supports GET only and leaves dashboard query contract intact',async()=>{
  const f=fixture(),a1={scheduling:{enabled(){}},attendanceSummary:f.summary,authorize:async()=>f.actor};
  async function route(method,path){let result;await msaRoute({req:{method,headers:{host:'127.0.0.1:1234'},socket:{localPort:1234}},url:new URL(path,'http://127.0.0.1:1234'),authorization:'Bearer fixture',local:true,adminAuthentication:{a1,authorize:async()=>({kind:'none'})},send:(code,body)=>{result={code,body};}});return result;}
  assert.equal((await route('GET','/api/stage9b2/attendance-summary?weeks=1')).code,200);
  for(const method of ['POST','PUT','DELETE','HEAD','OPTIONS'])await assert.rejects(route(method,'/api/stage9b2/attendance-summary'),status(405));
  await assert.rejects(route('GET','/api/stage9b2/dashboard?weeks=1'),status(400));
});
test('msaRoute actor.check stays quiet on 401/403 and logs unexpected errors without leaking the token',async t=>{
  const logged=[];const orig=console.error;console.error=(...args)=>logged.push(args.join(' '));
  t.after(()=>{console.error=orig;});
  const secret='Bearer secret-token-value-must-never-appear-in-logs';
  async function invokeCheck(secondError){
    let calls=0,checked;
    const a1={scheduling:{enabled(){}},attendanceSummary:async actor=>{checked=await actor.check();return {checked};},authorize:async()=>{calls++;if(calls===1)return {kind:'msa',uid:'u1',revision:1};throw secondError;}};
    let res;await msaRoute({req:{method:'GET',headers:{host:'127.0.0.1:1234'},socket:{localPort:1234}},url:new URL('/api/stage9b2/attendance-summary','http://127.0.0.1:1234'),authorization:secret,local:true,adminAuthentication:{a1,authorize:async()=>({kind:'none'})},send:(code,body)=>{res={code,body};}});
    return res.body.checked;
  }
  assert.equal(await invokeCheck(Object.assign(Error('Sesi akun tidak berlaku.'),{status:401,adminAccountError:true})),false);
  assert.equal(logged.length,0);
  assert.equal(await invokeCheck(Object.assign(Error('Sesi akun tidak berlaku.',{cause:Object.assign(Error('secret-in-message-never-logged'),{code:'UNAVAILABLE'})}),{status:401,adminAccountError:true})),false);
  assert.equal(logged.length,1);assert.match(logged[0],/UNAVAILABLE/);assert.doesNotMatch(logged[0],/secret-token-value|secret-in-message/);
  assert.equal(await invokeCheck(new TypeError('sensitive-detail-never-logged')),false);
  assert.equal(logged.length,2);assert.match(logged[1],/TypeError/);assert.doesNotMatch(logged[1],/secret-token-value|sensitive-detail/);
  // partnersRoute (and all routes in msa-route.mjs) share the same allowlist-only actor.check() logger.
  let calls=0,checked;
  const a1={homeSummary:{enabled(){},summary:async actor=>{checked=await actor.check();return {checked};}},authorize:async()=>{calls++;if(calls===1)return {kind:'msa',uid:'u1',revision:1};throw Object.assign(Error('token-never-logged'),{code:'DEADLINE_EXCEEDED'});}};
  let out;await partnersRoute({req:{method:'GET',headers:{host:'127.0.0.1:1234'},socket:{localPort:1234}},url:new URL('/api/stage9a/organizations/org-a/home','http://127.0.0.1:1234'),authorization:secret,local:true,adminAuthentication:{a1,authorize:async()=>({kind:'none'})},send:(code,body)=>{out={code,body};}});
  assert.equal(out.body.checked,false);assert.equal(logged.length,3);assert.match(logged[2],/DEADLINE_EXCEEDED/);assert.doesNotMatch(logged[2],/secret-token-value|token-never-logged/);
});
test('portal dispatch rejects absent session with 401 for summary route',async()=>{
  const portal=createPortalSessions({}),req={url:'/api/portal/dispatch/api/stage9b2/attendance-summary',method:'GET',headers:{host:'127.0.0.1:1234','x-msa-portal':'1'},socket:{localPort:1234}},res={writeHead(n){this.status=n;},end(){}};
  assert.equal(await portal.handle(req,res,new URL(req.url,'http://127.0.0.1:1234')),true);assert.equal(res.status,401);portal.close();
});
test('authenticated portal cookie dispatch reaches summary and legacy Superadmin uses live policy',async()=>{
  const f=fixture(),a1={scheduling:{enabled(){}},attendanceSummary:f.summary,accounts:{list:async()=>({})},authorize:async()=>f.actor,login:async()=>({token:'test-token'})};
  const authentication={a1,authorize:async()=>({kind:'none'}),revoke(){}};
  const portal=createPortalSessions(authentication),request=(path,method='GET')=>({url:path,method,rawHeaders:[],headers:{host:'127.0.0.1:1234',origin:'http://127.0.0.1:1234','x-msa-portal':'1','content-type':'application/json'},socket:{localPort:1234},setTimeout(){},async *iterator(){yield Buffer.from(JSON.stringify({username:'fixture',password:'fictional-password'}));}}),response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(n){this.status=n;},end(body){this.body=JSON.parse(body);}});
  const login=request('/api/portal/login','POST'),logged=response();await portal.handle(login,logged,new URL(login.url,'http://127.0.0.1:1234'));assert.equal(logged.status,200);
  const req=request('/api/portal/dispatch/api/stage9b2/attendance-summary?weeks=1'),res=response();req.headers.cookie=logged.headers['Set-Cookie'].split(';')[0];
  assert.equal(await portal.handle(req,res,new URL(req.url,'http://127.0.0.1:1234')),false);assert.equal(req.headers.authorization,'Bearer test-token');
  await msaRoute({req,url:new URL(req.url,'http://127.0.0.1:1234'),authorization:req.headers.authorization,local:true,adminAuthentication:authentication,send:(n,body)=>{res.status=n;res.body=body;}});assert.equal(res.status,200);assert.equal(res.body.periodWeeks,1);portal.close();
  f.tables.adminSecurity=[{id:'owner',uid:'test-owner'}];f.tables.adminAccounts=[{id:'test-owner',uid:'test-owner',state:'active',role:'superadmin',revision:1}];
  assert.equal((await f.summary({...f.actor,kind:'legacy'},new URLSearchParams())).periodWeeks,12);
  f.tables.adminAccounts[0].state='disabled';await assert.rejects(f.summary({...f.actor,kind:'legacy'},new URLSearchParams()),status(403));
});

test('canRead (modul dasbor di portal) benar untuk Superadmin, Mentor tertaut dan PIC; 403 untuk peran lain; tanpa membaca batch',async()=>{
  for(const make of [fixture,mentorFixture,picFixture]){const f=make();f.reads.length=0;assert.equal(await f.summary.canRead(f.actor),true);assert.ok(!f.reads.some(r=>['sessions','serviceSessions'].includes(r.name)));}
  const f=fixture();f.tables.msaAccounts[0].roles=[{role:'volunteer',status:'active',scope:{organizationId:'test-org'}}];await assert.rejects(f.summary.canRead(f.actor),status(403));
  await assert.rejects(f.summary.canRead(null),status(401));
  const g=picFixture();g.tables.adminAccounts[0].state='revoked';await assert.rejects(g.summary.canRead(g.actor),status(403));
});

test('tinjauan adversarial: batch hanya dibaca per kelompok terpilih dan notice tidak mendahului cakupan kelompok',async()=>{
  const f=mentorFixture();f.batch('test-own','2026-11-13','completed',['present','absent']);
  f.tables.groups.push({id:'test-other',schoolId:'test-school',name:'Kelompok Lain Fiktif'});f.tables.serviceSessions[0].groupIds.push('test-other');
  f.tables.sessions.push({id:'batch-other',schoolId:'test-school',groupId:'test-other',serviceSessionId:'test-own',state:'completed',revision:1,records:[{studentId:'test-other-child',status:'present'}]});
  f.reads.length=0;const r=await readSummary(f,'weeks=52');
  assert.deepEqual(r.groups.map(g=>g.groupId),['test-group']);assert.equal(r.groups[0].latest.total,2);
  const batchReads=f.reads.filter(x=>x.name==='sessions');assert.ok(batchReads.length>0);
  assert.ok(batchReads.every(x=>x.filters.some(([k,op,v])=>k==='groupId'&&op==='=='&&v==='test-group')),'kueri batch harus dibatasi ke kelompok berizin');
  // Dua sekolah dalam cakupan: groupId di luar cakupan tanpa schoolId tetap 403; groupId berizin mendapat notice.
  f.tables.schools.push({id:'test-school2',name:'Sekolah Kedua Fiktif'});f.tables.groups.push({id:'test-group2',schoolId:'test-school2',name:'Kelompok Sekolah Kedua'});
  f.tables.defaultMentorAssignments.push({id:'test-assignment2',groupId:'test-group2',mentorId:'test-mentor',effectiveFrom:'2026-11-14'});
  await assert.rejects(readSummary(f,'groupId=test-other'),status(403));await assert.rejects(readSummary(f,'groupId=test-tidak-ada'),status(403));
  assert.match((await readSummary(f,'groupId=test-group')).notice,/Pilih sekolah/);
});

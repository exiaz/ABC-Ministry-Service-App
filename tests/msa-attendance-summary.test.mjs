import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaAttendanceSummary} from '../backend/msa-attendance-summary.mjs';
import {createMsaAccounts} from '../backend/msa-accounts.mjs';
import {msaRoute} from '../backend/msa-http.mjs';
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
  return {tables,reads,actor,summary,batch,accounts};
}
const keys=(value,allowed)=>assert.deepEqual(Object.keys(value).sort(),allowed.split(' ').sort());
const status=n=>e=>e.status===n;

test('summary uses current batches, completed trend, draft latest and explicit response allowlists',async()=>{
  const f=fixture();f.batch('test-old','2026-10-30','completed',['present','absent','excused']);f.batch('test-new','2026-11-06','completed',['absent','absent','present']);f.batch('test-draft','2026-11-13','draft',['unmarked']);
  // Simulate the current stored revision after a correction, not a history snapshot.
  f.tables.sessions[1].records[0].status='present';f.tables.sessions[1].revision=3;
  const r=await f.summary(f.actor,new URLSearchParams()),g=r.groups[0];
  keys(r,'periodWeeks groups sessionsCounted notice');keys(g,'groupId groupName schoolName latest trend deltaPresentVsPrevious averagePresentLast3');keys(g.latest,'serviceSessionId date state present excused absent unmarked total');g.trend.forEach(t=>keys(t,'date present total'));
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
test('one-child group is available only to Superadmin; all other roles denied before attendance reads',async()=>{
  const f=fixture();f.batch('test-one','2026-11-13','completed',['excused']);const r=await f.summary(f.actor,new URLSearchParams());assert.equal(r.groups[0].latest.total,1);assert.equal(r.groups[0].latest.excused,1);
  for(const role of ['admin','pic','mentor','volunteer']){f.tables.msaAccounts[0].roles=[{role,status:'active',scope:{organizationId:'test-org',schoolId:'test-school',groupId:'test-group'}}];f.reads.length=0;await assert.rejects(f.summary(f.actor,new URLSearchParams()),status(403));assert.ok(!f.reads.some(r=>['schools','groups','sessions'].includes(r.name)));}
});
test('summary rejects stale, revoked and inactive Superadmin',async()=>{
  const f=fixture();await assert.rejects(f.summary({...f.actor,revision:2},new URLSearchParams()),status(403));await assert.rejects(f.summary({...f.actor,check:async()=>false},new URLSearchParams()),status(403));f.tables.msaAccounts[0].state='suspended';await assert.rejects(f.summary(f.actor,new URLSearchParams()),status(403));
});
test('summary validates filters, school selection, scope and group cap',async()=>{
  const f=fixture();for(const q of ['weeks=0','weeks=53','weeks=-1','weeks=1.5','weeks=01','weeks=','weeks=NaN','weeks=1&weeks=2','other=x','groupId=','schoolId=a/b'])await assert.rejects(f.summary(f.actor,new URLSearchParams(q)),status(400));
  for(const q of ['schoolId=test-other','groupId=test-other'])await assert.rejects(f.summary(f.actor,new URLSearchParams(q)),status(403));
  f.tables.schools.push({id:'test-second',name:'Sekolah Fiktif 2'});await assert.rejects(f.summary(f.actor,new URLSearchParams()),status(400));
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

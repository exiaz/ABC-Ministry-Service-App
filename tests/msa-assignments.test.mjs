import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {once} from 'node:events';
import {accountDutyLimit,createMsaCore} from '../backend/msa-core.mjs';
import {createMsaAssignments} from '../backend/msa-assignments.mjs';
import {createMsaAuthentication} from '../backend/msa-auth.mjs';
import {createMsaAccess} from '../backend/msa-access.mjs';
import {createRosterServer} from '../backend/server.mjs';
import {loadSnapshot} from '../backend/msa-authz-store.mjs';
import {evaluate} from '../backend/msa-authz.mjs';
import {effectiveMentor} from '../assignments.js';
import {jakartaToday} from '../dates.js';

const NOW=1800000000000;
function fixture(t,{namespace='test-assignments',now=()=>NOW}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='1');
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.equal(op,'==');return query(name,[...filters,[k,v]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},disabled=new Set(),auth={getUser:async uid=>({uid,disabled:disabled.has(uid)})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want])=>field.split('.').reduce((value,key)=>value?.[key],v)===want)).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{assert.ok(!data.has(ref.path));writes.push([ref.path,row]);}};
    const result=await fn(tx);for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }};
  for(const uid of ['supervisor','recipient','other'])put('msaAccounts',uid,{uid,username:uid,fullName:'Fiktif '+uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:uid==='supervisor'?'supervisor':'staff',providerAlias:'PRIVATE'});
  for(const org of ['org-a','org-b'])put('msaCoreOrganizations',org,{id:org,status:'active',revision:1,ownerUid:'owner'});
  const grant=(key,uid,roleId='volunteer',organizationId='org-a',patch={})=>put('msaRoleGrants',key,{id:key,uid,roleId,scope:{type:'organization',organizationId},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0,...patch});
  grant('giver','supervisor','supervisor','org-a',{validUntil:NOW+500000});grant('member','recipient');grant('other','other','volunteer','org-b');
  put('msaCorePrograms','program',{id:'program',organizationId:'org-a',name:'Program fiktif',status:'active',validUntil:NOW+1000000});
  for(const key of ['event','event-2'])put('msaServiceEvents',key,{id:key,name:'Pelayanan fiktif',organizationId:'org-a',programId:'program',startAt:NOW,status:'published'});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now}),actor={uid:'supervisor',revision:1,check:async()=>true};
  const api=createMsaAssignments({db,root,auth,core,now});
  return {data,put,grant,disabled,actor,db,root,auth,core,api};
}
const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Penugasan fiktif',confirmed:true,...patch});
const spec=(patch={})=>({uid:'recipient',type:'event-pic',resourceId:'event',validUntil:NOW+100000,...patch});
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);
async function decision(f,uid,permission,key='event'){
  return f.db.runTransaction(async tx=>{
    const {input}=await loadSnapshot(tx,{root:f.root,actor:{uid,revision:1},organizationId:'org-a',subject:f.core.authority.subject,now:()=>NOW,providerCheck:async uid=>!f.disabled.has(uid)});
    input.resource={...input.resource,type:'event',id:key,event:f.data.get('msaServiceEvents/'+key),programId:'program',program:f.data.get('msaCorePrograms/program')};
    return evaluate({...input,permission}).allowed;
  });
}

test('2C supervisor assigns bounded PIC/team; preview impact is server-owned; replay and stale revision',async t=>{
  const f=fixture(t),{api:a,actor:u}=f;
  const p=await a.preview(u,'org-a',spec());assert.equal(p.maxValidUntil,NOW+500000);assert.match(p.limitText,/batas kewenangan/);assert.ok(p.impact.includes('Melihat tim pelayanan ini'));assert.ok(p.impact.includes('Menyunting susunan acara pelayanan ini'));assert.ok(p.impact.every(line=>typeof line==='string'&&line),'every permission has a label');assert.ok(!JSON.stringify(p).includes('roleId'));
  const v=control(spec());assert.equal((await a.save(u,'org-a','pic',v)).revision,1);assert.equal((await a.save(u,'org-a','pic',v)).revision,1);
  await rejects(()=>a.save(u,'org-a','another',v),409);await rejects(()=>a.save(u,'org-a','pic',control(spec())),409);
  await rejects(()=>a.save(u,'org-a','too-long',control(spec({validUntil:NOW+500001}))),403);
  await a.save(u,'org-a','team',control(spec({type:'event-team'})));assert.equal((await a.list(u,'org-a',{resourceType:'event',resourceId:'event'})).teamSize,1);
  assert.equal(await decision(f,'recipient','team:read'),true);assert.equal(await decision(f,'recipient','team:read','event-2'),false);
  assert.equal((await a.list({uid:'recipient',revision:1,check:async()=>true},'org-a',{resourceType:'event',resourceId:'event'})).assignments.length,2);
  f.data.get('msaRoleGrants/giver').status='revoked';assert.equal(await decision(f,'recipient','events:read'),false);
  f.grant('manager','supervisor','org-manager');const result=await a.list(u,'org-a',{resourceType:'event',resourceId:'event'});assert.equal(result.assignments[0].statusLabel,'Perlu ditugaskan ulang');assert.equal(result.teamSize,0);
});

test('2C rejects second delegation, invalid recipients, unrelated orgs, oversized queries and final recheck',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  await a.save(u,'org-a','pic',control(spec()));
  await rejects(()=>a.save({uid:'recipient',revision:1,check:async()=>true},'org-a','second',control(spec({uid:'supervisor'}))),403);
  await rejects(()=>a.preview(u,'org-a',spec({uid:'other'})),403);
  f.data.get('msaAccounts/recipient').identity.state='pending';await rejects(()=>a.preview(u,'org-a',spec()),403);
  f.data.get('msaAccounts/recipient').identity.state='verified';f.disabled.add('recipient');await rejects(()=>a.preview(u,'org-a',spec()),403);f.disabled.clear();
  await rejects(()=>a.candidates(u,'org-b',{q:'Fiktif'}),403);
  const found=await a.candidates(u,'org-a',{q:'Fiktif'});assert.deepEqual(found.accounts.map(a=>a.uid),['supervisor','recipient']);assert.ok(!JSON.stringify(found).includes('PRIVATE'));
  let checks=0;u.check=async()=>++checks<2;await rejects(()=>a.save(u,'org-a','failed',control(spec())),403);assert.equal(f.data.has('msaAssignments/failed'),false);u.check=async()=>true;
  for(let n=0;n<201;n++)f.put('msaAssignments','a'+n,{resource:{type:'event',id:'event',organizationId:'org-a'}});await rejects(()=>a.list(u,'org-a',{resourceType:'event',resourceId:'event'}),409);
});

test('2C tags are scoped, tiered, revision-bound, audited, and cannot be self-assigned; definitions require Superadmin',async t=>{
  const f=fixture(t),a=f.api.tags,u=f.actor;
  assert.equal((await a.catalog(u,'org-a')).tags.length,1);assert.equal((await a.catalog(u,'org-a')).tags.length,1);
  const tag=control({label:'Fiktif',color:'yellow',description:'Tag fiktif',assignableBy:'manager',order:1,status:'active'});
  await rejects(()=>a.save(u,'org-a','manager-only',tag),403);
  f.grant('super','supervisor','platform-superadmin','org-a',{scope:{type:'platform'}});await a.save(u,'org-a','manager-only',tag);
  f.data.get('msaRoleGrants/super').status='revoked';
  const assign=control({status:'active',accountRevision:1});
  const saved=await a.assign(u,'org-a','recipient','fulltimer',assign);assert.equal(saved.revision,1);assert.equal((await a.assign(u,'org-a','recipient','fulltimer',assign)).revision,1);
  await rejects(()=>a.assign(u,'org-a','recipient','manager-only',control({status:'active',accountRevision:1})),403);
  await rejects(()=>a.assign(u,'org-a','supervisor','fulltimer',assign),403);
  await rejects(()=>a.assign(u,'org-b','other','fulltimer',assign),403);
  await rejects(()=>a.assign(u,'org-a','recipient','fulltimer',control({status:'active',accountRevision:2,expectedRevision:1})),409);
  f.grant('manager','supervisor','org-manager');await a.assign(u,'org-a','recipient','manager-only',control({status:'active',accountRevision:1}));
  await a.assign(u,'org-a','recipient','fulltimer',control({status:'revoked',accountRevision:1,expectedRevision:1}));
  assert.equal((await a.account(u,'org-a','recipient')).tags.find(t=>t.tagId==='fulltimer').status,'revoked');
  assert.ok([...f.data.keys()].some(k=>k.startsWith('msaAssignmentAudit/')));
  const provider=f.auth.getUser;let targetChecks=0;
  f.auth.getUser=async uid=>uid==='recipient'&&++targetChecks>3?{uid,disabled:true}:provider(uid);
  const auditCount=[...f.data.values()].filter(v=>v.collection==='msaAccountTags').length;
  await rejects(()=>a.assign(u,'org-a','recipient','fulltimer',control({status:'active',accountRevision:1,expectedRevision:2})),403);
  assert.equal([...f.data.values()].filter(v=>v.collection==='msaAccountTags').length,auditCount);
  assert.equal((f.data.get('msaAccountTags/'+saved.id)).revision,2);
});

test('2C divisions require staff category AND live fulltimer; moves, archival, ending retain history',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,division=control({programId:'program',label:'Panggung',order:0,status:'active'});
  await rejects(()=>a.saveDivision(u,'org-a','stage',division),403);
  f.put('msaTags','fulltimer',{status:'active',revision:1});f.put('msaAccountTags','staff-tag',{uid:u.uid,tagId:'fulltimer',organizationId:'org-a',status:'active',accountRevision:1,revision:1});
  await a.saveDivision(u,'org-a','stage',division);
  f.data.get('msaAccounts/supervisor').category='volunteer';await rejects(()=>a.saveDivision(u,'org-a','another',division),403);f.data.get('msaAccounts/supervisor').category='staff';
  await a.save(u,'org-a','team',control(spec({type:'event-team'})));
  await a.save(u,'org-a','team',control(spec({type:'event-division',divisionId:'stage',expectedRevision:1})));
  assert.equal(f.data.get('msaAssignments/team').divisionId,'stage');assert.equal(await decision(f,'recipient','team:read'),true);
  await a.saveDivision(u,'org-a','stage',{...division,requestId:randomUUID(),expectedRevision:1,status:'archived'});
  await rejects(()=>a.save(u,'org-a','new',control(spec({type:'event-division',divisionId:'stage'}))),403);
  await a.save(u,'org-a','team',control(spec({type:'event-division',divisionId:'stage',status:'ended',expectedRevision:2})));
  assert.equal((await a.list(u,'org-a',{resourceType:'event',resourceId:'event'})).assignments[0].statusLabel,'Berakhir');
  assert.equal([...f.data.values()].filter(v=>v.collection==='msaAssignments').length,3);
});

test('profile lists duties made in Penugasan while the server honors them, once per duty',async t=>{
  const f=fixture(t),{api:a,actor:u}=f,me={uid:'recipient',revision:1,check:async()=>true};
  const access=createMsaAccess({...f,now:()=>NOW,accounts:{authorizeManager:async()=>{throw Object.assign(Error('Ditolak'),{status:403});}}}),mine=async()=>(await access.profile(me)).organizations;
  assert.deepEqual(await mine(),[],'a Volunteer role alone opens no organization');
  await a.save(u,'org-a','team',control(spec({type:'event-team'})));
  await a.save(u,'org-a','team-longer',control(spec({type:'event-team',validUntil:NOW+200000})));
  const until=n=>new Date(NOW+n).toISOString();
  let orgs=await mine();assert.deepEqual(orgs.map(o=>[o.id,o.modules]),[['org-a',[]]],'a duty adds no module');
  assert.deepEqual(orgs[0].assignments,[{label:'Tim Pelayanan fiktif',until:until(200000)}]);
  await a.save(u,'org-a','pic',control(spec({resourceId:'event-2'})));await a.save(u,'org-a','program',control(spec({type:'program-pic',resourceId:'program'})));
  assert.deepEqual((await mine())[0].assignments.map(d=>d.label).sort(),['PIC Pelayanan fiktif','PIC Program fiktif','Tim Pelayanan fiktif']);
  assert.deepEqual((await access.profile(u)).organizations[0].assignments,[],'duties of others stay out');
  f.data.get('msaCorePrograms/program').status='inactive';assert.deepEqual(await mine(),[]);f.data.get('msaCorePrograms/program').status='active';
  f.data.get('msaRoleGrants/giver').status='revoked';assert.deepEqual(await mine(),[],'the giver lost the authority');f.data.get('msaRoleGrants/giver').status='active';
  process.env.ABC_MSA_AUTHZ_M3='0';assert.deepEqual(await mine(),[],'M3 switch off');process.env.ABC_MSA_AUTHZ_M3='1';
  for(const key of ['team','team-longer','pic','program'])f.data.get('msaAssignments/'+key).validUntil=NOW;assert.deepEqual(await mine(),[],'expired');
});

test('2C type deadlines, independent Superadmin assignments, existing ADR rows and program-source recipients',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  f.grant('giver','supervisor','supervisor','org-a');
  assert.equal((await a.preview(u,'org-a',spec())).maxValidUntil,NOW+7*86400000);
  await rejects(()=>a.preview(u,'org-a',spec({validUntil:NOW+7*86400000+1})),403);
  f.data.get('msaRoleGrants/member').scope={type:'program',organizationId:'org-a',programId:'program'};
  f.data.get('msaRoleGrants/member').roleId='staff';
  await a.save(u,'org-a','program-member',control(spec({type:'event-team'})));
  delete f.data.get('msaAssignments/program-member').organizationId;
  assert.equal((await a.list(u,'org-a',{resourceType:'event',resourceId:'event'})).assignments.length,1);
  f.grant('absolute','supervisor','platform-superadmin','org-a',{scope:{type:'platform'}});
  await a.save(u,'org-a','super-pic',control(spec()));f.data.get('msaRoleGrants/absolute').status='revoked';
  assert.equal(await decision(f,'recipient','events:edit'),true);
  f.data.get('msaAssignments/program-member').validUntil=NOW;
  assert.equal((await a.list(u,'org-a',{resourceType:'event',resourceId:'event'})).assignments.find(a=>a.id==='program-member').statusLabel,'Berakhir');
});

test('2D program PIC uses a one-year package and needs no program end or extra supervisor source',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,v=spec({type:'program-pic',resourceId:'program'});
  delete f.data.get('msaCorePrograms/program').validUntil;
  const preview=await a.preview(u,'org-a',v);assert.match(preview.impact[0],/membaca, membuat dan mengubah pelayanan/);
  await a.save(u,'org-a','program-pic',control(v));
  assert.equal((await a.list(u,'org-a',{resourceType:'program',resourceId:'program'})).assignments[0].statusLabel,'Aktif');
  for(const p of ['events:read','events:create','events:edit'])assert.equal(await decision(f,'recipient',p),true,p);
  for(const p of ['events:publish','events:cancel','assignments:manage'])assert.equal(await decision(f,'recipient',p),false,p);
  f.grant('giver','supervisor','supervisor');
  assert.equal((await a.preview(u,'org-a',v)).maxValidUntil,NOW+365*86400000);
  await rejects(()=>a.preview(u,'org-a',{...v,validUntil:NOW+365*86400000+1}),403);
  f.put('msaCorePrograms','other-program',{id:'other-program',organizationId:'org-a',status:'active'});
  f.data.get('msaServiceEvents/event-2').programId='other-program';assert.equal(await decision(f,'recipient','events:edit','event-2'),false);
  f.data.get('msaAssignments/program-pic').validUntil=NOW;assert.equal(await decision(f,'recipient','events:edit'),false);
  f.data.get('msaAssignments/program-pic').validUntil=NOW+100000;f.data.get('msaRoleGrants/giver').status='revoked';f.grant('replacement','supervisor','org-manager');
  assert.equal((await a.list(u,'org-a',{resourceType:'program',resourceId:'program'})).assignments[0].statusLabel,'Perlu ditugaskan ulang');
});

test('2D mentor HTTP mutations preserve historical hashes, sync future snapshots, reject stale/replayed/outside writes',async t=>{
  const f=fixture(t,{now:Date.now}),a=f.api,u=f.actor,today=jakartaToday(),date=days=>new Date(Date.parse(today+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  f.grant('giver','supervisor','supervisor');
  f.put('msaCoreLegacySources','org-a',{organizationId:'org-a',namespace:f.root.id,status:'active',scopes:[{schoolId:'school',groupId:'group',serviceSessionId:'future'}]});
  f.put('groups','group',{id:'group',schoolId:'school',name:'Kelompok fiktif'});
  for(const [id,name] of [['mentor-lupi','Kak Lupi'],['mentor-chriz','Kak Chriz'],['mentor-old','Mentor lama']])f.put('mentors',id,{id,name,private:'PRIVATE'});
  for(const [id,day] of [['past',-2],['before',1],['future',3]])f.put('serviceSessions',id,{id,schoolId:'school',date:date(day),groupIds:['group'],legacy:false});
  f.put('defaultMentorAssignments','baseline',{id:'baseline',groupId:'group',mentorId:'mentor-lupi',effectiveFrom:'0001-01-01',baseline:true});
  f.put('mentorAssignmentSnapshots','past',{id:'past',groupId:'group',serviceSessionId:'past',serviceDate:date(-2),mentorId:'mentor-old',mentorName:'Mentor lama',source:'default',assignmentId:'baseline',capturedAt:'2026-01-01'});
  f.put('sessions','past-batch',{id:'past-batch',groupId:'group',mentor:'Mentor lama'});f.put('records','past-attendance',{id:'past-attendance',status:'present'});
  const frozen=['defaultMentorAssignments/baseline','mentorAssignmentSnapshots/past','sessions/past-batch','records/past-attendance'],digest=()=>createHash('sha256').update(JSON.stringify(frozen.map(k=>f.data.get(k)))).digest('hex'),before=digest();
  const authentication={authorize:async()=>({kind:'unauthenticated'}),a1:{assignments:a,authorize:async()=>({uid:u.uid,revision:1})}},server=createRosterServer({adminAuthentication:authentication});
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/api/stage9a/organizations/org-a/assignments/mentors',path=base+'/group';
  const post=(url,v,method='POST')=>fetch(url,{method,headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(v)});
  const v=control({mentorId:'mentor-chriz',effectiveFrom:date(2)}),r=await post(path+'/permanent',v,'PUT');assert.equal(r.status,200);const saved=await r.json();
  assert.deepEqual(await (await post(path+'/permanent',v)).json(),saved);
  assert.equal((await post(path+'/permanent',{...v,mentorId:'mentor-lupi'})).status,409);
  assert.equal((await post(path+'/permanent',control({mentorId:'mentor-chriz',effectiveFrom:date(-1)}))).status,400);
  assert.equal((await post(base+'/outside/permanent',control({mentorId:'mentor-chriz',effectiveFrom:date(2)}))).status,403);
  assert.equal((await post(path+'/permanent',control({mentorId:'mentor-old',effectiveFrom:date(4)}))).status,400);
  const temporary=control({mentorId:'mentor-lupi'}),temporaryPath=path+'/sessions/future/temporary';
  assert.equal((await post(temporaryPath,temporary)).status,200);assert.equal((await post(temporaryPath,temporary)).status,200);
  assert.equal((await post(path+'/sessions/past/temporary',control({mentorId:'mentor-chriz'}))).status,400);
  f.put('serviceSessions','wrong-school',{id:'wrong-school',schoolId:'another-school',date:date(3),groupIds:['group']});
  assert.equal((await post(path+'/sessions/wrong-school/temporary',control({mentorId:'mentor-chriz'}))).status,400);
  const model=()=>Object.fromEntries(['mentors','defaultMentorAssignments','sessionMentorOverrides','serviceSessions','mentorAssignmentSnapshots'].map(name=>[name,[...f.data].filter(([key])=>key.startsWith(name+'/')).map(([,v])=>v)]));
  assert.equal(effectiveMentor(model(),'group','before').mentorId,'mentor-lupi');assert.equal(effectiveMentor({...model(),sessionMentorOverrides:[]},'group','future').mentorId,'mentor-chriz');
  assert.equal(effectiveMentor(model(),'group','future').mentorId,'mentor-lupi');assert.equal(effectiveMentor(model(),'group','past').mentorId,'mentor-old');
  assert.equal(digest(),before);assert.equal([...f.data.keys()].filter(k=>k.startsWith('mentorAssignmentEvents/')).length,2);
  assert.ok(model().mentorAssignmentSnapshots.some(s=>s.serviceSessionId==='future'&&s.source==='temporary'));
  const list=await (await fetch(base)).json();assert.equal(list.canChange,true);assert.equal(list.groups[0].canChange,true);assert.equal(list.groups[0].sessions.length,2);assert.equal(list.mentors.length,2);assert.ok(!JSON.stringify(list).includes('PRIVATE'));
  await rejects(()=>a.changeMentor(u,'org-a','group','permanent',control({mentorId:'mentor-lupi',effectiveFrom:date(2),existingId:saved.id,expectedRevision:7})),409);
  await rejects(()=>a.changeMentor(u,'org-a','group','permanent',control({mentorId:'mentor-chriz',effectiveFrom:date(4),existingId:'baseline'})),409);
  await a.changeMentor(u,'org-a','group','permanent',control({mentorId:'mentor-lupi',effectiveFrom:date(2),existingId:saved.id,expectedRevision:1}));assert.equal(f.data.get('defaultMentorAssignments/'+saved.id).revision,2);assert.equal(digest(),before);
  const count=f.data.size;let checks=0;u.check=async()=>++checks<2;await rejects(()=>a.changeMentor(u,'org-a','group','permanent',control({mentorId:'mentor-chriz',effectiveFrom:date(5)})),403);assert.equal(f.data.size,count);u.check=async()=>true;
  f.data.get('groups/group').schoolId='other-school';await rejects(()=>a.changeMentor(u,'org-a','group','temporary',control({mentorId:'mentor-chriz'}),'future'),403);
});

test('2C HTTP routes, safe mentor adapter, program scope portal module, service wiring and flag gates',async t=>{
  const f=fixture(t),authentication={authorize:async()=>({kind:'unauthenticated'}),a1:{assignments:f.api,authorize:async()=>({uid:f.actor.uid,revision:1})}};
  const server=createRosterServer({adminAuthentication:authentication});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/api/stage9a/organizations/org-a/assignments';
  const post=(url,v)=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(v)});
  assert.equal((await post(base+'/preview',spec())).status,200);assert.equal((await post(base+'/pic',control(spec()))).status,200);
  assert.equal((await fetch(base+'?resourceType=event&resourceId=event')).status,200);assert.equal((await fetch(base+'?resourceId=event&resourceId=event')).status,400);
  f.put('msaCoreLegacySources','org-a',{organizationId:'org-a',namespace:f.root.id,status:'active',scopes:[{groupId:'group',schoolId:'school',serviceSessionId:'visit'}]});
  f.put('groups','group',{id:'group',schoolId:'school',name:'Kelompok fiktif'});f.put('mentors','mentor',{id:'mentor',name:'Mentor fiktif'});f.put('defaultMentorAssignments','default',{id:'default',groupId:'group',mentorId:'mentor',effectiveFrom:'2026-01-01'});
  const mentor=await (await fetch(base+'/mentors')).json();assert.equal(mentor.groups[0].mentor.mentorId,'mentor');assert.equal(mentor.canChange,true);assert.equal(mentor.groups[0].canChange,true);
  assert.equal((await post(base+'/mentors',{})).status,400);assert.equal(f.data.has('msaAssignments/mentor'),false);
  f.data.get('msaRoleGrants/giver').scope={type:'program',organizationId:'org-a',programId:'program'};
  const access=createMsaAccess({...f,now:()=>NOW,accounts:{authorizeManager:async()=>{throw Object.assign(Error('Ditolak'),{status:403});}}});
  assert.ok((await access.profile(f.actor)).organizations[0].modules.some(m=>m.href==='/msa-assignments.html'));
  assert.equal((await f.api.catalog(f.actor,'org-a',{programId:'program'})).events.length,2);
  const old=process.env.ABC_MSA_A2_2;process.env.ABC_MSA_A2_2='1';t.after(()=>old===undefined?delete process.env.ABC_MSA_A2_2:process.env.ABC_MSA_A2_2=old);
  const wired=createMsaAuthentication({...f,registrationEnabled:true,config:{},assertLocal:()=>{}});t.after(()=>wired.close());assert.ok(wired.assignments);assert.equal((await wired.assignments.preview(f.actor,'org-a',spec())).maxValidUntil,NOW+500000);
  for(const flag of ['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3']){process.env[flag]='0';assert.equal((await fetch(base+'?resourceType=event&resourceId=event')).status,503);await rejects(()=>f.api.preview(f.actor,'org-a',spec()),503);process.env[flag]='1';}
  const outside=fixture(t,{namespace:'operational'});await rejects(()=>outside.api.preview(outside.actor,'org-a',spec()),503);
});

test('2C catalogue works for program-only supervisors and fails closed without any program or event access',async t=>{
  const empty=fixture(t);for(const k of [...empty.data.keys()])if(/^msa(CorePrograms|ServiceEvents)\//.test(k))empty.data.delete(k);
  assert.deepEqual(await empty.api.catalog(empty.actor,'org-a'),{programs:[],events:[]});
  const f=fixture(t),a=f.api,u=f.actor;
  f.put('msaCorePrograms','other-program',{id:'other-program',organizationId:'org-a',name:'Program lain',status:'active',validUntil:NOW+1000000});
  f.put('msaServiceEvents','other-event',{id:'other-event',name:'Pelayanan lain',organizationId:'org-a',programId:'other-program',startAt:NOW,status:'published'});
  f.data.get('msaRoleGrants/giver').scope={type:'program',organizationId:'org-a',programId:'program'};
  const all=await a.catalog(u,'org-a');
  assert.deepEqual(all.programs.map(p=>p.id),['program']);assert.deepEqual(all.events.map(e=>e.id).sort(),['event','event-2']);
  await rejects(()=>a.catalog(u,'org-a',{programId:'other-program'}),403);
  f.data.get('msaRoleGrants/giver').scope={type:'program',organizationId:'org-a',programId:'no-such-program'};
  await rejects(()=>a.catalog(u,'org-a'),403);
  f.data.get('msaRoleGrants/giver').status='revoked';
  await rejects(()=>a.catalog(u,'org-a'),403);
});

test('2C more than 200 assignments in one organization: saving, team lists and the holder stay open; the ceilings are per service and per person',async t=>{
  const f=fixture(t),{api:a,actor:u}=f,duty=(id,uid,event,patch={})=>f.put('msaAssignments',id,{id,uid,type:'event-team',resource:{type:'event',id:event,organizationId:'org-a'},scope:{type:'resource',resourceType:'event',id:event,organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0,validUntil:NOW-1,authority:'delegated',grantorUid:'supervisor',grantorSourceIds:['giver'],...patch});
  const snapshot=()=>f.db.runTransaction(async tx=>(await loadSnapshot(tx,{root:f.root,actor:{uid:'recipient',revision:1},organizationId:'org-a',subject:f.core.authority.subject,now:()=>NOW,providerCheck:async()=>true})).input);
  // One person served in 250 past services that nobody ended by hand; another service has 199 rows of its own.
  for(let n=0;n<250;n++)duty('lapsed-'+n,'recipient','past-'+n);
  for(let n=0;n<199;n++)duty('full-'+n,'someone-'+n,'event-2');
  await a.save(u,'org-a','pic',control(spec()));
  const team=await a.list(u,'org-a',{resourceType:'event',resourceId:'event'});assert.deepEqual([team.assignments.map(r=>r.id),team.teamSize],[['pic'],1]);
  assert.equal(await decision(f,'recipient','events:read'),true);assert.deepEqual((await snapshot()).assignments.map(r=>r.id),['pic'],'past duties are not judged again on every request');
  // Per service: the 200th fits, the 201st is refused with the reason, and the list still opens.
  await a.save(u,'org-a','last-seat',control(spec({resourceId:'event-2'})));
  await assert.rejects(()=>a.save(u,'org-a','one-more',control(spec({type:'event-team',resourceId:'event-2'}))),e=>e.status===409&&/200 penugasan/.test(e.message));
  assert.equal((await a.list(u,'org-a',{resourceType:'event',resourceId:'event-2'})).assignments.length,200);
  // Per person: refused before the account itself would stop opening; ending a duty makes room again.
  for(let n=250;n<accountDutyLimit-2;n++)duty('lapsed-'+n,'recipient','past-'+n);
  await assert.rejects(()=>a.save(u,'org-a','over',control(spec({type:'event-team'}))),e=>e.status===409&&/1\.000 penugasan/.test(e.message));
  assert.equal(f.data.has('msaAssignments/over'),false);assert.equal(await decision(f,'recipient','events:read'),true);
  await a.save(u,'org-a','last-seat',control(spec({resourceId:'event-2',expectedRevision:1,status:'ended'})));await a.save(u,'org-a','over',control(spec({type:'event-team'})));
  // Another organization's duties of the same person count too, and an unknown extra row still fails closed.
  duty('foreign','recipient','elsewhere',{resource:{type:'event',id:'elsewhere',organizationId:'org-b'}});await rejects(()=>snapshot(),409);
});

test('2C mentor tab reports canChange per group; a group-level restriction does not fail the tab or the server re-check',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  f.grant('giver','supervisor','supervisor');
  f.put('msaCoreLegacySources','org-a',{organizationId:'org-a',namespace:f.root.id,status:'active',scopes:[{schoolId:'school',groupId:'group',serviceSessionId:'s1'},{schoolId:'school',groupId:'group-2',serviceSessionId:'s2'}]});
  for(const [id,name] of [['group','Kelompok A'],['group-2','Kelompok B']])f.put('groups',id,{id,schoolId:'school',name});
  f.put('mentors','mentor',{id:'mentor',name:'Mentor fiktif'});
  f.put('msaRestrictions','deny-group-2',{id:'deny-group-2',uid:'supervisor',status:'active',permission:'assignments:manage',scope:{type:'group',organizationId:'org-a',namespace:f.root.id,schoolId:'school',groupId:'group-2'}});
  const res=await a.mentors(u,'org-a'),flag=Object.fromEntries(res.groups.map(g=>[g.id,g.canChange]));
  assert.deepEqual(flag,{group:true,'group-2':false});assert.equal(res.canChange,true);
  await rejects(()=>a.changeMentor(u,'org-a','group-2','permanent',control({mentorId:'mentor',effectiveFrom:'2099-01-01'})),403);
  f.put('msaRestrictions','deny-group',{id:'deny-group',uid:'supervisor',status:'active',permission:'assignments:manage',scope:{type:'group',organizationId:'org-a',namespace:f.root.id,schoolId:'school',groupId:'group'}});
  assert.equal((await a.mentors(u,'org-a')).canChange,false);
});

test('Kelompok-program link: Admin sets an append-only effective-dated link; program supervisors manage only mapped groups',async t=>{
  let clock=NOW;const f=fixture(t,{now:()=>clock}),a=f.api,prog=f.actor,admin={uid:'recipient',revision:1,check:async()=>true};
  const day=ms=>jakartaToday(new Date(ms)),date=n=>day(clock+n*86400000),link=(actor,g,v)=>a.setGroupProgram(actor,'org-a',g,control(v));
  f.data.get('msaAccounts/recipient').category='supervisor';f.grant('admin','recipient','supervisor');
  Object.assign(f.data.get('msaRoleGrants/giver'),{scope:{type:'program',organizationId:'org-a',programId:'program'},validUntil:undefined});
  f.put('msaCorePrograms','other-program',{id:'other-program',organizationId:'org-a',name:'Program lain',status:'active'});
  f.put('msaCorePrograms','archived',{id:'archived',organizationId:'org-a',name:'Arsip',status:'archived'});
  f.put('msaCorePrograms','foreign',{id:'foreign',organizationId:'org-b',name:'Asing',status:'active'});
  f.put('msaCoreLegacySources','org-a',{organizationId:'org-a',namespace:f.root.id,status:'active',scopes:['g1','g2','g3'].map(g=>({schoolId:'school',groupId:g,serviceSessionId:'s-'+g}))});
  for(const g of ['g1','g2','g3'])f.put('groups',g,{id:g,schoolId:'school',name:'Kelompok '+g});
  f.put('groups','g4',{id:'g4',schoolId:'school',name:'Di luar sumber'});
  for(const m of ['mentor-lupi','mentor-chriz'])f.put('mentors',m,{id:m,name:'Mentor '+m});
  f.put('defaultMentorAssignments','base',{id:'base',groupId:'g1',mentorId:'mentor-lupi',effectiveFrom:'0001-01-01',baseline:true});
  const change=(g,patch={})=>a.changeMentor(prog,'org-a',g,'permanent',control({mentorId:'mentor-chriz',effectiveFrom:date(1),...patch}));
  const ids=async actor=>(await a.mentors(actor,'org-a')).groups.map(g=>g.id);
  // Unmapped: the program supervisor is denied on read and write; the org-scope Admin sees every group.
  await rejects(()=>a.mentors(prog,'org-a'),403);await rejects(()=>change('g1'),403);
  const all=await a.mentors(admin,'org-a');assert.deepEqual(all.groups.map(g=>g.id),['g1','g2','g3']);assert.equal(all.canLink,true);assert.equal(all.groups[0].programId,null);assert.equal(all.groups[0].programRevision,0);
  // Only Admin sets the link; invalid input and targets are rejected.
  await rejects(()=>link(prog,'g1',{programId:'program',effectiveFrom:date(0)}),403);
  await rejects(()=>link({uid:'other',revision:1,check:async()=>true},'g1',{programId:'program',effectiveFrom:date(0)}),403);
  for(const programId of ['archived','foreign','missing'])await rejects(()=>link(admin,'g1',{programId,effectiveFrom:date(0)}),400);
  for(const effectiveFrom of [date(-1),'2027-02-30','bukan-tanggal'])await rejects(()=>link(admin,'g1',{programId:'program',effectiveFrom}),400);
  await rejects(()=>link(admin,'g4',{programId:'program',effectiveFrom:date(0)}),403);await rejects(()=>link(admin,'missing',{programId:'program',effectiveFrom:date(0)}),403);
  await rejects(()=>link(admin,'g1',{programId:'program',effectiveFrom:date(0),expectedRevision:3}),409);
  assert.deepEqual([...f.data.keys()].filter(k=>k.startsWith('msaGroupProgramLinks/')),[]);
  // Map g1 now, g2 to another program, g3 from a future date.
  const v=control({programId:'program',effectiveFrom:date(0)}),first=await a.setGroupProgram(admin,'org-a','g1',v);
  assert.deepEqual(await a.setGroupProgram(admin,'org-a','g1',v),first);await rejects(()=>a.setGroupProgram(admin,'org-a','g1',{...v,programId:'other-program'}),409);
  await link(admin,'g2',{programId:'other-program',effectiveFrom:date(0)});await link(admin,'g3',{programId:'program',effectiveFrom:date(2)});
  assert.equal([...f.data.keys()].filter(k=>k.startsWith('msaGroupProgramLinks/')).length,3);
  assert.deepEqual(await ids(prog),['g1']);const mine=(await a.mentors(prog,'org-a')).groups[0];
  assert.equal(mine.programId,'program');assert.equal(mine.programName,'Program fiktif');assert.equal(mine.canChange,true);assert.ok(!('programLinks' in mine));
  assert.equal((await change('g1')).updated,true);await rejects(()=>change('g2'),403);await rejects(()=>change('g3'),403);await rejects(()=>change('g4'),403);
  const org=(await a.mentors(admin,'org-a')).groups;assert.deepEqual(org.map(g=>g.programId),['program','other-program',null]);assert.equal(org[0].programRevision,1);assert.equal(org[0].programLinks.length,1);
  // The link becomes effective on its date; before that the program supervisor has no access to g3.
  clock+=2*86400000;assert.deepEqual(await ids(prog),['g1','g3']);await change('g3',{effectiveFrom:date(1)});
  // Ending the link removes access; earlier rows stay untouched and a later row supersedes them.
  const old=structuredClone(f.data.get('msaGroupProgramLinks/'+first.id));
  await a.setGroupProgram(admin,'org-a','g1',control({programId:null,effectiveFrom:date(0),expectedRevision:1}));
  assert.deepEqual(f.data.get('msaGroupProgramLinks/'+first.id),old);assert.equal([...f.data.keys()].filter(k=>k.startsWith('msaGroupProgramLinks/org-a__school__g1')).length,2);
  assert.deepEqual(await ids(prog),['g3']);await rejects(()=>change('g1',{effectiveFrom:date(3)}),403);
  assert.equal([...f.data.values()].filter(r=>r.operation==='group-program-linked').length,4);
  // A program that is archived later stops granting access (fail closed).
  f.data.get('msaCorePrograms/program').status='archived';await rejects(()=>a.mentors(prog,'org-a'),403);
});

test('2C catalogue stays complete, next service first and cheap with more than 200 services',async t=>{
  const f=fixture(t);for(let i=0;i<250;i++)f.put('msaServiceEvents','e'+i,{id:'e'+i,name:'Riwayat fiktif',organizationId:'org-a',programId:i%2?'program':null,startAt:i,status:'draft'});
  f.put('msaCorePrograms','closed',{id:'closed',organizationId:'org-a',name:'Program tutup',status:'archived'});f.put('msaServiceEvents','in-closed',{id:'in-closed',name:'Tertutup',organizationId:'org-a',programId:'closed',startAt:NOW+1,status:'draft'});
  let checks=0;const actor={...f.actor,check:async()=>{checks++;return true;}},all=(await f.api.catalog(actor,'org-a')).events;
  assert.equal(all.length,252,'a service of a closed program stays out');assert.deepEqual([all[0].startAt,all.at(-1).id],[NOW,'e0']);assert.ok(checks<20,'authority is loaded once, not per service: '+checks);
  assert.equal((await f.api.catalog(f.actor,'org-a',{programId:'program'})).events.length,127);
  let open=true;await rejects(()=>f.api.catalog({...f.actor,check:async()=>{const now=open;open=false;return now;}},'org-a'),403);
});

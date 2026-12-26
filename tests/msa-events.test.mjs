import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {eventInput,eventDate,eventPermissions,nextFirst,picName,createMsaEvents} from '../backend/msa-events.mjs';
import {coreMembershipId} from '../backend/msa-core.mjs';
import {seedEventGrant} from './fixtures/msa-events.mjs';
import {migrationCheckpoint} from '../backend/msa-migration.mjs';
import {hash} from '../backend/msa-accounts.mjs';
const value=()=>({requestId:randomUUID(),expectedRevision:0,reason:'Pembuatan draf fiktif',confirmed:true,name:'Pelayanan',startDate:'2028-02-29',startTime:'09:30',venue:'Aula fiktif',picMembershipId:'a'.repeat(64),programId:null});
test('Stage 9A validates strict draft fields, calendar date, explicit Indonesian timezone and no privilege injection',()=>{
  const v=eventInput(value());assert.equal(v.timezone,'Asia/Jakarta');assert.equal(new Date(v.startAt).toISOString(),'2028-02-29T02:30:00.000Z');assert.equal(v.programId,null);
  for(const patch of [{name:''},{name:'\u202eBohong'},{venue:''},{startDate:'2026-02-29'},{startDate:'2026-13-01'},{startTime:'24:00'},{startTime:'10:60'},{startTime:'9:30'},{startTime:['09:30']},{timezone:['Asia/Jakarta']},{timezone:null},{picMembershipId:['a'.repeat(64)]},{timezone:'UTC'},{timezone:'__proto__'},{picMembershipId:'name-match'},{programId:undefined},{organizationId:'other'},{status:'published'},{permissions:['events:publish']},{expectedRevision:-1}])assert.throws(()=>eventInput({...value(),...patch}),e=>e.status===400);
  for(const date of ['1999-01-01','2101-01-01','2026-04-31','2026-00-01','2026-01-00'])assert.throws(()=>eventDate(date),e=>e.status===400);
  for(const [timezone,hour] of [['Asia/Makassar','01'],['Asia/Jayapura','00']])assert.equal(new Date(eventInput({...value(),timezone}).startAt).toISOString(),'2028-02-29T'+hour+':30:00.000Z');
  assert.ok(!eventPermissions.includes('events:publish'));
});
test('Stage 9A fixture refuses operational scope and checkpoint detects event grant revocation while preserving old empty digest',async()=>{
  await assert.rejects(seedEventGrant({root:{id:'operational'},config:{projectId:'demo-abc-attendance'}},{uid:'f',fictional:true,confirmed:true}),e=>e.status===403);
  const digest=t=>migrationCheckpoint(t,[],hash('history')).securityDigest;assert.equal(digest({}),digest({msaEventGrants:[],msaServiceEvents:[],msaEventAudit:[]}));assert.notEqual(digest({msaEventGrants:[{id:'x',status:'active'}]}),digest({msaEventGrants:[{id:'x',status:'revoked'}]}));
});
test('long lists start with the next service, then go back from the most recent past one',()=>{
  const at=Date.parse('2026-12-26T00:00:00Z'),day=86400000,row=(id,offset)=>({id,startAt:offset===null?null:at+offset*day}),rows=[row('last-year',-365),row('next-week',7),row('b-same',7),row('last-week',-7),row('this-morning',-0.5),row('no-time',null)];
  assert.deepEqual(nextFirst(rows,at).map(r=>r.id),['this-morning','b-same','next-week','last-week','last-year','no-time']);
  assert.deepEqual(nextFirst(rows.slice(0,1),at).map(r=>r.id),['last-year']);assert.deepEqual(nextFirst([],at),[]);assert.equal(rows[0].id,'last-year','the given rows keep their order');
});
test('PIC label is the account name only, with the masked membership ID as fallback',async()=>{
  const rows={'msaCoreMemberships/m1':{uid:'u1'},'msaCoreMemberships/m2':{uid:'u2'},'msaAccounts/u1':{fullName:'Nama Fiktif',phone:'0800'}};
  const root={collection:c=>({doc:k=>({path:c+'/'+k})})},tx={get:async r=>({data:()=>rows[r.path]})};
  assert.equal(await picName(tx,root,'m1'),'Nama Fiktif');
  assert.equal(await picName(tx,root,'m2xxxxxxxxxx'),'Anggota m2xxxxxx');
  assert.equal(await picName(tx,root,'m2'),'Anggota m2');
});

// ---- 2B: optional event fields, partner snapshot, projections (in-memory stub of the core authority, legacy grant path) ----
const base2b=()=>({...value(),name:'Pelayanan 2B'});
test('2B validates optional fields: blank counts stay null, bad URL/negative/oversized values rejected, story ids deduped and capped, computed fields refused',()=>{
  const v=eventInput({...base2b(),partnerId:'p1',partnerContactId:null,theme:' Kasih ',storyIds:['s1','s2','s1'],targetChildren:'',targetAdults:null,childrenServed:0,adultsServed:25,notes:'Baris 1\nBaris 2',documentationUrl:'https://example.test/foto'});
  assert.deepEqual([v.partnerId,v.partnerContactId,v.theme,v.targetChildren,v.targetAdults,v.childrenServed,v.adultsServed,v.notes],['p1',null,'Kasih',null,null,0,25,'Baris 1\nBaris 2']);assert.deepEqual(v.storyIds,['s1','s2']);
  const plain=eventInput(base2b());for(const k of ['partnerId','storyIds','childrenServed','documentationUrl','theme'])assert.ok(!(k in plain),'absent input stays absent: '+k);
  const ids=Array.from({length:21},(_,i)=>'s'+i);
  for(const patch of [{documentationUrl:'ftp://example.test/x'},{documentationUrl:'javascript:alert(1)'},{documentationUrl:'https://user:pw@example.test/'},{documentationUrl:'https://example.test/'+'a'.repeat(500)},{documentationUrl:'not a url'},{childrenServed:-1},{adultsServed:100001},{targetChildren:1.5},{targetAdults:'12'},{storyIds:ids},{storyIds:'s1'},{storyIds:['../x']},{partnerId:['p1']},{theme:'x'.repeat(121)},{evaluation:'x'.repeat(2001)},{notes:'a\u0000b'},{teamSize:3},{partnerSnapshot:{name:'X'}}])assert.throws(()=>eventInput({...base2b(),...patch}),e=>e.status===400,JSON.stringify(patch).slice(0,60));
  assert.equal(eventInput({...base2b(),storyIds:ids.slice(0,20)}).storyIds.length,20);
});
function stub2b(t){
  // This stub covers the legacy event-grant path, so the AUTHZ flags that stage3 may export are cleared.
  const keys=['ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1','ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3'],prior=keys.map(k=>process.env[k]);process.env.ABC_MSA_STAGE9A='1';process.env.ABC_MSA_STAGE9B1='1';delete process.env.ABC_MSA_AUTHZ;delete process.env.ABC_MSA_AUTHZ_M3;
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(n,k,r)=>data.set(n+'/'+k,structuredClone(r)),at=(o,p)=>p.split('.').reduce((x,k)=>x?.[k],o);
  const query=(name,filters=[])=>({name,filters,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{if(op==='in')assert.ok(v.length>0&&v.length<=30,'Firestore takes 1 to 30 values');return query(name,[...filters,[k,v,op]]);},limit:()=>query(name,filters)});
  const root={id:'test-events-2b',collection:n=>query(n)},snap=(p,id)=>({id,data:()=>structuredClone(data.get(p))});
  const db={runTransaction:async fn=>{const w=[];const tx={get:async ref=>{if(ref.path)return snap(ref.path,ref.id);const f=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([f,x,op])=>op==='in'?x.includes(at(v,f)):at(v,f)===x));return {size:f.length,docs:f.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>refs.map(r=>snap(r.path,r.id)),set:(r,row)=>w.push([r.path,row]),create:(r,row)=>w.push([r.path,row])};const out=await fn(tx);for(const [k,r] of w)data.set(k,structuredClone(r));return out;}};
  const member=async(tx,actor,org)=>({m:{id:coreMembershipId(org,actor.uid),uid:actor.uid,organizationId:org,revision:1,accountRevision:1},s:{},o:{name:'Org'}});
  const core={enabled(){},authority:{member,bound:()=>true,bounded:async(tx,q,max=200)=>{const r=await tx.get(q);if(r.size>max)throw Object.assign(Error('Batas data pilot tercapai.'),{status:409});return r.docs.map(d=>({...d.data(),id:d.id}));},selectedProgram:async()=>{},subject:async()=>({})},catalog:async()=>({organizations:[]})};
  return {data,put,api:createMsaEvents({db,root,auth:{getUser:async uid=>({uid,disabled:false})},core})};
}
test('2B save and projections: snapshot set/kept/cleared, contact and story references checked, editor-only fields, computed teamSize',async t=>{
  const f=stub2b(t),org='org-a',real=coreMembershipId(org,'editor'),actor={uid:'editor',revision:1,check:async()=>true},far=Date.now()+1e9;
  f.put('msaCoreMemberships',real,{id:real,uid:'editor',organizationId:org,revision:1,accountRevision:1,status:'active'});
  f.put('msaEventGrants',real,{uid:'editor',organizationId:org,membershipRevision:1,permissions:[...eventPermissions,'events:calendar:read'],status:'active'});
  f.put('msaPartners','p1',{id:'p1',organizationId:org,name:'Gereja Fiktif',status:'active'});f.put('msaPartners','p2',{id:'p2',organizationId:org,name:'Sekolah Fiktif',status:'active'});f.put('msaPartners','px',{id:'px',organizationId:'org-b',name:'Luar',status:'active'});f.put('msaPartners','pa',{id:'pa',organizationId:org,name:'Arsip',status:'archived'});
  f.put('msaPartnerContacts','c1',{id:'c1',organizationId:org,partnerId:'p1',status:'active',name:'Rahasia',whatsapp:'+620000'});f.put('msaPartnerContacts','c2',{id:'c2',organizationId:org,partnerId:'p2',status:'active'});
  f.put('msaStories','s1',{id:'s1',organizationId:org,status:'active'});f.put('msaStories','s-old',{id:'s-old',organizationId:org,status:'archived'});f.put('msaStories','s-x',{id:'s-x',organizationId:'org-b',status:'active'});
  const save=(patch,rev)=>f.api.save(actor,org,'e1',{...base2b(),picMembershipId:real,expectedRevision:rev,...patch}),rejects=(p,rev,status)=>assert.rejects(()=>save(p,rev),e=>e.status===status,JSON.stringify(p)),row=()=>f.data.get('msaServiceEvents/e1');
  await save({},0);assert.ok(!('partnerSnapshot' in row()));
  await rejects({partnerId:'px'},1,400);await rejects({partnerId:'nope'},1,400);await rejects({partnerId:'pa'},1,409);await rejects({partnerContactId:'c1'},1,400);
  await save({partnerId:'p1',partnerContactId:'c1',storyIds:['s1'],childrenServed:null},1);
  assert.deepEqual(row().partnerSnapshot,{name:'Gereja Fiktif'});assert.equal(row().partnerContactId,'c1');assert.ok(!JSON.stringify(row()).includes('Rahasia')&&!JSON.stringify(row()).includes('+620000'));assert.equal(row().childrenServed,null);
  f.data.get('msaPartners/p1').name='Nama Baru';await save({theme:'Tema baru'},2);assert.equal(row().partnerSnapshot.name,'Gereja Fiktif');assert.equal(row().partnerId,'p1');assert.equal(row().theme,'Tema baru');
  await save({partnerId:'p1'},3);assert.equal(row().partnerSnapshot.name,'Gereja Fiktif');
  await rejects({partnerId:'p2',partnerContactId:'c1'},4,400);
  await save({partnerId:'p2'},4);assert.deepEqual(row().partnerSnapshot,{name:'Sekolah Fiktif'});assert.equal(row().partnerContactId,null);
  await rejects({storyIds:['s-old']},5,400);await rejects({storyIds:['s-x']},5,400);
  f.data.get('msaStories/s1').status='archived';await save({storyIds:['s1']},5);assert.deepEqual(row().storyIds,['s1']);
  await save({partnerId:null,partnerContactId:'c1'},6);assert.equal(row().partnerId,null);assert.equal(row().partnerSnapshot,null);assert.equal(row().partnerContactId,null);
  assert.ok([...f.data.keys()].filter(k=>k.startsWith('msaEventAudit/')).length>=7);
  f.data.get('msaServiceEvents/e1').evaluation='Evaluasi internal';f.data.get('msaServiceEvents/e1').partnerId='p1';
  f.put('msaAccounts','editor',{uid:'editor',fullName:'Penyunting Fiktif',username:'penyunting'});
  let d=await f.api.detail(actor,org,'e1');assert.ok(d.history.length&&d.history.every(h=>h.actorName==='Penyunting Fiktif'&&!('actorUid' in h)));assert.equal(d.event.evaluation,'Evaluasi internal');assert.equal(d.event.teamSize,null);assert.equal(d.event.childrenServed,null);assert.deepEqual(d.event.storyIds,['s1']);
  const team=(id,uid,type,extra={})=>f.put('msaAssignments',id,{uid,type,resource:{type:'event',id:extra.event??'e1',organizationId:org},status:extra.status??'active',validFrom:0,validUntil:far});
  team('a1','u1','event-team');team('a2','u1','event-division');team('a3','u2','event-team',{status:'revoked'});team('a4','u3','event-team',{event:'other'});for(let i=0;i<250;i++)team('lain-'+i,'u9','event-team',{event:'lain-'+i});
  d=await f.api.detail(actor,org,'e1');assert.equal(d.event.teamSize,1);assert.ok(!JSON.stringify(d).includes('u1'));assert.equal((await f.api.list(actor,org)).events[0].teamSize,1);assert.ok(d.history.every(h=>'partnerId' in h.next));
  const old=f.api.authority.view(row());for(const k of ['partnerId','partnerSnapshot','evaluation','storyIds','teamSize','documentationUrl'])assert.ok(!(k in old),'calendar projection must not carry '+k);
  const reader={uid:'reader',revision:1,check:async()=>true},readerId=coreMembershipId(org,'reader'),grant=permissions=>f.put('msaEventGrants',readerId,{uid:'reader',organizationId:org,membershipRevision:1,permissions,status:'active'});
  f.put('msaCoreMemberships',readerId,{id:readerId,uid:'reader',organizationId:org,revision:1,accountRevision:1,status:'active'});grant(['events:read']);
  d=await f.api.detail(reader,org,'e1');assert.ok(!('evaluation' in d.event)&&!('teamSize' in d.event)&&!('partnerId' in d.event));assert.ok(d.history.every(h=>!('partnerId' in h.next)&&!('actorName' in h)));assert.ok(!('evaluation' in (await f.api.list(reader,org)).events[0]));
  grant(['events:calendar:read']);await assert.rejects(()=>f.api.detail(reader,org,'e1'),e=>e.status===403);
});

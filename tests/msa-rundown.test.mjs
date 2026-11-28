import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaRundown,computeRundown,composeBrief} from '../backend/msa-rundown.mjs';

// Fictional data only. Users: mgr (org-manager), sup (supervisor), staff, leader (no rundown grants), other (org-b manager).
function fixture(t,{namespace='test-rundown',flags=true}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>flags?process.env[k]='1':delete process.env[k]);
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.equal(op,'==');return query(name,[...filters,[k,v]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want])=>v[field]===want)).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{assert.ok(!data.has(ref.path)&&!writes.some(([k])=>k===ref.path),'create must not overwrite '+ref.path);writes.push([ref.path,row]);}};
    const result=await fn(tx);for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }};
  for(const org of ['org-a','org-b'])put('msaCoreOrganizations',org,{id:org,status:'active',revision:1,ownerUid:'owner'});
  const users={};
  for(const [uid,roleId,org] of [['mgr','org-manager','org-a'],['sup','supervisor','org-a'],['staff','staff','org-a'],['leader','leader','org-a'],['other','org-manager','org-b']]){
    put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'staff'});
    put('msaRoleGrants','g-'+uid,{id:'g-'+uid,uid,roleId,scope:{type:'organization',organizationId:org},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
    users[uid]={uid,revision:1,check:async()=>true};
  }
  put('msaServiceEvents','ev-1',{id:'ev-1',organizationId:'org-a',programId:null,status:'published',name:'Pelayanan Fiktif',startDate:'2026-12-06',startTime:'11:00',timezone:'Asia/Jakarta',startAt:1796529600000,theme:'Tema Fiktif',picMembershipId:'a'.repeat(64),revision:1});
  put('msaServiceEvents','ev-b',{id:'ev-b',organizationId:'org-b',programId:null,status:'published',name:'Pelayanan Lain',startDate:'2026-12-06',startTime:'11:00',timezone:'Asia/Jakarta',startAt:1796529600000,revision:1});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}});
  const clockRef={at:1000};
  return {data,put,users,clockRef,api:createMsaRundown({db,root,auth,core,now:()=>clockRef.at})};
}
const rid=()=>randomUUID();
const item=(agenda,minutes,extra={})=>({agenda,minutes,pics:[{label:'Tim Fiktif'}],...extra});
const sheet=()=>[item('Persiapan Tim',15),item('Welcoming',15),item('Ice Breaker',10),item('PAW',10),item('Firman Tuhan',20),item('Activity',15),item('Mentoring',15),item('Ayat Hafalan',10),item('Birthday Party',5),item('Penutup',5)];
const body=(patch={})=>({requestId:rid(),expectedRevision:1,header:{departureTime:'10:30'},prepUntilIndex:1,items:sheet(),...patch});
const publishBody=(rev,patch={})=>({requestId:rid(),expectedRevision:rev,reason:'Versi pertama untuk tim',confirmed:true,...patch});
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);
async function seeded(t,opts){const f=fixture(t,opts);await f.api.create(f.users.mgr,'org-a','ev-1',{requestId:rid(),source:{type:'blank'}});return f;}

test('computeRundown: §4.7 fixture gives 90 minutes, end 12.30 and Ice Breaker 11.00-11.10',async t=>{
  const f=await seeded(t);const saved=await f.api.save(f.users.mgr,'org-a','ev-1',body());
  const times=saved.rundown.times,byAgenda=a=>times.items[saved.rundown.itemOrder.findIndex(k=>saved.rundown.items[k].agenda===a)];
  assert.equal(times.totals.serviceMinutes,90);assert.equal(times.totals.end,'12:30');
  assert.deepEqual([byAgenda('Ice Breaker').start,byAgenda('Ice Breaker').end],['11:00','11:10']);
  assert.deepEqual([byAgenda('Persiapan Tim').start,byAgenda('Welcoming').end],['10:30','11:00']);
  assert.deepEqual(times.warnings,['Belum disetujui: 10']);
});

test('computeRundown: skip, departure, boundary, empty duration and checks',()=>{
  const mk=(items,patch={})=>({header:{departureTime:'10:30'},prepUntilItemId:'i1',itemOrder:items.map((_,i)=>'i'+i),items:Object.fromEntries(items.map((x,i)=>['i'+i,{pics:[{label:'X'}],approval:'approved',...x}])),...patch});
  const event={startTime:'11:00'},rows=[15,15,10,10,20,15,15,10,5,5].map(minutes=>({minutes}));
  assert.equal(computeRundown(mk(rows),event).totals.end,'12:30');
  const skipped=mk(rows.map((r,i)=>i===3?{...r,approval:'skipped'}:r));
  const s=computeRundown(skipped,event);assert.equal(s.totals.serviceMinutes,80);assert.equal(s.totals.end,'12:20');assert.equal(s.items[3].check,'Dilewati');assert.equal(s.items[3].start,null);
  const late=computeRundown(mk(rows,{header:{departureTime:'10:45'}}),event);
  assert.deepEqual(late.warnings,['Persiapan selesai 11.15, melewati jam mulai pelayanan 11.00']);
  // boundary moves both blocks: preparation until item 2 gives 40 prep minutes and 80 service minutes
  const moved=computeRundown(mk(rows,{prepUntilItemId:'i2'}),event);assert.equal(moved.totals.serviceMinutes,80);assert.equal(moved.totals.prepEnd,'11:10');
  const none=computeRundown(mk(rows,{prepUntilItemId:null}),event);assert.equal(none.totals.serviceMinutes,120);assert.equal(none.items[0].start,'11:00');
  // no departure time: preparation items have no time; empty duration breaks the chain; PIC check order
  const open=computeRundown(mk([{minutes:5},{minutes:5},{minutes:null},{minutes:10,pics:[]},{minutes:10}],{header:{}}),event);
  assert.equal(open.items[0].start,null);assert.equal(open.items[2].start,'11:00');assert.equal(open.items[2].end,null);assert.equal(open.items[2].check,'Durasi kosong');
  assert.equal(open.items[3].start,null);assert.equal(open.items[3].check,'PIC belum diisi');assert.equal(open.totals.end,null);assert.equal(open.warnings.length,0);
});

test('mentoring auto brief composes two group pairs per line and a typed brief turns auto off',async t=>{
  assert.equal(composeBrief([{name:'A',mentor:'Mia'},{name:'B',mentor:'Ben'},{name:'C'}]),'A (Mia) | B (Ben)\nC');
  const f=await seeded(t),mgr=f.users.mgr;
  const items=[item('Mentoring',15,{briefAuto:true,brief:'abaikan'})],groups=[{name:'Kelompok 1',mentor:'Mia'},{name:'Kelompok 2',mentor:'Ben'}];
  const one=await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:1,items,groups});const k=one.rundown.itemOrder[0],first=one.rundown.items[k];
  assert.equal(first.briefAuto,false);assert.equal(first.brief,'abaikan');
  const auto=await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:2,items:[{...item('Mentoring',15,{briefAuto:true}),id:k}],groups});
  assert.equal(auto.rundown.items[k].brief,'Kelompok 1 (Mia) | Kelompok 2 (Ben)');assert.equal(auto.rundown.items[k].briefAuto,true);
  const regroup=await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,items:[{...item('Mentoring',15,{briefAuto:true,brief:auto.rundown.items[k].brief}),id:k}],groups:[{name:'Kelompok 3'}]});
  assert.equal(regroup.rundown.items[k].brief,'Kelompok 3');
});

test('reorder, save and reload keep one order with server-generated stable item ids',async t=>{
  const f=await seeded(t),mgr=f.users.mgr;
  const one=await f.api.save(mgr,'org-a','ev-1',body({items:[item('A',5),item('B',5),item('C',5)],prepUntilIndex:undefined,prepUntilItemId:null}));
  assert.ok(one.rundown.itemOrder.every(k=>/^item-[0-9a-f]{16}$/.test(k)));
  const [a,b,c]=one.rundown.itemOrder,two=await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:2,items:[{...item('C',5),id:c},{...item('A',5),id:a},item('D',5),{...item('B',5),id:b}]});
  assert.deepEqual(two.rundown.itemOrder.filter(k=>[a,b,c].includes(k)),[c,a,b]);assert.equal(new Set(two.rundown.itemOrder).size,4);
  const reload=await f.api.get(f.users.staff,'org-a','ev-1');assert.deepEqual(reload.rundown.itemOrder,two.rundown.itemOrder);
  const dup=[{...item('A',5),id:a},{...item('A',5),id:a}];
  await rejects(()=>f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,items:dup}),400);
  await rejects(()=>f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,items:[{...item('X',5),id:'item-0000000000000000'}]}),400);
});

test('a stale revision gets 409 and leaves the draft unchanged; a replay returns the first result',async t=>{
  const f=await seeded(t),mgr=f.users.mgr;
  const mine=body({expectedRevision:1});const one=await f.api.save(mgr,'org-a','ev-1',mine);
  const before=JSON.stringify(f.data.get('msaRundowns/ev-1'));
  await assert.rejects(()=>f.api.save(f.users.sup,'org-a','ev-1',body({expectedRevision:1,items:[item('Lain',5)]})),e=>e.status===409&&e.currentRevision===2&&/revisi 2/.test(e.message));
  assert.equal(JSON.stringify(f.data.get('msaRundowns/ev-1')),before);
  assert.deepEqual(await f.api.save(mgr,'org-a','ev-1',mine),one);assert.equal(f.data.get('msaRundowns/ev-1').revision,2);
  await rejects(()=>f.api.save(mgr,'org-a','ev-1',{...mine,header:{}}),409);
});

test('approval is stamped by the server; client approval fields are rejected; unapproving clears them',async t=>{
  const f=await seeded(t),mgr=f.users.mgr;f.clockRef.at=5000;
  const one=await f.api.save(mgr,'org-a','ev-1',body({items:[item('A',5,{approval:'approved'})],prepUntilIndex:undefined}));const k=one.rundown.itemOrder[0];
  assert.equal(one.rundown.items[k].approvedBy,'mgr');assert.equal(one.rundown.items[k].approvedAt,5000);
  await rejects(()=>f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:2,items:[{...item('A',5,{approval:'approved'}),id:k,approvedBy:'sup'}]}),400);
  f.clockRef.at=9000;
  const same=await f.api.save(f.users.staff,'org-a','ev-1',{requestId:rid(),expectedRevision:2,items:[{...item('A',6,{approval:'approved'}),id:k}]});
  assert.equal(same.rundown.items[k].approvedBy,'mgr');assert.equal(same.rundown.items[k].approvedAt,5000);
  const off=await f.api.save(f.users.staff,'org-a','ev-1',{requestId:rid(),expectedRevision:3,items:[{...item('A',6,{approval:'pending'}),id:k}]});
  assert.equal('approvedBy' in off.rundown.items[k],false);
  const again=await f.api.save(f.users.staff,'org-a','ev-1',{requestId:rid(),expectedRevision:4,items:[{...item('A',6,{approval:'approved'}),id:k}]});
  assert.equal(again.rundown.items[k].approvedBy,'staff');assert.equal(again.rundown.items[k].approvedAt,9000);
});

test('permissions: manager and supervisor publish; staff edits but cannot publish; leader and other organizations are denied',async t=>{
  const f=await seeded(t);const {mgr,sup,staff,leader,other}=f.users;
  await f.api.save(staff,'org-a','ev-1',body());
  await rejects(()=>f.api.publish(staff,'org-a','ev-1',publishBody(2)),403);
  await rejects(()=>f.api.get(leader,'org-a','ev-1'),403);await rejects(()=>f.api.field(leader,'org-a','ev-1'),403);await rejects(()=>f.api.save(leader,'org-a','ev-1',body({expectedRevision:2})),403);
  await rejects(()=>f.api.get(other,'org-a','ev-1'),403);
  // checks and pending approvals (10 pending, no approvals) do not block a publish
  assert.equal((await f.api.publish(sup,'org-a','ev-1',publishBody(2))).version,1);
  assert.equal((await f.api.publish(mgr,'org-a','ev-1',publishBody(3))).version,2);
  await rejects(()=>f.api.publish(mgr,'org-a','ev-1',publishBody(4,{reason:'x'})),400);
  await rejects(()=>f.api.publish(mgr,'org-a','ev-1',publishBody(4,{confirmed:false})),400);
  f.put('msaServiceEvents','ev-1',{...f.data.get('msaServiceEvents/ev-1'),status:'cancelled'});
  await rejects(()=>f.api.publish(mgr,'org-a','ev-1',publishBody(4)),409);
});

test('draft isolation: Field and rundown:read see only the published version without meeting-only data',async t=>{
  const f=await seeded(t);const {mgr,staff}=f.users;
  await rejects(()=>f.api.field(staff,'org-a','ev-1'),404);
  const items=[item('Ice Breaker',10,{detail:'rahasia rapat',support:'pendukung',needs:'kebutuhan',cue:'Tepuk',brief:'Ringkas',approval:'approved'}),item('PAW',10,{approval:'skipped'}),item('Penutup',5,{pics:[{label:'Ibu Fiktif'},{label:'Tim Doa'}]})];
  await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:1,header:{verse:'Ayat Fiktif',departureTime:'10:30'},items,supplies:[{item:'Kertas',ready:true}],evaluation:[{aspect:'Waktu',note:'baik'}]});
  await f.api.publish(mgr,'org-a','ev-1',publishBody(2));
  const field=await f.api.field(staff,'org-a','ev-1');
  assert.equal(field.version,1);assert.deepEqual(field.items.map(i=>i.agenda),['Ice Breaker','Penutup']);
  assert.deepEqual([field.items[0].start,field.items[0].end,field.items[1].start,field.items[1].end],['11:00','11:10','11:10','11:15']);
  assert.equal(field.header.total,15);assert.equal(field.header.end,'11:15');assert.equal(field.header.eventName,'Pelayanan Fiktif');assert.equal(field.header.theme,'Tema Fiktif');assert.equal(field.header.picLabel,'Anggota aaaaaaaa');
  assert.deepEqual(field.items[1].pics,['Ibu Fiktif','Tim Doa']);
  const text=JSON.stringify(field);for(const secret of ['rahasia rapat','pendukung','kebutuhan','Kertas','baik','approval','approvedBy','supplies','evaluation','checks','contact'])assert.ok(!text.includes(secret),secret);
  // draft change after publish stays invisible until the next publish
  const k=(await f.api.get(mgr,'org-a','ev-1')).rundown.itemOrder[0];
  await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,items:[{...items[0],id:k,agenda:'Judul Draf'}]});
  assert.equal((await f.api.field(staff,'org-a','ev-1')).items[0].agenda,'Ice Breaker');
  await f.api.publish(mgr,'org-a','ev-1',publishBody(4,{reason:'Versi kedua rapat'}));
  assert.equal((await f.api.field(staff,'org-a','ev-1')).items[0].agenda,'Judul Draf');
});

test('restore creates a new draft revision and keeps versions and audit',async t=>{
  const f=await seeded(t),mgr=f.users.mgr;
  await f.api.save(mgr,'org-a','ev-1',body());await f.api.publish(mgr,'org-a','ev-1',publishBody(2));
  await f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,items:[item('Baru',5)]});
  const restored=await f.api.restore(f.users.staff,'org-a','ev-1',{requestId:rid(),expectedRevision:4,version:1,reason:'Kembali ke versi pertama',confirmed:true});
  assert.equal(restored.revision,5);assert.equal(restored.rundown.itemOrder.length,10);assert.equal(restored.publishedVersion,1);
  const list=(await f.api.versions(f.users.staff,'org-a','ev-1')).versions;assert.deepEqual(list.map(v=>v.version),[1]);
  assert.equal((await f.api.version(f.users.staff,'org-a','ev-1',1)).version.items[restored.rundown.itemOrder[0]].agenda,'Persiapan Tim');
  await rejects(()=>f.api.restore(f.users.staff,'org-a','ev-1',{requestId:rid(),expectedRevision:5,version:9,reason:'Versi tidak ada',confirmed:true}),404);
  await rejects(()=>f.api.version(f.users.staff,'org-a','ev-1',1.5),400);
  const ops=[...f.data].filter(([k])=>k.startsWith('msaRundownAudit/')).map(([,v])=>v.operation).sort();assert.deepEqual(ops,['create','publish','restore','save','save']);
  assert.ok([...f.data].some(([k])=>k==='msaRundownVersions/ev-1__v1'));
});

test('create: blank only, conflict when it exists, unavailable sources, unknown or foreign event',async t=>{
  const f=fixture(t),mgr=f.users.mgr;
  await rejects(()=>f.api.get(mgr,'org-a','ev-1'),404);
  for(const source of [{type:'template',id:'t1'},{type:'event',eventId:'ev-1'}])await assert.rejects(()=>f.api.create(mgr,'org-a','ev-1',{requestId:rid(),source}),e=>e.status===400&&e.message==='Sumber belum tersedia.');
  const made=await f.api.create(mgr,'org-a','ev-1',{requestId:rid(),source:{type:'blank'}});assert.equal(made.revision,1);assert.deepEqual(made.rundown.itemOrder,[]);
  await rejects(()=>f.api.create(mgr,'org-a','ev-1',{requestId:rid(),source:{type:'blank'}}),409);
  await rejects(()=>f.api.create(mgr,'org-a','ev-none',{requestId:rid(),source:{type:'blank'}}),404);
  await rejects(()=>f.api.create(mgr,'org-a','ev-b',{requestId:rid(),source:{type:'blank'}}),404);
  await rejects(()=>f.api.create(mgr,'org-a','ev-1',{requestId:'bukan-uuid',source:{type:'blank'}}),400);
});

test('validation: control characters, lengths, limits and unknown keys',async t=>{
  const f=await seeded(t),mgr=f.users.mgr,save=patch=>f.api.save(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:1,items:[item('A',5)],...patch});
  await rejects(()=>save({items:[item('A\u0007B',5)]}),400);await rejects(()=>save({items:[item('x'.repeat(81),5)]}),400);
  await rejects(()=>save({items:[item('A',601)]}),400);await rejects(()=>save({items:[item('A',1.5)]}),400);await rejects(()=>save({items:[item('A',5,{detail:'x'.repeat(1001)})]}),400);
  await rejects(()=>save({items:[item('A',5,{approval:'final'})]}),400);await rejects(()=>save({items:[item('A',5,{pics:[{label:''}]})]}),400);await rejects(()=>save({items:[item('A',5,{pics:[{label:'Budi',phone:'0812'}]})]}),400);
  await rejects(()=>save({header:{departureTime:'25:00'}}),400);await rejects(()=>save({extra:1}),400);await rejects(()=>save({prepUntilItemId:'item-nope'}),400);
  await rejects(()=>save({items:Array.from({length:61},(_,i)=>item('I'+i,1))}),409);await rejects(()=>save({groups:Array.from({length:31},(_,i)=>({name:'G'+i}))}),409);
  await rejects(()=>save({supplies:Array.from({length:61},(_,i)=>({item:'S'+i}))}),409);await rejects(()=>save({evaluation:Array.from({length:31},(_,i)=>({aspect:'E'+i}))}),409);
  assert.equal((await save({items:Array.from({length:60},(_,i)=>item('I'+i,1))})).revision,2);
  assert.equal(f.data.get('msaRundowns/ev-1').revision,2);
});

test('writes stay inside the rundown collections and never touch attendance, Mentor, student or contact data',async t=>{
  const f=await seeded(t),mgr=f.users.mgr;const baseline=new Set(f.data.keys());
  await f.api.save(mgr,'org-a','ev-1',body());await f.api.publish(mgr,'org-a','ev-1',publishBody(2));await f.api.restore(mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,version:1,reason:'Pemulihan uji',confirmed:true});await f.api.field(mgr,'org-a','ev-1');
  for(const key of f.data.keys())if(!baseline.has(key))assert.match(key,/^msaRundown(s|Versions|Audit|Receipts)\//,key);
  for(const key of baseline)assert.ok(f.data.has(key));
});

test('flags off or a non-test root answer 503',async t=>{
  const off=fixture(t,{flags:false});await rejects(()=>off.api.get(off.users.mgr,'org-a','ev-1'),503);
  const prod=fixture(t,{namespace:'msa-prod'});await rejects(()=>prod.api.create(prod.users.mgr,'org-a','ev-1',{requestId:rid(),source:{type:'blank'}}),503);
});

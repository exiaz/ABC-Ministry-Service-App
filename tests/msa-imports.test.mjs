import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {buildWorkbook} from '../xlsx.js';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaImports} from '../backend/msa-imports.mjs';
import {historyHeaders} from '../backend/msa-sheet-templates.mjs';
import {columnIds} from '../backend/msa-import-parser.mjs';
import {picName} from '../backend/msa-events.mjs';
import {createRosterServer} from '../backend/server.mjs';

function fixture(t,{namespace='test-imports',role='org-manager',category='staff'}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='1');
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.equal(op,'==');return query(name,[...filters,[k,v]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={
      get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want])=>v[field]===want)).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},
      getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),
      set:(ref,row)=>writes.push(['set',ref.path,row]),
      create:(ref,row)=>{assert.ok(!data.has(ref.path),'doc already exists: '+ref.path);writes.push(['create',ref.path,row]);},
      delete:ref=>writes.push(['delete',ref.path])
    };
    const result=await fn(tx);
    for(const [op,key,row] of writes){if(op==='delete')data.delete(key);else data.set(key,structuredClone(row));}
    return result;
  }};
  put('msaAccounts','user',{uid:'user',state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category});
  put('msaCoreOrganizations','org-a',{id:'org-a',status:'active',revision:1,ownerUid:'owner'});
  put('msaCorePrograms','prog-natal',{id:'prog-natal',organizationId:'org-a',name:'Natal',status:'active',revision:1});
  put('msaRoleGrants','grant',{id:'grant',uid:'user',roleId:role,scope:role==='platform-superadmin'?{type:'platform'}:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}});
  return {data,put,root,actor:{uid:'user',revision:1,check:async()=>true},api:createMsaImports({db,root,auth,core})};
}

const line=o=>columnIds.map(id=>o[id]??'');
const xlsxB64=async sheets=>Buffer.from(await (await buildWorkbook([],{sheets})).arrayBuffer()).toString('base64');
const good={service_date:'01/12/2025',organization_name:'Gereja Contoh',program_name:'Natal',service_name:'Natal Contoh',partner_name:'Gereja Contoh',children_count:40,adults_count:12,partner_contact:'Kontak Rahasia 081111'};
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);

test('imports preview: parses riwayat-v2, hides contact values, detects existing duplicates',async t=>{
  const {api,actor,put}=fixture(t);
  put('msaServiceEvents','evt-old',{id:'evt-old',organizationId:'org-a',startDate:'2025-12-02',venue:'Gereja Lama',status:'draft',revision:1});
  const file=await xlsxB64([
    {name:'Riwayat',rows:[historyHeaders,line(good),line({...good,service_date:'02/12/2025',partner_name:'Gereja Lama',service_name:'Natal Lama'}),line({...good,service_date:'',service_name:'Tanpa Tanggal'})]},
    {name:'Absen',rows:[['No','Nama','Okt','TOTAL'],['1','Anak Fiktif','1','1']]}
  ]);
  const res=await api.preview(actor,'org-a',{file});
  assert.equal(res.summary.baru,1);assert.equal(res.summary.duplikat,1);assert.equal(res.summary['perlu-ditinjau'],1);
  assert.equal(res.tabs[0].rows[0].hasContact,true);
  assert.equal(JSON.stringify(res).includes('Kontak Rahasia'),false);
  assert.equal(res.tabs[1].kind,'matrix');assert.equal(res.programs.length,1);
});

test('imports commit & rollback: idempotent, chunks >100 rows, keeps edited events on rollback',async t=>{
  const {api,actor,data}=fixture(t);
  const rows=Array.from({length:105},(_,i)=>line({...good,program_name:'Pojok Ceria',service_date:`${String((i%28)+1).padStart(2,'0')}/${String(Math.floor(i/28)+1).padStart(2,'0')}/2025`,service_name:'Pelayanan '+i,partner_name:'Mitra '+i}));
  const file=await xlsxB64([{name:'Riwayat',rows:[historyHeaders,...rows]}]);
  const reqId=randomUUID();
  const payload={requestId:reqId,expectedRevision:0,reason:'Impor data fiktif',confirmed:true,file,fileName:'riwayat.xlsx',programs:{Riwayat:'prog-natal'}};
  const committed=await api.commit(actor,'org-a',payload);
  assert.equal(committed.status,'committed');assert.equal(committed.created,105);
  assert.equal((await api.commit(actor,'org-a',payload)).batchId,committed.batchId);
  await rejects(()=>api.commit(actor,'org-a',{...payload,fileName:'lain.xlsx'}),409);

  const eventKeys=[...data.keys()].filter(k=>k.startsWith('msaServiceEvents/'));
  assert.equal(eventKeys.length,105);
  const first=data.get(eventKeys[0]);
  assert.equal(first.picMembershipId,null);assert.equal(first.startTime,null);
  assert.equal(JSON.stringify(first).includes('Kontak Rahasia'),false);

  // Simulate editing the first event before rollback.
  data.set(eventKeys[0],{...first,revision:2});
  const rolled=await api.rollback(actor,'org-a',committed.batchId,{requestId:randomUUID(),expectedRevision:2,reason:'Uji batal impor',confirmed:true});
  assert.equal(rolled.status,'rolled-back');assert.equal(rolled.removed,104);assert.deepEqual(rolled.kept,[first.id]);assert.deepEqual(rolled.keptEvents,[{id:first.id,name:first.name,startDate:first.startDate}]);
  assert.equal([...data.keys()].filter(k=>k.startsWith('msaServiceEvents/')).length,1);
  assert.equal((await api.list(actor,'org-a')).imports[0].status,'rolled-back');
});

test('imports permissions and gates: org-manager and superadmin only; fail closed',async t=>{
  const file=await xlsxB64([{name:'Riwayat',rows:[historyHeaders,line(good)]}]);
  for(const role of ['org-manager','platform-superadmin']){
    const {api,actor}=fixture(t,{role});
    assert.equal((await api.preview(actor,'org-a',{file})).summary.baru,1);
  }
  for(const role of ['supervisor','staff','org-viewer']){
    const {api,actor}=fixture(t,{role});
    await rejects(()=>api.preview(actor,'org-a',{file}),403);
  }
  const f=fixture(t);
  process.env.ABC_MSA_AUTHZ_M3='0';await rejects(()=>f.api.list(f.actor,'org-a'),503);process.env.ABC_MSA_AUTHZ_M3='1';
  const outside=fixture(t,{namespace:'operational'});await rejects(()=>outside.api.list(outside.actor,'org-a'),503);
});

test('imports HTTP router and picName(null) guard',async t=>{
  const {api,root}=fixture(t);
  assert.equal(await picName({get:async()=>{throw Error('must not query null');}},root,null),null);

  const authentication={authorize:async()=>({kind:'unauthenticated'}),a1:{imports:api,authorize:async()=>({uid:'user',revision:1})}};
  const server=createRosterServer({adminAuthentication:authentication});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/api/stage9a/organizations/org-a/imports';
  const post=(url,v)=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(v)});
  const file=await xlsxB64([{name:'Riwayat',rows:[historyHeaders,line(good)]}]);

  assert.equal((await post(base+'/preview',{file})).status,200);
  const committed=await (await post(base+'/commit',{requestId:randomUUID(),expectedRevision:0,reason:'Impor HTTP',confirmed:true,file,programs:{Riwayat:'prog-natal'}})).json();
  assert.equal(committed.status,'committed');
  assert.equal((await (await fetch(base)).json()).imports.length,1);
  assert.equal((await post(base+'/'+committed.batchId+'/rollback',{requestId:randomUUID(),expectedRevision:2,reason:'Batal HTTP',confirmed:true})).status,200);
  assert.equal((await fetch(base+'?x=1')).status,400);
  assert.equal((await fetch(base,{method:'DELETE',headers:{Origin:origin}})).status,405);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaTemplates,validateTemplateConfig} from '../backend/msa-templates.mjs';

const NOW=1800000000000;
function fixture(t,{namespace='test-templates',flag='1'}={}){
  const keys={ABC_MSA_AUTHZ:'1',ABC_MSA_AUTHZ_M3:'1',ABC_MSA_STAGE8:'1',ABC_MSA_TEMPLATES:flag},prior={};
  for(const [k,v] of Object.entries(keys)){prior[k]=process.env[k];v===undefined?delete process.env[k]:process.env[k]=v;}
  t.after(()=>{for(const [k,v] of Object.entries(prior))v===undefined?delete process.env[k]:process.env[k]=v;});
  const data=new Map(),put=(path,row)=>data.set(path,structuredClone(row));
  const colNode=(prefix,filters=[],max=Infinity)=>({
    prefix,filters,max,
    doc:id=>({path:prefix+'/'+id,id,collection:sub=>colNode(prefix+'/'+id+'/'+sub)}),
    where:(k,op,v)=>colNode(prefix,[...filters,[k,v]],max),
    limit:n=>colNode(prefix,filters,n)
  });
  const root={id:namespace,collection:name=>colNode(name)};
  const auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,exists:data.has(path),data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.prefix+'/')&&!k.slice(ref.prefix.length+1).includes('/')&&ref.filters.every(([f,w])=>v[f]===w));return {size:Math.min(found.length,ref.max),docs:found.slice(0,ref.max).map(([k])=>snap(k,k.slice(ref.prefix.length+1)))};},
      getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{if(data.has(ref.path))throw Object.assign(Error('exists'),{code:6});writes.push([ref.path,row,true]);}};
    const res=await fn(tx);for(const [k,v] of writes)data.set(k,structuredClone(v));return res;
  }};
  for(const uid of ['manager','staff','outsider'])put('msaAccounts/'+uid,{uid,username:uid,fullName:'Fiktif '+uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'staff'});
  put('msaCoreOrganizations/org-a',{id:'org-a',name:'ABC Fiktif',status:'active',revision:1,ownerUid:'manager'});
  put('msaRoleGrants/g-mgr',{id:'g-mgr',uid:'manager',roleId:'org-manager',scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  put('msaRoleGrants/g-staff',{id:'g-staff',uid:'staff',roleId:'staff',scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW});
  const templates=createMsaTemplates({db,root,auth,core,now:()=>NOW});
  const actor=uid=>({uid,revision:1,check:async()=>true});
  return {templates,manager:actor('manager'),staff:actor('staff'),outsider:actor('outsider')};
}

test('5D validation: checks all four template kinds strictly',()=>{
  assert.deepEqual(validateTemplateConfig('inventory-category',{attributes:['Nomor seri','Daya']}),{attributes:['Nomor seri','Daya']});
  assert.deepEqual(validateTemplateConfig('receipt-category',{defaultProofNote:'Lampirkan kuitansi'}),{defaultProofNote:'Lampirkan kuitansi'});
  assert.deepEqual(validateTemplateConfig('communication-template',{channel:'whatsapp',subject:'',body:'Halo {nama}, pelayanan {pelayanan}'}),{channel:'whatsapp',subject:'',body:'Halo {nama}, pelayanan {pelayanan}'});
  assert.deepEqual(validateTemplateConfig('operational-checklist',{scope:'event',items:['Cek mikrofon','Bawa boneka']}),{scope:'event',items:['Cek mikrofon','Bawa boneka']});
  assert.throws(()=>validateTemplateConfig('inventory-category',{attributes:['A','a']}),e=>e.status===400);
  assert.throws(()=>validateTemplateConfig('communication-template',{channel:'sms',body:'Halo'}),e=>e.status===400);
  assert.throws(()=>validateTemplateConfig('operational-checklist',{scope:'event',items:[]}),e=>e.status===400);
});

test('5D lifecycle & authz: flag off 503, staff reads only, manager writes with immutable id/kind, idempotency and archive',async t=>{
  const off=fixture(t,{flag:'0'});
  await assert.rejects(()=>off.templates.list(off.manager,'org-a'),e=>e.status===503);
  const f=fixture(t);
  await assert.rejects(()=>f.templates.list(f.outsider,'org-a'),e=>e.status===403);
  const base=(patch={})=>({kind:'inventory-category',label:'Multimedia',description:'Alat AV',order:1,status:'active',config:{attributes:['Nomor seri']},expectedRevision:0,requestId:'req-tpl-1111',reason:'Tambah kategori inventaris uji',confirmed:true,...patch});
  // Staff can read (canWrite:false) but cannot write (403).
  assert.equal((await f.templates.list(f.staff,'org-a')).canWrite,false);
  await assert.rejects(()=>f.templates.save(f.staff,'org-a','kat-av',base()),e=>e.status===403);
  // Manager creates, replays idempotently, rejects kind mutation, renames preserving ID, archives cleanly.
  const created=await f.templates.save(f.manager,'org-a','kat-av',base());
  assert.deepEqual(created,{saved:true,id:'kat-av',kind:'inventory-category',revision:1,status:'active'});
  assert.deepEqual(await f.templates.save(f.manager,'org-a','kat-av',base()),created,'idempotent replay');
  await assert.rejects(()=>f.templates.save(f.manager,'org-a','kat-av',base({kind:'receipt-category',config:{},expectedRevision:1,requestId:'req-tpl-2222'})),e=>e.status===400,'kind is immutable');
  await assert.rejects(()=>f.templates.save(f.manager,'org-a','kat-av-dup',base({requestId:'req-tpl-dup1'})),e=>e.status===409,'duplicate active label');
  const renamed=await f.templates.save(f.manager,'org-a','kat-av',base({label:'Audio & Visual',expectedRevision:1,requestId:'req-tpl-3333'}));
  assert.equal(renamed.revision,2);
  const archived=await f.templates.save(f.manager,'org-a','kat-av',base({label:'Audio & Visual',status:'archived',expectedRevision:2,requestId:'req-tpl-4444'}));
  assert.equal(archived.status,'archived');
  const listed=await f.templates.list(f.staff,'org-a',{kind:'inventory-category'});
  assert.equal(listed.templates.length,1);assert.equal(listed.templates[0].id,'kat-av');assert.equal(listed.templates[0].label,'Audio & Visual');
});

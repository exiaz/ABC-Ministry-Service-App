import test from 'node:test';
import assert from 'node:assert/strict';
import {createMsaCore} from '../backend/msa-core.mjs';
import {contrastWithWhite,createMsaAppearance,DEFAULT_APPEARANCE,validateAppearanceConfig} from '../backend/msa-appearance.mjs';

const NOW=1800000000000;
function fixture(t,{namespace='test-appearance',flag='1'}={}){
  const keys={ABC_MSA_AUTHZ:'1',ABC_MSA_AUTHZ_M3:'1',ABC_MSA_STAGE8:'1',ABC_MSA_APPEARANCE:flag},prior={};
  for(const [k,v] of Object.entries(keys)){prior[k]=process.env[k];v===undefined?delete process.env[k]:process.env[k]=v;}
  t.after(()=>{for(const [k,v] of Object.entries(prior))v===undefined?delete process.env[k]:process.env[k]=v;});
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>query(name,[...filters,[k,v]],max),limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)};
  const auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,exists:data.has(path),data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([f,w])=>v[f]===w));return {size:Math.min(found.length,ref.max),docs:found.slice(0,ref.max).map(([k])=>snap(k,k.slice(ref.name.length+1)))};},
      getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{if(data.has(ref.path))throw Object.assign(Error('exists'),{code:6});writes.push([ref.path,row,true]);}};
    const res=await fn(tx);for(const [k,v] of writes)data.set(k,structuredClone(v));return res;
  }};
  for(const uid of ['boss','supervisor','a1-only'])put('msaAccounts',uid,{uid,username:uid,fullName:'Fiktif '+uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'staff'});
  put('msaCoreOrganizations','org-a',{id:'org-a',name:'ABC Fiktif',status:'active',revision:1,ownerUid:'boss'});
  put('msaRoleGrants','g-boss',{id:'g-boss',uid:'boss',roleId:'platform-superadmin',scope:{type:'platform'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  put('msaRoleGrants','g-sup',{id:'g-sup',uid:'supervisor',roleId:'supervisor',scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW});
  const appearance=createMsaAppearance({db,root,auth,core,now:()=>NOW});
  const actor=uid=>({uid,revision:1,check:async()=>true});
  return {data,appearance,boss:actor('boss'),supervisor:actor('supervisor'),a1Only:actor('a1-only')};
}

test('5C validation: enforces WCAG AA contrast, allowlisted themes/fonts, widget keys, and rejects unknown fields',()=>{
  assert.ok(contrastWithWhite('#c81e1e')>=4.5);
  assert.ok(contrastWithWhite('#f8ed32')<4.5);
  const clean=validateAppearanceConfig(structuredClone(DEFAULT_APPEARANCE));
  assert.equal(clean.theme,'pil-abc');
  for(const bad of [
    {...DEFAULT_APPEARANCE,primaryColor:'#ffff00'},
    {...DEFAULT_APPEARANCE,accentTextColor:'#cccccc'},
    {...DEFAULT_APPEARANCE,primaryColor:'red'},
    {...DEFAULT_APPEARANCE,theme:'dark-injected'},
    {...DEFAULT_APPEARANCE,font:'Comic Sans'},
    {...DEFAULT_APPEARANCE,widgets:{today:true}},
    {...DEFAULT_APPEARANCE,extra:'evil'},
    {...DEFAULT_APPEARANCE,brandTitle:'bad\u0000name'}
  ])assert.throws(()=>validateAppearanceConfig(bad),e=>e.status===400);
});

test('5C gate & authz: flag off 503, non-test 503, non-Superadmin and A1-only refused 403',async t=>{
  const off=fixture(t,{flag:'0'});
  await assert.rejects(()=>off.appearance.status(off.boss),e=>e.status===503);
  assert.equal(await off.appearance.publicRead(),null);
  const f=fixture(t);
  await assert.rejects(()=>f.appearance.status(f.supervisor),e=>e.status===403);
  await assert.rejects(()=>f.appearance.status(f.a1Only),e=>e.status===403);
  await assert.rejects(()=>f.appearance.saveDraft(f.supervisor,{expectedRevision:0,requestId:'req-app-deny1',reason:'Coba ubah tampilan',config:DEFAULT_APPEARANCE}),e=>e.status===403);
});

test('5C lifecycle: draft stays private until published, idempotent replay, restore default, and rollback create forward revisions',async t=>{
  const f=fixture(t);
  assert.equal((await f.appearance.publicRead()).revision,0);
  const custom={...DEFAULT_APPEARANCE,theme:'hangat',primaryColor:'#b5351a',font:'nunito-clean',brandTitle:'Pelayanan Fiktif',widgets:{...DEFAULT_APPEARANCE.widgets,leader:false},organizations:{'org-a':{displayName:'ABC Gerakan Fiktif',tagline:'Melayani anak'}}};
  const draftReq={expectedRevision:0,requestId:'req-app-draft1',reason:'Uji draf tema hangat',config:custom};
  const d1=await f.appearance.saveDraft(f.boss,draftReq);
  assert.deepEqual(d1,{saved:true,revision:1,publishedRevision:0,hasDraft:true});
  assert.deepEqual(await f.appearance.saveDraft(f.boss,draftReq),d1,'idempotent replay');
  await assert.rejects(()=>f.appearance.saveDraft(f.boss,{...draftReq,reason:'Alasan berbeda'}),e=>e.status===409);
  assert.equal((await f.appearance.publicRead()).revision,0,'draft is never exposed by publicRead');
  const pub=await f.appearance.publish(f.boss,{expectedRevision:1,requestId:'req-app-pub1',reason:'Terbitkan tema hangat'});
  assert.deepEqual(pub,{saved:true,revision:2,publishedRevision:2,hasDraft:false});
  const live=await f.appearance.publicRead();
  assert.equal(live.revision,2);assert.equal(live.config.theme,'hangat');assert.equal(live.config.widgets.leader,false);
  // Restore defaults (rev 3), then rollback to rev 2 (creates rev 4 forward, never overwrites rev 2).
  const restored=await f.appearance.restoreDefault(f.boss,{expectedRevision:2,requestId:'req-app-rst1',reason:'Kembalikan tampilan bawaan'});
  assert.equal(restored.revision,3);
  assert.equal((await f.appearance.publicRead()).config.theme,'pil-abc');
  const reverted=await f.appearance.revert(f.boss,{targetRevision:2,expectedRevision:3,requestId:'req-app-rev1',reason:'Pulihkan tema hangat revisi 2'});
  assert.equal(reverted.revision,4);
  assert.equal((await f.appearance.publicRead()).config.theme,'hangat');
  const st=await f.appearance.status(f.boss);
  assert.deepEqual(st.history.map(h=>h.revision),[4,3,2]);
});

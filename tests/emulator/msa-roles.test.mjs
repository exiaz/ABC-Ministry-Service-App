import test from 'node:test';
import assert from 'node:assert/strict';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

// R10 role editor over the portal session: real Auth emulator password re-entry, Firestore transaction writes,
// profile link gating and route errors. Fictional accounts only (test-* namespace).
test('R10 HTTP: Superadmin lists and edits custom roles with password re-entry; others are refused',async t=>{
  const prior=process.env.ABC_MSA_ROLES;process.env.ABC_MSA_ROLES='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_ROLES;else process.env.ABC_MSA_ROLES=prior;});
  const f=await authzFixture(t),boss=await f.account(),plain=await f.account();
  await f.putGrant('boss',boss.uid,'platform-superadmin',{type:'platform'});
  await f.putGrant('plain',plain.uid,'supervisor',f.orgScope(coreOrgA));
  const session=await f.portalLogin(boss),other=await f.portalLogin(plain);
  assert.equal(session.response.status,200);assert.equal(other.response.status,200);
  const link=s=>s.body.organizations.some(o=>o.modules.some(m=>m.href==='/msa-roles.html'));
  assert.equal(link(session),true);assert.equal(link(other),false,'a supervisor never sees the role editor link');
  const post=(s,id,value,method='POST')=>fetch(f.portalBase+'/api/portal/roles/'+id,{method,headers:{'Content-Type':'application/json',Origin:f.portalBase,'X-MSA-Portal':'1',Cookie:s.cookie},body:JSON.stringify(value)});
  const value=patch=>({label:'Peran uji R10',description:'Fiktif',permissions:['partners:read','stories:read'],status:'active',expectedRevision:0,reason:'Uji editor peran fiktif',password:boss.password,...patch});

  const list=await f.portalGet(session,'/api/portal/roles');assert.equal(list.status,200);
  const {roles,catalog}=await list.json();
  assert.equal(roles.find(r=>r.id==='platform-superadmin').memberCount>=1,true);assert.equal(roles.find(r=>r.id==='staff').builtIn,true);
  assert.equal(catalog.find(p=>p.code==='system:roles:manage').selectable,false);

  const wrong=await post(session,'peran-uji-r10',value({password:'salah-fiktif-R10'}));
  assert.equal(wrong.status,403);assert.equal((await wrong.json()).code,'reauth-failed');
  assert.equal((await f.portalGet(session,'/api/portal/roles')).status,200,'a wrong password does not end the session');
  const saved=await post(session,'peran-uji-r10',value());assert.equal(saved.status,200);assert.deepEqual(await saved.json(),{saved:true,id:'peran-uji-r10',revision:1});
  const stale=await post(session,'peran-uji-r10',value());assert.equal(stale.status,409,'stale expectedRevision');
  // msa-roles.js recognizes the conflict by this text.
  assert.match((await stale.json()).error,/sudah berubah/);
  assert.equal((await post(session,'staff',value())).status,403,'built-in roles are read-only');
  const stored=(await f.root.collection('msaRoles').doc('peran-uji-r10').get()).data();
  assert.deepEqual(stored.allowedScopes,['organization']);assert.equal(JSON.stringify(stored).includes(boss.password),false);
  const audit=(await f.root.collection('msaAuthorizationEvents').where('targetRoleId','==','peran-uji-r10').get()).docs.map(d=>d.data());
  assert.deepEqual(audit.map(a=>a.event).sort(),['role-change-denied','role-created']);assert.equal(JSON.stringify(audit).includes(boss.password),false);
  const detail=await (await f.portalGet(session,'/api/portal/roles/peran-uji-r10')).json();
  assert.equal(detail.history.length,1);assert.equal(detail.role.editable,true);

  assert.equal((await f.portalGet(other,'/api/portal/roles')).status,403);
  assert.equal((await post(other,'peran-uji-r10',value({password:plain.password,expectedRevision:1}))).status,403);
  assert.equal((await f.portalGet(session,'/api/portal/roles?x=1')).status,400);
  assert.equal((await post(session,'peran-uji-r10',value(),'PUT')).status,405);
  // Body limit 8 KiB on this route: 8192 bytes reach validation (400), 8193 bytes are refused before parsing (413).
  const raw=n=>fetch(f.portalBase+'/api/portal/roles/peran-uji-r10',{method:'POST',headers:{'Content-Type':'application/json',Origin:f.portalBase,'X-MSA-Portal':'1',Cookie:session.cookie},body:'{"pad":"'+'a'.repeat(n-10)+'"}'});
  assert.equal((await raw(8192)).status,400);assert.equal((await raw(8193)).status,413);
  process.env.ABC_MSA_ROLES='0';
  try{assert.equal((await f.portalGet(session,'/api/portal/roles')).status,503);}finally{process.env.ABC_MSA_ROLES='1';}
});

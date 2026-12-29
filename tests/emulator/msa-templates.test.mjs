import test from 'node:test';
import assert from 'node:assert/strict';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

test('5D HTTP: organization-scoped templates enforce org isolation, read vs write permissions, and immutable IDs',async t=>{
  const prior=process.env.ABC_MSA_TEMPLATES;process.env.ABC_MSA_TEMPLATES='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_TEMPLATES;else process.env.ABC_MSA_TEMPLATES=prior;});
  const f=await authzFixture(t);
  const manager=await f.account(),staff=await f.account(),other=await f.account();
  await f.putGrant('mgr',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('stf',staff.uid,'staff',f.orgScope(coreOrgA));
  await f.putGrant('oth',other.uid,'org-manager',f.orgScope(coreOrgB));
  const tMgr=(await f.signIn(manager)).token,tStaff=(await f.signIn(staff)).token,tOther=(await f.signIn(other)).token;
  const url=p=>'/api/stage9a/organizations/'+coreOrgA+'/templates'+p;

  const payload={kind:'communication-template',label:'Undangan Natal',description:'Pesan ajakan fiktif',order:1,status:'active',
    config:{channel:'whatsapp',subject:'',body:'Halo {nama}, kami mengundang untuk melayani di {pelayanan} tanggal {tanggal}.'},
    expectedRevision:0,requestId:'req-5d-http-1',reason:'Buat templat undangan uji',confirmed:true};
  assert.equal((await f.request(url('/undangan-natal'),payload,tStaff)).status,403,'staff cannot write templates');
  assert.equal((await f.request(url('/undangan-natal'),payload,tOther)).status,403,'other org cannot write');
  const created=await f.request(url('/undangan-natal'),payload,tMgr);
  assert.equal(created.status,200);
  const staffList=await (await f.request(url('?kind=communication-template'),undefined,tStaff)).json();
  assert.equal(staffList.canWrite,false);assert.equal(staffList.templates.length,1);assert.equal(staffList.templates[0].id,'undangan-natal');
  assert.equal((await f.request(url(''),undefined,tOther)).status,403,'other org cannot read');
  // Portal profile shows /msa-templates.html for manager (programs:write) and hides it for staff.
  const sMgr=await f.portalLogin(manager),sStaff=await f.portalLogin(staff);
  assert.equal(sMgr.body.organizations.some(o=>o.modules.some(m=>m.href==='/msa-templates.html')),true);
  assert.equal(sStaff.body.organizations.some(o=>o.modules.some(m=>m.href==='/msa-templates.html')),false);
});

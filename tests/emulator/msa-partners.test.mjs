import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

const value=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan mitra fiktif',confirmed:true,name:'Gereja Fiktif',kind:'church',area:'Kota Fiktif',status:'active',...patch});
const base=org=>'/api/stage9a/organizations/'+org+'/partners';
test('2A HTTP and portal: scoped partner directory, safe contacts, archival, kinds, idempotency, revisions and gates',async t=>{
  const f=await authzFixture(t),u=await f.account(),session=await f.signIn(u);
  await f.root.collection('msaAccounts').doc(u.uid).update({category:'staff'});
  await f.putGrant('mitra-manager',u.uid,'org-manager',f.orgScope(coreOrgA));
  const request=(path,v,token=session.token)=>f.request(path,v,token);
  const v=value(),p=base(coreOrgA)+'/mitra-fiktif';
  assert.equal((await request(p,v)).status,200);assert.equal((await request(p,v)).status,200);
  assert.equal((await request(p,{...v,name:'Berbeda'})).status,409);
  assert.equal((await request(p,value())).status,409);
  assert.equal((await request(base(coreOrgB))).status,403);
  const second=await request(base(coreOrgA)+'/kedua',value({name:'GEREJA FIKTIF!'}));assert.equal(second.status,200);assert.equal((await second.json()).duplicates.length,1);
  const cv={requestId:randomUUID(),expectedRevision:0,reason:'Kontak fiktif',confirmed:true,name:'Penghubung Fiktif',role:'Penghubung',whatsapp:'+628123450000',email:'fiktif@example.test',primary:true,status:'active'};
  assert.equal((await request(p+'/contacts/kontak',cv)).status,200);
  const all=await (await request(base(coreOrgA))).json();assert.equal(all.activeCount,2);assert.ok(!JSON.stringify(all).includes('628123450000'));
  assert.ok(!JSON.stringify(await (await request(p)).json()).includes('fiktif@example.test'));
  assert.equal((await request(p+'/contacts')).status,200);
  await f.root.collection('msaAccounts').doc(u.uid).update({category:'volunteer'});assert.equal((await request(p+'/contacts')).status,403);
  await f.root.collection('msaAccounts').doc(u.uid).update({category:'staff'});
  await f.root.collection('msaServiceEvents').doc('riwayat-mitra').set({id:'riwayat-mitra',organizationId:coreOrgA,partnerId:'mitra-fiktif',name:'Pelayanan Fiktif',startDate:'2026-11-10',status:'published'});
  assert.equal((await request(p,value({expectedRevision:1,status:'archived'}))).status,200);assert.equal((await (await request(p)).json()).history.length,1);
  const kinds='/api/stage9a/partner-kinds?organizationId='+coreOrgA;
  assert.equal((await (await request(kinds)).json()).kinds.length,5);assert.equal((await (await request(kinds)).json()).kinds.length,5);
  const kv={requestId:randomUUID(),expectedRevision:0,reason:'Jenis fiktif',confirmed:true,label:'Jenis Fiktif',order:6,status:'active'};
  assert.equal((await request('/api/stage9a/partner-kinds/fiktif?organizationId='+coreOrgA,kv)).status,403);
  await f.putGrant('mitra-super',u.uid,'platform-superadmin',{type:'platform'});
  assert.equal((await request('/api/stage9a/partner-kinds/fiktif?organizationId='+coreOrgA,kv)).status,200);
  const portal=await f.portalLogin(u);assert.equal(portal.response.status,200);assert.ok(portal.body.organizations.find(o=>o.id===coreOrgA).modules.some(m=>m.href==='/msa-partners.html'));
  assert.equal((await f.portalGet(portal,base(coreOrgA),{dispatch:true,organization:coreOrgA})).status,200);
  const audits=await f.root.collection('msaPartnerAudit').where('collection','==','msaPartnerContacts').get();assert.ok(!JSON.stringify(audits.docs.map(d=>d.data())).includes('628123450000'));
  const prior=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';try{assert.equal((await request(base(coreOrgA))).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prior;}
});

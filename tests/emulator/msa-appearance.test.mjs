import test from 'node:test';
import assert from 'node:assert/strict';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
import {DEFAULT_APPEARANCE} from '../../backend/msa-appearance.mjs';

test('5C HTTP: Appearance Editor enforces system:appearance:manage, isolates draft, publishes and rolls back',async t=>{
  const prior=process.env.ABC_MSA_APPEARANCE;process.env.ABC_MSA_APPEARANCE='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_APPEARANCE;else process.env.ABC_MSA_APPEARANCE=prior;});
  const f=await authzFixture(t),boss=await f.account(),sup=await f.account();
  await f.putGrant('boss',boss.uid,'platform-superadmin',{type:'platform'});
  await f.putGrant('sup',sup.uid,'supervisor',f.orgScope(coreOrgA));
  const sBoss=await f.portalLogin(boss),sSup=await f.portalLogin(sup);
  assert.equal(sBoss.body.organizations.some(o=>o.modules.some(m=>m.href==='/msa-appearance.html')),true);
  assert.equal(sSup.body.organizations.some(o=>o.modules.some(m=>m.href==='/msa-appearance.html')),false);
  const post=(s,sub,val)=>fetch(f.portalBase+'/api/portal/appearance/'+sub,{method:'POST',headers:{'Content-Type':'application/json',Origin:f.portalBase,'X-MSA-Portal':'1',Cookie:s.cookie},body:JSON.stringify(val)});

  assert.equal((await f.portalGet(sSup,'/api/portal/appearance')).status,403);
  assert.equal((await post(sSup,'draft',{expectedRevision:0,requestId:'req-sup-5c',reason:'Supervisor tidak boleh',config:DEFAULT_APPEARANCE})).status,403);
  const pub0=await (await fetch(f.portalBase+'/appearance/published')).json();
  assert.equal(pub0.revision,0);

  const cfg={...DEFAULT_APPEARANCE,theme:'tenang',primaryColor:'#1b5e91',accentTextColor:'#164e7a',font:'system-sans',brandTitle:'Yayasan Uji'};
  assert.equal((await post(sBoss,'draft',{expectedRevision:0,requestId:'req-5c-draft1',reason:'Draf tampilan tenang',config:cfg})).status,200);
  assert.equal((await (await fetch(f.portalBase+'/appearance/published')).json()).revision,0,'draft stays private');
  assert.equal((await post(sBoss,'publish',{expectedRevision:1,requestId:'req-5c-pub1',reason:'Terbitkan tampilan tenang'})).status,200);
  const pub2=await (await fetch(f.portalBase+'/appearance/published')).json();
  assert.equal(pub2.revision,2);assert.equal(pub2.config.theme,'tenang');assert.equal(pub2.config.brandTitle,'Yayasan Uji');
  assert.equal((await post(sBoss,'restore',{expectedRevision:2,requestId:'req-5c-rst1',reason:'Kembalikan bawaan'})).status,200);
  assert.equal((await (await fetch(f.portalBase+'/appearance/published')).json()).config.theme,'pil-abc');
  assert.equal((await post(sBoss,'revert',{targetRevision:2,expectedRevision:3,requestId:'req-5c-rev1',reason:'Pulihkan revisi 2'})).status,200);
  assert.equal((await (await fetch(f.portalBase+'/appearance/published')).json()).config.theme,'tenang');
});

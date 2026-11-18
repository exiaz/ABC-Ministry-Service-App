import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {authProvider} from '../../backend/msa-core.mjs';
import {loadSnapshot} from '../../backend/msa-authz-store.mjs';
import {evaluate,checkGrantChange} from '../../backend/msa-authz.mjs';
import {migrateAuthz} from '../../backend/msa-authz-migrate.mjs';

// ADR-001 §8 acceptance for Phase 1 (1G). HTTP is real (Stage 8/9 routes, portal session, inspector).
// Limit: no HTTP route evaluates an event-scoped resource from msaAssignments, and the role-mutation API
// does not exist yet (Phase 5); those two checks run against the real emulator store and evaluator instead.
const DAY=86400000,list=(f,org=coreOrgA)=>f.eventBase(org);
const readerRole=(f,id='pembaca-acara-fiktif')=>f.role(id,'Pembaca Acara Fiktif',['organization:read','programs:read','events:read']);
const snapshotOf=async(f,uid,at,organizationId=coreOrgA)=>{
  const {accountRevision}=await f.bind(uid);
  return (await f.db.runTransaction(tx=>loadSnapshot(tx,{root:f.root,actor:{uid,revision:accountRevision},organizationId,subject:f.core.authority.subject,now:()=>at,eventGrants:true,providerCheck:authProvider(f.auth)}))).input;
};

test('1G S1 (§12.8): custom role with active events:read gives event access, portal module and inspector reason; volunteer never reads private student data',async t=>{
  const f=await authzFixture(t),u=await f.account(),s=await f.signIn(u);
  assert.equal(await f.status(list(f),s.token),403,'tanpa pemberian: ditolak');
  await f.role('pembaca-acara-fiktif','Pembaca Acara Fiktif',['organization:read','events:read']);
  await f.putGrant('grant-acara',u.uid,'pembaca-acara-fiktif',f.orgScope(coreOrgA));
  assert.equal(await f.status(list(f),s.token),200);
  assert.equal(await f.status(list(f,coreOrgB),s.token),403);
  const session=await f.portalLogin(u);assert.equal(session.response.status,200);
  const org=session.body.organizations.find(o=>o.id===coreOrgA);
  assert.ok(org?.modules.some(m=>m.href==='/msa-events.html'),'modul pelayanan muncul di profil sesi');
  assert.equal(session.body.organizations.some(o=>o.id===coreOrgB),false);
  const owner=await f.ownerLogin();assert.equal(owner.response.status,200);
  const row=(result,code)=>result.permissions.find(p=>p.code===code);
  const view=await f.inspect(owner,u.uid,coreOrgA);
  assert.equal(row(view,'events:read').decision,'allowed');
  assert.ok(row(view,'events:read').reasons.some(r=>r.kind==='grant'&&r.text.startsWith('Pemberian: Pembaca Acara Fiktif')));
  assert.equal(row(view,'events:create').decision,'denied');
  // Volunteer category: custom role with students:private:read is still denied; a staff account with the same role is allowed.
  const v=await f.account();await f.root.collection('msaAccounts').doc(v.uid).update({category:'volunteer'});
  await f.role('baca-privat-fiktif','Pembaca Privat Fiktif',['organization:read','students:private:read']);
  await f.putGrant('grant-privat',v.uid,'baca-privat-fiktif',f.orgScope(coreOrgA));
  const denied=row(await f.inspect(owner,v.uid,coreOrgA),'students:private:read');
  assert.equal(denied.decision,'denied');assert.equal(denied.reasons[0].kind,'category');
  await f.root.collection('msaAccounts').doc(v.uid).update({category:'staff'});
  assert.equal(row(await f.inspect(owner,v.uid,coreOrgA),'students:private:read').decision,'allowed');
});

test('1G S3: event-pic assignment covers only its event and ends at validUntil',async t=>{
  const f=await authzFixture(t),u=await f.account(),s=await f.signIn(u);
  const save=(id,patch)=>f.request(f.eventBase(coreOrgA)+'/'+id,f.draft(patch));
  assert.equal((await save('event-x',{name:'Pelayanan X Fiktif'})).status,200);
  assert.equal((await save('event-y',{name:'Pelayanan Y Fiktif',startDate:'2026-11-10'})).status,200);
  const eventRow=async id=>(await f.root.collection('msaServiceEvents').doc(id).get()).data(),x=await eventRow('event-x'),organization=(await f.root.collection('msaCoreOrganizations').doc(coreOrgA).get()).data();
  const resource=async id=>{const event=await eventRow(id);return {type:'event',id,organizationId:coreOrgA,organization,programId:event.programId,event};};
  const validFrom=x.startAt-DAY,validUntil=x.startAt+DAY,{accountRevision,identityRevision}=await f.bind(u.uid);
  const resourceRef={type:'event',id:'event-x',organizationId:coreOrgA};
  await f.root.collection('msaAssignments').doc('pic-x').set({id:'pic-x',uid:u.uid,type:'event-pic',resource:resourceRef,scope:{type:'resource',resourceType:'event',id:'event-x',organizationId:coreOrgA},status:'active',revision:1,accountRevision,identityRevision,validFrom,validUntil,authority:'superadmin',grantorUid:f.uid});
  const decide=async(id,permission,at)=>evaluate({...await snapshotOf(f,u.uid,at),resource:await resource(id),permission});
  assert.equal((await decide('event-x','events:read',x.startAt)).allowed,true);
  assert.ok((await decide('event-x','events:read',x.startAt)).reasons.includes('Penugasan: pic-x'));
  assert.equal((await decide('event-x','events:edit',x.startAt)).allowed,true);
  assert.equal((await decide('event-x','events:publish',x.startAt)).allowed,false,'di luar paket PIC');
  assert.equal((await decide('event-y','events:read',x.startAt)).allowed,false,'event lain di organisasi yang sama');
  assert.equal((await decide('event-x','events:read',validFrom-1)).allowed,false,'sebelum validFrom');
  assert.equal((await decide('event-x','events:read',validUntil)).allowed,false,'setelah validUntil');
  assert.equal(await f.status(list(f),s.token),403,'penugasan event bukan akses organisasi');
});

test('1G S4 (R3): revoked grant, suspension and reactivation take effect on the next request; restrictions survive reactivation',async t=>{
  const f=await authzFixture(t),u=await f.account(),s=await f.signIn(u),doc=f.root.collection('msaAccounts').doc(u.uid);
  await f.role('pembaca-acara-fiktif','Pembaca Acara Fiktif',['organization:read','events:read']);
  const scope=f.orgScope(coreOrgA);
  await f.putGrant('grant-1',u.uid,'pembaca-acara-fiktif',scope);assert.equal(await f.status(list(f),s.token),200);
  await f.setStatus('msaRoleGrants','grant-1','revoked');assert.equal(await f.status(list(f),s.token),403,'dicabut: sesi yang sama langsung ditolak');
  await f.putGrant('grant-2',u.uid,'pembaca-acara-fiktif',scope);assert.equal(await f.status(list(f),s.token),200);
  const change=async state=>(await f.request('/api/a1/accounts/'+u.uid+'/change',{state,expectedRevision:(await doc.get()).data().revision,requestId:randomUUID(),reason:'Perubahan status fiktif untuk uji penerimaan'})).status;
  const cycle=async()=>{assert.equal(await change('suspended'),200);assert.equal(await f.status(list(f),s.token),401,'ditangguhkan: sesi lama ditolak');assert.equal(await change('active'),200);return f.signIn(u);};
  let fresh=await cycle();
  assert.equal(await f.status(list(f),fresh.token),403,'reaktivasi tidak menghidupkan pemberian lama');
  await f.putGrant('grant-3',u.uid,'pembaca-acara-fiktif',scope);assert.equal(await f.status(list(f),fresh.token),200);
  await f.restriction('batas-1',u.uid,'events:read',scope);assert.equal(await f.status(list(f),fresh.token),403);
  fresh=await cycle();
  await f.putGrant('grant-4',u.uid,'pembaca-acara-fiktif',scope);
  assert.equal(await f.status(list(f),fresh.token),403,'pembatasan lama tetap berlaku setelah reaktivasi (R3)');
  await f.setStatus('msaRestrictions','batas-1','revoked');assert.equal(await f.status(list(f),fresh.token),200);
});

test('1G S5: a grant in organization A gives nothing in B (Stage 8, Stage 9, X-MSA-Organization)',async t=>{
  const f=await authzFixture(t),u=await f.account(),s=await f.signIn(u);
  await readerRole(f);await f.putGrant('grant-a',u.uid,'pembaca-acara-fiktif',f.orgScope(coreOrgA));
  assert.equal(await f.status(f.coreBase(coreOrgA)+'/programs',s.token),200);assert.equal(await f.status(f.coreBase(coreOrgB)+'/programs',s.token),403);
  assert.equal(await f.status(list(f),s.token),200);assert.equal(await f.status(list(f,coreOrgB),s.token),403);
  assert.equal((await f.request(f.eventBase(coreOrgB)+'/lintas-organisasi',f.draft({},coreOrgB),s.token)).status,403);
  const session=await f.portalLogin(u);assert.equal(session.response.status,200);
  const via=(path,organization)=>f.portalGet(session,path,{organization,dispatch:true});
  assert.equal((await via('/api/stage9a/organizations/'+coreOrgA+'/events',coreOrgA)).status,200);
  const wrongHeader=await via('/api/stage9a/organizations/'+coreOrgA+'/events',coreOrgB);
  assert.equal(wrongHeader.status,403);assert.equal((await wrongHeader.json()).code,'organization-revoked');
  assert.equal((await via('/api/stage9a/organizations/'+coreOrgB+'/events',coreOrgA)).status,403);
  assert.equal((await via('/api/stage8/organizations/'+coreOrgB+'/programs',coreOrgA)).status,403);
  assert.equal((await via('/api/stage8/organizations/'+coreOrgA+'/programs',coreOrgA)).status,200);
});

test('1G S8: supervisor cannot grant system:* or platform scope; only platform Superadmin can (function level, audit waits for the Role Editor)',async t=>{
  const f=await authzFixture(t),supervisor=await f.account(),target=await f.account(),boss=await f.account();
  await f.putGrant('grant-supervisor',supervisor.uid,'supervisor',f.orgScope(coreOrgA));
  await f.putGrant('grant-boss',boss.uid,'platform-superadmin',{type:'platform'});
  const at=Date.now(),targetInput=await snapshotOf(f,target.uid,at),{accountRevision,identityRevision}=await f.bind(target.uid);
  const custom={id:'sistem-fiktif',label:'Sistem Fiktif',kind:'custom',status:'active',permissions:['system:roles:manage'],allowedScopes:['platform']};
  const change=(roleId,scope)=>({id:'chg-'+roleId,uid:target.uid,roleId,scope,status:'active',revision:1,accountRevision,identityRevision,validFrom:at-1000});
  const attempt=async(user,value)=>{const input=await snapshotOf(f,user.uid,at);return checkGrantChange({...input,resource:{type:'platform',id:'platform'},roles:[...(input.roles??[]),custom],target:targetInput.actor,change:value}).allowed;};
  for(const value of [change('platform-superadmin',{type:'platform'}),change('sistem-fiktif',{type:'platform'}),change('leader',{type:'platform'}),change('staff',f.orgScope(coreOrgA))])assert.equal(await attempt(supervisor,value),false,value.roleId);
  assert.equal(await attempt(boss,change('staff',f.orgScope(coreOrgA))),true,'kontrol: Superadmin platform boleh');
  assert.equal(await attempt(boss,change('platform-superadmin',{type:'platform'})),true);
});

test('1G migration is idempotent with empty reconciliation; M3 off keeps legacy decisions and ignores new rows',async t=>{
  const f=await authzFixture(t),u=await f.account(),s=await f.signIn(u);
  assert.equal((await f.grant(u,coreOrgA,'viewer')).status,200);await f.eventGrant(u.uid,coreOrgA,['events:read']);
  const matrix=async()=>[await f.status(f.coreBase(coreOrgA)+'/programs',s.token),await f.status(list(f),s.token),await f.status(f.coreBase(coreOrgB)+'/programs',s.token),await f.status(list(f,coreOrgB),s.token)];
  const legacy=[200,200,403,403];assert.deepEqual(await matrix(),legacy);
  const run=()=>migrateAuthz({db:f.db,root:f.root,subject:f.core.authority.subject,reason:'Migrasi fiktif untuk uji penerimaan'});
  const first=await run();
  assert.ok(first.written.grant>0);assert.deepEqual(first.reconciliation.differences,[]);
  assert.deepEqual(await matrix(),legacy,'M3 aktif setelah migrasi: keputusan sama');
  const second=await run();
  assert.deepEqual(second.written,{role:0,grant:0,assignment:0,superadmin:0},'migrasi kedua tidak menggandakan');
  assert.deepEqual(second.reconciliation.after,first.reconciliation.after);assert.deepEqual(second.reconciliation.differences,[]);
  process.env.ABC_MSA_AUTHZ_M3='0';
  assert.deepEqual(await matrix(),legacy,'M3 mati: keputusan sama dengan legacy');
  // New-only access is honoured with M3 on and ignored with M3 off.
  const v=await f.account(),vs=await f.signIn(v);
  await readerRole(f);await f.putGrant('grant-baru',v.uid,'pembaca-acara-fiktif',f.orgScope(coreOrgA));
  assert.equal(await f.status(list(f),vs.token),403,'M3 mati mengabaikan koleksi baru');
  process.env.ABC_MSA_AUTHZ_M3='1';assert.equal(await f.status(list(f),vs.token),200);
});

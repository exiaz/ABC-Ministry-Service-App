import test from 'node:test';
import assert from 'node:assert/strict';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {coreControl} from './msa-stage9a-fixture.mjs';

// 2E: PIC program (penugasan program-pic) lewat HTTP nyata. Data fiktif, namespace test-*.
// Hak PIC program hanya ada di penugasan; akun tidak punya keanggotaan atau pemberian event.
const orgBase=org=>'/api/stage9a/organizations/'+org;
async function picFixture(t,options){
  const prior=process.env.ABC_MSA_STAGE9B1;process.env.ABC_MSA_STAGE9B1='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_STAGE9B1;else process.env.ABC_MSA_STAGE9B1=prior;});
  const f=await authzFixture(t,options),u=await f.account(),session=await f.signIn(u),token=session.token;
  for(const id of ['program-a','program-b'])await f.root.collection('msaCorePrograms').doc(id).set({id,organizationId:coreOrgA,name:'Program '+id.slice(-1).toUpperCase(),description:'',status:'active',revision:1});
  const owner=(id,patch)=>f.request(f.eventBase(coreOrgA)+'/'+id,f.draft(patch));
  for(const [id,programId] of [['event-a','program-a'],['event-b','program-b'],['event-none',null]])assert.equal((await owner(id,{programId,name:'Pelayanan '+id})).status,200,id);
  const {accountRevision,identityRevision}=await f.bind(u.uid),assignment=(patch={})=>f.root.collection('msaAssignments').doc('pic-a').set({id:'pic-a',uid:u.uid,type:'program-pic',resource:{type:'program',id:'program-a',organizationId:coreOrgA},scope:{type:'resource',resourceType:'program',id:'program-a',organizationId:coreOrgA},status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+600000,authority:'superadmin',grantorUid:f.uid,...patch});
  await assignment();
  const get=path=>f.request(path,undefined,token),save=(id,patch,org=coreOrgA)=>f.request(f.eventBase(org)+'/'+id,f.draft(patch,org),token);
  const calendarPath=(id,operation='')=>'/api/stage9b1/organizations/'+coreOrgA+'/events/'+id+operation;
  const row=async id=>(await f.root.collection('msaServiceEvents').doc(id).get()).data();
  return {...f,u,session,token,assignment,get,save,calendarPath,row};
}

test('2E HTTP: program PIC reads, creates and edits services in its own program only',async t=>{
  const f=await picFixture(t);
  // Daftar, katalog, opsi dan profil hanya memuat program PIC.
  const list=await f.get(f.eventBase(coreOrgA));assert.equal(list.status,200);assert.deepEqual((await list.json()).events.map(e=>e.id),['event-a']);
  assert.equal((await f.get(f.eventBase(coreOrgB))).status,403);
  const catalog=await (await f.get('/api/stage9a/organizations')).json();assert.deepEqual(catalog.organizations.map(o=>[o.id,o.permissions]),[[coreOrgA,['events:read','events:create','events:edit']]]);
  const options=await (await f.get(orgBase(coreOrgA)+'/options')).json();assert.deepEqual(options.programs.map(p=>p.id),['program-a']);
  const portal=await f.portalLogin(f.u);assert.equal(portal.response.status,200);assert.deepEqual(portal.body.organizations.find(o=>o.id===coreOrgA)?.modules.map(m=>m.href),['/msa-events.html','/msa-recap.html']);
  // Baca detail.
  const detail=await f.get(f.eventBase(coreOrgA)+'/event-a');assert.equal(detail.status,200);assert.equal((await detail.json()).event.programId,'program-a');
  for(const id of ['event-b','event-none','missing-event'])assert.equal((await f.get(f.eventBase(coreOrgA)+'/'+id)).status,403,id);
  const calendar=await f.get(f.calendarPath('event-a'));assert.equal(calendar.status,200);assert.deepEqual((await calendar.json()).capabilities,{edit:true,publish:false,cancel:false});
  assert.equal((await f.get(f.calendarPath('event-b'))).status,403);
  // Buat.
  assert.equal((await f.save('pic-new',{programId:'program-a',name:'Pelayanan baru PIC'})).status,200);assert.equal((await f.row('pic-new')).programId,'program-a');
  assert.equal((await f.save('pic-other',{programId:'program-b'})).status,403);assert.equal((await f.save('pic-none',{programId:null})).status,403);
  for(const id of ['pic-other','pic-none'])assert.equal((await f.row(id)),undefined,id);
  // Ubah, tanpa memindahkan ke program lain atau melepas program.
  assert.equal((await f.save('event-a',{programId:'program-a',expectedRevision:1,name:'Pelayanan diubah PIC'})).status,200);assert.equal((await f.row('event-a')).name,'Pelayanan diubah PIC');
  assert.equal((await f.save('event-a',{programId:'program-b',expectedRevision:2})).status,403);assert.equal((await f.save('event-a',{programId:null,expectedRevision:2})).status,403);
  assert.equal((await f.row('event-a')).programId,'program-a');assert.equal((await f.row('event-a')).revision,2);
  assert.equal((await f.save('event-b',{programId:'program-b',expectedRevision:1})).status,403);assert.equal((await f.save('event-b',{programId:'program-a',expectedRevision:1})).status,403);
  assert.equal((await f.save('event-none',{programId:'program-a',expectedRevision:1})).status,403);
  assert.equal((await f.row('event-b')).revision,1);assert.equal((await f.row('event-none')).programId,null);
});

test('2E HTTP: program PIC cannot publish, cancel or assign, and ends with expiry or revocation',async t=>{
  const f=await picFixture(t),transition=(id,operation)=>f.request(f.calendarPath(id,'/'+operation),coreControl({expectedRevision:1,reason:'Tindakan status pelayanan fiktif terverifikasi'}),f.token);
  for(const operation of ['publish','cancel'])assert.equal((await transition('event-a',operation)).status,403,operation);
  assert.equal((await f.row('event-a')).status,'draft');
  assert.equal((await f.get(orgBase(coreOrgA)+'/assignments?resourceType=program&resourceId=program-a')).status,403);
  assert.equal((await f.get(orgBase(coreOrgA)+'/assignments/candidates?q=Fiktif')).status,403);
  // Kedaluwarsa dan pencabutan berlaku pada permintaan berikutnya.
  for(const patch of [{validUntil:Date.now()-1000},{status:'revoked'}]){
    await f.assignment(patch);
    assert.equal((await f.get(f.eventBase(coreOrgA))).status,403,JSON.stringify(patch));assert.equal((await f.get(f.eventBase(coreOrgA)+'/event-a')).status,403);
    assert.equal((await f.save('event-a',{programId:'program-a',expectedRevision:1})).status,403);assert.equal((await f.save('pic-after',{programId:'program-a'})).status,403);
    assert.deepEqual((await (await f.get('/api/stage9a/organizations')).json()).organizations,[]);
    const portal=await f.portalLogin(f.u);assert.equal(portal.body.organizations?.some(o=>o.id===coreOrgA)??false,false,'profil tanpa modul');
  }
  assert.equal(await f.row('pic-after'),undefined);
  await f.assignment();assert.equal((await f.get(f.eventBase(coreOrgA)+'/event-a')).status,200,'penugasan aktif kembali');
});

test('2E HTTP: an account without a program assignment is denied',async t=>{
  const f=await picFixture(t),other=await f.account(),otherSession=await f.signIn(other);
  assert.equal((await f.request(f.eventBase(coreOrgA),undefined,otherSession.token)).status,403);
  assert.equal((await f.request(f.eventBase(coreOrgA)+'/event-a',undefined,otherSession.token)).status,403);
  assert.equal((await f.request(f.eventBase(coreOrgA)+'/event-x',f.draft({programId:'program-a'}),otherSession.token)).status,403);
  assert.equal(await f.row('event-x'),undefined);
});

test('2E HTTP: with the M3 switch off the program assignment gives no access (old behavior)',async t=>{
  const f=await picFixture(t,{m3:false});
  assert.equal((await f.get(f.eventBase(coreOrgA))).status,403);assert.equal((await f.get(f.eventBase(coreOrgA)+'/event-a')).status,403);
  assert.equal((await f.save('pic-new',{programId:'program-a'})).status,403);assert.equal(await f.row('pic-new'),undefined);
  assert.deepEqual((await (await f.get('/api/stage9a/organizations')).json()).organizations,[]);
});

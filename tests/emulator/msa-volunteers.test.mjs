import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

// 2DR HTTP: direktori relawan per organisasi dengan kontak terpisah. Data fiktif, namespace test-*.
const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan relawan fiktif',confirmed:true,...patch});
const profile=(patch={})=>control({status:'active',interests:['Musik'],skills:['Gitar'],preferredChannel:'whatsapp',consent:{contact:true,note:'Setuju dihubungi'},...patch});
const base=org=>'/api/stage9a/organizations/'+org+'/volunteers';
const phone='+628123450000',mail='fiktif@example.test';

test('2DR HTTP and portal: profile lifecycle, candidates, separate contact, isolation, idempotency and gates',async t=>{
  const f=await authzFixture(t),manager=await f.account(),volunteer=await f.account(),session=await f.signIn(manager),vSession=await f.signIn(volunteer);
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('relawan-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));await f.putGrant('relawan-member',volunteer.uid,'volunteer',f.orgScope(coreOrgA));
  const request=(path,v,token=session.token)=>f.request(path,v,token),path=base(coreOrgA)+'/'+volunteer.uid;
  // Kandidat, lalu profil.
  const found=await (await request(base(coreOrgA)+'/candidates?q='+encodeURIComponent(volunteer.username))).json();assert.ok(found.accounts.some(a=>a.uid===volunteer.uid));
  assert.equal((await request(base(coreOrgA)+'/candidates?q=x')).status,400);
  const v=profile();assert.equal((await request(path,v)).status,200);assert.equal((await request(path,v)).status,200);
  assert.equal((await request(path,{...v,skills:['Drum']})).status,409);assert.equal((await request(path,profile())).status,409);
  assert.equal((await request(path,profile({expectedRevision:1,consent:{contact:true,recordedBy:'x'}}))).status,400);
  const after=await (await request(base(coreOrgA)+'/candidates?q='+encodeURIComponent(volunteer.username))).json();assert.ok(!after.accounts.some(a=>a.uid===volunteer.uid));
  const list=await (await request(base(coreOrgA))).json();assert.equal(list.activeCount,1);assert.equal(list.volunteers[0].contactAllowed,true);
  // Kontak terpisah.
  assert.equal((await request(path+'/contact',control({whatsapp:phone,email:mail}))).status,200);
  assert.deepEqual((await (await request(path+'/contact')).json()).contact,{uid:volunteer.uid,whatsapp:phone,email:mail,revision:1});
  const assignment={id:'tugas-relawan',uid:volunteer.uid,type:'event-pic',resource:{type:'event',id:'e',organizationId:coreOrgA},status:'active',validFrom:1,validUntil:2};
  await f.root.collection('msaAssignments').doc('tugas-relawan').set(assignment);
  const shown=JSON.stringify([list,await (await request(path)).json(),await (await request(base(coreOrgA)+'/candidates?q='+encodeURIComponent(volunteer.username))).json()]);
  assert.ok(!shown.includes(phone)&&!shown.includes(mail));
  const detail=await (await request(path)).json();assert.deepEqual(detail.assignments.map(a=>a.id),['tugas-relawan']);assert.deepEqual(detail.invitations,[]);
  // Names of the service and program behind the history: only for a reader who may see them elsewhere.
  await f.root.collection('msaCorePrograms').doc('program-lama').set({id:'program-lama',organizationId:coreOrgA,name:'Program lama fiktif',status:'archived',revision:1});
  await f.root.collection('msaServiceEvents').doc('e').set({id:'e',organizationId:coreOrgA,programId:'program-lama',name:'Pelayanan lama fiktif',startAt:1});
  await f.root.collection('msaAssignments').doc('tugas-program').set({...assignment,id:'tugas-program',type:'program-pic',resource:{type:'program',id:'program-lama',organizationId:coreOrgA},validFrom:0});
  const historyNames=async()=>(await (await request(path)).json()).assignments.map(a=>a.name??null);
  assert.deepEqual(await historyNames(),['Pelayanan lama fiktif','Program lama fiktif']);
  // Without a staff category this account may not open invitations, and it has no access to the service list.
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'volunteer'});assert.deepEqual(await historyNames(),[null,'Program lama fiktif']);
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  const audits=(await f.root.collection('msaVolunteerAudit').get()).docs.map(d=>d.data()).filter(d=>d.collection==='msaVolunteerContacts');
  assert.equal(audits.length,1);assert.ok(!JSON.stringify(audits).includes(phone)&&!JSON.stringify(audits).includes(mail));
  // Nonaktifkan dan aktifkan ulang; arsip bukan hapus.
  assert.equal((await request(path,profile({expectedRevision:1,status:'inactive'}))).status,200);assert.equal((await (await request(base(coreOrgA))).json()).activeCount,0);
  assert.equal((await request(path,profile({expectedRevision:2}))).status,200);
  // Isolasi dan izin.
  assert.equal((await request(base(coreOrgB))).status,403);assert.equal((await request(base(coreOrgB)+'/'+volunteer.uid)).status,403);
  assert.equal((await request(base(coreOrgA),undefined,vSession.token)).status,403);assert.equal((await request(path,profile({expectedRevision:3}),vSession.token)).status,403);
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'volunteer'});
  assert.equal((await request(path+'/contact')).status,403);assert.equal((await request(path+'/contact',control({expectedRevision:1,whatsapp:phone}))).status,403);
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  // Parameter dan metode.
  assert.equal((await request(base(coreOrgA)+'?x=1')).status,400);assert.equal((await request(base(coreOrgA)+'?q=a&q=b')).status,400);assert.equal((await request(base(coreOrgA),profile())).status,405);
  // Profil dan kontak bersama: relawan dapat didaftarkan di organisasi lain tanpa menimpa profil.
  await f.putGrant('relawan-manager-b',manager.uid,'org-manager',f.orgScope(coreOrgB));await f.putGrant('relawan-member-b',volunteer.uid,'volunteer',f.orgScope(coreOrgB));
  const pathB=base(coreOrgB)+'/'+volunteer.uid;assert.equal((await (await request(base(coreOrgB))).json()).volunteers.length,0);assert.equal((await request(pathB+'/contact')).status,403);
  const joined=await request(pathB,profile({skills:['Biola'],interests:['Seni']}));assert.equal(joined.status,200);assert.equal((await joined.json()).joined,true);
  assert.deepEqual((await (await request(base(coreOrgB))).json()).volunteers.map(r=>[r.uid,r.skills]),[[volunteer.uid,['Gitar']]]);
  assert.equal((await (await request(pathB+'/contact')).json()).contact.whatsapp,phone);
  assert.equal((await request(pathB,profile({expectedRevision:4,listedHere:false}))).status,200);assert.equal((await (await request(base(coreOrgB))).json()).volunteers.length,0);assert.equal((await (await request(base(coreOrgA))).json()).volunteers.length,1);
  // Portal dan gerbang.
  const portal=await f.portalLogin(manager);assert.equal(portal.response.status,200);
  assert.equal((await f.portalGet(portal,base(coreOrgA),{dispatch:true,organization:coreOrgA})).status,200);
  const prior=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';try{assert.equal((await request(base(coreOrgA))).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prior;}
});

test('2DR HTTP: assignments such as program-pic give no directory access, and an account without a source cannot be profiled',async t=>{
  const f=await authzFixture(t),pic=await f.account(),outsider=await f.account(),session=await f.signIn(pic);
  await f.root.collection('msaCorePrograms').doc('program-relawan').set({id:'program-relawan',organizationId:coreOrgA,name:'Program fiktif',status:'active',revision:1});
  const {accountRevision,identityRevision}=await f.bind(pic.uid);
  await f.root.collection('msaAssignments').doc('pic-relawan').set({id:'pic-relawan',uid:pic.uid,type:'program-pic',resource:{type:'program',id:'program-relawan',organizationId:coreOrgA},scope:{type:'resource',resourceType:'program',id:'program-relawan',organizationId:coreOrgA},status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+600000,authority:'superadmin',grantorUid:f.uid});
  assert.equal((await f.request(base(coreOrgA),undefined,session.token)).status,403);
  assert.equal((await f.request(base(coreOrgA)+'/'+pic.uid,profile(),session.token)).status,403);
  // Pemilik fixture (A1) tidak punya peran baru; akun tanpa sumber ditolak walau pemanggil berwenang.
  await f.putGrant('relawan-super',pic.uid,'platform-superadmin',{type:'platform'});
  assert.equal((await f.request(base(coreOrgA)+'/'+outsider.uid,profile(),session.token)).status,403);
  assert.equal((await f.root.collection('msaVolunteers').get()).size,0);
});

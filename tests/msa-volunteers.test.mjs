import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaVolunteers} from '../backend/msa-volunteers.mjs';
import {evaluate,permissionCatalog} from '../backend/msa-authz.mjs';

const NOW=1800000000000;
function fixture(t,{role='org-manager',category='staff',namespace='test-volunteers'}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='1');
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.ok(['==','array-contains','in'].includes(op));if(op==='in')assert.ok(v.length>0&&v.length<=30,'Firestore takes 1 to 30 values');return query(name,[...filters,[k,v,op]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},disabled=new Set(),auth={getUser:async uid=>({uid,disabled:disabled.has(uid)})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want,op])=>{const have=field.split('.').reduce((value,key)=>value?.[key],v);return op==='array-contains'?have?.includes(want):op==='in'?want.includes(have):have===want;})).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{assert.ok(!data.has(ref.path));writes.push([ref.path,row]);}};
    const result=await fn(tx);for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }};
  const account=(uid,patch={})=>put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'volunteer',username:uid,fullName:'Relawan '+uid,...patch});
  const grant=(uid,roleId,org='org-a')=>put('msaRoleGrants','grant-'+uid+'-'+org,{id:'grant-'+uid+'-'+org,uid,roleId,scope:roleId==='platform-superadmin'?{type:'platform'}:{type:'organization',organizationId:org},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  account('user',{category,fullName:'Staf Fiktif'});grant('user',role);
  for(const org of ['org-a','org-b'])put('msaCoreOrganizations',org,{id:org,status:'active',revision:1,ownerUid:'owner'});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW}),actor={uid:'user',revision:1,check:async()=>true};
  return {data,put,account,grant,disabled,actor,db,root,auth,core,api:createMsaVolunteers({db,root,auth,core,now:()=>NOW})};
}
const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan data relawan fiktif',confirmed:true,...patch});
const profile=(patch={})=>control({status:'active',interests:['Musik'],skills:['Gitar'],preferredChannel:'whatsapp',consent:{contact:true,note:'Setuju dihubungi'},...patch});
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status,String(status));
const withVolunteer=(f,uid='v1',org='org-a')=>{f.account(uid);f.grant(uid,'volunteer',org);};

test('volunteers: a reader without volunteers:write gets canWrite false on list and detail',async t=>{
  const f=fixture(t,{role:'volunteer-reader'});withVolunteer(f);
  f.put('msaRoles','volunteer-reader',{label:'Pembaca relawan',kind:'custom',status:'active',permissions:['volunteers:read'],allowedScopes:['organization'],revision:1});
  f.put('msaVolunteers','v1',{id:'v1',uid:'v1',organizationIds:['org-a'],displayName:'Relawan v1',status:'active',interests:[],skills:[],preferredChannel:'none',consent:{contact:false,note:'',recordedAt:NOW,recordedBy:'user'},revision:1,createdAt:NOW,updatedAt:NOW});
  assert.equal((await f.api.list(f.actor,'org-a')).canWrite,false);
  assert.equal((await f.api.detail(f.actor,'org-a','v1')).canWrite,false);
  await rejects(()=>f.api.save(f.actor,'org-a','v1',profile({expectedRevision:1})),403);
});

test('volunteers: staff create, read, update, deactivate and reactivate with idempotency and revisions',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;withVolunteer(f);
  const v=profile(),first=await a.save(u,'org-a','v1',v);assert.equal(first.revision,1);assert.equal(first.id,'v1');
  assert.deepEqual(await a.save(u,'org-a','v1',v),first,'permintaan sama mengembalikan hasil sama');
  await rejects(()=>a.save(u,'org-a','v1',{...v,skills:['Drum']}),409);
  await rejects(()=>a.save(u,'org-a','v1',profile({expectedRevision:0})),409);
  const saved=f.data.get('msaVolunteers/'+first.id);assert.equal(saved.displayName,'Relawan v1');assert.equal(saved.consent.recordedBy,'user');assert.equal(saved.consent.recordedAt,NOW);
  // Tanpa perubahan persetujuan, penanda siapa/kapan tidak berubah.
  f.data.get('msaVolunteers/'+first.id).consent.recordedAt=1;
  await a.save(u,'org-a','v1',profile({expectedRevision:1,skills:['Gitar','Drum']}));assert.equal(f.data.get('msaVolunteers/'+first.id).consent.recordedAt,1);
  await a.save(u,'org-a','v1',profile({expectedRevision:2,consent:{contact:false}}));assert.equal(f.data.get('msaVolunteers/'+first.id).consent.recordedAt,NOW);
  await a.save(u,'org-a','v1',profile({expectedRevision:3,status:'inactive',consent:{contact:false}}));
  const list=await a.list(u,'org-a',{status:'inactive'});assert.equal(list.activeCount,0);assert.equal(list.canWrite,true);assert.equal((await a.detail(u,'org-a','v1')).canWrite,true);assert.deepEqual(list.volunteers.map(r=>[r.uid,r.contactAllowed]),[['v1',false]]);
  await a.save(u,'org-a','v1',profile({expectedRevision:4,status:'active',consent:{contact:false}}));
  assert.equal((await a.list(u,'org-a',{q:'relawan',interest:'musik',channel:'whatsapp'})).volunteers.length,1);
  assert.equal((await a.list(u,'org-a',{interest:'tidak ada'})).volunteers.length,0);
  assert.equal(f.data.get('msaVolunteers/'+first.id).revision,5,'arsip bukan hapus: ID dan riwayat tetap');
  // Validasi.
  for(const bad of [{status:'archived'},{interests:Array.from({length:21},(_,i)=>'minat'+i)},{skills:['a','a ']},{preferredChannel:'sms'},{consent:{contact:true,recordedBy:'x'}},{consent:{contact:true,recordedAt:1}},{consent:{contact:'ya'}},{consent:null},{reason:''},{confirmed:false}])await rejects(()=>a.save(u,'org-a','v1',profile({expectedRevision:5,...bad})),400);
});

test('volunteers: one shared profile and contact across organizations; joining and leaving only change the organization list',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,phone='+628123450000';withVolunteer(f);f.grant('v1','volunteer','org-b');f.grant('user','org-manager','org-b');
  await a.save(u,'org-a','v1',profile());await a.saveContact(u,'org-a','v1',control({whatsapp:phone}));
  assert.equal((await a.list(u,'org-b')).volunteers.length,0);await rejects(()=>a.detail(u,'org-b','v1'),403);await rejects(()=>a.contact(u,'org-b','v1'),403);
  assert.deepEqual((await a.candidates(u,'org-b',{q:'relawan'})).accounts.filter(c=>c.uid==='v1'),[{uid:'v1',displayName:'Relawan v1',hasProfile:true}]);
  // Mendaftarkan tidak menimpa profil bersama dan tidak meminta revisi profil.
  await rejects(()=>a.save(u,'org-b','v1',profile({expectedRevision:1,skills:['Biola']})),409);
  await rejects(()=>a.save(u,'org-b','v1',profile({listedHere:false})),409);
  const joined=await a.save(u,'org-b','v1',profile({skills:['Biola'],consent:{contact:false},interests:['Seni']}));assert.equal(joined.joined,true);
  const row=f.data.get('msaVolunteers/v1');assert.deepEqual(row.organizationIds,['org-a','org-b']);assert.deepEqual(row.skills,['Gitar']);assert.equal(row.consent.contact,true);
  assert.equal((await a.list(u,'org-b')).volunteers.length,1);assert.equal((await a.contact(u,'org-b','v1')).contact.whatsapp,phone);
  assert.ok(!JSON.stringify(await a.detail(u,'org-b','v1')).includes('org-a'),'organisasi lain tidak ditampilkan');
  // Perubahan dari organisasi mana pun terlihat di semua organisasi yang mendaftarkan relawan itu.
  const revision=row.revision;await a.save(u,'org-b','v1',profile({expectedRevision:revision,skills:['Biola']}));
  assert.deepEqual((await a.list(u,'org-a')).volunteers[0].skills,['Biola']);
  // Melepas dari satu organisasi tidak menghapus profil dan tidak memengaruhi organisasi lain.
  await a.save(u,'org-b','v1',profile({expectedRevision:revision+1,listedHere:false}));
  assert.equal((await a.list(u,'org-b')).volunteers.length,0);assert.equal((await a.list(u,'org-a')).volunteers.length,1);await rejects(()=>a.contact(u,'org-b','v1'),403);
  assert.deepEqual(f.data.get('msaVolunteers/v1').organizationIds,['org-a']);
});

test('volunteers: candidates are active verified accounts with a source in the organization and no profile yet',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  withVolunteer(f,'ok');withVolunteer(f,'other-org','org-b');f.account('no-grant');withVolunteer(f,'suspended');f.data.get('msaAccounts/suspended').state='suspended';
  withVolunteer(f,'unverified');f.data.get('msaAccounts/unverified').identity.state='pending';withVolunteer(f,'provider-off');f.disabled.add('provider-off');withVolunteer(f,'has-profile');
  await a.save(u,'org-a','has-profile',profile());
  assert.deepEqual((await a.candidates(u,'org-a',{q:'relawan'})).accounts,[{uid:'ok',displayName:'Relawan ok',hasProfile:false}]);
  await rejects(()=>a.candidates(u,'org-a',{q:'r'}),400);
  for(const uid of ['other-org','no-grant','suspended','unverified','provider-off'])await rejects(()=>a.save(u,'org-a',uid,profile()),403);
  assert.equal([...f.data.keys()].filter(k=>k.startsWith('msaVolunteers/')).length,1);
  // Pengaktifan ulang memeriksa syarat yang sama.
  await a.save(u,'org-a','has-profile',profile({expectedRevision:1,status:'inactive'}));f.data.get('msaRoleGrants/grant-has-profile-org-a').status='revoked';
  await rejects(()=>a.save(u,'org-a','has-profile',profile({expectedRevision:2,status:'active'})),403);
});

test('volunteers: contact is separate, staff-category only and never appears in other views or audit',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,phone='+628123450000',mail='fiktif@example.test';withVolunteer(f);
  await a.save(u,'org-a','v1',profile());
  await rejects(()=>a.saveContact(u,'org-a','missing',control({whatsapp:phone})),403);
  await rejects(()=>a.saveContact(u,'org-a','v1',control({whatsapp:'abc'})),400);await rejects(()=>a.saveContact(u,'org-a','v1',control({email:'bukan-email'})),400);
  assert.equal((await a.saveContact(u,'org-a','v1',control({whatsapp:phone,email:mail}))).revision,1);
  assert.deepEqual((await a.contact(u,'org-a','v1')).contact,{uid:'v1',whatsapp:phone,email:mail,revision:1});
  const shown=JSON.stringify([await a.list(u,'org-a'),await a.detail(u,'org-a','v1'),await a.candidates(u,'org-a',{q:'relawan'})]);
  assert.ok(!shown.includes(phone)&&!shown.includes(mail));
  const audit=JSON.stringify([...f.data].filter(([k])=>k.startsWith('msaVolunteerAudit/')).map(([,r])=>r).filter(r=>r.collection==='msaVolunteerContacts'));
  assert.ok(audit.includes('hasWhatsapp')&&!audit.includes(phone)&&!audit.includes(mail)&&!audit.includes('Perubahan data relawan'));
  await rejects(()=>a.save(u,'org-b','v1',profile()),403);
  // Kategori volunteer dengan peran pengelola: boleh profil, tidak boleh kontak.
  f.data.get('msaAccounts/user').category='volunteer';
  await rejects(()=>a.contact(u,'org-a','v1'),403);await rejects(()=>a.saveContact(u,'org-a','v1',control({expectedRevision:1,whatsapp:phone})),403);
  assert.equal((await a.list(u,'org-a')).volunteers.length,1,'profil tanpa kontak tetap terbaca oleh peran pengelola');
});

test('volunteers: the monthly summary and a personal history work past 200 assignments in the organization',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;withVolunteer(f);await a.save(u,'org-a','v1',profile());
  const event=(id,startDate,organizationId='org-a')=>f.put('msaServiceEvents',id,{id,organizationId,startDate}),duty=(id,uid,eventId,patch={},organizationId='org-a')=>f.put('msaAssignments',id,{id,uid,type:'event-team',resource:{type:'event',id:eventId,organizationId},status:'active',validFrom:5,validUntil:9,...patch});
  assert.deepEqual(await a.aggregate(u,'org-a',{month:'2026-12'}),{month:'2026-12',distinct:0,slots:0,events:0});
  for(let i=0;i<250;i++){event('now-'+i,'2026-12-05');duty('n-'+i,'v1','now-'+i);}
  for(let i=0;i<250;i++){event('old-'+i,'2026-11-05');duty('o-'+i,'v'+i,'old-'+i);}
  duty('second','v2','now-0');duty('division','v2','now-1',{type:'event-division',status:'ended'});duty('revoked','v3','now-2',{status:'revoked'});duty('pic','v4','now-3',{type:'event-pic'});event('empty','2026-12-06');
  // A cancelled service did not take place, although its duties stay.
  f.put('msaServiceEvents','batal',{id:'batal',organizationId:'org-a',startDate:'2026-12-07',status:'cancelled'});duty('batal','v7','batal');
  event('foreign','2026-12-05','org-b');duty('foreign','v5','foreign',{},'org-b');duty('mismatch','v6','now-4',{},'org-b');
  assert.deepEqual(await a.aggregate(u,'org-a',{month:'2026-12'}),{month:'2026-12',distinct:2,slots:252,events:250});
  assert.deepEqual(await a.aggregate(u,'org-a',{month:'2026-11'}),{month:'2026-11',distinct:250,slots:250,events:250});
  assert.equal((await a.detail(u,'org-a','v1')).assignments.length,251);
});

test('volunteers: the history names a service or program only for a reader who may see it elsewhere',async t=>{
  const custom=(f,permissions)=>f.put('msaRoles','pembaca',{label:'Pembaca riwayat',kind:'custom',status:'active',permissions:['volunteers:read',...permissions],allowedScopes:['organization'],revision:1});
  const seen=async(permissions,{category='staff',setup=()=>{}}={})=>{
    const f=fixture(t,{role:'pembaca',category});custom(f,permissions);withVolunteer(f);
    f.put('msaVolunteers','v1',{id:'v1',uid:'v1',organizationIds:['org-a'],displayName:'Relawan v1',status:'active',interests:[],skills:[],preferredChannel:'none',consent:{contact:false,note:'',recordedAt:NOW,recordedBy:'user'},revision:1,createdAt:NOW,updatedAt:NOW});
    for(const [id,status,organizationId] of [['p-aktif','active','org-a'],['p-lama','archived','org-a'],['p-asing','active','org-b']])f.put('msaCorePrograms',id,{id,name:'Program '+id,status,organizationId});
    for(const [id,programId,organizationId] of [['e-bebas',null,'org-a'],['e-aktif','p-aktif','org-a'],['e-lama','p-lama','org-a'],['e-asing',null,'org-b'],['e-rusak','p-hilang','org-a']])f.put('msaServiceEvents',id,{id,name:'Pelayanan '+id,programId,organizationId,startAt:NOW-1000,startDate:'2027-01-15'});
    let at=100;const duty=(type,resourceType,id)=>f.put('msaAssignments','a-'+id,{id:'a-'+id,uid:'v1',type,resource:{type:resourceType,id,organizationId:'org-a'},status:'active',validFrom:--at,validUntil:NOW-1});
    for(const id of ['e-bebas','e-aktif','e-lama','e-asing','e-rusak','e-hilang'])duty('event-team','event',id);
    for(const id of ['p-aktif','p-lama','p-asing'])duty('program-pic','program',id);duty('inventory-custodian','location','gudang');
    f.put('msaInvitations','i1',{id:'i1',organizationId:'org-a',eventId:'e-lama',volunteerUid:'v1',channel:'whatsapp',messageStatus:'draft',invitationStatus:'pending',updatedAt:1});
    setup(f);const v=await f.api.detail(f.actor,'org-a','v1');
    assert.equal(v.assignments.length,10,'a row without a name stays');assert.equal(v.invitations[0].invitationStatus,'expired');
    // The date follows the name of a service; a program has none.
    for(const a of v.assignments)assert.equal(a.date,a.name&&a.type==='event-team'?'2027-01-15':undefined,a.id);assert.equal(v.invitations[0].eventDate,v.invitations[0].eventName&&'2027-01-15');
    return [...v.assignments.filter(a=>a.name).map(a=>a.name),...v.invitations.filter(i=>i.eventName).map(i=>'undangan: '+i.eventName)];
  };
  const services=['Pelayanan e-bebas','Pelayanan e-aktif','Pelayanan e-lama'],programs=['Program p-aktif','Program p-lama'],invited='undangan: Pelayanan e-lama';
  assert.deepEqual(await seen([]),[]);
  // The service list needs both permissions; one alone opens nothing there, so it names nothing here.
  assert.deepEqual(await seen(['events:read']),[]);assert.deepEqual(await seen(['organization:read']),[]);
  assert.deepEqual(await seen(['organization:read','events:read']),[...services,invited]);
  assert.deepEqual(await seen(['invitations:send']),[...services,invited]);assert.deepEqual(await seen(['invitations:send'],{category:'volunteer'}),[]);
  assert.deepEqual(await seen(['programs:read']),programs);
  assert.deepEqual(await seen(['organization:read','events:read','programs:read']),[...services,...programs,invited]);
  // A role for one program opens neither the service list nor the program list, so it names nothing here.
  const programRole=f=>{f.put('msaRoles','satu-program',{label:'Pembaca satu program',kind:'custom',status:'active',permissions:['events:read','programs:read'],allowedScopes:['program'],revision:1});f.put('msaRoleGrants','g-program',{id:'g-program',uid:'user',roleId:'satu-program',scope:{type:'program',organizationId:'org-a',programId:'p-aktif'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});};
  assert.deepEqual(await seen(['organization:read'],{setup:programRole}),[]);
  // A restriction on one program hides the services in it.
  const restriction=f=>f.put('msaRestrictions','r1',{id:'r1',uid:'user',permission:'invitations:send',scope:{type:'program',organizationId:'org-a',programId:'p-lama'},status:'active',validFrom:0});
  assert.deepEqual(await seen(['invitations:send'],{setup:restriction}),['Pelayanan e-bebas','Pelayanan e-aktif']);
});

test('volunteers: permissions, tenant isolation, history, limits and gates',async t=>{
  for(const role of ['volunteer','org-viewer']){const f=fixture(t,{role});for(const call of [()=>f.api.list(f.actor,'org-a'),()=>f.api.detail(f.actor,'org-a','v1'),()=>f.api.candidates(f.actor,'org-a',{q:'relawan'}),()=>f.api.save(f.actor,'org-a','v1',profile()),()=>f.api.contact(f.actor,'org-a','v1')])await rejects(call,403);}
  const f=fixture(t),a=f.api,u=f.actor;withVolunteer(f);
  await rejects(()=>a.list(u,'org-b'),403);await rejects(()=>a.detail(u,'org-b','v1'),403);
  await a.save(u,'org-a','v1',profile());
  // Penugasan program-pic atau event-pic tidak memberi akses direktori.
  const pic=fixture(t,{role:'volunteer'});pic.put('msaAssignments','pic',{id:'pic',uid:'user',type:'program-pic',resource:{type:'program',id:'p',organizationId:'org-a'},scope:{type:'resource',resourceType:'program',id:'p',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0,validUntil:NOW+1000,authority:'superadmin'});
  await rejects(()=>pic.api.list(pic.actor,'org-a'),403);
  // Riwayat penugasan hanya organisasi ini; undangan belum ada.
  f.put('msaAssignments','a1',{id:'a1',uid:'v1',type:'event-pic',resource:{type:'event',id:'e',organizationId:'org-a'},status:'active',validFrom:5,validUntil:9,grantorUid:'secret'});
  f.put('msaAssignments','a2',{id:'a2',uid:'v1',type:'event-pic',resource:{type:'event',id:'e',organizationId:'org-b'},status:'active',validFrom:5,validUntil:9});
  const detail=await a.detail(u,'org-a','v1');assert.deepEqual(detail.assignments.map(x=>x.id),['a1']);assert.deepEqual(detail.invitations,[]);assert.ok(!JSON.stringify(detail).includes('secret'));assert.equal(detail.volunteer.consent.recordedByReference.length,16);
  // Filter dan batas.
  await rejects(()=>a.list(u,'org-a',{x:'1'}),400);await rejects(()=>a.list(u,'org-a',{status:'x'}),400);
  const big=fixture(t);for(let i=0;i<201;i++)big.put('msaVolunteers','row'+i,{id:'row'+i,uid:'u'+i,organizationIds:['org-a'],status:'active',interests:[],displayName:'N'+i,consent:{}});
  await rejects(()=>big.api.list(big.actor,'org-a'),409);
  // Superadmin absolut boleh.
  const sup=fixture(t,{role:'platform-superadmin'});withVolunteer(sup);assert.equal((await sup.api.save(sup.actor,'org-a','v1',profile())).revision,1);
  const {loadSnapshot}=await import('../backend/msa-authz-store.mjs'),snap=await sup.db.runTransaction(tx=>loadSnapshot(tx,{root:sup.root,actor:sup.actor,organizationId:'org-a',subject:sup.core.authority.subject,now:()=>NOW}));
  // 2E: lama "invitations:send tetap planned (ditolak)" -> baru: aktif untuk Superadmin; templates:* belum ada di katalog.
  assert.equal(evaluate({...snap.input,permission:'invitations:send'}).allowed,true);
  assert.equal(permissionCatalog['templates:read'],undefined);
  // Gerbang.
  process.env.ABC_MSA_AUTHZ_M3='0';await rejects(()=>a.list(u,'org-a'),503);
  const outside=fixture(t,{namespace:'bukan-uji'});await rejects(()=>outside.api.list(outside.actor,'org-a'),503);
});

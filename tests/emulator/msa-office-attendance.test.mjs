import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {Timestamp} from 'firebase-admin/firestore';
import {OFFICE_POLICY} from '../../backend/msa-office-attendance.mjs';

// Fictional data and fictional coordinates only. K30: SPEC-4D proposals A1-A8.
const flag='ABC_MSA_OFFICE_ATTENDANCE';
const meta=(expectedRevision,reason='Uji absensi kantor fiktif')=>({requestId:randomUUID(),expectedRevision,confirmed:true,reason});
const base=(resource,org=coreOrgA)=>'/api/stage9a/organizations/'+org+'/office-'+resource;
const office={latitude:-6.2,longitude:106.8166};
const inside={latitude:-6.2005,longitude:106.8166,accuracyM:20};   // ~56 m
const outside={latitude:-6.21,longitude:106.8166,accuracyM:250};   // ~1.1 km, poor accuracy

test('4D-1: server-time check-in/out, review flags, separation of duties, exceptions, retention and isolation',async t=>{
  const prior=process.env[flag];
  const priorShared=process.env.ABC_MSA_SHARED_OFFICES;
  t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;
    if(priorShared===undefined)delete process.env.ABC_MSA_SHARED_OFFICES;else process.env.ABC_MSA_SHARED_OFFICES=priorShared;});
  delete process.env[flag];
  process.env.ABC_MSA_SHARED_OFFICES=coreOrgB+':'+coreOrgA;
  const f=await authzFixture(t);
  const people={};
  for(const [name,role,scope] of [['manager','org-manager'],['staffA','staff'],['staffB','staff'],['staffC','staff'],['supervisor','supervisor'],['root','platform-superadmin',{type:'platform'}]]){
    const account=await f.account();
    await f.putGrant(name,account.uid,role,scope??f.orgScope(coreOrgA));
    people[name]={uid:account.uid,token:(await f.signIn(account)).token};
  }
  async function call({resource='attendance',path='',value,who='staffA',org,status=200}){
    const response=await f.request(base(resource,org)+path,value,people[who].token),body=await response.json();
    assert.equal(response.status,status,resource+path+' '+JSON.stringify(body));
    return body;
  }
  const checkIn=(who,point,extra={})=>call({who,value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...point,...extra}});

  await call({status:503});
  process.env[flag]='1';

  // A1: office point is organization data managed by an Admin.
  await call({resource:'sites',who:'staffA',value:{...meta(0),name:'Kantor Fiktif',...office,radiusM:150,status:'active'},status:403});
  // 18 Dec 2026: only Superadmin and Supervisor set office points (old: org-manager).
  await call({resource:'sites',who:'manager',value:{...meta(0),name:'Kantor Fiktif',...office,radiusM:150,status:'active'},status:403});
  const site=await call({resource:'sites',who:'supervisor',value:{...meta(0),name:'Kantor Fiktif',...office,radiusM:150,status:'active'}});
  assert.equal((await call({resource:'sites',who:'supervisor'})).sites[0].radiusM,150);

  // A7 consent and server time: the client cannot skip the notice or send its own clock.
  await call({who:'staffA',value:{...meta(0),...inside},status:400});
  await call({who:'staffA',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...inside,clientTime:0},status:400});
  const before=Date.now();
  const a=await checkIn('staffA',inside);
  assert.deepEqual([a.status,a.flags],['present',[]]);
  await call({who:'staffA',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...inside},status:409});
  const aDetail=await call({who:'staffA',path:'?recordId='+a.id});
  assert.ok(aDetail.record.checkIn.at>=before-60000&&aDetail.record.checkIn.at<=Date.now());
  assert.deepEqual([aDetail.record.checkIn.siteId,aDetail.record.checkIn.distanceM],[site.id,60]);
  assert.equal(aDetail.coordinates,undefined,'staff never receive raw coordinates');

  // A2/A3: outside radius or poor accuracy is recorded for review, never rejected.
  const b=await checkIn('staffB',outside);
  assert.deepEqual([b.status,b.flags],['review',['outside-radius','low-accuracy']]);
  await call({who:'staffB',path:'/'+b.id,value:{...meta(1),action:'review',outcome:'accepted'},status:403});
  const queue=await call({who:'supervisor',path:'?status=review'});
  assert.deepEqual(queue.records.map(row=>row.id),[b.id]);
  assert.equal(queue.reviewer,true);
  assert.equal(typeof queue.people[people.staffB.uid],'string');
  const bDetail=await call({who:'supervisor',path:'?recordId='+b.id});
  assert.deepEqual(bDetail.coordinates.checkIn,{lat:outside.latitude,lng:outside.longitude});
  assert.equal(bDetail.record.checkIn.distanceM%10,0);
  assert.equal((await call({who:'supervisor',path:'/'+b.id,value:{...meta(1),action:'review',outcome:'accepted'}})).status,'accepted');
  await call({who:'supervisor',path:'/'+a.id,value:{...meta(1),action:'review',outcome:'accepted'},status:409});

  // Staff see only their own records.
  const own=await call({who:'staffA'});
  assert.deepEqual([own.records.map(row=>row.id),own.reviewer,own.people],[[a.id],false,undefined]);
  assert.deepEqual((await call({who:'staffA',path:'?uid='+people.staffB.uid})).records.map(row=>row.id),[a.id]);
  await call({who:'staffA',path:'?recordId='+b.id,status:404});
  await call({who:'staffA',path:'/'+b.id,value:{...meta(2),action:'request-correction'},status:403});

  // Both contexts use one daily record. The second context still needs its own grant.
  await call({who:'staffA',org:coreOrgB,status:403});
  await f.putGrant('staffA-b',people.staffA.uid,'staff',f.orgScope(coreOrgB));
  assert.deepEqual((await call({org:coreOrgB})).records.map(row=>row.id),[a.id]);
  await call({org:coreOrgB,value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...inside},status:409});
  assert.equal((await call({who:'staffA',org:coreOrgB,path:'/'+a.id,value:{...meta(1),action:'check-out',...inside}})).status,'present');
  assert.equal((await call({path:'?recordId='+a.id})).record.revision,2);
  // A6: correction reopens review; every version stays in history.
  await call({who:'staffA',path:'/'+a.id,value:{...meta(2),action:'check-out',...inside},status:409});
  assert.equal((await call({who:'staffA',path:'/'+a.id,value:{...meta(2,'Lupa check-out saat rapat luar'),action:'request-correction'}})).status,'review');
  assert.equal((await call({who:'supervisor',path:'/'+a.id,value:{...meta(3,'Tidak ada bukti rapat luar'),action:'review',outcome:'rejected'}})).status,'rejected');
  assert.deepEqual((await call({who:'supervisor',path:'?recordId='+a.id})).history.map(row=>row.action),['review','request-correction','check-out','check-in']);

  // A reviewer never decides their own attendance.
  const s=await checkIn('supervisor',outside);
  await call({who:'supervisor',path:'/'+s.id,value:{...meta(1),action:'review',outcome:'accepted'},status:403});

  // A5: only Superadmin grants exceptions; bounded, revocable, and not for oneself.
  const window={validFrom:Date.now()-60000,validUntil:Date.now()+7*86400000};
  await call({resource:'exceptions',who:'manager',value:{...meta(0,'Kerja lapangan fiktif'),uid:people.staffC.uid,...window},status:403});
  await call({resource:'exceptions',who:'root',value:{...meta(0,'Kerja lapangan fiktif'),uid:people.staffC.uid,validFrom:0,validUntil:400*86400000},status:400});
  const exception=await call({resource:'exceptions',who:'root',value:{...meta(0,'Kerja lapangan fiktif'),uid:people.staffC.uid,...window}});
  const listed=await call({resource:'exceptions',who:'root'});
  assert.deepEqual([listed.exceptions.map(row=>row.id),typeof listed.people[people.staffC.uid]],[[exception.id],'string']);
  await call({resource:'exceptions',who:'supervisor',status:403});
  await call({resource:'exceptions',who:'supervisor',path:'?q=staf',status:403});
  await call({resource:'exceptions',who:'root',path:'?q=x',status:400});
  const staffCName=(await f.root.collection('msaAccounts').doc(people.staffC.uid).get()).data().username;
  const found=await call({resource:'exceptions',who:'root',path:'?q='+encodeURIComponent(staffCName)});
  assert.ok(found.accounts.some(row=>row.uid===people.staffC.uid)&&found.accounts.every(row=>Object.keys(row).sort().join()==='displayName,uid,username'));
  const c=await checkIn('staffC',{});
  assert.deepEqual([c.status,c.flags],['present',[]]);
  assert.equal((await call({who:'staffC',path:'?recordId='+c.id})).record.checkIn.exceptionId,exception.id);
  assert.equal((await call({resource:'exceptions',who:'root',path:'/'+exception.id,value:{...meta(1),action:'revoke'}})).status,'revoked');
  assert.deepEqual((await call({who:'staffC',path:'/'+c.id,value:{...meta(1),action:'check-out'}})).flags,['no-location']);

  // A4: raw coordinates are deleted after retention; the rounded result stays.
  await f.root.collection('msaCoreOrganizations').doc(coreOrgA).collection('officeAttendanceRaw').doc(b.id).update({expiresAt:Timestamp.fromMillis(Date.now()-1)});
  await call({who:'staffA',path:'/retention',value:{...meta(0),action:'purge-raw'},status:403});
  assert.equal((await call({who:'supervisor',path:'/retention',value:{...meta(0),action:'purge-raw'}})).deleted,1);
  const purged=await call({who:'supervisor',path:'?recordId='+b.id});
  assert.equal(purged.coordinates,undefined);
  assert.equal(purged.record.checkIn.distanceM,bDetail.record.checkIn.distanceM);

  // 4D-1b leave: takes the day's slot, needs review, cannot be decided by the requester.
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()+86400000);
  await call({who:'staffA',value:{...meta(0,'Sakit demam fiktif'),action:'leave',date:day,leaveType:'liburan'},status:400});
  await call({who:'staffA',value:{...meta(0,'Sakit demam fiktif'),action:'leave',date:'2020-01-01',leaveType:'sakit'},status:400});
  const leave=await call({who:'staffA',value:{...meta(0,'Sakit demam fiktif'),action:'leave',date:day,leaveType:'sakit'}});
  assert.equal(leave.status,'review');
  await call({who:'staffA',value:{...meta(0,'Sakit demam fiktif'),action:'leave',date:day,leaveType:'izin'},status:409});
  await call({who:'staffA',path:'/'+leave.id,value:{...meta(1),action:'check-out',...inside},status:409});
  assert.equal((await call({who:'supervisor',path:'/'+leave.id,value:{...meta(1,'Surat dokter menyusul'),action:'review',outcome:'accepted'}})).status,'accepted');

  await call({org:coreOrgB,value:{...meta(0,'Izin fiktif'),action:'leave',date:day,leaveType:'izin'},status:409});
  await call({who:'staffB',org:coreOrgB,status:403});
  await call({who:'staffB',org:coreOrgB,value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...inside},status:403});

  // Organization isolation: without the shared-office setting, coreOrgB has its own empty store.
  process.env.ABC_MSA_SHARED_OFFICES=coreOrgB+':'+coreOrgB;
  await call({who:'staffA',org:coreOrgB,status:503});
  delete process.env.ABC_MSA_SHARED_OFFICES;
  assert.deepEqual((await call({who:'staffA',org:coreOrgB})).records,[]);
  assert.equal((await call({who:'staffA',org:coreOrgB,value:{...meta(0,'Izin fiktif'),action:'leave',date:day,leaveType:'izin'}})).status,'review');
});

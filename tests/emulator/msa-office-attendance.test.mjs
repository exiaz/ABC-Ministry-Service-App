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
const outside={latitude:-6.21,longitude:106.8166,accuracyM:20};    // ~1.1 km
const blurry={latitude:-6.2005,longitude:106.8166,accuracyM:250};  // inside, poor accuracy
const insideOut={latitude:-6.2004,longitude:106.81661,accuracyM:15};
const far={latitude:-7.25,longitude:112.75};                        // a second fictional office ~700 km away

test('4D-1: server-time check-in/out, review flags, separation of duties, exceptions, retention and isolation',async t=>{
  const prior=process.env[flag];
  const priorShared=process.env.ABC_MSA_SHARED_OFFICES;
  t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;
    if(priorShared===undefined)delete process.env.ABC_MSA_SHARED_OFFICES;else process.env.ABC_MSA_SHARED_OFFICES=priorShared;});
  delete process.env[flag];
  process.env.ABC_MSA_SHARED_OFFICES=coreOrgB+':'+coreOrgA;
  const f=await authzFixture(t);
  const people={};
  for(const [name,role,scope] of [['manager','org-manager'],['staffA','staff'],['staffB','staff'],['staffC','staff'],['staffD','staff'],['supervisor','supervisor'],['root','platform-superadmin',{type:'platform'}]]){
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

  // 18 Dec 2026 (old A2/A3: flag only): outside, inaccurate or missing readings are rejected and write nothing.
  assert.match((await call({who:'staffB',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...outside},status:422})).error,/di luar radius kantor/);
  assert.match((await call({who:'staffB',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...blurry},status:422})).error,/Akurasi lokasi terlalu rendah/);
  assert.match((await call({who:'staffB',value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion},status:422})).error,/Lokasi perangkat diperlukan/);
  // Mock heuristic: staffB repeats staffA's exact coordinates. Staff see only "review"; reviewers see the flag and reason.
  const b=await checkIn('staffB',inside);
  assert.deepEqual([b.status,b.flags],['review',[]]);
  const bOwn=await call({who:'staffB',path:'?recordId='+b.id});
  assert.deepEqual([bOwn.record.checkIn.flags,bOwn.record.checkIn.suspect],[[],undefined]);
  assert.equal(JSON.stringify(await call({who:'staffB'})).includes('suspect'),false,'staff never learn the heuristic');
  await call({who:'staffB',path:'/'+b.id,value:{...meta(1),action:'review',outcome:'accepted'},status:403});
  const queue=await call({who:'supervisor',path:'?status=review'});
  assert.deepEqual(queue.records.map(row=>row.id),[b.id]);
  assert.equal(queue.reviewer,true);
  assert.equal(typeof queue.people[people.staffB.uid],'string');
  const bDetail=await call({who:'supervisor',path:'?recordId='+b.id});
  assert.deepEqual(bDetail.coordinates.checkIn,{lat:inside.latitude,lng:inside.longitude});
  assert.deepEqual([bDetail.record.checkIn.flags,bDetail.record.checkIn.suspect],[['suspected-mock'],['repeated-coordinates']]);
  assert.equal(bDetail.record.checkIn.distanceM%10,0);
  assert.equal((await call({who:'supervisor',path:'/'+b.id,value:{...meta(1),action:'review',outcome:'accepted'}})).status,'accepted');
  await call({who:'supervisor',path:'/'+a.id,value:{...meta(1),action:'review',outcome:'accepted'},status:409});
  // Impossible travel: check-out at a second office ~700 km away seconds after check-in reopens review.
  await call({resource:'sites',who:'supervisor',value:{...meta(0),name:'Kantor Fiktif Jauh',...far,radiusM:150,status:'active'}});
  const bOut=await call({who:'staffB',path:'/'+b.id,value:{...meta(2),action:'check-out',...far,accuracyM:12}});
  assert.deepEqual([bOut.status,bOut.flags],['review',[]]);
  assert.deepEqual((await call({who:'supervisor',path:'?recordId='+b.id})).record.checkOut.suspect,['impossible-travel']);

  // Staff see only their own records.
  const own=await call({who:'staffA'});
  assert.deepEqual([own.records.map(row=>row.id),own.reviewer,own.people],[[a.id],false,undefined]);
  assert.deepEqual((await call({who:'staffA',path:'?uid='+people.staffB.uid})).records.map(row=>row.id),[a.id]);
  await call({who:'staffA',path:'?recordId='+b.id,status:404});
  await call({who:'staffA',path:'/'+b.id,value:{...meta(3),action:'request-correction'},status:403});

  // Both contexts use one daily record. The second context still needs its own grant.
  await call({who:'staffA',org:coreOrgB,status:403});
  await f.putGrant('staffA-b',people.staffA.uid,'staff',f.orgScope(coreOrgB));
  assert.deepEqual((await call({org:coreOrgB})).records.map(row=>row.id),[a.id]);
  await call({org:coreOrgB,value:{...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,...inside},status:409});
  assert.equal((await call({who:'staffA',org:coreOrgB,path:'/'+a.id,value:{...meta(1),action:'check-out',...insideOut}})).status,'present');
  assert.equal((await call({path:'?recordId='+a.id})).record.revision,2);
  // A6: correction reopens review; every version stays in history.
  await call({who:'staffA',path:'/'+a.id,value:{...meta(2),action:'check-out',...inside},status:409});
  assert.equal((await call({who:'staffA',path:'/'+a.id,value:{...meta(2,'Lupa check-out saat rapat luar'),action:'request-correction'}})).status,'review');
  assert.equal((await call({who:'supervisor',path:'/'+a.id,value:{...meta(3,'Tidak ada bukti rapat luar'),action:'review',outcome:'rejected'}})).status,'rejected');
  assert.deepEqual((await call({who:'supervisor',path:'?recordId='+a.id})).history.map(row=>row.action),['review','request-correction','check-out','check-in']);

  // A reviewer never decides their own attendance.
  const s=await checkIn('supervisor',{latitude:-6.2003,longitude:106.8167,accuracyM:0.5});
  assert.equal(s.status,'review','near-zero accuracy is a suspected mock location');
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
  await call({who:'staffC',path:'/'+c.id,value:{...meta(1),action:'check-out'},status:422});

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

  // A leave of today takes the day while it waits; once refused the person can check in, on the same record with its whole history.
  const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now());
  const refused=await call({who:'staffD',value:{...meta(0,'Cuti keluarga fiktif'),action:'leave',date:now,leaveType:'cuti'}}),come={...meta(0),privacyNotice:OFFICE_POLICY.noticeVersion,latitude:-6.2006,longitude:106.8167,accuracyM:22};
  await call({who:'staffD',value:come,status:409});
  assert.equal((await call({who:'supervisor',path:'/'+refused.id,value:{...meta(1,'Kegiatan besar hari ini'),action:'review',outcome:'rejected'}})).status,'rejected');
  await call({who:'staffD',path:'/'+refused.id,value:{...meta(2),action:'check-out',...inside},status:409});
  const arrived=await call({who:'staffD',value:{...come,requestId:crypto.randomUUID()}});
  assert.deepEqual([arrived.id,arrived.revision,arrived.status],[refused.id,3,'present']);
  const whole=await call({who:'supervisor',path:'?recordId='+refused.id});
  assert.deepEqual([whole.record.kind,whole.record.leave,whole.record.review,whole.record.checkIn.siteId],[undefined,undefined,null,site.id]);
  assert.deepEqual(whole.history.map(row=>[row.action,row.revision]),[['check-in',3],['review',2],['leave',1]]);
  assert.deepEqual([whole.history[0].previous.leave,whole.history[0].previous.status,whole.history[0].previous.review.note],[{type:'cuti',reason:'Cuti keluarga fiktif'},'rejected','Kegiatan besar hari ini']);
  await call({who:'staffD',value:{...come,requestId:crypto.randomUUID()},status:409});
  assert.equal((await call({who:'staffD',path:'/'+refused.id,value:{...meta(3),action:'check-out',latitude:-6.2007,longitude:106.81672,accuracyM:18}})).status,'present');

  // Overlapping sites: a small site is nearer but its radius misses the point; the main site's radius holds it.
  await call({resource:'sites',who:'supervisor',value:{...meta(0),name:'Kantor Fiktif Kecil',latitude:-6.2018,longitude:106.8166,radiusM:50,status:'active'}});
  const overlap=await checkIn('manager',{latitude:-6.2010,longitude:106.8166,accuracyM:15});
  assert.equal((await call({who:'manager',path:'?recordId='+overlap.id})).record.checkIn.siteId,site.id);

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

import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {seed,getSession} from '../data.js';
import {applyMentorConfiguration,defaultMentorAt,selectableMentors,setTemporaryMentor,setPermanentMentor,effectiveMentor} from '../assignments.js';
import {INITIAL_DEFAULTS} from '../mentor-config.js';
import {applyStudentSchema,saveRegisteredStudent,addTemporaryStudent} from '../student-data.js';
import {saveService} from '../scheduling.js';
mock.timers.enable({apis:['Date'],now:new Date('2026-10-21T05:00:00Z')});
const student={name:'Siswa Fiktif Éka',schoolClass:'3A',gender:'male',schoolId:'s1',groupId:'g13'};
test('Authoritative defaults and selectable mentors exclude retired demo people while keeping history',()=>{
  const db=seed();for(const target of INITIAL_DEFAULTS)assert.equal(defaultMentorAt(db,target.groupId).mentorId,target.mentorId);
  db.mentorConfigRevision=2;db.mentors.push({id:'demo-raka',name:'Kak Raka'});
  const assignment={id:'unexpected',groupId:'g1',mentorId:'demo-raka',effectiveFrom:'2026-10-21',baseline:false};db.defaultMentorAssignments.push(assignment);
  const history=structuredClone(db.sessions),snapshots=structuredClone(db.mentorAssignmentSnapshots);
  applyMentorConfiguration(db);
  assert.equal(defaultMentorAt(db,'g1').name,'Kak Lupi');assert.equal(assignment.disabledFrom,'2026-10-21');
  assert.equal(selectableMentors(db).length,8);assert.ok(!selectableMentors(db).some(m=>m.name.includes('Raka')));
  assert.ok(db.mentors.some(m=>m.id==='demo-raka'));assert.deepEqual(db.sessions,history);
  for(const snapshot of snapshots)assert.deepEqual(db.mentorAssignmentSnapshots.find(s=>s.id===snapshot.id),snapshot);
  assert.throws(()=>setTemporaryMentor(db,{groupId:'g1',serviceSessionId:'demo-pakel-2026-10-23',mentorId:'demo-raka'}),/mentor/);
  setTemporaryMentor(db,{groupId:'g1',serviceSessionId:'demo-pakel-2026-10-23',mentorId:'mentor-louis'});
});
test('Gender migration leaves unknown values null and attendance unchanged, with no inference',()=>{
  const db=seed();db.studentSchemaRevision=1;db.students[0].name='Nama Fiktif';delete db.students[0].gender;db.students[1].gender='Perempuan';
  const before=structuredClone(db.sessions);applyStudentSchema(db);assert.equal(db.students[0].gender,null);assert.equal(db.students[1].gender,'female');assert.deepEqual(db.sessions,before);
  assert.equal(applyStudentSchema(db).changed,false);
});
test('Both creation paths require exactly male/female, and approval retains the selected gender',()=>{
  const db=seed();for(const gender of [null,'','unknown','other','Laki-laki'])assert.throws(()=>saveRegisteredStudent(db,{...student,gender},{admin:true}),/Jenis Kelamin/);
  const visit=saveService(db,{schoolId:'s1',date:'2026-10-16',groupIds:db.groups.filter(g=>g.schoolId==='s1'&&!g.retired).map(g=>g.id)}),batch=getSession(db,'g13',visit.id),ctx={schoolId:'s1',groupId:'g13',serviceSessionId:visit.id,sessionId:batch.id,serviceDate:visit.date};
  assert.throws(()=>addTemporaryStudent(db,ctx,{...student,gender:''}),/Jenis Kelamin/);
  const pending=addTemporaryStudent(db,ctx,{...student,gender:'female'}),before=structuredClone(db.sessions);
  const approved=saveRegisteredStudent(db,{...student,gender:pending.gender},{provisionalId:pending.id,admin:true});
  assert.equal(approved.gender,'female');assert.deepEqual(db.sessions,before);
});

test('Retired demo plans can be explicitly reassigned to an approved mentor without losing the audit',()=>{
  const db=seed();db.mentorConfigRevision=2;db.mentors.push({id:'retired-demo',name:'Kak Raka'});
  db.sessionMentorOverrides.push({id:'retired-temp',groupId:'g1',mentorId:'retired-demo',serviceSessionId:'demo-pakel-2026-10-23'});
  db.defaultMentorAssignments.push({id:'retired-permanent',groupId:'g1',mentorId:'retired-demo',effectiveFrom:'2026-11-01',baseline:false});
  applyMentorConfiguration(db);
  setTemporaryMentor(db,{groupId:'g1',mentorId:'mentor-eva',serviceSessionId:'demo-pakel-2026-10-23'},'retired-temp');
  assert.equal(effectiveMentor(db,'g1','demo-pakel-2026-10-23').mentorId,'mentor-eva');
  setPermanentMentor(db,{groupId:'g1',mentorId:'mentor-chriz',effectiveFrom:'2026-11-01'},'retired-permanent');
  assert.equal(defaultMentorAt(db,'g1','2026-11-01').mentorId,'mentor-chriz');
  assert.ok(db.mentorAssignmentEvents.some(e=>e.type==='retire-demo'&&e.previous.mentorId==='retired-demo'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackupPanel} from '../admin-backup.js';
import {createSecureMentor} from '../secure-mentor.js';
const primary={schoolId:'s1',groupId:'g13',serviceSessionId:'fictional-backup',schoolName:'Sekolah Fiktif',groupName:'Hagai',serviceDate:'2026-11-01',mentorId:'mentor-one',mentorName:'Mentor Satu'};
const backup={...primary,groupId:'g1',groupName:'Hosea',mentorId:'mentor-two',mentorName:'Mentor Dua',accessKind:'backup'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t){
  const FormDataOld=globalThis.FormData;globalThis.FormData=class{get(){return 'Mentor berhalangan';}};t.after(()=>{globalThis.FormData=FormDataOld;});
  const calls=[],client={state:{phase:'active',role:'pic',actions:['pairing:read','pairing:issue','pairing:revoke']},async readPairingContext(){return {contexts:[primary,backup]};},async readBackups(){return {candidates:[{deviceId:'fictional-device',assignment:primary,expiresAt:Date.now()+3600000}],assignments:[]};},async saveBackup(command){calls.push(structuredClone(command));if(calls.length===1)throw Error('Respons hilang');return {};}};
  // The page's dialog (old: window.confirm and window.prompt); answer(question) stands for the user.
  const asked=[],f={answer:q=>q.run('Mentor kembali')},panel=createBackupPanel(client,()=>{},q=>{asked.push(q);f.answer(q);});return Object.assign(f,{client,panel,calls,asked,choose(){panel.choose('visit',primary.serviceSessionId);panel.choose('device','fictional-device');panel.choose('group',backup.groupId,true);}});
}
test('Backup UI requires confirmation and retries an uncertain assignment with the same intent across session verification',async t=>{
  const f=fixture(t);await f.panel.load();f.choose();const yes=f.answer;f.answer=()=>{};f.panel.submit({});assert.equal(f.calls.length,0);assert.match(f.asked[0].copy,/Mentor Satu dapat mengabsen Hosea sampai/);f.answer=yes;f.panel.submit({});await tick();assert.equal(f.panel.phase,'error');assert.match(f.panel.view(),/Coba lagi penugasan yang sama/);
  f.panel.reset({preserveIntent:true});await f.panel.load();f.choose();f.panel.submit({});assert.equal(f.calls.length,1);await f.panel.click({dataset:{backup:'retry'}});assert.equal(f.calls.length,2);assert.deepEqual(f.calls[0],f.calls[1]);assert.equal(f.panel.phase,'ready');
});
test('Backup history names the people, never their stored account IDs',async t=>{
  const f=fixture(t),row={id:'a'.repeat(64),deviceId:'fictional-device',actor:'uid-pembuat',state:'revoked',reason:'Mentor berhalangan',createdAt:1,expiresAt:Date.now()+3600000,closedAt:2,closedBy:'uid-penutup',closeReason:'Mentor kembali',primary,assignments:[backup]};
  f.client.readBackups=async()=>({candidates:[],assignments:[{...row,actorName:'Ani Fiktif',closedByName:'Budi Fiktif'}]});await f.panel.load();
  assert.match(f.panel.view(),/Oleh Ani Fiktif/);assert.match(f.panel.view(),/oleh Budi Fiktif/);assert.doesNotMatch(f.panel.view(),/uid-pembuat|uid-penutup/);
});
test('Closing a backup asks for a reason and does nothing when the list changed meanwhile',async t=>{
  const f=fixture(t),row={id:'a'.repeat(64),deviceId:'fictional-device',actor:'uid-pembuat',state:'active',reason:'Mentor berhalangan',createdAt:1,expiresAt:Date.now()+3600000,closedAt:null,closedBy:null,closeReason:null,primary,assignments:[backup]},closed=[];
  f.client.readBackups=async()=>({candidates:[],assignments:[row]});f.client.closeBackup=async(id,body)=>{closed.push([id,body]);};await f.panel.load();
  f.answer=()=>{};f.panel.click({dataset:{backup:'revoke',backupId:row.id}});assert.equal(f.asked[0].reason,true);await f.panel.load();f.asked[0].run('Terlambat');assert.deepEqual(closed,[]);
  f.panel.click({dataset:{backup:'end',backupId:row.id}});assert.equal(f.asked[1].title,'Akhiri backup?');f.asked[1].run('Mentor kembali');await tick();assert.deepEqual(closed,[[row.id,{status:'ended',reason:'Mentor kembali'}]]);assert.equal(f.panel.phase,'ready');
});
test('Definitively rejected backup commands allow a fresh choice; malformed metadata and late reads fail closed',async t=>{
  const f=fixture(t);f.client.saveBackup=async command=>{f.calls.push(command);throw Object.assign(Error(),{status:403});};await f.panel.load();f.choose();f.panel.submit({});await tick();assert.doesNotMatch(f.panel.view(),/data-backup="retry"/);
  f.client.readBackups=async()=>({candidates:[{}],assignments:[]});await f.panel.load();assert.equal(f.panel.phase,'error');assert.doesNotMatch(f.panel.view(),/id="backup-form"/);
  let release;f.client.readBackups=()=>new Promise(resolve=>{release=resolve;});const waiting=f.panel.load();f.panel.reset();release({candidates:[],assignments:[]});await waiting;assert.equal(f.panel.phase,'idle');
});
test('A backup refused for its content keeps the form and says why next to the button',async t=>{
  const f=fixture(t);f.client.saveBackup=async()=>{throw Object.assign(Error('Data sudah berubah.'),{status:409});};await f.panel.load();f.choose();f.panel.submit({});await tick();
  const view=f.panel.view();assert.equal(f.panel.phase,'ready');assert.match(view,/value="g1" checked/);assert.match(view,/value="Mentor berhalangan"/);assert.match(view,/role="alert">Server menolak penugasan/);assert.doesNotMatch(view,/data-backup="retry"/);
  f.panel.choose('group',backup.groupId,false);assert.doesNotMatch(f.panel.view(),/Server menolak penugasan/);
});
test('Marks lost with the connection are reported at their own group, also while another group is open',async()=>{
  const client={state:{phase:'active',assignment:primary},async readContexts(){return {contexts:[primary,backup]};},async readRoster(s){return {...s,students:[{id:'siswa-1',name:'Siswa Fiktif',schoolClass:null}]};},async readAttendance(s){return {...s,batchId:null,state:'not-started',revision:0,updatedAt:null,finalizedAt:null,records:[{studentId:'siswa-1',status:'unmarked',updatedAt:null}]};},async saveAttendance(){throw TypeError('Respons hilang');}};
  const panel=createSecureMentor({client,render:()=>{},icon:()=>'',steps:()=>'',art:()=>'',openModal:()=>{},closeModal:()=>{}});await panel.refresh();await tick();
  const open=async id=>{panel.action('select-group',id,primary.serviceSessionId);await tick();};
  await open('g1');panel.action('secure-present','siswa-1');await tick();assert.equal(panel.unsent(),true);panel.reset();await panel.refresh();await tick();
  // The page opens the primary group again and names the other one.
  assert.doesNotMatch(panel.view(),/id="attendance-lost"/);assert.match(panel.view(),/data-lost-group="g1"[^>]*>Absensi terakhir Hosea belum pasti tersimpan/);
  await open('g1');assert.match(panel.view(),/id="attendance-lost"/);assert.doesNotMatch(panel.view(),/data-lost-group/);
  // Once that group was open with the warning, the other group does not repeat it.
  await open('g13');assert.doesNotMatch(panel.view(),/attendance-lost|data-lost-group/);
  panel.action('secure-present','siswa-1');await tick();panel.reset(true);await panel.refresh();await tick();assert.doesNotMatch(panel.view(),/attendance-lost|data-lost-group/);
});
test('A resolved Mentor switches only explicit server groups, labels primary/backup separately and returns to primary after revocation',async()=>{
  let contexts=[primary,backup],reads=[];const client={state:{phase:'active',assignment:primary},async readContexts(){return {contexts};},async readRoster(s){reads.push(s.groupId);return {...s,students:[]};},async readAttendance(s){return {...s,batchId:null,state:'not-started',revision:0,updatedAt:null,finalizedAt:null,records:[]};}};
  const panel=createSecureMentor({client,render:()=>{},icon:()=>'',steps:()=>'',art:()=>'',openModal:()=>{},closeModal:()=>{}});await panel.refresh();await tick();assert.deepEqual(reads,['g13']);assert.match(panel.view(),/Kelompok utama[\s\S]*Hagai[\s\S]*Kelompok backup[\s\S]*Hosea/);
  panel.action('select-group','g1','wrong-session');panel.action('select-group','unauthorized',primary.serviceSessionId);assert.equal(reads.length,1);panel.action('select-group','g1',primary.serviceSessionId);await tick();assert.deepEqual(reads,['g13','g1']);contexts=[primary];await panel.refresh();await tick();assert.deepEqual(reads,['g13','g1','g13']);assert.doesNotMatch(panel.view(),/data-action="select-group"/);
});

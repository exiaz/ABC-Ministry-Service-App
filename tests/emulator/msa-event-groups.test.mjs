import test from 'node:test';
import assert from 'node:assert/strict';
import {eventFixture,coreOrgA} from './msa-stage9a-fixture.mjs';
const own={schoolId:'test-sch-own',groupId:'test-grp-own',serviceSessionId:'test-ses-1'},covered={schoolId:'test-sch-own',groupId:'test-grp-ok',serviceSessionId:'test-ses-1'},foreign={schoolId:'test-sch-x',groupId:'test-grp-foreign',serviceSessionId:'test-ses-x'};
async function seed(f){
  const col=n=>f.root.collection(n);
  await col('msaCoreLegacySources').doc(coreOrgA).set({organizationId:coreOrgA,namespace:f.root.id,status:'active',scopes:[own,covered]});
  for(const [id,name] of [[own.groupId,'Kelompok Bravo Fiktif'],[covered.groupId,'Kelompok Alfa Fiktif'],[foreign.groupId,'Kelompok Asing Fiktif']])await col('groups').doc(id).set({id,name,schoolId:id===foreign.groupId?foreign.schoolId:own.schoolId});
  // Only test-grp-ok has a fixed Mentor on the event date.
  await col('defaultMentorAssignments').doc('a1').set({id:'a1',groupId:covered.groupId,mentorId:'test-mentor',effectiveFrom:'2026-01-01'});
}
const save=(f,id,patch)=>f.request(f.eventBase(coreOrgA)+'/'+id,f.draft(patch),f.token);
test('P4 flag on: groups option, validated save, teamStatus counts a group without a fixed Mentor',async t=>{
  const prior=process.env.ABC_MSA_EVENT_GROUPS;process.env.ABC_MSA_EVENT_GROUPS='1';t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_EVENT_GROUPS;else process.env.ABC_MSA_EVENT_GROUPS=prior;});
  const f=await eventFixture(t);await seed(f);
  const options=await (await f.request('/api/stage9a/organizations/'+coreOrgA+'/options')).json();assert.deepEqual(options.groups,[{id:covered.groupId,name:'Kelompok Alfa Fiktif'},{id:own.groupId,name:'Kelompok Bravo Fiktif'}]);
  assert.equal((await save(f,'linked',{groupIds:[covered.groupId,own.groupId]})).status,200);
  assert.deepEqual((await f.root.collection('msaServiceEvents').doc('linked').get()).data().groupIds,[covered.groupId,own.groupId]);
  for(const [id,groupIds] of [['foreign',[foreign.groupId]],['unknown',['test-grp-nope']]])assert.equal((await save(f,id,{groupIds})).status,400);
  assert.equal((await save(f,'plain',{startDate:'2026-11-04'})).status,200);
  const events=(await (await f.request(f.eventBase(coreOrgA))).json()).events,by=id=>events.find(e=>e.id===id);
  assert.deepEqual(by('linked').teamStatus,{groups:2,withoutMentor:1});assert.deepEqual(by('linked').groupIds,[covered.groupId,own.groupId]);assert.equal(by('plain').teamStatus,undefined);
  const edit=await save(f,'linked',{expectedRevision:1,groupIds:[covered.groupId]});assert.equal(edit.status,200);
  assert.deepEqual((await (await f.request(f.eventBase(coreOrgA))).json()).events.find(e=>e.id==='linked').teamStatus,{groups:1,withoutMentor:0});
});
test('P4 flag off: groupIds rejected, no teamStatus or groups',async t=>{
  const prior=process.env.ABC_MSA_EVENT_GROUPS;delete process.env.ABC_MSA_EVENT_GROUPS;t.after(()=>{if(prior!==undefined)process.env.ABC_MSA_EVENT_GROUPS=prior;});
  const f=await eventFixture(t);await seed(f);
  assert.equal((await save(f,'x',{groupIds:[covered.groupId]})).status,400);
  assert.equal((await save(f,'ok')).status,200);
  assert.equal((await (await f.request('/api/stage9a/organizations/'+coreOrgA+'/options')).json()).groups,undefined);
  const e=(await (await f.request(f.eventBase(coreOrgA))).json()).events[0];assert.equal(e.teamStatus,undefined);assert.ok(!('groupIds' in e));
});

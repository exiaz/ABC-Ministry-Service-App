import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {eventInput} from '../backend/msa-events.mjs';
const value=()=>({requestId:randomUUID(),expectedRevision:0,reason:'Pembuatan draf fiktif',confirmed:true,name:'Pelayanan',startDate:'2028-02-29',startTime:'09:30',venue:'Aula fiktif',picMembershipId:'a'.repeat(64),programId:null});
const withFlag=(on,fn)=>{const prior=process.env.ABC_MSA_EVENT_GROUPS;if(on)process.env.ABC_MSA_EVENT_GROUPS='1';else delete process.env.ABC_MSA_EVENT_GROUPS;try{fn();}finally{if(prior===undefined)delete process.env.ABC_MSA_EVENT_GROUPS;else process.env.ABC_MSA_EVENT_GROUPS=prior;}};
test('groupIds: flag on accepts, dedupes, clears and caps; absent stays absent',()=>withFlag(true,()=>{
  assert.deepEqual(eventInput({...value(),groupIds:['g1','g2','g1']}).groupIds,['g1','g2']);
  assert.deepEqual(eventInput({...value(),groupIds:[]}).groupIds,[]);
  assert.ok(!('groupIds' in eventInput(value())));
  assert.equal(eventInput({...value(),groupIds:Array.from({length:20},(_,i)=>'g'+i)}).groupIds.length,20);
  for(const groupIds of [Array.from({length:21},(_,i)=>'g'+i),'g1',[1],['bad id'],[null]])assert.throws(()=>eventInput({...value(),groupIds}),e=>e.status===400);
}));
test('groupIds: flag off rejects any groupIds with 400',()=>withFlag(false,()=>{
  for(const groupIds of [['g1'],[]])assert.throws(()=>eventInput({...value(),groupIds}),e=>e.status===400);
  assert.ok(!('groupIds' in eventInput(value())));
}));

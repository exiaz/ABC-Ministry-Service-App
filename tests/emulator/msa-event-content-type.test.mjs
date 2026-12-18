import test from 'node:test';
import assert from 'node:assert/strict';
import {eventFixture,coreOrgA} from './msa-stage9a-fixture.mjs';

// Fictional data only. Paket 4: a service records its content type (Kristen or umum) behind ABC_MSA_EVENT_CONTENT_TYPE.
const save=(f,id,patch)=>f.request(f.eventBase(coreOrgA)+'/'+id,f.draft(patch),f.token);
const json=async response=>{const body=await response.json();assert.equal(response.status,200,JSON.stringify(body));return body;};
const flag=(t,on)=>{const prior=process.env.ABC_MSA_EVENT_CONTENT_TYPE;if(on)process.env.ABC_MSA_EVENT_CONTENT_TYPE='1';else delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;else process.env.ABC_MSA_EVENT_CONTENT_TYPE=prior;});};

test('Paket 4 flag on: options, validated save, list filter and editor view',async t=>{
  flag(t,true);
  const f=await eventFixture(t);
  assert.deepEqual((await json(await f.request('/api/stage9a/organizations/'+coreOrgA+'/options'))).contentTypes,['kristen','umum']);
  assert.equal((await save(f,'test-kristen',{contentType:'kristen'})).status,200);
  assert.equal((await save(f,'test-umum',{contentType:'umum',startDate:'2026-11-04'})).status,200);
  assert.equal((await save(f,'test-none',{startDate:'2026-11-05'})).status,200);
  for(const contentType of ['Kristen','lainnya',1])assert.equal((await save(f,'test-bad',{contentType})).status,400);
  const list=async query=>(await json(await f.request(f.eventBase(coreOrgA)+query))).events.map(e=>e.id);
  assert.deepEqual(await list('?contentType=kristen'),['test-kristen']);
  assert.deepEqual(await list('?contentType='),['test-none']);
  assert.equal((await f.request(f.eventBase(coreOrgA)+'?contentType=x')).status,400);
  const events=(await json(await f.request(f.eventBase(coreOrgA)))).events,by=id=>events.find(e=>e.id===id);
  assert.deepEqual([by('test-kristen').contentType,by('test-umum').contentType,by('test-none').contentType],['kristen','umum',null]);
  // An empty value clears it again.
  assert.equal((await save(f,'test-umum',{contentType:'',startDate:'2026-11-04',expectedRevision:1})).status,200);
  assert.equal((await f.root.collection('msaServiceEvents').doc('test-umum').get()).data().contentType,null);
});

test('Paket 4 flag off: contentType refused, no option and no field in views',async t=>{
  flag(t,false);
  const f=await eventFixture(t);
  assert.equal((await save(f,'test-x',{contentType:'kristen'})).status,400);
  assert.equal((await save(f,'test-ok')).status,200);
  assert.equal((await json(await f.request('/api/stage9a/organizations/'+coreOrgA+'/options'))).contentTypes,undefined);
  assert.equal((await f.request(f.eventBase(coreOrgA)+'?contentType=kristen')).status,400);
  assert.ok(!('contentType' in (await json(await f.request(f.eventBase(coreOrgA)))).events[0]));
});

test('Paket 4 series: content type is copied to every occurrence when on, refused when off',async t=>{
  const {schedulingFixture}=await import('./msa-stage9b2-fixture.mjs');
  flag(t,true);
  const f=await schedulingFixture(t);
  const created=await json(await f.create('test-series-kristen',await f.prepare({contentType:'kristen'})));
  assert.ok(created.events.length>1);
  for(const e of created.events)assert.equal((await f.root.collection('msaServiceEvents').doc(e.id).get()).data().contentType,'kristen');
  assert.equal((await f.preview(f.schedule({contentType:'lainnya'}))).status,400);
  delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;
  assert.equal((await f.preview(f.schedule({contentType:'umum'}))).status,400);
  assert.equal((await f.preview(f.schedule())).status,200);
});

test('Paket 4 calendar: content type filter in memory, catalog flag, refused when off',async t=>{
  const {calendarFixture}=await import('./msa-stage9b1-fixture.mjs');
  flag(t,true);
  const f=await calendarFixture(t);
  assert.deepEqual((await json(await f.request('/api/stage9b1/catalog'))).contentTypes,['kristen','umum']);
  for(const [id,patch] of [['test-cal-k',{contentType:'kristen'}],['test-cal-u',{contentType:'umum',startDate:'2026-11-04'}],['test-cal-n',{startDate:'2026-11-05'}]])assert.equal((await f.save(id,patch)).status,200);
  const ids=async patch=>(await json(await f.agenda({status:'all',...patch}))).events.map(e=>e.id);
  assert.deepEqual(await ids({}),['test-cal-k','test-cal-u','test-cal-n']);
  assert.deepEqual(await ids({contentType:'umum'}),['test-cal-u']);
  assert.deepEqual(await ids({contentType:''}),['test-cal-n']);
  assert.equal((await f.agenda({contentType:'x'})).status,400);
  delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;
  assert.equal((await f.agenda({contentType:'kristen'})).status,400);
  assert.equal((await json(await f.request('/api/stage9b1/catalog'))).contentTypes,undefined);
});

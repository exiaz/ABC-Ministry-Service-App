import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

const requestBody=fields=>({requestId:randomUUID(),...fields});
const confirmed=(expectedRevision,reason)=>requestBody({expectedRevision,reason,confirmed:true});
const agenda=rundown=>rundown.itemOrder.map(id=>rundown.items[id].agenda);
const eventId='ev-2f-main';
const contact={name:'Kontak Privat Fiktif 2F',whatsapp:'+628123450029',email:'privat-2f@example.test'};
const rows=[
  ['Persiapan Tim',15],['Welcoming',15],['Ice Breaker',10],['PAW',10],
  ['Firman Tuhan',20],['Activity',15],['Mentoring',15],['Ayat Hafalan',10],
  ['Birthday Party',5],['Penutup',5]
].map(([name,minutes])=>({agenda:name,minutes,pics:[{label:'Tim Fiktif 2F'}]}));

test('2F HTTP: timing, revisions, authorization, published Field, restore, copies, templates and isolation',async t=>{
  const f=await authzFixture(t);
  const accounts={};
  for(const role of ['org-manager','supervisor','staff']){
    const user=await f.account();
    await f.root.collection('msaAccounts').doc(user.uid).update({category:'staff'});
    await f.putGrant('rdn-'+role,user.uid,role,f.orgScope(coreOrgA));
    assert.equal((await f.grant(user,coreOrgA,role==='org-manager'?'manager':'viewer')).status,200);
    accounts[role]={uid:user.uid,token:(await f.signIn(user)).token};
  }
  const {['org-manager']:manager,supervisor,staff}=accounts;
  const path=(id=eventId,org=coreOrgA)=>f.eventBase(org)+'/'+id+'/rundown';
  const orgBase=f.eventBase(coreOrgA).replace(/\/events$/,'');
  const templates=orgBase+'/rundown-templates';
  async function json(url,body,token=manager.token,status=200){
    const response=await f.request(url,body,token);
    const raw=await response.text();
    for(const value of Object.values(contact))assert.ok(!raw.includes(value),'contact value in '+url);
    assert.doesNotMatch(raw,/"(?:partnerContacts?|partnerContactId|students?|studentId|studentName|guardian|dateOfBirth|birthDate|homeAddress)"\s*:/i,url);
    assert.equal(response.status,status,url+' '+raw);
    return JSON.parse(raw);
  }
  async function seed(url,body,token){
    const response=await f.request(url,body,token);
    assert.equal(response.status,200,url+' '+await response.text());
  }
  const seedFields={expectedRevision:0,reason:'Fixture fiktif 2F',confirmed:true,status:'active'};
  await seed(orgBase+'/partners/mitra-2f',requestBody({...seedFields,name:'Mitra Fiktif 2F',kind:'church',area:'Kota Fiktif'}),manager.token);
  await seed(orgBase+'/partners/mitra-2f/contacts/kontak-2f',requestBody({...seedFields,...contact,role:'Penghubung',primary:true}),manager.token);
  for(const [id,org] of [[eventId,coreOrgA],['ev-2f-keep',coreOrgA],['ev-2f-clear',coreOrgA],['ev-2f-template',coreOrgA],['ev-2f-foreign',coreOrgB]]){
    const partner=id===eventId?{partnerId:'mitra-2f',partnerContactId:'kontak-2f'}:{};
    await seed(f.eventBase(org)+'/'+id,f.draft({name:'Pelayanan Fiktif '+id,startTime:'11:00',...partner},org),f.token);
  }
  // Snapshot every other collection so unexpected writes are visible even if a collection starts empty.
  async function otherCounts(){
    const collections=(await f.root.listCollections()).filter(col=>!/^msaRundown(?:s|Versions|Audit|Receipts|Templates)$/.test(col.id));
    const counts=await Promise.all(collections.map(async col=>[col.id,(await col.get()).size]));
    return Object.fromEntries(counts.filter(([,count])=>count>0));
  }
  const baseline=await otherCounts();
  const create=(id,source,extra={})=>json(path(id)+'/create',requestBody({source,...extra}));
  const save=(expectedRevision,fields,token)=>json(path(),requestBody({expectedRevision,...fields}),token);
  const get=()=>json(path());
  const field=(status=200)=>json(path()+'/field',undefined,staff.token,status);
  const publish=(rev,token,status=200)=>json(path()+'/publish',confirmed(rev,'Terbit untuk tim fiktif'),token,status);
  await create(eventId,{type:'blank'});
  await field(404);
  // Save is a full replace: every later save sends these lists again so the copy test sees people to keep or clear.
  const lists={
    groups:[{name:'Kelompok Fiktif',mentor:'Mentor Fiktif'}],
    supplies:[{item:'Kertas',preparedBy:'Petugas Fiktif',broughtBy:'Kurir Fiktif',ready:true}],
    evaluation:[{aspect:'Waktu',note:'Evaluasi Fiktif'}]
  };
  const initial=await save(1,{header:{departureTime:'10:30'},prepUntilIndex:1,items:rows,...lists});
  const times=initial.rundown.times;
  assert.equal(times.totals.serviceMinutes,90);
  assert.equal(times.totals.end,'12:30');
  assert.deepEqual([times.items[2].start,times.items[2].end],['11:00','11:10']);

  const items=rows.map((item,index)=>({...item,id:initial.rundown.itemOrder[index]}));
  Object.assign(items[2],{approval:'approved',support:'Pendukung Fiktif',detail:'Rincian Fiktif',needs:'Kertas',brief:'Brief Fiktif',cue:'Tepuk'});
  items[3].approval='skipped';
  items[4].pics=[];
  [items[8],items[9]]=[items[9],items[8]];
  const updated=await save(initial.revision,{items,header:{departureTime:'10:45'},prepUntilIndex:1,...lists},staff.token);
  assert.equal(updated.rundown.times.totals.serviceMinutes,80);
  assert.equal(updated.rundown.times.totals.end,'12:20');
  assert.ok(updated.rundown.times.warnings.includes('Persiapan selesai 11.15, melewati jam mulai pelayanan 11.00'));
  assert.equal(updated.rundown.items[items[2].id].approvedBy,staff.uid);
  assert.deepEqual(updated.rundown.itemOrder,items.map(item=>item.id));
  const reloaded=await get();
  assert.deepEqual(reloaded.rundown.itemOrder,updated.rundown.itemOrder);
  await json(path(),requestBody({expectedRevision:initial.revision,items:[{agenda:'Draf Basi',minutes:1}]}),manager.token,409);
  assert.deepEqual(await get(),reloaded);

  // The fixture owner is the event PIC through the default event draft.
  await publish(updated.revision,f.token,403);
  await publish(updated.revision,staff.token,403);
  assert.equal((await publish(updated.revision,supervisor.token)).version,1);
  const firstField=await field();
  assert.equal(firstField.version,1);
  assert.deepEqual(firstField.items.map(item=>item.agenda),items.filter(item=>item.approval!=='skipped').map(item=>item.agenda));
  const published=await get();
  const edited=await save(published.revision,{header:{departureTime:'10:45'},prepUntilIndex:1,...lists,items:items.map((item,index)=>index===2?{...item,agenda:'Ice Breaker Draf'}:item)});
  assert.deepEqual(await field(),firstField);
  assert.equal((await publish(edited.revision,manager.token)).version,2);
  const secondField=await field();
  assert.equal(secondField.version,2);
  assert.ok(secondField.items.some(item=>item.agenda==='Ice Breaker Draf'));

  const beforeRestore=await get();
  const versions=await json(path()+'/versions');
  assert.deepEqual(versions.versions.map(version=>version.version).sort(),[1,2]);
  const version1=await json(path()+'/versions/1');
  const audit=f.root.collection('msaRundownAudit').where('eventId','==',eventId);
  const existingAudit=(await audit.get()).docs.map(doc=>doc.id);
  assert.ok(existingAudit.length>0);
  const restored=await json(path()+'/restore',{...confirmed(beforeRestore.revision,'Pulihkan susunan versi pertama'),version:1},staff.token);
  assert.equal(restored.revision,beforeRestore.revision+1);
  assert.equal(restored.publishedVersion,2);
  assert.equal(restored.rundown.items[items[2].id].agenda,'Ice Breaker');
  assert.deepEqual(await json(path()+'/versions'),versions);
  assert.deepEqual(await json(path()+'/versions/1'),version1);
  const restoredAudit=(await audit.get()).docs;
  assert.equal(restoredAudit.length,existingAudit.length+1);
  for(const id of existingAudit)assert.ok(restoredAudit.some(doc=>doc.id===id));
  assert.ok(restoredAudit.some(doc=>doc.data().operation==='restore'));
  assert.deepEqual(await field(),secondField);

  const source={type:'event',eventId};
  const kept=(await create('ev-2f-keep',source)).rundown;
  const cleared=(await create('ev-2f-clear',source,{keepPeople:false})).rundown;
  for(const copy of [kept,cleared]){
    assert.ok(agenda(copy).includes('Ice Breaker Draf'));
    assert.deepEqual(copy.evaluation,[]);
    assert.ok(copy.itemOrder.every(id=>{
      const item=copy.items[id];
      return item.approval==='pending'&&!('approvedBy' in item)&&!('approvedAt' in item);
    }));
  }
  assert.ok(kept.itemOrder.some(id=>kept.items[id].pics.length));
  assert.equal(kept.groups[0].mentor,'Mentor Fiktif');
  assert.ok(cleared.itemOrder.every(id=>cleared.items[id].pics.length===0&&!('support' in cleared.items[id])));
  assert.equal('mentor' in cleared.groups[0],false);
  assert.equal('preparedBy' in cleared.supplies[0],false);
  assert.equal('broughtBy' in cleared.supplies[0],false);
  await json(path('ev-2f-template')+'/create',requestBody({source:{type:'event',eventId:'ev-2f-foreign'}}),manager.token,404);

  const {template}=await json(templates,requestBody({name:'Template Fiktif 2F',fromEventId:eventId}),supervisor.token);
  assert.equal(template.prepUntilIndex,1);
  const allowed=['agenda','minutes','detail','needs','brief','cue'];
  assert.ok(template.items.every(item=>Object.keys(item).every(key=>allowed.includes(key))));
  assert.deepEqual(template.items.find(item=>item.agenda==='Ice Breaker'),{
    agenda:'Ice Breaker',minutes:10,detail:'Rincian Fiktif',needs:'Kertas',brief:'Brief Fiktif',cue:'Tepuk'
  });
  for(const key of ['header','groups','supplies','evaluation','approval'])assert.equal(key in template,false,key);
  const templated='ev-2f-template';
  const fromTemplate=await create(templated,{type:'template',id:template.id});
  assert.deepEqual(agenda(fromTemplate.rundown),template.items.map(item=>item.agenda));
  const listTemplates=async()=>(await json(templates+'?eventId='+templated)).templates;
  const listBefore=await listTemplates();
  assert.ok(listBefore.some(item=>item.id===template.id));
  await json(path(templated),requestBody({expectedRevision:fromTemplate.revision,items:[{agenda:'Perubahan Draf Fiktif',minutes:5}]}));
  assert.deepEqual(await listTemplates(),listBefore);
  const rundownBefore=await json(path(templated));
  const updatedTemplate=await json(templates+'/'+template.id,requestBody({
    expectedRevision:template.revision,name:'Template Diubah Fiktif',items:[{agenda:'Perubahan Template',minutes:1}]
  }),supervisor.token);
  assert.equal(updatedTemplate.template.version,template.version+1);
  assert.deepEqual(await json(path(templated)),rundownBefore);
  assert.deepEqual(await otherCounts(),baseline);

  // authzFixture registers t.after to restore both flags to their original values.
  process.env.ABC_MSA_AUTHZ_M3='0';
  await json(path(),undefined,manager.token,503);
  process.env.ABC_MSA_AUTHZ_M3='1';
  delete process.env.ABC_MSA_AUTHZ;
  await json(path(),undefined,manager.token,503);
});

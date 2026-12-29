import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {hash} from '../../backend/msa-accounts.mjs';

const stockFlag='ABC_MSA_INVENTORY_STOCK';
const base=(org,resource)=>'/api/stage9a/organizations/'+org+'/inventory-'+resource;
const meta=(expectedRevision=0)=>({requestId:randomUUID(),expectedRevision,reason:'Pergerakan fiktif untuk uji',confirmed:true});
const itemFields={
  name:'Susu Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',
  tracking:'quantity',acquisitionSource:'purchased',status:'active'
};
const buildingFields={name:'Gedung Fiktif',type:'building',parentId:null,status:'active'};
const pairKey=(itemId,locationId)=>hash(JSON.stringify([itemId,locationId]));

async function fixture(t){
  const flags=[stockFlag,'ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_LOCATIONS'];
  for(const flag of flags){
    const prior=process.env[flag];
    process.env[flag]='1';
    t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});
  }
  const f=await authzFixture(t),manager=await f.account(),reader=await f.account();
  const read='inventory:stock:read';
  const role=await f.role('stock-reader','Pembaca Stok Fiktif',[read]);
  await f.putGrant('stock-manager-a',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('stock-manager-b',manager.uid,'org-manager',f.orgScope(coreOrgB));
  await f.putGrant('stock-reader',reader.uid,role,f.orgScope(coreOrgA));
  const writer=(await f.signIn(manager)).token,readerToken=(await f.signIn(reader)).token;
  const raw=({resource='stock',org=coreOrgA,path='',value,token=writer}={})=>f.request(base(org,resource)+path,value,token);
  async function request({status=200,...options}={}){
    const response=await raw(options),result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  const item=(fields={},org=coreOrgA)=>request({resource:'items',org,value:{...meta(),...itemFields,...fields}});
  const location=(fields={},org=coreOrgA)=>request({resource:'locations',org,value:{...meta(),...buildingFields,...fields}});
  return {...f,request,raw,item,location,manager,reader,readerToken,writer,read};
}

const query=(pair,options={})=>'?'+new URLSearchParams({...pair,...options});
const inbound=(pair,quantity,revision=0)=>({...meta(revision),...pair,direction:'in',quantity,acquisitionSource:'donated'});
const outbound=(pair,quantity,revision)=>({...meta(revision),...pair,direction:'out',quantity});
const orgDoc=(f,org=coreOrgA)=>f.root.collection('msaCoreOrganizations').doc(org);

test('inventory stock HTTP: receipts, safe balance, history snapshots and archive guards across locations',async t=>{
  const f=await fixture(t);
  const item=await f.item();
  const building=await f.location();
  const floor=await f.location({name:'Lantai Fiktif',type:'floor',parentId:building.id});
  const secondary=await f.location({name:'Gedung Cadangan Fiktif'});
  const pair={itemId:item.id,locationId:floor.id},secondPair={...pair,locationId:secondary.id};
  const path=query(pair);
  assert.deepEqual(await f.request({path}),{balance:0,revision:0,donorCategories:false,fundingSources:false,movements:[],nextCursor:null}); // P5: old → new adds donorCategories (flag off); Paket 3 adds fundingSources.
  await f.request({value:outbound(pair,1,0),status:409});
  const receipt=inbound(pair,5),first=await f.request({value:receipt});
  assert.deepEqual(first,{updated:true,id:'0000000000000001',revision:1,balance:5});
  assert.deepEqual(await f.request({value:receipt}),first);
  await f.request({value:{...receipt,quantity:6},status:409});
  await f.request({value:{...receipt,...secondPair},status:409});
  await f.request({value:inbound(secondPair,2)});

  const itemPath='/'+item.id,locationPath='/'+floor.id;
  const editItem=(fields,revision,status=200)=>f.request({
    resource:'items',path:itemPath,value:{...meta(revision),...itemFields,...fields},status
  });
  const editFloor=(fields,revision,status=200)=>f.request({
    resource:'locations',path:locationPath,
    value:{...meta(revision),...buildingFields,name:'Lantai Fiktif',type:'floor',parentId:building.id,...fields},status
  });
  await editItem({status:'archived'},1,409);
  await editFloor({status:'archived'},1,409);
  process.env[stockFlag]='0';
  await f.request({path,status:503});
  await editItem({status:'archived'},1,409);
  await editFloor({status:'archived'},1,409);
  process.env[stockFlag]='1';

  await editItem({name:'Susu Nama Baru'},1);
  await editFloor({name:'Lantai Nama Baru'},1);
  const invalid=[
    {...inbound(pair,0,1)},{...inbound(pair,1.5,1)},{...inbound(pair,'2',1)},
    {...inbound(pair,Number.MAX_SAFE_INTEGER+1,1)},{...inbound(pair,1,1),acquisitionSource:undefined},
    {...inbound(pair,1,1),acquisitionSource:'unknown'},{...outbound(pair,1,1),acquisitionSource:'purchased'},
    {...outbound(pair,1,1),acquisitionSource:null},{...inbound(pair,1,1),location:'extra'}
  ];
  for(const value of invalid)await f.request({value,status:400});
  await f.request({value:inbound(pair,Number.MAX_SAFE_INTEGER,1),status:409});
  await f.request({value:outbound(pair,6,1),status:409});
  await f.request({value:outbound(pair,1,0),status:409});
  await f.request({value:outbound(pair,5,1)});
  const marker=orgDoc(f).collection('inventoryStockPresence');
  assert.equal((await marker.doc(pairKey(pair.itemId,pair.locationId)).get()).exists,false);
  assert.deepEqual((await marker.doc(pairKey(secondPair.itemId,secondPair.locationId)).get()).data(),secondPair);
  await editFloor({name:'Lantai Nama Baru',status:'archived'},2);
  await editItem({name:'Susu Nama Baru',status:'archived'},2,409);
  await f.request({value:outbound(secondPair,2,1)});
  await editItem({name:'Susu Nama Baru',status:'archived'},2);
  await f.request({value:inbound(pair,1,2),status:409});
  assert.deepEqual(await f.request({value:receipt}),first);
  const history=await f.request({path});
  assert.equal(history.balance,0);
  assert.equal(history.revision,2);
  const [issue,received]=history.movements;
  assert.deepEqual(history.movements.map(row=>[row.direction,row.quantity,row.balance,row.acquisitionSource]),[
    ['out',5,0,null],['in',5,5,'donated']
  ]);
  assert.deepEqual(received.itemSnapshot,{name:'Susu Fiktif',unit:'dus'});
  assert.deepEqual(received.locationPath,[
    {id:building.id,name:'Gedung Fiktif',type:'building'},{id:floor.id,name:'Lantai Fiktif',type:'floor'}
  ]);
  assert.equal(issue.itemSnapshot.name,'Susu Nama Baru');
  assert.equal(issue.locationPath.at(-1).name,'Lantai Nama Baru');
  assert.equal(issue.actorUid,undefined);
  const journal=orgDoc(f).collection('inventoryStockPairs').doc(pairKey(pair.itemId,pair.locationId)).collection('movements');
  assert.equal((await journal.get()).size,2);
  assert.equal((await journal.doc(first.id).get()).data().actorUid,f.manager.uid);
  for(const method of ['PATCH','DELETE']){
    assert.equal((await fetch(f.base+base(coreOrgA,'stock'),{
      method,headers:{Origin:f.base,Authorization:'Bearer '+f.writer}
    })).status,405);
  }
});

test('inventory stock HTTP: permissions, pair-scoped pagination and concurrent issues',async t=>{
  const f=await fixture(t);
  const item=await f.item(),location=await f.location(),backup=await f.location();
  const pair={itemId:item.id,locationId:location.id},race={...pair,locationId:backup.id};
  const individual=await f.item({type:'durable',tracking:'individual'});
  await f.request({value:inbound({...pair,itemId:individual.id},1),status:409});
  await f.request({value:inbound(pair,1),org:coreOrgB,status:404});
  await f.request({path:query(pair),org:coreOrgB,token:f.readerToken,status:403});
  await f.request({value:inbound(pair,1),token:f.readerToken,status:403});
  await f.request({status:400});
  await f.request({path:query(pair,{limit:101}),status:400});
  const portal=await f.portalLogin(f.manager);
  assert.equal(portal.response.status,200);
  const via=organization=>f.portalGet(portal,base(coreOrgA,'stock')+query(pair),{dispatch:true,organization});
  assert.equal((await via(coreOrgA)).status,200);
  assert.equal((await via(coreOrgB)).status,403);

  const organization=orgDoc(f),key=pairKey(pair.itemId,pair.locationId);
  const journal=organization.collection('inventoryStockPairs').doc(key).collection('movements');
  const batch=f.root.firestore.batch(),at=Date.now();
  for(let revision=1;revision<=205;revision++){
    const id=String(revision).padStart(16,'0');
    batch.set(journal.doc(id),{
      ...pair,id,organizationId:coreOrgA,direction:'in',quantity:1,acquisitionSource:'donated',
      balance:revision,revision,itemSnapshot:{name:itemFields.name,unit:itemFields.unit},
      locationPath:[{id:location.id,name:buildingFields.name,type:'building'}],actorUid:f.manager.uid,reason:'Data fiktif',at
    });
  }
  batch.set(organization.collection('inventoryStockPresence').doc(key),pair);
  await batch.commit();
  const page1=await f.request({path:query(pair,{limit:100}),token:f.readerToken});
  const page2=await f.request({path:query(pair,{limit:100,cursor:page1.nextCursor})});
  const page3=await f.request({path:query(pair,{limit:100,cursor:page2.nextCursor})});
  assert.deepEqual([page1,page2,page3].flatMap(page=>page.movements.map(row=>row.revision)),Array.from({length:205},(_,i)=>205-i));
  assert.ok([page1,page2,page3].every(page=>page.revision===205&&page.balance===205));
  assert.equal(page3.nextCursor,null);
  await f.request({path:query(race,{cursor:page1.nextCursor}),status:400});
  await f.request({org:coreOrgB,path:query(pair,{cursor:page1.nextCursor}),status:400});

  const initial=inbound(race,5);
  const [record,replay]=await Promise.all([f.request({value:initial}),f.request({value:initial})]);
  assert.deepEqual(record,replay);
  const attempts=[outbound(race,4,1),outbound(race,4,1)];
  const responses=await Promise.all(attempts.map(value=>f.raw({value})));
  // Bodies in the message: a rare failure here was seen once and could not be reproduced in 41 reruns.
  const outcomes=await Promise.all(responses.map(async response=>({status:response.status,body:await response.json()})));
  assert.deepEqual(outcomes.map(o=>o.status).sort(),[200,409],JSON.stringify(outcomes));
  const final=await f.request({path:query(race)});
  assert.equal(final.balance,1);
  assert.equal(final.revision,2);
  assert.equal(final.movements.length,2);
  await f.request({value:outbound(race,2,2),status:409});

  await f.restriction('stock-reader-denied',f.reader.uid,f.read,f.orgScope(coreOrgA));
  await f.request({path:query(pair),token:f.readerToken,status:403});
  await f.restriction('stock-manager-read-denied',f.manager.uid,f.read,f.orgScope(coreOrgA));
  await f.request({value:outbound(race,1,2),status:403});
  await f.request({value:initial,status:403});
  await f.setStatus('msaRestrictions','stock-manager-read-denied','revoked');
  assert.deepEqual(await f.request({value:initial}),record);
  await f.setStatus('msaRoleGrants','stock-manager-a','revoked');
  await f.request({value:initial,status:403});
  await f.request({path:query(race),status:403});
  process.env.ABC_MSA_AUTHZ_M3='0';
  await f.request({org:coreOrgB,path:query(pair),status:503});
});

test('the first receipt and archival cannot both succeed for the same item or location',async t=>{
  const f=await fixture(t);
  for(const resource of ['items','locations']){
    const item=await f.item(),location=await f.location();
    const pair={itemId:item.id,locationId:location.id};
    const target=resource==='items'?item:location;
    const fields=resource==='items'?itemFields:buildingFields;
    const [receipt,archive]=await Promise.all([
      f.raw({value:inbound(pair,3)}),
      f.raw({resource,path:'/'+target.id,value:{...meta(1),...fields,status:'archived'}})
    ]);
    assert.deepEqual([receipt.status,archive.status].sort(),[200,409],resource);
    const history=await f.request({path:query(pair)});
    const master=await f.request({resource});
    const row=master[resource].find(entry=>entry.id===target.id);
    assert.equal(row.status,receipt.status===200?'active':'archived');
    assert.equal(history.balance,receipt.status===200?3:0);
  }
});

test('inventory stock HTTP: location view lists positive balances only, read-only and permission-checked',async t=>{
  const f=await fixture(t);
  const a=await f.item({name:'Proyektor Fiktif',type:'durable'}),b=await f.item({name:'Kabel Fiktif'}),c=await f.item({name:'Spidol Fiktif'});
  const room=await f.location(),other=await f.location({name:'Gedung Lain Fiktif'});
  const at={locationId:room.id},path='?'+new URLSearchParams(at);
  assert.deepEqual(await f.request({path}),{locationId:room.id,items:[],fundingSources:false}); // Paket 3: old → new adds fundingSources (flag off).
  await f.request({value:inbound({itemId:a.id,...at},2)});
  await f.request({value:inbound({itemId:b.id,...at},10)});
  await f.request({value:inbound({itemId:c.id,...at},3)});
  await f.request({value:outbound({itemId:c.id,...at},3,1)});
  await f.request({value:inbound({itemId:a.id,locationId:other.id},7)});
  // A non-pair presence marker (as a count or loan writes) at the same location is ignored.
  await orgDoc(f).collection('inventoryStockPresence').doc('count-fictional').set({locationId:room.id,countId:'fictional'});
  const view=await f.request({path,token:f.readerToken});
  assert.deepEqual(view,{locationId:room.id,items:[{itemId:a.id,balance:2},{itemId:b.id,balance:10}].sort((x,y)=>x.itemId.localeCompare(y.itemId)),fundingSources:false});
  await f.request({path,org:coreOrgB,token:f.readerToken,status:403});
  await f.request({path:'?'+new URLSearchParams({locationId:'missing-location'}),status:409});
  await f.request({path:'?'+new URLSearchParams({locationId:'bad id!'}),status:400});
  await f.request({path:'?'+new URLSearchParams({locationId:room.id,limit:'5'}),status:400});
  // The 300 limit counts pair documents only: 300 pairs plus markers still load; 301 pairs are refused.
  const crowded=await f.location({name:'Gudang Penuh Fiktif'}),presence=orgDoc(f).collection('inventoryStockPresence'),write=f.root.firestore.batch();
  for(let n=0;n<300;n++){const itemId='test-item-'+String(n).padStart(3,'0');write.set(presence.doc(pairKey(itemId,crowded.id)),{itemId,locationId:crowded.id});}
  for(let n=0;n<3;n++)write.set(presence.doc('count-fictional-'+n),{locationId:crowded.id,countId:'fictional-'+n});
  await write.commit();
  const crowdedPath='?'+new URLSearchParams({locationId:crowded.id});
  assert.deepEqual(await f.request({path:crowdedPath}),{locationId:crowded.id,items:[],fundingSources:false});
  await presence.doc(pairKey('test-item-300',crowded.id)).set({itemId:'test-item-300',locationId:crowded.id});
  await f.request({path:crowdedPath,status:409});
});

test('Paket 3: purchases record their funding source, only behind ABC_MSA_INVENTORY_FUNDING, and the org report sums it',async t=>{
  const f=await fixture(t),item=await f.item(),location=await f.location(),pair={itemId:item.id,locationId:location.id};
  const grant={source:'hibah',grantName:'Hibah Peralatan Fiktif',grantYear:2025};
  const bought=(revision,funding)=>({...meta(revision),...pair,direction:'in',quantity:4,acquisitionSource:'purchased',...(funding?{funding}:{})});
  await f.request({value:bought(0,grant),status:400});
  await f.request({value:bought(0)});
  for(const flag of ['ABC_MSA_INVENTORY_FUNDING','ABC_MSA_INVENTORY_REPORTS']){
    const prior=process.env[flag];process.env[flag]='1';
    t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});
  }
  for(const value of [{...bought(1),acquisitionSource:'donated',funding:{source:'operasional'}},bought(1,{source:'hibah'}),bought(1,{...grant,grantYear:2999}),
    bought(1,{source:'operasional',grantName:'Hibah Fiktif',grantYear:2025}),bought(1,{source:'kas'}),{...outbound(pair,1,1),funding:{source:'operasional'}}])
    await f.request({value,status:400});
  const granted=bought(1,grant),first=await f.request({value:granted});
  // A retry with the same funding in another key order is the same request, not a conflict.
  assert.deepEqual(await f.request({value:{...granted,funding:{grantYear:2025,grantName:grant.grantName,source:'hibah'}}}),first);
  await f.request({value:bought(2,{source:'operasional'})});
  const view=await f.request({path:query(pair)});
  assert.equal(view.fundingSources,true);
  assert.deepEqual(view.movements.find(m=>m.revision===2).funding,grant);
  const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()).slice(0,7);
  await f.request({value:bought(3,{source:'hibah',grantName:'Hibah Kedua Fiktif',grantYear:2026})});
  const {organizationReport}=await f.request({path:'?month='+month});
  const dus=organizationReport.byUnit.find(u=>u.unit==='dus');
  assert.deepEqual([dus.received.purchased,dus.funding],[16,{unrecorded:4,hibah:8,operasional:4}]);
  // Grant purchases per program (year · name), the O6 report view.
  assert.deepEqual(dus.grants,{'2025 · Hibah Peralatan Fiktif':4,'2026 · Hibah Kedua Fiktif':4});
  // Non-pair markers past 1,000 docs in inventoryStockPresence must not break monthly org reports.
  const presence=orgDoc(f).collection('inventoryStockPresence');
  for(let start=0;start<1005;start+=400){
    const batch=f.root.firestore.batch();
    for(let n=start;n<Math.min(start+400,1005);n++)batch.set(presence.doc('unit-marker-'+String(n).padStart(4,'0')),{itemId:item.id,locationId:location.id,unitId:'u-'+n});
    await batch.commit();
  }
  const afterMarkers=await f.request({path:'?month='+month});
  assert.equal(afterMarkers.organizationReport.pairs,1);
  assert.deepEqual(afterMarkers.organizationReport.byUnit.find(u=>u.unit==='dus').funding,{unrecorded:4,hibah:8,operasional:4});
});

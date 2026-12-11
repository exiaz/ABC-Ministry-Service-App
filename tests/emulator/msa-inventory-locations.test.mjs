import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

const flag='ABC_MSA_INVENTORY_LOCATIONS';
const base=org=>'/api/stage9a/organizations/'+org+'/inventory-locations';
const body=(fields={})=>({
  requestId:randomUUID(),expectedRevision:0,reason:'Lokasi fiktif untuk uji',confirmed:true,
  type:'building',name:'Gedung Fiktif',parentId:null,status:'active',...fields
});
const children=(f,org)=>f.root.collection('msaCoreOrganizations').doc(org).collection('inventoryLocations');

async function fixture(t){
  const prior=process.env[flag];
  process.env[flag]='1';
  t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});
  const f=await authzFixture(t);
  const manager=await f.account(),reader=await f.account();
  const read='inventory:locations:read';
  const readerRole=await f.role('location-reader','Pembaca Lokasi Fiktif',[read]);
  await f.putGrant('inventory-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('inventory-manager-b',manager.uid,'org-manager',f.orgScope(coreOrgB));
  await f.putGrant('inventory-reader',reader.uid,readerRole,f.orgScope(coreOrgA));
  const writer=(await f.signIn(manager)).token,readerToken=(await f.signIn(reader)).token;
  async function request({org=coreOrgA,path='',value,token=writer,status=200}={}){
    const response=await f.request(base(org)+path,value,token);
    const result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  return {...f,request,requestRaw:f.request,manager,writer,reader,readerToken,read};
}

test('inventory location HTTP: permissions, hierarchy, revisions, archive and audit',async t=>{
  const f=await fixture(t);
  const create=(value,options={})=>f.request({value:body(value),...options});
  const save=(id,fields,status=200)=>f.request({path:'/'+id,value:body(fields),status});
  const draft=body();
  const building=await f.request({value:draft});
  assert.equal(building.revision,1);
  assert.deepEqual(await f.request({value:draft}),building);
  await f.request({value:{...draft,name:'Nama berbeda'},status:409});
  await f.request({token:f.readerToken,value:body(),status:403});
  await f.request({org:coreOrgB,token:f.readerToken,status:403});
  const outside=await create({name:'Gudang Fiktif B'},{org:coreOrgB});
  const portal=await f.portalLogin(f.manager);
  assert.equal(portal.response.status,200);
  const via=organization=>f.portalGet(portal,base(coreOrgA),{dispatch:true,organization});
  assert.equal((await via(coreOrgA)).status,200);
  assert.equal((await via(coreOrgB)).status,403);

  const boss=await f.account();
  await f.putGrant('inventory-superadmin',boss.uid,'platform-superadmin',{type:'platform'});
  const bossToken=(await f.signIn(boss)).token;
  assert.equal((await f.request({org:coreOrgB,token:bossToken})).locations[0].id,outside.id);
  await f.request({org:'organisasi-fiktif-tidak-ada',token:bossToken,status:403});
  const orgB=f.root.collection('msaCoreOrganizations').doc(coreOrgB);
  await orgB.update({status:'inactive'});
  await f.request({org:coreOrgB,token:bossToken,value:body(),status:403});
  await orgB.update({status:'active'});

  const destination=await create({name:'Gedung Tujuan Fiktif'});
  await create({type:'floor',parentId:outside.id},{status:409});
  await create({type:'room',parentId:building.id},{status:409});
  await create({status:'archived'},{status:400});
  const floorFields={type:'floor',name:'Lantai Fiktif',parentId:building.id};
  const floor=await create(floorFields);
  const roomFields={type:'room',name:'Ruang Fiktif',parentId:floor.id};
  const room=await create(roomFields);
  const rackFields={type:'rack',name:'Rak Fiktif',parentId:room.id};
  const rack=await create(rackFields);
  const list=await f.request({path:'?parentId='+room.id,token:f.readerToken});
  assert.deepEqual(list.locations.map(location=>location.id),[rack.id]);
  assert.equal(list.nextCursor,null);
  assert.equal(list.locations[0].activeChildCount,undefined);

  // Mutations respect the latest revision and refuse to archive a parent with active descendants.
  await save(floor.id,{...floorFields,expectedRevision:2},409);
  await save(building.id,{expectedRevision:1,status:'archived'},409);
  const newFloorFields={...floorFields,name:'Lantai Dipindah',parentId:destination.id,expectedRevision:1};
  assert.deepEqual(await save(floor.id,newFloorFields),{updated:true,id:floor.id,revision:2,status:'active'});
  assert.deepEqual((await f.request({path:'?parentId='+building.id})).locations,[]);
  assert.deepEqual((await f.request({path:'?parentId='+destination.id})).locations.map(x=>x.id),[floor.id]);
  assert.deepEqual((await f.request({path:'?parentId='+room.id})).locations.map(x=>x.id),[rack.id]);
  await save(building.id,{expectedRevision:1,status:'archived'});
  await create({...floorFields},{status:409});
  await save(building.id,{expectedRevision:2},409);
  await save(rack.id,{...rackFields,expectedRevision:1,status:'archived'});
  await save(room.id,{...roomFields,expectedRevision:1,status:'archived'});
  assert.deepEqual((await f.request({path:'?parentId='+room.id})).locations.map(x=>x.status),['archived']);

  const audit=(await f.root.collection('msaInventoryLocationAudit').where('targetId','==',floor.id).get()).docs.map(doc=>doc.data());
  assert.equal(audit.length,2);
  const move=audit.find(record=>record.next.revision===2);
  assert.deepEqual(move.previousPath,[{id:building.id,name:draft.name},{id:floor.id,name:floorFields.name}]);
  assert.deepEqual(move.nextPath,[{id:destination.id,name:'Gedung Tujuan Fiktif'},{id:floor.id,name:'Lantai Dipindah'}]);
  assert.ok(move.actorUid&&move.reason&&Number.isFinite(move.at));
  assert.equal((await f.root.collection('msaInventoryLocationAudit').where('targetId','==',building.id).get()).size,2);
  assert.equal((await fetch(f.base+base(coreOrgA)+'/'+building.id,{
    method:'DELETE',headers:{Origin:f.base,Authorization:'Bearer '+f.writer}
  })).status,405);

  await f.restriction('inventory-read-denied',f.reader.uid,f.read,f.orgScope(coreOrgA));
  await f.request({token:f.readerToken,status:403});
  await f.setStatus('msaRoleGrants','inventory-manager','revoked');
  await f.request({value:draft,status:403});
  await f.request({status:403});
  process.env[flag]='0';
  await f.request({org:coreOrgB,status:503});
  process.env[flag]='1';
  process.env.ABC_MSA_AUTHZ_M3='0';
  await f.request({org:coreOrgB,status:503});
});

test('inventory location HTTP: pagination beyond 200, scoped cursor and child/archive race',async t=>{
  const f=await fixture(t);
  const locations=children(f,coreOrgA),batch=f.root.firestore.batch(),at=Date.now();
  const expected=Array.from({length:205},(_,index)=>'seed-'+String(index).padStart(3,'0'));
  for(const id of expected)batch.set(locations.doc(id),{
    id,organizationId:coreOrgA,name:'Gedung Fiktif '+id,type:'building',parentId:null,
    status:'active',activeChildCount:0,revision:1,createdAt:at,updatedAt:at
  });
  await batch.commit();
  const page1=await f.request({path:'?limit=100'});
  const page2=await f.request({path:'?limit=100&cursor='+page1.nextCursor});
  const page3=await f.request({path:'?limit=100&cursor='+page2.nextCursor});
  assert.deepEqual([page1,page2,page3].flatMap(page=>page.locations.map(x=>x.id)),expected);
  assert.equal(page3.nextCursor,null);
  await f.request({path:'?limit=101',status:400});
  await f.request({path:'?limit=1e2',status:400});
  await f.request({path:'?cursor='+page1.nextCursor,org:coreOrgB,status:400});
  await f.request({path:'?parentId='+expected[0]+'&cursor='+page1.nextCursor,status:400});

  const parentId=expected[0],parent=locations.doc(parentId);
  const [childResponse,archiveResponse]=await Promise.all([
    f.requestRaw(base(coreOrgA),body({type:'floor',parentId}),f.writer),
    f.requestRaw(base(coreOrgA)+'/'+parentId,body({expectedRevision:1,status:'archived'}),f.writer)
  ]);
  assert.deepEqual([childResponse.status,archiveResponse.status].sort(),[200,409]);
  const parentRow=(await parent.get()).data();
  const floors=(await f.request({path:'?parentId='+parentId})).locations;
  assert.equal(parentRow.activeChildCount,floors.length);
  assert.equal(parentRow.status,childResponse.status===200?'active':'archived');
  assert.equal(floors.length,childResponse.status===200?1:0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';

const flag='ABC_MSA_INVENTORY_ITEMS';
const base=org=>'/api/stage9a/organizations/'+org+'/inventory-items';
const catalog=(f,org)=>f.root.collection('msaCoreOrganizations').doc(org).collection('inventoryItems');
const equipment={
  name:'Boneka Fiktif',category:'Peralatan Cerita',type:'durable',unit:'unit',
  tracking:'individual',acquisitionSource:'purchased',status:'active'
};
const body=(fields={})=>({
  ...equipment,requestId:randomUUID(),expectedRevision:0,reason:'Barang fiktif untuk uji',confirmed:true,...fields
});

async function fixture(t){
  const prior=process.env[flag];
  process.env[flag]='1';
  t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});
  const f=await authzFixture(t),manager=await f.account(),reader=await f.account();
  const read='inventory:items:read';
  const readerRole=await f.role('item-reader','Pembaca Barang Fiktif',[read]);
  await f.putGrant('items-manager-a',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('items-manager-b',manager.uid,'org-manager',f.orgScope(coreOrgB));
  await f.putGrant('items-reader',reader.uid,readerRole,f.orgScope(coreOrgA));
  const writer=(await f.signIn(manager)).token,readerToken=(await f.signIn(reader)).token;
  const raw=(path='',value,token=writer,org=coreOrgA)=>f.request(base(org)+path,value,token);
  async function request({org=coreOrgA,path='',value,token=writer,status=200}={}){
    const response=await raw(path,value,token,org);
    const result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  return {...f,request,raw,manager,reader,readerToken,writer,read};
}

test('inventory items HTTP: catalog validation, receipts, revision history and terminal archive',async t=>{
  const f=await fixture(t);
  const create=(value,options={})=>f.request({value:body(value),...options});
  const save=(id,fields,status=200)=>f.request({path:'/'+id,value:body(fields),status});
  const draft=body({name:' Boneka Fiktif ',description:' Catatan fiktif '});
  const durable=await f.request({value:draft});
  assert.match(durable.id,/^item-[\da-f]{24}$/);
  assert.deepEqual(durable,{updated:true,id:durable.id,revision:1,status:'active'});
  assert.deepEqual(await f.request({value:draft}),durable);
  await f.request({value:{...draft,description:'Catatan lain'},status:409});
  await f.request({org:coreOrgB,value:draft,status:409});
  const consumable=await create({
    name:'Susu Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',
    tracking:'quantity',acquisitionSource:'donated'
  });
  const durableByCount=await create({tracking:'quantity'});
  const rejected=[
    {type:'consumable',tracking:'individual'},{unit:'  '},{category:''},{description:null},
    {acquisitionSource:'unknown'},{status:'archived'},{quantity:9},{stock:5},{locationId:'gudang-fiktif'},
    {organizationId:coreOrgB},{name:'a'.repeat(121)},{unit:'u'.repeat(41)},{description:'d'.repeat(1001)}
  ];
  for(const invalid of rejected)await create(invalid,{status:400});
  assert.equal((await catalog(f,coreOrgA).get()).size,3);
  const multibyte=await create({name:'本'.repeat(120),category:'本'.repeat(120),description:'本'.repeat(1000),reason:'本'.repeat(300)});
  const byId=new Map((await f.request({token:f.readerToken})).items.map(item=>[item.id,item]));
  assert.equal(byId.get(multibyte.id).description,'本'.repeat(1000));
  assert.equal(byId.get(durable.id).name,'Boneka Fiktif');
  assert.equal(byId.get(durable.id).description,'Catatan fiktif');
  assert.equal(byId.get(consumable.id).description,'');
  assert.equal(byId.get(consumable.id).acquisitionSource,'donated');
  assert.equal(byId.get(durableByCount.id).tracking,'quantity');
  assert.deepEqual(Object.keys(byId.get(durable.id)).sort(),[
    'id','organizationId','name','category','description','type','unit','tracking','acquisitionSource',
    'status','expiryTracked','revision','createdAt','updatedAt'
  ].sort());

  const edit={expectedRevision:1,name:'Boneka Diperbarui',category:'Alat Peraga',acquisitionSource:'transferred'};
  await save(durable.id,{...edit,unit:'paket'},400);
  await save(durable.id,{...edit,tracking:'quantity'},400);
  await save(consumable.id,{...edit,unit:'dus',tracking:'quantity'},400);
  await save(durable.id,{...edit,expectedRevision:2},409);
  assert.equal((await save(durable.id,edit)).revision,2);
  const archiving=body({...edit,expectedRevision:2,status:'archived'});
  const path='/'+durable.id,archived=await f.request({path,value:archiving});
  assert.equal(archived.revision,3);
  assert.deepEqual(await f.request({path,value:archiving}),archived);
  await save(durable.id,{...edit,expectedRevision:3},409);
  assert.equal((await f.request()).items.find(item=>item.id===durable.id).status,'archived');
  assert.equal((await fetch(f.base+base(coreOrgA)+path,{
    method:'DELETE',headers:{Origin:f.base,Authorization:'Bearer '+f.writer}
  })).status,405);
  const changes=(await f.root.collection('msaInventoryItemAudit').where('targetId','==',durable.id).get()).docs
    .map(doc=>doc.data()).sort((a,b)=>a.next.revision-b.next.revision);
  assert.deepEqual(changes.map(change=>change.previous?.revision??null),[null,1,2]);
  assert.deepEqual(changes.map(change=>change.next.acquisitionSource),['purchased','transferred','transferred']);
  assert.ok(changes.every(change=>change.actorUid===f.manager.uid&&change.organizationId===coreOrgA&&
    change.reason==='Barang fiktif untuk uji'&&Number.isFinite(change.at)));
});

test('inventory items HTTP: scoped authorization, pagination beyond 200 and concurrent revision conflict',async t=>{
  const f=await fixture(t);
  const items=catalog(f,coreOrgA),batch=f.root.firestore.batch(),at=Date.now();
  const expected=Array.from({length:205},(_,index)=>'seed-'+String(index).padStart(3,'0'));
  for(const id of expected)batch.set(items.doc(id),{
    ...equipment,id,organizationId:coreOrgA,description:'',revision:1,createdAt:at,updatedAt:at
  });
  await batch.commit();
  const page1=await f.request({path:'?limit=100',token:f.readerToken});
  const page2=await f.request({path:'?limit=100&cursor='+page1.nextCursor});
  const page3=await f.request({path:'?limit=100&cursor='+page2.nextCursor});
  assert.deepEqual([page1,page2,page3].flatMap(page=>page.items.map(item=>item.id)),expected);
  assert.equal(page3.nextCursor,null);
  await f.request({path:'?limit=101',status:400});
  await f.request({path:'?limit=1e2',status:400});
  await f.request({path:'?status=active',status:400});
  await f.request({path:'?cursor='+page1.nextCursor,org:coreOrgB,status:400});
  await f.request({path:'/'+expected[0],org:coreOrgB,value:body({expectedRevision:1}),status:404});
  await f.request({org:coreOrgB,token:f.readerToken,status:403});
  await f.request({value:body(),token:f.readerToken,status:403});

  const portal=await f.portalLogin(f.manager);
  assert.equal(portal.response.status,200);
  const via=organization=>f.portalGet(portal,base(coreOrgA),{dispatch:true,organization});
  assert.equal((await via(coreOrgA)).status,200);
  assert.equal((await via(coreOrgB)).status,403);

  const boss=await f.account();
  await f.putGrant('items-superadmin',boss.uid,'platform-superadmin',{type:'platform'});
  const bossToken=(await f.signIn(boss)).token;
  const outside=await f.request({org:coreOrgB,value:body(),token:bossToken});
  assert.equal((await f.request({org:coreOrgB,token:bossToken})).items[0].id,outside.id);
  await f.request({org:'organisasi-fiktif-tidak-ada',token:bossToken,status:403});
  const orgB=f.root.collection('msaCoreOrganizations').doc(coreOrgB);
  await orgB.update({status:'inactive'});
  await f.request({org:coreOrgB,token:bossToken,value:body(),status:403});
  await orgB.update({status:'active'});

  const itemId=expected[0],path='/'+itemId;
  const [edit,archive]=await Promise.all([
    f.raw(path,body({expectedRevision:1,name:'Boneka Direvisi'})),
    f.raw(path,body({expectedRevision:1,status:'archived'}))
  ]);
  assert.deepEqual([edit.status,archive.status].sort(),[200,409]);
  const current=(await items.doc(itemId).get()).data();
  assert.equal(current.revision,2);
  assert.equal(current.status,archive.status===200?'archived':'active');
  assert.equal((await f.root.collection('msaInventoryItemAudit').where('targetId','==',itemId).get()).size,1);

  const replayBody=body();
  const results=await Promise.all([f.request({value:replayBody}),f.request({value:replayBody})]);
  assert.deepEqual(results[0],results[1]);
  assert.equal((await f.root.collection('msaInventoryItemAudit').where('targetId','==',results[0].id).get()).size,1);
  await f.restriction('items-read-denied',f.reader.uid,f.read,f.orgScope(coreOrgA));
  await f.request({token:f.readerToken,status:403});
  await f.setStatus('msaRoleGrants','items-manager-a','revoked');
  await f.request({value:replayBody,status:403});
  await f.request({status:403});
  process.env[flag]='0';
  await f.request({org:coreOrgB,status:503});
  process.env[flag]='1';
  process.env.ABC_MSA_AUTHZ_M3='0';
  await f.request({org:coreOrgB,status:503});
});

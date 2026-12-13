import {randomUUID} from 'node:crypto';
import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';

const levels=['building','floor','room','rack'];
const fields=['name','type','parentId','status'];
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const validName=name=>typeof name==='string'&&name.trim().length>0&&name.length<=120&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(name);
const validParent=(type,parentId)=>type==='building'?parentId===null:id(parentId);
const denied=()=>fail(403,'Akses lokasi inventaris ditolak.');
const validCount=value=>Number.isSafeInteger(value)&&value>=0;
const pathEntry=({id,name})=>({id,name});
const view=({id,organizationId,name,type,parentId,status,revision,createdAt,updatedAt})=>({
  id,organizationId,name,type,parentId,status,revision,createdAt,updatedAt
});

function locationFields(value){
  coreMutationInput(value,fields);
  const {name,type,parentId,status}=value;
  if(!validName(name)||!levels.includes(type)||!validParent(type,parentId)||!['active','archived'].includes(status)){
    fail(400,'Data lokasi inventaris tidak valid.');
  }
  return {name:name.trim(),type,parentId,status};
}

function storedLocation(doc,org){
  const row=doc.data();
  if(row&&(row.id!==doc.id||row.organizationId!==org||!validName(row.name)||
    !levels.includes(row.type)||!validParent(row.type,row.parentId)||
    !validCount(row.activeChildCount)||!['active','archived'].includes(row.status)||
    (row.status==='archived'&&row.activeChildCount!==0)||!Number.isSafeInteger(row.revision)||row.revision<1)){
    fail(409,'Data lokasi inventaris tidak konsisten.');
  }
  return row;
}

export function createMsaInventoryLocations({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const providerCheck=authProvider(auth);
  const locations=org=>root.collection('msaCoreOrganizations').doc(org).collection('inventoryLocations');
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_INVENTORY_LOCATIONS!=='1'||!m3Enabled(root))fail(503,'Lokasi inventaris uji tidak aktif.');
    core.enabled();
  };
  async function access(tx,actor,org,permission,at){
    enabled();
    if(!id(org)||!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
    if(o?.id!==org||o.status!=='active'||!evaluate({...input,permission}).allowed)denied();
  }
  async function readLocation(tx,org,key){
    return storedLocation(await tx.get(locations(org).doc(key)),org);
  }
  async function ancestors(tx,org,{type,parentId}){
    const path=[];
    for(let index=levels.indexOf(type)-1;index>=0;index--){
      if(!id(parentId))fail(409,'Hierarki lokasi inventaris tidak valid.');
      const parent=await readLocation(tx,org,parentId);
      if(parent?.type!==levels[index]||parent.status!=='active')fail(409,'Induk lokasi harus aktif dan sesuai tingkat hierarki.');
      path.unshift(parent);
      parentId=parent.parentId;
    }
    if(parentId!==null)fail(409,'Hierarki lokasi inventaris tidak valid.');
    return path;
  }
  function updateChildCount(tx,org,parent,delta){
    if(!parent)return;
    const activeChildCount=parent.activeChildCount+delta;
    if(!validCount(activeChildCount))fail(409,'Jumlah anak aktif lokasi tidak konsisten.');
    tx.update(locations(org).doc(parent.id),{activeChildCount});
  }
  async function mutate(actor,org,key,value){
    enabled();
    if(!id(org)||(key!==undefined&&!id(key)))fail(400,'ID lokasi inventaris tidak valid.');
    const nextFields=locationFields(value),creating=key===undefined;
    if(creating&&(value.expectedRevision!==0||nextFields.status!=='active'))fail(400,'Lokasi baru harus aktif dan memakai revisi 0.');
    return db.runTransaction(async tx=>{
      const at=now();
      const authorize=()=>access(tx,actor,org,'inventory:locations:manage',at);
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId),locationId=key??'location-'+requestKey.slice(0,24);
      const receipt=root.collection('msaInventoryLocationReceipts').doc(requestKey);
      const fingerprint=hash(JSON.stringify([org,key??null,{...nextFields,name:value.name},value.expectedRevision,value.reason]));
      const priorReceipt=(await tx.get(receipt)).data();
      if(priorReceipt){
        if(priorReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return priorReceipt.result;
      }
      const old=await readLocation(tx,org,locationId);
      if(!creating&&!old)fail(404,'Lokasi inventaris tidak ditemukan.');
      if((old?.revision??0)!==value.expectedRevision)fail(409,'Data sudah berubah. Muat ulang sebelum mencoba lagi.');
      if(old?.status==='archived')fail(409,'Lokasi inventaris yang diarsipkan tidak dapat diubah.');
      if(old&&old.type!==nextFields.type)fail(400,'Tingkat lokasi inventaris tidak dapat diubah.');
      const moving=old&&old.parentId!==nextFields.parentId,archiving=nextFields.status==='archived';
      if(archiving&&(moving||old.activeChildCount>0))fail(409,'Lokasi tidak dapat dipindah saat diarsipkan atau masih memiliki anak aktif.');
      if(archiving){
        const presence=root.collection('msaCoreOrganizations').doc(org).collection('inventoryStockPresence');
        if(!(await tx.get(presence.where('locationId','==',locationId).limit(1))).empty){
          fail(409,'Lokasi masih menyimpan barang.');
        }
      }
      const previousAncestors=old?await ancestors(tx,org,old):[];
      const nextAncestors=!old||moving?await ancestors(tx,org,nextFields):previousAncestors;
      const next={
        ...nextFields,id:locationId,organizationId:org,activeChildCount:old?.activeChildCount??0,
        revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,
        updatedAt:at,updatedBy:actor.uid
      };
      await authorize();
      // Changes to the direct parent's count and archival of that parent contend on its document.
      if(moving||archiving)updateChildCount(tx,org,previousAncestors.at(-1),-1);
      if(creating||moving)updateChildCount(tx,org,nextAncestors.at(-1),1);
      const result={updated:true,id:locationId,revision:next.revision,status:next.status};
      tx.set(locations(org).doc(locationId),next);
      tx.create(root.collection('msaInventoryLocationAudit').doc(randomUUID()),{
        targetId:locationId,organizationId:org,actorUid:actor.uid,at,reason:value.reason.trim(),
        previous:old??null,next,
        previousPath:old?[...previousAncestors,old].map(pathEntry):null,
        nextPath:[...nextAncestors,next].map(pathEntry)
      });
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  async function list(actor,org,filter={}){
    enabled();
    if(!id(org)||!filter||typeof filter!=='object'||Array.isArray(filter)||
      Object.keys(filter).some(key=>!['parentId','cursor','limit'].includes(key)))fail(400,'Filter lokasi inventaris tidak valid.');
    const {parentId=null,cursor,limit=50}=filter;
    const pageSize=typeof limit==='string'&&/^\d{1,3}$/.test(limit)?Number(limit):limit;
    if((parentId!==null&&!id(parentId))||(cursor!==undefined&&!id(cursor))||
      !Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)fail(400,'Filter lokasi inventaris tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,'inventory:locations:read',at);
      if(parentId!==null&&!await readLocation(tx,org,parentId))fail(404,'Induk lokasi inventaris tidak ditemukan.');
      let query=locations(org).where('parentId','==',parentId).orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        const position=await readLocation(tx,org,cursor);
        if(!position||position.parentId!==parentId)fail(400,'Penanda halaman lokasi tidak valid.');
        query=query.startAfter(cursor);
      }
      const page=await tx.get(query.limit(pageSize+1));
      const docs=page.docs.slice(0,pageSize);
      await access(tx,actor,org,'inventory:locations:read',at);
      return {locations:docs.map(doc=>view(storedLocation(doc,org))),nextCursor:page.size>pageSize?docs.at(-1).id:null};
    });
  }
  return {
    enabled,list,
    create:(actor,org,value)=>mutate(actor,org,undefined,value),
    save:(actor,org,key,value)=>mutate(actor,org,key,value)
  };
}

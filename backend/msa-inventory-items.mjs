import {randomUUID} from 'node:crypto';
import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';

const fields=['name','category','description','type','unit','tracking','acquisitionSource','status','expiryTracked'];
const immutableFields=['type','unit','tracking','expiryTracked'];
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const text=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max&&
  !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
const denied=()=>fail(403,'Akses katalog barang inventaris ditolak.');

// expiryTracked (3F): batch and expiry per movement, FEFO; consumables only. Missing on older rows means false.
function validItem({name,category,description,type,unit,tracking,acquisitionSource,status,expiryTracked}){
  return [undefined,true,false].includes(expiryTracked)&&(expiryTracked!==true||type==='consumable')&&text(name,1,120)&&text(category,1,120)&&text(description,0,1000)&&text(unit,1,40)&&
    ['durable','consumable'].includes(type)&&['individual','quantity'].includes(tracking)&&
    (type!=='consumable'||tracking==='quantity')&&['purchased','donated','transferred','other'].includes(acquisitionSource)&&
    ['active','archived'].includes(status);
}

function storedItem(doc,org){
  const row=doc.data();
  if(row&&(row.id!==doc.id||row.organizationId!==org||!validItem(row)||
    !Number.isSafeInteger(row.revision)||row.revision<1)){
    fail(409,'Data barang inventaris tidak konsisten.');
  }
  return row;
}

const view=({id,organizationId,name,category,description,type,unit,tracking,acquisitionSource,status,expiryTracked,revision,createdAt,updatedAt})=>({
  id,organizationId,name,category,description,type,unit,tracking,acquisitionSource,status,expiryTracked:expiryTracked===true,revision,createdAt,updatedAt
});

export function createMsaInventoryItems({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const providerCheck=authProvider(auth);
  const items=org=>root.collection('msaCoreOrganizations').doc(org).collection('inventoryItems');
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_INVENTORY_ITEMS!=='1'||!m3Enabled(root))fail(503,'Katalog barang inventaris uji tidak aktif.');
    core.enabled();
  };
  async function access(tx,actor,org,permission,at){
    enabled();
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
    if(o?.id!==org||o.status!=='active'||!evaluate({...input,permission}).allowed)denied();
  }
  async function mutate(actor,org,key,value){
    enabled();
    if(!id(org)||(key!==undefined&&!id(key)))fail(400,'ID barang inventaris tidak valid.');
    coreMutationInput(value,fields);
    const {name,category,description='',type,unit,tracking,acquisitionSource,status,expiryTracked}=value;
    if(!validItem({name,category,description,type,unit,tracking,acquisitionSource,status,expiryTracked})){
      fail(400,'Data barang inventaris tidak valid.');
    }
    const nextFields={
      name:name.trim(),category:category.trim(),description:description.trim(),
      type,unit:unit.trim(),tracking,acquisitionSource,status,expiryTracked:expiryTracked===true
    };
    const creating=key===undefined;
    if(creating&&(value.expectedRevision!==0||status!=='active'))fail(400,'Barang baru harus aktif dan memakai revisi 0.');
    const fingerprint=hash(JSON.stringify([org,key??null,fields.map(field=>value[field]),value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,'inventory:items:manage',at);
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId),itemId=key??'item-'+requestKey.slice(0,24);
      const receipt=root.collection('msaInventoryItemReceipts').doc(requestKey);
      const priorReceipt=(await tx.get(receipt)).data();
      if(priorReceipt){
        if(priorReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return priorReceipt.result;
      }
      const ref=items(org).doc(itemId);
      const old=storedItem(await tx.get(ref),org);
      if(!creating&&!old)fail(404,'Barang inventaris tidak ditemukan.');
      if((old?.revision??0)!==value.expectedRevision)fail(409,'Data sudah berubah. Muat ulang sebelum mencoba lagi.');
      if(old?.status==='archived')fail(409,'Barang yang diarsipkan tidak dapat diubah.');
      if(status==='archived'){
        const presence=root.collection('msaCoreOrganizations').doc(org).collection('inventoryStockPresence');
        if(!(await tx.get(presence.where('itemId','==',itemId).limit(1))).empty){
          fail(409,'Barang masih memiliki stok di lokasi penyimpanan.');
        }
      }
      if(old&&immutableFields.some(field=>(field==='expiryTracked'?old[field]===true:old[field])!==nextFields[field])){
        fail(400,'Jenis, satuan, cara pencatatan dan pelacakan kedaluwarsa barang tidak dapat diubah.');
      }
      const next={
        ...nextFields,id:itemId,organizationId:org,revision:(old?.revision??0)+1,
        createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid
      };
      await authorize();
      const result={updated:true,id:itemId,revision:next.revision,status};
      tx.set(ref,next);
      tx.create(root.collection('msaInventoryItemAudit').doc(randomUUID()),{
        targetId:itemId,organizationId:org,actorUid:actor.uid,at,reason:value.reason.trim(),previous:old??null,next
      });
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  async function list(actor,org,filter={}){
    enabled();
    if(!id(org)||!filter||typeof filter!=='object'||Array.isArray(filter)||
      Object.keys(filter).some(key=>!['cursor','limit'].includes(key)))fail(400,'Filter barang inventaris tidak valid.');
    const {cursor,limit=50}=filter;
    const pageSize=typeof limit==='string'&&/^\d{1,3}$/.test(limit)?Number(limit):limit;
    if((cursor!==undefined&&!id(cursor))||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100){
      fail(400,'Filter barang inventaris tidak valid.');
    }
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,'inventory:items:read',at);
      await authorize();
      let query=items(org).orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        if(!storedItem(await tx.get(items(org).doc(cursor)),org))fail(400,'Penanda halaman barang tidak valid.');
        query=query.startAfter(cursor);
      }
      const page=await tx.get(query.limit(pageSize+1));
      const docs=page.docs.slice(0,pageSize);
      await authorize();
      return {items:docs.map(doc=>view(storedItem(doc,org))),nextCursor:page.size>pageSize?docs.at(-1).id:null};
    });
  }
  return {
    enabled,list,
    create:(actor,org,value)=>mutate(actor,org,undefined,value),
    save:(actor,org,key,value)=>mutate(actor,org,key,value)
  };
}

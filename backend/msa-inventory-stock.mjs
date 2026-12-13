import {fail,hash} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';
import {createInventoryTransfers} from './msa-inventory-transfers.mjs';
import {createInventoryCounts} from './msa-inventory-counts.mjs';

const levels=['building','floor','room','rack'];
const fields=['itemId','locationId','direction','quantity','acquisitionSource'];
const sources=['purchased','donated','transferred','other'];
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const balanceValid=value=>Number.isSafeInteger(value)&&value>=0;
const nameValid=value=>typeof value==='string'&&value.trim().length>0&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
const revisionId=revision=>String(revision).padStart(16,'0');
const denied=()=>fail(403,'Akses stok inventaris ditolak.');

function storedMovement(doc,org,itemId,locationId){
  const row=doc?.data();
  if(row&&(row.organizationId!==org||row.itemId!==itemId||row.locationId!==locationId||
    !positive(row.revision)||row.id!==doc.id||doc.id!==revisionId(row.revision)||
    !positive(row.quantity)||!balanceValid(row.balance))){
    fail(409,'Riwayat stok inventaris tidak konsisten.');
  }
  return row;
}

const view=({id,organizationId,itemId,locationId,direction,quantity,acquisitionSource,balance,revision,itemSnapshot,locationPath,reason,at,transferId,countId})=>({
  ...(transferId?{transferId}:{}),...(countId?{countId}:{}),
  id,organizationId,itemId,locationId,direction,quantity,acquisitionSource,balance,revision,itemSnapshot,locationPath,reason,at
});

export function createMsaInventoryStock({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const providerCheck=authProvider(auth);
  const orgRef=org=>root.collection('msaCoreOrganizations').doc(org);
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_INVENTORY_STOCK!=='1'||!m3Enabled(root))fail(503,'Pencatatan stok inventaris uji tidak aktif.');
    core.enabled();
  };
  async function access(tx,actor,org,at,...permissions){
    enabled();
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
    if(o?.id!==org||o.status!=='active'||permissions.some(permission=>!evaluate({...input,permission}).allowed))denied();
  }
  async function readPair(tx,org,itemId,locationId){
    const organization=orgRef(org);
    const [item,location]=(await tx.getAll(
      organization.collection('inventoryItems').doc(itemId),
      organization.collection('inventoryLocations').doc(locationId)
    )).map(doc=>doc.data());
    if(!item||!location)fail(404,'Barang atau lokasi inventaris tidak ditemukan.');
    if(item.id!==itemId||item.organizationId!==org||!nameValid(item.name)||!nameValid(item.unit)||
      !['active','archived'].includes(item.status))fail(409,'Data barang inventaris tidak konsisten.');
    if(item.tracking!=='quantity')fail(409,'Stok ini hanya mendukung barang yang dicatat berdasarkan jumlah.');
    validateLocation(location,org,locationId);
    return {item,location};
  }
  function validateLocation(row,org,key){
    if(row?.id!==key||row.organizationId!==org||!levels.includes(row.type)||!nameValid(row.name)||
      !['active','archived'].includes(row.status)){
      fail(409,'Data lokasi inventaris tidak konsisten.');
    }
  }
  async function activePath(tx,org,location){
    const path=[];
    const collection=orgRef(org).collection('inventoryLocations');
    for(let level=levels.indexOf(location.type);level>=0;level--){
      if(location.type!==levels[level]||location.status!=='active')fail(409,'Hierarki lokasi stok harus valid dan aktif.');
      const {id:key,name,type,parentId}=location;
      path.unshift({id:key,name,type});
      if(level===0){
        if(parentId!==null)fail(409,'Induk gedung inventaris tidak valid.');
        break;
      }
      if(!id(parentId))fail(409,'Induk lokasi inventaris tidak valid.');
      location=(await tx.get(collection.doc(parentId))).data();
      validateLocation(location,org,parentId);
    }
    return path;
  }
  function ledger(org,itemId,locationId){
    const pairKey=hash(JSON.stringify([itemId,locationId]));
    const organization=orgRef(org);
    const collection=organization.collection('inventoryStockPairs').doc(pairKey).collection('movements');
    return {
      collection,latest:collection.orderBy('revision','desc'),
      presence:organization.collection('inventoryStockPresence').doc(pairKey),
      cursorPrefix:hash(JSON.stringify([org,pairKey]))+'-'
    };
  }
  async function activePair(tx,org,itemId,locationId){
    const {item,location}=await readPair(tx,org,itemId,locationId);
    if(item.status!=='active')fail(409,'Barang inventaris tidak aktif.');
    return {itemSnapshot:{name:item.name,unit:item.unit},locationPath:await activePath(tx,org,location)};
  }
  async function readLedger(tx,org,itemId,locationId){
    const previous=storedMovement((await tx.get(ledger(org,itemId,locationId).latest.limit(1))).docs[0],org,itemId,locationId);
    return {balance:previous?.balance??0,revision:previous?.revision??0};
  }
  // Read phase only: returns write(actor,at) for the caller to run after every read in the transaction.
  async function planMovement(tx,org,value,snapshot){
    const {itemId,locationId,direction,quantity,acquisitionSource,transferId,countId,expectedRevision}=value;
    const {collection,presence}=ledger(org,itemId,locationId);
    const previous=await readLedger(tx,org,itemId,locationId);
    if(expectedRevision!==undefined&&previous.revision!==expectedRevision)fail(409,'Stok sudah berubah. Muat ulang sebelum mencoba lagi.');
    const revision=previous.revision+1;
    const balance=previous.balance+(direction==='in'?quantity:-quantity);
    if(balance<0)fail(409,'Stok tidak mencukupi.');
    if(!balanceValid(balance)||!positive(revision))fail(409,'Batas pencatatan stok terlampaui.');
    const movementId=revisionId(revision),ref=collection.doc(movementId);
    if((await tx.get(ref)).exists)fail(409,'Stok sudah berubah. Muat ulang sebelum mencoba lagi.');
    const result={updated:true,id:movementId,revision,balance};
    return {result,write(actor,at){
      tx.create(ref,{
        id:movementId,organizationId:org,itemId,locationId,direction,quantity,
        acquisitionSource:acquisitionSource??null,balance,revision,...snapshot,
        ...(transferId?{transferId}:{}),...(countId?{countId}:{}),actorUid:actor.uid,at,reason:value.reason.trim()
      });
      if(balance>0)tx.set(presence,{itemId,locationId});
      else tx.delete(presence);
      return result;
    }};
  }
  // Called after all other transaction reads. Transfers use the live ledger revision.
  async function appendMovement(tx,actor,org,at,value,snapshot,authorize){
    const plan=await planMovement(tx,org,value,snapshot);
    await authorize();
    return plan.write(actor,at);
  }
  async function create(actor,org,value){
    enabled();
    if(!id(org))fail(400,'ID organisasi tidak valid.');
    coreMutationInput(value,fields);
    const {itemId,locationId,direction,quantity,acquisitionSource}=value;
    if(!id(itemId)||!id(locationId)||!positive(quantity)||!['in','out'].includes(direction)||
      (direction==='in'?!sources.includes(acquisitionSource):Object.hasOwn(value,'acquisitionSource'))){
      fail(400,'Data pergerakan stok atau sumber penerimaan tidak valid.');
    }
    const fingerprint=hash(JSON.stringify([org,fields.map(field=>value[field]),value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,at,'inventory:stock:read','inventory:stock:record');
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaInventoryStockReceipts').doc(requestKey);
      const priorReceipt=(await tx.get(receipt)).data();
      if(priorReceipt){
        if(priorReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return priorReceipt.result;
      }
      const snapshot=await activePair(tx,org,itemId,locationId);
      const result=await appendMovement(tx,actor,org,at,value,snapshot,authorize);
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  async function list(actor,org,filter={}){
    enabled();
    if(!id(org)||!filter||typeof filter!=='object'||Array.isArray(filter)||
      Object.keys(filter).some(key=>!['itemId','locationId','cursor','limit'].includes(key))){
      fail(400,'Filter stok inventaris tidak valid.');
    }
    const {itemId,locationId,cursor,limit=50}=filter;
    const pageSize=typeof limit==='string'&&/^\d{1,3}$/.test(limit)?Number(limit):limit;
    if(!id(itemId)||!id(locationId)||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100){
      fail(400,'Filter stok inventaris tidak valid.');
    }
    const {collection,latest,cursorPrefix}=ledger(org,itemId,locationId);
    const position=typeof cursor==='string'&&cursor.startsWith(cursorPrefix)?cursor.slice(cursorPrefix.length):'';
    if(cursor!==undefined&&!/^\d{16}$/.test(position))fail(400,'Penanda halaman stok tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,at,'inventory:stock:read');
      await authorize();
      await readPair(tx,org,itemId,locationId);
      let query=latest;
      if(position){
        const anchor=storedMovement(await tx.get(collection.doc(position)),org,itemId,locationId);
        if(!anchor)fail(400,'Penanda halaman stok tidak valid.');
        query=query.startAfter(anchor.revision);
      }
      const page=await tx.get(query.limit(pageSize+1));
      const current=position?(await tx.get(latest.limit(1))).docs[0]:page.docs[0];
      const movement=storedMovement(current,org,itemId,locationId);
      const docs=page.docs.slice(0,pageSize);
      await authorize();
      return {
        balance:movement?.balance??0,revision:movement?.revision??0,
        movements:docs.map(doc=>view(storedMovement(doc,org,itemId,locationId))),
        nextCursor:page.size>pageSize?cursorPrefix+docs.at(-1).id:null
      };
    });
  }
  const transfers=createInventoryTransfers({db,root,now,orgRef,enabled,access,activePair,appendMovement});
  const counts=createInventoryCounts({db,root,now,orgRef,enabled,access,activePair,activePath,validateLocation,readLedger,planMovement});
  return {enabled,list,create,transfers,counts};
}

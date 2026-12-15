import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {coreMutationInput} from './msa-core.mjs';

const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const countValid=value=>Number.isSafeInteger(value)&&value>=0;
const MAX_LINES=50;
const actionFields={record:['action','itemId','counted','batchId'],submit:['action'],approve:['action'],reject:['action'],cancel:['action']};
const transitions={record:['open','open'],submit:['open','submitted'],approve:['submitted','approved'],reject:['submitted','rejected'],cancel:['open','cancelled']};
const statuses=['open','submitted','approved','rejected','cancelled'];
const readPermissions=['inventory:stock:read','inventory:counts:read'];

function validateInput(key,value){
  if(key===undefined){
    coreMutationInput(value,['locationId']);
    if(!validId(value.locationId)||value.expectedRevision!==0)fail(400,'Permintaan opname tidak valid.');
    return 'open';
  }
  const action=value?.action;
  if(!validId(key)||typeof action!=='string'||!Object.hasOwn(actionFields,action))fail(400,'Tindakan opname tidak valid.');
  coreMutationInput(value,actionFields[action]);
  if(action==='record'&&(!validId(value.itemId)||!countValid(value.counted)||(value.batchId!==undefined&&!validId(value.batchId))))fail(400,'Jumlah hitung harus bilangan bulat 0 atau lebih.');
  return action;
}

// K54: a batch line is keyed itemId~batchId; a plain line by itemId.
const lineKey=(itemId,batchId)=>batchId?itemId+'~'+batchId:itemId;
function validateStored(row,org,key){
  if(!row)return row;
  const lines=row.lines&&typeof row.lines==='object'&&!Array.isArray(row.lines)?Object.values(row.lines):null;
  if(row.id!==key||row.organizationId!==org||!validId(row.locationId)||!statuses.includes(row.status)||
    !Number.isSafeInteger(row.revision)||row.revision<1||!lines||lines.length>MAX_LINES||!Array.isArray(row.counterUids)||
    lines.some(line=>!validId(line?.itemId)||(line.batchId!==undefined&&!validId(line.batchId))||row.lines[lineKey(line.itemId,line.batchId)]!==line||!countValid(line.counted)||!countValid(line.expected)||
      !countValid(line.ledgerRevision)||line.variance!==line.counted-line.expected||!row.counterUids.includes(line.counterUid))){
    fail(409,'Data opname tidak konsisten.');
  }
  return row;
}

const summary=count=>{
  const lines=Object.values(count.lines);
  return {id:count.id,revision:count.revision,status:count.status,lines:lines.length,variance:lines.filter(line=>line.variance!==0).length};
};

export function createInventoryCounts({db,root,now,orgRef,enabled:stockEnabled,access,activePair,activePath,validateLocation,readLedger,planMovement,batchAt,planBatchChange}){
  function enabled(){
    stockEnabled();
    if(process.env.ABC_MSA_INVENTORY_COUNTS!=='1')fail(503,'Opname inventaris uji tidak aktif.');
  }
  const counts=org=>orgRef(org).collection('inventoryCounts');
  const marker=(org,id)=>orgRef(org).collection('inventoryStockPresence').doc('count-'+id);
  async function mutate(actor,org,key,value){
    enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    const action=validateInput(key,value);
    const fingerprint=hash(JSON.stringify([org,key??null,action,value.locationId,value.itemId,value.batchId,value.counted,value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      const permissions=[...readPermissions];
      if(action==='approve'||action==='reject')permissions.push('inventory:counts:approve','inventory:stock:record');
      else permissions.push('inventory:counts:record');
      // Read the count's location before authorizing so a custodian of that location can act (K19).
      const place=key===undefined?value.locationId:(await tx.get(counts(org).doc(key))).data()?.locationId;
      const authorize=()=>{enabled();return access(tx,actor,org,at,validId(place)?place:null,...permissions);};
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaInventoryCountReceipts').doc(requestKey);
      const prior=(await tx.get(receipt)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return prior.result;
      }
      const id=key??'count-'+requestKey.slice(0,24);
      const ref=counts(org).doc(id);
      const old=validateStored((await tx.get(ref)).data(),org,id);
      let next,changed=null;
      const writes=[];
      if(action==='open'){
        if(old)fail(409,'Opname sudah ada.');
        const location=(await tx.get(orgRef(org).collection('inventoryLocations').doc(value.locationId))).data();
        if(!location)fail(404,'Lokasi inventaris tidak ditemukan.');
        validateLocation(location,org,value.locationId);
        next={id,organizationId:org,locationId:value.locationId,locationPath:await activePath(tx,org,location),
          status:'open',lines:{},counterUids:[],requesterUid:actor.uid,createdAt:at};
      }else{
        if(!old)fail(404,'Opname tidak ditemukan.');
        if(old.revision!==value.expectedRevision)fail(409,'Opname sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(old.status!==transitions[action][0])fail(409,'Tindakan tidak sesuai dengan status opname.');
        next={...old,lines:{...old.lines}};
        if(action==='record'){
          const {itemSnapshot,expiryTracked}=await activePair(tx,org,value.itemId,old.locationId);
          // K54: batch items are counted per batch with a positive balance; plain items reject batchId.
          if(expiryTracked!==(value.batchId!==undefined))fail(400,expiryTracked?'Pilih batch yang dihitung.':'Barang ini tidak dilacak per batch.');
          const lineId=lineKey(value.itemId,value.batchId);
          if(!Object.hasOwn(old.lines,lineId)&&Object.keys(old.lines).length>=MAX_LINES)fail(409,'Satu opname paling banyak 50 barang.');
          const ledger=await readLedger(tx,org,value.itemId,old.locationId);
          const batch=expiryTracked?await batchAt(tx,org,value.itemId,old.locationId,value.batchId):null;
          const expected=batch?batch.balance:ledger.balance;
          changed={itemId:value.itemId,itemSnapshot,counted:value.counted,expected,ledgerRevision:ledger.revision,
            variance:value.counted-expected,counterUid:actor.uid,at,...(batch?{batchId:batch.batchId,batchCode:batch.code,expiresOn:batch.expiresOn}:{})};
          next.lines[lineId]=changed;
          next.counterUids=[...new Set([...old.counterUids,actor.uid])].sort();
        }else if(action==='submit'){
          if(!Object.keys(old.lines).length)fail(409,'Catat minimal satu barang sebelum mengajukan.');
          next.submitterUid=actor.uid;
        }else{
          if(action==='approve'){
            if(old.counterUids.includes(actor.uid))fail(403,'Pemeriksa persetujuan harus berbeda dari penghitung.');
            // Every read (ledger heads, item and location state) happens before any write.
            // K55: several batch lines of one item chain their ledger revisions inside this transaction.
            const heads=new Map();
            for(const line of Object.values(old.lines).filter(line=>line.variance!==0)){
              const snapshot=await activePair(tx,org,line.itemId,old.locationId);
              let head=heads.get(line.itemId);
              if(!head){
                head=await readLedger(tx,org,line.itemId,old.locationId);
                if(head.revision!==line.ledgerRevision)fail(409,'Stok berubah setelah dihitung. Hitung ulang barang tersebut.');
              }
              const quantity=Math.abs(line.variance),direction=line.variance>0?'in':'out';
              const batchPlan=line.batchId?await planBatchChange(tx,org,line.itemId,old.locationId,{batchId:line.batchId,code:line.batchCode,expiresOn:line.expiresOn},line.variance):null;
              const plan=await planMovement(tx,org,{itemId:line.itemId,locationId:old.locationId,direction,quantity,acquisitionSource:null,countId:id,
                expectedRevision:head.revision,reason:value.reason,batchFields:batchPlan?.fields},snapshot,head);
              writes.push({write:(...args)=>{const movement=plan.write(...args);batchPlan?.write(movement);return movement;}});
              heads.set(line.itemId,{balance:head.balance+line.variance,revision:head.revision+1});
            }
          }else if(old.counterUids.includes(actor.uid))fail(403,'Pemeriksa persetujuan harus berbeda dari penghitung.');
          next.deciderUid=actor.uid;
        }
        next.status=transitions[action][1];
      }
      next.revision=value.expectedRevision+1;
      next.updatedAt=at;
      await authorize();
      const movements=writes.map(plan=>plan.write(actor,at));
      const result=summary(next);
      if(['open','submitted'].includes(next.status))tx.set(marker(org,id),{locationId:next.locationId,countId:id});
      else tx.delete(marker(org,id));
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{action,revision:next.revision,actorUid:actor.uid,at,
        reason:value.reason.trim(),status:next.status,...(changed?{line:changed}:{}),...(movements.length?{movementIds:movements.map(row=>row.id)}:{})});
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }

  async function list(actor,org,filter={}){
    enabled();
    const {countId,locationId,cursor,limit='50'}=filter;
    if(!validId(org)||(countId!==undefined&&!validId(countId))||(locationId!==undefined&&(!validId(locationId)||countId!==undefined))||(cursor!==undefined&&!validId(cursor))||
      typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100){
      fail(400,'Filter opname tidak valid.');
    }
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      const place=locationId??(countId?(await tx.get(counts(org).doc(countId))).data()?.locationId:undefined);
      const authorize=()=>access(tx,actor,org,at,validId(place)?place:null,...readPermissions);
      await authorize();
      let collection=counts(org),count;
      if(countId){
        const ref=collection.doc(countId);
        count=validateStored((await tx.get(ref)).data(),org,countId);
        if(!count)fail(404,'Opname tidak ditemukan.');
        collection=ref.collection('history');
      }
      let query=count?collection.orderBy('revision','desc'):collection.orderBy(FieldPath.documentId());
      if(locationId)query=query.where('locationId','==',locationId);
      if(cursor!==undefined){
        const anchor=await tx.get(collection.doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman opname tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1));
      const docs=page.docs.slice(0,size);
      enabled();
      await authorize();
      const nextCursor=page.size>size?docs.at(-1).id:null;
      if(count)return {count,history:docs.map(doc=>doc.data()),nextCursor};
      return {counts:docs.map(doc=>validateStored(doc.data(),org,doc.id)),nextCursor};
    });
  }
  return {enabled,list,create:(actor,org,value)=>mutate(actor,org,undefined,value),save:mutate};
}

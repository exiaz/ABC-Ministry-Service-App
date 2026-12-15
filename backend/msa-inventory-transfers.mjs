import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {coreMutationInput} from './msa-core.mjs';

const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const requestFields=['itemId','sourceId','destinationId','quantity','batchId'];
const actionFields={dispatch:['action'],receive:['action','quantity'],report:['action','quantity']};
const readPermissions=['inventory:stock:read','inventory:transfers:read'];

function validateInput(key,value){
  if(key===undefined){
    coreMutationInput(value,requestFields);
    const {itemId,sourceId,destinationId,quantity}=value;
    if(!validId(itemId)||!validId(sourceId)||!validId(destinationId)||sourceId===destinationId||
      !positive(quantity)||value.expectedRevision!==0||(value.batchId!==undefined&&!validId(value.batchId)))fail(400,'Permintaan transfer tidak valid.');
    return 'request';
  }
  const action=value?.action;
  if(!validId(key)||typeof action!=='string'||!Object.hasOwn(actionFields,action))fail(400,'Tindakan transfer tidak valid.');
  coreMutationInput(value,actionFields[action]);
  if(action!=='dispatch'&&!positive(value.quantity))fail(400,'Jumlah barang harus berupa bilangan bulat positif.');
  return action;
}

function validateTransition(old,action,actor,value){
  if(!old)fail(404,'Transfer tidak ditemukan.');
  if(old.revision!==value.expectedRevision)fail(409,'Transfer sudah berubah. Muat ulang sebelum mencoba lagi.');
  if(action==='dispatch'){
    if(old.status!=='requested')fail(409,'Transfer sudah dikirim.');
    return;
  }
  if(old.status!=='in_transit')fail(409,'Transfer tidak sedang dalam perjalanan.');
  if(old.senderUid===actor.uid)fail(403,'Pemeriksa penerimaan harus berbeda dari pengirim.');
  if(value.quantity>old.quantity-old.received)fail(409,'Jumlah melebihi sisa barang dalam perjalanan.');
}

function validateStored(row,org,key){
  if(row&&(row.id!==key||row.organizationId!==org||!validId(row.itemId)||!validId(row.sourceId)||
    !validId(row.destinationId)||row.sourceId===row.destinationId||!positive(row.quantity)||
    !Number.isSafeInteger(row.received)||row.received<0||row.received>row.quantity||!positive(row.revision)||
    !['requested','in_transit','received'].includes(row.status)||
    (row.status==='requested'&&row.received!==0)||(row.status!=='requested'&&!row.senderUid)||
    (row.status==='received')!==(row.received===row.quantity)||
    (row.batch!==undefined&&(!validId(row.batch?.batchId)||typeof row.batch.code!=='string'||typeof row.batch.expiresOn!=='string'))))fail(409,'Data transfer tidak konsisten.');
  return row;
}

// Pending transfers protect both endpoints independently of on-hand stock.
function protectTransit(tx,organization,transfer){
  const markers=organization.collection('inventoryStockPresence');
  for(const locationId of [transfer.sourceId,transfer.destinationId]){
    const ref=markers.doc(transfer.id+'-'+locationId);
    if(transfer.status==='received')tx.delete(ref);
    else tx.set(ref,{itemId:transfer.itemId,locationId,transferId:transfer.id});
  }
}

export function createInventoryTransfers({db,root,now,orgRef,enabled:stockEnabled,access,activePair,appendMovement,batchAt,planBatchChange}){
  function enabled(){
    stockEnabled();
    if(process.env.ABC_MSA_INVENTORY_TRANSFERS!=='1')fail(503,'Transfer inventaris uji tidak aktif.');
  }
  const transfers=org=>orgRef(org).collection('inventoryTransfers');
  async function mutate(actor,org,key,value){
    enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    const action=validateInput(key,value);
    const fingerprint=hash(JSON.stringify([org,key??null,action,value.itemId,value.sourceId,value.destinationId,
      value.quantity,value.batchId,value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      const permissions=[...readPermissions,'inventory:transfers:manage'];
      if(action==='dispatch'||action==='receive')permissions.push('inventory:stock:record');
      const authorize=()=>{
        enabled();
        return access(tx,actor,org,at,...permissions);
      };
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaInventoryTransferReceipts').doc(requestKey);
      const prior=(await tx.get(receipt)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return prior.result;
      }
      const id=key??'transfer-'+requestKey.slice(0,24);
      const ref=transfers(org).doc(id);
      const old=validateStored((await tx.get(ref)).data(),org,id);
      if(action==='request'){
        if(old)fail(409,'Transfer sudah ada.');
      }else validateTransition(old,action,actor,value);
      const {itemId,sourceId,destinationId,quantity}=old??value;
      const source=await activePair(tx,org,itemId,sourceId);
      // 3F-2 (K51): a batch item names its source batch at request time; the batch snapshot travels with the transfer.
      let batch=old?.batch;
      if(!old){
        if(source.expiryTracked!==(value.batchId!==undefined))fail(400,source.expiryTracked?'Pilih batch yang akan dipindahkan.':'Barang ini tidak dilacak per batch.');
        if(source.expiryTracked){
          const row=await batchAt(tx,org,itemId,sourceId,value.batchId);
          if(row.balance<quantity)fail(409,'Stok batch tidak mencukupi.');
          batch={batchId:row.batchId,code:row.code,expiresOn:row.expiresOn};
        }
      }else if(source.expiryTracked!==(batch!==undefined))fail(409,'Data transfer tidak konsisten.');
      const destination=await activePair(tx,org,itemId,destinationId);
      const next=old?{...old}:{
        id,organizationId:org,itemId,sourceId,destinationId,quantity,received:0,
        status:'requested',requesterUid:actor.uid,createdAt:at,
        itemSnapshot:source.itemSnapshot,sourcePath:source.locationPath,destinationPath:destination.locationPath,
        ...(batch?{batch}:{})
      };
      next.revision=value.expectedRevision+1;
      next.updatedAt=at;
      if(!positive(next.revision))fail(409,'Batas revisi transfer tercapai.');
      const event={action,revision:next.revision,actorUid:actor.uid,at,reason:value.reason.trim(),
        quantity:value.quantity??quantity,sourcePath:source.locationPath,destinationPath:destination.locationPath};
      if(action==='dispatch'||action==='receive'){
        const outgoing=action==='dispatch';
        if(outgoing){
          next.status='in_transit';
          next.senderUid=actor.uid;
        }else{
          next.received+=value.quantity;
          next.lastReceiverUid=actor.uid;
          if(next.received===quantity)next.status='received';
        }
        const locationId=outgoing?sourceId:destinationId;
        // K52/K53: no FEFO on transfers; the same batchId leaves the source and arrives at the destination.
        const batchPlan=batch?await planBatchChange(tx,org,itemId,locationId,batch,outgoing?-event.quantity:event.quantity):null;
        const movement=await appendMovement(tx,actor,org,at,{
          itemId,locationId,direction:outgoing?'out':'in',
          quantity:event.quantity,acquisitionSource:outgoing?null:'transferred',transferId:id,reason:event.reason,
          batchFields:batchPlan?.fields
        },outgoing?source:destination,authorize);
        batchPlan?.write(movement);
        event.movementId=movement.id;
        protectTransit(tx,orgRef(org),next);
      }else{
        if(action==='report')next.lastReportRevision=next.revision;
        await authorize();
      }
      const result={id,revision:next.revision,status:next.status,received:next.received,
        inTransit:next.status==='in_transit'?quantity-next.received:0};
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{...event,...result});
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }

  async function list(actor,org,filter={}){
    enabled();
    const {transferId,cursor,limit='50'}=filter;
    if(!validId(org)||(transferId!==undefined&&!validId(transferId))||
      (cursor!==undefined&&!validId(cursor))||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100){
      fail(400,'Filter transfer tidak valid.');
    }
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,...readPermissions);
      let collection=transfers(org),transfer;
      if(transferId){
        const ref=collection.doc(transferId);
        transfer=validateStored((await tx.get(ref)).data(),org,transferId);
        if(!transfer)fail(404,'Transfer tidak ditemukan.');
        collection=ref.collection('history');
      }
      let query=transfer?collection.orderBy('revision','desc'):collection.orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        const anchor=await tx.get(collection.doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman transfer tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1));
      const docs=page.docs.slice(0,size);
      enabled();
      await access(tx,actor,org,at,...readPermissions);
      const nextCursor=page.size>size?docs.at(-1).id:null;
      if(transfer)return {transfer,history:docs.map(doc=>doc.data()),nextCursor};
      return {transfers:docs.map(doc=>validateStored(doc.data(),org,doc.id)),nextCursor};
    });
  }
  return {enabled,list,create:(actor,org,value)=>mutate(actor,org,undefined,value),save:mutate};
}

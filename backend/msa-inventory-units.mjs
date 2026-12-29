import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {coreMutationInput} from './msa-core.mjs';
import {checkFunding,fundingKey,validFunding} from './msa-inventory-funding.mjs';

// 3J-1 per-unit asset registry (SPEC-3J, K60-K64). Behind ABC_MSA_INVENTORY_UNITS.
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const validTag=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(value);
const validSerial=value=>value===null||(typeof value==='string'&&value.trim().length>0&&value.length<=80&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value));
const conditions=['good','damaged','maintenance'];
const registerFields=['itemId','locationId','tag','serial','condition','funding'];
const actionFields={move:['action','locationId'],condition:['action','condition'],retire:['action'],dispatch:['action','locationId'],receive:['action']};

function validateInput(key,value){
  if(key===undefined){
    coreMutationInput(value,registerFields);
    const {itemId,locationId,tag,serial=null,condition}=value;
    if(!validId(itemId)||!validId(locationId)||!validTag(tag)||!validSerial(serial)||!conditions.includes(condition)||
      value.expectedRevision!==0)fail(400,'Pendaftaran unit tidak valid.');
    checkFunding(value,true);
    return 'register';
  }
  const action=value?.action;
  if(!validId(key)||typeof action!=='string'||!Object.hasOwn(actionFields,action))fail(400,'Tindakan unit tidak valid.');
  coreMutationInput(value,actionFields[action]);
  if((['move','dispatch'].includes(action)&&!validId(value.locationId))||(action==='condition'&&!conditions.includes(value.condition)))fail(400,'Tindakan unit tidak valid.');
  return action;
}

function validateStored(row,org,key){
  if(row&&(row.id!==key||row.organizationId!==org||!validId(row.itemId)||!validId(row.locationId)||!validTag(row.tag)||
    !validSerial(row.serial)||!conditions.includes(row.condition)||(row.funding!==undefined&&!validFunding(row.funding,row.createdAt))||!['active','retired','lost'].includes(row.status)||!positive(row.revision)||
    (row.loanId!==undefined&&(!validId(row.loanId)||row.status!=='active'))||
    (row.transit!==undefined&&(!validId(row.transit?.locationId)||!validId(row.transit.senderUid)||row.status!=='active'||row.loanId!==undefined))))fail(409,'Data unit tidak konsisten.');
  return row;
}

const view=({id,organizationId,itemId,locationId,tag,serial,condition,status,loanId,transit,funding,revision,itemSnapshot,locationPath,createdAt,updatedAt})=>
  ({id,organizationId,itemId,locationId,tag,serial,condition,status,...(loanId?{loanId}:{}),...(transit?{transit}:{}),...(funding?{funding}:{}),revision,itemSnapshot,locationPath,createdAt,updatedAt});

export function createInventoryUnits({db,root,now,orgRef,enabled:stockEnabled,access,validateLocation,activePath}){
  function enabled(){
    stockEnabled();
    if(process.env.ABC_MSA_INVENTORY_UNITS!=='1')fail(503,'Registri unit aset uji tidak aktif.');
  }
  const units=org=>orgRef(org).collection('inventoryUnits');
  const marker=(org,id)=>orgRef(org).collection('inventoryStockPresence').doc('unit-'+id);
  async function activeLocation(tx,org,locationId){
    const row=(await tx.get(orgRef(org).collection('inventoryLocations').doc(locationId))).data();
    if(!row)fail(404,'Lokasi inventaris tidak ditemukan.');
    validateLocation(row,org,locationId);
    return activePath(tx,org,row);
  }
  async function mutate(actor,org,key,value){
    enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    const action=validateInput(key,value);
    const fingerprint=hash(JSON.stringify([org,key??null,action,value.itemId,value.locationId,value.tag,value.serial,value.condition,value.expectedRevision,value.reason,...fundingKey(value)]));
    return db.runTransaction(async tx=>{
      const at=now();
      // Read the unit's current location and this caller's receipt first so a destination custodian can act and retry (K63, K71).
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaInventoryUnitReceipts').doc(requestKey);
      const [storedSnap,priorSnap]=await Promise.all([key===undefined?undefined:tx.get(units(org).doc(key)),tx.get(receipt)]);
      const stored=storedSnap?.data(),prior=priorSnap.data();
      // 3J-3 (K71): dispatch needs the source and destination; receive needs the destination only.
      // After receive clears transit, authorize a matching replay against its received location even if the unit later travels again.
      const receivePlace=(prior?.fingerprint===fingerprint&&validId(prior.result?.locationId)?prior.result.locationId:undefined)??stored?.transit?.locationId??stored?.locationId;
      const places=[...new Set(action==='receive'?[receivePlace].filter(validId)
        :[key===undefined?value.locationId:stored?.locationId,['move','dispatch'].includes(action)?value.locationId:undefined].filter(validId))];
      const authorize=async()=>{
        enabled();
        if(!places.length)return access(tx,actor,org,at,null,'inventory:stock:read','inventory:stock:record');
        for(const place of places)await access(tx,actor,org,at,place,'inventory:stock:read','inventory:stock:record');
      };
      await authorize();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return prior.result;
      }
      const id=key??'unit-'+requestKey.slice(0,24);
      const ref=units(org).doc(id);
      const old=validateStored(key===undefined?(await tx.get(ref)).data():stored,org,id);
      const event={action,actorUid:actor.uid,at,reason:value.reason.trim()};
      let next,tagRef;
      if(action==='register'){
        if(old)fail(409,'Unit sudah ada.');
        const item=(await tx.get(orgRef(org).collection('inventoryItems').doc(value.itemId))).data();
        if(!item||item.organizationId!==org)fail(404,'Barang inventaris tidak ditemukan.');
        if(item.status!=='active'||item.type!=='durable'||item.tracking!=='individual')fail(409,'Unit hanya untuk barang tahan lama aktif yang dicatat per unit.');
        tagRef=orgRef(org).collection('inventoryUnitTags').doc(hash(value.tag.toLowerCase()));
        if((await tx.get(tagRef)).exists)fail(409,'Tag unit sudah dipakai di organisasi ini.');
        const locationPath=await activeLocation(tx,org,value.locationId);
        next={id,organizationId:org,itemId:value.itemId,locationId:value.locationId,tag:value.tag,serial:value.serial?.trim()??null,
          condition:value.condition,...(value.funding?{funding:value.funding}:{}),status:'active',itemSnapshot:{name:item.name,unit:item.unit},locationPath,createdAt:at};
        Object.assign(event,{locationId:next.locationId,condition:next.condition,tag:next.tag});
      }else{
        if(!old)fail(404,'Unit tidak ditemukan.');
        if(old.revision!==value.expectedRevision)fail(409,'Unit sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(old.status!=='active')fail(409,'Unit sudah dipensiunkan atau hilang.');
        if(old.loanId)fail(409,'Unit sedang dipinjam.');
        if(old.transit&&action!=='receive')fail(409,'Unit sedang dalam perjalanan.');
        next={...old};
        if(action==='dispatch'){
          if(value.locationId===old.locationId)fail(409,'Unit sudah berada di lokasi itu.');
          next.transit={locationId:value.locationId,locationPath:await activeLocation(tx,org,value.locationId),senderUid:actor.uid,at};
          Object.assign(event,{fromLocationId:old.locationId,locationId:value.locationId,locationPath:next.transit.locationPath});
        }else if(action==='receive'){
          if(!old.transit)fail(409,'Unit tidak sedang dalam perjalanan.');
          if(old.transit.senderUid===actor.uid)fail(403,'Penerima harus berbeda dari pengirim.');
          next.locationPath=await activeLocation(tx,org,old.transit.locationId);
          next.locationId=old.transit.locationId;
          delete next.transit;
          Object.assign(event,{fromLocationId:old.locationId,fromPath:old.locationPath,locationId:next.locationId,locationPath:next.locationPath});
        }else if(action==='move'){
          if(value.locationId===old.locationId)fail(409,'Unit sudah berada di lokasi itu.');
          next.locationPath=await activeLocation(tx,org,value.locationId);
          next.locationId=value.locationId;
          Object.assign(event,{fromLocationId:old.locationId,fromPath:old.locationPath,locationId:next.locationId,locationPath:next.locationPath});
        }else if(action==='condition'){
          if(value.condition===old.condition)fail(409,'Kondisi unit tidak berubah.');
          next.condition=value.condition;
          Object.assign(event,{fromCondition:old.condition,condition:next.condition});
        }else next.status='retired';
      }
      next.revision=value.expectedRevision+1;
      next.updatedAt=at;
      if(!positive(next.revision))fail(409,'Batas revisi unit tercapai.');
      await authorize();
      const result={id,revision:next.revision,status:next.status,condition:next.condition,locationId:next.locationId};
      if(tagRef)tx.create(tagRef,{unitId:id,tag:next.tag});
      if(next.status==='active')tx.set(marker(org,id),{itemId:next.itemId,locationId:next.locationId,unitId:id});
      else tx.delete(marker(org,id));
      // An incoming unit also keeps its destination from being archived while in transit.
      const incoming=orgRef(org).collection('inventoryStockPresence').doc('unit-'+id+'-in');
      if(next.transit)tx.set(incoming,{itemId:next.itemId,locationId:next.transit.locationId,unitId:id});
      else if(old?.transit)tx.delete(incoming);
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{...event,revision:next.revision,status:next.status});
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }

  async function list(actor,org,filter={}){
    enabled();
    const {unitId,itemId,locationId,toLocationId,cursor,limit='50'}=filter;
    const scopes=[unitId,itemId,locationId,toLocationId].filter(value=>value!==undefined);
    if(!validId(org)||scopes.length!==1||!scopes.every(validId)||(cursor!==undefined&&!validId(cursor))||
      typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100)fail(400,'Filter unit tidak valid.');
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      const place=locationId??toLocationId??(unitId?(await tx.get(units(org).doc(unitId))).data()?.locationId:undefined);
      const authorize=()=>access(tx,actor,org,at,validId(place)?place:null,'inventory:stock:read');
      await authorize();
      let collection=units(org),unit;
      if(unitId){
        const ref=collection.doc(unitId);
        unit=validateStored((await tx.get(ref)).data(),org,unitId);
        if(!unit)fail(404,'Unit tidak ditemukan.');
        collection=ref.collection('history');
      }
      let query=unit?collection.orderBy('revision','desc'):collection.where(itemId?'itemId':toLocationId?'transit.locationId':'locationId','==',itemId??toLocationId??locationId).orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        const anchor=await tx.get(collection.doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman unit tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1));
      const docs=page.docs.slice(0,size);
      enabled();
      await authorize();
      const nextCursor=page.size>size?docs.at(-1).id:null;
      if(unit)return {unit:view(unit),history:docs.map(doc=>doc.data()),nextCursor};
      return {units:docs.map(doc=>view(validateStored(doc.data(),org,doc.id))),nextCursor};
    });
  }
  // 3J-2 (K65-K68): read phase for a per-unit loan step inside the loan transaction; returns a write closure.
  // action request/approve: units exist, are active and at the loan location; checkout: also free and in good condition;
  // return: results {unitId: good|damaged|lost} for units out on this loan.
  async function planLoan(tx,org,{itemId,locationId,unitIds,loanId,action,results,actorUid,at,reason}){
    enabled();
    const item=(await tx.get(orgRef(org).collection('inventoryItems').doc(itemId))).data();
    if(action!=='return'&&(!item||item.organizationId!==org||item.status!=='active'||item.type!=='durable'||item.tracking!=='individual'))fail(409,'Unit hanya untuk barang tahan lama aktif yang dicatat per unit.');
    if(action!=='return')await activeLocation(tx,org,locationId);
    const ids=action==='return'?Object.keys(results):unitIds;
    const refs=ids.map(id=>units(org).doc(id)),rows=(await tx.getAll(...refs)).map((doc,i)=>validateStored(doc.data(),org,ids[i]));
    rows.forEach(row=>{
      if(!row||row.itemId!==itemId)fail(404,'Unit tidak ditemukan untuk barang ini.');
      if(action==='return'){if(row.loanId!==loanId)fail(409,'Unit tidak sedang dipinjam lewat peminjaman ini.');return;}
      if(row.status!=='active'||row.locationId!==locationId)fail(409,'Unit tidak aktif atau tidak berada di lokasi peminjaman.');
      if(action==='checkout'&&(row.loanId||row.transit||row.condition!=='good'))fail(409,'Unit sedang dipinjam, dalam perjalanan, atau tidak dalam kondisi baik.');
    });
    return {rows,write(){
      if(action!=='checkout'&&action!=='return')return;
      rows.forEach((row,i)=>{
        const next={...row,revision:row.revision+1,updatedAt:at},event={action:'loan-'+action,actorUid,at,reason,loanId};
        if(action==='checkout')next.loanId=loanId;
        else{
          delete next.loanId;
          const outcome=results[row.id];
          if(outcome==='lost'){next.status='lost';tx.delete(marker(org,row.id));}
          else next.condition=outcome;
          Object.assign(event,{outcome,fromCondition:row.condition});
        }
        tx.set(refs[i],next);
        tx.create(refs[i].collection('history').doc(String(next.revision)),{...event,revision:next.revision,status:next.status,condition:next.condition});
      });
    }};
  }
  return {enabled,list,planLoan,create:(actor,org,value)=>mutate(actor,org,undefined,value),save:mutate};
}

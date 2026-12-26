import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {coreMutationInput} from './msa-core.mjs';

const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const nonNegative=value=>Number.isSafeInteger(value)&&value>=0;
// The month/day ranges keep toISOString from throwing (500) on values such as 2026-13-01.
const isoDate=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const requestFields=['itemId','locationId','quantity','dueOn','eventId','unitIds'];
const actionFields={approve:['action'],reject:['action'],cancel:['action'],checkout:['action'],return:['action','good','damaged','lost','unitResults']};
// action → [allowed from-statuses, next status]; return picks its status from the remaining quantity.
const transitions={approve:[['requested'],'approved'],reject:[['requested'],'rejected'],cancel:[['requested','approved'],'cancelled'],
  checkout:[['approved'],'checked_out'],return:[['checked_out'],null]};
const statuses=['requested','approved','rejected','cancelled','checked_out','closed'];
const readPermissions=['inventory:stock:read','inventory:loans:read'];
const actionPermissions={request:['inventory:loans:request'],cancel:['inventory:loans:request'],approve:['inventory:loans:approve'],
  reject:['inventory:loans:approve'],checkout:['inventory:loans:release','inventory:stock:record'],return:['inventory:loans:release','inventory:stock:record']};

const jakartaDate=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);

function validateInput(key,value){
  if(key===undefined){
    coreMutationInput(value,requestFields);
    const {itemId,locationId,quantity,dueOn,eventId}=value;
    if(!validId(itemId)||!validId(locationId)||!positive(quantity)||!isoDate(dueOn)||(eventId!==undefined&&!validId(eventId))||
      value.expectedRevision!==0)fail(400,'Permintaan peminjaman tidak valid.');
    // 3J-2 (K65): a per-unit loan names 1-20 distinct units; the quantity is the number of units.
    const units=value.unitIds;
    if(units!==undefined&&(!Array.isArray(units)||units.length<1||units.length>20||!units.every(validId)||
      new Set(units).size!==units.length||quantity!==units.length))fail(400,'Pilih unit yang dipinjam (1–20 unit berbeda).');
    return 'request';
  }
  const action=value?.action;
  if(!validId(key)||typeof action!=='string'||!Object.hasOwn(actionFields,action))fail(400,'Tindakan peminjaman tidak valid.');
  coreMutationInput(value,actionFields[action]);
  if(action==='return'&&(![value.good,value.damaged,value.lost].every(nonNegative)||value.good+value.damaged+value.lost<1)){
    fail(400,'Isi jumlah kembali baik, rusak dan hilang (bilangan bulat, minimal satu).');
  }
  // K67: per-unit results must match the counts.
  const results=value.unitResults;
  if(action==='return'&&results!==undefined){
    const outcomes=results&&typeof results==='object'&&!Array.isArray(results)?Object.entries(results):null;
    if(!outcomes||!outcomes.length||outcomes.length>20||!outcomes.every(([k,v])=>validId(k)&&['good','damaged','lost'].includes(v))||
      ['good','damaged','lost'].some(kind=>outcomes.filter(([,v])=>v===kind).length!==value[kind]))fail(400,'Hasil pemeriksaan per unit tidak sesuai jumlah.');
  }
  return action;
}

function validateStored(row,org,key){
  if(row&&(row.id!==key||row.organizationId!==org||!validId(row.itemId)||!validId(row.locationId)||!positive(row.quantity)||
    !statuses.includes(row.status)||!positive(row.revision)||!validId(row.borrowerUid)||
    ![row.good,row.damaged,row.lost].every(nonNegative)||row.good+row.damaged+row.lost>row.quantity||
    (row.status==='closed')!==(row.good+row.damaged+row.lost===row.quantity&&!!row.checkedOutAt)||
    (row.unitIds!==undefined&&(!Array.isArray(row.unitIds)||row.unitIds.length!==row.quantity||!row.unitIds.every(validId)))))fail(409,'Data peminjaman tidak konsisten.');
  return row;
}

export function createInventoryLoans({db,root,now,orgRef,enabled:stockEnabled,access,activePair,appendMovement,units}){
  function enabled(){
    stockEnabled();
    if(process.env.ABC_MSA_INVENTORY_LOANS!=='1')fail(503,'Peminjaman inventaris uji tidak aktif.');
  }
  const loans=org=>orgRef(org).collection('inventoryLoans');
  async function mutate(actor,org,key,value){
    enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    const action=validateInput(key,value);
    const fingerprint=hash(JSON.stringify([org,key??null,action,...requestFields.map(field=>value[field]),
      value.good,value.damaged,value.lost,value.unitResults,value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      const permissions=[...readPermissions,...actionPermissions[action]];
      // Read the loan's location before authorizing so a custodian of that location can release it (K46).
      const place=key===undefined?value.locationId:(await tx.get(loans(org).doc(key))).data()?.locationId;
      const authorize=()=>{enabled();return access(tx,actor,org,at,validId(place)?place:null,...permissions);};
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaInventoryLoanReceipts').doc(requestKey);
      const prior=(await tx.get(receipt)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return prior.result;
      }
      const id=key??'loan-'+requestKey.slice(0,24);
      const ref=loans(org).doc(id);
      const old=validateStored((await tx.get(ref)).data(),org,id);
      let next;
      if(action==='request'){
        if(old)fail(409,'Peminjaman sudah ada.');
        const {itemId,locationId,quantity,dueOn,eventId}=value;
        // After the receipt check: a repeated request that was saved yesterday still gets its answer.
        if(dueOn<jakartaDate(at))fail(400,'Tanggal kembali sudah lewat. Pilih hari ini atau sesudahnya.');
        next={id,organizationId:org,itemId,locationId,quantity,dueOn,...(eventId?{eventId}:{}),...(value.unitIds?{unitIds:[...value.unitIds].sort()}:{}),status:'requested',
          borrowerUid:actor.uid,good:0,damaged:0,lost:0,createdAt:at};
      }else{
        if(!old)fail(404,'Peminjaman tidak ditemukan.');
        if(old.revision!==value.expectedRevision)fail(409,'Peminjaman sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(!transitions[action][0].includes(old.status))fail(409,'Tindakan tidak sesuai dengan status peminjaman.');
        // Separation of duties: the borrower never approves, releases or inspects their own loan; only they may cancel it.
        if(action==='cancel'?old.borrowerUid!==actor.uid:old.borrowerUid===actor.uid){
          fail(403,action==='cancel'?'Hanya peminjam yang dapat membatalkan.':'Pemeriksa harus berbeda dari peminjam.');
        }
        if(action==='return'&&value.good+value.damaged+value.lost>old.quantity-old.good-old.damaged-old.lost){
          fail(409,'Jumlah melebihi barang yang masih dipinjam.');
        }
        next={...old};
      }
      // Item must be an active, quantity-tracked durable without batches; the location path must be active.
      // Reject and cancel stay possible after an item or location is archived.
      // 3J-2: a per-unit loan validates its units instead of the quantity ledger and writes no stock movement (K66).
      const unitLoan=Array.isArray(next.unitIds);
      if(!unitLoan&&value.unitResults!==undefined)fail(400,'Peminjaman ini tidak dicatat per unit.');
      if(unitLoan&&action==='return'){
        if(value.unitResults===undefined)fail(400,'Isi hasil pemeriksaan untuk setiap unit yang kembali.');
        if(Object.keys(value.unitResults).some(unitId=>!next.unitIds.includes(unitId)))fail(409,'Unit tidak termasuk peminjaman ini.');
      }
      const skip=action==='reject'||action==='cancel';
      const unitPlan=unitLoan&&!skip?await units.planLoan(tx,org,{itemId:next.itemId,locationId:next.locationId,unitIds:next.unitIds,loanId:id,
        action,results:value.unitResults,actorUid:actor.uid,at,reason:value.reason.trim()}):null;
      // Snapshot the tags at request time and keep the per-unit outcomes, so the loan shows which units are still out.
      if(unitPlan&&action==='request')next.unitTags=Object.fromEntries(unitPlan.rows.map(row=>[row.id,row.tag]));
      if(unitPlan&&action==='return')next.unitResults={...(old.unitResults??{}),...value.unitResults};
      const pair=skip||unitLoan?null:await activePair(tx,org,next.itemId,next.locationId);
      if(pair&&(pair.expiryTracked||pair.itemType!=='durable'))fail(409,'Peminjaman hanya untuk barang tahan lama tanpa batch.');
      next.revision=value.expectedRevision+1;
      next.updatedAt=at;
      const event={action,revision:next.revision,actorUid:actor.uid,at,reason:value.reason.trim()};
      let movement=null;
      if(action==='checkout'||action==='return'){
        const back=action==='return'?value.good+value.damaged:0;
        if(action==='checkout'){
          next.releaserUid=actor.uid;
          next.checkedOutAt=at;
          next.status='checked_out';
        }else{
          Object.assign(event,{good:value.good,damaged:value.damaged,lost:value.lost});
          next.good+=value.good;next.damaged+=value.damaged;next.lost+=value.lost;
          next.inspectorUid=actor.uid;
          next.lastReturnedAt=at;
          next.status=next.good+next.damaged+next.lost===next.quantity?'closed':'checked_out';
        }
        const quantity=action==='checkout'?next.quantity:back;
        if(unitLoan){await authorize();unitPlan.write();}
        else if(quantity>0){
          movement=await appendMovement(tx,actor,org,at,{itemId:next.itemId,locationId:next.locationId,
            direction:action==='checkout'?'out':'in',quantity,acquisitionSource:null,loanId:id,reason:event.reason},pair,authorize);
          event.movementId=movement.id;
        }else await authorize();
      }else{
        if(action==='approve'||action==='reject')next.approverUid=actor.uid;
        if(action!=='request')next.status=transitions[action][1];
        await authorize();
      }
      // Items out on loan keep the item and location from being archived, even when the shelf balance is zero.
      const marker=orgRef(org).collection('inventoryStockPresence').doc('loan-'+id);
      if(next.status==='checked_out')tx.set(marker,{itemId:next.itemId,locationId:next.locationId,loanId:id});
      else if(action==='return')tx.delete(marker);
      const result={id,revision:next.revision,status:next.status,outstanding:next.status==='checked_out'?next.quantity-next.good-next.damaged-next.lost:0};
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{...event,status:next.status});
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }

  async function list(actor,org,filter={}){
    enabled();
    const {loanId,itemId,locationId,cursor,limit='50'}=filter;
    if(!validId(org)||(loanId!==undefined&&!validId(loanId))||(itemId!==undefined&&!validId(itemId))||(loanId&&itemId)||
      (locationId!==undefined&&(!validId(locationId)||loanId!==undefined||itemId!==undefined))||
      (cursor!==undefined&&!validId(cursor))||typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100){
      fail(400,'Filter peminjaman tidak valid.');
    }
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      // itemId lists reveal "last used by" across locations, so they stay organization-scoped.
      const place=locationId??(loanId?(await tx.get(loans(org).doc(loanId))).data()?.locationId:undefined);
      const authorize=()=>access(tx,actor,org,at,validId(place)?place:null,...readPermissions);
      await authorize();
      let collection=loans(org),loan;
      if(loanId){
        const ref=collection.doc(loanId);
        loan=validateStored((await tx.get(ref)).data(),org,loanId);
        if(!loan)fail(404,'Peminjaman tidak ditemukan.');
        collection=ref.collection('history');
      }
      let query=loan?collection.orderBy('revision','desc'):collection.orderBy(FieldPath.documentId());
      if(itemId)query=collection.where('itemId','==',itemId).orderBy(FieldPath.documentId());
      if(locationId)query=collection.where('locationId','==',locationId).orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        const anchor=await tx.get(collection.doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman peminjaman tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1));
      const docs=page.docs.slice(0,size);
      let lastUsedBy;
      if(itemId){
        // "Last used by" comes only from verified returns (an inspector recorded the return), never from requests.
        const verified=await tx.get(collection.where('itemId','==',itemId).where('status','==','closed'));
        const last=verified.docs.map(doc=>doc.data()).sort((a,b)=>b.lastReturnedAt-a.lastReturnedAt)[0];
        lastUsedBy=last?{uid:last.borrowerUid,loanId:last.id,returnedAt:last.lastReturnedAt}:null;
      }
      enabled();
      await authorize();
      const nextCursor=page.size>size?docs.at(-1).id:null;
      if(loan)return {loan,history:docs.map(doc=>doc.data()),nextCursor};
      return {loans:docs.map(doc=>validateStored(doc.data(),org,doc.id)),...(itemId?{lastUsedBy}:{}),nextCursor};
    });
  }
  return {enabled,list,create:(actor,org,value)=>mutate(actor,org,undefined,value),save:mutate};
}

import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';
import {LEGAL_ENTITIES,checkEntity,entitiesEnabled,entityKey,entityOf,storedEntityValid} from './msa-finance-entities.mjs';

// 4A purchase receipts (nota): status workflow and follow-up counts. Amounts are whole rupiah; the server computes the total.
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const text=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
// The month/day ranges keep toISOString from throwing (500) on values such as 2026-13-01.
const isoDate=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const jakartaDate=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);
const intIn=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const fields=['vendor','purchaseDate','category','lines','eventId','notes','proof'];
const actionFields={edit:['action',...fields,'legalEntity'],'request-info':['action'],forward:['action'],approve:['action'],reject:['action'],reconcile:['action','reconcileRef']};
const transitions={edit:[['submitted','missing_info'],'submitted'],'request-info':[['submitted'],'missing_info'],forward:[['submitted'],'pending_verification'],
  approve:[['pending_verification'],'approved'],reject:[['pending_verification'],'rejected'],reconcile:[['approved'],'reconciled']};
const permissionFor={create:'finance:receipts:submit',edit:'finance:receipts:submit','request-info':'finance:receipts:review',forward:'finance:receipts:review',
  approve:'finance:receipts:approve',reject:'finance:receipts:approve',reconcile:'finance:receipts:review'};
const statuses=['submitted','missing_info','pending_verification','approved','rejected','reconciled'];
const denied=()=>fail(403,'Akses nota pembelian ditolak.');

// Returns normalized fields with the server-computed total, or null when invalid.
function receiptFields(value,today){
  const {vendor,purchaseDate,category,lines,eventId,notes='',proof}=value;
  if(!text(vendor,1,120)||!isoDate(purchaseDate)||purchaseDate>today||!text(category,1,60)||!text(notes,0,1000)||!['kept','missing'].includes(proof)||
    (eventId!==undefined&&!validId(eventId))||!Array.isArray(lines)||lines.length<1||lines.length>50)return null;
  const clean=[];let total=0;
  for(const line of lines){
    if(!line||typeof line!=='object'||Array.isArray(line)||Object.keys(line).some(key=>!['description','quantity','unitPrice','itemId'].includes(key))||
      !text(line.description,1,120)||!intIn(line.quantity,1,100000)||!intIn(line.unitPrice,0,1000000000)||(line.itemId!==undefined&&!validId(line.itemId)))return null;
    total+=line.quantity*line.unitPrice;
    clean.push({description:line.description.trim(),quantity:line.quantity,unitPrice:line.unitPrice,...(line.itemId?{itemId:line.itemId}:{})});
  }
  if(!Number.isSafeInteger(total))return null;
  return {vendor:vendor.trim(),purchaseDate,category:category.trim(),lines:clean,...(eventId?{eventId}:{}),notes:notes.trim(),proof,total};
}

function stored(row,org,key){
  if(row&&(row.id!==key||row.organizationId!==org||!statuses.includes(row.status)||!Number.isSafeInteger(row.revision)||row.revision<1||
    !validId(row.purchaserUid)||!storedEntityValid(row)||!Array.isArray(row.lines)||!Number.isSafeInteger(row.total)||
    row.total!==row.lines.reduce((sum,line)=>sum+line.quantity*line.unitPrice,0)))fail(409,'Data nota tidak konsisten.');
  return row;
}

export function createMsaFinanceReceipts({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const providerCheck=authProvider(auth);
  const receipts=org=>root.collection('msaCoreOrganizations').doc(org).collection('financeReceipts');
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_FINANCE_RECEIPTS!=='1'||!m3Enabled(root))fail(503,'Nota pembelian uji tidak aktif.');
    core.enabled();
  };
  async function access(tx,actor,org,at,...permissions){
    enabled();
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
    if(o?.id!==org||o.status!=='active'||permissions.some(permission=>!evaluate({...input,permission}).allowed))denied();
  }
  async function mutate(actor,org,key,value){
    enabled();
    if(!validId(org)||(key!==undefined&&!validId(key)))fail(400,'ID nota tidak valid.');
    const action=key===undefined?'create':value?.action;
    if(key!==undefined&&(typeof action!=='string'||!Object.hasOwn(actionFields,action)))fail(400,'Tindakan nota tidak valid.');
    coreMutationInput(value,key===undefined?[...fields,'legalEntity']:actionFields[action]);
    if(action==='create'&&value.expectedRevision!==0)fail(400,'Nota baru memakai revisi 0.');
    if(action==='reconcile'&&!text(value.reconcileRef,1,120))fail(400,'Isi referensi pembayaran (1–120 karakter).');
    const fingerprint=hash(JSON.stringify([org,key??null,action,fields.map(field=>value[field]),value.reconcileRef,value.expectedRevision,value.reason,...entityKey(value)]));
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,at,'finance:receipts:read',permissionFor[action]);
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaFinanceReceiptReceipts').doc(requestKey);
      const prior=(await tx.get(receipt)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return prior.result;
      }
      // After the replay check, so a retry still replays when the flag changed in between.
      if(action==='create'||action==='edit')checkEntity(value,true);
      const id=key??'receipt-'+requestKey.slice(0,24);
      const ref=receipts(org).doc(id);
      const old=stored((await tx.get(ref)).data(),org,id);
      let next,before=null;
      if(action==='create'){
        if(old)fail(409,'Nota sudah ada.');
      }else{
        if(!old)fail(404,'Nota tidak ditemukan.');
        if(old.revision!==value.expectedRevision)fail(409,'Nota sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(!transitions[action][0].includes(old.status))fail(409,'Tindakan tidak sesuai dengan status nota.');
        if(action==='edit'&&old.purchaserUid!==actor.uid)fail(403,'Hanya pembeli yang dapat mengubah nota.');
        if((action==='approve'||action==='reject')&&old.purchaserUid===actor.uid)fail(403,'Penyetuju harus berbeda dari pembeli.');
        // An approved receipt cannot be edited, and new funds carry a legal entity: approving one without it would leave it unpayable.
        // Forward stops first (the reviewer can still request information); approve is the backstop for receipts forwarded before the flag.
        if(action==='forward'&&entitiesEnabled()&&!old.legalEntity)fail(409,'Nota belum punya badan hukum. Minta kelengkapan data agar pembeli memilih badan hukum.');
        if(action==='approve'&&entitiesEnabled()&&!old.legalEntity)fail(409,'Nota belum punya badan hukum. Tolak nota ini agar pembeli mengajukan ulang dengan badan hukum.');
      }
      if(action==='create'||action==='edit'){
        const clean=receiptFields(value,jakartaDate(at));
        if(!clean)fail(400,'Data nota tidak valid. Periksa penjual, tanggal (tidak di masa depan), kategori, baris barang dan bukti.');
        before=old??null;
        // An edit with the flag off keeps the legal entity already recorded.
        const legalEntity=value.legalEntity??old?.legalEntity;
        next={id,organizationId:org,...clean,...(legalEntity?{legalEntity}:{}),status:'submitted',purchaserUid:old?.purchaserUid??actor.uid,createdAt:old?.createdAt??at};
      }else{
        next={...old,status:transitions[action][1]};
        if(action==='approve'||action==='reject')next.deciderUid=actor.uid;
        if(action==='forward'||action==='request-info')next.reviewerUid=actor.uid;
        if(action==='reconcile')Object.assign(next,{reconcileRef:value.reconcileRef.trim(),reconcilerUid:actor.uid,reconciledAt:at});
      }
      next.revision=value.expectedRevision+1;
      next.updatedAt=at;
      await authorize();
      const result={id,revision:next.revision,status:next.status,total:next.total};
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{action,revision:next.revision,actorUid:actor.uid,at,reason:value.reason.trim(),
        status:next.status,...(before?{previous:before}:{})});
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  async function list(actor,org,filter={}){
    enabled();
    const {receiptId,status,legalEntity,cursor,limit='50'}=filter;
    if(legalEntity!==undefined&&!entitiesEnabled())fail(400,'Pemisahan keuangan per badan hukum belum aktif.');
    // O3: legalEntity filter stays single-field (mutually exclusive with status and receiptId) so no composite index is required.
    const scopeCount=[receiptId,status,legalEntity].filter(value=>value!==undefined).length;
    if(!validId(org)||(receiptId!==undefined&&!validId(receiptId))||(status!==undefined&&!statuses.includes(status))||
      (legalEntity!==undefined&&!LEGAL_ENTITIES.includes(legalEntity))||scopeCount>1||
      (cursor!==undefined&&!validId(cursor))||typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100){
      fail(400,'Filter nota tidak valid.');
    }
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'finance:receipts:read');
      let collection=receipts(org),row;
      if(receiptId){
        const ref=collection.doc(receiptId);
        row=stored((await tx.get(ref)).data(),org,receiptId);
        if(!row)fail(404,'Nota tidak ditemukan.');
        collection=ref.collection('history');
      }
      let query=row?collection.orderBy('revision','desc'):status?collection.where('status','==',status).orderBy(FieldPath.documentId()):legalEntity?collection.where('legalEntity','==',legalEntity).orderBy(FieldPath.documentId()):collection.orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        const anchor=await tx.get(collection.doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman nota tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1));
      const docs=page.docs.slice(0,size);
      let followUp;
      if(!row){
        // shortcut: counts read every receipt of the organization; switch to count() aggregation or counters when volume grows.
        const everything=(await tx.get(receipts(org))).docs.map(doc=>doc.data());
        const count=predicate=>everything.filter(predicate).length;
        followUp={submitted:count(r=>r.status==='submitted'),missingInfo:count(r=>r.status==='missing_info'),pendingVerification:count(r=>r.status==='pending_verification'),
          approvedUnreconciled:count(r=>r.status==='approved'),missingProof:count(r=>r.proof==='missing'&&r.status!=='rejected')};
      }
      await access(tx,actor,org,at,'finance:receipts:read');
      const nextCursor=page.size>size?docs.at(-1).id:null;
      if(row)return {receipt:row,history:docs.map(doc=>doc.data()),nextCursor};
      return {receipts:docs.map(doc=>stored(doc.data(),org,doc.id)),followUp,legalEntities:entitiesEnabled(),nextCursor};
    });
  }
  // 5A: month counts for the organization report (no rows, vendors or purchasers). Own read permission or reports:organization:read (D4).
  async function aggregate(actor,org,filter={}){
    enabled();
    if(!validId(org)||Object.keys(filter).length!==1||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Bulan laporan tidak valid.');
    const {month}=filter;
    return db.runTransaction(async tx=>{
      const at=now(),check=async()=>{try{await access(tx,actor,org,at,'finance:receipts:read');}catch(e){if(e.status!==403)throw e;await access(tx,actor,org,at,'reports:organization:read');}};
      await check();
      // shortcut: at most 2000 receipts per month; add a monthly projection past that.
      const page=await tx.get(receipts(org).where('purchaseDate','>=',month+'-01').where('purchaseDate','<=',month+'-31').limit(2001));
      if(page.size>2000)fail(409,'Data terlalu banyak untuk laporan satu bulan.');
      const rows=page.docs.map(doc=>stored(doc.data(),org,doc.id));
      await check();
      const totals=list=>{const approved=list.filter(r=>r.status==='approved'||r.status==='reconciled');return {approved:approved.length,approvedTotal:approved.reduce((sum,r)=>sum+r.total,0),
        waiting:list.filter(r=>['submitted','missing_info','pending_verification'].includes(r.status)).length,rejected:list.filter(r=>r.status==='rejected').length};};
      // Paket 2: the same totals per legal entity; the UI never adds entities together.
      if(!entitiesEnabled())return totals(rows);
      const byEntity={};for(const r of rows)(byEntity[entityOf(r)]??=[]).push(r);
      return {...totals(rows),byEntity:Object.fromEntries(Object.entries(byEntity).map(([k,list])=>[k,totals(list)]))};
    });
  }
  return {enabled,list,aggregate,create:(actor,org,value)=>mutate(actor,org,undefined,value),save:mutate};
}

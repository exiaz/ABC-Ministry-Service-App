import {fail,hash} from './msa-accounts.mjs';
import {evaluate,custodianEnabled} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';
import {createInventoryTransfers} from './msa-inventory-transfers.mjs';
import {createInventoryCounts} from './msa-inventory-counts.mjs';
import {createInventoryLoans} from './msa-inventory-loans.mjs';
import {createInventoryUnits} from './msa-inventory-units.mjs';
import {checkFunding,fundingEnabled,fundingKey,validFunding} from './msa-inventory-funding.mjs';

const levels=['building','floor','room','rack'];
const fields=['itemId','locationId','direction','quantity','acquisitionSource','batch','batchId','purpose','fefoException','donorCategory','funding'];
// P5 (a), user decision 17 Dec 2026: a donated receipt may carry a donor category only; never a donor name or contact.
export const DONOR_CATEGORIES=['individual','church','institution','business','unrecorded'];
const donorsEnabled=()=>process.env.ABC_MSA_INVENTORY_DONORS==='1';
const DAY=86400000,EXPIRY_WARNING_DAYS=30;
// The month/day ranges keep toISOString from throwing (500) on values such as 2026-13-01.
const isoDate=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const jakartaDate=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);
const daysBetween=(from,to)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/DAY);
// FEFO order: earliest expiry first, then lot code, then id, so ties are deterministic.
const fefo=(a,b)=>a.expiresOn.localeCompare(b.expiresOn)||a.code.localeCompare(b.code)||a.batchId.localeCompare(b.batchId);
const sources=['purchased','donated','transferred','other'];
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const balanceValid=value=>Number.isSafeInteger(value)&&value>=0;
const nameValid=value=>typeof value==='string'&&value.trim().length>0&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
const revisionId=revision=>String(revision).padStart(16,'0');
const denied=()=>fail(403,'Akses stok inventaris ditolak.');

// Monthly report bucket of one movement: [group, key]. Shared by the per-pair and the organization-wide report (5A-1b).
const RECEIVED=['purchased','donated','transferred'],ISSUED=['distribute','dispose'];
function movementKind(row){
  if(row.direction==='in'){
    if(row.countId)return ['adjustments','in'];
    if(row.loanId)return ['loanReturns',null];
    return ['received',RECEIVED.includes(row.acquisitionSource)?row.acquisitionSource:'other'];
  }
  if(row.countId)return ['adjustments','out'];
  if(row.loanId)return ['issued','loan'];
  if(row.transferId)return ['issued','transfer'];
  return ['issued',ISSUED.includes(row.purpose)?row.purpose:'other'];
}
function storedMovement(doc,org,itemId,locationId){
  const row=doc?.data();
  if(row&&(row.organizationId!==org||row.itemId!==itemId||row.locationId!==locationId||
    !positive(row.revision)||row.id!==doc.id||doc.id!==revisionId(row.revision)||
    !positive(row.quantity)||!balanceValid(row.balance))){
    fail(409,'Riwayat stok inventaris tidak konsisten.');
  }
  return row;
}

const batchFields=['batchId','batchCode','expiresOn','purpose','fefoException','recommendedBatchId'];
const view=({id,organizationId,itemId,locationId,direction,quantity,acquisitionSource,balance,revision,itemSnapshot,locationPath,reason,at,transferId,countId,loanId,donorCategory,funding,...rest})=>({
  ...(transferId?{transferId}:{}),...(donorCategory?{donorCategory}:{}),...(funding?{funding}:{}),...(countId?{countId}:{}),...(loanId?{loanId}:{}),
  ...Object.fromEntries(batchFields.filter(key=>rest[key]!==undefined).map(key=>[key,rest[key]])),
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
  // locationId lets a location-scoped custodian assignment (K19) authorize; null means organization scope only.
  async function accessAt(tx,actor,org,at,locationId,...permissions){
    enabled();
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
    if(o?.id!==org||o.status!=='active')denied();
    const place=id(locationId)&&custodianEnabled()?await custodyResource(tx,org,o,locationId):null;
    if(permissions.some(permission=>!evaluate({...input,permission}).allowed&&!(place&&evaluate({...input,resource:place,permission}).allowed)))denied();
  }
  const access=(tx,actor,org,at,...permissions)=>accessAt(tx,actor,org,at,null,...permissions);
  // Inactive or inconsistent hierarchies give no location resource, so custody fails closed with 403.
  async function custodyResource(tx,org,o,locationId){
    try{
      const row=(await tx.get(orgRef(org).collection('inventoryLocations').doc(locationId))).data();
      validateLocation(row,org,locationId);
      const path=await activePath(tx,org,row);
      return {type:'location',id:locationId,organizationId:org,organization:o,
        location:{id:locationId,organizationId:org,status:'active',ancestorIds:path.slice(0,-1).map(step=>step.id)}};
    }catch{return null;}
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
    return {itemSnapshot:{name:item.name,unit:item.unit},locationPath:await activePath(tx,org,location),expiryTracked:item.expiryTracked===true,itemType:item.type};
  }
  async function readLedger(tx,org,itemId,locationId){
    const previous=storedMovement((await tx.get(ledger(org,itemId,locationId).latest.limit(1))).docs[0],org,itemId,locationId);
    return {balance:previous?.balance??0,revision:previous?.revision??0};
  }
  // Read phase only: returns write(actor,at) for the caller to run after every read in the transaction.
  // previous (optional): the ledger head after earlier planned movements of the same pair in this transaction (3F-2 K55 chaining).
  async function planMovement(tx,org,value,snapshot,previous){
    const {itemId,locationId,direction,quantity,acquisitionSource,transferId,countId,loanId,expectedRevision,batchFields:batch}=value;
    const {collection,presence}=ledger(org,itemId,locationId);
    previous??=await readLedger(tx,org,itemId,locationId);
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
        acquisitionSource:acquisitionSource??null,balance,revision,itemSnapshot:snapshot.itemSnapshot,locationPath:snapshot.locationPath,
        ...(transferId?{transferId}:{}),...(countId?{countId}:{}),...(loanId?{loanId}:{}),...(batch??{}),...(value.donorCategory?{donorCategory:value.donorCategory}:{}),...(value.funding?{funding:value.funding}:{}),actorUid:actor.uid,at,reason:value.reason.trim()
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
  const batchBalances=org=>orgRef(org).collection('inventoryBatchBalances');
  const batchKey=(itemId,locationId,batchId)=>hash(JSON.stringify([itemId,locationId,batchId]));
  // Batch balances are a per-batch projection of the movement ledger, written in the same transaction as each movement.
  async function pairBatches(tx,org,itemId,locationId){
    const page=await tx.get(batchBalances(org).where('itemId','==',itemId).where('locationId','==',locationId));
    // shortcut: reads every batch of one pair; add a composite index and paging if a pair holds hundreds of batches.
    return page.docs.map(doc=>doc.data()).filter(row=>row.balance>0).sort(fefo);
  }
  function batchView(rows,at){
    const today=jakartaDate(at),eligible=rows.find(row=>row.expiresOn>=today);
    return rows.map(row=>{
      const daysLeft=daysBetween(today,row.expiresOn);
      return {batchId:row.batchId,code:row.code,expiresOn:row.expiresOn,balance:row.balance,daysLeft,
        expired:daysLeft<0,expiringSoon:daysLeft>=0&&daysLeft<=EXPIRY_WARNING_DAYS,recommended:row===eligible};
    });
  }
  // Read phase for an expiry-tracked movement; returns the batch fields and a write closure.
  async function planBatch(tx,org,at,value){
    const {itemId,locationId,direction,quantity}=value;
    if(direction==='in'){
      const code=value.batch.code.trim(),expiresOn=value.batch.expiresOn;
      const batchId='batch-'+hash(JSON.stringify([itemId,code,expiresOn])).slice(0,24);
      const ref=batchBalances(org).doc(batchKey(itemId,locationId,batchId));
      const row=(await tx.get(ref)).data();
      return {fields:{batchId,batchCode:code,expiresOn},write(movement){
        tx.set(ref,{itemId,locationId,batchId,code,expiresOn,balance:(row?.balance??0)+quantity,lastMovementId:movement.id});
      }};
    }
    const rows=await pairBatches(tx,org,itemId,locationId);
    const chosen=rows.find(row=>row.batchId===value.batchId);
    if(!chosen)fail(404,'Batch tidak ditemukan atau sudah habis di lokasi ini.');
    if(chosen.balance<quantity)fail(409,'Stok batch tidak mencukupi.');
    const today=jakartaDate(at),recommended=rows.find(row=>row.expiresOn>=today);
    const fields={batchId:chosen.batchId,batchCode:chosen.code,expiresOn:chosen.expiresOn,purpose:value.purpose};
    if(value.purpose==='distribute'){
      if(chosen.expiresOn<today)fail(409,'Batch sudah kedaluwarsa. Catat sebagai pemusnahan.');
      if(recommended.expiresOn!==chosen.expiresOn){
        if(value.fefoException!==true)fail(409,'Gunakan batch yang kedaluwarsa paling awal (FEFO) atau catat pengecualian.');
        Object.assign(fields,{fefoException:true,recommendedBatchId:recommended.batchId});
      }
    }
    const ref=batchBalances(org).doc(batchKey(itemId,locationId,chosen.batchId));
    return {fields,write(movement){tx.set(ref,{...chosen,balance:chosen.balance-quantity,lastMovementId:movement.id});}};
  }
  // 3F-2: one batch row with a positive balance at a pair, or 404 (K51/K54).
  async function batchAt(tx,org,itemId,locationId,batchId){
    const row=(await pairBatches(tx,org,itemId,locationId)).find(r=>r.batchId===batchId);
    if(!row)fail(404,'Batch tidak ditemukan atau sudah habis di lokasi ini.');
    return row;
  }
  // 3F-2: read phase for a batch change without FEFO rules (transfers K52, count corrections K55). delta>0 adds, delta<0 removes.
  async function planBatchChange(tx,org,itemId,locationId,batch,delta){
    const ref=batchBalances(org).doc(batchKey(itemId,locationId,batch.batchId)),row=(await tx.get(ref)).data();
    const balance=(row?.balance??0)+delta;
    if(balance<0)fail(409,'Stok batch tidak mencukupi.');
    return {fields:{batchId:batch.batchId,batchCode:batch.code,expiresOn:batch.expiresOn},write(movement){
      tx.set(ref,{itemId,locationId,batchId:batch.batchId,code:batch.code,expiresOn:batch.expiresOn,balance,lastMovementId:movement.id});
    }};
  }
  async function create(actor,org,value){
    enabled();
    if(!id(org))fail(400,'ID organisasi tidak valid.');
    coreMutationInput(value,fields);
    const {itemId,locationId,direction,quantity,acquisitionSource,batch,batchId,purpose,fefoException}=value;
    if(!id(itemId)||!id(locationId)||!positive(quantity)||!['in','out'].includes(direction)||
      (direction==='in'?!sources.includes(acquisitionSource):Object.hasOwn(value,'acquisitionSource'))){
      fail(400,'Data pergerakan stok atau sumber penerimaan tidak valid.');
    }
    if(Object.hasOwn(value,'donorCategory')&&(!donorsEnabled()||direction!=='in'||acquisitionSource!=='donated'||!DONOR_CATEGORIES.includes(value.donorCategory)))
      fail(400,'Kategori donor hanya untuk barang masuk dari donasi dan harus salah satu pilihan.');
    checkFunding(value,direction==='in'&&acquisitionSource==='purchased');
    const batched=batch!==undefined||batchId!==undefined||purpose!==undefined||fefoException!==undefined;
    if(batched&&(direction==='in'
      ?batchId!==undefined||purpose!==undefined||fefoException!==undefined||!batch||typeof batch!=='object'||Array.isArray(batch)||
        Object.keys(batch).some(key=>!['code','expiresOn'].includes(key))||!nameValid(batch.code??'')||batch.code.length>60||!isoDate(batch.expiresOn)
      :batch!==undefined||!id(batchId)||!['distribute','dispose'].includes(purpose)||![undefined,true].includes(fefoException))){
      fail(400,'Data batch atau kedaluwarsa tidak valid.');
    }
    const fingerprint=hash(JSON.stringify([org,fields.filter(field=>field!=='funding').map(field=>value[field]),value.expectedRevision,value.reason,...fundingKey(value)]));
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>accessAt(tx,actor,org,at,locationId,'inventory:stock:read','inventory:stock:record');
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
      if(snapshot.expiryTracked!==batched)fail(400,snapshot.expiryTracked
        ?'Barang ini dilacak per batch: isi batch dan tanggal kedaluwarsa, atau pilih batch dan tujuan pengeluaran.'
        :'Barang ini tidak dilacak per batch.');
      const batchPlan=batched?await planBatch(tx,org,at,value):null;
      const result=await appendMovement(tx,actor,org,at,{...value,batchFields:batchPlan?.fields},snapshot,authorize);
      batchPlan?.write(result);
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  // K49: custodian view. Locations come only from live custodian assignments (checked with evaluate) and their active subtrees;
  // the active catalog is returned as names/units only so the custodian can pick an item. No organization permission is needed.
  async function custody(actor,org){
    if(!id(org))fail(400,'Filter stok inventaris tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now();
      enabled();
      if(!custodianEnabled()||!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
      const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
      if(o?.id!==org||o.status!=='active')denied();
      const roots=[];
      for(const a of input.assignments.filter(a=>a.type==='inventory-custodian'&&a.resource?.organizationId===org&&id(a.resource?.id))){
        const place=await custodyResource(tx,org,o,a.resource.id);
        if(place&&evaluate({...input,resource:place,permission:'inventory:stock:read'}).allowed&&!roots.includes(a.resource.id))roots.push(a.resource.id);
      }
      if(!roots.length)denied();
      const rows=[];
      for(const locationId of roots){
        const row=(await tx.get(orgRef(org).collection('inventoryLocations').doc(locationId))).data();
        if(!rows.some(r=>r.id===locationId))rows.push(row);
      }
      // shortcut: one query per non-rack location, fine for pilot trees (tens of locations); batch with 'in' when trees grow.
      for(let i=0;i<rows.length;i++){
        if(rows[i].type==='rack')continue;
        const children=await tx.get(orgRef(org).collection('inventoryLocations').where('parentId','==',rows[i].id).where('status','==','active'));
        for(const doc of children.docs)if(!rows.some(r=>r.id===doc.id))rows.push(doc.data());
      }
      const catalog=await tx.get(orgRef(org).collection('inventoryItems').where('status','==','active'));
      enabled();
      if(!await actor.check())denied();
      return {
        locations:rows.map(({id,name,type,parentId,status,revision})=>({id,name,type,parentId:roots.includes(id)?null:parentId,status,revision})),
        items:catalog.docs.map(doc=>doc.data()).map(({id,name,unit,type,tracking,acquisitionSource,expiryTracked,status})=>({id,name,unit,type,tracking,acquisitionSource,expiryTracked:expiryTracked===true,status}))
      };
    });
  }
  // Read-only: items with a positive balance at one location (R5 location view). Same permission as reading one pair.
  async function atLocation(actor,org,locationId){
    if(!id(org)||!id(locationId))fail(400,'Filter stok inventaris tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>accessAt(tx,actor,org,at,locationId,'inventory:stock:read');
      await authorize();
      const location=(await tx.get(orgRef(org).collection('inventoryLocations').doc(locationId))).data();
      validateLocation(location,org,locationId);
      // Presence also holds transfer, count and loan markers; keep only pair documents and apply the 300 limit to pairs.
      const query=orgRef(org).collection('inventoryStockPresence').where('locationId','==',locationId),pairs=[];
      for(let last;;){
        const page=await tx.get((last?query.startAfter(last):query).limit(500));
        for(const doc of page.docs){const row=doc.data();if(Object.keys(row).length===2&&id(row.itemId)&&doc.id===hash(JSON.stringify([row.itemId,locationId])))pairs.push(row.itemId);}
        if(pairs.length>300)fail(409,'Lokasi menyimpan terlalu banyak barang untuk ditampilkan.');
        if(page.size<500)break;
        last=page.docs.at(-1);
      }
      // shortcut: one ledger read per item present, run in parallel; add a balance projection when locations hold hundreds.
      const rows=(await Promise.all(pairs.map(async itemId=>({itemId,balance:(await readLedger(tx,org,itemId,locationId)).balance})))).filter(r=>r.balance>0);
      await authorize();
      return {locationId,items:rows.sort((a,b)=>a.itemId.localeCompare(b.itemId)),fundingSources:fundingEnabled()};
    });
  }
  // Monthly donation and usage report for one item at one location (brief §8). Month boundaries follow Asia/Jakarta (UTC+7, no DST).
  // 5A-1b: organization-wide movement totals for one month, per item unit (no adding kg to pieces). Org-level inventory:stock:read only.
  // Reads each item-location pair's own movements (single-field range on at), so no collection-group index is needed.
  // reportReader: only the aggregate() entry point (organization report) accepts reports:organization:read; list({month}) keeps inventory:stock:read.
  async function orgMonth(actor,org,month,reportReader=false){
    const start=Date.parse(month+'-01T00:00:00+07:00'),[y,m]=month.split('-').map(Number);
    const end=Date.parse(new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)+'T00:00:00+07:00');
    return db.runTransaction(async tx=>{
      const at=now();
      // D4: leaders read these totals through reports:organization:read; the ledger rows stay closed to them.
      const check=async()=>{try{await access(tx,actor,org,at,'inventory:stock:read');}catch(e){if(e.status!==403||!reportReader)throw e;await access(tx,actor,org,at,'reports:organization:read');}};
      await check();
      // Pair presence docs have exactly itemId and locationId; markers (count-, loan-, unit-, transfer) carry more keys.
      // Paginate presence so non-pair markers cannot push the scan past the 1000-pair limit (same pattern as atLocation).
      const query=orgRef(org).collection('inventoryStockPresence'),pairs=[];
      let scanned=0;
      for(let last;;){
        const page=await tx.get((last?query.startAfter(last):query).limit(500));
        scanned+=page.size;
        for(const doc of page.docs){const row=doc.data();if(Object.keys(row).length===2&&id(row.itemId)&&id(row.locationId)&&doc.id===hash(JSON.stringify([row.itemId,row.locationId])))pairs.push(row);}
        if(pairs.length>1000)fail(409,'Terlalu banyak pasangan stok untuk laporan bulanan.');
        if(scanned>10000)fail(409,'Data penanda inventaris terlalu banyak untuk dibaca dalam satu laporan bulanan.');
        if(page.size<500)break;
        last=page.docs.at(-1);
      }
      const units=new Map();let movements=0;
      const bucket=unit=>{if(!units.has(unit))units.set(unit,{unit,received:{purchased:0,donated:0,transferred:0,other:0},issued:{distribute:0,dispose:0,transfer:0,loan:0,other:0},adjustments:{in:0,out:0},loanReturns:0});return units.get(unit);};
      for(const {itemId,locationId} of pairs){
        const page=await tx.get(ledger(org,itemId,locationId).collection.where('at','>=',start).where('at','<',end).limit(2001));
        movements+=page.size;
        if(movements>2000)fail(409,'Terlalu banyak pergerakan bulan ini untuk satu laporan.');
        for(const doc of page.docs){
          const row=storedMovement(doc,org,itemId,locationId),b=bucket(row.itemSnapshot?.unit??'—'),[group,key]=movementKind(row);
          if(group==='loanReturns')b.loanReturns+=row.quantity;else b[group][key]+=row.quantity;
          // P5: donated quantity per donor category (no names); receipts recorded before the field count as unrecorded.
          if(donorsEnabled()&&group==='received'&&key==='donated'){const c=DONOR_CATEGORIES.includes(row.donorCategory)?row.donorCategory:'unrecorded';b.donors??={};b.donors[c]=(b.donors[c]??0)+row.quantity;}
          // Paket 3: purchased quantity per funding source; purchases recorded before the field count as unrecorded.
          if(fundingEnabled()&&group==='received'&&key==='purchased'){const s=validFunding(row.funding,row.at)?row.funding.source:'unrecorded';b.funding??={};b.funding[s]=(b.funding[s]??0)+row.quantity;
            // Grant purchases per program (year · name): the O6 view without a new index. Grant names are program names, not people.
            if(s==='hibah'){const g=row.funding.grantYear+' · '+row.funding.grantName;b.grants??={};b.grants[g]=(b.grants[g]??0)+row.quantity;}}
        }
      }
      await check();
      return {month,pairs:pairs.length,movements,byUnit:[...units.values()].sort((p,q)=>p.unit.localeCompare(q.unit,'id'))};
    });
  }
  async function monthReport(actor,org,filter){
    if(process.env.ABC_MSA_INVENTORY_REPORTS!=='1')fail(503,'Laporan inventaris uji tidak aktif.');
    if(Object.keys(filter).length===1){
      if(!id(org)||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Filter laporan inventaris tidak valid.');
      return {organizationReport:await orgMonth(actor,org,filter.month)};
    }
    const {itemId,locationId,month}=filter;
    if(!id(org)||!id(itemId)||!id(locationId)||Object.keys(filter).length!==3||typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail(400,'Filter laporan inventaris tidak valid.');
    const start=Date.parse(month+'-01T00:00:00+07:00'),[y,m]=month.split('-').map(Number);
    const end=Date.parse(new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)+'T00:00:00+07:00');
    const {collection}=ledger(org,itemId,locationId);
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>accessAt(tx,actor,org,at,locationId,'inventory:stock:read');
      await authorize();
      const {item}=await readPair(tx,org,itemId,locationId);
      // Opening balance: the highest revision among the movements at the last timestamp before the month (count approvals share one timestamp).
      const before=(await tx.get(collection.where('at','<',start).orderBy('at','desc').limit(1))).docs[0];
      const tied=before?(await tx.get(collection.where('at','==',before.data().at))).docs.map(doc=>storedMovement(doc,org,itemId,locationId)):[];
      const opening=tied.sort((p,q)=>q.revision-p.revision)[0]?.balance??0;
      const rows=[];
      // shortcut: reads every movement of the month in one transaction, capped at 2000; add a monthly projection when a pair moves more.
      for(let last;;){
        const page=await tx.get((last?collection.where('at','>=',start).where('at','<',end).orderBy('at').startAfter(last):collection.where('at','>=',start).where('at','<',end).orderBy('at')).limit(500));
        rows.push(...page.docs.map(doc=>storedMovement(doc,org,itemId,locationId)));
        if(rows.length>2000)fail(409,'Terlalu banyak pergerakan bulan ini untuk satu laporan.');
        if(page.size<500)break;
        last=page.docs.at(-1);
      }
      rows.sort((p,q)=>p.revision-q.revision);
      const received={purchased:0,donated:0,transferred:0,other:0},issued={distribute:0,dispose:0,transfer:0,loan:0,other:0};
      const adjustments={in:0,out:0},batches=new Map();
      let loanReturns=0,fefoExceptions=0;
      const groups={received,issued,adjustments};
      for(const row of rows){
        const q=row.quantity,[group,key]=movementKind(row);
        if(group==='loanReturns')loanReturns+=q;else groups[group][key]+=q;
        if(row.fefoException===true)fefoExceptions++;
        if(row.batchId){
          const b=batches.get(row.batchId)??{batchId:row.batchId,code:row.batchCode,expiresOn:row.expiresOn,in:0,out:0};
          b[row.direction]+=q;batches.set(row.batchId,b);
        }
      }
      await authorize();
      return {report:{month,itemId,locationId,itemSnapshot:{name:item.name,unit:item.unit},opening,closing:rows.at(-1)?.balance??opening,
        movements:rows.length,received,issued,adjustments,loanReturns,fefoExceptions,
        batches:[...batches.values()].sort((p,q)=>p.expiresOn.localeCompare(q.expiresOn)||p.code.localeCompare(q.code))}};
    });
  }
  // Organization-wide: batches with a positive balance that expire within EXPIRY_WARNING_DAYS or already expired (Beranda task).
  async function expiring(actor,org,filter){
    if(!id(org)||filter.expiring!=='1'||Object.keys(filter).length!==1)fail(400,'Filter stok inventaris tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'inventory:stock:read');
      const until=new Date(Date.parse(jakartaDate(at)+'T00:00:00Z')+EXPIRY_WARNING_DAYS*DAY).toISOString().slice(0,10);
      // shortcut: reads the 500 latest-expiring rows up to the cut-off (empty rows included); add a balance>0 index when old rows pile up.
      const page=await tx.get(batchBalances(org).where('expiresOn','<=',until).orderBy('expiresOn','desc').limit(500));
      const today=jakartaDate(at);
      const batches=page.docs.map(doc=>doc.data()).filter(row=>row.balance>0)
        .map(({itemId,locationId,batchId,code,expiresOn,balance})=>({itemId,locationId,batchId,code,expiresOn,balance,expired:expiresOn<today}))
        .sort(fefo);
      await access(tx,actor,org,at,'inventory:stock:read');
      return {batches,more:page.size===500};
    });
  }
  // 5A: organization report entry point (counts only), behind the same inventory report flag as list({month}).
  async function aggregate(actor,org,filter={}){
    enabled();
    if(process.env.ABC_MSA_INVENTORY_REPORTS!=='1')fail(503,'Laporan inventaris uji tidak aktif.');
    if(!id(org)||Object.keys(filter).length!==1||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Filter laporan inventaris tidak valid.');
    return orgMonth(actor,org,filter.month,true);
  }
  async function list(actor,org,filter={}){
    enabled();
    if(filter?.month!==undefined)return monthReport(actor,org,filter);
    if(filter?.expiring!==undefined)return expiring(actor,org,filter);
    if(filter?.custody!==undefined){if(filter.custody!=='1'||Object.keys(filter).length!==1)fail(400,'Filter stok inventaris tidak valid.');return custody(actor,org);}
    if(filter&&typeof filter==='object'&&Object.keys(filter).length===1&&filter.locationId!==undefined)return atLocation(actor,org,filter.locationId);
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
      const at=now(),authorize=()=>accessAt(tx,actor,org,at,locationId,'inventory:stock:read');
      await authorize();
      const {item}=await readPair(tx,org,itemId,locationId);
      const batches=item.expiryTracked===true?batchView(await pairBatches(tx,org,itemId,locationId),at):undefined;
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
        balance:movement?.balance??0,revision:movement?.revision??0,...(batches?{batches}:{}),donorCategories:donorsEnabled(),fundingSources:fundingEnabled(),
        movements:docs.map(doc=>view(storedMovement(doc,org,itemId,locationId))),
        nextCursor:page.size>pageSize?cursorPrefix+docs.at(-1).id:null
      };
    });
  }
  const transfers=createInventoryTransfers({db,root,now,orgRef,enabled,access,activePair,appendMovement,batchAt,planBatchChange});
  const counts=createInventoryCounts({db,root,now,orgRef,enabled,access:accessAt,activePair,activePath,validateLocation,readLedger,planMovement,batchAt,planBatchChange});
  const units=createInventoryUnits({db,root,now,orgRef,enabled,access:accessAt,validateLocation,activePath});
  const loans=createInventoryLoans({db,root,now,orgRef,enabled,access:accessAt,activePair,appendMovement,units});
  return {enabled,list,aggregate,create,transfers,counts,loans,units};
}

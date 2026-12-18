import {FieldPath} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';
import {checkEntity,entitiesEnabled,entityKey,entityOf,storedEntityValid} from './msa-finance-entities.mjs';

// 4B petty cash: one append-only ledger per fund. Balance = previous balance ± amount; entries are never edited.
// Paying an approved receipt reconciles that receipt in the same transaction, so one purchase is never counted twice.
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const text=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
const amountValid=value=>Number.isSafeInteger(value)&&value>0&&value<=1000000000000;
const countValid=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000000000;
const entryId=revision=>String(revision).padStart(16,'0');
const actionFields={replenish:['action','amount'],payout:['action','receiptId'],count:['action','counted'],'approve-variance':['action'],'reject-variance':['action']};
const permissionFor={create:['finance:cash:manage'],replenish:['finance:cash:manage'],payout:['finance:cash:manage','finance:receipts:review'],
  count:['finance:cash:manage'],'approve-variance':['finance:cash:approve'],'reject-variance':['finance:cash:approve']};
const denied=()=>fail(403,'Akses kas kecil ditolak.');

function storedFund(row,org,key){
  if(row&&(row.id!==key||row.organizationId!==org||!text(row.name,1,120)||!storedEntityValid(row)||!Number.isSafeInteger(row.revision)||row.revision<1||
    !countValid(row.balance)||(row.pendingCount!==null&&typeof row.pendingCount!=='object')))fail(409,'Data kas kecil tidak konsisten.');
  return row;
}

export function createMsaFinanceCash({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const providerCheck=authProvider(auth);
  const orgRef=org=>root.collection('msaCoreOrganizations').doc(org);
  const funds=org=>orgRef(org).collection('financeFunds');
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_FINANCE_CASH!=='1'||!m3Enabled(root))fail(503,'Kas kecil uji tidak aktif.');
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
    if(!validId(org)||(key!==undefined&&!validId(key)))fail(400,'ID kas kecil tidak valid.');
    const action=key===undefined?'create':value?.action;
    if(key!==undefined&&(typeof action!=='string'||!Object.hasOwn(actionFields,action)))fail(400,'Tindakan kas kecil tidak valid.');
    coreMutationInput(value,key===undefined?['name','openingBalance','legalEntity']:actionFields[action]);
    if(action==='create'&&(value.expectedRevision!==0||!text(value.name,1,120)||!countValid(value.openingBalance)))fail(400,'Isi nama dana dan saldo awal (rupiah bulat, 0 atau lebih).');
    if(action==='replenish'&&!amountValid(value.amount))fail(400,'Jumlah pengisian harus rupiah bulat positif.');
    if(action==='payout'&&!validId(value.receiptId))fail(400,'Pilih nota yang dibayar.');
    if(action==='count'&&!countValid(value.counted))fail(400,'Jumlah uang terhitung harus rupiah bulat, 0 atau lebih.');
    const fingerprint=hash(JSON.stringify([org,key??null,action,value.name,value.openingBalance,value.amount,value.receiptId,value.counted,value.expectedRevision,value.reason,...entityKey(value)]));
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,at,'finance:cash:read',...permissionFor[action]);
      await authorize();
      const requestKey=hash(actor.uid+':'+value.requestId);
      const receipt=root.collection('msaFinanceCashReceipts').doc(requestKey);
      const prior=(await tx.get(receipt)).data();
      if(prior){
        if(prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
        await authorize();
        return prior.result;
      }
      // After the replay check, so a retry still replays when the flag changed in between.
      if(action==='create')checkEntity(value,true);
      const id=key??'fund-'+requestKey.slice(0,24);
      const ref=funds(org).doc(id);
      const old=storedFund((await tx.get(ref)).data(),org,id);
      const reason=value.reason.trim();
      let next,entry=null,receiptWrite=null;
      if(action==='create'){
        if(old)fail(409,'Dana sudah ada.');
        next={id,organizationId:org,name:value.name.trim(),...(value.legalEntity?{legalEntity:value.legalEntity}:{}),balance:value.openingBalance,pendingCount:null,createdAt:at};
        entry={kind:'opening',direction:'in',amount:value.openingBalance};
      }else{
        if(!old)fail(404,'Dana tidak ditemukan.');
        if(old.revision!==value.expectedRevision)fail(409,'Kas kecil sudah berubah. Muat ulang sebelum mencoba lagi.');
        next={...old};
        const pending=old.pendingCount;
        if(['replenish','payout','count'].includes(action)&&pending)fail(409,'Selesaikan selisih hitung kas lebih dulu.');
        if(action==='replenish')entry={kind:'replenish',direction:'in',amount:value.amount};
        if(action==='payout'){
          const receiptRef=orgRef(org).collection('financeReceipts').doc(value.receiptId);
          const nota=(await tx.get(receiptRef)).data();
          if(!nota||nota.organizationId!==org||nota.id!==value.receiptId)fail(404,'Nota tidak ditemukan.');
          if(nota.status!=='approved')fail(409,'Hanya nota yang sudah disetujui dan belum dicocokkan yang dapat dibayar.');
          if(!amountValid(nota.total))fail(409,'Nota bernilai nol tidak dibayar dari kas.');
          // Paket 2: money of one legal entity never pays a receipt of the other (checked even with the flag off).
          if((nota.legalEntity??null)!==(old.legalEntity??null))fail(409,'Nota dan dana kas harus dari badan hukum yang sama.');
          if(nota.total>old.balance)fail(409,'Saldo kas kecil tidak mencukupi.');
          entry={kind:'payout',direction:'out',amount:nota.total,receiptId:nota.id};
          const ref=entryId(old.revision+1);
          receiptWrite=()=>{
            const reconciled={...nota,status:'reconciled',reconcileRef:'Kas kecil '+old.name+' #'+ref.replace(/^0+/,''),reconcilerUid:actor.uid,reconciledAt:at,
              fundId:id,revision:nota.revision+1,updatedAt:at};
            tx.set(receiptRef,reconciled);
            tx.create(receiptRef.collection('history').doc(String(reconciled.revision)),{action:'reconcile',revision:reconciled.revision,actorUid:actor.uid,at,reason,status:'reconciled',fundId:id});
          };
        }
        if(action==='count'){
          const variance=value.counted-old.balance;
          if(variance===0)entry={kind:'count',direction:'in',amount:0,counted:value.counted};
          else next.pendingCount={counted:value.counted,expected:old.balance,variance,counterUid:actor.uid,at,fundRevision:old.revision+1};
        }
        if(action==='approve-variance'||action==='reject-variance'){
          if(!pending)fail(409,'Tidak ada selisih hitung kas yang menunggu.');
          if(pending.counterUid===actor.uid)fail(403,'Penyetuju selisih harus berbeda dari penghitung kas.');
          // The count was recorded at fundRevision; any later ledger entry is blocked while pending, so the expected balance still holds.
          if(pending.expected!==old.balance)fail(409,'Saldo berubah setelah kas dihitung. Hitung ulang.');
          if(action==='approve-variance')entry={kind:'adjust',direction:pending.variance>0?'in':'out',amount:Math.abs(pending.variance),counted:pending.counted};
          next.pendingCount=null;
        }
      }
      if(entry){
        const balance=(action==='create'?0:old.balance)+(entry.direction==='in'?entry.amount:-entry.amount);
        if(!countValid(balance))fail(409,'Saldo kas kecil tidak mencukupi.');
        next.balance=balance;
        entry={...entry,balance};
      }
      next.revision=value.expectedRevision+1;
      next.updatedAt=at;
      await authorize();
      tx.set(ref,next);
      // Every revision gets one ledger row; non-money steps (pending count, rejection) are amount 0 with their kind.
      const row=entry??{kind:action==='count'?'count-pending':action,direction:'in',amount:0,balance:next.balance,
        ...(action==='count'?{counted:value.counted,variance:next.pendingCount.variance}:{})};
      tx.create(ref.collection('entries').doc(entryId(next.revision)),{...row,revision:next.revision,actorUid:actor.uid,at,reason});
      receiptWrite?.();
      const result={id,revision:next.revision,balance:next.balance,pending:!!next.pendingCount};
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  async function list(actor,org,filter={}){
    enabled();
    const {fundId,cursor,limit='50'}=filter;
    if(!validId(org)||(fundId!==undefined&&!validId(fundId))||(cursor!==undefined&&!/^\d{16}$|^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(cursor))||
      typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100)fail(400,'Filter kas kecil tidak valid.');
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'finance:cash:read');
      let collection=funds(org),fund;
      if(fundId){
        const ref=collection.doc(fundId);
        fund=storedFund((await tx.get(ref)).data(),org,fundId);
        if(!fund)fail(404,'Dana tidak ditemukan.');
        collection=ref.collection('entries');
      }
      let query=fund?collection.orderBy('revision','desc'):collection.orderBy(FieldPath.documentId());
      if(cursor!==undefined){
        const anchor=await tx.get(collection.doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman kas kecil tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1));
      const docs=page.docs.slice(0,size);
      await access(tx,actor,org,at,'finance:cash:read');
      const nextCursor=page.size>size?docs.at(-1).id:null;
      if(fund)return {fund,entries:docs.map(doc=>doc.data()),nextCursor};
      return {funds:docs.map(doc=>storedFund(doc.data(),org,doc.id)),legalEntities:entitiesEnabled(),nextCursor};
    });
  }
  // 5A: month totals for the organization report (no ledger rows or actors). Own read permission or reports:organization:read (D4).
  async function aggregate(actor,org,filter={}){
    enabled();
    if(!validId(org)||Object.keys(filter).length!==1||typeof filter.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month))fail(400,'Bulan laporan tidak valid.');
    const [y,m]=filter.month.split('-').map(Number),start=Date.UTC(y,m-1,1)-7*3600e3,end=Date.UTC(y,m,1)-7*3600e3;
    return db.runTransaction(async tx=>{
      const at=now(),check=async()=>{try{await access(tx,actor,org,at,'finance:cash:read');}catch(e){if(e.status!==403)throw e;await access(tx,actor,org,at,'reports:organization:read');}};
      await check();
      // shortcut: at most 2000 funds and 2000 entries per month; add a monthly projection past that.
      const list=await tx.get(funds(org).limit(2001));
      if(list.size>2000)fail(409,'Data terlalu banyak untuk laporan satu bulan.');
      let cashIn=0,cashOut=0,read=0;const byEntity={};
      for(const fund of list.docs){
        const row=storedFund(fund.data(),org,fund.id),bucket=byEntity[entityOf(row)]??={funds:0,in:0,out:0};bucket.funds++;
        const page=await tx.get(fund.ref.collection('entries').where('at','>=',start).where('at','<',end).limit(2001));
        read+=page.size;if(read>2000)fail(409,'Data terlalu banyak untuk laporan satu bulan.');
        for(const doc of page.docs){const e=doc.data();if(e.amount>0){if(e.direction==='in'){cashIn+=e.amount;bucket.in+=e.amount;}else{cashOut+=e.amount;bucket.out+=e.amount;}}}
      }
      await check();
      return {funds:list.size,in:cashIn,out:cashOut,...(entitiesEnabled()?{byEntity}:{})};
    });
  }
  return {enabled,list,aggregate,create:(actor,org,value)=>mutate(actor,org,undefined,value),save:mutate};
}

import {randomUUID} from 'node:crypto';
import {fail,hash} from './msa-accounts.mjs';
import {authProvider} from './msa-core.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';

// 5D Configurable Templates & Reference Catalogs (Brief §11C).
// Keeps immutable internal IDs separate from editable labels; archive-only (never deletes).
const LIMIT=200;
const ORG_ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
const TPL_ID=/^[a-z][a-z0-9-]{2,47}$/;
const REQ_ID=/^[A-Za-z0-9_-]{8,128}$/;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const multiline=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v.replace(/\n/g,''));
const fold=v=>v.trim().toLocaleLowerCase('id-ID');

export const TEMPLATE_KINDS=Object.freeze([
  Object.freeze({id:'inventory-category',label:'Kategori & atribut barang',hint:'Kategori barang inventaris beserta daftar atribut opsional.'}),
  Object.freeze({id:'receipt-category',label:'Kategori nota pembelian',hint:'Kategori pengeluaran untuk nota dan laporan keuangan.'}),
  Object.freeze({id:'communication-template',label:'Templat pesan komunikasi',hint:'Teks awal undangan atau pengingat (tidak mengirim pesan otomatis).'}),
  Object.freeze({id:'operational-checklist',label:'Checklist operasional',hint:'Daftar periksa pelayanan, gudang, atau peminjaman.'})
]);
const KIND_IDS=new Set(TEMPLATE_KINDS.map(k=>k.id));
const READ_PERMISSIONS=['organization:read','events:read','inventory:items:read','finance:receipts:read','volunteers:read'];

export function validateTemplateConfig(kind,config){
  if(!KIND_IDS.has(kind)||!plain(config))fail(400,'Konfigurasi templat tidak valid.');
  if(kind==='inventory-category'){
    if(Object.keys(config).some(k=>k!=='attributes'))fail(400,'Konfigurasi kategori barang tidak valid.');
    const raw=config.attributes??[];
    if(!Array.isArray(raw)||raw.length>10||raw.some(a=>!text(a,1,40)))fail(400,'Daftar atribut barang maksimal 10 butir (1–40 huruf).');
    const clean=raw.map(a=>a.trim());
    if(new Set(clean.map(fold)).size!==clean.length)fail(400,'Nama atribut barang tidak boleh duplikat.');
    return {attributes:clean};
  }
  if(kind==='receipt-category'){
    if(Object.keys(config).some(k=>k!=='defaultProofNote'))fail(400,'Konfigurasi kategori nota tidak valid.');
    if(config.defaultProofNote!==undefined&&!text(config.defaultProofNote,0,120))fail(400,'Catatan bukti kategori nota tidak valid.');
    return {defaultProofNote:(config.defaultProofNote??'').trim()};
  }
  if(kind==='communication-template'){
    if(Object.keys(config).some(k=>!['channel','subject','body'].includes(k)))fail(400,'Konfigurasi templat pesan tidak valid.');
    if(!['whatsapp','email','any'].includes(config.channel))fail(400,'Kanal pesan harus whatsapp, email, atau any.');
    if(config.subject!==undefined&&!text(config.subject,0,120))fail(400,'Subjek templat pesan tidak valid.');
    if(!multiline(config.body,1,800))fail(400,'Isi templat pesan wajib 1–800 karakter.');
    return {channel:config.channel,subject:(config.subject??'').trim(),body:config.body.trim()};
  }
  // operational-checklist
  if(Object.keys(config).some(k=>!['scope','items'].includes(k)))fail(400,'Konfigurasi checklist operasional tidak valid.');
  if(!['event','inventory','loan'].includes(config.scope))fail(400,'Cakupan checklist harus event, inventory, atau loan.');
  if(!Array.isArray(config.items)||config.items.length<1||config.items.length>30||config.items.some(i=>!text(i,1,120)))fail(400,'Butir checklist harus 1–30 baris (1–120 huruf).');
  return {scope:config.scope,items:config.items.map(i=>i.trim())};
}

export function createMsaTemplates({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),provider=authProvider(auth);
  const orgRef=org=>col('msaCoreOrganizations').doc(org);
  const templatesCol=org=>orgRef(org).collection('msaTemplates');
  const enabled=()=>{assertLocal();if(process.env.ABC_MSA_TEMPLATES!=='1'||!m3Enabled(root))fail(503,'Katalog templat uji tidak aktif.');core.enabled();};
  const denied=()=>fail(403,'Akses katalog templat ditolak.');
  async function check(tx,actor,org,at,requireWrite=false){
    if(!actor||!await actor.check()||!await provider(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:provider});
    if(o?.id!==org||o.status!=='active')denied();
    const canWrite=evaluate({...input,permission:'programs:write'}).allowed;
    if(requireWrite&&!canWrite)denied();
    if(!requireWrite&&!canWrite&&!READ_PERMISSIONS.some(p=>evaluate({...input,permission:p}).allowed))denied();
    return {canWrite};
  }
  return {
    enabled,
    async list(actor,org,filter={}){
      enabled();
      if(!ORG_ID.test(org??'')||!plain(filter)||Object.keys(filter).some(k=>!['kind','status'].includes(k)))fail(400,'Filter katalog templat tidak valid.');
      if(filter.kind!==undefined&&!KIND_IDS.has(filter.kind))fail(400,'Jenis templat tidak dikenal.');
      if(filter.status!==undefined&&!['active','archived'].includes(filter.status))fail(400,'Status templat tidak valid.');
      return db.runTransaction(async tx=>{
        const at=now();
        const {canWrite}=await check(tx,actor,org,at,false);
        const snap=await tx.get(templatesCol(org).limit(LIMIT+1));
        if(snap.size>LIMIT)fail(409,'Batas templat organisasi tercapai.');
        let rows=snap.docs.map(d=>({...d.data(),id:d.id??d.data().id}));
        if(filter.kind)rows=rows.filter(r=>r.kind===filter.kind);
        if(filter.status)rows=rows.filter(r=>r.status===filter.status);
        rows.sort((a,b)=>(a.order??0)-(b.order??0)||String(a.label).localeCompare(String(b.label),'id-ID'));
        await check(tx,actor,org,at,false);
        return {organizationId:org,canWrite,kinds:TEMPLATE_KINDS,templates:rows};
      });
    },
    async save(actor,org,templateId,value){
      enabled();
      const allowed=['kind','label','description','order','status','config','expectedRevision','requestId','reason','confirmed'];
      if(!ORG_ID.test(org??'')||!TPL_ID.test(templateId??'')||!plain(value)||Object.keys(value).some(k=>!allowed.includes(k))
        ||!KIND_IDS.has(value.kind)||!text(value.label,1,60)||value.description!==undefined&&!text(value.description,0,160)
        ||!Number.isSafeInteger(value.order)||value.order<0||value.order>9999||!['active','archived'].includes(value.status)
        ||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<0
        ||typeof value.requestId!=='string'||!REQ_ID.test(value.requestId)||!text(value.reason,5,300)||value.confirmed!==true)fail(400,'Isi templat tidak valid.');
      const config=validateTemplateConfig(value.kind,value.config);
      const label=value.label.trim(),description=(value.description??'').trim(),reason=value.reason.trim();
      const fingerprint=hash(JSON.stringify(['template',org,templateId,value.kind,label,description,value.order,value.status,config,value.expectedRevision,reason]));
      return db.runTransaction(async tx=>{
        const at=now();await check(tx,actor,org,at,true);
        const ref=templatesCol(org).doc(templateId),receiptRef=orgRef(org).collection('msaTemplateReceipts').doc(hash(actor.uid+':'+value.requestId));
        const [snap,priorReceipt,allSnap]=await Promise.all([tx.get(ref),tx.get(receiptRef),tx.get(templatesCol(org).limit(LIMIT+1))]);
        if(priorReceipt.exists){if(priorReceipt.data().fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');return priorReceipt.data().result;}
        const old=snap.data();
        if((old?.revision??0)!==value.expectedRevision)fail(409,'Templat sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(old&&old.kind!==value.kind)fail(400,'Jenis templat tidak dapat diubah setelah dibuat.');
        if(!old&&allSnap.size>=LIMIT)fail(409,'Batas templat organisasi tercapai (maks. 200).');
        if(value.status==='active'){
          const dup=allSnap.docs.map(d=>({...d.data(),id:d.id??d.data().id})).some(r=>r.id!==templateId&&r.kind===value.kind&&r.status==='active'&&fold(r.label)===fold(label));
          if(dup)fail(409,'Nama templat pada jenis ini sudah dipakai.');
        }
        await check(tx,actor,org,at,true);enabled();
        const next={id:templateId,organizationId:org,kind:value.kind,label,description,order:value.order,status:value.status,config,
          revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
        const result={saved:true,id:templateId,kind:next.kind,revision:next.revision,status:next.status};
        tx.set(ref,next);
        tx.create(orgRef(org).collection('msaTemplateAudit').doc(randomUUID()),{templateId,kind:next.kind,action:old?'updated':'created',actorUid:actor.uid,reason,previous:old??null,next,at});
        tx.create(receiptRef,{fingerprint,result,at});
        return result;
      });
    }
  };
}

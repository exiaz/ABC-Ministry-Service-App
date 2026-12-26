import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput,authProvider,serviceLimit} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';

export const partnerKinds=Object.freeze(['church','school','foundation','community','other'].map((id,order)=>Object.freeze({id,label:['Gereja','Sekolah','Yayasan','Komunitas','Lainnya'][order],order,status:'active',revision:1})));
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const normalized=v=>v.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses direktori mitra ditolak.');
const partnerView=r=>Object.fromEntries(['id','organizationId','name','kind','area','addressNote','status','revision','createdAt','updatedAt'].filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
const contactView=r=>Object.fromEntries(['id','partnerId','organizationId','name','role','whatsapp','email','primary','status','revision'].map(k=>[k,r[k]]));
const eventView=r=>({id:r.id,name:r.name,startDate:r.startDate,status:r.status});
const duplicates=(rows,name,area,exclude)=>rows.filter(r=>r.id!==exclude&&normalized(r.area)===normalized(area)&&(normalized(r.name).includes(normalized(name))||normalized(name).includes(normalized(r.name)))).map(partnerView);

// Cancelled services and services that did not start yet are in the history, but the last service is one that took place.
const lastDate=(history,at)=>history.filter(e=>e.status!=='cancelled'&&!(e.startAt>at)).map(e=>e.startDate).filter(Boolean).sort().at(-1)??null;

export function createMsaPartners({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n);
  const enabled=()=>{assertLocal();if(!m3Enabled(root))fail(503,'Direktori mitra uji tidak aktif.');core.enabled();};
  async function rows(tx,q,max=200){const r=await tx.get(q.limit(max+1));if(r.size>max)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');return r.docs.map(d=>({...d.data(),id:d.id}));}
  async function access(tx,actor,org,permission,at,{platform=false,eventId,partnerId}={}){
    enabled();if(!id(org)||!await actor.check()||!await authProvider(auth)(actor.uid))denied();
    const {input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:authProvider(auth)});
    if(platform)input.resource={type:'platform',id:'platform'};
    if(eventId){
      if(!id(eventId))fail(400,'ID pelayanan tidak valid.');
      const event=(await tx.get(col('msaServiceEvents').doc(eventId))).data();
      if(!event||event.organizationId!==org||event.partnerId!==partnerId)denied();
      const program=event.programId?(await tx.get(col('msaCorePrograms').doc(event.programId))).data():undefined;
      input.resource={type:'event',id:eventId,organizationId:org,organization:input.resource.organization,programId:event.programId,event,program};
    }
    if(!evaluate({...input,permission}).allowed)denied();return input;
  }
  async function partner(tx,org,key){if(!id(key))fail(400,'ID mitra tidak valid.');const r=(await tx.get(col('msaPartners').doc(key))).data();if(!r||r.organizationId!==org)denied();return {...r,id:key};}
  async function mutate(actor,org,collection,key,value,permission,prepare,{platform=false,contact=false,partnerId}={}){
    enabled();if(!id(key)||!id(org))fail(400,'ID tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now(),authorize=async()=>{await access(tx,actor,org,permission,at,{platform});if(contact)await access(tx,actor,org,'partner-contact:read',at);};
      await authorize();if(partnerId)await partner(tx,org,partnerId);
      const receipt=col('msaPartnerReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,collection,key,stable(value)])),oldReceipt=(await tx.get(receipt)).data();
      if(oldReceipt){if(oldReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await authorize();return oldReceipt.result;}
      const ref=col(collection).doc(key),old=(await tx.get(ref)).data();
      if(old&&!platform&&(old.organizationId!==org||partnerId&&old.partnerId!==partnerId))denied();
      if((old?.revision??0)!==value.expectedRevision)fail(409,'Data sudah berubah. Muat ulang sebelum mencoba lagi.');
      const change=await prepare(tx,old,at),next={...(old??{}),...change.fields,id:key,...(platform?{}:{organizationId:org}),revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
      await authorize();enabled();if(!await actor.check())denied();
      const result={updated:true,id:key,revision:next.revision,...(change.duplicates?{duplicates:change.duplicates}:{})};
      tx.set(ref,next);change.write?.();
      // Contact audits contain facts only, including no free-text reason that could copy a number/email.
      const audit=contact?{previousRevision:old?.revision??0,revision:next.revision,status:next.status,primary:next.primary}:{reason:value.reason.trim(),previous:old??null,next};
      tx.create(col('msaPartnerAudit').doc(randomUUID()),{collection,targetId:key,organizationId:platform?null:org,actorUid:actor.uid,at,...audit});
      tx.create(receipt,{fingerprint,result});return result;
    });
  }
  return {
    enabled,
    async kinds(actor,org){enabled();return db.runTransaction(async tx=>{
      const at=now();await access(tx,actor,org,'partners:read',at);const stored=await rows(tx,col('msaPartnerKinds'));
      const missing=partnerKinds.filter(k=>!stored.some(r=>r.id===k.id));if(stored.length+missing.length>200)fail(409,'Batas jenis mitra tercapai.');
      await access(tx,actor,org,'partners:read',at);for(const k of missing){tx.create(col('msaPartnerKinds').doc(k.id),k);tx.create(col('msaPartnerAudit').doc(randomUUID()),{collection:'msaPartnerKinds',targetId:k.id,organizationId:null,actorUid:actor.uid,operation:'kind-seeded',previous:null,next:k,at});}
      return {kinds:[...stored,...missing].map(({id,label,order,status,revision})=>({id,label,order,status,revision})).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id))};
    });},
    async saveKind(actor,org,key,value){
      enabled();coreMutationInput(value,['label','order','status']);
      if(!text(value.label,1,80)||!Number.isSafeInteger(value.order)||value.order<0||!['active','archived'].includes(value.status))fail(400,'Jenis mitra tidak valid.');
      return mutate(actor,org,'msaPartnerKinds',key,value,'partners:kinds:manage',async(tx,old)=>{
        if(!old&&partnerKinds.some(k=>k.id===key))fail(409,'Muat jenis bawaan sebelum menyunting.');
        const kinds=await rows(tx,col('msaPartnerKinds'));if(!old&&kinds.length===200)fail(409,'Batas jenis mitra tercapai.');return {fields:{label:value.label.trim(),order:value.order,status:value.status}};
      },{platform:true});
    },
    async list(actor,org,filter={}){enabled();
      if(!filter||Object.keys(filter).some(k=>!['q','kind','area','status'].includes(k))||Object.values(filter).some(v=>!text(v,0,120))||filter.status&&!['active','archived'].includes(filter.status))fail(400,'Filter mitra tidak valid.');
      return db.runTransaction(async tx=>{const at=now();await access(tx,actor,org,'partners:read',at);
        const partners=await rows(tx,col('msaPartners').where('organizationId','==',org)),events=await rows(tx,col('msaServiceEvents').where('organizationId','==',org),serviceLimit);
        await access(tx,actor,org,'partners:read',at);
        return {activeCount:partners.filter(r=>r.status==='active').length,partners:partners.filter(r=>(!filter.q||normalized(r.name).includes(normalized(filter.q)))&&(!filter.kind||r.kind===filter.kind)&&(!filter.area||normalized(r.area).includes(normalized(filter.area)))&&(!filter.status||r.status===filter.status)).map(r=>{
          const history=events.filter(e=>e.partnerId===r.id);return {...partnerView(r),serviceCount:history.length,lastServiceDate:lastDate(history,at)};
        }).sort((a,b)=>a.name.localeCompare(b.name,'id'))};
      });
    },
    async detail(actor,org,key){enabled();return db.runTransaction(async tx=>{
      const at=now();await access(tx,actor,org,'partners:read',at);const r=await partner(tx,org,key),events=await rows(tx,col('msaServiceEvents').where('organizationId','==',org).where('partnerId','==',key),serviceLimit);
      await access(tx,actor,org,'partners:read',at);events.sort((a,b)=>(b.startDate??'').localeCompare(a.startDate??''));
      return {partner:{...partnerView(r),serviceCount:events.length,lastServiceDate:lastDate(events,at)},history:events.map(eventView)};
    });},
    async save(actor,org,key,value){enabled();coreMutationInput(value,['name','kind','area','addressNote','status']);
      if(!text(value.name,2,120)||!id(value.kind)||!text(value.area,1,120)||!text(value.addressNote??'',0,300)||!['active','archived'].includes(value.status))fail(400,'Data mitra tidak valid.');
      return mutate(actor,org,'msaPartners',key,value,'partners:write',async(tx,old)=>{
        const kind=(await tx.get(col('msaPartnerKinds').doc(value.kind))).data()??partnerKinds.find(k=>k.id===value.kind);
        if(!kind||kind.status!=='active'&&old?.kind!==value.kind)fail(409,'Jenis mitra tidak aktif.');
        const all=await rows(tx,col('msaPartners').where('organizationId','==',org));if(!old&&all.length===200)fail(409,'Batas mitra tercapai.');
        return {fields:{name:value.name.trim(),kind:value.kind,area:value.area.trim(),addressNote:(value.addressNote??'').trim(),status:value.status},duplicates:duplicates(all,value.name,value.area,key)};
      });
    },
    async contacts(actor,org,key,{eventId}={}){enabled();return db.runTransaction(async tx=>{
      const at=now(),check=()=>access(tx,actor,org,'partner-contact:read',at,{eventId,partnerId:key});await check();await partner(tx,org,key);
      const contacts=await rows(tx,col('msaPartnerContacts').where('organizationId','==',org).where('partnerId','==',key));await check();return {contacts:contacts.map(contactView)};
    });},
    async saveContact(actor,org,key,contactId,value){enabled();coreMutationInput(value,['name','role','whatsapp','email','primary','status']);
      if(!text(value.name,1,120)||!text(value.role??'',0,80)||!text(value.whatsapp??'',0,24)||value.whatsapp&&!/^\+?[0-9]{7,20}$/.test(value.whatsapp)||!text(value.email??'',0,180)||value.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)||typeof value.primary!=='boolean'||!['active','archived'].includes(value.status)||value.primary&&value.status!=='active')fail(400,'Kontak mitra tidak valid.');
      return mutate(actor,org,'msaPartnerContacts',contactId,value,'partners:write',async(tx,old,at)=>{
        const contacts=await rows(tx,col('msaPartnerContacts').where('organizationId','==',org).where('partnerId','==',key));if(!old&&contacts.length===200)fail(409,'Batas kontak tercapai.');
        const demoted=value.primary?contacts.filter(c=>c.id!==contactId&&c.primary):[];
        return {fields:{partnerId:key,name:value.name.trim(),role:(value.role??'').trim(),whatsapp:value.whatsapp??'',email:value.email??'',primary:value.primary,status:value.status},write:()=>{
          for(const c of demoted){tx.set(col('msaPartnerContacts').doc(c.id),{...c,primary:false,revision:c.revision+1,updatedAt:at,updatedBy:actor.uid});tx.create(col('msaPartnerAudit').doc(randomUUID()),{collection:'msaPartnerContacts',targetId:c.id,organizationId:org,actorUid:actor.uid,at,previousRevision:c.revision,revision:c.revision+1,status:c.status,primary:false});}
        }};
      },{contact:true,partnerId:key});
    }
  };
}

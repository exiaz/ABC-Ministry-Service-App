import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput,authProvider} from './msa-core.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {evaluate} from './msa-authz.mjs';

export const storyAudiences=Object.freeze(['children','family','adult']);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const denied=()=>fail(403,'Akses katalog cerita ditolak.');
const view=r=>Object.fromEntries(['id','organizationId','title','theme','audience','language','durationMinutes','format','equipmentNote','status','revision','createdAt','updatedAt'].filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));

export function createMsaStories({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n);
  const enabled=()=>{assertLocal();if(!m3Enabled(root))fail(503,'Katalog cerita uji tidak aktif.');core.enabled();};
  async function access(tx,actor,org,permission,at){
    enabled();if(!id(org)||!await actor.check()||!await authProvider(auth)(actor.uid))denied();
    const {input}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck:authProvider(auth)});
    if(!evaluate({...input,permission}).allowed)denied();return input;
  }
  async function rows(tx,q){const r=await tx.get(q.limit(201));if(r.size>200)fail(409,'Batas data pilot tercapai. Hubungi operator untuk peninjauan.');return r.docs.map(d=>({...d.data(),id:d.id}));}
  function fields(value){
    // durationMinutes and theme/equipmentNote are optional; null/'' clear them.
    if(!text(value.title,1,120)||value.theme!==undefined&&!text(value.theme??'',0,120)||!storyAudiences.includes(value.audience)||value.language!==undefined&&!text(value.language,1,16)||
      value.durationMinutes!==undefined&&value.durationMinutes!==null&&(!Number.isSafeInteger(value.durationMinutes)||value.durationMinutes<1||value.durationMinutes>600)||
      value.format!==undefined&&!text(value.format,1,60)||value.equipmentNote!==undefined&&!text(value.equipmentNote??'',0,300)||!['active','archived'].includes(value.status))fail(400,'Data cerita tidak valid.');
    return {title:value.title.trim(),theme:(value.theme??'').trim(),audience:value.audience,language:(value.language??'id').trim(),durationMinutes:value.durationMinutes??null,format:(value.format??'').trim(),equipmentNote:(value.equipmentNote??'').trim(),status:value.status};
  }
  // key===undefined means create: the id derives from the requestId so a replay maps to the same story.
  async function mutate(actor,org,key,value){
    enabled();if(!id(org)||key!==undefined&&!id(key))fail(400,'ID tidak valid.');
    coreMutationInput(value,['title','theme','audience','language','durationMinutes','format','equipmentNote','status']);const f=fields(value);
    const storyId=key??'story-'+hash(actor.uid+':'+value.requestId).slice(0,24);
    if(key===undefined&&value.expectedRevision!==0)fail(400,'Cerita baru harus memakai revisi 0.');
    return db.runTransaction(async tx=>{
      const at=now(),authorize=()=>access(tx,actor,org,'stories:write',at);
      await authorize();
      const receipt=col('msaStoryReceipts').doc(hash(actor.uid+':'+value.requestId)),fingerprint=hash(JSON.stringify([org,storyId,stable(value)])),oldReceipt=(await tx.get(receipt)).data();
      if(oldReceipt){if(oldReceipt.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');await authorize();return oldReceipt.result;}
      const ref=col('msaStories').doc(storyId),old=(await tx.get(ref)).data();
      if(old&&old.organizationId!==org)denied();
      if(key!==undefined&&!old)fail(404,'Cerita tidak ditemukan.');
      if((old?.revision??0)!==value.expectedRevision)fail(409,'Data sudah berubah. Muat ulang sebelum mencoba lagi.');
      if(!old&&(await rows(tx,col('msaStories').where('organizationId','==',org))).length===200)fail(409,'Batas cerita tercapai.');
      const next={...(old??{}),...f,id:storyId,organizationId:org,revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,createdBy:old?.createdBy??actor.uid,updatedAt:at,updatedBy:actor.uid};
      await authorize();enabled();if(!await actor.check())denied();
      const result={updated:true,id:storyId,revision:next.revision,status:next.status};
      tx.set(ref,next);
      tx.create(col('msaStoryAudit').doc(randomUUID()),{collection:'msaStories',targetId:storyId,organizationId:org,actorUid:actor.uid,at,reason:value.reason.trim(),previous:old??null,next});
      tx.create(receipt,{fingerprint,result});return result;
    });
  }
  return {
    enabled,
    async list(actor,org,filter={}){enabled();
      if(!filter||Object.keys(filter).some(k=>k!=='status')||filter.status!==undefined&&!['active','archived'].includes(filter.status))fail(400,'Filter cerita tidak valid.');
      return db.runTransaction(async tx=>{const at=now();await access(tx,actor,org,'stories:read',at);
        const stories=await rows(tx,col('msaStories').where('organizationId','==',org));await access(tx,actor,org,'stories:read',at);
        return {stories:stories.filter(r=>!filter.status||r.status===filter.status).map(view).sort((a,b)=>a.title.localeCompare(b.title,'id')||a.id.localeCompare(b.id))};
      });
    },
    // create (no key) and update/archive/restore (key + status) all go through one write path, as in partners.
    create:(actor,org,value)=>mutate(actor,org,undefined,value),
    save:(actor,org,key,value)=>mutate(actor,org,key,value)
  };
}

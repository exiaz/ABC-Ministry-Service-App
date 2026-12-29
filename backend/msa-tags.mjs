import {randomUUID} from 'node:crypto';
import {hash,fail} from './msa-accounts.mjs';
import {coreMutationInput} from './msa-core.mjs';
import {evaluate} from './msa-authz.mjs';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const colors=['blue','yellow','black','red','outline'];
const levels=['superadmin','manager','supervisor'];
const fulltimer={id:'fulltimer',label:'Fulltimer',color:'blue',description:'Staf penuh waktu',assignableBy:'supervisor',order:0,status:'active',revision:1};
const view=t=>Object.fromEntries(['id','label','color','description','assignableBy','order','status','revision'].map(k=>[k,t[k]]));

// Uses the assignment transaction boundary, receipt and audit; tags never grant permissions.
export function createMsaTags({col,db,enabled,rows,access,target,mutate,now}){
  function level(input){
    if(evaluate({...input,permission:'tags:define',resource:{type:'platform',id:'platform'}}).reasons.includes('Superadmin platform aktif.'))return 0;
    for(const [rank,roleId] of [[1,'org-manager'],[2,'supervisor']])if(input.grants.some(g=>g.roleId===roleId&&evaluate({...input,assignments:[],grants:[g],permission:'tags:assign'}).allowed))return rank;
    fail(403,'Tingkat pemasangan tag tidak diizinkan.');
  }
  return {
    async catalog(actor,org){enabled();return db.runTransaction(async tx=>{
      const at=now();let input;
      try{input=await access(tx,actor,org,'tags:assign',at);}catch(e){if(e.status!==403)throw e;input=await access(tx,actor,org,'tags:define',at,'platform','platform');}
      const tags=await rows(tx,col('msaTags')),missing=!tags.some(t=>t.id==='fulltimer');
      if(missing&&tags.length>=200)fail(409,'Batas tag pilot tercapai.');
      const rank=level(input),canDefine=evaluate({...input,resource:{type:'platform',id:'platform'},permission:'tags:define'}).allowed;
      if(missing){
        // Seed fixed data only after rechecking the caller's original authority.
        await access(tx,actor,org,canDefine?'tags:define':'tags:assign',at,canDefine?'platform':'organization',canDefine?'platform':org);
        tx.create(col('msaTags').doc('fulltimer'),fulltimer);
        tx.create(col('msaAssignmentAudit').doc(randomUUID()),{collection:'msaTags',targetId:'fulltimer',organizationId:null,actorUid:actor.uid,operation:'tag-seeded',previous:null,next:fulltimer,at});
      }
      return {tags:[...tags,...(missing?[fulltimer]:[])].map(t=>{
        const allowed=levels.includes(t.assignableBy)&&levels.indexOf(t.assignableBy)>=rank;
        return {...view(t),canAssign:t.status==='active'&&allowed,canRevoke:allowed};
      }).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id)),canDefine};
    });},
    async save(actor,org,key,value){enabled();coreMutationInput(value,['label','color','description','assignableBy','order','status']);
      if(!text(value.label,1,80)||!text(value.description??'',0,300)||!colors.includes(value.color)||!levels.includes(value.assignableBy)||!Number.isSafeInteger(value.order)||value.order<0||!['active','archived'].includes(value.status))fail(400,'Data tag tidak valid.');
      return mutate(actor,org,'msaTags',key,value,'tags:define',async(tx,old,inputAt,input)=>{
        if(!evaluate({...input,permission:'tags:define'}).reasons.includes('Superadmin platform aktif.'))fail(403,'Hanya Superadmin dapat mendefinisikan tag.');
        const tags=await rows(tx,col('msaTags'));if(!old&&tags.length>=200)fail(409,'Batas tag pilot tercapai.');
        return {fields:{label:value.label.trim(),color:value.color,description:(value.description??'').trim(),assignableBy:value.assignableBy,order:value.order,status:value.status}};
      },{type:'platform',resourceId:'platform'});
    },
    async account(actor,org,uid){enabled();return db.runTransaction(async tx=>{
      const at=now(),input=await access(tx,actor,org,'tags:assign',at);level(input);const recipient=await target(tx,uid,org,at);
      const tags=await rows(tx,col('msaAccountTags').where('uid','==',uid));await access(tx,actor,org,'tags:assign',at);
      return {account:{uid,accountRevision:recipient.actor.accountRevision},tags:tags.filter(t=>t.organizationId===org).map(({id,tagId,status,accountRevision,revision})=>({id,tagId,status,accountRevision,revision}))};
    });},
    async assign(actor,org,uid,tagId,value){enabled();coreMutationInput(value,['status','accountRevision']);
      if(!id(uid)||!id(tagId)||!['active','revoked'].includes(value.status)||!Number.isSafeInteger(value.accountRevision)||value.accountRevision<1)fail(400,'Pemasangan tag tidak valid.');
      if(uid===actor.uid)fail(403,'Tag tidak boleh dipasang atau dilepas pada diri sendiri.');
      const key=hash(JSON.stringify([org,uid,tagId]));
      return mutate(actor,org,'msaAccountTags',key,value,'tags:assign',async(tx,old,at,input)=>{
        const recipient=await target(tx,uid,org,at),tag=(await tx.get(col('msaTags').doc(tagId))).data();
        if(recipient.actor.accountRevision!==value.accountRevision)fail(409,'Revisi akun sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(!tag||tag.status!=='active'&&value.status==='active'||!levels.includes(tag.assignableBy)||levels.indexOf(tag.assignableBy)<level(input))fail(403,'Tag ini tidak boleh Anda pasang atau lepas.');
        if(old&&(old.uid!==uid||old.tagId!==tagId))fail(409,'Ikatan tag tidak sesuai.');
        const tags=await rows(tx,col('msaAccountTags').where('uid','==',uid));if(!old&&tags.length>=200)fail(409,'Batas tag akun pilot tercapai.');
        return {fields:{uid,tagId,status:value.status,accountRevision:value.accountRevision,assignedBy:actor.uid,reason:value.reason.trim()},recheck:()=>target(tx,uid,org,at)};
      });
    }
  };
}

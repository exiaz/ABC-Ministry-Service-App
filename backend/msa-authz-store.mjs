import {accountDutyLimit,coreMembershipId} from './msa-core.mjs';
import {mapLegacy,systemRoles} from './msa-authz.mjs';

const LIMIT=200;
const idLike=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
// Virtual legacy IDs are reserved; stored documents may not shadow them.
const reserved=/^(stage8|stage9|a1-manager)-/;
const limited=()=>Object.assign(Error('Batas data pilot tercapai. Hubungi operator untuk peninjauan.'),{status:409});

// M3 sources need all three: authorization flag, test namespace and the M3 switch. Anything else keeps the M2 behaviour.
export const m3Enabled=root=>process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_MSA_AUTHZ_M3==='1'&&String(root?.id).startsWith('test-');
// ABC_MSA_AUTHZ_LEGACY_OFF=memberships,eventGrants,calendar turns single legacy adapters off (ADR §12.1); honoured only with M3.
export const legacyOff=()=>new Set((process.env.ABC_MSA_AUTHZ_LEGACY_OFF??'').split(',').map(v=>v.trim()).filter(Boolean));

async function activeTags(tx,root,subject,organizationId){
  const rows=await owned(tx,root,'msaAccountTags',subject.uid),tags=[];
  for(const row of rows){
    if(!idLike(row.tagId)||row.accountRevision!==subject.accountRevision||row.organizationId!==organizationId||!Number.isSafeInteger(row.revision)||row.revision<1)continue;
    const tag=(await tx.get(root.collection('msaTags').doc(row.tagId))).data();
    if(tag?.status==='active'&&Number.isSafeInteger(tag.revision)&&tag.revision>0)tags.push(row.tagId);
  }
  return [...new Set(tags)];
}

async function owned(tx,root,name,uid,max=LIMIT){
  const result=await tx.get(root.collection(name).where('uid','==',uid).where('status','==','active').limit(max+1));
  if(result.size>max)throw limited();
  return result.docs.map(d=>{const row=d.data();return {...row,id:d.id??row.id};}).filter(row=>!reserved.test(row.id??''));
}

// New-model sources of one UID, read in the caller's transaction. Reads only; callers evaluate and never cache.
// Duties that ended before `now` can never grant anything, so they are left out before each one costs its own reads. Nested callers use no duties.
export async function loadAuthority(tx,{root,uid,subject,providerCheck,now,nested=false}){
  const grants=await owned(tx,root,'msaRoleGrants',uid),assignments=nested?[]:(await owned(tx,root,'msaAssignments',uid,accountDutyLimit)).filter(a=>!(a.validUntil<=now)),restrictions=await owned(tx,root,'msaRestrictions',uid);
  const roleIds=[...new Set(grants.map(g=>g.roleId))].filter(r=>idLike(r)&&!Object.hasOwn(systemRoles,r)&&!reserved.test(r));
  const roles=roleIds.length?(await tx.getAll(...roleIds.map(r=>root.collection('msaRoles').doc(r)))).map((d,i)=>{const row=d.data();return row&&{...row,id:roleIds[i]};}).filter(Boolean):[];
  const grantors=[];
  if(!nested)for(const grantorUid of new Set(assignments.filter(a=>a.authority==='delegated'&&idLike(a.grantorUid)).map(a=>a.grantorUid))){
    let s;
    try{s=await subject(tx,grantorUid);}catch(e){if(e.status===403)continue;throw e;}
    const account=(await tx.get(root.collection('msaAccounts').doc(grantorUid))).data();
    // Without a provider verifier the grantor counts as inactive: delegated assignments then fail closed (ADR §12.2).
    const providerActive=providerCheck?await providerCheck(grantorUid)===true:false;
    const own=await loadAuthority(tx,{root,uid:grantorUid,subject,providerCheck,nested:true});
    grantors.push({actor:{...s,status:'active',identityVerified:true,providerActive,sessionRevision:s.accountRevision,category:account?.category},grants:own.grants,roles:own.roles,restrictions:own.restrictions});
  }
  return {grants,assignments,restrictions,roles,grantors};
}

// subject is the existing transactional account validator, not request-supplied identity data.
export async function loadSnapshot(tx,{root,actor,organizationId,subject,now=Date.now,eventGrants=false,calendar=false,providerCheck}){
  const at=now(),s=await subject(tx,actor.uid),col=name=>root.collection(name),key=coreMembershipId(organizationId,s.uid);
  const m3=m3Enabled(root),off=m3?legacyOff():new Set();
  const refs=[col('msaAccounts').doc(s.uid),col('msaCoreOrganizations').doc(organizationId),col('msaCoreMemberships').doc(key)];
  if(eventGrants)refs.push(col('msaEventGrants').doc(key));
  const [account,o,m,g]=(await tx.getAll(...refs)).map(doc=>doc.data());
  const principal={...s,status:'active',identityVerified:true,providerActive:true,sessionRevision:actor.revision,category:account?.category};
  const resource={type:'organization',id:organizationId,organizationId,organization:o};
  const mapped=mapLegacy({actor:principal,now:at,organizations:o?[o]:[],memberships:m?[m]:[],eventGrants:g?[g]:[],switches:{memberships:!eventGrants&&!off.has('memberships'),eventGrants:eventGrants&&!off.has('eventGrants'),calendar:calendar&&!off.has('calendar')}});
  const input={actor:principal,resource,now:at,...mapped};
  if(m3){
    principal.tags=await activeTags(tx,root,s,organizationId);
    const added=await loadAuthority(tx,{root,uid:s.uid,subject,providerCheck,now:at});
    input.grants=[...mapped.grants,...added.grants];input.assignments=[...mapped.assignments,...added.assignments];
    input.roles=[...mapped.roles,...added.roles];input.restrictions=added.restrictions;input.grantors=added.grantors;
  }
  return {s,o,m,g,input};
}

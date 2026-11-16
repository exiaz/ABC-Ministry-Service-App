import {coreMembershipId} from './msa-core.mjs';
import {mapLegacy} from './msa-authz.mjs';

// subject is the existing transactional account validator, not request-supplied identity data.
export async function loadSnapshot(tx,{root,actor,organizationId,subject,now=Date.now,eventGrants=false,calendar=false}){
  const at=now(),s=await subject(tx,actor.uid),col=name=>root.collection(name),key=coreMembershipId(organizationId,s.uid);
  const refs=[col('msaAccounts').doc(s.uid),col('msaCoreOrganizations').doc(organizationId),col('msaCoreMemberships').doc(key)];
  if(eventGrants)refs.push(col('msaEventGrants').doc(key));
  const [account,o,m,g]=(await tx.getAll(...refs)).map(doc=>doc.data());
  const principal={...s,status:'active',identityVerified:true,providerActive:true,sessionRevision:actor.revision,category:account?.category};
  const resource={type:'organization',id:organizationId,organizationId,organization:o};
  const mapped=mapLegacy({actor:principal,now:at,organizations:o?[o]:[],memberships:m?[m]:[],eventGrants:g?[g]:[],switches:{memberships:!eventGrants,eventGrants,calendar}});
  return {s,o,m,g,input:{actor:principal,resource,now:at,...mapped}};
}

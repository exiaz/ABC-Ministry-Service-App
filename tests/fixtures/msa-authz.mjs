import {coreRoles,coreMembershipId} from '../../backend/msa-core.mjs';

export const NOW=1800000000000;
export const DAY=86400000;
export const actor=(uid='fictional-user',patch={})=>({uid,status:'active',identityVerified:true,providerActive:true,accountRevision:2,identityRevision:3,sessionRevision:2,category:'staff',...patch});
export const organization=(id='fictional-org')=>({id,status:'active',ownerUid:'fictional-owner',revision:1});
export const resource=(patch={})=>({type:'event',id:'fictional-event',organizationId:'fictional-org',organization:organization(),programId:'fictional-program',program:{id:'fictional-program',organizationId:'fictional-org',status:'active'},event:{id:'fictional-event',organizationId:'fictional-org',programId:'fictional-program',startAt:NOW},...patch});
export const grant=(roleId='staff',patch={})=>({id:'fictional-grant',uid:'fictional-user',roleId,scope:{type:'organization',organizationId:'fictional-org'},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,...patch});
export const assignment=(patch={})=>({id:'fictional-assignment',uid:'fictional-user',type:'event-pic',resource:{type:'event',id:'fictional-event',organizationId:'fictional-org'},scope:{type:'resource',resourceType:'event',id:'fictional-event',organizationId:'fictional-org'},status:'active',revision:1,accountRevision:2,identityRevision:3,validFrom:NOW-1000,validUntil:NOW+1000,authority:'superadmin',grantorUid:'fictional-superadmin',...patch});
export const context=(patch={})=>({actor:actor(),permission:'events:read',resource:resource(),now:NOW,grants:[],assignments:[],restrictions:[],roles:[],grantors:[],...patch});
export const superGrant=(patch={})=>grant('platform-superadmin',{scope:{type:'platform'},...patch});
export function legacyFixture(role='viewer',permissions=['events:read','events:pic']){
  const a=actor(),org=organization(),m={id:coreMembershipId(org.id,a.uid),uid:a.uid,organizationId:org.id,role,permissions:coreRoles[role].slice(),status:'active',revision:4,accountRevision:2,identityRevision:3};
  return {actor:a,now:NOW,organizations:[org],memberships:[m],eventGrants:[{uid:a.uid,organizationId:org.id,status:'active',revision:1,accountRevision:2,identityRevision:3,permissions,membershipRevision:4}],accounts:[],legacyOrganizations:[],picEvents:[{...resource().event,picMembershipId:m.id}],switches:{memberships:true,eventGrants:true,accounts:true,picEvents:true,calendar:true}};
}

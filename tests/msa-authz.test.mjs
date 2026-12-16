import test from 'node:test';
import assert from 'node:assert/strict';
import {permissionCatalog,systemRoles,assignmentTypes,custodianPermissions,validateRole,evaluate,checkGrantChange,checkAssignment,checkSuperadminGuard,checkRestore,operationFingerprint,checkStepUp,mapLegacy,evaluateLegacyAccess} from '../backend/msa-authz.mjs';
import {createMsaCore,coreRoles,coreMembershipId} from '../backend/msa-core.mjs';
import {createMsaEvents} from '../backend/msa-events.mjs';
import {createMsaAccounts} from '../backend/msa-accounts.mjs';
import {NOW,DAY,actor,organization,resource,grant,assignment,context,superGrant,legacyFixture} from './fixtures/msa-authz.mjs';

const custom=(patch={})=>({id:'fictional-custom',label:'Pemeriksa fiktif',kind:'custom',status:'active',permissions:['events:read'],allowedScopes:['organization'],...patch});
const allowed=input=>evaluate(context(input)).allowed;

test('2D program PIC inherits only its program events, enforces annual expiry, grantor subset and current restrictions',()=>{
  const r=resource(),program={type:'program',id:r.programId,organizationId:r.organizationId,organization:r.organization,program:r.program};
  const giver={actor:actor('program-supervisor',{category:'supervisor'}),grants:[grant('supervisor',{uid:'program-supervisor',id:'source',scope:{type:'program',organizationId:r.organizationId,programId:r.programId}})]};
  const a=assignment({type:'program-pic',resource:{type:'program',id:r.programId,organizationId:r.organizationId},scope:{type:'resource',resourceType:'program',id:r.programId,organizationId:r.organizationId},validFrom:NOW,validUntil:NOW+365*DAY,authority:'delegated',grantorUid:giver.actor.uid,grantorSourceIds:['source']});
  const input=context({assignments:[a],grantors:[giver]});
  assert.equal(checkAssignment({...input,...giver,resource:program,target:actor(),assignment:a}).allowed,true);
  assert.equal(evaluate({...input,resource:program,permission:'programs:read'}).allowed,true);
  for(const permission of ['events:read','events:create','events:edit'])assert.equal(evaluate({...input,permission}).allowed,true,permission);
  for(const permission of ['events:publish','events:cancel','assignments:manage','programs:write'])assert.equal(evaluate({...input,permission}).allowed,false,permission);
  assert.equal(evaluate({...input,resource:resource({id:'another',event:{...r.event,id:'another',programId:'elsewhere'},programId:'elsewhere',program:{...r.program,id:'elsewhere'}})}).allowed,false);
  assert.equal(evaluate({...input,resource:resource({organizationId:'elsewhere',organization:organization('elsewhere'),event:{...r.event,organizationId:'elsewhere'},program:{...r.program,organizationId:'elsewhere'}})}).allowed,false);
  assert.equal(evaluate({...input,now:a.validUntil}).allowed,false);
  assert.equal(evaluate({...input,assignments:[{...a,validUntil:a.validUntil+1}]}).allowed,false);
  assert.equal(evaluate({...input,resource:{type:'platform',id:'platform'},assignments:[null,{}]}).allowed,false);
  giver.grants[0].status='revoked';assert.equal(evaluate(input).allowed,false);giver.grants[0].status='active';
  giver.restrictions=[{id:'blocked',uid:giver.actor.uid,status:'active',permission:'events:edit',scope:{type:'program',organizationId:r.organizationId,programId:r.programId}}];assert.equal(evaluate(input).allowed,false);
});

test('2C divisions fail closed without staff category and fulltimer; tag alone grants nothing; K1 remains absolute',()=>{
  for(const category of ['staff','supervisor','leader']){
    assert.equal(allowed({permission:'divisions:manage',actor:actor(undefined,{category,tags:['fulltimer']}),grants:[grant('staff')]}),true);
    for(const tags of [undefined,[],['other'],'fulltimer'])assert.equal(allowed({permission:'divisions:manage',actor:actor(undefined,{category,tags}),grants:[grant('staff')]}),false);
  }
  assert.equal(allowed({permission:'divisions:manage',actor:actor(undefined,{category:'volunteer',tags:['fulltimer']}),grants:[grant('staff')]}),false);
  assert.equal(allowed({permission:'divisions:manage',actor:actor(undefined,{tags:['fulltimer']})}),false);
  assert.equal(allowed({permission:'divisions:manage',grants:[superGrant()]}),true);
});
test('access inspector is an active platform permission in the protected Superadmin role',()=>{
  assert.deepEqual(permissionCatalog['system:access:inspect'],{status:'active',allowedScopes:['platform']});
  assert.ok(systemRoles['platform-superadmin'].permissions.includes('system:access:inspect'));
});

test('inventory permissions are independent and default only to Superadmin and manager',()=>{
  const org=organization();
  const target={type:'organization',id:org.id,organizationId:org.id,organization:org};
  const permissions=['inventory:locations:read','inventory:locations:manage','inventory:items:read','inventory:items:manage',
    'inventory:stock:read','inventory:stock:record','inventory:transfers:read','inventory:transfers:manage',
    'inventory:counts:read','inventory:counts:record','inventory:counts:approve',
    'inventory:loans:read','inventory:loans:request','inventory:loans:approve','inventory:loans:release',
    'finance:receipts:read','finance:receipts:submit','finance:receipts:review','finance:receipts:approve',
    'finance:cash:read','finance:cash:manage','finance:cash:approve'];
  const custodian=assignment({
    type:'inventory-custodian',
    resource:{type:'location',id:'rack-a',organizationId:org.id},
    scope:{type:'resource',resourceType:'location',id:'rack-a',organizationId:org.id}
  });
  for(const permission of permissions){
    assert.equal(allowed({resource:target,permission,assignments:[custodian]}),false);
    assert.deepEqual(permissionCatalog[permission],{status:'active',allowedScopes:['organization']});
    const holders=Object.values(systemRoles).filter(role=>role.permissions.includes(permission));
    assert.deepEqual(holders.map(role=>role.id).sort(),['org-manager','platform-superadmin']);
    const role=custom({permissions:[permission]});
    for(const requested of permissions){
      assert.equal(allowed({resource:target,permission:requested,roles:[role],grants:[grant(role.id)]}),requested===permission);
    }
  }
  assert.equal(permissionCatalog['inventory:*'].status,'planned');
});
const delegation=()=>{
  const roles=[custom({id:'supervisor-test',permissions:[...systemRoles.supervisor.permissions]})];
  const giver={actor:actor('fictional-supervisor',{category:'supervisor'}),roles,grants:[grant('supervisor-test',{id:'supervisor-source',uid:'fictional-supervisor',validUntil:NOW+2000})]};
  const a=assignment({authority:'delegated',grantorUid:giver.actor.uid,grantorSourceIds:['supervisor-source']});
  return {giver,a,input:context({...giver,target:actor(),assignment:a})};
};

test('catalog, nested system roles and assignment kinds are immutable; planned permissions stay unavailable',()=>{
  assert.equal(permissionCatalog['events:read'].status,'active');
  assert.equal(permissionCatalog['finance:*'].status,'planned');
  assert.throws(()=>systemRoles.staff.permissions.push('system:roles:manage'),TypeError);
  assert.throws(()=>assignmentTypes['event-pic'].packages['legacy-read'].push('events:edit'),TypeError);
  for(const r of Object.values(systemRoles))assert.equal(validateRole(r).allowed,true,r.id);
  assert.equal(validateRole(custom({permissions:['partners:read']})).allowed,true);
  assert.equal(allowed({permission:'finance:*',assignments:[assignment()]}),false);
  assert.deepEqual(permissionCatalog['team:read'],{status:'active',allowedScopes:['event']});
});

test('Phase 2 catalog activates eight permissions; contact category denies org grants but not absolute Superadmin (K1)',()=>{
  for(const code of ['partners:read','partners:write','partner-contact:read','team:read','partners:kinds:manage','divisions:manage','tags:define','tags:assign'])assert.equal(permissionCatalog[code].status,'active',code);
  for(const role of ['org-manager','supervisor','staff'])for(const code of ['partners:read','partners:write','partner-contact:read','divisions:manage'])assert.ok(systemRoles[role].permissions.includes(code));
  for(const role of ['org-manager','supervisor'])assert.ok(systemRoles[role].permissions.includes('tags:assign'));
  for(const code of ['stories:read','stories:write']){assert.equal(permissionCatalog[code].status,'active',code);for(const role of ['org-manager','supervisor','staff','platform-superadmin'])assert.ok(systemRoles[role].permissions.includes(code),role+code);for(const role of ['volunteer','leader','org-viewer'])assert.ok(!systemRoles[role].permissions.includes(code),role+code);}
  assert.equal(systemRoles.staff.permissions.includes('tags:assign'),false);
  // Lama: platform-superadmin bervolunteer juga ditolak. Baru: Superadmin absolut (K1), sama dengan students:private:read.
  assert.equal(allowed({actor:actor(undefined,{category:'volunteer'}),grants:[grant('org-manager')],permission:'partner-contact:read'}),false);
  assert.equal(allowed({actor:actor(undefined,{category:'volunteer'}),grants:[superGrant()],permission:'partner-contact:read'}),true);
});

test('custom roles validate stable IDs, active permission sets, scopes and protected system identities',()=>{
  assert.equal(validateRole(custom()).allowed,true);
  for(const patch of [{id:'ab'},{id:'A-custom'},{id:'a'.repeat(49)},{label:''},{permissions:['events:read','events:read']},{permissions:['unknown']},{allowedScopes:['unknown']},{allowedScopes:[]},{status:'deleted'},{kind:'other'},{id:'platform-superadmin'},{permissions:['system:roles:manage']}])assert.equal(validateRole(custom(patch)).allowed,false,JSON.stringify(patch));
  assert.equal(validateRole({...systemRoles.staff,status:'archived'}).allowed,false);
  assert.equal(validateRole({...systemRoles.staff,permissions:['events:publish']}).allowed,false);
});

test('default deny; active roles combine; label and display order do not affect permissions',()=>{
  assert.equal(allowed({}),false);
  const roles=[custom(),custom({id:'other-role',permissions:['events:edit']})];
  const grants=[grant('fictional-custom'),grant('other-role',{id:'second-grant'})];
  assert.equal(allowed({roles,grants,permission:'events:edit'}),true);
  assert.equal(allowed({roles:roles.map(r=>({...r,label:'Diganti',order:99})),grants}),true);
  assert.equal(allowed({roles:roles.map(r=>({...r,status:'archived'})),grants}),false);
});

test('principal validation includes provider, verified identity, recovery lock and current session revision',()=>{
  for(const patch of [{uid:''},{status:'suspended'},{identityVerified:false},{providerActive:false},{recoveryLock:true},{accountRevision:0},{identityRevision:0},{sessionRevision:1}])assert.equal(allowed({actor:actor(undefined,patch),grants:[superGrant()]}),false,JSON.stringify(patch));
  for(const now of [undefined,NaN,-1,'1800000000000'])assert.equal(allowed({now,grants:[grant()]}),false);
});

// Lama: pembatasan basi (revisi akun/identitas berbeda) gugur. Baru (R3, keputusan pengguna 16 Nov 2026): pembatasan tetap berlaku (fail-closed).
test('revocation and reactivation cannot revive stale grants or assignments; restrictions stay in force (§12.3, R3)',()=>{
  assert.equal(allowed({grants:[grant()]}),true);
  assert.equal(allowed({grants:[grant('staff',{status:'revoked'})]}),false);
  for(const source of ['grants','assignments']){
    const input={[source]:[source==='grants'?grant():assignment()]};
    assert.equal(allowed(input),true);
    assert.equal(allowed({...input,actor:actor(undefined,{accountRevision:4,sessionRevision:4})}),false);
    assert.equal(allowed({...input,actor:actor(undefined,{identityRevision:4})}),false);
  }
  const restriction={...grant(),permission:'events:read'};
  assert.equal(allowed({grants:[grant()],restrictions:[restriction]}),false);
  assert.equal(allowed({grants:[grant()],restrictions:[{...restriction,accountRevision:1,identityRevision:1}]}),false);
  // Reaktivasi: revisi aktor naik, pemberian basi gugur, pembatasan lama tetap menolak.
  const reactivated=actor(undefined,{accountRevision:4,sessionRevision:4,identityRevision:5});
  assert.equal(allowed({actor:reactivated,grants:[grant()],restrictions:[restriction]}),false);
  assert.equal(allowed({actor:reactivated,grants:[grant('staff',{accountRevision:4,identityRevision:5})]}),true);
  assert.equal(allowed({actor:reactivated,grants:[grant('staff',{accountRevision:4,identityRevision:5})],restrictions:[restriction]}),false);
  // Pembatasan hanya gugur karena status, uid lain, atau masa berlaku; masa berlaku rusak tidak melepasnya.
  for(const patch of [{status:'revoked'},{uid:'fictional-other'},{validUntil:NOW}])assert.equal(allowed({grants:[grant()],restrictions:[{...restriction,...patch}]}),true,JSON.stringify(patch));
  assert.equal(allowed({grants:[grant()],restrictions:[{...restriction,validUntil:'rusak'}]}),false);
});

test('time boundaries use caller snapshot: validFrom inclusive, validUntil exclusive; recheck before commit',()=>{
  const g=grant('staff',{validFrom:NOW,validUntil:NOW+1});
  assert.equal(allowed({grants:[g],now:NOW-1}),false);
  assert.equal(allowed({grants:[g],now:NOW}),true);
  assert.equal(allowed({grants:[g],now:NOW+1}),false);
  const a=assignment({validUntil:NOW+1});
  assert.equal(allowed({assignments:[a]}),true);
  assert.equal(allowed({assignments:[a],now:NOW+1}),false);
  assert.equal(allowed({assignments:[assignment({validUntil:undefined})]}),false);
  assert.equal(allowed({assignments:[assignment({validUntil:NOW+8*DAY})]}),false);
  assert.equal(allowed({assignments:[a],resource:resource({event:{...resource().event,startAt:undefined}})}),false);
});

test('restrictions win over every ordinary source and report the denying source',()=>{
  const restriction={...grant('staff',{id:'restriction'}),permission:'events:read'};
  const value=context({grants:[grant()],assignments:[assignment()],restrictions:[restriction]});
  assert.deepEqual(evaluate(value),{allowed:false,reasons:['Dibatasi: restriction']});
  assert.equal(evaluate({...value,grants:[superGrant()]}).allowed,true);
  for(const [permission,{status}] of Object.entries(permissionCatalog))if(status==='planned')assert.equal(allowed({permission,grants:[superGrant()]}),false,permission);
  assert.equal(allowed({permission:'events:edit',grants:[superGrant()]}),true);
  assert.equal(allowed({permission:'nonexistent',grants:[superGrant()]}),false);
  assert.equal(allowed({grants:[superGrant({validUntil:NOW+1})]}),false);
});

test('organization, program, event and resource scopes isolate access (§8.3, §8.5)',()=>{
  assert.equal(allowed({grants:[grant()]}),true);
  assert.equal(allowed({grants:[grant('staff',{scope:{type:'organization',organizationId:'other'}})]}),false);
  assert.equal(allowed({grants:[grant('staff',{scope:{type:'program',organizationId:'fictional-org',programId:'fictional-program'}})]}),true);
  assert.equal(allowed({grants:[grant('staff',{scope:{type:'program',organizationId:'fictional-org',programId:'other'}})]}),false);
  assert.equal(allowed({actor:actor(undefined,{category:'volunteer'}),assignments:[assignment()]}),true);
  assert.equal(allowed({assignments:[assignment()],resource:resource({id:'other',event:{...resource().event,id:'other'}})}),false);
  assert.equal(allowed({assignments:[assignment()],permission:'events:publish'}),false);
  assert.equal(allowed({grants:[grant('staff',{scope:{type:'platform'}})]}),false);
});

test('authoritative ancestry rejects forged copies and event/program movement (§12.4)',()=>{
  for(const r of [resource({organizationId:'other'}),resource({organization:{id:'other',status:'active'}}),resource({event:{...resource().event,organizationId:'other'}}),resource({program:{...resource().program,organizationId:'other'}}),resource({programId:'other'}),resource({previous:{type:'event',id:'fictional-event',organizationId:'other'}}),resource({type:'program',id:'fictional-program',previous:{type:'program',id:'fictional-program',organizationId:'other'}})])assert.equal(allowed({resource:r,grants:[superGrant()]}),false);
  assert.equal(allowed({assignments:[assignment({resource:{type:'event',id:'fictional-event',organizationId:'other'}})]}),false);
});

test('legacy group scope requires complete tuple in the organization legacy source',()=>{
  const group={type:'group',id:'fictional-group',organizationId:'fictional-org',organization:organization(),namespace:'test-authz',schoolId:'fictional-school',groupId:'fictional-group',legacySource:{organizationId:'fictional-org',namespace:'test-authz',status:'active',scopes:[{schoolId:'fictional-school',groupId:'fictional-group',serviceSessionId:'fictional-session'}]}};
  const g=grant('legacy-admin-pic',{scope:{type:'group',organizationId:'fictional-org',namespace:'test-authz',schoolId:'fictional-school',groupId:'fictional-group'}});
  assert.equal(allowed({resource:group,grants:[g],permission:'devices:pairing:read'}),true);
  for(const r of [{...group,schoolId:undefined},{...group,legacySource:{...group.legacySource,scopes:[]}},{...group,namespace:'test-other'},{...group,legacySource:{...group.legacySource,scopes:[{schoolId:group.schoolId,groupId:group.groupId}]}}])assert.equal(allowed({resource:r,grants:[g],permission:'devices:pairing:read'}),false);
  assert.equal(allowed({resource:group,grants:[{...g,scope:{...g.scope,schoolId:undefined}}],permission:'devices:pairing:read'}),false);
});

test('volunteer/mentor categories never receive private child data through custom or base roles (§12.8)',()=>{
  const r=custom({permissions:['students:private:read']}),g=grant(r.id);
  assert.equal(validateRole({...r,base:true}).allowed,false);
  assert.equal(validateRole(custom({base:true})).allowed,false);
  assert.equal(validateRole(custom({base:true,permissions:[]})).allowed,true);
  for(const category of ['volunteer','mentor','org-manager','org-owner',undefined])assert.equal(allowed({actor:actor(undefined,{category}),roles:[r],grants:[g],permission:'students:private:read'}),false);
  for(const category of ['staff','supervisor','leader'])assert.equal(allowed({actor:actor(undefined,{category}),roles:[r],grants:[g],permission:'students:private:read'}),true);
  assert.equal(allowed({actor:actor(undefined,{category:'volunteer'}),grants:[superGrant()],permission:'students:private:read'}),true);
});

test('partner contacts need staff-or-higher category, including accounts without a category (fail-closed)',()=>{
  const r=custom({permissions:['partner-contact:read']}),g=grant(r.id);
  for(const category of ['volunteer','mentor',undefined])assert.equal(allowed({actor:actor(undefined,{category}),roles:[r],grants:[g],permission:'partner-contact:read'}),false);
  for(const category of ['staff','supervisor','leader'])assert.equal(allowed({actor:actor(undefined,{category}),roles:[r],grants:[g],permission:'partner-contact:read'}),true);
  assert.equal(allowed({actor:actor(undefined,{category:undefined}),grants:[superGrant()],permission:'partner-contact:read'}),true,'Superadmin absolut (K1)');
});

test('delegation is bounded by kind and grantor source expiry; revoked grantor invalidates assignments (§12.2)',()=>{
  const {giver,a,input}=delegation();
  assert.equal(checkAssignment(input).allowed,true);
  assert.equal(allowed({assignments:[a],grantors:[giver]}),true);
  assert.equal(checkAssignment({...input,assignment:{...a,validUntil:NOW+2001}}).allowed,false);
  assert.equal(allowed({assignments:[a],grantors:[{...giver,grants:[]}]}),false);
  assert.equal(allowed({assignments:[a],grantors:[{...giver,grants:[{...giver.grants[0],status:'revoked'}]}]}),false);
  assert.equal(allowed({assignments:[a],grantors:[{...giver,actor:{...giver.actor,accountRevision:3,sessionRevision:3}}]}),false);
  assert.equal(allowed({assignments:[a],grantors:[giver],now:NOW+2000}),false);
  assert.equal(allowed({assignments:[{...a,grantorSourceIds:['other']}],grantors:[giver]}),false);
});

test('delegation rejects missing subset, chains, self escalation and global grants (§8.8)',()=>{
  const {giver,a,input}=delegation();
  const weak=custom({permissions:['assignments:manage'],allowedScopes:['organization']});
  assert.equal(checkAssignment({...input,roles:[weak],grants:[grant(weak.id,{uid:giver.actor.uid,id:'supervisor-source'})]}).allowed,false);
  assert.equal(checkAssignment({...input,grants:[],assignments:[assignment({uid:giver.actor.uid})]}).allowed,false);
  assert.equal(checkAssignment({...input,assignment:{...a,grantorUid:'other'}}).allowed,false);
  assert.equal(checkAssignment({...input,target:giver.actor,assignment:{...a,uid:giver.actor.uid},roles:[weak],grants:[grant(weak.id,{uid:giver.actor.uid,id:'supervisor-source'})]}).allowed,false);
  assert.equal(checkGrantChange({...input,change:superGrant({uid:'fictional-target'}),target:actor('fictional-target')}).allowed,false);
});

test('superadmin assignment is independent of later grantor revocation; legacy package cannot be newly issued',()=>{
  const input=context({grants:[superGrant()],target:actor(),assignment:assignment({grantorUid:'fictional-user'})});
  assert.equal(checkAssignment(input).allowed,true);
  assert.equal(allowed({assignments:[input.assignment],grantors:[]}),true);
  assert.equal(checkAssignment({...input,assignment:{...input.assignment,package:'legacy-read'}}).allowed,false);
  assert.equal(checkAssignment({...input,assignment:{...input.assignment,validUntil:NOW+8*DAY}}).allowed,false);
});

test('grant mutations require platform authority and current target binding; superadmin cannot expire',()=>{
  const input=context({grants:[superGrant()],target:actor('fictional-target'),change:grant('staff',{uid:'fictional-target'})});
  assert.equal(checkGrantChange(input).allowed,true);
  for(const patch of [{accountRevision:1},{identityRevision:1},{validUntil:NOW},{validUntil:NOW-2000},{scope:{type:'platform'}},{status:'unknown'}])assert.equal(checkGrantChange({...input,change:{...input.change,...patch}}).allowed,false);
  assert.equal(checkGrantChange({...input,change:superGrant({uid:'fictional-target',validUntil:NOW+1000})}).allowed,false);
  assert.equal(checkGrantChange({...input,change:superGrant({uid:'fictional-target'})}).allowed,true);
});

const securitySources=()=>[
  {model:'new',actor:actor('fictional-first'),grant:superGrant({id:'new-source',uid:'fictional-first'})},
  {model:'a1',actor:actor('fictional-second'),grant:{...grant('unused',{id:'a1-source',uid:'fictional-second'}),role:'superadmin',scope:{organizationId:null}}}
];
test('shared superadmin guard counts distinct principals from A1 and new model; stale sources do not count (§12.5)',()=>{
  const sources=securitySources();
  assert.equal(checkSuperadminGuard(sources,{now:NOW,removeSourceIds:['new-source']}).allowed,true);
  assert.equal(checkSuperadminGuard(sources,{now:NOW,removeSourceIds:['new-source','a1-source']}).allowed,false);
  assert.equal(checkSuperadminGuard(sources.map(s=>({...s,grant:{...s.grant,accountRevision:1}})),{now:NOW}).allowed,false);
  assert.equal(checkSuperadminGuard([{...sources[0],grant:{...sources[0].grant,validUntil:NOW+1}}],{now:NOW}).allowed,false);
  assert.equal(checkSuperadminGuard(sources,{now:NOW,deactivateUids:['fictional-first','fictional-second']}).allowed,false);
});

test('serialized snapshot simulation rejects crossing revocations and revoke versus suspend on retry',()=>{
  for(const second of [{removeSourceIds:['a1-source']},{deactivateUids:['fictional-second']}]){
    const sources=securitySources();
    assert.equal(checkSuperadminGuard(sources,{now:NOW,removeSourceIds:['new-source']}).allowed,true);
    assert.equal(checkSuperadminGuard(sources,{now:NOW,...second}).allowed,true);
    const committed=sources.filter(s=>s.grant.id!=='new-source');
    assert.equal(checkSuperadminGuard(committed,{now:NOW,...second}).allowed,false);
  }
});

test('concurrent assignment validation rechecks authoritative grantor snapshot before commit',()=>{
  const {input}=delegation();
  assert.equal(checkAssignment(input).allowed,true);
  assert.equal(checkAssignment({...input,grants:input.grants.map(g=>({...g,status:'revoked'}))}).allowed,false);
  assert.equal(checkAssignment({...input,now:NOW+2000}).allowed,false);
});

test('restore uses current permissions, does not resurrect assignments and rejects authorization payloads (§12.7)',()=>{
  const document={type:'event',id:'fictional-event',value:{organizationId:'fictional-org',programId:'fictional-program',picMembershipId:'former-pic'}};
  const input=context({assignments:[assignment()]});
  assert.equal(checkRestore(input,document).allowed,true);
  assert.equal(checkRestore({...input,assignments:[assignment({status:'revoked'})]},document).allowed,false);
  assert.equal(checkRestore(input,{...document,value:{organizationId:'other'}}).allowed,false);
  assert.equal(checkRestore(input,{...document,value:{...document.value,programId:'other'}}).allowed,false);
  assert.equal(checkRestore({...input,resource:resource({event:{...resource().event,status:'published'}})},document).allowed,false);
  for(const type of ['assignment','grant','restriction','msaRoles'])assert.equal(checkRestore(input,{...document,type}).allowed,false);
  for(const key of ['assignments','restrictions','grants','roles','defaultMentorAssignments','msaAssignments'])assert.equal(checkRestore(input,{...document,value:{...document.value,nested:{[key]:[]}}}).allowed,false);
  assert.deepEqual(input.assignments,[assignment()]);
  for(const type of ['inventory','finance']){
    const currentAuth=context({grants:[superGrant()],resource:resource({type})});
    assert.equal(checkRestore(currentAuth,{...document,type}).allowed,false,type);
  }
});

test('step-up fingerprint is stable, binds operation and complete content, rejects lossy JSON',()=>{
  assert.equal(operationFingerprint('save',{a:1,b:[2,3]}),operationFingerprint('save',{b:[2,3],a:1}));
  assert.notEqual(operationFingerprint('save',{a:1}),operationFingerprint('revoke',{a:1}));
  assert.notEqual(operationFingerprint('save',{a:1}),operationFingerprint('save',{a:2}));
  for(const value of [undefined,{a:undefined},{a:NaN},new Date(),{a:1n},Array(1),{nested:{password:'fictional-only'}}])assert.throws(()=>operationFingerprint('save',value));
  for(const key of ['newPassword','currentPassword','passwordConfirm','NEWPASSWORD','pass','clientSecret','accessToken']){
    for(const value of [{[key]:'fictional-only'},{nested:{[key]:'fictional-only'}},{nested:[{[key]:'fictional-only'}]}])assert.throws(()=>operationFingerprint('save',value),undefined,key);
  }
});

test('step-up binds session, uid, operation, body and two-minute lifetime; snapshot consumption prevents replay (§12.6)',()=>{
  const request={sessionId:'fictional-session',uid:'fictional-user',operation:'grant-save',value:{reason:'Uji fiktif',target:'fictional-target'},now:NOW,consumed:false};
  const token={id:'fictional-step-up',sessionId:request.sessionId,uid:request.uid,operation:request.operation,fingerprint:operationFingerprint(request.operation,request.value),issuedAt:NOW,expiresAt:NOW+120000};
  assert.equal(checkStepUp(token,request).allowed,true);
  for(const patch of [{sessionId:'other'},{uid:'other'},{operation:'grant-revoke'},{value:{...request.value,target:'other'}},{now:NOW+120000},{now:NOW-1},{consumed:true},{consumed:undefined}])assert.equal(checkStepUp(token,{...request,...patch}).allowed,false);
  assert.equal(checkStepUp({...token,expiresAt:NOW+120001},request).allowed,false);
  let consumed=false;
  const consume=()=>{const r=checkStepUp(token,{...request,consumed});if(r.allowed)consumed=true;return r.allowed;};
  assert.equal(consume(),true);assert.equal(consume(),false);
});

test('legacy switches are independent and mapping does not mutate inputs',()=>{
  const input=legacyFixture(),before=structuredClone(input),mapped=mapLegacy(input);
  assert.deepEqual(input,before);
  assert.equal(mapped.grants.length,2);assert.equal(mapped.assignments.length,1);
  assert.deepEqual(mapLegacy({...input,switches:{}}),{grants:[],assignments:[],roles:[],eligibilities:[],legacyRoles:[]});
  assert.equal(mapLegacy({...input,switches:{memberships:true}}).grants.length,1);
  assert.equal(mapLegacy({...input,switches:{eventGrants:true}}).grants.length,1);
  assert.equal(allowed({...mapped}),true);
  assert.equal(allowed({...mapped,permission:'events:edit'}),false);
  assert.equal(allowed({roles:mapped.roles,assignments:mapped.assignments}),true);
});

test('legacy PIC eligibility alone grants no read or edit; malformed/revoked/unbound sources never map (§12.1)',()=>{
  const eligibleOnly=mapLegacy(legacyFixture('viewer',['events:pic']));
  assert.equal(eligibleOnly.eligibilities.length,1);
  assert.equal(eligibleOnly.assignments.length,0);
  assert.equal(allowed({...eligibleOnly}),false);
  assert.equal(allowed({...eligibleOnly,permission:'events:edit'}),false);
  for(const patch of [{status:'revoked'},{accountRevision:1},{identityRevision:1},{membershipRevision:1},{permissions:['events:read','events:read']},{permissions:['events:read','unknown']}]){
    const input=legacyFixture();input.eventGrants[0]={...input.eventGrants[0],...patch};
    assert.equal(allowed({...mapLegacy(input)}),false);
  }
  const input=legacyFixture();input.memberships[0].status='revoked';
  assert.equal(mapLegacy(input).grants.length,0);
});

// Minimal read-only transaction fixture executes the existing authority functions, not copies of their rules.
const enabledContexts=new WeakSet();
function oldRuntime(fixture,t){
  if(!enabledContexts.has(t)){
    enabledContexts.add(t);
    const previous=Object.fromEntries(['ABC_MSA_STAGE8','ABC_MSA_STAGE9A','ABC_MSA_STAGE9B1'].map(k=>[k,process.env[k]]));
    for(const k of Object.keys(previous))process.env[k]='1';
    t.after(()=>{for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
  }
  const rows=new Map(),put=(col,row,key=row.id)=>rows.set(col+'/'+key,row);
  put('msaAccounts',{uid:fixture.actor.uid,state:'active',provisioning:'ready',identity:{state:'verified',revision:fixture.actor.identityRevision},revision:fixture.actor.accountRevision,roles:[]},fixture.actor.uid);
  fixture.organizations.forEach(r=>put('msaCoreOrganizations',r));
  fixture.memberships.forEach(r=>put('msaCoreMemberships',r));
  fixture.eventGrants.forEach(r=>put('msaEventGrants',r,coreMembershipId(r.organizationId,r.uid)));
  fixture.accounts.forEach(r=>put('msaAccounts',r,r.uid));
  fixture.legacyOrganizations.forEach(r=>put('msaOrganizations',r));
  // Fixture rows only live in doc collections, so M3 owner queries (where/where/limit) are empty.
  const query={where:()=>query,limit:()=>query,query:true},root={id:'test-authz',collection:col=>({...query,doc:key=>({path:col+'/'+key})})};
  const tx={get:async ref=>ref.query?{size:0,docs:[]}:{data:()=>rows.get(ref.path)},getAll:async(...refs)=>Promise.all(refs.map(ref=>tx.get(ref)))};
  const db={runTransaction:async fn=>fn(tx)},auth={getUser:async uid=>({uid,disabled:false})};
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}}),events=createMsaEvents({db,root,auth,core}),accounts=createMsaAccounts({db,root,auth,assertLocal:()=>{}});
  return {core,events,accounts,tx,oldActor:{uid:fixture.actor.uid,revision:fixture.actor.accountRevision,check:async()=>true}};
}
const decision=async fn=>{try{await fn();return true;}catch(e){if([401,403].includes(e.status))return false;throw e;}};

test('M1 parity executes Stage 8 member and Stage 9 access against representative active and invalid fixtures',async t=>{
  for(const role of ['owner','manager','viewer'])for(const patch of [{},{status:'revoked'},{accountRevision:1},{identityRevision:1},{permissions:['organization:read']}]){
    const f=legacyFixture(role);if(role==='owner')f.organizations[0].ownerUid=f.actor.uid;
    Object.assign(f.memberships[0],patch);
    const old=oldRuntime(f,t),mapped=mapLegacy(f);
    for(const permission of [...new Set(Object.values(coreRoles).flat())]){
      const oldDecision=await decision(()=>old.core.authority.member(old.tx,old.oldActor,'fictional-org',permission));
      assert.equal(allowed({...mapped,permission}),oldDecision,role+' '+permission+' '+JSON.stringify(patch));
    }
    for(const permission of ['events:read','events:edit','events:publish']){
      const oldDecision=await decision(()=>old.events.authority.access(old.tx,old.oldActor,'fictional-org',permission));
      assert.equal(allowed({...mapped,permission}),oldDecision,role+' '+permission+' '+JSON.stringify(patch));
    }
  }
});

test('M1 parity executes A1 role access; A1 operational roles never acquire Stage 8/9 powers',async t=>{
  for(const legacyRole of ['superadmin','admin','pic','volunteer'])for(const status of ['active','revoked']){
    const f=legacyFixture();f.switches={accounts:true};
    f.legacyOrganizations=[{id:'fictional-org',state:'active',programIds:['fictional-program'],events:[{id:'fictional-event',programId:'fictional-program'}]}];
    f.accounts=[{uid:f.actor.uid,state:'active',provisioning:'ready',revision:2,identity:{state:'verified',revision:3},roles:[{id:'a1-role',role:legacyRole,status,scope:legacyRole==='superadmin'?{organizationId:null}:{organizationId:'fictional-org',programId:'fictional-program',eventId:'fictional-event'}}]}];
    const old=oldRuntime(f,t),mapped=mapLegacy(f);
    for(const requested of ['admin','pic','volunteer']){
      const before=await decision(()=>old.accounts.access(f.actor.uid,2,{role:requested,scope:{organizationId:'fictional-org',programId:'fictional-program',eventId:'fictional-event'}}));
      assert.equal(evaluateLegacyAccess(context(mapped),requested).allowed,before,legacyRole+' '+status+' '+requested);
    }
    assert.equal(allowed({...mapped}),false);
    assert.equal(allowed({...mapped,permission:'system:accounts:manage'}),legacyRole==='superadmin'&&status==='active');
    const other=resource({id:'other-event',event:{...resource().event,id:'other-event'}});
    assert.equal(evaluateLegacyAccess(context({...mapped,resource:other}),'pic').allowed,false);
  }
});

test('Stage 9 mapping parity includes lifecycle grants and calendar gate; bad membership keys cannot become virtual authority',async t=>{
  for(const permissions of [['events:read'],['events:create','events:edit'],['events:publish','events:cancel','events:calendar:read'],['events:pic'],['events:read','unknown']]){
    const f=legacyFixture('viewer',permissions),old=oldRuntime(f,t),mapped=mapLegacy(f);
    for(const permission of ['events:read','events:create','events:edit','events:publish','events:cancel','events:calendar:read']){
      const before=await decision(()=>old.events.authority.access(old.tx,old.oldActor,'fictional-org',permission));
      assert.equal(allowed({...mapped,permission}),before,permissions+' '+permission);
    }
  }
  const f=legacyFixture('viewer',['events:read','events:publish']);
  assert.equal(allowed({...mapLegacy({...f,switches:{eventGrants:true,calendar:false}})}),false);
  f.memberships[0].id='wrong-membership-key';
  assert.equal(mapLegacy(f).grants.length,0);
});

test('grant target, delegation grantor and remaining superadmins do not require a logged-in session',()=>{
  const target=actor('fictional-target',{sessionRevision:undefined});
  assert.equal(checkGrantChange(context({grants:[superGrant()],target,change:grant('staff',{uid:target.uid})})).allowed,true);
  const {giver,a}=delegation();
  assert.equal(allowed({assignments:[a],grantors:[{...giver,actor:{...giver.actor,sessionRevision:undefined}}]}),true);
  assert.equal(checkSuperadminGuard(securitySources().map(s=>({...s,actor:{...s.actor,sessionRevision:undefined}})),{now:NOW}).allowed,true);
});

test('mentor metadata validates legacy effective bounds; event-team grants no edit; unimplemented custodian powers remain unavailable',()=>{
  const group={type:'group',id:'fictional-group',organizationId:'fictional-org',organization:organization(),namespace:'test-authz',schoolId:'fictional-school',groupId:'fictional-group',legacyEffectiveUntil:NOW+1000,legacySource:{organizationId:'fictional-org',namespace:'test-authz',status:'active',scopes:[{schoolId:'fictional-school',groupId:'fictional-group',serviceSessionId:'fictional-session'}]}};
  const a=assignment({type:'mentor',grantorUid:'fictional-user',resource:{type:'group',id:group.id,organizationId:group.organizationId},scope:{type:'resource',resourceType:'group',id:group.id,organizationId:group.organizationId}});
  const input=context({grants:[superGrant()],resource:group,target:actor(),assignment:a});
  assert.equal(checkAssignment(input).allowed,true);
  assert.equal(checkAssignment({...input,assignment:{...a,validUntil:NOW+1001}}).allowed,false);
  assert.equal(allowed({assignments:[assignment({type:'event-team'})]}),true);
  assert.equal(allowed({permission:'events:edit',assignments:[assignment({type:'event-team'})]}),false);
  assert.equal(allowed({assignments:[assignment({type:'constructor'})]}),false);
  assert.equal(allowed({permission:'inventory:*',assignments:[assignment({type:'inventory-custodian'})]}),false);
});

test('2F rundown grants: managers publish, staff and event PIC edit, team reads, leader and viewer have none',()=>{
  const ok=(roleOrAssignment,permission,kind='role')=>allowed({permission,...(kind==='role'?{grants:[grant(roleOrAssignment)]}:{assignments:[roleOrAssignment]})});
  for(const r of ['org-manager','supervisor'])for(const p of ['read','edit','publish'])assert.equal(ok(r,'rundown:'+p),true,r+p);
  assert.deepEqual(['read','edit','publish'].map(p=>ok('staff','rundown:'+p)),[true,true,false]);
  for(const r of ['leader','org-viewer','volunteer'])assert.equal(ok(r,'rundown:read'),false,r);
  assert.deepEqual(['read','edit','publish'].map(p=>ok(assignment(),'rundown:'+p,'assignment')),[true,true,false]);
  for(const type of ['event-team','event-division'])assert.deepEqual(['read','edit','publish'].map(p=>ok(assignment({type}),'rundown:'+p,'assignment')),[true,false,false],type);
});

test('K19 custodian assignment covers its location and descendants only when ABC_MSA_INVENTORY_CUSTODIAN=1',()=>{
  const org=organization(),previous=process.env.ABC_MSA_INVENTORY_CUSTODIAN;
  const place=(id,ancestorIds)=>({type:'location',id,organizationId:org.id,organization:org,location:{id,organizationId:org.id,status:'active',ancestorIds}});
  const room=place('room-a',['building-a','floor-a']),rack=place('rack-a',['building-a','floor-a','room-a']),other=place('room-b',['building-a','floor-a']);
  const orgTarget={type:'organization',id:org.id,organizationId:org.id,organization:org};
  const custody=assignment({type:'inventory-custodian',resource:{type:'location',id:'room-a',organizationId:org.id},
    scope:{type:'resource',resourceType:'location',id:'room-a',organizationId:org.id},validFrom:NOW-1000,validUntil:NOW+300*DAY});
  const ok=(resource,permission,a=custody)=>allowed({resource,permission,assignments:[a]});
  try{
    delete process.env.ABC_MSA_INVENTORY_CUSTODIAN;
    assert.equal(ok(room,'inventory:stock:record'),false);
    process.env.ABC_MSA_INVENTORY_CUSTODIAN='1';
    for(const permission of custodianPermissions){
      assert.equal(ok(room,permission),true,permission);
      assert.equal(ok(rack,permission),true,'descendant '+permission);
      assert.equal(ok(other,permission),false,'sibling '+permission);
      assert.equal(ok(orgTarget,permission),false,'organization '+permission);
    }
    for(const permission of ['inventory:counts:approve','inventory:transfers:manage','inventory:loans:request','inventory:loans:approve','inventory:items:manage','inventory:locations:manage'])
      assert.equal(ok(room,permission),false,permission);
    assert.equal(ok(room,'inventory:stock:record',{...custody,validUntil:NOW+366*DAY}),false,'annual review bound');
    assert.equal(ok(place('room-a',['building-a','floor-a']),'inventory:stock:record',{...custody,resource:{...custody.resource,organizationId:'other-org'}}),false);
  }finally{
    if(previous===undefined)delete process.env.ABC_MSA_INVENTORY_CUSTODIAN;else process.env.ABC_MSA_INVENTORY_CUSTODIAN=previous;
  }
});

test('5A D4: only the leader role (and the platform superadmin, which holds every active permission) gets reports:organization:read',()=>{
  assert.equal(permissionCatalog['reports:organization:read'].status,'active');
  assert.deepEqual(permissionCatalog['reports:organization:read'].allowedScopes,['organization']);
  const holders=Object.values(systemRoles).filter(r=>r.permissions.includes('reports:organization:read')).map(r=>r.id).sort();
  assert.ok(holders.includes('leader'));
  for(const id of holders)assert.ok(['leader','platform-superadmin'].includes(id),id);
  // The leader still holds no module read permission: rows stay closed.
  for(const p of ['events:read','finance:receipts:read','finance:cash:read','inventory:stock:read','volunteers:read','office:attendance:review'])
    assert.equal(systemRoles.leader.permissions.includes(p),false,p);
});

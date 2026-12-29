import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaInvitations,followUpKind,renderMessage} from '../backend/msa-invitations.mjs';
import {createMsaVolunteers} from '../backend/msa-volunteers.mjs';
import {permissionCatalog,assignmentTypes} from '../backend/msa-authz.mjs';

const NOW=1800000000000,DAY=86400000,phone='08123450001',mail='fiktif@example.test';
function fixture(t,{role='org-manager',category='staff',namespace='test-invitations',scope}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='1');
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row)),clock={t:NOW};
  const query=(name,filters=[],max=Infinity,after=null)=>({name,filters,max,after,doc:id=>({path:name+'/'+id,id,collection:sub=>query(name+'/'+id+'/'+sub)}),where:(k,op,v)=>{assert.ok(['==','array-contains','>='].includes(op));return query(name,[...filters,[k,v,op]],max,after);},limit:n=>query(name,filters,n,after),startAfter:doc=>query(name,filters,max,doc?.id??doc)});
  const root={id:namespace,collection:name=>query(name)},auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);let found=[...data].filter(([k,v])=>k.startsWith(ref.prefix??ref.name+'/')&&!k.slice(ref.name.length+1).includes('/')&&ref.filters.every(([field,want,op])=>{const have=field.split('.').reduce((value,key)=>value?.[key],v);return op==='array-contains'?have?.includes(want):op==='in'?want.includes(have):op==='>='?have>=want:have===want;})).sort(([a,va],[b,vb])=>String(va?.startDate??'').localeCompare(String(vb?.startDate??''))||a.localeCompare(b));if(ref.after){const idx=found.findIndex(([k])=>k.slice(ref.name.length+1)===ref.after);found=idx>=0?found.slice(idx+1):[];}found=found.slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{assert.ok(!data.has(ref.path));writes.push([ref.path,row]);}};
    const result=await fn(tx);for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }};
  const account=(uid,patch={})=>put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'volunteer',username:uid,fullName:'Relawan '+uid,...patch});
  const grant=(uid,roleId,org='org-a',sc)=>put('msaRoleGrants','grant-'+uid+'-'+org+'-'+roleId,{id:'grant-'+uid+'-'+org+'-'+roleId,uid,roleId,scope:sc??(roleId==='platform-superadmin'?{type:'platform'}:{type:'organization',organizationId:org}),status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  account('user',{category,fullName:'Staf Fiktif'});grant('user',role,'org-a',scope);
  for(const org of ['org-a','org-b'])put('msaCoreOrganizations',org,{id:org,status:'active',revision:1,ownerUid:'owner'});
  const event=(id,patch={})=>put('msaServiceEvents',id,{id,organizationId:'org-a',programId:null,name:'Pelayanan Raya Fiktif',startDate:'2026-12-02',startTime:'09:30',timezone:'Asia/Jakarta',startAt:NOW+DAY,venue:'Ruang Fiktif',status:'published',revision:3,...patch});
  event('e1');
  const volunteer=(uid,{consent=true,status='active',whatsapp=phone,email=mail,org='org-a'}={})=>{account(uid);put('msaVolunteers',uid,{id:uid,uid,organizationIds:[org],displayName:'Relawan Uji '+uid,status,interests:[],skills:[],preferredChannel:'whatsapp',consent:{contact:consent,note:'',recordedAt:1,recordedBy:'user'},revision:1});put('msaVolunteerContacts',uid,{uid,whatsapp,email,revision:1});};
  volunteer('v1');
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{},now:()=>NOW}),actor={uid:'user',revision:1,check:async()=>true},now=()=>clock.t;
  return {data,put,account,grant,event,volunteer,clock,actor,db,root,auth,core,api:createMsaInvitations({db,root,auth,core,now}),volunteers:createMsaVolunteers({db,root,auth,core,now})};
}
const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan undangan fiktif',confirmed:true,...patch});
const act=(f,action,patch={},uid='v1',event='e1',org='org-a')=>f.api.save(f.actor,org,event,uid,control({action,...patch}));
const doc=(f,uid='v1',event='e1')=>[...f.data].find(([k,r])=>k.startsWith('msaInvitations/')&&r.volunteerUid===uid&&r.eventId===event)?.[1];
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status,String(status));

test('invitations: full manual flow with separate message, invitation, assignment and attendance statuses',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;f.volunteer('v2',{whatsapp:'+628123450000'});f.volunteer('v3');
  const candidates=(await a.candidates(u,'org-a','e1')).candidates;assert.deepEqual(candidates.map(c=>[c.uid,c.eligible,c.invited]),[['v1',true,false],['v2',true,false],['v3',true,false]]);
  const preview=await a.preview(u,'org-a','e1','v1',{channel:'whatsapp'});
  assert.equal(preview.templateVersion,'server-v1');assert.equal(preview.kind,'invitation');assert.match(preview.text,/Halo Relawan Uji v1, kami mengundang Anda melayani di Pelayanan Raya Fiktif pada Sabtu, 16 Januari 2027 pukul 09:30 WIB di Ruang Fiktif\./);assert.equal(preview.subject,undefined);
  assert.equal((await a.preview(u,'org-a','e1','v1',{channel:'email'})).subject,'Undangan pelayanan: Pelayanan Raya Fiktif');
  assert.equal([...f.data.keys()].some(k=>k.startsWith('msaInvitations/')),false,'pratinjau tidak menulis');
  assert.equal((await act(f,'create',{channel:'whatsapp'})).revision,1);
  await rejects(()=>act(f,'create',{channel:'whatsapp'}),409);
  const row=doc(f);assert.deepEqual([row.messageStatus,row.invitationStatus,row.messageKind],['draft','pending','invitation']);
  await rejects(()=>act(f,'mark-sent',{expectedRevision:1}),409,'belum dibuka');
  const open=await a.open(u,'org-a','e1','v1',control({expectedRevision:1}));assert.equal(open.url.startsWith('https://wa.me/628123450001?text='),true);assert.ok(decodeURIComponent(open.url).includes('Halo Relawan Uji v1'));
  assert.equal(doc(f).messageStatus,'opened-by-staff');assert.equal(doc(f).invitationStatus,'pending');
  await act(f,'mark-sent',{expectedRevision:2});assert.equal(doc(f).messageStatus,'marked-sent');assert.equal(doc(f).invitationStatus,'pending');
  await act(f,'rsvp',{expectedRevision:3,answer:'accepted',note:'Bisa hadir'});assert.equal(doc(f).invitationStatus,'accepted');assert.equal(doc(f).messageStatus,'marked-sent');assert.equal(doc(f).rsvp.via,'staff');
  assert.equal([...f.data.keys()].some(k=>k.startsWith('msaAssignments/')),false,'RSVP tidak membuat penugasan');
  await act(f,'rsvp',{expectedRevision:4,answer:'declined'});await rejects(()=>act(f,'remind',{expectedRevision:5}),409);
  // Jalur gagal: draft tidak boleh langsung gagal; buka ulang lalu ingatkan.
  await act(f,'create',{channel:'whatsapp'},'v2');await rejects(()=>act(f,'mark-failed',{expectedRevision:1},'v2'),409);
  await a.open(u,'org-a','e1','v2',control({expectedRevision:1}));await act(f,'mark-failed',{expectedRevision:2},'v2');
  assert.equal((await a.open(u,'org-a','e1','v2',control({expectedRevision:3}))).url.startsWith('https://wa.me/628123450000?text='),true,'+ dibuang');
  await act(f,'mark-sent',{expectedRevision:4},'v2');await act(f,'remind',{expectedRevision:5},'v2');
  assert.deepEqual([doc(f,'v2').messageKind,doc(f,'v2').messageStatus,doc(f,'v2').reminderCount],['reminder','draft',1]);
  assert.match((await a.preview(u,'org-a','e1','v2',{channel:'whatsapp'})).text,/pengingat untuk/);
  // Email.
  await act(f,'create',{channel:'email'},'v3');const mailto=(await a.open(u,'org-a','e1','v3',control({expectedRevision:1}))).url;assert.ok(mailto.startsWith('mailto:'+mail+'?subject=Undangan%20pelayanan'));
  // Daftar: empat status terpisah, tanpa kontak.
  f.put('msaAssignments','tim',{id:'tim',uid:'v1',type:'event-team',resource:{type:'event',id:'e1',organizationId:'org-a'},status:'active',validFrom:1});
  for(let i=0;i<250;i++)f.put('msaAssignments','lama-'+i,{id:'lama-'+i,uid:'v1',type:'event-team',resource:{type:'event',id:'lama-'+i,organizationId:'org-a'},status:'active',validFrom:1});
  const list=await a.list(u,'org-a','e1'),r1=list.invitations.find(r=>r.volunteerUid==='v1'),r2=list.invitations.find(r=>r.volunteerUid==='v2');
  assert.deepEqual([r1.messageStatus,r1.invitationStatus,r1.assignment,r1.attendance],['marked-sent','declined',{id:'tim',type:'event-team',status:'active'},'not-recorded']);assert.equal(r2.assignment,null);
  assert.deepEqual(r1.history.map(h=>[h.action,h.messageStatus,h.invitationStatus,h.channel,h.messageKind]),[
    ['create','draft','pending','whatsapp','invitation'],
    ['open','opened-by-staff','pending','whatsapp','invitation'],
    ['mark-sent','marked-sent','pending','whatsapp','invitation'],
    ['rsvp','marked-sent','accepted','whatsapp','invitation'],
    ['rsvp','marked-sent','declined','whatsapp','invitation']
  ]);
  assert.deepEqual(r2.history.map(h=>[h.action,h.messageKind,h.reminderCount??0]),[
    ['create','invitation',0],['open','invitation',0],['mark-failed','invitation',0],['open','invitation',0],['mark-sent','invitation',0],['remind','reminder',1]
  ]);
  assert.equal(r1.history.every(h=>Number.isFinite(h.at)&&!('by' in h)&&!('eventRevision' in h)),true,'riwayat bersih dari identitas staf');
  assert.equal(list.counts.declined,1);assert.equal(list.counts.pending,2);
  assert.deepEqual(list.event,{id:'e1',name:'Pelayanan Raya Fiktif',startDate:'2026-12-02',closed:null});assert.ok(!JSON.stringify(list).includes(mail)&&!JSON.stringify(list).includes('Ruang Fiktif'));
  // Terkait relawan: ringkasan di detail.
  assert.deepEqual((await f.volunteers.detail(u,'org-a','v1')).invitations.map(i=>[i.eventId,i.messageStatus,i.invitationStatus]),[['e1','marked-sent','declined']]);
});

test('invitations: contact appears only in the open link; never in lists, previews, receipts, audit or history',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,numbers=[phone,'628123450001',mail];
  const outputs=[];outputs.push(await a.candidates(u,'org-a','e1'),await a.preview(u,'org-a','e1','v1',{channel:'whatsapp'}));
  outputs.push(await act(f,'create',{channel:'whatsapp'}));const open=await a.open(u,'org-a','e1','v1',control({expectedRevision:1}));assert.ok(open.url.includes('628123450001'));
  outputs.push(await act(f,'mark-sent',{expectedRevision:2}),await act(f,'rsvp',{expectedRevision:3,answer:'tentative',note:'Mungkin hadir'}),await a.list(u,'org-a','e1'),await f.volunteers.detail(u,'org-a','v1'));
  const stored=JSON.stringify([...f.data].filter(([k])=>/^(msaInvitations|msaInvitationAudit|msaInvitationReceipts)\//.test(k)));
  for(const n of numbers){assert.ok(!JSON.stringify(outputs).includes(n),n);assert.ok(!stored.includes(n),n);}
  assert.ok(!stored.includes('wa.me')&&!stored.includes('Halo'),'tanpa tautan atau teks pesan');assert.ok(!stored.includes('Perubahan undangan fiktif'),'audit tanpa alasan bebas');
  // Legacy history entries without channel/messageKind or with unexpected keys are sanitized.
  doc(f).history.unshift({action:'create',messageStatus:'draft',invitationStatus:'pending',by:'secret-hash',actorUid:'user',reason:'rahasia',note:'rahasia',at:NOW-1000});
  const sanitized=(await a.list(u,'org-a','e1')).invitations[0].history[0];
  assert.deepEqual(sanitized,{action:'create',messageStatus:'draft',invitationStatus:'pending',at:NOW-1000});
  // Obsolete reminder cannot be opened on the server (neither new request nor replay), until corrected back to tentative.
  const h=fixture(t);await act(h,'create',{channel:'whatsapp'});await h.api.open(h.actor,'org-a','e1','v1',control({expectedRevision:1}));
  await act(h,'mark-sent',{expectedRevision:2});await act(h,'remind',{expectedRevision:3});
  const openReminder=control({expectedRevision:4});
  assert.ok((await h.api.open(h.actor,'org-a','e1','v1',openReminder)).url.startsWith('https://wa.me/628123450001?'));
  await act(h,'rsvp',{expectedRevision:5,answer:'accepted'});
  await rejects(()=>h.api.open(h.actor,'org-a','e1','v1',control({expectedRevision:6})),409,'pengingat usang (accepted)');
  await rejects(()=>h.api.open(h.actor,'org-a','e1','v1',openReminder),409,'replay pengingat usang ditolak');
  await act(h,'rsvp',{expectedRevision:6,answer:'declined'});
  await rejects(()=>h.api.open(h.actor,'org-a','e1','v1',control({expectedRevision:7})),409,'pengingat usang (declined)');
  await act(h,'rsvp',{expectedRevision:7,answer:'tentative'});
  assert.ok((await h.api.open(h.actor,'org-a','e1','v1',control({expectedRevision:8}))).url.startsWith('https://wa.me/628123450001?'));
  // Replay open: tautan dibangun ulang, kuitansi tanpa tautan.
  const v=control({expectedRevision:4});await a.open(u,'org-a','e1','v1',v).catch(e=>assert.equal(e.status,409));
  const g=fixture(t);await act(g,'create',{channel:'whatsapp'});const o=control({expectedRevision:1}),first=await g.api.open(g.actor,'org-a','e1','v1',o),again=await g.api.open(g.actor,'org-a','e1','v1',o);
  assert.deepEqual(again,first);await rejects(()=>g.api.open(g.actor,'org-a','e1','v1',{...o,reason:'Alasan lain untuk uji'}),409);
  // A number with + keeps its country; one without + is Indonesian.
  for(const [stored,sent] of [['+819012345678','819012345678'],['+6281234500','6281234500'],['081234500','6281234500'],['81234500','6281234500'],['6281234500','6281234500']]){
    g.data.get('msaVolunteerContacts/v1').whatsapp=stored;assert.ok((await g.api.open(g.actor,'org-a','e1','v1',o)).url.startsWith('https://wa.me/'+sent+'?'),stored);
  }
  g.data.get('msaVolunteerContacts/v1').whatsapp='';await rejects(()=>g.api.open(g.actor,'org-a','e1','v1',o),409);
});

test('invitations: consent, status, contact and event conditions',async t=>{
  const f=fixture(t),a=f.api;f.volunteer('no-consent',{consent:false});f.volunteer('off',{status:'inactive'});f.volunteer('nomail',{email:''});f.volunteer('nophone',{whatsapp:''});
  const by=(await a.candidates(f.actor,'org-a','e1')).candidates.reduce((m,c)=>({...m,[c.uid]:c}),{});
  assert.deepEqual([by['no-consent'].eligible,by['no-consent'].reason,by.off.reason,by.v1.reason],[false,'consent','inactive',null]);
  for(const uid of ['no-consent','off'])await rejects(()=>act(f,'create',{channel:'whatsapp'},uid),409);
  await act(f,'create',{channel:'email'},'nomail');await rejects(()=>a.open(f.actor,'org-a','e1','nomail',control({expectedRevision:1})),409);
  await act(f,'create',{channel:'whatsapp'},'nophone');await rejects(()=>a.open(f.actor,'org-a','e1','nophone',control({expectedRevision:1})),409);
  await act(f,'create',{channel:'whatsapp'});f.data.get('msaVolunteers/v1').consent.contact=false;
  await rejects(()=>a.open(f.actor,'org-a','e1','v1',control({expectedRevision:1})),409,'persetujuan dicabut');await rejects(()=>a.preview(f.actor,'org-a','e1','v1',{channel:'whatsapp'}),409);
  f.data.get('msaVolunteers/v1').consent.contact=true;
  // Event dibatalkan, sudah dimulai, atau milik organisasi lain.
  f.event('cancelled',{status:'cancelled'});f.event('other',{organizationId:'org-b'});
  await rejects(()=>act(f,'create',{channel:'whatsapp'},'v1','cancelled'),409);await rejects(()=>act(f,'create',{channel:'whatsapp'},'v1','other'),403);
  f.clock.t=NOW+2*DAY;await rejects(()=>a.open(f.actor,'org-a','e1','v1',control({expectedRevision:1})),409);await rejects(()=>act(f,'rsvp',{expectedRevision:1,answer:'accepted'}),409);
  assert.equal((await a.list(f.actor,'org-a','e1')).invitations[0].invitationStatus,'expired');assert.equal((await f.volunteers.detail(f.actor,'org-a','v1')).invitations[0].invitationStatus,'expired');
});

test('invitations: permissions, categories, scope and assignments never grant sending',async t=>{
  const calls=f=>[()=>f.api.list(f.actor,'org-a','e1'),()=>f.api.candidates(f.actor,'org-a','e1'),()=>f.api.preview(f.actor,'org-a','e1','v1',{channel:'whatsapp'}),()=>act(f,'create',{channel:'whatsapp'}),()=>f.api.open(f.actor,'org-a','e1','v1',control({expectedRevision:1}))];
  for(const role of ['volunteer','leader','org-viewer']){const f=fixture(t,{role});if(role==='leader')f.grant('user','leader');for(const call of calls(f))await rejects(call,403);}
  for(const role of ['staff','supervisor','org-manager']){const f=fixture(t,{role});assert.equal((await f.api.candidates(f.actor,'org-a','e1')).candidates.length,1,role);}
  const cat=fixture(t,{category:'volunteer'});for(const call of calls(cat))await rejects(call,403);
  const f=fixture(t);await rejects(()=>f.api.list(f.actor,'org-b','e1'),403);
  // Hak bercakupan program hanya mencakup event dalam programnya.
  const program=fixture(t,{role:'staff',scope:{type:'program',organizationId:'org-a',programId:'px'}});
  for(const id of ['px','py'])program.put('msaCorePrograms',id,{id,organizationId:'org-a',name:'P'+id,status:'active'});program.event('ex',{programId:'px'});program.event('ey',{programId:'py'});
  assert.equal((await program.api.list(program.actor,'org-a','ex')).invitations.length,0);await rejects(()=>program.api.list(program.actor,'org-a','ey'),403);
  // Penugasan tidak memberi akses undangan.
  const pic=fixture(t,{role:'volunteer'});pic.event('ea',{programId:'px'});pic.put('msaCorePrograms','px',{id:'px',organizationId:'org-a',name:'Px',status:'active'});
  for(const [type,resource] of [['event-pic',{type:'event',id:'e1'}],['event-team',{type:'event',id:'e1'}],['program-pic',{type:'program',id:'px'}]])pic.put('msaAssignments',type,{id:type,uid:'user',type,resource:{...resource,organizationId:'org-a'},scope:{type:'resource',resourceType:resource.type,id:resource.id,organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0,validUntil:NOW+DAY/2,authority:'superadmin'});
  await rejects(()=>pic.api.list(pic.actor,'org-a','e1'),403);await rejects(()=>pic.api.list(pic.actor,'org-a','ea'),403);
  const sup=fixture(t,{role:'platform-superadmin'});assert.equal((await act(sup,'create',{channel:'whatsapp'})).revision,1);
  // Katalog.
  assert.deepEqual(permissionCatalog['invitations:send'],{status:'active',allowedScopes:['organization','event']});
  assert.ok(!JSON.stringify(Object.values(assignmentTypes)).includes('invitations:send'));assert.equal(permissionCatalog['templates:read'],undefined);
});

test('invitations: idempotency, revisions, input validation, limits and gates',async t=>{
  const f=fixture(t),a=f.api,u=f.actor,v=control({action:'create',channel:'whatsapp'});
  const first=await a.save(u,'org-a','e1','v1',v);assert.deepEqual(await a.save(u,'org-a','e1','v1',v),first);await rejects(()=>a.save(u,'org-a','e1','v1',{...v,channel:'email'}),409);
  await rejects(()=>act(f,'rsvp',{expectedRevision:0,answer:'accepted'}),409);
  for(const bad of [{action:'nope'},{action:'create'},{action:'create',channel:'sms'},{action:'create',channel:'email',answer:'accepted'},{action:'rsvp',answer:'maybe'},{action:'rsvp',answer:'accepted',channel:'email'},{action:'mark-sent',note:'x'},{action:'rsvp',answer:'accepted',note:'x'.repeat(301)},{action:'remind',channel:'sms'},{action:'rsvp',answer:'accepted',reason:''},{action:'rsvp',answer:'accepted',confirmed:false}])await rejects(()=>a.save(u,'org-a','e1','v1',control({expectedRevision:1,...bad})),400);
  // Batas: 200 undangan per pelayanan dan 50 entri riwayat.
  const big=fixture(t);for(let i=0;i<200;i++)big.put('msaInvitations','i'+i,{id:'i'+i,organizationId:'org-a',eventId:'e1',volunteerUid:'u'+i,history:[]});
  await rejects(()=>act(big,'create',{channel:'whatsapp'}),409);
  const over=fixture(t);for(let i=0;i<201;i++)over.put('msaInvitations','i'+i,{id:'i'+i,organizationId:'org-a',eventId:'e1',volunteerUid:'u'+i,history:[]});await rejects(()=>over.api.list(over.actor,'org-a','e1'),409);
  await act(f,'rsvp',{expectedRevision:1,answer:'accepted'});doc(f).history=Array.from({length:50},()=>({action:'x'}));await rejects(()=>act(f,'rsvp',{expectedRevision:2,answer:'declined'}),409);
  // Gerbang.
  process.env.ABC_MSA_AUTHZ_M3='0';await rejects(()=>a.list(u,'org-a','e1'),503);
  const outside=fixture(t,{namespace:'bukan-uji'});await rejects(()=>outside.api.list(outside.actor,'org-a','e1'),503);
  assert.equal(renderMessage('invitation',{name:'N',startAt:NOW,startTime:'08:00',timezone:'Asia/Makassar',venue:'V'},'A').text.includes('08:00 WITA'),true);
});

test('invitations 6B: followUps aggregates open authorized events, honors program scope, pagination and privacy',async t=>{
  const f=fixture(t),a=f.api,u=f.actor;
  const dayStr=offset=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(NOW+offset*DAY);
  f.volunteer('v2');f.volunteer('v3');
  f.event('e1',{name:'Pelayanan Awal',startDate:dayStr(1),startAt:NOW+DAY,venue:'Ruang Rahasia 1'});
  f.event('e2',{name:'Pelayanan Gagal',startDate:dayStr(3),startAt:NOW+3*DAY,venue:'Ruang Rahasia 2'});
  f.event('e-past',{name:'Pelayanan Lewat',startDate:dayStr(-2),startAt:NOW-2*DAY});
  f.event('e-cancel',{name:'Pelayanan Batal',startDate:dayStr(2),startAt:NOW+2*DAY,status:'cancelled'});
  // e1: awaiting reply (v1), draft initial (v2 - not follow-up), accepted (v3 - not follow-up)
  await act(f,'create',{channel:'whatsapp'},'v1','e1');await a.open(u,'org-a','e1','v1',control({expectedRevision:1}));await act(f,'mark-sent',{expectedRevision:2},'v1','e1');
  await act(f,'create',{channel:'whatsapp'},'v2','e1');
  await act(f,'create',{channel:'whatsapp'},'v3','e1');await act(f,'rsvp',{expectedRevision:1,answer:'accepted'},'v3','e1');
  // e2: failed (v1) + reminder draft (v2)
  await act(f,'create',{channel:'whatsapp'},'v1','e2');await a.open(u,'org-a','e2','v1',control({expectedRevision:1}));await act(f,'mark-failed',{expectedRevision:2},'v1','e2');
  await act(f,'create',{channel:'whatsapp'},'v2','e2');await a.open(u,'org-a','e2','v2',control({expectedRevision:1}));await act(f,'mark-sent',{expectedRevision:2},'v2','e2');await act(f,'remind',{expectedRevision:3},'v2','e2');
  // followUpKind parity
  assert.equal(followUpKind({invitationStatus:'pending',messageStatus:'failed'},{status:'published',startAt:NOW+DAY},NOW),'failed');
  assert.equal(followUpKind({invitationStatus:'tentative',messageStatus:'marked-sent'},{status:'published',startAt:NOW+DAY},NOW),'awaiting-reply');
  assert.equal(followUpKind({invitationStatus:'pending',messageKind:'reminder',messageStatus:'draft'},{status:'published',startAt:NOW+DAY},NOW),'reminder-draft');
  assert.equal(followUpKind({invitationStatus:'pending',messageKind:'reminder',messageStatus:'opened-by-staff'},{status:'published',startAt:NOW+DAY},NOW),'reminder-opened');
  assert.equal(followUpKind({invitationStatus:'accepted',messageStatus:'failed'},{status:'published',startAt:NOW+DAY},NOW),null);
  assert.equal(followUpKind({invitationStatus:'pending',messageStatus:'failed'},{status:'cancelled',startAt:NOW+DAY},NOW),null);

  const q=await a.followUps(u,'org-a');
  assert.equal(q.organizationId,'org-a');assert.equal(q.total,3);assert.equal(q.eventCount,2);assert.equal(q.more,false);
  // e2 has a failed message, so it sorts before e1 even though e1 is earlier.
  assert.deepEqual(q.events.map(e=>[e.eventId,e.total,e.failed,e.reminderDraft,e.awaitingReply]),[['e2',2,1,1,0],['e1',1,0,0,1]]);
  assert.equal(q.events[0].href,'/msa-invitations.html?org=org-a&event=e2&filter=follow');
  const raw=JSON.stringify(q);
  for(const forbidden of [phone,mail,'Ruang Rahasia','Relawan Uji','v1','v2','v3'])assert.ok(!raw.includes(forbidden),'no leak: '+forbidden);

  // Program-scoped staff: sees ONLY px, never sees or gets more:true from 30 forbidden py events.
  const ps=fixture(t,{role:'staff',scope:{type:'program',organizationId:'org-a',programId:'px'}});
  for(const id of ['px','py'])ps.put('msaCorePrograms',id,{id,organizationId:'org-a',name:'Program '+id,status:'active'});
  ps.event('ex',{programId:'px',name:'Event PX',startDate:dayStr(5),startAt:NOW+5*DAY});
  ps.put('msaInvitations','inv-ex',{id:'inv-ex',organizationId:'org-a',eventId:'ex',volunteerUid:'v1',channel:'whatsapp',messageKind:'invitation',messageStatus:'marked-sent',invitationStatus:'pending',reminderCount:0,updatedAt:NOW,history:[]});
  for(let i=0;i<30;i++){
    const eid='ey-'+String(i).padStart(2,'0');
    ps.event(eid,{programId:'py',name:'Event PY '+i,startDate:dayStr(1),startAt:NOW+DAY+i});
    ps.put('msaInvitations','inv-'+eid,{id:'inv-'+eid,organizationId:'org-a',eventId:eid,volunteerUid:'v1',channel:'whatsapp',messageKind:'invitation',messageStatus:'failed',invitationStatus:'pending',reminderCount:0,updatedAt:NOW,history:[]});
  }
  const pq=await ps.api.followUps(ps.actor,'org-a');
  assert.equal(pq.total,1);assert.equal(pq.more,false,'forbidden program events must not set more=true');
  assert.deepEqual(pq.events.map(e=>e.eventId),['ex']);

  // Post-authorization cap: 26 authorized open events on the same startDate finishes the boundary date before sorting by startAt,
  // so a lexicographically later ID with an earlier startAt is never dropped, and a mismatched doc.id is ignored.
  const many=fixture(t);
  for(let i=0;i<26;i++){
    const eid='m-'+String(i).padStart(2,'0');
    many.event(eid,{name:'Event '+i,startDate:dayStr(1),startAt:NOW+DAY+3600000+i*1000});
  }
  many.event('z-early',{name:'Event Paling Awal',startDate:dayStr(1),startAt:NOW+DAY});
  many.put('msaInvitations','inv-z-early',{id:'inv-z-early',organizationId:'org-a',eventId:'z-early',volunteerUid:'v1',channel:'whatsapp',messageKind:'invitation',messageStatus:'failed',invitationStatus:'pending',reminderCount:0,updatedAt:NOW,history:[]});
  many.put('msaServiceEvents','corrupt-doc',{id:'different-id',organizationId:'org-a',programId:null,name:'Korup',startDate:dayStr(1),startTime:'08:00',timezone:'Asia/Jakarta',startAt:NOW+DAY-1000,venue:'V',status:'published',revision:1});
  many.put('msaInvitations','inv-corrupt',{id:'inv-corrupt',organizationId:'org-a',eventId:'corrupt-doc',volunteerUid:'v1',channel:'whatsapp',messageKind:'invitation',messageStatus:'failed',invitationStatus:'pending',reminderCount:0,updatedAt:NOW,history:[]});
  const mq=await many.api.followUps(many.actor,'org-a');
  assert.equal(mq.more,true);assert.equal(mq.total,1);assert.deepEqual(mq.events.map(e=>e.eventId),['z-early']);

  // Denied events beyond 500 scan cap never flip `more` to true for a restricted actor.
  const restricted=fixture(t,{role:'staff'});
  restricted.put('msaCorePrograms','p-block',{id:'p-block',organizationId:'org-a',name:'Program Blokir',status:'active'});
  restricted.put('msaRestrictions','rest-block',{id:'rest-block',uid:'user',permission:'invitations:send',scope:{type:'program',organizationId:'org-a',programId:'p-block'},status:'active',revision:1,validFrom:0,reason:'Dibatasi'});
  restricted.data.delete('msaServiceEvents/e1');
  for(let i=0;i<505;i++){
    const eid='blk-'+String(i).padStart(3,'0');
    restricted.event(eid,{programId:'p-block',name:'Blocked '+i,startDate:dayStr(1),startAt:NOW+DAY+i});
  }
  const rq=await restricted.api.followUps(restricted.actor,'org-a');
  assert.equal(rq.more,false,'restricted events must never leak through more=true');assert.equal(rq.total,0);

  // Denied roles and categories.
  for(const role of ['volunteer','leader','org-viewer']){const d=fixture(t,{role});if(role==='leader')d.grant('user','leader');await rejects(()=>d.api.followUps(d.actor,'org-a'),403);}
  const cat=fixture(t,{category:'volunteer'});await rejects(()=>cat.api.followUps(cat.actor,'org-a'),403);
  await rejects(()=>a.followUps(u,'org-b'),403);
});

test('invitations 6C: 5D communication templates integration, drift guard, replay consistency, and privacy',async t=>{
  const priorFlag=process.env.ABC_MSA_TEMPLATES;
  t.after(()=>{if(priorFlag===undefined)delete process.env.ABC_MSA_TEMPLATES;else process.env.ABC_MSA_TEMPLATES=priorFlag;});
  // Safe placeholder rendering: allowlist only, no prototype property lookup, multiline preserved, empty rendered body rejected.
  const ev={name:'Pelayanan $& Natal',startAt:NOW+DAY,startTime:'09:30',timezone:'Asia/Jakarta',venue:'Aula Utara'};
  const rendered=renderMessage('invitation',ev,'Andi $$ Uji',{
    channel:'any',subject:'',body:'Shalom {nama},\nDi {pelayanan} ({tanggal} {jam}) @ {lokasi}.\nAbaikan: {toString} {constructor} {email} {kontak}'
  });
  assert.equal(rendered.text,'Shalom Andi $$ Uji,\nDi Pelayanan $& Natal (Sabtu, 16 Januari 2027 09:30 WIB) @ Aula Utara.\nAbaikan:');
  assert.equal(rendered.subject,'Undangan pelayanan: Pelayanan $& Natal');
  assert.throws(()=>renderMessage('invitation',ev,'Andi',{channel:'whatsapp',subject:'',body:'{toString} {unknown}'}),e=>e.status===409);

  const f=fixture(t),a=f.api,u=f.actor;
  f.volunteer('v2',{email:'v2@example.test'});
  const putTpl=(org,tid,patch={})=>f.put('msaCoreOrganizations/'+org+'/msaTemplates',tid,{
    id:tid,organizationId:org,kind:'communication-template',label:'Templat '+tid,description:'Deskripsi '+tid,
    order:1,status:'active',revision:1,createdBy:'secret-mgr-uid',updatedBy:'secret-mgr-uid',
    config:{channel:'any',subject:'Subjek khusus: {pelayanan}',body:'Shalom {nama},\nPelayanan {pelayanan} di {lokasi}.'},...patch
  });
  putTpl('org-a','undangan-ramah',{order:1});
  putTpl('org-a','khusus-email',{order:2,config:{channel:'email',subject:'Email {pelayanan}',body:'Halo email {nama}'}});
  putTpl('org-a','khusus-wa',{order:3,config:{channel:'whatsapp',subject:'',body:'Pengingat WA {nama} untuk {pelayanan}'}});
  putTpl('org-a','templat-arsip',{order:4,status:'archived'});
  putTpl('org-a','kategori-brg',{order:5,kind:'inventory-category',config:{attributes:['Daya']}});
  putTpl('org-b','templat-org-b',{order:1});

  // Flag OFF: templates() returns enabled:false after authz; preview/create with templateId returns 503 after authz.
  process.env.ABC_MSA_TEMPLATES='0';
  assert.deepEqual(await a.templates(u,'org-a','e1'),{enabled:false,templates:[]});
  await rejects(()=>a.preview(u,'org-a','e1','v1',{channel:'whatsapp',templateId:'undangan-ramah'}),503);
  await rejects(()=>act(f,'create',{channel:'whatsapp',templateId:'undangan-ramah',templateRevision:1}),503);
  const outsider=fixture(t,{role:'volunteer'});
  await rejects(()=>outsider.api.templates(outsider.actor,'org-a','e1'),403,'authz before flag');
  await rejects(()=>outsider.api.preview(outsider.actor,'org-a','e1','v1',{channel:'whatsapp',templateId:'undangan-ramah'}),403);

  // Flag ON: templates() returns strictly allowlisted active communication templates without staff UIDs or bodies.
  process.env.ABC_MSA_TEMPLATES='1';
  const tList=await a.templates(u,'org-a','e1');
  assert.equal(tList.enabled,true);
  assert.deepEqual(tList.templates.map(x=>[x.id,x.channel,x.revision]),[['undangan-ramah','any',1],['khusus-email','email',1],['khusus-wa','whatsapp',1]]);
  assert.ok(!JSON.stringify(tList).includes('secret-mgr-uid')&&!JSON.stringify(tList).includes('Shalom'),'no staff UID or body');

  // Preview with templateId & kind=reminder; reject archived, cross-org, channel mismatch, bad kind, bad templateId.
  const prev=await a.preview(u,'org-a','e1','v1',{channel:'whatsapp',templateId:'undangan-ramah'});
  assert.equal(prev.templateVersion,'org-template-v1');assert.equal(prev.templateId,'undangan-ramah');assert.equal(prev.templateRevision,1);
  assert.match(prev.text,/^Shalom Relawan Uji v1,\nPelayanan Pelayanan Raya Fiktif di Ruang Fiktif\.$/);
  const prevRem=await a.preview(u,'org-a','e1','v1',{channel:'whatsapp',kind:'reminder'});
  assert.equal(prevRem.kind,'reminder');assert.match(prevRem.text,/pengingat untuk/);
  await rejects(()=>a.preview(u,'org-a','e1','v1',{channel:'whatsapp',templateId:'khusus-email'}),409,'channel mismatch');
  await rejects(()=>a.preview(u,'org-a','e1','v1',{channel:'whatsapp',templateId:'templat-arsip'}),409,'archived');
  await rejects(()=>a.preview(u,'org-a','e1','v1',{channel:'whatsapp',templateId:'templat-org-b'}),409,'cross-org');
  await rejects(()=>a.preview(u,'org-a','e1','v1',{channel:'whatsapp',templateId:'BAD!'}),400);
  await rejects(()=>a.preview(u,'org-a','e1','v1',{channel:'whatsapp',kind:'other'}),400);

  // Create requires matching templateRevision when templateId is provided; rejects stale revision.
  await rejects(()=>act(f,'create',{channel:'whatsapp',templateId:'undangan-ramah'}),400,'missing templateRevision');
  await rejects(()=>act(f,'create',{channel:'whatsapp',templateRevision:1}),400,'revision without templateId');
  await rejects(()=>act(f,'create',{channel:'whatsapp',templateId:'undangan-ramah',templateRevision:2}),409,'stale templateRevision');
  assert.equal((await act(f,'create',{channel:'whatsapp',templateId:'undangan-ramah',templateRevision:1})).revision,1);
  const storedAfterCreate=JSON.stringify([...f.data].filter(([k])=>/^(msaInvitations|msaInvitationAudit|msaInvitationReceipts)\//.test(k)));
  assert.ok(!storedAfterCreate.includes('Shalom'),'template body never stored in invitation/audit/receipt');

  // Drift protection: editing wording bumps revision & changes digest -> open returns 409!
  putTpl('org-a','undangan-ramah',{revision:2,config:{channel:'any',subject:'Subjek baru',body:'Pesan berubah untuk {nama}'}});
  await rejects(()=>a.open(u,'org-a','e1','v1',control({expectedRevision:1})),409,'drifted template blocked on open');

  // Unblock via set-template with fresh revision (2), then archive-only (revision 3, same digest) STILL allows open!
  assert.equal((await act(f,'set-template',{expectedRevision:1,templateId:'undangan-ramah',templateRevision:2})).revision,2);
  putTpl('org-a','undangan-ramah',{revision:3,status:'archived',config:{channel:'any',subject:'Subjek baru',body:'Pesan berubah untuk {nama}'}});
  const openReq=control({expectedRevision:2});
  const opened=await a.open(u,'org-a','e1','v1',openReq);
  assert.ok(decodeURIComponent(opened.url).includes('Pesan berubah untuk Relawan Uji v1'));
  // Replay on same revision works; after advancing revision, stale open replay is rejected (409)!
  assert.deepEqual(await a.open(u,'org-a','e1','v1',openReq),opened,'exact revision replay allowed');
  await act(f,'mark-sent',{expectedRevision:3});
  await rejects(()=>a.open(u,'org-a','e1','v1',openReq),409,'stale open replay rejected after revision moved');

  // Remind without templateId resets templateId to null (does NOT inherit initial invitation templateId!).
  await act(f,'remind',{expectedRevision:4});
  assert.equal(doc(f).templateId,null);assert.equal(doc(f).templateRevision,null);
  assert.equal(doc(f).history.at(-1).templateId,undefined,'reset clears history entry templateId');
  const openDefaultRem=await a.open(u,'org-a','e1','v1',control({expectedRevision:5}));
  assert.ok(decodeURIComponent(openDefaultRem.url).includes('pengingat untuk Pelayanan Raya Fiktif'));

  // Remind with custom WA template; set-template resets to default even when flag is OFF!
  await act(f,'mark-failed',{expectedRevision:6});
  await act(f,'remind',{expectedRevision:7,templateId:'khusus-wa',templateRevision:1});
  assert.equal(doc(f).templateId,'khusus-wa');
  // List exposes templateId & templateLabel to authorized reader.
  const listed=await a.list(u,'org-a','e1');
  assert.equal(listed.invitations[0].templateId,'khusus-wa');
  assert.equal(listed.invitations[0].templateLabel,'Templat khusus-wa');
  // Program-scoped actor without any TEMPLATE_READ_PERMISSIONS does NOT receive template metadata in list/history!
  const ps=fixture(t,{role:'staff',scope:{type:'program',organizationId:'org-a',programId:'px'}});
  ps.put('msaCorePrograms','px',{id:'px',organizationId:'org-a',name:'PX',status:'active'});
  ps.event('ex',{programId:'px'});
  ps.put('msaCoreOrganizations/org-a/msaTemplates','khusus-wa',{id:'khusus-wa',organizationId:'org-a',kind:'communication-template',label:'Rahasia Templat',status:'active',revision:1,config:{channel:'whatsapp',subject:'',body:'Halo {nama}'}});
  ps.put('msaInvitations','inv-px',{id:'inv-px',organizationId:'org-a',eventId:'ex',volunteerUid:'v1',channel:'whatsapp',messageKind:'invitation',messageStatus:'draft',invitationStatus:'pending',reminderCount:0,templateId:'khusus-wa',templateRevision:1,updatedAt:NOW,revision:1,history:[
    {action:'create',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',templateId:'khusus-wa',at:NOW},
    {action:'set-template',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',templateId:'khusus-wa',at:NOW+1}
  ]});
  const psList=await ps.api.list(ps.actor,'org-a','ex');
  assert.equal(psList.invitations[0].templateId,undefined,'program-only actor without template read perm sees no templateId');
  assert.equal(psList.invitations[0].templateLabel,undefined);
  assert.equal(psList.invitations[0].history[0].templateId,undefined);
  assert.equal(psList.invitations[0].history[1].templateId,undefined);
  assert.equal(psList.invitations[0].history[1].templateReset,undefined,'redacted set-template must not be marked templateReset');

  // Turning flag OFF blocks open on custom-template draft (503), but set-template reset (no templateId) unblocks it!
  process.env.ABC_MSA_TEMPLATES='0';
  await rejects(()=>a.open(u,'org-a','e1','v1',control({expectedRevision:8})),503);
  await act(f,'set-template',{expectedRevision:8});
  assert.equal(doc(f).templateId,null);
  assert.equal((await a.list(u,'org-a','e1')).invitations[0].history.at(-1).templateReset,true,'explicit default reset sets templateReset');
  assert.ok((await a.open(u,'org-a','e1','v1',control({expectedRevision:9}))).url.startsWith('https://wa.me/628123450001?'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaEvents} from '../backend/msa-events.mjs';
import {createMsaRecap} from '../backend/msa-recap.mjs';
import {historyHeaders} from '../backend/msa-sheet-templates.mjs';
import {parseHistoryWorkbook} from '../backend/msa-import-parser.mjs';
import {readWorkbook} from '../xlsx-reader.js';
import {parseWorkbookXml} from '../backend/workbook-xml.mjs';
import {createRosterServer} from '../backend/server.mjs';

function fixture(t,{namespace='test-recap',role='reader',category='staff'}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8','ABC_MSA_STAGE9A'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='1');
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.ok(op==='=='||op==='in'&&v.length<=30);return query(name,[...filters,[k,v,op]],max);},limit:n=>query(name,filters,n)});
  const root={id:namespace,collection:name=>query(name)},auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={
      get:async ref=>{if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want,op])=>{const have=field.split('.').reduce((o,k)=>o?.[k],v);return op==='in'?want.includes(have):have===want;})).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},
      getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),
      set:()=>assert.fail('recap must not write'),create:()=>assert.fail('recap must not write'),delete:()=>assert.fail('recap must not write')
    };
    return fn(tx);
  }};
  put('msaAccounts','user',{uid:'user',state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category,fullName:'Ani Fiktif'});
  put('msaCoreOrganizations','org-a',{id:'org-a',name:'Organisasi Fiktif',status:'active',revision:1,ownerUid:'owner'});
  put('msaCorePrograms','prog-natal',{id:'prog-natal',organizationId:'org-a',name:'Natal',status:'active',revision:1});
  put('msaCorePrograms','prog-gts',{id:'prog-gts',organizationId:'org-a',name:'Goes to School',status:'active',revision:1});
  // 'reader' = org-viewer (organization:read, required by the core member check) + staff (events:read, partner-contact:read for staff-like categories).
  for(const roleId of role==='reader'?['org-viewer','staff']:[role])put('msaRoleGrants','grant-'+roleId,{id:'grant-'+roleId,uid:'user',roleId,scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}}),events=createMsaEvents({db,root,auth,core});
  const event=(key,row)=>put('msaServiceEvents',key,{id:key,organizationId:'org-a',startTime:null,venue:'Tempat Fiktif',programId:null,picMembershipId:null,status:'draft',revision:1,startAt:Date.parse(row.startDate+'T00:00:00Z'),...row});
  return {data,put,event,root,actor:{uid:'user',revision:1,check:async()=>true},api:createMsaRecap({db,root,auth,core,events})};
}
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);
const SECRET='Kontak Rahasia 081234';
function seed(f){
  f.put('msaPartners','mitra-1',{id:'mitra-1',organizationId:'org-a',name:'Gereja Contoh',status:'active'});
  f.put('msaPartnerContacts','kontak-1',{id:'kontak-1',partnerId:'mitra-1',organizationId:'org-a',name:SECRET,role:'PIC',whatsapp:'081234',email:null,primary:true,status:'active',revision:1});
  // 2025-12-07 is a Sunday; 2026-03-04 is a Wednesday.
  f.event('e-live',{name:'Natal Hidup',startDate:'2026-03-04',startTime:'09:00',programId:'prog-natal',partnerId:'mitra-1',partnerSnapshot:{name:'Gereja Contoh'},partnerContactId:'kontak-1',childrenServed:30,adultsServed:0,picMembershipId:null});
  f.event('e-imp',{name:'Natal Impor',startDate:'2025-12-07',programId:'prog-natal',childrenServed:null,adultsServed:null,documentationUrl:'https://contoh.test/foto',
    importedFields:{period:'Natal 2025',organizationName:'ABC Movement',partnerName:'Gereja Impor',location:'Aula Fiktif',internalPic:'Budi Fiktif',teamNames:'A, B',teamCount:2,workbookUrl:'https://contoh.test/wb',attendanceSessionId:'sesi-1'},imported:{batchId:'imp-1',tab:'Riwayat',row:2,at:1}});
  f.event('e-gts',{name:'GtS Satu',startDate:'2025-08-10',programId:'prog-gts',childrenServed:12,adultsServed:3});
}
const sheetRows=async buffer=>(await readWorkbook(new Blob([buffer]),{parseXml:parseWorkbookXml,cellTypes:true})).rows.map(r=>r.map(c=>c?.value??''));

test('recap list: live and imported rows, blank is not zero, weekday, sort, filter options',async t=>{
  const f=fixture(t);seed(f);
  const res=await f.api.list(f.actor,'org-a');
  assert.deepEqual(res.rows.map(r=>r.id),['e-gts','e-imp','e-live']);
  const imp=res.rows.find(r=>r.id==='e-imp'),live=res.rows.find(r=>r.id==='e-live');
  assert.equal(imp.imported,true);assert.equal(live.imported,false);
  assert.equal(imp.weekday,'Minggu');assert.equal(live.weekday,'Rabu');assert.equal(imp.year,2025);
  assert.equal(imp.children,null);assert.equal(imp.adults,null);assert.equal(live.adults,0);
  assert.equal(imp.partner,'Gereja Impor');assert.equal(imp.location,'Aula Fiktif');assert.equal(imp.pic,'Budi Fiktif');assert.equal(imp.teamCount,2);assert.equal(imp.program,'Natal');
  assert.equal(live.partner,'Gereja Contoh');assert.equal(live.location,'Tempat Fiktif');
  assert.deepEqual(res.totals,{services:3,cancelled:0,children:{sum:42,recorded:2,blank:1},adults:{sum:3,recorded:2,blank:1}});
  assert.deepEqual(res.filters.years,[2025,2026]);assert.deepEqual(res.filters.programs.map(p=>p.id),['prog-gts','prog-natal']);
  // A service made in MSA gets its period from the date (26 Dec 2026; old: only the imported 'Natal 2025').
  assert.deepEqual(res.filters.periods,['Natal 2025','TA 2025/2026']);assert.deepEqual(res.filters.partners,['Gereja Contoh','Gereja Impor']);
  assert.equal('programId' in imp,false);
});

test('recap filters: year, programId (empty = no program), partner, period; invalid input is 400',async t=>{
  const f=fixture(t);seed(f);f.event('e-none',{name:'Tanpa Program',startDate:'2026-05-01',programId:null});
  const ids=async q=>(await f.api.list(f.actor,'org-a',q)).rows.map(r=>r.id);
  assert.deepEqual(await ids({year:'2025'}),['e-gts','e-imp']);
  assert.deepEqual(await ids({programId:'prog-gts'}),['e-gts']);
  assert.deepEqual(await ids({programId:''}),['e-none']);
  assert.deepEqual(await ids({partner:'gereja  IMPOR'}),['e-imp']);
  assert.deepEqual(await ids({period:'natal 2025',organization:'abc movement'}),['e-imp']);
  const filtered=await f.api.list(f.actor,'org-a',{year:'2025'});
  assert.equal(filtered.totals.services,2);assert.deepEqual(filtered.filters.years,[2025,2026]);
  for(const bad of [{x:'1'},{year:'25'},{programId:'a b'},{partner:'x'.repeat(121)},{period:'x'.repeat(101)},{year:2025}])await rejects(()=>f.api.list(f.actor,'org-a',bad),400);
});

test('recap contacts: only with partner-contact:read at organization scope; export never contains them',async t=>{
  const f=fixture(t);seed(f);
  const res=await f.api.list(f.actor,'org-a');
  assert.equal(res.contactsIncluded,true);assert.equal(res.rows.find(r=>r.id==='e-live').partnerContact.name,SECRET);
  assert.equal('partnerContact' in res.rows.find(r=>r.id==='e-imp'),false);
  // Account category volunteer cannot read contacts even with the staff role (events:read stays).
  const g=fixture(t,{category:'volunteer'});seed(g);
  const plain=await g.api.list(g.actor,'org-a');
  assert.equal(plain.rows.length,3);assert.equal(plain.contactsIncluded,false);
  assert.equal(JSON.stringify(plain).includes(SECRET),false);
  const rows=await sheetRows(await f.api.exportXlsx(f.actor,'org-a'));
  assert.deepEqual(rows[0],historyHeaders);assert.equal(rows.length,4);
  assert.equal(JSON.stringify(rows).includes(SECRET),false);assert.equal(JSON.stringify(rows).includes('081234'),false);
  for(const r of rows.slice(1))assert.equal(r[7],'');
  const imp=rows.find(r=>r[20]==='e-imp');
  // A real date cell (26 Dec 2026; old: the text '2025-12-07', which the import refuses).
  assert.equal(Number(imp[0]),Date.UTC(2025,11,7)/86400000+25569);assert.equal(Number(imp[14]),2);assert.equal(imp[15],'');assert.equal(imp[16],'');assert.equal(imp[22],'sesi-1');assert.equal(imp[18],'https://contoh.test/wb');
  assert.equal(Number(rows.find(r=>r[20]==='e-live')[15]),30);
});

test('recap: a service made in MSA has its organization, period and stories; the export passes the import check',async t=>{
  const f=fixture(t);seed(f);
  f.put('msaStories','cerita-1',{id:'cerita-1',organizationId:'org-a',title:'Domba Fiktif'});f.put('msaStories','cerita-2',{id:'cerita-2',organizationId:'org-a',title:'Perahu Fiktif'});
  Object.assign(f.data.get('msaServiceEvents/e-live'),{startDate:'2026-12-04',storyIds:['cerita-1','cerita-2']});
  const rows=(await f.api.list(f.actor,'org-a')).rows,live=rows.find(r=>r.id==='e-live'),imp=rows.find(r=>r.id==='e-imp');
  assert.deepEqual([live.organization,live.period,live.puppetStory],['Organisasi Fiktif','Natal 2026','Domba Fiktif, Perahu Fiktif']);
  assert.deepEqual([imp.organization,imp.period,imp.puppetStory],['ABC Movement','Natal 2025',null]);
  // An imported row keeps an empty period: the sheet did not say it.
  delete f.data.get('msaServiceEvents/e-imp').importedFields.period;assert.equal((await f.api.list(f.actor,'org-a')).rows.find(r=>r.id==='e-imp').period,null);
  const book=await readWorkbook(new Blob([await f.api.exportXlsx(f.actor,'org-a')]),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true});
  const read=(await parseHistoryWorkbook(book)).tabs[0].rows;
  assert.deepEqual(read.map(r=>r.errors),[[],[],[]]);assert.deepEqual(read.map(r=>r.event.service_date),['2025-08-10','2025-12-07','2026-12-04']);
  assert.equal(read[2].event.start_time,'09:00');assert.equal(read[2].event.puppet_story,'Domba Fiktif, Perahu Fiktif');
});

test('recap: a cancelled service stays in the list, but the totals and the monthly report leave it out',async t=>{
  const f=fixture(t);seed(f);f.event('e-batal',{name:'Batal Fiktif',startDate:'2026-03-05',programId:'prog-natal',childrenServed:99,adultsServed:9,notes:'Hujan',status:'cancelled'});
  const res=await f.api.list(f.actor,'org-a');
  assert.equal(res.rows.length,4);assert.deepEqual(res.totals,{services:3,cancelled:1,children:{sum:42,recorded:2,blank:1},adults:{sum:3,recorded:2,blank:1}});
  const month=await f.api.aggregate(f.actor,'org-a',{month:'2026-03'});assert.equal(month.count,1);assert.equal(month.children.total,30);
  const rows=await sheetRows(await f.api.exportXlsx(f.actor,'org-a'));assert.deepEqual(rows.slice(1).map(r=>r[19]??''),['','','','Dibatalkan. Hujan']);assert.ok(rows.every(r=>r.length<=23),'the columns of the Riwayat template');
});

test('recap: a service made in MSA counts its different team members, without saying who they are',async t=>{
  const f=fixture(t);seed(f);
  const duty=(key,uid,eventId,extra={})=>f.put('msaAssignments',key,{uid,type:'event-team',status:'active',resource:{type:'event',id:eventId,organizationId:'org-a'},...extra});
  duty('a1','uid-rahasia-1','e-live');duty('a2','uid-rahasia-1','e-live',{type:'event-division'});duty('a3','uid-rahasia-2','e-live',{type:'event-division'});
  duty('a4','uid-rahasia-3','e-live',{status:'revoked'});duty('a5','uid-rahasia-4','e-live',{resource:{type:'event',id:'e-live',organizationId:'org-b'}});
  duty('a6','uid-rahasia-5','e-live',{type:'event-pic'});duty('a7','uid-rahasia-6','e-imp');
  // More than one `in` chunk.
  for(let i=0;i<31;i++){f.event('e-c'+i,{name:'Banyak '+i,startDate:'2026-06-01'});duty('c'+i,'uid-rahasia-1','e-c'+i);}
  const res=await f.api.list(f.actor,'org-a'),by=key=>res.rows.find(r=>r.id===key);
  assert.deepEqual([by('e-live').team,by('e-live').teamCount],[null,2]);assert.equal(by('e-gts').teamCount,null);
  assert.deepEqual([by('e-imp').team,by('e-imp').teamCount],['A, B',2]);
  assert.ok(res.rows.filter(r=>r.id.startsWith('e-c')).every(r=>r.teamCount===1));
  assert.equal(JSON.stringify(res).includes('uid-rahasia'),false);
  const rows=await sheetRows(await f.api.exportXlsx(f.actor,'org-a')),live=rows.find(r=>r[20]==='e-live');
  assert.deepEqual([live[13],Number(live[14])],['',2]);assert.equal(rows.find(r=>r[20]==='e-gts')[14],'');
  assert.equal(JSON.stringify(rows).includes('uid-rahasia'),false);
});

test('recap export neutralizes formula injection',async t=>{
  const f=fixture(t);f.event('e-x',{name:'=HYPERLINK("http://contoh.test","klik")',startDate:'2026-01-02',notes:'+SUM(1)'});
  const rows=await sheetRows(await f.api.exportXlsx(f.actor,'org-a'));
  assert.equal(rows[1][5],'\'=HYPERLINK("http://contoh.test","klik")');assert.equal(rows[1][19],"'+SUM(1)");
});

test('recap read scope: program PIC sees only held program rows, no contacts',async t=>{
  const f=fixture(t,{role:'volunteer'});seed(f);
  f.put('msaAssignments','pic',{id:'pic',uid:'user',type:'program-pic',resource:{type:'program',id:'prog-natal',organizationId:'org-a'},scope:{type:'resource',resourceType:'program',id:'prog-natal',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:Date.now()-60000,validUntil:Date.now()+3600000,authority:'superadmin',grantorUid:'owner'});
  const res=await f.api.list(f.actor,'org-a');
  assert.deepEqual(res.rows.map(r=>r.id),['e-imp','e-live']);assert.equal(res.contactsIncluded,false);
  assert.equal(JSON.stringify(res).includes(SECRET),false);assert.equal(res.totals.services,2);
  assert.equal((await sheetRows(await f.api.exportXlsx(f.actor,'org-a'))).length,3);
});

test('recap read scope: history:import holder (org-manager) reads the whole organization',async t=>{
  const f=fixture(t,{role:'org-manager'});seed(f);
  const res=await f.api.list(f.actor,'org-a'),reader=fixture(t);seed(reader);
  assert.deepEqual(res.rows.map(r=>r.id),(await reader.api.list(reader.actor,'org-a')).rows.map(r=>r.id));assert.ok(res.rows.some(r=>r.imported)&&res.rows.some(r=>!r.imported));
  assert.equal(JSON.stringify(await sheetRows(await f.api.exportXlsx(f.actor,'org-a'))).includes(SECRET),false);
});

test('recap fails closed: no access 403, flags/namespace 503, more than 5000 events 409',async t=>{
  const none=fixture(t,{role:'volunteer'});seed(none);
  await rejects(()=>none.api.list(none.actor,'org-a'),403);await rejects(()=>none.api.exportXlsx(none.actor,'org-a'),403);
  const viewer=fixture(t,{role:'org-viewer'});await rejects(()=>viewer.api.list(viewer.actor,'org-a'),403);
  const other=fixture(t);await rejects(()=>other.api.list(other.actor,'org-b'),403);
  const f=fixture(t);
  process.env.ABC_MSA_AUTHZ_M3='0';await rejects(()=>f.api.list(f.actor,'org-a'),503);process.env.ABC_MSA_AUTHZ_M3='1';
  const outside=fixture(t,{namespace:'operational'});await rejects(()=>outside.api.list(outside.actor,'org-a'),503);
  const big=fixture(t);for(let i=0;i<5001;i++)big.put('msaServiceEvents','e'+i,{id:'e'+i,organizationId:'org-a',startDate:'2026-01-01',startAt:0,status:'draft'});
  await rejects(()=>big.api.list(big.actor,'org-a'),409);
});

test('recap HTTP routes: list, export, bad filter, method',async t=>{
  const f=fixture(t);seed(f);
  const authentication={authorize:async()=>({kind:'unauthenticated'}),a1:{recap:Object.assign(f.api,{enabled:f.api.enabled}),authorize:async()=>({uid:'user',revision:1})}};
  const server=createRosterServer({adminAuthentication:authentication});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const origin='http://127.0.0.1:'+server.address().port,base=origin+'/api/stage9a/organizations/org-a/recap';
  assert.equal((await (await fetch(base+'?year=2025')).json()).rows.length,2);
  const file=await fetch(base+'/export?programId=prog-natal');
  assert.equal(file.status,200);assert.match(file.headers.get('content-disposition'),/rekap-riwayat\.xlsx/);
  assert.equal((await sheetRows(Buffer.from(await file.arrayBuffer()))).length,3);
  assert.equal((await fetch(base+'?bogus=1')).status,400);assert.equal((await fetch(base+'?year=2025&year=2026')).status,400);
  assert.equal((await fetch(base,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'})).status,405);
});

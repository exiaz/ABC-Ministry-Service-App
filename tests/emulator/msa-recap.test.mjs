import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {buildWorkbook} from '../../xlsx.js';
import {readWorkbook} from '../../xlsx-reader.js';
import {parseWorkbookXml} from '../../backend/workbook-xml.mjs';
import {historyHeaders} from '../../backend/msa-sheet-templates.mjs';
import {columnIds} from '../../backend/msa-import-parser.mjs';

// 2H-c-3 real-server evidence: history recap list/export over HTTP against the Firestore emulator (fictional data, test-* namespace).
const line=o=>columnIds.map(id=>o[id]??'');
const base=org=>'/api/stage9a/organizations/'+org;
const secret='Penghubung Rekap Rahasia';
const row={service_date:'01/12/2025',organization_name:'Organisasi Uji',program_name:'Pojok Ceria',service_name:'Impor Rekap Satu',partner_name:'Mitra Impor',children_count:25,adults_count:5};
const xlsxB64=async rows=>Buffer.from(await (await buildWorkbook([],{sheets:[{name:'Riwayat',rows}]})).arrayBuffer()).toString('base64');

test('2H-c HTTP: recap list, filters, XLSX export without contacts, scopes, portal module and gate',async t=>{
  const f=await authzFixture(t),manager=await f.account(),reader=await f.account(),plain=await f.account(),viewer=await f.account(),pic=await f.account();
  const accounts=f.root.collection('msaAccounts');
  for(const u of [reader,plain])await accounts.doc(u.uid).update({category:'staff'});
  await f.putGrant('rc-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('rc-reader',reader.uid,'staff',f.orgScope(coreOrgA));
  await f.role('rc-events-only','Pembaca rekap tanpa kontak',['events:read']);
  await f.putGrant('rc-plain',plain.uid,'rc-events-only',f.orgScope(coreOrgA));
  await f.putGrant('rc-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  for(const id of ['prog-uji','prog-lain'])await f.root.collection('msaCorePrograms').doc(id).set({id,organizationId:coreOrgA,name:id==='prog-uji'?'Pojok Ceria':'Program Lain',status:'active',revision:1});
  // events:read needs organization:read through a core membership; the viewer membership adds no events permission.
  for(const u of [reader,plain,viewer])assert.equal((await f.grant(u,coreOrgA,'viewer')).status,200);
  const {accountRevision,identityRevision}=await f.bind(pic.uid);
  await f.root.collection('msaAssignments').doc('rc-pic').set({id:'rc-pic',uid:pic.uid,type:'program-pic',resource:{type:'program',id:'prog-lain',organizationId:coreOrgA},scope:{type:'resource',resourceType:'program',id:'prog-lain',organizationId:coreOrgA},status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+600000,authority:'superadmin',grantorUid:f.uid});
  const tok={};for(const [k,u] of Object.entries({manager,reader,plain,viewer,pic}))tok[k]=(await f.signIn(u)).token;
  const get=(path,token)=>f.request(base(coreOrgA)+path,undefined,token);

  // Imported events through the real commit endpoint (2025), live events seeded directly (2026).
  const file=await xlsxB64([historyHeaders,line(row),line({...row,service_date:'02/12/2025',service_name:'Impor Rekap Dua',children_count:'',adults_count:3})]);
  const commit=await f.request(base(coreOrgA)+'/imports/commit',{requestId:randomUUID(),expectedRevision:0,reason:'Impor uji 2H-c-3',confirmed:true,file,fileName:'rekap.xlsx',programs:{Riwayat:'prog-uji'}},tok.manager);
  assert.equal(commit.status,200);assert.equal((await commit.json()).created,2);
  await f.root.collection('msaPartnerContacts').doc('kontak-rekap').set({id:'kontak-rekap',partnerId:'mitra-rekap',organizationId:coreOrgA,name:secret,role:'Penghubung',whatsapp:'+628120009999',email:'rahasia@example.test',primary:true,status:'active',revision:1});
  const live=(id,patch)=>f.root.collection('msaServiceEvents').doc(id).set({id,organizationId:coreOrgA,name:id,startDate:'2026-03-10',startAt:Date.parse('2026-03-10T02:00:00Z'),status:'published',revision:1,...patch});
  await live('live-a',{name:'Live Satu',programId:'prog-uji',partnerId:'mitra-rekap',partnerSnapshot:{name:'Mitra Live'},partnerContactId:'kontak-rekap',childrenServed:10,adultsServed:2});
  await live('live-b',{name:'Live Dua',startDate:'2026-04-10',startAt:Date.parse('2026-04-10T02:00:00Z'),programId:'prog-lain',childrenServed:null,adultsServed:4});

  // Team of a service made in MSA: different people only, through the real query.
  for(const [key,uid,status] of [['t1','tim-uid-1','active'],['t2','tim-uid-1','active'],['t3','tim-uid-2','active'],['t4','tim-uid-3','revoked']])
    await f.root.collection('msaAssignments').doc(key).set({id:key,uid,type:'event-team',status,resource:{type:'event',id:'live-a',organizationId:coreOrgA}});

  // Reader with events:read + partner-contact:read: live + imported, blank is not zero, contact in JSON.
  const res=await get('/recap',tok.reader);assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.contactsIncluded,true);assert.equal(body.rows.length,4);
  assert.deepEqual(body.rows.map(r=>r.imported),[true,true,false,false]);
  assert.deepEqual(body.totals,{services:4,cancelled:0,children:{sum:35,recorded:2,blank:2},adults:{sum:14,recorded:4,blank:0}});
  assert.equal(body.rows.find(r=>r.name==='Live Dua').children,null);
  assert.deepEqual(body.rows.filter(r=>!r.imported).map(r=>[r.team,r.teamCount]),[[null,2],[null,null]]);
  assert.equal(JSON.stringify(body).includes('tim-uid'),false);
  assert.equal(body.rows.find(r=>r.name==='Live Satu').partnerContact.name,secret);
  assert.deepEqual(body.filters.years,[2025,2026]);

  // events:read only: rows, but no contact.
  const noContact=await (await get('/recap',tok.plain)).json();
  assert.equal(noContact.contactsIncluded,false);assert.equal(noContact.rows.length,4);
  assert.equal(JSON.stringify(noContact).includes(secret),false);assert.ok(noContact.rows.every(r=>!('partnerContact' in r)));

  // Filters change rows and totals; bad filter 400; POST 405.
  const y=await (await get('/recap?year=2025',tok.reader)).json();
  assert.equal(y.rows.length,2);assert.deepEqual(y.totals.children,{sum:25,recorded:1,blank:1});
  const p=await (await get('/recap?programId=prog-lain',tok.reader)).json();
  assert.deepEqual(p.rows.map(r=>r.name),['Live Dua']);assert.equal(p.totals.adults.sum,4);
  assert.equal((await get('/recap?year=abc',tok.reader)).status,400);
  assert.equal((await get('/recap?bogus=1',tok.reader)).status,400);
  assert.equal((await f.request(base(coreOrgA)+'/recap',{},tok.reader)).status,405);
  // Paket 4: contentType filter only with ABC_MSA_EVENT_CONTENT_TYPE; '' = not recorded (imported rows too).
  assert.equal((await get('/recap?contentType=kristen',tok.reader)).status,400);
  await f.root.collection('msaServiceEvents').doc('live-a').update({contentType:'kristen'});
  process.env.ABC_MSA_EVENT_CONTENT_TYPE='1';
  try{
    const k=await (await get('/recap?contentType=kristen',tok.reader)).json();
    assert.deepEqual(k.rows.map(r=>[r.name,r.contentType]),[['Live Satu','kristen']]);assert.deepEqual(k.filters.contentTypes,['kristen','umum']);
    assert.equal((await (await get('/recap?contentType=',tok.reader)).json()).rows.length,3);
    assert.equal((await get('/recap?contentType=lainnya',tok.reader)).status,400);
  }finally{delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;}
  assert.equal((await (await get('/recap',tok.reader)).json()).filters.contentTypes,undefined);

  // Export: xlsx, filename, header, column H blank, contact absent.
  const ex=await get('/recap/export',tok.reader);assert.equal(ex.status,200);
  assert.match(ex.headers.get('content-type'),/spreadsheetml\.sheet/);
  assert.match(ex.headers.get('content-disposition'),/filename="?rekap-riwayat\.xlsx/);
  const bytes=Buffer.from(await ex.arrayBuffer());
  const book=await readWorkbook(new Blob([bytes]),{parseXml:parseWorkbookXml,allSheets:true});
  assert.equal(book.sheets.length,1);assert.equal(book.sheets[0].name,'Riwayat');
  const grid=book.sheets[0].rows.map(r=>historyHeaders.map((_,i)=>r[i]??''));
  assert.deepEqual(grid[0],historyHeaders);assert.equal(grid.length,5);
  assert.ok(grid.slice(1).every(r=>r[7]===''));
  const dump=JSON.stringify(grid);
  for(const s of [secret,'628120009999','rahasia@example.test'])assert.equal(dump.includes(s)||bytes.includes(s),false,s);
  const filtered=await readWorkbook(new Blob([Buffer.from(await (await get('/recap/export?year=2026',tok.reader)).arrayBuffer())]),{parseXml:parseWorkbookXml,allSheets:true});
  assert.equal(filtered.sheets[0].rows.length,3);

  // Program PIC sees its own program only and no contact.
  const own=await (await get('/recap',tok.pic)).json();
  assert.deepEqual(own.rows.map(r=>r.name),['Live Dua']);assert.equal(own.contactsIncluded,false);assert.equal(own.totals.services,1);
  assert.equal((await get('/recap/export',tok.pic)).status,200);

  // org-viewer, other organization, no token: denied.
  assert.equal((await get('/recap',tok.viewer)).status,403);assert.equal((await get('/recap/export',tok.viewer)).status,403);
  assert.equal((await f.request(base(coreOrgB)+'/recap',undefined,tok.reader)).status,403);

  // Portal modules.
  const mods=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return (l.body.organizations.find(o=>o.id===coreOrgA)?.modules??[]).map(m=>m.href);};
  assert.ok((await mods(reader)).includes('/msa-recap.html'));assert.ok((await mods(pic)).includes('/msa-recap.html'));
  assert.ok(!(await mods(viewer)).includes('/msa-recap.html'));
  // history:import holder (org-manager, no events:read) reads the recap and sees the module (user decision 6 Dec 2026).
  assert.equal((await get('/recap',tok.manager)).status,200);assert.equal((await get('/recap/export',tok.manager)).status,200);
  assert.ok((await mods(manager)).includes('/msa-recap.html'));

  // Flag off -> 503.
  const prior=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';
  try{assert.equal((await get('/recap',tok.reader)).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prior;}
});

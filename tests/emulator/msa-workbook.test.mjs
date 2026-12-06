import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
import {readWorkbook} from '../../xlsx-reader.js';
import {parseWorkbookXml} from '../../backend/workbook-xml.mjs';

// 2H-b-2 real-server evidence: per-service planning workbook over HTTP against the Firestore emulator (fictional data, test-* namespace).
const body=fields=>({requestId:randomUUID(),...fields});
const contact={name:'Kontak Privat Fiktif WB',whatsapp:'+628123450077',email:'privat-wb@example.test'};
const eventId='ev-wb-main';
const parse=async res=>{
  const {sheets}=await readWorkbook(new Blob([Buffer.from(await res.arrayBuffer())]),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true,allowFormulas:true,maxRows:20000,maxBytes:64*1024*1024,maxSheets:40});
  return Object.fromEntries(sheets.map(s=>[s.name,s.rows]));
};
const cell=(book,sheet,ref)=>{const m=/^([A-Z]+)(\d+)$/.exec(ref),col=[...m[1]].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0)-1;return book[sheet][Number(m[2])-1]?.[col];};
const val=(book,sheet,ref)=>{const c=cell(book,sheet,ref);return c&&c.type!=='formula'?c.value:undefined;};
const everything=book=>Object.values(book).flat(2).map(c=>c?.value??'').join('\n');

test('2H-b HTTP: planning workbook for editor draft, reader published version, 403/404/405, no contacts',async t=>{
  const f=await authzFixture(t),manager=await f.account(),reader=await f.account(),outsider=await f.account(),noRundown=await f.account();
  for(const u of [manager,reader,noRundown])await f.root.collection('msaAccounts').doc(u.uid).update({category:'staff'});
  await f.putGrant('wb-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.role('wb-reader-role','Pembaca susunan acara',['events:read','rundown:read']);
  await f.putGrant('wb-reader',reader.uid,'wb-reader-role',f.orgScope(coreOrgA));
  await f.role('wb-events-only','Hanya pelayanan',['events:read']);
  await f.putGrant('wb-events-only',noRundown.uid,'wb-events-only',f.orgScope(coreOrgA));
  assert.equal((await f.grant(manager,coreOrgA,'manager')).status,200);
  for(const u of [reader,noRundown])assert.equal((await f.grant(u,coreOrgA,'viewer')).status,200);
  const tok={};for(const [k,u] of Object.entries({manager,reader,outsider,noRundown}))tok[k]=(await f.signIn(u)).token;

  const orgBase=f.eventBase(coreOrgA).replace(/\/events$/,'');
  const path=id=>f.eventBase(coreOrgA)+'/'+id+'/rundown';
  const seedFields={expectedRevision:0,reason:'Fixture fiktif 2H-b',confirmed:true,status:'active'};
  const seed=async(url,fields,token)=>{const r=await f.request(url,body(fields),token);assert.equal(r.status,200,url+' '+await r.text());};
  await seed(orgBase+'/partners/mitra-wb',{...seedFields,name:'Mitra Fiktif WB',kind:'church',area:'Kota Fiktif'},tok.manager);
  await seed(orgBase+'/partners/mitra-wb/contacts/kontak-wb',{...seedFields,...contact,role:'Penghubung',primary:true},tok.manager);
  const draftEvent=(id,extra={})=>f.request(f.eventBase(coreOrgA)+'/'+id,f.draft({name:'Pelayanan Fiktif '+id,startTime:'11:00',...extra},coreOrgA),f.token);
  assert.equal((await draftEvent(eventId,{partnerId:'mitra-wb',partnerContactId:'kontak-wb'})).status,200);
  assert.equal((await draftEvent('ev-wb-empty')).status,200);
  const wb=(id,token)=>f.request(path(id)+'/workbook',undefined,token);

  // Editor without any rundown yet: event fields, empty RUNDOWN.
  const none=await wb(eventId,tok.manager);assert.equal(none.status,200,await none.clone().text());
  const empty=await parse(none);
  assert.equal(val(empty,'RINGKASAN','B8'),'Pelayanan Fiktif '+eventId);assert.equal(val(empty,'RUNDOWN','B9'),undefined);
  // A reader gets 404 before anything is published.
  assert.equal((await wb(eventId,tok.reader)).status,404);

  // Create, save and publish a rundown, then change the draft only.
  const json=async(url,fields,token=tok.manager)=>{const r=await f.request(url,body(fields),token);const raw=await r.text();assert.equal(r.status,200,url+' '+raw);return JSON.parse(raw);};
  await json(path(eventId)+'/create',{source:{type:'blank'}});
  const saveFields={header:{},prepUntilIndex:-1,groups:[],supplies:[],evaluation:[]};
  const saved=await json(path(eventId),{...saveFields,expectedRevision:1,items:[{agenda:'Agenda Terbit Fiktif',minutes:15,pics:[{label:'Tim Fiktif WB'}]}]});
  const published=await json(path(eventId)+'/publish',{expectedRevision:saved.revision,reason:'Terbit uji workbook',confirmed:true});
  assert.equal(published.version,1);
  const current=await (await f.request(path(eventId),undefined,tok.manager)).json();
  const firstId=current.rundown.itemOrder[0];
  await json(path(eventId),{...saveFields,expectedRevision:current.revision,items:[{id:firstId,agenda:'Agenda Draf Baru',minutes:15,pics:[{label:'Tim Fiktif WB'}]},{agenda:'Agenda Draf Kedua',minutes:5,pics:[]}]});

  // Editor: draft, correct filename and content type, no contact anywhere.
  const ed=await wb(eventId,tok.manager);assert.equal(ed.status,200);
  assert.match(ed.headers.get('content-type'),/spreadsheetml\.sheet/);
  assert.match(ed.headers.get('content-disposition'),new RegExp('filename="?perencanaan-'+eventId+'\\.xlsx'));
  const edBook=await parse(ed);
  assert.equal(val(edBook,'RINGKASAN','B8'),'Pelayanan Fiktif '+eventId);
  assert.equal(val(edBook,'RINGKASAN','B25'),'DRAF');
  assert.equal(val(edBook,'RUNDOWN','B9'),'Agenda Draf Baru');assert.equal(val(edBook,'RUNDOWN','B10'),'Agenda Draf Kedua');
  assert.ok(!cell(edBook,'RINGKASAN','B12')||cell(edBook,'RINGKASAN','B12').value==='');
  for(const v of Object.values(contact))assert.ok(!everything(edBook).includes(v),v);

  // Reader: published version only, draft change absent, no contact.
  const rd=await wb(eventId,tok.reader);assert.equal(rd.status,200);
  const rdBook=await parse(rd);
  assert.equal(val(rdBook,'RUNDOWN','B9'),'Agenda Terbit Fiktif');
  assert.ok(!everything(rdBook).includes('Agenda Draf'));
  assert.equal(val(rdBook,'RINGKASAN','B25'),'DRAF');
  for(const v of Object.values(contact))assert.ok(!everything(rdBook).includes(v),v);

  // Field page: source=published gives the published version to an editor too; any other parameter is 400.
  const pub=await f.request(path(eventId)+'/workbook?source=published',undefined,tok.manager);assert.equal(pub.status,200);
  const pubBook=await parse(pub);assert.equal(val(pubBook,'RUNDOWN','B9'),'Agenda Terbit Fiktif');assert.ok(!everything(pubBook).includes('Agenda Draf'));
  assert.equal((await f.request(path(eventId)+'/workbook?source=draft',undefined,tok.manager)).status,400);

  // Access: no rundown:read, no grant, unknown event; wrong method.
  assert.equal((await wb(eventId,tok.noRundown)).status,403);
  assert.equal((await wb(eventId,tok.outsider)).status,403);
  assert.equal((await wb('ev-tidak-ada',tok.manager)).status,404);
  assert.equal((await f.request(path(eventId)+'/workbook',{},tok.manager)).status,405);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMsaCore} from '../backend/msa-core.mjs';
import {createMsaRundown} from '../backend/msa-rundown.mjs';
import {planningWorkbook} from '../backend/msa-sheet-templates.mjs';
import {readWorkbook} from '../xlsx-reader.js';
import {parseWorkbookXml} from '../backend/workbook-xml.mjs';

// Fictional data only. mgr = org-manager (edit + team:read), reader = custom role with rundown:read only, tm = event-team assignment only.
const CONTACT='+628123456789';
const parse=async blob=>{const {sheets}=await readWorkbook(blob instanceof Blob?blob:new Blob([blob]),{parseXml:parseWorkbookXml,cellTypes:true,allSheets:true,allowFormulas:true,maxRows:20000,maxBytes:64*1024*1024,maxSheets:40});return Object.fromEntries(sheets.map(s=>[s.name,s.rows]));};
const cell=(book,sheet,ref)=>{const m=/^([A-Z]+)(\d+)$/.exec(ref),col=[...m[1]].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0)-1;return book[sheet][Number(m[2])-1]?.[col];};
const val=(book,sheet,ref)=>{const c=cell(book,sheet,ref);return c&&c.type!=='formula'?c.value:undefined;};
const everything=(book,names=Object.keys(book))=>names.flatMap(n=>book[n]).flat().map(c=>c?.value??'').join('\n');

const item=(agenda,minutes,extra={})=>({agenda,minutes,pics:[{label:'Tim Fiktif'}],...extra});
const rundown={header:{verse:'Ayat Fiktif',departureTime:'10:30',departurePlace:'Kantor Fiktif',timekeeper:'Timer Fiktif',documentation:'Dok Fiktif'},itemOrder:['i1','i2'],items:{i1:{agenda:'Sambutan',detail:'Detail A',pics:[{label:'Ani'},{label:'Budi'}],support:'Sup',minutes:10,needs:'Speaker',brief:'Brief A',cue:'Cue A',approval:'approved'},i2:{agenda:'Penutup',minutes:5,pics:[],approval:'skipped'}},groups:[{id:'g1',name:'Kelompok Fiktif',mentor:'Mentor Fiktif'}],supplies:[{id:'s1',item:'Kertas',preparedBy:'Ani',ready:true},{id:'s2',item:'Spidol',ready:false}],evaluation:[{id:'e1',aspect:'Waktu',note:'baik',followUp:'Mulai lebih awal'}]};
const event={id:'ev-1',name:'Pelayanan Fiktif',startDate:'2026-12-06',startTime:'11:00',venue:'Aula Fiktif',theme:'Tema Fiktif',partnerSnapshot:{name:'Gereja Fiktif'},activityType:'Kunjungan',targetChildren:40,targetAdults:5,timeNotes:'Catatan jam'};
const base={event,organizationName:'ABC Movement',programName:'Goes to School',picLabel:'Pak PIC',storyNames:['Cerita A','Cerita B'],rundown,team:[{name:'Anggota Satu',role:'Tim pelayanan',id:'asg-1'}]};

test('planningWorkbook puts event, rundown, groups, team, supplies and recap in the spec cells',async()=>{
  const b=await parse(planningWorkbook(base));
  const want={B5:'ABC Movement',B6:'Goes to School',B8:'Pelayanan Fiktif',B11:'Gereja Fiktif',B13:'Aula Fiktif',B14:'Pak PIC',B15:'Timer Fiktif',B16:'Dok Fiktif',B17:'Tema Fiktif',B19:'Ayat Fiktif',B21:'Kantor Fiktif',B25:'DRAF',B26:'ev-1',B37:'Cerita A, Cerita B',B38:'Kunjungan',B40:'Catatan jam'};
  for(const [ref,v] of Object.entries(want))assert.equal(val(b,'RINGKASAN',ref),v,ref);
  assert.equal(val(b,'RINGKASAN','B9'),String(Date.UTC(2026,11,6)/86400000+25569));
  assert.equal(Number(val(b,'RINGKASAN','B10')),11/24);assert.equal(Number(val(b,'RINGKASAN','B22')),10.5/24);
  assert.equal(val(b,'RINGKASAN','B23'),'40');assert.equal(val(b,'RINGKASAN','B24'),'5');
  assert.equal(val(b,'RINGKASAN','B12'),undefined);assert.ok(!cell(b,'RINGKASAN','B12')||cell(b,'RINGKASAN','B12').value==='');
  assert.equal(cell(b,'RINGKASAN','B29').type,'formula');assert.equal(cell(b,'RUNDOWN','I9').type,'formula');assert.equal(cell(b,'RINGKASAN','B7').type,'formula');
  assert.deepEqual(['A9','B9','C9','D9','E9','F9','G9','H9','K9','N9','O9'].map(r=>val(b,'RUNDOWN',r)),['1','Sambutan','Detail A','Ani, Budi','Sup','10','Speaker','Cue A','Brief A','Disetujui','i1']);
  assert.deepEqual(['A10','B10','F10','N10','O10'].map(r=>val(b,'RUNDOWN',r)),['2','Penutup','5','Dilewati','i2']);
  assert.deepEqual([val(b,'KELOMPOK','B4'),val(b,'KELOMPOK','C4')],['Kelompok Fiktif','Mentor Fiktif']);
  assert.deepEqual(['B4','C4','F4'].map(r=>val(b,'TIM',r)),['Anggota Satu','Tim pelayanan','asg-1']);
  assert.deepEqual(['B4','F4','G4','H4','B5','G5'].map(r=>val(b,'KEBUTUHAN',r)),['Kertas','Ani','Disiapkan','s1','Spidol','Belum']);
  assert.equal(val(b,'REKAP','B11'),'Waktu: baik');assert.equal(val(b,'REKAP','B12'),'Mulai lebih awal');
  assert.equal(val(b,'REKAP','B5'),undefined);assert.equal(val(b,'REKAP','B6'),undefined);
  assert.ok(b.DAFTAR&&b.FIELD&&b.MULAI,'template tabs stay');
});

test('planningWorkbook marks preparation by the item MSA stores, and keeps the time zone, who brings an item and the documentation person',async()=>{
  const prep={...rundown,prepUntilItemId:'i1',supplies:[{id:'s1',item:'Kertas',preparedBy:'Ani',broughtBy:'Budi Fiktif',ready:true}]};
  const b=await parse(planningWorkbook({...base,event:{...event,timezone:'Asia/Makassar',documentationUrl:'https://contoh.test/foto'},rundown:prep}));
  // "Ya" is written where the agenda name says something else; the other cells keep the formula of the template.
  assert.equal(val(b,'RUNDOWN','S9'),'Ya');for(const r of ['S10','S11'])assert.equal(cell(b,'RUNDOWN',r).type,'formula');
  const named={...rundown,items:{...rundown.items,i1:{...rundown.items.i1,agenda:'Persiapan Tim'}}};
  assert.equal(cell(await parse(planningWorkbook({...base,rundown:{...named,prepUntilItemId:'i1'}})),'RUNDOWN','S9').type,'formula');
  assert.equal(val(await parse(planningWorkbook({...base,rundown:named})),'RUNDOWN','S9'),'Tidak');
  assert.equal(val(b,'RINGKASAN','B42'),'Asia/Makassar');assert.equal(val(b,'KEBUTUHAN','I4'),'Budi Fiktif');
  assert.equal(val(b,'RINGKASAN','B16'),'Dok Fiktif');assert.equal(val(b,'REKAP','B13'),'https://contoh.test/foto');
  // Without a boundary every item belongs to the service.
  const none=await parse(planningWorkbook(base));assert.deepEqual(['S9','S10'].map(r=>cell(none,'RUNDOWN',r).type),['formula','formula']);assert.equal(val(none,'RINGKASAN','B42'),'Asia/Jakarta');
});

test('planningWorkbook adds each exported custom agenda once to the dropdown options',async()=>{
  const withRepeatedAgenda={...rundown,itemOrder:['i1','i2','i3'],items:{...rundown.items,i3:item('Sambutan',5)}};
  const b=await parse(planningWorkbook({...base,rundown:withRepeatedAgenda}));
  const agendaOptions=b.DAFTAR.slice(1).map(row=>row[0]?.value);
  for(const agenda of ['Sambutan','Penutup','Welcoming'])assert.equal(agendaOptions.filter(value=>value===agenda).length,1,agenda);
  assert.equal(val(b,'RUNDOWN','B11'),'Sambutan');

  const empty=await parse(planningWorkbook({...base,rundown:null}));
  assert.ok(!empty.DAFTAR.some(row=>row[0]?.value==='Sambutan'));
});

test('planningWorkbook invents no preset agenda or class names and never exports a contact',async()=>{
  const gts=await parse(planningWorkbook(base));
  for(let r=11;r<=1008;r++)for(const c of ['A','B','F','N'])assert.equal(cell(gts,'RUNDOWN',c+r),undefined,c+r);
  assert.ok(!everything(gts,['RINGKASAN','RUNDOWN','KELOMPOK']).includes('Welcoming'),'preset agenda must be cleared');
  const pojok=await parse(planningWorkbook({...base,programName:'Pojok Ceria',rundown:null,team:null}));
  for(const r of [4,5,6,7])assert.equal(cell(pojok,'KELOMPOK','B'+r),undefined);
  assert.ok(!everything(pojok,['RUNDOWN','KELOMPOK']).includes('Kelas 2–3 SD')&&!everything(pojok,['RUNDOWN']).includes('Welcoming'));
  assert.equal(val(pojok,'RINGKASAN','B25'),'DRAF');assert.equal(val(pojok,'TIM','B4'),undefined);
  const withContact=await parse(planningWorkbook({...base,event:{...event,partnerSnapshot:{name:'Gereja Fiktif',contact:CONTACT,phone:CONTACT}}}));
  assert.ok(!everything(withContact).includes(CONTACT));assert.equal(val(withContact,'RINGKASAN','B12'),undefined);
});

// In-memory Firestore double with dotted-path equality filters (msaAssignments is queried by resource.organizationId and resource.id).
function fixture(t,{flags=true}={}){
  const keys=['ABC_MSA_AUTHZ','ABC_MSA_AUTHZ_M3','ABC_MSA_STAGE8'],prior=keys.map(k=>process.env[k]);keys.forEach(k=>flags?process.env[k]='1':delete process.env[k]);
  t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
  const data=new Map(),put=(name,key,row)=>data.set(name+'/'+key,structuredClone(row));
  const pick=(row,path)=>path.split('.').reduce((o,k)=>o?.[k],row);
  const query=(name,filters=[],max=Infinity)=>({name,filters,max,doc:id=>({path:name+'/'+id,id}),where:(k,op,v)=>{assert.equal(op,'==');return query(name,[...filters,[k,v]],max);},limit:n=>query(name,filters,n)});
  const root={id:'test-workbook',collection:name=>query(name)},auth={getUser:async uid=>({uid,disabled:false})};
  const db={runTransaction:async fn=>{
    const writes=[],snap=(path,id)=>({id,data:()=>structuredClone(data.get(path))});
    const tx={get:async ref=>{assert.equal(writes.length,0,'all reads precede writes');if(ref.path)return snap(ref.path,ref.id);const found=[...data].filter(([k,v])=>k.startsWith(ref.name+'/')&&ref.filters.every(([field,want])=>pick(v,field)===want)).slice(0,ref.max);return {size:found.length,docs:found.map(([k])=>snap(k,k.slice(ref.name.length+1)))};},getAll:async(...refs)=>Promise.all(refs.map(r=>tx.get(r))),set:(ref,row)=>writes.push([ref.path,row]),create:(ref,row)=>{writes.push([ref.path,row]);}};
    const result=await fn(tx);for(const [key,row] of writes)data.set(key,structuredClone(row));return result;
  }};
  put('msaCoreOrganizations','org-a',{id:'org-a',name:'ABC Movement',status:'active',revision:1,ownerUid:'owner'});
  put('msaRoles','rundown-reader',{label:'Pembaca susunan acara',kind:'custom',status:'active',permissions:['rundown:read'],allowedScopes:['organization'],revision:1});
  const users={};
  for(const [uid,roleId] of [['mgr','org-manager'],['reader','rundown-reader'],['tm',null],['leader','leader']]){
    put('msaAccounts',uid,{uid,state:'active',provisioning:'ready',revision:1,identity:{state:'verified',revision:1},category:'staff',...uid==='tm'?{fullName:'Tia Tim'}:{}});
    if(roleId)put('msaRoleGrants','g-'+uid,{id:'g-'+uid,uid,roleId,scope:{type:'organization',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0});
    users[uid]={uid,revision:1,check:async()=>true};
  }
  put('msaAssignments','asg-tm',{id:'asg-tm',uid:'tm',type:'event-team',resource:{type:'event',id:'ev-1',organizationId:'org-a'},scope:{type:'resource',resourceType:'event',id:'ev-1',organizationId:'org-a'},status:'active',revision:1,accountRevision:1,identityRevision:1,validFrom:0,validUntil:1796529600000+86400000,authority:'superadmin'}); // fixed: must stay within the event's grace window, not wall-clock
  put('msaCorePrograms','prog-1',{id:'prog-1',organizationId:'org-a',name:'Goes to School',status:'active',revision:1});
  put('msaStories','st-1',{id:'st-1',organizationId:'org-a',title:'Cerita Fiktif'});
  put('msaServiceEvents','ev-1',{id:'ev-1',organizationId:'org-a',programId:'prog-1',status:'published',name:'Pelayanan Fiktif',startDate:'2026-12-06',startTime:'11:00',timezone:'Asia/Jakarta',startAt:1796529600000,theme:'Tema Fiktif',storyIds:['st-1'],partnerSnapshot:{name:'Gereja Fiktif',contact:CONTACT},picMembershipId:'a'.repeat(64),revision:1});
  const core=createMsaCore({db,root,auth,assertEnabled:()=>{}});
  return {data,put,users,api:createMsaRundown({db,root,auth,core,now:()=>1000})};
}
const rid=()=>randomUUID();
async function seeded(t){
  const f=fixture(t);
  await f.api.create(f.users.mgr,'org-a','ev-1',{requestId:rid(),source:{type:'blank'}});
  await f.api.save(f.users.mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:1,header:{verse:'Ayat Terbit'},items:[item('Agenda Terbit',10)],groups:[{name:'Kelompok Terbit'}]});
  await f.api.publish(f.users.mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:2,reason:'Versi pertama untuk tim',confirmed:true});
  await f.api.save(f.users.mgr,'org-a','ev-1',{requestId:rid(),expectedRevision:3,header:{verse:'Ayat Draf'},items:[item('Agenda Draf',10)],groups:[{name:'Kelompok Draf'}]});
  return f;
}
const rejects=(fn,status)=>assert.rejects(fn,e=>e.status===status);

test('workbook: editor gets the draft with event fields, TIM and no contact',async t=>{
  const f=await seeded(t),b=await parse(await f.api.workbook(f.users.mgr,'org-a','ev-1'));
  assert.deepEqual(['B5','B6','B8','B11','B25','B37','B19'].map(r=>val(b,'RINGKASAN',r)),['ABC Movement','Goes to School','Pelayanan Fiktif','Gereja Fiktif','DRAF','Cerita Fiktif','Ayat Draf']);
  assert.equal(val(b,'RUNDOWN','B9'),'Agenda Draf');assert.equal(val(b,'KELOMPOK','B4'),'Kelompok Draf');
  assert.deepEqual([val(b,'TIM','B4'),val(b,'TIM','C4'),val(b,'TIM','F4')],['Tia Tim','Tim pelayanan','asg-tm']);
  assert.ok(!everything(b).includes(CONTACT));assert.equal(val(b,'RINGKASAN','B12'),undefined);
});

test('workbook: editor without any rundown still gets event fields and an empty RUNDOWN',async t=>{
  const f=fixture(t),b=await parse(await f.api.workbook(f.users.mgr,'org-a','ev-1'));
  assert.equal(val(b,'RINGKASAN','B8'),'Pelayanan Fiktif');assert.equal(cell(b,'RUNDOWN','B9'),undefined);assert.equal(val(b,'RINGKASAN','B25'),'DRAF');
});

test('workbook: editor with published:true (Field page) gets the published version',async t=>{
  const f=await seeded(t),b=await parse(await f.api.workbook(f.users.mgr,'org-a','ev-1',{published:true}));
  assert.equal(val(b,'RUNDOWN','B9'),'Agenda Terbit');assert.ok(!everything(b).includes('Agenda Draf'));
});

test('workbook: rundown:read only gets the published version and no TIM',async t=>{
  const f=await seeded(t),b=await parse(await f.api.workbook(f.users.reader,'org-a','ev-1'));
  assert.equal(val(b,'RUNDOWN','B9'),'Agenda Terbit');assert.equal(val(b,'RINGKASAN','B19'),'Ayat Terbit');assert.equal(val(b,'KELOMPOK','B4'),'Kelompok Terbit');
  assert.ok(!everything(b).includes('Agenda Draf')&&!everything(b).includes('Kelompok Draf')&&!everything(b).includes('Ayat Draf'));
  assert.equal(cell(b,'TIM','B4'),undefined);
});

test('workbook: an event-team member reads the published version with TIM',async t=>{
  const f=await seeded(t),b=await parse(await f.api.workbook(f.users.tm,'org-a','ev-1'));
  assert.equal(val(b,'RUNDOWN','B9'),'Agenda Terbit');assert.equal(val(b,'TIM','B4'),'Tia Tim');
});

test('workbook: no published version gives 404 for a reader, no access 403, unknown event 404, gate off 503',async t=>{
  const f=fixture(t);
  await rejects(()=>f.api.workbook(f.users.reader,'org-a','ev-1'),404);
  await rejects(()=>f.api.workbook(f.users.leader,'org-a','ev-1'),403);
  await rejects(()=>f.api.workbook(f.users.mgr,'org-a','ev-none'),404);
});

test('workbook: gate off gives 503',async t=>{
  const f=fixture(t,{flags:false});
  await rejects(()=>f.api.workbook(f.users.mgr,'org-a','ev-1'),503);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
import {buildWorkbook} from '../../xlsx.js';
import {historyHeaders} from '../../backend/msa-sheet-templates.mjs';
import {columnIds} from '../../backend/msa-import-parser.mjs';
import {hash} from '../../backend/msa-accounts.mjs';

// 2G-5 real-server evidence: history import preview/commit/list/rollback over HTTP against the Firestore emulator (fictional data, test-* namespace).
const line=o=>columnIds.map(id=>o[id]??'');
const xlsxB64=async sheets=>Buffer.from(await (await buildWorkbook([],{sheets})).arrayBuffer()).toString('base64');
const base=org=>'/api/stage9a/organizations/'+org+'/imports';
const good={service_date:'01/12/2025',organization_name:'Organisasi Uji',program_name:'Pojok Ceria',service_name:'Pelayanan Impor Uji',partner_name:'Mitra Uji',children_count:25,adults_count:5,partner_contact:'Kontak Fiktif Rahasia 0800000'};

test('2G HTTP: preview, idempotent commit, rollback keeping edited events, permissions, portal module and gate',async t=>{
  const f=await authzFixture(t),manager=await f.account(),sup=await f.account(),staff=await f.account(),viewer=await f.account(),outsider=await f.account();
  await f.putGrant('imp-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('imp-sup',sup.uid,'supervisor',f.orgScope(coreOrgA));
  await f.putGrant('imp-staff',staff.uid,'staff',f.orgScope(coreOrgA));
  await f.putGrant('imp-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  await f.putGrant('imp-outsider',outsider.uid,'org-manager',f.orgScope(coreOrgB));
  await f.root.collection('msaCorePrograms').doc('prog-uji').set({id:'prog-uji',organizationId:coreOrgA,name:'Pojok Ceria',status:'active',revision:1});
  const [m,sp,st,v,o]=[await f.signIn(manager),await f.signIn(sup),await f.signIn(staff),await f.signIn(viewer),await f.signIn(outsider)];
  const req=(path,body,token)=>f.request(path,body,token);

  const file=await xlsxB64([
    {name:'Riwayat',rows:[historyHeaders,line(good),line({...good,service_date:'02/12/2025',service_name:'Pelayanan Kedua',partner_name:'Mitra Kedua'}),line({...good,service_date:'',service_name:'Tanpa Tanggal'})]},
    {name:'Absen',rows:[['No','Nama','Okt','TOTAL'],['1','Anak Fiktif','1','1']]}
  ]);

  // Preview: separates contact, detects matrix tab
  const prevRes=await req(base(coreOrgA)+'/preview',{file},m.token);assert.equal(prevRes.status,200);
  const prev=await prevRes.json();
  assert.equal(prev.summary.baru,2);assert.equal('errorReport' in prev,false,'the page writes the error file');assert.equal(prev.summary['perlu-ditinjau'],1);
  assert.equal(prev.tabs[0].rows[0].hasContact,true);
  assert.equal(JSON.stringify(prev).includes('Kontak Fiktif Rahasia'),false);
  assert.equal(prev.tabs[1].kind,'matrix');

  // Commit + replay + 409 mismatch
  const commitBody={requestId:randomUUID(),expectedRevision:0,reason:'Impor uji 2G-5',confirmed:true,file,fileName:'uji-2g5.xlsx',programs:{Riwayat:'prog-uji'}};
  const c1=await req(base(coreOrgA)+'/commit',commitBody,m.token);assert.equal(c1.status,200);
  const c1Json=await c1.json();assert.equal(c1Json.status,'committed');assert.equal(c1Json.created,2);
  const c2=await req(base(coreOrgA)+'/commit',commitBody,m.token);assert.equal(c2.status,200);assert.equal((await c2.json()).batchId,c1Json.batchId);
  assert.equal((await req(base(coreOrgA)+'/commit',{...commitBody,fileName:'lain.xlsx'},m.token)).status,409);
  // An unfinished batch that was planned by row position (fingerprint without 'baris-berkas') must not resume: its row numbers may now mean other rows.
  const batchRef=f.root.collection('msaImportBatches').doc(c1Json.batchId),stored=(await batchRef.get()).data();
  await batchRef.update({status:'committing',fingerprint:hash(JSON.stringify([coreOrgA,hash(Buffer.from(file,'base64')),'uji-2g5.xlsx',{confirm:[],includeHidden:[],programs:{Riwayat:'prog-uji'}}]))});
  assert.equal((await req(base(coreOrgA)+'/commit',commitBody,m.token)).status,409);
  await batchRef.update({fingerprint:stored.fingerprint});assert.equal((await req(base(coreOrgA)+'/commit',commitBody,m.token)).status,200,'the same batch with the present numbering resumes');await batchRef.set(stored);

  // Verify Firestore docs: 2 events created, no contact leaked
  const storedEvents=(await f.root.collection('msaServiceEvents').get()).docs.map(d=>d.data()).filter(e=>e.imported?.batchId===c1Json.batchId);
  assert.equal(storedEvents.length,2);
  assert.equal(JSON.stringify(storedEvents).includes('Kontak Fiktif Rahasia'),false);

  // Mark one event as edited before rollback -> kept
  const editedId=storedEvents[0].id;
  await f.root.collection('msaServiceEvents').doc(editedId).update({revision:2});
  const rbRes=await req(base(coreOrgA)+'/'+c1Json.batchId+'/rollback',{requestId:randomUUID(),expectedRevision:2,reason:'Uji batal 2G-5',confirmed:true},m.token);
  assert.equal(rbRes.status,200);const rb=await rbRes.json();
  assert.equal(rb.status,'rolled-back');assert.equal(rb.removed,1);assert.deepEqual(rb.kept,[editedId]);assert.deepEqual(rb.keptEvents,[{id:editedId,name:storedEvents[0].name,startDate:storedEvents[0].startDate}]);
  assert.equal((await f.root.collection('msaServiceEvents').doc(editedId).get()).exists,true);

  // List batches
  const listRes=await req(base(coreOrgA),undefined,m.token);assert.equal(listRes.status,200);
  assert.equal((await listRes.json()).imports[0].status,'rolled-back');

  // Role & org denials: supervisor, staff, viewer, outsider org-b -> 403
  for(const tok of [sp.token,st.token,v.token,o.token])assert.equal((await req(base(coreOrgA)+'/preview',{file},tok)).status,403);
  assert.equal((await req(base(coreOrgB)+'/preview',{file},m.token)).status,403);

  // Portal profile module: present for org-manager, absent for supervisor/viewer
  const pm=await f.portalLogin(manager);assert.equal(pm.response.status,200);
  assert.ok(pm.body.organizations.find(x=>x.id===coreOrgA).modules.some(x=>x.href==='/msa-import.html'));
  for(const u of [sup,viewer]){
    const p=await f.portalLogin(u);
    assert.ok(!(p.body.organizations.find(x=>x.id===coreOrgA)?.modules??[]).some(x=>x.href==='/msa-import.html'));
  }

  // Flag off -> 503
  const prevM3=process.env.ABC_MSA_AUTHZ_M3;process.env.ABC_MSA_AUTHZ_M3='0';
  try{assert.equal((await req(base(coreOrgA),undefined,m.token)).status,503);}finally{process.env.ABC_MSA_AUTHZ_M3=prevM3;}
});

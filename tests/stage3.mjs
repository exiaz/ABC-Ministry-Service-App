import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,writeFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {checkPrerequisites} from '../local-prerequisites.mjs';
import {spawnManagedEmulator,stopManagedEmulator} from '../local-emulator.mjs';
import {demoEnvironment,listen,waitFor,verifyHub,portOccupied} from '../local-demo.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
// Resume the remaining checks after a browser-only assertion repair, without
// repeating an already passing integration run. Default still runs everything.
const fromBrowser=process.argv[2]==='--from-browser';
const visualOnly=process.argv[2]==='--visual';
const a1Only=process.argv[2]==='--a1';
const a2Only=process.argv[2]==='--a2-1';
const a22Only=process.argv[2]==='--a2-2';
const a23Only=process.argv[2]==='--a2-3';
const stage9b2Only=process.argv[2]==='--stage9b2';
const stage9b1Only=process.argv[2]==='--stage9b1';
const stage9aOnly=process.argv[2]==='--stage9a';
const stage8Only=process.argv[2]==='--stage8';
const authzOnly=process.argv[2]==='--authz';
const partnersOnly=process.argv[2]==='--partners';
const storiesOnly=process.argv[2]==='--stories';
const locationsOnly=process.argv[2]==='--inventory-locations';
const itemsOnly=process.argv[2]==='--inventory-items';
const financeUiOnly=process.argv[2]==='--finance-ui';
const financeOnly=process.argv[2]==='--finance-receipts'||financeUiOnly;
const inventoryUiOnly=process.argv[2]==='--inventory-ui';
const loansOnly=process.argv[2]==='--inventory-loans'||inventoryUiOnly;
const batchesOnly=process.argv[2]==='--inventory-batches'||loansOnly;
const countsOnly=process.argv[2]==='--inventory-counts'||batchesOnly;
const transfersOnly=process.argv[2]==='--inventory-transfers'||countsOnly;
const stockOnly=process.argv[2]==='--inventory-stock'||transfersOnly;
const inventoryTests=['msa-inventory-stock.test.mjs','msa-inventory-items.test.mjs','msa-inventory-locations.test.mjs'];
if(transfersOnly)inventoryTests.push('msa-inventory-transfers.test.mjs');
if(countsOnly)inventoryTests.push('msa-inventory-counts.test.mjs','msa-inventory-custodian.test.mjs');
if(batchesOnly)inventoryTests.push('msa-inventory-batches.test.mjs');
if(loansOnly)inventoryTests.push('msa-inventory-loans.test.mjs');
const inventoryLabel=loansOnly?'API inventaris Fase 3 (lokasi sampai peminjaman)':batchesOnly?'API batch/FEFO, opname, transfer, stok, katalog dan lokasi':countsOnly?'API opname, transfer, stok, katalog dan lokasi':transfersOnly?'API transfer, stok, katalog dan lokasi':'API stok, katalog dan lokasi';
const rundownOnly=process.argv[2]==='--rundown';
const importsOnly=process.argv[2]==='--imports';
const recapOnly=process.argv[2]==='--recap';
const workbookOnly=process.argv[2]==='--workbook';
const assignmentsOnly=process.argv[2]==='--assignments';
const programPicOnly=process.argv[2]==='--program-pic';
const volunteersOnly=process.argv[2]==='--volunteers';
const invitationsOnly=process.argv[2]==='--invitations';
const a24cOnly=process.argv[2]==='--a2-4c';
const a24bOnly=process.argv[2]==='--a2-4b';
const a24Only=process.argv[2]==='--a2-4a';
const hasBrowser=(!stockOnly||inventoryUiOnly)&&(!financeOnly||financeUiOnly)&&!itemsOnly&&!locationsOnly&&!visualOnly&&!authzOnly&&!partnersOnly&&!assignmentsOnly&&!programPicOnly;
// Some flags need more than 5 minutes in one run, so each half can also run alone, without the syntax check and unit tests.
const part=process.argv[3]==='--part=api'?'api':process.argv[3]==='--part=ui'?'ui':undefined;
async function run(label,args,env=process.env,cwd=ROOT){
  console.log('\nUJI · '+label);
  const code=await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,args,{cwd,env,stdio:'inherit',windowsHide:true});
    child.once('error',reject);child.once('exit',code=>resolve(code??1));
  });
  console.log((code===0?'PASS':'FAIL')+' · '+label);
  if(code!==0)throw Error('Pengujian gagal: '+label);
}
async function main(){
  // Validate the caller's environment, but never import operational snapshots or
  // attach to its running emulators. Every test child gets disposable ports/data.
  const base=demoEnvironment();await checkPrerequisites();
  const [flag,second,...rest]=process.argv.slice(2);
  if(flag!==undefined&&!['--from-browser','--visual','--a1','--a2-1','--a2-2','--a2-3','--a2-4a','--a2-4b','--a2-4c','--stage8','--stage9a','--stage9b1','--stage9b2','--authz','--partners','--stories','--inventory-locations','--inventory-items','--inventory-stock','--inventory-transfers','--inventory-counts','--inventory-batches','--inventory-loans','--inventory-ui','--finance-receipts','--finance-ui','--rundown','--imports','--recap','--workbook','--assignments','--program-pic','--volunteers','--invitations'].includes(flag)||rest.length||second!==undefined&&(!part||!hasBrowser||fromBrowser))throw Error('Pilihan pengujian tidak valid.');
  if(!fromBrowser&&!part){
    await run('Sintaks dan import',['tests/check.mjs']);
    const unit=(await readdir(path.join(ROOT,'tests'))).filter(name=>name.endsWith('.test.mjs')&&(!a1Only||name==='msa-accounts.test.mjs')).map(name=>'tests/'+name);
    await run(a1Only?'Unit AUTH A1':'Regresi unit Stage 1–6',['--test','--test-concurrency=1',...unit]);
  }
  const parent=path.join(ROOT,'.emulator-data/stage3-tests');await mkdir(parent,{recursive:true});
  const state=await mkdtemp(path.join(parent,'run-')),temp=path.join(state,'temp');await mkdir(temp);
  const reservations=await Promise.all(Array.from({length:5},()=>listen(createServer(),0)));
  const ports=reservations.map(server=>server.address().port);await Promise.all(reservations.map(server=>new Promise(resolve=>server.close(resolve))));
  const [firestore,auth,hub,logging,websocket]=ports,config=path.join(state,'firebase.json');
  await writeFile(config,JSON.stringify({firestore:{rules:path.join(ROOT,'firestore.rules'),indexes:path.join(ROOT,'firestore.indexes.json')},emulators:{firestore:{host:'127.0.0.1',port:firestore,websocketPort:websocket},auth:{host:'127.0.0.1',port:auth},hub:{host:'127.0.0.1',port:hub},logging:{host:'127.0.0.1',port:logging},ui:{enabled:false},singleProjectMode:true}}));
  const env={...base,ABC_FIRESTORE_NAMESPACE:'stage3-isolated',FIRESTORE_EMULATOR_HOST:'127.0.0.1:'+firestore,FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:'+auth,ABC_STAGE3_TEST_PORTS:JSON.stringify(ports),TEMP:temp,TMP:temp,CI:'true',JAVA_TOOL_OPTIONS:(base.JAVA_TOOL_OPTIONS??'')+' -Djdk.net.unixdomain.tmpdir="'+path.join(state,'no-unix-sockets')+'"'};
  if(env.JAVA_HOME){const key=Object.keys(env).find(key=>key.toLowerCase()==='path')??'PATH';env[key]=path.join(env.JAVA_HOME,'bin')+path.delimiter+(env[key]??'');}
  console.log('Emulator tes terisolasi: '+state);
  const child=spawnManagedEmulator([path.join(ROOT,'node_modules/firebase-tools/lib/bin/firebase.js'),'emulators:start','--only','firestore,auth','--project','demo-abc-attendance','--config',config,'--non-interactive'],{cwd:state,env,logFile:path.join(state,'emulator.log')});
  try{
    await waitFor(()=>verifyHub({ports,locatorDirectory:temp}),{alive:()=>child.exitCode===null&&child.signalCode===null});
    const integration=(await readdir(path.join(ROOT,'tests/emulator'))).filter(name=>name.endsWith('.test.mjs')&&(!visualOnly||name==='msa-visual.test.mjs')&&(!a1Only||name==='msa-a1.test.mjs')&&(!a2Only||['msa-a1.test.mjs','msa-a2-1.test.mjs'].includes(name))&&(!a22Only||name==='msa-a2-2.test.mjs')&&(!a23Only||['msa-a2-3.test.mjs','msa-session1a.test.mjs'].includes(name))&&(!a24Only||name==='msa-a2-4a.test.mjs')&&(!a24bOnly||name==='msa-a2-4b.test.mjs')&&(!a24cOnly||name==='msa-a2-4c.test.mjs')&&(!stage8Only||name==='msa-stage8.test.mjs')&&(!authzOnly||name==='msa-authz-acceptance.test.mjs')&&(!partnersOnly||name==='msa-partners.test.mjs')&&(!stockOnly||inventoryTests.includes(name))&&(!financeOnly||['msa-finance-receipts.test.mjs','msa-finance-cash.test.mjs','msa-office-attendance.test.mjs'].includes(name))&&(!itemsOnly||name==='msa-inventory-items.test.mjs')&&(!locationsOnly||name==='msa-inventory-locations.test.mjs')&&(!storiesOnly||name==='msa-stories.test.mjs')&&(!rundownOnly||name==='msa-rundown.test.mjs')&&(!importsOnly||name==='msa-imports.test.mjs')&&(!recapOnly||name==='msa-recap.test.mjs')&&(!workbookOnly||name==='msa-workbook.test.mjs')&&(!assignmentsOnly||name==='msa-assignments.test.mjs')&&(!programPicOnly||name==='msa-program-pic.test.mjs')&&(!volunteersOnly||name==='msa-volunteers.test.mjs')&&(!invitationsOnly||name==='msa-invitations.test.mjs')&&(!stage9aOnly||name==='msa-stage9a.test.mjs')&&(!stage9b1Only||name==='msa-stage9b1.test.mjs')&&(!stage9b2Only||['msa-stage9b1.test.mjs','msa-stage9b2.test.mjs'].includes(name))).map(name=>'tests/emulator/'+name);
    const browser=(financeUiOnly?['msa-finance-ui.mjs','msa-office-ui.mjs']:inventoryUiOnly?['msa-inventory-ui.mjs']:volunteersOnly?['msa-volunteers-ui.mjs']:invitationsOnly?['msa-invitations-ui.mjs']:workbookOnly?['msa-workbook-ui.mjs']:recapOnly?['msa-recap-ui.mjs']:importsOnly?['msa-import-ui.mjs']:rundownOnly?['msa-rundown-ui.mjs']:storiesOnly?['msa-stories-ui.mjs']:stage9b2Only?['msa-stage9b1-ui.mjs','msa-stage9b2-ui.mjs']:stage9b1Only?['msa-stage9b1-ui.mjs']:stage9aOnly?['msa-stage9a-ui.mjs']:stage8Only?['msa-stage8-ui.mjs']:a24cOnly?['msa-a2-4c-ui.mjs']:a24bOnly?['msa-a2-4b-ui.mjs']:a24Only?['msa-a2-4a-ui.mjs']:a23Only?['msa-a2-3-ui.mjs','msa-session1a-ui.mjs']:a22Only?['msa-a2-2-ui.mjs']:a1Only?['msa-a1-ui.mjs']:a2Only?['msa-a1-ui.mjs']:['msa-a1-ui.mjs','msa-a2-2-ui.mjs','msa-a2-3-ui.mjs','msa-a2-4a-ui.mjs','msa-a2-4b-ui.mjs','msa-a2-4c-ui.mjs','msa-stage8-ui.mjs','msa-stage9a-ui.mjs','msa-stage9b1-ui.mjs','msa-stage9b2-ui.mjs','msa-program-pic-ui.mjs','mentor-attendance-72.mjs','msa-worst-data-ui.mjs']).map(name=>'tests/emulator/'+name);
    if(!fromBrowser&&part!=='ui')await run(financeOnly?'API Fase 4 (nota, kas kecil, absensi kantor)':stockOnly?inventoryLabel:itemsOnly?'API katalog barang':locationsOnly?'API lokasi inventaris':invitationsOnly?'API undangan Fase 2':volunteersOnly?'API direktori relawan Fase 2':programPicOnly?'API PIC program Fase 2':assignmentsOnly?'API penugasan Fase 2':partnersOnly?'API mitra Fase 2':recapOnly?'2H-c rekap riwayat':workbookOnly?'2H-b workbook perencanaan':importsOnly?'2G impor riwayat':rundownOnly?'2F susunan acara':storiesOnly?'2B cerita dan field event':stage9b2Only?'Stage 9B.2':stage9b1Only?'Stage 9B.1':stage9aOnly?'Stage 9A':stage8Only?'Integrasi Stage 8':authzOnly?'Penerimaan izin Fase 1':a24cOnly?'Integrasi AUTH A2.4C':a24bOnly?'Integrasi AUTH A2.4B':a24Only?'Integrasi AUTH A2.4A':a23Only?'Integrasi AUTH A2.3':a22Only?'Integrasi AUTH A2.2':a1Only?'Integrasi AUTH A1':a2Only?'Integrasi AUTH A1/A2.1':'Auth/RBAC, pairing, absensi, konkurensi dan launcher',['--test','--test-concurrency=1',...integration],env);
    // Screenshots go to this run's ignored directory, never historical evidence.
    if(hasBrowser&&part!=='api')await run(financeUiOnly?'Chrome keuangan Fase 4':inventoryUiOnly?'Chrome inventaris Fase 3':invitationsOnly?'Chrome undangan Fase 2':volunteersOnly?'Chrome direktori relawan Fase 2':programPicOnly?'API PIC program Fase 2':assignmentsOnly?'API penugasan Fase 2':partnersOnly?'API mitra Fase 2':recapOnly?'2H-c rekap riwayat':workbookOnly?'2H-b workbook perencanaan':importsOnly?'2G impor riwayat':rundownOnly?'2F susunan acara':storiesOnly?'2B cerita dan field event':stage9b2Only?'Stage 9B.2':stage9b1Only?'Stage 9B.1':stage9aOnly?'Stage 9A':stage8Only?'Chrome Stage 8':a24cOnly?'Chrome AUTH A2.4C':a24bOnly?'Chrome AUTH A2.4B':a24Only?'Chrome AUTH A2.4A':a23Only?'Chrome AUTH A2.3':a22Only?'Chrome AUTH A2.2':a1Only?'Chrome AUTH A1':a2Only?'Chrome AUTH A1/A2.1':'Regresi Chrome Superadmin/PIC/Mentor',['--test','--test-concurrency=1',...browser.map(file=>path.join(ROOT,file))],env,state);
    const full=!financeOnly&&!stockOnly&&!itemsOnly&&!locationsOnly&&!visualOnly&&!a1Only&&!a2Only&&!a22Only&&!a23Only&&!a24Only&&!a24bOnly&&!a24cOnly&&!stage8Only&&!authzOnly&&!partnersOnly&&!storiesOnly&&!rundownOnly&&!importsOnly&&!recapOnly&&!workbookOnly&&!assignmentsOnly&&!programPicOnly&&!volunteersOnly&&!invitationsOnly&&!stage9aOnly&&!stage9b1Only&&!stage9b2Only;
    if((full||a23Only)&&part!=='api'){
      await run('Chrome portal MSA: login, navigasi dan kedaluwarsa sesi',['--test',path.join(ROOT,'tests/msa-portal-focus-browser.mjs')],env,state);
    }
    if(full){
      await run('Cold recovery dan startup/shutdown milik peluncur',['--test','--test-concurrency=1','tests/emulator/local-demo-recovery.mjs','tests/emulator/stage3-startup.mjs'],env);
    }
  }finally{
    await stopManagedEmulator(child);
    await waitFor(async()=>!(await Promise.all(ports.map(portOccupied))).some(Boolean),{timeout:10000});
    console.log('Emulator tes ditutup. Artefak fiktif terisolasi: '+state);
  }
  console.log('\nPASS · '+(financeOnly?'API Fase 4 (nota, kas kecil, absensi kantor)':stockOnly?inventoryLabel:itemsOnly?'API katalog barang':locationsOnly?'API lokasi inventaris':invitationsOnly?'API undangan Fase 2':volunteersOnly?'API direktori relawan Fase 2':programPicOnly?'API PIC program Fase 2':assignmentsOnly?'API penugasan Fase 2':partnersOnly?'API mitra Fase 2':recapOnly?'2H-c rekap riwayat':workbookOnly?'2H-b workbook perencanaan':importsOnly?'2G impor riwayat':rundownOnly?'2F susunan acara':storiesOnly?'2B cerita dan field event':visualOnly?'Visual Studio emulator':stage9b2Only?'Stage 9B.2':stage9b1Only?'Stage 9B.1':stage9aOnly?'Stage 9A':stage8Only?'Stage 8':authzOnly?'Penerimaan izin Fase 1':a24cOnly?'AUTH A2.4C':a24bOnly?'AUTH A2.4B':a24Only?'AUTH A2.4A':a23Only?'AUTH A2.3 dan Chrome portal MSA':a22Only?'AUTH A2.2':a2Only?'AUTH A2.1 + A1':a1Only?'AUTH A1':fromBrowser?'Chrome MSA dan cold lifecycle':'Stage 3–6 + AUTH A1/A2.1/A2.2/A2.3/A2.4A/A2.4B/A2.4C + Stage 8/9A/9B.1/9B.2')+(part==='api'?' · HANYA bagian API (tanpa cek sintaks, unit dan Chrome)':part==='ui'?' · HANYA bagian Chrome (tanpa cek sintaks, unit dan API)':'')+'. Data operasional dan snapshot launcher tidak dipakai sebagai fixture.');
}
main().catch(error=>{console.error('\nFAIL · '+(error.demoSafe?error.message:error.message?.startsWith('Pengujian gagal:')?error.message:'Prasyarat, layanan atau penghentian tes belum terkonfirmasi. Periksa keluaran di atas dan README.'));process.exitCode=1;});

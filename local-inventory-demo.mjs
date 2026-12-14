// Manual inventory + custodian demo (K49 trial): an isolated emulator with fictional data. Start MSA.cmd and its data are not touched.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {checkPrerequisites} from './local-prerequisites.mjs';
import {spawnManagedEmulator,stopManagedEmulator} from './local-emulator.mjs';
import {demoEnvironment,listen,waitFor,verifyHub,portOccupied} from './local-demo.mjs';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const base=demoEnvironment();await checkPrerequisites();
const parent=path.join(ROOT,'.emulator-data/inventory-demo');await mkdir(parent,{recursive:true});
const state=await mkdtemp(path.join(parent,'run-')),temp=path.join(state,'temp');await mkdir(temp);
const reservations=await Promise.all(Array.from({length:5},()=>listen(createServer(),0)));
const ports=reservations.map(server=>server.address().port);await Promise.all(reservations.map(server=>new Promise(resolve=>server.close(resolve))));
const [firestore,auth,hub,logging,websocket]=ports,config=path.join(state,'firebase.json');
await writeFile(config,JSON.stringify({firestore:{rules:path.join(ROOT,'firestore.rules'),indexes:path.join(ROOT,'firestore.indexes.json')},emulators:{firestore:{host:'127.0.0.1',port:firestore,websocketPort:websocket},auth:{host:'127.0.0.1',port:auth},hub:{host:'127.0.0.1',port:hub},logging:{host:'127.0.0.1',port:logging},ui:{enabled:false},singleProjectMode:true}}));
// Same isolation contract as tests/stage3.mjs: fresh ports, data under .emulator-data, never an operational snapshot.
const env={...base,CI:'true',ABC_FIRESTORE_NAMESPACE:'stage3-isolated',FIRESTORE_EMULATOR_HOST:'127.0.0.1:'+firestore,FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:'+auth,ABC_STAGE3_TEST_PORTS:JSON.stringify(ports),TEMP:temp,TMP:temp,JAVA_TOOL_OPTIONS:(base.JAVA_TOOL_OPTIONS??'')+' -Djdk.net.unixdomain.tmpdir="'+path.join(state,'no-unix-sockets')+'"'};
if(env.JAVA_HOME){const key=Object.keys(env).find(key=>key.toLowerCase()==='path')??'PATH';env[key]=path.join(env.JAVA_HOME,'bin')+path.delimiter+(env[key]??'');}
console.log('Menyalakan emulator demo terisolasi…');
const child=spawnManagedEmulator([path.join(ROOT,'node_modules/firebase-tools/lib/bin/firebase.js'),'emulators:start','--only','firestore,auth','--project','demo-abc-attendance','--config',config,'--non-interactive'],{cwd:state,env,logFile:path.join(state,'emulator.log')});
let code=1,seed=null,interrupted=false;
const onSignal=()=>{if(interrupted)return;interrupted=true;console.log('\nMenutup demo inventaris…');if(seed&&seed.exitCode===null&&seed.signalCode===null){try{seed.kill('SIGTERM');}catch{}}};
process.on('SIGINT',onSignal);process.on('SIGTERM',onSignal);
try{
  await waitFor(()=>verifyHub({ports,locatorDirectory:temp}),{alive:()=>!interrupted&&child.exitCode===null&&child.signalCode===null});
  if(interrupted){code=0;}
  else{
    seed=spawn(process.execPath,[path.join(ROOT,'tests/emulator/msa-inventory-demo.mjs')],{cwd:ROOT,env,stdio:'inherit'});
    code=await new Promise(resolve=>seed.on('exit',(c,sig)=>resolve(interrupted||sig==='SIGINT'||sig==='SIGTERM'?0:(c??1))));
  }
}finally{
  process.removeListener('SIGINT',onSignal);process.removeListener('SIGTERM',onSignal);
  await stopManagedEmulator(child);
  await waitFor(async()=>!(await Promise.all(ports.map(portOccupied))).some(Boolean),{timeout:10000}).catch(()=>{});
  console.log('Demo ditutup. Log emulator demo: '+state);
}
process.exitCode=code;

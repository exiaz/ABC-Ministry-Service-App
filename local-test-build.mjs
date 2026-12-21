// Isolated local Test Build launcher (Superadmin, Supervisor, Staff, Mentor) with optional ADB reverse for Android testing.
// Separate from Start MSA.cmd and production code; uses ephemeral emulator ports and fictional data under .emulator-data/test-build.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {spawn,execFile} from 'node:child_process';
import {createServer} from 'node:net';
import {promisify} from 'node:util';
import {checkPrerequisites} from './local-prerequisites.mjs';
import {spawnManagedEmulator,stopManagedEmulator} from './local-emulator.mjs';
import {demoEnvironment,listen,waitFor,verifyHub,portOccupied} from './local-demo.mjs';

const execFileAsync=promisify(execFile);
const ROOT=path.dirname(fileURLToPath(import.meta.url));
export const TEST_BUILD_PORTS=Object.freeze({helper:4370,api:4375,mentor:4376,portal:4377});

async function setupAdbReverse(ports){
  try{
    const {stdout}=await execFileAsync('adb',['devices'],{timeout:4000});
    const devices=stdout.split(/\r?\n/).slice(1).map(l=>l.trim()).filter(l=>/\sdevice$/.test(l));
    if(!devices.length)return [];
    const mapped=[];
    for(const port of Object.values(ports)){
      await execFileAsync('adb',['reverse','tcp:'+port,'tcp:'+port],{timeout:4000});
      mapped.push(port);
    }
    return mapped;
  }catch{return [];}
}
async function cleanupAdbReverse(mapped){
  for(const port of mapped){
    try{await execFileAsync('adb',['reverse','--remove','tcp:'+port],{timeout:3000});}catch{}
  }
}

const base=demoEnvironment();await checkPrerequisites();
const busy=[];
for(const [name,port] of Object.entries(TEST_BUILD_PORTS))if(await portOccupied(port))busy.push(`${name}:${port}`);
if(busy.length){console.error('Mode Uji dibatalkan: port sedang dipakai ('+busy.join(', ')+'). Tutup layanan yang memakai port tersebut.');process.exitCode=1;process.exit(1);}

const parent=path.join(ROOT,'.emulator-data/test-build');await mkdir(parent,{recursive:true});
const state=await mkdtemp(path.join(parent,'run-')),temp=path.join(state,'temp');await mkdir(temp);
const reservations=await Promise.all(Array.from({length:5},()=>listen(createServer(),0)));
const ports=reservations.map(server=>server.address().port);await Promise.all(reservations.map(server=>new Promise(resolve=>server.close(resolve))));
const [firestore,auth,hub,logging,websocket]=ports,config=path.join(state,'firebase.json');
await writeFile(config,JSON.stringify({firestore:{rules:path.join(ROOT,'firestore.rules'),indexes:path.join(ROOT,'firestore.indexes.json')},emulators:{firestore:{host:'127.0.0.1',port:firestore,websocketPort:websocket},auth:{host:'127.0.0.1',port:auth},hub:{host:'127.0.0.1',port:hub},logging:{host:'127.0.0.1',port:logging},ui:{enabled:false},singleProjectMode:true}}));

const env={
  ...base,
  CI:'true',
  FIRESTORE_EMULATOR_HOST:'127.0.0.1:'+firestore,
  FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:'+auth,
  ABC_TEST_BUILD_PORTS:JSON.stringify(TEST_BUILD_PORTS),
  TEMP:temp,TMP:temp,
  JAVA_TOOL_OPTIONS:(base.JAVA_TOOL_OPTIONS??'')+' -Djdk.net.unixdomain.tmpdir="'+path.join(state,'no-unix-sockets')+'"'
};
if(env.JAVA_HOME){const key=Object.keys(env).find(k=>k.toLowerCase()==='path')??'PATH';env[key]=path.join(env.JAVA_HOME,'bin')+path.delimiter+(env[key]??'');}

console.log('1/3 · Menyalakan emulator lokal terisolasi untuk Mode Uji…');
const child=spawnManagedEmulator([path.join(ROOT,'node_modules/firebase-tools/lib/bin/firebase.js'),'emulators:start','--only','firestore,auth','--project','demo-abc-attendance','--config',config,'--non-interactive'],{cwd:state,env,logFile:path.join(state,'emulator.log')});
let code=1,seed=null,interrupted=false,adbMapped=[];
const onSignal=()=>{if(interrupted)return;interrupted=true;console.log('\nMenutup Mode Uji MSA…');if(seed&&seed.exitCode===null&&seed.signalCode===null){try{seed.kill('SIGTERM');}catch{}}};
process.on('SIGINT',onSignal);process.on('SIGTERM',onSignal);
try{
  await waitFor(()=>verifyHub({ports,locatorDirectory:temp}),{alive:()=>!interrupted&&child.exitCode===null&&child.signalCode===null});
  if(interrupted){code=0;}
  else{
    adbMapped=await setupAdbReverse(TEST_BUILD_PORTS);
    if(adbMapped.length)console.log('2/3 · ADB terdeteksi! Reverse port aktif: '+adbMapped.join(', ')+' → buka http://127.0.0.1:'+TEST_BUILD_PORTS.helper+'/ di Chrome HP.');
    else console.log('2/3 · ADB tidak terdeteksi (mode browser komputer lokal saja).');
    seed=spawn(process.execPath,[path.join(ROOT,'tests/emulator/msa-test-build.mjs')],{cwd:ROOT,env:{...env,ABC_TEST_BUILD_ADB:adbMapped.length?'1':'0'},stdio:'inherit'});
    code=await new Promise(resolve=>seed.on('exit',(c,sig)=>resolve(interrupted||sig==='SIGINT'||sig==='SIGTERM'?0:(c??1))));
  }
}finally{
  process.removeListener('SIGINT',onSignal);process.removeListener('SIGTERM',onSignal);
  await cleanupAdbReverse(adbMapped);
  await stopManagedEmulator(child);
  await waitFor(async()=>!(await Promise.all(ports.map(portOccupied))).some(Boolean),{timeout:10000}).catch(()=>{});
  console.log('Mode Uji ditutup. Data fiktif tidak disimpan. Log: '+state);
}
process.exitCode=code;

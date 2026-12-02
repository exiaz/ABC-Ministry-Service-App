import test from 'node:test';
import assert from 'node:assert/strict';
import {createPrototypeServer} from '../server.mjs';

// D2 (2 Dec 2026): the attendance preview is archived in archive/ui-prototypes/ and must not be served.
test('Default prototype server no longer serves the archived attendance preview and keeps agent or backend files closed',async t=>{
  const server=createPrototypeServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const icon=await fetch(base+'/icon.svg');assert.equal(icon.status,200,'icon.svg');await icon.arrayBuffer();
  for(const file of ['ui-absen.html','ui/absen.js','ui/absen-charts.js','ui/absen-data.js','ui/absen.css','ui/absen-kit.css','assets/fonts/geist-variable.ttf','assets/fonts/geist-mono-variable.ttf','assets/fonts/OFL-Geist.txt','archive/ui-prototypes/ui-absen.html'])assert.equal((await fetch(base+'/'+file)).status,404,file);
  for(const file of ['.agents/skills/no-ai-slop/SKILL.md','.codex/config.toml','backend/msa-xlsx.mjs','.taste/brief.json'])assert.equal((await fetch(base+'/'+file)).status,404,file);
});

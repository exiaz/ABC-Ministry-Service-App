import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('sw.js lama menghapus hanya cache abc-school-*, melepas registrasi dan memuat ulang klien',async()=>{
  const deleted=[],listeners={},navigated=[];let unregistered=false;
  const caches={keys:async()=>['abc-school-v15','abc-school-v3','other-app-v1'],delete:async key=>{deleted.push(key);return true;}};
  const self={addEventListener:(type,fn)=>{listeners[type]=fn;},skipWaiting:()=>{listeners.skipped=true;},
    registration:{unregister:async()=>{unregistered=true;}},
    clients:{matchAll:async()=>[{url:'http://x/',navigate:async url=>{navigated.push(url);}},{url:'http://x/b',navigate:async()=>{throw Error('x');}}]}};
  vm.runInNewContext(readFileSync('sw.js','utf8'),{self,caches});
  listeners.install();assert.equal(listeners.skipped,true);
  let done;listeners.activate({waitUntil:p=>{done=p;}});await done;
  assert.deepEqual(deleted,['abc-school-v15','abc-school-v3']);assert.equal(unregistered,true);assert.deepEqual(navigated,['http://x/']);
  assert.equal(listeners.fetch,undefined);
});

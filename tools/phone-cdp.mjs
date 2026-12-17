// Drive the MSA tab of an Android phone over Chrome DevTools (local pilot only, fictional data).
// Setup: adb reverse tcp:4277 tcp:4277 ; adb forward tcp:9222 localabstract:chrome_devtools_remote
// Usage: node tools/phone-cdp.mjs <step>... ; step = nav:/path | eval:expr | shot:file.png | wait:ms | click:selector
const tabs=await (await fetch('http://127.0.0.1:9222/json')).json();
const tab=tabs.find(t=>t.type==='page'&&t.url.startsWith('http://127.0.0.1:4277'));
if(!tab){console.log('no MSA tab');process.exit(1);}
const ws=new WebSocket(tab.webSocketDebuggerUrl);let n=0;const pending=new Map(),logs=[];
const call=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;logs.push('EXC '+(d.exception?.description??d.text).split('\n')[0]+' @'+(d.url??'')+':'+d.lineNumber);}
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')logs.push('ERR '+m.params.args.map(a=>a.value??a.description).join(' '));
  if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')logs.push('LOG '+m.params.entry.text+' '+(m.params.entry.url??''));};
await new Promise(r=>ws.onopen=r);
await call('Runtime.enable');await call('Log.enable');await call('Page.enable');
const {writeFile}=await import('node:fs/promises');
for(const step of process.argv.slice(2)){
  const i=step.indexOf(':'),kind=step.slice(0,i),arg=step.slice(i+1);
  if(kind==='nav'){await call('Page.navigate',{url:'http://127.0.0.1:4277'+arg});await new Promise(r=>setTimeout(r,3500));}
  else if(kind==='wait')await new Promise(r=>setTimeout(r,Number(arg)));
  else if(kind==='eval'){const m=await call('Runtime.evaluate',{expression:arg,returnByValue:true,awaitPromise:true});console.log('EVAL',JSON.stringify(m.result?.result?.value??m.result?.exceptionDetails?.exception?.description));}
  else if(kind==='click'){await call('Runtime.evaluate',{expression:`document.querySelector(${JSON.stringify(arg)})?.click()`});await new Promise(r=>setTimeout(r,1500));}
  else if(kind==='shot'){const m=await call('Page.captureScreenshot',{format:'png'});await writeFile(arg,Buffer.from(m.result.data,'base64'));console.log('SHOT',arg);}
}
console.log(logs.join('\n')||'no errors');ws.close();process.exit(0);

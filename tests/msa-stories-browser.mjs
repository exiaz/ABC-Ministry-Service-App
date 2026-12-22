import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// Manual smoke for UI 2B (event form extension + stories catalogue). Static server on an isolated port and a stubbed API with fictional data only:
// it checks rendering, the exact save payloads and 360 px layout, not server behaviour. Run: node tests/msa-stories-browser.mjs
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x'),file=path.join(root,url.pathname==='/'?'index.html':url.pathname);
  if(!file.startsWith(root)){res.writeHead(403).end();return;}
  try{let body=await readFile(file);if(file.endsWith('.html'))body=Buffer.from(String(body).replace('<body ','<body data-msa-portal="true" ').replace('</head>','<style>#msa-navigation{display:none!important}</style></head>'));res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream'}).end(body);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const ORG='test-org',json=(route,status,value)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
const event={id:'event-1',organizationId:ORG,name:'Pelayanan Uji',startDate:'2026-12-01',startTime:'09:00',timezone:'Asia/Jakarta',venue:'Aula Uji',picMembershipId:'pic-1',programId:null,status:'draft',revision:3,startAt:Date.parse('2026-12-01T02:00:00Z'),
  partnerId:'p-old',partnerContactId:null,partnerSnapshot:{name:'Mitra Lama'},theme:null,storyIds:['s-old'],activityType:null,targetChildren:null,targetAdults:null,childrenServed:null,adultsServed:null,notes:null,evaluation:null,followUp:null,documentationUrl:null,timeNotes:null,teamSize:null};
const stories=[{id:'s-old',title:'Kancil Lama',audience:'children',status:'archived',revision:2},{id:'s1',title:'Domba Hilang',audience:'children',theme:'Kasih',durationMinutes:20,format:'Boneka tangan',language:'id',status:'active',revision:1},{id:'s2',title:'Orang Samaria',audience:'family',status:'active',revision:1}];
const posts=[];
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await (await browser.newContext({locale:'id-ID',viewport:{width:360,height:800}})).newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{
    const url=new URL(route.request().url()),p=url.pathname.replace('/api/portal/dispatch',''),post=route.request().method()==='POST';
    if(p==='/api/portal/session')return json(route,200,{uid:'u1',role:'admin',expiresAt:Date.now()+3.6e6,modules:[],organizations:[{id:ORG,name:'Organisasi Uji',status:'active',modules:[{href:'/msa-events.html',label:'Pelayanan'},{href:'/msa-stories.html',label:'Cerita'}]}]});
    if(p==='/api/stage9a/organizations')return json(route,200,{organizations:[{id:ORG,name:'Organisasi Uji',permissions:['events:read','events:edit','events:create']}]});
    if(p.endsWith('/options'))return json(route,200,{programs:[],pics:[{id:'pic-1',label:'PIC Uji'}]});
    if(p.endsWith('/events'))return json(route,200,{events:[event]});
    if(p.endsWith('/events/event-1')){if(post){posts.push(JSON.parse(route.request().postData()));return json(route,200,{updated:true});}return json(route,200,{event,history:[]});}
    if(p.endsWith('/partners'))return json(route,200,{partners:[{id:'p1',name:'Mitra Aktif',status:'active'}]});
    if(p.endsWith('/partners/p1/contacts'))return json(route,200,{contacts:[{id:'c1',name:'Kontak Uji',role:'Ketua',status:'active'}]});
    if(p.endsWith('/stories')){if(post){posts.push(JSON.parse(route.request().postData()));return json(route,200,{updated:true,id:'s-new',revision:1,status:'active'});}return json(route,200,{stories});}
    if(/\/stories\/s\d$/.test(p)&&post){posts.push(JSON.parse(route.request().postData()));return json(route,200,{updated:true,id:p.split('/').pop(),revision:2,status:'archived'});}
    return json(route,404,{error:'Tidak ada.'});
  });
  const noOverflow=async name=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': overflow horizontal pada 360 px');

  // Event: detail read-only, lalu form.
  await page.goto(origin+'/msa-events.html');await page.waitForSelector('#event-list [data-event]');await page.locator('#event-list [data-event]').click();await page.waitForSelector('#event-detail:not([hidden]) .ext-dl');
  const detail=await page.locator('#event-detail').innerText();
  assert.match(detail,/Belum ada tim ditugaskan/);assert.match(detail,/Kancil Lama \(diarsipkan\)/);assert.match(detail,/Mitra Lama/);
  const emptyFields=page.locator('#event-detail details').filter({hasText:'kolom belum diisi'});
  assert.equal(await emptyFields.locator('dl').isVisible(),false);
  await emptyFields.locator('summary').click();
  assert.match(await page.locator('#event-detail dt:text("Peserta anak (aktual)") + dd').innerText(),/—/,'peserta kosong tampil kosong, bukan 0');
  await noOverflow('detail');
  await page.locator('#event-edit').click();await page.waitForSelector('#draft-ext:not([hidden])');await page.waitForFunction(()=>document.querySelectorAll('#draft-story-add option').length>1);
  assert.match(await page.locator('#draft-stories').innerText(),/Kancil Lama \(diarsipkan\)/);
  assert.equal(await page.locator('#draft-story-add option:text("Kancil Lama")').count(),0,'cerita arsip tidak ditawarkan untuk pilihan baru');
  assert.match(await page.locator('#draft-partner').innerText(),/Mitra Lama \(diarsipkan\)/);
  assert.match(await page.locator('#draft-team').innerText(),/Belum ada tim ditugaskan/);
  // Ubah: hapus cerita arsip, tambah s1, ganti mitra + kontak, isi target dan evaluasi.
  await page.locator('[data-story-remove="s-old"]').click();await page.locator('#draft-story-add').selectOption('s1');
  assert.match(await page.locator('#draft-stories').innerText(),/Domba Hilang/);
  await page.locator('#draft-partner').selectOption('p1');await page.waitForSelector('#draft-contact-wrap:not([hidden])');await page.locator('#draft-contact').selectOption('c1');
  await page.locator('#draft-target-children').fill('12');await page.locator('#draft-after summary').click();await page.locator('#draft-evaluation').fill('Berjalan baik');
  await noOverflow('form');
  assert.deepEqual(await page.locator('#draft-ext :is(button,select,input,textarea,summary):visible').evaluateAll(n=>n.filter(x=>x.getBoundingClientRect().height<47.5).map(x=>x.id||x.textContent)),[],'target ketuk <48 px');
  await page.screenshot({path:path.join(root,'.emulator-data/msa-2b-event-form-360.png'),fullPage:true}).catch(()=>{});
  await page.locator('#event-save').click();await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('tersimpan'));
  const saved=posts.find(b=>b.name==='Pelayanan Uji');assert.ok(saved,'payload simpan terkirim');
  assert.equal(saved.partnerId,'p1');assert.equal(saved.partnerContactId,'c1');assert.deepEqual(saved.storyIds,['s1']);assert.equal(saved.targetChildren,12);assert.equal(saved.evaluation,'Berjalan baik');
  for(const key of ['childrenServed','adultsServed','targetAdults','theme','teamSize','partnerSnapshot','documentationUrl'])assert.equal(key in saved,false,key+' tidak berubah, tidak boleh terkirim');

  // Katalog cerita.
  await page.goto(origin+'/msa-stories.html');await page.waitForSelector('.ptn-card');
  const list=await page.locator('#partners-root').innerText();assert.match(list,/Diarsipkan/);assert.match(list,/Aktif/);assert.match(list,/Domba Hilang/);await noOverflow('katalog');
  // Form sheets: Indonesian validation text, and unsaved input is never dropped without asking.
  await page.locator('[data-act=add]').click();await page.locator('dialog [type=submit]').click();
  assert.equal(await page.locator('dialog #st-title').evaluate(n=>n.validationMessage),'Wajib diisi.');
  await page.locator('dialog [data-close]').click();await page.locator('dialog').waitFor({state:'detached'});
  await page.locator('[data-act=add]').click();await page.locator('dialog #st-title').fill('Belum disimpan');assert.equal(await page.locator('dialog #st-title').evaluate(n=>n.validationMessage),'');
  await page.keyboard.press('Escape');await page.locator('.msa-confirm [value="0"]').click();assert.equal(await page.locator('dialog #st-title').inputValue(),'Belum disimpan');
  await page.locator('dialog [data-close]').click();await page.locator('.msa-confirm [value="1"]').click();await page.locator('dialog').first().waitFor({state:'detached'});
  await page.locator('[data-act=add]').click();await page.locator('dialog #st-title').fill('Cerita Baru Uji');await page.locator('dialog #st-aud').selectOption('adult');await page.locator('dialog #ptn-reason').fill('Menambah katalog uji');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached'});
  const created=posts.find(b=>b.title==='Cerita Baru Uji');assert.deepEqual([created.expectedRevision,created.audience,created.language,created.durationMinutes,created.status,created.confirmed],[0,'adult','id',null,'active',true]);
  await page.locator('[data-act=archive][data-id=s1]').click();await page.locator('dialog #ptn-reason').fill('Tidak dipakai lagi');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached'});
  const archived=posts.find(b=>b.status==='archived');assert.deepEqual([archived.title,archived.audience,archived.theme,archived.durationMinutes,archived.format,archived.expectedRevision],['Domba Hilang','children','Kasih',20,'Boneka tangan',1],'arsip mengirim semua field (full replace)');
  // Direct creation must not wait for reports or the event list.
  const calls=[];
  const entry={...event,organizationName:'Organisasi Uji',status:'published'};
  let release,releaseCatalog;
  const catalogHeld=new Promise(resolve=>{releaseCatalog=resolve;});
  const held=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/portal/dispatch/api/**',async route=>{
    const p=new URL(route.request().url()).pathname;
    calls.push(p.split('/').at(-1));
    if(p.endsWith('/organizations'))return json(route,200,{publishAvailable:true,schedulingAvailable:true,organizations:[{id:ORG,name:'Organisasi Uji',permissions:['events:read','events:create']}]});
    if(p.endsWith('/events'))await held;
    if(p.endsWith('/catalog')){
      await catalogHeld;
      return json(route,200,{organizations:[{id:ORG,name:'Organisasi Uji',permissions:['events:read'],programs:[]}]});
    }
    if(p.endsWith('/calendar'))return json(route,200,{events:[entry]});
    if(p.endsWith('/events/event-1'))return json(route,200,{event:entry,capabilities:{}});
    return route.fallback();
  });
  await page.goto(origin+'/msa-events.html#baru');
  await page.waitForSelector('#event-form:not([hidden])');
  assert.ok(!calls.some(key=>['dashboard','catalog','events'].includes(key)));
  // Unsaved input: leaving the page warns, Batal asks, and a clean form closes at once.
  await page.locator('#draft-name').fill('Belum disimpan');
  const warned=page.waitForEvent('dialog');const leaving=page.goto(origin+'/').catch(()=>{});const warning=await warned;assert.equal(warning.type(),'beforeunload');await warning.dismiss();await leaving;
  assert.equal(await page.locator('#draft-name').inputValue(),'Belum disimpan');
  await page.click('#event-cancel');await page.locator('.msa-confirm [value="0"]').click();assert.equal(await page.locator('#draft-name').inputValue(),'Belum disimpan');
  await page.click('#event-cancel');await page.locator('.msa-confirm [value="1"]').click();
  await page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='true');
  await page.evaluate(()=>new Promise(resolve=>{window.addEventListener('hashchange',()=>resolve(),{once:true});location.hash='#kalender';}));
  const agenda=page.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/calendar'),{timeout:5000});
  release();
  try{await agenda;}finally{releaseCatalog();}
  const card=page.locator('[data-calendar-event="event-1"]');
  await card.click();
  await page.click('#calendar-back');
  assert.equal(await card.evaluate(el=>el===document.activeElement),true);
  assert.equal(calls.filter(key=>key==='calendar').length,1);
  assert.equal(calls.filter(key=>key==='catalog').length,1);
  // A newer detail revision invalidates the rendered agenda.
  entry.revision++;
  await card.click();
  await page.click('#calendar-back');
  await page.waitForSelector('#calendar-workspace [data-calendar-event]');
  assert.equal(calls.filter(key=>key==='calendar').length,2);
  assert.equal(calls.filter(key=>key==='catalog').length,1);
  // Keluar (the fixture hides the navigation, so it is clicked by script): a failed logout keeps the page and the input; a successful one returns to Beranda without the leave warning.
  let logoutStatus=500;await page.route('**/api/portal/logout',route=>json(route,logoutStatus,logoutStatus===200?{signedOut:true}:{error:'Gangguan uji.'}));
  await page.goto('about:blank');await page.goto(origin+'/msa-events.html#baru');await page.waitForSelector('#event-form:not([hidden])');await page.locator('#draft-name').fill('Belum disimpan');
  const signOut=async()=>{await page.locator('#event-logout').evaluate(n=>n.click());await page.locator('.msa-confirm [value="1"]').click();};
  await signOut();await page.waitForFunction(()=>document.querySelector('#feedback').textContent==='Keluar belum berhasil. Coba lagi.');
  assert.equal(await page.locator('#draft-name').inputValue(),'Belum disimpan');
  const prompts=[];page.on('dialog',d=>{prompts.push(d.type());void d.accept();});
  logoutStatus=200;await signOut();await page.waitForURL(origin+'/');assert.deepEqual(prompts,[]);
  assert.deepEqual(errors,[]);
  console.log('UI 2B smoke: OK');
}finally{await browser?.close();server.close();}

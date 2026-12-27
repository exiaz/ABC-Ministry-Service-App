import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 2B Chrome evidence against the real portal admin server (portal cookie session), 360 px, fictional data only.
const body=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Data fiktif untuk uji UI 2B',confirmed:true,...patch});
test('2B Chrome 360 px: stories catalogue nav/add/archive, event form partner+story chips, detail, denied states and 403 resilience',{timeout:240000},async t=>{
  const f=await authzFixture(t),manager=await f.account(),viewer=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('ui-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));const editorRole=await f.role('penyunting-ui','Penyunting UI',['organization:read','events:read','events:edit']);await f.putGrant('ui-editor',manager.uid,editorRole,f.orgScope(coreOrgA));
  await f.putGrant('ui-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  assert.equal((await f.grant(manager,coreOrgA,'manager')).status,200);assert.equal((await f.grant(viewer,coreOrgA,'viewer')).status,200);
  const mt=(await f.signIn(manager)).token;
  const post=async(path,value,token=mt)=>{const r=await f.request(path,value,token);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const org='/api/stage9a/organizations/'+coreOrgA;
  await post(org+'/partners/mitra-ui',body({name:'Gereja Fiktif UI',kind:'church',area:'Kota Fiktif',status:'active'}));
  await post(org+'/partners/mitra-ui/contacts/kontak-ui',body({name:'Penghubung UI',role:'Ketua',whatsapp:'+628123450001',email:'ui@example.test',primary:true,status:'active'}));
  const seeded=await post(org+'/stories',body({title:'Domba Hilang UI',audience:'children',status:'active',theme:'Kasih',durationMinutes:20,format:'Boneka tangan'}));
  assert.equal((await f.request(f.eventBase(coreOrgA)+'/ev-ui',f.draft({name:'Pelayanan UI Fiktif'}))).status,200); // owner token: draft PIC is the owner
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=400)console.log('HTTP',r.status(),r.url());});return {context,page,errors};};
    const noOverflow=async(page,name)=>{
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': horizontal overflow at 360 px');
      await page.setViewportSize({width:768,height:1024});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': horizontal overflow at 768 px');
      await page.setViewportSize({width:360,height:800});
    };
    // --- manager ---
    const m=await open(await login(manager)),page=m.page;
    await page.goto(f.portalBase+'/msa-events.html');await page.waitForSelector('#event-list [data-event]',{timeout:15000}).catch(async e=>{console.log('DEBUG body:',(await page.locator('body').innerText()).slice(0,800));throw e;});
    // open the stories catalogue from the navigation: the 'Kelola' menu (#modul) is a collapsed sheet at 360 px
    const link=page.locator('#msa-navigation a[href="/msa-stories.html"]');
    await page.locator('#modul > summary').click();await link.first().waitFor({state:'visible'});
    assert.ok(await link.count()>0,'stories link present in navigation for stories:read');
    await Promise.all([page.waitForURL('**/msa-stories.html'),link.first().click()]);
    await page.waitForSelector('.ptn-card',{timeout:30000});assert.match(await page.locator('#partners-root').innerText(),/Domba Hilang UI/);await noOverflow(page,'catalogue');
    await page.locator('[data-act=add]').click();await page.locator('dialog #st-title').fill('Anak Hilang UI');await page.locator('dialog #st-aud').selectOption('family');await page.locator('dialog #ptn-reason').fill('Menambah katalog uji UI');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached'});
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('Anak Hilang UI'));await page.waitForFunction(()=>document.activeElement.id==='ptn-h1');
    const stored=(await f.root.collection('msaStories').get()).docs.map(d=>d.data());assert.ok(stored.some(s=>s.title==='Anak Hilang UI'&&s.audience==='family'&&s.status==='active'));
    // archive the new story
    const created=stored.find(s=>s.title==='Anak Hilang UI');
    await page.locator('[data-act=archive][data-id="'+created.id+'"]').click();await page.locator('dialog #ptn-reason').fill('Tidak dipakai lagi UI');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached'});
    assert.equal((await f.root.collection('msaStories').doc(created.id).get()).data().status,'archived');await noOverflow(page,'catalogue archived');
    // event form: pick partner + contact + story chip, save, see "Informasi tambahan" detail
    await page.goto(f.portalBase+'/msa-events.html');await page.waitForSelector('#event-list [data-event]');await page.locator('#event-list [data-event]').first().click();await page.waitForSelector('#event-detail:not([hidden])');
    await page.locator('#event-edit').click();await page.waitForSelector('#draft-ext:not([hidden])');await page.waitForFunction(()=>document.querySelectorAll('#draft-story-add option').length>1&&document.querySelectorAll('#draft-partner option').length>1);
    assert.equal(await page.locator('#draft-story-add option:text("Anak Hilang UI")').count(),0,'archived story is not offered');
    await page.locator('#draft-partner').selectOption('mitra-ui');await page.waitForSelector('#draft-contact-wrap:not([hidden])');await page.waitForFunction(()=>document.querySelectorAll('#draft-contact option').length>1);await page.locator('#draft-contact').selectOption('kontak-ui');
    await page.locator('#draft-story-add').selectOption(seeded.id);assert.match(await page.locator('#draft-stories').innerText(),/Domba Hilang UI/);
    await page.locator('#draft-target-children').fill('15');await noOverflow(page,'event form');
    await page.locator('#event-save').click();await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('tersimpan'),null,{timeout:30000});
    const row=(await f.root.collection('msaServiceEvents').doc('ev-ui').get()).data();assert.equal(row.partnerId,'mitra-ui');assert.equal(row.partnerContactId,'kontak-ui');assert.deepEqual(row.storyIds,[seeded.id]);assert.equal(row.targetChildren,15);assert.deepEqual(row.partnerSnapshot,{name:'Gereja Fiktif UI'});
    await page.locator('#event-list [data-event]').first().click().catch(()=>{});await page.waitForSelector('#event-detail:not([hidden]) .ext-dl',{timeout:30000});
    const detail=await page.locator('#event-detail').innerText();assert.match(detail,/Informasi tambahan/);assert.match(detail,/Gereja Fiktif UI/);assert.match(detail,/Domba Hilang UI/);assert.match(detail,/Belum ada tim ditugaskan/);assert.ok(!/628123450001|ui@example\.test/.test(await page.content()),'contact secrets not rendered in event page');
    await noOverflow(page,'event detail');
    // 403 resilience: partners / contacts / stories return 403 -> the form still opens and saves without those pickers
    const blocked=await open(await login(manager)),bp=blocked.page;
    await bp.route(/\/stage9a\/organizations\/[^/]+\/(partners|stories)(\/|\?|$)/,route=>route.request().method()==='GET'?route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Akses ditolak.'})}):route.continue());
    await bp.goto(f.portalBase+'/msa-events.html');await bp.waitForSelector('#event-list [data-event]');await bp.locator('#event-list [data-event]').first().click();await bp.waitForSelector('#event-detail:not([hidden])');
    await bp.locator('#event-edit').click();await bp.waitForSelector('#draft-name');await bp.waitForTimeout(800);await noOverflow(bp,'event form 403');
    assert.equal(await bp.locator('#draft-name').isVisible(),true,'form usable when catalogues are 403');
    await bp.locator('#draft-venue').fill('Aula Fiktif 403');await bp.locator('#event-save').click();await bp.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('tersimpan'),null,{timeout:30000});
    const kept=(await f.root.collection('msaServiceEvents').doc('ev-ui').get()).data();assert.equal(kept.venue,'Aula Fiktif 403');
    // A save made while the catalogues are 403 must not clear stored 2B values.
    assert.equal(kept.partnerId,'mitra-ui');assert.equal(kept.partnerContactId,'kontak-ui');assert.deepEqual(kept.partnerSnapshot,{name:'Gereja Fiktif UI'});assert.deepEqual(kept.storyIds,[seeded.id]);assert.equal(kept.targetChildren,15);
    assert.deepEqual(blocked.errors,[]);
    // --- viewer without stories:read ---
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-stories.html');await v.page.waitForSelector('.ptn-denied',{timeout:30000});assert.match(await v.page.locator('.ptn-denied').innerText(),/tidak dapat Anda buka/);await noOverflow(v.page,'stories denied');
    assert.equal(await v.page.locator('#msa-navigation a[href="/msa-stories.html"]').count(),0,'viewer has no stories link');
    assert.deepEqual(v.errors,[]);assert.deepEqual(m.errors,[]);
  }finally{await browser.close();}
});

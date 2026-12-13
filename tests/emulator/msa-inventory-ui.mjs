import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 3I-a Chrome evidence against the real portal admin server, 360 px and 768 px, fictional data only.
const body=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Data fiktif untuk uji UI 3I',confirmed:true,...patch});
const day=offset=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()+offset*86400000);

test('3I-a Chrome: inventory nav, locations, items, stock with FEFO exception, denied state',{timeout:240000},async t=>{
  for(const key of ['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),manager=await f.account(),viewer=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('inv-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('inv-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  const mt=(await f.signIn(manager)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,mt);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const castle=await post(base('locations'),body({name:'Kastil Fiktif',type:'building',parentId:null,status:'active'}));
  const milk=await post(base('items'),body({name:'Susu UHT Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',tracking:'quantity',acquisitionSource:'donated',status:'active',expiryTracked:true}));
  await post(base('stock'),body({itemId:milk.id,locationId:castle.id,direction:'in',quantity:10,acquisitionSource:'donated',batch:{code:'LOT-AWAL',expiresOn:day(12)}}));
  await post(base('stock'),body({expectedRevision:1,itemId:milk.id,locationId:castle.id,direction:'in',quantity:25,acquisitionSource:'donated',batch:{code:'LOT-AKHIR',expiresOn:day(80)}}));
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};};
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': horizontal overflow at '+width+' px');
      }
      await page.setViewportSize({width:360,height:800});
    };
    const submit=async(page,reason)=>{await page.locator('dialog #inv-reason').fill(reason);await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});};
    const m=await open(await login(manager)),page=m.page;
    await page.goto(f.portalBase+'/msa-events.html');await page.waitForSelector('#msa-navigation',{timeout:30000});
    const link=page.locator('#msa-navigation a[href="/msa-inventory.html"]');
    await page.locator('#modul > summary').click();await link.first().waitFor({state:'visible'});
    await Promise.all([page.waitForURL('**/msa-inventory.html'),link.first().click()]);
    // Stock tab: pick location + item, see FEFO batches.
    await page.waitForSelector('#pick-loc',{timeout:30000});
    await page.locator('#pick-loc').selectOption(castle.id);await page.locator('#pick-item').selectOption(milk.id);
    await page.waitForSelector('#inv-h-batch');
    const batches=await page.locator('#partners-root').innerText();
    assert.match(batches,/35 dus/);assert.match(batches,/LOT-AWAL/);assert.match(batches,/Pakai dulu \(FEFO\)/);assert.match(batches,/Segera kedaluwarsa/);
    await noOverflow(page,'stock');
    // Distribute from the later batch: the FEFO exception box appears and is required.
    await page.locator('[data-act=stock-out]').click();
    await page.locator('dialog #st-qty').fill('5');
    const later=await page.locator('dialog #st-batch option',{hasText:'LOT-AKHIR'}).getAttribute('value');
    await page.locator('dialog #st-batch').selectOption(later);
    await page.locator('dialog .inv-fefo').waitFor({state:'visible'});
    await page.locator('dialog [name=fefoException]').check();
    await submit(page,'Dus lot awal basah, pakai lot akhir');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('30 dus'));
    assert.match(await page.locator('#partners-root').innerText(),/pengecualian FEFO/);
    const ledger=await (await f.request(base('stock')+'?itemId='+milk.id+'&locationId='+castle.id,undefined,mt)).json();
    assert.deepEqual([ledger.movements[0].fefoException,ledger.movements[0].batchCode,ledger.movements[0].purpose],[true,'LOT-AKHIR','distribute']);
    // Locations tab: add a floor inside the building.
    await page.locator('#inv-tab-lokasi').click();await page.waitForSelector('[data-act=loc-child]');
    await page.locator('[data-act=loc-child][data-id="'+castle.id+'"]').click();
    await page.locator('dialog #loc-name').fill('Lantai 3 Fiktif');await submit(page,'Menambah lantai untuk uji UI');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('Lantai 3 Fiktif'));
    await noOverflow(page,'locations');
    // Items tab: add a durable item; the FEFO checkbox is disabled for durables.
    await page.locator('#inv-tab-barang').click();await page.waitForSelector('[data-act=item-add]');
    await page.locator('[data-act=item-add]').click();
    await page.locator('dialog #it-name').fill('Kabel Fiktif UI');await page.locator('dialog #it-cat').fill('Audio');await page.locator('dialog #it-unit').fill('buah');
    assert.equal(await page.locator('dialog #it-exp').isDisabled(),true);
    await submit(page,'Menambah barang untuk uji UI');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('Kabel Fiktif UI'));
    const items=(await (await f.request(base('items'),undefined,mt)).json()).items;
    assert.ok(items.some(i=>i.name==='Kabel Fiktif UI'&&i.type==='durable'&&i.expiryTracked===false));
    await noOverflow(page,'items');
    assert.deepEqual(m.errors,[]);
    // Viewer without inventory permissions: denied state and no nav link.
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-inventory.html');await v.page.waitForSelector('.ptn-denied',{timeout:30000});
    assert.match(await v.page.locator('.ptn-denied').innerText(),/tidak dapat Anda buka/);
    assert.equal(await v.page.locator('#msa-navigation a[href="/msa-inventory.html"]').count(),0);
    await noOverflow(v.page,'denied');
    assert.deepEqual(v.errors,[]);
  }finally{await browser.close();}
});

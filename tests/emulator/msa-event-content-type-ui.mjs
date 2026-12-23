import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {eventFixture,coreOrgA} from './msa-stage9a-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// Paket 4 Chrome evidence at 360 px: pick the content type, see it in the detail, filter the list. Fictional data only.
test('Paket 4 Chrome: content type in the service form, detail and list filter at 360 px',{timeout:240000},async t=>{
  const prior=process.env.ABC_MSA_EVENT_CONTENT_TYPE;process.env.ABC_MSA_EVENT_CONTENT_TYPE='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;else process.env.ABC_MSA_EVENT_CONTENT_TYPE=prior;});
  const f=await eventFixture(t);
  assert.equal((await f.request(f.eventBase(coreOrgA)+'/test-umum-lama',f.draft({contentType:'umum',name:'Pelayanan Umum Fiktif',startDate:'2026-11-09'}),f.token)).status,200);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await (await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:900}})).newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const idle=()=>page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='false');
    const fits=async label=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,label+' overflows at 360 px');
    await page.goto(f.base+'/msa-events.html');
    await page.locator('#event-username').fill('stage8.owner');await page.locator('#event-password').fill(f.password);await page.locator('#event-login button').click();
    await page.waitForSelector('#event-organization:not([hidden])');await idle();
    await page.locator('#event-org').selectOption(coreOrgA);await idle();
    // The list filters are folded on phones (23 Dec 2026; old: always open above the list).
    const filtersOpen=async()=>{if(!await page.locator('#event-filter-details').evaluate(n=>n.open))await page.locator('#event-filter-details summary').click();};
    await filtersOpen();await page.locator('#filter-content-wrap').waitFor({state:'visible'});
    await page.locator('#event-new').click();
    const select=page.locator('#draft-content');await select.waitFor({state:'visible'});
    assert.ok((await select.boundingBox()).height>=44,'content type select is a touch target');
    assert.equal(await select.inputValue(),'');
    await page.locator('#draft-name').fill('Pelayanan Kristen Fiktif');await page.locator('#draft-date').fill('2026-11-08');await page.locator('#draft-time').fill('09:00');
    await page.locator('#draft-venue').fill('Aula Fiktif');await page.locator('#draft-pic').selectOption({index:1});
    await select.selectOption('kristen');await fits('service form');
    await page.locator('#event-save').click();await idle();
    await page.waitForFunction(()=>/Jenis materi\s*Kristen/.test(document.querySelector('#event-detail')?.innerText??''),null,{timeout:30000});
    const stored=(await f.root.collection('msaServiceEvents').where('name','==','Pelayanan Kristen Fiktif').get()).docs[0].data();
    assert.equal(stored.contentType,'kristen');
    // On phones the detail replaces the list (23 Dec 2026; old: the filters stayed above it), so go back first.
    assert.equal(await page.locator('#event-list').isVisible(),false);await page.locator('#event-back').click();assert.equal(await page.locator('#event-list').isVisible(),true);
    await filtersOpen();await page.locator('#filter-content').selectOption('umum');await page.locator('#event-filters button').click();await idle();
    await page.waitForFunction(()=>/Pelayanan Umum Fiktif/.test(document.querySelector('#event-list')?.innerText??''),null,{timeout:30000});
    assert.doesNotMatch(await page.locator('#event-list').innerText(),/Pelayanan Kristen Fiktif/);
    // The card names the content type as text (not by colour only).
    assert.match(await page.locator('#event-list').innerText(),/Materi umum/);
    await fits('filtered list');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {eventFixture,coreOrgA} from './msa-stage9a-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// P4 Chrome evidence: the Kelompok fieldset in the service form and the team chip on the card, flag on, fictional data only.
test('P4 Chrome: pick Kelompok in the service form and see the team chip on the card',{timeout:240000},async t=>{
  const prior=process.env.ABC_MSA_EVENT_GROUPS;process.env.ABC_MSA_EVENT_GROUPS='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_EVENT_GROUPS;else process.env.ABC_MSA_EVENT_GROUPS=prior;});
  // Paket 4: the content type filter rides along (old → new: ABC_MSA_EVENT_CONTENT_TYPE also on).
  const priorType=process.env.ABC_MSA_EVENT_CONTENT_TYPE;process.env.ABC_MSA_EVENT_CONTENT_TYPE='1';
  t.after(()=>{if(priorType===undefined)delete process.env.ABC_MSA_EVENT_CONTENT_TYPE;else process.env.ABC_MSA_EVENT_CONTENT_TYPE=priorType;});
  const f=await eventFixture(t),col=n=>f.root.collection(n);
  const scope=groupId=>({schoolId:'test-sch-ui',groupId,serviceSessionId:'test-ses-ui'});
  await col('msaCoreLegacySources').doc(coreOrgA).set({organizationId:coreOrgA,namespace:f.root.id,status:'active',scopes:[scope('test-grp-a'),scope('test-grp-b')]});
  await col('groups').doc('test-grp-a').set({id:'test-grp-a',name:'Kelompok Alfa Fiktif',schoolId:'test-sch-ui'});
  await col('groups').doc('test-grp-b').set({id:'test-grp-b',name:'Kelompok Bravo Fiktif',schoolId:'test-sch-ui'});
  // Only Alfa has a fixed Mentor.
  await col('defaultMentorAssignments').doc('test-dma-a').set({id:'test-dma-a',groupId:'test-grp-a',mentorId:'test-mentor-ui',effectiveFrom:'2026-01-01'});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:900}}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const idle=()=>page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='false');
    await page.goto(f.base+'/msa-events.html');
    await page.locator('#event-username').fill('stage8.owner');await page.locator('#event-password').fill(f.password);await page.locator('#event-login button').click();
    await page.waitForSelector('#event-organization:not([hidden])');await idle();
    await page.locator('#event-org').selectOption(coreOrgA);await idle();
    await page.locator('#event-new').click();
    await page.locator('#draft-name').fill('Pelayanan Tim Fiktif');await page.locator('#draft-date').fill('2026-11-08');await page.locator('#draft-time').fill('09:00');
    await page.locator('#draft-venue').fill('Aula Fiktif');await page.locator('#draft-pic').selectOption({index:1});
    const box=page.locator('#draft-groups');
    await box.waitFor({state:'visible',timeout:30000});
    assert.match(await box.innerText(),/Kelompok yang melayani[\s\S]*Kelompok Alfa Fiktif[\s\S]*Kelompok Bravo Fiktif/);
    for(const label of await box.locator('label').all())assert.ok((await label.boundingBox()).height>=48,'Kelompok row is at least 48 px high');
    await box.getByLabel('Kelompok Alfa Fiktif').check();await box.getByLabel('Kelompok Bravo Fiktif').check();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'service form overflows at 360 px');
    await page.locator('#event-save').click();await idle();
    await page.waitForFunction(()=>/1 Kelompok tanpa Mentor/.test(document.querySelector('#event-list')?.innerText??''),null,{timeout:30000});
    assert.doesNotMatch(await page.locator('#event-list').innerText(),/test-mentor-ui/,'no mentor id or name on the card');
    const stored=(await col('msaServiceEvents').where('name','==','Pelayanan Tim Fiktif').get()).docs[0].data();
    assert.deepEqual(stored.groupIds,['test-grp-a','test-grp-b']);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'service list overflows at 360 px');
    // A new service has no content type yet: the Kristen filter hides it, the 'Belum dipilih' filter shows it.
    // The list filters are folded on phones (23 Dec 2026; old: always open above the list).
    const filtersOpen=async()=>{if(!await page.locator('#event-filter-details').evaluate(n=>n.open))await page.locator('#event-filter-details summary').click();};
    // On phones the detail replaces the list (23 Dec 2026; old: the filters stayed above it), so go back first.
    await page.locator('#event-back').click();
    await filtersOpen();await page.locator('#filter-content-wrap').waitFor({state:'visible'});
    await page.locator('#filter-content').selectOption('kristen');await page.locator('#event-filters button').click();await idle();
    assert.doesNotMatch(await page.locator('#event-list').innerText(),/Pelayanan Tim Fiktif/);
    assert.equal(await page.locator('#event-filter-details').evaluate(n=>n.open),false);assert.match(await page.locator('#event-filter-details summary').innerText(),/Filter\s*· 1 aktif/);
    await filtersOpen();await page.locator('#filter-content').selectOption('');await page.locator('#event-filters button').click();await idle();
    await page.waitForFunction(()=>/Pelayanan Tim Fiktif/.test(document.querySelector('#event-list')?.innerText??''),null,{timeout:30000});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

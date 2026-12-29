import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
import {coreMembershipId} from '../../backend/msa-core.mjs';
import {scheduleDate} from '../fixtures/scheduling-dates.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// A program PIC (duty only, no membership and no event grant) creates a service in its own program. Fictional data, test-* namespace.
test('2E Chrome: a program PIC creates a service in its own program only',{timeout:120000},async t=>{
  for(const flag of ['ABC_MSA_STAGE9B1','ABC_MSA_STAGE9B2']){const prior=process.env[flag];process.env[flag]='1';t.after(()=>{if(prior===undefined)delete process.env[flag];else process.env[flag]=prior;});}
  const f=await authzFixture(t),pic=await f.account(),{accountRevision,identityRevision}=await f.bind(pic.uid),programs=['program-a','program-b','program-c'];
  for(const id of programs)await f.root.collection('msaCorePrograms').doc(id).set({id,organizationId:coreOrgA,name:'Program '+id.slice(-1).toUpperCase(),description:'',status:'active',revision:1});
  const duty=id=>f.root.collection('msaAssignments').doc('pic-'+id).set({id:'pic-'+id,uid:pic.uid,type:'program-pic',resource:{type:'program',id,organizationId:coreOrgA},scope:{type:'resource',resourceType:'program',id,organizationId:coreOrgA},validFrom:Date.now()-60000,validUntil:Date.now()+3600000,status:'active',revision:1,accountRevision,identityRevision,authority:'superadmin',grantorUid:f.uid});
  await duty('program-a');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const {response,cookie}=await f.portalLogin(pic);assert.equal(response.status,200);
    const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const open=async()=>{await page.goto('about:blank');await page.goto(f.portalBase+'/msa-events.html#baru');await page.locator('#event-form').waitFor();await page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='false');};
    const choices=()=>page.locator('#draft-program option').evaluateAll(o=>o.filter(x=>!x.disabled).map(x=>x.textContent));
    // One program: it is chosen already, and "Tanpa program" (always refused) is not offered.
    await open();assert.deepEqual([await choices(),await page.locator('#draft-program').inputValue(),await page.locator('#draft-program').isVisible(),await page.locator('#draft-optional summary').innerText()],[['Pilih program','Program A'],'program-a',true,'Program']);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.locator('#draft-name').fill('Pelayanan PIC Program Fiktif');await page.locator('#draft-date').fill(scheduleDate());await page.locator('#draft-time').fill('09:30');await page.locator('#draft-venue').fill('Ruang Fiktif');await page.locator('#draft-pic').selectOption({index:1});
    await page.locator('#event-save').click();await page.waitForSelector('#recurrence-confirm[open]');await page.locator('#recurrence-apply').click();await page.waitForFunction(()=>/1 draf pelayanan tersimpan/.test(document.querySelector('#feedback').textContent));
    const made=(await f.root.collection('msaServiceEvents').get()).docs.map(d=>d.data());assert.deepEqual(made.map(e=>[e.name,e.programId,e.status]),[['Pelayanan PIC Program Fiktif','program-a','draft']]);
    // Without an address the page opens on the dashboard, shows its program's upcoming & draft services, and its create button leads to the same form.
    await f.root.collection('msaEventGrants').doc(coreMembershipId(coreOrgA,f.uid)).update({permissions:['events:read','events:create','events:edit','events:pic','events:calendar:read','events:publish','events:cancel']});
    const pubDay=scheduleDate(7);
    assert.equal((await f.request(f.eventBase(coreOrgA)+'/pub-a',f.draft({programId:'program-a',name:'Pelayanan Terbit Program A',startDate:pubDay}))).status,200);
    assert.equal((await f.request('/api/stage9b1/organizations/'+coreOrgA+'/events/pub-a/publish',{requestId:crypto.randomUUID(),expectedRevision:1,confirmed:true,reason:'Terbitkan uji beranda PIC'})).status,200);
    await page.goto('about:blank');await page.goto(f.portalBase+'/msa-events.html');
    await page.locator('#dashboard-content',{hasText:'Pelayanan Terbit Program A'}).waitFor();
    await page.locator('#dashboard-content',{hasText:'Pelayanan PIC Program Fiktif'}).waitFor();
    await page.locator('#dashboard-new').click();await page.locator('#event-form').waitFor();await page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='false');assert.equal(await page.locator('#draft-program').inputValue(),'program-a');
    // Two programs: nothing is chosen for the person, and the form asks for one before anything is sent.
    await duty('program-b');await open();assert.deepEqual([await choices(),await page.locator('#draft-program').inputValue()],[['Pilih program','Program A','Program B'],'']);
    await page.locator('#draft-name').fill('Pelayanan Kedua Fiktif');await page.locator('#draft-date').fill(scheduleDate());await page.locator('#draft-time').fill('09:30');await page.locator('#draft-venue').fill('Ruang Fiktif');await page.locator('#draft-pic').selectOption({index:1});
    let sent=0;page.on('request',r=>{if(/preview$/.test(decodeURIComponent(r.url())))sent++;});await page.locator('#event-save').click();
    assert.deepEqual([await page.locator('#draft-program').evaluate(n=>[n.validity.valueMissing,n===document.activeElement]),sent],[[true,true],0]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

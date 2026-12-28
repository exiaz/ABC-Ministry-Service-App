import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,generateKeyPairSync,sign} from 'node:crypto';
import {PassThrough} from 'node:stream';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {runPilot,stopPilot,PILOT_USERNAME,PIC_USERNAME,PILOT_PORTS} from '../local-auth-pilot.mjs';
import {portOccupied,waitFor} from '../local-demo.mjs';
import {fixtureNativeDialog} from './fixtures/msa-native-dialog.mjs';
import {proofMessage} from '../backend/device-proof.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

test('Unified MSA portal: all authorized routes via clicks, history, reload and direct navigation, shared session and denial',{timeout:900000},async()=>{
  const password=randomBytes(24).toString('base64url'),picPassword=randomBytes(24).toString('base64url'),opened=[],messages=[];
  const nativeCredentials=new Map([[PILOT_USERNAME,{password}],[PIC_USERNAME,{password:picPassword}]]);
  const input=new PassThrough();let ready,reject;const prepared=new Promise((resolve,fail)=>{ready=resolve;reject=fail;});
  const running=runPilot({unified:true,input,output:new PassThrough(),setupPrompt:options=>fixtureNativeDialog({...options,...nativeCredentials.get(options.username)}),open:async options=>opened.push(options.adminOrigin+'/'),log:s=>{messages.push(s);console.log(s);},onReady:ready});running.then(()=>reject(Error('MSA belum siap')),reject);
  let browser,firstError;const navigation=[];
  // The full run takes more than 5 minutes. ABC_PORTAL_PART=auth|owner|pic runs one part on a fresh pilot; unset runs all.
  const PART=process.env.ABC_PORTAL_PART,run=part=>!PART||PART===part;
  if(PART&&!['auth','owner','pic'].includes(PART))throw Error('ABC_PORTAL_PART must be auth, owner or pic.');
  try{
    const f=await prepared,origin=f.options.adminOrigin;
    await waitFor(async()=>opened.length===1);assert.deepEqual(opened,[origin+'/']);
    await runPilot({unified:true,open:async options=>opened.push(options.adminOrigin+'/'),log:()=>{}});assert.deepEqual(opened,[origin+'/',origin+'/']);
    const root=f.context.root,owner=(await root.collection('msaUsernames').doc(PILOT_USERNAME).get()).data().uid,pic=(await root.collection('msaUsernames').doc(PIC_USERNAME).get()).data().uid;
    assert.notEqual(owner,pic);assert.equal((await root.collection('msaCorePlatformGrants').doc(pic).get()).exists,false);assert.equal((await root.collection('msaAccounts').get()).size,0);
    const fixtureUsername='user-qa-'+randomUUID().slice(0,8),fixturePassword=randomBytes(24).toString('base64url');
    const fixtureAccount=await f.resources.auths[0].a1.accounts.provisionFixture({fictional:true,requestId:randomUUID(),username:fixtureUsername,fullName:'Pengguna Uji Fiktif',password:fixturePassword,phone:'081234567890'});
    await root.collection('msaAccounts').doc(fixtureAccount.uid).update({state:'active',identity:{state:'verified',actorUid:owner,verifiedAt:Date.now(),method:'fictional-fixture'},eligibleRoles:['pic','admin','volunteer','superadmin']});
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const context=await browser.newContext({locale:'id-ID',viewport:{width:390,height:900}}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const screenshots=path.resolve('.emulator-data/msa-portal-qa/screenshots');await mkdir(screenshots,{recursive:true});
    // The WPF component test fills its own controls with fictional input and
    // invokes the real Save handler. HTTP never receives a bootstrap password.
    for(const username of [PILOT_USERNAME,PIC_USERNAME]){
      await page.goto(origin+'/local-account-setup.html');await page.locator('#setup-username').selectOption(username);await page.locator('#setup-form button').click();
      await page.waitForFunction(()=>document.querySelector('#setup-status').textContent.includes('Kata sandi tersimpan'));
    }
    const capture=async(name,target=page)=>{for(const width of [360,390,768,1365]){await target.setViewportSize({width,height:900});await target.waitForTimeout(400);const hideNav=await target.addStyleTag({content:'#msa-navigation{display:none!important}'});await target.screenshot({path:path.join(screenshots,name+'-'+width+'.png'),fullPage:true});await hideNav.evaluate(n=>n.remove());assert.equal(await target.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.ok(await target.locator('input:visible').evaluateAll(nodes=>nodes.every(n=>parseFloat(getComputedStyle(n).fontSize)>=16)));assert.deepEqual(await target.locator('button:visible,a:visible,summary:visible').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().height<44).map(n=>({text:n.textContent,height:n.getBoundingClientRect().height,html:n.outerHTML}))),[]);}};
    const emptyDashboard=async name=>{
      const pattern='**/api/portal/dispatch/api/stage9b2/dashboard';
      await page.route(pattern,route=>route.fulfill({status:200,json:{organizations:[],horizonDays:90,upcoming:[],assigned:[],drafts:[]}}));
      await page.goto(origin+'/');await page.waitForFunction(()=>document.querySelectorAll('#portal-schedule .msa-empty').length===3);await capture(name+'-empty');
      assert.equal(await page.locator('#portal-new').isVisible(),false);await page.unroute(pattern);await page.goto(origin+'/');await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.startsWith('Jadwal mendatang'));
    };
    const failedDashboard=async()=>{
      const pattern='**/api/portal/dispatch/api/stage9b2/dashboard';
      await page.route(pattern,route=>route.fulfill({status:503,json:{error:'Koneksi uji tidak tersedia.'}}));
      await page.goto(origin+'/');await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.includes('Jadwal belum dapat dimuat'));
      assert.equal(await page.locator('#portal-schedule article').count(),0);// Old: the text named "Periksa ulang izin" inside the closed account menu. New: a retry button next to the message.
      // A retry without a connection keeps the signed-in page open.
      await page.route('**/api/portal/session',route=>route.abort());await page.locator('#portal-schedule-retry').click();await page.waitForFunction(()=>document.querySelector('#portal-feedback').textContent.startsWith('Koneksi belum tersedia'));assert.equal(await page.locator('#portal-workspace').isVisible(),true);assert.equal(await page.locator('#portal-login').isVisible(),false);await page.unroute('**/api/portal/session');
      await page.unroute(pattern);await page.locator('#portal-schedule-retry').click();await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.startsWith('Jadwal mendatang')&&document.activeElement.id==='portal-services-title');
      // Coming back to the page with nothing new does not draw the menu and the schedule again.
      await page.evaluate(()=>{window.kept=[document.querySelector('#msa-navigation'),document.querySelector('#portal-schedule').firstElementChild];});await Promise.all([page.waitForResponse(r=>r.url().endsWith('/stage9b2/dashboard')),page.evaluate(()=>window.dispatchEvent(new Event('focus')))]);await page.waitForFunction(()=>!document.querySelector('#portal-stats').hasAttribute('aria-busy'));assert.equal(await page.evaluate(()=>window.kept.every(n=>n.isConnected)),true);
      // When the permission for services ends, the schedule of the earlier answer leaves the page; it comes back with the permission.
      const session='**/api/portal/session',focus=()=>page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      await page.route(session,async route=>{const response=await route.fetch(),body=await response.json(),keep=list=>list?.filter(m=>m.href!=='/msa-events.html');await route.fulfill({response,json:{...body,modules:keep(body.modules)}});});
      await focus();await page.locator('#portal-services').waitFor({state:'hidden'});assert.equal(await page.locator('#portal-schedule').innerText(),'');assert.equal(await page.locator('#portal-stats').innerText(),'');await page.unroute(session);
      await focus();await page.locator('#portal-services').waitFor();await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.startsWith('Jadwal mendatang'));
    };
    const serviceScreens=async role=>{
      await page.goto(origin+'/msa-events.html#kalender');await page.waitForFunction(()=>document.querySelector('#calendar-result').textContent.includes('pelayanan sesuai izin'));
      assert.equal(await page.locator('#calendar-show').getAttribute('aria-pressed'),'true');assert.match(await page.locator('#calendar-range').textContent(),/–/);await capture('phase3-'+role+'-calendar');
      // P10 S2b T1: lembar filter ponsel mengunci gulir halaman; lepas saat ditutup (tombol/Escape) dan saat dilebarkan.
      {await page.setViewportSize({width:360,height:800});await page.waitForTimeout(300);const lock=()=>page.evaluate(()=>document.body.style.overflow),summary=page.locator('#calendar-filter-details > summary');
       if(await page.locator('#calendar-filter-details').evaluate(n=>n.open))await summary.click();assert.equal(await lock(),'');
       await summary.click();await page.waitForFunction(()=>document.body.style.overflow==='hidden');
       await page.keyboard.press('Escape');await page.waitForFunction(()=>document.body.style.overflow===''&&!document.querySelector('#calendar-filter-details').open);assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#calendar-filter-details > summary')),true);
       await summary.click();await page.waitForFunction(()=>document.body.style.overflow==='hidden');await page.screenshot({path:path.join(screenshots,'p10-s2b-filter-sheet-360.png')});
       await page.setViewportSize({width:1365,height:900});await page.waitForFunction(()=>document.body.style.overflow==='');}
      if(role==='superadmin'){
        const filterValues=()=>page.locator('#calendar-filters select,#calendar-filters input[type=date]').evaluateAll(nodes=>nodes.map(n=>[n.id,n.value]));
        const initialFilters=await filterValues(),initialEvents=await page.locator('[data-calendar-event]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.calendarOrg,n.dataset.calendarEvent]));assert.ok(initialEvents.length>0);
        await page.locator('#calendar-status').selectOption('cancelled');await page.locator('#calendar-program').selectOption('');await page.locator('#calendar-from').fill('2099-01-01');await page.locator('#calendar-to').fill('2099-01-07');await page.locator('#calendar-view').selectOption('days');
        await page.locator('#calendar-filters button').click();await page.waitForSelector('[data-calendar-reset]');assert.equal(await page.locator('[data-calendar-event]').count(),0);
        await page.locator('[data-calendar-reset]').click();await page.waitForFunction(()=>document.querySelector('#calendar-result').textContent.includes('pelayanan sesuai izin'));
        assert.deepEqual(await filterValues(),initialFilters);assert.deepEqual(await page.locator('[data-calendar-event]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.calendarOrg,n.dataset.calendarEvent])),initialEvents);
      }
      const calendarPattern='**/api/portal/dispatch/api/stage9b1/calendar?*';
      await page.route(calendarPattern,route=>route.fulfill({status:200,json:{events:[]}}));await page.locator('#calendar-next').click();await page.waitForFunction(()=>document.querySelector('#calendar-result').textContent.startsWith('Belum ada'));await capture('phase3-'+role+'-empty');await page.unroute(calendarPattern);
      await page.route(calendarPattern,route=>route.fulfill({status:503,json:{error:'Koneksi uji tidak tersedia.'}}));await page.locator('#calendar-prev').click();await page.waitForFunction(()=>document.querySelector('#calendar-result').textContent.includes('belum dapat dimuat'));assert.equal(await page.locator('.calendar-card').count(),0);await page.unroute(calendarPattern);
      await page.locator('#calendar-today').click();await page.waitForFunction(()=>document.querySelector('#calendar-result').textContent.includes('pelayanan sesuai izin'));
      // Back closes the opened service and stays on the agenda.
      const agendaUrl=page.url();await page.locator('[data-calendar-event]').first().click();await page.waitForSelector('#calendar-back');// Old: msaStep===true. The steps are numbered now, so a form inside a service has its own step.
      await page.waitForFunction(()=>history.state?.msaStep===1);
      // A reload, or Back from Susunan acara, opens the same service again.
      const kept=await page.locator('#calendar-detail h2').first().innerText();await page.reload();await page.waitForSelector('#calendar-back');assert.equal(await page.locator('#calendar-detail h2').first().innerText(),kept);
      await page.evaluate(()=>history.back());await page.waitForSelector('#calendar-detail',{state:'hidden'});await page.waitForSelector('[data-calendar-event]');assert.equal(page.url(),agendaUrl);assert.ok(await page.locator('[data-calendar-event]').count()>0);
      // The menu link of this address goes to the agenda, not to the service opened from it, also while that service is loading.
      const calendarLink=()=>page.evaluate(()=>document.querySelector('#msa-navigation a[href$="#kalender"]').click()),agenda=async()=>{await page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='false'&&!document.querySelector('#calendar-back')?.getClientRects().length&&document.querySelector('[data-calendar-event]')?.getClientRects().length);};
      if(role==='superadmin'){
        await page.locator('[data-calendar-event]').first().click();await page.waitForSelector('#calendar-back');await calendarLink();await agenda();
        await page.locator('[data-calendar-event]').first().click();await calendarLink();await agenda();
        // Services opened under two addresses: each Back closes one of them.
        const back=()=>page.evaluate(()=>history.back());await page.evaluate(()=>{location.hash='';});await page.locator('[data-dashboard-event]').first().click();await page.waitForSelector('#calendar-back');await page.waitForFunction(()=>history.state?.service?.home===true);
        await page.evaluate(()=>{location.hash='#kalender';});await agenda();await page.locator('[data-calendar-event]').first().click();await page.waitForFunction(()=>history.state?.service?.home===false);
        await back();await agenda();await back();await page.locator('#calendar-back',{hasText:'Kembali ke Beranda'}).waitFor();await page.waitForFunction(()=>document.querySelector('#event-workspace').getAttribute('aria-busy')==='false');await back();await page.waitForSelector('#dashboard-content article');
        await page.evaluate(()=>{location.hash='#kalender';});await agenda();
      }
      await page.locator('[data-calendar-event]').first().click();await page.waitForSelector('#calendar-detail:not([hidden])');await capture('phase3-'+role+'-detail');
      assert.equal(await page.locator('#calendar-detail').evaluate(n=>n===document.activeElement),true);await page.locator('#calendar-export summary').click();await page.locator('#calendar-export-duration').fill('30');const download=page.waitForEvent('download');await page.locator('#calendar-export-form button[value=ics]').click();assert.match((await download).suggestedFilename(),/\.ics$/);await page.locator('#calendar-back').click();await page.waitForFunction(()=>document.querySelector('#calendar-result').textContent.includes('pelayanan sesuai izin'));
      await page.goto(origin+'/msa-events.html#baru');await page.waitForSelector('#event-form:not([hidden])');await page.waitForFunction(()=>document.activeElement?.id==='draft-name');
      assert.equal(await page.locator('#draft-show').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#recurrence-frequency').isVisible(),true);await capture('phase3-'+role+'-form');
      await page.locator('#event-cancel').click();
      if(role==='superadmin'){
        // The menu link of the page itself, with a service opened under the same address, shows Beranda again; a reload keeps the service.
        await page.goto(origin+'/msa-events.html');await page.locator('[data-dashboard-event]').first().click();await page.waitForFunction(()=>history.state?.service?.home===true);await page.reload();await page.locator('#calendar-back',{hasText:'Kembali ke Beranda'}).waitFor();
        await page.evaluate(()=>{const a=document.createElement('a');a.href=location.href;document.body.append(a);a.click();});await page.locator('[data-dashboard-event]').first().waitFor();assert.equal(await page.locator('#calendar-back').count(),0);assert.equal(await page.evaluate(()=>history.state?.service),undefined);
      }
      await page.goto(origin+'/');await page.waitForSelector('#portal-workspace:not([hidden])');
    };
    // "Periksa ulang izin" sits in the Akun menu on portal pages (22 Dec 2026; old: a page button above the content).
    const refreshCore=async()=>{await page.locator('#msa-account>summary').click();await page.locator('#core-refresh').click();};
    const coreScreens=async role=>{
      await page.goto(origin+'/msa-core.html');await page.waitForFunction(()=>document.querySelector('#core-org-name').textContent.length>0);
      const ready=()=>page.waitForFunction(()=>!document.querySelector('#core-organization').hidden&&document.querySelector('#core-workspace').getAttribute('aria-busy')==='false');await ready();
      const select=page.locator('#core-org'),options=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
      if(role==='superadmin'){
        // The pilot runs as one organization (18 Dec 2026; old: switch to fictional-yayasan-abc for the empty state).
        assert.deepEqual(options,['fictional-abc-movement']);const emptyPattern='**/api/portal/dispatch/api/stage8/organizations/fictional-abc-movement/programs';
        await page.route(emptyPattern,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({response,json:{...body,programs:[]}});});
        await refreshCore();await ready();await page.waitForFunction(()=>/Belum ada program/.test(document.querySelector('#core-program-list').textContent));await capture('phase3b-owner-empty');await page.unroute(emptyPattern);
        await refreshCore();await page.waitForFunction(()=>document.querySelector('#core-org-name').textContent==='ABC Movement');await ready();await page.waitForFunction(()=>document.querySelectorAll('#core-program-list li').length>0);await capture('phase3b-owner');
        await page.locator('#core-program-add summary').click();await page.locator('#core-program-name').fill('Program uji fiktif');await page.locator('#core-reason').fill('Alasan pengujian fiktif');await page.locator('#core-program-form button').click();assert.equal(await page.locator('#core-cancel').evaluate(n=>n===document.activeElement),true);assert.equal(await page.getByRole('dialog',{name:'Tambahkan program?'}).isVisible(),true);await page.locator('#core-cancel').click();assert.equal(await page.locator('#core-program-form button').evaluate(n=>n===document.activeElement),true);assert.equal(await page.locator('#core-program-name').inputValue(),'Program uji fiktif');
        const pattern='**/api/portal/dispatch/api/stage8/organizations/*/programs';await page.route(pattern,route=>route.fulfill({status:503,json:{error:'Gangguan uji fiktif'}}));await refreshCore();await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Gangguan uji'));assert.equal(await page.locator('#core-organization').isVisible(),false);await page.unroute(pattern);await refreshCore();await page.waitForFunction(()=>document.querySelector('#core-org-name').textContent==='ABC Movement');
      }else{
        assert.equal(options.length,1);assert.equal(await page.locator('#core-program-form').isVisible(),false);assert.match(await page.locator('#core-program-access').textContent(),/baca saja/);assert.match(await page.locator('#core-member-list').textContent(),/tidak memiliki izin/);await capture('phase3b-admin');
      }
      await page.reload();await page.waitForFunction(()=>document.querySelector('#core-org-name').textContent.length>0);assert.equal(await page.locator('input[type=password]:visible').count(),0);
      await page.goto(origin+'/');await page.waitForSelector('#portal-workspace:not([hidden])');
    };
    const userScreens=async()=>{
      await page.goto(origin+'/msa-users.html');await page.waitForSelector('[data-user="'+fixtureAccount.uid+'"]');await page.waitForFunction(()=>document.querySelector('#msa-management').getAttribute('aria-busy')==='false');await capture('phase3b2-users');
      // Back closes an opened profile, asks first when a reason was typed, and stays on the page.
      const openUser=()=>page.locator('[data-user="'+fixtureAccount.uid+'"]').click();await openUser();await page.waitForSelector('#msa-detail article');await page.evaluate(()=>history.back());await page.waitForSelector('#msa-detail article',{state:'detached'});
      await openUser();await page.locator('#msa-reason').fill('Alasan fiktif');await page.evaluate(()=>history.back());await page.getByRole('button',{name:'Buang isian'}).click();await page.waitForSelector('#msa-detail article',{state:'detached'});assert.equal(new URL(page.url()).pathname,'/msa-users.html');
      await page.locator('[data-user="'+fixtureAccount.uid+'"]').click();assert.equal(await page.locator('#msa-detail').evaluate(n=>n===document.activeElement),true);await capture('phase3b2-detail');
      await page.locator('#msa-kind').selectOption('state');await page.locator('#msa-account-state').selectOption('suspended');await page.locator('#msa-reason').fill('Tinjauan fiktif untuk uji pembatalan');await page.locator('#msa-change button').click();
      assert.equal(await page.locator('#msa-cancel').evaluate(n=>n===document.activeElement),true);await capture('phase3b2-confirm');await page.locator('#msa-cancel').click();assert.equal(await page.locator('#msa-change button').evaluate(n=>n===document.activeElement),true);
      assert.equal((await root.collection('msaAccounts').doc(fixtureAccount.uid).get()).data().state,'active');
      // A change on its way keeps its dialog: Batal and Escape wait for the answer.
      const change='**/api/portal/dispatch/api/a1/accounts/*/change';let answer;const held=new Promise(resolve=>{answer=resolve;});await page.route(change,async route=>{await held;await route.fulfill({status:503,json:{error:'Gangguan uji fiktif'}});});
      await page.locator('#msa-change button').click();await page.locator('#msa-apply').click();await page.locator('#msa-cancel').evaluate(n=>n.click());await page.keyboard.press('Escape');assert.equal(await page.locator('#msa-confirm').evaluate(n=>n.open),true);
      answer();await page.locator('#msa-confirm-feedback').filter({hasText:'Gangguan uji'}).waitFor();await page.unroute(change);await page.locator('#msa-cancel').click();assert.equal(await page.locator('#msa-confirm').evaluate(n=>n.open),false);
      await page.locator('#msa-query').fill('tidak-ada-pengguna-uji');await page.locator('#msa-search button').click();await page.waitForFunction(()=>document.querySelector('#msa-list').textContent.includes('Tidak ada akun'));await capture('phase3b2-empty');
      const pattern='**/api/portal/dispatch/api/a1/accounts?*';await page.route(pattern,route=>route.fulfill({status:503,json:{error:'Gangguan uji fiktif'}}));await page.locator('#msa-search button').click();await page.waitForFunction(()=>document.querySelector('#msa-feedback').textContent.includes('Gangguan uji'));await capture('phase3b2-error');await page.unroute(pattern);
      await page.locator('#msa-query').fill(fixtureUsername);await page.locator('#msa-search button').click();await page.waitForSelector('[data-user="'+fixtureAccount.uid+'"]');await page.reload();await page.waitForSelector('[data-user="'+fixtureAccount.uid+'"]');assert.equal(await page.locator('input[type=password]:visible').count(),0);
      // Keluar is only in the Akun menu on portal pages (22 Dec 2026; old: also #msa-logout above the user list).
      assert.equal(await page.locator('#msa-logout').isVisible(),false);await page.locator('#msa-account>summary').click();await page.locator('#msa-default-logout').click();await page.locator('dialog.msa-confirm button[value="1"]').click();await page.waitForURL(origin+'/');await page.waitForSelector('#portal-welcome:not([hidden])');await login(PILOT_USERNAME,password);
    };
    const login=async(username,value)=>{await page.goto(origin+'/#masuk');await page.locator('#portal-username').fill(username);await page.locator('#portal-password').fill(value);await page.locator('#portal-login button[type=submit]').click();await page.waitForSelector('#portal-workspace:not([hidden])');};
    const api=async(route,body)=>page.evaluate(async({route,body})=>{const {msaFetch}=await import('/msa-session.js');const r=await msaFetch(route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};},{route,body});
    // The pic part has no device from the auth part; the PIC revoke must still be denied.
    let device={deviceId:'fictional-missing-device'};
    if(run('auth')){
    // In the portal reviewers sign in on Beranda, so this page has no entry of its own for them.
    await page.goto(origin+'/account-recovery.html');await page.locator('#recovery-request').waitFor();assert.equal(await page.locator('#reviewer-entry').isVisible(),false);await page.locator('#recovery-home').click();await page.waitForSelector('#portal-login:not([hidden])');await page.goto(origin+'/');assert.equal(await page.locator('select').count(),0);await page.waitForFunction(()=>document.querySelector('#portal-welcome .msa-visual img')?.naturalWidth>0);assert.equal(await page.locator('#portal-welcome a[href="/register.html"]').isVisible(),true);assert.equal(await page.locator('#portal-mentor-entry a').isVisible(),true);assert.equal(await page.locator('#portal-login').isVisible(),false);await capture('auth-welcome');await page.locator('#portal-welcome a[href="/register.html"]').click();await page.waitForSelector('#registration');await capture('auth-register');await page.locator('.auth-nav a[href="/"]').click();await page.waitForSelector('#portal-welcome:not([hidden])');await page.locator('#portal-welcome a[href="#masuk"]').click();await page.waitForSelector('#portal-login:not([hidden])');assert.equal(await page.locator('#portal-title').evaluate(n=>n===document.activeElement),true);assert.equal(await page.locator('#portal-welcome').isVisible(),false);await page.reload();await page.waitForSelector('#portal-login:not([hidden])');await page.goBack();await page.waitForSelector('#portal-welcome:not([hidden])');await page.goForward();await page.waitForSelector('#portal-login:not([hidden])');await page.locator('#portal-username').focus();await page.keyboard.press('Tab');assert.equal(await page.locator('#portal-password').evaluate(n=>n===document.activeElement),true);await page.locator('#portal-show').click();assert.equal(await page.locator('#portal-password').getAttribute('type'),'text');await capture('login');
    await page.locator('#portal-username').fill(PILOT_USERNAME);await page.locator('#portal-password').fill('incorrect-fictional-password');await page.locator('#portal-login button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#portal-feedback').textContent.includes('tidak valid'));assert.equal(await page.locator('#portal-workspace').isVisible(),false);
    assert.equal(await page.locator('#portal-title').textContent(),'Selamat datang kembali');assert.equal(await page.locator('#portal-login input').count(),2);
    await login(PILOT_USERNAME,password);await page.goto(origin+'/register.html');await page.waitForURL(origin+'/');await page.waitForSelector('#portal-workspace:not([hidden])');assert.deepEqual(await page.locator('#msa-navigation .msa-nav-group a').evaluateAll(n=>n.map(a=>a.getAttribute('href'))),['/msa-events.html#kalender','/msa-office.html','/msa-dashboard.html','/msa-recap.html','/msa-core.html','/msa-partner-kinds.html','/msa-users.html','/msa-accounts.html','/msa-access.html','/identity-review.html','/msa-devices.html','/account-recovery.html','/migration-readiness.html','/visual-studio.html']);await page.goto(origin+'/visual-studio.html');await page.locator('#studio').waitFor({state:'visible'});await page.goto(origin+'/');await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.startsWith('Jadwal mendatang'));await capture('superadmin');await emptyDashboard('superadmin');await failedDashboard();
    assert.equal(await page.locator('#portal-eyebrow').textContent(),'Superadmin');assert.equal(await page.locator('#portal-new').isVisible(),true);
    await page.setViewportSize({width:390,height:900});assert.equal(await page.locator('#msa-navigation .msa-nav-primary a:visible').count(),2);assert.equal(await page.locator('#modul summary').isVisible(),true);
    // Exercise the new page with real portal admission and emulator permissions.
    await page.goto(origin+'/msa-devices.html');await page.waitForSelector('#admin-devices[data-state=ready]');await capture('msa-devices');await page.setViewportSize({width:390,height:900});
    await page.locator('#device-school').selectOption('s1');await page.locator('#device-visit').selectOption('fictional-a23-current');await page.locator('[data-device-field=group][value=g1]').check();
    const issuance=page.waitForResponse(r=>r.url().endsWith('/api/admin/activation-codes')&&r.request().method()==='POST');
    assert.equal(await page.locator('[data-activation=issue]').count(),0);assert.equal(await page.locator('#admin-service-form').isVisible(),false);await page.locator('#fold-schedule').click();await page.locator('#admin-service-form').waitFor();
    await page.locator('[data-calendar=edit]').first().click();assert.deepEqual(await page.evaluate(()=>[document.activeElement.id,document.activeElement.getBoundingClientRect().top<innerHeight]),['service-date',true],'editing a schedule moves to the form');
    await page.locator('[data-calendar=cancel]').click();assert.equal(await page.evaluate(()=>document.activeElement.dataset.calendar),'edit');await page.locator('#fold-schedule').click();
    // One issue button (23 Dec 2026; old: a second [data-activation=issue] below the form); schedule and backup are folded on phones.
    // The answer is lost and then the session check fails too: the same request can still be sent again.
    await page.route('**/api/admin/activation-codes',route=>route.request().method()==='POST'?route.abort():route.fallback());await page.locator('#device-issue-form button[type=submit]').click();await page.waitForSelector('[data-activation=retry]');await page.unroute('**/api/admin/activation-codes');
    await page.route('**/api/admin/session',route=>route.abort(),{times:1});await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.locator('[data-admin=verify]').click();
    await page.locator('[data-activation=retry]').click();assert.equal((await issuance).status(),201);await page.waitForSelector('[data-activation-code]');
    const code=await page.locator('[data-activation-code]').textContent();assert.match(code,/^[A-Za-z0-9_-]{22}$/);
    assert.equal(await page.locator('[data-activation-code]').evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),true,'the one-time code is scrolled into view');
    const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),publicKey=keys.publicKey.export({type:'spki',format:'der'}).toString('base64url');
    const redemption={code,publicKey},proof={method:'POST',target:'/api/pairing/redeem',body:JSON.stringify(redemption),timestamp:String(Date.now()),nonce:randomBytes(16).toString('base64url')};
    proof.signature=sign('sha256',proofMessage({...proof,token:code}),{key:keys.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
    device=await f.context.pairing.redeem(redemption,proof);
    await page.locator('[data-activation=hide]').click();assert.equal(await page.locator('[data-activation-code]').count(),0);
    await page.locator('[data-device=reload]').click();await page.waitForSelector('[data-device=revoke][data-device-id="'+device.deviceId+'"]');
    await page.waitForFunction(()=>document.activeElement?.dataset.device==='reload',null,{timeout:5000});// the button is off during the request and the panel is drawn again
    const revoke=page.locator('[data-device=revoke][data-device-id="'+device.deviceId+'"]');
    await revoke.click();await page.locator('#device-confirm-cancel').click();assert.equal((await root.collection('devices').doc(device.deviceId).get()).data().state,'active');
    // Legacy revocation accepts only {}, while linked-account revocation keeps its separate reason/revision contract.
    assert.equal((await api('/api/admin/devices/'+device.deviceId+'/revoke',{reason:'Alasan fiktif'})).status,400);
    await revoke.click();const revocation=page.waitForResponse(r=>r.url().endsWith('/api/admin/devices/'+device.deviceId+'/revoke'));
    await page.locator('#device-confirm button[type=submit]').click();const revoked=await revocation;assert.equal(revoked.status(),200);assert.deepEqual(revoked.request().postDataJSON(),{});
    await page.waitForFunction(id=>document.querySelector('[data-device=revoke][data-device-id="'+id+'"]')?.disabled,device.deviceId);
    assert.equal((await root.collection('devices').doc(device.deviceId).get()).data().state,'revoked');
    assert.equal((await api('/api/portal/login',{username:fixtureUsername,password:fixturePassword})).status,200);
    assert.deepEqual((await api('/api/portal/session')).body.modules,[]);
    // Personal A1 sessions have no legacy admission. With M3 on in the unified pilot (e3024bf) the admin router denies
    // with 401 or 403 organization-revoked depending on which check answers first (old: always 401).
    for(const [route,body] of [['/api/admin/devices'],['/api/admin/activation-codes',{grants:[],idempotencyKey:randomUUID()}],['/api/admin/devices/'+device.deviceId+'/revoke',{}]]){const r=await api(route,body);assert.ok(r.status===401||r.status===403&&r.body.code==='organization-revoked',route+' '+r.status);}
    await page.goto(origin+'/msa-devices.html');await page.waitForURL(origin+'/');await page.waitForSelector('#portal-personal:not([hidden])');assert.equal(await page.locator('#msa-navigation a[href="/msa-devices.html"]').count(),0);
    assert.equal((await api('/api/portal/logout',{})).status,200);await page.reload();await login(PILOT_USERNAME,password);
    await page.goto(origin+'/msa-accounts.html');await page.waitForSelector('#admin-accounts[data-state=ready]');await capture('msa-accounts');
    // The account list comes first; the create form opens on request (23 Dec 2026; old: the form was always open above the list).
    assert.equal(await page.locator('#account-form').count(),0);await page.locator('[data-account=new]').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'account-form-title');await capture('msa-accounts-form');
    // The session check (every 45 seconds and on focus) must not drop what was typed.
    await page.locator('#account-email').fill('test-isian@example.invalid');await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/admin/session')),page.evaluate(()=>window.dispatchEvent(new Event('focus')))]);await page.waitForTimeout(300);assert.equal(await page.locator('#account-email').inputValue(),'test-isian@example.invalid');
    // A refused creation keeps the choices, never the password.
    await page.locator('#account-password').fill('kata-sandi-fiktif');await page.locator('#account-form input[name=scope]').first().check();await page.route('**/api/admin/accounts',route=>route.request().method()==='POST'?route.fulfill({status:503,json:{error:'Uji'}}):route.continue());await page.locator('#account-form button[type=submit]').click();await page.waitForSelector('#admin-accounts[data-state=error]');await page.unroute('**/api/admin/accounts');
    // The next session check gets no answer and closes the page; the promised choices are there again afterwards.
    await page.route('**/api/admin/session',route=>route.abort(),{times:1});await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.locator('[data-admin=verify]').click();await page.waitForSelector('#admin-accounts[data-state=ready]');assert.equal(await page.locator('#account-email').inputValue(),'test-isian@example.invalid');
    await page.locator('[data-account=reload]').click();await page.waitForSelector('#admin-accounts[data-state=ready]');await page.waitForFunction(()=>document.querySelector('#admin-accounts').contains(document.activeElement));assert.deepEqual(await page.evaluate(()=>[document.querySelector('#account-email').value,document.querySelector('#account-password').value,document.querySelector('#account-form input[name=scope]').checked]),['test-isian@example.invalid','',true]);
    // The creation did succeed and only its answer was lost: the list shows the account, and the form does not offer it again.
    await page.route('**/api/admin/accounts',async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({response,json:{...body,accounts:[...body.accounts,{...body.accounts[0],uid:'pic-fiktif-baru',email:'test-isian@example.invalid',state:'active'}]}});},{times:1});
    await page.locator('[data-account=reload]').click();await page.waitForSelector('#admin-accounts[data-state=ready]');assert.equal(await page.locator('#account-form').count(),0);await page.locator('[data-account=new]').click();assert.equal(await page.locator('#account-email').inputValue(),'');
    await page.locator('[data-account=cancel]').click();assert.equal(await page.locator('#account-form').count(),0);
    // Mutate a separate fictional Admin so later PIC navigation retains its permissions.
    const createdAdmin=await api('/api/admin/accounts',{email:'test-p8b-'+randomUUID()+'@example.invalid',password:randomBytes(24).toString('base64url'),actions:['pairing:read'],grants:[{schoolId:'s1',groupId:'g1',serviceSessionId:'fictional-a23-current'}]});assert.equal(createdAdmin.status,201);
    const adminUid=createdAdmin.body.uid,otherAdmins=(await root.collection('adminAccounts').get()).docs.filter(d=>d.id!==adminUid).map(d=>[d.id,d.data()]);assert.ok(adminUid);assert.ok(otherAdmins.length>0);
    await page.locator('[data-account=reload]').click();await page.waitForSelector('[data-account=edit][data-uid="'+adminUid+'"]');await page.locator('[data-account=edit][data-uid="'+adminUid+'"]').click();await page.locator('#account-state').selectOption('disabled');
    // The app's own dialog (old: the browser's confirm box); Batal keeps the account and the form.
    const accountAsk=page.locator('dialog.msa-confirm');await page.locator('#account-form button[type=submit]').click();assert.match(await accountAsk.innerText(),/Izin dan status test-p8b-/);await accountAsk.locator('[value="0"]').click();await accountAsk.waitFor({state:'detached'});assert.equal(await page.locator('#account-state').inputValue(),'disabled');
    await page.locator('#account-form button[type=submit]').click();assert.equal((await root.collection('adminAccounts').doc(adminUid).get()).data().state,'active');await accountAsk.locator('[value="1"]').click();
    await page.waitForFunction(()=>document.querySelector('#account-feedback').textContent.includes('Akun Admin tersimpan'));assert.equal(await page.locator('#account-feedback').getAttribute('role'),'status');
    assert.equal((await root.collection('adminAccounts').doc(adminUid).get()).data().state,'disabled');assert.match(await page.locator('.account-row').filter({has:page.locator('[data-uid="'+adminUid+'"]')}).innerText(),/Nonaktif/);
    assert.deepEqual((await root.collection('adminAccounts').get()).docs.filter(d=>d.id!==adminUid).map(d=>[d.id,d.data()]),otherAdmins);
    // Dasbor kehadiran: endpoint nyata dulu (tanpa galat), lalu data fiktif yang disuntikkan untuk keadaan terburuk dan galat.
    await page.goto(origin+'/msa-dashboard.html');await page.waitForSelector('#dash-content:not([aria-busy])');assert.equal(await page.locator('#dashboard-root[aria-busy]').count(),0);assert.deepEqual(await page.locator('#dash-content [role=alert]').allInnerTexts(),[]);await capture('msa-dashboard-nyata');
    if(await page.locator('#dash-school-wrap:not([hidden])').count()){await page.locator('#dash-school').selectOption({index:1});await page.waitForSelector('#dash-content:not([aria-busy])');assert.deepEqual(await page.locator('#dash-content [role=alert]').allInnerTexts(),[]);await capture('msa-dashboard-nyata-sekolah');}
    const summaryRoute='**/api/portal/dispatch/api/stage9b2/attendance-summary*',mockSummary=async(status,body)=>{await page.unroute(summaryRoute).catch(()=>{});await page.route(summaryRoute,r=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(body)}));await page.goto(origin+'/msa-dashboard.html');await page.waitForSelector('#dash-content:not([aria-busy])');};
    const weekly=Array.from({length:26},(_,i)=>({date:new Date(Date.UTC(2026,4,15)+i*7*86400000).toISOString().slice(0,10),present:12+(i*7)%9,total:24}));
    await mockSummary(200,{periodWeeks:26,sessionsCounted:26,notice:null,groups:[
      {groupId:'g1',groupName:'Kelompok 3 dengan Nama yang Sangat Panjang untuk Menguji Pembungkusan Baris',schoolName:'SDN Pacarkeling V',latest:{serviceSessionId:'s1',date:'2026-11-06',state:'completed',present:18,excused:2,absent:1,unmarked:3,total:24},trend:weekly,deltaPresentVsPrevious:-2,averagePresentLast3:19.3},
      {groupId:'g2',groupName:'Kelompok 5',schoolName:'SDN Pacarkeling V',latest:{serviceSessionId:'s2',date:'2026-11-06',state:'draft',present:1,total:1},trend:[],deltaPresentVsPrevious:null,averagePresentLast3:null},
      {groupId:'g3',groupName:'Kelompok Baru',schoolName:'SDN Pacarkeling V',latest:null,trend:[],deltaPresentVsPrevious:null,averagePresentLast3:null}]});
    await page.waitForSelector('#dash-content .dash-tiles');await capture('msa-dashboard');
    // The first school has no attendance: the page opens the next one by itself, but keeps an empty school the user picks.
    const twoSchools=[{id:'sa',name:'SD Fiktif Kosong'},{id:'sb',name:'SD Fiktif Berisi'}],one={date:'2026-11-06',present:2,total:2};
    await page.unroute(summaryRoute);await page.route(summaryRoute,r=>{const id=new URL(r.request().url()).searchParams.get('schoolId');return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({periodWeeks:6,notice:null,schools:twoSchools,sessionsCounted:id==='sb'?1:0,groups:!id?[]:[{groupId:'g-'+id,groupName:'Kelompok Fiktif',schoolName:'SD Fiktif',latest:id==='sb'?{serviceSessionId:'s1',state:'completed',excused:0,absent:0,unmarked:0,...one}:null,trend:id==='sb'?[one]:[],deltaPresentVsPrevious:null,averagePresentLast3:null}]})});});
    await page.goto(origin+'/msa-dashboard.html');await page.waitForSelector('#dash-content .dash-tiles');assert.equal(await page.locator('#dash-school').inputValue(),'sb');assert.equal((await page.locator('.dash-focus__range').innerText()).trim(),'6 Nov 2026');assert.ok(await page.locator('.dash-bar').evaluate(n=>n.getBoundingClientRect().width<=72));
    await page.locator('#dash-school').selectOption('sa');await page.waitForSelector('#dash-content .dash-state');assert.equal(await page.locator('#dash-school').inputValue(),'sa');
    // Tinjauan P7a: tren lebih dari 26 tanggal harus diberi keterangan (ringkasan mencakup seluruh periode).
    const longTrend=Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,3,1)+i*7*86400000).toISOString().slice(0,10),present:10,total:20}));
    await mockSummary(200,{periodWeeks:26,sessionsCounted:30,notice:null,groups:[{groupId:'g1',groupName:'Kelompok Panjang',schoolName:'SDN Pacarkeling V',latest:{serviceSessionId:'s1',date:'2026-11-06',state:'completed',present:10,excused:5,absent:5,unmarked:0,total:20},trend:longTrend,deltaPresentVsPrevious:0,averagePresentLast3:10}]});
    assert.match(await page.locator('#dash-content').innerText(),/26 tanggal terbaru dari 30 tanggal/);
    // Tinjauan P7a: lembar Modul terbuka di ponsel lalu jendela dilebarkan tidak boleh mengunci gulir halaman.
    await page.setViewportSize({width:390,height:900});await page.goto(origin+'/');await page.waitForSelector('#msa-navigation');await page.locator('#modul > summary').click();
    await page.waitForFunction(()=>document.body.style.overflow==='hidden');assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
    const search=page.locator('#modul input[type=search]');
    await search.fill('PERANGKAT');
    assert.deepEqual(await page.locator('#modul a:visible').evaluateAll(nodes=>nodes.map(a=>a.pathname)),['/identity-review.html','/msa-devices.html','/account-recovery.html']);
    await search.fill('menu-tidak-ada');
    assert.equal(await page.locator('#modul [role=status]').isVisible(),true);
    await page.locator('#modul .msa-sheet-head button').click();
    await page.locator('#modul > summary').click();
    assert.equal(await search.inputValue(),'');
    // The sheet focuses its close button on the queued toggle event; moving focus before that lets it steal focus back.
    await page.waitForFunction(()=>document.activeElement?.matches('#modul .msa-sheet-head button'));
    const moduleSummary=page.locator('#modul > summary'),lastModule=page.locator('#modul .msa-nav-panel a').last();
    await lastModule.focus();await page.keyboard.press('Tab');assert.equal(await moduleSummary.evaluate(n=>n===document.activeElement),true);
    await page.keyboard.press('Shift+Tab');assert.equal(await lastModule.evaluate(n=>n===document.activeElement),true);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#modul').open&&document.body.style.overflow==='');assert.equal(await moduleSummary.evaluate(n=>n===document.activeElement),true);
    await moduleSummary.click();await page.waitForFunction(()=>document.body.style.overflow==='hidden');
    // Tapping the scrim above the sheet closes it (27e6188 scrim; old: click on #portal-eyebrow).
    await page.mouse.click(195,20);await page.waitForFunction(()=>!document.querySelector('#modul').open&&document.body.style.overflow==='');
    await moduleSummary.click();await page.waitForFunction(()=>document.body.style.overflow==='hidden');
    await page.setViewportSize({width:1365,height:900});await page.waitForFunction(()=>document.body.style.overflow==='');
    await mockSummary(200,{periodWeeks:6,sessionsCounted:0,notice:null,groups:[]});assert.match(await page.locator('#dash-content').innerText(),/Belum ada absensi pada periode ini/);await capture('msa-dashboard-kosong');
    await mockSummary(403,{error:'Ditolak.'});assert.match(await page.locator('#dash-content').innerText(),/Izin Anda tidak mencakup dasbor kehadiran/);
    await mockSummary(500,{error:'Galat.'});assert.equal(await page.locator('#dash-retry').count(),1);await capture('msa-dashboard-galat');
    await page.unroute(summaryRoute);
    }
    const rotatedPassword=randomBytes(24).toString('base64url');
    const changeOwner=async(next,current)=>{
      nativeCredentials.set(PILOT_USERNAME,{password:next,currentPassword:current});
      await page.goto(origin+'/local-account-setup.html');await page.locator('#setup-form button').click();await page.waitForFunction(()=>document.querySelector('#setup-status').textContent.includes('Kata sandi tersimpan'));
    };
    const verifyDestination=async route=>{
      await page.waitForURL(origin+route);await page.waitForSelector('#msa-navigation');
      if(route==='/msa-devices.html'){
        await page.waitForSelector('#admin-devices[data-state=ready]');assert.ok(await page.locator('#device-school option').count()>1);
      }else if(route==='/msa-dashboard.html'){
        await page.waitForSelector('#dash-content:not([aria-busy])');assert.equal(await page.locator('#dash-content [role=alert]').count(),0);
      }else if(route==='/msa-accounts.html'){
        await page.waitForSelector('#admin-accounts[data-state=ready]');
      }else await page.waitForFunction(route=>{
        const text=id=>document.getElementById(id)?.textContent??'';
        if(route==='/msa-events.html')return text('dashboard-result').startsWith('Jadwal mendatang')&&document.querySelectorAll('#dashboard-content>section').length===3;
        if(route==='/msa-core.html')return text('core-org-name').length>0&&document.querySelectorAll('#core-program option').length>0;
        if(route==='/msa-users.html')return document.querySelector('#msa-list [data-user]')!==null;
        if(route==='/identity-review.html')return document.querySelector('#queue')?.childElementCount>0;
        if(route==='/account-recovery.html')return document.querySelector('#recovery-queue')?.childElementCount>0&&!document.querySelector('#review-workspace').hidden;
        if(route==='/migration-readiness.html')return text('migration-verdict').startsWith('Cutover produksi:')&&text('migration-summary').length>0;
        if(route==='/visual-studio.html')return !document.querySelector('#studio')?.hidden&&text('revision').includes('Revisi slot:');
        throw Error('Missing destination-content assertion: '+route);
      },route);
      assert.equal(new URL(page.url()).origin,origin);assert.equal(await page.locator('input[type=password]:visible,input[type=email]:visible').count(),await page.locator('#account-form input[type=password]:visible,#account-form input[type=email]:visible').count());
      assert.equal(await page.locator('body').getAttribute('data-msa-portal'),'true');
    };
    const auditNavigation=async profile=>{
      const cookieBefore=(await context.cookies()).find(c=>c.name.startsWith('msa_session_'));
      const loginRequests=[];const track=r=>{if(r.url().endsWith('/api/portal/login')||r.url().endsWith('/api/admin/login')||r.url().endsWith('/api/a1/login'))loginRequests.push(new URL(r.url()).pathname);};page.on('request',track);
      try{for(const module of profile.modules){
        const route=module.href;console.log('NAVIGATION '+profile.role+' '+route);
        const checked=async source=>{await verifyDestination(route);navigation.push({role:profile.role,route,source,url:page.url(),origin:new URL(page.url()).origin,contentLoaded:true});};
        await page.goto(origin+'/');await page.waitForSelector('#msa-navigation');await page.locator('#msa-navigation a[href="'+route+'"]').first().click();await checked('navigation');
        if(route===profile.modules[0].href){
          await page.reload();await checked('refresh');await page.locator('#msa-navigation a[href="/"]').click();await page.waitForSelector('#msa-navigation');
          await page.goBack();await checked('back');await page.goForward();await page.waitForSelector('#msa-navigation');
        }
        await page.goto(origin+route);await checked('direct');
      }}finally{page.off('request',track);}
      assert.deepEqual(loginRequests,[]);assert.equal((await api('/api/portal/session')).body.uid,profile.uid);
      const cookieAfter=(await context.cookies()).find(c=>c.name===cookieBefore.name);assert.equal(cookieAfter.value,cookieBefore.value);assert.equal(cookieAfter.httpOnly,true);assert.equal(cookieAfter.sameSite,'Strict');assert.equal(cookieAfter.path,'/api/portal/');
      await writeFile(path.resolve('.emulator-data/msa-portal-qa/navigation.json'),JSON.stringify(navigation,null,2));
    };
    if(run('owner')){
    if(PART)await login(PILOT_USERNAME,password);
    const profile=await api('/api/portal/session');await userScreens();await coreScreens('superadmin');await serviceScreens('superadmin');assert.equal(profile.status,200);assert.equal(profile.body.token,undefined);
    const cookie=(await context.cookies()).find(c=>c.name.startsWith('msa_session_'));assert.equal(cookie.httpOnly,true);assert.equal(cookie.sameSite,'Strict');assert.equal(await page.evaluate(()=>document.cookie.includes('msa_session_')),false);
    assert.equal((await context.cookies(f.options.mentorOrigin+'/')).some(c=>c.name===cookie.name),false);
    await page.setViewportSize({width:1365,height:900});await auditNavigation(profile.body);
    for(const [route,workspace] of [['/msa-events.html','#event-workspace'],['/msa-core.html','#core-workspace'],['/msa-users.html','#msa-management'],['/identity-review.html','#review-workspace'],['/account-recovery.html','#review-workspace'],['/migration-readiness.html','#migration-report'],['/visual-studio.html','#studio'],['/msa-accounts.html','#admin-accounts']]){
      console.log('SESSION NAV '+route);await page.goto(origin+route);assert.equal(await page.locator('input[type=password]:visible').count(),0);await page.waitForSelector(workspace+':not([hidden])');assert.equal((await api('/api/portal/session')).body.uid,owner);
      await page.waitForSelector('#msa-navigation');
      await capture(route.includes('core')?'organizations':route.includes('msa-users')?'users':'rute'+route.replace(/[^a-z0-9]+/gi,'-'));
    }
    // The first request of a page fails, the session is valid: the page keeps a button to try again and no login form.
    for(const [route,request,retry,ready] of [['/account-recovery.html','**/api/a2-4b/queue','#recovery-refresh','#recovery-queue > *'],['/identity-review.html','**/api/a2-2/queue','#refresh','#queue > *'],['/migration-readiness.html','**/api/a2-4c/preflight','#migration-retry','#migration-report:not([hidden])'],['/msa-events.html','**/api/stage9a/organizations','#event-load-retry','#calendar-nav:not([hidden])']]){
      await page.route(request,r=>r.abort('failed'),{times:1});await page.goto(origin+route);await page.locator(retry).waitFor();
      assert.equal(await page.locator('input[type=password]:visible').count(),0);assert.match(await page.locator('#feedback').textContent(),/Koneksi terputus/);assert.equal(await page.locator(ready).count(),0);
      await page.locator(retry).click();await page.locator(ready).first().waitFor();await page.waitForFunction(()=>!document.querySelector('#feedback').textContent.includes('Koneksi terputus'));
    }
    }
    if(run('pic')){
    await changeOwner(rotatedPassword,password);await page.goto(origin+'/');assert.equal((await api('/api/portal/session')).status,401);
    assert.equal((await api('/api/portal/login',{username:PILOT_USERNAME,password})).status,401);await login(PILOT_USERNAME,rotatedPassword);
    await page.goto(origin+'/');await page.waitForSelector('#portal-workspace:not([hidden])');await page.locator('#msa-account > summary').click();await page.locator('#portal-logout').click();await page.locator('dialog.msa-confirm button[value="1"]').click();await page.waitForSelector('#portal-login:not([hidden])');assert.equal((await api('/api/stage8/organizations')).status,401);
    await login(PIC_USERNAME,picPassword);assert.equal(await page.locator('#msa-navigation a[href="/msa-users.html"]').count(),0);assert.equal(await page.locator('#msa-navigation a[href="/migration-readiness.html"]').count(),0);assert.equal(await page.locator('#msa-navigation a[href="/visual-studio.html"]').count(),0);assert.equal((await page.evaluate(async()=>{const {msaFetch}=await import('/msa-session.js');return (await msaFetch('/api/visual/welcome')).status;})),403);await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.startsWith('Jadwal mendatang'));await capture('pic');await emptyDashboard('pic');
    assert.equal((await api('/api/admin/devices/'+device.deviceId+'/revoke',{})).status,403);
    await coreScreens('admin');await serviceScreens('admin');assert.equal(await page.locator('#portal-eyebrow').isHidden(),true,'M3 profile without a single role shows no role label (old: "Admin")');assert.equal(await page.locator('#msa-navigation a[href="/msa-users.html"]').count(),0);
    await page.setViewportSize({width:1365,height:900});await auditNavigation((await api('/api/portal/session')).body);
    for(const route of ['/msa-users.html','/identity-review.html','/migration-readiness.html']){await page.goto(origin+route);await page.waitForURL(origin+'/');await page.waitForSelector('#portal-workspace:not([hidden])');assert.equal(await page.locator('#msa-navigation a[href="'+route+'"]').count(),0);}
    await page.goto(origin+'/msa-events.html#kalender');await page.waitForSelector('#calendar-workspace:not([hidden])');await page.waitForFunction(()=>!document.querySelector('#calendar-result').textContent.includes('Memuat'));await capture('calendar');
    await page.goto(origin+'/msa-events.html#baru');await page.waitForSelector('#event-form:not([hidden])');assert.equal(await page.locator('#draft-name').evaluate(n=>n===document.activeElement),true);await capture('new-service');
    await page.locator('#event-cancel').click();
    await page.setViewportSize({width:390,height:900});await page.goto(origin+'/');await page.waitForSelector('#portal-workspace:not([hidden])');
    await page.locator('#modul summary').click();assert.equal(await page.locator('#msa-navigation a[href="/msa-core.html"]').isVisible(),true);
    await page.screenshot({path:path.join(screenshots,'module-menu-390.png')});await page.locator('#msa-navigation a[href="/msa-core.html"]').focus();assert.equal(await page.locator('#msa-navigation a[href="/msa-core.html"]').evaluate(n=>n===document.activeElement),true);await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('#msa-navigation a[href="/msa-core.html"]').evaluate(n=>getComputedStyle(n).transitionDuration),'0s');await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('#modul summary').click();
    await page.waitForFunction(()=>document.querySelector('#portal-schedule a[href*="event="]'));
    // By ID: before 09:00 WIB today's fixture services are still upcoming and come first.
    await page.locator('#portal-schedule a[href*="event=fictional-pic-upcoming"]').first().click();await page.waitForSelector('#calendar-detail:not([hidden])');assert.equal(await page.locator('#calendar-detail h2').textContent(),'Pelayanan PIC Fiktif');assert.equal(await page.locator('#calendar-publish').count(),0);
    const catalog=await api('/api/stage9a/organizations');assert.deepEqual(catalog.body.organizations.map(o=>o.id),['fictional-abc-movement']);assert.ok(!catalog.body.organizations[0].permissions.includes('events:publish'));assert.ok(!catalog.body.organizations[0].permissions.includes('events:cancel'));
    for(const route of ['/api/a1/accounts','/api/a2-4c/preflight','/api/stage9a/organizations/fictional-yayasan-abc/options'])assert.equal((await api(route)).status,403);
    const options=await api('/api/stage9a/organizations/fictional-abc-movement/options');
    // Resolve the exact membership from server fixture data, never a role label.
    const membership=(await root.collection('msaCoreMemberships').where('uid','==',pic).get()).docs[0].id;
    assert.ok(options.body.pics.some(p=>p.id===membership));
    const draftId='fictional-pic-browser-draft',control={requestId:randomUUID()};
    const draft={...control,expectedRevision:0,reason:'Draf fiktif dari PIC dengan grant eksplisit',confirmed:true,name:'Draf PIC Browser',startDate:new Date(Date.now()+2*86400000).toISOString().slice(0,10),startTime:'09:00',timezone:'Asia/Jakarta',venue:'Aula Fiktif',programId:null,picMembershipId:membership};
    assert.equal((await api('/api/stage9a/organizations/fictional-abc-movement/events/'+draftId,draft)).status,200);
    assert.equal((await api('/api/stage9b1/organizations/fictional-abc-movement/events/'+draftId+'/publish',{requestId:randomUUID(),expectedRevision:1,reason:'Percobaan publish PIC tanpa grant',confirmed:true})).status,403);
    await page.goto(origin+'/msa-events.html');await page.waitForFunction(()=>document.querySelector('#dashboard-result').textContent.startsWith('Jadwal mendatang'));await page.locator('#draft-show').click();await page.waitForSelector('[data-event="'+draftId+'"]');await page.locator('[data-event="'+draftId+'"]').click();await page.waitForSelector('#event-edit');await page.locator('#event-edit').click();await page.waitForSelector('#event-form:not([hidden])');await capture('phase3-admin-edit');
    await page.locator('#draft-name').fill('');await page.locator('#event-save').click();
    assert.equal(await page.locator('#draft-name').getAttribute('aria-invalid'),'true');assert.equal(await page.locator('#draft-name-error').isVisible(),true);assert.equal(await page.locator('#draft-name-error').textContent(),'Nama pelayanan wajib diisi.');assert.equal(await page.locator('#event-form').evaluate(n=>n.noValidate),true);assert.match(await page.locator('#draft-name').getAttribute('aria-describedby'),/draft-name-error/);assert.equal(await page.evaluate(()=>document.activeElement.id),'draft-name');assert.match(await page.locator('#feedback').textContent(),/Nama pelayanan/);assert.equal(await page.locator('#event-form').isVisible(),true);
    await page.locator('#draft-name').fill(draft.name);assert.equal(await page.locator('#draft-name-error').count(),0);
    await page.locator('#draft-venue').fill('Aula Uji Diperbarui');await page.locator('#event-save').click();await page.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('tersimpan'));assert.match(await page.locator('#event-detail').textContent(),/Aula Uji Diperbarui/);assert.equal(await page.locator('#feedback').isVisible(),true);assert.equal(await page.locator('#feedback').getAttribute('role'),'status');assert.equal((await api('/api/stage9a/organizations/fictional-abc-movement/events/'+draftId)).body.event.venue,'Aula Uji Diperbarui');
    await page.goto(origin+'/msa-events.html');await page.waitForFunction(()=>document.querySelector('#dashboard-result').textContent.startsWith('Jadwal mendatang'));await page.waitForSelector('[data-dashboard-event="fictional-pic-upcoming"]');await capture('pic-services');
    await page.reload();await page.waitForSelector('#event-workspace:not([hidden])');assert.equal((await api('/api/portal/session')).body.uid,pic);assert.ok((await api('/api/stage9b2/dashboard')).body.assigned?.length>0);
    await root.collection('adminAccounts').doc(pic).update({state:'disabled',revision:2});assert.equal((await api('/api/portal/session')).status,401);assert.equal((await api('/api/stage9a/organizations')).status,401);
    await page.goto(origin+'/msa-core.html');await page.waitForURL(origin+'/');await page.waitForSelector('#portal-welcome:not([hidden])');
    const mentorPage=await context.newPage();mentorPage.on('pageerror',e=>errors.push(e.message));await mentorPage.goto(f.options.mentorOrigin+'/');await mentorPage.waitForSelector('#account-username');
    assert.equal(await mentorPage.locator('.pilot-nav').count(),0);assert.equal(await mentorPage.locator('#account-login h1').textContent(),'ABC Ministry Service App');assert.equal(await mentorPage.locator('#account-navigation').isVisible(),false);assert.equal(await mentorPage.locator('a[href*="msa-users.html"]').count(),0);await capture('mentor-login',mentorPage);await mentorPage.close();
    // UI-only empty-profile case. This stub gives no server admission/grants;
    // all actual cookie, role and device boundaries above use the real emulator.
    await page.route('**/api/portal/session',route=>route.fulfill({status:200,json:{uid:'fictional-moduleless',username:'fictional-mentor',role:'volunteer',modules:[],expiresAt:Date.now()+60000}}));
    await page.goto(origin+'/');await page.waitForSelector('#portal-personal:not([hidden])');assert.equal(await page.locator('#portal-personal a').getAttribute('href'),f.options.mentorOrigin+'/');assert.equal(await page.locator('#msa-navigation .msa-nav-group a').count(),0);assert.equal(await page.locator('#msa-navigation a[href="/msa-users.html"]').count(),0);
    }
    assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>/token|password|session/i.test(k))),false);assert.ok(messages.every(s=>!s.includes(password)&&!s.includes(picPassword)&&!s.includes(rotatedPassword)));
    console.log('PASS unified MSA portal screenshots: '+screenshots);
  }catch(error){firstError=error;throw error;}finally{await browser?.close();await stopPilot({log:()=>{}});await running.catch(error=>{if(!firstError)throw error;});await waitFor(async()=>!(await Promise.all(PILOT_PORTS.map(portOccupied))).some(Boolean),{timeout:10000});}
});

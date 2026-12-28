import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {PassThrough} from 'node:stream';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {runPilot,stopPilot,PILOT_USERNAME,PIC_USERNAME,PILOT_PORTS} from '../local-auth-pilot.mjs';
import {portOccupied,waitFor} from '../local-demo.mjs';
import {fixtureNativeDialog} from './fixtures/msa-native-dialog.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// M1 UI: pemilih organisasi (1E) dan halaman "Akses efektif" (1D). Memakai pilot portal dengan ABC_MSA_AUTHZ=1 di namespace test-*;
// data fiktif saja. Tes portal lama (tanpa flag) tidak diubah dan tetap menjadi bukti "flag mati = tampilan tidak berubah".
test('M1 UI: kapsul organisasi, lembar pilih, header konteks, organisasi dicabut, halaman Akses efektif dan penolakan non-Superadmin',{timeout:900000},async()=>{
  const previousFlag=process.env.ABC_MSA_AUTHZ;process.env.ABC_MSA_AUTHZ='1';
  const password=randomBytes(24).toString('base64url'),picPassword=randomBytes(24).toString('base64url'),opened=[];
  const nativeCredentials=new Map([[PILOT_USERNAME,{password}],[PIC_USERNAME,{password:picPassword}]]);
  const input=new PassThrough();let ready,reject;const prepared=new Promise((resolve,fail)=>{ready=resolve;reject=fail;});
  const running=runPilot({unified:true,input,output:new PassThrough(),setupPrompt:options=>fixtureNativeDialog({...options,...nativeCredentials.get(options.username)}),open:async options=>opened.push(options.adminOrigin+'/'),log:()=>{},onReady:ready});running.then(()=>reject(Error('MSA belum siap')),reject);
  let browser;
  try{
    const f=await prepared,origin=f.options.adminOrigin,root=f.context.root;
    const owner=(await root.collection('msaUsernames').doc(PILOT_USERNAME).get()).data().uid;
    const fixtureUsername='user-qa-'+randomUUID().slice(0,8),fixturePassword=randomBytes(24).toString('base64url');
    const fixtureAccount=await f.resources.auths[0].a1.accounts.provisionFixture({fictional:true,requestId:randomUUID(),username:fixtureUsername,fullName:'Pengguna Uji Fiktif',password:fixturePassword,phone:'081234567890'});
    await root.collection('msaAccounts').doc(fixtureAccount.uid).update({state:'active',identity:{state:'verified',actorUid:owner,verifiedAt:Date.now(),method:'fictional-fixture'},eligibleRoles:['pic','admin','volunteer','superadmin']});
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const context=await browser.newContext({locale:'id-ID',viewport:{width:390,height:900}}),page=await context.newPage();
    const errors=[],accessRequests=[],dispatchHeaders=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{const url=r.url();if(url.includes('/api/portal/access/'))accessRequests.push(url);if(url.includes('/api/portal/dispatch/'))dispatchHeaders.push(r.headers()['x-msa-organization']);});
    const screenshots=path.resolve('.emulator-data/msa-access-qa/screenshots');await mkdir(screenshots,{recursive:true});
    const capture=async name=>{
      for(const width of [360,390,768,1365]){
        await page.setViewportSize({width,height:900});await page.waitForTimeout(400);
        const hideNav=await page.addStyleTag({content:'#msa-navigation{display:none!important}'});
        await page.screenshot({path:path.join(screenshots,name+'-'+width+'.png'),fullPage:true});await hideNav.evaluate(n=>n.remove());
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' overflow horizontal pada '+width);
        assert.deepEqual(await page.locator('button:visible,a:visible,summary:visible').evaluateAll(nodes=>nodes.filter(n=>!n.closest('#msa-navigation')&&n.getBoundingClientRect().height<44).map(n=>({text:n.textContent,height:n.getBoundingClientRect().height}))),[],name+' target sentuh <44 px pada '+width);
      }
      await page.setViewportSize({width:390,height:900});
    };
    const api=async(route,body)=>page.evaluate(async({route,body})=>{const {msaFetch}=await import('/msa-session.js');const r=await msaFetch(route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};},{route,body});
    const login=async(username,value)=>{await page.goto(origin+'/#masuk');await page.locator('#portal-username').fill(username);await page.locator('#portal-password').fill(value);await page.locator('#portal-login button[type=submit]').click();await page.waitForSelector('#portal-workspace:not([hidden])');};
    for(const username of [PILOT_USERNAME,PIC_USERNAME]){
      await page.goto(origin+'/local-account-setup.html');await page.locator('#setup-username').selectOption(username);await page.locator('#setup-form button').click();
      await page.waitForFunction(()=>document.querySelector('#setup-status').textContent.includes('Kata sandi tersimpan'));
    }

    // 1. Superadmin: profil memuat organizations + role; kapsul, kartu Beranda, akun tanpa teks peran ganda.
    await login(PILOT_USERNAME,password);
    const profile=(await api('/api/portal/session')).body;
    // The pilot runs as one organization (18 Dec 2026; old: the seed had to have 2 or more): static capsule, no switcher.
    assert.equal(profile.organizations?.length,1,'Pilot harus punya tepat satu organisasi');assert.equal(profile.role,'superadmin');
    const first=profile.organizations[0],other={...first,id:'fictional-organisasi-kedua',name:'Organisasi Kedua Fiktif'},orgs=[first,other];
    await page.goto(origin+'/');await page.waitForSelector('#portal-org .msa-org-card');
    assert.equal(await page.locator('#msa-org button.msa-org-trigger').count(),0);assert.equal(await page.locator('#msa-org .msa-org-name').textContent(),first.name);
    // The switcher stays in the app for accounts with more organizations. Parts 1-4 add a fictional second one in the browser only:
    // the server knows only the first, so its requests are forwarded under the first ID while the page's own header is asserted.
    const profileUrl='**/api/portal/session',dispatchUrl='**/api/portal/dispatch/**';
    await page.route(profileUrl,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({response,json:Array.isArray(body.organizations)?{...body,organizations:orgs}:body});});
    await page.route(dispatchUrl,route=>{const headers=route.request().headers();return route.continue({headers:headers['x-msa-organization']===other.id?{...headers,'x-msa-organization':first.id}:headers});});
    dispatchHeaders.length=0;
    await page.goto(origin+'/');await page.waitForSelector('#msa-org button.msa-org-trigger');
    const trigger=page.locator('#msa-org button.msa-org-trigger');
    assert.equal(await trigger.getAttribute('aria-label'),'Organisasi aktif: '+first.name+'. Ganti organisasi');
    assert.match(await page.locator('#msa-org .msa-org-pill').textContent(),/Superadmin/);
    assert.equal(await page.locator('#portal-eyebrow').textContent(),'Superadmin');
    await page.waitForSelector('#portal-org .msa-org-card');
    const card=await page.locator('#portal-org').innerText();assert.match(card,/Organisasi aktif/);assert.match(card,/Penugasan aktif/);assert.match(card,/\d+ modul aktif/);assert.doesNotMatch(card,/Modul aktif di organisasi ini/);assert.doesNotMatch(card,/absolut/i);
    await page.waitForFunction(()=>document.querySelector('#portal-service-state').textContent.startsWith('Jadwal mendatang'));
    assert.ok(dispatchHeaders.length>0&&dispatchHeaders.every(h=>h===first.id),'header X-MSA-Organization wajib pada permintaan portal');
    await capture('org-beranda-superadmin');

    // 2. Lembar pilih: fokus, Tab terkurung, Escape, klik luar, kunci gulir, pelepasan saat dilebarkan.
    const sheet=page.locator('#msa-org-sheet'),rows=page.locator('#msa-org-sheet [role=radio]');
    await trigger.click();await sheet.waitFor({state:'visible'});
    assert.equal(await sheet.getAttribute('role'),'dialog');assert.equal(await sheet.getAttribute('aria-modal'),'true');assert.equal(await page.locator('#msa-org-sheet [role=radiogroup]').count(),1);
    assert.equal(await rows.count(),orgs.length);assert.equal(await page.locator('#msa-org-sheet [role=radio][aria-checked=true]').count(),1);
    assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
    assert.equal(await page.locator('#msa-org-sheet [aria-checked=true]').evaluate(n=>n===document.activeElement),true);
    assert.deepEqual(await rows.evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().height<64).length),0);
    const lastRow=rows.last(),firstRow=rows.first();
    await lastRow.focus();await page.keyboard.press('Tab');assert.equal(await firstRow.evaluate(n=>n===document.activeElement),true);
    await page.keyboard.press('Shift+Tab');assert.equal(await lastRow.evaluate(n=>n===document.activeElement),true);
    await capture('org-sheet');
    await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
    assert.equal(await trigger.evaluate(n=>n===document.activeElement),true);assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    await trigger.click();await sheet.waitFor({state:'visible'});await page.mouse.click(195,150);await sheet.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    await trigger.click();await page.waitForFunction(()=>document.body.style.overflow==='hidden');await page.setViewportSize({width:1365,height:900});await page.waitForFunction(()=>document.body.style.overflow==='');
    assert.equal(await sheet.isVisible(),true);await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});await page.setViewportSize({width:390,height:900});

    // 3. Ganti organisasi: tanpa tombol Simpan, halaman dimuat ulang dan header berganti.
    // The address of a service belongs to the organization that is left, so it does not go along.
    await page.evaluate(()=>history.replaceState(null,'','/#organization=org-lama&event=layanan-lama'));
    await trigger.click();await sheet.waitFor({state:'visible'});
    const request=page.waitForRequest(r=>r.url().includes('/api/portal/dispatch/api/stage9b2/dashboard')&&r.headers()['x-msa-organization']===other.id);
    await page.locator('#msa-org-sheet [data-org="'+other.id+'"]').click();await request;
    await page.waitForSelector('#portal-org .msa-org-card');
    assert.equal(await page.locator('#msa-org button.msa-org-trigger').getAttribute('aria-label'),'Organisasi aktif: '+other.name+'. Ganti organisasi');
    assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('msa-org:'))),true);assert.equal(page.url(),origin+'/');
    // A new service starts in the active organization, not in the first one of the list.
    const orgList='**/api/portal/dispatch/api/stage9a/organizations',orgOther=orgList+'/'+other.id+'/**',known=route=>({...route.request().headers(),'x-msa-organization':first.id});
    await page.route(orgOther,route=>route.continue({url:route.request().url().replace(other.id,first.id),headers:known(route)}));
    await page.route(orgList,async route=>{const response=await route.fetch({headers:known(route)}),body=await response.json(),own=body.organizations.find(o=>o.id===first.id);await route.fulfill({response,json:{...body,organizations:[own,{...own,id:other.id,name:other.name}]}});});
    await page.goto(origin+'/msa-events.html#baru');await page.waitForSelector('#event-form:not([hidden])');
    assert.deepEqual([await page.locator('#event-org').inputValue(),await page.locator('#draft-org').inputValue()],[other.id,other.name]);await page.unroute(orgList);await page.unroute(orgOther);

    // 4. Organisasi dicabut (403 + code): isi dikosongkan, lembar wajib-pilih tidak dapat ditutup, memilih organisasi memulihkan halaman.
    const dashboard='**/api/portal/dispatch/api/stage9b2/dashboard';
    await page.route(dashboard,route=>route.fulfill({status:403,json:{error:'Akses ke organisasi ini berakhir.',code:'organization-revoked'}}));
    await page.goto(origin+'/');await sheet.waitFor({state:'visible'});
    assert.match(await page.locator('#msa-org-sheet .msa-org-note').textContent(),/^Akses ke .+ berakhir\. Pilih organisasi lain\.$/);
    assert.equal(await page.locator('#msa-org-sheet .msa-org-note').getAttribute('role'),'alert');assert.equal(await page.locator('#msa-main').isHidden(),true);
    await page.keyboard.press('Escape');assert.equal(await sheet.isVisible(),true);await page.mouse.click(195,150);assert.equal(await sheet.isVisible(),true);
    await capture('org-revoked');
    await page.unroute(dashboard);await page.locator('#msa-org-sheet [data-org="'+first.id+'"]').click();
    await page.waitForSelector('#portal-org .msa-org-card');await sheet.waitFor({state:'hidden'});assert.equal(await page.locator('#msa-main').isVisible(),true);
    // The last organization is revoked: nothing to choose, so the sheet offers the way to Beranda.
    await page.unroute(profileUrl);let none=false;await page.route(profileUrl,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({response,json:Array.isArray(body.organizations)?{...body,organizations:none?[]:[first]}:body});});
    await page.route(dashboard,route=>{none=true;return route.fulfill({status:403,json:{error:'Akses ke organisasi ini berakhir.',code:'organization-revoked'}});});
    await page.goto(origin+'/');await sheet.waitFor({state:'visible'});assert.match(await page.locator('#msa-org-sheet .msa-org-note').textContent(),/^Akses ke .+ berakhir\.$/);
    await page.locator('#msa-org-sheet').getByRole('link',{name:'Ke Beranda',exact:true}).click();await page.waitForSelector('#portal-workspace:not([hidden])');await page.waitForFunction(()=>!document.querySelector('#msa-main').hidden);await page.unroute(dashboard);
    await page.unroute(profileUrl);await page.unroute(dispatchUrl);

    // 5. Halaman Akses efektif: cari akun → organisasi → keputusan (ikon + teks), alasan, tanpa kontrol ubah.
    accessRequests.length=0;
    await page.goto(origin+'/msa-access.html');await page.waitForSelector('#acc-search');
    assert.equal(await page.locator('h1').textContent(),'Akses efektif');assert.match(await page.locator('.acc-title p').textContent(),/Baca saja · khusus Superadmin/);assert.match(await page.locator('.acc-pill').first().textContent(),/Melihat sebagai Superadmin/);
    await page.locator('#acc-q').fill('P');await page.locator('#acc-search button[type=submit]').click();
    assert.match(await page.locator('#acc-accounts').textContent(),/minimal 2 huruf/i);assert.equal(accessRequests.length,0);
    await page.locator('#acc-q').fill('Pengguna Uji');await page.locator('[data-category=""]').click();await page.locator('#acc-search button[type=submit]').click();
    await page.waitForSelector('[data-account="'+fixtureAccount.uid+'"]');await capture('access-langkah1');
    await page.locator('[data-account="'+fixtureAccount.uid+'"]').click();
    await page.waitForFunction(()=>document.querySelector('#msa-access-page [data-step]')?.dataset.step==='2'||document.querySelector('#acc-result .acc-card'));
    if(await page.locator('#acc-orgs .acc-org').first().isVisible())await page.locator('#acc-orgs .acc-org').first().click();
    await page.waitForSelector('#acc-result .acc-card');
    assert.ok(accessRequests.some(u=>u.includes('/api/portal/access/accounts/'+fixtureAccount.uid+'/organizations/')));
    assert.match(await page.locator('#acc-result .acc-counts').innerText(),/\d+ diizinkan[\s\S]*\d+ ditolak/);
    const decisions=page.locator('#acc-result .acc-cards .acc-decision');assert.ok(await decisions.count()>0);
    assert.ok(await decisions.evaluateAll(nodes=>nodes.every(n=>n.querySelector('svg')&&/Diizinkan|Ditolak/.test(n.textContent))),'keputusan wajib ikon + teks');
    // "Pilih akun lain" and Back both return to the account list and keep it.
    const accountButton=page.locator('[data-account="'+fixtureAccount.uid+'"]'),openAccess=async()=>{await accountButton.click();await page.waitForFunction(()=>document.querySelector('#msa-access-page [data-step]').dataset.step!=='1');if(await page.locator('#acc-orgs .acc-org').first().isVisible())await page.locator('#acc-orgs .acc-org').first().click();await page.waitForSelector('#acc-result .acc-card');};
    await page.locator('#acc-result .acc-again').click();await accountButton.waitFor();await openAccess();
    for(let i=0;i<3&&!await accountButton.isVisible();i++){const step=await page.locator('#msa-access-page [data-step]').first().getAttribute('data-step');await page.evaluate(()=>history.back());await page.waitForFunction(s=>document.querySelector('#msa-access-page [data-step]').dataset.step<s,step);}
    assert.equal(new URL(page.url()).pathname,'/msa-access.html');await openAccess();
    // Categories start closed on phones (old: open); 71 permissions made a very long page.
    await page.locator('#acc-result .acc-cards summary').first().click();
    const reasonButton=page.locator('#acc-result .acc-cards .acc-reason-btn').first();
    if(await reasonButton.count()){assert.equal(await reasonButton.getAttribute('aria-expanded'),'false');await reasonButton.click();assert.equal(await reasonButton.getAttribute('aria-expanded'),'true');assert.ok((await page.locator('#'+await reasonButton.getAttribute('aria-controls')).textContent()).length>0);}
    assert.equal(await page.locator('#acc-result button:visible').filter({hasText:/^(Ubah|Simpan|Edit)/}).count(),0);assert.equal(await page.locator('#acc-result .fa-pencil,#acc-result [href*="pencil"]').count(),0);
    assert.equal(await page.locator('#acc-result .acc-history button').isDisabled(),true);assert.match(await page.locator('#acc-result .acc-history').innerText(),/Belum tersedia/);
    assert.doesNotMatch(await page.locator('#acc-result').innerText(),/Superadmin absolut/);
    await capture('access-hasil');
    await page.setViewportSize({width:1365,height:900});
    assert.equal(await page.locator('.acc-table').isVisible(),true);assert.equal(await page.locator('.acc-cards').isVisible(),false);
    assert.deepEqual(await page.locator('.acc-table th[scope=col]').allInnerTexts(),['Izin','Keputusan','Alasan']);
    await page.locator('[data-filter=denied]').click();assert.equal(await page.locator('.acc-table .acc-decision--ok').count(),0);assert.equal(await page.evaluate(()=>document.activeElement.dataset.filter),'denied','focus stays on the pressed filter');await page.locator('[data-filter=all]').click();
    await page.setViewportSize({width:390,height:900});

    // 6. PIC (non-Superadmin): tanpa role di UI, kapsul statis bila satu organisasi, halaman akses ditolak tanpa permintaan data.
    await api('/api/portal/logout',{});await page.goto(origin+'/');await login(PIC_USERNAME,picPassword);
    const picProfile=(await api('/api/portal/session')).body;assert.equal(picProfile.role,undefined);assert.ok(Array.isArray(picProfile.organizations));
    await page.goto(origin+'/');await page.waitForSelector('#msa-org');
    assert.equal(await page.locator('#portal-eyebrow').isVisible(),false);
    await page.locator('#msa-account > summary').click();assert.doesNotMatch(await page.locator('#msa-account .msa-account-line').textContent(),/Admin|Superadmin|Mentor/);assert.match(await page.locator('#msa-account .msa-account-line').textContent(),/^@/);await page.locator('#msa-account > summary').click();
    if(picProfile.organizations.length===1){assert.equal(await page.locator('#msa-org button.msa-org-trigger').count(),0);assert.match(await page.locator('#msa-org .msa-org-trigger').textContent(),new RegExp(picProfile.organizations[0].name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));}
    accessRequests.length=0;
    await page.goto(origin+'/msa-access.html');await page.waitForSelector('.acc-denied');
    assert.match(await page.locator('.acc-denied').innerText(),/Halaman ini khusus Superadmin/);assert.match(await page.locator('.acc-denied').innerText(),/Tidak ada data akun yang ditampilkan/);assert.equal(accessRequests.length,0);assert.equal(await page.locator('#acc-search').count(),0);
    assert.equal((await api('/api/portal/access/accounts?q=ab')).status,403);
    await capture('access-ditolak');

    // 7. Kapsul saat daftar organisasi dimuat dan saat jaringan gagal. Hanya halaman yang memakai resumeMsaSession (bukan '/'); petunjuk organisasi ada di sessionStorage sesi ini.
    const sessionUrl='**/api/portal/session';let hold;const gate=new Promise(r=>{hold=r;});
    await page.route(sessionUrl,async route=>{await gate;await route.continue();});
    await page.goto(origin+'/msa-access.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('#msa-org [aria-busy=true]');
    assert.equal((await page.locator('#msa-org .msa-org-name').textContent()).trim(),'Memuat organisasi…');assert.equal(await page.locator('#msa-org [role=status]').count(),1);
    hold();await page.waitForSelector('#msa-org .msa-org-trigger:not([aria-busy])');assert.equal(await page.locator('#msa-org [aria-busy=true]').count(),0);
    await page.unroute(sessionUrl);
    await page.route(sessionUrl,route=>route.abort());
    await page.goto(origin+'/msa-access.html',{waitUntil:'domcontentloaded'});await page.waitForSelector('#msa-org [role=alert]');
    assert.equal((await page.locator('#msa-org .msa-org-name').textContent()).trim(),'Daftar organisasi gagal dimuat');
    assert.match(await page.locator('#msa-org [role=alert]').textContent(),/Periksa sambungan internet, lalu coba lagi\. Tidak ada data yang berubah\./);
    assert.equal(new URL(page.url()).pathname,'/msa-access.html','galat jaringan tidak mengalihkan halaman');
    const retry=page.locator('#msa-org button',{hasText:'Coba lagi'});assert.ok((await retry.boundingBox()).height>=47.5,'Coba lagi <48 px');
    await capture('org-galat-jaringan');
    await page.unroute(sessionUrl);await retry.click();await page.waitForSelector('#msa-org-error',{state:'detached'});await page.waitForSelector('#msa-org .msa-org-trigger');assert.equal(await page.locator('#msa-org-error').count(),0);await page.waitForLoadState('networkidle');
    assert.deepEqual(errors,[]);
    console.log('PASS M1 UI screenshots: '+screenshots);
  }finally{
    if(previousFlag===undefined)delete process.env.ABC_MSA_AUTHZ;else process.env.ABC_MSA_AUTHZ=previousFlag;
    await browser?.close();await stopPilot({log:()=>{}});await running;await waitFor(async()=>!(await Promise.all(PILOT_PORTS.map(portOccupied))).some(Boolean),{timeout:10000});
  }
});

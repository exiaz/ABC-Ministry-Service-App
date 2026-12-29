import test from 'node:test';
import {checkLargeText} from '../fixtures/msa-large-text.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {msaFixture} from './msa-a1-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

test('A1 Chrome real emulator: scoped promotion/revoke confirmations, search, responsive layout and protected routes',{timeout:120000},async t=>{
  const f=await msaFixture(t),user=await f.enroll({username:'ui.fiktif'}),browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'id-ID'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const login=async(name,password,mode='legacy')=>{await page.locator('#msa-mode').selectOption(mode);await page.locator('#msa-name').fill(name);await page.locator('#msa-password').fill(password);await page.locator('#msa-login-form button').click();};
    await page.goto(f.base+'/msa-users.html');assert.equal(await page.locator('#msa-management').isVisible(),false);
    const denied=await page.evaluate(async()=>{localStorage.setItem('role','superadmin');return (await fetch('/api/a1/accounts')).status;});assert.equal(denied,401);
    // The list part stays hidden until its first answer, so the wait is announced above it.
    let release;const held=new Promise(r=>{release=r;});await page.route('**/api/a1/accounts?*',async r=>{await held;await r.fallback();},{times:1});
    await login(f.email,f.password);await page.locator('#msa-feedback',{hasText:'Memuat daftar pengguna…'}).waitFor();release();await page.waitForSelector('[data-user]');assert.doesNotMatch(await page.locator('#msa-feedback').innerText(),/Memuat/);assert.equal(await page.locator('#msa-password').inputValue(),'');
    await page.locator('[data-user]').click();assert.equal(await page.locator('#msa-detail').evaluate(n=>n===document.activeElement),true);
    await checkLargeText(page,320,'#msa-kind,#msa-grant-state');
    await page.locator('#msa-user-org').selectOption('org-a');await page.locator('#msa-program').selectOption('program-org-a');await page.locator('#msa-reason').fill('Penugasan PIC fiktif melalui antarmuka');
    await page.locator('#msa-change button').click();await page.waitForSelector('#msa-confirm[open]');assert.equal(await page.locator('#msa-cancel').evaluate(n=>n===document.activeElement),true);
    await page.locator('#msa-cancel').click();assert.equal(await page.locator('#msa-change button').evaluate(n=>n===document.activeElement),true);assert.equal((await f.root.collection('msaAccounts').doc(user.uid).get()).data().roles.length,0);
    const attempts=[];await page.route('**/api/a1/accounts/*/change',async route=>{attempts.push(route.request().postDataJSON());const response=await route.fetch();if(attempts.length===1)await route.abort('failed');else await route.fulfill({response});});
    await page.locator('#msa-change button').click();await page.locator('#msa-apply').click();await page.waitForFunction(()=>document.querySelector('#msa-confirm-feedback').textContent.includes('Koneksi'));assert.equal(await page.locator('#msa-confirm').evaluate(n=>n.open),true);await page.locator('#msa-apply').click();await page.waitForFunction(()=>document.querySelector('#msa-feedback').textContent.includes('Perubahan tersimpan'));assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);await page.unroute('**/api/a1/accounts/*/change');
    // The status and role filters are folded on phones (23 Dec 2026; old: always open).
    await page.locator('#msa-filter-details').evaluate(n=>{n.open=true;});await page.locator('#msa-role-filter').selectOption('pic');await page.locator('#msa-state-filter').selectOption('suspended');await page.locator('#msa-search button').click();await page.waitForFunction(()=>document.querySelector('#msa-list').textContent.includes('Tidak ada akun'));
    await page.locator('#msa-state-filter').selectOption('active');await page.locator('#msa-search button').click();await page.waitForSelector('[data-user]');await page.locator('#msa-role-filter').selectOption('');await page.locator('#msa-state-filter').selectOption('');await page.locator('#msa-search button').click();await page.waitForSelector('[data-user]');await page.locator('[data-user]').click();
    assert.equal((await f.root.collection('msaAccounts').doc(user.uid).get()).data().roles[0].scope.programId,'program-org-a');
    // Another trusted actor changes the same fictional account after the UI read.
    assert.equal((await f.change(user.uid,{expectedRevision:2,role:'admin',scope:{organizationId:'org-a'},status:'active'})).status,200);
    await page.locator('#msa-reason').fill('Perubahan lama harus ditinjau kembali');await page.locator('#msa-change button').click();await page.locator('#msa-apply').click();
    await page.waitForFunction(()=>document.querySelector('#msa-confirm-feedback').textContent.includes('muat ulang'));assert.equal(await page.locator('#msa-confirm-feedback').evaluate(n=>n===document.activeElement),true);assert.equal(await page.locator('#msa-reason').inputValue(),'Perubahan lama harus ditinjau kembali');await page.locator('#msa-cancel').click();
    await mkdir('screenshots',{recursive:true});for(const width of [360,390,768,1365]){
      await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const inputs=await page.locator('#msa-change input,#msa-change select,#msa-change textarea').evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,font:parseFloat(getComputedStyle(n).fontSize)})));assert.ok(inputs.filter(n=>n.height>0).every(n=>n.height>=44&&n.font>=16));
      await page.screenshot({path:'screenshots/msa-a1-users-'+width+'.png',fullPage:true});
    }
    await page.locator('[data-user]').click();await page.waitForSelector('dialog.msa-confirm[open]');await page.locator('dialog.msa-confirm[open]').getByRole('button',{name:'Batal',exact:true}).click();await page.locator('dialog.msa-confirm[open]').waitFor({state:'detached'});assert.equal(await page.locator('#msa-reason').inputValue(),'Perubahan lama harus ditinjau kembali');
    await Promise.all([page.waitForResponse(r=>r.url().includes('/api/a1/accounts?')),page.locator('#msa-search button').click()]);await page.waitForSelector('[data-user]');assert.equal(await page.locator('#msa-reason').inputValue(),'Perubahan lama harus ditinjau kembali');
    await page.locator('#msa-query').fill('no-such-user');await page.locator('#msa-search button').click();await page.waitForFunction(()=>document.querySelector('#msa-list').textContent.includes('Tidak ada akun'));
    assert.equal(await page.locator('#msa-reason').inputValue(),'Perubahan lama harus ditinjau kembali');
    // A screen reader hears one sentence, not every account of the list.
    await page.locator('#msa-announce',{hasText:/^Tidak ada hasil$/}).waitFor({state:'attached'});assert.equal(await page.locator('#msa-list[aria-live]').count(),0);
    // A list that fails to load keeps the open form as well.
    await page.route('**/api/a1/accounts?*',r=>r.abort(),{times:1});await page.locator('#msa-search button').click();await page.locator('#msa-list',{hasText:'belum dapat dimuat'}).waitFor();assert.equal(await page.locator('#msa-reason').inputValue(),'Perubahan lama harus ditinjau kembali');
    // Clear the reason first because clicking [data-user] now asks to discard typed text (old: opened directly → new: asks first).
    await page.locator('#msa-reason').fill('');
    await page.locator('#msa-query').fill(user.username);await page.locator('#msa-search button').click();await page.waitForSelector('[data-user]');await page.locator('[data-user]').click();
    await page.getByRole('listitem').filter({hasText:'Program program-org-a'}).locator('[data-grant]').click();await page.locator('#msa-reason').fill('Pencabutan PIC fiktif melalui antarmuka');await page.locator('#msa-change button').click();await page.locator('#msa-apply').click();
    await page.waitForFunction(()=>document.querySelector('#msa-detail').textContent.includes('Dicabut'));
    await page.locator('#msa-audit').click();await page.waitForSelector('#msa-history article');const audit=await page.locator('#msa-history').innerText();assert.match(audit,/Pencabutan PIC fiktif/);
    // Names and words (26 Dec 2026; old: account IDs and raw JSON).
    assert.match(audit,/Oleh: Superadmin/);assert.match(audit,new RegExp('Akun: .*@'+user.username));assert.match(audit,/Peran aktif: dari .+ menjadi /);assert.doesNotMatch(audit,new RegExp(user.uid+'|'+f.uid+'|[{}]|"'));
    await page.route('**/api/a1/accounts?*',route=>route.fulfill({status:403,json:{error:'Akses uji dicabut'}}));await page.locator('#msa-search button').click();await page.waitForFunction(()=>document.querySelector('#msa-feedback').textContent.includes('Akses uji dicabut'));assert.equal(await page.locator('#msa-management').isVisible(),false);assert.equal(await page.locator('#msa-detail').textContent(),'');assert.equal(await page.locator('#msa-history').textContent(),'');assert.equal(await page.locator('#msa-confirm-copy').textContent(),'');await page.unroute('**/api/a1/accounts?*');
    await page.locator('#msa-logout').click();await page.waitForSelector('#msa-login-form');await login(user.username,user.password,'username');await page.waitForFunction(()=>document.querySelector('#msa-feedback').textContent.includes('Hanya Superadmin'));
    assert.equal(await page.locator('#msa-management').isVisible(),false);assert.equal(await page.evaluate(()=>JSON.stringify({local:localStorage,session:sessionStorage})),JSON.stringify({local:{role:'superadmin'},session:{}}));assert.deepEqual(errors,[]);
    await page.reload();assert.equal(await page.locator('#msa-management').isVisible(),false);
  }finally{await browser.close();}
});

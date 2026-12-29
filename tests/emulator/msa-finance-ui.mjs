import test from 'node:test';
import {checkLargeText} from '../fixtures/msa-large-text.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 4C Chrome evidence against the real portal admin server, 360 px and 768 px, fictional data only.
test('4C Chrome: receipt workflow, petty cash payout and count variance across two accounts, denied state',{timeout:300000},async t=>{
  // Paket 2: the legal entity flag is on, so the forms ask for ABC Movement or Yayasan ABC (old → new: flag added).
  for(const key of ['ABC_MSA_FINANCE_RECEIPTS','ABC_MSA_FINANCE_CASH','ABC_MSA_FINANCE_ENTITIES']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),buyer=await f.account(),checker=await f.account(),viewer=await f.account();
  for(const [name,account] of [['fin-a',buyer],['fin-b',checker]]){
    await f.root.collection('msaAccounts').doc(account.uid).update({category:'staff'});
    await f.putGrant(name,account.uid,'org-manager',f.orgScope(coreOrgA));
  }
  await f.putGrant('fin-v',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  const token=(await f.signIn(buyer)).token;
  const get=async path=>(await f.request('/api/stage9a/organizations/'+coreOrgA+'/finance-'+path,undefined,token)).json();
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
    const submit=async(page,reason)=>{await page.locator('dialog #fin-reason').fill(reason);await page.locator('dialog [type=submit]').click();
      await page.locator('dialog').waitFor({state:'detached',timeout:30000}).catch(async error=>{console.log('DIALOG-ERROR: '+await page.locator('dialog .ptn-err').innerText().catch(()=>''));throw error;});};
    const waitText=(page,pattern)=>page.waitForFunction(source=>new RegExp(source).test(document.querySelector('#fin-panel')?.innerText??''),pattern.source,{timeout:30000});
    const goto=async(page,hash)=>{await page.goto(f.portalBase+'/msa-finance.html#'+hash);await page.reload();await page.waitForSelector('#fin-tab-'+hash+'[aria-selected=true]',{timeout:30000});await page.waitForSelector('#fin-panel .ptn-tools',{timeout:30000});};
    const a=await open(await login(buyer)),b=await open(await login(checker));
    // Buyer opens the page from the navigation and records a receipt.
    await a.page.goto(f.portalBase+'/msa-events.html');await a.page.waitForSelector('#msa-navigation',{timeout:30000});
    const link=a.page.locator('#msa-navigation a[href="/msa-finance.html"]');
    await a.page.locator('#modul > summary').click();await link.first().waitFor({state:'visible'});
    await Promise.all([a.page.waitForURL('**/msa-finance.html'),link.first().click()]);
    await a.page.waitForSelector('[data-act=rc-add]',{timeout:30000});
    // On phones the status chips are folded, stay open after a choice, and the count shows the active filter.
    assert.equal(await a.page.locator('#rc-filter').evaluate(n=>n.open),false);await a.page.locator('#rc-filter summary').click();
    await a.page.locator('#rc-filter [data-filter=approved]').click();assert.match(await a.page.locator('#rc-filter summary').innerText(),/1 aktif/);
    assert.equal(await a.page.locator('#rc-filter').evaluate(n=>n.open),true);await a.page.locator('#rc-filter [data-filter=""]').click();
    // Switching tabs keeps keyboard focus on the clicked tab while data loads and after redraw.
    let releaseCash;const heldCash=new Promise(r=>{releaseCash=r;});
    const isCashList=url=>url.pathname.endsWith('/finance-cash')&&!url.searchParams.has('fundId');
    await a.page.route(isCashList,async route=>{await heldCash;await route.fallback();},{times:1});
    await a.page.locator('#fin-tab-kas').click();
    assert.equal(await a.page.evaluate(()=>document.activeElement?.id),'fin-tab-kas','tab keeps focus while loading');
    releaseCash();await a.page.waitForSelector('#fin-panel [data-act=fund-add]',{timeout:30000});
    assert.equal(await a.page.evaluate(()=>document.activeElement?.id),'fin-tab-kas','tab keeps focus after load');
    await a.page.locator('#fin-tab-nota').click();await a.page.waitForSelector('[data-act=rc-add]',{timeout:30000});
    // Sideways phone: every field reached with Tab stays above the pinned buttons (scroll-padding-bottom).
    await a.page.setViewportSize({width:740,height:360});await a.page.locator('[data-act=rc-add]').click();await a.page.locator('dialog #fin-reason').waitFor();
    // The browser scrolls a textarea only as far as its caret line, so that line is the one to check there.
    const reached=new Set();
    for(let i=0;i<40&&!reached.has('fin-reason');i++){
      await a.page.keyboard.press('Tab');
      const field=await a.page.evaluate(()=>{const n=document.activeElement;if(!n?.matches('dialog :is(input,select,textarea)'))return null;const r=n.getBoundingClientRect(),top=document.elementFromPoint((r.left+r.right)/2,n.matches('textarea')?r.top+36:r.bottom-4);return {id:n.id,clear:top===n||[...n.labels].some(l=>l.contains(top))};});
      if(field){assert.ok(field.clear,field.id+': hidden behind the pinned buttons');reached.add(field.id);}
    }
    assert.ok(reached.has('rc-d0')&&reached.has('fin-reason'),'Tab did not reach the sheet fields: '+[...reached]);
    // With the keyboard open sideways, the actions stop covering the field in the short strip that is left.
    // A long receipt gets more lines, up to the 50 that the server takes.
    assert.equal(await a.page.evaluate(()=>{const add=document.querySelector('dialog [data-add-line]');while(!add.hidden)add.click();return document.querySelectorAll('dialog .fin-line').length;}),50);
    await a.page.setViewportSize({width:793,height:120});
    assert.equal(await a.page.locator('dialog .ui-sheet__actions').evaluate(n=>getComputedStyle(n).position),'static');
    await a.page.keyboard.press('Escape');await a.page.locator('dialog').waitFor({state:'detached'});await a.page.setViewportSize({width:360,height:800});
    await a.page.locator('[data-act=rc-add]').click();
    await checkLargeText(a.page,320,'#rc-entity,#rc-proof');
    await a.page.locator('dialog #rc-entity').selectOption('abc-movement');
    // Spaces alone are named at the field, not refused by the server without a field.
    await a.page.locator('dialog #rc-vendor').fill('   ');await a.page.locator('dialog [type=submit]').click();
    assert.equal(await a.page.locator('dialog #rc-vendor').evaluate(n=>n.validationMessage),'Wajib diisi.');
    await a.page.locator('dialog #rc-vendor').fill('Toko Fiktif UI');await a.page.locator('dialog #rc-cat').fill('Konsumsi');
    await a.page.locator('dialog #rc-d0').fill('Air mineral fiktif');await a.page.locator('dialog #rc-q0').fill('10');
    // "3.000" is three thousand rupiah, never three; an unclear amount is refused.
    const price=a.page.locator('dialog #rc-p0');
    await price.fill('3.0');assert.equal(await price.evaluate(n=>n.validationMessage),'Tulis angka bulat, misalnya 1.500.');
    await price.fill('3000');await price.press('Tab');assert.equal(await price.inputValue(),'3.000');
    await price.fill('3.000');
    // The total follows the typing: 10 x 3.000. An unclear amount does not count.
    const total=a.page.locator('dialog #rc-total');assert.match(await total.innerText(),/^Total nota: Rp\s30\.000$/);
    await price.fill('3.0');assert.match(await total.innerText(),/^Total nota: Rp\s0$/);await price.fill('3.000');
    await a.page.locator('dialog [data-add-line]').click();assert.equal(await a.page.evaluate(()=>document.activeElement.id),'rc-d5');
    await a.page.locator('dialog #rc-d5').fill('Gelas gratis fiktif');await a.page.locator('dialog #rc-p5').fill('0');
    await a.page.locator('dialog #rc-q5').fill('100001');assert.equal(await a.page.locator('dialog #rc-q5').evaluate(n=>n.validationMessage),'Isi angka paling banyak 100.000.');
    await a.page.locator('dialog #rc-q5').fill('2');
    await a.page.locator('dialog #rc-d1').fill('Baris tanpa harga');
    await a.page.locator('dialog #fin-reason').fill('Belanja pelayanan fiktif');await a.page.locator('dialog [type=submit]').click();
    await a.page.locator('dialog .ptn-err').waitFor({state:'visible'});
    assert.match(await a.page.locator('dialog .ptn-err').innerText(),/baris 2/);
    await a.page.locator('dialog #rc-d1').fill('');
    // The server saves the receipt but its answer is lost: the sheet does not claim that nothing changed, and pressing again records it once.
    const isReceipt=url=>url.pathname.endsWith('/finance-receipts');
    await a.page.route(isReceipt,async route=>{if(route.request().method()!=='POST')return route.continue();await route.fetch();await route.abort();});
    await a.page.locator('dialog [type=submit]').click();await a.page.locator('dialog .ptn-err',{hasText:'belum pasti tersimpan'}).waitFor({timeout:30000});assert.equal(await a.page.evaluate(()=>document.activeElement.type),'submit','a failed save keeps the focus on the button');await a.page.unroute(isReceipt);
    assert.equal((await get('receipts')).receipts.length,1);
    await a.page.locator('dialog [type=submit]').click();await a.page.locator('dialog').waitFor({state:'detached',timeout:30000});
    assert.equal((await get('receipts')).receipts.length,1);
    assert.deepEqual((await get('receipts')).receipts[0].lines.map(l=>l.description),['Air mineral fiktif','Gelas gratis fiktif']);
    await waitText(a.page,/Rp\s?30\.000/);
    assert.match(await a.page.locator('#fin-panel').innerText(),/ABC Movement/);
    assert.match(await a.page.locator('#fin-panel').innerText(),/1\s*Menunggu diperiksa/);
    // O3: filter receipts by legal entity (and together with status) without losing chip focus.
    if(!await a.page.locator('#rc-filter').evaluate(n=>n.open))await a.page.locator('#rc-filter summary').click();
    await a.page.locator('#rc-filter [data-entity-filter=yayasan-abc]').click();
    assert.equal(await a.page.evaluate(()=>document.activeElement?.dataset.entityFilter),'yayasan-abc');
    assert.match(await a.page.locator('#rc-filter summary').innerText(),/1 aktif/);
    assert.match(await a.page.locator('#fin-panel').innerText(),/Tidak ada nota untuk badan hukum ini/);
    await a.page.locator('#rc-filter [data-filter=submitted]').click();
    assert.match(await a.page.locator('#rc-filter summary').innerText(),/2 aktif/);
    assert.match(await a.page.locator('#fin-panel').innerText(),/Tidak ada nota yang sesuai dengan filter ini/);
    await a.page.locator('#rc-filter [data-entity-filter=abc-movement]').click();
    assert.match(await a.page.locator('#fin-panel').innerText(),/Toko Fiktif UI/);
    await a.page.locator('#rc-filter [data-entity-filter=""]').click();
    await a.page.locator('#rc-filter [data-filter=""]').click();
    await noOverflow(a.page,'receipts');
    // Checker forwards and approves.
    await goto(b.page,'nota');
    await b.page.locator('.fin-detail summary').first().click();assert.match(await b.page.locator('.fin-detail').first().innerText(),/Air mineral fiktif · 10 × Rp\s?3\.000/);
    // Another device forwards the same receipt while this sheet is open: the typed reason stays and the outdated entry never passes.
    const before=(await get('receipts')).receipts[0];
    await b.page.locator('[data-act=rc-forward]').click();assert.ok((await b.page.locator('dialog').innerText()).includes(before.vendor),'the sheet names the receipt');await b.page.locator('dialog #fin-reason').fill('Nota lengkap');
    const other=await f.request('/api/stage9a/organizations/'+coreOrgA+'/finance-receipts/'+before.id,{requestId:randomUUID(),confirmed:true,reason:'Diteruskan dari perangkat lain',expectedRevision:before.revision,action:'forward'},(await f.signIn(checker)).token);assert.equal(other.status,200);
    for(let i=0;i<2;i++){await b.page.locator('dialog [type=submit]').click();await b.page.locator('dialog .ptn-err',{hasText:'sudah berubah sejak lembar dibuka'}).waitFor({timeout:30000});}
    assert.equal(await b.page.locator('dialog #fin-reason').inputValue(),'Nota lengkap');assert.equal((await get('receipts')).receipts[0].revision,before.revision+1);
    await b.page.locator('dialog [data-close]').click();await b.page.locator('.msa-confirm [value="1"]').click();await b.page.locator('dialog').first().waitFor({state:'detached'});await waitText(b.page,/Menunggu persetujuan/);
    await b.page.locator('[data-act=rc-approve]').first().click();await submit(b.page,'Sesuai kebutuhan pelayanan');await waitText(b.page,/Disetujui/);assert.match(await b.page.evaluate(()=>document.activeElement.id),/^(fin-tab-|ptn-h1$)/,'the keyboard stays on the open tab');
    // Checker creates a fund and pays the receipt from it.
    await goto(b.page,'kas');
    await b.page.locator('[data-act=fund-add]').click();await b.page.locator('dialog #fd-entity').selectOption('abc-movement');await b.page.locator('dialog #fd-name').fill('Kas Kantor Fiktif');await b.page.locator('dialog #fd-open').fill('100000');await submit(b.page,'Dana awal kas kantor');
    await waitText(b.page,/Kas Kantor Fiktif/);
    // A lost connection while the cash book opens shows an error with a retry, never an endless spinner.
    const isBook=url=>url.pathname.endsWith('/finance-cash')&&url.searchParams.has('fundId');
    await b.page.route(isBook,route=>route.abort());await b.page.locator('[data-act=fund-open]').first().click();
    await b.page.locator('#fin-panel [data-act=retry]').waitFor({timeout:30000});await b.page.unroute(isBook);
    await b.page.locator('#fin-panel [data-act=retry]').click();await waitText(b.page,/Kas Kantor Fiktif/);await b.page.waitForSelector('#fin-panel [data-act=retry]',{state:'detached'});
    if(await b.page.locator('#fin-h-buku').count()){await b.page.evaluate(()=>history.back());await b.page.waitForSelector('#fin-h-buku',{state:'detached'});}
    // Back closes the cash book and stays on the tab.
    await b.page.locator('[data-act=fund-open]').first().click();await b.page.waitForSelector('#fin-h-buku');await b.page.evaluate(()=>history.back());await b.page.waitForSelector('#fin-h-buku',{state:'detached'});assert.match(b.page.url(),/msa-finance\.html#kas$/);
    await b.page.locator('[data-act=fund-open]').first().click();await b.page.waitForSelector('#fin-h-buku');
    await b.page.locator('[data-act=cash-pay]').click();await b.page.locator('dialog #cash-rc').waitFor();await submit(b.page,'Bayar nota air mineral');
    await waitText(b.page,/Bayar nota · −Rp\s?30\.000/);
    assert.match(await b.page.locator('#fin-h-buku').evaluate(h=>h.parentElement.innerText),/Rp\s?70\.000/);
    const reconciled=(await get('receipts')).receipts[0];
    assert.equal(reconciled.status,'reconciled');
    await noOverflow(b.page,'cash');
    // Buyer counts the cash short by 1.000; the checker approves the variance.
    await goto(a.page,'kas');
    await a.page.locator('[data-act=fund-open]').first().click();await a.page.waitForSelector('#fin-h-buku');
    await a.page.locator('[data-act=cash-count]').click();await a.page.locator('dialog #cs-n').fill('69000');await submit(a.page,'Hitung kas sore');
    await waitText(a.page,/Dana terkunci/);
    await goto(b.page,'kas');
    await b.page.locator('[data-act=fund-open]').first().click();await b.page.waitForSelector('#fin-h-buku');
    await b.page.locator('[data-act=cash-approve]').click();assert.match(await b.page.locator('dialog').innerText(),/selisih [+−]Rp/,'the sheet names the variance');await submit(b.page,'Selisih uang kembalian');
    await waitText(b.page,/Penyesuaian selisih/);
    const fund=(await get('cash')).funds[0];
    assert.deepEqual([fund.balance,fund.pendingCount],[69000,null]);
    // A long cash book: older entries are added below, each once, and reading goes on at the first added one.
    const all=(await get('cash?fundId='+fund.id)).entries.length;assert.ok(all>=3);
    await b.page.evaluate(()=>history.back());await b.page.waitForSelector('#fin-h-buku',{state:'detached'});
    await b.page.route(isBook,route=>route.continue({url:route.request().url().replace('limit=50','limit=1')}));
    const entries=b.page.locator('#fin-panel .ptn-history__item'),more=b.page.locator('[data-act=fund-more]');
    await b.page.locator('[data-act=fund-open]').first().click();await more.waitFor();assert.equal(await entries.count(),1);
    for(let n=2;n<=all;n++){await more.click();await entries.nth(n-1).waitFor();assert.equal(await entries.nth(n-1).evaluate(e=>e===document.activeElement),true);}
    assert.equal(await more.count(),0);assert.equal(new Set(await entries.allInnerTexts()).size,all);await b.page.unroute(isBook);
    // A link to a section without permission opens the other one and says why.
    const isReceipts=url=>url.pathname.endsWith('/finance-receipts');
    await b.page.route(isReceipts,route=>route.fulfill({status:403,contentType:'application/json',body:'{"error":"Tidak diizinkan."}'}));
    await b.page.goto(f.portalBase+'/msa-finance.html#nota');await b.page.reload();
    await b.page.locator('.ptn-toast',{hasText:'Akun Anda belum punya izin melihat Nota.'}).waitFor({timeout:30000});
    assert.equal(await b.page.locator('#fin-tab-kas').getAttribute('aria-selected'),'true');await b.page.unroute(isReceipts);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    // Viewer without finance permissions.
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-finance.html');await v.page.waitForSelector('.ptn-denied',{timeout:30000});
    assert.equal(await v.page.locator('#msa-navigation a[href="/msa-finance.html"]').count(),0);
    await noOverflow(v.page,'denied');
    assert.deepEqual(v.errors,[]);
  }finally{await browser.close();}
});

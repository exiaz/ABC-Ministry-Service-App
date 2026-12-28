import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA,coreOrgB} from './msa-authz-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 5A-3 Chrome evidence: organization report page at 360 and 768 px, fictional data only.
const body=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Data fiktif untuk uji laporan',confirmed:true,...patch});
const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()).slice(0,7);

test('5A-3 Chrome: report page shows only the sections the API returns, changes month, prints and has no overflow',{timeout:240000},async t=>{
  for(const key of ['ABC_MSA_ORG_REPORTS','ABC_MSA_OFFICE_ATTENDANCE','ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_REPORTS','ABC_MSA_FINANCE_CASH']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const priorShared=process.env.ABC_MSA_SHARED_OFFICES;process.env.ABC_MSA_SHARED_OFFICES=coreOrgB+':'+coreOrgA;
  t.after(()=>{if(priorShared===undefined)delete process.env.ABC_MSA_SHARED_OFFICES;else process.env.ABC_MSA_SHARED_OFFICES=priorShared;});
  const f=await authzFixture(t),manager=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('rp-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const token=(await f.signIn(manager)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,token);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/'+resource;
  const hall=await post(base('inventory-locations'),body({name:'Gudang Fiktif',type:'building',parentId:null,status:'active'}));
  const rice=await post(base('inventory-items'),body({name:'Beras Fiktif',category:'Konsumsi',type:'consumable',unit:'kg',tracking:'quantity',acquisitionSource:'donated',status:'active'}));
  await post(base('inventory-stock'),body({itemId:rice.id,locationId:hall.id,direction:'in',quantity:25,acquisitionSource:'donated'}));
  await post(base('finance-cash'),body({name:'Kas Kecil Fiktif',openingBalance:150000}));
  // D1: a second organization with its own stock and cash, written by its own manager.
  const managerB=await f.account();
  await f.putGrant('rp-manager-b',managerB.uid,'org-manager',f.orgScope(coreOrgB));
  const tokenB=(await f.signIn(managerB)).token;
  const postB=async(path,value)=>{const r=await f.request('/api/stage9a/organizations/'+coreOrgB+'/'+path,value,tokenB);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const hallB=await postB('inventory-locations',body({name:'Gudang Kedua Fiktif',type:'building',parentId:null,status:'active'}));
  const riceB=await postB('inventory-items',body({name:'Beras Kedua Fiktif',category:'Konsumsi',type:'consumable',unit:'kg',tracking:'quantity',acquisitionSource:'donated',status:'active'}));
  await postB('inventory-stock',body({itemId:riceB.id,locationId:hallB.id,direction:'in',quantity:5,acquisitionSource:'donated'}));
  await postB('finance-cash',body({name:'Kas Kedua Fiktif',openingBalance:50000}));
  const login=await f.portalLogin(manager);assert.equal(login.response.status,200);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
    const cookie=login.cookie;
    await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(f.portalBase+'/msa-reports.html');
    await page.locator('[data-section]').first().waitFor({timeout:30000});
    // org-manager has no events:read and receipts are off: only cash and inventory come back.
    // D2: org-manager also holds volunteers:read (old: ['cash','inventory'] → new: with 'volunteers').
    assert.deepEqual(await page.locator('[data-section]').evaluateAll(n=>n.map(x=>x.dataset.section)),['volunteers','office','cash','inventory']);
    // Sections are folded to a key figure on phones (23 Dec 2026; old: always open).
    const unfold=p=>p.evaluate(()=>document.querySelectorAll('.rp-card').forEach(d=>{d.open=true;}));
    assert.equal(await page.locator('.rp-card[open]').count(),0);assert.match(await page.locator('[data-section=inventory] summary').innerText(),/1 pergerakan/);
    await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));assert.equal(await page.locator('.rp-card:not([open])').count(),0,'paper shows every section');
    await page.evaluate(()=>dispatchEvent(new Event('afterprint')));assert.equal(await page.locator('.rp-card[open]').count(),0);
    await unfold(page);
    const text=await page.locator('#rp-body').innerText();
    assert.match(text,/Uang masuk\s*Rp\s?150\.000/);
    assert.match(text,/Satuan kg[\s\S]*Masuk: donasi\s*25/);
    assert.doesNotMatch(text,/Nota pembelian|Jumlah pelayanan/);
    for(const [width,height] of [[360,800],[768,1024]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'report: horizontal overflow at '+width+' px');
    }
    await page.evaluate(()=>{window.print=()=>{window.__printed=true;};});
    await page.locator('[data-act=print]').click();
    assert.equal(await page.evaluate(()=>window.__printed),true);
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('#rp-form').isVisible(),false,'the month form is not printed');
    await page.emulateMedia({media:'screen'});
    await page.locator('#rp-month').fill('2020-01');
    await page.locator('#rp-form [type=submit]').click();
    await page.waitForFunction(()=>/Januari 2020/.test(document.querySelector('#rp-body')?.innerText??''),null,{timeout:30000});
    assert.match(await page.locator('#rp-body').innerText(),/Tidak ada pergerakan barang bulan ini/);
    // A month changed while the answer is pending stays in the form; the report names the month it was loaded for.
    let release;const held=new Promise(resolve=>{release=resolve;}),isReport=url=>url.pathname.endsWith('/reports');
    await page.route(isReport,async route=>{await held;await route.continue();});
    await page.locator('#rp-month').fill('2020-02');
    await page.locator('#rp-form [type=submit]').click();
    await page.locator('#rp-body .ui-spinner').waitFor({timeout:30000});
    await page.locator('#rp-month').fill('2020-03');
    release();
    await page.locator('#rp-body .rp-period').waitFor({timeout:30000});
    assert.equal(await page.locator('#rp-month').inputValue(),'2020-03');
    assert.match(await page.locator('#rp-body .rp-period').innerText(),/Februari 2020/);
    await page.unroute(isReport);
    // The module appears in the Kelola menu while the flag is on.
    assert.equal(await page.locator('a[href="/msa-reports.html"]').count()>0,true);
    assert.deepEqual(errors,[]);
    // D4: a leader opens the same page through reports:organization:read and sees counts, never item, place or fund names.
    const leader=await f.account();
    await f.putGrant('rp-leader',leader.uid,'leader',f.orgScope(coreOrgA));
    await f.putGrant('rp-leader-b',leader.uid,'leader',f.orgScope(coreOrgB));
    const leaderLogin=await f.portalLogin(leader);assert.equal(leaderLogin.response.status,200);
    const leaderContext=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
    const lc=leaderLogin.cookie;
    await leaderContext.addCookies([{name:lc.split('=')[0],value:lc.slice(lc.indexOf('=')+1),url:f.portalBase}]);
    const leaderPage=await leaderContext.newPage();leaderPage.on('pageerror',e=>errors.push(e.message));
    await leaderPage.goto(f.portalBase+'/msa-reports.html');
    await leaderPage.locator('[data-section]').first().waitFor({timeout:30000});
    const shown=await leaderPage.locator('[data-section]').evaluateAll(n=>n.map(x=>x.dataset.section));
    assert.ok(shown.includes('cash')&&shown.includes('inventory'),JSON.stringify(shown));
    await unfold(leaderPage);
    const leaderText=await leaderPage.locator('#rp-body').innerText();
    assert.match(leaderText,/Uang masuk\s*Rp\s?150\.000/);
    assert.doesNotMatch(leaderText,/Gudang Fiktif|Beras Fiktif|Kas Kecil Fiktif/);
    assert.equal(await leaderPage.locator('a[href="/msa-reports.html"]').count()>0,true,'the leader menu lists Laporan');
    assert.equal(await leaderPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'leader report: horizontal overflow at 360 px');
    // D1: the combined view adds stock per unit (25 + 5 kg) and keeps each organization's cash apart.
    await leaderPage.locator('#rp-scope').selectOption('__all__');
    await leaderPage.locator('#rp-form [type=submit]').click();
    await leaderPage.waitForFunction(()=>/gabungan 2 organisasi/.test(document.querySelector('#rp-body')?.innerText??''),null,{timeout:30000});
    await unfold(leaderPage);
    const all=await leaderPage.locator('#rp-body').innerText();
    assert.match(all,/Satuan kg[\s\S]*Masuk: donasi\s*30/);
    assert.match(all,/Rp\s?150\.000/);assert.match(all,/Rp\s?50\.000/);
    assert.doesNotMatch(all,/Rp\s?200\.000/,'cash of two organizations is never added together');
    assert.equal(await leaderPage.locator('[data-section=cash]').count(),2);
    assert.equal(await leaderPage.locator('[data-section=office]').count(),1);
    assert.equal(await leaderPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'combined report: horizontal overflow at 360 px');
    // D5: the XLSX download holds the rows on screen.
    const [download]=await Promise.all([leaderPage.waitForEvent('download'),leaderPage.locator('[data-act=xlsx]').click()]);
    assert.match(download.suggestedFilename(),/^laporan-gabungan-\d{4}-\d{2}\.xlsx$/);
    const bytes=await (await import('node:fs/promises')).readFile(await download.path());
    assert.equal(bytes.subarray(0,2).toString(),'PK');
    const sheet=bytes.toString('latin1');
    assert.ok(sheet.includes('Satuan kg')&&sheet.includes('Gabungan semua organisasi'),'the workbook holds the on-screen rows');
    assert.ok(!/Beras Fiktif|Gudang Fiktif|Kas Kecil Fiktif/.test(sheet),'no item, place or fund names in the workbook');
    // A sum names the organizations that are not in it.
    const ofB=url=>url.pathname.includes(coreOrgB)&&url.pathname.endsWith('/reports'),show=()=>leaderPage.locator('#rp-form [type=submit]').click();
    await leaderPage.route(ofB,async route=>{const response=await route.fetch(),body=await response.json(),report=body.report??body;delete report.inventory;report.sections=report.sections.filter(k=>k!=='inventory');await route.fulfill({response,json:body});});
    await show();await leaderPage.locator('#rp-body',{hasText:'Inventaris belum menghitung: '}).waitFor({timeout:30000});await leaderPage.unroute(ofB);
    await leaderPage.route(ofB,route=>route.fulfill({status:403,json:{error:'Ditolak uji.'}}));await show();await leaderPage.locator('#rp-body',{hasText:'gabungan 1 organisasi'}).waitFor({timeout:30000});assert.match(await leaderPage.locator('#rp-body').innerText(),/Tidak termasuk: /);await leaderPage.unroute(ofB);
    const [partial]=await Promise.all([leaderPage.waitForEvent('download'),leaderPage.locator('[data-act=xlsx]').click()]);assert.match((await (await import('node:fs/promises')).readFile(await partial.path())).toString('latin1'),/Catatan[^]*Tidak termasuk: /,'the workbook says it too');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

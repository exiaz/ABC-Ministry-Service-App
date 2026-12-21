import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createAdminServer} from '../admin-server.mjs';
import {listen} from '../local-demo.mjs';
import {pilotEnvironment} from '../local-auth-pilot.mjs';
const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

test('Role editor filters permissions, previews unsaved changes and keeps built-ins read-only',async()=>{
  const prior={...process.env};Object.assign(process.env,pilotEnvironment({},{unified:true}));
  const server=await listen(createAdminServer({portal:true,adminAuthentication:{a1:{},revoke(){}}}),0);
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const page=await browser.newPage({viewport:{width:360,height:740}});
    page.setDefaultTimeout(6000);
    const href='/msa-roles.html',roles=['custom','builtin'].map((id,i)=>({id,label:i?'Bawaan uji':'Tim uji',builtIn:!!i,editable:!i,status:'active',memberCount:1,permissionCount:1,permissions:['read'],description:''}));
    const catalog=['read','edit','system'].map((code,i)=>({code,name:['Baca','Ubah','Sistem'][i],hint:'Izin uji',category:'Inventaris',selectable:i<2}));
    await page.route('**/api/portal/session',r=>r.fulfill({json:{username:'fictional',role:'superadmin',modules:[{href,label:'Peran'}]}}));
    await page.route('**/api/portal/roles',r=>r.fulfill({json:{roles,catalog}}));
    await page.route('**/api/portal/roles/*',r=>r.fulfill({json:{role:roles.find(x=>r.request().url().endsWith('/'+x.id)),memberCount:1,history:[]}}));
    await page.goto('http://127.0.0.1:'+server.address().port+href);
    const search=page.locator('#rol-search');
    await search.fill('TIM');
    assert.equal(await page.locator('.rol-row:visible').count(),1);
    await page.locator('.rol-row:visible').click();
    await page.waitForSelector('#rol-filter');
    assert.equal(await page.locator('[data-perm=system]').count(),0);
    await search.fill('Ubah');
    await page.locator('[data-perm=edit]').click();
    await search.fill('');
    await page.selectOption('#rol-filter','changed');
    assert.deepEqual(await page.locator('[data-perm]:visible').evaluateAll(es=>es.map(e=>e.dataset.perm)),['edit']);
    await page.locator('[data-act=save]').click();
    assert.match(await page.locator('.rol-review').innerText(),/Tambahkan izin: Ubah/);
    await page.locator('[data-close]').click();
    page.once('dialog',d=>d.accept());
    await page.locator('[data-act=reset]').click();
    assert.equal(await page.locator('.rol-savebar').isVisible(),false);
    assert.equal(await page.locator('[data-perm=edit]').getAttribute('aria-checked'),'false');
    await page.locator('.rol-head a').click();
    await page.locator('[href="#peran/builtin"]').click();
    await page.waitForSelector('.rol-category');
    await search.fill('Baca');
    assert.equal(await page.locator('[data-perm=read]').isDisabled(),true);
    assert.equal(await page.locator('[data-act=save]').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }finally{
    await browser?.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    for(const key of Object.keys(process.env))if(!(key in prior))delete process.env[key];
    Object.assign(process.env,prior);
  }
});

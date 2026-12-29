import test from 'node:test';
import {checkLargeText} from './fixtures/msa-large-text.mjs';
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
    const modules=[{href,label:'Peran'},...['core','finance','reports','stories','users','inventory'].map(name=>({href:'/msa-'+name+'.html',label:name}))];
    await page.route('**/api/portal/session',r=>r.fulfill({json:{username:'fictional',role:'superadmin',modules}}));
    await page.route('**/api/portal/roles',r=>r.fulfill({json:{roles,catalog}}));
    await page.route('**/api/portal/roles/*',r=>r.fulfill({json:{role:roles.find(x=>r.request().url().endsWith('/'+x.id)),memberCount:1,history:[]}}));
    await page.goto('http://127.0.0.1:'+server.address().port+href);
    const search=page.locator('#rol-search');
    await search.fill('TIM');
    assert.equal(await page.locator('.rol-row:visible').count(),1);
    await search.fill('izin');
    assert.equal(await page.locator('.rol-row:visible').count(),0);
    await search.fill('TIM');
    await page.locator('.rol-row:visible').click();
    await page.waitForSelector('#rol-filter');
    assert.equal(await page.locator('[data-perm=system]').count(),0);
    const category=page.locator('.rol-category');
    await search.fill('Baca');
    await search.fill('');
    assert.equal(await category.evaluate(e=>e.open),false);
    await category.locator('summary').click();
    await search.fill('Ubah');
    await page.locator('[data-perm=edit]').click();
    await search.fill('');
    assert.equal(await category.evaluate(e=>e.open),true);
    // A narrow screen with enlarged text must still show the selected filter and both actions.
    await checkLargeText(page,320,'#rol-filter',async()=>{
      const actions=await page.locator('.rol-savebar button').evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect().top));
      assert.equal(actions[0],actions[1],'reset and save stay together');
    });
    const ask=page.locator('.msa-confirm');
    await page.locator('.rol-head a').click();
    assert.match(await ask.innerText(),/Tinggalkan halaman ini\?[^]*Batal[^]*Tinggalkan/);
    await ask.locator('[value="0"]').click();
    await ask.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>location.hash),'#peran/custom');
    await page.goBack();
    await ask.waitFor();
    await page.keyboard.press('Escape');
    await ask.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>location.hash),'#peran/custom');
    // Only the browser can show the reload prompt.
    let prompts=0;
    const refuse=d=>{prompts++;return d.dismiss();};
    page.on('dialog',refuse);
    await page.reload({timeout:1500}).catch(()=>{});
    assert.equal(prompts,1);
    assert.equal(await page.locator('[data-perm=edit]').getAttribute('aria-checked'),'true');
    page.off('dialog',refuse);
    await page.selectOption('#rol-filter','changed');
    assert.deepEqual(await page.locator('[data-perm]:visible').evaluateAll(es=>es.map(e=>e.dataset.perm)),['edit']);
    await page.locator('[data-act=save]').click();
    assert.match(await page.locator('.rol-review').innerText(),/Tambahkan izin: Ubah/);
    const reachable=selector=>page.locator(selector).evaluateAll(nodes=>nodes.length>0&&nodes.every(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=0&&r.bottom<=innerHeight+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'rol-dt');
    await page.setViewportSize({width:740,height:320});
    assert(await reachable('.rol-dialog button'));
    await page.locator('.rol-dialog [type=submit]').click();
    assert(await reachable('#rol-reason'));
    assert(await reachable('.rol-err'));
    await page.locator('[data-close]').click();
    await page.locator('#modul>summary').click();
    await page.locator('#modul input').fill('Peran');
    assert(await reachable('#modul a[href="/msa-roles.html"]'));
    // Phone on its side: the bar is one line and leaves the height to the page.
    assert(await page.locator('#msa-navigation').evaluate(n=>innerHeight-n.getBoundingClientRect().top)<=60);
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:360,height:740});
    await page.locator('.rol-profile summary').click();
    await page.locator('#rol-label').fill('');
    await page.locator('[data-act=save]').click();
    // Phone on its side: a low save bar; with the keyboard open nothing covers the field.
    await page.setViewportSize({width:793,height:261});
    assert(await page.locator('.rol-savebar').evaluate(n=>n.offsetHeight)<=64);
    await page.setViewportSize({width:793,height:120});
    await page.locator('#rol-label').focus();
    assert(await reachable('#rol-label'));
    assert.equal(await page.locator('#msa-navigation').evaluate(n=>getComputedStyle(n).visibility),'hidden');
    assert.equal(await page.locator('.rol-savebar').evaluate(n=>getComputedStyle(n).position),'static');
    await page.setViewportSize({width:360,height:366});
    await page.waitForFunction(()=>document.querySelector('#rol-label-error').getBoundingClientRect().bottom<=document.querySelector('.rol-savebar').getBoundingClientRect().top);
    assert(await reachable('#rol-label'));
    assert(await reachable('.rol-savebar button'));
    assert(await reachable('#modul>summary,#msa-account>summary'));
    await page.setViewportSize({width:360,height:740});
    await page.locator('[data-act=reset]').click();
    await ask.locator('[value="1"]').click();
    await page.waitForFunction(()=>document.querySelector('.rol-savebar').hidden);
    assert.equal(await page.locator('.rol-savebar').isVisible(),false);
    assert.equal(await page.locator('[data-perm=edit]').getAttribute('aria-checked'),'false');
    await category.locator('summary').click();
    await page.locator('[data-perm=edit]').click();
    await page.locator('.rol-head a').click();
    await ask.locator('[value="1"]').click();
    // The search is still there after a role was opened.
    await page.locator('.rol-row').first().waitFor({state:'attached'});
    assert.equal(await search.inputValue(),'TIM');
    assert.equal(await page.locator('.rol-row:visible').count(),1);
    // Leaving unsaved changes went back to the list, so the editor is one step ahead and Back does not show the list twice.
    await page.goForward();await page.locator('.rol-head a').waitFor();await page.goBack();await search.waitFor();
    await search.fill('');
    await page.locator('[href="#peran/builtin"]').click();
    await page.waitForSelector('.rol-category');
    await search.fill('Baca');
    assert.equal(await page.locator('[data-perm=read]').isDisabled(),true);
    assert.equal(await page.locator('[data-act=save]').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.setViewportSize({width:1365,height:740});
    await page.evaluate(async()=>{
      const {setMsaActions}=await import('/msa-session.js');
      setMsaActions(['Buat pelayanan','Ajukan nota','Absensi kantor','Catat barang','Pinjam barang'].map((label,i)=>({label,href:'/test-'+i})));
    });
    await page.locator('#msa-create').click();
    assert(await reachable('.msa-nav-create a'));
    await page.setViewportSize({width:1365,height:320});
    assert(await reachable('.msa-nav-primary>a,#msa-create,#msa-account>summary'));
    for(const link of await page.locator('.msa-nav-create a').all())await link.click({trial:true});
    await page.keyboard.press('Escape');
    assert(await reachable('#msa-create'));
    await page.setViewportSize({width:1365,height:420});
    await page.goto('about:blank');
    await page.goto('http://127.0.0.1:'+server.address().port+href+'#peran/custom');
    await page.waitForSelector('.rol-category');
    await page.waitForSelector('#modul [aria-current]');
    assert(await reachable('#modul [aria-current]'));
    // Save: a server error is not tied to the password; a success clears the bar before the reload ends.
    let status=409,conflict='Konflik uji',release;
    const held=new Promise(resolve=>{release=resolve;});
    await page.route('**/api/portal/roles/custom',async r=>{
      if(r.request().method()==='POST')return r.fulfill({status,json:status===409?{error:conflict}:{id:'custom',revision:2}});
      await held;
      return r.fallback();
    });
    await category.locator('summary').click();
    await page.locator('[data-perm=edit]').click();
    await page.locator('[data-act=save]').click();
    await page.locator('#rol-reason').fill('Alasan uji');
    await page.locator('#rol-password').fill('fiktif');
    await page.locator('.rol-dialog [type=submit]').click();
    await page.locator('.rol-err').waitFor();
    assert.equal(await page.locator('.rol-err').evaluate(e=>e.closest('.ui-field')),null);
    assert(await reachable('.rol-err'));
    status=200;
    await page.locator('#rol-password').fill('fiktif');
    await page.locator('.rol-dialog [type=submit]').click();
    await page.waitForSelector('.rol-toast');
    assert.equal(await page.locator('.rol-savebar').isVisible(),false);
    release();
    await page.waitForFunction(()=>!document.querySelector('#roles-root').hasAttribute('aria-busy'));
    // Stale revision: nothing is saved, and the newer version loads without a page reload.
    status=409;conflict='Peran sudah berubah. Muat ulang sebelum mencoba lagi.';
    await page.setViewportSize({width:360,height:740});
    await page.evaluate(()=>{window.testMarker=1;});
    await category.locator('summary').click();
    await page.locator('[data-perm=edit]').click();
    await page.locator('[data-act=save]').click();
    await page.locator('#rol-reason').fill('Alasan uji');
    await page.locator('#rol-password').fill('fiktif');
    await page.locator('.rol-dialog [type=submit]').click();
    const reload=page.getByRole('button',{name:'Muat versi terbaru'});
    await reload.waitFor();
    assert.match(await page.locator('.rol-dialog [role=alert]').innerText(),/Tidak ada yang disimpan[^]*tidak ikut/);
    assert.equal(await page.locator('#rol-password').count(),0);
    assert(await reachable('.rol-dialog button'));
    assert((await reload.boundingBox()).height>=48);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    Object.assign(roles[0],{label:'Tim uji baru',revision:3});
    await reload.click();
    await page.locator('#rol-h1',{hasText:'Tim uji baru'}).waitFor();
    assert.match(await page.locator('.rol-toast').innerText(),/revisi 3/);
    assert.equal(await page.locator('.rol-dialog').count(),0);
    assert.equal(await page.locator('.rol-savebar').isVisible(),false);
    assert.equal(await page.locator('[data-perm=edit]').getAttribute('aria-checked'),'false');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'rol-h1');
    assert.equal(await page.evaluate(()=>window.testMarker),1);
    // After a lost answer the same conflict may be the user's own save: do not blame someone else or say that nothing was saved.
    await category.locator('summary').click();
    await page.locator('[data-perm=edit]').click();
    await page.locator('[data-act=save]').click();
    await page.locator('#rol-reason').fill('Alasan uji');
    const lost=r=>r.request().method()==='POST'?r.abort():r.fallback();
    await page.route('**/api/portal/roles/custom',lost);
    await page.locator('#rol-password').fill('fiktif');
    await page.locator('.rol-dialog [type=submit]').click();
    await page.locator('.rol-err',{hasText:'belum pasti tersimpan'}).waitFor();assert.equal(await page.evaluate(()=>document.activeElement.type),'submit','a failed save keeps the focus on the button');
    await page.unroute('**/api/portal/roles/custom',lost);
    await page.locator('#rol-password').fill('fiktif');
    await page.locator('.rol-dialog [type=submit]').click();
    await reload.waitFor();
    assert.match(await page.locator('.rol-dialog').innerText(),/mungkin sudah tersimpan/);
    assert.doesNotMatch(await page.locator('.rol-dialog').innerText(),/Tidak ada yang disimpan|sudah diubah orang lain/);
    // A save left behind by going to the list fails there without an error on that screen.
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await reload.click();
    await page.locator('.rol-toast',{hasText:'Versi terbaru dimuat'}).waitFor();
    await category.locator('summary').click();
    await page.locator('[data-perm=edit]').click();
    await page.locator('[data-act=save]').click();
    await page.locator('#rol-reason').fill('Alasan uji');
    await page.locator('#rol-password').fill('fiktif');
    let drop;const dropped=new Promise(resolve=>{drop=resolve;});
    await page.route('**/api/portal/roles/custom',async r=>{if(r.request().method()!=='POST')return r.fallback();await dropped;await r.abort();});
    await page.locator('.rol-dialog [type=submit]').click();
    await page.locator('.rol-dialog [data-close]').click();await ask.locator('[value="1"]').click();await ask.waitFor({state:'detached'});
    await page.evaluate(()=>{location.hash='';});
    await page.getByRole('button',{name:'Tinggalkan'}).click();
    await page.locator('.rol-row').first().waitFor();
    const failed=page.waitForEvent('requestfailed');drop();await failed;await page.waitForTimeout(200);
    // The saved new role takes the place of its form: Back goes to the list, not to an empty form.
    await page.route('**/api/portal/roles/**',r=>r.request().method()==='POST'?r.fulfill({json:{id:'custom',revision:2}}):r.fallback());
    await page.locator('[data-act=create]').click();await page.locator('#rol-label').fill('Tim baru uji');await category.locator('summary').click();await page.locator('[data-perm=edit]').click();await page.locator('[data-act=save]').click();
    await page.locator('#rol-reason').fill('Alasan uji');await page.locator('#rol-password').fill('fiktif');await page.locator('.rol-dialog [type=submit]').click();
    await page.waitForFunction(()=>location.hash==='#peran/custom');await page.locator('.rol-head h1',{hasText:'Tim uji'}).waitFor();
    await page.goBack();await page.locator('[data-act=create]').waitFor();assert.equal(await page.evaluate(()=>location.hash),'');
    // Enlarged text must not overlap the grant status or revoke action.
    await page.route('**/api/portal/roles/accounts/staff-test',r=>r.fulfill({json:{
      account:{displayName:'Staf Uji',username:'staf.uji',category:'staff',active:true},
      grants:[{id:'g1',roleLabel:'Operasional Staf Uji',scopeLabel:'Organisasi Contoh',status:'active'}],restrictions:[]
    }}));
    await page.setViewportSize({width:360,height:740});
    await page.evaluate(()=>{location.hash='#akun/staff-test';document.documentElement.style.fontSize='200%';});
    await page.locator('[data-revoke-grant]').waitFor();
    assert.ok(await page.locator('.rol-grant-card .rol-row__body').evaluate(n=>n.scrollWidth<=n.clientWidth));
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    for(const key of Object.keys(process.env))if(!(key in prior))delete process.env[key];
    Object.assign(process.env,prior);
  }
});

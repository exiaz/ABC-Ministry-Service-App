import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 4D-2 Chrome evidence against the real portal admin server, 360 px and 768 px, fictional data and coordinates only.
test('4D-2 Chrome: office point, check-in with privacy notice, supervisor review, denied state',{timeout:300000},async t=>{
  const prior=process.env.ABC_MSA_OFFICE_ATTENDANCE;process.env.ABC_MSA_OFFICE_ATTENDANCE='1';
  t.after(()=>{if(prior===undefined)delete process.env.ABC_MSA_OFFICE_ATTENDANCE;else process.env.ABC_MSA_OFFICE_ATTENDANCE=prior;});
  const f=await authzFixture(t),manager=await f.account(),staff=await f.account(),supervisor=await f.account(),viewer=await f.account();
  for(const [name,account,role,category] of [['of-m',manager,'org-manager','staff'],['of-s',staff,'staff','staff'],['of-v',supervisor,'supervisor','supervisor'],['of-x',viewer,'org-viewer','volunteer']]){
    await f.root.collection('msaAccounts').doc(account.uid).update({category,fullName:'Fiktif '+name});
    await f.putGrant(name,account.uid,role,f.orgScope(coreOrgA));
  }
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async(cookie,geolocation)=>{
      const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800},...(geolocation?{geolocation,permissions:['geolocation']}:{})});
      await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};
    };
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': horizontal overflow at '+width+' px');
      }
      await page.setViewportSize({width:360,height:800});
    };
    const submit=async(page,reason)=>{if(reason)await page.locator('dialog #of-reason').fill(reason);await page.locator('dialog [type=submit]').click();
      await page.locator('dialog').waitFor({state:'detached',timeout:30000}).catch(async error=>{console.log('DIALOG-ERROR: '+await page.locator('dialog .ptn-err').innerText().catch(()=>''));throw error;});};
    const waitText=(page,pattern)=>page.waitForFunction(source=>new RegExp(source).test(document.querySelector('#of-panel')?.innerText??''),pattern.source,{timeout:30000});
    const goto=async(page,hash='')=>{await page.goto(f.portalBase+'/msa-office.html'+(hash?'#'+hash:''));await page.waitForSelector('#of-panel',{timeout:30000});};

    // Manager adds the office point.
    const m=await open(await login(manager));
    await goto(m.page,'kantor');
    await m.page.locator('#of-tab-kantor').click();
    await m.page.locator('[data-act=site-add]').click();
    await m.page.locator('dialog #st-name').fill('Kantor Fiktif');await m.page.locator('dialog #st-lat').fill('-6.2');await m.page.locator('dialog #st-lng').fill('106.8166');
    assert.equal(await m.page.locator('dialog #st-radius').inputValue(),'150');
    await submit(m.page,'Titik kantor pusat fiktif');
    await waitText(m.page,/Kantor Fiktif[\s\S]*Radius 150 m/);
    await noOverflow(m.page,'sites');

    // Staff opens the page from the navigation and checks in from ~1.1 km away.
    const s=await open(await login(staff),{latitude:-6.21,longitude:106.8166,accuracy:30});
    await s.page.goto(f.portalBase+'/msa-events.html');await s.page.waitForSelector('#msa-navigation',{timeout:30000});
    const link=s.page.locator('#msa-navigation a[href="/msa-office.html"]');
    await s.page.locator('#modul > summary').click();await link.first().waitFor({state:'visible'});
    await Promise.all([s.page.waitForURL('**/msa-office.html'),link.first().click()]);
    await s.page.waitForSelector('[data-act=step]',{timeout:30000});
    assert.equal(await s.page.locator('[role=tablist]').count(),0,'staff sees no review or site tabs');
    await s.page.locator('[data-act=step]').click();
    assert.match(await s.page.locator('dialog #of-notice').innerText(),/30 hari/);
    await s.page.locator('dialog [type=submit]').click();
    assert.equal(await s.page.locator('dialog').count(),1,'notice must be acknowledged');
    await s.page.locator('dialog input[name=notice]').check();
    await submit(s.page);
    await waitText(s.page,/Perlu ditinjau[\s\S]*di luar radius kantor/);
    await noOverflow(s.page,'staff');

    // Supervisor reviews in the queue; the staff member sees the decision.
    const v=await open(await login(supervisor));
    await goto(v.page,'tinjau');
    await v.page.locator('#of-tab-tinjau').click();
    await waitText(v.page,/Fiktif of-s/);
    await v.page.locator('[data-act=accept]').first().click();await submit(v.page,'Rapat di gedung sebelah');
    await waitText(v.page,/Tidak ada yang perlu ditinjau/);
    await noOverflow(v.page,'review');
    await s.page.reload();await waitText(s.page,/Diterima[\s\S]*Rapat di gedung sebelah/);
    // A failed location read keeps the sheet open and offers an explicit no-location choice (no window.confirm).
    await s.page.evaluate(()=>{navigator.geolocation.getCurrentPosition=(ok,fail)=>fail({code:1,message:'denied'});});
    s.page.on('dialog',d=>{throw new Error('unexpected native dialog: '+d.message());});
    await s.page.locator('[data-act=step]').click();
    await s.page.locator('dialog [type=submit]').click();
    await s.page.locator('dialog .of-noloc:not([hidden])').waitFor({timeout:30000});
    assert.match(await s.page.locator('dialog .ptn-err').innerText(),/Lokasi tidak dapat diambil/);
    await s.page.locator('dialog input[name=noLocation]').check();
    await submit(s.page);
    await waitText(s.page,/tanpa lokasi/);
    assert.deepEqual([m.errors,s.errors,v.errors],[[],[],[]]);

    // A5: Superadmin grants and revokes an exception from the Pengecualian tab.
    const rootAccount=await f.account();
    await f.root.collection('msaAccounts').doc(rootAccount.uid).update({category:'staff',fullName:'Fiktif root'});
    await f.putGrant('of-root',rootAccount.uid,'platform-superadmin',{type:'platform'});
    assert.equal(await m.page.locator('#of-tab-kecuali').count(),0,'manager sees no exceptions tab');
    const r=await open(await login(rootAccount));
    await goto(r.page,'kecuali');
    await r.page.locator('#of-tab-kecuali').click();
    await r.page.locator('[data-act=exc-add]').click();
    await r.page.locator('dialog #ex-q').fill('of-s');await r.page.locator('dialog [data-find]').click();
    await r.page.waitForFunction(()=>/Fiktif of-s/.test(document.querySelector('dialog #ex-uid')?.innerText??''),null,{timeout:30000});
    const until=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()+7*86400000);
    await r.page.locator('dialog #ex-until').fill(until);
    await submit(r.page,'Kerja lapangan fiktif');
    await waitText(r.page,/Fiktif of-s[\s\S]*Berlaku[\s\S]*Kerja lapangan fiktif/);
    await noOverflow(r.page,'exceptions');
    await r.page.locator('[data-act=exc-revoke]').click();await submit(r.page,'Proyek lapangan selesai');
    await waitText(r.page,/Dicabut/);
    assert.deepEqual(r.errors,[]);

    // Account without office permissions.
    const x=await open(await login(viewer));
    await x.page.goto(f.portalBase+'/msa-office.html');await x.page.waitForSelector('.ptn-denied',{timeout:30000});
    assert.equal(await x.page.locator('#msa-navigation a[href="/msa-office.html"]').count(),0);
    await noOverflow(x.page,'denied');
    assert.deepEqual(x.errors,[]);
  }finally{await browser.close();}
});

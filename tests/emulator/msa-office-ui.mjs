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
  for(const [name,account,role,category] of [['of-m',manager,'supervisor','staff'],['of-s',staff,'staff','staff'],['of-v',supervisor,'supervisor','supervisor'],['of-x',viewer,'org-viewer','volunteer']]){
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

    // A Supervisor adds the office point (18 Dec 2026: org-manager no longer manages points).
    const m=await open(await login(manager));
    await goto(m.page,'kantor');
    await m.page.locator('#of-tab-kantor').click();
    await m.page.locator('[data-act=site-add]').click();
    assert.equal(await m.page.locator('#msa-org').count(),0);
    const tiles=[];
    await m.page.route('https://tile.openstreetmap.org/**',route=>{
      tiles.push(route.request().url());
      return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'});
    });
    await m.page.click('#st-open');
    await m.page.waitForFunction(()=>document.querySelector('#st-map img')?.naturalWidth>0);
    assert.ok(tiles.length);
    await m.page.click('#st-plus');
    await m.page.locator('#st-map').click();
    assert.ok(Math.abs(Number(await m.page.inputValue('#st-lat'))+6.2)<0.001);
    assert.equal(await m.page.locator('#st-lat').evaluate(n=>'edited' in n.dataset),true,'a point picked on the map is input: closing asks first');
    const before=Number(await m.page.inputValue('#st-lng'));
    await m.page.locator('#st-map').press('ArrowRight');
    assert.ok(Number(await m.page.inputValue('#st-lng'))>before);
    await noOverflow(m.page,'map');
    await m.page.click('#st-open');
    await m.page.locator('dialog #st-name').fill('Kantor Fiktif');await m.page.locator('dialog #st-lat').fill('-6.2');await m.page.locator('dialog #st-lng').fill('106.8166');
    assert.equal(await m.page.locator('dialog #st-radius').inputValue(),'150');
    await submit(m.page,'Titik kantor pusat fiktif');
    await waitText(m.page,/Kantor Fiktif[\s\S]*Radius 150 m/);
    await noOverflow(m.page,'sites');

    // Staff opens the page from the navigation and first tries to check in from ~1.1 km away.
    const s=await open(await login(staff),{latitude:-6.21,longitude:106.8166,accuracy:30});
    await s.page.goto(f.portalBase+'/msa-events.html');await s.page.waitForSelector('#msa-navigation',{timeout:30000});
    const link=s.page.locator('#msa-navigation a[href="/msa-office.html"]');
    await s.page.locator('#modul > summary').click();await link.first().waitFor({state:'visible'});
    await Promise.all([s.page.waitForURL('**/msa-office.html'),link.first().click()]);
    await s.page.waitForSelector('[data-act=step]',{timeout:30000});
    assert.equal(await s.page.locator('[role=tablist]').count(),0,'staff sees no review or site tabs');
    await s.page.context().clearPermissions();
    await s.page.evaluate(()=>{
      const gps=navigator.geolocation,read=gps.getCurrentPosition.bind(gps);
      window.gpsOptions=[];
      gps.getCurrentPosition=(ok,fail,options)=>{window.gpsOptions.push(options);read(ok,fail,options);};
    });
    await s.page.locator('[data-act=step]').click();
    assert.match(await s.page.locator('dialog #of-notice').innerText(),/30 hari/);
    assert.equal(await s.page.locator('dialog .ui-banner').count(),0);
    assert.equal(await s.page.locator('dialog details p').isVisible(),false);
    await s.page.click('dialog summary');
    assert.match(await s.page.locator('dialog details p').innerText(),/Tidak ada pelacakan/);
    await s.page.click('dialog summary');
    await s.page.locator('dialog [type=submit]').click();
    assert.equal(await s.page.locator('dialog').count(),1,'notice must be acknowledged');
    assert.equal(await s.page.evaluate(()=>window.gpsOptions.length),0);
    await s.page.locator('dialog input[name=notice]').check();
    await s.page.context().grantPermissions(['geolocation'],{origin:f.portalBase});
    // 18 Dec 2026 (old: recorded for review): outside the radius the server refuses and the sheet stays open.
    await s.page.locator('dialog [type=submit]').click();
    await s.page.waitForFunction(()=>/di luar radius kantor/.test(document.querySelector('dialog .ptn-err:not([hidden])')?.innerText??''),null,{timeout:30000});
    assert.deepEqual(await s.page.evaluate(()=>window.gpsOptions),[{enableHighAccuracy:true,timeout:15000,maximumAge:0}]);
    // Inside the radius with a near-zero accuracy: recorded, but staff never see the mock-location suspicion.
    await s.page.context().setGeolocation({latitude:-6.2005,longitude:106.8166,accuracy:0.5});
    // The first answer is lost. The location is read again for the second press, which must report the stored check-in, not an error.
    const lost=async r=>{if(r.request().method()!=='POST')return r.fallback();await r.fetch();await r.abort();};
    await s.page.route('**/api/**',lost);await s.page.locator('dialog [type=submit]').click();await s.page.locator('dialog .ptn-err',{hasText:'belum pasti tersimpan'}).waitFor({timeout:30000});assert.equal(await s.page.evaluate(()=>document.activeElement.type),'submit','a failed save keeps the focus on the button');await s.page.unroute('**/api/**',lost);
    await s.page.context().setGeolocation({latitude:-6.2004,longitude:106.8166,accuracy:0.6});
    // While the page reloads its data, the card must not still say "Belum check-in" next to the message that it was recorded.
    let release;const held=new Promise(resolve=>{release=resolve;}),slow=async r=>{if(r.request().method()==='GET')await held;await r.fallback();};
    await s.page.route('**/office-attendance?*',slow);await s.page.locator('dialog [type=submit]').click();await s.page.locator('.ptn-toast',{hasText:'Check-in tadi sudah tercatat'}).waitFor({timeout:30000});
    assert.equal((await s.page.locator('.of-today__card').innerText()).trim(),'Memuat…');release();await s.page.locator('.of-today__title',{hasText:'Masuk'}).waitFor({timeout:30000});await s.page.unroute('**/office-attendance?*',slow);
    await waitText(s.page,/Perlu ditinjau/);
    assert.equal(/palsu/.test(await s.page.locator('#of-panel').innerText()),false,'staff never see the suspicion');
    await noOverflow(s.page,'staff');
    // A page left open past midnight (WIB) moves to the new day by itself: opened yesterday at 23:59:50 there is no entry yet.
    const late=await s.page.context().newPage(),midnight=Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now())+'T00:00:00+07:00');
    await late.clock.install({time:midnight-10000});await late.goto(f.portalBase+'/msa-office.html');
    await late.locator('.of-today__title',{hasText:'Belum check-in'}).waitFor({timeout:30000});await late.clock.fastForward(31000);
    await late.locator('.of-today__title',{hasText:'Masuk'}).waitFor({timeout:30000});
    // A rejected leave is not a leave of today, and the day is still open for a check-in (old text: "check-in belum bisa dilakukan. Hubungi supervisor Anda.").
    const refused=await s.page.context().newPage();await refused.route('**/api/**',async route=>{
      if(route.request().method()!=='GET'||!/attendance(\?|%3F)uid/.test(route.request().url()))return route.fallback();
      const response=await route.fetch(),body=await response.json();for(const row of body.records)Object.assign(row,{kind:'leave',leave:{type:'cuti'},status:'rejected',checkIn:null,checkOut:null});return route.fulfill({response,json:body});
    });
    await refused.goto(f.portalBase+'/msa-office.html');await refused.locator('.of-today__title',{hasText:'Cuti tidak disetujui'}).waitFor({timeout:30000});assert.deepEqual(await refused.locator('.of-today__card [data-act=step]').evaluateAll(b=>b.map(x=>[x.innerText.trim(),x.dataset.id])),[['Check-in','']]);await noOverflow(refused,'rejected leave');await refused.close();
    // Leaving after midnight: until 05.00 the open evening of yesterday can still be closed, and the new day can be started as well.
    const yesterday=new Date(midnight-86400000+7*3600000).toISOString().slice(0,10);let evening;
    await late.route('**/api/**',async route=>{
      if(route.request().method()!=='GET'||!/attendance(\?|%3F)uid/.test(route.request().url()))return route.fallback();
      const response=await route.fetch(),body=await response.json();for(const row of body.records){row.date=yesterday;evening=row.id;}return route.fulfill({response,json:body});
    });
    await late.clock.setFixedTime(midnight+1800000);await late.reload();await late.locator('.of-today__title',{hasText:'Masuk kemarin'}).waitFor({timeout:30000});
    assert.deepEqual(await late.locator('.of-today__card [data-act=step]').evaluateAll(b=>b.map(x=>[x.innerText.trim(),x.dataset.id])),[['Check-out kemarin',evening],['Check-in hari ini','']]);
    await noOverflow(late,'after midnight');
    // A refused leave of the new day: its "Ditolak" must not read as if the open evening was refused.
    const today=new Date(midnight+7*3600000).toISOString().slice(0,10);
    await late.route('**/api/**',async route=>{
      if(route.request().method()!=='GET'||!/attendance(\?|%3F)uid/.test(route.request().url()))return route.fallback();
      const response=await route.fetch(),body=await response.json(),row=body.records[0];body.records=[{...row,date:yesterday},{...row,id:'cuti-fiktif',date:today,kind:'leave',leave:{type:'cuti'},status:'rejected',checkIn:null,checkOut:null}];return route.fulfill({response,json:body});
    });
    await late.reload();await late.locator('.of-today__title',{hasText:'Masuk kemarin'}).waitFor({timeout:30000});assert.deepEqual([/Ditolak/.test(await late.locator('.of-today__card').innerText()),await late.locator('.of-today__card [data-act=step]').count()],[false,2]);await late.unroute('**/api/**');
    await late.route('**/api/**',async route=>{
      if(route.request().method()!=='GET'||!/attendance(\?|%3F)uid/.test(route.request().url()))return route.fallback();
      const response=await route.fetch(),body=await response.json();for(const row of body.records)row.date=yesterday;return route.fulfill({response,json:body});
    });
    await late.clock.setFixedTime(midnight+6*3600000);await late.reload();await late.locator('.of-today__title',{hasText:'Belum check-in'}).waitFor({timeout:30000});await late.close();

    // Supervisor reviews in the queue; the staff member sees the decision.
    const v=await open(await login(supervisor));
    await goto(v.page,'tinjau');
    await v.page.locator('#of-tab-tinjau').click();
    await waitText(v.page,/dugaan lokasi palsu[\s\S]*Fiktif of-s[\s\S]*akurasi tidak wajar/);
    await v.page.locator('#of-tab-saya').click();
    await waitText(v.page,/Belum check-in/);
    assert.equal(await v.page.locator('[data-act=step]').innerText(),'Check-in');
    await v.page.locator('#of-tab-tinjau').click();
    // A conflict (the server's own wording) keeps the sheet and the typed reason; sending it again works from the same sheet.
    await v.page.locator('[data-act=accept]').first().click();assert.match(await v.page.locator('dialog').innerText(),/Fiktif of-s/,'the sheet names the person');
    let sent;const conflict=r=>{if(r.request().method()!=='POST')return r.fallback();sent=r.request().postDataJSON();return r.fulfill({status:409,json:{error:'Absensi sudah berubah. Muat ulang sebelum mencoba lagi.'}});};
    await v.page.route('**/api/**',conflict);
    // Accepting needs no note, but the audit trail still says so.
    await v.page.locator('dialog [type=submit]').click();await v.page.locator('dialog .ptn-err',{hasText:'sudah berubah'}).waitFor({timeout:30000});assert.equal(sent.reason,'Diterima tanpa catatan');
    await v.page.locator('dialog #of-reason').fill('Rapat di gedung sebelah');await v.page.locator('dialog [type=submit]').click();
    await v.page.locator('dialog .ptn-err',{hasText:'sudah berubah sejak lembar dibuka'}).waitFor({timeout:30000});await v.page.unroute('**/api/**',conflict);
    assert.equal(await v.page.locator('dialog #of-reason').inputValue(),'Rapat di gedung sebelah');await submit(v.page);
    await waitText(v.page,/Tidak ada yang perlu ditinjau/);
    assert.equal(await v.page.evaluate(()=>document.activeElement.id),'of-tab-tinjau','the keyboard stays on the open tab');
    await noOverflow(v.page,'review');
    await s.page.reload();await waitText(s.page,/Diterima[\s\S]*Rapat di gedung sebelah/);
    // A failed location read keeps the sheet open and offers an explicit no-location choice (no window.confirm).
    await s.page.evaluate(()=>{window.locationReads=0;navigator.geolocation.getCurrentPosition=(ok,fail)=>{window.locationReads++;fail({code:1,message:'denied'});};});
    s.page.on('dialog',d=>{throw new Error('unexpected native dialog: '+d.message());});
    await s.page.locator('[data-act=step]').click();
    await s.page.locator('dialog [type=submit]').click();
    await s.page.locator('dialog .of-noloc:not([hidden])').waitFor({timeout:30000});
    assert.match(await s.page.locator('dialog .ptn-err').innerText(),/Izinkan lokasi di setelan situs/);
    await s.page.locator('dialog input[name=noLocation]').check();
    // Without an exception the server refuses a reading without location (old: recorded as "tanpa lokasi").
    await s.page.locator('dialog [type=submit]').click();
    await s.page.waitForFunction(()=>/Lokasi perangkat diperlukan/.test(document.querySelector('dialog .ptn-err:not([hidden])')?.innerText??''),null,{timeout:30000});
    await s.page.locator('dialog [data-close]').click();
    assert.equal(await s.page.evaluate(()=>window.locationReads),1,'no-location confirmation must not read GPS again');
    assert.deepEqual([m.errors,s.errors,v.errors],[[],[],[]]);

    // A5: Superadmin grants and revokes an exception from the Pengecualian tab.
    const rootAccount=await f.account();
    await f.root.collection('msaAccounts').doc(rootAccount.uid).update({category:'staff',fullName:'Fiktif root'});
    await f.putGrant('of-root',rootAccount.uid,'platform-superadmin',{type:'platform'});
    // A tab that got no answer stays and can be loaded again; one that is refused stays hidden.
    const isSites=url=>url.pathname.endsWith('/office-sites');await m.page.route(isSites,route=>route.fulfill({status:500,json:{error:'Uji'}}));await goto(m.page,'kantor');await m.page.reload();
    await m.page.getByText('Titik kantor tidak dapat ditampilkan').waitFor();await m.page.unroute(isSites);await m.page.locator('#of-panel [data-act=retry]').click();await m.page.locator('[data-act=site-add]').waitFor();await m.page.waitForFunction(()=>document.activeElement.id==='of-tab-kantor');
    assert.equal(await m.page.locator('#of-tab-kecuali').count(),0,'manager sees no exceptions tab');
    const r=await open(await login(rootAccount));
    await goto(r.page,'kecuali');
    await r.page.locator('#of-tab-kecuali').click();
    await r.page.locator('[data-act=exc-add]').click();
    assert.equal(await r.page.locator('dialog #ex-q').getAttribute('maxlength'),'80');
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {PassThrough} from 'node:stream';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {runPilot,stopPilot,PILOT_USERNAME,PIC_USERNAME,PILOT_PORTS} from '../local-auth-pilot.mjs';
import {portOccupied,waitFor} from '../local-demo.mjs';
import {fixtureNativeDialog} from './fixtures/msa-native-dialog.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// UI 2A: halaman Mitra (daftar, tambah dengan duplikat lunak, detail, kontak, arsip) dan Jenis mitra (Superadmin).
// Memakai pilot portal dengan ABC_MSA_AUTHZ=1 + ABC_MSA_AUTHZ_M3=1 di namespace test-*; data fiktif saja.
test('UI 2A: direktori mitra, kontak, arsip, jenis mitra dan keadaan wajib',{timeout:900000},async()=>{
  const previous={authz:process.env.ABC_MSA_AUTHZ,m3:process.env.ABC_MSA_AUTHZ_M3};
  process.env.ABC_MSA_AUTHZ='1';process.env.ABC_MSA_AUTHZ_M3='1';
  const password=randomBytes(24).toString('base64url'),picPassword=randomBytes(24).toString('base64url'),opened=[];
  const nativeCredentials=new Map([[PILOT_USERNAME,{password}],[PIC_USERNAME,{password:picPassword}]]);
  const input=new PassThrough();let ready,reject;const prepared=new Promise((resolve,fail)=>{ready=resolve;reject=fail;});
  const running=runPilot({unified:true,input,output:new PassThrough(),setupPrompt:options=>fixtureNativeDialog({...options,...nativeCredentials.get(options.username)}),open:async options=>opened.push(options.adminOrigin+'/'),log:()=>{},onReady:ready});running.then(()=>reject(Error('MSA belum siap')),reject);
  let browser;
  try{
    const f=await prepared,origin=f.options.adminOrigin;
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const context=await browser.newContext({locale:'id-ID',viewport:{width:390,height:900}}),page=await context.newPage();
    const errors=[],kindRequests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(r.url().includes('/api/stage9a/partner-kinds'))kindRequests.push(r.url());});
    const screenshots=path.resolve('.emulator-data/msa-partners-qa/screenshots');await mkdir(screenshots,{recursive:true});
    // Tangkapan 4 lebar: tanpa overflow horizontal, target ketuk ≥48 px (kecuali kerangka), teks ≥12 px.
    const capture=async name=>{
      for(const width of [360,390,768,1365]){
        await page.setViewportSize({width,height:900});await page.waitForTimeout(400);
        const hideNav=await page.addStyleTag({content:'#msa-navigation{display:none!important}'});
        await page.screenshot({path:path.join(screenshots,name+'-'+width+'.png'),fullPage:true});await hideNav.evaluate(n=>n.remove());
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' overflow horizontal pada '+width);
        assert.deepEqual(await page.locator('main :is(button,a):visible,dialog :is(button,a):visible').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().height<47.5).map(n=>({text:n.textContent,height:n.getBoundingClientRect().height}))),[],name+' target ketuk <48 px pada '+width);
        assert.deepEqual(await page.locator('main :is(h1,h2,p,span,strong,a,button,label,li):visible,dialog :is(h2,p,label,button):visible').evaluateAll(nodes=>nodes.filter(n=>[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())&&parseFloat(getComputedStyle(n).fontSize)<12).map(n=>n.textContent.trim().slice(0,30))),[],name+' teks <12 px pada '+width);
      }
      await page.setViewportSize({width:390,height:900});
    };
    const login=async(username,value)=>{await page.goto(origin+'/#masuk');await page.locator('#portal-username').fill(username);await page.locator('#portal-password').fill(value);await page.locator('#portal-login button[type=submit]').click();await page.waitForSelector('#portal-workspace:not([hidden])');};
    const api=async(route,body)=>page.evaluate(async({route,body})=>{const {msaFetch}=await import('/msa-session.js');const r=await msaFetch(route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};},{route,body});
    const sheetDone=async(label)=>{await page.locator('dialog #ptn-reason').fill('Pembaruan uji fiktif');await page.locator('dialog [type=submit]').click();if(label!==false)await page.locator('dialog').waitFor({state:'detached'});};
    for(const username of [PILOT_USERNAME,PIC_USERNAME]){
      await page.goto(origin+'/local-account-setup.html');await page.locator('#setup-username').selectOption(username);await page.locator('#setup-form button').click();
      await page.waitForFunction(()=>document.querySelector('#setup-status').textContent.includes('Kata sandi tersimpan'));
    }
    await login(PILOT_USERNAME,password);
    // D2: Superadmin A1 tidak otomatis Superadmin model baru; berikan grant platform-superadmin fiktif lewat jalur fixture tepercaya.
    {const root=f.context.root,uid=(await api('/api/portal/session')).body.uid,a=(await root.collection('msaAccounts').doc(uid).get()).data()??{},legacy=(await root.collection('adminAccounts').doc(uid).get()).data()??{};
      await root.collection('msaRoleGrants').doc('test-ui-superadmin').set({id:'test-ui-superadmin',uid,roleId:'platform-superadmin',scope:{type:'platform'},status:'active',revision:1,accountRevision:a.revision??legacy.revision,identityRevision:a.identity?.revision??a.revision??(await root.collection('msaLegacyUsernameLinks').doc(uid).get()).data()?.revision,validFrom:0,source:'migration'});}
    const profile=(await api('/api/portal/session')).body;assert.equal(profile.role,'superadmin');assert.ok(profile.organizations.some(o=>o.modules.some(m=>m.href==='/msa-partners.html')),'modul Mitra tersedia');
    const partnerRoute=/\/api\/stage9a\/organizations\/[^/]+\/partners(\?.*)?$/;

    // 1. Daftar kosong, kartu jumlah dari API, saringan.
    await page.goto(origin+'/msa-partners.html');await page.waitForSelector('#ptn-list .ui-state');
    assert.equal(await page.locator('h1').first().textContent(),'Mitra');
    assert.match(await page.locator('#ptn-list').innerText(),/Belum ada mitra/);
    assert.match(await page.locator('.ptn-hero').innerText(),/^0\s*mitra aktif/);
    assert.equal(await page.locator('[data-act=add].ui-btn--primary').count(),1);
    await capture('mitra-kosong');

    // Without the kinds the form cannot be completed: say so, and ask for them again on the next press.
    const isKinds=url=>url.pathname.endsWith('/partner-kinds');await page.route(isKinds,route=>route.fulfill({status:500,json:{error:'Uji'}}));await page.reload();await page.waitForSelector('.ptn-hero');
    await page.locator('[data-act=add]').click();await page.getByText('Jenis mitra belum dapat dimuat.').waitFor();assert.equal(await page.locator('dialog[open]').count(),0);
    await page.unroute(isKinds);await page.locator('[data-act=add]').evaluate(b=>{b.focus();b.click();b.click();});await page.locator('dialog #ptn-kind option').nth(1).waitFor({state:'attached'});await page.waitForTimeout(300);assert.equal(await page.locator('dialog[open]').count(),1);await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'detached'});

    // 2. Tambah mitra, lalu mitra dengan nama sama → peringatan duplikat lunak + tautan "Lihat".
    const add=async()=>{
      await page.locator('[data-act=add]').click();await page.locator('dialog #ptn-name').waitFor();
      await page.locator('dialog #ptn-name').fill('Gereja Uji Fiktif');await page.locator('dialog #ptn-kind').selectOption({index:1});await page.locator('dialog #ptn-area').fill('Wilayah Uji');
    };
    await add();await capture('mitra-tambah');await sheetDone();
    await page.waitForSelector('.ptn-card');
    assert.match(await page.locator('.ptn-card').first().innerText(),/Gereja Uji Fiktif[\s\S]*Aktif/);
    assert.match(await page.locator('.ptn-hero').innerText(),/^1\s*mitra aktif/);
    await add();await sheetDone(false);
    await page.locator('dialog a:has-text("Lihat Gereja Uji Fiktif")').waitFor();
    assert.match(await page.locator('dialog [role=status]').innerText(),/tetap berhasil/);
    await page.locator('dialog a:has-text("Lihat Gereja Uji Fiktif")').click();
    await page.waitForSelector('#ptn-h1:has-text("Gereja Uji Fiktif")');await page.locator('dialog').waitFor({state:'detached'});
    assert.match(page.url(),/#mitra\//);

    // 3. Detail: kontak (pengguna berizin) dengan tautan wa.me dan mailto, kontak utama, riwayat kosong.
    await page.waitForSelector('[data-act=contact-add]');
    assert.match(await page.locator('.ptn-section').last().innerText(),/Belum ada pelayanan dengan mitra ini/);
    await page.locator('[data-act=contact-add]').click();
    await page.locator('dialog #ptn-c-name').fill('Kontak Uji');await page.locator('dialog #ptn-c-role').fill('Koordinator');
    // A number too short and an incomplete address are named at the field; dashes and spaces are taken out before sending.
    const wa=page.locator('dialog #ptn-c-wa'),mail=page.locator('dialog #ptn-c-mail'),message=n=>n.evaluate(x=>x.validationMessage),send=page.locator('dialog [type=submit]');
    await page.locator('dialog #ptn-reason').fill('Kontak baru');
    await wa.fill('0812-34');await send.click();assert.equal(await message(wa),'Isi 7–20 angka, boleh diawali +.');
    await wa.fill('0812-3456-7890');await mail.fill('kontak@kantor');await send.click();assert.equal(await message(mail),'Tulis email lengkap, misalnya nama@contoh.id.');
    await mail.fill('kontak.uji@example.test');await sheetDone();
    await page.waitForSelector('.ptn-contact');
    assert.equal(await page.locator('.ptn-contact a[href="https://wa.me/6281234567890"]').count(),1);
    assert.equal(await page.locator('.ptn-contact a[href="mailto:kontak.uji@example.test"]').count(),1);
    await page.locator('[data-act=contact-primary]').click();await sheetDone();
    await page.waitForSelector('.ptn-contact .ui-badge:has-text("Kontak utama")');
    await capture('mitra-detail');
    // A number stored without its first 0 (Excel drops it) still opens an Indonesian chat, not +81.
    const noZero=/\/partners\/[^/]+(\/contacts)?(\?.*)?$/;await page.route(noZero,async route=>{if(route.request().method()!=='GET')return route.fallback();const response=await route.fetch();return route.fulfill({response,body:(await response.text()).replaceAll('"081234567890"','"81234567890"')});});
    await page.reload();await page.locator('.ptn-contact a',{hasText:'WhatsApp 81234567890'}).waitFor();assert.equal(await page.locator('.ptn-contact a[href="https://wa.me/6281234567890"]').count(),1);
    await page.unroute(noZero);await page.reload();await page.waitForSelector('.ptn-contact .ui-badge:has-text("Kontak utama")');

    // 3b. Two people edit the same partner: the later save is refused, its input stays, and reopening the sheet shows the current data and saves.
    const other=await context.newPage();await other.goto(page.url());await other.waitForSelector('[data-act=edit]');
    const edit=async(p,area)=>{await p.locator('[data-act=edit]').click();await p.locator('dialog #ptn-area').fill(area);await p.locator('dialog #ptn-reason').fill('Perubahan area fiktif');};
    const leaveAsks=()=>page.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;});
    assert.equal(await leaveAsks(),false);await edit(page,'Wilayah Kedua');assert.equal(await leaveAsks(),true);
    await edit(other,'Wilayah Pertama');await other.locator('dialog [type=submit]').click();await other.locator('dialog').waitFor({state:'detached'});await other.close();
    await page.locator('dialog [type=submit]').click();await page.locator('dialog .ptn-err').filter({hasText:'buka lagi'}).waitFor();
    assert.equal(await page.locator('dialog #ptn-area').inputValue(),'Wilayah Kedua');assert.notEqual(await page.locator('dialog .ptn-err').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('Wilayah Pertama'));
    await page.locator('dialog [data-close]').first().click();await page.getByRole('button',{name:'Buang isian'}).click();await page.waitForFunction(()=>!document.querySelector('dialog'));
    assert.equal(await leaveAsks(),false);await page.locator('[data-act=edit]').click();assert.equal(await page.locator('dialog #ptn-area').inputValue(),'Wilayah Pertama');
    // Three minutes before the session ends a warning shows above an open sheet; at the end the sign-in page says why. Only the page is told another end time.
    const ending=await page.context().newPage(),endsIn=ms=>async r=>{const a=await r.fetch();await r.fulfill({response:a,json:{...await a.json(),expiresAt:Date.now()+ms}});};
    await ending.route('**/api/portal/session',endsIn(183000));await ending.goto(origin+'/msa-partners.html');await ending.locator('[data-act=add]').click();
    await ending.locator('dialog[open] #msa-session-warning:has-text("Sesi berakhir pukul")').waitFor();await ending.locator('#msa-session-warning button').click();assert.equal(await ending.locator('#msa-session-warning').count(),0);
    await ending.unroute('**/api/portal/session');let ended=false;await ending.route('**/api/portal/session',r=>ended?r.fulfill({status:401,json:{error:'Sesi berakhir. Masuk kembali.'}}):(ended=true,endsIn(2000)(r)));
    await ending.goto(origin+'/msa-partners.html');await ending.waitForURL(origin+'/#masuk');await ending.locator('#portal-feedback:has-text("Sesi berakhir. Masuk kembali.")').waitFor();
    assert.equal(await ending.evaluate(()=>!!(document.querySelector('#portal-feedback').compareDocumentPosition(document.querySelector('#portal-login'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);await ending.close();
    await page.locator('dialog #ptn-area').fill('Wilayah Uji');await page.locator('dialog #ptn-reason').fill('Perubahan area fiktif');
    // While a save is on its way the sheet says so and cannot be closed.
    let release;const held=new Promise(ok=>{release=ok;}),hold=async r=>{if(r.request().method()==='POST')await held;return r.fallback();};await page.route('**/api/stage9a/**',hold);
    await page.locator('dialog [type=submit]').click();await page.locator('dialog [type=submit]').filter({hasText:'Menyimpan…'}).waitFor();await page.keyboard.press('Escape');await page.locator('dialog [data-close]').first().click();
    assert.equal(await page.locator('dialog[open]').count(),1);release();await page.locator('dialog').waitFor({state:'detached'});await page.unroute('**/api/stage9a/**',hold);
    // A lost answer: the sheet does not claim that nothing changed, and the second press sends the same request ID.
    const ids=[],lose=async r=>{if(r.request().method()!=='POST')return r.fallback();ids.push(r.request().postDataJSON().requestId);return ids.length===1?r.abort():r.fallback();};await page.route('**/api/stage9a/**',lose);
    await page.locator('[data-act=edit]').click();await page.locator('dialog #ptn-reason').fill('Uji jawaban hilang');await page.locator('dialog [type=submit]').click();await page.locator('dialog .ptn-err',{hasText:'belum pasti tersimpan'}).waitFor();assert.equal(await page.evaluate(()=>document.activeElement.type),'submit','a failed save keeps the focus on the button');
    await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached'});await page.unroute('**/api/stage9a/**',lose);assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);

    // 4. Tanpa izin kontak (403 dari rute kontak): kartu gembok, tidak ada kontak maupun tautan.
    const contactsRoute=/\/api\/stage9a\/organizations\/[^/]+\/partners\/[^/]+\/contacts(\?.*)?$/;
    await page.route(contactsRoute,r=>r.fulfill({status:403,json:{error:'Tidak ada izin.'}}));
    await page.reload();await page.waitForSelector('.ptn-lock');
    assert.equal(await page.locator('.ptn-contact').count(),0);assert.equal(await page.locator('a[href^="https://wa.me/"],a[href^="mailto:"]').count(),0);
    assert.match(await page.locator('.ptn-lock').innerText(),/Kontak tidak dapat Anda lihat/);
    await capture('mitra-gembok');
    await page.unroute(contactsRoute);await page.reload();await page.waitForSelector('.ptn-contact');

    // 5. Arsipkan (lembar konfirmasi + alasan wajib), lalu aktifkan kembali.
    await page.locator('[data-act=archive]').click();
    assert.match(await page.locator('dialog h2').innerText(),/^Arsipkan Gereja Uji Fiktif\?/);
    await sheetDone();
    await page.waitForSelector('[data-act=reactivate]');assert.match(await page.locator('.ptn-title').innerText(),/Diarsipkan/);
    await page.locator('[data-act=reactivate]').click();await sheetDone();
    await page.waitForSelector('[data-act=archive]');assert.match(await page.locator('.ptn-title').innerText(),/Aktif/);

    // 6. Daftar: cari, saring, lepas saringan.
    await page.locator('a[aria-label="Kembali ke daftar mitra"]').click();await page.waitForSelector('#ptn-q');await page.waitForSelector('.ptn-card');
    // The arrow is a real Back: the history does not grow, so the phone's Back button does not reopen the partner.
    const steps=await page.evaluate(()=>history.length);await page.locator('a.ptn-card,.ptn-card a').first().click();await page.locator('a[aria-label="Kembali ke daftar mitra"]').click();await page.waitForSelector('.ptn-card');
    assert.equal(await page.evaluate(()=>history.state?.fromList),undefined);await page.goForward();await page.locator('a[aria-label="Kembali ke daftar mitra"]').waitFor();await page.goBack();await page.waitForSelector('.ptn-card');assert.ok(await page.evaluate(()=>history.length)<=steps+1);
    // The list is loaded again and returns to the partner that was opened.
    await page.waitForFunction(()=>document.activeElement?.matches('#ptn-list a[href^="#mitra/"]'));
    await capture('mitra-daftar');
    await page.locator('#ptn-q').fill('zzz-tidak-ada');await page.waitForSelector('#ptn-list [data-act=clear]');
    assert.match(await page.locator('#ptn-list').innerText(),/Tidak ada mitra yang cocok/);
    await page.locator('[data-act=clear]').click();await page.waitForSelector('.ptn-card');
    await page.locator('#ptn-filter:not([open]) summary').click();await page.locator('[data-filter=status][data-value=archived]').click();await page.waitForSelector('#ptn-list [data-act=clear]');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.value),'archived','the redraw keeps focus on the chosen chip');
    await page.locator('[data-act=clear]').click();await page.waitForSelector('.ptn-card');
    await page.locator('[data-filter=area]').first().waitFor();

    // 7. Keadaan wajib lewat route mock: galat (dengan Coba lagi), ditolak (tanpa data), berhasil memuat ulang.
    await page.route(partnerRoute,r=>r.fulfill({status:500,json:{error:'Galat uji.'}}));
    await page.reload();await page.waitForSelector('#ptn-list .ui-state--error');
    assert.match(await page.locator('#ptn-list').innerText(),/Coba lagi/);await capture('mitra-galat');
    await page.unroute(partnerRoute);await page.locator('[data-act=retry-list]').click();await page.waitForSelector('.ptn-card');
    await page.route(partnerRoute,r=>r.fulfill({status:403,json:{error:'Tidak ada izin.'}}));
    await page.reload();await page.waitForSelector('.ptn-denied');
    assert.match(await page.locator('.ptn-denied').innerText(),/Tidak ada data mitra yang ditampilkan/);assert.equal(await page.locator('.ptn-card').count(),0);
    await capture('mitra-ditolak');await page.unroute(partnerRoute);

    // 8. Jenis mitra (Superadmin): tambah, ganti label, urutan, arsip; tanpa tombol hapus.
    await page.goto(origin+'/msa-partner-kinds.html');await page.waitForSelector('.ptn-kind');
    assert.equal(await page.locator('h1').first().textContent(),'Jenis mitra');
    assert.match(await page.locator('.ptn-note').innerText(),/tidak dihapus/);
    assert.equal(await page.locator('button:has-text("Hapus")').count(),0);
    await capture('jenis-daftar');
    await page.locator('[data-act=add]').click();await page.locator('dialog #ptn-k-label').fill('Jenis Uji Fiktif');await sheetDone();
    const row=page.locator('.ptn-kind:has-text("Jenis Uji Fiktif")');await row.waitFor();
    const labels=async()=>page.locator('.ptn-kind__body strong').allInnerTexts();
    const before=await labels(),at=before.indexOf('Jenis Uji Fiktif');assert.ok(at>0,'jenis baru harus bukan yang pertama');
    await row.locator('[data-act=up]').click();await page.waitForFunction(i=>document.querySelectorAll('.ptn-kind__body strong')[i-1]?.textContent==='Jenis Uji Fiktif',at);
    await row.locator('[data-act=rename]').click();await page.locator('dialog #ptn-k-label').fill('Jenis Uji Diganti');await sheetDone();
    const renamed=page.locator('.ptn-kind:has-text("Jenis Uji Diganti")');await renamed.waitFor();
    await renamed.locator('[data-act=archive]').click();await sheetDone();
    await page.waitForSelector('.ptn-kind:has-text("Jenis Uji Diganti") .ui-badge:has-text("Diarsipkan")');
    await capture('jenis-arsip');

    // 9. Non-Superadmin (PIC): halaman Jenis mitra menolak tanpa permintaan data jenis.
    await api('/api/portal/logout',{});await page.goto(origin+'/');await login(PIC_USERNAME,picPassword);
    kindRequests.length=0;
    await page.goto(origin+'/msa-partner-kinds.html');await page.waitForSelector('.ptn-denied');
    assert.match(await page.locator('.ptn-denied').innerText(),/Halaman ini khusus Superadmin/);assert.equal(kindRequests.length,0);assert.equal(await page.locator('.ptn-kind').count(),0);
    await capture('jenis-ditolak');
    assert.deepEqual(errors,[]);
    console.log('PASS UI 2A screenshots: '+screenshots);
  }finally{
    for(const [key,value] of [['ABC_MSA_AUTHZ',previous.authz],['ABC_MSA_AUTHZ_M3',previous.m3]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    await browser?.close();await stopPilot({log:()=>{}});await running;await waitFor(async()=>!(await Promise.all(PILOT_PORTS.map(portOccupied))).some(Boolean),{timeout:10000});
  }
});

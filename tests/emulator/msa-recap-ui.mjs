import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 2H-c-3 Chrome e2e against the real portal admin server + Firestore emulator (fictional data, test-* namespace).
const secret='Penghubung UI Rahasia';

test('2H-c Chrome 360/768/1365 px: nav, totals, imported badge, blanks, filters, export, contact column and denied view',{timeout:240000},async t=>{
  const f=await authzFixture(t),reader=await f.account(),plain=await f.account(),viewer=await f.account();
  for(const u of [reader,plain])await f.root.collection('msaAccounts').doc(u.uid).update({category:'staff'});
  await f.putGrant('rcui-reader',reader.uid,'staff',f.orgScope(coreOrgA));
  await f.role('rcui-events-only','Pembaca rekap tanpa kontak',['events:read']);
  await f.putGrant('rcui-plain',plain.uid,'rcui-events-only',f.orgScope(coreOrgA));
  await f.putGrant('rcui-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  for(const u of [reader,plain,viewer])assert.equal((await f.grant(u,coreOrgA,'viewer')).status,200);
  for(const id of ['prog-ui','prog-ui-2'])await f.root.collection('msaCorePrograms').doc(id).set({id,organizationId:coreOrgA,name:id==='prog-ui'?'Pojok Ceria':'Program Dua',status:'active',revision:1});
  await f.root.collection('msaPartnerContacts').doc('kontak-ui').set({id:'kontak-ui',partnerId:'mitra-ui',organizationId:coreOrgA,name:secret,role:'Penghubung',whatsapp:'+628120008888',email:'ui@example.test',primary:true,status:'active',revision:1});
  const put=(id,patch)=>f.root.collection('msaServiceEvents').doc(id).set({id,organizationId:coreOrgA,name:id,startDate:'2026-03-10',startAt:Date.parse('2026-03-10T02:00:00Z'),status:'published',revision:1,...patch});
  await put('ui-live',{name:'Live UI Satu',programId:'prog-ui',partnerId:'mitra-ui',partnerSnapshot:{name:'Mitra UI'},partnerContactId:'kontak-ui',childrenServed:10,adultsServed:2});
  await put('ui-blank',{name:'Live UI Kosong',startDate:'2026-04-10',startAt:Date.parse('2026-04-10T02:00:00Z'),programId:'prog-ui-2',childrenServed:null,adultsServed:4});
  await put('ui-import',{name:'Impor UI',startDate:'2025-12-01',startAt:Date.parse('2025-12-01T02:00:00Z'),programId:'prog-ui',childrenServed:20,adultsServed:3,imported:{batchId:'batch-ui',tab:'Riwayat',row:2,at:1},importedFields:{organizationName:'Organisasi Uji',programName:'Pojok Ceria',partnerName:'Mitra Impor'}});

  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800},acceptDownloads:true});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {context,page,errors};};
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024],[1365,900]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: overflow at ${width}px`);
      }
      await page.setViewportSize({width:360,height:800});
    };
    const gotoRecap=async page=>{
      await page.goto(f.portalBase+'/msa-events.html');
      await page.locator('#modul > summary').click();
      const link=page.locator('#msa-navigation a[href="/msa-recap.html"]');
      await link.first().waitFor({state:'visible'});
      await Promise.all([page.waitForURL('**/msa-recap.html'),link.first().click()]);
      await page.getByRole('heading',{name:'Rekap riwayat',exact:true}).waitFor();
      await page.locator('.recap-totals').waitFor();
    };

    // Reader with contact permission.
    const r=await open(await login(reader)),page=r.page;
    await gotoRecap(page);
    const totals=await page.locator('.recap-totals').innerText();
    assert.match(totals,/Pelayanan\s*3/);assert.match(totals,/Anak\s*30\s*\(dari 2 pelayanan yang tercatat; 1 belum diisi\)/);assert.match(totals,/Dewasa\s*9\s*\(dari 3 pelayanan yang tercatat\)/);
    assert.equal(await page.getByText('Hasil impor').count()>=1,true);
    assert.equal(await page.locator('.recap-card:has-text("Hasil impor")').count(),1);
    assert.equal(await page.locator('.recap-card:has-text("Live UI Kosong") .ui-sr-only:has-text("Anak belum diisi")').count(),1);
    assert.equal(await page.locator('.recap-card:has-text("Live UI Kosong") [aria-hidden="true"]:has-text("—")').count()>=1,true);
    await noOverflow(page,'Rekap 360');

    // Filter reload. The filters are folded on phones (23 Dec 2026; old: always open above the list).
    await page.locator('.ptn-filter summary').click();
    const reload=page.waitForResponse(res=>res.url().includes('/recap?')&&res.url().includes('year=2025'));
    await page.getByLabel('Tahun',{exact:true}).selectOption('2025');await reload;
    await page.locator('.recap-totals dd',{hasText:'1'}).first().waitFor();
    assert.equal(await page.locator('.recap-card').count(),1);
    assert.match(await page.locator('.recap-totals').innerText(),/Anak\s*20/);
    await noOverflow(page,'Rekap filter');
    await page.getByLabel('Tahun',{exact:true}).selectOption('');
    await page.waitForFunction(()=>document.querySelectorAll('.recap-card').length===3);

    // Contact column only with partner-contact:read (table is visible at wide widths).
    await page.setViewportSize({width:1365,height:900});
    assert.equal(await page.locator('.recap-table th',{hasText:'Kontak mitra'}).count(),1);
    assert.ok((await page.locator('.recap-table').innerText()).includes(secret));
    await noOverflow(page,'Rekap tabel');
    await page.setViewportSize({width:360,height:800});

    // Export download.
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Ekspor XLSX',exact:true}).click()]);
    assert.equal(download.suggestedFilename(),'rekap-riwayat.xlsx');
    assert.deepEqual(r.errors,[],'reader pageerror');await r.context.close();

    // Reader without partner-contact:read: no contact column and no contact text.
    const p=await open(await login(plain));
    await gotoRecap(p.page);
    await p.page.setViewportSize({width:1365,height:900});
    assert.equal(await p.page.locator('.recap-table th',{hasText:'Kontak mitra'}).count(),0);
    assert.equal((await p.page.content()).includes(secret),false);
    assert.deepEqual(p.errors,[],'plain pageerror');await p.context.close();

    // org-viewer: no navigation entry, and the page shows the denied message.
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-events.html');
    await v.page.locator('#modul > summary').click();
    assert.equal(await v.page.locator('#msa-navigation a[href="/msa-recap.html"]').count(),0);
    await v.page.goto(f.portalBase+'/msa-recap.html');
    await v.page.getByText('Akun Anda tidak punya izin untuk melihat rekap riwayat.').waitFor();
    assert.deepEqual(v.errors,[],'viewer pageerror');await v.context.close();
  }finally{await browser.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 2H-b-2 Chrome e2e against the real portal admin server + Firestore emulator (fictional data, test-* namespace).
test('2H-b Chrome: workbook download on Master (editor) and Field (reader), disabled while dirty, no overflow',{timeout:240000},async t=>{
  const f=await authzFixture(t),manager=await f.account(),reader=await f.account();
  for(const u of [manager,reader])await f.root.collection('msaAccounts').doc(u.uid).update({category:'staff'});
  await f.putGrant('wbui-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const editorRole=await f.role('wbui-editor','Penyunting Workbook UI',['organization:read','events:read','events:edit']);
  await f.putGrant('wbui-editor',manager.uid,editorRole,f.orgScope(coreOrgA));
  await f.role('wbui-reader-role','Pembaca susunan acara',['events:read','rundown:read']);
  await f.putGrant('wbui-reader',reader.uid,'wbui-reader-role',f.orgScope(coreOrgA));
  assert.equal((await f.grant(manager,coreOrgA,'manager')).status,200);
  assert.equal((await f.grant(reader,coreOrgA,'viewer')).status,200);
  const token=(await f.signIn(manager)).token;

  const eventId='ev-wb-ui',eventPath=f.eventBase(coreOrgA)+'/'+eventId,rundownPath=eventPath+'/rundown';
  assert.equal((await f.request(eventPath,f.draft({name:'Pelayanan Fiktif Workbook UI',startTime:'11:00'},coreOrgA),f.token)).status,200);
  const json=async(path,fields)=>{const r=await f.request(path,{requestId:randomUUID(),...fields},token);const raw=await r.text();assert.equal(r.status,200,path+' '+raw);return JSON.parse(raw);};
  await json(rundownPath+'/create',{source:{type:'blank'}});
  const saved=await json(rundownPath,{header:{},prepUntilIndex:-1,groups:[],supplies:[],evaluation:[],expectedRevision:1,items:[{agenda:'Welcoming',minutes:15,pics:[{label:'Tim Fiktif WB UI'}]}]});
  await json(rundownPath+'/publish',{expectedRevision:saved.revision,reason:'Terbit uji workbook UI',confirmed:true});

  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{
      const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800},acceptDownloads:true});
      const i=cookie.indexOf('=');await context.addCookies([{name:cookie.slice(0,i),value:cookie.slice(i+1),url:f.portalBase}]);
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      return {page,errors};
    };
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[1365,900]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': overflow at '+width+'px');
      }
      await page.setViewportSize({width:360,height:800});
    };
    const query=new URLSearchParams({org:coreOrgA,event:eventId});
    const download=async(page,button)=>{const [d]=await Promise.all([page.waitForEvent('download'),button.click()]);return d.suggestedFilename();};

    // Master (editor).
    const m=await open(await login(manager)),page=m.page;
    await page.goto(f.portalBase+'/msa-rundown.html?'+query);
    const button=page.getByRole('button',{name:'Unduh workbook (XLSX)'});
    await button.waitFor({state:'visible',timeout:15000});
    assert.equal(await page.locator('#rdn-wb').getByText('Kontak mitra tidak ikut diekspor.').count(),1);
    assert.ok((await button.boundingBox()).height>=48,'touch target >= 48 px');
    assert.equal(await button.isEnabled(),true);
    await noOverflow(page,'Master');
    assert.equal(await download(page,button),'perencanaan-'+eventId+'.xlsx');
    assert.equal(await page.locator('#rdn-wb [role=alert]').innerText(),'');

    // An unsaved edit disables the button and shows the hint (text, not color only).
    await page.locator('details.rdn-info > summary').click();
    await page.locator('#rdn-h-verse').fill('Ayat Fiktif Baru');
    await page.waitForSelector('#rdn-wb button:disabled');
    assert.equal(await page.locator('#rdn-wb').getByText('Simpan perubahan sebelum mengunduh workbook.').count(),1);
    await noOverflow(page,'Master dirty');
    await page.getByRole('button',{name:'Simpan',exact:true}).click();
    await page.waitForSelector('#rdn-wb button:not(:disabled)');
    assert.equal(await page.locator('#rdn-wb').getByText('Simpan perubahan sebelum mengunduh workbook.').count(),0);
    assert.deepEqual(m.errors,[]);

    // Field (reader of the published version).
    const r=await open(await login(reader));
    await r.page.goto(f.portalBase+'/msa-rundown-field.html?'+query);
    const fieldButton=r.page.getByRole('button',{name:'Unduh workbook (XLSX)'});
    await fieldButton.waitFor({state:'visible',timeout:15000});
    assert.equal(await r.page.locator('#fld-wb').getByText('Kontak mitra tidak ikut diekspor.').count(),1);
    assert.ok((await fieldButton.boundingBox()).height>=48,'touch target >= 48 px');
    await noOverflow(r.page,'Field');
    assert.equal(await download(r.page,fieldButton),'perencanaan-'+eventId+'.xlsx');
    assert.deepEqual(r.errors,[]);
  }finally{
    await browser.close();
  }
});

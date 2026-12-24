import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
import {buildWorkbook} from '../../xlsx.js';
import {historyHeaders} from '../../backend/msa-sheet-templates.mjs';
import {columnIds} from '../../backend/msa-import-parser.mjs';

const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 2G-5 Chrome e2e against the real portal admin server + Firestore emulator (fictional data, test-* namespace).
const line=o=>columnIds.map(id=>o[id]??'');
const good={service_date:'01/12/2025',organization_name:'Organisasi Uji',program_name:'Pojok Ceria',service_name:'Pelayanan UI 2G5',partner_name:'Mitra UI',children_count:20,adults_count:4,partner_contact:'Kontak UI Rahasia 0800001'};

test('2G Chrome 360/768/1365 px: nav, XLSX upload, mapping, preview, commit, Firestore check, rollback and 403 denied',{timeout:240000},async t=>{
  const f=await authzFixture(t),manager=await f.account(),viewer=await f.account();
  await f.putGrant('imp-ui-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('imp-ui-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  assert.equal((await f.grant(manager,coreOrgA,'manager')).status,200);
  assert.equal((await f.grant(viewer,coreOrgA,'viewer')).status,200);
  await f.root.collection('msaCorePrograms').doc('prog-ui').set({id:'prog-ui',organizationId:coreOrgA,name:'Pojok Ceria',status:'active',revision:1});

  const file=Buffer.from(await (await buildWorkbook([],{
    sheets:[
      {name:'Riwayat',rows:[historyHeaders,line(good),line({...good,service_date:'05/12/2025',program_name:'Natal',period:'Natal 2024',service_name:'Natal Tinjau',partner_name:'Mitra Natal'})]},
      {name:'Absen',rows:[['No','Nama','Okt','TOTAL'],['1','Anak Fiktif','1','1']]}
    ]
  })).arrayBuffer());

  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {context,page,errors};};
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024],[1365,900]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: overflow at ${width}px`);
      }
      await page.setViewportSize({width:360,height:800});
    };

    const m=await open(await login(manager)),page=m.page;
    await page.goto(f.portalBase+'/msa-events.html');
    await page.locator('#modul > summary').click();
    const link=page.locator('#msa-navigation a[href="/msa-import.html"]');
    await link.first().waitFor({state:'visible'});
    await Promise.all([page.waitForURL('**/msa-import.html'),link.first().click()]);
    await page.getByRole('heading',{name:'Berkas',exact:true}).waitFor();

    const mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    // The button text is Indonesian in every browser language, and the real input covers it, so a tap opens the picker.
    const picker=page.locator('.import-file');assert.match(await picker.innerText(),/Pilih berkas[^]*Belum ada berkas dipilih/);
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),picker.click()]);await chooser.setFiles({name:'uji-2g5.xlsx',mimeType,buffer:file});
    assert.match(await picker.innerText(),/uji-2g5\.xlsx/);
    await page.getByRole('button',{name:'Periksa berkas',exact:true}).click();
    await page.getByText('Tab ini berisi daftar kehadiran anak dan tidak dapat diimpor.').waitFor();
    await noOverflow(page,'Berkas');

    await page.getByRole('button',{name:'Lanjut ke pemetaan',exact:true}).click();
    await page.getByRole('heading',{name:'Pemetaan',exact:true}).waitFor();
    await page.getByLabel('Riwayat',{exact:true}).selectOption({label:'Pojok Ceria'});
    await page.getByRole('button',{name:'Lihat pratinjau',exact:true}).click();
    await page.getByRole('heading',{name:'Pratinjau',exact:true}).waitFor();
    await page.locator('[data-confirm]').first().check();
    await noOverflow(page,'Pratinjau');

    await page.getByRole('button',{name:'Lanjut ke konfirmasi',exact:true}).click();
    await page.getByLabel('Alasan impor',{exact:true}).fill('Impor UI e2e 2G-5');
    await page.getByRole('button',{name:'Impor sekarang',exact:true}).click();
    await page.getByRole('heading',{name:'Hasil & Riwayat Impor',exact:true}).waitFor();
    await noOverflow(page,'Hasil');

    const stored=(await f.root.collection('msaServiceEvents').get()).docs.map(d=>d.data());
    assert.equal(stored.length,2);
    assert.equal(JSON.stringify(stored).includes('Kontak UI Rahasia'),false);

    // Rollback from UI
    await page.getByRole('button',{name:/Batalkan impor ini/}).click();
    const dialog=page.locator('dialog[open]');
    await dialog.waitFor();
    await dialog.getByLabel('Alasan pembatalan',{exact:true}).fill('Uji batal UI 2G-5');
    await dialog.getByRole('button',{name:'Batalkan impor ini',exact:true}).click();
    await dialog.waitFor({state:'detached'});
    await page.getByText('2 pelayanan dihapus. 0 pelayanan dipertahankan karena telah diedit.').waitFor();
    assert.equal((await f.root.collection('msaServiceEvents').get()).size,0);
    assert.deepEqual(m.errors,[],'manager pageerror');await m.context.close();

    // Viewer denied
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-import.html');
    await v.page.getByRole('heading',{name:'Halaman ini tidak dapat Anda buka',exact:true}).waitFor();
    assert.deepEqual(v.errors,[],'viewer pageerror');await v.context.close();
  }finally{await browser.close();}
});

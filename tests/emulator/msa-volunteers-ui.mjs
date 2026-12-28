import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 2D-verify Chrome e2e for the volunteer directory page (fictional data, test-* namespace).
const volunteerName='Relawan Uji Satu';
const phone='+628123459999',mail='ui-relawan@example.test';
const control=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Perubahan relawan fiktif',confirmed:true,...patch});
const profile=(patch={})=>control({status:'active',interests:['Musik'],skills:['Gitar'],preferredChannel:'whatsapp',consent:{contact:true,note:'Setuju dihubungi'},...patch});
const base='/api/stage9a/organizations/'+coreOrgA+'/volunteers';

test('2D-verify Chrome 360/768/1365 px: nav, list, filter, detail, contact reveal, profile edit and denied view',{timeout:240000},async t=>{
  const f=await authzFixture(t),manager=await f.account(),volunteer=await f.account(),viewer=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.root.collection('msaAccounts').doc(volunteer.uid).update({fullName:volunteerName});
  await f.putGrant('volui-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('volui-member',volunteer.uid,'volunteer',f.orgScope(coreOrgA));
  await f.putGrant('volui-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  for(const u of [manager,viewer])assert.equal((await f.grant(u,coreOrgA,'viewer')).status,200);

  const session=await f.signIn(manager),vPath=base+'/'+volunteer.uid;
  assert.equal((await f.request(vPath,profile(),session.token)).status,200);
  assert.equal((await f.request(vPath+'/contact',control({whatsapp:phone,email:mail}),session.token)).status,200);
  await f.root.collection('msaAssignments').doc('tugas-relawan-ui').set({
    id:'tugas-relawan-ui',uid:volunteer.uid,type:'event-pic',
    resource:{type:'event',id:'e-ui',organizationId:coreOrgA},
    status:'active',validFrom:Date.parse('2026-03-01T00:00:00Z'),validUntil:Date.parse('2026-04-01T00:00:00Z')
  });
  await f.root.collection('msaServiceEvents').doc('e-ui').set({id:'e-ui',organizationId:coreOrgA,programId:null,name:'Pelayanan Riwayat Fiktif',startDate:'2026-03-25',startAt:Date.parse('2026-03-25T02:00:00Z')});

  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{
      const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
      await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      return {context,page,errors};
    };
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024],[1365,900]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: overflow at ${width}px`);
      }
      await page.setViewportSize({width:360,height:800});
    };

    // Manager: open volunteer directory via #modul nav.
    const m=await open(await login(manager)),page=m.page;
    await page.goto(f.portalBase+'/msa-events.html');
    await page.locator('#modul > summary').click();
    const link=page.locator('#msa-navigation a[href="/msa-volunteers.html"]',{hasText:'Volunteer'});
    await link.first().waitFor({state:'visible'});
    await Promise.all([page.waitForURL('**/msa-volunteers.html'),link.first().click()]);
    await page.getByRole('heading',{name:'Volunteer',exact:true}).waitFor();
    await page.locator('.vol-summary').waitFor();

    // List assertions: count, volunteer name, contact consent, no contact leakage.
    assert.match(await page.locator('.vol-summary').innerText(),/1\s+Volunteer aktif/);
    const card=page.locator('.vol-card',{hasText:volunteerName});
    await card.waitFor();
    assert.ok((await card.innerText()).includes('Boleh dihubungi: Ya'));
    const listHtml=await page.evaluate(()=>document.body.innerHTML);
    assert.equal(listHtml.includes(phone),false);
    assert.equal(listHtml.includes(mail),false);
    await noOverflow(page,'Relawan list');

    // Filter to inactive -> empty state, then reset to all.
    await page.locator('.ptn-filter summary').click();
    await page.getByLabel('Status',{exact:true}).selectOption('inactive');
    await page.getByRole('button',{name:'Terapkan filter',exact:true}).click();
    await page.getByText('Tidak ada Volunteer yang cocok dengan filter.').waitFor();
    await page.getByLabel('Status',{exact:true}).selectOption('');
    await page.getByRole('button',{name:'Terapkan filter',exact:true}).click();
    await card.waitFor();await page.waitForFunction(()=>document.activeElement.type==='submit');

    // Open detail: hash route, assignment history, contact still hidden until requested.
    await page.getByRole('button',{name:`Detail ${volunteerName}`,exact:true}).click();
    await page.getByRole('heading',{name:volunteerName,exact:true}).waitFor();
    assert.ok((await page.evaluate(()=>location.hash)).startsWith('#relawan='));
    for(const text of ['Pelayanan Riwayat Fiktif','PIC pelayanan','Berakhir','25 Mar 2026'])assert.ok((await page.locator('section[aria-labelledby="vol-assignments-heading"]').innerText()).includes(text),text);
    const detailHtml=await page.evaluate(()=>document.body.innerHTML);
    assert.equal(detailHtml.includes(phone),false);
    assert.equal(detailHtml.includes(mail),false);

    // Reveal separate contact on demand.
    // Text typed in the profile form stays when the contact block changes.
    const typed=page.locator('form[data-form="profile"] input[name="interests"]');await typed.fill('Isian belum disimpan');
    await page.getByRole('button',{name:'Tampilkan kontak',exact:true}).click();
    const contactPanel=page.locator('section[aria-labelledby="vol-contact-heading"]');
    await contactPanel.getByText(phone,{exact:true}).waitFor();
    await contactPanel.getByText(mail,{exact:true}).waitFor();
    assert.equal(await typed.inputValue(),'Isian belum disimpan');

    // A contact change that is not saved yet stays when the profile is saved.
    const contactForm=page.locator('form[data-form="contact"]');
    await contactForm.locator('#contact-wa').fill('0812-3450 999');await contactForm.locator('textarea[name="reason"]').fill('Nomor baru fiktif');

    // Edit profile interests and verify persistence via HTTP detail.
    const form=page.locator('form[data-form="profile"]');
    await form.locator('input[name="interests"]').fill('Musik, Doa');
    await form.locator('textarea[name="reason"]').fill('Perbarui minat relawan fiktif');
    await form.locator('input[name="confirmed"]').check();
    await form.getByRole('button',{name:'Simpan profil',exact:true}).click();
    await page.getByText('Data Volunteer berhasil disimpan.').waitFor();
    const updated=await (await f.request(vPath,undefined,session.token)).json();
    assert.deepEqual(updated.volunteer.interests,['Musik','Doa']);
    assert.ok(updated.volunteer.revision>1);
    await noOverflow(page,'Relawan detail');
    assert.deepEqual([await contactForm.locator('#contact-wa').inputValue(),await contactForm.locator('textarea[name="reason"]').inputValue()],['0812-3450 999','Nomor baru fiktif']);
    // The usual way to write a phone number is accepted and stored as digits.
    // Without its first 0 the number would open a chat in Japan (+81), so it is refused before sending.
    await contactForm.locator('input[name="confirmed"]').check();await contactForm.locator('#contact-wa').fill('812-3450-999');await contactForm.getByRole('button',{name:'Simpan kontak',exact:true}).click();
    await page.getByText('Awali nomor WhatsApp dengan 0 atau +62, misalnya 08123450999.').waitFor();await contactForm.locator('#contact-wa').fill('0812-3450 999');
    await contactForm.locator('input[name="confirmed"]').check();await contactForm.getByRole('button',{name:'Simpan kontak',exact:true}).click();
    await page.getByText('Kontak Volunteer berhasil disimpan.').waitFor();
    assert.equal((await (await f.request(vPath+'/contact',undefined,session.token)).json()).contact.whatsapp,'08123450999');
    // The person already had a profile: the server keeps that one, so the page does not say that the new input is stored.
    await page.route(url=>url.pathname.endsWith(vPath),async route=>{if(route.request().method()!=='POST')return route.fallback();const response=await route.fetch();await route.fulfill({response,json:{...await response.json(),joined:true}});});
    await form.locator('input[name="interests"]').fill('Musik');await form.locator('textarea[name="reason"]').fill('Perbarui minat relawan fiktif lagi');await form.locator('input[name="confirmed"]').check();await form.getByRole('button',{name:'Simpan profil',exact:true}).click();
    await page.getByText('Profil lamanya dipakai, jadi isian Anda tidak disimpan.').waitFor();

    // Back while the account search still runs: the late answer does not bring the add form back.
    await page.goto(f.portalBase+'/msa-volunteers.html');await card.waitFor();
    let answer;const held=new Promise(resolve=>{answer=resolve;});
    await page.route('**/volunteers/candidates*',async route=>{await held;await route.continue();});
    await page.locator('[data-act="open-add"]').click();await page.locator('#vol-cand-q').fill('fiktif');
    const late=page.waitForResponse('**/volunteers/candidates*');await page.getByRole('button',{name:'Cari akun',exact:true}).click();
    await page.goBack();await card.waitFor();answer();await (await late).finished();await page.waitForTimeout(300);
    assert.equal(await page.locator('#vol-add-heading').count(),0);assert.equal(await card.count(),1);
    assert.deepEqual(m.errors,[],'manager pageerror');
    await m.context.close();

    // Viewer without volunteers:read: no nav link and no volunteer data on direct navigation.
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-events.html');
    await v.page.locator('#modul > summary').click();
    assert.equal(await v.page.locator('#msa-navigation a[href="/msa-volunteers.html"]').count(),0);
    assert.equal(await v.page.locator('#msa-navigation a',{hasText:'Volunteer'}).count(),0);
    const res=await v.page.goto(f.portalBase+'/msa-volunteers.html');
    if(res&&res.status()<400&&v.page.url().includes('/msa-volunteers.html')){
      await v.page.getByText('Akun Anda tidak punya izin untuk melihat direktori Volunteer.').waitFor();
    }
    const viewerHtml=await v.page.evaluate(()=>document.body.innerHTML);
    assert.equal(viewerHtml.includes(volunteerName),false);
    assert.equal(viewerHtml.includes(phone),false);
    assert.deepEqual(v.errors,[],'viewer pageerror');
    await v.context.close();
  }finally{await browser.close();}
});

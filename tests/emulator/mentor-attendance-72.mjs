// ATT-1: ukur tampilan absensi Mentor dengan 72 siswa fiktif di 360 dan 390 px.
// Hanya tampilan; tidak mengubah data absensi. Jalankan di bawah emulator:
//   firebase emulators:exec --only firestore,auth "node --test tests/emulator/mentor-attendance-72.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {mentorAccountFixture} from './msa-a2-3-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const TOTAL=72,SHOTS='.emulator-data/att1-screenshots';

test('ATT-1 absensi Mentor 72 siswa: tanpa overflow, CTA tidak menutupi baris, target sentuh cukup',{timeout:240000},async t=>{
  const f=await mentorAccountFixture(t),user=await f.account();
  // Fixture dasar sudah punya 2 siswa aktif di g1; tambah sampai 72 (data fiktif).
  const batch=f.db.batch();
  for(let i=3;i<=TOTAL;i++){
    const name=i%9===0?'Siswa Fiktif Dengan Nama Panjang Sekali Nomor '+String(i).padStart(2,'0'):'Siswa Fiktif '+String(i).padStart(2,'0');
    batch.create(f.root.collection('students').doc('fictional-att1-'+i),{id:'fictional-att1-'+i,name,schoolClass:i%4?'5A':null,schoolId:'s1',groupId:'g1',active:true});
  }
  await batch.commit();
  await mkdir(SHOTS,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await (await browser.newContext({viewport:{width:390,height:844},locale:'id-ID'})).newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(f.mentorBase+'/mentor-account.html');await page.waitForSelector('#account-username');
    await page.locator('#account-username').fill(user.username);await page.locator('#account-password').fill(user.password);await page.locator('#account-login-form button[type=submit]').click();
    await page.waitForSelector('#account-code');await page.locator('#account-code').fill(await f.issue());await page.locator('#account-activation button').click();
    await page.waitForSelector('[data-account-action=associate]');await page.locator('[data-account-action=associate]').click();
    await page.locator('#account-nav-attendance').click();await page.waitForSelector('#secure-roster-rows .student-row');
    assert.equal(await page.locator('#secure-roster-rows .student-row').count(),TOTAL);
    for(const [width,height] of [[360,740],[390,844]]){
      await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,0));
      const m={width};
      m.overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      // Pencarian dan tab segmen terjangkau: di dalam viewport dan di atas navigasi bawah.
      const reach=async sel=>{const l=page.locator(sel).first();await l.scrollIntoViewIfNeeded();return l.evaluate(n=>{const r=n.getBoundingClientRect(),nav=document.querySelector('#account-navigation').getBoundingClientRect(),limit=nav.height>0?nav.top:innerHeight;return {h:r.height,left:r.left,right:r.right,inView:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=limit+1};});};
      m.search=await reach('#secure-student-search');await page.screenshot({path:SHOTS+'/att1-toolbar-'+width+'.png'});
      m.tabs=[];for(const id of ['all','unmarked','present','excused','absent'])m.tabs.push({id,...await reach('[data-action=roster-tab][data-id='+id+']')});
      m.rows=await page.locator('#secure-roster-rows .student-row').evaluateAll(rows=>({minRow:Math.min(...rows.map(r=>r.getBoundingClientRect().height)),minCheck:Math.min(...rows.map(r=>{const b=r.querySelector('.present-btn').getBoundingClientRect();return Math.min(b.width,b.height);})),minMore:Math.min(...rows.map(r=>{const b=r.querySelector('.status-select').getBoundingClientRect();return Math.min(b.width,b.height);})),rowOverflow:rows.filter(r=>r.scrollWidth>r.clientWidth+1).length,nameClipped:rows.filter(r=>{const n=r.querySelector('.student-name').getBoundingClientRect();return n.right>r.getBoundingClientRect().right+0.5;}).length}));
      // CTA vs baris terakhir di dasar halaman.
      await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(100);
      m.cta=await page.evaluate(()=>{const rows=[...document.querySelectorAll('#secure-roster-rows .student-row')],last=rows.at(-1).getBoundingClientRect(),cta=document.querySelector('.mentor-cta').getBoundingClientRect(),nav=document.querySelector('#account-navigation').getBoundingClientRect(),btn=document.querySelector('[data-action=secure-review]').getBoundingClientRect();const hit=document.elementFromPoint(last.left+last.width/2,last.top+last.height/2);return {lastBottom:last.bottom,ctaTop:cta.top,ctaBottom:cta.bottom,navTop:nav.top,btnH:btn.height,lastVisible:last.top>=0&&last.bottom<=Math.min(cta.top,nav.height>0?nav.top:innerHeight)+1,lastHit:!!hit?.closest('.student-row')};});
      await page.screenshot({path:SHOTS+'/att1-bawah-'+width+'.png'});
      await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:SHOTS+'/att1-atas-'+width+'.png'});
      console.log('ATT1 '+JSON.stringify(m));
      assert.ok(m.overflow<=0,'overflow horizontal '+width+': '+m.overflow);
      assert.ok(m.search.inView&&m.search.h>=44,'pencarian '+width+JSON.stringify(m.search));
      for(const tab of m.tabs)assert.ok(tab.inView&&tab.h>=48,'tab '+tab.id+' '+width+JSON.stringify(tab));
      assert.ok(m.rows.minRow>=64,'tinggi baris '+m.rows.minRow);assert.ok(m.rows.minCheck>=48,'centang '+m.rows.minCheck);assert.ok(m.rows.minMore>=48,'menu status '+m.rows.minMore);
      assert.equal(m.rows.rowOverflow,0);assert.equal(m.rows.nameClipped,0);
      assert.ok(m.cta.btnH>=48&&m.cta.lastVisible&&m.cta.lastHit,'CTA/nav menutupi baris terakhir '+width+JSON.stringify(m.cta));
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

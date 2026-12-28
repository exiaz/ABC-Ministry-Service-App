import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

const require=createRequire(import.meta.url);
let chromium,webkit;
try{({chromium,webkit}=require('playwright'));}
catch{({chromium,webkit}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

const webkitPath=process.env.ABC_RUNDOWN_WEBKIT_PATH;
const engine=webkitPath?'WebKit':'Chrome';

test(`2F ${engine}: event detail, Master, published Field and share confirmation`,async t=>{
  const f=await authzFixture(t);
  const manager=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('rdn-ui-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  // Same as the 2B UI test: the events list needs events:read/edit next to org-manager.
  const editorRole=await f.role('penyunting-rdn-ui','Penyunting Rundown UI',['organization:read','events:read','events:edit']);
  await f.putGrant('rdn-ui-editor',manager.uid,editorRole,f.orgScope(coreOrgA));
  assert.equal((await f.grant(manager,coreOrgA,'manager')).status,200);
  const token=(await f.signIn(manager)).token;

  const eventId='ev-2f-ui';
  const eventPath=f.eventBase(coreOrgA)+'/'+eventId;
  const rundownPath=eventPath+'/rundown';
  const seeded=await f.request(eventPath,f.draft({name:'Pelayanan Fiktif 2F UI',startTime:'11:00'},coreOrgA),f.token);
  assert.equal(seeded.status,200,eventPath+' '+await seeded.text());

  async function json(path,fields){
    const body=fields===undefined?undefined:{requestId:randomUUID(),...fields};
    const response=await f.request(path,body,token);
    const raw=await response.text();
    assert.equal(response.status,200,path+' '+raw);
    return JSON.parse(raw);
  }

  const items=[
    {agenda:'Welcoming',minutes:15,pics:[{label:'Tim Fiktif 2F UI'}]},
    {agenda:'Firman Tuhan',minutes:20,pics:[{label:'Tim Fiktif 2F UI'}]},
    {agenda:'Penutup',minutes:5,pics:[{label:'Tim Fiktif 2F UI'}]}
  ];
  const saveFields={header:{},prepUntilIndex:-1,groups:[],supplies:[],evaluation:[]};
  await json(rundownPath+'/create',{source:{type:'blank'}});
  const saved=await json(rundownPath,{...saveFields,expectedRevision:1,items});
  await json(rundownPath+'/publish',{
    expectedRevision:saved.revision,reason:'Terbit untuk uji browser 2F',confirmed:true
  });

  const login=await f.portalLogin(manager);
  assert.equal(login.response.status,200);
  const cookie=login.cookie;
  const viewports=[{width:360,height:800},{width:768,height:1024},{width:1365,height:900}];
  const screenshots=await mkdtemp(join(tmpdir(),'msa-rundown-ui-'));
  t.diagnostic(engine+' screenshots: '+screenshots);

  const browser=await (webkitPath?webkit:chromium).launch({
    headless:true,executablePath:webkitPath||process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'
  });
  try{
    const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:viewports[0]});
    const separator=cookie.indexOf('=');
    await context.addCookies([{name:cookie.slice(0,separator),value:cookie.slice(separator+1),url:f.portalBase}]);
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=400)console.log('HTTP',r.status(),r.url());});
    const capture=async(name,viewport)=>{
      const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);
      assert.ok(fits,name+' horizontal overflow at '+viewport.width+'×'+viewport.height);
      await page.screenshot({path:join(screenshots,name+'-'+viewport.width+'x'+viewport.height+'.png'),fullPage:true});
    };

    await page.goto(f.portalBase+'/msa-events.html');
    const event=page.locator('#event-list [data-event="'+eventId+'"]');
    await event.waitFor({state:'visible',timeout:15000}).catch(async e=>{console.log('DEBUG url:',page.url(),'errors:',errors.join(' | '),'body:',(await page.locator('body').innerText()).slice(0,800));throw e;});
    // Without an answer the card says so and can be loaded again; the keyboard then lands on its first link.
    const isRundown=url=>url.pathname.endsWith('/rundown');await page.route(isRundown,route=>route.abort());
    await event.click();
    await page.waitForSelector('#event-detail:not([hidden])');
    const card=page.locator('#event-rundown');
    await card.getByText('Belum dapat dimuat.').waitFor({timeout:15000});await page.unroute(isRundown);await card.getByRole('button',{name:/^Coba lagi/}).press('Enter');
    await card.locator('a').first().waitFor({timeout:15000});await page.waitForFunction(()=>document.activeElement===document.querySelector('#event-rundown a'));
    await card.getByRole('link',{name:'Buka Field versi 1',exact:true}).waitFor({state:'visible',timeout:15000});
    await Promise.all([
      page.waitForURL('**/msa-rundown.html?*'),
      card.getByRole('link',{name:'Lanjutkan Master',exact:true}).click()
    ]);
    const master=page.locator('#rundown-root');
    for(const viewport of viewports){
      await page.setViewportSize(viewport);
      const agendaRows=master.locator(viewport.width<1100?'.rdn-item__name':'th[scope="row"]');
      for(const {agenda} of items){
        await agendaRows.filter({hasText:agenda}).waitFor({state:'visible',timeout:15000}).catch(async e=>{console.log('DEBUG master',viewport.width,agenda,page.url(),(await page.content()).slice(0,600));throw e;});
      }
      // Wide table: badges stay on one line, and the agenda and actions stay in view after a sideways scroll.
      if(viewport.width>=1100)assert.deepEqual(await master.locator('.rdn-scroll').evaluate(box=>{box.scrollLeft=9999;const r=box.getBoundingClientRect(),inside=s=>{const c=box.querySelector(s).getBoundingClientRect();return c.left>=r.left-1&&c.right<=r.right+1;};const v=[[...box.querySelectorAll('.rdn-chip')].every(c=>c.offsetHeight<=34),inside('th[scope="row"]'),inside('.rdn-actions')];box.scrollLeft=0;return v;}),[true,true,true]);
      else assert.ok(await master.locator('.rdn-item .rdn-actions').first().evaluate(n=>n.offsetHeight<=56),'five actions on one row');
      await capture('master',viewport);
    }

    const current=await json(rundownPath);
    const draftItems=items.map((item,index)=>({
      ...item,
      id:current.rundown.itemOrder[index],
      agenda:item.agenda==='Penutup'?'Penutup Draf':item.agenda
    }));
    await json(rundownPath,{...saveFields,expectedRevision:current.revision,items:draftItems});

    // Sync from a sheet. The bad link proves the route reaches the service without leaving this machine; the cells are pasted.
    const badLink=await f.request(rundownPath+'/sheet',{url:'https://example.test/sheet'},token);
    assert.equal(badLink.status,400,await badLink.text());
    const beforeSheet=(await json(rundownPath)).rundown;
    await page.setViewportSize(viewports[0]);
    await page.reload();
    await master.getByRole('button',{name:'Ambil dari Google Sheets',exact:true}).click();
    await page.getByText('Sheet tidak dibagikan? Tempel isinya').click();
    await page.locator('#rdn-sh-text').fill([
      ['NO. AUTO','AGENDA','BREAKDOWN','PIC','SUPPORT','MENIT','PERLENGKAPAN','CUE / TRANSISI','MULAI AUTO','SELESAI AUTO','BRIEF SESI','','CEK PER SESI','STATUS'],
      ['1','Welcoming','','Tim Fiktif 2F UI','','25'],
      ['2','Games Fiktif','','Tim Fiktif 2F UI','','10'],
      ['3','Penutup Draf','','Tim Fiktif 2F UI','','5']
    ].map(row=>row.join('\t')).join('\n'));
    await page.getByRole('button',{name:'Periksa isi sheet',exact:true}).click();
    // The answer to a save replaces the draft on screen, so nothing can be typed or opened until it arrives.
    let answer;const held=new Promise(resolve=>answer=resolve),isSave=url=>url.pathname.endsWith('/rundown');
    await page.route(isSave,async route=>{if(route.request().method()==='POST')await held;await route.continue();});
    await page.getByRole('button',{name:'Terapkan dan simpan',exact:true}).click();
    await page.locator('#rdn-savebar',{hasText:'Menyimpan…'}).waitFor({timeout:15000});
    assert.equal(await page.locator('#rundown-root :is(button,input,select,textarea):enabled').count(),0,'the editor waits for the answer to the save');
    answer();await page.getByText('Tersimpan. Waktu dan total diperbarui dari server.').waitFor({timeout:15000});await page.unroute(isSave);
    assert.equal(await master.locator('[data-act=add]').first().isEnabled(),true);
    await master.locator('.rdn-item__name').filter({hasText:'Games Fiktif'}).waitFor({state:'visible',timeout:15000});
    const afterSheet=(await json(rundownPath)).rundown,byName=(r,name)=>r.itemOrder.find(id=>r.items[id].agenda===name);
    assert.deepEqual(afterSheet.itemOrder.map(id=>afterSheet.items[id].agenda),['Welcoming','Games Fiktif','Penutup Draf']);
    assert.equal(byName(afterSheet,'Welcoming'),byName(beforeSheet,'Welcoming'),'a matched item keeps its ID');
    assert.equal(afterSheet.items[byName(afterSheet,'Welcoming')].minutes,25);
    // The saved draft is not published yet, so publishing is the red button and the toast does not cover it.
    const publish=master.getByRole('button',{name:'Tinjau & terbitkan',exact:true});
    assert.match(await publish.getAttribute('class'),/ui-btn--primary/);
    const bar=await page.locator('#rdn-savebar').boundingBox(),toastBox=await page.locator('.ptn-toast').boundingBox();
    assert.ok(toastBox&&toastBox.y+toastBox.height<=bar.y,'the toast sits above the save bar');
    await capture('master-sheet',viewports[0]);
    // Phone on its side: status and buttons share one line, clear of the navigation.
    await page.setViewportSize({width:793,height:261});
    const low=await page.locator('#rdn-savebar').boundingBox(),nav=await page.locator('#msa-navigation').boundingBox();
    assert.ok(low.height<=64&&low.y+low.height<=nav.y,'the sideways save bar stays one line above the navigation');
    await page.setViewportSize(viewports[0]);

    const query=new URLSearchParams({org:coreOrgA,event:eventId});
    await page.goto(f.portalBase+'/msa-rundown-field.html?'+query);
    const field=page.locator('#field-root');
    await field.getByRole('heading',{name:'Penutup',exact:true}).waitFor({state:'visible',timeout:15000});
    assert.doesNotMatch(await field.innerText(),/Penutup Draf/);
    // On the service day the current item is one tap away.
    const published=await json(rundownPath+'/field'),first=published.items.find(i=>i.start);
    await page.evaluate(at=>{const D=Date,off=D.parse(at)-D.now();window.realDate=D;window.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off);}static now(){return D.now()+off;}};document.dispatchEvent(new Event('visibilitychange'));},published.header.startDate+'T'+first.start+':30+07:00');
    await field.locator('#fld-now').getByRole('button',{name:first.agenda,exact:true}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.id),first.id);
    assert.ok(await field.locator('.fld-item.is-now').isVisible());
    await page.evaluate(()=>{window.Date=window.realDate;});
    await field.getByRole('button',{name:'Bagikan ke grup',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'fld-sh');
    const sharing=field.getByRole('region',{name:'Bagikan ke grup'});
    const confirmation=sharing.getByRole('checkbox',{name:'Saya sudah memeriksa tidak ada nama lengkap atau data pribadi anak'});
    assert.equal(await confirmation.isChecked(),false);
    const shareButtons=field.locator('[data-share]');
    assert.ok(await shareButtons.count()>0,'Field share buttons are present');
    for(const button of await shareButtons.all()){
      assert.equal(await button.isDisabled(),true,await button.getAttribute('data-share'));
    }
    await confirmation.focus();
    await page.keyboard.press('Space');
    assert.equal(await confirmation.isChecked(),true);
    for(const action of ['download','pdf','copy']){
      assert.equal(await field.locator('[data-share="'+action+'"]').isEnabled(),true,action);
    }
    for(const viewport of viewports){
      await page.setViewportSize(viewport);
      await capture('field',viewport);
    }

    // Exercise copy when native clipboard permission is denied.
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{
        writeText:async()=>{throw new DOMException('Clipboard access denied','NotAllowedError');}
      }});
    });
    await sharing.getByRole('button',{name:'Salin teks',exact:true}).press('Enter');
    const fallback=sharing.getByRole('textbox',{name:'Teks untuk disalin manual'});
    await fallback.waitFor({state:'visible'});
    const copied=await fallback.inputValue();
    assert.match(copied,/Pelayanan Fiktif 2F UI/);
    assert.match(copied,/Penutup/);
    assert.doesNotMatch(copied,/Penutup Draf/);
    assert.match(await sharing.getByRole('status').innerText(),/salin secara manual/i);
    assert.equal(await fallback.evaluate(input=>document.activeElement===input&&input.selectionStart===0&&input.selectionEnd===input.value.length),true);
    // Returning to the page: the same version leaves everything alone, a newer one replaces the list and asks for the check of names again.
    const reopen=async()=>{await Promise.all([page.waitForResponse(r=>r.url().endsWith('/rundown/field')),page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))]);await page.waitForTimeout(200);};
    // The first return moves the marker off the service day that was simulated above.
    await reopen();await page.evaluate(()=>{window.keptList=document.querySelector('#fld-list ol');});
    await reopen();assert.equal(await page.evaluate(()=>window.keptList.isConnected),true);assert.equal(await confirmation.isChecked(),true);
    await page.route('**/rundown/field',route=>route.fulfill({json:{...published,version:published.version+1}}));
    await reopen();assert.match(await field.locator('#fld-updated').innerText(),new RegExp('versi '+(published.version+1)));assert.equal(await confirmation.isChecked(),false);
    // The service itself can change without a new version: its date, start and PIC are part of what is shared.
    await page.unroute('**/rundown/field');await confirmation.check();
    await page.route('**/rundown/field',route=>route.fulfill({json:{...published,version:published.version+1,header:{...published.header,picLabel:'PIC Fiktif Pengganti'}}}));
    await reopen();assert.match(await field.locator('#fld-updated').innerText(),/Data pelayanan diperbarui/);assert.match(await field.locator('.fld-meta').innerText(),/PIC Fiktif Pengganti/);assert.equal(await confirmation.isChecked(),false);
    const told=await page.locator('.ptn-toast').boundingBox();assert.ok(told.y>=0&&told.y+told.height<=viewports.at(-1).height,'the notice is on the screen, not only at the top of the page');
    await page.unroute('**/rundown/field');
    // A service past midnight keeps its marks: the item that crosses 24.00, and the ones after it on the next date.
    // The clock goes back to last midnight (WIB): a clock ahead of the server would end the session.
    const midnight=Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now())+'T00:00:00+07:00');
    const item=(id,agenda,start,end)=>({id,agenda,start,end,minutes:30,pics:[]}),night={...published,version:published.version+2,header:{...published.header,startDate:new Date(midnight-86400000+7*3600000).toISOString().slice(0,10),start:'22:00',end:'00:30',total:150},items:[item('n1','Ibadah Malam','22:00','23:45'),item('n2','Doa Tahun Baru','23:45','00:15'),item('n3','Penutup Malam','00:15','00:30')]};
    const nightPage=await context.newPage();await nightPage.route('**/rundown/field',route=>route.fulfill({json:night}));
    for(const [time,now,next] of [[-10,'Doa Tahun Baru','Penutup Malam'],[5,'Doa Tahun Baru','Penutup Malam'],[20,'Penutup Malam','tidak ada']]){
      await nightPage.clock.setFixedTime(midnight+time*60000);await nightPage.goto(f.portalBase+'/msa-rundown-field.html?'+query);await nightPage.locator('#fld-now').waitFor();
      const rows=await nightPage.locator('.fld-now__row').allInnerTexts();assert.ok(rows[0].includes(now)&&rows[1].includes(next),time+' '+rows.join(' | '));
    }
    // The service moved after this version was published: the old times get a warning, also in the shared text and image, and no marks.
    night.header.start='22:30';await nightPage.goto(f.portalBase+'/msa-rundown-field.html?'+query);await nightPage.locator('#fld-moved').waitFor();
    assert.match(await nightPage.locator('#fld-moved').innerText(),/Jam mulai pelayanan sekarang 22[.:]30, tetapi/);assert.equal(await nightPage.locator('.fld-now__row').count(),0);assert.equal(await nightPage.locator('.fld-item.is-now,.fld-item.is-next').count(),0);
    assert.equal(await nightPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await nightPage.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.sharedText=text;}}});const draw=CanvasRenderingContext2D.prototype.fillText;window.drawn=[];CanvasRenderingContext2D.prototype.fillText=function(...a){window.drawn.push(a[0]);return draw.apply(this,a);};});
    await nightPage.getByRole('checkbox').first().check();await nightPage.locator('[data-share=copy]').click();await nightPage.waitForFunction(()=>/Perhatian: Jam mulai pelayanan sekarang 22[.:]30/.test(window.sharedText));
    await Promise.all([nightPage.waitForEvent('download'),nightPage.locator('[data-share=download]').click()]);assert.match(await nightPage.evaluate(()=>window.drawn.join(' ')),/Perhatian: Jam mulai pelayanan sekarang/);night.header.start='22:00';
    // A service in Makassar runs on its own clock: 23.00 WIB is 00.00 WITA.
    night.header.timezone='Asia/Makassar';await nightPage.clock.setFixedTime(midnight-60*60000);await nightPage.goto(f.portalBase+'/msa-rundown-field.html?'+query);await nightPage.locator('#fld-now').waitFor();
    assert.match(await nightPage.locator('#fld-now').innerText(),/00[.:]00 WITA/);assert.match(await nightPage.locator('.fld-now__row').first().innerText(),/Doa Tahun Baru/);
    await nightPage.close();

    // The service itself did not load and there is no rundown yet: the page says so, and Muat ulang works.
    await page.route(isRundown,route=>route.fulfill({status:404,json:{error:'Uji'}}));const isEvent=url=>url.pathname.endsWith('/events/'+eventId);await page.route(isEvent,route=>route.fulfill({status:500,json:{error:'Uji'}}));
    await page.goto(f.portalBase+'/msa-rundown.html?'+query);await master.getByText('Nama pelayanan belum dimuat').waitFor();await page.unroute(isRundown);await page.unroute(isEvent);
    await master.locator('.rdn-notice [data-act=reload]').click();await master.locator('#rdn-savebar').waitFor();assert.equal(await master.getByText('Nama pelayanan belum dimuat').count(),0);
    // The first save is stored but its answer is lost. What is typed afterwards is saved as well, without a conflict with the first save.
    await page.setViewportSize(viewports[0]);await page.goto(f.portalBase+'/msa-rundown.html?'+query);
    const add=async agenda=>{await master.locator('[data-act=add]').first().click();await page.locator('#rdn-i-agenda').fill(agenda);await page.getByRole('button',{name:'Terapkan',exact:true}).click();await master.locator('.rdn-item__name').filter({hasText:agenda}).waitFor();assert.match(await page.evaluate(()=>document.activeElement.textContent),new RegExp('Ubah '+agenda),'focus is on the new item');};
    const lost=async route=>{if(route.request().method()!=='POST')return route.continue();await route.fetch();await route.abort();};
    // A lost connection adds a notice but leaves the field in use alone: the next letters go on where the user was.
    // Only the start of the service moved: no item changed, but the published times are old.
    const same=(await json(rundownPath)).rundown,isVersion=url=>/\/rundown\/versions\/\d+$/.test(url.pathname);await page.route(isVersion,route=>route.fulfill({json:{version:{...same,times:{...same.times,items:same.times.items.map(t=>({...t,start:t.start&&'01:01'}))}}}}));
    await master.getByRole('button',{name:'Tinjau & terbitkan',exact:true}).click();await page.locator('#rdn-diff',{hasText:'Butir tidak berubah, tetapi jamnya berubah.'}).waitFor();await page.unroute(isVersion);await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'detached'});
    await page.locator('.rdn-info summary').click();const verse=page.locator('.rdn-info input[data-head]:not([type=time])').first(),old=await verse.inputValue();await verse.fill('Hal');
    // Upright phone with the keyboard open: the save bar takes the place of the hidden navigation, so Android can scroll the field in use clear of it.
    await page.setViewportSize({width:376,height:429});assert.equal(await page.locator('#msa-navigation').isVisible(),false);
    const raised=await page.locator('#rdn-savebar').boundingBox();assert.ok(raised.y+raised.height>=429-12,`the save bar sits at the bottom edge: ${raised.y+raised.height}`);
    await page.setViewportSize(viewports[0]);await verse.focus();
    await page.evaluate(()=>window.dispatchEvent(new Event('offline')));await page.getByText('belum pasti tersimpan').waitFor();await page.keyboard.type('o fiktif');assert.equal(await verse.inputValue(),'Halo fiktif');await verse.fill(old);
    await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('Tersimpan. Waktu dan total diperbarui dari server.').waitFor();assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'review','after a save, focus is on the next step');await page.locator('.ptn-toast').waitFor({state:'detached'});
    await add('Doa Fiktif Satu');await page.route(isSave,lost);await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('belum pasti tersimpan').waitFor();await page.unroute(isSave);
    const stored=(await json(rundownPath)).rundown;assert.ok(byName(stored,'Doa Fiktif Satu'));
    await add('Doa Fiktif Dua');
    // A busy server at that moment decides nothing: the edit stays, and nobody else is blamed.
    await page.route(isSave,route=>route.fulfill({status:503,json:{error:'Uji'}}),{times:1});await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('belum pasti tersimpan').waitFor();assert.equal(await page.getByText('sudah diubah orang lain').count(),0);
    await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('Tersimpan. Waktu dan total diperbarui dari server.').waitFor();
    const both=(await json(rundownPath)).rundown;assert.ok(byName(both,'Doa Fiktif Dua'));assert.equal(byName(both,'Doa Fiktif Satu'),byName(stored,'Doa Fiktif Satu'),'the item of the lost save keeps its ID');assert.equal(both.itemOrder.length,stored.itemOrder.length+1);
    // The same for an answer that arrives without its content.
    await add('Doa Fiktif Tiga');await page.route(isSave,async route=>{await route.fetch();await route.fulfill({status:200,body:''});},{times:1});await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('belum pasti tersimpan').waitFor();
    await add('Doa Fiktif Empat');await page.locator('.ptn-toast').waitFor({state:'detached'});await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('Tersimpan. Waktu dan total diperbarui dari server.').waitFor();assert.equal((await json(rundownPath)).rundown.itemOrder.length,both.itemOrder.length+2);
    // With unsaved changes a version cannot be restored: the history closes, so the reason is not hidden behind it.
    await page.locator('.ptn-toast').waitFor({state:'detached'});await add('Doa Fiktif Lima');await page.locator('[data-act=history]').click();await page.locator('dialog [data-restore]').first().click();
    await page.locator('.ptn-toast',{hasText:'Simpan atau buang perubahan'}).waitFor();assert.equal(await page.locator('dialog[open]').count(),0);
    await page.locator('.ptn-toast').waitFor({state:'detached'});await page.locator('#rdn-savebar [data-act=save]').click();await page.getByText('Tersimpan. Waktu dan total diperbarui dari server.').waitFor();
    // The arrow leads to this service, not to the overview.
    assert.match(await page.locator('.ptn-head a').getAttribute('href'),new RegExp('^/msa-events\\.html#organization=[^&]+&event='+eventId+'$'));
    // Who may not save templates does not see the button; the server gives the answer with the rundown.
    const editor=await page.context().newPage();await editor.route('**/api/**',async route=>{if(route.request().method()!=='GET'||!/\/rundown$/.test(decodeURIComponent(new URL(route.request().url()).pathname)))return route.fallback();const response=await route.fetch(),body=await response.json();assert.equal(body.canSaveTemplate,true);return route.fulfill({response,json:{...body,canSaveTemplate:false}});});
    await editor.goto(f.portalBase+'/msa-rundown.html?'+query);await editor.locator('[data-act=history]').waitFor();assert.equal(await editor.locator('[data-act=template]').count(),0);await editor.close();
    // A template whose first answer was lost is not stored again under a corrected name.
    await page.locator('[data-act=template]').click();await page.locator('#rdn-tpl-name').fill('Template Fiktf');const saveTemplate=page.getByRole('button',{name:'Simpan template',exact:true});
    await page.route('**/rundown-templates',async route=>{await route.fetch();await route.abort();},{times:1});await saveTemplate.click();await page.locator('dialog .ptn-err',{hasText:'belum pasti tersimpan'}).waitFor();assert.equal(await page.evaluate(()=>document.activeElement.type),'submit','a failed save keeps the focus on the button');
    await page.locator('#rdn-tpl-name').fill('Template Fiktif');await saveTemplate.click();await page.locator('dialog .ptn-err',{hasText:'Kiriman pertama tadi sudah tersimpan'}).waitFor();
    assert.deepEqual((await f.root.collection('msaRundownTemplates').get()).docs.map(d=>d.data().name).filter(n=>n.startsWith('Template Fikt')),['Template Fiktf']);
    assert.deepEqual(errors,[]);
  }finally{
    await browser.close();
  }
});

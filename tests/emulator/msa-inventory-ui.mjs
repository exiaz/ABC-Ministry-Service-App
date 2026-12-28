import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// 3I-a Chrome evidence against the real portal admin server, 360 px and 768 px, fictional data only.
const body=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Data fiktif untuk uji UI 3I',confirmed:true,...patch});
const day=offset=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(Date.now()+offset*86400000);

test('3I-a Chrome: inventory nav, locations, items, stock with FEFO exception, denied state',{timeout:240000},async t=>{
  for(const key of ['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_REPORTS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),manager=await f.account(),viewer=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('inv-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('inv-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  const mt=(await f.signIn(manager)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,mt);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const castle=await post(base('locations'),body({name:'Kastil Fiktif',type:'building',parentId:null,status:'active'}));
  const milk=await post(base('items'),body({name:'Susu UHT Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',tracking:'quantity',acquisitionSource:'donated',status:'active',expiryTracked:true}));
  await post(base('stock'),body({itemId:milk.id,locationId:castle.id,direction:'in',quantity:10,acquisitionSource:'donated',batch:{code:'LOT-AWAL',expiresOn:day(12)}}));
  await post(base('stock'),body({expectedRevision:1,itemId:milk.id,locationId:castle.id,direction:'in',quantity:25,acquisitionSource:'donated',batch:{code:'LOT-AKHIR',expiresOn:day(80)}}));
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};};
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': horizontal overflow at '+width+' px');
      }
      await page.setViewportSize({width:360,height:800});
    };
    const submit=async(page,reason)=>{await page.locator('dialog #inv-reason').fill(reason);await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});};
    const m=await open(await login(manager)),page=m.page;
    await page.goto(f.portalBase+'/msa-events.html');await page.waitForSelector('#msa-navigation',{timeout:30000});
    const link=page.locator('#msa-navigation a[href="/msa-inventory.html"]');
    await page.locator('#modul > summary').click();await link.first().waitFor({state:'visible'});
    await Promise.all([page.waitForURL('**/msa-inventory.html'),link.first().click()]);
    // Stock tab: pick location + item, see FEFO batches.
    await page.waitForSelector('#pick-loc',{timeout:30000});
    // A lost connection while a place opens shows an error with a retry, never an endless spinner.
    const isStock=url=>url.pathname.endsWith('/inventory-stock')||url.pathname.endsWith('/'+base('stock').split('/').pop());
    await page.route(isStock,route=>route.abort());await page.locator('[data-act=loc-open][data-id="'+castle.id+'"]').click();
    await page.locator('#inv-panel [data-act=retry]').waitFor({timeout:30000});await page.unroute(isStock);
    // While the retry waits, its button says so and the list of locations stays complete.
    const places=await page.locator('#pick-loc option').count();let go;const slow=new Promise(resolve=>go=resolve);await page.route(isStock,async route=>{await slow;await route.continue();});
    await page.locator('#inv-panel [data-act=retry]').click();assert.equal(await page.locator('#inv-panel [data-act=retry]').innerText(),'Memuat…');await page.waitForTimeout(700);
    assert.equal(await page.locator('#pick-loc option').count(),places);assert.equal(await page.locator('#inv-panel [data-act=retry]').innerText(),'Memuat…');
    go();await page.locator('[data-act=item-open][data-id="'+milk.id+'"]').waitFor({timeout:30000});await page.unroute(isStock);
    await page.locator('.inv-crumb [data-act=loc-open][data-id=""]').click();
    // R5 browser: open the building from the root list, see its stock with quantity, open the item from its row.
    await page.locator('[data-act=loc-open][data-id="'+castle.id+'"]').click();
    const milkRow=page.locator('[data-act=item-open][data-id="'+milk.id+'"]');await milkRow.waitFor({timeout:30000});
    assert.match(await milkRow.innerText(),/35\s*dus/);await noOverflow(page,'browse');
    await milkRow.click();await page.waitForSelector('#inv-h-batch');
    // Browser Back returns to the building before it leaves the page.
    await page.goBack();await milkRow.waitFor({timeout:30000});
    await page.locator('.inv-crumb [data-act=loc-open][data-id=""]').click();await page.waitForSelector('[data-act=loc-open][data-id="'+castle.id+'"]');
    // Back from another tab returns to the list it was opened from. Old: the page had no hash there, and Back did nothing.
    await page.locator('[data-act=loc-open][data-id="'+castle.id+'"]').click();await milkRow.waitFor({timeout:30000});await page.locator('#inv-tab-barang').click();await page.waitForSelector('#inv-tab-barang[aria-selected=true]');
    await page.goBack();await page.waitForSelector('#inv-tab-stok[aria-selected=true]',{timeout:30000});
    // "Lihat stok" on an item lists where it is kept; a place opens that balance, and Back returns to the list, then to the items.
    await page.locator('#inv-tab-barang').click();const seeStock=page.locator('[data-act=item-stock][data-id="'+milk.id+'"]');await seeStock.click();
    const place=page.locator('[data-act=place-open][data-id="'+castle.id+'"]');await place.waitFor({timeout:30000});
    assert.match(await place.innerText(),/35\s*dus/);assert.equal(await page.evaluate(()=>document.activeElement.id),'inv-h-sebar');await noOverflow(page,'spread');
    await place.click();await page.waitForSelector('#inv-h-batch');
    await page.goBack();await place.waitFor({timeout:30000});await page.goBack();await seeStock.waitFor({timeout:30000});
    await page.locator('#inv-tab-stok').click();await page.waitForSelector('[data-act=loc-open][data-id="'+castle.id+'"]');
    await page.locator('#pick-loc').selectOption(castle.id);await page.locator('#pick-item').selectOption(milk.id);
    await page.waitForSelector('#inv-h-batch');
    // Back undoes the last choice first.
    await page.goBack();await page.waitForFunction(id=>document.querySelector('#pick-item')?.value===''&&document.querySelector('#pick-loc').value===id,castle.id,{timeout:30000});
    // The opened place is still open after a reload or Back from another page.
    await page.reload();await page.waitForFunction(id=>document.querySelector('#pick-loc')?.value===id,castle.id,{timeout:30000});await page.waitForFunction(()=>!document.querySelector('#partners-root').hasAttribute('aria-busy'));
    await page.locator('#pick-item').selectOption(milk.id);await page.waitForSelector('#inv-h-batch');
    const batches=await page.locator('#partners-root').innerText();
    assert.match(batches,/35 dus/);assert.match(batches,/LOT-AWAL/);assert.match(batches,/Pakai dulu \(FEFO\)/);assert.match(batches,/Segera kedaluwarsa/);
    await noOverflow(page,'stock');
    // Distribute from the later batch: the FEFO exception box appears and is required.
    await page.locator('[data-act=stock-out]').click();
    await page.locator('dialog #st-qty').fill('5');
    const later=await page.locator('dialog #st-batch option',{hasText:'LOT-AKHIR'}).getAttribute('value');
    await page.locator('dialog #st-batch').selectOption(later);
    await page.locator('dialog .inv-fefo').waitFor({state:'visible'});
    await page.locator('dialog [name=fefoException]').check();
    await submit(page,'Dus lot awal basah, pakai lot akhir');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('30 dus'));
    assert.match(await page.locator('#partners-root').innerText(),/pengecualian FEFO/);
    const ledger=await (await f.request(base('stock')+'?itemId='+milk.id+'&locationId='+castle.id,undefined,mt)).json();
    assert.deepEqual([ledger.movements[0].fefoException,ledger.movements[0].batchCode,ledger.movements[0].purpose],[true,'LOT-AKHIR','distribute']);
    // 3F-R: the monthly report for this month sums the donations and the FEFO exception.
    await page.locator('[data-act=stock-report]').click();
    await page.waitForFunction(()=>/Saldo 0 → 30 dus/.test(document.querySelector('#partners-root').innerText),null,{timeout:30000});
    const monthly=await page.locator('#partners-root').innerText();
    assert.match(monthly,/Donasi 35/);assert.match(monthly,/Dibagikan 5/);assert.match(monthly,/Pengecualian FEFO\s*1 kali/);
    await noOverflow(page,'report');
    // Another device changes this stock while the sheet is open: the typed values stay, and trying again does not pass with the reloaded revision.
    const stock=async()=>(await f.request(base('stock')+'?itemId='+milk.id+'&locationId='+castle.id,undefined,mt)).json();
    await page.locator('[data-act=stock-out]').click();await page.locator('dialog #st-qty').fill('4');await page.locator('dialog #inv-reason').fill('Isian yang tetap ada');
    await post(base('stock'),body({expectedRevision:(await stock()).revision,itemId:milk.id,locationId:castle.id,direction:'in',quantity:1,acquisitionSource:'donated',batch:{code:'LOT-AKHIR',expiresOn:day(80)}}));
    for(let i=0;i<2;i++){
      await page.locator('dialog [type=submit]').click();await page.locator('dialog .ptn-err',{hasText:'sudah berubah sejak lembar dibuka'}).waitFor({timeout:30000});
      // The page behind the sheet has loaded the new balance before the second try.
      await page.waitForFunction(()=>document.querySelector('#inv-panel').textContent.includes('31 dus'),null,{timeout:30000});
    }
    // The open monthly report follows the balance instead of keeping the old total.
    await page.waitForFunction(()=>/Saldo 0 → 31 dus/.test(document.querySelector('#partners-root').innerText),null,{timeout:30000});
    assert.deepEqual([await page.locator('dialog #st-qty').inputValue(),await page.locator('dialog #inv-reason').inputValue()],['4','Isian yang tetap ada']);
    assert.equal((await stock()).balance,31);await page.locator('dialog [data-close]').click();await page.locator('.msa-confirm [value="1"]').click();await page.locator('dialog').first().waitFor({state:'detached'});
    // Locations tab: add a floor inside the building.
    await page.locator('#inv-tab-lokasi').click();await page.waitForSelector('[data-act=loc-child]');
    await page.locator('[data-act=loc-child][data-id="'+castle.id+'"]').click();
    await page.locator('dialog #loc-name').fill('Lantai 3 Fiktif');await submit(page,'Menambah lantai untuk uji UI');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('Lantai 3 Fiktif'));
    await noOverflow(page,'locations');
    // Items tab: add a durable item; the FEFO checkbox is disabled for durables.
    await page.locator('#inv-tab-barang').click();await page.waitForSelector('[data-act=item-add]');
    await page.locator('[data-act=item-add]').click();
    await page.locator('dialog #it-name').fill('Kabel Fiktif UI');await page.locator('dialog #it-cat').fill('Audio');await page.locator('dialog #it-unit').fill('buah');
    assert.equal(await page.locator('dialog #it-exp').isDisabled(),true);
    await submit(page,'Menambah barang untuk uji UI');
    await page.waitForFunction(()=>document.querySelector('#partners-root').innerText.includes('Kabel Fiktif UI'));
    const items=(await (await f.request(base('items'),undefined,mt)).json()).items;
    assert.ok(items.some(i=>i.name==='Kabel Fiktif UI'&&i.type==='durable'&&i.expiryTracked===false));
    await noOverflow(page,'items');
    assert.deepEqual(m.errors,[]);
    // Viewer without inventory permissions: denied state and no nav link.
    const v=await open(await login(viewer));
    await v.page.goto(f.portalBase+'/msa-inventory.html');await v.page.waitForSelector('.ptn-denied',{timeout:30000});
    assert.match(await v.page.locator('.ptn-denied').innerText(),/tidak dapat Anda buka/);
    assert.equal(await v.page.locator('#msa-navigation a[href="/msa-inventory.html"]').count(),0);
    await noOverflow(v.page,'denied');
    assert.deepEqual(v.errors,[]);
  }finally{await browser.close();}
});

test('3I-b Chrome: transfer, stock count and loan flows across two accounts',{timeout:300000},async t=>{
  for(const key of ['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_TRANSFERS','ABC_MSA_INVENTORY_COUNTS','ABC_MSA_INVENTORY_LOANS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),first=await f.account(),second=await f.account();
  for(const [name,account] of [['inv-a',first],['inv-b',second]]){
    await f.root.collection('msaAccounts').doc(account.uid).update({category:'staff'});
    await f.putGrant(name,account.uid,'org-manager',f.orgScope(coreOrgA));
  }
  const token=(await f.signIn(first)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,token);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const store=await post(base('locations'),body({name:'Gudang Sekolah Fiktif',type:'building',parentId:null,status:'active'}));
  const castle=await post(base('locations'),body({name:'Kastil Fiktif',type:'building',parentId:null,status:'active'}));
  const cable=await post(base('items'),body({name:'Kabel Fiktif',category:'Audio',type:'durable',unit:'buah',tracking:'quantity',acquisitionSource:'purchased',status:'active'}));
  await post(base('stock'),body({itemId:cable.id,locationId:store.id,direction:'in',quantity:10,acquisitionSource:'purchased'}));
  const snack=await post(base('items'),body({name:'Biskuit Fiktif',category:'Konsumsi',type:'consumable',unit:'dus',tracking:'quantity',acquisitionSource:'donated',status:'active',expiryTracked:true}));
  await post(base('stock'),body({itemId:snack.id,locationId:store.id,direction:'in',quantity:6,acquisitionSource:'donated',batch:{code:'LOT-B1',expiresOn:day(40)}}));
  const balance=async locationId=>(await (await f.request(base('stock')+'?itemId='+cable.id+'&locationId='+locationId,undefined,token)).json()).balance;
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async cookie=>{const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};};
    const noOverflow=async(page,name)=>{
      for(const [width,height] of [[360,800],[768,1024]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+': horizontal overflow at '+width+' px');
      }
      await page.setViewportSize({width:360,height:800});
    };
    const submit=async(page,reason)=>{await page.locator('dialog #inv-reason').fill(reason);await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});};
    const goto=async(page,hash)=>{await page.goto(f.portalBase+'/msa-inventory.html#'+hash);await page.waitForSelector('#inv-tab-'+hash+'[aria-selected=true]',{timeout:30000});await page.waitForSelector('#inv-panel .ptn-tools',{timeout:30000});};
    const text=page=>page.locator('#inv-panel').innerText();
    const waitText=(page,pattern)=>page.waitForFunction(source=>new RegExp(source).test(document.querySelector('#inv-panel').innerText),pattern.source,{timeout:30000});
    const a=await open(await login(first)),b=await open(await login(second));
    // Transfer: A requests and dispatches; B receives.
    await goto(a.page,'transfer');
    await a.page.locator('[data-flow=transfer-add]').click();
    await a.page.locator('dialog #tr-item').selectOption(cable.id);await a.page.locator('dialog #tr-src').selectOption(store.id);
    // The same place twice is refused at the field; another place clears the message.
    const target=a.page.locator('dialog #tr-dst'),why=()=>target.evaluate(n=>n.validationMessage);
    await target.selectOption(store.id);assert.equal(await why(),'Pilih lokasi yang berbeda dari lokasi asal.');
    await target.selectOption(castle.id);assert.equal(await why(),'');await a.page.locator('dialog #tr-qty').fill('4');
    await submit(a.page,'Pindah kabel ke kastil');await waitText(a.page,/Diminta/);assert.match(await a.page.evaluate(()=>document.activeElement.id),/^(inv-tab-|ptn-h1$)/,'the keyboard stays on the open tab');
    await a.page.locator('[data-flow=dispatch]').click();await submit(a.page,'Kabel dikirim');await waitText(a.page,/Dalam perjalanan/);
    assert.match(await text(a.page),/Gudang Sekolah Fiktif → Kastil Fiktif/);
    await noOverflow(a.page,'transfer');
    await goto(b.page,'transfer');
    await b.page.locator('[data-flow=receive]').click();assert.match(await b.page.locator('dialog').innerText(),/Kabel Fiktif · 4 buah · Gudang Sekolah Fiktif → Kastil Fiktif/,'the sheet names the transfer');await b.page.locator('dialog #tr-rcv').fill('4');await submit(b.page,'Kabel diterima lengkap');
    await waitText(b.page,/Diterima/);
    assert.deepEqual([await balance(store.id),await balance(castle.id)],[6,4]);
    // 3F-2: a batch item shows the batch picker and the request card names the batch.
    await goto(a.page,'transfer');
    await a.page.locator('[data-flow=transfer-add]').click();
    await a.page.locator('dialog #tr-item').selectOption(snack.id);await a.page.locator('dialog #tr-src').selectOption(store.id);
    const lot=a.page.locator('dialog #tr-batch option',{hasText:'LOT-B1'});await lot.waitFor({state:'attached',timeout:30000});
    await a.page.locator('dialog #tr-batch').selectOption(await lot.getAttribute('value'));
    await a.page.locator('dialog #tr-dst').selectOption(castle.id);await a.page.locator('dialog #tr-qty').fill('2');
    await submit(a.page,'Pindah biskuit ke kastil');await waitText(a.page,/batch LOT-B1/);
    await noOverflow(a.page,'batch transfer');
    // Stock count: A counts 5 at the store (book 6), B approves.
    await goto(a.page,'opname');
    await a.page.locator('[data-flow=count-add]').click();await a.page.locator('dialog #ct-loc').selectOption(store.id);await submit(a.page,'Opname bulanan fiktif');
    await waitText(a.page,/Sedang dihitung/);
    await a.page.locator('[data-flow=count-record]').click();await a.page.locator('dialog #ct-item').selectOption(cable.id);assert.equal(await a.page.locator('dialog #ct-n').inputValue(),'','nothing counted yet is not 0');await a.page.locator('dialog #ct-n').fill('5');await submit(a.page,'Hitung rak kabel');
    await waitText(a.page,/kurang 1/);
    await a.page.locator('[data-flow=count-submit]').click();await submit(a.page,'Hitungan selesai');await waitText(a.page,/Menunggu persetujuan/);
    await noOverflow(a.page,'count');
    await goto(b.page,'opname');
    await b.page.locator('[data-flow=count-approve]').click();assert.match(await b.page.locator('dialog').innerText(),/Gudang Sekolah Fiktif/,'the sheet names the place');await submit(b.page,'Selisih diterima');await waitText(b.page,/Disetujui/);
    assert.equal(await balance(store.id),5);
    // Loan: A requests 2 cables, B approves, releases and inspects the return.
    await goto(a.page,'pinjam');
    await a.page.locator('[data-flow=loan-add]').click();await a.page.locator('dialog #ln-item').selectOption(cable.id);await a.page.locator('dialog #ln-loc').selectOption(castle.id);await a.page.locator('dialog [role=status]',{hasText:/Tidak ada stok barang ini|Tersedia di lokasi ini: \d+ /}).waitFor();await a.page.locator('dialog #ln-loc').selectOption(store.id);await a.page.locator('dialog [role=status]',{hasText:/Tersedia di lokasi ini: [1-9]\d* /}).waitFor();await a.page.locator('dialog #ln-qty').fill('2');assert.equal(await a.page.locator('dialog #ln-due').getAttribute('min'),day(0),'a loan cannot be due in the past');await a.page.locator('dialog #ln-due').fill(day(15));
    await submit(a.page,'Pinjam untuk pelayanan fiktif');await waitText(a.page,/Diminta/);
    await noOverflow(a.page,'loan');
    await goto(b.page,'pinjam');
    await b.page.locator('[data-flow=loan-approve]').click();assert.match(await b.page.locator('dialog').innerText(),/Kabel Fiktif · 2 buah/,'the sheet names the loan');await submit(b.page,'Disetujui untuk pelayanan');await waitText(b.page,/Disetujui/);
    await b.page.locator('[data-flow=loan-checkout]').click();await submit(b.page,'Kabel dikeluarkan');await waitText(b.page,/Sedang dipinjam/);
    assert.equal(await balance(store.id),3);
    await b.page.locator('[data-flow=loan-return]').click();
    // A wrong amount keeps the sheet and what was typed; only stale data closes it.
    await b.page.locator('dialog #ln-good').fill('9');await b.page.locator('dialog #inv-reason').fill('Satu kabel hilang di lokasi');await b.page.locator('dialog [type=submit]').click();
    await b.page.locator('dialog .ptn-err',{hasText:'melebihi barang yang masih dipinjam'}).waitFor();assert.equal(await b.page.evaluate(()=>document.activeElement.type),'submit','a failed save keeps the focus on the button');assert.equal(await b.page.locator('dialog #inv-reason').inputValue(),'Satu kabel hilang di lokasi');
    await b.page.locator('dialog #ln-good').fill('1');await b.page.locator('dialog #ln-lost').fill('1');await submit(b.page,'Satu kabel hilang di lokasi');
    await waitText(b.page,/Selesai/);
    assert.match(await text(b.page),/Kembali baik 1 · rusak 0 · hilang 1/);
    assert.equal(await balance(store.id),4);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
  }finally{await browser.close();}
});

test('K49 Chrome: custodian sees only its locations, records stock and cannot approve',{timeout:240000},async t=>{
  for(const key of ['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_COUNTS','ABC_MSA_INVENTORY_LOANS','ABC_MSA_INVENTORY_CUSTODIAN','ABC_MSA_INVENTORY_DONORS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),manager=await f.account(),keeper=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.root.collection('msaAccounts').doc(keeper.uid).update({category:'volunteer'});
  await f.putGrant('cus-m',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const token=(await f.signIn(manager)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,token);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const hall=await post(base('locations'),body({name:'Aula Fiktif',type:'building',parentId:null,status:'active'}));
  const store=await post(base('locations'),body({name:'Gudang Jaga Fiktif',type:'room',parentId:(await post(base('locations'),body({name:'Lantai Fiktif',type:'floor',parentId:hall.id,status:'active'}))).id,status:'active'}));
  const other=await post(base('locations'),body({name:'Gudang Lain Fiktif',type:'building',parentId:null,status:'active'}));
  const cable=await post(base('items'),body({name:'Kabel Fiktif',category:'Audio',type:'durable',unit:'buah',tracking:'quantity',acquisitionSource:'purchased',status:'active'}));
  await post(base('stock'),body({itemId:cable.id,locationId:store.id,direction:'in',quantity:5,acquisitionSource:'purchased'}));
  const {accountRevision,identityRevision}=await f.bind(keeper.uid);
  await f.root.collection('msaAssignments').doc('cus-a').set({id:'cus-a',uid:keeper.uid,type:'inventory-custodian',
    resource:{type:'location',id:store.id,organizationId:coreOrgA},scope:{type:'resource',resourceType:'location',id:store.id,organizationId:coreOrgA},
    status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+300*86400000,authority:'superadmin',grantorUid:f.uid});
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const cookie=await login(keeper);
    const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
    await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(f.portalBase+'/msa-inventory.html');
    await page.waitForSelector('#pick-loc',{timeout:30000});
    assert.equal(await page.locator('#msa-navigation a[href="/msa-inventory.html"]').count()>0,true,'custodian gets the inventory link');
    assert.deepEqual(await page.locator('[role=tab]').allInnerTexts(),['Lokasi','Opname','Pinjam']);
    const places=await page.locator('#pick-loc option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));
    assert.deepEqual(places,[store.id],'only the guarded location: '+other.id+' and its parents are hidden');
    // R5 browser: the guarded location is a root row; opening it lists the stock stored there from inventory-stock?locationId=.
    await page.locator('[data-act=loc-open][data-id="'+store.id+'"]').click();
    await page.waitForSelector('[data-act=item-open][data-id="'+cable.id+'"]',{timeout:30000});
    assert.match(await page.locator('[data-act=item-open][data-id="'+cable.id+'"]').innerText(),/5\s*buah/);
    assert.equal(await page.locator('.inv-crumb [aria-current=page]').innerText(),'Gudang Jaga Fiktif');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'custodian browser overflows at 360 px');
    await page.locator('#pick-loc').selectOption(store.id);await page.locator('#pick-item').selectOption(cable.id);
    await page.waitForFunction(()=>/Saldo[\s\S]*5 buah/.test(document.querySelector('#inv-panel').innerText),null,{timeout:30000});
    await page.locator('[data-act=stock-in]').click();await page.locator('dialog #st-qty').fill('2');
    // P5: with the donors flag on, a donated receipt can carry a donor category (never a name); it shows in the history.
    await page.locator('dialog #st-src').selectOption('donated');await page.locator('dialog #st-donor').selectOption('church');
    await page.locator('dialog #inv-reason').fill('Terima kabel di gudang jaga');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});
    await page.waitForFunction(()=>/Saldo[\s\S]*7 buah/.test(document.querySelector('#inv-panel').innerText),null,{timeout:30000});
    await page.waitForFunction(()=>/Donasi \(Gereja\)/.test(document.querySelector('#inv-panel').innerText),null,{timeout:30000});
    // Opname: the custodian starts and records a count but sees no approve button after submitting.
    await page.locator('#inv-tab-opname').click();await page.waitForSelector('[data-flow=count-add]',{timeout:30000});
    await page.locator('[data-flow=count-add]').click();await page.locator('dialog #ct-loc').selectOption(store.id);
    await page.locator('dialog #inv-reason').fill('Opname gudang jaga');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});
    await page.locator('[data-flow=count-record]').click();await page.locator('dialog #ct-item').selectOption(cable.id);await page.locator('dialog #ct-n').fill('7');
    await page.locator('dialog #inv-reason').fill('Hitung kabel');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});
    await page.locator('[data-flow=count-submit]').click();await page.locator('dialog #inv-reason').fill('Ajukan hasil hitung');await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});
    await page.waitForFunction(()=>/Menunggu persetujuan/.test(document.querySelector('#inv-panel').innerText),null,{timeout:30000});
    assert.equal(await page.locator('[data-flow=count-approve]').count(),0);
    await page.locator('#inv-tab-pinjam').click();await page.waitForFunction(()=>/Belum ada pinjaman/.test(document.querySelector('#inv-panel').innerText),null,{timeout:30000});
    assert.equal(await page.locator('[data-flow=loan-add]').count(),0,'custodian cannot request loans here');
    for(const [width,height] of [[360,800],[768,1024]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'custodian: horizontal overflow at '+width+' px');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

test('3J-1 Chrome: register a unit at a location, move it, and hide the section when the registry is off',{timeout:240000},async t=>{
  for(const key of ['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_UNITS','ABC_MSA_INVENTORY_FUNDING']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),manager=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('unit-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  const token=(await f.signIn(manager)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,token);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const hall=await post(base('locations'),body({name:'Aula Fiktif',type:'building',parentId:null,status:'active'}));
  const store=await post(base('locations'),body({name:'Gudang Fiktif',type:'building',parentId:null,status:'active'}));
  const projector=await post(base('items'),body({name:'Proyektor Fiktif',category:'Multimedia',type:'durable',unit:'buah',tracking:'individual',acquisitionSource:'donated',status:'active'}));
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const cookie=await login(manager);
    const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
    await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const submit=async reason=>{await page.locator('dialog #inv-reason').fill(reason);await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});};
    const text=()=>page.locator('#partners-root').innerText();
    await page.goto(f.portalBase+'/msa-inventory.html#stok');
    await page.locator('[data-act=loc-open][data-id="'+hall.id+'"]').click();
    await page.locator('#inv-h-unit').waitFor({timeout:30000});
    assert.match(await text(),/Belum ada unit aset di lokasi ini/);
    await page.locator('[data-act=unit-add]').click();
    await page.locator('dialog #un-item').selectOption(projector.id);
    await page.locator('dialog #un-tag').fill('PRJ 001');await page.locator('dialog [type=submit]').click();
    assert.equal(await page.locator('dialog #un-tag').evaluate(n=>n.validationMessage),'Awali dengan huruf atau angka, tanpa spasi.');
    await page.locator('dialog #un-tag').fill('PRJ-001');await page.locator('dialog #un-serial').fill('SN-FIKTIF-9');
    // Paket 3: grant name and year appear only for Hibah and are then required.
    assert.equal(await page.locator('dialog #un-fund-name').isVisible(),false);
    await page.locator('dialog #un-fund').selectOption('hibah');
    assert.equal(await page.locator('dialog #un-fund-name').isVisible(),true);
    // A stale grant value is disabled when the source changes, so it is neither validated nor sent.
    await page.locator('dialog #un-fund-year').fill('1999');await page.locator('dialog #un-fund').selectOption('operasional');
    assert.equal(await page.locator('dialog #un-fund-year').isDisabled(),true);
    await page.locator('dialog #un-fund').selectOption('hibah');
    await page.locator('dialog #un-fund-name').fill('Program Peralatan Fiktif');await page.locator('dialog #un-fund-year').fill('2025');
    await submit('Proyektor donasi fiktif');
    await page.waitForFunction(()=>/PRJ-001 · Proyektor Fiktif/.test(document.querySelector('#partners-root').innerText),null,{timeout:30000});
    assert.match(await text(),/Serial SN-FIKTIF-9/);
    assert.match(await text(),/Dana: Hibah Program Peralatan Fiktif 2025/);
    // P7: the label sheet holds the tag, item, serial and place, and only the label sheet is shown on paper.
    await page.evaluate(()=>{window.print=()=>{window.__printed=true;};});
    await page.locator('[data-act=unit-labels]').click();
    // P7 (a): printing waits for the QR encoder; the label's QR is the tag alone (same SVG as the encoder makes for 'PRJ-001').
    await page.waitForFunction(()=>window.__printed===true,null,{timeout:10000});
    const {qrcode}=await import('qrcode-generator');const q=qrcode(0,'M');q.addData('PRJ-001');q.make();
    const expected=/<path d="([^"]+)"/.exec(q.createSvgTag({cellSize:2,margin:8,scalable:true}))[1];
    assert.equal(await page.locator('#inv-print .inv-label__qr path').first().getAttribute('d'),expected);
    assert.match(await page.locator('#inv-print').innerText(),/PRJ-001[\s\S]*Proyektor Fiktif[\s\S]*SN SN-FIKTIF-9[\s\S]*Aula Fiktif/);
    await page.emulateMedia({media:'print'});
    assert.deepEqual(await page.evaluate(()=>[getComputedStyle(document.querySelector('#inv-print')).display,document.querySelector('#partners-root').getClientRects().length]),['grid',0],'only the label sheet renders on paper');
    await page.emulateMedia({media:'screen'});
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#inv-print')).display),'none');
    for(const [width,height] of [[360,800],[768,1024]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'units: horizontal overflow at '+width+' px');
    }
    await page.setViewportSize({width:360,height:800});
    // Funding filter: with one value there are no chips; a second unit without funding brings them.
    assert.equal(await page.locator('[data-fund]').count(),0);
    await post(base('units'),body({itemId:projector.id,locationId:hall.id,tag:'PRJ-002',condition:'good'}));
    await page.reload();await page.locator('[data-fund]').first().waitFor({timeout:30000});
    assert.deepEqual(await page.locator('[data-fund]').allInnerTexts(),['Semua 2','Hibah 1','Tidak dicatat 1']);
    const calls=[],count=r=>{if(r.url().includes('/api/'))calls.push(r.url());};page.on('request',count);
    await page.locator('[data-fund=none]').click();
    assert.deepEqual(await page.evaluate(()=>[document.activeElement.dataset.fund,document.activeElement.getAttribute('aria-pressed')]),['none','true']);
    assert.doesNotMatch(await text(),/PRJ-001/);assert.match(await text(),/PRJ-002/);
    assert.deepEqual(calls,[],'filtering stays in the browser');page.off('request',count);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'filter: horizontal overflow at 360 px');
    await page.evaluate(()=>{window.__printed=false;window.print=()=>{window.__printed=true;};});
    await page.locator('[data-act=unit-labels]').click();await page.waitForFunction(()=>window.__printed===true,null,{timeout:10000});
    assert.deepEqual(await page.locator('#inv-print .inv-label__tag').allTextContents(),['PRJ-002']);
    // Retiring the last unit of the chosen source returns the list to all and removes the chips.
    await page.locator('[data-act=unit-retire]').click();await submit('Unit uji saringan dipensiunkan');
    await page.waitForFunction(()=>/PRJ-001 · Proyektor Fiktif/.test(document.querySelector('#partners-root').innerText),null,{timeout:30000});
    assert.equal(await page.locator('[data-fund]').count(),0);
    await page.locator('[data-act=unit-move]').click();await page.locator('dialog #un-loc').selectOption(store.id);await submit('Dipindah ke gudang fiktif');
    await page.waitForFunction(()=>/Belum ada unit aset di lokasi ini/.test(document.querySelector('#partners-root').innerText),null,{timeout:30000});
    const units=await (await f.request(base('units')+'?locationId='+store.id,undefined,token)).json();
    assert.deepEqual(units.units.map(u=>[u.tag,u.locationId]),[['PRJ-001',store.id]]);
    delete process.env.ABC_MSA_INVENTORY_UNITS;
    // The opened place is still open after a reload (26 Dec 2026; old: all locations).
    await page.reload();await page.locator('#pick-loc').waitFor({timeout:30000});await page.locator('#pick-loc').selectOption(hall.id);
    await page.locator('#inv-h-sini').waitFor({timeout:30000});
    assert.equal(await page.locator('#inv-h-unit').count(),0,'section hidden while the registry is off');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});

test('3J-2 Chrome: request a per-unit loan by ticking units and inspect the return per unit, then send and receive it (3J-3)',{timeout:240000},async t=>{
  for(const key of ['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_UNITS','ABC_MSA_INVENTORY_LOANS']){
    const prior=process.env[key];process.env[key]='1';
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const f=await authzFixture(t),borrower=await f.account(),staff=await f.account();
  for(const [name,account] of [['ln-b',borrower],['ln-s',staff]]){
    await f.root.collection('msaAccounts').doc(account.uid).update({category:'staff'});
    await f.putGrant(name,account.uid,'org-manager',f.orgScope(coreOrgA));
  }
  const token=(await f.signIn(staff)).token;
  const post=async(path,value)=>{const r=await f.request(path,value,token);assert.equal(r.status,200,path+' '+await r.clone().text());return r.json();};
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const hall=await post(base('locations'),body({name:'Aula Fiktif',type:'building',parentId:null,status:'active'}));
  const projector=await post(base('items'),body({name:'Proyektor Fiktif',category:'Multimedia',type:'durable',unit:'buah',tracking:'individual',acquisitionSource:'donated',status:'active'}));
  const unit=await post(base('units'),body({itemId:projector.id,locationId:hall.id,tag:'PRJ-001',condition:'good'}));
  await post(base('units'),body({itemId:projector.id,locationId:hall.id,tag:'PRJ-002',condition:'good'}));
  const login=async u=>{const l=await f.portalLogin(u);assert.equal(l.response.status,200);return l.cookie;};
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async account=>{const cookie=await login(account);const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
      await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};};
    const submit=async(page,reason)=>{await page.locator('dialog #inv-reason').fill(reason);await page.locator('dialog [type=submit]').click();await page.locator('dialog').waitFor({state:'detached',timeout:30000});};
    const waitText=(page,pattern)=>page.waitForFunction(source=>new RegExp(source).test(document.querySelector('#inv-panel').innerText),pattern.source,{timeout:30000});
    const b=await open(borrower);
    await b.page.goto(f.portalBase+'/msa-inventory.html#pinjam');await b.page.waitForSelector('#inv-panel .ptn-tools',{timeout:30000});
    await b.page.locator('[data-flow=loan-add]').click();
    // Every page of units is read: with one unit per answer both are still offered.
    const isUnits=url=>url.pathname.endsWith('/inventory-units');await b.page.route(isUnits,route=>route.continue({url:route.request().url().replace('limit=100','limit=1')}));
    await b.page.locator('dialog #ln-item').selectOption(projector.id);await b.page.locator('dialog #ln-loc').selectOption(hall.id);
    const boxes=b.page.locator('dialog input[name=unitIds]');await boxes.nth(1).waitFor({timeout:30000});assert.equal(await boxes.count(),2);await b.page.unroute(isUnits);
    // Without a chosen unit the form says so; the server would only answer that the request is not valid.
    assert.equal(await boxes.first().evaluate(n=>n.validationMessage),'Pilih minimal satu unit.');
    await b.page.locator('dialog input[name=unitIds][value="'+unit.id+'"]').check({timeout:30000});
    assert.equal(await boxes.first().evaluate(n=>n.validationMessage),'');
    assert.equal(await b.page.locator('dialog #ln-qty').isHidden(),true,'quantity is hidden for per-unit items');
    await b.page.locator('dialog #ln-due').fill(day(15));
    await submit(b.page,'Pinjam proyektor untuk pelayanan fiktif');await waitText(b.page,/Unit: PRJ-001/);
    const loan=(await (await f.request(base('loans'),undefined,token)).json()).loans[0];
    assert.deepEqual([loan.quantity,loan.unitIds,loan.unitTags[unit.id]],[1,[unit.id],'PRJ-001']);
    await post(base('loans')+'/'+loan.id,body({expectedRevision:1,action:'approve'}));
    await post(base('loans')+'/'+loan.id,body({expectedRevision:2,action:'checkout'}));
    const s=await open(staff);
    await s.page.goto(f.portalBase+'/msa-inventory.html#pinjam');await s.page.waitForSelector('[data-flow=loan-return]',{timeout:30000});
    await s.page.locator('[data-flow=loan-return]').click();
    await s.page.locator('dialog select[data-unit="'+unit.id+'"]').selectOption('damaged');
    await submit(s.page,'Lensa tergores, kembali rusak');await waitText(s.page,/PRJ-001 \(kembali rusak\)/);
    for(const [width,height] of [[360,800],[768,1024]]){
      await s.page.setViewportSize({width,height});
      assert.equal(await s.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'unit loan: horizontal overflow at '+width+' px');
    }
    const back=await (await f.request(base('units')+'?unitId='+unit.id,undefined,token)).json();
    assert.deepEqual([back.unit.condition,back.unit.loanId],['damaged',undefined]);
    // 3J-3: the staff account sends the unit to the store; the other account receives it there.
    const store=await post(base('locations'),body({name:'Gudang Fiktif',type:'building',parentId:null,status:'active'}));
    await s.page.setViewportSize({width:360,height:800});
    await s.page.goto(f.portalBase+'/msa-inventory.html#stok');await s.page.reload();
    await s.page.locator('[data-act=loc-open][data-id="'+hall.id+'"]').click();
    await s.page.locator('[data-act=unit-send][data-id="'+unit.id+'"]').click();
    await s.page.locator('dialog #un-dest').selectOption(store.id);
    await submit(s.page,'Kirim proyektor ke gudang fiktif');await waitText(s.page,/Dalam perjalanan ke Gudang Fiktif/);
    await b.page.goto(f.portalBase+'/msa-inventory.html#stok');await b.page.reload();
    await b.page.locator('[data-act=loc-open][data-id="'+store.id+'"]').click();
    await b.page.locator('[data-act=unit-receive][data-id="'+unit.id+'"]').click();
    await submit(b.page,'Diterima di gudang, tag cocok');
    await b.page.locator('#inv-h-unit-in').waitFor({state:'detached',timeout:30000});
    await b.page.locator('[data-act=unit-send][data-id="'+unit.id+'"]').waitFor({timeout:30000});
    const moved=await (await f.request(base('units')+'?unitId='+unit.id,undefined,token)).json();
    assert.deepEqual([moved.unit.locationId,moved.unit.transit],[store.id,undefined]);
    assert.deepEqual([b.errors,s.errors],[[],[]]);
  }finally{await browser.close();}
});

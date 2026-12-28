import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require('playwright'));}catch{
  ({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{
    let body=await readFile(file);
    if(file.endsWith('.html')){
      body=Buffer.from(String(body).replace('<body ','<body data-msa-portal="true" ')
        .replace('</head>','<style>#msa-navigation{display:none!important}</style></head>'));
    }
    res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream'}).end(body);
  }catch{res.writeHead(404).end();}
});
const org='test-org',base='/api/stage9a/organizations/'+org+'/recap';
const json=(route,status,value)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
const row=(id,extra)=>({id,year:2026,date:'2026-11-10',weekday:'Selasa',time:'09:00',organization:'Organisasi Uji',program:'Program Uji',period:'Natal 2026',
  name:'Pelayanan '+id,partner:'Mitra Uji',location:'Aula Uji',theme:'Tema Uji',puppetStory:null,activityType:'Ibadah anak',pic:'PIC Uji',team:'Tim A',teamCount:3,
  children:20,adults:5,documentationUrl:'https://example.test/dok',notes:'Catatan <b>uji</b>',imported:false,status:'completed',...extra});
// In the order of the server: oldest first.
const rows=[
  row('e2',{year:2025,date:'2025-12-20',weekday:'Sabtu',imported:true,children:null,adults:2,documentationUrl:'javascript:alert(1)'}),
  row('e1'),
  row('e3',{team:null,status:'cancelled',adults:null,partnerContact:{name:'Kontak Fiktif'}})
];
const filters={years:[2025,2026],programs:[{id:'program-uji',name:'Program Uji'}],periods:['Natal 2026'],partners:['Mitra Uji'],organizations:['Organisasi Uji']};
const payload=(contactsIncluded,list=rows)=>({rows:list,totals:{services:list.length,cancelled,children:{sum:40,recorded:2,blank:1},adults:{sum:7,recorded:2,blank:1}},filters,contactsIncluded});
const requests=[];
let contacts=false,broken=false,denied=false,empty=false,cancelled=0,browser;
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await browser.newPage({locale:'id-ID',viewport:{width:360,height:800}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/**',route=>{
    const url=new URL(route.request().url());
    const pathname=url.pathname.replace('/api/portal/dispatch','');
    if(pathname==='/api/portal/session')return json(route,200,{
      uid:'u1',role:'admin',expiresAt:Date.now()+3.6e6,modules:[],
      organizations:[{id:org,name:'Organisasi Uji',status:'active',modules:[{href:'/msa-recap.html',label:'Rekap riwayat'}]}]
    });
    if(pathname==='/api/stage9a/organizations')return json(route,200,{organizations:[{id:org,name:'Organisasi Uji',permissions:['events:read']}]});
    if(pathname===base+'/export'){
      requests.push(pathname+url.search);
      return route.fulfill({status:200,contentType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',body:'PK-uji'});
    }
    if(pathname===base){
      requests.push(pathname+url.search);
      if(denied)return json(route,403,{error:'Akses ditolak.'});
      if(broken)return json(route,500,{error:'Server uji gagal.'});
      return json(route,200,empty?payload(contacts,[]):payload(contacts));
    }
    return json(route,404,{error:'Tidak ada.'});
  });

  const layout=async name=>{
    for(const [width,height] of [[360,800],[768,900],[1365,900]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,`${name}: overflow at ${width}px`);
      assert.deepEqual(await page.locator('#partners-root :is(.ui-btn,button,select,summary):visible')
        .evaluateAll(controls=>controls.filter(control=>control.getBoundingClientRect().height<47.5).map(control=>control.id||control.textContent.trim())),[],`${name}: targets under 48px at ${width}px`);
    }
    await page.setViewportSize({width:360,height:800});
  };

  await page.goto(origin+'/msa-recap.html');
  await page.getByRole('heading',{name:'Rekap riwayat',exact:true}).waitFor();
  const totals=page.locator('.recap-totals');
  await totals.getByText('dari 2 pelayanan yang tercatat; 1 belum diisi').first().waitFor();
  assert.equal((await totals.innerText()).replace(/\s+/g,' '),'Pelayanan 3 Anak 40 (dari 2 pelayanan yang tercatat; 1 belum diisi) Dewasa 7 (dari 2 pelayanan yang tercatat; 1 belum diisi)');
  assert.equal(requests[0],base);
  assert.deepEqual(await page.locator('.recap-year').allTextContents(),['2026','2025']);
  assert.deepEqual(await page.locator('.recap-card strong').allTextContents(),['Pelayanan e3','Pelayanan e1','Pelayanan e2']);assert.deepEqual(await page.locator('#recap-year option').allTextContents(),['Semua','2026','2025']);
  const imported=page.locator('.recap-card',{hasText:'Pelayanan e2'});
  await imported.getByText('Hasil impor').waitFor();
  assert.equal(await imported.locator('.ui-sr-only',{hasText:'Anak belum diisi'}).count(),1);
  assert.match(await imported.locator('.recap-facts').first().innerText(),/Anak\s+—/);
  assert.equal(await page.locator('.recap-card',{hasText:'Pelayanan e3'}).getByText('Dibatalkan').count(),1);
  assert.equal(await page.locator('.recap-card a[href^="javascript"]').count(),0);
  assert.equal(await page.locator('.recap-card a[href="https://example.test/dok"]').count(),2);
  assert.equal(await page.locator('.recap-card b').count(),0);
  assert.equal(await page.locator('.recap-table th',{hasText:'Kontak mitra'}).count(),0);
  await page.getByText('Kontak mitra tidak ikut diekspor.').waitFor();
  await layout('Daftar');

  await page.setViewportSize({width:1365,height:900});
  assert.equal(await page.locator('.recap-table').isVisible(),true);
  assert.equal(await page.locator('.recap-cards').isVisible(),false);
  assert.equal(await page.locator('.recap-table thead th').count(),17);
  await page.setViewportSize({width:360,height:800});

  // The filters are folded on phones (23 Dec 2026; old: always open above the list).
  assert.equal(await page.getByLabel('Tahun',{exact:true}).isVisible(),false);await page.locator('.ptn-filter summary').click();
  await page.getByLabel('Tahun',{exact:true}).selectOption('2026');
  await page.getByLabel('Program',{exact:true}).selectOption('__none');
  await page.getByLabel('Periode',{exact:true}).selectOption('Natal 2026');
  await page.waitForTimeout(200);
  assert.equal(requests.at(-1),base+'?year=2026&programId=&period=Natal+2026');
  // A screen reader hears one sentence, not every card of the list.
  await page.locator('#msa-announce',{hasText:/^(\d+ pelayanan|Tidak ada hasil)$/}).waitFor({state:'attached'});assert.equal(await page.locator('#recap-results[aria-live]').count(),0);
  assert.match(await page.locator('.ptn-filter summary').innerText(),/Filter\s*· 3 aktif/);
  await page.getByLabel('Program',{exact:true}).selectOption('program-uji');
  await page.getByLabel('Tahun',{exact:true}).selectOption('');
  await page.waitForTimeout(200);
  assert.equal(requests.at(-1),base+'?programId=program-uji&period=Natal+2026');

  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Ekspor XLSX',exact:true}).click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),'rekap-riwayat.xlsx');
  assert.ok(requests.includes(base+'/export?programId=program-uji&period=Natal+2026'));

  contacts=true;cancelled=1;
  await page.reload();
  await page.getByRole('heading',{name:'Rekap riwayat',exact:true}).waitFor();
  await page.setViewportSize({width:1365,height:900});
  assert.equal(await page.locator('.recap-table th',{hasText:'Kontak mitra'}).count(),1);
  assert.equal(await page.locator('.recap-table td',{hasText:'Kontak Fiktif'}).count(),1);
  await totals.getByText('(1 dibatalkan tidak dihitung)',{exact:true}).waitFor();
  await layout('Tabel');
  // A team without names shows its size, in the table and in the card.
  assert.equal(await page.locator('.recap-table td',{hasText:/^3 orang$/}).count(),1);
  assert.equal(await page.locator('.recap-card',{hasText:'Pelayanan e3'}).locator('dd',{hasText:/^3 orang$/}).count(),1);

  // "Coba lagi" replaces itself; the keyboard focus must not fall to <body>.
  const focused=()=>page.evaluate(()=>document.activeElement.dataset.act??document.activeElement.tagName);
  const retry=page.getByRole('button',{name:'Coba lagi',exact:true});
  const press=async()=>{
    const done=page.waitForResponse(res=>/\/recap(\?|$)/.test(res.url()));
    await retry.press('Enter');await done;await page.waitForFunction(()=>!document.querySelector('.ui-spinner'));
  };
  const recovers=async()=>{
    await retry.waitFor();await press();await retry.waitFor();assert.equal(await focused(),'retry');
    broken=false;await press();await page.locator('.recap-totals').waitFor();assert.equal(await focused(),'H1');
  };
  await page.locator('.ptn-filter summary').click();
  broken=true;await page.getByLabel('Tahun',{exact:true}).selectOption('2026');await recovers();
  broken=true;await page.reload();await recovers();

  contacts=false;empty=true;
  await page.reload();
  await page.getByText('Belum ada riwayat pelayanan').waitFor();
  await page.locator('.ptn-filter summary').click();
  await page.getByLabel('Tahun',{exact:true}).selectOption('2026');
  await page.getByText('Tidak ada pelayanan yang cocok dengan filter.').waitFor();

  denied=true;
  await page.reload();
  await page.getByRole('alert').getByText('Akun Anda tidak punya izin untuk melihat rekap riwayat.').waitFor();
  assert.deepEqual(errors,[]);
  console.log('UI 2H-c-2 smoke: OK');
}finally{
  await browser?.close();
  server.close();
}

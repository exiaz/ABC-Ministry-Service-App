import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {buildWorkbook} from '../xlsx.js';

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
const org='test-org',base='/api/stage9a/organizations/'+org+'/imports';
const json=(route,status,value)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
const fileName='riwayat-fiktif.xlsx';
const file=Buffer.from(await buildWorkbook([],{
  sheets:[{name:'Pelayanan Uji',rows:[['service_date'],['10/11/2026']]},
    {name:'Cadangan Uji',hidden:true,rows:[['service_date'],['12/11/2026']]},
    {name:'Kehadiran Uji',rows:[['Nama','10/11/2026']]}]
}).arrayBuffer());
const row=(number,ref,status,date,issues={})=>({
  row:number,ref,status,event:{service_date:date,service_name:`Pelayanan Fiktif ${number}`},hasContact:false,errors:[],review:[],...issues
});
const rows=[
  row(2,'main-2','baru','2026-11-10',{hasContact:true}),
  row(3,'main-3','perlu-ditinjau','2026-11-11',{review:[{column:'service_date',code:'date-missing'}]}),
  row(4,'main-4','duplikat','2026-11-09'),
  row(5,'main-5','galat',null,{errors:[{column:'service_date',code:'date-invalid'}]}),
  row(6,'main-6','perlu-ditinjau',null,{review:[{column:'service_date',code:'date-missing'}]})
];
const posts=[];
let batches=[],denied=false,browser;
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await browser.newPage({locale:'id-ID',viewport:{width:360,height:800}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/**',route=>{
    const pathname=new URL(route.request().url()).pathname.replace('/api/portal/dispatch','');
    if(pathname==='/api/portal/session')return json(route,200,{
      uid:'u1',role:'admin',expiresAt:Date.now()+3.6e6,modules:[],
      organizations:[{id:org,name:'Organisasi Uji',status:'active',modules:[{href:'/msa-import.html',label:'Impor riwayat'}]}]
    });
    if(pathname==='/api/stage9a/organizations')return json(route,200,{organizations:[{id:org,name:'Organisasi Uji',permissions:['events:import']}]});
    if(pathname===base)return denied?json(route,403,{error:'Akses ditolak.'}):json(route,200,{imports:batches});
    if(route.request().method()!=='POST')return json(route,404,{error:'Tidak ada.'});
    const body=route.request().postDataJSON();
    posts.push({pathname,body});
    if(pathname===base+'/preview'){
      const includeHidden=body.includeHidden?.includes('Cadangan Uji');
      return json(route,200,{
        tabs:[
          {name:'Pelayanan Uji',kind:'riwayat',hidden:false,skipped:false,rows},
          {name:'Cadangan Uji',kind:'riwayat',hidden:true,skipped:!includeHidden,rows:includeHidden?[row(2,'backup-2','baru','2026-11-12')]:[]},
          {name:'Kehadiran Uji',kind:'matrix',hidden:false,skipped:true,rows:[]}
        ],
        summary:{baru:includeHidden?2:1,'perlu-ditinjau':2,duplikat:1,galat:1},
        programs:[{id:'program-uji',name:'Program Uji'}]
      });
    }
    if(pathname===base+'/commit'){
      const batch={id:'batch-uji',batchId:'batch-uji',status:'committed',fileName,created:3,notImported:3,contactsSkipped:1,revision:1};
      batches=[batch];
      return json(route,200,batch);
    }
    if(pathname===base+'/batch-uji/rollback'){
      const batch={...batches[0],status:'rolled-back',removed:2,kept:['event-uji-diedit'],keptEvents:[{id:'event-uji-diedit',name:'Natal Uji <b>',startDate:'2026-11-10'}],revision:2};
      batches=[batch];
      return json(route,200,batch);
    }
    return json(route,404,{error:'Tidak ada.'});
  });

  const heading=name=>page.getByRole('heading',{name,exact:true}).waitFor();
  const button=(name,exact=true)=>page.getByRole('button',{name,exact});
  const panel=page.locator('#partners-root');
  const layout=async name=>{
    for(const [width,height] of [[360,800],[768,900],[1365,900]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: overflow at ${width}px`);
      assert.deepEqual(await page.locator(':is(#partners-root,dialog) :is(.ui-btn,button,select,input,textarea):visible')
        .evaluateAll(controls=>controls.filter(control=>control.getBoundingClientRect().height<47.5)
          .map(control=>control.id||control.textContent.trim())),[],`${name}: targets under 48px at ${width}px`);
    }
    await page.setViewportSize({width:360,height:800});
  };

  await page.goto(origin+'/msa-import.html');
  await heading('Berkas');
  await button('Lihat riwayat impor').click();
  await heading('Belum ada impor');
  await button('Kembali ke berkas').click();
  const fileControl=page.getByLabel('Berkas XLSX',{exact:true});
  const mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  await fileControl.setInputFiles({name:'besar.xlsx',mimeType,buffer:Buffer.alloc(5*1024*1024+1)});
  await button('Periksa berkas').click();
  await page.getByRole('alert').getByText('Ukuran berkas melebihi 5 MB.').waitFor();
  assert.equal(posts.length,0);
  await fileControl.setInputFiles({name:fileName,mimeType,buffer:file});
  await button('Periksa berkas').click();
  await page.getByText('Tab ini berisi daftar kehadiran anak dan tidak dapat diimpor.').waitFor();
  assert.deepEqual(posts[0],{pathname:base+'/preview',body:{file:file.toString('base64')}});
  const hidden=page.getByRole('checkbox',{name:'Sertakan tab Cadangan Uji'});
  assert.equal(await hidden.isChecked(),false);
  await hidden.check();
  await page.waitForFunction(()=>document.querySelector('[data-hidden-tab]')?.checked&&!document.querySelector('[data-hidden-tab]').disabled);
  assert.deepEqual(posts[1].body.includeHidden,['Cadangan Uji']);
  await layout('Berkas');

  await button('Lanjut ke pemetaan').click();
  await heading('Pemetaan');
  await page.getByText('Kontak mitra tidak disimpan',{exact:false}).waitFor();
  await page.getByLabel('Pelayanan Uji',{exact:true}).selectOption({label:'Program Uji'});
  await page.getByLabel('Cadangan Uji',{exact:true}).selectOption({label:'Tanpa program'});
  // "Kembali" keeps the choices.
  await button('Kembali').click();
  await button('Lanjut ke pemetaan').click();
  // Back of the browser or phone does the same instead of leaving the wizard.
  await page.goBack();await heading('Berkas');
  await button('Lanjut ke pemetaan').click();
  assert.deepEqual(await page.locator('[name^=program-]').evaluateAll(list=>list.map(n=>n.selectedOptions[0].text)),['Program Uji','Tanpa program']);
  await layout('Pemetaan');
  await button('Lihat pratinjau').click();
  await heading('Pratinjau');
  assert.deepEqual(posts[2].body.programs,{'Pelayanan Uji':'program-uji','Cadangan Uji':null});
  await page.getByLabel('Saring status').selectOption('perlu-ditinjau');
  const confirmations=page.locator('[data-confirm]');
  assert.equal(await confirmations.count(),1);
  // Columns and problems in words (26 Dec 2026; old: the codes, "service_date (day-mismatch)").
  await page.getByText('Tanggal: belum diisi',{exact:true}).first().waitFor();
  await page.getByText('Tanggal pelayanan 11 November 2026',{exact:true}).waitFor();
  // The row says which service it is, not only where it stands in the sheet.
  assert.match(await page.locator('.import-item').first().innerText(),/Pelayanan Fiktif \d+/);
  await confirmations.check();
  await page.getByLabel('Saring status').selectOption('');
  assert.equal(await confirmations.isChecked(),true);
  const downloadPromise=page.waitForEvent('download');
  await button('Unduh laporan galat CSV').click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),'laporan-galat-impor.csv');
  // Words and semicolons for Excel in Indonesian (26 Dec 2026; old: the server file "row,tab,column,code").
  assert.equal(await readFile(await download.path(),'utf8'),'\ufeff"Tab";"Baris";"Kolom";"Masalah"\r\n"Pelayanan Uji";"5";"Tanggal";"bukan tanggal yang benar; pakai hari/bulan/tahun, misalnya 24/12/2026"');
  await layout('Pratinjau');

  await button('Lanjut ke konfirmasi').click();
  await heading('Konfirmasi');
  assert.deepEqual(await panel.locator('.import-counts dd').allTextContents(),['3','2','1']);
  assert.ok(posts.every(post=>post.pathname===base+'/preview'));
  await page.getByLabel('Alasan impor',{exact:true}).fill('  a  ');
  await button('Impor sekarang').click();
  // Spaces do not count; the message is at the field (old: "Tulis alasan impor minimal 3 karakter." above the buttons).
  assert.equal(await page.getByLabel('Alasan impor',{exact:true}).evaluate(n=>n.validationMessage),'Isi minimal 3 karakter.');
  await page.getByLabel('Alasan impor',{exact:true}).fill('Impor data fiktif');
  await button('Kembali').click();
  await button('Lanjut ke konfirmasi').click();
  assert.equal(await page.getByLabel('Alasan impor',{exact:true}).inputValue(),'Impor data fiktif');
  await layout('Konfirmasi');
  await button('Impor sekarang').click();
  await heading('Hasil & Riwayat Impor');
  const {requestId,...commit}=posts[3].body;
  assert.equal(posts[3].pathname,base+'/commit');
  assert.match(requestId,/^[a-f0-9-]{36}$/);
  assert.deepEqual(commit,{
    expectedRevision:0,reason:'Impor data fiktif',confirmed:true,file:file.toString('base64'),fileName,
    includeHidden:['Cadangan Uji'],programs:{'Pelayanan Uji':'program-uji','Cadangan Uji':null},confirm:['main-3']
  });
  assert.deepEqual(await panel.locator('.import-counts dd').allTextContents(),['3','3','1']);
  await layout('Hasil');
  // An import or a cancellation that stopped halfway says so; it is not shown as a result with 0 services.
  const done=batches;
  for(const [state,age,text,act] of [['committing',0,'Bila tetap begini, muat ulang riwayat lima menit lagi',0],['committing',600000,'Impor belum selesai.','Batalkan impor ini'],['rolling-back',0,'Pembatalan belum selesai.','Lanjutkan pembatalan']]){
    batches=[{...done[0],status:state,created:undefined,updatedAt:Date.now()-age}];await button('Muat ulang riwayat').click();const item=page.locator('.import-item',{hasText:text});await item.waitFor();
    // The item of the round before can match the same text: wait for the button of this round before anything is counted.
    if(act)await item.getByRole('button',{name:act}).waitFor();
    assert.match(await item.innerText(),/Belum selesai/);assert.doesNotMatch(await item.innerText(),/Hasil impor|0 pelayanan/);assert.equal(await item.getByRole('button').count(),act?1:0);
  }
  batches=done;await button('Muat ulang riwayat').click();
  await page.getByRole('button',{name:`Batalkan impor ini ${fileName}`}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Alasan pembatalan').fill('Batalkan data fiktif');
  await layout('Pembatalan');
  // "Kembali" asks before a typed reason is lost.
  await dialog.getByRole('button',{name:'Kembali',exact:true}).click();
  const ask=page.locator('dialog.msa-confirm');await ask.getByRole('button',{name:'Batal',exact:true}).click();await ask.waitFor({state:'detached'});
  assert.equal(await dialog.getByLabel('Alasan pembatalan').inputValue(),'Batalkan data fiktif');
  await dialog.getByRole('button',{name:'Batalkan impor ini',exact:true}).click();
  // The kept service by name and date (26 Dec 2026; old: its ID "event-uji-diedit").
  await page.getByText('Natal Uji <b> · 10 November 2026',{exact:true}).waitFor();assert.equal(await page.getByText('event-uji-diedit').count(),0);
  const {requestId:rollbackId,...rollback}=posts[4].body;
  assert.equal(posts[4].pathname,base+'/batch-uji/rollback');
  assert.match(rollbackId,/^[a-f0-9-]{36}$/);
  assert.deepEqual(rollback,{expectedRevision:1,reason:'Batalkan data fiktif',confirmed:true});
  await page.getByText('2 pelayanan dihapus. 1 pelayanan dipertahankan karena telah diedit.',{exact:true}).waitFor();
  assert.equal(await button('Batalkan impor ini',false).count(),0);
  // The cancelled import is no longer shown as a result.
  assert.equal(await page.locator('.import-item',{hasText:'Hasil impor'}).count(),0);

  denied=true;
  await page.reload();
  await page.getByRole('alert').getByText('Akun Anda tidak punya izin untuk impor riwayat.').waitFor();
  assert.deepEqual(errors,[]);
  console.log('UI 2G-4 smoke: OK');
}finally{
  await browser?.close();
  server.close();
}

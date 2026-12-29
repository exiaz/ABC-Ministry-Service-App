import assert from 'node:assert/strict';
import {checkLargeText} from './fixtures/msa-large-text.mjs';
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

const org='test-org',base='/api/stage9a/organizations/'+org+'/volunteers';
const json=(route,status,value)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
const volunteers=[
  {id:'v-budi',uid:'v-budi',displayName:'Budi Santoso',status:'active',interests:['Musik'],skills:['Gitar'],preferredChannel:'whatsapp',contactAllowed:true,revision:3,updatedAt:1760000000000},
  {id:'v-siti',uid:'v-siti',displayName:'Siti Aminah',status:'inactive',interests:['Cerita'],skills:['Boneka'],preferredChannel:'email',contactAllowed:false,revision:1,updatedAt:1759000000000}
];
const detailsByUid={
  'v-budi':{
    volunteer:{...volunteers[0],consent:{contact:true,note:'Setuju via formulir',recordedAt:1760000000000,recordedByReference:'ref123'},createdAt:1750000000000},
    assignments:Array.from({length:12},(_,i)=>({id:'asg-'+(i+1),type:'event-team',resource:{type:'event',id:'evt-'+(i+1),organizationId:org},validFrom:1760000000000-i*86400000,validUntil:1762000000000,status:'active',
      ...[{type:'event-pic',validUntil:Date.now()+30*86400000,name:'Goes to School <b>SD Fiktif</b> '+'Panjang'.repeat(12),date:'2027-01-18'},{type:'program-pic',status:'revoked',name:'Program Fiktif'},{type:'event-division',status:'ended'},{type:'inventory-custodian'},{type:'jenis-baru'}][i]})),
    invitations:[{id:'inv-1',eventId:'evt-1',eventName:'Kunjungan Fiktif',eventDate:'2025-10-25',channel:'whatsapp',messageStatus:'marked-sent',invitationStatus:'accepted',updatedAt:1760500000000}]
  },
  'v-siti':{
    volunteer:{...volunteers[1],consent:{contact:false,note:'',recordedAt:1759000000000,recordedByReference:'ref456'},createdAt:1750000000000},
    assignments:[],
    invitations:[]
  },
  'v-new':{
    volunteer:{id:'v-new',uid:'v-new',displayName:'Andi Pratama',status:'active',interests:[],skills:[],preferredChannel:'none',contactAllowed:false,revision:1,updatedAt:1761000000000,consent:{contact:false,note:'',recordedAt:1761000000000,recordedByReference:'ref789'},createdAt:1761000000000},
    assignments:[],
    invitations:[]
  }
};

const requests=[],contactRequests=[],savePosts=[];
let saveFails=false,contactGate;
let denied=false,contactDenied=false,readOnly=false,browser;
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
    const method=route.request().method();
    if(pathname==='/api/portal/session')return json(route,200,{
      uid:'u1',role:'admin',expiresAt:Date.now()+3.6e6,modules:[],
      organizations:[{id:org,name:'Organisasi Uji',status:'active',modules:[{href:'/msa-volunteers.html',label:'Volunteer'}]}]
    });
    if(pathname==='/api/stage9a/organizations')return json(route,200,{
      organizations:[{id:org,name:'Organisasi Uji',permissions:['volunteers:read','volunteers:write','volunteer-contact:read']}]
    });
    if(pathname===base&&method==='GET'){
      requests.push(pathname+url.search);
      if(denied)return json(route,403,{error:'Akun Anda tidak punya izin untuk melihat direktori Volunteer.'});
      return json(route,200,{activeCount:1,canWrite:!readOnly,volunteers});
    }
    if(pathname===base+'/candidates'&&method==='GET'){
      requests.push(pathname+url.search);
      return json(route,200,{accounts:[{uid:'v-new',displayName:'Andi Pratama',hasProfile:false}]});
    }
    const contactMatch=pathname.match(new RegExp('^'+base+'/([^/]+)/contact$'));
    if(contactMatch&&method==='POST')return void contactGate.then(()=>json(route,200,{updated:true,revision:3}));
    if(contactMatch&&method==='GET'){
      contactRequests.push(pathname);
      if(contactDenied)return json(route,403,{error:'Kontak hanya untuk akun berizin.'});
      return json(route,200,{contact:{uid:contactMatch[1],whatsapp:'+6281234567890',email:'budi@example.test',revision:2}});
    }
    const detailMatch=pathname.match(new RegExp('^'+base+'/([^/]+)$'));
    if(detailMatch&&method==='GET'){
      requests.push(pathname);
      const data=detailsByUid[detailMatch[1]];
      return data?json(route,200,{...data,canWrite:!readOnly}):json(route,404,{error:'Volunteer tidak ditemukan.'});
    }
    if(detailMatch&&method==='POST'&&saveFails)return json(route,503,{error:'Server uji tidak siap.'});
    if(detailMatch&&method==='POST'){
      const body=JSON.parse(route.request().postData()||'{}');
      savePosts.push({pathname,body});
      return json(route,200,{updated:true,id:detailMatch[1],revision:(body.expectedRevision??0)+1});
    }
    return json(route,404,{error:'Tidak ada.'});
  });

  const layout=async name=>{
    for(const [width,height] of [[360,800],[768,900],[1365,900]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,`${name}: overflow at ${width}px`);
      assert.deepEqual(await page.locator('#partners-root :is(.ui-btn,button,select,.ui-input):visible')
        .evaluateAll(controls=>controls.filter(control=>control.getBoundingClientRect().height<47.5).map(control=>control.id||control.textContent.trim())),[],`${name}: targets under 48px at ${width}px`);
    }
    await page.setViewportSize({width:360,height:800});
  };

  await page.goto(origin+'/msa-volunteers.html');
  await page.getByRole('heading',{name:'Volunteer',exact:true}).waitFor();
  await page.getByText('1 Volunteer aktif').waitFor();
  await page.locator('.vol-card strong',{hasText:'Budi Santoso'}).waitFor();
  await page.locator('.vol-card strong',{hasText:'Siti Aminah'}).waitFor();
  await page.getByText('Boleh dihubungi: Ya').waitFor();
  await page.getByText('Boleh dihubungi: Tidak').waitFor();
  await layout('Daftar');

  await page.getByLabel('Cari nama',{exact:true}).fill('Budi');
  await page.locator('.ptn-filter summary').click();
  await page.getByLabel('Status',{exact:true}).selectOption('active');
  await page.getByLabel('Kanal',{exact:true}).selectOption('whatsapp');
  await checkLargeText(page,360,'#vol-status,#vol-channel');
  await page.getByLabel('Minat',{exact:true}).fill('Musik');
  await page.getByRole('button',{name:'Terapkan filter',exact:true}).click();
  await page.waitForTimeout(150);
  assert.equal(requests.at(-1),base+'?q=Budi&status=active&interest=Musik&channel=whatsapp');

  await page.getByRole('button',{name:'Detail Budi Santoso',exact:true}).click();
  await page.getByRole('heading',{name:'Budi Santoso',exact:true}).waitFor();
  assert.equal(contactRequests.length,0);
  await page.getByText('Status pesan').waitFor();
  await page.getByText('Ditandai terkirim').waitFor();
  await page.getByText('Status undangan').waitFor();
  // A long history shows the newest ten; the rest opens on request, so the invitations stay within reach.
  const duties=page.locator('section[aria-labelledby="vol-assignments-heading"] li'),older=page.locator('section[aria-labelledby="vol-assignments-heading"] summary');
  assert.equal(await duties.filter({visible:true}).count(),10);assert.equal(await older.textContent(),'Lihat 2 penugasan sebelumnya');assert.ok((await older.boundingBox()).height>=48);
  // Words instead of stored codes; a past duty is over even while it is still stored as "active".
  assert.deepEqual(await duties.first().locator('dt').allTextContents(),['Jenis','Status','Tanggal pelayanan','Periode']);assert.equal(await duties.first().locator('dd').nth(2).textContent(),'18 Jan 2027');
  assert.equal(await duties.locator('dt',{hasText:'Tanggal pelayanan'}).count(),1,'no empty date without a service');
  assert.equal(await page.locator('section[aria-labelledby="vol-invitations-heading"] dt',{hasText:'Tanggal pelayanan'}).locator('+dd').textContent(),'25 Okt 2025');
  assert.deepEqual((await duties.locator('dt:text-is("Jenis")+dd, dt:text-is("Status")+dd').allTextContents()).slice(0,12),['PIC pelayanan','Belum berakhir','PIC program','Dicabut','Tim divisi','Berakhir','Penjaga gudang','Berakhir','Penugasan lain','Berakhir','Tim pelayanan','Berakhir']);
  // The service or program comes first; a name the server withholds leaves no empty line.
  assert.deepEqual(await duties.locator('strong').allTextContents(),['Goes to School <b>SD Fiktif</b> '+'Panjang'.repeat(12),'Program Fiktif']);
  assert.deepEqual(await page.locator('section[aria-labelledby="vol-invitations-heading"] li strong').allTextContents(),['Kunjungan Fiktif']);
  await older.focus();await page.keyboard.press('Enter');assert.equal(await duties.filter({visible:true}).count(),12);
  await page.getByText('Bersedia').waitFor();
  assert.equal(await page.locator('a[href="/msa-invitations.html?org=test-org&event=evt-1"]').count(),1);
  await layout('Detail');

  await page.getByRole('button',{name:'Tampilkan kontak',exact:true}).click();
  await page.getByText('+6281234567890').waitFor();
  await page.getByText('budi@example.test').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'vol-contact-heading','focus stays with the contact block');
  assert.equal(contactRequests.length,1);

  await page.getByLabel('Minat (pisahkan dengan koma)',{exact:true}).fill('Musik, Boneka, Musik');
  await page.getByLabel('Alasan perubahan',{exact:true}).fill('Perbarui minat relawan');
  await page.getByLabel('Saya mengonfirmasi perubahan data Volunteer ini.',{exact:true}).check();
  await page.getByRole('button',{name:'Simpan profil',exact:true}).click();
  await page.getByText('Data Volunteer berhasil disimpan.').waitFor();
  const saved=savePosts.at(-1).body;
  assert.match(saved.requestId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(saved.expectedRevision,3);
  assert.equal(saved.reason,'Perbarui minat relawan');
  assert.equal(saved.confirmed,true);
  assert.deepEqual(saved.interests,['Musik','Boneka']);

  // While the contact is on its way the profile cannot be saved: its button shows that, instead of ignoring the tap.
  let answer;contactGate=new Promise(resolve=>{answer=resolve;});
  const saveProfile=page.getByRole('button',{name:'Simpan profil',exact:true}),saveContact=page.getByRole('button',{name:'Simpan kontak',exact:true});
  await page.locator('#contact-reason').fill('Nomor diperiksa lagi');await page.locator('form[data-form="contact"] [name="confirmed"]').check();await saveContact.click();
  assert.deepEqual([await saveProfile.isDisabled(),await saveContact.isDisabled()],[true,true]);answer();
  await page.getByText('Kontak Volunteer berhasil disimpan.').waitFor();assert.deepEqual([await saveProfile.isDisabled(),await saveContact.isDisabled()],[false,false]);

  contactDenied=true;
  await page.getByRole('button',{name:'Kembali ke daftar',exact:true}).click();
  await page.getByRole('button',{name:'Detail Siti Aminah',exact:true}).click();
  await page.getByRole('heading',{name:'Siti Aminah',exact:true}).waitFor();
  await page.getByRole('button',{name:'Tampilkan kontak',exact:true}).click();
  await page.getByText('Kontak hanya untuk akun berizin.').waitFor();

  await page.getByRole('button',{name:'Kembali ke daftar',exact:true}).click();
  // Browser Back leaves the add view, not the page.
  await page.getByRole('button',{name:'Tambah Volunteer',exact:true}).click();await page.locator('#vol-cand-hint').waitFor();assert.equal(await page.evaluate(()=>document.activeElement.id),'vol-add-heading');await page.goBack();
  await page.getByRole('button',{name:'Tambah Volunteer',exact:true}).click();
  await page.getByLabel('Cari akun Volunteer',{exact:true}).fill('Andi');
  await page.getByRole('button',{name:'Cari akun',exact:true}).click();
  await page.getByRole('button',{name:'Pilih Andi Pratama',exact:true}).click();
  // The form replaces the search, and a failed save keeps the typed values.
  assert.equal(await page.locator('#vol-cand-q').count(),0);
  assert.equal(await page.getByLabel('Alasan perubahan',{exact:true}).inputValue(),'Volunteer baru');
  await page.getByLabel('Alasan perubahan',{exact:true}).fill('Daftarkan relawan baru');
  await page.locator('#add-interests').fill('Musik, Boneka');
  await page.getByLabel('Saya mengonfirmasi perubahan data Volunteer ini.',{exact:true}).check();
  saveFails=true;await page.getByRole('button',{name:'Simpan profil',exact:true}).click();
  await page.getByText('Server uji tidak siap.').waitFor();
  assert.equal(await page.locator('#add-interests').inputValue(),'Musik, Boneka');
  assert.equal(await page.getByLabel('Alasan perubahan',{exact:true}).inputValue(),'Daftarkan relawan baru');
  saveFails=false;await page.getByRole('button',{name:'Simpan profil',exact:true}).click();
  await page.getByText('Data Volunteer berhasil disimpan.').waitFor();
  assert.deepEqual(savePosts.at(-1).body.interests,['Musik','Boneka']);
  assert.equal(savePosts.at(-1).body.expectedRevision,0);
  assert.equal(savePosts.at(-1).body.listedHere,true);
  // Typed input is not dropped by Back without a question.
  const typed=page.locator('form[data-form=profile] textarea').first(),leave=page.locator('.msa-confirm');
  await typed.fill('Catatan fiktif');await page.goBack();await leave.locator('[value="0"]').click();await leave.waitFor({state:'detached'});assert.equal(await typed.inputValue(),'Catatan fiktif');
  await page.goBack();await leave.locator('[value="1"]').click();await page.locator('[data-act=open-add]').waitFor();await page.goForward();await typed.waitFor();assert.notEqual(await typed.inputValue(),'Catatan fiktif');
  // A save that is refused after the user went back is still reported, also once the list has loaded.
  let refuse;const refused=new Promise(resolve=>{refuse=resolve;}),late=async route=>{if(route.request().method()!=='POST')return route.fallback();await refused;return route.fulfill({status:503,json:{error:'Server uji lambat.'}});};
  await page.route('**/volunteers/**',late);await page.getByLabel('Alasan perubahan',{exact:true}).fill('Perubahan yang ditinggal');await page.locator('form[data-form=profile] [name=confirmed]').check();await page.getByRole('button',{name:'Simpan profil',exact:true}).click();
  await page.goBack();await page.locator('.vol-card').first().waitFor();refuse();await page.locator('#vol-left-feedback',{hasText:'belum pasti tersimpan'}).waitFor();
  await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));await page.locator('.vol-card').first().waitFor();assert.equal(await page.locator('#vol-left-feedback').count(),1);
  await page.unroute('**/volunteers/**',late);await page.goForward();await typed.waitFor();
  // A save still on its way blocks nothing outside its own form, and its answer leaves alone what is typed in the list.
  let answerLate;const lateAnswer=new Promise(resolve=>{answerLate=resolve;}),slow=async route=>{if(route.request().method()==='POST')await lateAnswer;return route.fallback();};
  await page.route('**/volunteers/**',slow);await page.getByLabel('Alasan perubahan',{exact:true}).fill('Simpan yang lambat');await page.locator('form[data-form=profile] [name=confirmed]').check();await page.getByRole('button',{name:'Simpan profil',exact:true}).click();
  await page.getByRole('button',{name:'Kembali ke daftar',exact:true}).click();await page.getByRole('button',{name:'Detail Budi Santoso',exact:true}).click();await page.getByRole('heading',{name:'Budi Santoso',exact:true}).waitFor();
  await page.getByRole('button',{name:'Tampilkan kontak',exact:true}).click();await page.getByText('Kontak hanya untuk akun berizin.').waitFor();await page.goBack();
  await page.locator('.vol-card').first().waitFor();const search=page.locator('#vol-q');await search.fill('Bud');
  const stored=page.waitForResponse(r=>r.request().method()==='POST');answerLate();await stored;await page.waitForTimeout(200);assert.deepEqual([await search.inputValue(),await search.evaluate(n=>n===document.activeElement),await page.locator('#vol-left-feedback').count()],['Bud',true,0]);
  await page.unroute('**/volunteers/**',slow);await page.goForward();await typed.waitFor();
  // Back goes to the list, not to an empty form; the arrow of a detail leaves nothing behind for Back to reopen.
  await page.goBack();await page.locator('[data-act=open-add]').waitFor();assert.equal(await page.evaluate(()=>location.hash),'');

  // Read-only actor: the server says canWrite:false, so no write controls appear.
  readOnly=true;contactDenied=false;
  await page.goto(origin+'/msa-volunteers.html');
  await page.locator('.vol-card strong',{hasText:'Budi Santoso'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Tambah Volunteer',exact:true}).count(),0);
  await page.getByRole('button',{name:'Detail Budi Santoso',exact:true}).click();
  await page.getByRole('heading',{name:'Budi Santoso',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Simpan profil',exact:true}).count(),0);
  await page.getByRole('button',{name:'Tampilkan kontak',exact:true}).click();
  await page.getByText('+6281234567890').waitFor();
  assert.equal(await page.getByRole('button',{name:'Simpan kontak',exact:true}).count(),0);

  denied=true;
  await page.goto(origin+'/msa-volunteers.html');
  await page.getByRole('alert').getByText('Akun Anda tidak punya izin untuk melihat direktori Volunteer.').waitFor();
  assert.deepEqual(errors,[]);
  console.log('UI 2D smoke: OK');
}finally{
  await browser?.close();
  server.close();
}

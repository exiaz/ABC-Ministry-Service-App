import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createRequire} from 'node:module';
import {mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json'};

// P10 S3: data terburuk (daftar kosong, 50 baris, nama 40 karakter berspasi dan tanpa spasi, surel panjang) di lima halaman.
// Server statis + mock API di browser: tidak butuh emulator/backend; semua data fiktif test-*.
const SPACED='Anastasia Bernadette Christiani Dewi Kusuma'.slice(0,40),SOLID='abcdefghij'.repeat(4),EMAIL='test-'+'surel'.repeat(12)+'@domain-uji-yang-sangat-panjang.example.test';
const ORG='test-org-a',EV='test-ev-1',HREFS=['/msa-users.html','/msa-core.html','/msa-partners.html','/msa-assignments.html','/msa-dashboard.html','/msa-stories.html','/msa-events.html'];
const rows=(n,make)=>Array.from({length:n},(_,i)=>make(i));
const pick=(i,a)=>a[i%a.length];
const name=i=>pick(i,[SPACED,SOLID,EMAIL,'Nama Pendek']);
const day=i=>'2026-11-'+String(1+i%28).padStart(2,'0');

function datasets(n){
  const worst=n>0;
  return {
    users:{accounts:rows(n,i=>({uid:'test-u-'+i,fullName:name(i),username:i%3===2?EMAIL:pick(i,[SOLID,'test.user'+i]),state:'active',revision:1,phoneState:'none',identity:{state:'verified'},roles:[{role:'admin',status:'active',scope:{organizationId:ORG,programId:null,eventId:null}}]})),organizations:[{id:ORG,name:SPACED}]},
    coreOrgs:{organizations:[{id:ORG,name:worst?SPACED+' '+SOLID:'Organisasi uji',role:'owner',permissions:['memberships:read']}],platform:false,platformOrganizations:[]},
    corePrograms:{organization:{id:ORG,name:worst?SPACED+' '+SOLID:'Organisasi uji',status:'active',metadata:{note:worst?EMAIL:''}},programs:rows(n,i=>({id:'test-p-'+i,name:name(i),status:'active',description:name(i+1)})),canWrite:true},
    coreMembers:{memberships:rows(n,i=>({id:'test-m-'+i,role:pick(i,['owner','manager','viewer']),status:'active',effective:true}))},
    kinds:{kinds:[{id:'church',label:'Gereja',order:1,status:'active'},{id:'school',label:worst?SPACED:'Sekolah',order:2,status:'active'}]},
    partners:{partners:rows(n,i=>({id:'test-pt-'+i,name:name(i),kind:pick(i,['church','school']),area:i%2?SOLID:SPACED,status:'active',serviceCount:i,lastServiceDate:day(i)})),activeCount:n},
    catalog:{programs:worst?rows(3,i=>({id:'test-p-'+i,name:name(i)})):[],events:worst?rows(3,i=>({id:'test-e-'+i,name:name(i),programId:'test-p-'+i,startAt:Date.now()})):[]},
    assignments:{assignments:rows(n,i=>({id:'test-a-'+i,type:'event-team',displayName:name(i),statusLabel:'Aktif',validUntil:Date.now()+86400000})),teamSize:n},
    programAssignments:{assignments:rows(Math.min(n,4),i=>({id:'test-pa-'+i,type:'program-pic',displayName:name(i),statusLabel:'Aktif',validUntil:Date.now()+86400000}))},
    dashboard:{groups:rows(n,i=>({groupName:name(i),schoolName:pick(i,[SPACED,SOLID]),latest:{present:3,excused:1,absent:1,unmarked:0,total:5,state:'final'},trend:[{date:'2026-11-01',present:3,total:5},{date:'2026-11-08',present:4,total:5}],deltaPresentVsPrevious:1,averagePresentLast3:3.5})),sessionsCounted:n,schools:[]},
    stories:{stories:rows(n,i=>({id:'test-st-'+i,title:name(i),theme:pick(i,[SPACED,SOLID,'']),audience:pick(i,['children','family','adult']),language:'id',durationMinutes:15+(i%3)*5,format:pick(i,[SPACED,'Boneka tangan']),equipmentNote:worst?EMAIL:'',status:i%4===0?'archived':'active',revision:1}))},
    event:{event:{id:EV,name:worst?SPACED+' '+SOLID:'Pelayanan Uji',startDate:'2026-12-01',startTime:'11:00',timezone:'WIB',venue:worst?SOLID:'Aula Uji',status:'draft'}},
    rundown:{revision:2,publishedVersion:worst?1:null,rundown:{header:{verse:worst?SPACED:'',notice:worst?EMAIL:'',departureTime:'10:00',departurePlace:worst?SOLID:'',timekeeper:worst?SPACED:'',documentation:worst?EMAIL:''},prepUntilItemId:worst?'test-ri-0':null,itemOrder:rows(n,i=>'test-ri-'+i),items:Object.fromEntries(rows(n,i=>['test-ri-'+i,{id:'test-ri-'+i,agenda:name(i),minutes:10,pics:[{label:pick(i,[SPACED,SOLID,EMAIL])}],detail:name(i+1),support:pick(i,[SOLID,'']),needs:pick(i,[EMAIL,'']),brief:name(i+2),cue:pick(i,[SPACED,'']),approval:pick(i,['approved','pending','skipped'])}])),times:{totals:{serviceMinutes:n*10,end:'19:20',prepEnd:'10:10'},warnings:[],items:rows(n,i=>({id:'test-ri-'+i,start:'11:00',end:'11:10',check:'OK'}))},groups:[],supplies:[],evaluation:[]}},
    rundownField:worst?{version:1,publishedAt:'2026-11-29T09:00:00Z',header:{eventName:SPACED+' '+SOLID,startDate:'2026-12-01',theme:SPACED,verse:SOLID,start:'11:00',total:n*10,end:'19:20',departure:'10:00',picLabel:EMAIL,documentation:SPACED,timekeeper:SOLID},items:rows(n,i=>({id:'test-ri-'+i,start:'11:00',end:'11:10',minutes:10,agenda:name(i),brief:name(i+1),pics:[pick(i,[SPACED,SOLID,EMAIL])],cue:pick(i,[SPACED,''])}))}:undefined
  };
}

function api(d,pathname){
  if(pathname==='/api/a1/accounts')return d.users;
  if(pathname==='/api/stage8/organizations')return d.coreOrgs;
  if(pathname===`/api/stage8/organizations/${ORG}/programs`)return d.corePrograms;
  if(pathname===`/api/stage8/organizations/${ORG}/memberships`)return d.coreMembers;
  if(pathname==='/api/stage9a/partner-kinds')return d.kinds;
  if(pathname===`/api/stage9a/organizations/${ORG}/partners`)return d.partners;
  if(pathname===`/api/stage9a/organizations/${ORG}/assignments/catalog`)return d.catalog;
  if(pathname===`/api/stage9a/organizations/${ORG}/assignments`)return d.assignments;
  if(pathname===`/api/stage9a/organizations/${ORG}/divisions`)return {divisions:[]};
  if(pathname===`/api/stage9a/organizations/${ORG}/stories`)return d.stories;
  if(pathname===`/api/stage9a/organizations/${ORG}/events/${EV}`)return d.event;
  if(pathname===`/api/stage9a/organizations/${ORG}/events/${EV}/rundown`)return d.rundown;
  if(pathname===`/api/stage9a/organizations/${ORG}/events/${EV}/rundown/field`)return d.rundownField;
  if(pathname==='/api/stage9b2/attendance-summary')return d.dashboard;
  return undefined;
}

function serve(){
  return new Promise(resolve=>{
    const server=http.createServer(async(req,res)=>{
      const url=new URL(req.url,'http://x'),file=path.join(ROOT,url.pathname==='/'?'index.html':decodeURIComponent(url.pathname));
      if(!file.startsWith(ROOT)||/[\\/]\.(git|emulator-data)[\\/]|node_modules/.test(file)){res.writeHead(404).end();return;}
      try{
        let body=await readFile(file);const type=MIME[path.extname(file)]??'application/octet-stream';
        // Meniru admin-server.mjs: halaman portal diberi penanda dan formulir masuk lokal disembunyikan.
        if(file.endsWith('.html'))body=Buffer.from(String(body).replace(/<body\b/,'<body data-msa-portal="true"').replace('</head>','<link rel="stylesheet" href="/msa-shell.css"><style>body[data-msa-portal] :is(#core-login,#event-login,#msa-login){display:none!important}</style></head>').replace('</main>','<p><a class="btn" href="/">Beranda MSA</a></p></main>'));
        res.writeHead(200,{'Content-Type':type}).end(body);
      }catch{res.writeHead(404).end();}
    }).listen(0,'127.0.0.1',()=>resolve(server));
  });
}

const PAGES=[
  ['users','/msa-users.html','#msa-list article, #msa-list p',null],
  ['core','/msa-core.html','#core-member-list',null],
  ['partners','/msa-partners.html','#ptn-list .ui-state, #ptn-list li',null],
  ['assignments','/msa-assignments.html','#asg-event .asg-row, #asg-panel .ui-state',null],
  ['assignments-program','/msa-assignments.html#program','#asg-panel .asg-card, #asg-panel .ui-state',null],
  ['dashboard','/msa-dashboard.html','.dash-group, .dash-state',null],
  ['stories','/msa-stories.html','#partners-root .ptn-card, #partners-root .ui-state',null],
  ['rundown',`/msa-rundown.html?org=${ORG}&event=${EV}`,'#rundown-root .rdn-item, #rundown-root .rdn-table, #rundown-root .ptn-text',null],
  ['rundown-field',`/msa-rundown-field.html?org=${ORG}&event=${EV}`,'#field-root .fld-item, #field-root .ui-state',null]
];

const fails=[];
const check=(ok,msg)=>{if(!ok)fails.push(msg);};
test('P10 S3: data terburuk tanpa overflow horizontal, teks panjang patah, keadaan kosong jelas, tombol baris ≥48 px',{timeout:300000},async t=>{
  const server=await serve(),base='http://127.0.0.1:'+server.address().port,shots=path.join(ROOT,'.emulator-data/p10/s3');await mkdir(shots,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(async()=>{await browser.close();server.close();});
  const profile={uid:'test-uid',username:'test.superadmin',role:'superadmin',expiresAt:Date.now()+3600000,modules:HREFS.map(href=>({href,label:href.slice(1,-5)})),organizations:[{id:ORG,name:'Organisasi uji',status:'active',role:'owner',permissions:['memberships:read'],modules:[]}]};
  for(const [label,count] of [['kosong',0],['50-baris',50]]){
    const d=datasets(count);
    for(const [key,url,ready] of PAGES){
      const context=await browser.newContext({locale:'id-ID',viewport:{width:360,height:800}}),page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await context.route('**/api/**',route=>{
        const u=new URL(route.request().url());
        if(u.pathname==='/api/portal/session')return route.fulfill({json:profile});
        const body=api(d,u.pathname.replace(/^\/api\/portal\/dispatch/,''));
        return body===undefined?route.fulfill({status:404,json:{error:'Tidak ada data uji.'}}):route.fulfill({json:body});
      });
      await page.goto(base+url);await page.waitForSelector(ready,{timeout:15000});await page.waitForTimeout(500);
      for(const width of [360,768,1365]){
        await page.setViewportSize({width,height:800});await page.waitForTimeout(300);
        const name=`${key}-${label} @${width}`;
        check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+': overflow horizontal halaman '+JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('body *')].map(n=>[n.tagName+'.'+n.className+'#'+n.id,n.scrollWidth-n.clientWidth,n.clientWidth]).filter(([,r])=>r>1).slice(0,6))));
        // Tidak ada elemen konten yang menembus tepi viewport (kecuali dalam wadah gulir yang disengaja).
        const wide=await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(n=>{const r=n.getBoundingClientRect();if(!r.width||getComputedStyle(n).position==='fixed'||n.closest('[hidden],dialog:not([open])'))return false;let p=n.parentElement;while(p&&p!==document.body){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||o==='hidden')return false;p=p.parentElement;}return r.right>innerWidth+0.5||r.left<-0.5;}).slice(0,5).map(n=>n.tagName+'.'+n.className+' '+n.textContent.trim().slice(0,30)));
        check(!wide.length,name+': elemen menembus viewport '+JSON.stringify(wide));
        const small=await page.evaluate(()=>[...document.querySelectorAll('main :is(button,a[href]):not([hidden])')].filter(n=>{const r=n.getBoundingClientRect();return r.width&&n.offsetParent&&!n.closest('[hidden]')&&!n.classList.contains('visually-hidden')&&r.height<47.5;}).slice(0,6).map(n=>n.tagName+'.'+n.className+' "'+n.textContent.trim().slice(0,25)+'" '+Math.round(n.getBoundingClientRect().height)));
        check(!small.length,name+': target sentuh <48 px '+JSON.stringify(small));
        await page.evaluate(()=>window.scrollTo(0,0));
        // Kapsul organisasi (absolute di atas) tidak boleh menimpa judul/konten pertama halaman.
        check(await page.evaluate(()=>{const c=document.querySelector('#msa-org');const first=[...document.querySelectorAll('main h1,main a,main button')].find(n=>n.getBoundingClientRect().height);if(!c||!first)return true;const a=c.getBoundingClientRect();return [...document.querySelectorAll('main h1')].every(h=>{const b=h.getBoundingClientRect();return b.bottom<=a.top||b.top>=a.bottom||b.right<=a.left||b.left>=a.right;});}),name+': kapsul organisasi menimpa judul');
        await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(150);
        const covered=await page.evaluate(()=>{const nav=document.querySelector('#msa-navigation');const last=[...document.querySelectorAll('main *')].filter(n=>n.getBoundingClientRect().height&&!n.closest('[hidden]')&&getComputedStyle(n).position!=='fixed'&&!n.closest('.rdn-savebar')).pop();if(!nav||!last)return 'nav/konten tidak ditemukan';const a=nav.getBoundingClientRect(),b=last.getBoundingClientRect();return getComputedStyle(nav).position==='fixed'&&a.top<innerHeight&&a.width>innerWidth/2&&b.bottom>a.top+1&&a.left<=b.right&&a.right>=b.left&&a.top>0&&innerWidth<1101?'konten terakhir tertutup nav ('+Math.round(b.bottom)+' > '+Math.round(a.top)+')':'';});
        check(!covered,name+': '+covered);
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(shots,`${key}-${label}-${width}.png`),fullPage:true});
      }
      if(count===0){const text=await page.locator('main').innerText();check(/(belum|tidak|kosong)/i.test(text),key+': keadaan kosong tanpa kalimat jelas');}
      check(!errors.length,key+': galat skrip '+errors);
      await context.close();
    }
  }
  assert.deepEqual(fails,[]);
});

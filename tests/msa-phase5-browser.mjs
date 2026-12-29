import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createAdminServer} from '../admin-server.mjs';
import {listen} from '../local-demo.mjs';
import {pilotEnvironment} from '../local-auth-pilot.mjs';

const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

async function withBrowser(fn){
  const prior={...process.env};
  Object.assign(process.env,pilotEnvironment({},{unified:true}));
  const server=await listen(createAdminServer({portal:true,adminAuthentication:{a1:{},revoke(){}}}),0);
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    await fn({browser,origin:'http://127.0.0.1:'+server.address().port});
  }finally{
    await browser?.close();
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    for(const key of Object.keys(process.env))if(!(key in prior))delete process.env[key];
    Object.assign(process.env,prior);
  }
}

async function assertLayout(page,label){
  for(const viewport of [{width:360,height:740},{width:1365,height:760}]){
    await page.setViewportSize(viewport);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    assert.equal(overflow,false,label+': horizontal overflow at '+viewport.width+'px');
    const tiny=await page.locator('main button:visible,main a.ui-btn:visible').evaluateAll(nodes=>
      nodes.filter(n=>n.getBoundingClientRect().height<44).map(n=>({text:n.textContent?.trim(),h:Math.round(n.getBoundingClientRect().height)}))
    );
    assert.deepEqual(tiny,[],label+': touch target <44px at '+viewport.width+'px');
  }
  await page.setViewportSize({width:360,height:740});
}

test('5B-2 browser: Preview Access as User tab and what-if simulation stay read-only without overflow',async()=>{
  await withBrowser(async({browser,origin})=>{
    const page=await browser.newPage({viewport:{width:360,height:740}});
    page.setDefaultTimeout(8000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const org={id:'org-abc',name:'ABC Fiktif',status:'active',modules:[{href:'/msa-access.html',label:'Akses efektif'}]};
    await page.route('**/api/portal/session',r=>r.fulfill({json:{username:'boss',role:'superadmin',modules:[{href:'/msa-access.html',label:'Akses efektif'}],organizations:[org]}}));
    await page.route('**/api/portal/appearance/published',r=>r.fulfill({status:503,json:{error:'off'}}));
    await page.route('**/api/portal/access/accounts?*',r=>r.fulfill({json:{accounts:[{uid:'u-staf',username:'staf-uji',displayName:'Staf Fiktif',category:'staff'}]}}));
    await page.route('**/api/portal/access/accounts/u-staf/organizations/org-abc',r=>r.fulfill({json:{
      account:{uid:'u-staf',username:'staf-uji',displayName:'Staf Fiktif',category:'staff'},
      organization:{id:'org-abc',name:'ABC Fiktif',status:'active'},
      superadmin:false,
      permissions:[
        {code:'events:read',name:'Lihat pelayanan',category:'Pelayanan',decision:'allowed',reasons:[{kind:'grant',text:'Pemberian: Staf · organisasi ABC Fiktif'}]},
        {code:'organization:read',name:'Lihat organisasi',category:'Organisasi',decision:'allowed',reasons:[{kind:'grant',text:'Pemberian: Staf · organisasi ABC Fiktif'}]},
        {code:'finance:receipts:read',name:'Lihat nota',category:'Keuangan',decision:'denied',reasons:[{kind:'none',text:'Tidak ada peran yang memberi izin ini.'}]}
      ],
      preview:{
        simulation:true,accessible:true,
        modules:[{href:'/msa-events.html',label:'Beranda pelayanan & kalender'},{href:'/msa-inventory.html',label:'Inventaris'}],
        bottomNav:[{id:'home',label:'Beranda',available:true},{id:'events',label:'Pelayanan',available:true},{id:'center',label:'Tombol cepat (+)',available:false},{id:'manage',label:'Kelola (1 modul)',available:true},{id:'account',label:'Akun',available:true}],
        centerActions:[],
        dashboardSections:[
          {id:'today-office',label:'Kartu Hari ini (Absensi kantor)',available:false,missing:['office:attendance:record']},
          {id:'services-schedule',label:'Jadwal & kartu Pelayanan Anda',available:true,missing:[]}
        ],
        assignments:[{label:'Tim Pelayanan Uji',until:'2027-01-15T00:00:00.000Z'}]
      }
    }}));
    let simBody=null;
    await page.route('**/api/portal/access/accounts/u-staf/organizations/org-abc/simulate',r=>{
      simBody=r.request().postDataJSON();
      return r.fulfill({json:{
        simulation:true,
        before:{allowedCount:2},after:{allowedCount:3},
        diff:{
          gainedPermissions:[{code:'finance:receipts:read',name:'Lihat nota'}],
          lostPermissions:[],
          gainedModules:[{href:'/msa-finance.html',label:'Keuangan'}],
          lostModules:[]
        }
      }});
    });

    await page.goto(origin+'/msa-access.html');
    await page.locator('#acc-q').fill('staf');
    await page.locator('#acc-search [type=submit]').click();
    await page.locator('[data-account="u-staf"]').click();
    await page.waitForSelector('[data-view="preview"]');
    await page.locator('[data-view="preview"]').click();
    await page.waitForSelector('.acc-sim-banner');
    assert.match(await page.locator('.acc-sim-banner').innerText(),/Mode simulasi baca-saja/);
    assert.match(await page.locator('.acc-sim').innerText(),/office:attendance:record/);
    assert.equal(await page.locator('#acc-result button:visible').evaluateAll(bs=>bs.some(b=>/^(Ubah|Simpan|Edit)/.test(b.textContent.trim()))),false);

    await page.locator('.acc-whatif summary').click();
    await page.selectOption('#acc-sim-add','finance:receipts:read');
    assert.match(await page.innerText('#acc-sim-output'),/Lihat nota \(Keuangan\)/);
    await page.locator('[data-act="run-sim"]').click();
    await page.waitForSelector('.acc-sim-diff');
    assert.deepEqual(simBody,{addPermissions:['finance:receipts:read'],removePermissions:[]});
    assert.match(await page.locator('.acc-sim-diff').innerText(),/2 → 3[^]*Lihat nota[^]*Keuangan/);
    assert.equal(await page.inputValue('#acc-sim-add'),'finance:receipts:read');
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    assert.ok(await page.locator('.acc-sim-tile').evaluateAll(tiles=>tiles.every(t=>t.scrollWidth<=t.clientWidth)));
    await page.evaluate(()=>{document.documentElement.style.fontSize='';});
    await page.selectOption('#acc-sim-rem','events:read');
    assert.equal(await page.locator('.acc-sim-diff').count(),0);
    assert.match(await page.innerText('#acc-sim-output'),/Lihat nota[^]*Lihat pelayanan/);
    await page.route('**/simulate',route=>route.abort(),{times:1});
    await page.locator('[data-act="run-sim"]').click();
    await page.locator('.acc-whatif [role="alert"]').waitFor();
    assert.equal(await page.inputValue('#acc-sim-rem'),'events:read');
    assert.ok(await page.locator('[data-act="run-sim"]').isEnabled());
    await assertLayout(page,'5B-2 msa-access preview');
    await page.route('**/simulate',route=>route.fulfill({status:403,json:{error:'Ditolak.'}}),{times:1});
    await page.locator('[data-act="run-sim"]').click();
    await page.locator('.acc-denied').waitFor();
    assert.equal(await page.locator('#acc-result').count(),0);
    assert.deepEqual(errors,[]);
  });
});

test('5C browser: Appearance Editor previews contrast, saves draft, publishes, and refuses non-Superadmin',async()=>{
  await withBrowser(async({browser,origin})=>{
    const page=await browser.newPage({viewport:{width:360,height:740}});
    page.setDefaultTimeout(8000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const defaults={
      theme:'pil-abc',primaryColor:'#da2032',accentTextColor:'#0074a6',font:'baloo-nunito',logoMode:'abc-default',
      brandTitle:'ABC Ministry Service App',brandSubtitle:'Pelayanan Anak',welcomeKicker:'Selamat datang',
      welcomeHeadline:'Ruang pelayanan ABC',welcomeLead:'Kelola jadwal dan pelayanan bersama.',
      organizations:{},widgets:{today:true,tasks:true,leader:true,services:true,organization:true}
    };
    const presets=[
      {id:'pil-abc',label:'Pil ABC',primaryColor:'#da2032',accentTextColor:'#0074a6'},
      {id:'hangat',label:'Hangat',primaryColor:'#b45309',accentTextColor:'#1d4ed8'},
      {id:'tenang',label:'Tenang',primaryColor:'#0f766e',accentTextColor:'#1e40af'}
    ];
    const fonts=[
      {id:'baloo-nunito',label:'Baloo 2 + Nunito Sans'},
      {id:'nunito-clean',label:'Nunito Sans'},
      {id:'system-sans',label:'Font bawaan sistem'}
    ];
    let state={
      revision:1,defaults,presets,fonts,
      organizations:[{id:'org-abc',name:'ABC Fiktif'}],
      published:{revision:1,config:structuredClone(defaults)},
      draft:null,
      history:[{revision:1,actorName:'Superadmin Uji',at:Date.UTC(2026,11,29,3,0),theme:'pil-abc',reason:'Publikasi awal',defaulted:false}]
    };
    const calls=[];
    await page.route('**/api/portal/session',r=>r.fulfill({json:{username:'boss',role:'superadmin',modules:[{href:'/msa-appearance.html',label:'Tampilan & merek'}],organizations:[{id:'org-abc',name:'ABC Fiktif',status:'active',modules:[]}]}}));
    await page.route('**/api/portal/appearance/published',r=>r.fulfill({status:503,json:{error:'off'}}));
    await page.route('**/api/portal/appearance',r=>r.fulfill({json:state}));
    await page.route('**/api/portal/appearance/*',r=>{
      const url=r.request().url(),body=r.request().postDataJSON();
      calls.push({url,body});
      if(url.endsWith('/draft')){
        state={...state,revision:state.revision+1,draft:body.config};
        return r.fulfill({json:{saved:true,revision:state.revision}});
      }
      if(url.endsWith('/publish')){
        const pubRev=(state.published?.revision??0)+1;
        state={...state,revision:state.revision+1,published:{revision:pubRev,config:state.draft},draft:null,
          history:[{revision:pubRev,actorName:'Superadmin Uji',at:Date.UTC(2026,11,29,4,0),theme:state.draft.theme,reason:body.reason,defaulted:false},...state.history]};
        return r.fulfill({json:{published:true,revision:state.revision,publishedRevision:pubRev}});
      }
      return r.fulfill({json:{ok:true}});
    });

    await page.goto(origin+'/msa-appearance.html');
    await page.waitForSelector('#apr-form');
    assert.match(await page.locator('#apr-pc-ratio').innerText(),/AA ✓/);
    assert.equal(await page.locator('[data-act="publish"]').isDisabled(),true);
    for(const size of ['200%','100%']){
      await page.evaluate(size=>{document.documentElement.style.fontSize=size;},size);
      await page.evaluate(()=>document.fonts.ready);
      for(const id of ['apr-primary-hex','apr-accent-hex']){
        assert.ok(await page.locator('#'+id).evaluate(n=>n.scrollWidth<=n.clientWidth),id+' clipped at '+size);
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }

    // An incomplete hex must not leave a passing badge or save the previous color.
    await page.fill('#apr-accent-hex','#12');
    await page.fill('#apr-primary-hex','#da2032');
    await page.locator('[data-act="save-draft"]').click();
    assert.equal(await page.locator('dialog[open]').count(),0);
    assert.equal(await page.locator('#apr-accent-hex').getAttribute('aria-invalid'),'true');
    assert.doesNotMatch(await page.innerText('#apr-ac-ratio'),/AA ✓/);
    assert.equal(calls.length,0);
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.evaluate(()=>{document.documentElement.style.fontSize='';});
    await page.fill('#apr-accent','#0074a5');
    assert.equal(await page.inputValue('#apr-accent-hex'),'#0074a5');
    assert.match(await page.innerText('#apr-ac-ratio'),/AA ✓/);

    // Low-contrast hex immediately warns in badge; preset restores AA.
    await page.locator('#apr-primary-hex').fill('#dddddd');
    assert.match(await page.locator('#apr-pc-ratio').innerText(),/Kontras rendah/);
    await page.locator('[data-preset="hangat"]').click();
    assert.match(await page.locator('#apr-pc-ratio').innerText(),/AA ✓/);
    await page.locator('[data-pv="desktop"]').click();
    assert.equal(await page.locator('#apr-preview').getAttribute('data-mode'),'desktop');

    // Save draft via native dialog with short-reason validation first.
    await page.locator('[data-act="save-draft"]').click();
    await page.waitForSelector('dialog.apr-dialog[open]');
    await page.locator('#apr-reason').fill('abc');
    await page.locator('dialog.apr-dialog [type=submit]').click();
    await page.locator('.apr-err').waitFor();
    await page.locator('#apr-reason').fill('Uji tema hangat untuk acara Natal');
    await page.locator('dialog.apr-dialog [type=submit]').click();
    await page.locator('.apr-toast',{hasText:'Draf tampilan disimpan.'}).waitFor();
    await page.waitForFunction(()=>!document.querySelector('#appearance-root').hasAttribute('aria-busy'));
    assert.equal(calls.length,1);
    assert.equal(calls[0].body.config.theme,'hangat');
    assert.equal(await page.locator('[data-act="publish"]').isDisabled(),false);

    // Publish draft and verify rollback button for revision 1 appears.
    await page.locator('[data-act="publish"]').click();
    await page.waitForSelector('dialog.apr-dialog[open]');
    await page.locator('#apr-reason').fill('Terbitkan tampilan baru uji');
    await page.locator('dialog.apr-dialog [type=submit]').click();
    await page.waitForSelector('[data-revert="1"]');
    await assertLayout(page,'5C msa-appearance');

    // Non-Superadmin 403 renders refusal state cleanly without leaking editor form.
    await page.unroute('**/api/portal/appearance');
    await page.route('**/api/portal/appearance',r=>r.fulfill({status:403,json:{error:'Ditolak.'}}));
    await page.goto(origin+'/msa-appearance.html');
    await page.waitForSelector('.apr-denied');
    assert.equal(await page.locator('#apr-form').count(),0);
    assert.deepEqual(errors,[]);
  });
});

test('5D browser: Configurable Templates supports 4 tabs, create/edit/archive dialogs, and read-only copy mode',async()=>{
  await withBrowser(async({browser,origin})=>{
    const page=await browser.newPage({viewport:{width:360,height:740}});
    page.setDefaultTimeout(8000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const kinds=[
      {id:'inventory-category',label:'Kategori & atribut barang',hint:'Kategori barang inventaris.'},
      {id:'receipt-category',label:'Kategori nota pembelian',hint:'Kategori nota keuangan.'},
      {id:'communication-template',label:'Templat pesan komunikasi',hint:'Teks awal undangan atau pengingat.'},
      {id:'operational-checklist',label:'Checklist operasional',hint:'Daftar periksa pelayanan.'}
    ];
    let canWrite=true;
    let templates=[
      {id:'undangan-natal',organizationId:'org-abc',kind:'communication-template',label:'Undangan Natal',description:'Ajakan pelayanan fiktif',order:1,status:'active',revision:1,config:{channel:'whatsapp',subject:'',body:'Halo {nama}, mari melayani di {pelayanan}.'}}
    ];
    const posts=[];
    await page.route('**/api/portal/session',r=>r.fulfill({json:{username:'mgr',role:'admin',modules:[],organizations:[{id:'org-abc',name:'ABC Fiktif',status:'active',modules:canWrite?[{href:'/msa-templates.html',label:'Templat & katalog'}]:[]}]}}));
    await page.route('**/api/portal/appearance/published',r=>r.fulfill({status:503,json:{error:'off'}}));
    await page.route('**/api/stage9a/organizations/org-abc/templates',r=>r.fulfill({json:{organizationId:'org-abc',canWrite,kinds,templates}}));
    await page.route('**/api/stage9a/organizations/org-abc/templates/*',r=>{
      const tplId=decodeURIComponent(r.request().url().split('/').pop());
      const body=r.request().postDataJSON();
      posts.push({tplId,body});
      const existing=templates.find(t=>t.id===tplId);
      const next={id:tplId,organizationId:'org-abc',kind:body.kind,label:body.label,description:body.description,order:body.order,status:body.status,config:body.config,revision:(existing?.revision??0)+1};
      templates=existing?templates.map(t=>t.id===tplId?next:t):[...templates,next];
      return r.fulfill({json:{saved:true,id:tplId,kind:next.kind,revision:next.revision,status:next.status}});
    });

    await page.goto(origin+'/msa-templates.html');
    await page.waitForSelector('[role="tablist"]');
    assert.equal(await page.locator('[role="tab"]').count(),4);

    // Create a new inventory-category template; verify slug auto-fill and immutable ID rendering.
    await page.locator('[data-act="add"]').click();
    await page.waitForSelector('dialog.tpl-dialog[open]');
    await page.locator('#tpl-label').fill('Alat Musik Uji');
    assert.equal(await page.locator('#tpl-id').inputValue(),'alat-musik-uji');
    await page.locator('#tpl-attrs').fill('Daya\nKabel');
    await page.locator('#tpl-reason').fill('Tambah kategori alat musik uji');
    await page.locator('dialog.tpl-dialog [type=submit]').click();
    await page.locator('.tpl-toast',{hasText:'Templat baru disimpan.'}).waitFor();
    await page.waitForFunction(()=>!document.querySelector('#templates-root').hasAttribute('aria-busy'));
    assert.equal(posts[0].tplId,'alat-musik-uji');
    assert.deepEqual(posts[0].body.config,{attributes:['Daya','Kabel']});
    assert.match(await page.locator('.tpl-card').innerText(),/ID: alat-musik-uji/);

    // Edit dialog keeps ID immutable (no #tpl-id input).
    await page.locator('[data-act="edit"][data-id="alat-musik-uji"]').click();
    await page.waitForSelector('dialog.tpl-dialog[open]');
    assert.equal(await page.locator('#tpl-id').count(),0);
    await page.locator('dialog.tpl-dialog [data-close]').click();

    // Archive and verify archived filter shows Diarsipkan badge.
    await page.locator('[data-act="archive"][data-id="alat-musik-uji"]').click();
    await page.waitForSelector('dialog.tpl-dialog[open]');
    await page.locator('#tpl-s-reason').fill('Arsip sementara untuk uji');
    await page.locator('dialog.tpl-dialog [type=submit]').click();
    await page.locator('.tpl-toast',{hasText:'Templat diarsipkan.'}).waitFor();
    await page.waitForFunction(()=>!document.querySelector('#templates-root').hasAttribute('aria-busy'));
    assert.equal(await page.locator('.tpl-card').count(),0);
    await page.locator('[data-filter="all"]').click();
    assert.match(await page.locator('.tpl-card').innerText(),/Diarsipkan/);
    await assertLayout(page,'5D msa-templates manager');

    // Read-only staff sees communication template + Salin teks, with zero write buttons.
    canWrite=false;
    await page.goto(origin+'/msa-templates.html');
    await page.waitForSelector('[role="tablist"]');
    await page.locator('[data-kind="communication-template"]').click();
    assert.equal(await page.locator('[data-act="copy"]').count(),1);
    assert.equal(await page.locator('[data-act="add"],[data-act="edit"],[data-act="archive"]').count(),0);
    await assertLayout(page,'5D msa-templates reader');
    assert.deepEqual(errors,[]);
  });
});

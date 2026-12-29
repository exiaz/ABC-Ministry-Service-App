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
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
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

const base='/api/stage9a/organizations/test-org/events/test-ev/invitations';
const common={channel:'whatsapp',reminderCount:0,invitationStatus:'pending',assignment:null};
const invitations=[
  {...common,volunteerUid:'test-draft',displayName:'Budi Santoso',messageStatus:'draft',revision:3},
  {...common,volunteerUid:'test-opened',displayName:'Siti Aminah',messageStatus:'opened-by-staff',revision:7},
  {...common,volunteerUid:'test-sent',displayName:'Tia Uji',messageStatus:'marked-sent',revision:2,updatedAt:20},
  {...common,volunteerUid:'test-maybe',displayName:'Umi Uji',messageStatus:'marked-sent',invitationStatus:'tentative',revision:3,updatedAt:10,rsvp:{recordedAt:10}},
  {...common,volunteerUid:'test-yes',displayName:'Vina Uji',messageKind:'reminder',reminderCount:1,messageStatus:'failed',invitationStatus:'accepted',revision:4,rsvp:{answer:'accepted',note:'Hadir tepat waktu',recordedAt:Date.UTC(2026,11,28,19,0)},history:[
    {action:'create',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,10,0)},
    {action:'open',messageStatus:'opened-by-staff',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,10,5)},
    {action:'mark-sent',messageStatus:'marked-sent',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,10,10)},
    {action:'remind',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'reminder',reminderCount:1,at:Date.UTC(2026,11,28,15,0)},
    {action:'rsvp',messageStatus:'failed',invitationStatus:'accepted',channel:'whatsapp',messageKind:'reminder',reminderCount:1,at:Date.UTC(2026,11,28,19,0)}
  ]},
  {...common,volunteerUid:'test-no',displayName:'Wati Uji',messageKind:'reminder',messageStatus:'draft',channel:'email',invitationStatus:'declined',revision:5},
  {...common,volunteerUid:'test-failed',displayName:'Yani Uji',messageStatus:'failed',revision:9,updatedAt:Date.UTC(2026,11,28,18,15),history:[
    {action:'create',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,12,0)},
    {action:'open',messageStatus:'opened-by-staff',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,12,10)},
    {action:'mark-failed',messageStatus:'failed',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,18,15)}
  ]}
];
const candidates=[
  {uid:'test-andi',displayName:'Andi Uji',eligible:true},
  {uid:'test-ani',displayName:'Ani Uji',eligible:true},
  {uid:'test-rina',displayName:'Rina Uji',eligible:false,reason:'consent'}
];
const target='https://wa.me/?text=pesan-uji';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reason='Konfirmasi untuk pengujian';
const previews=[],posts=[],errors=[];
// A service that is still to come, whatever the day of the test (old: 20 December 2026).
let closed=null,startDate=new Date(Date.now()+20*86400000).toISOString().slice(0,10);
const dateText=new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'UTC'}).format(Date.parse(startDate));
let denied=false,queueEvents=null,queueMore=false,withEventsModule=true,mockTemplates=[],failPreviewTpl='',browser;
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const pageUrl='http://127.0.0.1:'+server.address().port+'/msa-invitations.html?org=test-org';
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await browser.newPage({locale:'id-ID',viewport:{width:360,height:800}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.openCalls=[];
    window.open=(...args)=>{window.openCalls.push(args);return null;};
  });
  await page.route('**/api/**',route=>{
    const req=route.request(),url=new URL(req.url());
    const pathname=url.pathname.replace('/api/portal/dispatch','');
    const reply=(status,json)=>route.fulfill({status,json});
    const org={id:'test-org',name:'Organisasi Uji',status:'active'};
    if(pathname==='/api/portal/session')return reply(200,{
      uid:'test-admin',role:'admin',expiresAt:Date.now()+3.6e6,modules:[],
      organizations:[
        {...org,invitations:true,modules:withEventsModule?[{href:'/msa-events.html',label:'Pelayanan'},{href:'/msa-invitations.html',label:'Undangan'}]:[]},
        {id:'other-org',name:'Organisasi Lain',status:'active',invitations:true,modules:[{href:'/msa-events.html',label:'Pelayanan'}]}
      ]
    });
    if(pathname==='/api/stage9a/organizations')return reply(200,{organizations:[org]});
    if(req.method()==='GET'&&pathname==='/api/stage9a/organizations/test-org/invitations/follow-ups'){
      if(denied)return reply(403,{});
      const events=queueEvents??[];
      return reply(200,{organizationId:'test-org',total:events.reduce((s,e)=>s+e.total,0),eventCount:events.length,more:queueMore,events});
    }
    if(req.method()==='GET'&&pathname==='/api/stage9a/organizations/test-org/invitations/templates'){
      return reply(200,{enabled:mockTemplates.length>0,templates:mockTemplates});
    }
    if(req.method()==='GET'&&pathname===base)return denied?reply(403,{}):reply(200,{event:{id:'test-ev',name:'Pelayanan Uji Natal',startDate,closed},invitations,counts:{pending:4,tentative:1,accepted:1,declined:1}});
    if(req.method()==='GET'&&pathname===base+'/candidates')return reply(200,{candidates});
    if(pathname.startsWith(base+'/')){
      const suffix=pathname.slice(base.length+1);
      if(req.method()==='GET'&&suffix.endsWith('/preview')){
        previews.push(suffix+url.search);
        const tplId=url.searchParams.get('templateId')||'';
        if(tplId&&tplId===failPreviewTpl)return reply(409,{error:'Templat pesan tidak tersedia atau tidak sesuai kanal undangan.'});
        if(tplId){
          const found=mockTemplates.find(t=>t.id===tplId);
          return reply(200,{templateVersion:'org-template-v'+(found?.revision??1),templateId:tplId,templateLabel:found?.label??tplId,templateRevision:found?.revision??1,text:'Teks templat '+tplId+' untuk '+suffix.split('/')[0],...(url.searchParams.get('channel')==='email'?{subject:'Subjek '+tplId}:{})});
        }
        return reply(200,{text:'Pesan uji '+suffix.split('/')[0]+(url.searchParams.get('kind')==='reminder'?' (pengingat)':'')});
      }
      if(req.method()==='POST'){
        posts.push({suffix,body:req.postDataJSON()});
        return reply(200,suffix.endsWith('/open')?{url:target}:{updated:true});
      }
    }
    return reply(404,{});
  });

  const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
  const dialog=page.getByRole('dialog');
  const confirm=async label=>{
    assert.equal(await dialog.locator('[name="reason"]').inputValue()!=='',!/gagal/i.test(label),'ready reason for '+label);
    await dialog.locator('[name="reason"]').fill(reason);
    await dialog.locator('[name="confirm"]').check();
    await button(dialog,label).click();
    await dialog.waitFor({state:'hidden'});
  };
  const layout=async()=>{
    for(const [width,height] of [[360,800],[768,900],[1365,900]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,'Overflow at '+width);
      const small=await page.locator('#partners-root :is(a[href],button,summary,input,select,textarea):visible').evaluateAll(controls=>
        controls.map(el=>el.matches('[type=checkbox],[type=radio]')?el.closest('label')||el:el)
          .filter(el=>el.offsetWidth<48||el.offsetHeight<48).map(el=>el.textContent.trim()||el.name));
      assert.deepEqual(small,[],'Targets under 48px at '+width);
    }
    await page.setViewportSize({width:360,height:800});
  };

  await page.goto(pageUrl+'&event=test-ev');
  await page.locator('.ptn-title p',{hasText:'Pelayanan Uji Natal · '+dateText}).waitFor();
  const draft=page.locator('.inv-list li').filter({hasText:'Budi Santoso'});
  for(const value of ['Pesan','Undangan','Penugasan','Kehadiran','Draf','Menunggu','Belum dicatat']){
    await draft.getByText(value,{exact:true}).waitFor();
  }
  assert.equal(await button(draft,'Tandai sudah dikirim untuk Budi Santoso').count(),0);
  const open=button(draft,'Buka WhatsApp untuk Budi Santoso');
  await open.waitFor();
  for(const name of ['Vina Uji','Wati Uji']){
    const answered=page.locator('.inv-card').filter({hasText:name});
    assert.equal(await answered.locator('[data-action=open],[data-action=remind]').count(),0);
    assert.equal(await answered.locator('[data-action=rsvp]').count(),1);
  }
  await layout();

  const follow=button(page,'Tindak lanjut (3)');
  await follow.press('Enter');
  assert.equal(await follow.evaluate(el=>el===document.activeElement),true);
  assert.equal(await follow.getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.locator('.inv-card h2').allTextContents(),['Yani Uji','Umi Uji','Tia Uji']);
  assert.equal(new URL(page.url()).searchParams.get('filter'),'follow');
  assert.match(await page.locator('.inv-card time').first().innerText(),/29 Des 2026.*01[.:]15 WIB/);
  const yaniHistory=page.locator('.inv-card').filter({hasText:'Yani Uji'}).locator('details.inv-history');
  await yaniHistory.locator('summary').click();
  assert.deepEqual(await yaniHistory.locator('.inv-history__action').allTextContents(),[
    'Pesan ditandai gagal',
    'Pesan dibuka staf (WhatsApp)',
    'Undangan dibuat (WhatsApp)'
  ]);
  assert.match(await yaniHistory.locator('.inv-history__time').first().innerText(),/29 Des 2026.*01[.:]15 WIB/);
  await layout();
  await yaniHistory.locator('summary').click();
  await page.reload();
  await page.locator('[data-inv-filter="follow"][aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('.inv-card').count(),3);
  await layout();
  await page.setViewportSize({width:1365,height:900});
  assert.deepEqual(await page.locator('.inv-table tbody th').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent)),['Yani Uji','Umi Uji','Tia Uji']);
  await button(page,'Siapkan pengingat untuk Yani Uji').click();
  await button(dialog,'Batal').click();
  await button(page,'Bersedia (1)').click();
  const vinaCard=page.locator('.inv-table tbody tr').filter({hasText:'Vina Uji'});
  await vinaCard.getByText('Catatan jawaban: Hadir tepat waktu',{exact:true}).waitFor();
  const vinaHistory=vinaCard.locator('details.inv-history');
  await vinaHistory.locator('summary').click();
  assert.deepEqual(await vinaHistory.locator('.inv-history__action').allTextContents(),[
    'Jawaban dicatat: Bersedia',
    'Pengingat ke-1 disiapkan (WhatsApp)',
    'Pesan ditandai terkirim',
    'Pesan dibuka staf (WhatsApp)',
    'Undangan dibuat (WhatsApp)'
  ]);
  await button(page,'Mungkin (1)').click();
  assert.deepEqual(await page.locator('.inv-card h2').allTextContents(),['Umi Uji']);
  assert.equal(await page.locator('.inv-card details.inv-history').count(),0);
  assert.equal(await page.locator('.inv-card time').count(),1);
  assert.match(await page.locator('.inv-card').innerText(),/Jawaban dicatat/);
  assert.equal(posts.length,0);
  assert.deepEqual(await page.evaluate(()=>window.openCalls),[]);
  await button(page,'Semua (7)').click();
  assert.equal(new URL(page.url()).searchParams.has('filter'),false);
  await page.setViewportSize({width:360,height:800});

  await button(page,'Tandai sudah dikirim untuk Siti Aminah').click();
  await confirm('Tandai sudah dikirim');
  assert.equal(posts.length,1);
  const sent=posts[0];
  assert.equal(sent.suffix,'test-opened');
  const {requestId,...sentFields}=sent.body;
  assert.match(requestId,uuid);
  assert.deepEqual(sentFields,{action:'mark-sent',expectedRevision:7,reason,confirmed:true});

  await button(page,'Undang Volunteer').click();
  const blocked=dialog.getByRole('checkbox',{name:/Rina Uji/});
  await blocked.waitFor();
  assert.ok(await blocked.isDisabled());
  await dialog.getByText('Belum setuju dihubungi',{exact:true}).waitFor();
  await layout();
  await dialog.getByRole('checkbox',{name:'Andi Uji'}).check();
  await dialog.getByRole('checkbox',{name:'Ani Uji'}).check();
  await dialog.getByLabel('Kanal untuk Ani Uji').selectOption('email');
  await button(dialog,'Pratinjau pesan').click();
  for(const uid of ['test-andi','test-ani'])await dialog.getByText('Pesan uji '+uid,{exact:true}).waitFor();
  assert.deepEqual(previews,['test-andi/preview?channel=whatsapp','test-ani/preview?channel=email']);
  assert.equal(posts.length,1);
  await confirm('Buat undangan');
  assert.deepEqual(posts.slice(1).map(post=>post.suffix),['test-andi','test-ani']);
  for(const {suffix,body} of posts.slice(1)){
    const {requestId,...fields}=body;
    assert.match(requestId,uuid);
    assert.deepEqual(fields,{action:'create',channel:suffix==='test-andi'?'whatsapp':'email',expectedRevision:0,confirmed:true,reason});
  }

  await open.click();
  await confirm('Buka WhatsApp');
  assert.equal(posts[3]?.suffix,'test-draft/open');
  assert.deepEqual(await page.evaluate(()=>window.openCalls),[[target,'_blank','noopener']]);
  assert.equal(await page.evaluate(url=>document.body.innerHTML.includes(url),target),false);

  await button(draft,'Catat jawaban untuk Budi Santoso').click();
  await dialog.getByRole('radio',{name:'Tidak bisa'}).check();
  await confirm('Catat jawaban');
  assert.equal(posts.length,5);
  assert.equal(posts[4].suffix,'test-draft');
  assert.equal(posts[4].body.action,'rsvp');
  assert.equal(posts[4].body.answer,'declined');

  const staleReason='Alasan sebelum bentrok';
  await button(page,'Tandai sudah dikirim untuk Siti Aminah').click();
  await dialog.locator('[name="reason"]').fill(staleReason);
  await dialog.locator('[name="confirm"]').check();
  await page.route('**'+base+'/test-opened',route=>route.fulfill({status:409,json:{error:'Undangan sudah berubah. Muat ulang sebelum mencoba lagi.'}}),{times:1});
  await button(dialog,'Tandai sudah dikirim').click();
  await dialog.getByText(/sudah berubah sejak lembar dibuka/).waitFor();
  assert.equal(await dialog.isVisible(),true);
  assert.equal(await dialog.locator('[name="reason"]').inputValue(),staleReason);
  assert.equal(await button(dialog,'Tandai sudah dikirim').isDisabled(),true,'stale revision disables submit after 409');
  await button(dialog,'Batal').click();
  const discard=page.getByRole('dialog',{name:'Buang isian?'});
  await discard.waitFor();
  await button(discard,'Buang isian').click();
  await page.getByRole('dialog').waitFor({state:'hidden'});

  // The first row in the sorted queue is the last item in the API response.
  await follow.click();
  await button(page,'Siapkan pengingat untuk Yani Uji').click();
  await confirm('Siapkan pengingat');
  assert.equal(posts.at(-1).suffix,'test-failed');
  assert.equal(posts.at(-1).body.expectedRevision,9);
  assert.equal(posts.at(-1).body.action,'remind');
  assert.equal(await follow.getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>window.openCalls.length),1);

  for(const [error,inactive] of [['Undangan uji tidak aktif.',true],['Server sibuk.',false]]){
    await page.route('**/events/test-ev/invitations',route=>route.fulfill({status:503,json:{error}}),{times:1});
    await page.goto(pageUrl+'&event=test-ev');
    await page.getByText(inactive?'Undangan Volunteer belum aktif di pilot lokal.':error,{exact:true}).waitFor();
    assert.equal(await page.locator('[data-reload]').count(),inactive?0:1);
    // The header arrow leads to the service as well (26 Dec 2026; old: one link, the arrow went to the overview).
    if(inactive)assert.equal(await page.locator('a[href="/msa-events.html#organization=test-org&event=test-ev"]').count(),2);
    else{
      // The retry replaces its button: focus goes to the new one, or to the heading once the list is there.
      const retry=page.locator('[data-reload]');
      await page.route('**/events/test-ev/invitations',route=>route.fulfill({status:503,json:{error}}),{times:1});
      await retry.evaluate(n=>{n.dataset.old='1';});await retry.press('Enter');await page.waitForFunction(()=>document.activeElement.matches('[data-reload]:not([data-old])'));
      await retry.press('Enter');await page.waitForFunction(()=>document.activeElement.localName==='h1');
    }
  }
  // A service that is over: the invitations can only be read.
  // Old: only a date in the past. New: also cancelled, or started earlier today; the server says which.
  for(const [why,date,text] of [['cancelled',startDate,'dibatalkan'],['started',new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}),'sudah dimulai'],['started','2026-11-20','sudah lewat']]){
    closed=why;startDate=date;await page.goto(pageUrl+'&event=test-ev&filter=follow');await page.getByText('Pelayanan ini '+text+'. Undangan hanya dapat dibaca.',{exact:true}).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('filter'),false);
    assert.equal(await page.locator('.inv-card').count(),invitations.length);
    assert.equal(await page.locator('[data-inv-filter="follow"]').count(),0);
    assert.equal(await page.getByRole('button',{name:'Undang Volunteer',exact:true}).count(),0);assert.ok(invitations.length>0);assert.equal(await page.locator('tbody button').count(),0);assert.equal(await page.getByRole('columnheader',{name:'Tindakan'}).count(),0);
  }
  denied=true;
  await page.goto(pageUrl+'&event=test-ev');
  await page.getByText('Akun Anda tidak punya izin mengelola undangan pelayanan ini.',{exact:true}).waitFor();
  await page.goto(pageUrl);
  await page.getByText('Buka halaman ini dari detail pelayanan.',{exact:true}).waitFor();

  // 6B: cross-event follow-up queue view (?org=test-org&view=queue)
  denied=false;
  queueMore=true;
  queueEvents=[
    {eventId:'ev-1',name:'Pelayanan Natal Uji',startDate,startTime:'09:00',timezone:'Asia/Jakarta',total:2,failed:1,awaitingReply:0,reminderDraft:1,reminderOpened:0,oldestUpdatedAt:Date.UTC(2026,11,28,18,15),href:'/msa-invitations.html?org=test-org&event=ev-1&filter=follow'},
    {eventId:'ev-2',name:'Pelayanan Paskah Uji',startDate,startTime:'14:00',timezone:'Asia/Makassar',total:2,failed:0,awaitingReply:2,reminderDraft:0,reminderOpened:0,oldestUpdatedAt:Date.UTC(2026,11,28,19,0),href:'/msa-invitations.html?org=test-org&event=ev-2&filter=follow'}
  ];
  await page.goto(pageUrl+'&view=queue');
  await page.getByRole('heading',{name:'Tindak lanjut undangan',exact:true}).waitFor();
  await page.locator('.ptn-title p',{hasText:'4+ undangan di 2 pelayanan mendatang'}).waitFor();
  await page.getByText('1 pesan gagal',{exact:true}).waitFor();
  await page.getByText('1 draf pengingat',{exact:true}).waitFor();
  await page.getByText('2 menunggu jawaban',{exact:true}).waitFor();
  await page.getByText(/Menampilkan 25 pelayanan mendatang pertama/).waitFor();
  assert.equal(await page.locator('.inv-queue a[href="/msa-invitations.html?org=test-org&event=ev-1&filter=follow"]').count(),1);
  assert.equal(await page.locator('.inv-queue a',{hasText:'Detail pelayanan'}).count(),2);
  await layout();
  // Invitations-only capability on test-org (even when other-org has /msa-events.html) hides Detail pelayanan and links back to Beranda.
  withEventsModule=false;queueMore=false;
  await page.goto(pageUrl+'&view=queue');
  await page.locator('.inv-queue li').first().waitFor();
  assert.equal(await page.locator('.inv-queue a',{hasText:'Detail pelayanan'}).count(),0);
  assert.equal(await page.locator('.ptn-head a[href="/"]').count(),1);
  // Revoking test-org while other-org remains active (even when global profile.modules lists /msa-events.html) must deny test-org.
  await page.route('**/api/portal/session',route=>route.fulfill({status:200,json:{
    uid:'test-admin',role:'admin',expiresAt:Date.now()+3.6e6,modules:[{href:'/msa-events.html',label:'Pelayanan'}],
    organizations:[{id:'other-org',name:'Organisasi Lain',status:'active',invitations:true,modules:[{href:'/msa-events.html',label:'Pelayanan'}]}]
  }}),{times:1});
  await page.goto(pageUrl+'&view=queue');
  await page.getByText('Akun Anda tidak punya izin mengelola undangan organisasi ini.',{exact:true}).waitFor();
  // Empty queue state
  queueEvents=[];
  await page.goto(pageUrl+'&view=queue');
  await page.getByText('Tidak ada undangan yang perlu ditindaklanjuti saat ini.',{exact:true}).waitFor();

  // 6C: 5D communication template selector, live preview swap, submit block on preview error, remind & set-template
  closed=null;
  mockTemplates=[
    {id:'undangan-ramah',label:'Undangan ramah',description:'Semua kanal',channel:'any',hasSubject:true,revision:2},
    {id:'pengingat-wa',label:'Pengingat WA',description:'Khusus WA',channel:'whatsapp',hasSubject:false,revision:4}
  ];
  invitations[0]={...invitations[0],templateId:'undangan-ramah',templateLabel:'Undangan ramah',history:[
    {action:'create',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',templateId:'undangan-ramah',at:Date.UTC(2026,11,28,10,0)}
  ]};
  await page.goto(pageUrl+'&event=test-ev');
  await draft.getByText('Templat: Undangan ramah').waitFor();
  await draft.locator('details.inv-history summary').click();
  await draft.getByText('Undangan dibuat (WhatsApp) · templat undangan-ramah',{exact:true}).waitFor();
  await draft.locator('details.inv-history summary').click();
  await layout();

  // Invite Step 2: switch template live, block submit when preview fails, then recover & submit pinned templateRevision.
  const postsBefore6c=posts.length;
  await button(page,'Undang Volunteer').click();
  await dialog.getByRole('checkbox',{name:'Andi Uji'}).check();
  await dialog.getByRole('checkbox',{name:'Ani Uji'}).check();
  await dialog.getByLabel('Kanal untuk Ani Uji').selectOption('email');
  await button(dialog,'Pratinjau pesan').click();
  await dialog.getByLabel('Templat pesan untuk Ani Uji').waitFor();
  // Ani uses email -> only 'any' template ('undangan-ramah') is compatible, not WA-only 'pengingat-wa'.
  assert.deepEqual(await dialog.getByLabel('Templat pesan untuk Ani Uji').locator('option').allTextContents(),['Bawaan sistem','Undangan ramah']);
  assert.deepEqual(await dialog.getByLabel('Templat pesan untuk Andi Uji').locator('option').allTextContents(),['Bawaan sistem','Undangan ramah','Pengingat WA']);
  failPreviewTpl='pengingat-wa';
  await dialog.getByLabel('Templat pesan untuk Andi Uji').selectOption('pengingat-wa');
  await dialog.getByText('Templat pesan tidak tersedia atau tidak sesuai kanal undangan.',{exact:true}).waitFor();
  assert.equal(await button(dialog,'Buat undangan').isDisabled(),true,'submit blocked while preview errored');
  failPreviewTpl='';
  await dialog.getByLabel('Templat pesan untuk Andi Uji').selectOption('undangan-ramah');
  await dialog.getByText('Teks templat undangan-ramah untuk test-andi',{exact:true}).waitFor();
  assert.equal(await button(dialog,'Buat undangan').isDisabled(),false);
  await layout();
  await confirm('Buat undangan');
  const created6c=posts.slice(postsBefore6c);
  assert.equal(created6c.length,2);
  assert.equal(created6c[0].body.templateId,'undangan-ramah');
  assert.equal(created6c[0].body.templateRevision,2);
  assert.equal(created6c[1].body.templateId,undefined,'default template omits templateId');

  // set-template on draft row: catalog failure shows retry (does NOT falsely say template archived), then succeeds and resets to default
  const beforeSetTpl=posts.length;
  await page.route('**/invitations/templates?*',route=>route.fulfill({status:503,json:{error:'Server sibuk.'}}),{times:1});
  await button(draft,'Ubah templat untuk Budi Santoso').click();
  await dialog.getByText('Server sibuk.',{exact:true}).waitFor();
  assert.equal(await button(dialog,'Ubah templat').isDisabled(),true);
  assert.equal(await dialog.getByText(/tidak lagi aktif/).count(),0);
  await button(dialog,'Coba lagi').click();
  await dialog.getByText('Teks templat undangan-ramah untuk test-draft',{exact:true}).waitFor();
  await dialog.getByLabel('Templat pesan',{exact:true}).selectOption('');
  await dialog.getByText('Pesan uji test-draft',{exact:true}).waitFor();
  await confirm('Ubah templat');
  assert.equal(posts[beforeSetTpl].body.action,'set-template');
  assert.equal(posts[beforeSetTpl].body.templateId,undefined);

  // Preview missing templateRevision blocks submit instead of silently falling back to default
  await button(page,'Siapkan pengingat untuk Yani Uji').click();
  await dialog.getByText('Pesan uji test-failed (pengingat)',{exact:true}).waitFor();
  await page.route('**/test-failed/preview?*',route=>route.fulfill({status:200,json:{text:'Teks tanpa revisi'}}),{times:1});
  await dialog.getByLabel('Templat pesan pengingat').selectOption('pengingat-wa');
  await dialog.getByText('Pratinjau templat tidak lengkap. Muat ulang pratinjau.',{exact:true}).waitFor();
  assert.equal(await button(dialog,'Siapkan pengingat').isDisabled(),true,'missing templateRevision blocks submit');
  await button(dialog,'Coba lagi').click();
  await dialog.getByText('Teks templat pengingat-wa untuk test-failed',{exact:true}).waitFor();
  assert.equal(await button(dialog,'Siapkan pengingat').isDisabled(),false);
  const beforeRemind6c=posts.length;
  await confirm('Siapkan pengingat');
  assert.equal(posts[beforeRemind6c].body.action,'remind');
  assert.equal(posts[beforeRemind6c].body.templateId,'pengingat-wa');
  assert.equal(posts[beforeRemind6c].body.templateRevision,4);

  // Redacted set-template history entry (without templateId or templateReset) displays neutral label
  invitations[0]={...invitations[0],history:[
    {action:'set-template',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',at:Date.UTC(2026,11,28,11,0)},
    {action:'set-template',messageStatus:'draft',invitationStatus:'pending',channel:'whatsapp',messageKind:'invitation',templateReset:true,at:Date.UTC(2026,11,28,12,0)}
  ]};
  await page.goto(pageUrl+'&event=test-ev');
  await draft.locator('details.inv-history summary').click();
  assert.deepEqual(await draft.locator('.inv-history__action').allTextContents(),[
    'Templat pesan dikembalikan ke bawaan',
    'Templat pesan diperbarui'
  ]);

  assert.deepEqual(errors,[]);
  console.log('UI 2E smoke: OK');
}finally{
  await browser?.close();
  server.close();
}

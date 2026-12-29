import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {PassThrough} from 'node:stream';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {runPilot,stopPilot,PILOT_USERNAME,PIC_USERNAME,PILOT_PORTS} from '../local-auth-pilot.mjs';
import {portOccupied,waitFor} from '../local-demo.mjs';
import {fixtureNativeDialog} from './fixtures/msa-native-dialog.mjs';
const require=createRequire(import.meta.url);let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

// UI 2C: halaman Penugasan. Sesi/portal nyata (pilot, flag AUTHZ + M3, namespace test-*); API penugasan ditiru lewat page.route
// dengan data fiktif agar keadaan (diizinkan/ditolak/kosong/galat, kandidat tidak memenuhi syarat) dapat diuji deterministik.
// Server integrasi (emulator) sudah dicakup tes backend 2C; tes ini memeriksa perilaku tampilan dan isi permintaan.
test('UI 2C: Penugasan, Divisi dan Tag',{timeout:900000},async()=>{
  const previous={a:process.env.ABC_MSA_AUTHZ,m:process.env.ABC_MSA_AUTHZ_M3};process.env.ABC_MSA_AUTHZ='1';process.env.ABC_MSA_AUTHZ_M3='1';
  const password=randomBytes(24).toString('base64url'),picPassword=randomBytes(24).toString('base64url'),opened=[];
  const nativeCredentials=new Map([[PILOT_USERNAME,{password}],[PIC_USERNAME,{password:picPassword}]]);
  const input=new PassThrough();let ready,reject;const prepared=new Promise((resolve,fail)=>{ready=resolve;reject=fail;});
  const running=runPilot({unified:true,input,output:new PassThrough(),setupPrompt:options=>fixtureNativeDialog({...options,...nativeCredentials.get(options.username)}),open:async options=>opened.push(options.adminOrigin+'/'),log:()=>{},onReady:ready});running.then(()=>reject(Error('MSA belum siap')),reject);
  let browser;
  try{
    const f=await prepared,origin=f.options.adminOrigin;
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const context=await browser.newContext({locale:'id-ID',viewport:{width:390,height:900}}),page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const screenshots=path.resolve('.emulator-data/msa-assignments-qa/screenshots');await mkdir(screenshots,{recursive:true});
    const capture=async name=>{
      for(const width of [360,390,768,1365]){
        await page.setViewportSize({width,height:900});await page.waitForTimeout(300);
        const hideNav=await page.addStyleTag({content:'#msa-navigation{display:none!important}'});
        await page.screenshot({path:path.join(screenshots,name+'-'+width+'.png'),fullPage:true});await hideNav.evaluate(n=>n.remove());
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' overflow horizontal pada '+width);
        assert.deepEqual(await page.locator('button:visible,a:visible,summary:visible,select:visible,input:visible,textarea:visible').evaluateAll(nodes=>nodes.filter(n=>!n.closest('#msa-navigation')&&n.getBoundingClientRect().height<47.5).map(n=>({text:n.textContent||n.id,height:n.getBoundingClientRect().height}))),[],name+' target sentuh <48 px pada '+width);
        assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(n=>n.offsetParent&&[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())&&parseFloat(getComputedStyle(n).fontSize)<12).map(n=>n.textContent.trim().slice(0,30))),[],name+' teks <12 px pada '+width);
      }
      await page.setViewportSize({width:390,height:900});
    };
    const login=async(username,value)=>{await page.goto(origin+'/#masuk');await page.locator('#portal-username').fill(username);await page.locator('#portal-password').fill(value);await page.locator('#portal-login button[type=submit]').click();await page.waitForSelector('#portal-workspace:not([hidden])');};
    await page.goto(origin+'/local-account-setup.html');await page.locator('#setup-username').selectOption(PILOT_USERNAME);await page.locator('#setup-form button').click();
    await page.waitForFunction(()=>document.querySelector('#setup-status').textContent.includes('Kata sandi tersimpan'));
    await login(PILOT_USERNAME,password);

    // Modul Penugasan disuntikkan ke profil agar halaman terbuka; keputusan izin sebenarnya tetap ada pada server (di sini ditiru).
    let meUid='';
    await page.route('**/api/portal/session',async route=>{
      const response=await route.fetch(),json=await response.json();meUid=json.uid;
      json.organizations=(json.organizations??[]).map(o=>({...o,modules:[...(o.modules??[]).filter(m=>m.href!=='/msa-assignments.html'),{href:'/msa-assignments.html',label:'Penugasan'}]}));
      await route.fulfill({response,json});
    });

    // ---- API palsu (data fiktif) ----
    const now=Date.now(),DAY=86400000;
    const S={mode:'ok',candidatesFail:false,canManageDivisions:true,posts:[],
      programs:[{id:'pg-uji',name:'Program Uji Fiktif'}],events:[{id:'ev-uji',name:'Kebaktian Anak Uji',programId:'pg-uji',startAt:now+3*DAY}],
      assignments:[],divisions:[{id:'dv-musik',programId:null,label:'Musik',order:0,status:'active',revision:1},{id:'dv-sambut',programId:null,label:'Penyambutan',order:1,status:'active',revision:1}],
      mentorCanChange:true,mentorCanLink:false,mentorMode:'ok',mentorGroup:{id:'g1',schoolId:'s1',name:'Kelompok Uji A',programId:null,programName:null,programLinks:[],programRevision:0,mentor:{mentorId:'m1',name:'Mentor Uji',effectiveFrom:'2026-08-01'},history:[{id:'h1',mentorId:'m1',effectiveFrom:'2026-08-01',disabledFrom:null,revision:0}],sessions:[{id:'ss2',date:new Date(Date.now()+7*3600000+12*86400000).toISOString().slice(0,10),override:[]},{id:'ss1',date:new Date(Date.now()+7*3600000+5*86400000).toISOString().slice(0,10),override:[]}]},
      tags:[{id:'fulltimer',label:'Fulltimer',color:'blue',description:'Staf penuh waktu',assignableBy:'supervisor',order:0,status:'active',revision:1,canAssign:true}],accountTags:[],canDefineTags:true,
      candidates:[{uid:'u-budi',displayName:'Budi Uji',username:'budi-uji',accountRevision:3},{uid:'u-tolak',displayName:'Tolak Uji',username:'tolak-uji',accountRevision:2}]};
    const seed=(id,uid,name,type,extra={})=>({id,uid,displayName:name,type,resource:{type:'event',id:'ev-uji',organizationId:'o'},validFrom:now,validUntil:now+10*DAY,status:'active',statusLabel:'Aktif',revision:1,...extra});
    S.assignments=[seed('as-pic','u-pic','Pia Uji','event-pic'),seed('as-musik','u-ani','Ani Uji','event-division',{divisionId:'dv-musik'}),seed('as-tim','u-cici','Cici Uji','event-team')];
    const json=(route,status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    await page.route(/\/api\/portal\/dispatch\/api\/stage9a\/organizations\//,async route=>{
      const req=route.request(),url=new URL(req.url()),sub=url.pathname.replace(/^.*\/organizations\/[^/]+/,''),post=req.method()==='POST'?req.postDataJSON():undefined;
      if(post)S.posts.push({sub,body:post});
      if(S.mode==='denied')return json(route,403,{error:'Akun atau cakupan penugasan tidak diizinkan.'});
      if(S.mode==='error')return json(route,500,{error:'Galat uji dari server.'});
      if(sub==='/assignments/catalog')return json(route,200,{programs:S.programs,events:S.events});
      if(sub==='/assignments'&&!post){const rid=url.searchParams.get('resourceId'),rows=S.assignments.filter(a=>a.resource.id===rid);return json(route,200,{assignments:rows,teamSize:new Set(rows.filter(a=>a.statusLabel==='Aktif'&&a.type.startsWith('event-')).map(a=>a.uid)).size});}
      if(sub==='/assignments/candidates'&&S.candidatesFail)return json(route,500,{error:'Galat uji kandidat.'});
      if(sub==='/assignments/candidates'){const q=url.searchParams.get('q').toLowerCase();if(q===S.slow)await new Promise(resolve=>setTimeout(resolve,1200));return json(route,200,{accounts:[...S.candidates,{uid:meUid,displayName:'Saya Sendiri',username:'saya',accountRevision:1}].filter(c=>c.displayName.toLowerCase().includes(q))});}
      if(sub==='/assignments/preview'){if(post.uid==='u-tolak')return json(route,403,{error:'Penerima belum mempunyai sumber aktif di organisasi ini.'});if(post.validUntil>now+7*DAY)return json(route,403,{error:'Batas akhir melewati batas.'});return json(route,200,{validFrom:now,maxValidUntil:now+7*DAY,limitText:'Paling lambat tujuh hari dari sekarang karena batas kewenangan Anda.',impact:['Melihat pelayanan ini','Melihat tim pelayanan ini']});}
      if(sub==='/assignments/mentors'&&!post)return json(route,200,{groups:[S.mentorGroup],mentors:[{id:'m1',name:'Mentor Uji'},{id:'m2',name:'Mentor Dua'}],canChange:S.mentorCanChange,canLink:S.mentorCanLink,notice:S.mentorCanChange?undefined:'Anda hanya dapat melihat penugasan Mentor.'});
      if(sub==='/assignments/groups/g1/program'&&post){
        const g=S.mentorGroup;g.programId=post.programId;g.programName=post.programId?S.programs.find(p=>p.id===post.programId).name:null;g.programRevision+=1;
        g.programLinks.push({id:'l'+g.programRevision,programId:post.programId,effectiveFrom:post.effectiveFrom,revision:g.programRevision});return json(route,200,{updated:true,id:'l',revision:g.programRevision});
      }
      if(sub.startsWith('/assignments/mentors/')&&post){
        if(S.mentorMode==='forbid')return json(route,403,{error:'Akun Anda tidak berwenang mengubah Mentor kelompok ini.'});
        if(S.mentorMode==='conflict')return json(route,409,{error:'Penugasan telah berubah. Muat ulang form.'});
        const g=S.mentorGroup;
        if(sub.endsWith('/permanent')){const old=g.history.find(h=>h.id===post.existingId);if(old)Object.assign(old,{mentorId:post.mentorId,effectiveFrom:post.effectiveFrom,revision:old.revision+1});else g.history.push({id:'h2',mentorId:post.mentorId,effectiveFrom:post.effectiveFrom,disabledFrom:null,revision:1});}
        else{const sess=g.sessions.find(v=>v.id===sub.split('/')[5]);sess.override=[{id:'o1',mentorId:post.mentorId,revision:(sess.override[0]?.revision??0)+1}];}
        return json(route,200,{updated:true,id:'x',revision:1});
      }
      if(sub.startsWith('/assignments/')&&post){
        const id=sub.split('/')[2],old=S.assignments.find(a=>a.id===id);
        if(old){Object.assign(old,{type:post.type,divisionId:post.divisionId,revision:old.revision+1},post.status==='ended'?{status:'ended',statusLabel:'Berakhir'}:{});}
        else S.assignments.push(seed(id,post.uid,S.candidates.find(c=>c.uid===post.uid).displayName,post.type,{divisionId:post.divisionId,resource:{type:post.type==='program-pic'?'program':'event',id:post.resourceId,organizationId:'o'},revision:1}));
        return json(route,200,{updated:true,id,revision:1});
      }
      if(sub==='/divisions'&&!post)return S.divisionsFail?json(route,500,{error:'Galat uji divisi.'}):json(route,200,{divisions:S.divisions,canManage:S.canManageDivisions,notice:'Dikelola staf fulltimer'});
      if(sub.startsWith('/divisions/')&&post){S.divisions.push({id:sub.split('/')[2],programId:post.programId,label:post.label,order:post.order,status:post.status,revision:1});return json(route,200,{updated:true,id:'x',revision:1});}
      if(sub==='/tags'&&!post)return json(route,200,{tags:S.tags,canDefine:S.canDefineTags});
      if(sub.startsWith('/tags/')&&post){const id=sub.split('/')[2];if(S.lost){S.lost=false;return route.abort();}if(!S.tags.some(t=>t.id===id))S.tags.push({id:sub.split('/')[2],label:post.label,color:post.color,description:post.description,assignableBy:post.assignableBy,order:post.order,status:post.status,revision:1,canAssign:true});return json(route,200,{updated:true,id:'x',revision:1});}
      if(sub.startsWith('/account-tags/')&&!post)return json(route,200,{account:{uid:sub.split('/')[2],accountRevision:3},tags:S.accountTags});
      if(sub.startsWith('/account-tags/')&&post){if(sub.split('/')[2]===meUid)return json(route,403,{error:'Tag tidak dapat dipasang pada diri sendiri.'});S.accountTags=[{id:'x',tagId:sub.split('/')[3],status:post.status,accountRevision:3,revision:1}];return json(route,200,{updated:true,id:'x',revision:1});}
      return json(route,404,{error:'Tidak ditemukan.'});
    });
    const lastPost=sub=>[...S.posts].reverse().find(p=>p.sub.startsWith(sub))?.body;
    const open=async hash=>{S.posts.length=0;await page.goto('about:blank');await page.goto(origin+'/msa-assignments.html'+hash);await page.waitForSelector('#asg-panel:not([aria-busy])');};
    const dialog=page.locator('#asg-dialog'),toast=page.locator('#asg-toast');

    // 1. Pelayanan: PIC, divisi, tim; jumlah tim dari API; satu aksi utama.
    await open('#pelayanan');await page.waitForSelector('#asg-event .asg-summary');
    assert.equal(await page.locator('h1').textContent(),'Penugasan');
    assert.match(await page.locator('#asg-event .asg-summary').innerText(),/3\s+orang di tim/);
    assert.match(await page.locator('#asg-event').innerText(),/PIC pelayanan[\s\S]*Pia Uji/);
    assert.match(await page.locator('.asg-div').first().innerText(),/Musik[\s\S]*Ani Uji/);
    assert.equal(await page.locator('#asg-panel .ui-btn--primary').count(),1);
    assert.ok(await page.locator('#asg-event .ui-badge').evaluateAll(n=>n.every(b=>b.querySelector('svg')&&b.textContent.trim().length>0)),'status wajib ikon + teks');
    assert.doesNotMatch(await page.locator('main').innerText(),/event-team|assignments:|org-manager|supervisor-role/);
    await capture('penugasan-pelayanan');

    // 2. Dialog tugaskan: pratinjau dan batas dari server, alasan wajib, tombol memuat nama.
    await page.getByRole('button',{name:'Tambah ke tim'}).click();await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('#asg-submit').isDisabled(),true);
    await page.locator('#asg-q').fill('Bu');await page.locator('.asg-cand',{hasText:'Budi Uji'}).click();
    await page.waitForFunction(()=>document.querySelector('#asg-limit').textContent.startsWith('Paling lambat'));
    assert.equal(await page.locator('#asg-limit').textContent(),'Paling lambat tujuh hari dari sekarang karena batas kewenangan Anda.');
    assert.match(await page.locator('#asg-impact').innerText(),/Melihat pelayanan ini[\s\S]*Melihat tim pelayanan ini/);
    assert.equal(await page.locator('#asg-from').getAttribute('readonly'),'');
    assert.equal(await page.locator('#asg-submit').isDisabled(),true,'alasan wajib sebelum menugaskan');
    // The last day that the dialog offers is accepted, also when it ends before midnight.
    {const until=page.locator('#asg-until'),last=await until.getAttribute('max');await until.fill(new Date(now+7*3600000+5*DAY).toISOString().slice(0,10));await until.fill(last);await page.waitForTimeout(300);assert.equal(await until.isDisabled(),false);assert.equal(await page.locator('#asg-limit.is-error').count(),0);}
    await capture('penugasan-dialog');
    await page.locator('#asg-reason').fill('Menambah tim musik.');
    assert.equal(await page.locator('#asg-submit').textContent(),'Tugaskan Budi Uji');assert.equal(await page.locator('#asg-submit').isDisabled(),false);
    await page.locator('#asg-submit').click();await toast.waitFor({state:'visible'});await dialog.waitFor({state:'hidden'});
    const created=lastPost('/assignments/');
    assert.equal(created.type,'event-team');assert.equal(created.uid,'u-budi');assert.equal(created.resourceId,'ev-uji');assert.equal(created.expectedRevision,0);assert.equal(created.confirmed,true);assert.equal(created.reason,'Menambah tim musik.');assert.match(created.requestId,/^[0-9a-f-]{36}$/);assert.equal('validFrom' in created,false);
    await page.waitForFunction(()=>document.querySelector('#asg-event').innerText.includes('Budi Uji'));
    // Without the divisions the team is not shown as if it had none.
    S.divisionsFail=true;await page.locator('#asg-event-select').dispatchEvent('change');await page.locator('#asg-event [role=alert]',{hasText:'Galat uji divisi.'}).waitFor();S.divisionsFail=false;await page.locator('#asg-event [data-act=retry]').click();
    await page.waitForFunction(()=>document.querySelector('#asg-event').innerText.includes('Budi Uji')&&document.activeElement.id==='asg-panel');

    // 3. Penerima tidak memenuhi syarat: alasan server tampil, tombol tetap nonaktif.
    await page.getByRole('button',{name:'Tambah ke tim'}).click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-q').fill('Tolak');await page.locator('.asg-cand',{hasText:'Tolak Uji'}).click();
    await page.waitForFunction(()=>document.querySelector('#asg-limit').classList.contains('is-error'));
    assert.equal(await page.locator('#asg-limit').textContent(),'Penerima belum mempunyai sumber aktif di organisasi ini.');
    await page.locator('#asg-reason').fill('Mencoba menugaskan.');assert.equal(await page.locator('#asg-submit').isDisabled(),true);
    // Unsaved input asks first (22 Dec 2026; old: Batal closed the dialog at once).
    const discard=async()=>{await page.locator('#asg-dialog [data-close]').click();await page.locator('.msa-confirm [value="1"]').click();};
    // 3b. Kandidat gagal dimuat: galat server tampil dengan "Coba lagi" di dalam dialog; coba lagi memuat ulang daftar.
    S.candidatesFail=true;await page.locator('#asg-q').fill('Budi');await page.waitForSelector('#asg-cands [data-act=retry]');
    assert.match(await page.locator('#asg-cands').innerText(),/Galat uji kandidat\./);assert.equal(await page.locator('#asg-cands [role=alert]').count(),1);
    assert.ok((await page.locator('#asg-cands [data-act=retry]').boundingBox()).height>=47.5,'Coba lagi kandidat <48 px');
    S.candidatesFail=false;await page.locator('#asg-cands [data-act=retry]').click();await page.waitForSelector('#asg-cands .asg-cand');
    assert.match(await page.locator('#asg-cands').innerText(),/Budi Uji/);assert.equal(await page.locator('#asg-dialog[open]').count(),1,'dialog tetap terbuka');
    // 3c. The search runs while typing: a late answer to the earlier text does not replace the newer list.
    S.slow='tolak';const late=page.waitForResponse(r=>/candidates\?q=tolak/i.test(r.url()));await page.locator('#asg-q').fill('Tolak');await page.waitForRequest(r=>/candidates\?q=tolak/i.test(r.url()));
    await page.locator('#asg-q').fill('Budi');await page.locator('#asg-cands .asg-cand',{hasText:'Budi Uji'}).waitFor();await (await late).finished();await page.waitForTimeout(300);
    assert.match(await page.locator('#asg-cands').innerText(),/Budi Uji/);assert.doesNotMatch(await page.locator('#asg-cands').innerText(),/Tolak Uji/);S.slow='';
    await discard();await dialog.waitFor({state:'hidden'});

    // 4. Pindahkan ke divisi lain dan akhiri penugasan (menu per orang).
    await page.locator('[aria-label="Menu untuk Cici Uji"]').click();await page.locator('#asg-m-as-tim [data-move]').click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-div').selectOption('dv-sambut');await page.locator('#asg-reason').fill('Pindah ke penyambutan.');await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    assert.equal(lastPost('/assignments/as-tim').type,'event-division');assert.equal(lastPost('/assignments/as-tim').divisionId,'dv-sambut');assert.equal(lastPost('/assignments/as-tim').expectedRevision,1);
    await page.waitForFunction(()=>/Penyambutan[\s\S]*Cici Uji/.test(document.querySelector('#asg-event').innerText));
    await page.locator('[aria-label="Menu untuk Ani Uji"]').click();await page.locator('#asg-m-as-musik [data-end]').click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-submit').click();assert.match(await page.locator('#asg-form-msg').textContent(),/Alasan wajib/);
    await page.locator('#asg-reason').fill('Selesai bertugas.');await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    assert.equal(lastPost('/assignments/as-musik').status,'ended');
    await page.waitForFunction(()=>document.querySelector('.asg-past')?.textContent.includes('Ani Uji'));
    assert.match(await page.locator('.asg-past').textContent(),/Berakhir/);

    // 5. Banner "perlu ditugaskan ulang": satu aksi utama.
    S.assignments.find(a=>a.id==='as-pic').statusLabel='Perlu ditugaskan ulang';
    await open('#pelayanan');await page.waitForSelector('.asg-alert');
    assert.match(await page.locator('.asg-alert').innerText(),/1 penugasan perlu ditugaskan ulang/);assert.equal(await page.locator('#asg-panel .ui-btn--primary').count(),1);
    assert.equal(await page.locator('.asg-alert .ui-btn--primary').count(),1);await capture('penugasan-banner');
    // The new duty replaces the old one: it ends right after the new one is stored, so the alert goes away.
    await page.locator('.asg-alert .ui-btn--primary').click();await dialog.waitFor({state:'visible'});assert.equal(await page.locator('#asg-dialog-title').innerText(),'Tugaskan pengganti Pia Uji');
    await page.locator('#asg-q').fill('Budi');await page.locator('.asg-cand').first().click();await page.locator('#asg-reason').fill('PIC lama tidak aktif.');await page.locator('#asg-submit:not([disabled])').click();await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(()=>!document.querySelector('.asg-alert'));const swap=S.posts.filter(p=>p.sub.startsWith('/assignments/')&&p.sub!=='/assignments/preview');assert.deepEqual(swap.map(p=>p.body.status??'active'),['active','ended']);assert.equal(swap[1].sub,'/assignments/as-pic');assert.notEqual(swap[0].body.requestId,swap[1].body.requestId);
    S.assignments=S.assignments.filter(a=>a.uid!=='u-budi'||a.type!=='event-pic');Object.assign(S.assignments.find(a=>a.id==='as-pic'),{status:'active'});
    S.assignments.find(a=>a.id==='as-pic').statusLabel='Aktif';

    // 6. Program: satu aksi utama di kepala; tombol kartu sekunder.
    await open('#program');await page.waitForSelector('#asg-panel article');
    assert.equal(await page.locator('#asg-panel .ui-btn--primary').count(),1);assert.match(await page.locator('#asg-panel .ui-btn--primary').textContent(),/Tugaskan PIC Program/);
    assert.equal(await page.locator('#asg-panel article .ui-btn--primary').count(),0);await capture('penugasan-program');

    // 6b. The alert opens the program that needs a new PIC, not the first one, and the new PIC replaces the old one.
    S.programs.push({id:'pg-dua',name:'Program Kedua Fiktif'});S.assignments.push(seed('as-prog','u-lama','Lama Uji','program-pic',{resource:{type:'program',id:'pg-dua',organizationId:'o'},statusLabel:'Perlu ditugaskan ulang'}));
    await open('#pelayanan');await open('#program');await page.locator('.asg-alert [data-act=reassign-program]').click();await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('#asg-dialog-title').innerText(),'Tugaskan ulang PIC Program Kedua Fiktif');assert.equal(await page.locator('#asg-res').count(),0);
    await page.locator('#asg-q').fill('Budi');await page.locator('.asg-cand').first().click();await page.locator('#asg-reason').fill('PIC lama tidak aktif.');await page.locator('#asg-submit:not([disabled])').click();await dialog.waitFor({state:'hidden'});
    assert.equal(S.posts.filter(p=>p.body.type==='program-pic'&&p.body.uid==='u-budi').at(-1).body.resourceId,'pg-dua');await page.waitForFunction(()=>!document.querySelector('.asg-alert')&&document.querySelector('#asg-panel article'));assert.equal(lastPost('/assignments/as-prog').status,'ended');
    S.programs.pop();S.assignments=S.assignments.filter(a=>a.resource.type!=='program');

    // 7. Mentor (M3C): ganti tetap bertanggal efektif, pengganti satu sesi, konfirmasi, 403, 409, tombol nonaktif beralasan, baca-saja.
    const future=days=>new Date(Date.now()+7*3600000+days*86400000).toISOString().slice(0,10);
    await open('#mentor');await page.waitForSelector('#asg-panel .asg-cards');
    assert.match(await page.locator('#asg-panel').innerText(),/Mentor tetap: Mentor Uji/);
    assert.equal(await page.locator('#asg-panel .ui-btn--primary').count(),0,'tab Mentor tanpa tombol utama merah');
    await capture('penugasan-mentor');
    // 7a. Mentor tetap baru: konfirmasi wajib sebelum simpan; revisi 0, tanpa existingId; tanggal tidak boleh sebelum hari ini.
    await page.getByRole('button',{name:/Ganti Mentor mulai tanggal/}).click();await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('#asg-eff').getAttribute('min'),future(0));
    await page.locator('#asg-mentor').selectOption('m2');await page.locator('#asg-eff').fill(future(10));await page.locator('#asg-reason').fill('Mentor lama pindah kelas.');
    await capture('penugasan-mentor-dialog');
    await page.locator('#asg-submit').click();
    assert.match(await page.locator('#asg-form-msg').textContent(),/Centang konfirmasi/);assert.equal(S.posts.filter(p=>p.sub.startsWith('/assignments/mentors/')).length,0,'tidak boleh kirim tanpa konfirmasi');
    await page.locator('#asg-confirm').check();await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    {const b=lastPost('/assignments/mentors/g1/permanent');assert.equal(b.mentorId,'m2');assert.equal(b.effectiveFrom,future(10));assert.equal(b.expectedRevision,0);assert.equal(b.confirmed,true);assert.equal(b.existingId,undefined);assert.match(b.requestId,/^[0-9a-f-]{36}$/);}
    assert.match(await toast.textContent(),/Mentor Dua berlaku mulai/);
    await page.waitForSelector('text=Rencana pergantian');assert.match(await page.locator('.asg-mentor').innerText(),/Rencana pergantian[\s\S]*Mentor Dua/);
    assert.match(await page.locator('.asg-mentor details').textContent(),/Mentor Uji · mulai[\s\S]*Mentor Dua · mulai/);
    // 7b. Ubah rencana memakai existingId dan revisi baris itu.
    await page.getByRole('button',{name:'Ubah rencana'}).click();await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('#asg-eff').inputValue(),future(10));await page.locator('#asg-eff').fill(future(12));await page.locator('#asg-reason').fill('Tanggal digeser.');await page.locator('#asg-confirm').check();
    await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    {const b=lastPost('/assignments/mentors/g1/permanent');assert.equal(b.existingId,'h2');assert.equal(b.expectedRevision,1);assert.equal(b.effectiveFrom,future(12));}
    // 7c. Pengganti satu sesi: jalur sesi, tanpa tanggal efektif.
    await page.getByRole('button',{name:'Pengganti untuk satu sesi'}).click();await dialog.waitFor({state:'visible'});
    // The server sends sessions in ID order: the nearest one comes first and is chosen.
    assert.deepEqual(await page.locator('#asg-sess option').evaluateAll(o=>o.map(x=>x.value)),['ss1','ss2']);assert.equal(await page.locator('#asg-sess').inputValue(),'ss1');
    await page.locator('#asg-mentor').selectOption('m2');await page.locator('#asg-reason').fill('Mentor tetap berhalangan.');await page.locator('#asg-confirm').check();
    await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    {const p=[...S.posts].reverse().find(x=>x.sub.endsWith('/sessions/ss1/temporary'));assert.ok(p,'jalur pengganti sesi');assert.equal(p.body.mentorId,'m2');assert.equal(p.body.effectiveFrom,undefined);assert.equal(p.body.expectedRevision,0);assert.equal(p.body.existingId,undefined);}
    await page.waitForSelector('text=Pengganti per sesi');assert.match(await page.locator('.asg-mentor').innerText(),/Pengganti per sesi[\s\S]*Mentor Dua/);
    await page.getByRole('button',{name:'Ubah pengganti'}).click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-reason').fill('Ganti lagi pengganti.');await page.locator('#asg-confirm').check();await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    {const p=[...S.posts].reverse().find(x=>x.sub.endsWith('/sessions/ss1/temporary'));assert.equal(p.body.existingId,'o1');assert.equal(p.body.expectedRevision,1);}
    // 7d. Ditolak 403: pesan server apa adanya, dialog tetap terbuka. Konflik revisi 409: pesan server apa adanya, daftar dimuat ulang.
    S.mentorMode='forbid';await page.getByRole('button',{name:/Ganti Mentor mulai tanggal/}).click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-eff').fill(future(20));await page.locator('#asg-reason').fill('Uji ditolak.');await page.locator('#asg-confirm').check();await page.locator('#asg-submit').click();
    await page.waitForFunction(()=>!document.querySelector('#asg-form-msg').hidden);
    assert.equal(await page.locator('#asg-form-msg').textContent(),'Akun Anda tidak berwenang mengubah Mentor kelompok ini.');assert.equal(await dialog.evaluate(d=>d.open),true);
    await discard();await dialog.waitFor({state:'hidden'});
    S.mentorMode='conflict';await page.getByRole('button',{name:/Ganti Mentor mulai tanggal/}).click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-eff').fill(future(21));await page.locator('#asg-reason').fill('Uji konflik.');await page.locator('#asg-confirm').check();await page.locator('#asg-submit').click();
    await page.waitForFunction(()=>!document.querySelector('#asg-form-msg').hidden);
    assert.equal(await page.locator('#asg-form-msg').textContent(),'Penugasan telah berubah. Muat ulang form.');
    await discard();await dialog.waitFor({state:'hidden'});S.mentorMode='ok';
    // 7e. Tombol nonaktif disertai alasan terlihat; tanpa sesi mendatang pengganti dinonaktifkan.
    S.mentorGroup.sessions=[];await open('#mentor');await page.waitForSelector('#asg-panel .asg-cards');
    {const b=page.getByRole('button',{name:'Pengganti untuk satu sesi'});assert.equal(await b.isDisabled(),true);
     const id=await b.getAttribute('aria-describedby');assert.match(await page.locator('#'+id).innerText(),/Belum ada sesi mendatang/);}
    await capture('penugasan-mentor-nonaktif');
    // 7f. Peran tanpa izin ubah: baca-saja, tanpa tombol ubah.
    S.mentorCanChange=false;await open('#mentor');await page.waitForSelector('#asg-panel .asg-cards');
    assert.match(await page.locator('#asg-panel').innerText(),/Hanya baca[\s\S]*Mentor tetap: Mentor Uji/);
    assert.equal(await page.locator('#asg-panel button:visible').filter({hasText:/Ganti|Ubah|Simpan|Pengganti/}).count(),0);
    // 7g. Ditolak seluruh tab (403 pada GET).
    S.mode='denied';await open('#mentor');await page.waitForSelector('#asg-panel .ui-state--error');assert.match(await page.locator('#asg-panel').innerText(),/tidak dapat Anda buka/);S.mode='ok';S.mentorCanChange=true;
    // 7h. Program kelompok: Admin organisasi menetapkan program bertanggal (konfirmasi wajib, revisi 0); supervisor program hanya melihat nama program.
    S.mentorCanLink=true;await open('#mentor');await page.waitForSelector('#asg-panel .asg-cards');
    assert.match(await page.locator('.asg-mentor').innerText(),/Program: Belum dipetakan/);
    await capture('penugasan-mentor-program');
    await page.getByRole('button',{name:/Tetapkan program mulai tanggal/}).click();await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('#asg-eff').getAttribute('min'),future(0));assert.equal(await page.locator('label[for=asg-prog]').innerText(),'Program');
    await page.locator('#asg-prog').selectOption('pg-uji');await page.locator('#asg-eff').fill(future(5));await page.locator('#asg-reason').fill('Kelompok masuk program uji.');
    await page.locator('#asg-submit').click();assert.match(await page.locator('#asg-form-msg').textContent(),/Centang konfirmasi/);assert.equal(S.posts.filter(p=>p.sub.endsWith('/program')).length,0);
    await page.locator('#asg-confirm').check();await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    {const b=lastPost('/assignments/groups/g1/program');assert.equal(b.programId,'pg-uji');assert.equal(b.effectiveFrom,future(5));assert.equal(b.expectedRevision,0);assert.equal(b.confirmed,true);}
    await page.waitForSelector('text=Program: Program Uji Fiktif');assert.match(await page.locator('.asg-mentor details').first().textContent(),/Riwayat program \(1\)/);
    S.mentorCanLink=false;await open('#mentor');await page.waitForSelector('#asg-panel .asg-cards');
    assert.match(await page.locator('.asg-mentor').innerText(),/Program: Program Uji Fiktif/);assert.equal(await page.getByRole('button',{name:/Tetapkan program/}).count(),0);

    // 8. Divisi: diizinkan (tambah) lalu ditolak (baca-saja).
    await open('#divisi');await page.waitForSelector('#asg-panel .asg-list');
    await page.getByRole('button',{name:'Tambah divisi'}).click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-label').fill('Dokumentasi');await page.locator('#asg-reason').fill('Divisi baru.');
    // Urutan: angka tetap ada; tombol Naik/Turun (>=48 px, aria-label) hanya mengubah angka itu dan tidak turun di bawah 0.
    assert.equal(await page.locator('#asg-order').inputValue(),'2');
    for(const b of await page.locator('#asg-form [data-order]').all()){assert.ok((await b.boundingBox()).height>=47.5,'tombol urutan <48 px');assert.ok((await b.getAttribute('aria-label')).length>10);}
    await page.locator('#asg-form [data-order="-1"]').click();assert.equal(await page.locator('#asg-order').inputValue(),'1');
    await page.locator('#asg-form [data-order="1"]').click();await page.locator('#asg-form [data-order="1"]').click();assert.equal(await page.locator('#asg-order').inputValue(),'3');
    await page.locator('#asg-order').fill('0');await page.locator('#asg-form [data-order="-1"]').click();assert.equal(await page.locator('#asg-order').inputValue(),'0');
    await page.locator('#asg-form [data-order="1"]').click();
    await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    assert.equal(lastPost('/divisions/').order,1);assert.equal(lastPost('/divisions/').label,'Dokumentasi');assert.equal(lastPost('/divisions/').expectedRevision,0);assert.equal(lastPost('/divisions/').programId,null);
    await page.waitForFunction(()=>document.querySelector('#asg-panel').innerText.includes('Dokumentasi'));await page.waitForFunction(()=>document.activeElement.id==='asg-panel');await capture('penugasan-divisi');
    S.canManageDivisions=false;await open('#divisi');await page.waitForSelector('#asg-panel .asg-pill');
    assert.match(await page.locator('#asg-panel .asg-pill').textContent(),/Dikelola staf fulltimer/);assert.equal(await page.getByRole('button',{name:/Tambah divisi|Ubah/}).count(),0);

    // 9. Tag: tambah katalog (Superadmin), pasang tag, diri sendiri tidak dapat dipilih, penolakan server.
    await open('#tag');await page.waitForSelector('#asg-h-tags');
    await page.getByRole('button',{name:'Tambah tag'}).click();await dialog.waitFor({state:'visible'});
    // An empty name is reported under its own field, before the reason.
    await page.locator('#asg-submit').click();assert.equal(await page.locator('.ui-field:has(#asg-label) [role=alert]').innerText(),'Nama tag wajib diisi.');assert.equal(await page.evaluate(()=>document.activeElement.id),'asg-label');
    await page.locator('#asg-label').fill('Pelatih');await page.locator('[data-color=yellow]').click();await page.locator('#asg-level').selectOption('manager');await page.locator('#asg-reason').fill('Tag baru.');
    assert.equal(await page.locator('#asg-order').inputValue(),'1');await page.locator('#asg-form [data-order="1"]').click();assert.equal(await page.locator('#asg-order').inputValue(),'2');
    // A lost answer: the dialog says it is not certain, and the second press sends the same request ID and tag ID.
    S.lost=true;await page.locator('#asg-submit').click();await page.locator('#asg-form-msg',{hasText:'belum pasti tersimpan'}).waitFor();assert.equal(await page.evaluate(()=>document.activeElement.id),'asg-submit','a failed save keeps the focus on the button');
    await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    const sent=S.posts.filter(p=>p.sub.startsWith('/tags/'));assert.equal(sent.length,2);assert.deepEqual([sent[1].sub,sent[1].body.requestId],[sent[0].sub,sent[0].body.requestId]);
    assert.equal(lastPost('/tags/').color,'yellow');assert.equal(lastPost('/tags/').order,2);assert.equal(lastPost('/tags/').assignableBy,'manager');
    await page.waitForFunction(()=>document.querySelector('#asg-panel').innerText.includes('Pelatih'));
    await page.locator('#asg-tag-q').fill('Sa');await page.locator('#asg-tag-search button[type=submit]').click();await page.waitForSelector('#asg-tag-people .asg-empty');
    assert.equal(await page.locator('[data-tag-person="'+meUid+'"]').count(),0,'diri sendiri tidak boleh dipilih');
    await page.locator('#asg-tag-q').fill('Bu');await page.locator('#asg-tag-search button[type=submit]').click();await page.locator('[data-tag-person="u-budi"]').click();
    await page.waitForSelector('[data-tag-toggle="fulltimer"]');await page.locator('[data-tag-toggle="fulltimer"]').click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-reason').fill('Staf penuh waktu.');await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    assert.equal(lastPost('/account-tags/u-budi/fulltimer').status,'active');assert.equal(lastPost('/account-tags/u-budi/fulltimer').accountRevision,3);
    await page.waitForFunction(()=>document.querySelector('#asg-tag-account').innerText.includes('Terpasang'));await capture('penugasan-tag');
    // Archived tag already on the account can still be removed; an unattached archived tag stays hidden.
    S.tags.push({id:'lama-on',label:'Tag Lama',color:'outline',description:'Diarsipkan',assignableBy:'supervisor',order:5,status:'archived',revision:2,canAssign:false,canRevoke:true},
      {id:'lama-off',label:'Tag Arsip Kosong',color:'outline',description:'Diarsipkan',assignableBy:'supervisor',order:6,status:'archived',revision:1,canAssign:false,canRevoke:true});
    S.accountTags=[{id:'x',tagId:'fulltimer',status:'active',accountRevision:3,revision:1},{id:'y',tagId:'lama-on',status:'active',accountRevision:3,revision:1}];
    await open('#tag');await page.locator('#asg-tag-q').fill('Bu');await page.locator('#asg-tag-search button[type=submit]').click();await page.locator('[data-tag-person="u-budi"]').click();
    await page.waitForSelector('[data-tag-toggle="lama-on"]');
    assert.equal(await page.locator('[data-tag-toggle="lama-off"]').count(),0);
    assert.match(await page.locator('#asg-tag-account').innerText(),/Terpasang · Diarsipkan/);
    await page.locator('[data-tag-toggle="lama-on"]').click();await dialog.waitFor({state:'visible'});
    await page.locator('#asg-reason').fill('Lepas tag arsip.');await page.locator('#asg-submit').click();await dialog.waitFor({state:'hidden'});
    assert.equal(lastPost('/account-tags/u-budi/lama-on').status,'revoked');
    await page.waitForFunction(()=>!document.querySelector('[data-tag-toggle="lama-on"]'));
    const rejected=await page.evaluate(async uid=>{const {msaFetch}=await import('/msa-session.js');const org=(await (await msaFetch('/api/portal/session')).json()).organizations[0].id;const r=await msaFetch('/api/stage9a/organizations/'+org+'/account-tags/'+uid+'/fulltimer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'active',accountRevision:1})});return {status:r.status,body:await r.json()};},meUid);
    assert.equal(rejected.status,403);assert.match(rejected.body.error,/diri sendiri/);

    // 10. Keadaan ditolak, galat (dengan "Coba lagi") dan kosong.
    S.mode='denied';await open('#pelayanan');await page.waitForSelector('#asg-panel .ui-state--error');
    assert.match(await page.locator('#asg-panel').innerText(),/tidak dapat Anda buka/);assert.equal(await page.locator('.asg-row').count(),0);await capture('penugasan-ditolak');
    S.mode='error';await open('#tag');await page.waitForSelector('#asg-panel [data-act=retry]');
    assert.match(await page.locator('#asg-panel').innerText(),/Galat uji dari server/);S.mode='ok';
    await page.locator('#asg-panel [data-act=retry]').click();await page.waitForSelector('#asg-h-tags');await capture('penugasan-galat');
    S.events=[];S.assignments=[];await open('#pelayanan');await page.waitForSelector('#asg-panel .ui-state');
    assert.match(await page.locator('#asg-panel').innerText(),/Belum ada pelayanan/);await capture('penugasan-kosong');

    assert.deepEqual(errors,[]);
    console.log('PASS UI 2C screenshots: '+screenshots);
  }finally{
    for(const [key,value] of [['ABC_MSA_AUTHZ',previous.a],['ABC_MSA_AUTHZ_M3',previous.m]])if(value===undefined)delete process.env[key];else process.env[key]=value;
    await browser?.close();await stopPilot({log:()=>{}});await running;await waitFor(async()=>!(await Promise.all(PILOT_PORTS.map(portOccupied))).some(Boolean),{timeout:10000});
  }
});

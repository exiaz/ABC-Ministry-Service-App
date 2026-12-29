import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {authzFixture,coreOrgA} from './msa-authz-fixture.mjs';

const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require('playwright'));}
catch{({chromium}=require(process.env.ABC_PLAYWRIGHT_MODULE||'C:/Users/HYPE AMD/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}

test('2E Chrome: invite volunteers, open WhatsApp, record sending and RSVP, deny viewer',{timeout:240000},async t=>{
  const f=await authzFixture(t),manager=await f.account(),viewer=await f.account();
  await f.root.collection('msaAccounts').doc(manager.uid).update({category:'staff'});
  await f.putGrant('inv-ui-manager',manager.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('inv-ui-viewer',viewer.uid,'org-viewer',f.orgScope(coreOrgA));
  const readEvents=await f.role('inv-ui-events','Pembaca pelayanan fiktif',['organization:read','events:read']);
  for(const [user,role] of [[manager,'manager'],[viewer,'viewer']]){
    await f.putGrant('inv-ui-read-'+role,user.uid,readEvents,f.orgScope(coreOrgA));
    assert.equal((await f.grant(user,coreOrgA,role)).status,200);
  }
  const eventId='event-undang-ui',eventName='Pelayanan Undangan Fiktif';
  const saved=await f.request(f.eventBase(coreOrgA)+'/'+eventId,f.draft({startDate:'2027-06-01',name:eventName}));
  assert.equal(saved.status,200);
  await f.root.collection('msaServiceEvents').doc(eventId).update({status:'published'});
  const people=[];
  for(const [i,name] of ['Relawan Uji Satu','Relawan Uji Dua','Relawan Uji Tiga'].entries()){
    const {uid}=await f.account(),phone='0812345000'+(i+1);
    await f.putGrant('inv-ui-vol-'+i,uid,'volunteer',f.orgScope(coreOrgA));
    await f.root.collection('msaVolunteers').doc(uid).set({id:uid,uid,organizationIds:[coreOrgA],displayName:name,
      status:'active',interests:[],skills:[],preferredChannel:'whatsapp',revision:1,
      consent:{contact:i<2,note:'',recordedAt:1,recordedBy:manager.uid}});
    await f.root.collection('msaVolunteerContacts').doc(uid).set({uid,whatsapp:phone,email:'relawan'+i+'@example.test',revision:1});
    people.push({uid,name,phone});
  }

  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const open=async user=>{
      const {response,cookie}=await f.portalLogin(user);
      assert.equal(response.status,200);
      const context=await browser.newContext({locale:'id-ID',timezoneId:'Asia/Jakarta',viewport:{width:360,height:800}});
      await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:f.portalBase}]);
      await context.addInitScript(()=>{
        window.openCalls=[];
        window.open=(...args)=>{window.openCalls.push(args);return null;};
      });
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      return {context,page,errors};
    };
    const noOverflow=async page=>{
      for(const [width,height] of [[360,800],[768,1024],[1365,900]]){
        await page.setViewportSize({width,height});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow at '+width+'px');
      }
      await page.setViewportSize({width:360,height:800});
    };
    const detail=async page=>{
      await page.goto(f.portalBase+'/msa-events.html');
      const [result]=await Promise.all([
        page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/events/'+eventId+'/invitations')),
        page.locator('#event-list [data-event="'+eventId+'"]').click()
      ]);
      await page.locator('#event-detail').getByRole('heading',{name:eventName,exact:true}).waitFor();
      // The detail fires follow-up requests (rundown/field); closing mid-request leaves a transaction open and db.terminate() in teardown hangs.
      await page.waitForLoadState('networkidle');
      return result.status();
    };
    const link=page=>page.locator('#event-invitations').getByRole('link',{name:'Kelola undangan',exact:true});
    const url=f.portalBase+'/msa-invitations.html?org='+encodeURIComponent(coreOrgA)+'&event='+eventId;
    const staff=await open(manager),page=staff.page;
    assert.equal(await detail(page),200);
    await Promise.all([page.waitForURL(url),link(page).click()]);
    await page.getByRole('heading',{name:'Undangan Volunteer',exact:true}).waitFor();
    await page.getByText('Belum ada undangan untuk pelayanan ini.',{exact:true}).waitFor();
    const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
    const dialog=page.getByRole('dialog');
    const confirm=async label=>{
      await dialog.locator('[name="reason"]').fill('Pencatatan fiktif untuk uji undangan');
      await dialog.locator('[name="confirm"]').check();
      await button(dialog,label).click();
    };
    await button(page,'Undang Volunteer').click();
    const blocked=dialog.locator('label').filter({hasText:people[2].name});
    await blocked.getByText('Belum setuju dihubungi',{exact:true}).waitFor();
    assert.ok(await blocked.locator('input[name="candidate"]').isDisabled());
    const eligible=people.slice(0,2);
    for(const {name} of eligible)await dialog.getByRole('checkbox',{name,exact:true}).check();
    await button(dialog,'Pratinjau pesan').click();
    for(const {name} of eligible){
      const preview=dialog.locator('.inv-previews section').filter({has:page.getByRole('heading',{name:new RegExp(name)})});
      await preview.locator('.inv-message').filter({hasText:eventName}).waitFor();
    }
    await confirm('Buat undangan');
    const card=name=>page.locator('.inv-list li').filter({has:page.getByRole('heading',{name,exact:true})});
    for(const {name} of eligible){
      for(const label of ['Draf','Menunggu','Belum dicatat'])await card(name).getByText(label,{exact:true}).waitFor();
    }
    const first=people[0],row=card(first.name);
    const act=async(label,status,answer)=>{
      await button(row,label+' untuk '+first.name).click();
      if(answer)await dialog.getByRole('radio',{name:answer,exact:true}).check();
      await confirm(label);
      await row.getByText(status,{exact:true}).waitFor();
    };
    await act('Buka WhatsApp','Dibuka staf');
    const opened=await page.evaluate(()=>window.openCalls[0]?.[0]);
    assert.match(opened,/^https:\/\/wa\.me\//);
    const html=await page.locator('body').innerHTML();
    for(const value of [opened,'wa.me/',first.phone,'62'+first.phone.slice(1)])assert.ok(!html.includes(value));
    await act('Tandai sudah dikirim','Ditandai terkirim');
    assert.equal(await page.evaluate(()=>window.openCalls.length),1);
    assert.equal(await detail(page),200);
    const follow=page.locator('#event-invitations a[href*="filter=follow"]');
    assert.equal(await follow.innerText(),'Tindak lanjut (1)');
    await follow.click();
    await page.waitForURL(url+'&filter=follow');
    assert.equal(await button(page,'Tindak lanjut (1)').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.inv-card').count(),1);
    assert.match(await row.locator('time').first().innerText(),/WIB/);
    await act('Siapkan pengingat','Draf');
    await row.getByText('Buka draf pengingat.').waitFor();
    assert.equal(await page.evaluate(()=>window.openCalls.length),0,'preparing a reminder must not open a messaging app');
    await act('Buka WhatsApp','Dibuka staf');
    await act('Tandai sudah dikirim','Ditandai terkirim');
    await button(page,'Catat jawaban untuk '+first.name).click();
    await dialog.getByRole('radio',{name:'Bersedia',exact:true}).check();
    await dialog.locator('[name="note"]').fill('Hadir bersama tim');
    await confirm('Catat jawaban');
    await page.getByText('Tidak ada undangan yang perlu ditindaklanjuti.').waitFor();
    await button(page,'Bersedia (1)').click();
    await row.getByText('Bersedia',{exact:true}).waitFor();
    await row.getByText('Catatan jawaban: Hadir bersama tim',{exact:true}).waitFor();
    const history=row.locator('details.inv-history');
    await history.locator('summary').click();
    assert.deepEqual(await history.locator('.inv-history__action').allTextContents(),[
      'Jawaban dicatat: Bersedia',
      'Pengingat ke-1 ditandai terkirim',
      'Pengingat ke-1 dibuka staf (WhatsApp)',
      'Pengingat ke-1 disiapkan (WhatsApp)',
      'Pesan ditandai terkirim',
      'Pesan dibuka staf (WhatsApp)',
      'Undangan dibuat (WhatsApp)'
    ]);
    assert.equal(await history.locator('time').count(),7);
    assert.equal(await button(page,'Bersedia (1)').getAttribute('aria-pressed'),'true');
    const historyHtml=await page.locator('body').innerHTML();
    for(const value of [opened,'wa.me/',first.phone,'62'+first.phone.slice(1),manager.uid])assert.ok(!historyHtml.includes(value));
    await noOverflow(page);

    const snapshot=await f.root.collection('msaInvitations').where('volunteerUid','==',first.uid).get();
    assert.equal(snapshot.size,1);
    const invitation=snapshot.docs[0].data();
    assert.equal(invitation.eventId,eventId);
    assert.equal(invitation.messageStatus,'marked-sent');
    assert.equal(invitation.reminderCount,1);
    assert.equal(invitation.invitationStatus,'accepted');
    assert.doesNotMatch(JSON.stringify(invitation),/"[^"]*url"\s*:|wa\.me\//i);
    assert.equal(await detail(page),200);
    assert.equal(await follow.count(),0);
    assert.deepEqual(staff.errors,[]);
    await staff.context.close();

    const v=await open(viewer);
    await v.page.goto(url);
    await v.page.getByText('Akun Anda tidak punya izin mengelola undangan pelayanan ini.',{exact:true}).waitFor();
    assert.equal(await detail(v.page),403);
    assert.equal(await link(v.page).count(),0);
    assert.deepEqual(v.errors,[]);
    await v.context.close();
  }finally{await browser.close();}
});

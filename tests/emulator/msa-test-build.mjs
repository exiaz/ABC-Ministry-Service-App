// Local Test Build (passwordless role switcher for Superadmin, Supervisor, Staff, Mentor).
// Run only through local-test-build.mjs (isolated emulator, test-auth-pilot-* namespace, fictional data only).
// Production auth, permissions, and Start MSA.cmd are unchanged: every role signs in through real server endpoints with ephemeral in-memory passwords.
import {randomUUID,randomBytes} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';

const id=randomUUID();
const ports=JSON.parse(process.env.ABC_TEST_BUILD_PORTS||'{"helper":4370,"api":4375,"mentor":4376,"portal":4377}');
const apiOrigin='http://127.0.0.1:'+ports.api;
const mentorOrigin='http://127.0.0.1:'+ports.mentor;
const portalOrigin='http://127.0.0.1:'+ports.portal;
const helperOrigin='http://127.0.0.1:'+ports.helper;

const FLAGS={
  ABC_ROSTER_ADAPTER:'firestore-emulator',
  ABC_ADMIN_AUTH_MODE:'firebase-auth-emulator',
  ABC_FIREBASE_PROJECT_ID:'demo-abc-attendance',
  GCLOUD_PROJECT:'demo-abc-attendance',
  GOOGLE_CLOUD_PROJECT:'demo-abc-attendance',
  ABC_FIRESTORE_NAMESPACE:'test-auth-pilot-'+id,
  ABC_ADMIN_UIDS:JSON.stringify(['pilot-reviewer-'+id]),
  ABC_ROSTER_PORT:String(ports.api),
  ABC_ADMIN_PORT:String(ports.portal),
  ABC_MENTOR_PORT:String(ports.mentor),
  ABC_API_ORIGIN:apiOrigin,
  ABC_MENTOR_ORIGIN:mentorOrigin,
  ABC_MSA_A1:'1',ABC_MSA_USERNAME_PILOT:'1',ABC_MSA_A2_2:'1',ABC_MSA_A2_3:'1',
  ABC_MSA_A2_4A:'1',ABC_MSA_A2_4B:'1',ABC_MSA_A2_4C:'1',
  ABC_MSA_STAGE8:'1',ABC_MSA_STAGE9A:'1',ABC_MSA_STAGE9B1:'1',ABC_MSA_STAGE9B2:'1',ABC_MSA_EVENT_CONTENT_TYPE:'1',
  ABC_MSA_VISUAL_V1A:'1',ABC_MSA_SESSION_1A:'1',
  ABC_MSA_AUTHZ:'1',ABC_MSA_AUTHZ_M3:'1',ABC_MSA_ROLES:'1',
  ABC_MSA_INVENTORY_LOCATIONS:'1',ABC_MSA_INVENTORY_ITEMS:'1',ABC_MSA_INVENTORY_STOCK:'1',
  ABC_MSA_INVENTORY_TRANSFERS:'1',ABC_MSA_INVENTORY_COUNTS:'1',ABC_MSA_INVENTORY_LOANS:'1',
  ABC_MSA_INVENTORY_CUSTODIAN:'1',ABC_MSA_INVENTORY_UNITS:'1',ABC_MSA_INVENTORY_DONORS:'1',
  ABC_MSA_INVENTORY_FUNDING:'1',ABC_MSA_INVENTORY_REPORTS:'1',
  ABC_MSA_FINANCE_RECEIPTS:'1',ABC_MSA_FINANCE_CASH:'1',ABC_MSA_FINANCE_ENTITIES:'1',
  ABC_MSA_OFFICE_ATTENDANCE:'1',ABC_MSA_ORG_REPORTS:'1',ABC_MSA_XLSX:'1',ABC_MSA_TEMPLATES:'1',
};
Object.assign(process.env,FLAGS);

const {initializeApp,deleteApp}=await import('firebase-admin/app');
const {getAuth}=await import('firebase-admin/auth');
const {createFirestoreEmulatorRepositories}=await import('../../backend/firestore-emulator.mjs');
const {createLocalAdminAuthentication}=await import('../../backend/admin-auth.mjs');
const {createRosterServer}=await import('../../backend/server.mjs');
const {createAdminServer}=await import('../../admin-server.mjs');
const {createPrototypeServer}=await import('../../server.mjs');
const {wrapPilotServer}=await import('../../local-auth-pilot-ui.mjs');
const {preparePilot,PILOT_USERNAME}=await import('../../local-auth-pilot.mjs');
const {listen,closeDemoServers}=await import('../../local-demo.mjs');
const {jakartaToday}=await import('../../dates.js');

const ORG_ID='fictional-abc-movement';
const cleanups=[];
const closeAll=async()=>{for(const fn of cleanups.reverse()){try{await fn();}catch{}}};
const pw=()=>randomBytes(24).toString('base64url');
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);

try{
  const context=await createFirestoreEmulatorRepositories();
  cleanups.push(()=>context.close());
  const app=initializeApp({projectId:'demo-abc-attendance'},'test-build-'+id);
  cleanups.push(()=>deleteApp(app));
  const auth=getAuth(app);

  const adminAuthentication=await createLocalAdminAuthentication(context);
  const apiAuthentication=await createLocalAdminAuthentication(context);
  const resources={servers:[],auths:[adminAuthentication,apiAuthentication]};
  cleanups.push(()=>closeDemoServers(resources));

  // 1. Seed base Superadmin (momor1n) + fictional schools/groups/students/events via preparePilot
  const ownerPassword=pw(),picPassword=pw();
  await preparePilot(context,{auth,adminAuthentication,password:ownerPassword,picPassword,check:()=>{}});
  const ownerUid=JSON.parse(process.env.ABC_ADMIN_UIDS)[0];

  // Boot real local servers on fixed non-conflicting test ports
  const options={mentorOrigin,adminOrigin:portalOrigin};
  resources.servers.push(await listen(createRosterServer({...context,adminAuthentication:apiAuthentication,mentorOrigin}),ports.api));
  resources.servers.push(await listen(wrapPilotServer(createAdminServer({adminAuthentication,pairing:context.pairing,portal:true}),{...options,unified:true}),ports.portal));
  resources.servers.push(await listen(wrapPilotServer(createPrototypeServer({mentorMode:true,apiOrigin,visual:adminAuthentication.a1.visual}),{...options,mentor:true,unified:true}),ports.mentor));

  // Helper to call portal API as a specific account
  const portalLogin=async(username,password)=>{
    const r=await fetch(portalOrigin+'/api/portal/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:portalOrigin,'X-MSA-Portal':'1'},body:JSON.stringify({username,password})});
    const cookies=typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():[r.headers.get('set-cookie')].filter(Boolean);
    if(r.status!==200||!cookies.length)throw Error('Login portal gagal untuk '+username+' ('+r.status+')');
    return {cookies,cookie:cookies.map(c=>c.split(';')[0]).join('; ')};
  };
  const ownerSession=await portalLogin(PILOT_USERNAME,ownerPassword);
  const dispatch=async(path,body,session=ownerSession)=>{
    const r=await fetch(portalOrigin+'/api/portal/dispatch'+path,{
      method:body===undefined?'GET':'POST',
      headers:{Origin:portalOrigin,'X-MSA-Portal':'1','X-MSA-Organization':ORG_ID,Cookie:session.cookie,...(body===undefined?{}:{'Content-Type':'application/json'})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})
    });
    const text=await r.text();let data=null;try{data=JSON.parse(text);}catch{}
    if(!r.ok)throw Error('Seed gagal '+path+' ('+r.status+'): '+(data?.error||text));
    return data;
  };
  const apiToken=async(username,password)=>{
    const r=await fetch(apiOrigin+'/api/a1/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});
    const data=await r.json();if(!r.ok)throw Error('API login gagal: '+username);return data.token;
  };
  const ownerApiToken=await apiToken(PILOT_USERNAME,ownerPassword);
  const apiPost=async(path,body,token=ownerApiToken)=>{
    const r=await fetch(apiOrigin+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    const data=await r.json().catch(()=>null);
    if(!r.ok)throw Error('API seed gagal '+path+' ('+r.status+'): '+(data?.error||''));
    return data;
  };

  // Helper to create & approve a fictional account via real registration/review flow
  const primaryScope={schoolId:'s1',groupId:'g1',serviceSessionId:'fictional-a23-current'};
  const proof={method:'in-person',reference:'Pemeriksaan fiktif Mode Uji lokal',confirmed:true};
  const createReviewedAccount=async({username,fullName,category,linkMentor=false})=>{
    const password=pw();
    await apiPost('/api/a2-2/register',{requestId:randomUUID(),fullName,phone:'081234567890',username,password},'');
    const claim=(await context.root.collection('msaUsernames').doc(username).get()).data();
    const uid=claim.uid;
    await apiPost('/api/a2-2/accounts/'+uid+'/review',{expectedRevision:1,requestId:randomUUID(),reason:'Persetujuan akun fiktif Mode Uji',decision:'approve',scope:primaryScope,evidence:proof});
    if(linkMentor){
      await apiPost('/api/a2-2/accounts/'+uid+'/link',{expectedRevision:2,requestId:randomUUID(),reason:'Tautkan Mentor fiktif Mode Uji',mentorId:'fictional-mentor',scope:primaryScope,evidence:proof});
    }
    if(category)await context.root.collection('msaAccounts').doc(uid).update({category});
    const acc=(await context.root.collection('msaAccounts').doc(uid).get()).data();
    return {uid,username,password,fullName,accountRevision:acc.revision,identityRevision:acc.identity?.revision??acc.revision};
  };

  // Grant helper (writes real msaRoleGrants document)
  const grantRole=async(grantId,acc,roleId)=>{
    await context.root.collection('msaRoleGrants').doc(grantId).set({
      id:grantId,uid:acc.uid,roleId,scope:{type:'organization',organizationId:ORG_ID},
      status:'active',revision:1,accountRevision:acc.accountRevision,identityRevision:acc.identityRevision,validFrom:Date.now()-60000
    });
  };

  // 2. Ensure Superadmin has platform-superadmin + org-manager + office + reports access
  const ownerSubject=await context.db.runTransaction(tx=>adminAuthentication.a1.core.authority.subject(tx,ownerUid));
  await context.root.collection('msaRoleGrants').doc('tb-owner-super').set({
    id:'tb-owner-super',uid:ownerUid,roleId:'platform-superadmin',scope:{type:'platform'},
    status:'active',revision:1,accountRevision:ownerSubject.accountRevision,identityRevision:ownerSubject.identityRevision,validFrom:Date.now()-60000
  });
  await grantRole('tb-owner-mgr',{uid:ownerUid,accountRevision:ownerSubject.accountRevision,identityRevision:ownerSubject.identityRevision},'org-manager');

  // 3. Seed Supervisor, Staff, and Mentor accounts
  const supervisor=await createReviewedAccount({username:'supervisor.uji',fullName:'Siti Supervisor Uji',category:'supervisor'});
  await grantRole('tb-sup-role',supervisor,'supervisor');

  const staff=await createReviewedAccount({username:'staf.uji',fullName:'Budi Staf Uji',category:'staff'});
  await grantRole('tb-staff-role',staff,'staff');
  // Custom add-on role so Staff can also test daily Finance receipt submission & Inventory stock view
  await context.root.collection('msaRoles').doc('tb-staff-ops').set({
    id:'tb-staff-ops',label:'Operasional Staf Uji',kind:'custom',status:'active',revision:1,
    allowedScopes:['organization'],
    permissions:['finance:receipts:read','finance:receipts:submit','inventory:locations:read','inventory:items:read','inventory:stock:read']
  });
  await grantRole('tb-staff-ops-grant',staff,'tb-staff-ops');

  const mentor=await createReviewedAccount({username:'mentor.uji',fullName:'Rina Mentor Uji',category:'volunteer',linkMentor:true});
  // One listed Volunteer with a contact, and one account that can still be added.
  const volunteer=await createReviewedAccount({username:'volunteer.uji',fullName:'Dewi Volunteer Uji',category:'volunteer'});
  await grantRole('tb-volunteer-role',volunteer,'volunteer');
  await grantRole('tb-candidate-role',await createReviewedAccount({username:'calon.uji',fullName:'Andi Calon Uji',category:'volunteer'}),'volunteer');

  // 4. Seed rich fictional sample data across modules so every screen is immediately testable
  const body=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Data fiktif awal Mode Uji',confirmed:true,...patch});
  const seedStep=async(label,fn)=>{try{return await fn();}catch(e){console.warn('Catatan seed '+label+':',e.message);return null;}};
  await seedStep('mitra',()=>dispatch('/api/stage9a/organizations/'+ORG_ID+'/partners/tb-partner-1',body({name:'SD Harapan Ceria',kind:'school',area:'Jakarta Barat',status:'active'})));
  await seedStep('cerita',()=>dispatch('/api/stage9a/organizations/'+ORG_ID+'/stories',body({title:'Kelinci yang Jujur',audience:'children',theme:'Kejujuran',durationMinutes:20,format:'Panggung boneka',language:'id',status:'active'})));
  await seedStep('inventaris',async()=>{
    const castle=await dispatch('/api/stage9a/organizations/'+ORG_ID+'/inventory-locations',body({name:'Castle',type:'building',parentId:null,status:'active'}));
    const floor=await dispatch('/api/stage9a/organizations/'+ORG_ID+'/inventory-locations',body({name:'Lantai 1',type:'floor',parentId:castle.id,status:'active'}));
    const room=await dispatch('/api/stage9a/organizations/'+ORG_ID+'/inventory-locations',body({name:'Gudang Boneka',type:'room',parentId:floor.id,status:'active'}));
    const item=await dispatch('/api/stage9a/organizations/'+ORG_ID+'/inventory-items',body({name:'Boneka Tangan Kelinci',category:'Properti',type:'durable',unit:'buah',tracking:'quantity',acquisitionSource:'purchased',status:'active'}));
    await dispatch('/api/stage9a/organizations/'+ORG_ID+'/inventory-stock',body({itemId:item.id,locationId:room.id,direction:'in',quantity:10,acquisitionSource:'purchased'}));
  });
  await seedStep('kas-kecil',()=>dispatch('/api/stage9a/organizations/'+ORG_ID+'/finance-cash',body({name:'Kas Operasional Uji',openingBalance:1000000,legalEntity:'yayasan-abc'})));
  await seedStep('nota',()=>dispatch('/api/stage9a/organizations/'+ORG_ID+'/finance-receipts',body({vendor:'Toko ATK Maju',purchaseDate:jakartaToday(),category:'Perlengkapan',proof:'kept',legalEntity:'yayasan-abc',lines:[{description:'Spidol papan tulis',quantity:4,unitPrice:15000}]})));
  await seedStep('volunteer',async()=>{
    const path='/api/stage9a/organizations/'+ORG_ID+'/volunteers/'+volunteer.uid;
    await dispatch(path,body({status:'active',interests:['Musik'],skills:['Gitar'],preferredChannel:'whatsapp',consent:{contact:true,note:'Setuju dihubungi (fiktif)'}}));
    await dispatch(path+'/contact',body({whatsapp:'+628123450000',email:'volunteer.uji@example.test'}));
  });
  await seedStep('titik-kantor',()=>dispatch('/api/stage9a/organizations/'+ORG_ID+'/office-sites',body({name:'Kantor ABC',latitude:-6.1754,longitude:106.8272,radiusM:150,status:'active'})));
  await seedStep('templat-komunikasi',async()=>{
    await dispatch('/api/stage9a/organizations/'+ORG_ID+'/templates/undangan-pelayanan-ramah',body({
      kind:'communication-template',label:'Undangan ramah (WA / Email)',description:'Ajakan pelayanan ramah untuk semua kanal.',order:1,status:'active',
      config:{channel:'any',subject:'Undangan pelayanan ABC: {pelayanan}',body:'Shalom Kak {nama},\nKami mengundang Kakak melayani di {pelayanan} pada {tanggal} pukul {jam} di {lokasi}.\nMohon konfirmasi kesediaannya ya. Terima kasih!'}
    }));
    await dispatch('/api/stage9a/organizations/'+ORG_ID+'/templates/pengingat-h1-wa',body({
      kind:'communication-template',label:'Pengingat H-1 WhatsApp',description:'Pengingat singkat khusus WhatsApp.',order:2,status:'active',
      config:{channel:'whatsapp',subject:'',body:'Shalom Kak {nama}, pengingat pelayanan {pelayanan} pada {tanggal} pukul {jam} di {lokasi}. Mohon kabari jika ada kendala. Terima kasih!'}
    }));
  });

  // 5. Issue a fresh 1-time Mentor device activation code (and allow 1-click re-issue)
  let mentorActivationCode='';
  const issueMentorCode=async()=>{
    const res=await context.pairing.issueActivation(ownerUid,{grants:[primaryScope],idempotencyKey:randomUUID()},async()=>true);
    mentorActivationCode=res.codes?.[0]?.code??'';
    return mentorActivationCode;
  };
  await issueMentorCode();

  const ACCOUNTS={
    superadmin:{username:PILOT_USERNAME,password:ownerPassword,name:'Superadmin (momor1n)',badge:'Akses penuh',variant:'primary',target:portalOrigin+'/',desc:'Semua modul: Pelayanan, Mitra, Relawan, Inventaris, Keuangan, Absensi kantor, Peran, Akses efektif, Laporan, Perangkat & Akun.'},
    supervisor:{username:supervisor.username,password:supervisor.password,name:supervisor.fullName,badge:'Pengawas operasional',variant:'secondary',target:portalOrigin+'/',desc:'Pelayanan, Mitra, Relawan, Susunan acara, Penugasan, Absensi kantor (tinjau & lokasi), Dasbor kehadiran.'},
    staff:{username:staff.username,password:staff.password,name:staff.fullName,badge:'Operasional harian',variant:'gray',target:portalOrigin+'/',desc:'Absensi kantor, catat nota keuangan, Pelayanan, Mitra, Cerita, Relawan, baca Inventaris (ditolak di modul Superadmin).'},
  };

  // 6. Role Switcher HTTP server (localhost only; passwords never leave this Node process)
  const renderPage=(notice='')=>'<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#ffffff"><meta name="color-scheme" content="light"><title>Mode Uji MSA · Pilih Peran</title><link rel="icon" href="'+portalOrigin+'/icon.svg">'
    +['msa-tokens','msa-components'].map(n=>'<link rel="stylesheet" href="'+portalOrigin+'/ui/'+n+'.css">').join('')
    +'<style>body{margin:0;padding:calc(20px + env(safe-area-inset-top,0px)) 16px calc(32px + env(safe-area-inset-bottom,0px));background:var(--surface-200);color:var(--ink);font:var(--type-body)}main{max-width:600px;margin:0 auto;display:grid;gap:var(--space-4)}h1{font:var(--type-greeting);margin:0}.tb-lead{margin:0;color:var(--ink-muted)}.tb-cards{display:grid;gap:var(--space-3)}.tb-card{display:grid;gap:var(--space-3);padding:var(--space-5);border-radius:var(--radius-xl);background:var(--surface-soft)}.tb-card__head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.tb-card__name{font:var(--type-title);margin:0}.tb-card__desc{margin:0;color:var(--ink-muted);font:var(--type-caption)}.tb-card form{margin:0}.tb-card .ui-btn{width:100%}.tb-card .ui-btn--gray{background:var(--surface-100);border-color:var(--control-border)}.tb-code{display:grid;gap:var(--space-2);padding:var(--space-3) var(--space-4);border-radius:var(--radius-lg);background:var(--surface-100);border:1px solid var(--line)}.tb-code output{font:800 20px/1.3 ui-monospace,Consolas,monospace;letter-spacing:.04em;overflow-wrap:anywhere;user-select:all}.tb-note{margin:0;padding:var(--space-3) var(--space-4);border-radius:var(--radius-lg);background:var(--blue-pale);font:var(--type-caption);font-weight:700}.tb-foot{margin:0;font:var(--type-caption);color:var(--ink-muted)}</style></head>'
    +'<body class="ui-root"><main>'
    +'<div class="ui-banner" role="note"><span class="ui-banner__text">Mode Uji lokal (Build Test) · data fiktif sementara</span></div>'
    +'<header><h1>Pilih peran uji MSA</h1><p class="tb-lead">Ketuk peran untuk langsung masuk tanpa ketik sandi. Sesi &amp; otorisasi tetap diperiksa server secara nyata. Simpan halaman ini untuk ganti peran kapan saja.</p></header>'
    +(notice?'<p class="tb-note" role="status">'+esc(notice)+'</p>':'')
    +'<section class="tb-cards" aria-label="Peran portal">'
    +Object.entries(ACCOUNTS).map(([key,a])=>'<article class="tb-card"><div class="tb-card__head"><h2 class="tb-card__name">'+esc(a.name)+'</h2><span class="ui-badge '+(key==='superadmin'?'ui-badge--draft':'ui-badge--published')+'">'+esc(a.badge)+'</span></div><p class="tb-card__desc">'+esc(a.desc)+'</p><form method="post" action="/masuk/'+key+'"><button type="submit" class="ui-btn ui-btn--'+a.variant+'">Masuk sebagai '+esc(a.name.split(' ')[0])+'</button></form></article>').join('')
    +'<article class="tb-card"><div class="tb-card__head"><h2 class="tb-card__name">'+esc(mentor.fullName)+'</h2><span class="ui-badge ui-badge--published">Halaman Mentor · Absensi</span></div><p class="tb-card__desc">Akun Volunteer terverifikasi &amp; tertaut ke Kelompok Hosea hari ini. Masuk langsung tanpa sandi, lalu tempel kode aktivasi di bawah untuk membuka Absensi.</p>'
    +'<div class="tb-code"><span class="tb-card__desc">Kode aktivasi perangkat (ketuk untuk salin):</span><output>'+esc(mentorActivationCode)+'</output>'
    +'<form method="post" action="/mentor-code"><button type="submit" class="ui-btn ui-btn--gray">Terbitkan kode aktivasi baru</button></form></div>'
    +'<form method="post" action="/masuk/mentor"><button type="submit" class="ui-btn ui-btn--yellow">Masuk sebagai Mentor</button></form></article>'
    +'</section>'
    +'<p class="tb-foot">Portal: '+esc(portalOrigin)+'/ · Mentor: '+esc(mentorOrigin)+'/mentor-account.html · Tutup dengan Enter atau Ctrl+C di jendela Mode Uji.</p>'
    +'</main></body></html>';

  const helper=createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,helperOrigin);
      if(['GET','HEAD'].includes(req.method)&&url.pathname==='/'){
        const notice=url.searchParams.get('notice')||'';
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline' "+portalOrigin+"; font-src "+portalOrigin+"; img-src "+portalOrigin+"; form-action 'self' "+portalOrigin+" "+mentorOrigin+"; base-uri 'none'; frame-ancestors 'none'"});
        return res.end(req.method==='HEAD'?undefined:renderPage(notice));
      }
      if(req.method==='POST'&&req.headers.origin===helperOrigin&&url.pathname==='/mentor-code'){
        await issueMentorCode();
        res.writeHead(303,{Location:'/?notice='+encodeURIComponent('Kode aktivasi Mentor baru sudah diterbitkan.'),'Cache-Control':'no-store'});
        return res.end();
      }
      const key=/^\/masuk\/(superadmin|supervisor|staff|mentor)$/.exec(url.pathname)?.[1];
      if(req.method!=='POST'||!key||req.headers.origin!==helperOrigin){res.writeHead(404);return res.end();}
      if(key==='mentor'){
        const r=await fetch(apiOrigin+'/api/mentor-session/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:mentorOrigin,'X-MSA-Mentor-Session':'1'},body:JSON.stringify({username:mentor.username,password:mentor.password,persistent:true})});
        const cookies=typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():[r.headers.get('set-cookie')].filter(Boolean);
        if(r.status!==200||!cookies.length){res.writeHead(502,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Login Mentor uji gagal ('+r.status+').');}
        res.writeHead(303,{'Set-Cookie':cookies.length===1?cookies[0]:cookies,Location:mentorOrigin+'/mentor-account.html','Cache-Control':'no-store'});
        return res.end();
      }
      const acc=ACCOUNTS[key];
      const {cookies}=await portalLogin(acc.username,acc.password);
      res.writeHead(303,{'Set-Cookie':cookies.length===1?cookies[0]:cookies,Location:acc.target,'Cache-Control':'no-store'});
      return res.end();
    }catch(err){
      res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'});
      res.end('Gagal memproses login uji: '+(err?.message||'galat internal'));
    }
  });
  await listen(helper,ports.helper);
  cleanups.push(()=>new Promise(resolve=>{helper.close(resolve);helper.closeAllConnections();}));

  console.log('\n3/3 · Mode Uji MSA siap! Semua data fiktif dan hilang saat ditutup.');
  console.log('Halaman Pilih Peran : '+helperOrigin+'/');
  console.log('Portal MSA          : '+portalOrigin+'/');
  console.log('Halaman Mentor      : '+mentorOrigin+'/mentor-account.html');
  if(process.env.ABC_TEST_BUILD_ADB==='1')console.log('Android (ADB)       : Buka '+helperOrigin+'/ langsung di Chrome HP.');
  console.log('Kode aktivasi Mentor: '+mentorActivationCode+'\n');

  if(process.platform==='win32'&&process.env.ABC_DEMO_NO_OPEN!=='1'){
    spawn('rundll32.exe',['url.dll,FileProtocolHandler',helperOrigin+'/'],{windowsHide:true,stdio:'ignore'}).on('error',()=>{});
  }

  const rl=createInterface({input:process.stdin,output:process.stdout});
  const abort=new AbortController();
  const stopWait=()=>abort.abort();
  process.once('SIGINT',stopWait);process.once('SIGTERM',stopWait);
  try{await rl.question('Tekan Enter untuk menutup Mode Uji MSA… ',{signal:abort.signal});}
  catch(error){if(error?.name!=='AbortError'&&error?.code!=='ERR_USE_AFTER_CLOSE')throw error;}
  finally{process.removeListener('SIGINT',stopWait);process.removeListener('SIGTERM',stopWait);rl.close();}
}finally{
  await closeAll();
}

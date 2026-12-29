import http from 'node:http';
import {registerLocalService} from './local-service.mjs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLocalAdminAuthentication} from './backend/admin-auth.mjs';
import {createRosterServer} from './backend/server.mjs';
import {requireAdminOrigin} from './backend/admin-session-http.mjs';
import {createConfiguredRepositories} from './backend/configured-repositories.mjs';
import {createPortalSessions} from './backend/msa-portal-session.mjs';
import {visualPublicRoute} from './backend/msa-visual-public.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const assets=new Map([['/admin-client.js','admin-client.js'],['/assets/abc-movement-logo.png','assets/abc-movement-logo.png'],['/icon.svg','icon.svg']]);
assets.set('/admin-devices.js','admin-devices.js');
assets.set('/admin-activation.js','admin-activation.js');
assets.set('/admin-accounts.js','admin-accounts.js');
assets.set('/admin-calendar.js','admin-calendar.js');
assets.set('/admin-backup.js','admin-backup.js');
assets.set('/msa-users.html','msa-users.html');
assets.set('/msa-users.js','msa-users.js');
assets.set('/msa-devices.html','msa-devices.html');
assets.set('/msa-devices.js','msa-devices.js');
assets.set('/msa-accounts.html','msa-accounts.html');
assets.set('/msa-accounts.js','msa-accounts.js');
for(const file of ['msa-dashboard.html','msa-dashboard.js','ui/msa-charts.js','msa-access.html','msa-access.js','msa-roles.html','msa-roles.js','ui/msa-roles.css','msa-appearance.html','msa-appearance.js','msa-appearance-runtime.js','ui/msa-appearance.css','msa-templates.html','msa-templates.js','ui/msa-templates.css','msa-partners.html','msa-partners.js','msa-stories.html','msa-stories.js','msa-import.html','msa-import.js','ui/msa-import.css','msa-recap.html','msa-recap.js','ui/msa-recap.css','msa-volunteers.html','msa-volunteers.js','ui/msa-volunteers.css','msa-invitations.html','msa-invitations.js','ui/msa-invitations.css','msa-rundown.html','msa-rundown.js','rundown-sheet.js','ui/msa-rundown.css','msa-rundown-field.html','msa-rundown-field.js','ui/msa-rundown-field.css','msa-partner-kinds.html','msa-partner-kinds.js','ui/msa-partners.css','msa-assignments.html','msa-assignments.js','ui/msa-assignments.css','msa-inventory.html','msa-inventory.js','ui/msa-inventory.css','msa-finance.html','msa-finance.js','msa-office.html','msa-reports.html','msa-reports.js','xlsx.js','ui/msa-reports.css','msa-office.js','ui/msa-finance.css'])assets.set('/'+file,file);
assets.set('/msa-brand.js','msa-brand.js');
// P7 (user approval 17 Dec 2026): QR encoder for printed unit tags, served from the installed package.
assets.set('/vendor/qrcode.mjs','node_modules/qrcode-generator/dist/qrcode.mjs');
assets.set('/assets/msa-auth-documentation.png','assets/msa-auth-documentation.png');
for(const file of ['msa-visual.js','msa-visual.css','msa-visual.json','assets/msa-visual-default.jpg','assets/msa-visual-welcome.jpg','assets/msa-visual-auth.jpg','assets/msa-visual-dashboard.jpg','assets/msa-visual-program.jpg','assets/msa-visual-campaign.jpg'])assets.set('/'+file,file);
assets.set('/username-login.js','username-login.js');
assets.set('/msa-session.js','msa-session.js');
assets.set('/msa-shell.css','msa-shell.css');
for(const file of ['register.html','identity-review.html','msa-registration-ui.js','msa-intake.css'])assets.set('/'+file,file);
for(const file of ['account-devices-ui.js','account-devices.css'])assets.set('/'+file,file);
for(const file of ['account-recovery.html','account-recovery.js','migration-readiness.html','migration-readiness.js','msa-core.html','msa-core.js','msa-events.html','msa-events.js'])assets.set('/'+file,file);
for(const file of ['ui/msa-tokens.css','ui/msa-components.css','ui/msa-admin.css','ui/msa-auth.css','assets/fonts/baloo2-latin.woff2','assets/fonts/nunito-sans-latin.woff2','assets/icons/ui-sprite.svg'])assets.set('/'+file,file);
// Galeri komponen hanya untuk lokal dan hanya bila ABC_MSA_UI_GALLERY=1.
if(process.env.ABC_MSA_UI_GALLERY==='1')for(const file of ['ui-gallery.html','ui/ui-gallery.css','ui/ui-gallery.js'])assets.set('/'+file,file);
for(const file of ['visual-studio.html','visual-studio.js','visual-studio.css','visual-image-client.js'])assets.set('/'+file,file);
const apiPaths=new Set(['/api/admin/login','/api/admin/logout','/api/admin/session','/api/admin/pairing-context','/api/admin/pairing-codes','/api/admin/activation-codes','/api/admin/devices','/api/admin/service-sessions']);
apiPaths.add('/api/admin/backup-assignments');
// Same-origin admin shell + existing protected API handler/context. No CORS,
// demo assets/database or public administrative dispatch here. The launcher may
// explicitly opt into the process-local portal cookie adapter below.
export function createAdminServer({adminAuthentication,pairing,portal=false}){
  if(portal&&(!adminAuthentication?.a1||!process.env.ABC_FIRESTORE_NAMESPACE?.startsWith('test-auth-pilot-')))throw Error('Portal hanya untuk launcher emulator fiktif.');
  const sessions=portal?createPortalSessions(adminAuthentication):null;
  const api=createRosterServer({adminAuthentication,pairing,adminLoginEnabled:true});
  const server=http.createServer(async(req,res)=>{
    const send=(status,message)=>{res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(message);};
    try{
      requireAdminOrigin(req);
      let url=new URL(req.url,'http://127.0.0.1');
      if(await visualPublicRoute(req,res,url,adminAuthentication?.a1?.visual))return;
      // 5C Appearance Editor: read-only published tokens & branding copy (never exposes drafts or audit).
      if(url.pathname==='/appearance/published'){
        if(!['GET','HEAD'].includes(req.method)||url.search||!adminAuthentication?.a1?.appearance){send(404,'Tidak ditemukan.');return;}
        const pub=await adminAuthentication.a1.appearance.publicRead().catch(()=>null);
        if(!pub){send(404,'Tidak ditemukan.');return;}
        const body=Buffer.from(JSON.stringify(pub));
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"});
        res.end(req.method==='HEAD'?undefined:body);return;
      }
      // Static page sources contain no private data; the editor renders them in
      // a script-free sandbox and obtains private media only through its API.
      if(url.pathname.startsWith('/visual-preview-source/')){
        const sources={welcome:'msa-portal.html',registration:'register.html',login:'mentor-account.html',dashboard:'mentor-account.html'};
        const slot=url.pathname.slice('/visual-preview-source/'.length),source=Object.hasOwn(sources,slot)?sources[slot]:null;
        if(!portal||!adminAuthentication?.a1?.visual||!source||url.search||req.method!=='GET'){send(404,'Tidak ditemukan.');return;}
        adminAuthentication.a1.visual.enabled();
        let content=await readFile(path.join(root,source),'utf8');
        if(source==='mentor-account.html'&&process.env.ABC_MSA_SESSION_1A==='1')content=content.replace('<!--MENTOR_SESSION_OPTION-->','<label id="account-remember-option" class="account-remember"><input id="account-remember" type="checkbox" aria-describedby="account-remember-help"> Tetap masuk di perangkat ini</label><p id="account-remember-help" class="muted">Jangan pilih di perangkat bersama; sesi sementara berlaku maksimal 30 menit.</p>');
        if(source==='mentor-account.html'&&process.env.ABC_MSA_A2_4B==='1'&&process.env.ABC_MSA_A2_4A==='1')content=content.replace('</form>','</form><p><a class="btn" href="/account-recovery.html">Lupa kata sandi?</a></p>');
        res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(content);return;
      }
      if(sessions&&url.pathname.startsWith('/api/')){
        // Public onboarding/recovery stays separately testable without a session.
        if(await sessions.handle(req,res,url))return;
        url=new URL(req.url,'http://127.0.0.1');
      }
      if(['/migration-readiness.html','/migration-readiness.js'].includes(url.pathname)){if(!adminAuthentication?.a1?.migration){send(404,'Tidak ditemukan.');return;}adminAuthentication.a1.migration.enabled();}
      if(['/visual-studio.html','/visual-studio.js','/visual-studio.css','/visual-image-client.js'].includes(url.pathname)){if(!portal||!adminAuthentication?.a1?.visual){send(404,'Tidak ditemukan.');return;}adminAuthentication.a1.visual.enabled();}
      if(url.pathname==='/mentor-account.css'){if(!portal||!adminAuthentication?.a1?.visual){send(404,'Tidak ditemukan.');return;}adminAuthentication.a1.visual.enabled();}
      if(['/msa-core.html','/msa-core.js'].includes(url.pathname)){if(!adminAuthentication?.a1?.core){send(404,'Tidak ditemukan.');return;}adminAuthentication.a1.core.enabled();}
      if(['/msa-events.html','/msa-events.js'].includes(url.pathname)){if(!adminAuthentication?.a1?.events){send(404,'Tidak ditemukan.');return;}adminAuthentication.a1.events.enabled();}
      if(['/account-recovery.html','/account-recovery.js'].includes(url.pathname)){
        if(!adminAuthentication?.a1?.recovery){send(404,'Tidak ditemukan.');return;}adminAuthentication.a1.recovery.enabled();
      }
      if(['/register.html','/identity-review.html','/msa-registration-ui.js','/msa-intake.css','/account-devices-ui.js','/account-devices.css'].includes(url.pathname)){
        if(!adminAuthentication?.a1?.registration||url.search||!['GET','HEAD'].includes(req.method)){send(404,'Tidak ditemukan.');return;}
        adminAuthentication.a1.registration.enabled();
      }
      if(url.pathname.startsWith('/api/a1/')||url.pathname.startsWith('/api/a2-2/')||url.pathname.startsWith('/api/a2-4/')||url.pathname.startsWith('/api/a2-4b/')||url.pathname.startsWith('/api/a2-4c/')||url.pathname.startsWith('/api/stage8/')||url.pathname.startsWith('/api/stage9a/')||url.pathname.startsWith('/api/stage9b1/')||url.pathname.startsWith('/api/stage9b2/')||url.pathname.startsWith('/api/visual/')){api.emit('request',req,res);return;}
      if(['/msa-users.html','/msa-users.js'].includes(url.pathname)){
        if(!adminAuthentication?.a1||url.search||!['GET','HEAD'].includes(req.method)){send(404,'Tidak ditemukan.');return;}
      }
      if(apiPaths.has(url.pathname)||/^\/api\/admin\/backup-assignments\/[a-f0-9]{64}\/close$/.test(url.pathname)||/^\/api\/admin\/accounts(?:\/[A-Za-z0-9_-]{1,128})?$/.test(url.pathname)||/^\/api\/admin\/devices\/[A-Za-z0-9_-]{1,128}(?:\/revoke)?$/.test(url.pathname)||/^\/api\/admin\/pairing-codes\/[a-f0-9]{64}\/revoke$/.test(url.pathname)){api.emit('request',req,res);return;}
      if(!['GET','HEAD'].includes(req.method)){send(405,'Metode tidak diizinkan.');return;}
      const portalAssets=new Set(['msa-portal.html','msa-portal.js','msa-session.js']);
      const candidate=url.pathname==='/'?'msa-portal.html':url.pathname.slice(1);
      const file=url.pathname==='/mentor-account.css'?'mentor-account.css':portal&&portalAssets.has(candidate)?candidate:assets.get(url.pathname);
      // Rundown pages take ?org=&event= ids read only by the page script; every API call is still authorized per request.
      if(!file||url.search&&!['/msa-rundown.html','/msa-rundown-field.html','/msa-invitations.html'].includes(url.pathname)){send(404,'Tidak ditemukan.');return;}
      let content;try{content=await readFile(path.join(root,file));}catch(e){if(e.code==='ENOENT'){send(404,'Tidak ditemukan.');return;}throw e;}
      if(portal&&file.endsWith('.html'))content=content.toString().replace(/<body\b/, '<body data-msa-portal="true"');
      if(portal&&file.endsWith('.html')&&file!=='msa-portal.html')content=content.toString().replace('</head>','<link rel="stylesheet" href="/msa-shell.css"></head>');
      if(portal&&file.endsWith('.html'))content=content.toString().replace('</head>','<style>body[data-msa-portal] :is(#core-login,#event-login,#msa-login,#review-login,#migration-login,#recovery-login){display:none!important}</style></head>');
      if(portal&&file.endsWith('.html')&&file!=='msa-portal.html')content=content.toString().replace('</main>','<p><a class="btn" href="/">Beranda MSA</a></p></main>');
      if(file==='account-recovery.html')content=content.toString('utf8').replace('__RECOVERY_API__','');
      if(adminAuthentication?.a1?.recovery&&['identity-review.html','msa-users.html'].includes(file))content=content.toString('utf8').replace('</main>','<p><a class="btn" href="/account-recovery.html">Tinjau pemulihan akun</a></p></main>');
      const type=file.endsWith('.html')?'text/html; charset=utf-8':/\.m?js$/.test(file)?'text/javascript; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.woff2')?'font/woff2':file.endsWith('.png')?'image/png':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.json')?'application/json; charset=utf-8':'image/svg+xml';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-ABC-Mode':'authenticated-admin-emulator','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; "+(file==='visual-studio.html'?"img-src 'self' blob:; ":file==='msa-office.html'?"img-src 'self' https://tile.openstreetmap.org; ":'')+"script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
      res.end(req.method==='HEAD'?undefined:content);
    }catch(e){send(e.status??500,e.status===403?'Origin admin tidak diizinkan.':'Halaman admin tidak dapat dibuka.');}
  });
  if(sessions)server.once('close',()=>sessions.close());
  return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let adminAuthentication,adapters,server,lifecycle;
  try{
    const port=Number(process.env.ABC_ADMIN_PORT||4177);
    if(!Number.isSafeInteger(port)||port<1||port>65535||[4173,4175,4176].includes(port))throw Error();
    adapters=await createConfiguredRepositories();
    adminAuthentication=await createLocalAdminAuthentication(adapters);
    server=createAdminServer({adminAuthentication,pairing:adapters.pairing});
    const stop=async()=>{await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await adapters.close();await adminAuthentication.close();await lifecycle?.close();process.exit(0);};
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
    lifecycle=await registerLocalService(server,{role:'admin',stop});
    console.log(`Admin emulator lokal: http://127.0.0.1:${port}`);
  }catch{server?.close();await adapters?.close();await adminAuthentication?.close();console.error('Admin tidak dimulai: konfigurasi atau emulator tidak tersedia.');process.exitCode=1;}
}

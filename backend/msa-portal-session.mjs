import {randomBytes,createHash} from 'node:crypto';
import {requireAdminOrigin} from './admin-session-http.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const lifetime=30*60*1000;

// Opt-in, process-local loopback session adapter. The existing authentication
// context remains the sole authority; no bearer is returned to the browser.
export function createPortalSessions(authentication,{now=Date.now}={}){
  const sessions=new Map();
  const cookieName=req=>'msa_session_'+req.socket.localPort;
  const cookie=(req,res,value)=>res.setHeader('Set-Cookie',`${cookieName(req)}=${value}; Path=/api/portal/; HttpOnly; SameSite=Strict; Max-Age=${value?1800:0}`);
  const revoke=s=>{authentication.revoke(s.token);};
  function prune(){for(const [key,s] of sessions)if(s.expiresAt<=now()){revoke(s);sessions.delete(key);}}
  function guard(req){
    requireAdminOrigin(req);
    if(req.headers['x-msa-portal']!=='1'||'authorization' in req.headers||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'||!['GET','HEAD'].includes(req.method)&&req.headers.origin!=='http://'+req.headers.host)fail(403,'Permintaan sesi harus berasal dari portal MSA ini.');
  }
  function entry(req){
    prune();const values=(req.headers.cookie??'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(cookieName(req)+'='));
    const value=values.length===1?values[0].slice(cookieName(req).length+1):'';
    const key=/^[A-Za-z0-9_-]{43}$/.test(value)?digest(value):'';
    return {key,s:sessions.get(key)};
  }
  async function actor(s){
    const p=await authentication.a1.authorize('Bearer '+s.token);
    const legacy=await authentication.authorize('Bearer '+s.token);
    // Match msaRoute's trusted actor contract for legacy username sessions.
    const principal=legacy.kind==='ok'?{...p,kind:'legacy',uid:legacy.uid,revision:legacy.revision}:p;
    return {...principal,check:async()=>{try{const current=await authentication.a1.authorize('Bearer '+s.token);if(current.uid!==p.uid||current.revision!==p.revision)return false;if(principal.kind==='legacy'){const fresh=await authentication.authorize('Bearer '+s.token);return fresh.kind==='ok'&&fresh.uid===principal.uid&&fresh.revision===principal.revision;}return true;}catch{return false;}}};
  }
  async function describe(s){
    const a=await actor(s),a1=authentication.a1;
    // The read-only menu probes share one session verification per request (each module re-checks in every
    // transaction). The final a.check() and profile() below still verify afresh, so a session revoked mid-request gets 401.
    let verified;const probeActor={...a,check:()=>verified??=a.check()};
    // Independent reads share only this request's actor. Preserve menu order regardless of completion order.
    const probe=async(fn,module)=>{try{if(await fn()!==false)return module;}catch(e){if(![401,403].includes(e.status))throw e;}};
    const authz=process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_FIRESTORE_NAMESPACE?.startsWith('test-'),access=authz&&!!a1.access?.enabled();
    // The organization profile, the legacy role and the menu probes are independent reads: run them together.
    const [found,legacy,context]=await Promise.all([Promise.all([
      a1.events&&probe(async()=>{const r=await a1.events.catalog(probeActor);return !!r.organizations.length;},{href:'/msa-events.html',label:'Beranda pelayanan & kalender'}),
      a1.core&&probe(async()=>{const r=await a1.core.catalog(probeActor);return r.platform||!!r.organizations.length;},{href:'/msa-core.html',label:'Organisasi, program & keanggotaan'}),
      probe(()=>a1.accounts.list(probeActor,{}),{href:'/msa-users.html',label:'Pengguna & izin akun'}),
      a1.registration&&probe(async()=>{const r=await a1.registration.queue(probeActor);return r.superadmin||!!r.accounts.length;},{href:'/identity-review.html',label:'Tinjau identitas & perangkat akun'}),
      a1.recovery&&probe(async()=>{const r=await a1.recovery.queue(probeActor);return r.superadmin||!!r.requests.length;},{href:'/account-recovery.html',label:'Tinjau pemulihan akun'}),
      a1.migration&&probe(()=>a1.migration.inspect(probeActor),{href:'/migration-readiness.html',label:'Kesiapan migrasi (baca saja)'}),
      a1.visual&&probe(()=>a1.visual.authorize(probeActor),{href:'/visual-studio.html',label:'Visual Studio'}),
      a1.attendanceSummary?.canRead&&probe(()=>a1.attendanceSummary.canRead(probeActor),{href:'/msa-dashboard.html',label:'Dasbor kehadiran'}),
    ]),authentication.authorize('Bearer '+s.token),access?a1.access.profile(a).catch(error=>({error})):null]);
    const modules=found.filter(Boolean);
    if(legacy.kind==='ok')modules.push({href:'/msa-devices.html',label:'Perangkat & kode'});
    if(legacy.kind==='ok'&&legacy.role==='superadmin')modules.push({href:'/msa-accounts.html',label:'Akun Admin'});
    if(!await a.check())fail(401,'Sesi berakhir. Masuk kembali.');
    if(authz){
      // A profile error is reported only after the fresh session check above, so a revoked session still gets 401.
      if(!access)fail(503,'Konteks organisasi belum tersedia.');
      if(context.error)throw context.error;
      return {uid:a.uid,username:a.username??a.profile?.username??s.username,fullName:a.profile?.fullName,...context,modules,expiresAt:s.expiresAt};
    }
    return {uid:a.uid,username:a.username??a.profile?.username??s.username,fullName:a.profile?.fullName,role:legacy.kind==='ok'?legacy.role:'volunteer',modules,expiresAt:s.expiresAt};
  }
  async function json(req,limit=4096){
    if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))fail(400,'Permintaan harus berupa JSON.');
    let size=0;const chunks=[];req.setTimeout(5000,()=>req.destroy());
    try{for await(const chunk of req.iterator({destroyOnReturn:false})){size+=chunk.length;if(size>limit){req.resume();fail(413,'Permintaan terlalu besar.');}chunks.push(chunk);}}finally{req.setTimeout(0);}
    let value;try{value=JSON.parse(Buffer.concat(chunks).toString());}catch{fail(400,'JSON tidak valid.');}
    if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'Data tidak valid.');return value;
  }
  return {
    async handle(req,res,url){
      const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
      const dispatch=url.pathname.startsWith('/api/portal/dispatch/api/');
      if(dispatch)url=new URL(req.url.slice('/api/portal/dispatch'.length),'http://127.0.0.1');
      const portal=!dispatch&&url.pathname.startsWith('/api/portal/');
      if(!portal&&req.headers['x-msa-portal']!=='1')return false;
      try{
        guard(req);const {key,s}=entry(req);
        if(portal){
          if(url.pathname.startsWith('/api/portal/access/')&&process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_FIRESTORE_NAMESPACE?.startsWith('test-')){
            if(!s)fail(401,'Sesi berakhir. Masuk kembali.');
            const a=await actor(s),access=authentication.a1.access;
            if(!access?.enabled())fail(503,'Inspektor akses uji tidak aktif.');
            const simMatch=/^\/api\/portal\/access\/accounts\/([A-Za-z0-9_-]{1,128})\/organizations\/([A-Za-z0-9_-]{1,128})\/simulate$/.exec(url.pathname);
            if(simMatch){
              if(req.method!=='POST')fail(405,'Metode sesi tidak diizinkan.');
              if(url.search)fail(400,'Parameter simulasi tidak diizinkan.');
              send(200,await access.simulate(a,simMatch[1],simMatch[2],await json(req,8192)));return true;
            }
            if(req.method!=='GET')fail(405,'Metode sesi tidak diizinkan.');
            const match=/^\/api\/portal\/access\/accounts\/([A-Za-z0-9_-]{1,128})\/organizations\/([A-Za-z0-9_-]{1,128})$/.exec(url.pathname);
            if(url.pathname==='/api/portal/access/accounts'){
              if([...url.searchParams.keys()].some(k=>!['q','category'].includes(k))||['q','category'].some(k=>url.searchParams.getAll(k).length>1))fail(400,'Filter akun tidak valid.');
              send(200,await access.search(a,{q:url.searchParams.get('q')??'',category:url.searchParams.get('category')??''}));return true;
            }
            if(match&&!url.search){send(200,await access.inspect(a,match[1],match[2]));return true;}
            fail(405,'Metode sesi tidak diizinkan.');
          }
          if(url.pathname==='/api/portal/roles'||url.pathname.startsWith('/api/portal/roles/')){
            // R10 + 5B-1 role editor & per-account grants/restrictions. The service gates the flag, M3 and absolute Superadmin.
            if(!s)fail(401,'Sesi berakhir. Masuk kembali.');
            const roles=authentication.a1.roles;if(!roles)fail(503,'Editor peran uji tidak aktif.');
            const a=await actor(s);
            // Accounts routes come BEFORE :roleId (and 'accounts' is reserved in msa-roles.mjs).
            if(url.pathname==='/api/portal/roles/accounts'){
              if(req.method!=='GET')fail(405,'Metode peran tidak diizinkan.');
              if([...url.searchParams.keys()].some(k=>!['q','category'].includes(k))||['q','category'].some(k=>url.searchParams.getAll(k).length>1))fail(400,'Filter akun tidak valid.');
              send(200,await roles.searchAccounts(a,{q:url.searchParams.get('q')??'',category:url.searchParams.get('category')??''}));return true;
            }
            if(url.search)fail(400,'Parameter peran tidak diizinkan.');
            const accMatch=/^\/api\/portal\/roles\/accounts\/([A-Za-z0-9_-]{1,128})(?:\/(grants|restrictions))?$/.exec(url.pathname);
            if(accMatch){
              const [,uid,sub]=accMatch;
              if(!sub&&req.method==='GET'){send(200,await roles.accountDetail(a,uid));return true;}
              if(sub==='grants'&&req.method==='POST'){const value=await json(req,8192);try{send(200,await roles.saveGrant(a,uid,value));}finally{value.password='';}return true;}
              if(sub==='restrictions'&&req.method==='POST'){const value=await json(req,8192);try{send(200,await roles.saveRestriction(a,uid,value));}finally{value.password='';}return true;}
              fail(405,'Metode peran tidak diizinkan.');
            }
            const match=/^\/api\/portal\/roles\/([a-z][a-z0-9-]{2,47})$/.exec(url.pathname);
            if(url.pathname==='/api/portal/roles'&&req.method==='GET'){send(200,await roles.list(a));return true;}
            if(match&&req.method==='GET'){send(200,await roles.detail(a,match[1]));return true;}
            if(match&&req.method==='POST'){const value=await json(req,8192);try{send(200,await roles.save(a,match[1],value));}finally{value.password='';}return true;}
            fail(405,'Metode peran tidak diizinkan.');
          }
          if(url.pathname==='/api/portal/appearance'||url.pathname.startsWith('/api/portal/appearance/')){
            // 5C Appearance Editor (system:appearance:manage, flag ABC_MSA_APPEARANCE=1 + M3).
            if(!s)fail(401,'Sesi berakhir. Masuk kembali.');
            const appearance=authentication.a1.appearance;if(!appearance)fail(503,'Editor tampilan uji tidak aktif.');
            if(url.search)fail(400,'Parameter tampilan tidak diizinkan.');
            const a=await actor(s);
            if(url.pathname==='/api/portal/appearance'&&req.method==='GET'){send(200,await appearance.status(a));return true;}
            if(req.method==='POST'){
              const sub=url.pathname.slice('/api/portal/appearance/'.length);
              if(sub==='draft'){send(200,await appearance.saveDraft(a,await json(req,8192)));return true;}
              if(sub==='publish'){send(200,await appearance.publish(a,await json(req,8192)));return true;}
              if(sub==='restore'){send(200,await appearance.restoreDefault(a,await json(req,8192)));return true;}
              if(sub==='revert'){send(200,await appearance.revert(a,await json(req,8192)));return true;}
            }
            fail(405,'Metode tampilan tidak diizinkan.');
          }
          if(url.search)fail(400,'Parameter sesi tidak diizinkan.');
          if(url.pathname==='/api/portal/login'&&req.method==='POST'){
            const value=await json(req);if(Object.keys(value).some(k=>!['username','password'].includes(k)))fail(400,'Parameter login tidak valid.');
            if(s){revoke(s);sessions.delete(key);}cookie(req,res,'');
            let result;try{result=await authentication.a1.login(value);}finally{value.password='';}
            prune();if(sessions.size>=1000){authentication.revoke(result.token);fail(503,'Batas sesi lokal tercapai.');}
            const session={token:result.token,username:value.username,expiresAt:now()+lifetime};
            try{const profile=await describe(session),handle=randomBytes(32).toString('base64url');sessions.set(digest(handle),session);cookie(req,res,handle);send(200,profile);}catch(e){revoke(session);throw e;}return true;
          }
          if(url.pathname==='/api/portal/logout'&&req.method==='POST'){
            if(Object.keys(await json(req)).length)fail(400,'Parameter keluar tidak valid.');
            if(s){revoke(s);sessions.delete(key);}cookie(req,res,'');send(200,{signedOut:true});return true;
          }
          if(url.pathname==='/api/portal/session'&&req.method==='GET'){
            if(!s)fail(401,'Sesi berakhir. Masuk kembali.');send(200,await describe(s));return true;
          }
          fail(405,'Metode sesi tidak diizinkan.');
        }
        // Only same-origin management APIs may consume this cookie. Mentor
        // device authorization and public intake keep their own boundaries.
        if(!dispatch||!/^\/api\/(?:admin|a1|a2-2|a2-4|a2-4b|a2-4c|stage8|stage9a|stage9b1|stage9b2|visual)\//.test(url.pathname))fail(403,'Modul tidak termasuk sesi portal.');
        if(['/api/a1/login','/api/admin/login'].includes(url.pathname))fail(403,'Gunakan login portal MSA.');
        if(!s)fail(401,'Sesi berakhir. Masuk kembali.');const a=await actor(s);
        if(process.env.ABC_MSA_AUTHZ==='1'&&process.env.ABC_FIRESTORE_NAMESPACE?.startsWith('test-')&&req.headers['x-msa-organization']!==undefined){
          if(!authentication.a1.access?.enabled())fail(503,'Konteks organisasi belum tersedia.');
          await authentication.a1.access.context(a,req.headers['x-msa-organization']);
        }
        req.headers.authorization='Bearer '+s.token;
        // The legacy router deliberately counts raw Authorization headers to
        // reject duplicates. Represent this single trusted internal header too.
        req.rawHeaders.push('Authorization',req.headers.authorization);
        req.url=url.pathname+url.search;
        return false;
      }catch(e){send([400,401,403,404,405,409,413,429,503].includes(e.status)?e.status:503,{error:e.status?e.message:'Sesi belum dapat diperiksa. Coba lagi.',...(['organization-revoked','reauth-failed'].includes(e.code)?{code:e.code}:{})});return true;}
    },
    close(){for(const s of sessions.values())revoke(s);sessions.clear();}
  };
}

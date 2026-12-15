// Manual inventory + custodian demo (K49 trial). Run only through local-inventory-demo.mjs, which owns the isolated emulator.
// Fictional data only, test-* namespace, flags set before any service is built. Not part of the automated suite.
import {randomUUID} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';

const flags=['ABC_MSA_INVENTORY_LOCATIONS','ABC_MSA_INVENTORY_ITEMS','ABC_MSA_INVENTORY_STOCK','ABC_MSA_INVENTORY_TRANSFERS',
  'ABC_MSA_INVENTORY_COUNTS','ABC_MSA_INVENTORY_LOANS','ABC_MSA_INVENTORY_CUSTODIAN'];
for(const key of flags)process.env[key]='1';
const {authzFixture,coreOrgA}=await import('./msa-authz-fixture.mjs');

const cleanups=[],t={after:fn=>{cleanups.push(fn);}};
const close=async()=>{for(const fn of cleanups.reverse()){try{await fn();}catch{/* Best effort; the emulator is stopped by the launcher. */}}};
try{
  const f=await authzFixture(t);
  const people={pengelola:await f.account(),penyetuju:await f.account(),kustodian:await f.account()};
  const names={pengelola:'Pengelola Fiktif',penyetuju:'Penyetuju Fiktif',kustodian:'Penjaga Gudang Fiktif'};
  for(const [key,account] of Object.entries(people))await f.root.collection('msaAccounts').doc(account.uid).update({category:key==='kustodian'?'volunteer':'staff',fullName:names[key]});
  await f.putGrant('demo-pengelola',people.pengelola.uid,'org-manager',f.orgScope(coreOrgA));
  await f.putGrant('demo-penyetuju',people.penyetuju.uid,'org-manager',f.orgScope(coreOrgA));
  const tokens={pengelola:(await f.signIn(people.pengelola)).token,penyetuju:(await f.signIn(people.penyetuju)).token};
  const body=(patch={})=>({requestId:randomUUID(),expectedRevision:0,reason:'Data demo fiktif untuk uji coba inventaris',confirmed:true,...patch});
  const base=resource=>'/api/stage9a/organizations/'+coreOrgA+'/inventory-'+resource;
  const post=async(path,value,who='pengelola')=>{const r=await f.request(path,value,tokens[who]);if(r.status!==200)throw Error('Seed gagal '+path+': '+await r.text());return r.json();};
  const place=async(name,type,parent)=>(await post(base('locations'),body({name,type,parentId:parent?.id??null,status:'active'})));
  const kastil=await place('Castle','building'),kastilLt=await place('Lantai 1','floor',kastil);
  const gudangKastil=await place('Gudang Anak Panah','room',kastilLt),rak=await place('Rak A','rack',gudangKastil);
  const aula=await place('Gedung Aula','building'),aulaLt=await place('Lantai 1','floor',aula),gudangAula=await place('Gudang Aula','room',aulaLt);
  const item=(name,category,type,unit,extra={})=>post(base('items'),body({name,category,type,unit,tracking:'quantity',acquisitionSource:'purchased',status:'active',...extra}));
  const kabel=await item('Kabel Audio','Audio','durable','buah'),proyektor=await item('Proyektor','Audio','durable','unit');
  const susu=await item('Susu Kotak','Konsumsi','consumable','kotak',{acquisitionSource:'donated',expiryTracked:true});
  const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10),revisions={};
  const stockIn=(itemId,locationId,quantity,extra={})=>{const key=itemId+'/'+locationId,expectedRevision=revisions[key]??0;revisions[key]=expectedRevision+1;
    return post(base('stock'),body({expectedRevision,itemId,locationId,direction:'in',quantity,acquisitionSource:'purchased',...extra}));};
  await stockIn(kabel.id,gudangKastil.id,12);await stockIn(proyektor.id,gudangKastil.id,2);await stockIn(kabel.id,rak.id,4);
  await stockIn(kabel.id,gudangAula.id,6);await stockIn(proyektor.id,gudangAula.id,1);
  await stockIn(susu.id,gudangKastil.id,24,{acquisitionSource:'donated',batch:{code:'LOT-DEMO-1',expiresOn:day(10)}});
  await stockIn(susu.id,gudangKastil.id,48,{acquisitionSource:'donated',batch:{code:'LOT-DEMO-2',expiresOn:day(60)}});
  // One approved loan at the custodian's store, ready to hand out; one request waiting for approval.
  const loan=await post(base('loans'),body({itemId:proyektor.id,locationId:gudangKastil.id,quantity:1,dueOn:day(7)}));
  await post(base('loans')+'/'+loan.id,body({expectedRevision:1,action:'approve'}),'penyetuju');
  await post(base('loans'),body({itemId:kabel.id,locationId:gudangKastil.id,quantity:3,dueOn:day(5)}));
  const {accountRevision,identityRevision}=await f.bind(people.kustodian.uid);
  await f.root.collection('msaAssignments').doc('demo-kustodian').set({id:'demo-kustodian',uid:people.kustodian.uid,type:'inventory-custodian',
    resource:{type:'location',id:gudangKastil.id,organizationId:coreOrgA},scope:{type:'resource',resourceType:'location',id:gudangKastil.id,organizationId:coreOrgA},
    status:'active',revision:1,accountRevision,identityRevision,validFrom:Date.now()-60000,validUntil:Date.now()+300*86400000,authority:'superadmin',grantorUid:f.uid});

  // Start page with one button per demo account. Passwords stay in this process; the page only posts a role name.
  const roles=[
    {key:'kustodian',badge:'Fokus K49 · Kustodian',variant:'primary',text:'Hanya Gudang Anak Panah dan Rak A: catat stok, buat opname, keluarkan proyektor yang sudah disetujui.'},
    {key:'pengelola',badge:'Akses penuh organisasi',variant:'secondary',text:'Semua gudang, barang dan lokasi. Dapat mengelola katalog dan mengajukan pinjaman.'},
    {key:'penyetuju',badge:'Pemisahan tugas',variant:'gray',text:'Menyetujui pinjaman kabel yang menunggu. Peminjam tidak dapat menyetujui sendiri.'}
  ];
  const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  let start='';
  const page=()=>'<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#ffffff"><meta name="color-scheme" content="light"><title>Demo Inventaris · ABC MSA</title><link rel="icon" href="'+f.portalBase+'/icon.svg">'
    +['msa-tokens','msa-components'].map(n=>'<link rel="stylesheet" href="'+f.portalBase+'/ui/'+n+'.css">').join('')
    +'<style>body{margin:0;padding:calc(24px + env(safe-area-inset-top,0px)) 16px calc(32px + env(safe-area-inset-bottom,0px));background:var(--surface-200);color:var(--ink);font:var(--type-body)}main{max-width:560px;margin:0 auto;display:grid;gap:var(--space-4)}h1{font:var(--type-greeting);margin:0}.demo-lead{margin:0;color:var(--ink-muted)}.demo-cards{display:grid;gap:var(--space-3)}.demo-card{display:grid;gap:var(--space-3);padding:var(--space-5);border-radius:var(--radius-xl);background:var(--surface-soft)}.demo-card__head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.demo-card__name{font:var(--type-title);margin:0}.demo-card__desc{margin:0;color:var(--ink-muted);font:var(--type-caption)}.demo-card form{margin:0}.demo-card .ui-btn{width:100%}.demo-card .ui-btn--gray{background:var(--surface-100);border-color:var(--control-border)}.demo-foot{margin:0;font:var(--type-caption);color:var(--ink-muted)}</style></head>'
    +'<body class="ui-root"><main><div class="ui-banner" role="note"><span class="ui-banner__text">Demo lokal terisolasi · data fiktif sementara</span></div><header><h1>Demo Inventaris</h1><p class="demo-lead">Pilih peran untuk langsung masuk. Untuk berganti peran, kembali ke halaman ini lalu pilih peran lain.</p></header><section class="demo-cards" aria-label="Pilihan peran demo">'
    +roles.map(({key,badge,variant,text})=>'<article class="demo-card"><div class="demo-card__head"><h2 class="demo-card__name">'+esc(names[key])+'</h2><span class="ui-badge '+(variant==='primary'?'ui-badge--draft':'ui-badge--published')+'">'+esc(badge)+'</span></div><p class="demo-card__desc">'+esc(text)+'</p><form method="post" action="/masuk/'+key+'"><button type="submit" class="ui-btn ui-btn--'+variant+'">Masuk sebagai '+esc(names[key])+'</button></form></article>').join('')
    +'</section><p class="demo-foot">Tutup demo dengan menekan Enter atau Ctrl+C di jendela Demo Inventaris.</p></main></body></html>';
  const helper=createServer(async(req,res)=>{
    try{
      if(['GET','HEAD'].includes(req.method)&&req.url==='/'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline' "+f.portalBase+"; font-src "+f.portalBase+"; img-src "+f.portalBase+"; form-action 'self' "+f.portalBase+"; base-uri 'none'; frame-ancestors 'none'"});
        return res.end(req.method==='HEAD'?undefined:page());
      }
      const key=/^\/masuk\/(pengelola|penyetuju|kustodian)$/.exec(req.url)?.[1];
      // Only this start page may trigger a demo login.
      if(req.method!=='POST'||!key||req.headers.origin!==start){res.writeHead(404);return res.end();}
      const {username,password}=people[key];
      const r=await fetch(f.portalBase+'/api/portal/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:f.portalBase,'X-MSA-Portal':'1'},body:JSON.stringify({username,password})});
      const cookies=typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():[r.headers.get('set-cookie')].filter(Boolean);
      if(r.status!==200||!cookies.length){res.writeHead(502,{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'});return res.end('Login demo gagal. Tutup lalu jalankan ulang Demo Inventaris.');}
      // The portal cookie is host-scoped (port is part of its name), so it is valid for the portal on the same host.
      res.writeHead(303,{'Set-Cookie':cookies.length===1?cookies[0]:cookies,Location:f.portalBase+'/msa-inventory.html','Cache-Control':'no-store'});res.end();
    }catch{res.writeHead(500);res.end();}
  });
  helper.listen(0,'127.0.0.1');await once(helper,'listening');t.after(()=>new Promise(resolve=>{helper.close(resolve);helper.closeAllConnections();}));
  start='http://127.0.0.1:'+helper.address().port;
  console.log('\nDemo inventaris siap. Semua data fiktif dan hilang saat demo ditutup.');
  console.log('Halaman mulai: '+start+'  (browser terbuka otomatis; pilih peran untuk masuk)');
  if(process.platform==='win32'&&process.env.ABC_DEMO_NO_OPEN!=='1')spawn('rundll32.exe',['url.dll,FileProtocolHandler',start],{windowsHide:true,stdio:'ignore'}).on('error',()=>{});
  console.log('Portal: '+f.portalBase+'/msa-inventory.html\nAkun cadangan bila tombol tidak berfungsi:');
  for(const [key,account] of Object.entries(people))console.log('  '+names[key].padEnd(22)+' username: '+account.username+'   kata sandi: '+account.password);
  console.log('');
  const rl=createInterface({input:process.stdin,output:process.stdout});
  const abort=new AbortController();
  const stopWait=()=>abort.abort();
  process.once('SIGINT',stopWait);process.once('SIGTERM',stopWait);
  try{await rl.question('Tekan Enter untuk menutup demo… ',{signal:abort.signal});}
  catch(error){if(error?.name!=='AbortError'&&error?.code!=='ERR_USE_AFTER_CLOSE')throw error;}
  finally{process.removeListener('SIGINT',stopWait);process.removeListener('SIGTERM',stopWait);rl.close();}
}finally{await close();}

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
  const kastil=await place('Gedung Kastil','building'),kastilLt=await place('Lantai 1','floor',kastil);
  const gudangKastil=await place('Gudang Kastil','room',kastilLt),rak=await place('Rak A','rack',gudangKastil);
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
  const roles={pengelola:'Semua gudang, barang dan lokasi. Dapat mengajukan pinjaman.',penyetuju:'Menyetujui pinjaman kabel yang menunggu. Peminjam tidak dapat menyetujui sendiri.',
    kustodian:'Hanya Gudang Kastil dan Rak A: catat stok, buat opname, keluarkan proyektor yang sudah disetujui.'};
  const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  let start='';
  const page=()=>'<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo Inventaris · ABC MSA</title>'
    +['msa-tokens','msa-components'].map(n=>'<link rel="stylesheet" href="'+f.portalBase+'/ui/'+n+'.css">').join('')
    +'<style>body{margin:0;padding:24px 16px;font-family:system-ui,sans-serif}main{max-width:560px;margin:0 auto}form{margin:0 0 16px}button.ui-btn{width:100%;min-height:56px;height:auto;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:14px 20px;border-radius:16px;text-align:left;white-space:normal}small{display:block;font-size:.95em;font-weight:400;line-height:1.4}</style></head>'
    +'<body class="ui-root"><main><h1>Demo Inventaris</h1><p>Data fiktif. Pilih peran untuk masuk. Untuk berganti peran, kembali ke halaman ini lalu pilih peran lain.</p>'
    +Object.entries(roles).map(([key,text])=>'<form method="post" action="/masuk/'+key+'"><button type="submit" class="ui-btn ui-btn--primary">Masuk sebagai '+esc(names[key])+'<small>'+esc(text)+'</small></button></form>').join('')
    +'<p>Tutup demo dengan menekan Enter di jendela hitam Demo Inventaris.</p></main></body></html>';
  const helper=createServer(async(req,res)=>{
    try{
      if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(page());}
      const key=/^\/masuk\/(pengelola|penyetuju|kustodian)$/.exec(req.url)?.[1];
      // Only this start page may trigger a demo login.
      if(req.method!=='POST'||!key||req.headers.origin!==start){res.writeHead(404);return res.end();}
      const {username,password}=people[key];
      const r=await fetch(f.portalBase+'/api/portal/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:f.portalBase,'X-MSA-Portal':'1'},body:JSON.stringify({username,password})});
      const cookie=r.headers.get('set-cookie');
      if(r.status!==200||!cookie){res.writeHead(502,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Login demo gagal. Tutup lalu jalankan ulang Demo Inventaris.');}
      // The portal cookie is host-scoped (port is part of its name), so it is valid for the portal on the same host.
      res.writeHead(303,{'Set-Cookie':cookie,Location:f.portalBase+'/msa-inventory.html'});res.end();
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
  await rl.question('Tekan Enter untuk menutup demo… ');rl.close();
}finally{await close();}

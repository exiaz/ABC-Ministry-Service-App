import {requireAdminOrigin} from './admin-session-http.mjs';
import {fail} from './msa-accounts.mjs';
import {sendWorkbook} from './msa-xlsx.mjs';

async function json(req,limit=4096){
  if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))fail(400,'Permintaan harus berupa JSON.');
  const chunks=[];let size=0;req.setTimeout(5000,()=>req.destroy());
  try{for await(const chunk of req.iterator({destroyOnReturn:false})){size+=chunk.length;if(size>limit){req.resume();fail(413,'Permintaan terlalu besar.');}chunks.push(chunk);}}finally{req.setTimeout(0);}
  let v;try{v=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'JSON tidak valid.');}
  if(!v||typeof v!=='object'||Array.isArray(v))fail(400,'Data mitra tidak valid.');return v;
}
// Shares the Stage 9 listener and portal dispatch; no legacy authorization fallback.
export async function partnersRoute({req,url,authorization,local,adminAuthentication,send}){
  if(await assignmentsRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await volunteersRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await invitationsRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await storiesRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await homeRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await reportsRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await inventoryRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await rundownRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await rundownTemplatesRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await importsRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  if(await recapRoute({req,url,authorization,local,adminAuthentication,send}))return true;
  const kindPath='/api/stage9a/partner-kinds',base=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/partners(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?(?:\/(contacts)(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?)?$/;
  const kinds=url.pathname===kindPath||url.pathname.startsWith(kindPath+'/'),match=base.exec(url.pathname);
  if(!kinds&&!match)return false;
  const a1=adminAuthentication?.a1;
  if(!local||!a1?.partners)fail(503,'Direktori mitra uji tidak aktif.');
  requireAdminOrigin(req);a1.partners.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  const filter=allowed=>{if([...url.searchParams.keys()].some(k=>!allowed.includes(k)||url.searchParams.getAll(k).length!==1))fail(400,'Parameter mitra tidak valid.');return Object.fromEntries(url.searchParams);};
  const api=a1.partners;
  if(kinds){
    const {organizationId}=filter(['organizationId']);if(!organizationId)fail(400,'Pilih organisasi.');
    if(url.pathname===kindPath&&req.method==='GET'){send(200,await api.kinds(actor,organizationId));return true;}
    const key=url.pathname.slice(kindPath.length+1);
    if(/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(key)&&req.method==='POST'){send(200,await api.saveKind(actor,organizationId,key,await json(req)));return true;}
  }else{
    const [,org,key,contacts,contactId]=match;
    if(req.method==='GET'&&!contacts){
      if(!key)send(200,await api.list(actor,org,filter(['q','kind','area','status'])));
      else{filter([]);send(200,await api.detail(actor,org,key));}return true;
    }
    if(req.method==='GET'&&contacts&&!contactId){send(200,await api.contacts(actor,org,key,filter(['eventId'])));return true;}
    if(req.method==='POST'&&key){filter([]);
      if(!contacts){send(200,await api.save(actor,org,key,await json(req)));return true;}
      if(contactId){send(200,await api.saveContact(actor,org,key,contactId,await json(req)));return true;}
    }
  }
  fail(405,'Metode mitra tidak diizinkan.');
}

export async function volunteersRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/volunteers(?:\/([-\w]{1,128})(?:\/(contact))?)?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,key,contact]=match,a1=adminAuthentication?.a1,api=a1?.volunteers;
  if(!local||!api)fail(503,'Direktori Volunteer uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  const filter=allowed=>{if([...url.searchParams.keys()].some(k=>!allowed.includes(k)||url.searchParams.getAll(k).length!==1))fail(400,'Parameter Volunteer tidak valid.');return Object.fromEntries(url.searchParams);};
  if(req.method==='GET'){
    if(!key){send(200,await api.list(actor,org,filter(['q','status','interest','channel'])));return true;}
    if(key==='candidates'&&!contact){send(200,await api.candidates(actor,org,filter(['q'])));return true;}
    filter([]);send(200,contact?await api.contact(actor,org,key):await api.detail(actor,org,key));return true;
  }
  if(req.method==='POST'&&key&&key!=='candidates'){filter([]);send(200,contact?await api.saveContact(actor,org,key,await json(req)):await api.save(actor,org,key,await json(req)));return true;}
  fail(405,'Metode Volunteer tidak diizinkan.');
}

export async function invitationsRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/events\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/invitations(?:\/([-\w]{1,128})(?:\/(preview|open))?)?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,eventId,key,sub]=match,a1=adminAuthentication?.a1,api=a1?.invitations;
  if(!local||!api)fail(503,'Undangan uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  const filter=allowed=>{if([...url.searchParams.keys()].some(k=>!allowed.includes(k)||url.searchParams.getAll(k).length!==1))fail(400,'Parameter undangan tidak valid.');return Object.fromEntries(url.searchParams);};
  if(req.method==='GET'){
    if(!key){filter([]);send(200,await api.list(actor,org,eventId));return true;}
    if(key==='candidates'&&!sub){filter([]);send(200,await api.candidates(actor,org,eventId));return true;}
    if(sub==='preview'&&key!=='candidates'){send(200,await api.preview(actor,org,eventId,key,filter(['channel'])));return true;}
  }
  if(req.method==='POST'&&key&&key!=='candidates'&&sub!=='preview'){filter([]);send(200,sub==='open'?await api.open(actor,org,eventId,key,await json(req)):await api.save(actor,org,eventId,key,await json(req)));return true;}
  fail(405,'Metode undangan tidak diizinkan.');
}

export async function assignmentsRoute({req,url,authorization,local,adminAuthentication,send}){
  const mentor=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/assignments\/mentors\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/(permanent|sessions\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/temporary)$/.exec(url.pathname);
  const link=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/assignments\/groups\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/program$/.exec(url.pathname);
  const match=mentor?[null,mentor[1],'assignments','mentors']:link?[null,link[1],'assignments','groups']: /^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/(assignments|divisions|tags|account-tags)(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,kind,key,subkey]=match,a1=adminAuthentication?.a1,api=a1?.assignments;
  if(!local||!api)fail(503,'Pengelolaan penugasan uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  const filter=allowed=>{if([...url.searchParams.keys()].some(k=>!allowed.includes(k)||url.searchParams.getAll(k).length!==1))fail(400,'Parameter penugasan tidak valid.');return Object.fromEntries(url.searchParams);};
  if(mentor){filter([]);if(!['POST','PUT'].includes(req.method))fail(405,'Metode penugasan Mentor tidak diizinkan.');send(200,await api.changeMentor(actor,org,mentor[2],mentor[3]==='permanent'?'permanent':'temporary',await json(req),mentor[4]));return true;}
  if(link){filter([]);if(req.method!=='POST')fail(405,'Metode program kelompok tidak diizinkan.');send(200,await api.changeMentor(actor,org,link[2],'program',await json(req)));return true;}
  if(req.method==='GET'){
    if(kind==='assignments'&&!subkey){
      if(!key){send(200,await api.list(actor,org,filter(['resourceType','resourceId'])));return true;}
      if(key==='catalog'){send(200,await api.catalog(actor,org,filter(['programId'])));return true;}
      if(key==='candidates'){send(200,await api.candidates(actor,org,filter(['q','resourceType','resourceId'])));return true;}
      if(key==='mentors'){filter([]);send(200,await api.mentors(actor,org));return true;}
    }
    if(kind==='divisions'&&!key){send(200,await api.divisions(actor,org,filter(['programId'])));return true;}
    if(kind==='tags'&&!key){filter([]);send(200,await api.tags.catalog(actor,org));return true;}
    if(kind==='account-tags'&&key&&!subkey){filter([]);send(200,await api.tags.account(actor,org,key));return true;}
  }
  if(req.method==='POST'){
    filter([]);
    if(kind==='assignments'&&key&&!subkey){
      if(key==='preview')send(200,await api.preview(actor,org,await json(req)));
      else if(key==='mentors')fail(400,'Pilih kelompok dan jenis penugasan Mentor.');
      else if(['catalog','candidates'].includes(key))fail(405,'Metode penugasan tidak diizinkan.');
      else send(200,await api.save(actor,org,key,await json(req)));return true;
    }
    if(kind==='divisions'&&key&&!subkey){send(200,await api.saveDivision(actor,org,key,await json(req)));return true;}
    if(kind==='tags'&&key&&!subkey){send(200,await api.tags.save(actor,org,key,await json(req)));return true;}
    if(kind==='account-tags'&&key&&subkey){send(200,await api.tags.assign(actor,org,key,subkey,await json(req)));return true;}
  }
  fail(405,'Metode penugasan tidak diizinkan.');
}

async function catalogActor(adminAuthentication,authorization){
  const legacy=await adminAuthentication.authorize(authorization);
  if(legacy.kind==='ok')return {uid:legacy.uid,revision:legacy.revision,check:async()=>{
    const fresh=await adminAuthentication.authorize(authorization);
    return fresh.kind==='ok'&&fresh.uid===legacy.uid&&fresh.revision===legacy.revision;
  }};
  const a1=adminAuthentication.a1,actor=await a1.authorize(authorization);
  return {...actor,check:async()=>{
    try{
      const fresh=await a1.authorize(authorization);
      return fresh.uid===actor.uid&&fresh.revision===actor.revision;
    }catch{return false;}
  }};
}

// R2: read-only home summary for the active organization; each count is authorized by its own module.
async function homeRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/home$/.exec(url.pathname);
  if(!match)return false;
  const [,org]=match,api=adminAuthentication?.a1?.homeSummary;
  if(!local||!api)fail(503,'Ringkasan beranda uji tidak aktif.');
  requireAdminOrigin(req);
  api.enabled();
  if(req.method!=='GET')fail(405,'Metode ringkasan beranda tidak diizinkan.');
  if(url.search)fail(400,'Parameter ringkasan beranda tidak valid.');
  const actor=await catalogActor(adminAuthentication,authorization);
  const selectedOrg=req.headers['x-msa-organization'];
  if(selectedOrg!==undefined&&selectedOrg!==org)fail(403,'Organisasi ringkasan tidak sesuai dengan pilihan aktif.');
  send(200,await api.summary(actor,org));
  return true;
}

// 5A-1: monthly organization activity report (counts only); each section is authorized by its own module.
async function reportsRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/reports$/.exec(url.pathname);
  if(!match)return false;
  const [,org]=match,api=adminAuthentication?.a1?.orgReports;
  if(!local||!api)fail(503,'Laporan organisasi uji tidak aktif.');
  requireAdminOrigin(req);
  await api.enabled();
  if(req.method!=='GET')fail(405,'Metode laporan organisasi tidak diizinkan.');
  const filter={};
  for(const [key,value] of url.searchParams){if(key in filter)fail(400,'Parameter laporan tidak valid.');filter[key]=value;}
  const actor=await catalogActor(adminAuthentication,authorization);
  const selectedOrg=req.headers['x-msa-organization'];
  if(selectedOrg!==undefined&&selectedOrg!==org)fail(403,'Organisasi laporan tidak sesuai dengan pilihan aktif.');
  send(200,await api.report(actor,org,filter));
  return true;
}

async function inventoryRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/(inventory|finance|office)-(locations|items|stock|transfers|counts|loans|units|receipts|cash|sites|attendance|exceptions)(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,area,collection,key]=match,a1=adminAuthentication?.a1;
  const areaOf={receipts:'finance',cash:'finance',sites:'office',attendance:'office',exceptions:'office'};
  if((areaOf[collection]??'inventory')!==area)return false;
  const {api,label,filters,disabled}={
    locations:{api:a1?.inventoryLocations,label:'lokasi',filters:['parentId'],disabled:'Lokasi inventaris uji tidak aktif.'},
    items:{api:a1?.inventoryItems,label:'barang',filters:[],disabled:'Katalog barang uji tidak aktif.'},
    transfers:{api:a1?.inventoryTransfers,label:'transfer',filters:['transferId'],disabled:'Transfer inventaris uji tidak aktif.'},
    counts:{api:a1?.inventoryCounts,label:'opname',filters:['countId','locationId'],disabled:'Opname inventaris uji tidak aktif.'},
    loans:{api:a1?.inventoryLoans,label:'peminjaman',filters:['loanId','itemId','locationId'],disabled:'Peminjaman inventaris uji tidak aktif.'},
    units:{api:a1?.inventoryUnits,label:'unit',filters:['unitId','itemId','locationId','toLocationId'],disabled:'Registri unit aset uji tidak aktif.'},
    receipts:{api:a1?.financeReceipts,label:'nota',filters:['receiptId','status'],disabled:'Nota pembelian uji tidak aktif.'},
    cash:{api:a1?.financeCash,label:'kas kecil',filters:['fundId'],disabled:'Kas kecil uji tidak aktif.'},
    sites:{api:a1?.officeSites,label:'titik kantor',filters:[],disabled:'Absensi kantor uji tidak aktif.'},
    attendance:{api:a1?.officeAttendance,label:'absensi kantor',filters:['recordId','uid','status'],disabled:'Absensi kantor uji tidak aktif.'},
    exceptions:{api:a1?.officeExceptions,label:'pengecualian absensi',filters:['q'],disabled:'Absensi kantor uji tidak aktif.'},
    stock:{api:a1?.inventoryStock,label:'stok',filters:['itemId','locationId','custody','month','expiring'],disabled:'Stok inventaris uji tidak aktif.'}
  }[collection];
  if(!local||!api)fail(503,disabled);
  requireAdminOrigin(req);
  await api.enabled();
  const actor=await catalogActor(adminAuthentication,authorization);
  const selectedOrg=req.headers['x-msa-organization'];
  if(selectedOrg!==undefined&&selectedOrg!==org)fail(403,'Organisasi '+label+' tidak sesuai dengan pilihan aktif.');
  if(collection==='stock'&&key)fail(405,'Riwayat stok tidak dapat diubah.');
  const allowed=req.method==='GET'&&!key?[...filters,'cursor','limit']:[];
  for(const name of url.searchParams.keys()){
    if(!allowed.includes(name)||url.searchParams.getAll(name).length!==1)fail(400,'Parameter '+label+' tidak valid.');
  }
  if(req.method==='GET'&&!key)send(200,await api.list(actor,org,Object.fromEntries(url.searchParams)));
  else if(req.method==='POST'){
    // Allow the full item description and metadata in multibyte UTF-8.
    const body=await json(req,collection==='items'?12288:4096);
    send(200,key?await api.save(actor,org,key,body):await api.create(actor,org,body));
  }else fail(405,'Metode '+label+' tidak diizinkan.');
  return true;
}

export async function storiesRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/stories(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,key]=match,a1=adminAuthentication?.a1,api=a1?.stories;
  if(!local||!api)fail(503,'Katalog cerita uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const actor=await catalogActor(adminAuthentication,authorization);
  const filter=allowed=>{if([...url.searchParams.keys()].some(k=>!allowed.includes(k)||url.searchParams.getAll(k).length!==1))fail(400,'Parameter cerita tidak valid.');return Object.fromEntries(url.searchParams);};
  if(req.method==='GET'&&!key){send(200,await api.list(actor,org,filter(['status'])));return true;}
  if(req.method==='POST'){filter([]);send(200,key?await api.save(actor,org,key,await json(req)):await api.create(actor,org,await json(req)));return true;}
  fail(405,'Metode cerita tidak diizinkan.');
}

// Rundown bodies carry up to 60 items, so they get a larger body limit than the 4 KB default.
export async function rundownRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/events\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/rundown(?:\/(create|publish|restore|sheet|field|versions|workbook)(?:\/(\d{1,6}))?)?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,eventId,action,number]=match,a1=adminAuthentication?.a1,api=a1?.rundown;
  if(!local||!api)fail(503,'Susunan acara uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  // Only the workbook takes one parameter: source=published (Field page exports the published version, also for editors).
  const params=[...url.searchParams],published=action==='workbook'&&params.length===1&&params[0][0]==='source'&&params[0][1]==='published';
  if(params.length&&!published)fail(400,'Parameter susunan acara tidak valid.');
  const body=()=>json(req,262144);
  if(req.method==='GET'){
    if(number!==undefined&&action!=='versions')fail(404,'Tidak ditemukan.');
    if(!action){send(200,await api.get(actor,org,eventId));return true;}
    if(action==='field'){send(200,await api.field(actor,org,eventId));return true;}
    if(action==='workbook'&&number===undefined){sendWorkbook(send,await api.workbook(actor,org,eventId,{published}),'perencanaan-'+eventId+'.xlsx');return true;}
    if(action==='versions'){send(200,number===undefined?await api.versions(actor,org,eventId):await api.version(actor,org,eventId,Number(number)));return true;}
  }
  if(req.method==='POST'&&number===undefined){
    if(!action){send(200,await api.save(actor,org,eventId,await body()));return true;}
    if(['create','publish','restore','sheet'].includes(action)){send(200,await api[action](actor,org,eventId,await body()));return true;}
  }
  fail(405,'Metode susunan acara tidak diizinkan.');
}

// GET lists active templates for an event the actor can edit; POST creates or changes a template (organization scope).
export async function rundownTemplatesRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/rundown-templates(?:\/([A-Za-z0-9][A-Za-z0-9_-]{0,95}))?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,templateId]=match,a1=adminAuthentication?.a1,api=a1?.rundown;
  if(!local||!api)fail(503,'Susunan acara uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  const keys=[...url.searchParams.keys()];
  if(req.method==='GET'&&!templateId){
    if(keys.length!==1||keys[0]!=='eventId'||url.searchParams.getAll('eventId').length!==1||!url.searchParams.get('eventId'))fail(400,'Pilih pelayanan.');
    send(200,await api.templates(actor,org,url.searchParams.get('eventId')));return true;
  }
  if(req.method==='POST'){
    if(keys.length)fail(400,'Parameter susunan acara tidak valid.');
    send(200,await api.saveTemplate(actor,org,templateId,await json(req,262144)));return true;
  }
  fail(405,'Metode template tidak diizinkan.');
}

// 2G-3: history import preview/commit carry up to 5 MB base64 XLSX (~7.5 MB JSON).
export async function importsRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/imports(?:\/(preview|commit|([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/rollback))?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,action,batchId]=match,a1=adminAuthentication?.a1,api=a1?.imports;
  if(!local||!api)fail(503,'Impor riwayat uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  if([...url.searchParams.keys()].length)fail(400,'Parameter impor tidak valid.');
  if(req.method==='GET'&&!action){send(200,await api.list(actor,org));return true;}
  if(req.method==='POST'&&action){
    const body=()=>json(req,action==='rollback'?4096:7500000);
    if(action==='preview'||action==='commit'){send(200,await api[action](actor,org,await body()));return true;}
    if(batchId){send(200,await api.rollback(actor,org,batchId,await body()));return true;}
  }
  fail(405,'Metode impor tidak diizinkan.');
}

// 2H-c-1: history recap (JSON list and XLSX export). Read only; filters are validated again by the service.
export async function recapRoute({req,url,authorization,local,adminAuthentication,send}){
  const match=/^\/api\/stage9a\/organizations\/([A-Za-z0-9][A-Za-z0-9_-]{0,95})\/recap(\/export)?$/.exec(url.pathname);
  if(!match)return false;
  const [,org,exported]=match,a1=adminAuthentication?.a1,api=a1?.recap;
  if(!local||!api)fail(503,'Rekap riwayat uji tidak aktif.');
  requireAdminOrigin(req);api.enabled();
  const legacy=await adminAuthentication.authorize(authorization);let actor;
  if(legacy.kind==='ok')actor={uid:legacy.uid,revision:legacy.revision,check:async()=>{const p=await adminAuthentication.authorize(authorization);return p.kind==='ok'&&p.uid===legacy.uid&&p.revision===legacy.revision;}};
  else{const p=await a1.authorize(authorization);actor={...p,check:async()=>{try{const fresh=await a1.authorize(authorization);return fresh.uid===p.uid&&fresh.revision===p.revision;}catch{return false;}}};}
  if(req.method!=='GET')fail(405,'Metode rekap tidak diizinkan.');
  if([...url.searchParams.keys()].some(k=>url.searchParams.getAll(k).length!==1))fail(400,'Filter rekap tidak valid.');
  const filter=Object.fromEntries(url.searchParams);
  if(exported)sendWorkbook(send,await api.exportXlsx(actor,org,filter),'rekap-riwayat.xlsx');
  else send(200,await api.list(actor,org,filter));
  return true;
}

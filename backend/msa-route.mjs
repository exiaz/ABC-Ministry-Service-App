import {requireAdminOrigin} from './admin-session-http.mjs';
import {fail} from './msa-accounts.mjs';

async function json(req){
  if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))fail(400,'Permintaan harus berupa JSON.');
  const chunks=[];let size=0;req.setTimeout(5000,()=>req.destroy());
  try{for await(const chunk of req.iterator({destroyOnReturn:false})){size+=chunk.length;if(size>4096){req.resume();fail(413,'Permintaan terlalu besar.');}chunks.push(chunk);}}finally{req.setTimeout(0);}
  let v;try{v=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'JSON tidak valid.');}
  if(!v||typeof v!=='object'||Array.isArray(v))fail(400,'Data mitra tidak valid.');return v;
}
// Shares the Stage 9 listener and portal dispatch; no legacy authorization fallback.
export async function partnersRoute({req,url,authorization,local,adminAuthentication,send}){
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

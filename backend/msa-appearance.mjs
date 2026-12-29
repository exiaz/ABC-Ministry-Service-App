import {randomUUID} from 'node:crypto';
import {fail,hash} from './msa-accounts.mjs';
import {authProvider} from './msa-core.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadAuthority,m3Enabled} from './msa-authz-store.mjs';

// 5C Appearance Editor (Brief §11B): validated design tokens, branding copy, per-org display labels,
// and Beranda widget visibility. Display configuration only — never grants permissions or exposes private data.
const LIMIT=200;
const HEX=/^#[0-9a-f]{6}$/;
const ORG_ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
const REQ_ID=/^[A-Za-z0-9_-]{8,128}$/;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const multiline=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v.replace(/\n/g,''));

export const THEME_PRESETS=Object.freeze({
  'pil-abc':Object.freeze({id:'pil-abc',label:'Pil ABC (Bawaan)',primaryColor:'#c81e1e',accentTextColor:'#1d5f99',surfaceSoft:'#f6f6f6',accentYellow:'#f8ed32'}),
  hangat:Object.freeze({id:'hangat',label:'Hangat',primaryColor:'#b5351a',accentTextColor:'#1e5788',surfaceSoft:'#faf6f0',accentYellow:'#f5de50'}),
  tenang:Object.freeze({id:'tenang',label:'Tenang',primaryColor:'#1b5e91',accentTextColor:'#164e7a',surfaceSoft:'#f2f6fa',accentYellow:'#f8ed32'})
});
export const FONT_OPTIONS=Object.freeze({
  'baloo-nunito':Object.freeze({id:'baloo-nunito',label:'Baloo 2 + Nunito Sans (Bawaan)',display:'"Baloo 2","Nunito Sans",system-ui,sans-serif',body:'"Nunito Sans",system-ui,sans-serif'}),
  'nunito-clean':Object.freeze({id:'nunito-clean',label:'Nunito Sans (Bersih)',display:'"Nunito Sans",system-ui,sans-serif',body:'"Nunito Sans",system-ui,sans-serif'}),
  'system-sans':Object.freeze({id:'system-sans',label:'Font Sistem Perangkat',display:'system-ui,"Segoe UI",sans-serif',body:'system-ui,"Segoe UI",sans-serif'})
});
const WIDGET_KEYS=['today','tasks','leader','services','organization'];
export const DEFAULT_APPEARANCE=Object.freeze({
  theme:'pil-abc',
  primaryColor:'#c81e1e',
  accentTextColor:'#1d5f99',
  font:'baloo-nunito',
  logoMode:'abc-default',
  brandTitle:'ABC Movement',
  brandSubtitle:'MINISTRY SERVICE APP',
  welcomeKicker:'MELAYANI BERSAMA',
  welcomeHeadline:'Setiap langkah berarti.',
  welcomeLead:'Ruang bersama untuk menyiapkan pelayanan.',
  widgets:Object.freeze({today:true,tasks:true,leader:true,services:true,organization:true}),
  organizations:Object.freeze({})
});

// WCAG 2.1 relative luminance & contrast ratio against #ffffff (AA normal text >= 4.5).
export function contrastWithWhite(hex){
  if(!HEX.test(hex))return 0;
  const ch=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4);
  const L=0.2126*ch[0]+0.7152*ch[1]+0.0722*ch[2];
  return (1.05)/(L+0.05);
}
export function darkenHex(hex,factor=0.82){
  const parts=[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*factor))).toString(16).padStart(2,'0'));
  return '#'+parts.join('');
}

export function validateAppearanceConfig(value){
  const allowed=['theme','primaryColor','accentTextColor','font','logoMode','brandTitle','brandSubtitle','welcomeKicker','welcomeHeadline','welcomeLead','widgets','organizations'];
  if(!plain(value)||Object.keys(value).some(k=>!allowed.includes(k)))fail(400,'Konfigurasi tampilan tidak valid.');
  if(!Object.hasOwn(THEME_PRESETS,value.theme??''))fail(400,'Tema tidak dikenal.');
  if(typeof value.primaryColor!=='string'||!HEX.test(value.primaryColor.toLowerCase()))fail(400,'Warna utama harus kode hex 6 digit.');
  const primaryColor=value.primaryColor.toLowerCase();
  if(contrastWithWhite(primaryColor)<4.5)fail(400,'Kontras warna utama terlalu rendah untuk teks putih (minimal WCAG AA 4,5:1).');
  if(typeof value.accentTextColor!=='string'||!HEX.test(value.accentTextColor.toLowerCase()))fail(400,'Warna aksen teks harus kode hex 6 digit.');
  const accentTextColor=value.accentTextColor.toLowerCase();
  if(contrastWithWhite(accentTextColor)<4.5)fail(400,'Kontras warna aksen terlalu rendah di latar terang (minimal WCAG AA 4,5:1).');
  if(!Object.hasOwn(FONT_OPTIONS,value.font??''))fail(400,'Pilihan font tidak diizinkan.');
  if(!['abc-default','text-only'].includes(value.logoMode))fail(400,'Mode logo tidak valid.');
  if(!text(value.brandTitle,1,40)||!text(value.brandSubtitle??'',0,40)||!text(value.welcomeKicker??'',0,40)||!text(value.welcomeHeadline,1,120)||!multiline(value.welcomeLead??'',0,300))fail(400,'Teks merek atau halaman sambutan tidak valid.');
  if(!plain(value.widgets)||Object.keys(value.widgets).length!==WIDGET_KEYS.length||WIDGET_KEYS.some(k=>typeof value.widgets[k]!=='boolean'))fail(400,'Pengaturan visibilitas widget tidak valid.');
  if(!plain(value.organizations))fail(400,'Pengaturan merek organisasi tidak valid.');
  const orgEntries=Object.entries(value.organizations);
  if(orgEntries.length>20)fail(400,'Maksimal 20 penyesuaian organisasi.');
  const organizations={};
  for(const [orgId,entry] of orgEntries){
    if(!ORG_ID.test(orgId)||!plain(entry)||Object.keys(entry).some(k=>!['displayName','tagline'].includes(k))||!text(entry.displayName??'',0,80)||!text(entry.tagline??'',0,120))fail(400,'Penyesuaian organisasi tidak valid.');
    const displayName=(entry.displayName??'').trim(),tagline=(entry.tagline??'').trim();
    if(displayName||tagline)organizations[orgId]={displayName,tagline};
  }
  return {
    theme:value.theme,primaryColor,accentTextColor,font:value.font,logoMode:value.logoMode,
    brandTitle:value.brandTitle.trim(),brandSubtitle:(value.brandSubtitle??'').trim(),
    welcomeKicker:(value.welcomeKicker??'').trim(),welcomeHeadline:value.welcomeHeadline.trim(),welcomeLead:(value.welcomeLead??'').trim(),
    widgets:Object.fromEntries(WIDGET_KEYS.map(k=>[k,value.widgets[k]])),
    organizations
  };
}

// Absolute platform check using system:appearance:manage via the same transactional evaluate() path as Role Editor.
export async function canManageAppearance(tx,{root,actor,subject,providerCheck,now}){
  if(!await actor.check()||!await providerCheck(actor.uid))return false;
  let s;try{s=await subject(tx,actor.uid);}catch(e){if(e.status===403)return false;throw e;}
  if(s.accountRevision!==actor.revision)return false;
  const {grants,roles,restrictions}=await loadAuthority(tx,{root,uid:s.uid,subject,providerCheck,nested:true});
  const input={actor:{...s,status:'active',identityVerified:true,providerActive:true,sessionRevision:actor.revision},now,resource:{type:'platform',id:'platform'},grants,roles,restrictions,assignments:[],permission:'system:appearance:manage'};
  return evaluate(input).allowed;
}

export function createMsaAppearance({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const col=n=>root.collection(n),provider=authProvider(auth);
  const enabled=()=>{assertLocal();if(process.env.ABC_MSA_APPEARANCE!=='1'||!m3Enabled(root))fail(503,'Editor tampilan uji tidak aktif.');core.enabled();};
  const isManager=(tx,actor,at)=>canManageAppearance(tx,{root,actor,subject:core.authority.subject,providerCheck:provider,now:at});
  const manager=async(tx,actor,at)=>{if(!await isManager(tx,actor,at))fail(403,'Halaman ini khusus Superadmin dengan izin Kelola tampilan.');};
  const stateRef=()=>col('msaAppearanceState').doc('global');
  const baseState=row=>row??{revision:0,draft:null,published:null};
  async function actorName(tx,uid){
    const [account,link]=(await tx.getAll(col('msaAccounts').doc(uid),col('msaLegacyUsernameLinks').doc(uid))).map(d=>d.data());
    return account?.fullName??account?.username??link?.username??'Superadmin';
  }
  function parseMutation(value,extraKeys=[]){
    const allowed=['expectedRevision','requestId','reason',...extraKeys];
    if(!plain(value)||Object.keys(value).some(k=>!allowed.includes(k))||!Number.isSafeInteger(value.expectedRevision)||value.expectedRevision<0
      ||typeof value.requestId!=='string'||!REQ_ID.test(value.requestId)||!text(value.reason,5,300))fail(400,'Isi perubahan tampilan tidak valid.');
    return {expectedRevision:value.expectedRevision,requestId:value.requestId,reason:value.reason.trim()};
  }
  async function mutate(actor,op,meta,extra,prepare){
    enabled();
    const fingerprint=hash(JSON.stringify(['appearance',op,meta,extra]));
    return db.runTransaction(async tx=>{
      const at=now();await manager(tx,actor,at);
      const ref=stateRef(),receiptRef=col('msaAppearanceReceipts').doc(hash(actor.uid+':'+meta.requestId));
      const [snap,oldReceipt]=await tx.getAll(ref,receiptRef);
      if(oldReceipt.exists){if(oldReceipt.data().fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');return oldReceipt.data().result;}
      const current=baseState(snap.data());
      if(current.revision!==meta.expectedRevision)fail(409,'Konfigurasi tampilan sudah berubah. Muat ulang sebelum mencoba lagi.');
      const change=await prepare(tx,current,at);
      await manager(tx,actor,at);enabled();
      const revision=current.revision+1;
      const next={...current,...change.fields,revision,updatedAt:at,updatedBy:actor.uid};
      const result={saved:true,revision,publishedRevision:next.published?.revision??0,hasDraft:Boolean(next.draft)};
      tx.set(ref,next);
      if(change.publication)tx.create(col('msaAppearanceHistory').doc(String(revision)),{revision,config:change.publication.config,defaulted:Boolean(change.publication.defaulted),actorUid:actor.uid,reason:meta.reason,at});
      tx.create(col('msaAppearanceAudit').doc(randomUUID()),{operation:op,actorUid:actor.uid,reason:meta.reason,previousRevision:current.revision,revision,at});
      tx.create(receiptRef,{fingerprint,result,at});
      return result;
    });
  }
  return {
    enabled,
    async canManage(tx,actor,at){return process.env.ABC_MSA_APPEARANCE==='1'&&m3Enabled(root)&&await isManager(tx,actor,at);},
    async status(actor){
      enabled();
      return db.runTransaction(async tx=>{
        const at=now();await manager(tx,actor,at);
        const row=baseState((await tx.get(stateRef())).data());
        const orgSnap=await tx.get(col('msaCoreOrganizations').limit(LIMIT+1));
        if(orgSnap.size>LIMIT)fail(409,'Batas organisasi pilot tercapai.');
        const organizations=orgSnap.docs.map(d=>d.data()).filter(o=>ORG_ID.test(o.id??'')&&o.status==='active').map(o=>({id:o.id,name:o.name}));
        const latest=Number.isSafeInteger(row.revision)?row.revision:0;
        const ids=Array.from({length:Math.min(latest,20)},(_,i)=>String(latest-i));
        const histDocs=ids.length?(await tx.getAll(...ids.map(i=>col('msaAppearanceHistory').doc(i)))).map(d=>d.data()).filter(Boolean):[];
        const history=[];
        for(const h of histDocs.slice(0,10))history.push({revision:h.revision,at:h.at,actorName:await actorName(tx,h.actorUid),reason:h.reason,defaulted:Boolean(h.defaulted),theme:h.config?.theme,primaryColor:h.config?.primaryColor});
        await manager(tx,actor,at);
        return {revision:row.revision,draft:row.draft?row.draft.config:null,published:row.published?{revision:row.published.revision,config:row.published.config}:null,defaults:DEFAULT_APPEARANCE,presets:Object.values(THEME_PRESETS),fonts:Object.values(FONT_OPTIONS),organizations,history};
      });
    },
    async saveDraft(actor,value){
      const meta=parseMutation(value,['config']),config=validateAppearanceConfig(value.config);
      return mutate(actor,'draft',meta,{config},async()=>({fields:{draft:{config}}}));
    },
    async publish(actor,value){
      const meta=parseMutation(value);
      return mutate(actor,'publish',meta,{},async(_tx,current)=>{
        if(!current.draft)fail(409,'Belum ada draf untuk diterbitkan.');
        const config=validateAppearanceConfig(current.draft.config);
        return {fields:{published:{revision:current.revision+1,config},draft:null},publication:{config}};
      });
    },
    async restoreDefault(actor,value){
      const meta=parseMutation(value);
      return mutate(actor,'restore-default',meta,{},async(_tx,current)=>{
        const config=validateAppearanceConfig(structuredClone(DEFAULT_APPEARANCE));
        return {fields:{published:{revision:current.revision+1,config},draft:null},publication:{config,defaulted:true}};
      });
    },
    async revert(actor,value){
      const meta=parseMutation(value,['targetRevision']);
      if(!Number.isSafeInteger(value.targetRevision)||value.targetRevision<1)fail(400,'Revisi tujuan tidak valid.');
      return mutate(actor,'revert',meta,{targetRevision:value.targetRevision},async(tx,current)=>{
        const old=(await tx.get(col('msaAppearanceHistory').doc(String(value.targetRevision)))).data();
        if(!old||old.revision!==value.targetRevision||!old.config)fail(404,'Revisi publikasi tampilan tidak ditemukan.');
        const config=validateAppearanceConfig(old.config);
        return {fields:{published:{revision:current.revision+1,config},draft:null},publication:{config}};
      });
    },
    async publicRead(){
      if(process.env.ABC_MSA_APPEARANCE!=='1'||!m3Enabled(root))return null;
      return db.runTransaction(async tx=>{
        const row=baseState((await tx.get(stateRef())).data());
        if(!row.published?.config)return {revision:0,config:DEFAULT_APPEARANCE};
        return {revision:row.published.revision,config:validateAppearanceConfig(row.published.config)};
      });
    }
  };
}

// Reads one rundown tab of a link-shared Google Sheet. Read-only, no Google credentials, and only Google hosts are ever contacted.
import {fail} from './msa-accounts.mjs';
import {SHEET_URL,parseCells,parseRundownSheet} from '../rundown-sheet.js';

const LIMIT=1024*1024;
const PRIVATE='Sheet belum bisa dibaca. Ubah akses sheet menjadi “Siapa saja yang memiliki link · Pelihat”, atau tempel isi tabnya.';
const allowed=url=>url.protocol==='https:'&&!url.port&&(url.hostname==='docs.google.com'||url.hostname.endsWith('.googleusercontent.com'));

export function sheetLink(value){
  const id=typeof value==='string'&&value.length<=500?SHEET_URL.exec(value.trim())?.[1]:null;
  if(!id)fail(400,'Tautan bukan Google Sheets. Salin tautan dari bilah alamat saat tab rundown terbuka.');
  const gid=/[?#&]gid=(\d{1,12})(?!\d)/.exec(value)?.[1];
  if(!gid)fail(400,'Tautan belum menunjuk ke satu tab. Buka tab rundown dulu, lalu salin tautannya.');
  return {id,gid,url:'https://docs.google.com/spreadsheets/d/'+id+'/edit#gid='+gid};
}

async function read(start,fetcher){
  let url=new URL(start);const signal=AbortSignal.timeout(10000);
  for(let hop=0;hop<4;hop++){
    // Each redirect is checked before it is followed; a private sheet redirects to accounts.google.com.
    if(!allowed(url))fail(409,PRIVATE);
    let r;try{r=await fetcher(url,{redirect:'manual',signal});}catch{fail(502,'Google Sheets tidak menjawab. Coba lagi sebentar.');}
    if(r.status>=300&&r.status<400&&r.headers.get('location')){url=new URL(r.headers.get('location'),url);continue;}
    if([401,403,404].includes(r.status))fail(409,PRIVATE);
    if(!r.ok)fail(502,'Google Sheets tidak menjawab. Coba lagi sebentar.');
    const parts=[];let size=0;
    try{for await(const part of r.body){size+=part.length;if(size>LIMIT)break;parts.push(part);}}catch{fail(502,'Google Sheets tidak menjawab. Coba lagi sebentar.');}
    if(size>LIMIT)fail(409,'Tab ini terlalu besar untuk dibaca.');
    return {type:r.headers.get('content-type')??'',text:Buffer.concat(parts).toString('utf8')};
  }
  fail(409,PRIVATE);
}

export async function readRundownSheet(value,{fetcher=fetch}={}){
  const {id,gid,url}=sheetLink(value),base='https://docs.google.com/spreadsheets/d/'+id;
  const tab=async g=>{const {type,text}=await read(base+'/export?format=csv&gid='+g,fetcher);if(!type.startsWith('text/csv'))fail(409,PRIVATE);try{return parseRundownSheet(parseCells(text));}catch(e){fail(409,e.message);}};
  const sheet=await tab(gid);
  if(sheet.kind!=='field'||!sheet.master)return {url,sheet};
  // FIELD only shows what its MASTER holds, so prefer the MASTER tab that it names.
  // shortcut: tab names come from the public preview page (no API key); if Google changes that page, the FIELD content is used.
  try{
    const {text}=await read(base+'/htmlview',fetcher);
    for(const [,name,g] of text.matchAll(/items\.push\(\{name: ("(?:[^"\\]|\\.)*").{0,400}?gid: "(\d{1,12})"/gs)){
      let label;try{label=JSON.parse(name.replace(/\\x([0-9a-f]{2})/gi,'\\u00$1').replace(/\\([^"\\/bfnrtu])/g,'$1'));}catch{continue;}
      if(label.trim()===sheet.master){const master=await tab(g);if(master.kind==='master')return {url,sheet:{...master,master:sheet.master}};break;}
    }
  }catch{/* Fall back to the FIELD content. */}
  return {url,sheet};
}

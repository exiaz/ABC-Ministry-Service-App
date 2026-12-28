// 2G-2: pure parser and mapper for the history import (riwayat-v2, columns A:W).
// No I/O. Input: result of readWorkbook({allSheets:true,cellTypes:true}). Spec: docs/msa-plan/SPEC-2G-impor.md.
// Rules: nothing is truncated or repaired silently; a bad value is an error or a review flag, never a guess.
import {historyHeaders} from './msa-sheet-templates.mjs';

export const columnIds=['service_date','start_time','organization_name','program_name','period','service_name','partner_name','partner_contact','location','theme','puppet_story','activity_type','internal_pic','team_names','team_count','children_count','adults_count','documentation_url','workbook_url','notes','event_id','time_notes','attendance_session_id'];
// Limits match the event model (eventInput/extraInput) so an imported event stays editable.
const textLimits={organization_name:180,program_name:120,period:60,service_name:120,partner_name:180,partner_contact:200,location:180,theme:120,puppet_story:300,activity_type:80,internal_pic:200,team_names:500,notes:1000,time_notes:200};
const singleLine=new Set(['organization_name','program_name','period','service_name','partner_name','location','theme','activity_type']);
const counts=['team_count','children_count','adults_count'];
const urls=['documentation_url','workbook_url'];
const idPattern=/^[A-Za-z0-9_-]{1,128}$/;
const norm=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
const wanted=historyHeaders.map(norm);
const textTypes=new Set(['s','inlineStr','str']);

const cellText=cell=>cell===undefined||cell===null?'':String(cell.value??'').trim();
const blankRow=row=>!row||row.every(cell=>!cellText(cell));

function findHeader(rows){
  for(let i=0;i<Math.min(rows.length,10);i++){
    const labels=(rows[i]??[]).map(cell=>norm(cellText(cell)));
    if(labels.some(l=>/^nama (siswa|anak)$/.test(l))||labels.includes('nama')&&(labels.includes('total')||labels.includes('poin')))return {index:i,kind:'matrix'};
    if(wanted.every((label,col)=>labels[col]===label))return {index:i,kind:'riwayat'};
  }
  const loose=rows.slice(0,10).some(row=>{const l=(row??[]).map(cell=>norm(cellText(cell)));return l.includes('tanggal')&&l.includes('nama pelayanan');});
  return {index:-1,kind:'unknown',reason:loose?'header-mismatch':'no-header'};
}

function validDate(y,m,d){const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d&&y>=2000&&y<=2100;}
const iso=(y,m,d)=>String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
const cellType=cell=>cell?.type==='formula'?cell.cachedType:cell?.type;
export function parseDate(cell,date1904=false){
  const text=cellText(cell),type=cellType(cell);
  if(!text)return {blank:true};
  if(cell&&!textTypes.has(type)){
    const serial=Number(text);
    if(!Number.isFinite(serial)||serial<1)return {error:'date-invalid'};
    const t=new Date((date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,30))+Math.floor(serial)*864e5);
    const y=t.getUTCFullYear(),m=t.getUTCMonth()+1,d=t.getUTCDate();
    return validDate(y,m,d)?{value:iso(y,m,d)}:{error:'date-invalid'};
  }
  const match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if(!match)return {error:'date-invalid'};
  const [d,m,y]=[Number(match[1]),Number(match[2]),Number(match[3])];
  return validDate(y,m,d)?{value:iso(y,m,d)}:{error:'date-invalid'};
}
export function parseTime(cell){
  const text=cellText(cell),type=cellType(cell);
  if(!text)return {blank:true};
  if(cell&&!textTypes.has(type)){
    const fraction=Number(text);
    if(!Number.isFinite(fraction)||fraction<0||fraction>=1)return {error:'time-invalid'};
    const minutes=Math.round(fraction*1440);
    if(minutes>=1440)return {error:'time-invalid'};
    return {value:String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')};
  }
  const match=/^(\d{1,2}):(\d{2})$/.exec(text);
  return match&&Number(match[1])<24&&Number(match[2])<60?{value:match[1].padStart(2,'0')+':'+match[2]}:{error:'time-invalid'};
}
function parseCount(cell){
  const text=cellText(cell);
  if(!text)return {value:null};
  const n=Number(text);
  // Typed as text, "1.000" may be one or one thousand: refused, never guessed. A number cell has no such doubt.
  return (textTypes.has(cellType(cell))?/^\d+$/:/^\d+(\.0+)?$/).test(text)&&Number.isSafeInteger(n)&&n<=100000?{value:n}:{error:'count-invalid'};
}
function parseUrl(cell){
  const text=cellText(cell);
  if(!text)return {value:null};
  let u;try{u=new URL(text);}catch{return {error:'url-invalid'};}
  return text.length<=500&&!/[\s\p{Cc}]/u.test(text)&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?{value:text}:{error:'url-invalid'};
}
function parseText(cell,max,oneLine=false){
  const text=cellText(cell);
  if(/[\p{Cc}\p{Cf}\p{Cs}]/u.test(oneLine?text:text.replace(/\r?\n|\t/g,'')))return {error:'text-invalid'};
  return text.length>max?{error:'text-too-long'}:{value:text||null};
}

// Period rules of schema-sheets-v1: Natal season Dec Y–Jan Y+1 is "Natal Y"; Goes to School school year July–June; other programs calendar year.
export function derivePeriod(date,programName){
  const [y,m]=date.split('-').map(Number),program=norm(programName);
  if(program.includes('natal'))return m===12?{value:'Natal '+y}:m===1?{value:'Natal '+(y-1)}:{value:null,review:'period-natal-month'};
  if(program.includes('goes to school'))return m>=7?{value:'TA '+y+'/'+(y+1)}:{value:'TA '+(y-1)+'/'+y};
  return {value:String(y)};
}
export const duplicateKey=row=>row.service_date?row.service_date+'|'+norm(row.location||row.partner_name||row.service_name):null;

// numbers: the row number of each entry as the spreadsheet shows it; a file leaves blank rows out.
export function parseRiwayatRows(rows,headerIndex,{date1904=false,existingKeys=new Set(),numbers}={}){
  const out=[],seen=new Set();
  for(let i=headerIndex+1;i<rows.length;i++){
    if(blankRow(rows[i]))continue;
    const cells=rows[i],errors=[],review=[],row={};
    const fail=(column,code)=>errors.push({column,code});
    columnIds.forEach((id,col)=>{
      const cell=cells[col];
      let r;
      if(id==='service_date'){r=parseDate(cell,date1904);if(r.blank){row[id]=null;review.push({column:id,code:'date-missing'});return;}}
      else if(id==='start_time'){r=parseTime(cell);if(r.blank){row[id]=null;return;}}
      else if(counts.includes(id)||id==='children_count'||id==='adults_count')r=parseCount(cell);
      else if(urls.includes(id))r=parseUrl(cell);
      else if(id==='event_id'||id==='attendance_session_id'){const t=cellText(cell);r=!t?{value:null}:idPattern.test(t)?{value:t}:{error:'id-invalid'};}
      else r=parseText(cell,textLimits[id],singleLine.has(id));
      if(r.error){fail(id,r.error);row[id]=null;}else row[id]=r.value;
    });
    if(!row.service_name&&!errors.some(e=>e.column==='service_name'))fail('service_name','required');
    else if(row.service_name&&row.service_name.length<2)fail('service_name','text-too-short');
    if(row.service_date){
      const derived=derivePeriod(row.service_date,row.program_name);
      if(derived.review)review.push({column:'period',code:derived.review});
      if(!row.period){row.period=derived.value;}
      else if(derived.value&&row.period!==derived.value)review.push({column:'period',code:'period-mismatch'});
    }
    // The recap export notes a cancelled service. It needs a choice, and it must not make its replacement a duplicate.
    const cancelled=/^dibatalkan\b/i.test(row.notes??'');if(cancelled)review.push({column:'notes',code:'cancelled'});
    const {partner_contact:contact,...event}=row;
    const key=duplicateKey(row);
    let status=errors.length?'galat':review.length?'perlu-ditinjau':'baru';
    if(!errors.length&&key){
      if(seen.has(key)||existingKeys.has(key))status='duplikat';
      else if(!cancelled)seen.add(key);
    }
    out.push({row:numbers?.[i]??i+1,status,event,contact,duplicateKey:key,errors,review});
  }
  return out;
}

// Main entry: workbook = {sheets:[{name,hidden,rows,numbers}],date1904}. includeHidden: Set of tab names or true.
export function parseHistoryWorkbook(workbook,{includeHidden=new Set(),existingKeys=new Set()}={}){
  const tabs=workbook.sheets.map(sheet=>{
    const head=findHeader(sheet.rows),tab={name:sheet.name,hidden:sheet.hidden,kind:head.kind,reason:head.reason??null,skipped:false,rows:[]};
    if(head.kind==='matrix'){tab.reason='attendance-matrix';return tab;}
    if(head.kind!=='riwayat')return tab;
    if(sheet.hidden&&!(includeHidden===true||includeHidden.has?.(sheet.name))){tab.skipped=true;tab.reason='hidden';return tab;}
    tab.rows=parseRiwayatRows(sheet.rows,head.index,{date1904:workbook.date1904,existingKeys,numbers:sheet.numbers});
    return tab;
  });
  // A duplicate across tabs is also flagged: later tab loses.
  const seen=new Set();
  for(const tab of tabs)for(const r of tab.rows){
    if(r.status==='galat'||!r.duplicateKey)continue;
    if(r.status==='duplikat'){continue;}
    if(seen.has(r.duplicateKey))r.status='duplikat';else if(!r.review.some(x=>x.code==='cancelled'))seen.add(r.duplicateKey);
  }
  const summary={baru:0,'perlu-ditinjau':0,duplikat:0,galat:0};
  for(const tab of tabs)for(const r of tab.rows)summary[r.status]++;
  return {tabs,summary};
}

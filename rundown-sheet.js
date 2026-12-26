// Reads the team's MASTER / FIELD rundown tab (Google Sheets) and merges it into a rundown draft.
// Pure module, shared by the browser (pasted cells) and backend/msa-sheet-source.mjs (sheet link). It never writes.
export const SHEET_URL=/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,100})(?:\/[^\s]*)?$/;

// Quoted CSV/TSV. Copied Google Sheets cells arrive as TSV with the same quoting rules.
export function parseCells(text){
  const s=String(text??'').replace(/\r\n?/g,'\n'),sep=/\t/.test(s)?'\t':',',rows=[[]];let cell='',quoted=false;
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(quoted){if(c!=='"')cell+=c;else if(s[i+1]==='"'){cell+='"';i++;}else quoted=false;}
    else if(c==='"'&&cell==='')quoted=true;
    else if(c===sep||c==='\n'){rows.at(-1).push(cell);cell='';if(c==='\n')rows.push([]);}
    else cell+=c;
  }
  rows.at(-1).push(cell);return rows;
}

const norm=v=>String(v??'').replace(/\s+/g,' ').trim().toUpperCase();
const blank=v=>/^(-|—|BELUM DIISI)?$/.test(norm(v));
const clock=v=>{const m=/^(\d{1,2})[:.](\d{2})$/.exec(String(v??'').trim());return m&&+m[1]<24&&+m[2]<60?m[1].padStart(2,'0')+':'+m[2]:'';};
const MONTHS=['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGU','SEP','OKT','NOV','DES'],ALIAS={MAY:'MEI',AUG:'AGU',AGT:'AGU',OCT:'OKT',DEC:'DES'};
function isoDate(v){
  const m=/(\d{1,2})\s+([A-Z]{3})[A-Z]*\s+(\d{4})/.exec(norm(v));if(!m)return '';
  const month=MONTHS.indexOf(ALIAS[m[2]]??m[2])+1;return month?m[3]+'-'+String(month).padStart(2,'0')+'-'+m[1].padStart(2,'0'):'';
}

// Returns {kind:'master'|'field',master?,date,start,header,prepIndex,items,groups,supplies,evaluation,cuts} or throws an Indonesian error.
export function parseRundownSheet(rows){
  let cuts=0;
  const cut=(v,max)=>{if(v.length>max)cuts++;return v.slice(0,max).trim();};
  // Same character rules as the server: single-line text has no control characters, long text keeps line breaks.
  const line=(v,max)=>blank(v)?'':cut(String(v).replace(/\s+/g,' ').replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu,'').trim(),max);
  const multi=(v,max)=>blank(v)?'':cut(String(v).replace(/[^\P{Cc}\n]|[\p{Cf}\p{Cs}]/gu,' ').trim(),max);
  const find=(row,...names)=>row.findIndex(c=>names.some(n=>norm(c).startsWith(n)));
  const head=rows.findIndex(r=>find(r,'AGENDA')>=0&&find(r,'MENIT')>=0&&find(r,'PIC')>=0);
  if(head<0)throw Error('Format tab tidak dikenali. Pakai tab MASTER atau FIELD yang memiliki kolom AGENDA, PIC dan MENIT.');
  const h=rows[head],kind=find(h,'STATUS')>=0?'master':'field',top=rows.slice(0,head);
  const col={agenda:find(h,'AGENDA'),pic:find(h,'PIC'),minutes:find(h,'MENIT'),start:find(h,'MULAI'),status:find(h,'STATUS'),support:find(h,'SUPPORT'),needs:find(h,'NEEDS','PERLENGKAPAN'),cue:find(h,'CUE','FIELD CUE'),prep:find(h,'PERSIAPAN'),
    // In FIELD the text column is what the group reads, so it always becomes the brief.
    brief:kind==='field'?find(h,'BRIEF','BREAKDOWN','DETAILS'):find(h,'BRIEF'),detail:kind==='field'?-1:find(h,'BREAKDOWN')};
  const at=(row,i)=>i<0?'':row[i]??'';
  // Value to the right of a label, or after "Label:" inside a combined FIELD line.
  const after=label=>{for(const r of top){const i=r.findIndex(c=>norm(c)===label);if(i>=0&&!blank(r[i+1]))return r[i+1];}return '';};
  const inline=label=>{for(const r of top)for(const c of r)for(const part of String(c).split('|')){const m=/^\s*([^:]+):\s*(.*)$/s.exec(part);if(m&&norm(m[1]).startsWith(label)&&!blank(m[2]))return m[2].trim();}return '';};
  const items=[];let marked=-1,marks=false;let notice=line(after('PERHATIKAN'),300),end=rows.length;
  for(let n=head+1;n<rows.length;n++){
    const r=rows[n];if(find(r,'PERSIAPAN BARANG','EVALUASI PELAYANAN')===0){end=n;break;}
    const agenda=line(at(r,col.agenda),80);if(!agenda)continue;
    const minutes=/^\d{1,3}$/.test(String(at(r,col.minutes)).trim())?Number(at(r,col.minutes)):null,start=clock(at(r,col.start));
    if(kind==='field'&&norm(agenda)==='NOTE'&&minutes===null&&!start){notice||=multi(at(r,col.brief),300);continue;}
    const status=norm(at(r,col.status));
    items.push({agenda,minutes:minutes!==null&&minutes<=600?minutes:null,start,pics:String(at(r,col.pic)).split(/[,\n]/).map(p=>line(p,80)).filter(Boolean).slice(0,10),
      // Only columns that the tab has: a missing one must not empty the MSA value.
      ...(col.brief>=0?{brief:multi(at(r,col.brief),500)}:{}),...(col.cue>=0?{cue:line(at(r,col.cue),200)}:{}),
      ...(kind==='master'?{...(col.detail>=0?{detail:multi(at(r,col.detail),1000)}:{}),...(col.support>=0?{support:line(at(r,col.support),200)}:{}),...(col.needs>=0?{needs:multi(at(r,col.needs),300)}:{}),approval:/^(SKIP|DILEWATI)/.test(status)?'skipped':/^(APPROVED|DISETUJUI)/.test(status)?'approved':'pending'}:{})});
    // The MSA workbook says per item whether it is preparation.
    const mark=norm(at(r,col.prep));marks||=!!mark;if(mark==='YA')marked=items.length-1;
  }
  if(!items.length)throw Error('Tab ini belum berisi agenda.');
  if(items.length>60)throw Error('Tab ini berisi lebih dari 60 agenda.');
  const start=clock(after('MULAI PELAYANAN'))||clock(inline('MULAI')),departure=clock(after('BERANGKAT'))||clock(inline('BERANGKAT'));
  // "Prepare sampai" names the last preparation item; without it (FIELD) preparation is every row above the first one that starts with the service or later, so rows past midnight stay in the service.
  const until=norm(after('PREPARE SAMPAI')),named=until?items.findIndex(i=>norm(i.agenda)===until):-1;
  const first=start?items.findIndex(i=>i.start&&i.start>=start):-1;
  const theme=top.flat().map(String).find(c=>/^\s*TEMA\s*:/i.test(c))?.split('|')??[];
  const header={verse:line(after('AYAT')||theme[1]||'',300),notice,departureTime:departure,timekeeper:line(after('TIMEKEEPER'),80),documentation:line(after('DOKUMENTASI')||inline('DOKUMENTASI'),80)};
  const out={kind,master:line(after('SUMBER MASTER'),200),date:isoDate(after('TANGGAL'))||isoDate(top.flat().find(c=>/RUNDOWN\s*\|/i.test(c))),start,header,
    prepIndex:marks?marked:named>=0?named:first>=0?first-1:start?items.findLastIndex(i=>i.start&&i.start<start):-1,items,groups:[],supplies:[],evaluation:[]};
  const table=(test,each)=>{const n=rows.findIndex((r,k)=>k>=end&&test(r));if(n<0)return;for(const r of rows.slice(n+1)){if(find(r,'EVALUASI PELAYANAN')===0)break;each(rows[n],r);}};
  table(r=>find(r,'BARANG')>0,(t,r)=>{
    const item=line(at(r,find(t,'BARANG')),80),name=line(at(r,find(t,'KELOMPOK')),80);
    if(item&&out.supplies.length<60)out.supplies.push({item,preparedBy:line(at(r,find(t,'PREPARE')),80),ready:norm(at(r,find(t,'SIAP')))==='TRUE',broughtBy:line(at(r,find(t,'BRING')),80)});
    if(name&&out.groups.length<30)out.groups.push({name,mentor:line(at(r,find(t,'MENTOR')),80)});
  });
  table(r=>find(r,'ASPEK')>0,(t,r)=>{const aspect=line(at(r,find(t,'ASPEK')),80);if(aspect&&out.evaluation.length<30)out.evaluation.push({aspect,note:multi(at(r,find(t,'CATATAN')),1000),followUp:multi(at(r,find(t,'TINDAK')),1000)});});
  return {...out,cuts};
}

// Rows with the same name keep their ID; the n-th duplicate matches the n-th duplicate.
function matcher(rows,name){const left=new Map();for(const r of rows){const k=norm(r[name]);left.set(k,[...(left.get(k)??[]),r]);}return v=>left.get(norm(v))?.shift();}
const ITEM_FIELDS=['agenda','minutes','brief','cue','detail','support','needs','approval'];
const text=v=>v===undefined||v===null?'':String(v);

// Merges a parsed tab into the editor draft {header,prep,items[{key,...}],groups,supplies,evaluation}. The sheet decides the order and the items;
// a column that the tab does not have, and a section or header value that is empty there, keeps the MSA value.
export function mergeSheet(doc,sheet,newKey){
  const old=matcher(doc.items,'agenda'),used=new Set(),report={added:[],changed:[],removed:[]};
  const items=sheet.items.map(({start,pics,...row})=>{
    const prev=old(row.agenda),next={...(prev??{key:newKey(),brief:'',cue:'',briefAuto:false,approval:'pending'}),...row};
    next.pics=pics.map(label=>prev?.pics?.find(p=>p.label===label)??{label});
    // An automatic brief stays automatic until the sheet holds its own text.
    if(prev?.briefAuto){if(row.brief&&row.brief!==prev.brief)next.briefAuto=false;else next.brief=prev.brief;}
    if(!prev)report.added.push(next.agenda);
    else{used.add(prev);if(ITEM_FIELDS.some(f=>text(prev[f])!==text(next[f]))||JSON.stringify((prev.pics??[]).map(p=>p.label))!==JSON.stringify(pics))report.changed.push(next.agenda);}
    return next;
  });
  report.removed=doc.items.filter(i=>!used.has(i)).map(i=>i.agenda);
  const shared=doc.items.filter(i=>used.has(i)).map(i=>i.key);report.moved=JSON.stringify(shared)!==JSON.stringify(items.map(i=>i.key).filter(k=>shared.includes(k)));
  const header={...doc.header,...Object.fromEntries(Object.entries(sheet.header).filter(([,v])=>v))};
  const list=(key,name)=>{if(!sheet[key].length)return doc[key];const match=matcher(doc[key],name);return sheet[key].map(r=>({...match(r[name]),...r}));};
  const next={...doc,header,items,prep:sheet.prepIndex>=0?items[sheet.prepIndex].key:null,groups:list('groups','name'),supplies:list('supplies','item'),evaluation:list('evaluation','aspect')};
  const plain=d=>JSON.stringify([Object.entries(d.header).filter(([,v])=>v).sort(),d.prep,...['groups','supplies','evaluation'].map(k=>d[k].map(r=>Object.entries(r).filter(([f,v])=>f!=='id'&&v).sort()))]);
  report.other=plain(doc)!==plain(next);
  return {doc:next,report};
}

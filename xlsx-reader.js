// Bounded OOXML reader for student import. Uses browser XML and native ZIP decompression.
const limit=20*1024*1024,expandedLimit=64*1024*1024;
export async function readWorkbook(input,{parseXml=text=>new DOMParser().parseFromString(text,'application/xml'),cellTypes=false,allSheets=false,maxRows=allSheets?2000:5004,maxSheets=40,maxBytes=allSheets?5*1024*1024:limit,allowFormulas=false}={}){
  const bytes=new Uint8Array(input instanceof ArrayBuffer?input:await input.arrayBuffer());
  const max=Math.min(limit,maxBytes);if(bytes.length>max||bytes.length<22)throw Error(`Berkas XLSX harus valid dan maksimal ${Math.ceil(max/1048576)} MB.`);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),decoder=new TextDecoder('utf-8',{fatal:true});
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('Berkas bukan XLSX ZIP yang didukung.');
  const count=view.getUint16(end+10,true),central=view.getUint32(end+16,true);
  if(count>512||central>=end||view.getUint16(end+4,true)||view.getUint16(end+6,true))throw Error('Struktur XLSX tidak didukung.');
  const files=new Map();let offset=central,total=0;
  for(let i=0;i<count;i++){
    if(offset+46>end||view.getUint32(offset,true)!==0x02014b50)throw Error('Direktori XLSX rusak.');
    const flags=view.getUint16(offset+8,true),method=view.getUint16(offset+10,true),crc=view.getUint32(offset+16,true),size=view.getUint32(offset+20,true),expanded=view.getUint32(offset+24,true),nameLength=view.getUint16(offset+28,true),extra=view.getUint16(offset+30,true),comment=view.getUint16(offset+32,true),local=view.getUint32(offset+42,true);
    if(offset+46+nameLength+extra+comment>end)throw Error('Direktori XLSX terpotong.');
    const name=decoder.decode(bytes.slice(offset+46,offset+46+nameLength));
    total+=expanded;
    if(flags&1||![0,8].includes(method)||total>expandedLimit||name.startsWith('/')||name.includes('..')||name.includes('\\')||files.has(name))throw Error('XLSX terenkripsi, terlalu besar atau tidak didukung.');
    files.set(name,{method,crc,size,expanded,local});offset+=46+nameLength+extra+comment;
  }
  async function xml(name,optional=false){
    const file=files.get(name);if(!file){if(optional)return null;throw Error('Bagian XLSX tidak ditemukan: '+name);}
    const p=file.local;
    if(p+30>central||view.getUint32(p,true)!==0x04034b50)throw Error('Bagian ZIP rusak.');
    const start=p+30+view.getUint16(p+26,true)+view.getUint16(p+28,true);
    if(start+file.size>central)throw Error('Bagian ZIP terpotong.');
    let data=bytes.slice(start,start+file.size);
    if(file.method===8){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')),reader=stream.getReader(),parts=[];let length=0;
      while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>file.expanded||length>expandedLimit){await reader.cancel();throw Error('Ukuran data XLSX tidak valid.');}parts.push(value);}
      data=new Uint8Array(length);let at=0;for(const part of parts){data.set(part,at);at+=part.length;}
    }
    if(data.length!==file.expanded)throw Error('Ukuran bagian XLSX tidak cocok.');
    let crc=-1;for(const b of data){crc^=b;for(let n=0;n<8;n++)crc=crc>>>1^((crc&1)?0xedb88320:0);}
    if(((crc^-1)>>>0)!==file.crc)throw Error('Checksum XLSX tidak cocok.');
    const text=decoder.decode(data);
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Deklarasi entitas XML tidak didukung.');
    const doc=parseXml(text);
    if(doc.getElementsByTagNameNS('*','parsererror').length)throw Error('XML pada XLSX rusak.');return doc;
  }
  const workbook=await xml('xl/workbook.xml'),relationships=await xml('xl/_rels/workbook.xml.rels');
  const sheetNodes=[...workbook.getElementsByTagNameNS('*','sheet')];
  if(!sheetNodes.length)throw Error('Tidak ada worksheet.');
  if(allSheets&&sheetNodes.length>maxSheets)throw Error('Maksimal '+maxSheets+' tab dalam satu berkas.');
  const shared=await xml('xl/sharedStrings.xml',true),strings=shared?[...shared.getElementsByTagNameNS('*','si')].map(si=>[...si.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')):[];
  let rowTotal=0;
  async function readSheet(sheet){
    const relationship=[...relationships.getElementsByTagNameNS('*','Relationship')].find(r=>r.getAttribute('Id')===(sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheet.getAttribute('r:id')));
    if(!relationship||relationship.getAttribute('TargetMode')==='External')throw Error('Worksheet eksternal tidak didukung.');
    let target=relationship.getAttribute('Target');
    if(target.startsWith('/'))target=target.slice(1);else target='xl/'+target.replace(/^\.\//,'');
    if(target.includes('..'))throw Error('Lokasi worksheet tidak valid.');
    const worksheet=await xml(target),rows=[],numbers=[];
    for(const row of worksheet.getElementsByTagNameNS('*','row')){
      if(allSheets?++rowTotal>maxRows:rows.length>=maxRows)throw Error(allSheets?'Maksimal '+maxRows+' baris dalam satu impor.':'Maksimal 5000 siswa dalam satu impor.');
      const cells=[];
      for(const cell of row.getElementsByTagNameNS('*','c')){
        const formula=cell.getElementsByTagNameNS('*','f').length>0;
        if(formula&&!(allowFormulas&&cellTypes))throw Error('Impor hanya menerima nilai, bukan formula. Salin sebagai nilai di Excel terlebih dahulu.');
        const ref=cell.getAttribute('r'),match=/^([A-Z]+)\d+$/.exec(ref||'');
        if(!match)throw Error('Referensi sel XLSX tidak valid.');
        let column=0;for(const char of match[1])column=column*26+char.charCodeAt(0)-64;column--;
        // A tab of another kind (attendance per week) may be wider; the caller only looks at the first columns.
        if(column>=50){if(allSheets)continue;throw Error('Maksimal 50 kolom untuk impor siswa.');}
        const type=cell.getAttribute('t'),value=cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';
        if(cellTypes&&type==='s'&&(!/^\d+$/.test(value)||strings[Number(value)]===undefined))throw Error('Referensi string XLSX tidak valid.');
        if(cellTypes&&(column<0||Object.hasOwn(cells,column)))throw Error('Referensi sel XLSX berulang.');
        const content=type==='s'?strings[Number(value)]??'':type==='inlineStr'?[...cell.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(''):value;
        // allowFormulas: the cached result is kept and marked, so the caller decides; formulas are never evaluated.
        cells[column]=cellTypes?(formula?{type:'formula',cachedType:type,value:content}:{type,value:content}):content;
      }
      // Row number as the spreadsheet shows it: blank rows are often left out of the file. Always rising, so it stays unique; 1048576 is the last row of a sheet.
      const shown=Number(row.getAttribute('r')),last=numbers.at(-1)??0;
      numbers.push(Number.isInteger(shown)&&shown>last&&shown<=1048576?shown:last+1);rows.push(cells);
    }
    return {rows,numbers};
  }
  const date1904=workbook.getElementsByTagNameNS('*','workbookPr')[0]?.getAttribute('date1904'),is1904=date1904==='1'||date1904==='true';
  if(allSheets){
    const sheets=[];
    for(const node of sheetNodes){const state=node.getAttribute('state');sheets.push({name:node.getAttribute('name'),hidden:state==='hidden'||state==='veryHidden',...await readSheet(node)});}
    return {sheets,date1904:is1904};
  }
  const first=await readSheet(sheetNodes[0]);
  return {...first,date1904:is1904,sheetName:sheetNodes[0].getAttribute('name')};
}
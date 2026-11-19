// Small, dependency-free OOXML workbook packaged in a ZIP with uncompressed entries.
export function buildWorkbook(rows,{sheetName='SIMULASI - Data Fiktif',sheets=[{name:sheetName.slice(0,31),rows}],definedNames={}}={}) {
  const enc = new TextEncoder();
  const xml = s => String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
  const col = n => {let s=''; for(n++;n;n=Math.floor((n-1)/26)) s=String.fromCharCode(65+(n-1)%26)+s; return s;};
  const seen=new Set();
  if(!Array.isArray(sheets)||!sheets.length||sheets.length>100||sheets.every(s=>s.hidden))throw Error('Workbook memerlukan 1–100 sheet dan minimal satu sheet terlihat.');
  for(const s of sheets){
    if(typeof s.name!=='string'||!s.name.trim()||s.name.length>31||/[\\/*?:\[\]\u0000-\u001F]/.test(s.name)||seen.has(s.name.toLowerCase()))throw Error('Nama sheet tidak valid atau berulang.');
    seen.add(s.name.toLowerCase());
    if(!Array.isArray(s.rows)||s.rows.length>1048576||s.rows.some(r=>r!=null&&(!Array.isArray(r)||r.length>16384)))throw Error('Ukuran worksheet tidak valid.');
  }
  const formats={date:1,time:2,percent:3};
  const rangeCells=range=>{
    const m=/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(range);
    if(!m)throw Error('Rentang worksheet tidak valid.');
    const index=c=>[...c].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;
    return {r1:+m[2]-1,r2:+(m[4]??m[2])-1,c1:index(m[1]),c2:index(m[3]??m[1])};
  };
  function worksheet(s){
    const data=Array.from(s.rows,r=>Array.from(r??[]));
    for(const {range,format} of s.formats??[]){
      if(!formats[format])throw Error('Format sel tidak valid.');
      const {r1,r2,c1,c2}=rangeCells(range);
      for(let r=r1;r<=r2;r++){data[r]??=[];for(let c=c1;c<=c2;c++)data[r][c]={...(data[r][c]&&typeof data[r][c]==='object'&&!(data[r][c] instanceof Date)?data[r][c]:{value:data[r][c]??''}),format};}
    }
    const cells=data.map((row,r)=>`<row r="${r+1}">${Array.from(row,(input,c)=>{
      if(input==null)return '';
      const date=input instanceof Date,typed=input&&typeof input==='object'&&!date;
      const value=date?input:typed?input.value:input,format=date?'date':typed?input.format:undefined;
      if(format&&!formats[format])throw Error('Format sel tidak valid.');
      const isFormula=typed&&Object.hasOwn(input,'formula');
      const style=r===s.headerRow-1||s.name==='REKAP'&&r===16?4:isFormula?(formats[format]?formats[format]+5:5):formats[format]??0;
      const ref=`<c r="${col(c)}${r+1}" s="${style}"`;
      if(isFormula){
        if(typeof input.formula!=='string'||!input.formula.trim())throw Error('Formula harus berupa teks eksplisit.');
        const f=input.formula.replace(/^=/,'').split('"').map((part,i)=>i%2?part:part.replace(/\bFILTER\(/g,'_xlfn._xlws.FILTER(').replace(/\bTEXTJOIN\(/g,'_xlfn.TEXTJOIN(')).join('"');
        return `${ref}><f${f.includes('_xlfn._xlws.FILTER(')?` t="array" ref="${col(c)}${r+1}"`:''}>${xml(f)}</f></c>`;
      }
      if(value instanceof Date){if(!Number.isFinite(value.getTime()))throw Error('Tanggal tidak valid.');return `${ref}><v>${value.getTime()/86400000+25569}</v></c>`;}
      if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Angka harus terbatas.');return `${ref}><v>${value}</v></c>`;}
      if(typeof value==='boolean')return `${ref} t="b"><v>${value?1:0}</v></c>`;
      if(value!=null&&typeof value!=='string')throw Error('Tipe sel tidak didukung.');
      return `${ref} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const x=s.freeze?.columns??0,y=s.freeze?.rows??0;
    const views=`<sheetViews><sheetView workbookViewId="0">${x||y?`<pane${x?` xSplit="${x}"`:''}${y?` ySplit="${y}"`:''} topLeftCell="${col(x)}${y+1}" activePane="${x&&y?'bottomRight':x?'topRight':'bottomLeft'}" state="frozen"/>`:''}</sheetView></sheetViews>`;
    const validations=(s.validations??[]).map(v=>{
      rangeCells(v.range);
      if(!['list','decimal','whole','date','boolean'].includes(v.type))throw Error('Validasi worksheet tidak didukung.');
      if(v.type==='list'&&!Object.hasOwn(definedNames,v.values))throw Error('Daftar validasi tidak ditemukan.');
      const type=v.type==='boolean'?'list':v.type,values=v.type==='boolean'?['"TRUE,FALSE"']:v.type==='list'?[v.values]:v.values;
      return `<dataValidation type="${type}"${type==='list'?'':' operator="between"'} allowBlank="1" showErrorMessage="1" errorStyle="stop" sqref="${xml(v.range)}">${values.map((f,i)=>`<formula${i+1}>${xml(f)}</formula${i+1}>`).join('')}</dataValidation>`;
    });
    return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${s.print?'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>':''}${views}<cols>${(s.widths??Array(8).fill(25)).map((width,i)=>{if(!Number.isFinite(width)||width<=0||width>255)throw Error('Lebar kolom tidak valid.');return `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"${s.hiddenColumns?.includes(i)?' hidden="1"':''}/>`;}).join('')}</cols><sheetData>${cells}</sheetData>${s.merges?.length?`<mergeCells count="${s.merges.length}">${s.merges.map(range=>{rangeCells(range);return `<mergeCell ref="${xml(range)}"/>`;}).join('')}</mergeCells>`:''}${validations.length?`<dataValidations count="${validations.length}">${validations.join('')}</dataValidations>`:''}${s.print?`<pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="${s.print.orientation==='landscape'?'landscape':'portrait'}" fitToWidth="1" fitToHeight="0"/>`:''}</worksheet>`;
  }
  const nameEntries=Object.entries(definedNames).map(([name,range])=>{
    if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)||/^[A-Za-z]+\d+$/.test(name))throw Error('Nama daftar tidak valid.');
    return `<definedName name="${xml(name)}">${xml(range)}</definedName>`;
  });
  sheets.forEach((s,i)=>{if(s.print){
    rangeCells(s.print.area);
    const quoted="'"+s.name.replace(/'/g,"''")+"'!";
    nameEntries.push(`<definedName name="_xlnm.Print_Area" localSheetId="${i}">${xml(quoted+s.print.area.replace(/([A-Z]+)(\d+)/g,'$$$1$$$2'))}</definedName>`);
    if(s.print.repeatRows){if(!/^\$\d+:\$\d+$/.test(s.print.repeatRows))throw Error('Header cetak tidak valid.');nameEntries.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(quoted+s.print.repeatRows)}</definedName>`);}
  }});
  const styleXf=(id=0,font=0,fill=0)=>`<xf numFmtId="${id}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`;
  const files = {
    '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}"${s.hidden?' state="hidden"':''} r:id="rId${i+1}"/>`).join('')}</sheets>${nameEntries.length?`<definedNames>${nameEntries.join('')}</definedNames>`:''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml':`<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">${styleXf()+styleXf(164)+styleXf(20)+styleXf(10)+styleXf(0,1,2)+styleXf(0,0,3)+styleXf(164,0,3)+styleXf(20,0,3)+styleXf(10,0,3)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  };
  sheets.forEach((s,i)=>{files[`xl/worksheets/sheet${i+1}.xml`]=worksheet(s);});
  function crc32(bytes) { let crc=-1; for (const b of bytes) {crc^=b; for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);} return (crc^-1)>>>0; }
  const chunks=[], central=[]; let offset=0, centralLength=0;
  function header(size) { const a=new Uint8Array(size); return [a,new DataView(a.buffer)]; }
  for(const [name,body] of Object.entries(files)) {
    const n=enc.encode(name),b=enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+body),crc=crc32(b);
    const [h,v]=header(30); v.setUint32(0,0x04034b50,true); v.setUint16(4,20,true); v.setUint32(14,crc,true); v.setUint32(18,b.length,true); v.setUint32(22,b.length,true); v.setUint16(26,n.length,true);
    chunks.push(h,n,b);
    const [c,d]=header(46); d.setUint32(0,0x02014b50,true); d.setUint16(4,20,true); d.setUint16(6,20,true); d.setUint32(16,crc,true); d.setUint32(20,b.length,true); d.setUint32(24,b.length,true); d.setUint16(28,n.length,true); d.setUint32(42,offset,true);
    central.push(c,n); centralLength+=46+n.length; offset+=30+n.length+b.length;
  }
  const [end,e]=header(22); e.setUint32(0,0x06054b50,true); e.setUint16(8,Object.keys(files).length,true); e.setUint16(10,Object.keys(files).length,true); e.setUint32(12,centralLength,true); e.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export function exportWorkbook(rows, filename) {
  const blob=buildWorkbook(rows,{sheetName:'Data ABC'});
  const url=URL.createObjectURL(blob),a=document.createElement('a'); a.href=url;a.download=filename;a.click(); setTimeout(()=>URL.revokeObjectURL(url),2000);
}

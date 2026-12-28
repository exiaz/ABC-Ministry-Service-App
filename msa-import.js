import {historyStep as pageStep,msaActiveOrganization,msaFetch,refocus,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';

const root=document.getElementById('partners-root');
const STEPS=['Berkas','Pemetaan','Pratinjau','Konfirmasi','Hasil & Riwayat Impor'];
const STATUS={
  baru:['Baru','circle-check','published'],
  'perlu-ditinjau':['Perlu ditinjau','circle-alert','draft'],
  duplikat:['Duplikat','info','draft'],
  galat:['Galat','circle-alert','cancelled']
};
const NETWORK_ERROR='Server tidak menjawab. Silakan coba lagi.';
let org, history=[], draft, result, step=0, filter='', busy=false;
const rollbackRequests=new Map();
const base=()=>'/api/stage9a/organizations/'+encodeURIComponent(org)+'/imports';
const badge=(label,icon,style)=>`<span class="ui-badge ui-badge--${style}">${uiIcon(icon)}${label}</span>`;
const skipped=()=>badge('Dilewati','ban','cancelled');
const button=(action,label,style='secondary')=>`<button type="button" class="ui-btn ui-btn--${style}" data-act="${action}">${label}</button>`;
const submit=label=>`<button type="submit" class="ui-btn ui-btn--primary">${label}</button>`;
const actions=content=>`<div class="ptn-actions">${content}</div>`;
const field=(id,label,control)=>`<div class="ui-field"><label class="ui-field__label" for="${id}">${label}</label>${control}</div>`;
const reason=(id,label,value='')=>field(id,label,`<textarea class="ui-textarea" id="${id}" name="reason" rows="2" required minlength="3" maxlength="300" aria-describedby="${id}-hint">${uiEsc(value)}</textarea><p class="ui-field__hint" id="${id}-hint">Minimal 3 karakter. Alasan dicatat di jejak perubahan.</p>`);
const stateHtml=(title,text='',error=false)=>`<div class="ui-state${error?' ui-state--error':''}" role="${error?'alert':'status'}"><span class="ui-state__icon">${uiIcon(error?'circle-alert':'info')}</span><h2 class="ui-state__title">${title}</h2>${text?`<p class="ui-state__text">${uiEsc(text)}</p>`:''}</div>`;
const loading=()=>'<div class="ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><p class="ui-state__text">Memuat data impor…</p></div>';
const head=()=>`<header class="ptn-head"><a class="ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">${uiIcon('arrow-left')}</a><div class="ptn-title"><h1>Impor riwayat</h1><p>Tambahkan riwayat pelayanan dari berkas XLSX.</p></div></header>`;
const list=(items,extra='')=>`<ul class="import-list ${extra}">${items.join('')}</ul>`;
const counts=entries=>`<dl class="import-counts">${entries.map(([label,value])=>`<div><dt>${label}</dt><dd>${uiEsc(value??0)}</dd></div>`).join('')}</dl>`;

async function api(suffix,body){
  const options=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
  const response=await msaFetch(base()+suffix,{...options,signal:AbortSignal.timeout(30000)});
  if(response.status===403||response.status===401)throw Object.assign(new Error('Akun Anda tidak punya izin untuk impor riwayat.'),{denied:true});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error(data?.error||'Permintaan gagal. Silakan coba lagi.');
  return data;
}

function denied(){
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+stateHtml('Halaman ini tidak dapat Anda buka','Akun Anda tidak punya izin untuk impor riwayat.',true);
}

async function loadHistory(){
  const data=await api('');
  history=data.imports;
}

function feedback(container,message='',pending=false){
  container.querySelector('.import-feedback').innerHTML=pending?loading():message?stateHtml('Tindakan gagal',message,true):'';
}

async function run(container,work){
  if(busy)return;
  busy=true;
  const controls=[...container.querySelectorAll('button,input,select,textarea')].filter(control=>!control.disabled);
  const pressed=controls.find(control=>control===document.activeElement&&control.matches('button,select'));
  controls.forEach(control=>{control.disabled=true;});
  feedback(container,'',true);
  try{
    await work();
    feedback(container);
  }catch(error){
    feedback(container,error instanceof TypeError||error.name==='TimeoutError'?NETWORK_ERROR:error.message);
    // The pressed button can be far below the message.
    container.querySelector('.import-feedback').scrollIntoView({block:'nearest'});
  }finally{
    busy=false;
    controls.forEach(control=>{control.disabled=false;});
    refocus(pressed);
  }
}

const activeTabs=()=>draft.preview.tabs.filter(tab=>tab.kind==='riwayat'&&!tab.skipped&&tab.rows.length);

function readFile(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.addEventListener('load',()=>resolve(reader.result.split(',')[1]));
    reader.addEventListener('error',()=>reject(new Error('Berkas gagal dibaca.')));
    reader.readAsDataURL(file);
  });
}

function fileStep(){
  const tabs=draft?.preview.tabs??[];
  const tabList=tabs.length?list(tabs.map((tab,index)=>{
    const label=tab.kind==='riwayat'?'Riwayat pelayanan':tab.kind==='matrix'?'Daftar kehadiran anak':'Format tidak dikenal';
    const description=tab.kind==='matrix'?'Tab ini berisi daftar kehadiran anak dan tidak dapat diimpor.'
      :tab.kind==='unknown'?'Format tab ini tidak dikenali dan tidak dapat diimpor.':'';
    const check=tab.hidden
      ?`<label class="import-check"><input type="checkbox" data-hidden-tab="${index}" ${draft.includeHidden.includes(tab.name)?'checked':''}>Sertakan tab ${uiEsc(tab.name)}</label>`:'';
    return `<li class="import-item"><div class="ptn-card__top"><strong>${uiEsc(tab.name)}</strong>${tab.skipped||tab.kind!=='riwayat'?skipped():''}</div><p>${label}${tab.hidden?' · Tersembunyi':''}</p>${description?`<p>${description}</p>`:''}${check}</li>`;
  }),'import-tabs'):draft?stateHtml('Berkas tidak memiliki tab'):'';
  return `<form class="import-panel" data-form="upload">${field('import-file','Berkas XLSX',`<span class="import-file"><input id="import-file" name="file" type="file" accept=".xlsx" aria-describedby="import-file-hint" required><span class="ui-btn ui-btn--gray" aria-hidden="true">Pilih berkas</span><span id="import-file-name">Belum ada berkas dipilih</span></span><p class="ui-field__hint" id="import-file-hint">Ukuran maksimal 5 MB.</p>`)}${actions(submit('Periksa berkas'))}</form>
    ${draft?`<p>Berkas diperiksa <strong>${uiEsc(draft.fileName)}</strong></p>`:''}${tabList}${draft&&!activeTabs().length?stateHtml('Belum ada baris untuk dipetakan','Pilih tab riwayat yang berisi data atau periksa berkas lain.'):''}
    ${actions((draft&&activeTabs().length?button('next','Lanjut ke pemetaan','primary'):'')+button('history','Lihat riwayat impor'))}`;
}

function mappingStep(){
  return `<form class="import-panel" data-form="mapping"><p>Pilih program untuk setiap tab. Kontak mitra tidak disimpan pada impor fase ini.</p>
    ${activeTabs().map((tab,index)=>{
      const programs=draft.preview.programs;
      const selected=draft.programs.get(tab.name);
      return field('import-program-'+index,uiEsc(tab.name),`<select class="ui-select" id="import-program-${index}" name="program-${index}" required><option value="">Pilih program</option><option value="none" ${selected===null?'selected':''}>Tanpa program</option>${programs.map(({id,name},i)=>`<option value="${i}" ${selected===id?'selected':''}>${uiEsc(name)}</option>`).join('')}</select>`);
    }).join('')}${actions(button('back','Kembali')+submit('Lihat pratinjau'))}</form>`;
}

const rows=()=>activeTabs().flatMap(tab=>tab.rows.map(row=>({tab:tab.name,...row})));
// The file is not checked yet, so a value that is not a date stays as it was typed.
const dayText=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))?new Date(value+'T12:00:00Z').toLocaleDateString('id-ID',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}):value;
const eligible=row=>row.status==='perlu-ditinjau'&&Boolean(row.event?.service_date);
const csvButton=()=>draft?.preview.summary.galat?button('csv','Unduh laporan galat CSV'):'';
// The server names columns and problems with codes; the headers are those of the workbook.
const COLUMNS={service_date:'Tanggal',start_time:'Jam mulai',organization_name:'Organisasi',program_name:'Program',period:'Periode',service_name:'Nama pelayanan',partner_name:'Mitra / yang mengundang',partner_contact:'PIC mitra (kontak)',location:'Lokasi',theme:'Tema',puppet_story:'Cerita panggung boneka',activity_type:'Jenis kegiatan',internal_pic:'PIC ABC',team_names:'Tim',team_count:'Jumlah tim',children_count:'Peserta anak',adults_count:'Peserta dewasa',documentation_url:'Dokumentasi',workbook_url:'Tautan workbook',notes:'Catatan',event_id:'ID event MSA',time_notes:'Keterangan jam',attendance_session_id:'ID sesi'};
const PROBLEMS={'required':'wajib diisi','cancelled':'pelayanan ini dibatalkan; centang hanya bila tetap perlu diimpor','date-missing':'belum diisi','date-invalid':'bukan tanggal yang benar; pakai hari/bulan/tahun, misalnya 24/12/2026','time-invalid':'bukan jam yang benar; pakai misalnya 09:00','count-invalid':'harus angka bulat dari 0 sampai 100.000, ditulis tanpa titik (misalnya 1000)','url-invalid':'bukan tautan lengkap yang diawali https://','id-invalid':'bukan ID yang benar','text-invalid':'berisi karakter atau pindah baris yang tidak dapat disimpan','text-too-long':'terlalu panjang','text-too-short':'minimal 2 huruf','period-natal-month':'program Natal biasanya pada Desember atau Januari; periksa tanggalnya','period-mismatch':'tidak cocok dengan tanggal pelayanan'};
const issueText=({column,code})=>(COLUMNS[column]??'Baris ini')+': '+(PROBLEMS[code]??'perlu diperiksa');
// Excel with Indonesian settings splits columns at semicolons and needs the BOM. An apostrophe keeps a tab name that starts like a formula as text.
const csvCell=value=>'"'+String(value).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
const errorCsv=()=>'\ufeff'+[['Tab','Baris','Kolom','Masalah'],...rows().flatMap(row=>(row.errors??[]).map(({column,code})=>[row.tab,row.row,COLUMNS[column]??'Baris ini',PROBLEMS[code]??'perlu diperiksa']))].map(cells=>cells.map(csvCell).join(';')).join('\r\n');
const STATUS_REASONS={duplikat:'Pelayanan yang sama sudah ditemukan.',galat:'Baris ini mengandung galat.'};

function previewRows(){
  const matching=rows().filter(row=>!filter||row.status===filter);
  if(!matching.length)return stateHtml('Tidak ada baris untuk status ini');
  return list(matching.map(row=>{
    const issues=[...(row.errors??[]),...(row.review??[])];
    return `<li class="import-item">
      <div class="ptn-card__top"><strong>${uiEsc(row.tab)} · Baris ${uiEsc(row.row)}</strong>${badge(...STATUS[row.status])}</div>
      ${row.event?.service_name||row.event?.partner_name?`<p>${uiEsc(row.event.service_name||row.event.partner_name)}</p>`:''}
      ${row.event?.service_date?`<p>Tanggal pelayanan ${uiEsc(dayText(row.event.service_date))}</p>`:''}
      ${issues.length?`<ul>${issues.map(issue=>`<li>${uiEsc(issueText(issue))}</li>`).join('')}</ul>`:STATUS_REASONS[row.status]?`<p>${STATUS_REASONS[row.status]}</p>`:''}
      ${eligible(row)?`<label class="import-check"><input type="checkbox" data-confirm="${uiEsc(row.ref)}" ${draft.confirm.has(row.ref)?'checked':''}>Sertakan baris ${uiEsc(row.row)} dari ${uiEsc(row.tab)}</label>`:row.status==='perlu-ditinjau'?'<p>Baris ini perlu tanggal pelayanan sebelum dapat diimpor.</p>':''}
    </li>`;
  }));
}

function previewStep(){
  return counts(Object.entries(STATUS).map(([key,[label]])=>[label,draft.preview.summary[key]]))
    +field('import-filter','Saring status',`<select class="ui-select" id="import-filter"><option value="">Semua status</option>${Object.entries(STATUS).map(([key,[label]])=>`<option value="${key}" ${filter===key?'selected':''}>${label}</option>`).join('')}</select>`)
    +`<div id="import-rows">${previewRows()}</div>`+actions(button('back','Kembali')+csvButton()+button('next','Lanjut ke konfirmasi','primary'));
}

function confirmationStep(){
  const summary=draft.preview.summary;
  return `<form class="import-panel" data-form="commit">${counts([
    ['Akan dibuat',summary.baru+draft.confirm.size],
    ['Dilewati',summary.duplikat+summary['perlu-ditinjau']-draft.confirm.size],
    ['Galat',summary.galat]
  ])}<p>Baris galat tidak akan disimpan.</p>${reason('import-reason','Alasan impor',draft.reason)}
    ${actions(button('back','Kembali')+submit('Impor sekarang'))}</form>`;
}

function rollbackResult(batch){
  const kept=batch.kept??[],names=batch.keptEvents??[];
  return `<div role="status"><p>${uiEsc(batch.removed??0)} pelayanan dihapus. ${uiEsc(kept.length)} pelayanan dipertahankan karena telah diedit.</p>
    ${names.length?`<ul>${names.map(event=>`<li>${uiEsc(event.name)} · ${uiEsc(dayText(event.startDate))}</li>`).join('')}</ul>`:''}</div>`;
}

// The server stores these two before it writes or removes the services, so a stop in between leaves them.
// It does not check while it writes: an import that may still be running cannot be cancelled yet.
const running=batch=>batch.status==='committing'&&Date.now()-batch.updatedAt<300000;
const stopped=batch=>batch.status==='rolling-back'?'Pembatalan belum selesai. Sebagian pelayanan mungkin sudah dihapus.':batch.status==='committing'?'Impor belum selesai. Sebagian pelayanan mungkin sudah tersimpan.'+(running(batch)?' Bila tetap begini, muat ulang riwayat lima menit lagi untuk membatalkannya.':''):'';
function historyStep(){
  // Once this import is cancelled, the list below says so.
  return (result&&result.status!=='rolled-back'?`<div class="import-item">${badge('Hasil impor','circle-check','published')}<p>${uiEsc(result.fileName??draft.fileName)}</p>
    ${counts([['Dibuat',result.created],['Tidak diimpor',result.notImported],['Kontak mitra dilewati',result.contactsSkipped]])}
    ${actions(csvButton())}</div>`:'')+`<section class="import-panel" aria-labelledby="import-history"><h3 id="import-history">Riwayat impor</h3>
    ${history.length?list(history.map((batch,index)=>`<li class="import-item">
      <div class="ptn-card__top"><strong>${uiEsc(batch.fileName||batch.id)}</strong>${batch.status==='rolled-back'?badge('Dibatalkan','ban','cancelled'):stopped(batch)?badge('Belum selesai','circle-alert','draft'):badge('Hasil impor','circle-check','published')}</div>
      ${batch.status==='rolled-back'?rollbackResult(batch):`<p>${stopped(batch)||`${uiEsc(batch.created??0)} pelayanan dibuat.`}</p>`}
      ${['committed','rolling-back'].includes(batch.status)||batch.status==='committing'&&!running(batch)?actions(`<button type="button" class="ui-btn ui-btn--secondary" data-act="rollback" data-batch="${index}">${batch.status==='rolling-back'?'Lanjutkan pembatalan':'Batalkan impor ini'}<span class="ui-sr-only"> ${uiEsc(batch.fileName||batch.id)}</span></button>`):''}</li>`)):stateHtml('Belum ada impor')}
    ${actions(button('start','Kembali ke berkas')+button('refresh','Muat ulang riwayat'))}</section>`;
}

function render(focus=false){
  const content=[fileStep,mappingStep,previewStep,confirmationStep,historyStep][step]();
  root.removeAttribute('aria-busy');
  root.innerHTML=head()+`${step===4&&!result?'':`<p class="import-progress">Langkah ${step+1} dari ${STEPS.length}</p>`}
    <section class="ui-card import-panel" aria-labelledby="import-step"><h2 id="import-step" tabindex="-1">${STEPS[step]}</h2>
    <div class="import-feedback"></div>${content}</section>`;
  if(focus)root.querySelector('#import-step').focus();
}

// "Kembali" keeps what was chosen or typed on the step that is left.
function keepStep(){
  if(step===3)draft.reason=root.querySelector('#import-reason').value;
  if(step===1)activeTabs().forEach((tab,index)=>{
    const value=root.querySelector('#import-program-'+index).value;
    if(value)draft.programs.set(tab.name,value==='none'?null:draft.preview.programs[Number(value)].id);
    else draft.programs.delete(tab.name);
  });
}

function toStart(){
  if(result){draft=null;result=null;}
  step=0;render(true);
}
// Android Back does what "Kembali" does; every step forward is a step in the history.
const addStep=pageStep(()=>{
  if(step===0)return null;
  if(busy)return true;
  if(step===4)toStart();else{keepStep();step--;render(true);}
  return false;
});

function openRollback(batch){
  const opener=document.activeElement;
  const dialog=document.createElement('dialog');
  dialog.className='ptn-dialog';
  dialog.setAttribute('aria-labelledby','import-rollback-title');
  dialog.innerHTML=`<form class="ptn-form"><h2 id="import-rollback-title">Batalkan impor ini?</h2><p>${uiEsc(batch.fileName||batch.id)}</p>
    <p>Pelayanan yang telah diedit setelah impor akan dipertahankan.</p>
    ${reason('import-rollback-reason','Alasan pembatalan')}<div class="import-feedback"></div>
    <div class="ui-sheet__actions">${button('close','Kembali','gray')}${submit('Batalkan impor ini')}</div></form>`;
  // data-close: the shared guard in msa-session.js asks before a typed reason is lost.
  const back=dialog.querySelector('[data-act="close"]');back.dataset.close='';back.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(!busy&&event.target===dialog)dialog.close();});
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus();});
  const form=dialog.querySelector('form');
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const reason=form.elements.reason.value.trim();
    form.setAttribute('aria-busy','true');
    void run(form,async()=>{
      if(reason.length<3)throw new Error('Tulis alasan pembatalan minimal 3 karakter.');
      const key=JSON.stringify([batch.id,batch.revision]);
      if(!rollbackRequests.has(key))rollbackRequests.set(key,crypto.randomUUID());
      const updated=await api('/'+encodeURIComponent(batch.id)+'/rollback',{
        requestId:rollbackRequests.get(key),expectedRevision:batch.revision,reason,confirmed:true
      }).catch(async error=>{
        // The server may have started or finished it: the next press needs the revision of now.
        if(!error.denied)await loadHistory().then(()=>{batch=history.find(item=>item.id===batch.id)??batch;},()=>{});
        if(batch.status!=='rolled-back')throw error;
        return batch;
      });
      rollbackRequests.delete(key);
      history=history.map(item=>item.id===batch.id?{...item,...updated}:item);
      if((result?.id??result?.batchId)===batch.id)result={...result,...updated};
      dialog.close();
      render(true);
    }).finally(()=>form.removeAttribute('aria-busy'));
  });
  document.body.append(dialog);
  dialog.showModal();
}

root.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target;
  const values=new FormData(form);
  void run(root,async()=>{
    if(form.dataset.form==='upload'){
      const file=values.get('file');
      if(!file||!(/\.xlsx$/i).test(file.name))throw new Error('Pilih berkas XLSX.');
      if(file.size>5*1024*1024)throw new Error('Ukuran berkas melebihi 5 MB.');
      const encoded=await readFile(file);
      const preview=await api('/preview',{file:encoded});
      draft={file:encoded,fileName:file.name,preview,includeHidden:[],programs:new Map(),confirm:new Set(),requestId:crypto.randomUUID()};
      result=null;
    }else if(form.dataset.form==='mapping'){
      const programs=new Map(activeTabs().map((tab,index)=>{
        const value=values.get('program-'+index);
        return [tab.name,value==='none'?null:draft.preview.programs[Number(value)].id];
      }));
      const preview=await api('/preview',{file:draft.file,includeHidden:draft.includeHidden,programs:Object.fromEntries(programs)});
      const eligibleRefs=new Set(preview.tabs.filter(tab=>!tab.skipped&&tab.kind==='riwayat').flatMap(tab=>tab.rows.filter(eligible).map(row=>row.ref)));
      draft.confirm=new Set([...draft.confirm].filter(ref=>eligibleRefs.has(ref)));
      draft.programs=programs;
      draft.preview=preview;
      filter='';
      addStep(true);step=2;
    }else if(form.dataset.form==='commit'){
      const reason=values.get('reason').trim();
      if(reason.length<3)throw new Error('Tulis alasan impor minimal 3 karakter.');
      result=await api('/commit',{
        requestId:draft.requestId,expectedRevision:0,reason,confirmed:true,file:draft.file,fileName:draft.fileName,
        includeHidden:draft.includeHidden,programs:Object.fromEntries(draft.programs),confirm:[...draft.confirm]
      });
      history=[{...result,id:result.id??result.batchId},...history.filter(batch=>batch.id!==(result.id??result.batchId))];
      step=4;
    }
    render(true);
  });
});

root.addEventListener('change',event=>{
  const input=event.target;
  if(input.id==='import-file'){
    root.querySelector('#import-file-name').textContent=input.files[0]?.name??'Belum ada berkas dipilih';
  }else if(input.id==='import-filter'){
    filter=input.value;
    root.querySelector('#import-rows').innerHTML=previewRows();
  }else if(input.hasAttribute('data-confirm')){
    if(input.checked)draft.confirm.add(input.dataset.confirm);
    else draft.confirm.delete(input.dataset.confirm);
  }else if(input.hasAttribute('data-hidden-tab')){
    const name=draft.preview.tabs[Number(input.dataset.hiddenTab)].name;
    const includeHidden=input.checked?[...draft.includeHidden,name]:draft.includeHidden.filter(tab=>tab!==name);
    void run(root,async()=>{
      draft.preview=await api('/preview',{file:draft.file,includeHidden});
      draft.includeHidden=includeHidden;
      draft.confirm.clear();
      render();
      root.querySelector(`[data-hidden-tab="${input.dataset.hiddenTab}"]`)?.focus();
    }).finally(()=>{
      if(input.isConnected)input.checked=draft.includeHidden.includes(name);
    });
  }
});

root.addEventListener('click',event=>{
  const control=event.target.closest('button[data-act]');
  if(!control||busy)return;
  switch(control.dataset.act){
    case 'next': addStep(true);step++;render(true);break;
    case 'back': keepStep();step--;render(true);break;
    case 'start': toStart();break;
    case 'history':
    case 'refresh':
      void run(root,async()=>{await loadHistory();if(step!==4)addStep(true);step=4;render(true);});
      break;
    case 'retry': void initialize();break;
    case 'rollback': openRollback(history[Number(control.dataset.batch)]);break;
    case 'csv': {
      const url=URL.createObjectURL(new Blob([errorCsv()],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');
      link.href=url;
      link.download='laporan-galat-impor.csv';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
      break;
    }
  }
});

async function initialize(){
  root.setAttribute('aria-busy','true');
  root.innerHTML=head()+loading();
  try{
    if(!org)throw new Error('Pilih organisasi di bagian atas halaman, lalu muat ulang.');
    await loadHistory();
    render();
  }catch(error){
    if(error.denied)return denied();
    root.removeAttribute('aria-busy');
    root.innerHTML=head()+stateHtml('Riwayat impor gagal dimuat',error instanceof TypeError||error.name==='TimeoutError'?NETWORK_ERROR:error.message,true)
      +(org?actions(button('retry','Coba lagi')):'');
  }
}

void resumeMsaSession(async()=>{org=msaActiveOrganization()?.id;await initialize();},{onDenied:denied});

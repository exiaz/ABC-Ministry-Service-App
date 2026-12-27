import {escape as esc} from './data.js';
import {calendarGrid} from './service-ui.js';
import {longDate,isValidDate} from './scheduling.js';
import {jakartaToday,shiftMonth} from './dates.js';
import {createMentorAttendance,attendanceStatuses as statuses} from './mentor-attendance.js';

const ids=['schoolId','groupId','serviceSessionId'];
const scopeKey=scope=>ids.map(k=>scope[k]).join('|');
function contextsFrom(value){
  if(!Array.isArray(value?.contexts))throw Error();
  const seen=new Set();
  return value.contexts.map(row=>{
    if(!ids.every(k=>typeof row[k]==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(row[k]))||!['schoolName','groupName','mentorName'].every(k=>typeof row[k]==='string'&&row[k].trim())||!/^\d{4}-\d{2}-\d{2}$/.test(row.serviceDate))throw Error();
    const key=scopeKey(row);
    if(seen.has(key)||!isValidDate(row.serviceDate))throw Error();
    seen.add(key);
    return {...Object.fromEntries([...ids,'schoolName','groupName','mentorName','serviceDate'].map(k=>[k,row[k]])),accessKind:row.accessKind==='backup'?'backup':'primary'};
  });
}
export function createSecureMentor({client,render,icon,steps,art,openModal,closeModal,personal=false}){
  let contexts=[],phase='loading-context',schoolId='',selectedDate='',month='',calendarOpen=false,selected=null,students=[],query='',tab='all',error='',epoch=0;
  // R4 (personal page only): students picked for one batch save. In memory only; cleared on every roster load.
  const picked=new Set();
  // A reset (lost connection or session) dropped marks the server had not confirmed: say so until the next confirmed save of that group.
  const lost=new Map();
  // What was lost while the page checked the permission again: shown with the list it belongs to (key), or with any list until the group is back (gone).
  let notice=null;
  const notify=()=>render();
  // Marks that the server has not confirmed live only in this page; closing or reloading it would drop them.
  if(typeof window!=='undefined')window.addEventListener('beforeunload',e=>{if(attendance.state.pending)e.preventDefault();});
  const attendance=createMentorAttendance(client,()=>{
    const s=attendance.state;
    if(!selected||!s.scope||scopeKey(selected)!==scopeKey(s.scope))return;
    students=s.students;error=s.message;if(s.phase==='saved'){lost.delete(scopeKey(selected));notice=null;}
    phase=s.phase==='loading'?'loading-roster':s.phase==='load-error'?'roster-error':'ready';
    if(s.errorStatus===403){contexts=[];selected=null;schoolId='';phase='context-error';closeModal?.();}
    notify();
  });
  const schoolRows=()=>[...new Map(contexts.map(c=>[c.schoolId,c])).values()];
  const dates=()=>[...new Set(contexts.filter(c=>c.schoolId===schoolId).map(c=>c.serviceDate))].sort();
  const reset=(signedOut=false)=>{if(signedOut)lost.clear();else if(attendance.state.pending&&selected)lost.set(scopeKey(selected),selected.groupName);notice=null;epoch++;picked.clear();attendance.reset();contexts=[];students=[];selected=null;schoolId='';query='';tab='all';phase='loading-context';closeModal?.();};
  // The list was open with this warning above it, so the warning has done its work once the Mentor goes to another group.
  const leaveGroup=next=>{if(selected&&next!==scopeKey(selected)&&['ready','saved'].includes(attendance.state.phase)&&!attendance.state.pending)lost.delete(scopeKey(selected));};
  async function loadRoster(scope){
    epoch++;selected=scope;students=[];query='';tab='all';picked.clear();await attendance.load(scope);
  }
  // Every return to the page checks the permission again. With the same answer, the picked students, the open review and the place in the list stay.
  async function same(){
    if(!selected||!['ready','saved'].includes(attendance.state.phase))return false;
    const at=epoch;
    try{const rows=contextsFrom(await client.readContexts());return at!==epoch||JSON.stringify(rows)===JSON.stringify(contexts)&&await attendance.unchanged();}catch{return false;}
  }
  async function refresh({quiet=false}={}){
    const locked=()=>attendance.state.phase==='saving'||attendance.state.pending||attendance.state.phase==='conflict';
    if(locked()||quiet&&await same()||locked()||quiet&&client.state.phase!=='active')return;
    const current=++epoch,prior=selected;
    if(quiet&&prior&&picked.size)notice={key:scopeKey(prior),text:'Daftar dimuat ulang, jadi pilihan siswa tadi hilang. Pilih lagi siswanya.'};
    students=[];phase='loading-context';notify();
    try{
      const rows=contextsFrom(await client.readContexts());
      if(current!==epoch||client.state.phase!=='active')return;
      contexts=rows;phase='ready';
      if(notice?.gone&&rows.some(row=>scopeKey(row)===notice.gone))notice=null;
      // An open review or correction still shows the names of that group.
      if(prior&&!rows.some(row=>scopeKey(row)===scopeKey(prior))){closeModal?.();notice={gone:scopeKey(prior),text:`Kelompok ${prior.groupName} tidak lagi tersedia untuk Anda, jadi daftarnya ditutup.`};}
      if(client.state.assignment){
        const assignment=client.state.assignment,scope=rows.find(row=>row.accessKind==='primary'&&scopeKey(row)===scopeKey(assignment)&&row.serviceDate===assignment.serviceDate&&row.mentorName===assignment.mentorName);
        if(!scope)throw Error('Penugasan aktivasi tidak sesuai.');
        schoolId=scope.schoolId;selectedDate=scope.serviceDate;calendarOpen=null;void loadRoster(rows.find(row=>prior&&scopeKey(row)===scopeKey(prior))??scope);return;
      }
      if(schoolId&&!rows.some(c=>c.schoolId===schoolId)){schoolId='';selected=null;}
      if(prior){const scope=rows.find(c=>scopeKey(c)===scopeKey(prior));if(scope){void loadRoster(scope);return;}selected=null;}
      if(schoolId&&!dates().includes(selectedDate)){selectedDate=dates()[0];month=selectedDate.slice(0,7);calendarOpen=false;}
    }catch{if(current!==epoch)return;closeModal?.();contexts=[];students=[];selected=null;phase='context-error';error='Pilihan dari API belum dapat dimuat. Tidak menggunakan data demo atau penyimpanan lokal.';}
    notify();
  }
  function message(label,retry=false){return `<div class="panel empty" role="${phase.includes('error')?'alert':'status'}"><p>${esc(label)}</p>${retry?'<button class="btn primary small" data-action="secure-retry">Coba lagi</button>':''}</div>`;}
  function view(){
    let html='';
    if(phase==='loading-context')html=message('Memuat sekolah dan izin pelayanan dari API…');
    else if(phase==='context-error')html=message(error,true);
    else if(!contexts.length)html=message('Belum ada sekolah atau pelayanan yang tersedia dalam izin perangkat. Hubungi admin.');
    else if(!schoolId){
      html=`<div class="heading"><div><h1>Halo, Kak Mentor!</h1><p>Pilih sekolah sesuai izin perangkat.</p></div><span class="badge excused">API lokal</span></div><section class="hero"><div class="hero-copy"><div class="eyebrow">ABC MOVEMENT · GOES TO SCHOOL</div><h2>Langkah kecil.<br>Dampak yang berarti.</h2><p>Catat kehadiran siswa fiktif.<br>Absensi disimpan melalui API lokal.</p></div>${art()}</section>${steps(1)}<div class="section-heading"><h2>Melayani di sekolah mana?</h2><span class="count-label">${schoolRows().length} sekolah</span></div><div class="school-grid">${schoolRows().map(c=>`<button class="school-card blue" data-action="select-school" data-id="${esc(c.schoolId)}"><div class="school-icon">${icon('school')}</div>${icon('arrow')}<h3>${esc(c.schoolName)}</h3><p>Sesuai izin perangkat</p><div class="school-meta"><span>${new Set(contexts.filter(row=>row.schoolId===c.schoolId).map(row=>row.groupId)).size} kelompok</span></div></button>`).join('')}</div>`;
    }else if(selected){
      const s=attendance.state,done=s.data?.state==='completed',editable=['ready','saved'].includes(s.phase),counts=Object.fromEntries(Object.keys(statuses).map(k=>[k,students.filter(r=>r.status===k).length]));
      html=`${client.state.assignment?'<p class="calendar-hint">Penugasan dipilih oleh server dari kode aktivasi.</p>':`<button class="back-btn" data-action="back-groups">${icon('back')} Pilih kelompok lain</button>`}<div class="heading${personal?' mentor-attend-head':''}">${personal?`<a class="ui-btn ui-btn--icon mentor-back" href="#account-profile" aria-label="Kembali ke Beranda">${icon('back')}</a>`:''}<div><h1>Catat kehadiran</h1><p>${personal?`<strong>${esc(selected.groupName)}</strong> · ${esc(selected.schoolName)}<br>${selected.accessKind==='backup'?esc(selected.mentorName)+' · ':''}${longDate(selected.serviceDate)}`:`${esc(selected.schoolName)} · ${esc(selected.groupName)}<br>${esc(selected.mentorName)} · ${longDate(selected.serviceDate)}`}</p></div><span class="badge ${done?'present':'excused'}">${done?'Selesai':'Draf'}</span></div>${steps(4)}${phase==='loading-roster'?message('Memuat daftar siswa dan absensi…'):phase==='roster-error'?message(error,true):`
      ${lost.has(scopeKey(selected))?'<div id="attendance-lost" class="info-box warning-box" role="status">Koneksi atau sesi terputus sebelum absensi terakhir dipastikan. Periksa daftar ini, lalu tandai lagi siswa yang belum tercatat.</div>':''}
      ${contexts.filter(c=>scopeKey(c)!==scopeKey(selected)&&lost.has(scopeKey(c))).map(c=>`<div class="info-box warning-box" data-lost-group="${esc(c.groupId)}" role="status">Absensi terakhir ${esc(c.groupName)} belum pasti tersimpan karena koneksi atau sesi terputus. Buka kelompok itu, lalu periksa daftarnya.</div>`).join('')}
      <div id="attendance-status" data-state="${s.phase}" data-done="${done}" class="info-box ${['error','conflict'].includes(s.phase)?'warning-box':''}" role="${['error','conflict'].includes(s.phase)?'alert':'status'}" aria-live="polite">${esc(s.message)}${s.phase==='error'&&s.pending?'<button class="btn small" data-action="attendance-retry">Coba simpan lagi</button>':''}${s.phase!=='saving'?`<button class="btn small" data-action="attendance-reload">${personal&&!['error','conflict'].includes(s.phase)?'Muat ulang':'Muat ulang data server'}</button>`:''}</div>
      ${done&&editable?`<div class="success-panel" role="status"><div class="success-mark">${icon('check')}</div><div><h2>Absensi selesai. Terima kasih, Kak!</h2><p>Hasil dimuat dari server. Koreksi akan membuka draf baru.</p></div><button class="btn small" data-action="secure-correct">${icon('edit')} Koreksi absensi</button>${personal?'<a class="ui-btn ui-btn--primary" href="#account-profile">Kembali ke Beranda</a>':''}</div>`:''}
      ${personal?personalRoster(s,done,editable,counts):`<div class="roster-layout"><section class="panel"><div class="panel-head"><div><h2>Daftar siswa · ${students.length}</h2><p>${done?'Hasil absensi dari server':'Ketuk Hadir. Gunakan ⋯ untuk mengubah status.'}</p></div>${icon('users')}</div>${students.length?`<div class="roster-toolbar"><div class="search">${icon('search')}<input id="secure-student-search" aria-label="Cari siswa" placeholder="Cari nama siswa…" value="${esc(query)}" autocomplete="off"></div></div><div class="roster-label"><span>NAMA SISWA</span><span>KEHADIRAN</span></div><div id="secure-roster-rows">${rowsView()}</div>`:message('Belum ada siswa pada kelompok dan pelayanan ini.')}</section><aside class="roster-aside"><div class="panel summary-card"><h3>Ringkasan absensi</h3><p>${students.length-counts.unmarked} dari ${students.length} siswa dicatat</p><div class="summary-stats">${Object.entries(statuses).map(([key,label])=>`<div class="summary-stat"><span><i class="status-dot ${key}"></i>${label}</span><strong>${counts[key]}</strong></div>`).join('')}</div>${!done?`<button class="btn primary" data-action="secure-review" ${editable&&students.length?'':'disabled'}>Tinjau & selesaikan ${icon('arrow')}</button>`:''}<p class="summary-note">Belum Diabsen tetap terpisah dari Tidak Hadir. Setiap perubahan harus dikonfirmasi server.</p>${selected.serviceDate>jakartaToday()?'<p class="calendar-hint">Absensi dapat diselesaikan mulai tanggal pelayanan (WIB).</p>':''}</div></aside></div>`}`}`;
    }else if(calendarOpen!==null){
      const school=schoolRows().find(c=>c.schoolId===schoolId);
      html=`<button class="back-btn" data-action="back-schools">${icon('back')} Semua sekolah</button><div class="heading"><div><h1>Pilih tanggal pelayanan</h1><p>${esc(school.schoolName)} · Sesi pelayanan dalam izin perangkat.</p></div></div>${steps(2)}<section class="panel date-picker-panel"><label id="service-date-label" for="service-date-trigger">Pilih tanggal pelayanan</label><div class="calendar-anchor"><button id="service-date-trigger" class="date-field" data-action="calendar-toggle" aria-expanded="${calendarOpen}" aria-controls="service-calendar">${icon('calendar')}<span>${longDate(selectedDate)}</span><span>⌄</span></button>${calendarOpen?`<div id="service-calendar" class="calendar-popover" role="dialog" aria-modal="false" aria-labelledby="service-date-label">${calendarGrid(month,selectedDate,icon,dates())}<p class="calendar-hint">Hanya tanggal dalam izin perangkat · WIB</p><button class="btn text small" data-action="calendar-close">Tutup kalender</button></div>`:''}</div><p class="date-selection-note">${dates().includes(selectedDate)?'Pelayanan tersedia dalam cakupan izin.':'Tanggal ini tidak tersedia dalam izin perangkat.'}</p><button class="btn primary" data-action="continue-date" ${dates().includes(selectedDate)?'':'disabled'}>Pilih kelompok ${icon('arrow')}</button><p class="calendar-hint">Tidak membuat pelayanan baru. Izin tetap diperiksa oleh server saat daftar siswa diminta.</p></section>`;
    }else{
      const rows=contexts.filter(c=>c.schoolId===schoolId&&c.serviceDate===selectedDate);
      html=`<button class="back-btn" data-action="back-dates">${icon('back')} Pilih tanggal lain</button><div class="heading"><div><h1>Pilih kelompokmu</h1><p>${esc(rows[0]?.schoolName??'')} · ${longDate(selectedDate)}</p></div></div>${steps(3)}<div class="group-grid">${rows.map(c=>`<button class="group-card" data-action="select-group" data-id="${esc(c.groupId)}" data-visit="${esc(c.serviceSessionId)}"><div class="group-top"><span class="badge excused">API lokal</span></div><h3>${esc(c.groupName)}</h3><p class="calendar-hint">Sesi: ${esc(c.serviceSessionId)}</p><p class="mentor-subtitle">${esc(c.mentorName)}</p><div class="bottom"><span class="muted">Daftar sesuai izin perangkat</span>${icon('arrow')}</div></button>`).join('')}</div>`;
    }
    let switcher=client.state.assignment&&contexts.length?`<section class="panel backup-groups" aria-label="Kelompok berizin"><button class="btn small" data-action="secure-context-refresh">Muat ulang izin kelompok</button>${['primary','backup'].map(kind=>`<h3>${kind==='primary'?'Kelompok utama':'Kelompok backup'}</h3>${contexts.filter(c=>c.accessKind===kind).map(c=>contexts.length===1?`<p>${esc(c.groupName)}</p>`:`<button class="btn small" data-action="select-group" data-id="${esc(c.groupId)}" data-visit="${esc(c.serviceSessionId)}" ${selected&&scopeKey(selected)===scopeKey(c)?'aria-current="true"':''}>${esc(c.groupName)}</button>`).join('')||'<p>Belum ada izin backup aktif.</p>'}`).join('')}<p class="calendar-hint">Operator: ${esc(client.state.assignment.mentorName)}. Absensi disimpan terpisah per kelompok.</p></section>`:'';
    if(personal&&client.state.assignment&&contexts.length){
      const choices=kind=>contexts.filter(c=>c.accessKind===kind).map(c=>contexts.length===1?`<div class="account-group-choice"><strong>${esc(c.groupName)}</strong><span>${esc(c.mentorName)}</span>${selected&&scopeKey(selected)===scopeKey(c)?'<span class="account-selected">Sedang dipilih</span>':''}</div>`:`<button class="account-group-choice btn" data-action="select-group" data-id="${esc(c.groupId)}" data-visit="${esc(c.serviceSessionId)}" ${selected&&scopeKey(selected)===scopeKey(c)?'aria-current="true"':''}><strong>${esc(c.groupName)}</strong><span>${esc(c.mentorName)}</span>${selected&&scopeKey(selected)===scopeKey(c)?'<span class="account-selected">Sedang dipilih</span>':''}</button>`).join('')||'<p>Belum ada izin backup aktif.</p>';
      switcher=contexts.length===1?'<section class="panel backup-groups account-switcher" aria-label="Kelompok berizin"><p class="mentor-hint">Menggantikan Mentor lain? Kelompoknya muncul di sini setelah Admin memberi izin.</p><button class="btn small" data-action="secure-context-refresh">Muat ulang izin kelompok</button></section>':`<section class="panel backup-groups account-switcher" aria-label="Kelompok berizin"><div class="account-access-groups"><section><h3>Kelompok Utama</h3>${choices('primary')}</section><section><h3>Kelompok Backup</h3>${choices('backup')}</section></div><button class="btn small" data-action="secure-context-refresh">Muat ulang izin kelompok</button></section>`;
    }
    const told=notice&&(!notice.key||selected&&scopeKey(selected)===notice.key)?`<div id="attendance-outdated" class="info-box warning-box" role="alert">${esc(notice.text)}</div>`:'';
    return `<section id="secure-mentor" data-state="${phase}">${switcher}${told}${html}</section>`;
  }
  function personalRoster(s,done,editable,counts){
    const total=students.length,present=counts.present,noted=total-counts.unmarked,future=selected.serviceDate>jakartaToday();
    if(!total)return message('Belum ada siswa pada kelompok dan pelayanan ini.');
    const tabs=[['all','Semua',total],...['unmarked','present','excused','absent'].map(k=>[k,statuses[k],counts[k]])];
    return `<section class="mentor-roster" aria-label="Daftar siswa"><div class="mentor-progress"><p class="mentor-progress__count"><strong>${noted}</strong> dari ${total} dicatat</p><p class="mentor-progress__note">${present} hadir</p><div class="mentor-bar" role="progressbar" aria-label="${noted} dari ${total} siswa dicatat, ${present} hadir" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${noted}" style="--pct:${Math.round(noted*100/total)}"></div></div><div class="ui-tabs mentor-tabs" role="group" aria-label="Filter status">${tabs.map(([key,label,n])=>`<button type="button" class="ui-tab" data-action="roster-tab" data-id="${key}" aria-pressed="${tab===key}">${esc(label)} <span class="ui-tab__count">${n}</span></button>`).join('')}</div><div class="mentor-pick-head"><div class="search ui-search">${icon('search')}<input id="secure-student-search" class="ui-input" aria-label="Cari siswa" placeholder="Cari nama…" value="${esc(query)}" autocomplete="off" enterkeyhint="search"></div>${done?'':`<button type="button" class="ui-btn ui-btn--ghost" data-action="roster-pick-all" ${editable?'':'disabled'}>${pickAllLabel()}</button>`}</div>${done?'':'<p class="mentor-hint">Ketuk nama siswa, lalu pilih statusnya di bawah.</p>'}<div id="secure-roster-rows" class="ui-student-list">${rowsView()}</div>${done?'<p class="summary-note">Belum Diabsen tetap terpisah dari Tidak Hadir. Setiap perubahan harus dikonfirmasi server.</p>':`${future?'':'<p class="mentor-cta__note">Belum Diabsen tetap terpisah dari Tidak Hadir. Setiap perubahan harus dikonfirmasi server.</p>'}<div class="mentor-cta${picked.size?' mentor-cta--pick':''}">${ctaView()}</div>`}</section>`;
  }
  const shownStudents=()=>students.filter(s=>s.name.toLocaleLowerCase('id').includes(query.toLocaleLowerCase('id'))&&(tab==='all'||s.status===tab));
  const allShownPicked=()=>{const shown=shownStudents();return shown.length>0&&shown.every(s=>picked.has(s.id));};
  const pickAllLabel=()=>allShownPicked()?'Batal pilih':'Pilih semua';
  function ctaView(){
    const a=attendance.state,editable=['ready','saved'].includes(a.phase)&&!a.pending,off=editable?'':'disabled';
    if(picked.size){
      const marked=students.some(s=>picked.has(s.id)&&s.status!=='unmarked');
      return `<div class="mentor-cta__top"><p class="ui-actionbar__summary"><strong>${picked.size} siswa dipilih</strong></p>${marked?`<button type="button" class="ui-btn ui-btn--text" data-action="roster-mark" data-id="unmarked" ${off}>Hapus tanda</button>`:''}</div>${['absent','excused','present'].map(k=>`<button type="button" class="ui-btn ui-btn--${k==='present'?'primary':'gray'}" data-action="roster-mark" data-id="${k}" ${off}>${k==='present'?icon('check'):''}${statuses[k]}</button>`).join('')}`;
    }
    return `${selected.serviceDate>jakartaToday()?'<p class="mentor-cta__note">Absensi dapat diselesaikan mulai tanggal pelayanan (WIB).</p>':''}<button class="btn primary ui-btn ui-btn--primary ui-btn--lg ui-btn--block" data-action="secure-review" ${['ready','saved'].includes(a.phase)&&students.length?'':'disabled'}>Tinjau & selesaikan ${icon('arrow')}</button>`;
  }
  // Update picks in place: a full render would move focus away from the tapped row.
  function syncPicks(){
    for(const b of document.querySelectorAll('[data-action=roster-pick]'))b.setAttribute('aria-pressed',String(picked.has(b.dataset.id)));
    const all=document.querySelector('[data-action=roster-pick-all]');if(all)all.textContent=pickAllLabel();
    const cta=document.querySelector('#secure-mentor .mentor-cta');if(cta){cta.classList.toggle('mentor-cta--pick',picked.size>0);cta.innerHTML=ctaView();}
  }
  // Filters hide rows; never save a student the Mentor cannot see.
  function pruneHidden(){const shown=new Set(shownStudents().map(s=>s.id));for(const id of picked)if(!shown.has(id))picked.delete(id);}
  function rowsView(){
    const a=attendance.state,done=a.data?.state==='completed',disabled=!['ready','saved'].includes(a.phase);
    const shown=shownStudents();
    if(personal)return shown.map(s=>`<div class="student-row ui-student-row is-${s.status}">${done?`<span class="avatar ui-avatar">${esc(s.name.split(' ').slice(0,2).map(n=>n[0]).join(''))}</span>`:`<button type="button" class="ui-check mentor-pick" data-action="roster-pick" data-id="${esc(s.id)}" aria-label="Pilih ${esc(s.name)}" aria-pressed="${picked.has(s.id)}" ${disabled?'disabled':''}>${icon('check')}</button>`}<div class="student-name ui-student-row__name"><strong>${esc(s.name)}</strong>${s.schoolClass?`<small>Kelas ${esc(s.schoolClass)}</small>`:''}</div><span class="badge ${s.status}">${s.status==='present'?icon('check'):''}${statuses[s.status]}</span></div>`).join('')||'<div class="empty">Tidak ada siswa yang cocok dengan pencarian atau filter.</div>';
    return shown.map(s=>`<div class="student-row is-${s.status}"><span class="avatar">${esc(s.name.split(' ').slice(0,2).map(n=>n[0]).join(''))}</span><div class="student-name"><strong>${esc(s.name)}</strong><small>${s.schoolClass?`Kelas ${esc(s.schoolClass)} · `:''}${statuses[s.status]}</small></div><div class="status-actions">${done?`<span class="badge ${s.status}">${statuses[s.status]}</span>`:`<button class="present-btn ${s.status==='present'?'selected':''}" data-action="secure-present" data-id="${esc(s.id)}" aria-label="Tandai ${esc(s.name)} hadir" aria-pressed="${s.status==='present'}" ${disabled?'disabled':''}>${icon('check')}Hadir</button><label class="status-select">${icon('more')}<span class="sr-only">Ubah status ${esc(s.name)}</span><select data-secure-status-id="${esc(s.id)}" aria-label="Ubah status ${esc(s.name)}" ${disabled?'disabled':''}>${Object.entries(statuses).map(([key,label])=>`<option value="${key}" ${key===s.status?'selected':''}>${label}</option>`).join('')}</select></label>`}</div></div>`).join('')||'<div class="empty">Tidak ada siswa yang cocok dengan pencarian.</div>';
  }
  function review(correct=false){
    const s=attendance.state,captured=epoch,scope=selected;
    if(!scope||!['ready','saved'].includes(s.phase)||!s.students.length||correct!==(s.data.state==='completed'))return;
    notice=null;
    const moved=()=>{if(captured===epoch&&scope===selected)return false;notice={key:scopeKey(scope),text:'Konfirmasi tadi belum dikirim karena daftar dimuat ulang. Periksa daftar ini, lalu ulangi.'};notify();document.querySelector('#attendance-outdated')?.scrollIntoView({block:'center'});return true;};
    const counts=Object.entries(statuses).map(([k,label])=>`<span class="badge ${k}">${s.students.filter(r=>r.status===k).length} ${label}</span>`).join('');
    const incomplete=s.students.some(r=>r.status==='unmarked'),future=scope.serviceDate>jakartaToday(),empty=s.data.state==='not-started';
    const others=personal&&!correct?s.students.filter(r=>r.status!=='present'):[];
    const body=`<p class="modal-copy">${esc(scope.schoolName)} · ${esc(scope.groupName)}<br>${longDate(scope.serviceDate)}</p>${correct?'':`<div class="confirmation-counts">${counts}</div>`}${others.length?`<h3 class="mentor-review-title">Tidak hadir, izin dan belum diabsen</h3><ul class="ui-item-list mentor-review-list">${others.map(r=>`<li class="ui-item-row"><div class="ui-item-row__body"><p class="ui-item-row__title">${esc(r.name)}</p></div><span class="badge ${r.status}">${statuses[r.status]}</span></li>`).join('')}</ul>`:''}`;
    const cancel='<button class="btn" type="button" data-action="close-modal">Batal</button>';
    if(correct){
      openModal('Koreksi absensi',body+`<p class="modal-copy">Versi sebelumnya tetap tersimpan. Draf koreksi wajib diselesaikan kembali.</p><div class="form-row"><label for="correction-student">Siswa</label><select id="correction-student" name="studentId" required><option value="">Pilih siswa…</option>${s.students.map(r=>`<option value="${esc(r.id)}">${esc(r.name)} · ${statuses[r.status]}</option>`).join('')}</select></div><div class="form-row"><label for="correction-status">Status koreksi</label><select id="correction-status" name="status" required><option value="">Pilih status…</option>${Object.entries(statuses).map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}</select></div><div class="form-row"><label for="correction-reason">Alasan koreksi</label><input id="correction-reason" name="reason" required maxlength="500" autocomplete="off"></div>`,cancel+'<button class="btn primary" type="submit">Simpan koreksi & buka draf</button>',form=>{
        if(!form.get('reason').trim())return;
        closeModal();if(moved())return;
        void attendance.mutate('correct',{records:[{studentId:form.get('studentId'),status:form.get('status')}],reason:form.get('reason').trim()},s.data.revision);
      });
    }else{
      openModal('Tinjau dan selesaikan absensi',body+`<div class="info-box ${incomplete||future||empty?'warning-box':''}">${future?'Tanggal pelayanan belum tiba. Draf tetap tersimpan.':empty?'Belum ada siswa yang ditandai. Tekan Batal lalu tandai siswa. Bila semua tidak hadir, pilih semua lalu tekan Tidak Hadir.':incomplete?`${s.students.filter(r=>r.status==='unmarked').length} siswa Belum Diabsen akan dicatat Tidak Hadir saat absensi diselesaikan. Batal mempertahankan draf.`:'Semua siswa sudah ditandai. Konfirmasikan untuk menyelesaikan absensi di server.'}</div>`,cancel+`<button class="btn primary" type="submit" ${future||empty?'disabled':''}>Ya, selesaikan absensi</button>`,()=>{
        closeModal();if(moved())return;
        void attendance.mutate('finalize',{confirm:true},s.data.revision);
      });
    }
  }
  function action(name,id,serviceSessionId){
    if(name==='select-group'&&(attendance.state.phase==='saving'||attendance.state.pending||attendance.state.phase==='conflict'))return;
    if(client.state.assignment){if(name==='mentor'){void refresh();return;}if(name==='select-group'&&(!serviceSessionId||contexts.length<2))return;if(['select-school','continue-date','back-schools','back-dates','back-groups'].includes(name)||name.startsWith('calendar-'))return;}
    switch(name){
      case 'secure-present':if(students.some(s=>s.id===id))void attendance.mutate('save',{records:[{studentId:id,status:'present'}]});return;
      case 'roster-tab':if(!selected||!['all',...Object.keys(statuses)].includes(id)||id===tab)return;tab=id;/* no notify(): a full render would drop the focused tab */for(const b of document.querySelectorAll('[data-action=roster-tab]'))b.setAttribute('aria-pressed',String(b.dataset.id===tab));pruneHidden();document.querySelector('#secure-roster-rows').innerHTML=rowsView();syncPicks();return;
      case 'roster-pick':if(!personal||!students.some(s=>s.id===id))return;if(picked.has(id))picked.delete(id);else picked.add(id);syncPicks();return;
      case 'roster-pick-all':{if(!personal)return;const all=allShownPicked();for(const s of shownStudents())all?picked.delete(s.id):picked.add(s.id);syncPicks();return;}
      case 'roster-mark':{
        const a=attendance.state;if(!personal||!Object.hasOwn(statuses,id)||!['ready','saved'].includes(a.phase)||a.pending)return;
        const ids=students.filter(s=>picked.has(s.id)).map(s=>s.id);if(!ids.length)return;
        picked.clear();
        // Same save command as one tap per student, with all picked records in one request.
        void attendance.mutate('save',{records:ids.map(studentId=>({studentId,status:id}))});return;}
      case 'secure-review':review();return;
      case 'secure-correct':review(true);return;
      case 'attendance-retry':void attendance.retry();return;
      case 'attendance-reload':void attendance.reload();return;
      case 'secure-retry':if(selected)void loadRoster(selected);else void refresh();return;
      case 'secure-context-refresh':void refresh();return;
      case 'mentor':case 'back-schools':epoch++;students=[];selected=null;schoolId='';if(contexts.length)phase='ready';break;
      case 'select-school':if(!contexts.some(c=>c.schoolId===id))return;schoolId=id;selected=null;selectedDate=dates().filter(d=>d<=jakartaToday()).at(-1)||dates()[0];month=selectedDate.slice(0,7);calendarOpen=false;break;
      case 'calendar-toggle':calendarOpen=!calendarOpen;break;
      case 'calendar-close':calendarOpen=false;break;
      case 'calendar-prev':case 'calendar-next':{const next=shiftMonth(month,name==='calendar-prev'?-1:1);if(/^\d{4}-\d{2}$/.test(next))month=next;break;}
      case 'calendar-date':if(!dates().includes(id))return;selectedDate=id;calendarOpen=false;break;
      case 'continue-date':if(!dates().includes(selectedDate))return;calendarOpen=null;break;
      case 'back-dates':epoch++;students=[];selected=null;calendarOpen=false;break;
      case 'back-groups':leaveGroup();epoch++;students=[];selected=null;phase='ready';calendarOpen=null;break;
      case 'select-group':{const rows=contexts.filter(c=>c.schoolId===schoolId&&c.serviceDate===selectedDate&&c.groupId===id),scope=serviceSessionId?rows.find(c=>c.serviceSessionId===serviceSessionId):rows.length===1?rows[0]:null;if(scope){notice=null;leaveGroup(scopeKey(scope));void loadRoster(scope);}return;}
      default:return;
    }
    if(!selected)attendance.reset();
    notify();
  }
  function input(target){
    if(target.dataset.secureStatusId){if(Object.hasOwn(statuses,target.value)&&students.some(s=>s.id===target.dataset.secureStatusId))void attendance.mutate('save',{records:[{studentId:target.dataset.secureStatusId,status:target.value}]});return;}
    if(target.id==='secure-student-search'){query=target.value;pruneHidden();document.querySelector('#secure-roster-rows').innerHTML=rowsView();if(personal)syncPicks();}
    if(target.id==='calendar-month'){month=month.slice(0,4)+'-'+target.value;notify();}
    if(target.id==='calendar-year'){const year=Number(target.value);if(Number.isInteger(year)&&year>=1&&year<=9999){month=String(year).padStart(4,'0')+month.slice(4);notify();}}
  }
  const backupGroups=()=>contexts.filter(c=>c.accessKind==='backup').map(({groupName,mentorName,schoolName,serviceDate})=>({groupName,mentorName,schoolName,serviceDate}));
  // Read-only, for the home card of group g: can select-group open it, is another group selected, is switching blocked by a save/conflict, is its attendance finished.
  const selection=g=>({other:!!selected&&scopeKey(selected)!==scopeKey(g),canOpen:!contexts.length||(g.schoolId===schoolId&&g.serviceDate===selectedDate&&contexts.some(c=>scopeKey(c)===scopeKey(g))),locked:attendance.state.phase==='saving'||!!attendance.state.pending||attendance.state.phase==='conflict',done:!!selected&&scopeKey(selected)===scopeKey(g)&&attendance.state.data?.state==='completed'});
  return {view,action,input,refresh,reset,backupGroups,selection,unsent:()=>!!attendance.state.pending};
}

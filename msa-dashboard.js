import {msaFetch,resumeMsaSession,uiEsc,uiIcon} from './msa-session.js';
import {ringChart,barChart} from '/ui/msa-charts.js';

const root=document.getElementById('dashboard-root');
const WEEKS=[4,6,12,26],MAX_BARS=26,MAX_GROUPS=20,HIDDEN='Rincian disembunyikan untuk kelompok kecil';
const day=iso=>new Date(iso+'T12:00:00Z');
const fmt=(iso,o)=>day(iso).toLocaleDateString('id-ID',{timeZone:'UTC',...o});
const short=iso=>fmt(iso,{day:'numeric',month:'short'});
const pct=(a,b)=>b>0?Math.round(a/b*100):0;
let seq=0,weeks=6,schoolId='',picked=false,content;
// Pemilih sekolah hanya muncul bila server melaporkan lebih dari satu sekolah dalam cakupan.
function schoolPicker(list){
  const wrap=document.getElementById('dash-school-wrap'),select=document.getElementById('dash-school');
  if(!Array.isArray(list)||list.length<2){wrap.hidden=true;return;}
  select.innerHTML='<option value="">Pilih sekolah…</option>'+list.map(s=>'<option value="'+uiEsc(s.id)+'"'+(s.id===schoolId?' selected':'')+'>'+uiEsc(s.name)+'</option>').join('');
  wrap.hidden=false;
}

function shell(){
  root.removeAttribute('aria-busy');
  root.innerHTML='<header class="dash-head"><a class="dash-back ui-btn ui-btn--icon" href="/" aria-label="Kembali ke Beranda">'+uiIcon('arrow-left')+'</a><h1>Dasbor kehadiran</h1><div class="dash-period" id="dash-school-wrap" hidden><label for="dash-school">Sekolah</label><select id="dash-school"></select></div><div class="dash-period"><label for="dash-weeks">Periode</label><select id="dash-weeks">'
    +WEEKS.map(w=>'<option value="'+w+'"'+(w===weeks?' selected':'')+'>'+w+' pekan</option>').join('')+'</select></div></header><div id="dash-content" aria-live="polite"></div>';
  content=document.getElementById('dash-content');
  document.getElementById('dash-weeks').addEventListener('change',e=>{weeks=Number(e.target.value);void load();});
  document.getElementById('dash-school').addEventListener('change',e=>{schoolId=e.target.value;picked=true;void load();});
}
const loading=()=>{content.setAttribute('aria-busy','true');content.innerHTML='<div class="dash-skel ui-state" role="status"><span class="ui-spinner" aria-hidden="true"></span><span class="ui-state__text">Memuat dasbor…</span></div>';};
const message=(text,{alert=false,retry=false}={})=>{content.removeAttribute('aria-busy');content.innerHTML='<div class="dash-state ui-state'+(alert?' ui-state--error':'')+'" role="'+(alert?'alert':'status')+'"><span class="ui-state__icon">'+uiIcon(alert?'circle-alert':'info')+'</span><p class="ui-state__text">'+uiEsc(text)+'</p>'+(retry?'<button type="button" id="dash-retry" class="ui-btn ui-btn--secondary">Coba lagi</button>':'')+'</div>';
  document.getElementById('dash-retry')?.addEventListener('click',()=>void load());};

async function load(){
  const mine=++seq;loading();
  let res,data;
  try{res=await msaFetch('/api/stage9b2/attendance-summary?weeks='+weeks+(schoolId?'&schoolId='+encodeURIComponent(schoolId):''),{signal:AbortSignal.timeout(15000)});}catch{if(mine===seq)message('Dasbor belum dapat dimuat. Periksa koneksi Anda.',{alert:true,retry:true});return;}
  if(mine!==seq)return;
  if([401,403].includes(res.status))return message('Izin Anda tidak mencakup dasbor kehadiran.',{alert:true});
  try{data=await res.json();}catch{data=null;}
  if(mine!==seq)return;
  if(res.status===400&&data?.error)return message(data.error,{alert:true});
  if(!res.ok||!data||!Array.isArray(data.groups))return message('Dasbor belum dapat dimuat. Coba lagi.',{alert:true,retry:true});
  // Several schools and none chosen yet: open the first one, the picker stays above it.
  if(!schoolId&&!data.groups.length&&data.schools?.length>1){schoolId=data.schools[0].id;return load();}
  // Until the user picks a school, pass over schools without attendance.
  // shortcut: tries 5 schools, one request each; let the server name the school if more are needed.
  const at=picked?-1:data.schools?.findIndex(s=>s.id===schoolId)??-1,empty=!data.sessionsCounted&&!data.groups.some(g=>g.latest);
  if(at>=0&&empty&&at<Math.min(5,data.schools.length)-1){schoolId=data.schools[at+1].id;return load();}
  if(at>0&&empty){picked=true;schoolId=data.schools[0].id;return load();}
  picked||=at>=0;
  schoolPicker(data.schools);
  if(data.notice&&!data.groups.length)return message(data.notice);
  render(data);
}

function render({groups,sessionsCounted,schools}){
  if(!groups.some(g=>g.latest)&&!sessionsCounted){const school=schools?.length>1&&schools.find(s=>s.id===schoolId);return message('Belum ada absensi '+(school?'di '+school.name+' ':'')+'pada periode ini'+(school?'. Pilih sekolah lain di atas.':''));}
  const trend=groups.flatMap(g=>Array.isArray(g.trend)?g.trend:[]);
  const byDate=new Map();
  for(const t of trend){const d=byDate.get(t.date)??{present:0,total:0};d.present+=t.present;d.total+=t.total;byDate.set(t.date,d);}
  const dates=[...byDate.keys()].sort(),sumP=trend.reduce((s,t)=>s+t.present,0),sumT=trend.reduce((s,t)=>s+t.total,0);
  const range=dates.length?(()=>{const a=dates[0],b=dates.at(-1),sameYear=a.slice(0,4)===b.slice(0,4);return (a===b?'':sameYear?short(a):fmt(a,{day:'numeric',month:'short',year:'numeric'}))+(a===b?'':'–')+fmt(b,{day:'numeric',month:'short',year:'numeric'});})():'';
  const latests=groups.filter(g=>g.latest).map(g=>g.latest);
  const hidden=latests.some(l=>l.excused===undefined||l.absent===undefined||l.unmarked===undefined);
  const sum=k=>latests.reduce((s,l)=>s+(l[k]??0),0),tot=sum('total');
  const tile=(label,k,cls)=>{const off=k!=='present'&&hidden;return '<div class="dash-tile '+cls+'"><p class="dash-tile__label">'+label+'</p><p class="dash-tile__value">'+(off?'–':sum(k))+'</p><p class="dash-tile__pct">'+(off?'&nbsp;':pct(sum(k),tot)+'% dari '+tot)+'</p></div>';};
  const bars=dates.slice(-MAX_BARS).map((d,i,a)=>({label:short(d),value:pct(byDate.get(d).present,byDate.get(d).total),latest:i===a.length-1,present:byDate.get(d).present,total:byDate.get(d).total}));
  content.removeAttribute('aria-busy');
  content.innerHTML='<section class="dash-focus" aria-label="Ringkasan"><p class="dash-focus__label">Rata-rata kehadiran</p><p class="dash-focus__value">'+(sumT?pct(sumP,sumT)+'%':'–')+'</p><p class="dash-focus__range">'+uiEsc(range)+'</p><span class="dash-focus__pill">'+groups.length+' kelompok</span></section>'
    +(latests.length?'<section aria-label="Sesi terakhir"><h2>Sesi terakhir</h2><div class="dash-tiles">'+tile('Hadir','present','dash-tile--yellow')+tile('Izin','excused','')+tile('Tidak hadir','absent','')+tile('Belum ditandai','unmarked','')+'</div>'
      +(hidden?'<p class="dash-note">'+HIDDEN+'</p>':'')+(latests.some(l=>l.state==='draft')?'<p class="dash-note">Sesi terakhir belum diselesaikan; hitungan sementara.</p>':'')+'</section>':'')
    +(bars.length?'<section class="dash-card" aria-label="Tren kehadiran"><div class="dash-card__head"><h2>Tren kehadiran</h2><span class="dash-chip">% anak hadir</span></div>'+barChart(bars,{caption:'Tren kehadiran gabungan per tanggal'})+(dates.length>MAX_BARS?'<p class="dash-note">Grafik menampilkan '+MAX_BARS+' tanggal terbaru dari '+dates.length+' tanggal pada periode ini; rata-rata di atas mencakup seluruh periode.</p>':'')+'</section>':'')
    +'<section aria-label="Per kelompok"><h2>Per kelompok</h2><ul class="dash-groups">'+groups.slice(0,MAX_GROUPS).map(group).join('')+'</ul></section>';
}

function group(g){
  const l=g.latest,d=g.deltaPresentVsPrevious,avg=g.averagePresentLast3;
  const delta=d===null||d===undefined?'':'<p class="dash-meta"><span aria-hidden="true">'+(d>0?'▲':d<0?'▼':'■')+'</span> '+(d>0?'Naik '+d:d<0?'Turun '+Math.abs(d):'Sama')+' dibanding sesi sebelumnya</p>';
  const mean=avg===null||avg===undefined?'':'<p class="dash-meta">Rata-rata 3 sesi: '+Number(avg).toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})+' hadir</p>';
  return '<li class="dash-group"><div><h3>'+uiEsc(g.groupName)+'</h3><p class="dash-meta">'+uiEsc(g.schoolName)+'</p>'+(l?delta+mean:'<p class="dash-meta">Belum ada absensi</p>')+'</div>'+(l?'<div class="dash-group__ring">'+ringChart({present:l.present,total:l.total,label:'hadir'})+'<span>'+l.present+'/'+l.total+' hadir</span></div>':'')+'</li>';
}

void resumeMsaSession(async()=>{shell();await load();});

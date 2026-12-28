import {FieldPath,Timestamp} from 'firebase-admin/firestore';
import {fail,hash} from './msa-accounts.mjs';
import {evaluate} from './msa-authz.mjs';
import {loadSnapshot,m3Enabled} from './msa-authz-store.mjs';
import {authProvider,coreMutationInput} from './msa-core.mjs';

// 4D-1 office attendance (K30, proposals A1-A8 of SPEC-4D approved 14 Dec 2026).
// Location is read once per check-in/out on the staff member's action; time is server time; the server computes distance.
// User decision 18 Dec 2026 (old: flag only, never reject): without an active exception, a reading that is missing, has no
// active office point, is less accurate than maxAccuracyM or lies outside the radius is rejected. A browser cannot prove a
// location, so mock-location heuristics only flag 'suspected-mock' for reviewers; the staff member never sees that flag.
export const OFFICE_POLICY=Object.freeze({radiusM:150,maxAccuracyM:100,rawRetentionDays:30,distanceStepM:10,maxExceptionDays:366,
  mockAccuracyM:1,maxSpeedMps:70,
  noticeVersion:'4D-2026-12-18',
  notice:'Saat Anda check-in atau check-out, aplikasi mengambil lokasi perangkat satu kali untuk memeriksa jarak ke kantor. '+
    'Tidak ada pelacakan di latar belakang. Koordinat mentah dihapus setelah 30 hari; yang disimpan adalah hasilnya '+
    '(jarak dibulatkan 10 m dan akurasi). Absensi hanya dapat dilakukan di dalam radius titik kantor dengan akurasi lokasi paling buruk 100 m. '+
    'Lokasi yang menunjukkan tanda dipalsukan diteruskan ke peninjau absensi.'});
const MOCK='suspected-mock';
// Staff never learn which heuristic fired; reviewers see the flag and its reasons.
const hideStep=step=>{if(!step)return step;const {suspect,...rest}=step;return {...rest,flags:(rest.flags??[]).filter(f=>f!==MOCK)};};
const forStaff=row=>({...row,...(row.checkIn?{checkIn:hideStep(row.checkIn)}:{}),...(row.checkOut?{checkOut:hideStep(row.checkOut)}:{})});
const DAY=86400000;
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);
const text=(value,min,max)=>typeof value==='string'&&value.trim().length>=min&&value.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
const finite=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const jakartaDate=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta'}).format(at);
const time=value=>Number.isSafeInteger(value)&&value>=0;
const denied=()=>fail(403,'Akses absensi kantor ditolak.');
// Haversine on a sphere of mean Earth radius; error is well under the 10 m rounding step at office distances.
export function distanceM(a,b){
  const rad=value=>value*Math.PI/180,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 2*6371008.8*Math.asin(Math.min(1,Math.sqrt(h)));
}
// The production TTL policy on officeAttendanceRaw.expiresAt (firestore.indexes.json) deletes rows after this instant.
const expiry=at=>Timestamp.fromMillis(at+OFFICE_POLICY.rawRetentionDays*DAY);
const roundStep=value=>Math.round(value/OFFICE_POLICY.distanceStepM)*OFFICE_POLICY.distanceStepM;

const siteFields=['name','latitude','longitude','radiusM','status'];
const attendanceFields={'check-out':['action','latitude','longitude','accuracyM'],'request-correction':['action'],review:['action','outcome']};
const exceptionFields={create:['uid','validFrom','validUntil'],revoke:['action']};

function validSite(value){
  if(!text(value?.name,1,120)||!finite(value.latitude,-90,90)||!finite(value.longitude,-180,180)||
    !Number.isSafeInteger(value.radiusM)||value.radiusM<50||value.radiusM>1000||!['active','archived'].includes(value.status))
    fail(400,'Isi nama, koordinat dan radius titik kantor (50–1000 m).');
}
// Coordinates are optional as a pair: a staff member with an active exception may check in without location.
function reading(value){
  const keys=['latitude','longitude','accuracyM'].filter(key=>value[key]!==undefined);
  if(!keys.length)return null;
  if(keys.length!==3||!finite(value.latitude,-90,90)||!finite(value.longitude,-180,180)||!finite(value.accuracyM,0,100000))
    fail(400,'Lokasi perangkat tidak valid.');
  return {lat:value.latitude,lng:value.longitude,accuracyM:value.accuracyM};
}

export function createMsaOfficeAttendance({db,root,auth,core,assertLocal=()=>{},now=Date.now}){
  const providerCheck=authProvider(auth);
  // User decision 17 Dec 2026: organizations may share one office store, set in ABC_MSA_SHARED_OFFICES as
  // "member:host,..." (unset = every organization is separate). Always authorize the requested organization first.
  const sharedOffices=()=>(process.env.ABC_MSA_SHARED_OFFICES??'').split(',').filter(Boolean).map(pair=>{
    const ids=pair.split(':');
    if(ids.length!==2||!ids.every(validId)||ids[0]===ids[1])fail(503,'Konfigurasi absensi kantor bersama tidak valid.');
    return ids;
  });
  const officeId=org=>sharedOffices().find(([member])=>member===org)?.[1]??org;
  const isShared=org=>sharedOffices().some(ids=>ids.includes(org));
  const orgRef=org=>root.collection('msaCoreOrganizations').doc(officeId(org));
  const sites=org=>orgRef(org).collection('officeSites');
  const records=org=>orgRef(org).collection('officeAttendance');
  const raws=org=>orgRef(org).collection('officeAttendanceRaw');
  const exceptions=org=>orgRef(org).collection('officeExceptions');
  const enabled=()=>{
    assertLocal();
    if(process.env.ABC_MSA_OFFICE_ATTENDANCE!=='1'||!m3Enabled(root))fail(503,'Absensi kantor uji tidak aktif.');
    core.enabled();
  };
  async function snapshot(tx,actor,org,at){
    enabled();
    if(!validId(org))fail(400,'ID organisasi tidak valid.');
    if(!actor||!await actor.check()||!await providerCheck(actor.uid))denied();
    const {input,o}=await loadSnapshot(tx,{root,actor,organizationId:org,subject:core.authority.subject,now:()=>at,providerCheck});
    if(o?.id!==org||o.status!=='active')denied();
    return permission=>evaluate({...input,permission}).allowed;
  }
  async function access(tx,actor,org,at,...permissions){
    const can=await snapshot(tx,actor,org,at);
    if(permissions.some(permission=>!can(permission)))denied();
    return can;
  }
  async function replay(tx,actor,collection,value,fingerprint){
    const ref=root.collection(collection).doc(hash(actor.uid+':'+value.requestId));
    const prior=(await tx.get(ref)).data();
    if(prior&&prior.fingerprint!==fingerprint)fail(409,'ID pengajuan telah digunakan.');
    return {ref,prior};
  }

  // A1: office points are managed by authorized users. Deletion is a soft-delete that keeps history and historical siteId links.
  async function saveSite(actor,org,key,value){
    enabled();
    const removing=value?.action==='delete';
    if(removing){
      if(key===undefined||!validId(key))fail(400,'Permintaan titik kantor tidak valid.');
      coreMutationInput(value,['action']);
    }else{
      coreMutationInput(value,siteFields);
      validSite(value);
      if(key!==undefined&&!validId(key)||key===undefined&&value.expectedRevision!==0)fail(400,'Permintaan titik kantor tidak valid.');
    }
    const fingerprint=hash(JSON.stringify(removing?[officeId(org),key,'delete',value.expectedRevision,value.reason]:[officeId(org),key??null,...siteFields.map(field=>value[field]),value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'office:sites:manage');
      const {ref:receipt,prior}=await replay(tx,actor,'msaOfficeReceipts',value,fingerprint);
      if(prior)return prior.result;
      const id=key??'site-'+receipt.id.slice(0,24),ref=sites(org).doc(id),old=(await tx.get(ref)).data();
      if(removing){
        if(!old)fail(404,'Titik kantor tidak ditemukan.');
        if(old.status==='deleted')fail(409,'Titik kantor sudah dihapus.');
        if(old.revision!==value.expectedRevision)fail(409,'Titik kantor sudah berubah. Muat ulang sebelum mencoba lagi.');
        const next={...old,status:'deleted',deletedAt:at,revision:old.revision+1,updatedAt:at};
        await access(tx,actor,org,at,'office:sites:manage');
        tx.set(ref,next);
        tx.create(ref.collection('history').doc(String(next.revision)),{...next,action:'delete',actorUid:actor.uid,at,reason:value.reason.trim()});
        const result={id,revision:next.revision,status:next.status};
        tx.create(receipt,{fingerprint,result});
        return result;
      }
      if(key===undefined?old:!old||old.status==='deleted')fail(key===undefined?409:404,key===undefined?'Titik kantor sudah ada.':'Titik kantor tidak ditemukan.');
      if(old&&old.revision!==value.expectedRevision)fail(409,'Titik kantor sudah berubah. Muat ulang sebelum mencoba lagi.');
      const next={id,organizationId:officeId(org),name:value.name.trim(),lat:value.latitude,lng:value.longitude,radiusM:value.radiusM,status:value.status,
        revision:value.expectedRevision+1,createdAt:old?.createdAt??at,updatedAt:at};
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{...next,actorUid:actor.uid,at,reason:value.reason.trim()});
      const result={id,revision:next.revision};
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }

  async function liveException(tx,org,uid,at){
    const page=await tx.get(exceptions(org).where('uid','==',uid));
    return page.docs.map(doc=>doc.data()).find(row=>row.status==='active'&&row.validFrom<=at&&at<row.validUntil)??null;
  }
  // Evaluates one reading against active sites; the server, not the client, decides inside/outside.
  // `from` is the same record's check-in ({at,lat,lng}) when evaluating a check-out.
  async function evaluateReading(tx,org,point,exception,from=null){
    if(exception)return {flags:[],exceptionId:exception.id,...(point?{accuracyM:Math.round(point.accuracyM)}:{})};
    if(!point)fail(422,'Lokasi perangkat diperlukan untuk absen. Izinkan lokasi, lalu coba lagi.');
    // shortcut: reads at most 20 active sites per check-in; page or index by region if an organization has more offices.
    const active=(await tx.get(sites(org).where('status','==','active').limit(20))).docs.map(doc=>doc.data());
    const ranked=active.map(site=>({site,distance:distanceM(point,site)})).sort((a,b)=>a.distance-b.distance);
    // Sites may overlap with different radii: take the nearest site whose radius holds the point, else the nearest for the message.
    const nearest=ranked.find(row=>row.distance<=row.site.radiusM)??ranked[0];
    if(!nearest)fail(422,'Titik kantor belum diatur. Hubungi supervisor.');
    if(point.accuracyM>OFFICE_POLICY.maxAccuracyM)
      fail(422,'Akurasi lokasi terlalu rendah (± '+Math.round(point.accuracyM)+' m). Nyalakan GPS atau pindah ke dekat jendela, lalu coba lagi.');
    if(nearest.distance>nearest.site.radiusM)
      fail(422,'Anda berada di luar radius kantor (± '+roundStep(nearest.distance)+' m dari '+nearest.site.name+'). Absen hanya dapat dilakukan di lokasi kantor.');
    const suspect=await mockReasons(tx,org,point,from);
    return {flags:suspect.length?[MOCK]:[],...(suspect.length?{suspect}:{}),accuracyM:Math.round(point.accuracyM),siteId:nearest.site.id,distanceM:roundStep(nearest.distance)};
  }
  // Heuristics, not proof: a real receiver jitters, so an exact repeat of stored coordinates (anyone's, within raw retention),
  // a near-zero accuracy or a jump faster than maxSpeedMps since check-in points to a mock-location app.
  // Known false positive: desktop Wi-Fi geolocation can repeat the same coordinates; reviewers decide.
  async function mockReasons(tx,org,point,from){
    const reasons=[];
    // shortcut: rows past retention but not yet removed by TTL still count; acceptable, the TTL lag is at most about a day.
    const repeats=await Promise.all(['checkIn','checkOut'].map(step=>tx.get(raws(org).where(step+'.lat','==',point.lat).where(step+'.lng','==',point.lng).limit(1))
      .then(page=>!page.empty)));
    if(repeats.some(Boolean))reasons.push('repeated-coordinates');
    if(point.accuracyM<=OFFICE_POLICY.mockAccuracyM)reasons.push('perfect-accuracy');
    if(from?.lat!==undefined&&distanceM(point,from)/Math.max(1,(now()-from.at)/1000)>OFFICE_POLICY.maxSpeedMps)reasons.push('impossible-travel');
    return reasons;
  }
  const statusFor=record=>[record.checkIn,record.checkOut].some(step=>step?.flags.length)||record.correction?'review':'present';

  // Check-in: one record per staff member per Asia/Jakarta day. The server clock is the only time source.
  async function checkIn(actor,org,value){
    enabled();
    if(value?.action==='leave')return requestLeave(actor,org,value);
    coreMutationInput(value,['latitude','longitude','accuracyM','privacyNotice']);
    if(value.expectedRevision!==0)fail(400,'Permintaan check-in tidak valid.');
    if(value.privacyNotice!==OFFICE_POLICY.noticeVersion)fail(400,'Setujui pemberitahuan privasi lokasi terlebih dahulu.');
    const point=reading(value);
    const fingerprint=hash(JSON.stringify([officeId(org),'check-in',value.latitude,value.longitude,value.accuracyM,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'office:attendance:record');
      const {ref:receipt,prior}=await replay(tx,actor,'msaOfficeReceipts',value,fingerprint);
      if(prior)return prior.result;
      const date=jakartaDate(at),id='att-'+hash(JSON.stringify([actor.uid,date])).slice(0,24),ref=records(org).doc(id);
      const old=(await tx.get(ref)).data();
      // A refused leave does not take the day: the check-in is the next revision and the refused request stays in history.
      if(old&&!(old.kind==='leave'&&old.status==='rejected'))fail(409,'Absensi hari ini sudah tercatat.');
      const consentRef=orgRef(org).collection('officeConsents').doc(hash(actor.uid).slice(0,32));
      const consent=(await tx.get(consentRef)).data();
      const exception=await liveException(tx,org,actor.uid,at);
      const result=await evaluateReading(tx,org,point,exception);
      const next={id,organizationId:officeId(org),uid:actor.uid,date,checkIn:{at,...result},checkOut:null,correction:null,review:null,revision:(old?.revision??0)+1,createdAt:old?.createdAt??at,updatedAt:at};
      next.status=statusFor(next);
      await access(tx,actor,org,at,'office:attendance:record');
      if(consent?.version!==OFFICE_POLICY.noticeVersion)tx.set(consentRef,{uid:actor.uid,version:OFFICE_POLICY.noticeVersion,at});
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{action:'check-in',revision:next.revision,actorUid:actor.uid,at,status:next.status,...(old?{previous:old}:{})});
      if(point)tx.set(raws(org).doc(id),{organizationId:officeId(org),recordId:id,uid:actor.uid,checkIn:{lat:point.lat,lng:point.lng},checkOut:null,expiresAt:expiry(at)});
      const response={id,revision:next.revision,status:next.status,flags:hideStep(result).flags};
      tx.create(receipt,{fingerprint,result:response});
      return response;
    });
  }

  // Leave (izin/sakit/cuti) takes the day's slot without location; a supervisor accepts or rejects it.
  async function requestLeave(actor,org,value){
    coreMutationInput(value,['action','date','leaveType']);
    const at=now(),date=value.date,offset=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)?(Date.parse(date+'T00:00:00Z')-Date.parse(jakartaDate(at)+'T00:00:00Z'))/DAY:NaN;
    if(value.expectedRevision!==0||!['izin','sakit','cuti'].includes(value.leaveType)||!Number.isInteger(offset)||offset<-30||offset>90)
      fail(400,'Pilih jenis izin dan tanggal (paling lama 30 hari lalu sampai 90 hari ke depan).');
    const fingerprint=hash(JSON.stringify([officeId(org),'leave',date,value.leaveType,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'office:attendance:record');
      const {ref:receipt,prior}=await replay(tx,actor,'msaOfficeReceipts',value,fingerprint);
      if(prior)return prior.result;
      const id='att-'+hash(JSON.stringify([actor.uid,date])).slice(0,24),ref=records(org).doc(id);
      if((await tx.get(ref)).exists)fail(409,'Tanggal ini sudah tercatat.');
      const next={id,organizationId:officeId(org),uid:actor.uid,date,kind:'leave',leave:{type:value.leaveType,reason:value.reason.trim()},checkIn:null,checkOut:null,
        correction:null,review:null,status:'review',revision:1,createdAt:at,updatedAt:at};
      await access(tx,actor,org,at,'office:attendance:record');
      tx.set(ref,next);
      tx.create(ref.collection('history').doc('1'),{action:'leave',revision:1,actorUid:actor.uid,at,reason:value.reason.trim(),status:'review'});
      const result={id,revision:1,status:'review'};
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }

  async function saveRecord(actor,org,key,value){
    enabled();
    if(key==='retention')return purge(actor,org,value);
    const action=value?.action;
    if(!validId(key)||typeof action!=='string'||!Object.hasOwn(attendanceFields,action))fail(400,'Tindakan absensi kantor tidak valid.');
    coreMutationInput(value,attendanceFields[action]);
    if(action==='review'&&!['accepted','rejected'].includes(value.outcome))fail(400,'Pilih hasil tinjauan absensi.');
    const point=action==='check-out'?reading(value):null;
    const fingerprint=hash(JSON.stringify([officeId(org),key,action,value.latitude,value.longitude,value.accuracyM,value.outcome,value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      const permission=action==='review'?'office:attendance:review':'office:attendance:record';
      await access(tx,actor,org,at,permission);
      const {ref:receipt,prior}=await replay(tx,actor,'msaOfficeReceipts',value,fingerprint);
      if(prior)return prior.result;
      const ref=records(org).doc(key),old=(await tx.get(ref)).data();
      if(!old||old.organizationId!==officeId(org)||old.id!==key)fail(404,'Absensi kantor tidak ditemukan.');
      if(old.revision!==value.expectedRevision)fail(409,'Absensi sudah berubah. Muat ulang sebelum mencoba lagi.');
      // Staff act only on their own record; a reviewer never decides their own attendance.
      if(action==='review'?old.uid===actor.uid:old.uid!==actor.uid)fail(403,action==='review'?'Peninjau harus berbeda dari pemilik absensi.':'Hanya pemilik absensi yang dapat melakukan tindakan ini.');
      const next={...old,revision:old.revision+1,updatedAt:at};
      let rawPatch=null;
      if(action==='check-out'){
        if(old.checkOut||!old.checkIn)fail(409,old.checkIn?'Anda sudah check-out.':'Izin tidak memerlukan check-out.');
        const exception=await liveException(tx,org,actor.uid,at);
        const rawRef=raws(org).doc(key),raw=point?(await tx.get(rawRef)).data():null;
        next.checkOut={at,...await evaluateReading(tx,org,point,exception,raw?.checkIn?{at:old.checkIn.at,...raw.checkIn}:null)};
        // A flagged check-out reopens review even after an earlier decision; the decision stays in history.
        if(next.checkOut.flags.length){next.status='review';next.review=null;}
        if(point){
          rawPatch=()=>tx.set(rawRef,{organizationId:officeId(org),recordId:key,uid:actor.uid,checkIn:raw?.checkIn??null,checkOut:{lat:point.lat,lng:point.lng},expiresAt:expiry(at)});
        }
      }else if(action==='request-correction'){
        // A6: the previous version stays in history; a new correction reopens review.
        next.correction={reason:value.reason.trim(),at};
        next.review=null;
        next.status='review';
      }else{
        if(old.status!=='review')fail(409,'Absensi ini tidak menunggu tinjauan.');
        next.review={outcome:value.outcome,note:value.reason.trim(),reviewerUid:actor.uid,at};
        next.status=value.outcome;
      }
      await access(tx,actor,org,at,permission);
      tx.set(ref,next);
      rawPatch?.();
      tx.create(ref.collection('history').doc(String(next.revision)),{action,revision:next.revision,actorUid:actor.uid,at,reason:value.reason.trim(),status:next.status,
        ...(action==='check-out'?{checkOut:next.checkOut}:{}),...(action==='review'?{outcome:value.outcome}:{})});
      const response={id:key,revision:next.revision,status:next.status,...(action==='check-out'?{flags:hideStep(next.checkOut).flags}:{})};
      tx.create(receipt,{fingerprint,result:response});
      return response;
    });
  }

  // A4: deletes raw coordinates past the 30-day retention; results (flags, rounded distance, accuracy) stay on the record.
  async function purge(actor,org,value){
    coreMutationInput(value,['action']);
    if(value.action!=='purge-raw')fail(400,'Tindakan retensi tidak valid.');
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'office:sites:manage');
      // shortcut: purges up to 400 rows per call; schedule repeated calls or a Firestore TTL policy on expiresAt for production.
      const page=await tx.get(raws(org).where('expiresAt','<=',Timestamp.fromMillis(at)).limit(400));
      await access(tx,actor,org,at,'office:sites:manage');
      page.docs.forEach(doc=>tx.delete(doc.ref));
      return {deleted:page.size,more:page.size===400};
    });
  }

  async function list(actor,org,filter={}){
    enabled();
    const {recordId,uid,status,cursor,limit='50'}=filter;
    if(!validId(org)||[recordId,uid,cursor].some(v=>v!==undefined&&!validId(v))||(status!==undefined&&!['present','review','accepted','rejected'].includes(status))||
      (recordId!==undefined&&(uid!==undefined||status!==undefined))||typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100)
      fail(400,'Filter absensi kantor tidak valid.');
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      const at=now();
      const can=await snapshot(tx,actor,org,at);
      const reviewer=can('office:attendance:review');
      if(!reviewer&&!can('office:attendance:record'))denied();
      if(recordId){
        const ref=records(org).doc(recordId),record=(await tx.get(ref)).data();
        if(!record||record.organizationId!==officeId(org)||!reviewer&&record.uid!==actor.uid)fail(404,'Absensi kantor tidak ditemukan.');
        const history=(await tx.get(ref.collection('history').orderBy('revision','desc').limit(100))).docs.map(doc=>doc.data());
        const raw=reviewer?(await tx.get(raws(org).doc(recordId))).data():null;
        const until=raw?.expiresAt?.toMillis?.();
        if(!reviewer)return {record:forStaff(record),history:history.map(forStaff)};
        return {record,history,...(until>at?{coordinates:{checkIn:raw.checkIn,checkOut:raw.checkOut,expiresAt:until}}:{})};
      }
      // Without the review permission a person only ever sees their own records.
      const owner=reviewer?uid:actor.uid;
      let query=records(org).orderBy(FieldPath.documentId());
      if(owner)query=query.where('uid','==',owner);
      if(status)query=query.where('status','==',status);
      if(cursor!==undefined){
        const anchor=await tx.get(records(org).doc(cursor));
        if(!anchor.exists)fail(400,'Penanda halaman absensi tidak valid.');
        query=query.startAfter(anchor);
      }
      const page=await tx.get(query.limit(size+1)),docs=page.docs.slice(0,size),rows=docs.map(doc=>doc.data());
      // Reviewers need to know whose attendance they decide; only the display name is returned.
      const people={};
      if(reviewer)for(const uid of new Set(rows.map(row=>row.uid))){
        const account=(await tx.get(root.collection('msaAccounts').doc(uid))).data();
        people[uid]=account?.fullName??account?.username??'Staf';
      }
      return {policy:OFFICE_POLICY,reviewer,records:reviewer?rows:rows.map(forStaff),...(reviewer?{people}:{}),nextCursor:page.size>size?docs.at(-1).id:null};
    });
  }

  // 5A D3 (user decision 16 Dec): month counts for the organization report. Reviewers only; never uids, names or coordinates.
  async function aggregate(actor,org,filter={}){
    enabled();
    const {month}=filter;
    if(!validId(org)||Object.keys(filter).length!==1||typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail(400,'Filter rangkuman absensi kantor tidak valid.');
    const [y,m]=month.split('-').map(Number),next=m===12?(y+1)+'-01':y+'-'+String(m+1).padStart(2,'0');
    return db.runTransaction(async tx=>{
      const at=now(),can=await snapshot(tx,actor,org,at);
      // D4: leaders read these counts through reports:organization:read; records stay closed to them.
      if(!can('office:attendance:review')&&!can('reports:organization:read'))denied();
      // shortcut: reads at most 5000 records of one month; add a monthly projection past that.
      const page=await tx.get(records(org).where('date','>=',month+'-01').where('date','<',next+'-01').limit(5001));
      if(page.size>5000)fail(409,'Data absensi kantor terlalu banyak untuk satu bulan.');
      const rows=page.docs.map(doc=>doc.data()),by=list=>({review:list.filter(r=>r.status==='review').length,accepted:list.filter(r=>r.status==='accepted').length,rejected:list.filter(r=>r.status==='rejected').length});
      const again=await snapshot(tx,actor,org,at);
      if(!again('office:attendance:review')&&!again('reports:organization:read'))denied();
      const visits=rows.filter(r=>r.kind!=='leave'),leave=rows.filter(r=>r.kind==='leave');
      return {month,sharedOffice:isShared(org),daysWithCheckIn:new Set(visits.filter(r=>r.checkIn).map(r=>r.date)).size,checkIns:visits.filter(r=>r.checkIn).length,
        present:visits.filter(r=>r.status==='present').length,review:by(visits.filter(r=>!r.correction)),corrections:by(visits.filter(r=>r.correction)),leave:by(leave)};
    });
  }
  // A5: per-person exceptions (e.g. field work) with reason, bounded validity and an audit trail.
  async function saveException(actor,org,key,value){
    enabled();
    const action=key===undefined?'create':value?.action;
    if(key!==undefined&&(!validId(key)||action!=='revoke'))fail(400,'Tindakan pengecualian tidak valid.');
    coreMutationInput(value,exceptionFields[action]);
    if(action==='create'&&(value.expectedRevision!==0||!validId(value.uid)||!time(value.validFrom)||!time(value.validUntil)||
      value.validUntil<=value.validFrom||value.validUntil-value.validFrom>OFFICE_POLICY.maxExceptionDays*DAY))
      fail(400,'Isi akun, tanggal mulai dan tanggal berakhir pengecualian (maksimal satu tahun).');
    const fingerprint=hash(JSON.stringify([officeId(org),key??null,action,value.uid,value.validFrom,value.validUntil,value.expectedRevision,value.reason]));
    return db.runTransaction(async tx=>{
      const at=now();
      await access(tx,actor,org,at,'office:exceptions:manage');
      const {ref:receipt,prior}=await replay(tx,actor,'msaOfficeReceipts',value,fingerprint);
      if(prior)return prior.result;
      const id=key??'exc-'+receipt.id.slice(0,24),ref=exceptions(org).doc(id),old=(await tx.get(ref)).data();
      let next;
      if(action==='create'){
        if(old)fail(409,'Pengecualian sudah ada.');
        if(value.uid===actor.uid)fail(403,'Tidak boleh memberi pengecualian untuk diri sendiri.');
        if(value.validUntil<=at)fail(400,'Pengecualian sudah berakhir.');
        next={id,organizationId:officeId(org),uid:value.uid,reason:value.reason.trim(),validFrom:value.validFrom,validUntil:value.validUntil,status:'active',grantorUid:actor.uid,revision:1,createdAt:at,updatedAt:at};
      }else{
        if(!old||old.organizationId!==officeId(org))fail(404,'Pengecualian tidak ditemukan.');
        if(old.revision!==value.expectedRevision)fail(409,'Pengecualian sudah berubah. Muat ulang sebelum mencoba lagi.');
        if(old.status!=='active')fail(409,'Pengecualian sudah dicabut.');
        next={...old,status:'revoked',revision:old.revision+1,updatedAt:at};
      }
      await access(tx,actor,org,at,'office:exceptions:manage');
      tx.set(ref,next);
      tx.create(ref.collection('history').doc(String(next.revision)),{action,revision:next.revision,actorUid:actor.uid,at,reason:value.reason.trim(),status:next.status});
      const result={id,revision:next.revision,status:next.status};
      tx.create(receipt,{fingerprint,result});
      return result;
    });
  }
  // Account picker for the exceptions sheet: names and usernames only, for office:exceptions:manage holders.
  // shortcut: scans msaAccounts in one read, move to an indexed search when accounts exceed a few thousand.
  async function findAccounts(actor,org,q){
    enabled();
    if(!validId(org)||typeof q!=='string'||q.trim().length<2||q.length>80)fail(400,'Ketik minimal 2 huruf untuk mencari akun.');
    const needle=q.trim().toLocaleLowerCase('id-ID');
    return db.runTransaction(async tx=>{
      await access(tx,actor,org,now(),'office:exceptions:manage');
      const accounts=(await tx.get(root.collection('msaAccounts'))).docs.map(doc=>({...doc.data(),uid:doc.id}))
        .filter(a=>a.uid!==actor.uid&&[a.fullName,a.username].some(v=>typeof v==='string'&&v.toLocaleLowerCase('id-ID').includes(needle)))
        .slice(0,20).map(a=>({uid:a.uid,displayName:a.fullName??a.username??'Akun',username:a.username??''}));
      await access(tx,actor,org,now(),'office:exceptions:manage');
      return {accounts};
    });
  }

  async function pageOf(actor,org,filter,collection,permission,allowed){
    enabled();
    const {cursor,limit='50'}=filter;
    if(!validId(org)||Object.keys(filter).some(key=>!allowed.includes(key))||(cursor!==undefined&&!validId(cursor))||
      typeof limit!=='string'||!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100)fail(400,'Filter absensi kantor tidak valid.');
    const size=Number(limit);
    return db.runTransaction(async tx=>{
      await access(tx,actor,org,now(),permission);
      let query=collection(org).orderBy(FieldPath.documentId());
      if(cursor!==undefined)query=query.startAfter(cursor);
      const page=await tx.get(query.limit(size+1)),docs=page.docs.slice(0,size),rows=docs.map(doc=>doc.data());
      const people={};
      if(collection===exceptions)for(const uid of new Set(rows.map(row=>row.uid))){
        const account=(await tx.get(root.collection('msaAccounts').doc(uid))).data();
        people[uid]=account?.fullName??account?.username??'Akun';
      }
      return {rows,people,nextCursor:page.size>size?docs.at(-1).id:null};
    });
  }

  return {enabled,
    sites:{enabled,list:async(actor,org,filter={})=>{const {rows,nextCursor}=await pageOf(actor,org,filter,sites,'office:sites:manage',['cursor','limit']);return {sites:rows.filter(row=>row.status!=='deleted'),nextCursor};},
      create:(actor,org,value)=>saveSite(actor,org,undefined,value),save:saveSite},
    attendance:{enabled,list,aggregate,create:checkIn,save:saveRecord},
    exceptions:{enabled,list:async(actor,org,filter={})=>{if(filter.q!==undefined)return findAccounts(actor,org,filter.q);const {rows,people,nextCursor}=await pageOf(actor,org,filter,exceptions,'office:exceptions:manage',['cursor','limit']);return {exceptions:rows,people,nextCursor};},
      create:(actor,org,value)=>saveException(actor,org,undefined,value),save:saveException}};
}

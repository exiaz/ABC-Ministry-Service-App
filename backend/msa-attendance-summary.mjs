import {fail} from './msa-accounts.mjs';
import {validServiceSession,validRosterScope,SCOPE_KEYS} from './access-control.mjs';
import {adminPolicy} from './admin-accounts.mjs';
import {jakartaToday,isValidDate} from '../dates.js';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const invalid=()=>fail(400,'Filter rangkuman kehadiran tidak valid.');
const conflict=()=>fail(409,'Data rangkuman kehadiran tidak konsisten.');
const bounded=snapshot=>{if(snapshot.size>2080)fail(413,'Data rangkuman terlalu banyak. Persempit filter.');return snapshot.docs;};

export function createMsaAttendanceSummary({db,root,accounts,enabled,now=Date.now}){
  const col=n=>root.collection(n);
  const denied=()=>fail(403,'Cakupan kehadiran tidak diizinkan.');
  const tuple=s=>JSON.stringify(SCOPE_KEYS.map(k=>s?.[k]));
  const resolveAttendanceScope=async(tx,actor)=>{
    const pairs=[];
    let smallCells=false;
    if(actor.kind==='legacy'){
      const policy=await adminPolicy(root,actor.uid,{tx});
      if(policy.revision!==actor.revision||!await actor.check())denied();
      if(policy.role==='superadmin'){await accounts.authorizeManager(tx,actor);return {kind:'superadmin'};}
      if(policy.role!=='pic')denied();
      const row=(await tx.get(col('adminAccounts').doc(actor.uid))).data(),permission=(await tx.get(col('adminPairingPermissions').doc(actor.uid))).data();
      if(permission?.active!==true||![row?.grants,permission.grants].every(g=>Array.isArray(g)&&g.length>0&&g.length<=256&&g.every(validRosterScope)))denied();
      const grants=new Set(permission.grants.map(tuple));
      if(row.grants.some(g=>!grants.has(tuple(g))))denied();
      pairs.push(...row.grants);smallCells=true;
    }else{
      const row=(await tx.get(col('msaAccounts').doc(actor.uid))).data();
      if(row?.uid!==actor.uid||row.provisioning!=='ready'||row.state!=='active'||row.identity?.state!=='verified'||row.recoveryLock||row.revision!==actor.revision||!await actor.check())denied();
      if(row.roles?.some(g=>g.role==='superadmin'&&g.status==='active'&&g.scope?.organizationId===null)){await accounts.authorizeManager(tx,actor);return {kind:'superadmin'};}
      const binding=row.mentorLink;
      if(!id(binding?.mentorId)||!Number.isSafeInteger(binding.revision)||binding.revision<1||!validRosterScope(binding.scope))denied();
      const link=(await tx.get(col('mentorIdentityLinks').doc(binding.mentorId))).data();
      if(link?.state!=='active'||link.uid!==row.uid||link.mentorId!==binding.mentorId||link.revision!==binding.revision||tuple(link.scope)!==tuple(binding.scope)||tuple(link.scope)!==tuple(row.identity.scope))denied();
      const mentor=(await tx.get(col('mentors').doc(link.mentorId))).data();
      if(mentor?.id!==link.mentorId)denied();
      const today=jakartaToday(new Date(now()));
      const own=await tx.get(col('defaultMentorAssignments').where('mentorId','==',link.mentorId).limit(2081));
      if(own.size>2080)denied();
      for(const groupId of new Set(own.docs.map(d=>d.data().groupId))){
        if(!id(groupId))denied();
        const rows=await tx.get(col('defaultMentorAssignments').where('groupId','==',groupId).limit(2081));
        if(rows.size>2080)denied();
        const assignments=rows.docs.map(d=>d.data());
        if(assignments.some(a=>!id(a.mentorId)||!isValidDate(a.effectiveFrom)||a.disabledFrom!==undefined&&!isValidDate(a.disabledFrom)))denied();
        const current=assignments.filter(a=>a.effectiveFrom<=today&&(!a.disabledFrom||today<a.disabledFrom)).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom));
        if(current.length>1&&current[0].effectiveFrom===current[1].effectiveFrom)denied();
        if(current[0]?.mentorId!==link.mentorId)continue;
        const group=(await tx.get(col('groups').doc(groupId))).data();
        if(group?.id!==groupId||!id(group.schoolId))denied();
        pairs.push({schoolId:group.schoolId,groupId});
      }
    }
    if(!pairs.length)denied();
    const schools=new Map();
    for(const p of pairs){if(!schools.has(p.schoolId))schools.set(p.schoolId,new Set());schools.get(p.schoolId).add(p.groupId);}
    return {kind:'groups',schools,smallCells};
  };
  const scopeKey=s=>s.kind==='superadmin'?'superadmin':JSON.stringify([s.smallCells,[...s.schools].map(([school,groups])=>[school,[...groups].sort()]).sort(([a],[b])=>a.localeCompare(b))]);
  const summary=async(actor,params)=>{
    enabled();
    if(!actor)fail(401,'Sesi berakhir. Masuk kembali.');
    return db.runTransaction(async tx=>{
      const scope=await resolveAttendanceScope(tx,actor);
      const recheck=async()=>{if(scopeKey(await resolveAttendanceScope(tx,actor))!==scopeKey(scope))denied();enabled();};
      if([...params.keys()].some(k=>!['groupId','schoolId','weeks'].includes(k)||params.getAll(k).length!==1))invalid();
      const groupId=params.get('groupId'),raw=params.get('weeks')??'12';
      let schoolId=params.get('schoolId');
      if(!/^(?:[1-9]|[1-4][0-9]|5[0-2])$/.test(raw)||groupId!==null&&!id(groupId)||schoolId!==null&&!id(schoolId))invalid();
      const weeks=Number(raw);
      if(scope.kind==='groups'&&schoolId!==null&&!scope.schools.has(schoolId))denied();
      // Daftar sekolah dalam cakupan (hanya id dan nama) agar halaman dapat menawarkan pilihan.
      const listed=scope.kind==='groups'?await Promise.all([...scope.schools.keys()].map(async sid=>(await tx.get(col('schools').doc(sid))).data())):(await tx.get(col('schools').limit(51))).docs.map(d=>d.data());
      if(listed.length>50)fail(413,'Terlalu banyak sekolah untuk dipilih. Hubungi administrator.');
      if(listed.some(s=>!s||!id(s.id)||typeof s.name!=='string'))scope.kind==='groups'?denied():conflict();
      const schools=listed.map(s=>({id:s.id,name:s.name})).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
      if(schoolId===null){
        // Kelompok di luar cakupan tetap 403, bukan notice (konsisten dengan kontrak P6a).
        if(scope.kind==='groups'&&groupId!==null&&![...scope.schools.values()].some(s=>s.has(groupId)))denied();
        if(schools.length>1){await recheck();return {periodWeeks:weeks,groups:[],sessionsCounted:0,notice:'Pilih sekolah untuk melihat rangkuman kehadiran.',schools};}
        schoolId=schools[0]?.id??null;
      }
      if(scope.kind==='groups'&&groupId!==null&&!scope.schools.get(schoolId)?.has(groupId))denied();
      const school=listed.find(s=>s.id===schoolId);
      if(!school){if(schoolId||groupId)denied();await recheck();return {periodWeeks:weeks,groups:[],sessionsCounted:0,notice:null,schools};}
      let groups;
      if(groupId!==null){const group=(await tx.get(col('groups').doc(groupId))).data();if(!group||group.id!==groupId||group.schoolId!==school.id)fail(403,'Cakupan kehadiran tidak diizinkan.');groups=[group];}
      else if(scope.kind==='groups'){
        const ids=[...scope.schools.get(school.id)];if(ids.length>20)fail(400,'Maksimal 20 kelompok per permintaan.');
        groups=[];for(const gid of ids){const g=(await tx.get(col('groups').doc(gid))).data();if(g?.id!==gid||g.schoolId!==school.id)denied();groups.push(g);}
      }else{const rows=await tx.get(col('groups').where('schoolId','==',school.id).limit(21));if(rows.size>20)fail(400,'Maksimal 20 kelompok per permintaan.');groups=rows.docs.map(d=>d.data());}
      if(groups.some(g=>!id(g.id)||typeof g.name!=='string'||g.schoolId!==school.id)||new Set(groups.map(g=>g.id)).size!==groups.length)conflict();
      const to=jakartaToday(new Date(now())),from=new Date(Date.parse(to+'T00:00:00Z')-(weeks*7-1)*86400000).toISOString().slice(0,10);
      const visits=bounded(await tx.get(col('serviceSessions').where('schoolId','==',school.id).where('date','>=',from).where('date','<=',to).limit(2081)));
      const dates=new Map();
      for(const d of visits){const v=d.data();if(!validServiceSession(v)||v.id!==d.id||v.schoolId!==school.id||!Array.isArray(v.groupIds))conflict();dates.set(d.id,v);}
      const batches=[];
      // Baca batch per kelompok terpilih saja: volume kelompok lain tidak boleh memengaruhi respons atau biaya pemanggil.
      for(const g of groups){
        const own=visits.filter(d=>dates.get(d.id).groupIds.includes(g.id));
        for(let i=0;i<own.length;i+=30){
          const rows=await tx.get(col('sessions').where('schoolId','==',school.id).where('groupId','==',g.id).where('serviceSessionId','in',own.slice(i,i+30).map(d=>d.id)).limit(2081-batches.length));
          batches.push(...rows.docs);if(batches.length>2080)fail(413,'Data rangkuman terlalu banyak. Persempit filter.');
        }
      }
      const selected=new Map(groups.map(g=>[g.id,[]])),seen=new Set();
      for(const d of batches){
        const b=d.data();if(!selected.has(b.groupId))continue;
        const visit=dates.get(b.serviceSessionId),key=JSON.stringify([b.groupId,b.serviceSessionId]);
        if(b.id!==d.id||!visit?.groupIds.includes(b.groupId)||seen.has(key)||!['draft','completed'].includes(b.state)||!Array.isArray(b.records)||b.records.length>300)conflict();
        seen.add(key);
        const counts={present:0,excused:0,absent:0,unmarked:0,total:b.records.length};
        const students=new Set();
        for(const r of b.records){if(!r||!id(r.studentId)||students.has(r.studentId)||!Object.hasOwn(counts,r.status)||r.status==='total')conflict();students.add(r.studentId);counts[r.status]++;}
        selected.get(b.groupId).push({serviceSessionId:b.serviceSessionId,date:visit.date,state:b.state,...counts});
      }
      let sessionsCounted=0;
      const result=groups.map(g=>{
        const rows=selected.get(g.id).sort((a,b)=>a.date.localeCompare(b.date)||a.serviceSessionId.localeCompare(b.serviceSessionId));
        const trend=rows.filter(r=>r.state==='completed').map(r=>({date:r.date,present:r.present,total:r.total}));
        sessionsCounted+=trend.length;
        if(scope.smallCells&&rows.at(-1)?.total<3){for(const key of ['excused','absent','unmarked'])delete rows.at(-1)[key];}
        return {groupId:g.id,groupName:g.name,schoolName:school.name,latest:rows.at(-1)??null,trend,deltaPresentVsPrevious:trend.length<2?null:trend.at(-1).present-trend.at(-2).present,averagePresentLast3:trend.length?trend.slice(-3).reduce((sum,r)=>sum+r.present,0)/Math.min(3,trend.length):null};
      });
      await recheck();
      return {periodWeeks:weeks,groups:result,sessionsCounted,notice:null,schools};
    });
  };
  // Portal memakainya agar modul dasbor hanya tampil bagi peran yang cakupannya terbukti (403 = tidak tampil).
  summary.canRead=async actor=>{
    enabled();
    if(!actor)fail(401,'Sesi berakhir. Masuk kembali.');
    return db.runTransaction(async tx=>{await resolveAttendanceScope(tx,actor);return true;});
  };
  return summary;
}

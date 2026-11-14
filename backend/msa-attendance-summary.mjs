import {fail} from './msa-accounts.mjs';
import {validServiceSession} from './access-control.mjs';
import {jakartaToday} from '../dates.js';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const invalid=()=>fail(400,'Filter rangkuman kehadiran tidak valid.');
const conflict=()=>fail(409,'Data rangkuman kehadiran tidak konsisten.');
const bounded=snapshot=>{if(snapshot.size>2080)fail(413,'Data rangkuman terlalu banyak. Persempit filter.');return snapshot.docs;};

export function createMsaAttendanceSummary({db,root,accounts,enabled,now=Date.now}){
  const col=n=>root.collection(n);
  return async(actor,params)=>{
    enabled();
    if(!actor)fail(401,'Sesi berakhir. Masuk kembali.');
    return db.runTransaction(async tx=>{
      // Organization/program grants do not establish attendance scope.
      await accounts.authorizeManager(tx,actor);
      if([...params.keys()].some(k=>!['groupId','schoolId','weeks'].includes(k)||params.getAll(k).length!==1))invalid();
      const groupId=params.get('groupId'),schoolId=params.get('schoolId'),raw=params.get('weeks')??'12';
      if(!/^(?:[1-9]|[1-4][0-9]|5[0-2])$/.test(raw)||groupId!==null&&!id(groupId)||schoolId!==null&&!id(schoolId))invalid();
      const weeks=Number(raw);
      let school;
      if(schoolId!==null)school=(await tx.get(col('schools').doc(schoolId))).data();
      else{
        const rows=await tx.get(col('schools').limit(2));
        if(rows.size>1)fail(400,'Pilih sekolah untuk rangkuman kehadiran.');
        school=rows.docs[0]?.data();
      }
      if(!school){if(schoolId||groupId)fail(403,'Cakupan kehadiran tidak diizinkan.');await accounts.authorizeManager(tx,actor);enabled();return {periodWeeks:weeks,groups:[],sessionsCounted:0,notice:null};}
      if(!id(school.id)||typeof school.name!=='string'||schoolId!==null&&school.id!==schoolId)conflict();
      let groups;
      if(groupId!==null){const group=(await tx.get(col('groups').doc(groupId))).data();if(!group||group.id!==groupId||group.schoolId!==school.id)fail(403,'Cakupan kehadiran tidak diizinkan.');groups=[group];}
      else{const rows=await tx.get(col('groups').where('schoolId','==',school.id).limit(21));if(rows.size>20)fail(400,'Maksimal 20 kelompok per permintaan.');groups=rows.docs.map(d=>d.data());}
      if(groups.some(g=>!id(g.id)||typeof g.name!=='string'||g.schoolId!==school.id)||new Set(groups.map(g=>g.id)).size!==groups.length)conflict();
      const to=jakartaToday(new Date(now())),from=new Date(Date.parse(to+'T00:00:00Z')-(weeks*7-1)*86400000).toISOString().slice(0,10);
      const visits=bounded(await tx.get(col('serviceSessions').where('schoolId','==',school.id).where('date','>=',from).where('date','<=',to).limit(2081)));
      const dates=new Map();
      for(const d of visits){const v=d.data();if(!validServiceSession(v)||v.id!==d.id||v.schoolId!==school.id||!Array.isArray(v.groupIds))conflict();dates.set(d.id,v);}
      const batches=[];
      for(let i=0;i<visits.length;i+=30){
        const rows=await tx.get(col('sessions').where('schoolId','==',school.id).where('serviceSessionId','in',visits.slice(i,i+30).map(d=>d.id)).limit(2081-batches.length));
        batches.push(...rows.docs);if(batches.length>2080)fail(413,'Data rangkuman terlalu banyak. Persempit filter.');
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
        return {groupId:g.id,groupName:g.name,schoolName:school.name,latest:rows.at(-1)??null,trend,deltaPresentVsPrevious:trend.length<2?null:trend.at(-1).present-trend.at(-2).present,averagePresentLast3:trend.length?trend.slice(-3).reduce((sum,r)=>sum+r.present,0)/Math.min(3,trend.length):null};
      });
      await accounts.authorizeManager(tx,actor);enabled();
      return {periodWeeks:weeks,groups:result,sessionsCounted,notice:null};
    });
  };
}

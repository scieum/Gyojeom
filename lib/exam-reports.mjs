export const reportNames={student:'개인별 시험 시간표',notice:'게시용 고사실 배치표',duty:'당일 감독표',teachers:'교사별 감독 일정'};
export function examTitle(data,kind){
  if(kind==='duty'||kind==='teachers'){
    const grades=[...new Set(data.staff.published.map(j=>j.grade))].sort().join('·');
    return data.year+'학년도 '+grades+'학년 '+data.term+'학기 '+data.round+'회고사';
  }
  return `${data.year}학년도 ${data.grade}학년 ${data.term}학기 ${data.round}회고사`;
}

// 게시용 자료에는 학생 식별 정보와 교사 명단을 넣지 않는다.
export function reportPages(data,kind){
  const {slots,schedules,staff}=data;
  if(kind==='student')return schedules.map(s=>({
    id:s.id,label:s.no+' '+s.name,columns:['날짜·교시','과목','구분','장소','좌석'],
    widths:[25,32,13,19,10],
    rows:s.periods.map(p=>[p.time,p.course,p.kind,p.room,p.seat])
  }));
  if(kind==='notice')return [...new Set(slots.map(s=>s.date))].map(date=>({
    id:date,label:date,columns:['교시','과목','구분','장소','인원'],
    widths:[12,34,14,22,11],
    rows:slots.filter(s=>s.date===date).flatMap(s=>[...s.groups].sort((a,b)=>
      a.kind.localeCompare(b.kind,'ko')||a.name.localeCompare(b.name,'ko',{numeric:true})
    ).map(g=>[s.period+'교시',g.course,g.kind,g.name,g.people.length]))
  }));
  if(kind==='duty')return staffPages(data).slice(1);
  if(kind==='teachers')return staffPages(data);
  return [];
}

export function staffPages(data){
  const {staff}=data;
  if(!staff?.published?.length||staff.conflicts?.length)return [];
  const {published,teachers,roles}=staff;
  const byId=new Map(teachers.map(t=>[t.id,t.name]));
  const times=[...new Set(published.map(j=>j.slot))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));
  const byTeacher=new Map(teachers.map(t=>[t.id,new Map()]));
  for(const j of published){
    const row=byTeacher.get(j.teacher);
    const text=j.grade+'학년 '+j.room+'\n'+roles[j.role];
    row.set(j.slot,row.has(j.slot)?row.get(j.slot)+' / '+text:text);
  }
  const overview={label:'전체 교사',id:'all',columns:['교사',...times.map(s=>s.replace(' ','\n'))],
    widths:[16,...times.map(()=>21)],rows:[...teachers].sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}))
      .map(t=>[t.name,...times.map(time=>byTeacher.get(t.id).get(time)||'—')])};
  const dates=[...new Set(times.map(s=>s.split(' ')[0]))];
  const days=dates.map(date=>{
    const periods=times.filter(t=>t.startsWith(date+' '));
    const rows=new Map();
    for(const j of published){
      if(!j.slot.startsWith(date+' '))continue;
      const key=JSON.stringify([j.grade,j.room,j.role]);
      if(!rows.has(key))rows.set(key,{grade:j.grade,room:j.room,role:j.role,cells:new Map()});
      rows.get(key).cells.set(j.slot,byId.get(j.teacher));
    }
    return {id:date,label:date,columns:['학년','학급·장소','역할',...periods.map(t=>t.split(' ')[1])],
      widths:[9,19,14,...periods.map(()=>16)],
      rows:[...rows.values()].sort((a,b)=>a.grade-b.grade||(a.role===2)-(b.role===2)||a.room.localeCompare(b.room,'ko',{numeric:true})||a.role-b.role)
        .map(r=>[r.grade+'학년',r.room,roles[r.role],...periods.map(t=>r.cells.get(t)||'—')])};
  });
  return [overview,...days];
}

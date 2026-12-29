export const reportNames={board:'감독 일람표',student:'개인별 시험 시간표',notice:'게시용 고사실 배치표',duty:'당일 감독표',teachers:'교사별 감독 일정'};
export function examTitle(data,kind){
  if(kind==='duty'||kind==='teachers'||kind==='board'){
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
  if(kind==='board')return boardPages(data);
  if(kind==='duty')return staffPages(data).slice(1);
  if(kind==='teachers')return staffPages(data);
  return [];
}

// 감독 일람표 (사용자 2026-12-29, 피그마 389:20751): 날짜마다 한 장. 줄은 고사실, 칸은 교시(과목)마다 감독 · 부감독 · 복도감독.
// 그 교시에 자습만 하는 실은 '자습감독', 시험과 자습이 섞이면 '정·자습감독'. 복도감독은 고사실을 순서대로 나눠 맡은 칸을 합친다(merges).
export function boardPages(data){
  const {staff}=data;
  if(!staff?.published?.length||staff.conflicts?.length)return [];
  const {published,teachers}=staff;
  const byId=new Map(teachers.map(t=>[t.id,t.name]));
  const byName=(a,b)=>a.localeCompare(b,'ko',{numeric:true});
  const periodOf=slot=>Number(slot.split(' ')[1].replace('교시',''));
  const multi=new Set(published.map(j=>j.grade)).size>1;
  const key=j=>j.grade+'|'+j.room;
  const locOf=new Map((data.rooms??[]).map(r=>[r.name,r.location??'']));
  return [...new Set(published.map(j=>j.slot.split(' ')[0]))].sort().map(date=>{
    const jobs=published.filter(j=>j.slot.startsWith(date+' '));
    const slots=[...new Set(jobs.map(j=>j.slot))].sort((a,b)=>periodOf(a)-periodOf(b));
    const rooms=[...new Map(jobs.filter(j=>j.role!==2).map(j=>[key(j),j])).values()]
      .map(j=>({key:key(j),grade:j.grade,room:j.room,loc:locOf.get(j.room)??'',label:(multi?j.grade+'학년 ':'')+j.room}))
      .sort((a,b)=>a.grade-b.grade||byName(a.loc,b.loc)||byName(a.room,b.room));
    // 고사실에 위치(층)를 적어 두면 층별로 묶는다 (사용자 2026-12-29 추천 채택, 피그마 389:20751)
    const floors=rooms.some(r=>r.loc);
    const runs=[];
    rooms.forEach((r,i)=>{if(i&&r.loc===rooms[i-1].loc&&r.grade===rooms[i-1].grade)runs.at(-1).rows++;else runs.push({row:i,rows:1});});
    const groups=[{text:'',span:floors?2:1}],columns=floors?['위치']:[],cols=[],merges=[];
    columns.push(multi?'학년·장소':'장소');
    if(floors)for(const r of runs)merges.push({row:r.row,col:0,rows:r.rows});
    for(const slot of slots){
      const at=jobs.filter(j=>j.slot===slot);
      const main=at.filter(j=>j.role===0||j.role===3),sub=at.filter(j=>j.role===1);
      const hall=at.filter(j=>j.role===2).sort((a,b)=>byName(a.room,b.room));
      const courses=[...new Set(at.filter(j=>j.role<2).map(j=>j.course).filter(Boolean))];
      const kinds=new Set(main.map(j=>j.role));
      const list=[[!kinds.has(0)?'자습감독':!kinds.has(3)?'정감독':'정·자습감독',main]];
      if(sub.length)list.push(['부감독',sub]);
      for(const [label,set] of list){columns.push(label);cols.push(r=>byId.get(set.find(j=>key(j)===r.key)?.teacher)??'');}
      let span=list.length;
      if(hall.length&&rooms.length){
        // 복도 수가 층 수와 같으면 층마다 한 명, 아니면 고사실을 앞에서부터 고르게 나눈다 (복도가 고사실보다 많으면 한 칸에 여러 이름)
        const n=Math.min(hall.length,rooms.length),col=columns.length;
        const blocks=floors&&runs.length===n?runs:Array.from({length:n},(_,b)=>{const row=Math.floor(b*rooms.length/n);return {row,rows:Math.floor((b+1)*rooms.length/n)-row};});
        const names=blocks.map((_,b)=>hall.filter((_,i)=>Math.floor(i*n/hall.length)===b).map(j=>byId.get(j.teacher)).join(', '));
        for(const blk of blocks)merges.push({row:blk.row,col,rows:blk.rows});
        columns.push('복도감독');span++;
        cols.push((r,i)=>{const b=blocks.findIndex(blk=>blk.row===i);return b<0?'':names[b];});
      }
      groups.push({text:slot.split(' ')[1]+(courses.length===1?` (${courses[0]})`:''),span});
    }
    const d=new Date(date+'T00:00:00');
    return {id:date,label:`${d.getMonth()+1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`,groups,columns,merges,
      widths:[...(floors?[12]:[]),multi?16:10,...cols.map(()=>12)],
      rows:rooms.map((r,i)=>[...(floors?[runs.some(x=>x.row===i)?r.loc:'']:[]),r.label,...cols.map(f=>f(r,i))])};
  });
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

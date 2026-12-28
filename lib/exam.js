const { check } = require('./ranking');

function examRoster(doc, term) {
  doc=require('./mobile-view')(doc);
  const students=doc.student.map(s=>({no:s.new_student_no || s.student_no, id:s.student_no, name:s.name}));
  students.sort((a,b)=>a.no.localeCompare(b.no,'ko',{numeric:true}));
  const issues=[];
  if (!students.length) issues.push('먼저 수강신청 결과를 올려 주세요.');
  if (new Set(students.map(s=>s.no)).size!==students.length) issues.push('출석부 학번이 중복돼요.');
  if (doc.student.some(s=>s.new_student_no) && doc.student.some(s=>!s.new_student_no)) issues.push('진급학번이 없는 학생이 있어요.');
  const subjects=doc.subject.filter(c=>c.semester==null || c.semester===term).map(c=>{
    const ids=doc.enrollment.filter(e=>e.subject_id===c.id).map(e=>e.student_no);
    const members=students.filter(s=>ids.includes(s.id));
    const assigned=doc.assignment.filter(a=>a.subject_id===c.id && !a.recheck &&
      doc.section.some(x=>x.id===a.section_id && x.subject_id===c.id));
    const missing=ids.filter(id=>assigned.filter(a=>a.student_no===id).length!==1);
    if (ids.length!==members.length) issues.push(c.name+' 신청 명단을 확인해 주세요.');
    return {key:c.group+' · '+c.name,name:c.name,unspecified:c.semester==null,members,missing};
  });
  if (new Set(subjects.map(s=>s.key)).size!==subjects.length) issues.push('같은 묶음에 중복 과목이 있어요.');
  return { students, subjects, issues };
}

function validateRooms(rooms) {
  const names=new Set();
  for (const r of rooms) {
    check(r.name.trim() && !names.has(r.name.trim()) && ['고사실','자습실'].includes(r.kind),'실 이름 중복과 용도를 확인해 주세요.');
    check(Number.isInteger(r.capacity) && r.capacity>0 && r.capacity<=999,'정원은 1~999명으로 넣어 주세요.');
    check(r.location==null || typeof r.location==='string' && r.location.length<=30,'위치는 30자까지 넣어 주세요.');
    if(r.rows!=null||r.columns!=null){
      check(Number.isInteger(r.columns)&&r.columns>=1&&r.columns<=12&&
        Number.isInteger(r.rows)&&r.rows>=1&&r.rows<=99&&r.capacity===r.columns*r.rows,
        '가로 1~12열, 세로 1~99행으로 좌석 수를 확인해 주세요.');
    }
    names.add(r.name.trim());
  }
}

function periods(data,entries) {
  const slots=new Map(), seen=new Set();
  for (const {date,period,key} of entries) {
    check(/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0,10)===date && Number.isInteger(period) && period>=1 && period<=12,
      '날짜와 교시(1~12)를 확인해 주세요.');
    const course=data.subjects.find(s=>s.key===key);
    check(course,'신청 자료에서 바뀐 과목을 다시 골라 주세요.');
    check(!seen.has(key),key+' 시험이 중복돼요.');
    seen.add(key);
    const id=date+' '+period+'교시';
    if (!slots.has(id)) slots.set(id,{id,date,period,courses:[],taken:new Set()});
    const slot=slots.get(id);
    for (const s of course.members) {
      check(!slot.taken.has(s.id),id+'에 '+s.no+' 학생의 시험이 겹쳐요.');
      slot.taken.add(s.id);
    }
    slot.courses.push(course);
  }
  return [...slots.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.period-b.period);
}

const {planRooms}=require('./exam-rooms.mjs');

function splitRooms(courses,rooms) {
  const {groups,error}=planRooms(courses,rooms);
  check(!error,error);
  return groups.flatMap((group,i)=>{
    // 작은 실의 정원을 먼저 반영한 뒤 남은 학생을 큰 실에 고르게 나눈다.
    const queue=[...courses[i].members];
    let left=queue.length;
    const sizes=[];
    for(let j=group.length-1;j>=0;j--){
      sizes[j]=Math.min(group[j].capacity,Math.floor(left/(j+1)));
      left-=sizes[j];
    }
    return group.map((room,j)=>({...room,course:courses[i].key,people:queue.splice(0,sizes[j])}));
  });
}

function allocate(data,rooms,entries) {
  check(!data.issues.length,data.issues.join(' '));
  check(entries.length,'먼저 시험 일정을 넣어 주세요.');
  return periods(data,entries).map(({id,date,period,courses,taken})=>{
    for (const c of courses) check(!c.missing.length && c.members.length,c.key+' 이동반 배정과 신청 인원을 확인해 주세요.');
    const groups=splitRooms(courses,rooms.filter(r=>r.kind==='고사실'));
    const study=data.students.filter(s=>!taken.has(s.id));
    if (study.length) {
      const spare=rooms.filter(r=>r.kind==='자습실');
      check(spare.reduce((n,r)=>n+r.capacity,0)>=study.length,id+' 자습실 정원이 부족해요. 필요한 자리 '+study.length+'개');
      groups.push(...splitRooms([{key:'자습',members:study}],spare));
    }
    const people=groups.flatMap(g=>g.people);
    check(people.length===data.students.length && new Set(people.map(s=>s.id)).size===people.length,
      id+' 명단에 중복이나 누락이 있어요.');
    return {id,date,period,groups};
  });
}

function moveSeat(slot,rooms,{from,to,id}) {
  const source=slot.groups.find(g=>g.name===from);
  const index=source?.people.findIndex(s=>s.id===id);
  const room=rooms.find(r=>r.name===to);
  check(source && index>=0 && room && source.name!==to && source.kind===room.kind,'이동할 실을 확인해 주세요.');
  let target=slot.groups.find(g=>g.name===to);
  if (!target) {
    target={...room,course:source.course,people:[]};
    slot.groups.push(target);
  }
  check(target.course===source.course && target.people.length<target.capacity,'다른 과목이거나 빈자리가 없어요.');
  target.people.push(...source.people.splice(index,1));
  target.people.sort((a,b)=>a.no.localeCompare(b.no,'ko',{numeric:true}));
  slot.groups=slot.groups.filter(g=>g.people.length);
}

function attendance(slots,kind='고사실') {
  const wb=new (require('exceljs').Workbook)();
  const timetable=wb.addWorksheet('시험 시간표');
  timetable.addRow(['시험일','교시','과목','실','인원']);
  timetable.columns.forEach(c=>{c.width=26;});
  for (const slot of slots) for (const g of slot.groups) {
    if (g.kind!==kind) continue;
    timetable.addRow([slot.date,slot.period,g.course,g.name,g.people.length]);
    const ws=wb.addWorksheet(kind+wb.worksheets.length,{pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:3'}});
    ws.mergeCells('A1:F1');
    ws.getCell('A1').value=slot.id+' · '+kind+' '+g.name+' · '+g.people.length+'명';
    ws.getCell('A1').font={bold:true,size:15};
    ws.getRow(1).height=30;
    ws.getRow(2).values=['감독 확인','','','결시 인원','',''];
    ws.getRow(3).values=['좌석','학번','이름','과목','출결','비고'];
    g.people.forEach((s,i)=>ws.addRow([i+1,s.no,s.name,g.course,'','']));
    ws.columns.forEach((c,i)=>{c.width=[8,13,16,32,10,17][i];});
    ws.eachRow((row,i)=>{
      if(i===1)return;
      row.height=25;
      row.eachCell(cell=>{
        cell.alignment={vertical:'middle',horizontal:'center',wrapText:true};
        cell.border=Object.fromEntries(['top','bottom','left','right'].map(k=>[k,{style:'thin'}]));
      });
    });
  }
  check(wb.worksheets.length>1,'출력할 '+kind+' 명단이 없어요.');
  return wb;
}

function studentSchedules(slots, students) {
  const byId=new Map(students.map(s=>[s.id,{...s,periods:[]}]));
  for (const slot of slots) {
    for (const g of slot.groups) g.people.forEach((s,i)=>{
      byId.get(s.id).periods.push({time:slot.id,room:g.name,kind:g.kind,course:g.course,seat:i+1});
    });
  }
  return [...byId.values()];
}

function rosterKey(rooms,plan,data){
  return require('node:crypto').createHash('sha256').update(JSON.stringify([rooms,plan.entries,data.students,data.subjects.map(c=>[c.key,c.members.map(s=>s.id),c.missing]),data.issues])).digest('hex');
}

// 실 목록은 학기·회차 공통이다. 유효한 기존 배정만 유지하고, 이미 오래된 배정은 되살리지 않는다.
function setLayout(doc,state,{to,columns,rows}){
  const room=state.rooms.find(r=>r.name===to);
  check(room,'좌석을 바꿀 실을 확인해 주세요.');
  const updated={...room,columns,rows,capacity:columns*rows};
  validateRooms([updated]);
  const active=[];
  const rosters=new Map();
  for(const [key,plan] of Object.entries(state.schedules)){
    if(!plan.slots?.length)continue;
    const term=Number(key[0]);
    if(!rosters.has(term))rosters.set(term,examRoster(doc,term));
    const data=rosters.get(term);
    if(plan.source!==rosterKey(state.rooms,plan,data))continue;
    for(const slot of plan.slots){
      const group=slot.groups.find(g=>g.name===to);
      if(group)check(group.people.length<=updated.capacity,
        slot.id+' '+to+'에 '+group.people.length+'명이 배정되어 있어요. 좌석을 늘리거나 먼저 학생을 다른 실로 옮겨 주세요.');
    }
    active.push({plan,data});
  }
  Object.assign(room,updated);
  for(const {plan,data} of active){
    for(const slot of plan.slots){
      const group=slot.groups.find(g=>g.name===to);
      if(group)Object.assign(group,updated);
    }
    plan.source=rosterKey(state.rooms,plan,data);
  }
}

function exam(doc,action,payload) {
  const state=doc.exam??={term:1,rooms:[],schedules:{}};
  if(action==='round'){
    check([1,2].includes(payload),'고사 회차를 확인해 주세요.');
    state.round=payload;
  }
  if (action==='rooms') {
    validateRooms(payload.rooms);
    check([1,2].includes(payload.term),'학기를 골라 주세요.');
    state.term=payload.term;
    state.rooms=payload.rooms;
    if(payload.round!=null){check([1,2].includes(payload.round),'고사 회차를 확인해 주세요.');state.round=payload.round;} // 학기와 회차를 한 번에 바꿀 때
  }
  const {term,rooms}=state;
  const data=examRoster(doc,term);
  const round=state.round??1;
  const planKey=round===1?String(term):term+'-2';
  const plan=state.schedules[planKey]??={entries:[]};
  // 시험 날짜(날마다 교시 수)와 교시 시간. 시험을 아직 넣지 않은 날도 남긴다
  if (action==='days') {
    const time=/^([01]\d|2[0-3]):[0-5]\d$/;
    check(Array.isArray(payload?.days) && Array.isArray(payload.times) && payload.times.length<=12,'시험 날짜와 교시 시간을 확인해 주세요.');
    check(payload.days.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.date) && Number.isFinite(Date.parse(d.date)) && Number.isInteger(d.periods) && d.periods>=1 && d.periods<=12) &&
      new Set(payload.days.map(d=>d.date)).size===payload.days.length,'시험 날짜와 교시 수를 확인해 주세요.');
    check(payload.times.every(t=>t.length===2 && t.every(x=>time.test(x)) && t[0]<t[1]),'교시 시간은 09:00처럼 넣고 끝이 시작보다 늦게 해 주세요.');
    plan.days=[...payload.days].sort((a,b)=>a.date.localeCompare(b.date));
    plan.times=payload.times;
  }
  if (action==='schedule' || action==='allocate') {
    periods(data,payload);
    plan.entries=payload;
  }
  const source=rosterKey(rooms,plan,data);
  if (action==='allocate') {
    plan.slots=allocate(data,rooms,plan.entries);
    plan.source=source;
  }
  const stale=plan.slots && plan.source!==source;
  if (['seat','swap','layout','report','attendance','staff','manual'].includes(action)) check(!stale && plan.slots?.length,'명단과 일정을 확인하고 실을 다시 배정해 주세요.');
  if(action==='swap'||action==='layout'){
    const group=plan.slots.find(s=>s.id===payload.slot)?.groups.find(g=>g.name===payload.to);
    check(group,'좌석을 바꿀 실을 확인해 주세요.');
    if(action==='layout'){
      setLayout(doc,state,payload);
    }else{
      const {a,b}=payload;
      check([a,b].every(i=>Number.isInteger(i)&&i>=0&&i<group.people.length)&&a!==b,'두 좌석을 다시 선택해 주세요.');
      [group.people[a],group.people[b]]=[group.people[b],group.people[a]];
    }
  }
  if (action==='seat') {
    const slot=plan.slots.find(s=>s.id===payload.slot);
    check(slot,'해당 교시를 확인해 주세요.');
    moveSeat(slot,rooms,payload);
  }
  const slots=stale?[]:plan.slots??[];
  return { ...data, term, round, planKey, rooms, entries:plan.entries, days:plan.days??[], times:plan.times??null, stale, slots,
    schedules:slots.length?studentSchedules(slots,data.students):[] };
}
module.exports={studentSchedules,moveSeat,attendance,periods,splitRooms,allocate,exam,examRoster,validateRooms};

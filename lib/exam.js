const { check } = require('./ranking');

function examRoster(doc, term) {
  // 전출·위탁교육 기록: 그 기간에 든 시험에서 응시 대상·자습실 모두 뺀다 (운영 관리 학적 변동)
  const leave=(doc.operations??[]).filter(r=>['전출','위탁교육'].includes(r.type)).map(r=>({id:r.no,start:r.start,end:r.end||''}));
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
  return { students, subjects, issues, leave };
}
const off=(data,id,date)=>(data.leave??[]).some(r=>r.id===id&&r.start<=date&&(!r.end||date<=r.end));

// 별도 고사실: 특별 관리 학생이 일반 고사실 대신 응시하는 방. 과목이 섞여도 되고 학생마다 자기 과목을 쓴다 (docs/exam-macro.md)
const KINDS=['고사실','자습실','별도 고사실'];
const EXAM=['고사실','별도 고사실']; // 시험을 보는 방 (결시·감독 대상)
function validateRooms(rooms) {
  const names=new Set();
  for (const r of rooms) {
    check(r.name.trim() && !names.has(r.name.trim()) && KINDS.includes(r.kind),'실 이름 중복과 용도를 확인해 주세요.');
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

// separate: 겹친 칸을 일부러 그대로 둔 결정 [{date,period,keys:[겹친 과목],ids:[학생]}] (피그마 164:12210 '그대로 두기')
// 그 학생은 그 시간에 먼저 넣은 과목을 보고, 겹친 다른 과목은 '따로 시험'(away)으로 빠진다 — 한 시간에 두 번 앉지 않는다
function periods(data,entries,separate=[]) {
  check(Array.isArray(entries),'시험 일정을 확인해 주세요.');
  check(Array.isArray(separate) && separate.every(r=>r && typeof r.date==='string' && Number.isInteger(r.period) &&
    Array.isArray(r.keys) && r.keys.length>=2 && r.keys.every(k=>typeof k==='string') &&
    Array.isArray(r.ids) && r.ids.length>0 && r.ids.every(i=>typeof i==='string')),'따로 시험 표시를 확인해 주세요.');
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
    if (!slots.has(id)) slots.set(id,{id,date,period,courses:[],taken:new Map(),away:[]});
    const slot=slots.get(id);
    const members=[];
    for (const s of course.members) {
      if (off(data,s.id,date)) continue;
      if (slot.taken.has(s.id)) {
        const first=slot.taken.get(s.id);
        check(separate.some(r=>r.date===date && r.period===period && r.ids.includes(s.id) && r.keys.includes(key) && r.keys.includes(first)),
          id+'에 '+s.no+' 학생의 시험이 겹쳐요.');
        slot.away.push({...s,course:key,sits:first});
        continue;
      }
      slot.taken.set(s.id,key);
      members.push(s);
    }
    slot.courses.push({...course,members,registered:course.members.length});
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

// special: 별도 고사실에서 볼 학생 id. 그 교시에 시험이 있을 때만 일반 고사실에서 빼 별도 고사실(앞 방부터 정원까지)에 넣는다
function allocate(data,rooms,entries,separate,special=[]) {
  check(!data.issues.length,data.issues.join(' '));
  check(entries.length,'먼저 시험 일정을 넣어 주세요.');
  const apart=new Set(special);
  return periods(data,entries,separate).map(({id,date,period,courses,taken,away})=>{
    for (const c of courses) check(!c.missing.length && c.registered,c.key+' 이동반 배정과 신청 인원을 확인해 주세요.');
    const sitters=courses.flatMap(c=>c.members.filter(s=>apart.has(s.id)).map(s=>({...s,course:c.key})));
    const normal=courses.map(c=>({...c,members:c.members.filter(s=>!apart.has(s.id))})).filter(c=>c.members.length);
    const groups=splitRooms(normal,rooms.filter(r=>r.kind==='고사실'));
    if (sitters.length) {
      const own=rooms.filter(r=>r.kind==='별도 고사실');
      check(own.length,'별도 고사실을 먼저 더해 주세요.');
      check(own.reduce((n,r)=>n+r.capacity,0)>=sitters.length,id+' 별도 고사실 정원이 부족해요. 필요한 자리 '+sitters.length+'개');
      sitters.sort((a,b)=>a.no.localeCompare(b.no,'ko',{numeric:true}));
      for (const r of own) if (sitters.length) groups.push({...r,course:'별도',people:sitters.splice(0,r.capacity)});
    }
    const present=data.students.filter(s=>!off(data,s.id,date)),study=present.filter(s=>!taken.has(s.id));
    if (study.length) {
      const spare=rooms.filter(r=>r.kind==='자습실');
      check(spare.reduce((n,r)=>n+r.capacity,0)>=study.length,id+' 자습실 정원이 부족해요. 필요한 자리 '+study.length+'개');
      groups.push(...splitRooms([{key:'자습',members:study}],spare));
    }
    const people=groups.flatMap(g=>g.people);
    check(people.length===present.length && new Set(people.map(s=>s.id)).size===people.length,
      id+' 명단에 중복이나 누락이 있어요.');
    return {id,date,period,groups,...away.length?{away}:{}};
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
  const subject=(g,s)=>s.course??g.course; // 별도 고사실은 학생마다 자기 과목
  const wb=new (require('exceljs').Workbook)();
  const timetable=wb.addWorksheet('시험 시간표');
  timetable.addRow(['시험일','교시','과목','실','인원']);
  timetable.columns.forEach(c=>{c.width=26;});
  for (const slot of slots) for (const g of slot.groups) {
    if (g.kind!==kind) continue;
    timetable.addRow([slot.date,slot.period,g.kind==='별도 고사실'?[...new Set(g.people.map(s=>s.course))].join(', '):g.course,g.name,g.people.length]);
    const ws=wb.addWorksheet(kind+wb.worksheets.length,{pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:3'}});
    ws.mergeCells('A1:F1');
    ws.getCell('A1').value=slot.id+' · '+kind+' '+g.name+' · '+g.people.length+'명';
    ws.getCell('A1').font={bold:true,size:15};
    ws.getRow(1).height=30;
    ws.getRow(2).values=['감독 확인','','','결시 인원','',''];
    ws.getRow(3).values=['좌석','학번','이름','과목','출결','비고'];
    g.people.forEach((s,i)=>ws.addRow([i+1,s.no,s.name,subject(g,s),'','']));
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
      byId.get(s.id).periods.push({time:slot.id,room:g.name,kind:g.kind,course:s.course??g.course,seat:i+1});
    });
  }
  return [...byId.values()];
}

function rosterKey(rooms,plan,data){
  return require('node:crypto').createHash('sha256').update(JSON.stringify([rooms,plan.entries,...plan.separate?.length?[plan.separate]:[],...plan.special?.length?[plan.special]:[],data.students,...data.leave?.length?[data.leave]:[],data.subjects.map(c=>[c.key,c.members.map(s=>s.id),c.missing]),data.issues])).digest('hex');
}

// 실 목록은 학기·회차 공통이다. 유효한 기존 배정만 유지하고, 이미 오래된 배정은 되살리지 않는다.
// strict(실 이름)를 주면 그 실에 자리가 모자랄 때 막는다. 없으면 정원을 줄여 자리가 넘쳐도 배정을 두고 화면에서 '자리 넘침'으로 알린다
function keepRooms(doc,state,next,strict){
  const active=[];
  const rosters=new Map();
  for(const [key,plan] of Object.entries(state.schedules)){
    if(!plan.slots?.length)continue;
    const term=Number(key[0]);
    if(!rosters.has(term))rosters.set(term,examRoster(doc,term));
    const data=rosters.get(term);
    if(plan.source!==rosterKey(state.rooms,plan,data))continue;
    const room=next.find(r=>r.name===strict);
    if(room)for(const slot of plan.slots){
      const group=slot.groups.find(g=>g.name===strict);
      if(group)check(group.people.length<=room.capacity,
        slot.id+' '+strict+'에 '+group.people.length+'명이 배정되어 있어요. 좌석을 늘리거나 먼저 학생을 다른 실로 옮겨 주세요.');
    }
    active.push({plan,data});
  }
  state.rooms.splice(0,state.rooms.length,...next); // exam()이 먼저 꺼내 둔 rooms도 새 값을 보게
  for(const {plan,data} of active){
    for(const slot of plan.slots)slot.groups=slot.groups.map(g=>{
      const room=next.find(r=>r.name===g.name);
      return room?{...room,course:g.course,people:g.people}:g;
    });
    plan.source=rosterKey(next,plan,data);
  }
}
function setLayout(doc,state,{to,columns,rows}){
  const room=state.rooms.find(r=>r.name===to);
  check(room,'좌석을 바꿀 실을 확인해 주세요.');
  const updated={...room,columns,rows,capacity:columns*rows};
  validateRooms([updated]);
  keepRooms(doc,state,state.rooms.map(r=>r===room?updated:r),to);
}

// 결시: 시험마다 학생별 사유. 시험을 보는 학생(고사실)만 센다
const REASONS=['질병 결시','인정 결시','기타 결시','미인정 결시'];
function absentees(slots,absent={}){
  return slots.flatMap(slot=>slot.groups.filter(g=>EXAM.includes(g.kind)).flatMap(g=>
    g.people.filter(s=>absent[slot.id]?.[s.id]).map(s=>({slot,room:g.name,course:g.course,...s,reason:absent[slot.id][s.id]}))));
}
function absentBook(slots,absent){
  const list=absentees(slots,absent);
  check(list.length,'결시로 표시한 학생이 없어요.');
  const wb=new (require('exceljs').Workbook)();
  const ws=wb.addWorksheet('결시생 명단',{pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:1'}});
  ws.addRow(['시험일','교시','고사실','과목','학번','이름','사유']);
  for(const a of list)ws.addRow([a.slot.date,a.slot.period,a.room,a.course,a.no,a.name,a.reason]);
  ws.columns.forEach((c,i)=>{c.width=[13,7,14,28,10,12,14][i];});
  ws.getRow(1).font={bold:true};
  return wb;
}

function exam(doc,action,payload) {
  const state=doc.exam??={term:1,rooms:[],schedules:{}};
  if(action==='room-add'){
    const {name,kind,location,columns,rows,capacity}=payload??{};
    check(typeof name==='string'&&!/[,\r\n]/.test(name),'실 이름에 쉼표나 줄바꿈을 넣을 수 없어요.');
    const room={name:name.trim(),kind,capacity};
    if(location!=null){
      check(typeof location==='string'&&!/[\r\n]/.test(location),'위치는 한 줄로 입력하세요.');
      if(location.trim())room.location=location.trim();
    }
    if(columns!=null||rows!=null)Object.assign(room,{columns,rows});
    const next=[...state.rooms,room];
    validateRooms(next);
    keepRooms(doc,state,next);
  }
  if(action==='round'){
    check([1,2].includes(payload),'고사 회차를 확인해 주세요.');
    state.round=payload;
  }
  if (action==='rooms') {
    validateRooms(payload.rooms);
    check([1,2].includes(payload.term),'학기를 골라 주세요.');
    state.term=payload.term;
    // 실 이름·용도가 그대로면(정원·배치·위치만 바뀜) 나눈 배정을 두고 실 정보만 고친다
    const names=list=>JSON.stringify(list.map(r=>r.name.trim()+'/'+r.kind).sort());
      if(names(state.rooms)===names(payload.rooms)||state.rooms.every(old=>
        payload.rooms.some(r=>r.name===old.name&&r.kind===old.kind&&r.capacity===old.capacity)))
        keepRooms(doc,state,payload.rooms);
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
    // 예전처럼 일정 배열만 오면 저장한 따로 시험 결정을 그대로 쓴다
    const {entries,separate=plan.separate??[]}=Array.isArray(payload)?{entries:payload}:payload??{};
    periods(data,entries,separate);
    plan.entries=entries;
    plan.separate=separate.filter(r=>r.keys.every(k=>entries.some(e=>e.key===k && e.date===r.date && e.period===r.period)));
    if (!plan.separate.length) delete plan.separate;
  }
  // 별도 고사실 학생 (이 회차). 바꾸면 배정을 다시 해야 한다 (rosterKey에 들어감)
  if (action==='special') {
    const ids=payload?.ids;
    check(Array.isArray(ids) && new Set(ids).size===ids.length && ids.every(id=>data.students.some(s=>s.id===id)),'별도 고사실 학생을 다시 골라 주세요.');
    if (ids.length) plan.special=ids; else delete plan.special;
  }
  const source=rosterKey(rooms,plan,data);
  if (action==='allocate') {
    plan.slots=allocate(data,rooms,plan.entries,plan.separate,plan.special);
    plan.source=source;
  }
  const stale=plan.slots && plan.source!==source;
  if (['seat','group','absent','absent-book','swap','layout','report','attendance','staff','manual'].includes(action)) check(!stale && plan.slots?.length,'명단과 일정을 확인하고 실을 다시 배정해 주세요.');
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
  // 한 실의 학생 여럿(과목 한 덩어리 또는 넘친 학생)을 다른 실로 한 번에 옮긴다. 하나라도 안 되면 모두 취소된다 (저장 전에 throw)
  if (action==='group') {
    const slot=plan.slots.find(s=>s.id===payload?.slot);
    check(slot && Array.isArray(payload.ids) && payload.ids.length,'옮길 학생을 확인해 주세요.');
    for (const id of payload.ids) moveSeat(slot,rooms,{from:payload.from,to:payload.to,id});
  }
  if (action==='absent') {
    const {slot:id,student,reason}=payload??{};
    const slot=plan.slots.find(s=>s.id===id);
    check(slot && slot.groups.some(g=>EXAM.includes(g.kind) && g.people.some(s=>s.id===student)),'결시를 표시할 학생을 확인해 주세요.');
    check(reason==null || REASONS.includes(reason),'결시 사유를 골라 주세요.');
    const marks=(plan.absent??={})[id]??={};
    if (reason==null) delete marks[student]; else marks[student]=reason;
  }
  const slots=stale?[]:plan.slots??[];
  return { ...data, term, round, planKey, rooms, special:plan.special??[], entries:plan.entries, days:plan.days??[], times:plan.times??null, stale, slots, separate:plan.separate??[], absent:stale?{}:plan.absent??{}, reasons:REASONS,
    schedules:slots.length?studentSchedules(slots,data.students):[] };
}
module.exports={studentSchedules,moveSeat,attendance,absentBook,periods,splitRooms,allocate,exam,examRoster,validateRooms};

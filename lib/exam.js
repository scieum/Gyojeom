const { check } = require('./ranking');

function examRoster(doc, term) {
  const students=doc.student.map(s=>({no:s.new_student_no || s.student_no, id:s.student_no, name:s.name}));
  students.sort((a,b)=>a.no.localeCompare(b.no,'ko',{numeric:true}));
  const issues=[];
  if (!students.length) issues.push('먼저 수강신청 결과를 올려 주세요.');
  if (new Set(students.map(s=>s.no)).size!==students.length) issues.push('출석부 학번이 중복돼요.');
  if (doc.student.some(s=>s.new_student_no) && doc.student.some(s=>!s.new_student_no)) issues.push('진급학번이 없는 학생이 있어요.');
  const subjects=doc.subject.filter(c=>c.semester===term).map(c=>{
    const ids=doc.enrollment.filter(e=>e.subject_id===c.id).map(e=>e.student_no);
    const members=students.filter(s=>ids.includes(s.id));
    const assigned=doc.assignment.filter(a=>a.subject_id===c.id && !a.recheck &&
      doc.section.some(x=>x.id===a.section_id && x.subject_id===c.id));
    const missing=ids.filter(id=>assigned.filter(a=>a.student_no===id).length!==1);
    if (ids.length!==members.length) issues.push(c.name+' 신청 명단을 확인해 주세요.');
    return {key:c.group+' · '+c.name,name:c.name,members,missing};
  });
  if (new Set(subjects.map(s=>s.key)).size!==subjects.length) issues.push('같은 묶음에 중복 과목이 있어요.');
  return { students, subjects, issues };
}

function validateRooms(rooms) {
  const names=new Set();
  for (const r of rooms) {
    check(r.name.trim() && !names.has(r.name.trim()) && ['고사실','자습실'].includes(r.kind),'실 이름 중복과 용도를 확인해 주세요.');
    check(Number.isInteger(r.capacity) && r.capacity>0 && r.capacity<=999,'정원은 1~999명으로 넣어 주세요.');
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

// 큰 방부터 배치하되, 한 과목이 여러 실을 써도 다른 과목과 합치지 않는다.
function splitRooms(courses,rooms) {
  const needs=courses.map(c=>c.members.length);
  const available=[...rooms].sort((a,b)=>b.capacity-a.capacity);
  const groups=courses.map(()=>[]);
  let budget=50000;
  function place(i) {
    const pending=needs.map((n,j)=>({n,j})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
    if (!pending.length) return true;
    if (--budget<0 || pending.length>available.length-i ||
      pending.reduce((n,x)=>n+x.n,0)>available.slice(i).reduce((n,r)=>n+r.capacity,0)) return false;
    const room=available[i];
    for (const [k,{n,j}] of pending.entries()) {
      if (k && pending[k-1].n===n) continue;
      groups[j].push(room);
      needs[j]-=room.capacity;
      if (place(i+1)) return true;
      needs[j]+=room.capacity;
      groups[j].pop();
    }
    return false;
  }
  check(place(0),budget<0?'실 배정 탐색 한도에 도달했어요. 시험 시간을 나눠 주세요.':'실 수 또는 정원이 부족해요.');
  return groups.flatMap((group,i)=>{
    const queue=[...courses[i].members];
    return group.map(room=>({...room,course:courses[i].key,people:queue.splice(0,room.capacity)}));
  });
}

function allocate(data,rooms,entries) {
  check(!data.issues.length,data.issues.join(' '));
  check(entries.length,'먼저 시험 일정을 넣어 주세요.');
  return periods(data,entries).map(({id,date,period,courses,taken})=>{
    for (const c of courses) check(!c.missing.length && c.members.length,c.key+' 이동반 배정과 신청 인원을 확인해 주세요.');
    const groups=splitRooms(courses,rooms.filter(r=>r.kind==='고사실'));
    return {id,date,period,groups};
  });
}

function exam(doc,action,payload) {
  const state=doc.exam??={term:1,rooms:[],schedules:{}};
  if (action==='rooms') {
    validateRooms(payload.rooms);
    check([1,2].includes(payload.term),'학기를 골라 주세요.');
    state.term=payload.term;
    state.rooms=payload.rooms;
  }
  const {term,rooms}=state;
  const data=examRoster(doc,term);
  const plan=state.schedules[term]??={entries:[]};
  if (action==='schedule' || action==='allocate') {
    periods(data,payload);
    plan.entries=payload;
  }
  if (action==='allocate') plan.slots=allocate(data,rooms,plan.entries);
  return { ...data, term, rooms, entries:plan.entries, slots:plan.slots??[] };
}
module.exports={periods,splitRooms,allocate,exam,examRoster,validateRooms};

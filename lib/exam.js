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
  return { ...data, term, rooms };
}
module.exports={exam,examRoster,validateRooms};

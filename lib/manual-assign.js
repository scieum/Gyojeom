// 미배정 학생이 들어갈 분반별로, 함께 바꿔야 하는 배정과 가능한 이동만 보여 준다.
const schedule = require('./schedule');
const mobile = require('./mobile');
const { logMove } = require('./later');
const { assertEditable } = require('./work');

function choices(doc, no, subjectId) {
  const v = mobile.view(doc);
  const missing = v.assignment.find(a => a.student_no === no && a.subject_id === subjectId);
  if (!missing || missing.section_id != null) return [];
  const names = new Map(v.student.map(s => [s.student_no,s.name]));
  const sections = new Map(schedule.assignSummary(v).sections.map(s => [s.id,s]));
  const raw = new Map(v.section.map(s => [s.id,s]));
  const assigned = v.assignment.filter(a => a.section_id != null);
  const busy = (a, target) => sections.get(a.section_id).group === target.group &&
    schedule.overlaps(raw.get(a.section_id),raw.get(target.id));
  const full = s => s.max != null && s.load >= s.max;
  const options = [];
  for (const target of sections.values()) {
    if (target.subject_id !== subjectId) continue;
    const changes = [];
    function alternatives(a) {
      const from = sections.get(a.section_id);
      return [...sections.values()].filter(to => to.subject_id === a.subject_id && to.id !== from.id &&
        to.block && !full(to) && !(a.student_no === no && schedule.overlaps(raw.get(to.id),raw.get(target.id))) &&
        !assigned.some(b => b !== a && b.student_no === a.student_no && busy(b,to)))
        .map(to => ({
          no:a.student_no, subjectId:a.subject_id, from:from.id, to:to.id,
          label:`${names.get(a.student_no)} (${a.student_no}) · ${from.subject} ${from.index}반 → ${to.index}반 (${to.block})${a.manual?' · 수동 배정':''}`,
        }));
    }
    if (target.block) {
      for (const a of assigned.filter(a => a.student_no === no && busy(a,target))) {
        const s = sections.get(a.section_id);
        changes.push({reason:`${s.subject} ${s.index}반과 시간 겹침`, options:alternatives(a)});
      }
      if (full(target)) {
        const occupants = assigned.filter(a => a.section_id === target.id);
        changes.push({reason:'정원 마감 · 자리를 비울 학생 선택',
          options:target.load > target.max ? [] : occupants.flatMap(alternatives)});
      }
    }
    options.push({id:target.id, block:target.block, changes,
      blocked:!target.block || changes.some(c => !c.options.length)});
  }
  return options;
}

function apply(doc, no, subjectId, targetId, selected) {
  assertEditable(doc);
  const target = choices(doc,no,subjectId).find(t => t.id === targetId);
  const stale = '배정 상황이 바뀌었어요. 분반과 옮길 학생을 다시 확인해 주세요.';
  if (!target || target.blocked || !Array.isArray(selected) || selected.length !== target.changes.length) throw Error(stale);
  const moves = target.changes.map((c,i) => {
    const pick = selected[i];
    const option = c.options.find(o => ['no','subjectId','from','to'].every(k => o[k] === pick?.[k]));
    if (!option) throw Error(stale);
    return option;
  });
  moves.push({no,subjectId,from:null,to:targetId});
  // 마지막 이동까지 성공해야 원본에 반영한다.
  const draft = {...doc, assignment:doc.assignment.map(a=>({...a})), move_log:[...(doc.move_log??[])]};
  for (const m of moves) {
    const error = schedule.moveStudent(draft,m.no,m.subjectId,m.to);
    if (error) throw Error(error);
    logMove(draft,m.no,m.subjectId,m.from,m.to);
  }
  doc.assignment=draft.assignment;
  doc.move_log=draft.move_log;
}

module.exports = {choices,apply};

const view = require('./mobile-view');

// 학교 지정 교차 과목은 수강신청 원본에 없다. 합친 과목표로 분반과 배정 행을 모두 확인한다.
module.exports = function checkArts(doc, pending = []) {
  const { subject, student, section, assignment } = view(doc);
  const pair = subject.filter(s => s.side != null && /음악|미술/.test(s.name));
  const courses = new Map();
  for (const s of pair.length ? pair : subject) {
    const term = Number(s.semester || s.group?.match(/([12])\s*학기/)?.[1]);
    const kind = s.name.match(/음악|미술/)?.[0];
    if (kind && [1, 2].includes(term)) courses.set(s.id, { term, kind, name: s.name });
  }
  const roster = new Map(student.map(s => [s.student_no, [[], []]]));
  if (!student.length) return { wait: '학생 명단을 먼저 등록해 주세요.' };
  if (roster.size !== student.length || student.some(s => !s.student_no))
    return { wait: '학번이 비어 있거나 중복된 학생이 있어요. 학생 명단을 확인해 주세요.' };
  const sections = new Map(section.map(s => [s.id, s.subject_id]));
  for (const term of [1, 2]) {
    const kinds = new Set(section.map(s => courses.get(s.subject_id)).filter(s => s?.term === term).map(s => s.kind));
    if (kinds.size !== 2) return { wait: term + '학기 음악·미술 분반이 모두 필요해요.' };
  }
  for (const a of assignment) {
    const actual = sections.get(a.section_id);
    const course = courses.get(a.subject_id) || courses.get(actual);
    if (!course) continue;
    const row = roster.get(a.student_no);
    if (!row) return { wait: '명단에 없는 학번의 음악·미술 배정이 있어요. 학생 자료를 확인해 주세요.' };
    row[course.term - 1].push({ ...course, valid: a.section_id != null && actual === a.subject_id });
  }
  for (const i of [0, 1]) {
    if (![...roster.values()].some(row => row[i].length)) return { wait: (i + 1) + '학기 학생 배정 자료가 필요해요.' };
  }
  const report = { pending, total: student.length, musicFirst: 0, artFirst: 0, same: 0, missing: 0, duplicate: 0, issues: [] };
  for (const s of student) {
    const terms = roster.get(s.student_no);
    const reasons = [];
    if (terms.some(rows => !rows.length || rows.some(x => !x.valid))) {
      report.missing++;
      reasons.push('누락·분반 확인');
    }
    if (terms.some(rows => rows.length > 1)) {
      report.duplicate++;
      reasons.push('중복');
    }
    if (!reasons.length) {
      const [[a], [b]] = terms;
      if (a.kind !== b.kind) {
        report[a.kind === '음악' ? 'musicFirst' : 'artFirst']++;
        continue;
      }
      report.same++;
      reasons.push('같은 과목');
    }
    report.issues.push({ no: s.new_student_no || s.student_no, name: s.name, reasons,
      terms: terms.map(rows => rows.map(x => x.name + (x.valid ? '' : ' (미배정)')).join(', ') || '미배정') });
  }
  return report;
};

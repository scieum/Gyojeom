// S29 보강 (사용자 2026-12-28): 학생별 이수학점 — 교과(군)별 학점과 국·수·영 합 상한(기본 81) 초과.
// 세는 것: 편제표 학교 지정 과목(3년 전체) + 이번 학년도 수강신청 선택 과목(학점·교과는 편제표에서) + 공동교육과정 과목.
// 공동교육과정으로 대신 듣는 수강신청 과목은 두 번 세지 않는다.
// shortcut: 다른 학년도 작업 파일의 선택 과목은 아직 넣지 않음 — 학년마다 학번이 바뀌어 진급자료로 이어 붙여야 할 때 넣는다.
const { requiredArea, areasOf, areaOf, kmeApplies, standardsOf, curriculumSummary } = require('./curriculum');
const KME = ['국어', '수학', '영어'];
const { jointKeys, keyOf } = require('./joint');

const normName = (n) => String(n).replace(/\s+/g, '').replace(/II$/, 'Ⅱ').replace(/I$/, 'Ⅰ');

function studentCredits(doc, cur) {
  if (!cur || !doc.student.length) return null;
  const st = standardsOf(cur);
  const s = curriculumSummary(cur);
  const plan = new Map(); // 과목 이름 → { credit, category }
  [...s.school, ...s.groups.flatMap((g) => g.subjects)].forEach((x) => plan.set(normName(x.name), { name: x.name, credit: x.credit, category: x.category }));
  // 칸은 학교 유형에 맞춘 필수 이수 칸(특성화고는 국·수·영 합침), 국·수·영 합은 따로 센다
  const base = Object.fromEntries(areasOf().map((a) => [a, 0]));
  let baseKme = 0;
  for (const x of s.school) { const a = areaOf(x); if (a) base[a] += x.credit; if (KME.includes(requiredArea(x))) baseKme += x.credit; }
  const subjectName = new Map(doc.subject.map((x) => [x.id, x.name]));
  const joint = jointKeys(doc);
  const byStudent = new Map(doc.student.map((x) => [x.student_no, { student_no: x.student_no, name: x.name, areas: { ...base }, kme: baseKme, joint: 0, unknown: [] }]));
  const add = (row, name, category, credit) => {
    const a = areaOf({ name, category });
    if (a) row.areas[a] += credit;
    if (KME.includes(requiredArea({ name, category }))) row.kme += credit;
  };
  for (const e of doc.enrollment) {
    const row = byStudent.get(e.student_no);
    const name = subjectName.get(e.subject_id);
    if (!row || joint.has(keyOf(e.student_no, name))) continue;
    const p = plan.get(normName(name));
    if (p) add(row, p.name, p.category, p.credit); else row.unknown.push(name);
  }
  for (const j of doc.joint ?? []) {
    const row = byStudent.get(j.student_no);
    if (!row || !j.category || !j.credit) { if (row) row.unknown.push(j.subject); continue; }
    add(row, j.subject, j.category, j.credit);
    row.joint += j.credit;
  }
  const rows = [...byStudent.values()].map((r) => {
    const total = Object.values(r.areas).reduce((a, n) => a + n, 0);
    return { ...r, total, over: kmeApplies() && r.kme > st.kme_max }; // 특성화고는 국·수·영 상한 없음
  });
  return { kmeMax: st.kme_max, entryYear: s.entryYear, areas: areasOf(), over: rows.filter((r) => r.over).length, rows };
}

module.exports = { studentCredits };

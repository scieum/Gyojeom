// S29 공동교육과정 (decisions 27). 우리 학교 학생이 다른 학교·온라인·대학·학교 밖에서 듣는 과목.
// 교점은 성적을 만들지 않고, 누가 무엇을 언제 듣는지와 거점학교에서 성적·세특을 받았는지만 관리한다.
// 수강신청에도 같은 과목이 있으면 그 학생의 그 과목은 이동반 배정에서 뺀다 (schedule.groupData).

const { OPTIONS, curriculumSummary } = require('./curriculum');

const TYPES = ['학교 간 공동교육과정', '온라인 공동교육과정', '대학 연계 공동교육과정', '학교 밖 교육'];
const normName = (n) => String(n).replace(/\s+/g, '').replace(/II$/, 'Ⅱ').replace(/I$/, 'Ⅰ');
const keyOf = (no, subject) => `${no}|${normName(subject)}`;

// 이동반 배정에서 뺄 (학번|과목) 묶음
const jointKeys = (doc) => new Set((doc.joint ?? []).map((j) => keyOf(j.student_no, j.subject)));

const clean = (v) => String(v ?? '').trim();
function validateJoint(doc, input) {
  const errors = [];
  const no = clean(input.student_no);
  if (!/^\d{4,6}$/.test(no)) errors.push('학번을 숫자 4~6자리로 넣어 주세요.');
  else if (doc.student.length && !doc.student.some((s) => s.student_no === no)) errors.push(`학번 ${no} 학생이 수강신청 결과에 없어요. 학번을 확인해 주세요.`);
  const subject = clean(input.subject);
  if (!subject) errors.push('과목 이름을 넣어 주세요.');
  else if (subject.length > 40) errors.push('과목 이름은 40자 안으로 넣어 주세요.');
  if (!TYPES.includes(input.type)) errors.push('유형을 골라 주세요.');
  if (!OPTIONS.category.includes(input.category)) errors.push('교과(군)를 골라 주세요. 학생별 이수학점(국·수·영 합 등)에 들어가요.');
  for (const [k, label] of [['school', '개설학교'], ['when', '요일·시간']]) if (clean(input[k]).length > 40) errors.push(`${label}은(는) 40자 안으로 넣어 주세요.`);
  const credit = clean(input.credit);
  if (credit && !(Number.isInteger(Number(credit)) && Number(credit) >= 1 && Number(credit) <= 10)) errors.push('학점은 비우거나 1~10 사이 숫자로 넣어 주세요.');
  if (subject && (doc.joint ?? []).some((j) => keyOf(j.student_no, j.subject) === keyOf(no, subject))) errors.push(`${no} 학생의 "${subject}"은(는) 이미 있어요.`);
  return errors;
}

// 이 학생이 수강신청에서 고른 같은 과목 (없으면 null)
function enrolledSubject(doc, no, subject) {
  const ids = new Set(doc.enrollment.filter((e) => e.student_no === no).map((e) => e.subject_id));
  return doc.subject.find((s) => ids.has(s.id) && normName(s.name) === normName(subject)) ?? null;
}

function addJoint(doc, input) {
  doc.joint ??= [];
  const j = {
    id: Math.max(0, ...doc.joint.map((x) => x.id)) + 1, student_no: clean(input.student_no), subject: clean(input.subject), type: input.type, category: input.category,
    school: clean(input.school), when: clean(input.when), credit: clean(input.credit) ? Number(input.credit) : null, received: false,
  };
  doc.joint.push(j);
  // 이미 배정했으면 그 과목 배정만 지운다 (그 분반 자리가 빈다)
  const s = enrolledSubject(doc, j.student_no, j.subject);
  if (s) doc.assignment = doc.assignment.filter((a) => !(a.student_no === j.student_no && a.subject_id === s.id));
  return doc;
}

function removeJoint(doc, id) {
  const j = (doc.joint ?? []).find((x) => x.id === id);
  if (!j) return doc;
  doc.joint = doc.joint.filter((x) => x.id !== id);
  // 배정을 이미 했으면 그 과목을 '미배정·다시 확인'으로 되돌린다 (S13과 같은 표시)
  const s = enrolledSubject(doc, j.student_no, j.subject);
  if (s && doc.assignment.length && !doc.assignment.some((a) => a.student_no === j.student_no && a.subject_id === s.id)) {
    doc.assignment.push({ student_no: j.student_no, subject_id: s.id, section_id: null, manual: false, recheck: true });
  }
  return doc;
}

function setReceived(doc, id, on) {
  const j = (doc.joint ?? []).find((x) => x.id === id);
  if (j) j.received = Boolean(on);
  return doc;
}

// cur(편제표)가 있으면 같은 이름 과목의 교과(군)·학점을 화면에서 미리 채우도록 함께 보낸다
function jointSummary(doc, cur, region) {
  const name = new Map(doc.student.map((s) => [s.student_no, s.name]));
  const s = cur ? curriculumSummary(cur) : null;
  const known = s ? [...s.school, ...s.groups.flatMap((g) => g.subjects)].map((x) => ({ name: x.name, category: x.category, credit: x.credit })) : [];
  const list = [...(doc.joint ?? [])].sort((a, b) => a.student_no.localeCompare(b.student_no) || a.id - b.id)
    .map((j) => ({ ...j, name: name.get(j.student_no) ?? '', fromEnroll: enrolledSubject(doc, j.student_no, j.subject)?.name ?? null }));
  return { types: TYPES, categories: OPTIONS.category, known, region: region ?? doc.work.joint_region ?? '', list, received: list.filter((j) => j.received).length };
}

module.exports = { TYPES, jointKeys, keyOf, validateJoint, addJoint, removeJoint, setReceived, jointSummary };

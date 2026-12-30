// S85·S86 학생별 과목 타임표: 교점 편성을 '학생과목선택내역' 모양으로 내보내고, 그 모양의 편성 결과를 올려 그대로 이어서 한다
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const schedule = require('../lib/schedule');
const flow = require('../lib/flow');
const sheet = require('../lib/time-sheet');
const { parseSheet } = require('../lib/annual-enroll');

// 3학년 학생 12명, 택2 과목 4개, 타임 3개
function school() {
  const student = Array.from({ length: 12 }, (_, i) => ({ student_no: '3' + String(1 + (i % 3)).padStart(2, '0') + String(1 + Math.floor(i / 3)).padStart(2, '0'), name: '학생' + i }));
  const subject = ['문학', '물리학', '화학', '경제'].map((name, i) => ({ id: i + 1, name, group: '1학기 [택2]', semester: 1, pick: 2 }));
  const enrollment = student.flatMap((s, i) => [1 + (i % 4), 1 + ((i + 1) % 4)].map((subject_id) => ({ student_no: s.student_no, subject_id })));
  const section = subject.flatMap((s) => [1, 2].map((index) => ({ id: s.id * 10 + index, subject_id: s.id, index, block: null, max_size: 6 })));
  return { work: { grade: 3 }, student, subject, enrollment, section, assignment: [], block_group: [{ group: '1학기 [택2]', pick: 2, blocks: 3 }] };
}

test('S85: 학생별 과목 타임표를 엑셀로 내보내고, 수강신청 올리기로 다시 읽으면 같은 타임이 나온다', async () => {
  const doc = school();
  schedule.placeBlocks(doc);
  schedule.assignStudents(doc);
  assert.equal(schedule.assignSummary(doc).unassigned, 0);
  const [t] = sheet.sheets(doc);
  assert.equal(t.title, '학생과목선택내역 (3학년 1학기)');
  assert.deepEqual(t.subjects, ['문학', '물리학', '화학', '경제']);
  assert.equal(t.rows.length, 12);
  for (const r of t.rows) assert.ok(r.slice(3, 7).filter(Boolean).every((c) => /^[A-C]$/.test(c)) && r[7] === 2 && r[8] === 2, r.join());

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await sheet.workbook(doc).xlsx.writeBuffer());
  const back = parseSheet(wb.worksheets[0]);
  const block = new Map(doc.section.map((x) => [x.id, 'ABC'[x.block - 1]]));
  const name = new Map(doc.subject.map((s) => [s.id, s.name]));
  const again = new Map(back.subjects.map((s) => [s.id, s.name]));
  const want = doc.assignment.map((a) => a.student_no + name.get(a.subject_id) + block.get(a.section_id)).sort();
  assert.deepEqual(back.enrollments.map((e) => e.student_no + again.get(e.subject_id) + e.sourceBlock).sort(), want);
});

test('S86: 다른 프로그램에서 편성을 마친 타임대로 분반·배정을 만들고, 자동 편성이 덮어쓰지 않는다', () => {
  const doc = school();
  // 올린 파일: 문학은 모두 A타임(지금 분반 2개 → A타임 분반 2개로 나눔), 나머지는 B·C타임에 나뉜다. 학생마다 두 과목 타임은 다르다
  const at = (i, s) => s === 1 ? 'A' : i % 4 === 0 || i % 4 === 3 ? ((i >> 2) % 2 ? 'C' : 'B') : s === (i % 4 === 1 ? 2 : 3) ? 'B' : 'C';
  const index = new Map(doc.student.map((s, i) => [s.student_no, i]));
  doc.enrollment = doc.enrollment.map((e) => ({ ...e, sourceBlock: at(index.get(e.student_no), e.subject_id) }));

  const r = sheet.place(doc, '1학기 [택2]');
  assert.equal(r.blocks, 3);
  assert.deepEqual(r.split, ['문학']);
  const lit = doc.section.filter((x) => x.subject_id === 1);
  assert.deepEqual(lit.map((x) => x.block), [1, 1], '문학은 A타임에 두 분반');
  assert.ok(doc.section.every((x) => x.pinned) && doc.assignment.every((a) => a.manual && a.section_id != null));
  assert.equal(doc.assignment.length, doc.enrollment.length);
  assert.deepEqual(flow.issues(doc), [], '시간 겹침·정원 초과 없음');
  const snap = (d) => JSON.stringify([d.section.map((x) => [x.id, x.block]), d.assignment.map((a) => [a.student_no, a.subject_id, a.section_id, !!a.manual].join()).sort()]);
  const fixed = snap(doc), base = structuredClone(doc);

  // 다시 자동 편성해도(흐름 화면과 같은 순서) 고정한 분반 자리와 학생은 그대로
  schedule.placeBlocks(doc);
  assert.ok(flow.assign(doc, base));
  assert.equal(snap(doc), fixed);

  // 타임 글자가 없거나 통합 이동반이면 만들지 않는다
  const plain = school();
  assert.throws(() => sheet.place(plain, '1학기 [택2]'), /타임 글자/);
  plain.block_group[0].mobile = { sem: 4 };
  assert.throws(() => sheet.place(plain, '1학기 [택2]'), /통합 이동반/);
});

const test = require('node:test');
const assert = require('node:assert');
const later = require('../lib/later');

// 물리학 2반(A·B타임), 화학 1반(A타임). 처음엔 물리학 1반에 남학생만, 2반에 여학생만 있다
const base = () => {
  const student = Array.from({ length: 8 }, (_, i) => ({ student_no: `20${101 + i}`, name: `학생${i + 1}`, gender: i < 4 ? '남' : '여' }));
  return {
    work: { school_year: 2027, grade: 2, confirmed_at: null },
    student,
    subject: [{ id: 1, name: '물리학', group: '1학기 [택2]' }, { id: 2, name: '화학', group: '1학기 [택2]' }],
    enrollment: student.map((s) => ({ student_no: s.student_no, subject_id: 1 })),
    block_group: [{ group: '1학기 [택2]', pick: 2, blocks: 2 }],
    section: [{ id: 1, subject_id: 1, index: 1, block: 1 }, { id: 2, subject_id: 1, index: 2, block: 2 }, { id: 3, subject_id: 2, index: 1, block: 1 }],
    assignment: student.map((s, i) => ({ student_no: s.student_no, subject_id: 1, section_id: i < 4 ? 1 : 2, manual: false })),
  };
};

test('L3: 성별 고르게 — 맞바꿔서 분반 인원은 그대로, 남학생 수 차이가 준다', () => {
  const doc = base();
  const r = later.balance(doc);
  assert.equal(r.before.male, 4);
  assert.equal(r.after.male, 0);
  assert.deepEqual([1, 2].map((id) => doc.assignment.filter((a) => a.section_id === id).length), [4, 4]);
});

test('L3: 손으로 옮긴 학생과 시간이 겹치는 학생은 그대로 둔다', () => {
  const doc = base();
  doc.assignment.forEach((a) => { if (a.section_id === 1) a.manual = true; });
  assert.equal(later.balance(doc).swaps, 0);
  const d2 = base();
  // 남학생 넷이 B타임 화학도 들으면 물리학 2반(B타임)으로 갈 수 없다
  d2.section[2].block = 2;
  for (let i = 0; i < 4; i++) d2.assignment.push({ student_no: d2.student[i].student_no, subject_id: 2, section_id: 3, manual: false });
  assert.equal(later.balance(d2).swaps, 0);
});

test('L3: 시간이 달라 그냥 못 바꾸면 함께 듣는 다른 과목도 같이 맞바꾼다', () => {
  const doc = base();
  doc.section.push({ id: 4, subject_id: 2, index: 2, block: 2 });
  // 남학생: 물리학 1반(A)·화학 2반(B), 여학생: 물리학 2반(B)·화학 1반(A)
  doc.student.forEach((s, i) => doc.assignment.push({ student_no: s.student_no, subject_id: 2, section_id: i < 4 ? 4 : 3, manual: false }));
  const r = later.balance(doc);
  assert.ok(r.swaps > 0);
  assert.equal(r.after.male, 0);
  for (const s of doc.student) {
    const [p, c] = [1, 2].map((id) => doc.assignment.find((a) => a.student_no === s.student_no && a.subject_id === id).section_id);
    assert.notEqual(doc.section.find((x) => x.id === p).block, doc.section.find((x) => x.id === c).block);
  }
});

test('L3: 성적이 있으면 같은 성별끼리 바꿔 평균 차이를 줄이고, 기준이 없으면 알린다', () => {
  const doc = base();
  doc.student.forEach((s) => { s.gender = '남'; });
  const grades = new Map(doc.student.map((s, i) => [s.student_no, i < 4 ? 1 : 5]));
  const r = later.balance(doc, grades);
  assert.equal(r.before.grade, 4);
  assert.ok(r.after.grade < 1);
  const none = base();
  none.student.forEach((s) => { s.gender = ''; });
  assert.match(later.balance(none).error, /기준이 없어요/);
});

test('L4: 여러 학생 한꺼번에 옮기기 — 못 옮긴 학생은 이유와 함께, 옮긴 기록이 남는다', () => {
  const doc = base();
  doc.section[1].max_size = 5;
  const r = later.moveMany(doc, ['20101', '20102', '20103'], 1, 2, new Date('2026-12-29T01:12:00Z'));
  assert.deepEqual(r.moved, ['20101']);
  assert.equal(r.failed.length, 2);
  assert.match(r.failed[0].why, /최대 인원/);
  assert.deepEqual(doc.move_log.map((x) => [x.name, x.subject, x.from, x.to, x.bulk]), [['학생1', '물리학', '1반', '2반', true]]);
  assert.equal(later.assignView(doc).sections.find((x) => x.id === 2).students.length, 5);
});

test('L6: 확인용 요약표 — 시트 3개, 남녀 수, 학생 이름은 없다', () => {
  const doc = base();
  const book = later.summaryBook(doc);
  assert.deepEqual(book.worksheets.map((w) => w.name), ['요약', '과목별', '분반별']);
  const rows = book.getWorksheet('분반별').getSheetValues().filter(Boolean).map((r) => r.slice(1));
  assert.deepEqual(rows[1], ['1학기 [택2]', '물리학', '1반', 'A타임', 4, '', 4, 0]);
  const all = JSON.stringify(book.worksheets.map((w) => w.getSheetValues()));
  assert.ok(!all.includes('학생1') && !all.includes('20101'));
});

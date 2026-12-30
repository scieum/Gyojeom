const test = require('node:test');
const assert = require('node:assert/strict');
const { desks } = require('../lib/desks');

test('책걸상: 반은 모든 분반 중 가장 많은 인원(반 인원이 더 많으면 반 인원), 특별실은 쓰는 분반 최대 인원', () => {
  // 3학년 2반: 1반 3명·2반 2명. 물리학(과학실 2실) 한 분반 5명, 화학(일반 교실) 두 분반 3·2명, 음악(학교 지정)은 음악실
  const student = ['20101', '20102', '20103', '20201', '20202'].map((no, i) => ({ student_no: no, name: '가상' + i, new_class: i < 3 ? 1 : 2, new_number: i + 1 }));
  const doc = { work: { grade: 3 }, student, joint: [], block_group: [{ group: 'A', blocks: 2 }],
    subject: [{ id: 1, name: '물리학', group: 'A' }, { id: 2, name: '화학', group: 'A' }],
    enrollment: student.flatMap((s) => [{ student_no: s.student_no, subject_id: 1 }, { student_no: s.student_no, subject_id: 2 }]),
    section: [{ id: 1, subject_id: 1, index: 1, block: 1 }, { id: 2, subject_id: 2, index: 1, block: 2 }, { id: 3, subject_id: 2, index: 2, block: 1 }],
    assignment: student.flatMap((s, i) => [{ student_no: s.student_no, subject_id: 1, section_id: 1 }, { student_no: s.student_no, subject_id: 2, section_id: i < 3 ? 2 : 3 }]) };
  const r = desks({ docs: { 3: doc }, year: { rooms: { 과학실: 2, 음악실: 1, 미술실: 1 }, roomOf: { '3:물리학': '과학실', '3:음악': '음악실' } }, classCounts: [0, 0, 2] });
  assert.deepEqual(r.classes.map((c) => [c.name, c.students, c.mobile, c.need]), [['3-1', 3, 5, 5], ['3-2', 2, 5, 5]]);
  assert.deepEqual(r.rooms.map((x) => [x.name, x.count, x.need]), [['과학실', 2, 5], ['음악실', 1, 3], ['미술실', 1, 0]]);
  assert.deepEqual(r.rooms[0].uses, [{ text: '물리학 (3학년 분반) 5명', grade: 3, n: 5 }]);
  assert.deepEqual(r.byRoom, { '3-1': 5, '3-2': 5, '과학실 1': 5, '과학실 2': 5, 음악실: 3 });
  assert.equal(r.total, 5 + 5 + 5 * 2 + 3);
});

test('책걸상: 분반 인원이 반 인원보다 적으면(분반 배정 전 포함) 반 인원', () => {
  const student = Array.from({ length: 30 }, (_, i) => ({ student_no: String(20101 + i), name: '가상' + i, new_class: 1, new_number: i + 1 }));
  const doc = { work: { grade: 3 }, student, joint: [], block_group: [{ group: 'A', blocks: 2 }], subject: [{ id: 1, name: '물리학', group: 'A' }],
    enrollment: student.map((s) => ({ student_no: s.student_no, subject_id: 1 })), section: [{ id: 1, subject_id: 1, index: 1, block: 1 }, { id: 2, subject_id: 1, index: 2, block: 2 }],
    assignment: student.map((s, i) => ({ student_no: s.student_no, subject_id: 1, section_id: i % 2 ? 2 : 1 })) };
  assert.deepEqual(desks({ docs: { 3: doc }, classCounts: [0, 0, 1] }).classes.map((c) => [c.students, c.mobile, c.need]), [[30, 15, 30]]);
  doc.assignment = [];
  assert.deepEqual(desks({ docs: { 3: doc }, classCounts: [0, 0, 1] }).classes.map((c) => [c.students, c.mobile, c.need]), [[30, 0, 30]]);
});

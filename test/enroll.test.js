const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readEnrollFile, applyEnroll, enrollSummary, ParseError } = require('../lib/enroll');
const { makeEnrollXlsx } = require('../scripts/fixtures');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-enroll-'));

test('리로스쿨 모양 엑셀 읽기: 학생·과목·선택 묶음', async () => {
  const f = path.join(tmp, 'a.xlsx');
  await makeEnrollXlsx(f);
  const r = await readEnrollFile(f);
  assert.equal(r.students.length, 201);
  assert.equal(r.subjects.length, 24);
  assert.deepEqual(
    { group: r.subjects[0].group, semester: r.subjects[0].semester, pick: r.subjects[0].pick },
    { group: '1학기 [택6]', semester: 1, pick: 6 },
  );
  assert.equal(r.subjects[12].group, '2학기 [택6]');
  assert.equal(r.warnings.length, 0);
});

test('.xls와 이상한 값은 알아듣게 거절', async () => {
  await assert.rejects(readEnrollFile(path.join(tmp, 'x.xls')), ParseError);
});

test('다시 올리면 진급반 정보는 이어 받고, 없어진 과목의 분반·묶음은 버림 (S13)', async () => {
  const f = path.join(tmp, 'b.xlsx');
  await makeEnrollXlsx(f);
  const r = await readEnrollFile(f);
  const doc = { work: {}, student: [{ student_no: '20101', new_class: 3, new_number: 7, new_student_no: '30307' }], subject: [], section: [{}], assignment: [], block_group: [{}] };
  applyEnroll(doc, r, 'b.xlsx');
  assert.equal(doc.student.find((s) => s.student_no === '20101').new_class, 3);
  assert.deepEqual([doc.section, doc.assignment, doc.block_group], [[], [], []]);
  assert.equal(enrollSummary(doc).subjects[0].count + enrollSummary(doc).subjects[1].count, 201);
});

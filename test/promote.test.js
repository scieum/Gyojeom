const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readPromoteFile, applyPromote, matchPromote, promoteSummary } = require('../lib/promote');
const { makeStudents, makePromoteXlsx } = require('../scripts/fixtures');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-promote-'));

test('진급자료 읽고 지금 학번으로 짝짓기, 양쪽 빠진 학생 찾기', async () => {
  const students = makeStudents(20, 2);
  const f = path.join(tmp, 'p.xlsx');
  await makePromoteXlsx(f, { students, drop: ['20101'] });
  const rows = await readPromoteFile(f);
  assert.equal(rows.length, 19);

  const doc = { work: {}, student: students.slice(1).map((s) => ({ student_no: s.student_no, name: s.name })) };
  doc.student.push({ student_no: '20101', name: '김민준' }); // 진급자료에서 빠진 학생
  doc.student.splice(0, 1); // 수강신청에서 빠진 학생(20102)
  applyPromote(doc, rows, 'p.xlsx');
  const sum = promoteSummary(doc);
  assert.deepEqual(sum.enrollOnly.map((s) => s.student_no), ['20101']);
  assert.deepEqual(sum.promoteOnly.map((s) => s.student_no), ['20102']);
  assert.equal(sum.matched, 18);
  assert.ok(doc.student.find((s) => s.student_no === '20103').new_class >= 1);
});

test('S12: 진급자료를 먼저 올리면 기다리다가, 수강신청 학생이 생기면 짝짓는다', async () => {
  const students = makeStudents(20, 2);
  const f = path.join(tmp, 'first.xlsx');
  await makePromoteXlsx(f, { students });
  const doc = { work: {}, student: [] };
  applyPromote(doc, await readPromoteFile(f), 'first.xlsx');
  let sum = promoteSummary(doc);
  assert.equal(sum.waiting, true);
  assert.equal(sum.rows, 20);

  doc.student = students.map((s) => ({ student_no: s.student_no, name: s.name }));
  matchPromote(doc);
  sum = promoteSummary(doc);
  assert.equal(sum.waiting, false);
  assert.equal(sum.matched, 20);
  assert.equal(sum.enrollOnly.length + sum.promoteOnly.length, 0);
});

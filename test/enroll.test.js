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

// L1: 학교마다 다른 양식 — 학번·이름·학기별 고른 과목 수·고른 과목만 읽는다
const ExcelJS = require('exceljs');
const { parseEnrollSheet } = require('../lib/enroll');
const sheetOf = (rows) => { const ws = new ExcelJS.Workbook().addWorksheet(); ws.addRows(rows); return ws; };
const picks = (r, no) => r.enrollments.filter((e) => e.student_no === no).map((e) => r.subjects[e.subject_id - 1].name).sort();

test('L1 학기별 과목 수 칸을 과목에서 빼고 실제 신청과 비교한다', () => {
  const r = parseEnrollSheet(sheetOf([
    ['학번','이름','1학기 선택 과목 수','1학기 선택1','2학기 과목수','2학기 선택1'],
    ['20101','학생001',2,'경제, 화학',2,'정치'],
  ]));
  assert.deepEqual(picks(r,'20101'), ['경제','정치','화학']);
  assert.equal(r.warnings.length,1);
  assert.match(r.warnings[0], /20101.*2학기.*2개.*1개/);
});

test('L1 학기가 다르면 같은 선택군의 같은 과목도 따로 센다', () => {
  const r = parseEnrollSheet(sheetOf([
    ['학기','선택군','학번','이름','과목명'],
    [1,'A','20101','학생001','경제'], [2,'A','20101','학생001','경제'],
  ]));
  assert.deepEqual(r.subjects.map(s=>s.group),['1학기 A [택1]','2학기 A [택1]']);
  assert.equal(r.enrollments.length,2);
});

test('L1 신청 표시가 O·V이고 학년·반·번호·성명 칸, 과목 칸 이름에 학기', () => {
  const r = parseEnrollSheet(sheetOf([
    ['학년', '반', '번호', '성명', '1학기_물리학', '1학기_화학', '1학기_생명과학', '2학기_경제', '2학기_정치'],
    [2, 1, 1, '학생001', 'O', 'O', '', 'V', ''],
    [2, 1, 2, '학생002', '', 'O', 'O', '', 'V'],
    [2, 10, 3, '학생003', 'O', '', 'O', 'v', ''],
  ]));
  assert.deepEqual(r.students.map((s) => s.student_no), ['20101', '20102', '21003']);
  assert.deepEqual(picks(r, '20101'), ['경제', '물리학', '화학']);
  assert.deepEqual(r.subjects.map((s) => [s.name, s.semester, s.pick]), [['물리학', 1, 2], ['화학', 1, 2], ['생명과학', 1, 2], ['경제', 2, 1], ['정치', 2, 1]]);
  assert.equal(r.subjects[0].group, '1학기 [택2]');
  assert.equal(r.warnings.length, 0);
});

test('L1 칸 안에 과목 이름 (학기별 선택1·선택2, 한 칸에 쉼표로 여러 과목)', () => {
  const r = parseEnrollSheet(sheetOf([
    ['학번', '이름', '1학기 선택1', '1학기 선택2', '2학기 선택'],
    ['20101', '학생001', '물리학', '화학', '경제, 정치'],
    ['20102', '학생002', '화학', '생명과학', '정치'],
  ]));
  assert.deepEqual(picks(r, '20101'), ['경제', '물리학', '정치', '화학']);
  assert.equal(r.subjects.find((s) => s.name === '화학').semester, 1);
  assert.equal(r.subjects.filter((s) => s.name === '화학').length, 1); // 같은 학기 같은 과목은 하나
  assert.deepEqual([...new Set(r.subjects.map((s) => s.group))], ['1학기 [택2]', '2학기 [택2]']);
  assert.match(r.warnings[0], /20102 학생002: 2학기 \[택2\]에서 1과목/); // 고른 수가 다른 학생은 알림
});

test('L1 한 줄에 학생-과목 한 쌍 (학기·과목 칸)', () => {
  const r = parseEnrollSheet(sheetOf([
    ['수강신청 결과'],
    ['학번', '성명', '학기', '과목명'],
    ['20101', '학생001', '1', '물리학'], ['20101', '학생001', '1', '화학'], ['20101', '학생001', '2', '경제'],
    ['20102', '학생002', '1학기', '화학'], ['20102', '학생002', '1학기', '생명과학'], ['20102', '학생002', '2', '정치'],
  ]));
  assert.equal(r.students.length, 2);
  assert.deepEqual(picks(r, '20102'), ['생명과학', '정치', '화학']);
  assert.deepEqual(r.subjects.map((s) => [s.name, s.semester]), [['물리학', 1], ['화학', 1], ['경제', 2], ['생명과학', 1], ['정치', 2]]);
  assert.equal(r.subjects[0].pick, 2);
});

test('L1 읽을 수 없는 표시는 줄과 칸을 알려 준다', () => {
  assert.throws(() => parseEnrollSheet(sheetOf([['학번','이름','물리학'],['20101','학생001',1],['20102','학생002','예']])), /3번째 줄 C칸/);
  assert.throws(() => parseEnrollSheet(sheetOf([['학번', '이름', '물리학'], ['20101', '학생001', '2']])), /2번째 줄 C칸\(물리학\): "2"/);
});

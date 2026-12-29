// 수강신청 결과: '학생과목선택 내역' 양식 한 파일 읽기와 학기별로 나눠 올리기 (사용자 2026-12-29)
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const enroll = require('../lib/enroll');
const { mergeSemester } = require('../lib/annual-enroll');

// 학교 양식: 1줄 제목, 2줄 머리, 3·4줄 신청·배정 합계, 칸에는 타임 글자, 오른쪽 끝 배정·신청 수
async function sheetFile(dir, name, sem, subjects, rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('내역');
  ws.addRow([`학생과목선택 내역(3학년 ${sem}학기)`]);
  ws.addRow(['순번', '학반', '번호', '성명', ...subjects, '배정', '신청']);
  ws.addRow([null, null, null, '신청', ...subjects.map(() => 1), null, 2]);
  ws.addRow([null, null, null, '배정', ...subjects.map(() => 1), 2]);
  rows.forEach(([room, no, who, picks], i) => ws.addRow([i + 1, room, no, who, ...picks, 2, 2]));
  const file = path.join(dir, name);
  await wb.xlsx.writeFile(file);
  return file;
}
const freshDoc = () => ({ work: { grade: 3 }, student: [], subject: [], enrollment: [], promote_row: [], block_group: [], section: [], assignment: [] });
const upload = async (doc, file, sem) => enroll.applyEnroll(doc, mergeSemester(doc, await enroll.readEnrollFile(file), sem), path.basename(file));

test('학생과목선택 내역 한 파일: 타임 글자를 신청으로, 오른쪽 배정·신청 수는 과목이 아님', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-sem-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = await sheetFile(dir, '2학기.xlsx', 2, ['경제', '여행지리', '논술'], [['2-1', 1, '학생001', ['A', 'B', null]], ['2-1', 2, '학생002', [null, 'A', 'B']]]);
  const p = await enroll.readEnrollFile(file);
  assert.equal(p.grade, 3);
  assert.deepEqual(p.subjects.map((s) => [s.name, s.semester, s.group]), [['경제', 2, '2학기 [택2]'], ['여행지리', 2, '2학기 [택2]'], ['논술', 2, '2학기 [택2]']]);
  assert.deepEqual(p.students.map((s) => s.student_no), ['20101', '20102']);
  assert.equal(p.enrollments.length, 4);
});

test('학기별로 나눠 올리기: 한 학기를 다시 올려도 다른 학기는 그대로, 다른 학기 칸에는 못 올림', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-sem-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const one = await sheetFile(dir, '1학기.xlsx', 1, ['물리학', '화학'], [['2-1', 1, '학생001', ['A', null]], ['2-1', 2, '학생002', [null, 'A']]]);
  const two = await sheetFile(dir, '2학기.xlsx', 2, ['경제', '여행지리'], [['2-1', 1, '학생001', ['A', null]], ['2-1', 2, '학생002', ['A', null]]]);
  const twoAgain = await sheetFile(dir, '2학기_고침.xlsx', 2, ['경제', '여행지리'], [['2-1', 1, '학생001', [null, 'A']], ['2-1', 2, '학생002', ['A', null]]]);
  const doc = freshDoc();
  await upload(doc, one, 1);
  await upload(doc, two, 2);
  const names = () => doc.subject.map((s) => `${s.semester}:${s.name}`).sort();
  assert.deepEqual(names(), ['1:물리학', '1:화학', '2:경제', '2:여행지리']);
  assert.equal(doc.enrollment.length, 4);
  const picks = (no) => doc.enrollment.filter((e) => e.student_no === no).map((e) => doc.subject.find((s) => s.id === e.subject_id).name).sort();
  await upload(doc, twoAgain, 2);
  assert.deepEqual(names(), ['1:물리학', '1:화학', '2:경제', '2:여행지리']);
  assert.deepEqual(picks('20101'), ['물리학', '여행지리']); // 1학기 그대로, 2학기만 바뀜
  await assert.rejects(upload(doc, two, 1), /2학기 수강신청이에요/);
});

test('과목명 줄 아래 단위(학점) 줄, 학년·반·번호·성명/단위 칸 양식도 읽는다 (압핀 내보내기)', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-sem-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('학생과목선택');
  ws.addRow([null, null, null, '과목명', '독서와 작문', '미적분Ⅱ', '경제 수학']);
  ws.addRow(['학년', '반', '번호', '성명/단위', 4, 4, 4]);
  ws.addRow(['2', '1', 1, '학생001', 1, null, 1]);
  ws.addRow(['2', '1', 2, '학생002', null, 1, 1]);
  const file = path.join(dir, '압핀.xlsx');
  await wb.xlsx.writeFile(file);
  const p = await enroll.readEnrollFile(file);
  assert.deepEqual(p.subjects.map((s) => s.name), ['독서와 작문', '미적분Ⅱ', '경제 수학']);
  assert.deepEqual(p.students.map((s) => [s.student_no, s.name]), [['20101', '학생001'], ['20102', '학생002']]);
  assert.equal(p.enrollments.length, 4);
});

test('교점 공식 양식은 만들어서 그대로 다시 읽힌다', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-sem-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, '교점_수강신청_양식.xlsx');
  await enroll.writeEnrollTemplate(file);
  const p = await enroll.readEnrollFile(file);
  assert.deepEqual(p.students.map((s) => [s.student_no, s.name]), [['20101', '홍길동'], ['20102', '김교점']]);
  assert.deepEqual(p.subjects.map((s) => [s.name, s.semester, s.pick]), [['물리학', 1, 2], ['화학', 1, 2], ['생명과학', 1, 2], ['경제', 2, 1], ['세계사', 2, 1]]);
  assert.equal(p.enrollments.length, 6);
  assert.deepEqual(p.warnings, []);
});

test('여러 머리글: 영어(Student ID·Name), 학년·학급·번호와 √, 학점 줄이 위, 배정·신청 수 칸, 타임 글자', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enroll-sem-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const read = async (rows) => {
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('s'); rows.forEach((r) => ws.addRow(r));
    const file = path.join(dir, `${Math.random()}.xlsx`); await wb.xlsx.writeFile(file); return enroll.readEnrollFile(file);
  };
  const names = (p) => p.subjects.map((s) => s.name);
  const en = await read([['Student ID', 'Name', 'Physics', 'Chemistry'], ['20101', 'Kim', 1, null], ['20102', 'Lee', null, 1]]);
  assert.deepEqual([names(en), en.students.map((s) => s.name), en.enrollments.length], [['Physics', 'Chemistry'], ['Kim', 'Lee'], 2]);
  const ko = await read([['학년', '학급', '번호', '성명', '물리학', '화학'], ['2', '1', '1', '학생001', '√', ''], ['2', '1', '2', '학생002', '', '√']]);
  assert.deepEqual([names(ko), ko.students.map((s) => s.student_no)], [['물리학', '화학'], ['20101', '20102']]);
  const up = await read([['', '', '단위', 4, 4], ['학번', '이름', '', '물리학', '화학'], ['20101', '학생001', '', 1, 1]]);
  assert.deepEqual(up.subjects.map((s) => [s.name, s.group]), [['물리학', '선택 과목 [택2]'], ['화학', '선택 과목 [택2]']]); // 숫자 줄은 선택 묶음이 아님
  const counted = await read([['학번', '이름', '물리학', '화학', '경제', '배정', '신청'], ['20101', '학생001', 'A', 'B', null, 2, 2], ['20102', '학생002', null, 'A', 'B', 2, 2]]);
  assert.deepEqual([names(counted), counted.enrollments.length], [['물리학', '화학', '경제'], 4]);
});

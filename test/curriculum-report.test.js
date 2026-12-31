const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ExcelJS = require('exceljs');
const c = require('../lib/curriculum');
const { ParseError } = require('../lib/feedback');
const { applyCredits } = require('../lib/curriculum-report');
const { pageRows } = require('../lib/curriculum-report-pdf');

function report() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('편성표');
  function header() {
    const r = ws.addRow(['구분', '교과(군)', '과목구분', '과목명', '1학년', null, '2학년', null, '3학년', null, '이수\n학점']).number;
    ws.addRow([null, null, null, null, '1학기', '2학기', '1학기', '2학기', '1학기', '2학기']);
    for (const col of [5, 7, 9]) ws.mergeCells(r, col, r, col + 1);
  }
  ws.mergeCells('A1:B1'); // 빈 병합 칸의 하위 셀에서 ExcelJS .text 예외
  header();
  ws.addRow(['학교지정', '국어', '공통', '공통국어1', 4, '', '', '', '', '', 4]);
  ws.addRow(['학생선택', '2학년 1학기', '일반 선택', '화학', '', '', '택12학점', '', '', '', 12]);
  ws.addRow([null, null, null, '물리학']);
  for (const col of [1, 2, 3, 7, 11]) ws.mergeCells(5, col, 6, col);
  header();
  for (const name of ['생명과학', '지구과학'])
    ws.addRow(['학생선택', '2학년 1학기', '일반 선택', name, '', '', '택12학점', '', '', '', 12]);
  ws.addRow(['학생선택', '2학년 2학기', '일반 선택', '화학', '', '', '', '택3학점', '', '', 3]);
  ws.addRow(['교과 이수 학점 소계', '', '', '', 4, 0, 12, 3, 0, 0, 19]);
  ws.addRow(['창의적 체험활동 이수 학점(시수) 소계', '', '', '', ...Array(6).fill('3(48)'), 18]);
  ws.addRow(['학기별 총 이수 학점 소계', '', '', '', 7, 3, 15, 6, 3, 3, 37]);
  return ws;
}

test('인쇄용 엑셀은 쪽을 넘는 묶음을 한 번만 세고 학기별 선택 뒤에만 과목 학점을 채운다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'report.xlsx');
  await report().workbook.xlsx.writeFile(file);
  const parsed = await c.readCurriculumFile(file);
  assert.match(await require('../lib/curriculum-draft').workbookText(file), /지구과학/);
  assert.equal(parsed.subjects.length, 6);
  assert.deepEqual(parsed.creditChoices.map(x => x.options), [[3, 4], [3]]);
  for (const bad of [[], [3], [3, 4], [2, 3]]) assert.throws(() => applyCredits(parsed, bad), ParseError);
  const a = applyCredits(parsed, [3, 3]);
  const b = applyCredits(parsed, [4, 3]);
  assert.deepEqual(a.groups.map(x => x.min), [4, 1]);
  assert.deepEqual(b.groups.map(x => x.max), [3, 1]);
  assert.deepEqual(b.subjects[1].sems, [0, 0, 4, 0, 0, 0]);
  assert.deepEqual(b.subjects.at(-1).sems, [0, 0, 0, 3, 0, 0]);
  assert.deepEqual(b.subjects[0].sems, [4, 0, 0, 0, 0, 0]);
  assert.deepEqual(c.semesterTotals(a), b.file_totals);
  assert.deepEqual(c.curriculumSummary(b).ccaTotals, Array(6).fill(3));
  assert.equal(parsed.subjects[1].credit, null);
  assert.ok(!('creditChoices' in b));
});

test('인쇄용 표에서 빠진 학기·다른 소계·나눌 수 없는 학점·모르는 과목을 조용히 넘기지 않는다', () => {
  for (const [cell, value, message] of [['E3', '', /학기/], ['G12', 24, /소계/], ['D9', '없는과목', /교과/], ['D9', '화학', /두 번/]]) {
    const ws = report();
    ws.getCell(cell).value = value;
    assert.throws(() => c.parseCurriculumSheet(ws), message);
  }
  const ws = report();
  ws.getCell('H11').value = '택5학점';
  ws.getCell('K11').value = 5;
  assert.throws(() => c.parseCurriculumSheet(ws), /나눌 수 없어요/);
  const incomplete = report();
  incomplete.addRow([null, 1, '/', 2]);
  assert.throws(() => c.parseCurriculumSheet(incomplete), /쪽 번호/);
});

test('인쇄용 PDF 글자에서 두 줄 과목명과 세로 병합된 선택 학점을 복원한다', () => {
  const items = [['3개년 교육과정 편성표', 150, 60], ['과목명', 233, 125],
    ...Array.from({ length: 6 }, (_, i) => [1 + i % 2 + '학기', 295 + i * 40, 138]),
    ['학생', 40, 240], ['선택', 40, 253], ['2학년 1학기', 122, 246], ['융합', 179, 170], ['선택', 179, 183],
    ['기후변화와 지속가', 207, 154], ['능한 세계', 207, 167], ['택3학', 373, 240], ['점', 382, 253], ['3', 538, 246],
    ['융합과학 탐구', 207, 191]].map(([s, x, y]) => ({ s, x, y }));
  const rows = pageRows(items, 1, () => {}, c);
  assert.deepEqual(rows.map(r => r.name), ['기후변화와 지속가능한 세계', '융합과학 탐구']);
  assert.deepEqual(rows.map(r => r.values[2]), ['택3학점', '택3학점']);
  assert.throws(() => pageRows([], 1, () => {}, c), ParseError);
});

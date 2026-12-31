const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ExcelJS = require('exceljs');
const c = require('../lib/curriculum');
const { ParseError } = require('../lib/feedback');
const { applyCredits, parseRows } = require('../lib/curriculum-report');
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

// 엑셀과 PDF 공통 판정. 학교 지정 국어와 다음 학기 과학은 첫 학기 선택에 영향을 주지 않는다.
function creditReport(names, credits) {
  const elective = (name, sem, total) => ({
    area: '학생선택', name, label: '2학년' + (sem - 1) + '학기',
    typeCell: c.OPTIONS.subjects.find(s => s.name === name).type,
    values: c.SEMS.map((_, i) => sem === i ? '택' + total + '학점' : ''), total,
  });
  return parseRows([
    { area: '학교지정', name: '독서와 작문', label: '국어', typeCell: '일반선택', values: ['', '', '4', '', '', ''], total: 4 },
    ...names.map(name => elective(name, 2, credits)),
    elective('화학', 3, 4),
    { area: '교과이수학점소계', values: ['', '', String(credits + 4), '4', '', ''], total: credits + 8 },
    { area: '창의적체험활동이수학점(시수)소계', values: Array(6).fill('3(48)'), total: 18 },
    { area: '학기별총이수학점소계', values: ['3', '3', String(credits + 7), '7', '3', '3'], total: credits + 26 },
  ], c);
}

test('선택 묶음의 모든 과목이 허용하면 2학점을 고르고 총학점과 택 수를 보존한다', () => {
  const parsed = creditReport(['진로와 직업', '생태와 환경', '음악', '체육1'], 8);
  assert.deepEqual(parsed.creditChoices.map(x => x.options), [[2, 4], [4]]);
  const result = applyCredits(parsed, [2, 4]);
  assert.deepEqual(result.groups.map(g => [g.min, g.max, g.credits]), [[4, 4, 8], [1, 1, 4]]);
  assert.deepEqual(result.subjects.map(s => s.credit), [4, 2, 2, 2, 2, 4]);
  assert.deepEqual(c.semesterTotals(result), parsed.file_totals);
  assert.deepEqual(creditReport(['진로와 직업'], 2).creditChoices[0].options, [2]);
  assert.deepEqual(creditReport(['스포츠 문화', '음악'], 4).creditChoices[0].options, [2]);
});

test('국어·영어·수학·사회·과학 중 한 과목만 섞여도 해당 묶음에서 2학점 선택과 저장을 거부한다', () => {
  for (const name of ['화법과 언어', '영어Ⅰ', '대수', '세계시민과 지리', '물리학']) {
    const parsed = creditReport(['진로와 직업', name], 4);
    assert.deepEqual(parsed.creditChoices[0].options, [4], name);
    assert.throws(() => applyCredits(parsed, [2, 4]), ParseError, name);
  }
  assert.throws(() => creditReport(['화학'], 2), /나눌 수 없어요/);
  assert.deepEqual(creditReport(['음악', '진로와 직업'], 8).creditChoices[0].options, [4]);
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
  const named = items.flatMap(i => i.s === '2학년 1학기' ? [{ ...i, s: '선택과목군' }, { ...i, s: '1' }] : [i]);
  assert.deepEqual(pageRows(named, 1, () => {}, c).map(r => r.label), ['선택과목군1', '선택과목군1']);
  assert.throws(() => pageRows([], 1, () => {}, c), ParseError);
});

test('같은 학기의 번호가 다른 선택과목군은 쪽을 넘겨도 각각 합산하고 별도로 선택한다', () => {
  const ws = report();
  for (const n of [5, 9, 10]) ws.getCell('B' + n).value = '선택 과목군 1';
  ws.getCell('B11').value = '선택과목군2';
  ws.getCell('D11').value = '세계사';
  for (const n of [11, 12, 14]) {
    ws.getCell('G' + n).value = n === 11 ? '택3학점' : n === 12 ? 15 : 18;
    ws.getCell('H' + n).value = n === 11 ? '' : n === 12 ? 0 : 3;
  }
  const parsed = c.parseCurriculumSheet(ws);
  assert.deepEqual(parsed.creditChoices, [
    { sem: 2, label: '선택과목군1', credits: 12, options: [3, 4] },
    { sem: 2, label: '선택과목군2', credits: 3, options: [3] },
  ]);
  const data = applyCredits(parsed, [4, 3]);
  assert.deepEqual(data.groups.map(g => [g.name, g.min]), [['2-1 선택과목군1', 3], ['2-1 선택과목군2', 1]]);
  assert.deepEqual(c.semesterTotals(data), [4, 0, 15, 0, 0, 0]);
  assert.deepEqual(data.subjects.map(x => x.credit), [4, 4, 4, 4, 4, 3]);
});

test('학기 충돌, 두 학기의 택 표시, 누락, 합계 불일치가 있으면 학기를 짐작하지 않는다', () => {
  for (const changes of [{ B5: '2학년 2학기' }, { H5: '택12학점' }, { G5: null }, { K5: 8 }, { B5: '잘못된 학기' }]) {
    const ws = report();
    ws.getCell('B5').value = '선택과목군1';
    for (const [cell, value] of Object.entries(changes)) ws.getCell(cell).value = value;
    assert.throws(() => c.parseCurriculumSheet(ws), /5번째 줄: 학생선택의 학기/);
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { parseCurriculumSheet, semesterTotals } = require('../lib/curriculum');
const { applyCredits } = require('../lib/curriculum-report');

test('한 줄 머리글 2-1·2-2는 쪽마다 열 위치가 달라도 바로 아래 첫 과목을 포함한다', () => {
  const ws = new ExcelJS.Workbook().addWorksheet('편성표');
  const header = ['구분', '교과(군)', '과목구분', '과목명', '1-1', '1-2'];
  ws.addRow([...header, '2-1', '2-2', '3-1', '3-2', '이수학점']);
  ws.addRow(['학생선택', '선택과목군1', '일반선택', '세계사', '', '', '택3학점', '', '', '', 3]);
  ws.addRow([...header, '', '2-1', '2-2', '3-1', '3-2', '이수학점']);
  ws.addRow(['학생선택', '선택과목군1', '일반선택', '화학', '', '', '', '', '택4학점', '', '', 4]);
  ws.addRow(['교과 이수 학점 소계', '', '', '', 0, 0, '', 3, 4, 0, 0, 7]);
  ws.addRow(['창의적 체험활동 이수 학점(시수) 소계', '', '', '', 3, 3, '', 3, 3, 3, 3, 18]);
  ws.addRow(['학기별 총 이수 학점 소계', '', '', '', 3, 3, '', 6, 7, 3, 3, 25]);
  const data = applyCredits(parseCurriculumSheet(ws), [3, 4]);
  assert.deepEqual(data.subjects.map(s => [s.name, s.group]), [
    ['세계사', '2-1 선택과목군1'], ['화학', '2-2 선택과목군1'],
  ]);
  assert.deepEqual(semesterTotals(data), [0, 0, 3, 4, 0, 0]);

  ws.getCell('B2').value = '선택과목1';
  ws.getCell('B4').value = '선택 과목 1';
  const short = applyCredits(parseCurriculumSheet(ws), [3, 4]);
  assert.deepEqual(short.groups.map(g => g.name), ['2-1 선택과목1', '2-2 선택과목1']);
  assert.deepEqual(semesterTotals(short), [0, 0, 3, 4, 0, 0]);
});

// 인쇄 여백으로 학기 열의 너비가 제각각인 편성표. 49행부터 과목군과 학점은 세로 병합된다.
test('인쇄용 엑셀 E49의 선택과목군1은 N49의 택12학점으로 학기를 찾고 한 번만 합산한다', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('편성표');
  for (const [cell, title] of Object.entries({
    B1: '구분', E1: '교과(군)', F1: '과목구분', G1: '과목명', T1: '이수학점',
    J1: '1학년', N1: '2학년', Q1: '3학년',
    J2: '1학기', M2: '2학기', N2: '1학기', O2: '2학기', Q2: '1학기', R2: '2학기',
    B49: '학생\n선택', E49: '선택과목군1', N49: '택 12학점', T49: 12,
  })) ws.getCell(cell).value = title;
  for (const range of ['J1:M1', 'N1:P1', 'Q1:S1', 'J2:L2', 'O2:P2', 'R2:S2',
    'B49:B56', 'E49:E56', 'N49:N56', 'T49:T56']) ws.mergeCells(range);
  const names = ['주제 탐구 독서', '영미 문학 읽기', '세계사', '사회와 문화', '한국지리 탐구', '윤리와 사상', '물리학', '화학'];
  for (const [i, name] of names.entries()) {
    const r = 49 + i;
    ws.mergeCells(r, 7, r, 9);
    ws.getCell('G' + r).value = name;
    if (i % 2 === 0) {
      ws.mergeCells(r, 6, r + 1, 6);
      ws.getCell('F' + r).value = i % 4 === 0 ? '진로\n선택' : '일반\n선택';
    }
  }
  for (const [i, label] of ['교과 이수 학점 소계', '창의적 체험활동 이수 학점(시수) 소계', '학기별 총 이수 학점 소계'].entries()) {
    ws.getCell('B' + (57 + i)).value = label;
    ws.getCell('N' + (57 + i)).value = [12, '3(48)', 15][i];
    ws.getCell('T' + (57 + i)).value = [12, 3, 15][i];
  }
  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(await wb.xlsx.writeBuffer());
  const parsed = parseCurriculumSheet(loaded.worksheets[0]);
  assert.deepEqual(parsed.creditChoices, [{ sem: 2, label: '선택과목군1', credits: 12, options: [3, 4] }]);
  assert.deepEqual(parsed.subjects.map(s => s.name), names);
  for (const credit of [3, 4]) {
    const data = applyCredits(parsed, [credit]);
    assert.equal(data.groups[0].min, 12 / credit);
    assert.deepEqual(semesterTotals(data), [0, 0, 12, 0, 0, 0]);
    for (const subject of data.subjects) assert.deepEqual(subject.sems, [0, 0, credit, 0, 0, 0]);
  }
});

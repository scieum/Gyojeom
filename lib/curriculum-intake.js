// 교육과정 편제 점검시스템 → 2027학년도 → 다운로드 → 엑셀(XLSX).
// NEIS 입학생 3개년 교육과정 편성표와 같은 한 시트 구성. 교점 점검표 등은 별도 파일로 저장한다.
const ExcelJS = require('exceljs');
const { SEMS, curriculumSummary } = require('./curriculum');
const { ParseError } = require('./feedback');

const headers = ['과목구분', '교과(군)', '과목유형', '과목', '비고', '학점', ...SEMS];
function groupLetter(index) {
  let code = '';
  for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) code = String.fromCharCode(65 + (n - 1) % 26) + code;
  return code;
}
function intakeWorkbook(cur) {
  const s = curriculumSummary(cur);
  if (!cur.subjects.length) throw new ParseError('먼저 편제표에 과목을 추가해 주세요.');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`${s.entryYear}학년도 입학생편성표`);
  ws.columns = [16.7109375, 20, 16.7109375, 25, 25, 8.28515625, ...SEMS.map(() => 6.7109375)].map(width => ({ width }));
  const edge = { style: 'thin' };
  function add(values, band = false) {
    const row = ws.addRow(values);
    row.height = 15;
    row.eachCell({ includeEmpty: true }, cell => {
      cell.font = { name: 'Calibri', size: 11 };
      cell.alignment = { vertical: 'middle' };
      cell.border = { top: edge, left: edge, right: edge, bottom: edge };
      if (band) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE4EBF3' } };
    });
    return row.number;
  }
  const merge = (start, end, c) => { if (end > start) ws.mergeCells(start, c, end, c); };
  function block(label, list, group) {
    const start = ws.rowCount + 1;
    let first = start;
    list.forEach((x, i) => {
      let sems = x.sems;
      if (group && !sems[group.sem]) {
        if (sems.filter(Boolean).length > 1) throw new ParseError(`${group.name}의 ${x.name} 과목 학기와 그룹 학기가 달라요. 과목표에서 확인해 주세요.`);
        sems = SEMS.map((_, k) => k === group.sem ? x.credit : 0);
      }
      const row = add([label, x.category ?? '', x.type ?? '', x.name, x.note || ' ', String(x.credit), ...sems.map(String)]);
      if (i === list.length - 1 || list[i + 1].category !== x.category) {
        merge(first, row, 2);
        first = row + 1;
      }
    });
    merge(start, ws.rowCount, 1);
  }
  add(headers, true);
  block('학교지정', cur.subjects.filter(x => x.area === '학교지정'));
  const used = new Set();
  for (const [i, g] of s.groups.entries()) {
    const list = cur.subjects.filter(x => x.group === g.name);
    if (!list.length || g.sem == null) throw new ParseError(`${g.name}의 과목과 학기를 확인해 주세요.`);
    let label = /^학생선택[A-Z]+$/.test(g.label) ? g.label : '학생선택' + groupLetter(i);
    for (let j = 0; used.has(label); j++) label = '학생선택' + groupLetter(j);
    used.add(label);
    const semester = SEMS[g.sem];
    const name = g.name.match(/[123]-[12]/) ? g.name.replace(/[123]-[12]/, semester) : semester + ' ' + g.name;
    const row = add([label, `${list[0].name} 등 ${list.length}개 과목`, null, name, null,
      `학기 별   과목수   최소선택 :  ${g.min}  ~ 최대선택 :  ${g.max}   ( ${g.credits}학점 )`, null, null, null, null, null, null], true);
    for (const [a, b] of [[2, 3], [4, 5], [6, 12]]) ws.mergeCells(row, a, row, b);
    block(label, list, g);
  }
  if (s.school.length + s.groups.reduce((n, g) => n + g.subjects.length, 0) !== cur.subjects.length) {
    throw new ParseError('선택 그룹에 연결되지 않은 과목이 있어요. 선택 그룹을 확인해 주세요.');
  }
  // F열은 중복 개설을 제외한 과목 학점 합, G:L은 학생 한 명의 학기별 이수 학점.
  const offered = [...new Map(cur.subjects.map(x => [x.name, x.credit])).values()].reduce((a, b) => a + b, 0);
  const a = add(['학기별 총 이수 학점', null, null, null, null, String(offered), ...s.totals.map(String)], true);
  ws.mergeCells(a, 1, a, 5);
  const b = add(['총 이수 학점', null, null, null, null, null, String(s.total), null, null, null, null, null], true);
  ws.mergeCells(b, 1, b, 6);
  ws.mergeCells(b, 7, b, 12);
  add([]);
  add([]);
  block('창의적 체험활동', s.cca);
  ws.pageSetup = { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' };
  return wb;
}
function preview(cur) {
  const sheet = intakeWorkbook(cur).worksheets[0];
  const spans = new Map();
  for (const ref of sheet.model.merges) {
    const [from, to] = ref.split(':').map(addr => sheet.getCell(addr));
    spans.set(from.address, { cols: to.col - from.col + 1, rows: to.row - from.row + 1 });
  }
  return Array.from({ length: sheet.rowCount }, (_, i) => {
    const cells = [];
    for (let j = 1; j <= headers.length; j++) {
      const cell = sheet.getCell(i + 1, j);
      if (cell.master === cell) cells.push({ text: cell.text, ...spans.get(cell.address) });
    }
    return cells;
  });
}
module.exports = { intakeWorkbook, headers, preview };

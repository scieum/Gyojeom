// S26 편제표 내보내기 (curriculum-macro.md 29e·30번).
// 교육청 제출 파일: 세로 편제표·가로 편제표·점검표 3개 시트. 시수취합용 파일: 과목·학기마다 한 줄.
const ExcelJS = require('exceljs');
const { SEMS, curriculumSummary, checkCurriculum } = require('./curriculum');

const SOFT = ['FFEDF2FF', 'FFEBFBEE', 'FFFFF8E6', 'FFFFF0F0', 'FFF3F3F3']; // 화면과 같은 옅은 색
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const thin = { style: 'thin', color: { argb: 'FFBDBDBD' } };
const add = (list) => list.reduce((a, n) => a + n, 0);
const pick = (g) => `택${g.min === g.max ? g.min : `${g.min}~${g.max}`}`;
// 교차 과목은 그 학기 학점을 반으로 센다 (S20과 같은 규칙)
const semSum = (list) => SEMS.map((_, i) => add(list.map((x) => x.sems[i] * (x.note.includes('교차') ? 0.5 : 1))));
const blank = (n) => (n ? n : null);

function finish(ws, widths) {
  ws.columns = widths.map((width) => ({ width }));
  ws.eachRow((row) => row.eachCell({ includeEmpty: true }, (cell) => {
    cell.border = { top: thin, left: thin, bottom: thin, right: thin };
    cell.alignment = { vertical: 'middle', wrapText: true, ...cell.alignment };
  }));
  ws.getRow(1).font = { bold: true };
}

function vertical(wb, s) {
  const ws = wb.addWorksheet('세로 편제표');
  ws.addRow(['구분', '교과(군)', '과목', '유형', '기준학점', '운영학점', ...SEMS]);
  const bold = (row, bg = 'FFF3F3F3') => { row.font = { bold: true }; row.eachCell({ includeEmpty: true }, (c) => { c.fill = fill(bg); }); };
  const mergeCat = (rows) => { // 같은 교과(군)끼리 B칸 합치기
    let start = 0;
    rows.forEach((r, i) => {
      if (i === rows.length - 1 || rows[i + 1].cat !== r.cat) {
        if (i > start) ws.mergeCells(rows[start].no, 2, r.no, 2);
        start = i + 1;
      }
    });
  };
  const schoolStart = 2;
  const cats = [...new Set(s.school.map((x) => x.category))];
  for (const cat of cats) {
    const list = s.school.filter((x) => x.category === cat);
    const rows = list.map((x) => ({ cat, no: ws.addRow(['학교 지정', cat, x.name + (x.note ? ` (${x.note})` : ''), x.type, x.base ?? null, x.credit, ...x.sems.map(blank)]).number }));
    mergeCat(rows);
    bold(ws.addRow(['학교 지정', `${cat} 소계`, null, null, null, add(list.map((x) => x.credit)), ...semSum(list).map(blank)]));
    ws.mergeCells(ws.rowCount, 2, ws.rowCount, 5);
  }
  if (ws.rowCount >= schoolStart) ws.mergeCells(schoolStart, 1, ws.rowCount, 1);
  bold(ws.addRow(['학교 지정 소계', null, null, null, null, add(s.school.map((x) => x.credit)), ...semSum(s.school).map(blank)]));
  ws.mergeCells(ws.rowCount, 1, ws.rowCount, 5);

  const groupStart = ws.rowCount + 1;
  s.groups.forEach((g, gi) => {
    const rows = g.subjects.map((x) => ({ cat: x.category, no: ws.addRow(['학생 선택', x.category, x.name + (x.note ? ` (${x.note})` : ''), x.type, x.base ?? null, x.credit]).number }));
    if (!rows.length) return;
    mergeCat(rows);
    if (g.sem != null) { // 같은 그룹 과목들의 그 학기 칸 하나를 세로로 합쳐 '택n / 학점' (화면 보기와 같음)
      const col = 7 + g.sem;
      ws.getCell(rows[0].no, col).value = `${g.name}\n${pick(g)}\n${g.credits}`;
      ws.mergeCells(rows[0].no, col, rows.at(-1).no, col);
      const cell = ws.getCell(rows[0].no, col);
      cell.fill = fill(SOFT[gi % SOFT.length]);
      cell.font = { bold: true };
      cell.alignment = { horizontal: 'center' };
    }
  });
  if (ws.rowCount >= groupStart) ws.mergeCells(groupStart, 1, ws.rowCount, 1);
  if (s.groups.length) {
    const groupSems = SEMS.map((_, i) => add(s.groups.filter((g) => g.sem === i).map((g) => g.credits)));
    bold(ws.addRow(['학생 선택 소계', null, null, null, null, add(s.groups.map((g) => g.credits)), ...groupSems.map(blank)]));
    ws.mergeCells(ws.rowCount, 1, ws.rowCount, 5);
  }
  const cca = add(s.ccaTotals);
  for (const [k, total, list] of [['교과 계', s.total, s.totals], ['창체', cca, s.ccaTotals], ['총', s.total + cca, s.totals.map((n, i) => n + s.ccaTotals[i])]]) {
    bold(ws.addRow([k, null, null, null, null, total, ...list]));
    ws.mergeCells(ws.rowCount, 1, ws.rowCount, 5);
  }
  finish(ws, [12, 18, 24, 10, 9, 9, 8, 8, 8, 8, 8, 8]);
}

function horizontal(wb, s) {
  const ws = wb.addWorksheet('가로 편제표');
  ws.addRow(['구분', ...SEMS]);
  ws.addRow(['학교 지정', ...SEMS.map((_, i) => s.school.filter((x) => x.sems[i] > 0).map((x) => `${x.name} ${x.sems[i]}`).join('\n'))]);
  ws.addRow(['학생 선택', ...SEMS.map((_, i) => s.groups.filter((g) => g.sem === i)
    .map((g) => `${g.name} ${pick(g)} (${g.credits})\n${g.subjects.map(x=>x.name+' '+(x.credit ?? '–')).join('\n')}`).join('\n\n'))]);
  const groupSems = SEMS.map((_, i) => add(s.groups.filter((g) => g.sem === i).map((g) => g.credits)));
  const cca = s.ccaTotals;
  for (const [k, list] of [['학교 지정 소계', semSum(s.school)], ['학생 선택 소계', groupSems], ['교과 계', s.totals], ['창체', cca], ['총', s.totals.map((n, i) => n + cca[i])]]) {
    const row = ws.addRow([k, ...list]);
    row.font = { bold: true };
  }
  ws.addRow([`총 교과 이수 학점 ${s.total} · 창체 ${add(cca)} · 총 ${s.total + add(cca)}`]);
  ws.mergeCells(ws.rowCount, 1, ws.rowCount, 7);
  finish(ws, [14, 22, 22, 22, 22, 22, 22]);
  [2, 3].forEach((r) => { ws.getRow(r).alignment = { vertical: 'top', wrapText: true }; });
}

const LABEL = { ok: '충족', guide: '지도 필요', fail: '미충족', info: '참고', memo: '직접 확인' };
function checkSheet(wb, cur, s, now, school) {
  const ws = wb.addWorksheet('점검표');
  ws.addRow(['번호', '항목', '결과', '내용']);
  for (const i of checkCurriculum(cur)) {
    ws.addRow([i.no, i.title, LABEL[i.status], i.detail]);
    if (i.rows && i.no === '21') i.rows.slice(1).forEach(([a, need, got, st]) => ws.addRow(['', `  ${a} (필수 ${need})`, LABEL[st], `학생 학점 ${got}`]));
  }
  ws.addRow([]);
  ws.addRow(['점검 학교', school ?? '', '점검 일시', now.toLocaleString('ko-KR')]);
  ws.addRow(['점검자', '', '입학년도', `${s.entryYear}학년도`]);
  finish(ws, [8, 44, 12, 60]);
}

async function writeSubmission(cur, file, now = new Date(), school = '') {
  const s = curriculumSummary(cur);
  const wb = new ExcelJS.Workbook();
  vertical(wb, s);
  horizontal(wb, s);
  checkSheet(wb, cur, s, now, school);
  await wb.xlsx.writeFile(file);
}

// 시수취합용: 과목·학기마다 한 줄. 학교 지정 과목의 개설반수가 비면 학급수, 담당과목이 비면 교과(군).
// 수업시기 = 그 학기를 실제로 가르치는 학년도·학기 (입학년도 + 학년 - 1)
function hoursRows(cur) {
  const s = curriculumSummary(cur);
  const when = (i) => `${s.entryYear + Math.floor(i / 2)}학년도 ${(i % 2) + 1}학기`;
  const rows = [];
  SEMS.forEach((sem, i) => {
    for (const x of s.school.filter((y) => y.sems[i] > 0)) {
      rows.push([s.entryYear, sem, x.type, x.name, x.sems[i], '지정', x.auto_classes ?? null, x.dept || x.category, when(i), x.category, null]);
    }
    for (const g of s.groups.filter((y) => y.sem === i)) {
      for (const x of g.subjects) rows.push([s.entryYear, sem, x.type, x.name, x.credit, '선택', x.classes ?? null, x.dept || x.category, when(i), x.category, `${g.name} ${pick(g)}`]);
    }
  });
  return rows;
}

async function writeHours(cur, file) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('시수취합');
  ws.addRow(['입학년도', '학기', '유형', '과목', '학점', '지정여부', '개설반수', '담당과목', '수업시기', '교과(군)', '택수']);
  hoursRows(cur).forEach((r) => ws.addRow(r));
  finish(ws, [9, 7, 10, 24, 6, 8, 8, 14, 18, 18, 18]);
  await wb.xlsx.writeFile(file);
}

function viewSheet(s, kind) {
  const wb = new ExcelJS.Workbook();
  if (kind === 'vertical') vertical(wb, s);
  else if (kind === 'horizontal') horizontal(wb, s);
  else if (kind === 'student') {
    const ws = wb.addWorksheet('학생용 편제표');
    ws.addRow(['학기', '학교 지정', '학생 선택', '교과 학점']);
    const subject = (x, credit) => `[${x.category}] ${x.name} ${credit}`;
    SEMS.forEach((sem, i) => {
      const required = s.school.filter(x => x.sems[i] > 0).map(x => subject(x, x.sems[i]));
      const choices = s.groups.filter(g => g.sem === i).map(g =>
        [`${g.name} · ${pick(g)} · ${g.credits}학점`, ...g.subjects.map(x => subject(x, x.credit))].join('\n'));
      ws.addRow([sem, required.join('\n'), choices.join('\n\n'), s.totals[i]]);
    });
    const cca = add(s.ccaTotals);
    ws.addRow([`교과 ${s.total} · 창체 ${cca} · 총 ${s.total + cca}학점`]);
    ws.mergeCells(ws.rowCount, 1, ws.rowCount, 4);
  } else throw new Error('편제표 종류를 확인해 주세요.');
  return wb.worksheets[0];
}

module.exports = { writeSubmission, writeHours, hoursRows, viewSheet };

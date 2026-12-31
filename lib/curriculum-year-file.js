// 편제표 학년도 보기 저장 (사용자 2026-12-31, 피그마 635:24967): 엑셀은 학년마다 시트, PDF는 A4 가로 한 장에 세 학년
const { Workbook } = require('exceljs');
const { escape } = require('./curriculum-print');

const pick = (g) => `택${g.min === g.max ? g.min : `${g.min}~${g.max}`} ${g.credits}`;
// 한 학년 표: [구분, 그룹, 과목, 학기1, 학기2]. 선택 그룹은 첫 과목 줄의 그 학기 칸에 '택n 학점'
function rows(g) {
  const out = g.school.map((x, i) => [i ? '' : '학교 지정', '', x.name + (x.note ? ` *${x.note}` : ''), ...x.credits.map((n) => n || '')]);
  g.groups.forEach((gr, gi) => gr.subjects.forEach((name, k) => out.push([gi || k ? '' : '학생 선택', k ? '' : gr.name.replace(/^[123]-[12]\s*/, ''), name,
    ...[0, 1].map((h) => (k === 0 && h === gr.half ? pick(gr) : ''))])));
  return out;
}
const title = (y, g) => `${y.schoolYear}학년도 ${g.grade}학년 (${g.entryYear}학년도 입학)`;

function xlsx(y) {
  const wb = new Workbook();
  const line = { style: 'thin', color: { argb: 'FFBFBFBF' } };
  for (const g of y.grades.filter((x) => x.found)) {
    const ws = wb.addWorksheet(`${g.grade}학년`, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [10, 10, 24, 7, 7].map((width) => ({ width }));
    ws.addRow([title(y, g)]).font = { name: '맑은 고딕', size: 12, bold: true };
    ws.mergeCells(1, 1, 1, 5);
    const head = ws.addRow(['구분', '그룹', '과목', ...g.sems]);
    rows(g).forEach((r) => ws.addRow(r));
    const sum = ws.addRow(['합계', '', '', ...g.totals]);
    for (let r = head.number; r <= sum.number; r++) ws.getRow(r).eachCell({ includeEmpty: true }, (c, n) => {
      c.border = { top: line, left: line, bottom: line, right: line };
      c.font = { name: '맑은 고딕', size: 10, bold: r === head.number || r === sum.number };
      c.alignment = { horizontal: n >= 4 ? 'center' : 'left', vertical: 'middle', wrapText: true };
      if (r === head.number || r === sum.number) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F3F3' } };
    });
  }
  return wb;
}

function html(y, school) {
  const card = (g) => `<section><h2>${escape(g.grade + '학년')}<small>${escape(g.entryYear + '학년도 입학')}</small></h2>
    <table><colgroup><col style="width:14%"><col style="width:14%"><col><col style="width:11%"><col style="width:11%"></colgroup>
    <thead><tr>${['구분', '그룹', '과목', ...g.sems].map((h) => `<th>${escape(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows(g).map((r) => `<tr>${r.map((v, i) => `<td class="${i < 3 ? 'text' : ''}">${escape(String(v))}</td>`).join('')}</tr>`).join('')}
    <tr class="sum"><td colspan="3" class="text">합계</td>${g.totals.map((n) => `<td>${n}</td>`).join('')}</tr></tbody></table></section>`;
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <style>@page{size:A4 landscape;margin:10mm}
  body{font:7.5pt/1.35 "Malgun Gothic",sans-serif;color:#172741;margin:0;print-color-adjust:exact}
  header{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6pt;color:#536782}
  h1{font-size:13pt;margin:0;color:#162d53} main{display:flex;gap:8pt;align-items:flex-start} section{flex:1;min-width:0}
  h2{font-size:10pt;margin:0 0 3pt} small{font-weight:normal;color:#707070;margin-left:4pt;font-size:7.5pt}
  table{width:100%;table-layout:fixed;border-collapse:collapse}
  th,td{border:.5pt solid #c2ccdb;padding:1.5pt 2pt;text-align:center;overflow-wrap:anywhere}
  th{background:#e0eaff;color:#1a3973} .text{text-align:left} .sum{background:#eff3f8;font-weight:bold}
  </style><header><h1>${escape(y.schoolYear + '학년도 편제표')}</h1><span>${escape(school || '')}</span></header>
  <main>${y.grades.filter((g) => g.found).map(card).join('')}</main></html>`;
}

async function pdf(y, school) {
  const { BrowserWindow } = require('electron');
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, nodeIntegration: false } });
  try {
    await win.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(html(y, school)).toString('base64'));
    return await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
  } finally { win.destroy(); }
}
module.exports = { rows, xlsx, html, pdf };

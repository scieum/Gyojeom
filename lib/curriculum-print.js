const { curriculumSummary } = require('./curriculum');
const { viewSheet } = require('./curriculum-export');

const names = { vertical: '세로', horizontal: '가로', student: '학생용' };
// HWPUNIT, A4 사방 12mm 안쪽. PDF도 같은 열 비율을 쓴다.
const widths = {
  vertical: [4100, 5600, 9300, 4000, 3700, 3700, ...Array(6).fill(3700)],
  horizontal: [9600, ...Array(6).fill(11200)],
  student: [5600, 18300, 22600, 5800],
};
const sum = list => list.reduce((a, b) => a + b, 0);
const escape = value => String(value).toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// 긴 학기 목록은 여러 행으로 나눠 다음 쪽에서도 학기와 구분을 읽을 수 있게 한다.
function layout(cur, kind) {
  const s = curriculumSummary(cur);
  const sheet = viewSheet(s, kind);
  const cols = widths[kind];
  const rows = [];
  sheet.eachRow((row, n) => {
    const header = n === 1;
    const total = !header && (row.font?.bold || n === sheet.rowCount);
    const cells = [];
    for (let c = 0; c < cols.length;) {
      const cell = row.getCell(c + 1);
      let span = 1;
      while (c + span < cols.length && row.getCell(c + span + 1).master === cell.master) span++;
      const width = sum(cols.slice(c, c + span));
      const lines = cell.text.split(/\r?\n/);
      if (kind === 'vertical' && c >= 6 && lines.length === 3 && lines[1].startsWith('택')) {
        // 학기는 열 머리글에 이미 있어 선택군 이름을 짧게 표시한다.
        lines[0] = lines[0].replace(/^[123]-[12]\s*/, '') || lines[0];
      }
      cells.push({ c, width, span, lines });
      c += span;
    }
    const limit = kind === 'vertical' ? Infinity : 8;
    const parts = Math.max(1, ...cells.map(x => Math.ceil(x.lines.length / limit)));
    for (let part = 0; part < parts; part++) {
      let height = 1700;
      const chunk = cells.map(({ lines, ...cell }) => {
        const text = part === 0 ? lines.slice(0, limit).join('\n') : cell.c === 0 ? lines[0] + ' (계속)' : lines.slice(part * limit, (part + 1) * limit).join('\n');
        const count = text.split('\n').reduce((v, line) => v + Math.max(1, Math.ceil(
          sum(Array.from(line, ch => ch.charCodeAt(0) < 128 ? 420 : 800)) / (cell.width - 400))), 0);
        height = Math.max(height, 350 + count * 1250);
        return { ...cell, text };
      });
      rows.push({ header, total, cells: chunk, height });
    }
  });
  return { title: `${s.entryYear}학년도 입학 교육과정 편제표 (${names[kind]})`, rows, cols, width: sum(cols) };
}

function html(cur, kind, school) {
  const { rows, title, cols, width } = layout(cur, kind);
  const tr = ({ header, total, cells }) => `<tr class="${total ? 'sum' : ''}">${cells.map(cell => {
    const tag = header ? 'th' : 'td';
    return `<${tag} colspan="${cell.span}" class="${!total && !header && cell.width > 9000 && cell.c ? 'text' : ''}">${escape(cell.text)}</${tag}>`;
  }).join('')}</tr>`;
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <style>@page{size:A4 ${kind === 'horizontal' ? 'landscape' : 'portrait'};margin:14mm 12mm 16mm}
  body{font:9pt/1.5 "Malgun Gothic",sans-serif;color:#172741;margin:0;print-color-adjust:exact}
  header{display:flex;align-items:baseline;justify-content:space-between;gap:12pt;margin-bottom:12pt;color:#536782}
  h1{font-size:16pt;margin:0;color:#162d53;letter-spacing:-.5pt}
  table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:${kind === 'vertical' ? 8 : 9}pt}
  th,td{border:.5pt solid #c2ccdb;padding:3pt 2pt;white-space:pre-line;overflow-wrap:anywhere;text-align:center}
  th{background:#e0eaff;color:#1a3973;border-top:1.4pt solid #34578e;padding:5pt 1pt}
  tr{break-inside:avoid} thead{display:table-header-group}
  .text{text-align:left;padding-left:5pt} .sum{background:#eff3f8;font-weight:bold}
  tbody tr:last-child{background:#dae7ff;color:#173969;font-weight:bold}
  </style><header><h1>${escape(title)}</h1><span>${escape(school || '')}</span></header>
  <table><colgroup>${cols.map(w => `<col style="width:${w / width * 100}%">`).join('')}</colgroup>
  <thead>${tr(rows[0])}</thead><tbody>${rows.slice(1).map(tr).join('')}</tbody></table></html>`;
}

async function pdf(cur, kind, school) {
  const { BrowserWindow } = require('electron');
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, nodeIntegration: false } });
  try {
    await win.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(html(cur, kind, school)).toString('base64'));
    return await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
      headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:9px;color:#516480;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  } finally { win.destroy(); }
}
module.exports = { layout, names, escape, html, pdf };

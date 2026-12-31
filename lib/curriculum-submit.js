// 검토용 엑셀 (사용자 2026-12-31): 학교에서 쓰던 '교육과정 편제 및 점검 프로그램' 매크로의 세 시트 모양을 따른다.
// 교육과정편제표(세로) · 교육과정편제표(가로) · 교육과정편성점검표. 세로·가로 PDF도 이 두 시트를 그대로 그린다 (curriculum-print).
const ExcelJS = require('exceljs');
const { SEMS, curriculumSummary, checkCurriculum, areaOf } = require('./curriculum');

const FONT = '맑은 고딕';
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const box = (argb) => { const l = { style: 'thin', color: { argb } }; return { top: l, left: l, bottom: l, right: l }; };
const font = (size, more = {}) => ({ name: FONT, size, ...more });
const color = (argb) => ({ color: { argb } });
const center = { horizontal: 'center', vertical: 'middle', wrapText: true };
const add = (list) => list.reduce((a, n) => a + n, 0);
const short = (type) => String(type ?? '').replace(/(과목|선택)$/, ''); // 공통과목 → 공통, 진로선택 → 진로
const pick = (g) => `택${g.min === g.max ? g.min : `${g.min}~${g.max}`}`;
const cross = (x) => String(x.note ?? '').includes('교차');
// 교차 과목은 그 학기 학점을 반으로 센다 (화면 보기·S20과 같은 규칙)
const semSum = (list) => SEMS.map((_, i) => add(list.map((x) => x.sems[i] * (cross(x) ? 0.5 : 1))));
const GROUP = ['FF61C8B3', 'FFF0E6DA', 'FFBDBF72', 'FFFA9A84'];
const term = (i) => `${Math.floor(i / 2) + 1}학년 ${(i % 2) + 1}학기`;

function paint(ws, r1, c1, r2, c2, style) {
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) Object.assign(ws.getCell(r, c), style);
}
function put(ws, r, c, value, style, r2 = r, c2 = c) {
  if (r2 > r || c2 > c) ws.mergeCells(r, c, r2, c2);
  ws.getCell(r, c).value = value;
  paint(ws, r, c, r2, c2, style);
}
// 이어진 줄에서 같은 값끼리 한 칸으로 합친다. value가 있으면 합친 줄 목록으로 칸 값을 정한다
function mergeRuns(ws, rows, col, keyOf, value) {
  for (let i = 0; i < rows.length;) {
    let j = i;
    while (j + 1 < rows.length && rows[j + 1].r === rows[j].r + 1 && keyOf(rows[j + 1].x) === keyOf(rows[i].x)) j++;
    if (j > i) ws.mergeCells(rows[i].r, col, rows[j].r, col);
    if (value) ws.getCell(rows[i].r, col).value = value(rows.slice(i, j + 1).map((v) => v.x));
    i = j + 1;
  }
}

function vertical(wb, s, school) {
  const ws = wb.addWorksheet('교육과정편제표', { views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
  ws.columns = [2, 9.6, 19.6, 9.6, 25.75, 5.6, 5.6, ...SEMS.map(() => 7.6), 8.6, 8.6].map((width) => ({ width }));
  const base = { font: font(11), alignment: center, border: box('FFD9D9D9') };
  const band = (argb, white = false) => ({ ...base, fill: fill(argb), font: font(11, white ? color('FFFFFFFF') : {}) });
  const head = band('FF0B3041', true);
  const grey = { ...base, font: font(11, color('FFAAAAAA')) };

  put(ws, 2, 2, `${school ? `${school} ` : ''}${s.entryYear}학년도 입학생 교육과정 편제표`, { font: font(14, { bold: true }), alignment: { vertical: 'middle' } }, 3, 11);
  put(ws, 5, 2, '구분', head, 6, 2);
  put(ws, 5, 3, '교과(군)', head, 6, 3);
  put(ws, 5, 4, '과목', head, 5, 5);
  put(ws, 6, 4, '유형', head);
  put(ws, 6, 5, '과목명', head);
  put(ws, 5, 6, '기준\n학점', head, 6, 6);
  put(ws, 5, 7, '운영\n학점', head, 6, 7);
  for (let g = 0; g < 3; g++) {
    put(ws, 5, 8 + g * 2, `${g + 1}학년`, head, 5, 9 + g * 2);
    put(ws, 6, 8 + g * 2, '1학기', head);
    put(ws, 6, 9 + g * 2, '2학기', head);
  }
  put(ws, 5, 14, '이수\n학점', head, 6, 14);
  put(ws, 5, 15, '필수\n학점', head, 6, 15);

  let r = 7;
  const subject = (x, label, sems = true) => {
    [label, x.category, short(x.type), x.name].forEach((v, k) => put(ws, r, 2 + k, v, base));
    put(ws, r, 6, x.base ?? null, grey);
    put(ws, r, 7, x.credit, grey);
    SEMS.forEach((_, i) => {
      const n = sems ? x.sems[i] : 0;
      put(ws, r, 8 + i, n ? (cross(x) ? `교차 ${n}` : n) : null, n && cross(x) ? band('FFF2E8DB') : base);
    });
    put(ws, r, 14, null, base);
    put(ws, r, 15, null, base);
    return { x, r: r++ };
  };
  const total = (label, sems, sum, style, group) => {
    if (group) { put(ws, r, 2, group, base); put(ws, r, 3, label, style, r, 7); } else put(ws, r, 2, label, style, r, 7);
    SEMS.forEach((_, i) => put(ws, r, 8 + i, sems[i], style));
    put(ws, r, 14, sum, style);
    put(ws, r, 15, null, style);
    r++;
  };
  const soft = band('FFD9E1F2');
  const credits = (list) => add(list.map((x) => x.credit));

  const BASIC = ['국어', '수학', '영어'];
  const basic = s.school.filter((x) => BASIC.includes(x.category));
  const rest = s.school.filter((x) => !BASIC.includes(x.category));
  const schoolStart = r;
  const schoolRows = basic.map((x) => subject(x, '학교지정'));
  if (basic.length) total('기초 소계', semSum(basic), credits(basic), soft, '학교지정');
  schoolRows.push(...rest.map((x) => subject(x, '학교지정')));
  if (s.school.length) {
    total('학교지정 소계', semSum(s.school), credits(s.school), soft, '학교지정');
    ws.mergeCells(schoolStart, 2, r - 1, 2);
  }
  mergeRuns(ws, schoolRows, 3, (x) => x.category);
  // 이수·필수 학점은 필수 이수 학점을 세는 칸(한국사 따로, 생활·교양 묶음)마다
  const area = (x) => areaOf(x) ?? `-${x.category}`;
  mergeRuns(ws, schoolRows, 14, area, (list) => (areaOf(list[0]) ? credits(list) : null));
  mergeRuns(ws, schoolRows, 15, area, (list) => s.standards.required[areaOf(list[0])] ?? null);

  const groupStart = r;
  s.groups.forEach((g, gi) => {
    const rows = g.subjects.map((x) => subject(x, '학생선택', false));
    if (!rows.length) return;
    mergeRuns(ws, rows, 3, (x) => x.category);
    if (g.sem == null) return;
    const c = 8 + g.sem, last = rows.at(-1).r;
    put(ws, rows[0].r, c, `${pick(g)}\n${g.credits}학점`, band(GROUP[gi % GROUP.length]), last, c);
  });
  if (s.groups.length) {
    total('학생선택 소계', SEMS.map((_, i) => add(s.groups.filter((g) => g.sem === i).map((g) => g.credits))),
      add(s.groups.map((g) => g.credits)), soft, '학생선택');
    if (r - 1 > groupStart) ws.mergeCells(groupStart, 2, r - 1, 2);
  }
  const cca = add(s.ccaTotals);
  total('교과 합계', s.totals, s.total, band('FF44B3E1', true));
  total('창체 합계', s.ccaTotals, cca, base);
  total('총 합계', s.totals.map((n, i) => n + s.ccaTotals[i]), s.total + cca, band('FF2B333E', true));
  for (let k = 7; k < r; k++) ws.getRow(k).height = 17.1;
}

function horizontal(wb, s, school) {
  const ws = wb.addWorksheet('교육과정편제표(가로)', { views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
  ws.columns = SEMS.flatMap(() => [1.6, 5.6, 5.6, 17.6, 5.6]).map((width) => ({ width }));
  const col = (i) => 2 + i * 5; // 학기 카드의 첫 칸(교과군)
  const ink = (size, argb, bold = false) => font(size, { bold, ...color(argb) });
  const card = { fill: fill('FFFFFFFF'), alignment: center, border: box('FFEAEDF4') };
  const cell = { ...card, font: ink(9, 'FF283042') };
  const label = (on) => ({ ...card, font: ink(9, on ? 'FF303844' : 'FFB4B4B4', true) });
  const strip = { fill: fill('FFF4F1EB'), alignment: center, border: box('FFE5E0D8'), font: ink(9, 'FF404858', true) };
  const section = { fill: fill('FFF1EFEA'), alignment: { vertical: 'middle' }, font: ink(9, 'FF404858', true) };
  const catName = (cat) => cat.replace(/\(.*\)$/, ''); // 사회(역사/도덕 포함) → 사회

  put(ws, 1, 2, school || '', { font: ink(10, 'FF828A9A', true) }, 1, 11);
  put(ws, 2, 2, `${s.entryYear}학년도 입학생 교육과정 편제표`, { font: ink(20, 'FF1C202C', true), alignment: { vertical: 'middle' } }, 3, 17);
  const choice = add(s.groups.map((g) => g.credits));
  [['학교지정 과목', s.total - choice], ['학생선택 과목', choice], ['총 교과 이수', s.total]].forEach(([k, n], i) => {
    put(ws, 2, 19 + i * 5, { richText: [{ text: `${k}\n`, font: ink(8, 'FF404858') }, { text: String(n), font: ink(16, 'FF1C202C', true) }, { text: '학점', font: ink(8, 'FF404858') }] },
      { fill: fill('FFF4F1EB'), alignment: center, border: box('FFE5E0D8') }, 4, 19 + i * 5);
  });
  SEMS.forEach((_, i) => put(ws, 6, col(i), `${term(i)} (${s.entryYear + Math.floor(i / 2)}년)`, { fill: fill('FFFFFFFF'), alignment: center, font: ink(9, 'FF303844', true) }, 6, col(i) + 3));
  ws.getRow(6).height = 24;

  put(ws, 7, 2, '  ● 학교지정과목', section, 7, 4);
  ws.getRow(7).height = 21.95;
  SEMS.forEach((_, i) => ['교과군', '유형', '과목명', '학점'].forEach((v, k) =>
    put(ws, 9, col(i) + k, v, { fill: fill('FFF2EFE9'), alignment: center, border: box('FFE5E0D8'), font: ink(9, 'FF59554E', true) })));
  ws.getRow(9).height = 20.1;

  // 교과군마다 여섯 학기 카드의 줄을 맞춘다. 그 학기에 없는 교과군은 이름만 옅게
  let r = 10;
  for (const cat of new Set(s.school.map((x) => x.category))) {
    const lists = SEMS.map((_, i) => s.school.filter((x) => x.category === cat && x.sems[i] > 0));
    const n = Math.max(1, ...lists.map((l) => l.length));
    lists.forEach((list, i) => {
      put(ws, r, col(i), catName(cat), label(list.length > 0), r + n - 1, col(i));
      for (let k = 0; k < n; k++) {
        const x = list[k];
        put(ws, r + k, col(i) + 1, x ? short(x.type) : null, cell);
        put(ws, r + k, col(i) + 2, x?.name ?? null, cell);
        put(ws, r + k, col(i) + 3, x ? x.sems[i] : null, cell);
      }
    });
    for (let k = 0; k < n; k++) ws.getRow(r + k).height = 21.95;
    r += n;
  }
  const school2 = semSum(s.school);
  SEMS.forEach((_, i) => put(ws, r, col(i), `학교지정 소계 ${school2[i]}학점`, strip, r, col(i) + 3));
  ws.getRow(r).height = 20.1;
  ws.getRow(r + 1).height = 8.1;
  r += 2;

  if (s.groups.length) {
    put(ws, r, 2, '  ● 학생선택과목', section, r, 4);
    ws.getRow(r).height = 21.95;
    r += 2;
    const top = r;
    let end = r;
    SEMS.forEach((_, i) => {
      const groups = s.groups.filter((g) => g.sem === i);
      if (!groups.length) return;
      put(ws, top, col(i), `학생선택 소계 ${add(groups.map((g) => g.credits))}학점\n교과 합계 ${s.totals[i]}학점`, strip, top, col(i) + 3);
      let at = top + 1;
      groups.forEach((g, k) => {
        if (!g.subjects.length) return;
        const letter = g.name.match(/([A-Z])\s*그룹/)?.[1] ?? 'ABCDEFGH'[k];
        put(ws, at, col(i), `${letter}\n${pick(g)}`, label(true), at + g.subjects.length - 1, col(i));
        g.subjects.forEach((x, j) => {
          put(ws, at + j, col(i) + 1, short(x.type), cell);
          put(ws, at + j, col(i) + 2, x.name, cell);
          put(ws, at + j, col(i) + 3, x.credit, cell);
        });
        at += g.subjects.length;
      });
      end = Math.max(end, at);
    });
    ws.getRow(top).height = 30;
    for (let k = top + 1; k < end; k++) ws.getRow(k).height = 21.95;
    r = end;
  }
  // 매크로처럼 종이 전체를 옅은 베이지로
  for (let k = 1; k <= r; k++) for (let c = 1; c <= SEMS.length * 5 + 1; c++) {
    const x = ws.getCell(k, c);
    if (!x.fill) x.fill = fill('FFF9F8F5');
  }
}

const STATUS = {
  ok: ['충족', 'FF61C8B3', 'FFFFFFFF'], guide: ['지도 필요', 'FF9DC3E6', 'FFFFFFFF'], fail: ['미충족', 'FFF4877A', 'FFFFFFFF'],
  info: ['참고', 'FFF2F2F2', 'FF595959'], memo: ['직접 확인', 'FFF2F2F2', 'FF595959'],
};
function checkSheet(wb, cur, s, now, school) {
  const ws = wb.addWorksheet('교육과정편성점검표', { views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  // A 여백 · B 구분 · C 안쪽 여백 · D~M 표 10칸 · N 안쪽 여백
  ws.columns = [2, 11, 2, ...Array(10).fill(10.5), 2].map((width) => ({ width }));
  const D = 4, M = 13, EDGE = 'FFBFBFBF';
  const th = { font: font(10, { bold: true }), fill: fill('FFE7E6E6'), alignment: center, border: box(EDGE) };
  const td = { font: font(10, color('FF1F3FB4')), fill: fill('FFFFFFFF'), alignment: center, border: box(EDGE) };
  const badge = (st) => { const [, bg, fg] = STATUS[st]; return { ...td, fill: fill(bg), font: font(10, { bold: true, ...color(fg) }) }; };
  const items = new Map(checkCurriculum(cur).map((i) => [i.no, i]));
  const st = s.standards;

  put(ws, 2, 2, `[${st.kind ?? '일반고'}] ${s.entryYear}학년도 신입생 교육과정 편성(안) 점검표`, { font: font(16, { bold: true }), alignment: center }, 2, 14);
  ws.getRow(2).height = 30;
  put(ws, 3, 2, `${school ? `${school} · ` : ''}점검 ${now.toLocaleString('ko-KR')}`, { font: font(9, color('FF808080')), alignment: { horizontal: 'right' } }, 3, 14);
  put(ws, 5, 2, '구분', th);
  put(ws, 5, 3, '점검내용', th, 5, 14);
  ws.getRow(5).height = 24;
  let r = 6;

  const gap = (h = 8) => { ws.getRow(r).height = h; r++; };
  const question = (title, status) => {
    put(ws, r, D, `□ ${title}`, { font: font(10, { bold: true }), alignment: { vertical: 'middle', wrapText: true } }, r, status ? M - 2 : M);
    if (status) put(ws, r, M - 1, STATUS[status][0], badge(status), r, M);
    ws.getRow(r).height = 20;
    r++;
  };
  const note = (text) => {
    if (!text) return;
    put(ws, r, D, text, { font: font(9, color('FF808080')), alignment: { vertical: 'top', wrapText: true } }, r, M);
    ws.getRow(r).height = 14 * Math.max(1, Math.ceil(text.length / 70));
    r++;
  };
  const item = (no) => { const i = items.get(no); if (!i) return; question(i.title, i.status); note(i.detail); gap(); };
  // 한 줄을 [값, 차지할 칸 수, 모양] 목록으로 채운다
  const row = (cells, h = 20) => {
    let c = D;
    for (const [v, span, style] of cells) { put(ws, r, c, v, style, r, c + span - 1); c += span; }
    ws.getRow(r).height = h;
    r++;
  };
  const block = (label, draw) => {
    const start = r;
    gap(12);
    draw();
    gap(12);
    put(ws, start, 2, label, { font: font(10), alignment: center, border: box(EDGE) }, r - 1, 2);
    for (let k = start; k < r; k++) {
      Object.assign(ws.getCell(k, 3), { border: { ...ws.getCell(k, 3).border, left: box(EDGE).left } });
      Object.assign(ws.getCell(k, 14), { border: { ...ws.getCell(k, 14).border, right: box(EDGE).right } });
    }
    for (let c = 3; c <= 14; c++) {
      ws.getCell(r - 1, c).border = { ...ws.getCell(r - 1, c).border, bottom: box(EDGE).bottom };
    }
  };

  block('학기별\n이수학점\n점검', () => {
    const all = s.totals.map((n, i) => n + s.ccaTotals[i]);
    const hi = Math.max(...all), lo = Math.min(...all);
    row([['구분', 1, th], ...SEMS.map((_, i) => [term(i), 1, th]), ['학기별 편성 학점', 3, th]]);
    row([['교과', 1, th], ...s.totals.map((n) => [n, 1, td]), ['최대 편성 학점', 2, th], [hi, 1, td]]);
    row([['창체', 1, th], ...s.ccaTotals.map((n) => [n, 1, td]), ['최소 편성 학점', 2, th], [lo, 1, td]]);
    row([['소계', 1, th], ...all.map((n) => [n, 1, td]), ['최대 학점 - 최소 학점', 2, th], [hi - lo, 1, td]]);
    gap(14);
    const cca = add(s.ccaTotals);
    const need = [[`교과\n(${st.subject}학점 이상)`, s.total, st.subject], [`창의적 체험활동\n(${st.cca}학점 이상)`, cca, st.cca], [`총 이수 학점\n(${st.total}학점 이상)`, s.total + cca, st.total]];
    row([['구분', 1, th], ...need.map(([k]) => [k, 3, th])], 34);
    row([['학점수', 1, th], ...need.map(([, n]) => [n, 3, { ...td, font: font(10, { bold: true, ...color('FF1F3FB4') }) }])]);
    row([['충족여부', 1, th], ...need.map(([, n, min]) => { const ok = n >= min ? 'ok' : 'fail'; return [STATUS[ok][0], 3, badge(ok)]; })]);
  });

  block('과목별\n이수학점\n점검', () => {
    const areas = items.get('21');
    if (areas) {
      question(areas.title, areas.status);
      const list = areas.areas.slice(0, 9);
      const span = (x) => (x.lo === x.hi ? `${x.lo}` : `${x.lo}~${x.hi}`);
      row([['구분', 1, th], ...list.map((x) => [x.area, 1, th])]);
      row([['기준', 1, th], ...list.map((x) => [x.need, 1, { ...td, font: font(10, { bold: true }) }])]);
      row([['선택가능\n학점', 1, th], ...list.map((x) => [span(x), 1, td])], 30);
      row([['충족여부', 1, th], ...list.map((x) => [STATUS[x.status][0], 1, badge(x.status)])]);
      note(areas.detail);
      gap(14);
    }
    ['21b', '21c', '22', '23', '24', '25'].forEach(item);
    const kme = items.get('26');
    if (kme) {
      question(kme.title, kme.status);
      if (kme.range) {
        const [lo, hi] = kme.range;
        row([['구분', 1, th], ['국어·수학·영어 학점', 3, th], ['상한', 3, th], ['충족여부', 3, th]]);
        row([['학점', 1, th], [lo === hi ? `${lo}` : `${lo}~${hi}`, 3, td], [kme.limit, 3, td], [STATUS[kme.status][0], 3, badge(kme.status)]]);
      }
      note(kme.detail);
    }
  });

  block('교과별\n편제\n점검', () => ['27', '27b', '28', '29a', '29b', '29c', '29d'].forEach(item));
  gap(12);
  put(ws, r, 2, `점검 학교 ${school || ''}   ·   입학년도 ${s.entryYear}학년도   ·   점검자`, { font: font(10), alignment: { vertical: 'middle' } }, r, 14);
}

async function writeSubmission(cur, file, now = new Date(), school = '') {
  const s = curriculumSummary(cur);
  const wb = new ExcelJS.Workbook();
  vertical(wb, s, school);
  horizontal(wb, s, school);
  checkSheet(wb, cur, s, now, school);
  await wb.xlsx.writeFile(file);
}

module.exports = { writeSubmission, vertical, horizontal };

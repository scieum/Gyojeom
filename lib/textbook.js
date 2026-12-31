// 교과서 (사용자 2026-12-29, 피그마 401:20849 수령 안내 · 401:21242 수령 목록 · 401:21668 주문 뒤 바뀐 학생)
// 받는 과목 = 편제표 학교 지정(이 학년 두 학기) + 수강신청 선택 과목. 교과서가 없는 과목은 none에 두고 받을 권수에서 뺀다. 목록·확인서에는 '교과서 없음'으로 남긴다.
// 교과서를 주문한 때의 선택을 base에 복사해 두고, 그 뒤 수강신청이 바뀐 학생은 기본으로 주문 때 과목으로 받는다(use[학번]==='now'면 지금 과목).
const { Workbook } = require('exceljs');
const { curriculumSummary } = require('./curriculum');

const SCHOOL = '학교 지정';
const keyOf = (group, name) => `${group}|${name}`;
const nameOf = (key) => key.slice(key.indexOf('|') + 1);
const groupOf = (key) => key.slice(0, key.indexOf('|'));

// 학생별 선택 과목 key (수강신청 결과)
function picksOf(doc) {
  const sub = new Map(doc.subject.map((s) => [s.id, s]));
  const out = {};
  for (const e of doc.enrollment) {
    const s = sub.get(e.subject_id);
    if (s) (out[e.student_no] ??= []).push(keyOf(s.group, s.name));
  }
  return out;
}
const same = (a = [], b = []) => a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

function textbookView(doc, cur) {
  const t = doc.textbook ?? {};
  const none = new Set(t.none ?? []);
  const grade = Number(doc.work.grade);
  const sems = [(grade - 1) * 2, (grade - 1) * 2 + 1];
  const school = cur ? curriculumSummary(cur).school.filter((x) => sems.some((i) => x.sems[i] > 0)).map((x) => keyOf(SCHOOL, x.name)) : [];
  const now = picksOf(doc);
  const base = t.base?.picks ?? null;
  const use = t.use ?? {};
  const own = (s) => (base?.[s.student_no] && use[s.student_no] !== 'now' ? base[s.student_no] : now[s.student_no] ?? []);
  // 과목 순서: 학교 지정 → 수강신청 파일 순서. 주문 뒤 없어진 과목도 주문 때 고른 학생이 있으면 남긴다
  const keys = [...new Set([...school, ...doc.subject.map((s) => keyOf(s.group, s.name)), ...Object.values(base ?? {}).flat()])];
  const clsOf = (s) => s.new_class ?? Number(String(s.student_no).slice(1, 3));
  // ordered: 주문 때 과목으로 받지만 지금 신청에는 없는 과목 → 지금 그 묶음에서 듣는 과목 (확인서 ※ 표시, 피그마 408:22895)
  const ordered = (s) => own(s).filter((k) => !(now[s.student_no] ?? []).includes(k)).map((k) => ({ key: k, now: (now[s.student_no] ?? []).filter((x) => groupOf(x) === groupOf(k) && !own(s).includes(x)).map(nameOf) }));
  const students = doc.student.map((s) => ({ student_no: s.student_no, no: String(s.new_student_no ?? s.student_no), name: s.name, cls: clsOf(s), number: s.new_number ?? Number(String(s.student_no).slice(-2)), picks: [...school, ...own(s)], ordered: ordered(s) }))
    .sort((a, b) => a.cls - b.cls || a.no.localeCompare(b.no, 'ko', { numeric: true }));
  const subjects = keys.map((key) => ({ key, name: nameOf(key), group: groupOf(key), none: none.has(key), count: students.filter((s) => s.picks.includes(key)).length }))
    .filter((x) => x.count || groupOf(x.key) === SCHOOL);
  const changed = !base ? [] : doc.student.filter((s) => base[s.student_no] && !same(base[s.student_no], now[s.student_no])).map((s) => ({
    student_no: s.student_no, no: String(s.new_student_no ?? s.student_no), name: s.name,
    // 바뀐 과목만: 주문 때만 있던 과목 → 지금만 있는 과목 (피그마 401:21668 '물리학 → 화학')
    before: base[s.student_no].filter((k) => !(now[s.student_no] ?? []).includes(k)).map(nameOf), now: (now[s.student_no] ?? []).filter((k) => !base[s.student_no].includes(k)).map(nameOf), use: use[s.student_no] === 'now' ? 'now' : 'base',
  }));
  return { grade, year: doc.work.school_year, hasCurriculum: !!cur, subjects, students, classes: [...new Set(students.map((s) => s.cls))],
    base: t.base ? { at: t.base.at, label: t.base.label } : null, changed };
}

function setNone(doc, key, flag) {
  const t = (doc.textbook ??= {});
  t.none = [...new Set((t.none ?? []).filter((k) => k !== key).concat(flag ? [key] : []))];
}
// 주문 기준: from(지금 작업이나 그때 버전)의 학생별 선택을 복사한다. 학생별 '지금 과목으로'는 다시 정하게 비운다
function setBase(doc, from, label, at = new Date().toISOString()) {
  const t = (doc.textbook ??= {});
  t.base = { at, label, picks: picksOf(from) };
  t.use = {};
}
// 주문 때 수강신청 엑셀(수강신청 올리기와 같은 양식)로 기준 정하기. 학번은 올린 수강신청처럼 맞추고, 묶음 이름을 고친 과목은 고친 묶음으로 본다
function baseFromFile(doc, parsed, label) {
  const p = require('./student-ids').normalizeEnrollment(doc, parsed);
  const group = new Map(doc.subject.map((s) => [`${s.file_group ?? s.group}|${s.name}`, s.group]));
  const subject = p.subjects.map((s) => ({ ...s, group: group.get(`${s.group}|${s.name}`) ?? s.group }));
  setBase(doc, { subject, enrollment: p.enrollments }, label);
}
function setUse(doc, studentNo, value) {
  const t = (doc.textbook ??= {});
  t.use = { ...(t.use ?? {}) };
  if (value === 'now') t.use[studentNo] = 'now'; else delete t.use[studentNo];
}

const GRAY = 'FFE6E6E6', LINE = { style: 'thin', color: { argb: 'FFBFBFBF' } };
const box = (cell, head) => {
  cell.border = { top: LINE, left: LINE, bottom: LINE, right: LINE };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.font = { name: '맑은 고딕', size: 10, bold: !!head };
  if (head) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRAY } };
};
const classLabel = (v, cls) => `${v.grade}-${cls}`;
const books = (v) => v.subjects.filter((x) => !x.none);

// 반별 수령 목록 (사용자가 쓰던 양식): 전체 시트 + 반마다 시트. 1줄 묶음 머리(칸 합침), 2줄 순번·신학번·이름·과목수·과목, 3줄 합계, 학생마다 1
// 교과서 없는 과목은 열만 두고 1을 넣지 않으며 과목수·합계에서 뺀다 (사용자 2026-12-31, 피그마 632:24954)
function classBook(v) {
  const wb = new Workbook();
  const list = v.subjects, got = (s, x) => !x.none && s.picks.includes(x.key);
  const groups = [];
  for (const x of list) { if (groups.at(-1)?.name === x.group) groups.at(-1).span++; else groups.push({ name: x.group, span: 1 }); }
  const sheet = (name, students) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: 3, ySplit: 3 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [6, 9, 9, 6, ...list.map(() => 7)].map((width) => ({ width }));
    ws.addRow(['순번', '신학번', '이름', '과목수', ...groups.flatMap((g) => [g.name, ...Array(g.span - 1).fill(null)])]);
    ws.addRow(['순번', '신학번', '이름', '과목수', ...list.map((x) => (x.none ? x.name + '\n교과서 없음' : x.name))]);
    ws.addRow(['합계', null, null, students.reduce((n, s) => n + list.filter((x) => got(s, x)).length, 0), ...list.map((x) => (x.none ? '—' : students.filter((s) => got(s, x)).length))]);
    students.forEach((s, i) => ws.addRow([i + 1, Number(s.no) || s.no, s.name, list.filter((x) => got(s, x)).length, ...list.map((x) => (got(s, x) ? 1 : null))]));
    for (const c of [1, 2, 3, 4]) ws.mergeCells(1, c, 2, c);
    ws.mergeCells(3, 1, 3, 3);
    let col = 5;
    for (const g of groups) { if (g.span > 1) ws.mergeCells(1, col, 1, col + g.span - 1); col += g.span; }
    ws.getRow(2).height = 42;
    ws.eachRow((row, r) => row.eachCell({ includeEmpty: true }, (cell, c) => { if (c <= 4 + list.length) box(cell, r <= 3); if (r === 2 && list[c - 5]?.none) cell.font = { ...cell.font, color: { argb: 'FF8C8C8C' } }; }));
  };
  sheet('전체', v.students);
  for (const cls of v.classes) sheet(classLabel(v, cls), v.students.filter((s) => s.cls === cls));
  return wb;
}

// 학생별 수령 확인서 (피그마 408:22895): 반마다 시트, 학생 한 명씩(A4에 두 명, 사이에 자르는 선).
// 주문 뒤 바꾼 과목이라도 주문 때 과목으로 받는 과목은 ※와 노란 줄로 표시하고, 아래에 꼭 받아 가라는 설명을 붙인다
const YELLOW = 'FFFFF8E6', FONT = '맑은 고딕';
const solid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
function slipBook(v) {
  const wb = new Workbook();
  const list = books(v);
  for (const cls of v.classes) {
    // Excel의 '한 페이지에 맞춤'은 수동 쪽 나눔을 무시한다.
    const ws = wb.addWorksheet(classLabel(v, cls), { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: false, scale: 92, horizontalCentered: true, margins: { left: 0.6, right: 0.6, top: 0.6, bottom: 0.6, header: 0.2, footer: 0.2 } } });
    ws.columns = [7, 26, 26, 16, 9].map((width) => ({ width })); // 번호 · 과목(두 칸 합침) · 구분 · 받음
    const put = (values, merges = [], height) => { const r = ws.addRow(values); for (const [x, y] of merges) ws.mergeCells(r.number, x, r.number, y); if (height) r.height = height; return r; };
    const font = (cell, o = {}) => { cell.font = { name: FONT, size: 10, ...o }; };
    const slips = v.students.filter(s => s.cls === cls).map(s => {
      const mine = list.filter(x => s.picks.includes(x.key));
      // 신청했지만 교과서가 없는 과목도 보여 줘야 학생이 빠졌다고 오해하지 않는다 (사용자 2026-12-31, 피그마 632:25253)
      const without = v.subjects.filter(x => x.none && s.picks.includes(x.key));
      const note = mine.some(x => s.ordered.some(y => y.key === x.key));
      // A4 반 쪽에서 제목·학생 정보·서명·주문 변경 안내·교과서 없음 안내를 제외한 높이
      const compact = mine.length + without.length > 11;
      const available = 372 - (compact ? 112 : 152) - (note ? (compact ? 54 : 62) : 0) - (without.length ? (compact ? 46 : 54) : 0);
      const lines = mine.length + without.length;
      return { s, mine, without, lines, note, compact, available, short: lines * 14 <= available };
    });
    let second = false;
    slips.forEach(({s,mine,without,lines,note,compact,available,short}, i) => {
      const first = !second && short && slips[i+1]?.short;
      if (second) {
        const cut = put(['- - - - - - - - - - - - - - - - - - - - - - -  자르는 선  - - - - - - - - - - - - - - - - - - - - - - -'], [[1, 5]], 54);
        font(cut.getCell(1), { size: 8, color: { argb: 'FFADADAD' } });
        cut.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      }
      const rowHeight = Math.min(28, Math.floor((available + (first || second ? 0 : 400)) / Math.max(1,lines)));
      font(put([`${v.year}학년도 · ${v.grade}학년`], [[1, 3]], compact?14:16).getCell(1), { size: 9, color: { argb: 'FF707070' } });
      const count = {richText:[
        {text:'받을 교과서 ',font:{name:FONT,size:9,color:{argb:'FF707070'}}},
        {text:`${mine.length}권`,font:{name:FONT,size:13,bold:true,color:{argb:'FF364FC7'}}},
      ]};
      const title = put(['교과서 수령 확인서', null, null, count], [[1, 3], [4, 5]], compact?24:30);
      font(title.getCell(1), { size: compact?15:18, bold: true }); title.getCell(1).alignment = { vertical: 'middle' };
      title.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
      const label = put(['반 · 번호', null, s.no===s.student_no?'학번':'신학번', '이름'], [[1, 2], [4, 5]], compact?14:18);
      const value = put([`${cls}반 ${s.number}번`, null, Number(s.no) || s.no, s.name], [[1, 2], [4, 5]], compact?18:22);
      for (const [r, o] of [[label, { size: 8, color: { argb: 'FF707070' } }], [value, { size: 11, bold: true }]]) r.eachCell({ includeEmpty: true }, (c) => { font(c, o); c.fill = solid('FFF7F8FA'); c.alignment = { horizontal: 'left', vertical: r === label ? 'bottom' : 'top', indent: 1 }; });
      put([], [], compact?2:8);
      const head = put(['번호', '과목', null, '구분', '받음'], [[2, 3]], compact?18:22);
      head.eachCell({ includeEmpty: true }, (c, n) => { font(c, { size: 9, bold: true, color: { argb: 'FF505768' } }); c.border = { bottom: { style: 'medium', color: { argb: 'FF141414' } } }; c.alignment = { horizontal: n === 1 || n === 5 ? 'center' : 'left', vertical: 'middle' }; });
      mine.forEach((x, k) => {
        const o = s.ordered.find((y) => y.key === x.key);
        const subject = o ? { richText: [{ text: `※ ${x.name}  `, font: { name: FONT, size: 11, bold: true } }, { text: '주문 때 과목', font: { name: FONT, size: 9, bold: true, color: { argb: 'FFB35C00' } } }, ...(o.now.length ? [{ text: `  지금은 ${o.now.join('·')}`, font: { name: FONT, size: 9, color: { argb: 'FF8A6D3B' } } }] : [])] } : x.name;
        const r = put([k + 1, subject, null, x.group, '□'], [[2, 3]], Math.max(14,rowHeight));
        r.eachCell({ includeEmpty: true }, (c, n) => {
          if (!(o && n === 2)) font(c, n === 2 ? { size: rowHeight < 18 ? 9 : 11 } : { size: 9, color: { argb: n === 5 ? 'FFADADAD' : 'FF707070' } });
          c.border = { bottom: { style: 'thin', color: { argb: 'FFE6E6E6' } } };
          c.alignment = { horizontal: n === 1 || n === 5 ? 'center' : 'left', vertical: 'middle', shrinkToFit:true };
          if (o) c.fill = solid(YELLOW);
        });
      });
      for (const x of without) {
        const r = put(['', { richText: [{ text: `${x.name}  `, font: { name: FONT, size: 11, color: { argb: 'FF707070' } } }, { text: '교과서 없음', font: { name: FONT, size: 9, color: { argb: 'FFADADAD' } } }] }, null, x.group, '—'], [[2, 3]], Math.max(14, rowHeight));
        r.eachCell({ includeEmpty: true }, (c, n) => {
          if (n !== 2) font(c, { size: 9, color: { argb: n === 5 ? 'FFADADAD' : 'FF707070' } });
          c.border = { bottom: { style: 'thin', color: { argb: 'FFE6E6E6' } } };
          c.alignment = { horizontal: n === 1 || n === 5 ? 'center' : 'left', vertical: 'middle', shrinkToFit: true };
        });
      }
      if (without.length) {
        if (!compact) put([], [], 8);
        const info = put([{ richText: [{ text: '교과서 없음 과목은 받을 책이 없어요\n', font: { name: FONT, size: 10, bold: true, color: { argb: 'FF505768' } } }, { text: '신청한 과목이지만 학교에서 나눠 주는 교과서가 없는 과목이에요.\n수업은 그대로 들어요.', font: { name: FONT, size: 9, color: { argb: 'FF707070' } } }] }], [[1, 5]], 46);
        const c = info.getCell(1); c.fill = solid('FFF7F8FA'); c.alignment = { wrapText: true, vertical: 'middle', indent: 1 }; c.border = { left: { style: 'thick', color: { argb: 'FFC2C7D1' } } };
      }
      if (note) {
        if (!compact) put([], [], 8);
        const note = put([{ richText: [{ text: '※ 표시 과목은 꼭 받아 가세요\n', font: { name: FONT, size: 10, bold: true, color: { argb: 'FF7A4500' } } }, { text: '교과서를 주문한 뒤에 수강신청을 바꾼 과목이에요. 교과서는 주문할 때 신청한 과목으로 나왔어요.\n지금 듣는 과목이 아니어도 이 교과서를 꼭 받아 가야 해요.', font: { name: FONT, size: 9, color: { argb: 'FF7A4500' } } }] }], [[1, 5]], 54);
        const c = note.getCell(1); c.fill = solid(YELLOW); c.alignment = { wrapText: true, vertical: 'middle', indent: 1 }; c.border = { left: { style: 'thick', color: { argb: 'FFF59F00' } } };
      }
      put([], [], compact?4:12);
      const sign = put(['받은 날 ____________________      학생 서명 _______________________'], [[1, 5]], compact?18:24);
      font(sign.getCell(1), { size: 10, color: { argb: 'FF707070' } }); sign.getCell(1).alignment = { horizontal: 'right', vertical: 'bottom' };
      if (first) {
        const gap = available - rowHeight * lines;
        if (gap) put([], [], gap);
      } else if (i+1 < slips.length) sign.addPageBreak();
      second = Boolean(first);
    });
  }
  return wb;
}

module.exports = { textbookView, setNone, setBase, baseFromFile, setUse, classBook, slipBook, picksOf, SCHOOL };

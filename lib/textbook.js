// 교과서 (사용자 2026-12-29, 피그마 401:20849 수령 안내 · 401:21242 수령 목록 · 401:21668 주문 뒤 바뀐 학생)
// 받는 과목 = 편제표 학교 지정(이 학년 두 학기) + 수강신청 선택 과목. 교과서가 없는 과목은 none에 두고 모든 목록에서 뺀다.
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
  const students = doc.student.map((s) => ({ student_no: s.student_no, no: String(s.new_student_no ?? s.student_no), name: s.name, cls: clsOf(s), picks: [...school, ...own(s)] }))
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
function classBook(v) {
  const wb = new Workbook();
  const list = books(v);
  const groups = [];
  for (const x of list) { if (groups.at(-1)?.name === x.group) groups.at(-1).span++; else groups.push({ name: x.group, span: 1 }); }
  const sheet = (name, students) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: 3, ySplit: 3 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [6, 9, 9, 6, ...list.map(() => 7)].map((width) => ({ width }));
    ws.addRow(['순번', '신학번', '이름', '과목수', ...groups.flatMap((g) => [g.name, ...Array(g.span - 1).fill(null)])]);
    ws.addRow(['순번', '신학번', '이름', '과목수', ...list.map((x) => x.name)]);
    ws.addRow(['합계', null, null, students.reduce((n, s) => n + list.filter((x) => s.picks.includes(x.key)).length, 0), ...list.map((x) => students.filter((s) => s.picks.includes(x.key)).length)]);
    students.forEach((s, i) => ws.addRow([i + 1, Number(s.no) || s.no, s.name, list.filter((x) => s.picks.includes(x.key)).length, ...list.map((x) => (s.picks.includes(x.key) ? 1 : null))]));
    for (const c of [1, 2, 3, 4]) ws.mergeCells(1, c, 2, c);
    ws.mergeCells(3, 1, 3, 3);
    let col = 5;
    for (const g of groups) { if (g.span > 1) ws.mergeCells(1, col, 1, col + g.span - 1); col += g.span; }
    ws.getRow(2).height = 42;
    ws.eachRow((row, r) => row.eachCell({ includeEmpty: true }, (cell, c) => { if (c <= 4 + list.length) box(cell, r <= 3); }));
  };
  sheet('전체', v.students);
  for (const cls of v.classes) sheet(classLabel(v, cls), v.students.filter((s) => s.cls === cls));
  return wb;
}

// 학생별 수령 확인표: 반마다 시트, 학생 한 줄에 받을 교과서 · 권수 · 받은 날·서명
function slipBook(v) {
  const wb = new Workbook();
  const list = books(v);
  for (const cls of v.classes) {
    const ws = wb.addWorksheet(classLabel(v, cls), { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [6, 9, 9, 62, 6, 16].map((width) => ({ width }));
    const title = ws.addRow([`${v.year}학년도 ${classLabel(v, cls)} 교과서 수령 확인표`]);
    ws.mergeCells(1, 1, 1, 6);
    title.font = { name: '맑은 고딕', size: 14, bold: true };
    ws.addRow(['번호', '신학번', '이름', '받을 교과서', '권수', '받은 날 · 서명']);
    v.students.filter((s) => s.cls === cls).forEach((s, i) => {
      const mine = list.filter((x) => s.picks.includes(x.key)).map((x) => x.name);
      ws.addRow([i + 1, Number(s.no) || s.no, s.name, mine.join(', '), mine.length, null]).height = 30;
    });
    ws.eachRow((row, r) => { if (r > 1) row.eachCell({ includeEmpty: true }, (cell, c) => { if (c <= 6) { box(cell, r === 2); if (c === 4 && r > 2) cell.alignment = { ...cell.alignment, horizontal: 'left' }; } }); });
  }
  return wb;
}

module.exports = { textbookView, setNone, setBase, setUse, classBook, slipBook, picksOf, SCHOOL };

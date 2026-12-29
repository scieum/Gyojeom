// 수강신청 결과 엑셀 읽기 (slices S2, decisions 1번).
// 모양: 제목 줄에 학번·이름 등 학생 칸, 그 뒤로 과목마다 한 칸. 제목 줄 바로 위 줄에 '1학기 [택6]' 같은 선택 묶음.
// 학생 1명 = 1줄, 신청한 과목 칸에 1.
const { ParseError, readWorkbook } = require('./feedback');
const path = require('node:path');

const META = ['순번', '학번', '이름', '성별', '과정', '메모', '과목수', '번호', '학년', '반', '학반', '비고', '계열', '학점', '단위'];
const SUBJ = ['과목', '과목명', '선택과목', '신청과목', '선택과목명'];
const MARK = /^(1|o|○|◯|●|◎|v|√|✓|✔|☑|y|true|신청)$/i; // 신청했다는 표시 (학교마다 다름)
const norm = (s) => String(s ?? '').normalize('NFKC').replace(/\s/g, '');
// 학교·프로그램마다 머리글이 달라 같은 뜻을 한 이름으로 모은다 (사용자 2026-12-29: 성명/이름/name, 학점/단위 …)
const ALIAS = {
  학번: ['학번', '학생번호', 'studentid', 'studentno', 'id'],
  이름: ['이름', '성명', '학생명', '학생이름', '성함', 'name', 'studentname', 'fullname'],
  학년: ['학년', 'grade', 'year'],
  반: ['반', '학급', 'class', 'classroom', 'room', 'homeroom'],
  학반: ['학반', '학년반'],
  번호: ['번호', '출석번호', 'no', 'no.', 'number', 'num'],
  성별: ['성별', 'gender', 'sex'],
  순번: ['순번', '연번', '일련번호', 'seq'],
  학점: ['학점', '단위', '이수단위', 'credit', 'credits', 'unit', 'units'],
};
const ALIAS_OF = new Map(Object.entries(ALIAS).flatMap(([k, list]) => list.map((x) => [x, k])));
// '성명/단위'처럼 한 칸에 두 머리글이 있으면 앞의 것을 본다
const canon = (x) => { const s = norm(x).toLowerCase(); return ALIAS_OF.get(s) ?? ALIAS_OF.get(s.split('/')[0]) ?? (META.includes(s) ? s : null); };
const isName = (x) => canon(x) === '이름';
// 학생마다 고른 과목 수를 적은 칸 (과목이 아님)
const COUNT = new Set(['배정', '신청', '배정수', '신청수', '계', '총계', '합', 'total', 'sum', 'count']);

const text = (cell) => (cell == null ? '' : String(cell.text ?? '').trim());
const colName = (c) => {
  let s = '';
  for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

function parseGroup(label) {
  const sem = label.match(/([12])\s*학기/);
  const pick = label.match(/택\s*(\d+)/);
  return { group: label || '선택 묶음 없음', semester: sem ? Number(sem[1]) : null, pick: pick ? Number(pick[1]) : null };
}

async function readEnrollFile(filePath) {
  if (path.extname(filePath).toLowerCase() !== '.xlsx') {
    throw new ParseError('지금은 .xlsx 파일만 읽을 수 있어요. 수강신청 프로그램에서 엑셀(.xlsx)로 내려받아 주세요.');
  }
  const wb = await readWorkbook(filePath);
  // '학생과목선택 내역(3학년 2학기)' 양식(칸에 타임 글자 A~F, 오른쪽 배정·신청 수)은 그 양식대로, 나머지는 일반 양식으로 (사용자 2026-12-29)
  return require('./annual-enroll').parseSheet(wb.worksheets[0]);
}

function parseEnrollSheet(ws) {
  // L1: 칸 이름이 학교마다 달라 '학번(또는 학년·반·번호)과 이름이 함께 있는 줄'을 제목 줄로 찾는다
  const vals = (r) => { const row = ws.getRow(r); const out = []; for (let c = 1; c <= ws.columnCount; c++) out.push(norm(text(row.getCell(c)))); return out; };
  let headRow = null;
  for (let r = 1; r <= Math.min(ws.rowCount, 30); r++) {
    const v = vals(r).map(canon);
    const id = v.includes('학번') || (v.includes('번호') && (v.includes('반') || v.includes('학반')));
    if (id && v.includes('이름')) { headRow = r; break; }
  }
  if (!headRow) throw new ParseError('위쪽 30줄 안에서 "학번"(또는 학년·반·번호)과 "이름" 칸을 찾지 못했어요. 수강신청 결과 파일이 맞는지 확인해 주세요.');

  const head = ws.getRow(headRow);
  const groupRow = headRow > 1 ? ws.getRow(headRow - 1) : null;
  const cols = {};
  const cand = []; // 학생 칸 오른쪽의 과목 후보 칸
  const totals = [];
  let lastGroup = '';
  for (let c = 1; c <= ws.columnCount; c++) {
    let raw = text(head.getCell(c));
    const g = groupRow ? text(groupRow.getCell(c)) : '';
    // '과목명' 줄 아래에 '단위(학점)' 줄이 오는 양식: 머리 칸이 숫자면 윗줄이 과목 이름 (사용자 2026-12-29, 압핀 내보내기)
    const num = (s) => /^\d+(?:\.\d+)?$/.test(norm(s));
    const unitRow = num(raw) && g && !num(g) && !/학기|택\s*\d/.test(g);
    if (unitRow) raw = g;
    const name = norm(raw);
    const key = canon(name);
    if (unitRow) lastGroup = '';
    else if (g && !key && !num(g) && !canon(g)) lastGroup = g; // 학점·단위 숫자 줄이나 머리글 이름은 선택 묶음이 아니다
    if (!name) continue;
    const total = name.match(/^(?:제?([12])학기)?(?:선택|신청|수강신청|수강)?(?:과목수|과목개수|합계|개수)$/);
    if (total) {
      const semester = Number(total[1]) || parseGroup(g).semester;
      if (semester) totals.push({ col:c, semester });
      continue;
    }
    if (COUNT.has(name.toLowerCase())) continue;
    if (key) { cols[key] ??= c; continue; }
    if (!Object.keys(cols).length && !SUBJ.includes(name) && !['학기','묶음','선택군','선택묶음'].includes(name)) continue;
    cand.push({ col: c, raw, label: lastGroup });
  }
  if (!cols['학번'] && !(cols['번호'] && (cols['반'] || cols['학반']))) throw new ParseError('"학번" 칸이 없어요.');
  const idOf = (row) => {
    if (cols['학번']) return text(row.getCell(cols['학번']));
    const v = norm(text(row.getCell(cols['학반'] ?? cols['반'])));
    const room = v.match(/^([1-3])(?:학년|-)(\d{1,2})반?$/) ?? v.match(/^()(\d{1,2})반?$/); // '2-3', '2학년3반', '3', '3반'
    const grade = cols['학년'] ? norm(text(row.getCell(cols['학년']))).replace(/학년$/, '') : room?.[1] ?? '';
    const num = norm(text(row.getCell(cols['번호'])));
    if (!room || !/^\d{1,2}$/.test(num)) return '';
    return grade + room[2].padStart(2, '0') + num.padStart(2, '0');
  };
  const dataRows = [];
  for (let r = headRow + 1; r <= ws.rowCount; r++) { const no = idOf(ws.getRow(r)); if (/^\d+$/.test(no)) dataRows.push(r); }
  const cellsOf = (c) => dataRows.map((r) => norm(text(ws.getRow(r).getCell(c)))).filter((v) => v && v !== '0');
  const semOf = (s) => { const m = String(s ?? '').match(/([12])\s*학기/) ?? String(s ?? '').match(/^\s*([12])\s*$/); return m ? Number(m[1]) : null; };

  // 과목 칸 모양 셋: ① 과목마다 한 칸에 신청 표시(1·O·V…) ② 칸 안에 과목 이름(예: '1학기 선택1' 칸에 '물리학') ③ 한 줄에 학생-과목 한 쌍(과목·학기 칸)
  const subjects = [];
  const byKey = new Map();
  const subjectFor = (name, semester, label) => {
    if (semester && label && !parseGroup(label).semester) label = `${semester}학기 ${label}`;
    const k = `${label || semester || ''}|${name}`;
    if (!byKey.has(k)) {
      const s = { id: subjects.length + 1, name, ...parseGroup(label || (semester ? `${semester}학기` : '')) };
      if (semester && !s.semester) s.semester = semester;
      subjects.push(s);
      byKey.set(k, s);
    }
    return byKey.get(k);
  };
  const long = cand.find((x) => SUBJ.includes(norm(x.raw)));
  const semCol = cols['학기'] ?? cand.find((x) => norm(x.raw) === '학기')?.col;
  const grpCol = cand.find((x) => ['묶음', '선택군', '선택묶음'].includes(norm(x.raw)))?.col;
  const marks = [], lists = [];
  const isPick = (x, v) => MARK.test(v) || (x.letters && /^[a-z]$/i.test(v));
  if (!long) {
    for (const x of cand) {
      if (['학기', '묶음', '선택군', '선택묶음'].includes(norm(x.raw))) continue;
      const v = cellsOf(x.col);
      // 표시가 섞인 열은 잘못된 값도 줄·칸으로 알려 준다. 비어 있는 선택 순번은 과목이 아니다.
      const listHeader = /^(?:제?[12]학기)?(?:선택|신청|수강)(?:과목)?\d*$/.test(norm(x.raw));
      if (listHeader && !v.length) continue;
      // 타임 글자(A~F)로 신청을 적는 학교도 있다: 칸 값이 모두 영문 한 글자면 신청 표시
      if (v.length && v.every((s) => /^[a-z]$/i.test(s))) { x.letters = true; marks.push(x); }
      else if (v.some(s => MARK.test(s)) || v.every(s => /^\d+$/.test(s))) marks.push(x);
      else lists.push(x);
    }
    for (const x of marks) {
      const name = x.raw.replace(/^[[(]?\s*[12]\s*학기\s*[\])]?[\s_\-·:]*/, '').trim() || x.raw;
      x.subject = subjectFor(name, semOf(x.raw) ?? semOf(x.label), x.label);
    }
  }
  if (!long && marks.length + lists.length === 0) throw new ParseError(`${headRow}번째 줄의 학생 칸 오른쪽에 과목 칸이 없어요.`);

  // D4: 줄 오류에는 그 줄 앞뒤 두 줄을 붙여 화면에 '문제가 있는 곳'으로 보인다
  const rowError = (msg, r, bad, badValue) => {
    const context = [];
    for (let rr = Math.max(headRow + 1, r - 2); rr <= Math.min(ws.rowCount, r + 2); rr++) {
      const row = ws.getRow(rr);
      context.push({ row: rr, no: idOf(row), name: cols['이름'] ? text(row.getCell(cols['이름'])) : '',
        picks: marks.filter((x) => isPick(x, norm(text(row.getCell(x.col))))).map((x) => x.subject.name), bad: rr === r ? bad : null, badValue: rr === r ? badValue : null });
    }
    return Object.assign(new ParseError(msg), { context });
  };

  // 학생 줄 읽기
  const students = [];
  const enrollments = [];
  const picked = new Set();
  const seen = new Map();
  const declared = new Map();
  const add = (no, s) => { const k = `${no}|${s.id}`; if (!picked.has(k)) { picked.add(k); enrollments.push({ student_no: no, subject_id: s.id }); } };
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const no = idOf(row);
    if (!no) continue; // 빈 줄·합계 줄
    if (!/^\d+$/.test(no)) continue; // '합계' 같은 줄
    for (const {col,semester} of totals) {
      const value = norm(text(row.getCell(col))).replace(/과목$/, '');
      if (/^\d+$/.test(value)) declared.set(no+'|'+semester, Number(value));
    }
    if (seen.has(no) && !long) throw rowError(`${r}번째 줄: 학번 ${no}이(가) 두 번 나와요. ${seen.get(no)}번째 줄과 ${r}번째 줄을 비교해 중복을 고쳐 주세요.`, r, '학번');
    if (!seen.has(no)) {
      seen.set(no, r);
      students.push({
        student_no: no,
        name: cols['이름'] ? text(row.getCell(cols['이름'])) : '',
        gender: cols['성별'] ? text(row.getCell(cols['성별'])) : '',
        new_class: null, new_number: null, new_student_no: null,
      });
    }
    if (long) {
      const name = text(row.getCell(long.col));
      if (!name) continue;
      const label = grpCol ? text(row.getCell(grpCol)) : '';
      add(no, subjectFor(name, semOf(semCol ? text(row.getCell(semCol)) : '') ?? semOf(label), label));
      continue;
    }
    for (const x of marks) {
      const v = norm(text(row.getCell(x.col)));
      if (v === '' || v === '0') continue;
      if (!isPick(x, v)) throw rowError(`${r}번째 줄 ${colName(x.col)}칸(${x.subject.name}): "${v}"은(는) 읽을 수 없어요. 신청은 1(또는 O·V·√), 안 함은 빈칸이어야 해요.`, r, x.subject.name, v);
      add(no, x.subject);
    }
    for (const x of lists) {
      // 한 칸에 여러 과목을 쉼표 등으로 적은 학교도 있다
      for (const name of text(row.getCell(x.col)).split(/[,，/·\n]+/).map((s) => s.trim()).filter(Boolean)) add(no, subjectFor(name, semOf(x.raw) ?? semOf(x.label), x.label));
    }
  }
  if (students.length === 0) throw new ParseError('학생 줄이 하나도 없어요. 제목 줄 아래에 숫자로 된 학번(또는 반·번호)이 있는지 확인해 주세요.');
  if (subjects.length === 0) throw new ParseError(`${headRow}번째 줄의 학생 칸 오른쪽에 과목 칸이 없어요.`);
  inferPick(subjects, enrollments);
  const warnings = enrollWarnings(students, subjects, enrollments);
  const counts = new Map();
  for (const e of enrollments) {
    const key = e.student_no+'|'+subjects[e.subject_id-1].semester;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const [key, expected] of declared) {
    const [no, semester] = key.split('|');
    const actual = counts.get(key) ?? 0;
    if (actual !== expected) warnings.push(`${no}: ${semester}학기 과목 수는 ${expected}개로 적혀 있지만 과목은 ${actual}개 읽었어요.`);
  }

  return {
    students,
    subjects,
    enrollments,
    warnings,
  };
}

// '택N'이 파일에 없으면 학생들이 그 묶음(없으면 학기)에서 가장 많이 고른 과목 수로 정하고 묶음 이름에 붙인다
function inferPick(subjects, enrollments) {
  const per = new Map();
  for (const e of enrollments) {
    const s = subjects[e.subject_id - 1];
    if (s.pick == null) per.set(`${s.group}\t${e.student_no}`, (per.get(`${s.group}\t${e.student_no}`) ?? 0) + 1);
  }
  const freq = new Map();
  for (const [k, n] of per) { const g = k.split('\t')[0]; const f = freq.get(g) ?? new Map(); f.set(n, (f.get(n) ?? 0) + 1); freq.set(g, f); }
  for (const [g, f] of freq) {
    const pick = [...f].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    const label = g === '선택 묶음 없음' ? '선택 과목' : g;
    for (const s of subjects) if (s.group === g && s.pick == null) Object.assign(s, { group: `${label} [택${pick}]`, pick });
  }
}

// 경고: 묶음마다 고른 개수가 '택N'과 다른 학생
function enrollWarnings(students, subjects, enrollments) {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const n = new Map();
  for (const e of enrollments) {
    const key = `${e.student_no}|${subjectById.get(e.subject_id).group}`;
    n.set(key, (n.get(key) ?? 0) + 1);
  }
  const groups = [...new Map(subjects.map((s) => [s.group, s])).values()].filter((g) => g.pick != null);
  const out = [];
  for (const st of students) {
    for (const g of groups) {
      const k = n.get(`${st.student_no}|${g.group}`) ?? 0;
      if (k !== g.pick) out.push(`${st.student_no} ${st.name}: ${g.group}에서 ${k}과목을 골랐어요 (${g.pick}과목이어야 해요).`);
    }
  }
  return out;
}

// 작업 파일에 넣기. 진급반 정보(S3)는 같은 학번이면 이어 받고, 분반·배정은 이어 쓴다(S13).
function applyEnroll(doc, parsed, fileName) {
  parsed=require('./student-ids').normalizeEnrollment(doc,parsed);
  const prev = new Map(doc.student.map((s) => [s.student_no, s]));
  doc.student = parsed.students.map((s) => {
    const p = prev.get(s.student_no);
    return p ? { ...s, new_class: p.new_class, new_number: p.new_number, new_student_no: p.new_student_no } : s;
  });
  // S13: 다시 올려도 분반·시간 묶음·배정을 지우지 않는다. 과목은 '선택 묶음 + 이름'이 같으면 같은 과목으로 본다.
  // S18로 묶음을 고친 과목은 파일에 적힌 원래 묶음(file_group)으로 찾고, 고친 묶음을 그대로 이어 쓴다.
  const key = (s) => `${s.file_group ?? s.group}|${s.name}`;
  const newId = new Map(parsed.subjects.map((s) => [key(s), s.id]));
  for (const t of ["subject", "block_group", "section", "assignment"]) doc[t] ??= [];
  const remap = new Map(doc.subject.map((s) => [s.id, newId.get(key(s))])); // 옛 과목 번호 → 새 번호(없어진 과목은 undefined)
  for (const s of doc.subject) {
    const ps = parsed.subjects.find((p) => p.id === remap.get(s.id));
    if (ps && s.file_group != null) Object.assign(ps, { file_group: s.file_group, group: s.group, pick: s.pick });
  }
  const groups = new Set(parsed.subjects.map((s) => s.group));
  const mobile = require('./mobile');
  for (const bg of doc.block_group.filter((g) => g.mobile)) {
    if (!bg.mobile.sources.every((name) => groups.has(name))) throw new ParseError('통합 이동반의 선택 묶음이 달라졌어요. 분반 화면에서 통합을 해제한 뒤 다시 올려 주세요.');
    for (const s of bg.mobile.required) remap.set(s.id, s.id);
  }
  doc.block_group = doc.block_group.filter((g) => g.mobile || groups.has(g.group));
  doc.section = doc.section.filter((x) => remap.get(x.subject_id) != null).map((x) => ({ ...x, subject_id: remap.get(x.subject_id) }));
  if (doc.assignment.length > 0) {
    const kept = new Map();
    for (const a of doc.assignment) {
      const id = remap.get(a.subject_id);
      if (id != null) kept.set(`${a.student_no}|${id}`, { ...a, subject_id: id });
    }
    // 그대로인 신청은 배정을 잇고, 새로 생긴 신청만 미배정 + '다시 확인 필요'. 없어진 신청의 배정은 버린다.
    const next = mobile.view({ ...doc, subject: parsed.subjects, enrollment: parsed.enrollments });
    // 바뀌기 전 과목을 기억해 '사회와 문화 → 세계사'로 보여 준다 (피그마 161:13171): 같은 선택 묶음에서 빠진 예전 과목
    const oldSub = new Map(doc.subject.map((x) => [x.id, x])), newSub = new Map(next.subject.map((x) => [x.id, x]));
    const picks = (list, sub) => list.reduce((m, e) => m.set(e.student_no, [...(m.get(e.student_no) ?? []), sub.get(e.subject_id)].filter(Boolean)), new Map());
    const before = picks(doc.enrollment, oldSub), after = picks(next.enrollment, newSub);
    const was = (e) => {
      const now = after.get(e.student_no) ?? [], g = newSub.get(e.subject_id)?.group;
      const gone = (before.get(e.student_no) ?? []).filter((x) => x.group === g && !now.some((y) => y.name === x.name)).map((x) => x.name);
      return gone.length ? { was: gone.join('·') } : {};
    };
    doc.assignment = next.enrollment.map((e) => kept.get(`${e.student_no}|${e.subject_id}`)
      ?? { student_no: e.student_no, subject_id: e.subject_id, section_id: null, manual: false, recheck: true, ...was(e) });
  }
  doc.subject = parsed.subjects;
  doc.enrollment = parsed.enrollments;
  doc.work.enroll_file = fileName;
  if (doc.work.promote_only) {
    const now = new Set(doc.student.map((s) => s.student_no));
    doc.work.promote_only = doc.work.promote_only.filter((p) => !now.has(p.student_no));
  }
  return doc;
}

function enrollSummary(doc) {
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  return {
    at: doc.work.enroll_at ?? null,
    students: doc.student.length,
    subjects: doc.subject.map((s) => ({ ...s, count: count.get(s.id) ?? 0 })),
    warnings: enrollWarnings(doc.student, doc.subject, doc.enrollment),
    file: doc.work.enroll_file,
    // 학기별로 나눠 올리기 (사용자 2026-12-29, 피그마 377:20304): 학기마다 올린 파일·학생·과목 수
    semesters: [1, 2].map((semester) => {
      const ids = new Set(doc.subject.filter((s) => s.semester === semester).map((s) => s.id));
      const up = doc.work.enroll_files?.[semester];
      return { semester, subjects: ids.size, students: new Set(doc.enrollment.filter((e) => ids.has(e.subject_id)).map((e) => e.student_no)).size,
        file: up?.name ?? (ids.size ? doc.work.enroll_file : null), at: up?.at ?? (ids.size ? doc.work.enroll_at : null) };
    }),
  };
}

// 교점 수강신청 양식 (사용자 2026-12-29, 피그마 388:927): 시트 1 '수강신청 결과'(예시 두 줄), 시트 2 '작성 방법'. 이 파일도 위 읽기로 그대로 읽힌다
async function writeEnrollTemplate(file) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('수강신청 결과', { views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }] });
  ws.addRow(['', '', '1학기 [택2]', '', '', '2학기 [택1]', '']);
  ws.addRow(['학번', '이름', '물리학', '화학', '생명과학', '경제', '세계사']);
  ws.addRow(['20101', '홍길동', 1, 1, null, 1, null]);
  ws.addRow(['20102', '김교점', null, 1, 1, null, 1]);
  ws.columns = [12, 12, 12, 12, 12, 12, 12].map((width) => ({ width }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FF364FC7' } };
  ws.getRow(2).font = { bold: true };
  for (const r of [1, 2]) ws.getRow(r).eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: r === 1 ? 'FFEDF2FF' : 'FFF3F3F3' } }; });
  ws.getColumn(1).numFmt = '@';
  const how = wb.addWorksheet('작성 방법');
  how.getColumn(1).width = 100;
  ['교점 수강신청 양식 작성 방법', '',
    '· 한 줄에 학생 한 명이에요. 예시 두 줄(홍길동·김교점)은 지우고 써요.',
    '· 학번은 5자리(학년 1 · 반 2 · 번호 2)로 적어요. 학번 대신 학년·반·번호 칸으로 나눠 적어도 돼요.',
    '· 과목마다 한 칸이에요. 신청했으면 1(O·V·√ 또는 A~F 같은 타임 글자도 돼요), 안 했으면 빈칸으로 둬요.',
    '· 과목 위 줄에 ‘1학기 [택2]’처럼 학기와 고를 개수를 적으면 선택 묶음으로 나눠요. 비워 두면 교점이 고른 개수로 정해요.',
    '· 머리글은 학교마다 달라도 돼요. 이름은 성명·이름·name, 학번은 학번·student id, 학점 줄은 학점·단위·credit 어느 쪽이어도 읽어요.',
    '· 나이스·압핀·학생과목선택 내역처럼 학교에서 쓰는 다른 양식도 고치지 않고 그대로 올리면 읽어요.',
  ].forEach((line, i) => { const row = how.addRow([line]); if (!i) row.font = { bold: true, size: 13 }; });
  await wb.xlsx.writeFile(file);
}

module.exports = { readEnrollFile, parseEnrollSheet, applyEnroll, enrollSummary, writeEnrollTemplate, ParseError };

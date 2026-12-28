// 수강신청 결과 엑셀 읽기 (slices S2, decisions 1번).
// 모양: 제목 줄에 학번·이름 등 학생 칸, 그 뒤로 과목마다 한 칸. 제목 줄 바로 위 줄에 '1학기 [택6]' 같은 선택 묶음.
// 학생 1명 = 1줄, 신청한 과목 칸에 1.
const { ParseError, readWorkbook } = require('./feedback');
const path = require('node:path');

const META = ['순번', '학번', '이름', '성별', '과정', '메모', '과목수'];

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
  return parseEnrollSheet(wb.worksheets[0]);
}

function parseEnrollSheet(ws) {
  // 1) 제목 줄 찾기: '학번'과 '이름'이 함께 있는 첫 줄
  let headRow = null;
  for (let r = 1; r <= Math.min(ws.rowCount, 30); r++) {
    const row = ws.getRow(r);
    const vals = [];
    for (let c = 1; c <= ws.columnCount; c++) vals.push(text(row.getCell(c)));
    if (vals.includes('학번') && vals.includes('이름')) { headRow = r; break; }
  }
  if (!headRow) throw new ParseError('위쪽 30줄 안에서 "학번"과 "이름" 칸을 찾지 못했어요. 수강신청 결과 파일이 맞는지 확인해 주세요.');

  const head = ws.getRow(headRow);
  const groupRow = headRow > 1 ? ws.getRow(headRow - 1) : null;
  const cols = {};
  const subjects = [];
  let lastGroup = '';
  for (let c = 1; c <= ws.columnCount; c++) {
    const name = text(head.getCell(c));
    const g = groupRow ? text(groupRow.getCell(c)) : '';
    if (g) lastGroup = g; // 합친 칸은 왼쪽 첫 칸에만 글자가 있어 오른쪽으로 이어 쓴다
    if (!name) continue;
    if (META.includes(name)) { cols[name] = c; continue; }
    if (Object.keys(cols).length === 0) continue; // 학생 칸보다 왼쪽은 무시
    subjects.push({ id: subjects.length + 1, name, col: c, ...parseGroup(lastGroup) });
  }
  if (!cols['학번']) throw new ParseError('"학번" 칸이 없어요.');
  if (subjects.length === 0) throw new ParseError(`${headRow}번째 줄의 학생 칸 오른쪽에 과목 칸이 없어요.`);

  // D4: 줄 오류에는 그 줄 앞뒤 두 줄을 붙여 화면에 '문제가 있는 곳'으로 보인다
  const rowError = (msg, r, bad, badValue) => {
    const context = [];
    for (let rr = Math.max(headRow + 1, r - 2); rr <= Math.min(ws.rowCount, r + 2); rr++) {
      const row = ws.getRow(rr);
      context.push({ row: rr, no: text(row.getCell(cols['학번'])), name: cols['이름'] ? text(row.getCell(cols['이름'])) : '',
        picks: subjects.filter((s) => text(row.getCell(s.col)) === '1').map((s) => s.name), bad: rr === r ? bad : null, badValue: rr === r ? badValue : null });
    }
    return Object.assign(new ParseError(msg), { context });
  };

  // 2) 학생 줄 읽기
  const students = [];
  const enrollments = [];
  const seen = new Map();
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const no = text(row.getCell(cols['학번']));
    if (!no) continue; // 빈 줄·합계 줄
    if (!/^\d+$/.test(no)) continue; // '합계' 같은 줄
    if (seen.has(no)) throw rowError(`${r}번째 줄: 학번 ${no}이(가) 두 번 나와요. ${seen.get(no)}번째 줄과 ${r}번째 줄을 비교해 중복을 고쳐 주세요.`, r, '학번');
    seen.set(no, r);
    students.push({
      student_no: no,
      name: cols['이름'] ? text(row.getCell(cols['이름'])) : '',
      gender: cols['성별'] ? text(row.getCell(cols['성별'])) : '',
      new_class: null, new_number: null, new_student_no: null,
    });
    for (const s of subjects) {
      const v = text(row.getCell(s.col));
      if (v === '' || v === '0') continue;
      if (v !== '1') throw rowError(`${r}번째 줄 ${colName(s.col)}칸(${s.name}): "${v}"은(는) 읽을 수 없어요. 신청은 1, 안 함은 빈칸이어야 해요.`, r, s.name, v);
      enrollments.push({ student_no: no, subject_id: s.id });
    }
  }
  if (students.length === 0) throw new ParseError('학생 줄이 하나도 없어요. 제목 줄 아래에 숫자로 된 학번이 있는지 확인해 주세요.');

  return {
    students,
    subjects: subjects.map(({ col, ...s }) => s),
    enrollments,
    warnings: enrollWarnings(students, subjects, enrollments),
  };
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
    doc.assignment = next.enrollment.map((e) => kept.get(`${e.student_no}|${e.subject_id}`)
      ?? { student_no: e.student_no, subject_id: e.subject_id, section_id: null, manual: false, recheck: true });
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
  };
}

module.exports = { readEnrollFile, parseEnrollSheet, applyEnroll, enrollSummary, ParseError };

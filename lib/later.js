// '나중' 기능 (docs/slices.md 나중 표 L3·L4·L6). 계산만 하고, 파일 고르기·저장은 main.js가 한다.
// 피그마 '나중 기능 (12-29)' 299:17626(배정 고르게 나누기·여러 학생 옮기기·옮긴 기록), 299:17869(확인용 요약표)
const ExcelJS = require('exceljs');
const mobile = require('./mobile');
const schedule = require('./schedule');

const LOG_MAX = 300;
const gender = (s) => (s?.gender ?? '').trim()[0]; // '남'·'여' 또는 없음
const at = (now) => now.toISOString();

// L3 성별·성적 고르게 나누기 (진급반 promotion.js balance·improveGrades처럼 맞바꾸기만 한다).
// 같은 과목의 두 분반에서 학생 둘을 맞바꾸므로 분반 인원·정원·미배정은 그대로다. 손으로 옮긴 학생은 건드리지 않는다.
// 두 분반의 시간이 달라 그냥 바꿀 수 없으면, 두 학생이 함께 듣는 다른 과목 하나도 같이 맞바꿔 시간을 맞춘다.
// grades: 학번 → 진급반 성적(평균 등급, 낮을수록 높음). 없으면 성별만 맞춘다.
function balance(doc, grades = new Map()) {
  const v = mobile.view(doc);
  const subject = new Map(v.subject.map((s) => [s.id, s]));
  const section = new Map(v.section.map((x) => [x.id, x]));
  const sex = new Map(v.student.map((s) => [s.student_no, gender(s)]));
  const hasSex = [...sex.values()].some((g) => g === '남' || g === '여');
  if (!hasSex && grades.size === 0) return { error: '수강신청 결과에 성별 칸이 없고 진급반 성적도 없어서 고르게 나눌 기준이 없어요.' };
  const before = gaps(v, sex, grades);
  const placed = v.assignment.filter((a) => a.section_id != null && subject.has(a.subject_id));
  const mine = new Map();
  for (const a of placed) (mine.get(a.student_no) ?? mine.set(a.student_no, []).get(a.student_no)).push(a);
  // 한 학생의 같은 선택 묶음 수업끼리 시간이 겹치지 않나
  const fits = (no) => { const l = mine.get(no); return l.every((x, i) => l.every((y, j) => j <= i || subject.get(x.subject_id).group !== subject.get(y.subject_id).group || !schedule.overlaps(section.get(x.section_id), section.get(y.section_id)))); };
  const stat = new Map(v.section.map((x) => [x.id, { n: 0, m: 0, sum: 0, c: 0 }]));
  const ratio = new Map();
  for (const a of placed) { const s = stat.get(a.section_id); s.n++; if (sex.get(a.student_no) === '남') s.m++; const g = grades.get(a.student_no); if (g != null) { s.sum += g; s.c++; } }
  for (const sid of subject.keys()) { const l = placed.filter((a) => a.subject_id === sid); ratio.set(sid, l.length ? l.filter((a) => sex.get(a.student_no) === '남').length / l.length : 0); }
  // 같은 과목의 a(분반 X)와 b(분반 Y)를 맞바꿨을 때 점수 변화: 남학생 수가 인원 비율에서 벗어난 정도(제곱)를 먼저, 성적 평균 차이(제곱)를 다음으로
  const delta = (a, b) => {
    const X = stat.get(a.section_id), Y = stat.get(b.section_id), p = ratio.get(a.subject_id);
    const ga = grades.get(a.student_no), gb = grades.get(b.student_no);
    if ((ga == null) !== (gb == null)) return Infinity; // 성적 있는 학생과 없는 학생은 바꾸지 않는다 (평균 인원이 바뀜)
    const sa = sex.get(a.student_no), sb = sex.get(b.student_no);
    let d = 0;
    if (sa !== sb) {
      if (!['남', '여'].includes(sa) || !['남', '여'].includes(sb)) return Infinity;
      const k = sa === '남' ? 1 : -1; // X에서 남학생이 k명 줄고 Y에서 k명 는다
      const dx = X.m - X.n * p, dy = Y.m - Y.n * p;
      d += 10 * ((dx - k) ** 2 - dx ** 2 + (dy + k) ** 2 - dy ** 2);
    }
    if (ga != null && ga !== gb) {
      const e = ga - gb;
      d += ((X.sum - e) ** 2 - X.sum ** 2) / X.c + ((Y.sum + e) ** 2 - Y.sum ** 2) / Y.c;
    }
    return d;
  };
  const flip = (a, b) => { [a.section_id, b.section_id] = [b.section_id, a.section_id]; };
  const apply = (a, b) => {
    const X = stat.get(a.section_id), Y = stat.get(b.section_id);
    const k = (sex.get(a.student_no) === '남') - (sex.get(b.student_no) === '남');
    const e = (grades.get(a.student_no) ?? 0) - (grades.get(b.student_no) ?? 0);
    X.m -= k; Y.m += k; X.sum -= e; Y.sum += e;
    flip(a, b);
  };
  let swaps = 0;
  for (const sid of subject.keys()) {
    const movable = placed.filter((a) => a.subject_id === sid && !a.manual);
    if (new Set(movable.map((a) => a.section_id)).size < 2) continue;
    for (let round = 0; round < 200; round++) {
      let best = null, gain = -1e-9;
      for (let i = 0; i < movable.length; i++) {
        for (let j = i + 1; j < movable.length; j++) {
          const a = movable[i], b = movable[j];
          if (a.section_id === b.section_id) continue;
          const d = delta(a, b);
          if (!(d < 0)) continue;
          flip(a, b);
          if (fits(a.student_no) && fits(b.student_no)) { if (d < gain) { gain = d; best = [a, b]; } }
          else {
            // 함께 듣는 다른 과목 하나를 같이 맞바꾸면 시간이 맞나
            for (const ap of mine.get(a.student_no)) {
              const bp = !ap.manual && ap.subject_id !== sid && mine.get(b.student_no).find((x) => x.subject_id === ap.subject_id && !x.manual && x.section_id !== ap.section_id);
              if (!bp) continue;
              const dd = d + delta(ap, bp);
              if (!(dd < gain)) continue;
              flip(ap, bp);
              if (fits(a.student_no) && fits(b.student_no)) { gain = dd; best = [a, b, ap, bp]; }
              flip(ap, bp);
            }
          }
          flip(a, b);
        }
      }
      if (!best) break;
      apply(best[0], best[1]);
      if (best[2]) apply(best[2], best[3]);
      swaps++;
    }
  }
  return { swaps, before, after: gaps(v, sex, grades), gender: hasSex, grade: grades.size > 0 };
}

// 과목마다 분반 사이 남학생 수 차이와 성적 평균 차이 중 가장 큰 값
function gaps(v, sex, grades) {
  let male = 0, grade = 0;
  const bySubject = new Map();
  for (const x of v.section) (bySubject.get(x.subject_id) ?? bySubject.set(x.subject_id, []).get(x.subject_id)).push(x.id);
  for (const [sid, ids] of bySubject) {
    if (ids.length < 2) continue;
    const m = ids.map((id) => v.assignment.filter((a) => a.subject_id === sid && a.section_id === id && sex.get(a.student_no) === '남').length);
    male = Math.max(male, Math.max(...m) - Math.min(...m));
    const avg = ids.map((id) => { const g = v.assignment.filter((a) => a.subject_id === sid && a.section_id === id).map((a) => grades.get(a.student_no)).filter((x) => x != null); return g.length ? g.reduce((s, x) => s + x, 0) / g.length : null; }).filter((x) => x != null);
    if (avg.length > 1) grade = Math.max(grade, Math.max(...avg) - Math.min(...avg));
  }
  return { male, grade: Math.round(grade * 100) / 100 };
}

// L4 옮긴 기록: 손으로 옮길 때마다 한 줄 (이름은 작업 파일 안에만 남는다)
function logMove(doc, no, subjectId, fromId, toId, bulk = false, now = new Date()) {
  const v = mobile.view(doc);
  const name = (id) => { const x = v.section.find((y) => y.id === id); return x ? `${x.index}반` : '미배정'; };
  const s = v.subject.find((x) => x.id === subjectId);
  const st = v.student.find((x) => x.student_no === no);
  (doc.move_log ??= []).unshift({ at: at(now), no, name: st?.name ?? '', subject: s?.name ?? '', from: name(fromId), to: name(toId), bulk });
  doc.move_log.length = Math.min(doc.move_log.length, LOG_MAX);
}

// L4 여러 학생 한꺼번에 옮기기: 한 명씩 S8 규칙(moveStudent)대로 옮기고, 못 옮긴 학생은 이유와 함께 돌려준다
function moveMany(doc, nos, subjectId, sectionId, now = new Date()) {
  const moved = [], failed = [];
  for (const no of nos) {
    const a = doc.assignment.find((x) => x.student_no === no && x.subject_id === subjectId);
    const from = a?.section_id ?? null;
    const why = schedule.moveStudent(doc, no, subjectId, sectionId);
    if (why) failed.push({ no, name: doc.student.find((s) => s.student_no === no)?.name ?? '', why });
    else if (from !== sectionId) { moved.push(no); logMove(doc, no, subjectId, from, sectionId, true, now); }
  }
  return { moved, failed };
}

// L4 화면에 쓸 분반별 학생 명단과 옮긴 기록
function assignView(doc) {
  const studentsById=new Map(doc.student.map(s=>[s.student_no,s]));
  const v = mobile.view(doc);
  const subject = new Map(v.subject.map((s) => [s.id, s]));
  const name = new Map(v.student.map((s) => [s.student_no, s.name]));
  const section = new Map(v.section.map((x) => [x.id, x]));
  // to: 시간이 겹치지 않아 옮겨 갈 수 있는 같은 과목 분반 (정원은 옮길 때 본다)
  const free = (a) => v.section.filter((y) => y.subject_id === a.subject_id && y.id !== a.section_id
    && !v.assignment.some((x) => x.student_no === a.student_no && x !== a && x.section_id != null
      && subject.get(x.subject_id)?.group === subject.get(a.subject_id).group && schedule.overlaps(section.get(x.section_id), y))).map((y) => y.id);
  const sections = schedule.assignSummary(doc).sections.filter((x) => subject.has(x.subject_id)).map((x) => ({
    ...x, students: v.assignment.filter((a) => a.section_id === x.id).map((a) => ({ no: a.student_no, old:studentsById.get(a.student_no)?.prev_no, next:studentsById.get(a.student_no)?.new_student_no, name: name.get(a.student_no) ?? '', manual: a.manual, to: free(a) }))
      .sort((a, b) => a.no.localeCompare(b.no)),
  }));
  return { sections, log: doc.move_log ?? [] };
}

// L6 교육과정부장 확인용 요약표 (decisions 10 나중). 학생 이름·학번은 넣지 않는다.
function summaryBook(doc, now = new Date()) {
  const v = mobile.view(doc);
  const a = schedule.assignSummary(doc);
  const sex = new Map(v.student.map((s) => [s.student_no, gender(s)]));
  const book = new ExcelJS.Workbook();
  const sheet = (name, head, rows, widths) => {
    const ws = book.addWorksheet(name);
    ws.columns = head.map((h, i) => ({ header: h, width: widths[i] ?? 12 }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    rows.forEach((r) => ws.addRow(r));
    return ws;
  };
  const p = (n) => String(n).padStart(2, '0');
  sheet('요약', ['항목', '값'], [
    ['학년도', `${doc.work.school_year}학년도`], ['학년', `${doc.work.grade}학년`],
    ['학생', v.student.length], ['과목', new Set(a.sections.map((x) => x.subject_id)).size], ['분반', a.sections.length],
    ['미배정', a.done ? a.unassigned : '아직 배정 안 함'], ['손으로 옮긴 배정', a.manual],
    ['정원 넘친 분반', a.sections.filter((x) => x.max != null && x.load > x.max).length],
    ['확정', doc.work.confirmed_at ?? '확정 전'],
    ['만든 때', `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}`],
  ], [18, 24]);
  const bySubject = new Map();
  for (const x of a.sections) (bySubject.get(x.subject_id) ?? bySubject.set(x.subject_id, []).get(x.subject_id)).push(x);
  const asked = new Map();
  for (const e of v.enrollment) asked.set(e.subject_id, (asked.get(e.subject_id) ?? 0) + 1);
  sheet('과목별', ['선택 묶음', '과목', '신청', '분반 수', '가장 많은 반', '가장 적은 반', '차이'],
    [...bySubject.values()].map((list) => { const n = list.map((x) => x.load); return [list[0].group, list[0].subject, asked.get(list[0].subject_id) ?? 0, list.length, Math.max(...n), Math.min(...n), Math.max(...n) - Math.min(...n)]; }),
    [18, 22, 8, 8, 12, 12, 8]);
  const count = (id, g) => v.assignment.filter((x) => x.section_id === id && sex.get(x.student_no) === g).length;
  sheet('분반별', ['선택 묶음', '과목', '반', '시간', '인원', '정원', '남', '여'],
    a.sections.map((x) => [x.group, x.subject, `${x.index}반`, x.block ?? '', x.load, x.max ?? '', count(x.id, '남'), count(x.id, '여')]),
    [18, 22, 6, 12, 8, 8, 6, 6]);
  return book;
}

module.exports = { balance, gaps, logMove, moveMany, assignView, summaryBook };

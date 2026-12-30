// S85·S86 학생별 과목 타임표 (나이스 '학생과목선택내역' 모양: 학반·번호·성명, 과목 칸에 타임 글자, 배정·신청 수)
// 1) sheets: 교점 편성을 이 모양으로 내보낸다. 2) place: 다른 프로그램에서 편성을 마친 이 모양의 파일(올릴 때 sourceBlock으로 남음)대로
//    시간 묶음·분반·배정을 만들고 모두 고정한다. 같은 모양이라 교점이 내보낸 파일도 다시 올릴 수 있다.
const schedule = require('./schedule');
const view = require('./mobile-view');
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// 학번 30105 → 3-1, 5번 (작업표와 같이 진급 뒤에는 새 학번)
const seat = (s) => {
  const no = String(s.new_student_no || s.student_no), m = no.match(/^(\d)(\d{2})(\d{2})$/);
  return { no, room: m ? m[1] + '-' + Number(m[2]) : '', num: m ? Number(m[3]) : '' };
};
// 타임 일부만 쓰는 수업은 교시를 붙인다: A, A(1~2). width: 그 타임의 교시 수 (모르면 붙이지 않음)
const letter = (x, width) => x.times ? x.times.map((t) => LETTERS[t.block - 1] +
  (t.start > 0 || (width && t.end < width) ? '(' + (t.start + 1) + '~' + t.end + ')' : '')).join(' ') :
  LETTERS[x.block - 1] + (x.half === 1 ? '(앞)' : x.half === 2 ? '(뒤)' : '');

// 선택 묶음마다 표 하나: { name, title, subjects, rows: [[학반, 번호, 성명, ...타임, 배정, 신청]] }
function sheets(doc) {
  const d = view(doc);
  const section = new Map(d.section.map((x) => [x.id, x]));
  const given = new Map(d.assignment.map((a) => [a.student_no + '|' + a.subject_id, a.section_id]));
  const students = d.student.map((s) => ({ ...s, ...seat(s) })).sort((a, b) => a.no.localeCompare(b.no, 'ko', { numeric: true }));
  return d.block_group.map((bg) => {
    const { subjects, picks } = schedule.groupData(d, bg.group);
    const term = subjects[0]?.semester ?? (bg.group.match(/([12])\s*학기/)?.[1] ?? '');
    const rows = students.filter((s) => picks.has(s.student_no)).map((s) => {
      const mine = new Set(picks.get(s.student_no));
      const cells = subjects.map((x) => {
        if (!mine.has(x.id)) return '';
        const id = given.get(s.student_no + '|' + x.id);
        return id == null ? '미배정' : letter(section.get(id), bg.mobile?.width);
      });
      return [s.room, s.num, s.name ?? '', ...cells, cells.filter((c) => c && c !== '미배정').length, mine.size];
    });
    return { name: bg.group, title: '학생과목선택내역 (' + doc.work.grade + '학년 ' + term + '학기)', subjects: subjects.map((x) => x.name), rows };
  });
}

// 시트 이름은 31자까지, 일부 기호를 못 쓴다
function workbook(doc) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  for (const t of sheets(doc)) {
    const ws = wb.addWorksheet(t.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    ws.addRow([t.title]);
    ws.addRow(['', '학반', '번호', '성명', ...t.subjects, '배정', '신청']).font = { bold: true };
    for (const r of t.rows) ws.addRow(['', ...r]);
    ws.views = [{ state: 'frozen', xSplit: 4, ySplit: 2 }];
  }
  return wb;
}

// 한 묶음을 올린 타임 글자대로 편성한다. 같은 과목이 한 타임에 지금 분반 수보다 많이 몰려 있으면 그 타임 학생을 학번순으로 고르게 나눈다
function place(doc, group) {
  const bg = doc.block_group.find((g) => g.group === group);
  if (!bg) throw Error('선택 묶음을 찾지 못했어요.');
  if (bg.mobile) throw Error('통합 이동반은 올린 타임으로 만들 수 없어요. 분반 화면에서 통합을 해제한 뒤 다시 해 주세요.');
  const subjects = doc.subject.filter((s) => s.group === group);
  const ids = new Set(subjects.map((s) => s.id));
  const rows = doc.enrollment.filter((e) => ids.has(e.subject_id));
  if (!rows.length || rows.some((e) => !/^[A-Z]$/.test(e.sourceBlock ?? ''))) throw Error('타임 글자(A, B …)가 없는 신청이 있어요. 편성을 마친 학생과목선택내역을 올려 주세요.');
  const order = new Map(doc.student.map((s) => [s.student_no, seat(s).no]));
  let id = Math.max(0, ...doc.section.map((x) => x.id));
  const made = [], given = [], split = [];
  for (const s of subjects) {
    const old = doc.section.filter((x) => x.subject_id === s.id);
    const byLetter = new Map();
    for (const e of rows.filter((e) => e.subject_id === s.id).sort((a, b) => (order.get(a.student_no) ?? a.student_no).localeCompare(order.get(b.student_no) ?? b.student_no, 'ko', { numeric: true })))
      (byLetter.get(e.sourceBlock) ?? byLetter.set(e.sourceBlock, []).get(e.sourceBlock)).push(e.student_no);
    const letters = [...byLetter.keys()].sort();
    // 분반은 타임마다 하나, 지금 분반 수가 더 많으면 학생이 많은 타임부터 하나씩 더한다
    const count = new Map(letters.map((l) => [l, 1]));
    for (let extra = old.length - letters.length; extra > 0; extra--) {
      const l = letters.slice().sort((a, b) => byLetter.get(b).length / count.get(b) - byLetter.get(a).length / count.get(a))[0];
      count.set(l, count.get(l) + 1);
    }
    if (old.length > letters.length) split.push(s.name);
    let index = 0;
    for (const l of letters) {
      const list = byLetter.get(l), n = count.get(l);
      for (let k = 0; k < n; k++) {
        const part = list.slice(Math.round(k * list.length / n), Math.round((k + 1) * list.length / n));
        const cap = old[index]?.max_size;
        const x = { id: ++id, subject_id: s.id, index: ++index, block: LETTERS.indexOf(l) + 1, pinned: true,
          max_size: cap == null ? null : Math.max(cap, part.length) };
        made.push(x);
        for (const no of part) given.push({ student_no: no, subject_id: s.id, section_id: x.id, manual: true });
      }
    }
  }
  bg.blocks = Math.max(...made.map((x) => x.block));
  delete bg.layout; delete bg.credits;
  doc.section = [...doc.section.filter((x) => !ids.has(x.subject_id)), ...made];
  doc.assignment = [...doc.assignment.filter((a) => !ids.has(a.subject_id)), ...given];
  return { group, blocks: bg.blocks, sections: made.length, students: new Set(given.map((a) => a.student_no)).size, split };
}

// 올린 신청에 타임 글자가 모두 있는 묶음 (모의 작업표가 '그 타임대로 가져오기'를 보여 줄 곳). done: 이미 그대로 고정함
function uploaded(doc) {
  return doc.block_group.filter((g) => !g.mobile).map((g) => {
    const ids = new Set(doc.subject.filter((s) => s.group === g.group).map((s) => s.id));
    const rows = doc.enrollment.filter((e) => ids.has(e.subject_id));
    if (!rows.length || rows.some((e) => !/^[A-Z]$/.test(e.sourceBlock ?? ''))) return null;
    const letters = [...new Set(rows.map((e) => e.sourceBlock))].sort();
    const given = doc.assignment.filter((a) => ids.has(a.subject_id));
    const done = given.length === rows.length && given.every((a) => a.manual && a.section_id != null) &&
      doc.section.filter((x) => ids.has(x.subject_id)).every((x) => x.pinned);
    return { group: g.group, from: letters[0], to: letters.at(-1), done };
  }).filter(Boolean);
}

module.exports = { sheets, workbook, place, letter, uploaded };

// 시간표 뒤쪽 일 (S75~S77): 학생별 시간표 자료, 학급·교실 시간표 엑셀.
// 계산 입력은 lib/timetable-file.js의 buildInput을 그대로 쓰고, 여기서는 읽고 다시 세기만 한다.
const path = require('node:path');
const fs = require('node:fs');
const { readWork } = require('./work');
const tf = require('./timetable-file');

const DAY = '월화수목금';

// 학생마다 반(진급반)과 들은 분반. 분반 이름은 교과 담당 표와 같은 '과목 N반'.
function students(dir, year, term) {
  const out = [];
  for (const grade of [1, 2, 3]) {
    const file = path.join(dir, `${Number(year)}학년도_${grade}학년.gyojeom`);
    if (!fs.existsSync(file)) continue;
    const doc = require('./work').readDoc(file);
    const subjects = new Map(doc.subject.map((s) => [s.id, s]));
    const sections = new Map(doc.section.map((x) => [x.id, x]));
    const mine = new Map();
    for (const a of doc.assignment) {
      const x = sections.get(a.section_id), s = x && subjects.get(x.subject_id);
      if (!s || (s.semester != null && Number(s.semester) !== term)) continue;
      const blocks = [...new Set(x.times ? x.times.map((t) => t.block) : [x.block])].filter(Boolean);
      if (!mine.has(a.student_no)) mine.set(a.student_no, []);
      mine.get(a.student_no).push({ name: `${s.name} ${x.index}반`, subject: s.name, blocks });
    }
    for (const s of doc.student) {
      out.push({ no: s.new_student_no ?? s.student_no, name: s.name ?? '', grade, cls: s.new_class != null ? `${grade}-${Number(s.new_class)}` : null, sections: mine.get(s.student_no) ?? [] });
    }
  }
  return out.sort((a, b) => String(a.no).localeCompare(String(b.no)));
}

async function book(input, result, kind, file) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  const byId = new Map(input.lessons.map((l) => [l.id, l]));
  const names = new Map(input.teachers.map((t) => [t.id, t.name]));
  const keys = kind === 'room' ? Object.keys(input.rooms ?? {}) : [...new Set(input.lessons.flatMap((l) => l.groups))].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
  for (const key of keys) {
    const ws = wb.addWorksheet((kind === 'room' ? key : `${key}반`).replace(/[:\\/?*[\]]/g, ' ').slice(0, 31));
    ws.addRow(['교시', ...DAY]);
    const P = Math.max(...input.periods);
    for (let p = 0; p < P; p++) {
      ws.addRow([`${p + 1}교시`, ...[0, 1, 2, 3, 4].map((d) => result.placed
        .filter((x) => x.day === d && x.period === p).map((x) => byId.get(x.lesson))
        .filter((l) => l && (kind === 'room' ? l.room === key : l.groups.includes(key)))
        .map((l) => (l.groups.length > 1 ? l.name.replace(/^\d학년 /, '') : `${l.name.replace(` ${l.groups[0]}`, '')}${kind === 'room' ? ` ${l.groups[0]}` : ''} (${l.teachers.map((t) => names.get(t)).join(', ')})`))
        .join(' / '))]);
    }
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c, i) => { c.width = i ? 22 : 8; });
  }
  await wb.xlsx.writeFile(file);
}

module.exports = async function timetableExtra({ dialog, win, classCounts }, workFile, action, payload = {}) {
  try {
    const dir = path.dirname(workFile);
    const year = readWork(workFile).school_year;
    const term = payload.term === 2 ? 2 : 1;
    if (action === 'students') return { students: students(dir, year, term) };
    const data = tf.openYear(dir, year);
    const result = data.terms[term].result;
    if (!result?.placed?.length) return { error: '먼저 시간표를 만들어 주세요.' };
    const { input } = tf.buildInput(dir, data, term, classCounts);
    if (action === 'book') {
      const kind = payload.kind === 'room' ? 'room' : 'class';
      if (kind === 'room' && !Object.keys(input.rooms ?? {}).length) return { error: '특별실을 먼저 넣어 주세요 (조건 탭).' };
      const pick = await dialog.showSaveDialog(win, { defaultPath: `${year}학년도 ${term}학기 ${kind === 'room' ? '특별실' : '학급'} 시간표.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
      if (pick.canceled) return { canceled: true };
      await book(input, result, kind, pick.filePath);
      return { saved: pick.filePath };
    }
    return { error: '알 수 없는 요청이에요.' };
  } catch (e) {
    return { error: `시간표 자료를 처리하지 못했어요: ${e.message}` };
  }
};
Object.assign(module.exports, { students });

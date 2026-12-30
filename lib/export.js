// S11 나이스 학생편성 파일 올리기 양식.
// 근거: 학교에서 받은 나이스 '학생편성(양식파일)'(2026-12-28 확인) — 시트 하나, 첫 줄
// 학년도·과정·계열·학년·학과·반·번호·성명, 모든 칸 글자 형식. 이동반(과목·분반) 하나에 파일 하나.
// 한 번에 받은 폴더에서 하나씩 쉽게 올리도록 파일 이름 앞에 순서 번호를 붙이고 '00_올리기_목록.xlsx'를 함께 만든다.
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');
const { blockName } = require('./schedule');
const mobile = require('./mobile');

const NEIS_HEADER = ['학년도', '과정', '계열', '학년', '학과', '반', '번호', '성명'];
const DEFAULT_NEIS = { course: '주간', track: '일반계', dept: '일반학과', pad: false };
const LIST_FILE = '00_올리기_목록.xlsx';

// 파일 이름에 못 쓰는 글자를 뺀다
const safeName = (s) => String(s).replace(/[<>:"/\\|?*\r\n]/g, '').trim();

// 순서: 선택 묶음(수강신청 파일 순서) → 시간 묶음(A타임…) → 과목 → 분반
function neisFiles(doc, opts) {
  doc = mobile.view(doc);
  const o = { ...DEFAULT_NEIS, ...opts };
  const subject = new Map(doc.subject.map((s) => [s.id, s]));
  const student = new Map(doc.student.map((s) => [s.student_no, s]));
  const groupOrder = [...new Set(doc.subject.map((s) => s.group))];
  const sorted = [...doc.section].sort((a, b) => {
    const sa = subject.get(a.subject_id);
    const sb = subject.get(b.subject_id);
    return groupOrder.indexOf(sa.group) - groupOrder.indexOf(sb.group) || (a.block ?? 99) - (b.block ?? 99) || sa.id - sb.id || a.index - b.index;
  });
  const width = String(sorted.length).length < 2 ? 2 : String(sorted.length).length;
  return sorted.map((sec, i) => {
    const s = subject.get(sec.subject_id);
    const rows = doc.assignment.filter((a) => a.section_id === sec.id).map((a) => student.get(a.student_no))
      .sort((a, b) => a.new_class - b.new_class || a.new_number - b.new_number)
      .map((st) => [
        String(doc.work.school_year), o.course, o.track, String(doc.work.grade), o.dept,
        o.pad ? String(st.new_class).padStart(2, '0') : String(st.new_class), String(st.new_number), st.name,
      ]);
    const no = String(i + 1).padStart(width, '0');
    const block = sec.block == null ? null : sec.times ? mobile.timeText(sec) : blockName(sec.block);
    return {
      no, group: s.group, block, subject: s.name, index: sec.index, count: rows.length, rows,
      name: safeName(`${no}_${s.group}_${block ? `${block}_` : ''}${s.name}_${sec.index}반`) + '.xlsx',
    };
  });
}

const textCells = (ws) => ws.eachRow((row) => row.eachCell((c) => { c.numFmt = '@'; })); // 글자 형식 (반 01, 번호 앞 0 유지)

async function writeNeis(doc, folder, opts, selected) {
  fs.mkdirSync(folder, { recursive: true });
  const files = neisFiles(doc, opts).filter(f=>!selected || selected.has(f.name));
  for (const f of files) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Sheet1');
    ws.addRow(NEIS_HEADER);
    for (const r of f.rows) ws.addRow(r);
    textCells(ws);
    ws.columns = [8, 10, 10, 6, 14, 6, 6, 12].map((width) => ({ width }));
    await wb.xlsx.writeFile(path.join(folder, f.name));
  }
  // 올리기 목록: 나이스에서 이동반을 고르고 이 순서대로 한 파일씩 올린 뒤 '올림'에 표시
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('올리기 목록');
  ws.addRow(['순서', '파일', '선택 묶음', '시간 묶음', '과목', '분반', '인원', '올림']);
  for (const f of files) ws.addRow([f.no, f.name, f.group, f.block ?? '', f.subject, `${f.index}반`, f.count, '']);
  ws.columns = [6, 48, 14, 9, 20, 6, 6, 6].map((width) => ({ width }));
  ws.getRow(1).font = { bold: true };
  await wb.xlsx.writeFile(path.join(folder, LIST_FILE));
  return files.map(({ rows, ...meta }) => meta);
}

module.exports = { NEIS_HEADER, DEFAULT_NEIS, LIST_FILE, neisFiles, writeNeis };

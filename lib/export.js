// S11 나이스 학생편성 파일 올리기 양식.
// 근거: 학교들이 쓰는 공개 도구(남궁연, NEIS선택과목업로드양식자동제작프로그램 2024_3_11)가 만드는 모양.
// 과목·반 하나에 파일 하나, 첫 줄 제목, 모든 칸은 글자 형식.
// shortcut: 실제 나이스에 올려 본 파일로 아직 확인 못 함, 학교 파일을 받으면 NEIS_HEADER와 반 표기를 맞춘다.
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');

const NEIS_HEADER = ['학년도', '과정', '계열', '학년', '학과', '반', '번호', '이름'];
const DEFAULT_NEIS = { course: '주간', track: '일반계', dept: '일반학과', pad: false };

// 파일 이름에 못 쓰는 글자를 뺀다
const safeName = (s) => String(s).replace(/[<>:"/\\|?*\r\n]/g, '').trim();

function neisFiles(doc, opts) {
  const o = { ...DEFAULT_NEIS, ...opts };
  const subject = new Map(doc.subject.map((s) => [s.id, s]));
  const student = new Map(doc.student.map((s) => [s.student_no, s]));
  return doc.section.map((sec) => {
    const s = subject.get(sec.subject_id);
    const rows = doc.assignment.filter((a) => a.section_id === sec.id).map((a) => student.get(a.student_no))
      .sort((a, b) => a.new_class - b.new_class || a.new_number - b.new_number)
      .map((st) => [
        String(doc.work.school_year), o.course, o.track, String(doc.work.grade), o.dept,
        o.pad ? String(st.new_class).padStart(2, '0') : String(st.new_class), String(st.new_number), st.name,
      ]);
    return { name: safeName(`${s.group}_${s.name}-${sec.index}반`) + '.xlsx', rows };
  });
}

async function writeNeis(doc, folder, opts) {
  fs.mkdirSync(folder, { recursive: true });
  const files = neisFiles(doc, opts);
  for (const f of files) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Sheet1');
    ws.addRow(NEIS_HEADER);
    for (const r of f.rows) ws.addRow(r);
    ws.eachRow((row) => row.eachCell((c) => { c.numFmt = '@'; })); // 글자 형식 (반 01, 번호 앞 0 유지)
    await wb.xlsx.writeFile(path.join(folder, f.name));
  }
  return files.length;
}

module.exports = { NEIS_HEADER, DEFAULT_NEIS, neisFiles, writeNeis };

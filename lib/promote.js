// 진급반 결과 파일 읽기 (slices S3, decisions 2번).
// 진급자료 양식: 학년, 반, 번호, 이름, 진급학년, 진급반, 진급번호, 이전학번, 이름, 진급학번
const ExcelJS = require('exceljs');
const path = require('node:path');
const { ParseError } = require('./enroll');

const text = (cell) => (cell == null ? '' : String(cell.text ?? '').trim());

async function readPromoteFile(filePath) {
  if (!['.xlsx', '.xlsm'].includes(path.extname(filePath).toLowerCase())) {
    throw new ParseError('지금은 .xlsx·.xlsm 파일만 읽을 수 있어요. 진급자료를 엑셀(.xlsx)로 저장해 주세요.');
  }
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.readFile(filePath);
  } catch {
    throw new ParseError('엑셀 파일을 열 수 없어요. 파일이 깨졌거나 엑셀 파일이 아니에요.');
  }
  // 진급자료 시트가 있으면 그것을, 없으면 첫 시트
  const ws = wb.worksheets.find((s) => s.name.includes('진급')) ?? wb.worksheets[0];
  return parsePromoteSheet(ws);
}

function parsePromoteSheet(ws) {
  let headRow = null;
  const cols = {};
  for (let r = 1; r <= Math.min(ws.rowCount, 30) && !headRow; r++) {
    const row = ws.getRow(r);
    const found = {};
    for (let c = 1; c <= ws.columnCount; c++) {
      const v = text(row.getCell(c));
      if (v && !(v in found)) found[v] = c; // '이름'이 두 번 나오면 앞의 것
    }
    if (found['이전학번'] && found['진급반'] && found['진급번호']) { headRow = r; Object.assign(cols, found); }
  }
  if (!headRow) throw new ParseError('위쪽 30줄 안에서 "이전학번", "진급반", "진급번호" 칸을 찾지 못했어요. 진급자료 양식이 맞는지 확인해 주세요.');

  const rows = [];
  const seen = new Set();
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const no = text(row.getCell(cols['이전학번']));
    if (!/^\d+$/.test(no)) continue;
    if (seen.has(no)) throw new ParseError(`${r}번째 줄: 이전학번 ${no}이(가) 두 번 나와요.`);
    seen.add(no);
    const cls = Number(text(row.getCell(cols['진급반'])));
    const num = Number(text(row.getCell(cols['진급번호'])));
    if (!Number.isInteger(cls) || !Number.isInteger(num) || cls < 1 || num < 1) {
      throw new ParseError(`${r}번째 줄(이전학번 ${no}): 진급반·진급번호가 숫자가 아니에요.`);
    }
    rows.push({
      prev_no: no,
      name: cols['이름'] ? text(row.getCell(cols['이름'])) : '',
      new_class: cls,
      new_number: num,
      new_student_no: cols['진급학번'] ? text(row.getCell(cols['진급학번'])) : '',
    });
  }
  if (rows.length === 0) throw new ParseError('학생 줄이 하나도 없어요.');
  return rows;
}

// 진급자료 줄을 작업 파일에 남겨 두고 짝짓는다. 수강신청 결과가 나중에 와도 matchPromote로 다시 짝짓는다 (S12).
function applyPromote(doc, rows, fileName) {
  doc.promote_row = rows;
  doc.work.promote_file = fileName;
  return matchPromote(doc);
}

// 지금 학번으로 짝짓기. 수강신청에만 있는 학생은 새 반이 비고, 진급자료에만 있는 학생은 따로 적어 둔다.
function matchPromote(doc) {
  const rows = doc.promote_row ?? [];
  const byNo = new Map(rows.map((r) => [r.prev_no, r]));
  for (const s of doc.student) {
    const r = byNo.get(s.student_no);
    s.new_class = r ? r.new_class : null;
    s.new_number = r ? r.new_number : null;
    s.new_student_no = r ? r.new_student_no || null : null;
  }
  const inEnroll = new Set(doc.student.map((s) => s.student_no));
  doc.work.promote_only = rows.filter((r) => !inEnroll.has(r.prev_no)).map((r) => ({ student_no: r.prev_no, name: r.name }));
  return doc;
}

function promoteSummary(doc) {
  const done = doc.work.promote_file != null;
  return {
    file: doc.work.promote_file ?? null,
    rows: (doc.promote_row ?? []).length,
    waiting: done && doc.student.length === 0, // 진급자료만 먼저 올리고 수강신청 결과를 기다리는 중
    matched: done ? doc.student.filter((s) => s.new_class != null).length : 0,
    enrollOnly: done ? doc.student.filter((s) => s.new_class == null).map((s) => ({ student_no: s.student_no, name: s.name })) : [],
    promoteOnly: done ? doc.work.promote_only ?? [] : [],
  };
}

module.exports = { readPromoteFile, parsePromoteSheet, applyPromote, matchPromote, promoteSummary };

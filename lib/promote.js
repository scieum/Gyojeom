// 진급반 결과 파일 읽기 (slices S3, decisions 2번).
// 진급자료 양식: 학년, 반, 번호, 이름, 진급학년, 진급반, 진급번호, 이전학번, 이름, 진급학번
const { ParseError, readWorkbook } = require('./feedback');
const path = require('node:path');

const text = (cell) => (cell == null ? '' : String(cell.text ?? '').trim());

async function readPromoteFile(filePath) {
  if (!['.xlsx', '.xlsm'].includes(path.extname(filePath).toLowerCase())) {
    throw new ParseError('지금은 .xlsx·.xlsm 파일만 읽을 수 있어요. 진급자료를 엑셀(.xlsx)로 저장해 주세요.');
  }
  const wb = await readWorkbook(filePath);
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
      const header = text(row.getCell(c)).replace(/\s/g,'');
      const v = ({구학번:'이전학번',신학번:'진급학번',성명:'이름',신학급:'진급반',신번호:'진급번호'})[header] || header;
      if (v && !(v in found)) found[v] = c; // '이름'이 두 번 나오면 앞의 것
    }
    if (found['이전학번'] && found['진급반'] && found['진급번호']) { headRow = r; Object.assign(cols, found); }
  }
  if (!headRow) throw new ParseError('위쪽 30줄 안에서 "이전학번", "진급반", "진급번호" 칸을 찾지 못했어요. 진급자료 양식이 맞는지 확인해 주세요.');

  const rows = [];
  const seen = new Map();
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const no = text(row.getCell(cols['이전학번']));
    if (!/^\d+$/.test(no)) {
      if (text(row.getCell(cols['진급반'])) || text(row.getCell(cols['진급번호']))) throw new ParseError(r+'번째 줄의 구학번을 확인하세요.');
      continue;
    }
    if (seen.has(no)) throw new ParseError(`${r}번째 줄: 이전학번 ${no}이(가) 두 번 나와요. ${seen.get(no)}번째 줄과 ${r}번째 줄을 비교해 중복을 고쳐 주세요.`);
    seen.set(no, r);
    const cls = Number(text(row.getCell(cols['진급반'])));
    const num = Number(text(row.getCell(cols['진급번호'])));
    if (!Number.isInteger(cls) || !Number.isInteger(num) || cls < 1 || num < 1) {
      throw new ParseError(`${r}번째 줄(이전학번 ${no}): 진급반과 진급번호에 각각 1 이상의 정수를 넣어 주세요.`);
    }
    rows.push({
      prev_no: no,
      name: cols['이름'] ? text(row.getCell(cols['이름'])) : '',
      new_class: cls,
      new_number: num,
      new_student_no: cols['진급학번'] ? text(row.getCell(cols['진급학번'])) : '',
    });
  }
  if (rows.length === 0) throw new ParseError('학생 줄이 하나도 없어요. 제목 줄 아래에 숫자로 된 이전학번이 있는지 확인해 주세요.');
  return rows;
}

// 진급자료 줄을 작업 파일에 남겨 두고 짝짓는다. 수강신청 결과가 나중에 와도 matchPromote로 다시 짝짓는다 (S12).
function applyPromote(doc, rows, fileName) {
  const matched=require('./student-ids').links(doc.student,rows,doc.work.grade);
  doc.promote_row = rows;
  doc.work.promote_file = fileName;
  return matchPromote(doc,matched);
}

// 지금 학번으로 짝짓기. 수강신청에만 있는 학생은 새 반이 비고, 진급자료에만 있는 학생은 따로 적어 둔다.
function matchPromote(doc,matched) {
  const rows = doc.promote_row ?? [];
  const byNo = matched??require('./student-ids').links(doc.student,rows,doc.work.grade);
  for (const s of doc.student) {
    const r = byNo.get(s.student_no)?.row;
    if(r)s.prev_no=r.prev_no;else delete s.prev_no;
    s.new_class = r ? r.new_class : null;
    s.new_number = r ? r.new_number : null;
    const parts=[r?.new_class,r?.new_number].map(Number);
    const valid=[1,2,3].includes(Number(doc.work.grade))&&parts.every(n=>Number.isInteger(n)&&n>0&&n<100);
    s.new_student_no=r?.new_student_no||(valid?doc.work.grade+parts.map(n=>String(n).padStart(2,'0')).join(''):null);
  }
  const inEnroll = new Set([...byNo.values()].map(m=>m.row.prev_no));
  doc.work.promote_only = rows.filter((r) => !inEnroll.has(r.prev_no)).map((r) => ({ student_no: r.prev_no, name: r.name }));
  return doc;
}

function promoteSummary(doc) {
  const done = doc.work.promote_file != null;
  return {
    file: doc.work.promote_file ?? null,
    rows: (doc.promote_row ?? []).length,
    at: doc.work.promote_at ?? null,
    list: done && doc.student.length === 0 ? doc.promote_row ?? [] : [], // 수강신청을 기다리는 동안 진급자료 목록을 보여 준다
    waiting: done && doc.student.length === 0, // 진급자료만 먼저 올리고 수강신청 결과를 기다리는 중
    matched: done ? doc.student.filter((s) => s.new_class != null).length : 0,
    enrollOnly: done ? doc.student.filter((s) => s.new_class == null).map((s) => ({ student_no: s.student_no, name: s.name })) : [],
    promoteOnly: done ? doc.work.promote_only ?? [] : [],
  };
}

module.exports = { readPromoteFile, parsePromoteSheet, applyPromote, matchPromote, promoteSummary };

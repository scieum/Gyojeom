// 편제표 (slices S20, decisions 16·18·19, docs/curriculum-macro.md 1·2·4번).
// 나이스 '입학생 학교교육과정 조회'에서 저장한 엑셀을 읽는다.
// 모양: 제목 줄(과목구분·교과(군)·과목유형·과목·비고·학점·1-1~3-2), 학교지정 과목들,
// 학생선택 그룹마다 머리 줄("학기 별 과목수 최소선택 : 4 ~ 최대선택 : 4 ( 16학점 )") + 그 그룹 과목들.
// 합친 칸(과목구분·교과(군))은 비어 있으면 위의 값을 이어 쓴다.
const { ParseError, readWorkbook } = require('./feedback');
const fs = require('node:fs');
const path = require('node:path');

const SEMS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2'];
const text = (cell) => (cell == null ? '' : String(cell.text ?? '').trim());

async function readCurriculumFile(filePath) {
  if (path.extname(filePath).toLowerCase() !== '.xlsx') {
    throw new ParseError('지금은 .xlsx 파일만 읽을 수 있어요. 나이스에서 엑셀(.xlsx)로 저장해 주세요.');
  }
  const wb = await readWorkbook(filePath);
  return parseCurriculumSheet(wb.worksheets[0]);
}

function parseCurriculumSheet(ws) {
  let headRow = null;
  const cols = {};
  for (let r = 1; r <= Math.min(ws.rowCount, 10) && !headRow; r++) {
    const found = {};
    for (let c = 1; c <= ws.columnCount; c++) {
      const v = text(ws.getRow(r).getCell(c));
      if (v && !(v in found)) found[v] = c;
    }
    if (found['과목'] && found['학점'] && SEMS.every((s) => found[s])) { headRow = r; Object.assign(cols, found); }
  }
  if (!headRow) throw new ParseError('위쪽 10줄 안에서 "과목", "학점", "1-1"~"3-2" 칸을 찾지 못했어요. 나이스 입학생 학교교육과정 파일이 맞는지 확인해 주세요.');

  const subjects = [];
  const groups = [];
  const cca = []; // 창의적 체험활동 줄
  let fileTotals = null; // 파일에 적힌 '학기별 총 이수 학점' (계산 확인용)
  let area = '';
  let category = '';
  let group = null;
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (name) => (cols[name] ? text(row.getCell(cols[name])) : '');
    const areaCell = get('과목구분');
    if (areaCell.includes('총 이수 학점')) { // 맨 아래 합계 줄은 과목이 아니다
      if (areaCell.startsWith('학기별')) fileTotals = SEMS.map((s) => Number(get(s)));
      continue;
    }
    if (areaCell.startsWith('창의적 체험활동')) {
      if (get('과목')) cca.push({ name: get('과목'), credit: Number(get('학점')) || 0, sems: SEMS.map((s) => Number(get(s)) || 0) });
      continue;
    }
    if (areaCell && areaCell !== area) { area = areaCell; category = ''; if (!area.startsWith('학생선택')) group = null; }
    const creditCell = get('학점');
    const m = creditCell.match(/최소선택\s*:\s*(\d+)\s*~\s*최대선택\s*:\s*(\d+)\s*\(\s*(\d+)\s*학점/);
    if (m) { // 학생선택 그룹 머리 줄
      group = { name: get('과목') || `${area} 그룹`, label: area, min: Number(m[1]), max: Number(m[2]), credits: Number(m[3]) };
      groups.push(group);
      continue;
    }
    const name = get('과목');
    if (!name) continue;
    if (get('교과(군)')) category = get('교과(군)');
    const credit = Number(creditCell);
    if (!Number.isFinite(credit) || credit <= 0) throw new ParseError(`${r}번째 줄(${name}): 학점 칸에 0보다 큰 숫자를 넣어 주세요. 입력값은 “${creditCell}”예요.`);
    const sems = SEMS.map((s) => {
      const v = get(s);
      const n = v === '' ? 0 : Number(v);
      if (!Number.isFinite(n) || n < 0) throw new ParseError(`${r}번째 줄(${name}) ${s} 칸: 0 이상의 숫자를 넣어 주세요. 입력값은 “${v}”예요.`);
      return n;
    });
    const select = area.startsWith('학생선택');
    if (select && !group) throw new ParseError(`${r}번째 줄(${name}): 학생선택 과목인데 위에 그룹 머리 줄("최소선택 … 최대선택 …")이 없어요.`);
    subjects.push({
      id: subjects.length + 1, area: select ? '학생선택' : '학교지정', category, type: get('과목유형'), name,
      note: get('비고'), credit, sems, group: select ? group.name : null,
    });
  }
  if (subjects.length === 0) throw new ParseError('과목 줄이 하나도 없어요. 첫 시트에 과목과 학점이 있는지 확인해 주세요.');
  return { subjects, groups, cca, file_totals: fileTotals };
}

// 학기 번호(0~5): "2-1 A그룹" → 2
const semIndex = (name) => {
  const m = String(name).match(/([123])-([12])/);
  return m ? (Number(m[1]) - 1) * 2 + Number(m[2]) - 1 : null;
};

// 학기별 교과 학점: 학교지정 과목 + 그 학기 학생선택 그룹 학점.
// 교차 과목(예: 음악·미술을 반마다 학기를 바꿔 들음)은 한 학생이 그중 하나만 들으므로 그 학기 교차 학점을 반으로 센다.
function semesterTotals(cur) {
  const totals = SEMS.map(() => 0);
  const cross = SEMS.map(() => 0);
  for (const s of cur.subjects) {
    if (s.area !== '학교지정') continue;
    s.sems.forEach((n, i) => { if (s.note.includes('교차')) cross[i] += n; else totals[i] += n; });
  }
  cross.forEach((n, i) => { totals[i] += n / 2; });
  for (const g of cur.groups) {
    const i = semIndex(g.name);
    if (i != null) totals[i] += g.credits;
  }
  return totals;
}

// 편제표는 입학년도마다 하나, 작업 파일과 같은 폴더 (decisions 18)
const entryYearOf = (work) => Number(work.school_year) - Number(work.grade) + 1;
const curriculumPath = (workFile, work) => path.join(path.dirname(workFile), `${entryYearOf(work)}학년도_입학_편제표.gyojeom`);

function readCurriculum(file) {
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data?.format !== 'gyojeom-curriculum') throw Object.assign(new Error('교점 편제표 파일이 아닙니다.'), { code: 'INVALID_DOCUMENT' });
  return data;
}

function writeCurriculum(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

const newCurriculum = (entryYear, parsed, fileName) => ({
  format: 'gyojeom-curriculum', version: 1, entry_year: entryYear, source_file: fileName, created_at: new Date().toISOString(), ...parsed,
});

function curriculumSummary(cur) {
  const totals = semesterTotals(cur);
  return {
    entryYear: cur.entry_year,
    file: cur.source_file,
    school: cur.subjects.filter((s) => s.area === '학교지정'),
    groups: cur.groups.map((g) => ({ ...g, sem: semIndex(g.name), subjects: cur.subjects.filter((s) => s.group === g.name) })),
    totals,
    total: totals.reduce((a, n) => a + n, 0),
    cca: cur.cca ?? [],
    ccaTotals: SEMS.map((_, i) => (cur.cca ?? []).reduce((a, x) => a + x.sems[i], 0)),
    fileTotals: cur.file_totals ?? null,
  };
}

module.exports = { SEMS, readCurriculumFile, parseCurriculumSheet, semesterTotals, entryYearOf, curriculumPath, readCurriculum, writeCurriculum, newCurriculum, curriculumSummary };

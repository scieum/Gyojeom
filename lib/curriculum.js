// 편제표 (slices S20, decisions 16·18·19, docs/curriculum-macro.md 1·2·4번).
// 나이스 '입학생 학교교육과정 조회'에서 저장한 엑셀을 읽는다.
// 모양: 제목 줄(과목구분·교과(군)·과목유형·과목·비고·학점·1-1~3-2), 학교지정 과목들,
// 학생선택 그룹마다 머리 줄("학기 별 과목수 최소선택 : 4 ~ 최대선택 : 4 ( 16학점 )") + 그 그룹 과목들.
// 합친 칸(과목구분·교과(군))은 비어 있으면 위의 값을 이어 쓴다.
const { ParseError, readWorkbook } = require('./feedback');
const fs = require('node:fs');
const path = require('node:path');

const SEMS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2'];
// ExcelJS는 값이 없는 병합 칸의 하위 셀에서 .text를 읽으면 예외가 난다.
const text = (cell) => String((cell?.master ?? cell)?.text ?? '').trim();

// 읽기 실패 때 어느 단계에서 막혔는지 (피그마 '나이스 파일 읽기 실패' 161:16500): [확인할 것, 됐을 때, 막혔을 때]
const READ_STEPS = [
  ['엑셀 파일', '엑셀 파일이에요', '엑셀 파일로 열 수 없어요'],
  ['과목 · 학점 칸', '첫 줄에 과목 · 학점 칸이 있어요', '첫 줄에 과목구분 · 교과(군) · 과목 칸이 없어요'],
  ['학기 칸(1-1 ~ 3-2)', '학기 칸(1-1 ~ 3-2)이 있어요', '학기 칸(1-1 ~ 3-2)이 없어요'],
  ['과목 줄', '과목 줄을 읽었어요', '과목 줄을 읽지 못했어요'],
];
const PDF_STEPS = [
  ['PDF 파일', 'PDF 파일이에요', 'PDF 파일로 열 수 없어요'],
  ['과목 · 학점 칸', '3개년 교육과정 편성표를 찾았어요', '3개년 교육과정 편성표를 찾지 못했어요'],
  ...READ_STEPS.slice(2),
];
const readSteps = (at, pdf) => (pdf ? PDF_STEPS : READ_STEPS).map(([name, ok, bad], i) => (i < at ? { state: 'ok', title: ok } : i === at ? { state: 'bad', title: bad } : { state: 'skip', title: name }));

async function readCurriculumFile(filePath) {
  let at = 0;
  const step = (n) => { at = Math.max(at, n); };
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === '.pdf') {
      return await require('./curriculum-report-pdf').readReportPdf(filePath, step, { SEMS, OPTIONS, semesterTotals, creditRule });
    }
    if (ext !== '.xlsx') {
      throw new ParseError('나이스 엑셀(.xlsx)이나 3개년 편성표 PDF를 골라 주세요.');
    }
    const wb = await readWorkbook(filePath);
    at = 1;
    return parseCurriculumSheet(wb.worksheets[0], step);
  } catch (e) {
    if (e instanceof ParseError) e.steps = readSteps(at, ext === '.pdf');
    throw e;
  }
}

// step(n): 읽기 단계가 n까지 왔음을 알린다 (2: 과목·학점 칸을 찾음, 3: 학기 칸까지 찾음)
function parseCurriculumSheet(ws, step = () => {}) {
  let headRow = null;
  const cols = {};
  for (let r = 1; r <= Math.min(ws.rowCount, 10) && !headRow; r++) {
    const found = Object.create(null);
    for (let c = 1; c <= ws.columnCount; c++) {
      const v = text(ws.getRow(r).getCell(c));
      if (v && !(v in found)) found[v] = c;
    }
    if (found['과목'] && found['학점']) step(2);
    if (found['과목'] && found['학점'] && SEMS.every((s) => found[s])) { headRow = r; Object.assign(cols, found); step(3); }
    if (!headRow && found['과목명'] && found['구분'] && found['교과(군)']) {
      const { parseReport } = require('./curriculum-report');
      return parseReport(ws, r, step, { text, SEMS, OPTIONS, semesterTotals, creditRule });
    }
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
    const i = g.sem ?? semIndex(g.name);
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

// 과목 순서는 어느 화면에서나 교과(군) 목록 순서(국어·수학·영어·사회·과학·체육·예술·교양·제2외국어/한문·기술·가정/정보), 같으면 넣은 순서
const byCategory = (a, b) => ((ALL_CATEGORIES.indexOf(a.category) + 1 || 99) - (ALL_CATEGORIES.indexOf(b.category) + 1 || 99)) || a.id - b.id;

// 개설반수가 비면 학급 수. 교차 과목(음악·미술 등)은 학급의 절반씩 들으므로 절반(올림)이 기본값 (사용자 2026-12-29)
const autoClasses = (x, classes) => x.classes ?? (classes == null ? null : String(x.note ?? '').includes('교차') ? Math.ceil(classes / 2) : classes);

function curriculumSummary(cur) {
  const totals = semesterTotals(cur);
  return {
    entryYear: cur.entry_year,
    file: cur.source_file,
    school: cur.subjects.filter((s) => s.area === '학교지정').sort(byCategory).map(withRule).map((x) => ({ ...x, auto_classes: autoClasses(x, cur.classes ?? null) })),
    groups: cur.groups.map((g) => ({ ...g, sem: g.sem ?? semIndex(g.name), subjects: cur.subjects.filter((s) => s.group === g.name).sort(byCategory).map(withRule) })),
    totals,
    total: totals.reduce((a, n) => a + n, 0),
    cca: cur.cca ?? [],
    ccaTotals: SEMS.map((_, i) => (cur.cca ?? []).reduce((a, x) => a + x.sems[i], 0)),
    fileTotals: cur.file_totals ?? null,
    classes: cur.classes ?? null,
    standards: standardsOf(cur),
    areas: areasOf(),
    ask: (cur.ask ?? []).map((id) => cur.subjects.find((x) => x.id === id)).filter((x) => x && ambiguousOptions(x))
      .map((x) => ({ id: x.id, name: x.name, note: x.note, credit: x.credit, sems: x.sems, options: ambiguousOptions(x).map((o) => o.label) })),
    submit: submitState(cur),
  };
}

// 과목 더하기 후보: 2022 개정 총론 <표 5> 보통 교과 (교육부 고시, 2024.8.16 개정). 교과(군)를 고르면 이 목록이 펼쳐지고, 고르면 과목유형도 맞춘다
const SUBJECT_LIST = [
  ...['공통국어1', '공통국어2'].map((name) => ({ name, category: '국어', type: '공통과목' })),
  ...['화법과 언어', '독서와 작문', '문학'].map((name) => ({ name, category: '국어', type: '일반선택' })),
  ...['주제 탐구 독서', '문학과 영상', '직무 의사소통'].map((name) => ({ name, category: '국어', type: '진로선택' })),
  ...['독서 토론과 글쓰기', '매체 의사소통', '언어생활 탐구'].map((name) => ({ name, category: '국어', type: '융합선택' })),
  ...['공통수학1', '공통수학2', '기본수학1', '기본수학2'].map((name) => ({ name, category: '수학', type: '공통과목' })),
  ...['대수', '미적분Ⅰ', '확률과 통계'].map((name) => ({ name, category: '수학', type: '일반선택' })),
  ...['기하', '미적분Ⅱ', '경제 수학', '인공지능 수학', '직무 수학'].map((name) => ({ name, category: '수학', type: '진로선택' })),
  ...['수학과 문화', '실용 통계', '수학과제 탐구'].map((name) => ({ name, category: '수학', type: '융합선택' })),
  ...['공통영어1', '공통영어2', '기본영어1', '기본영어2'].map((name) => ({ name, category: '영어', type: '공통과목' })),
  ...['영어Ⅰ', '영어Ⅱ', '영어 독해와 작문'].map((name) => ({ name, category: '영어', type: '일반선택' })),
  ...['영미 문학 읽기', '영어 발표와 토론', '심화 영어', '심화 영어 독해와 작문', '직무 영어'].map((name) => ({ name, category: '영어', type: '진로선택' })),
  ...['실생활 영어 회화', '미디어 영어', '세계 문화와 영어'].map((name) => ({ name, category: '영어', type: '융합선택' })),
  ...['한국사1', '한국사2', '통합사회1', '통합사회2'].map((name) => ({ name, category: '사회(역사/도덕 포함)', type: '공통과목' })),
  ...['세계시민과 지리', '세계사', '사회와 문화', '현대사회와 윤리'].map((name) => ({ name, category: '사회(역사/도덕 포함)', type: '일반선택' })),
  ...['한국지리 탐구', '도시의 미래 탐구', '동아시아 역사 기행', '정치', '법과 사회', '경제', '윤리와 사상', '인문학과 윤리', '국제 관계의 이해'].map((name) => ({ name, category: '사회(역사/도덕 포함)', type: '진로선택' })),
  ...['여행지리', '역사로 탐구하는 현대 세계', '사회문제 탐구', '금융과 경제생활', '윤리문제 탐구', '기후변화와 지속가능한 세계'].map((name) => ({ name, category: '사회(역사/도덕 포함)', type: '융합선택' })),
  ...['통합과학1', '통합과학2', '과학탐구실험1', '과학탐구실험2'].map((name) => ({ name, category: '과학', type: '공통과목' })),
  ...['물리학', '화학', '생명과학', '지구과학'].map((name) => ({ name, category: '과학', type: '일반선택' })),
  ...['역학과 에너지', '전자기와 양자', '물질과 에너지', '화학 반응의 세계', '세포와 물질대사', '생물의 유전', '지구시스템과학', '행성우주과학'].map((name) => ({ name, category: '과학', type: '진로선택' })),
  ...['과학의 역사와 문화', '기후변화와 환경생태', '융합과학 탐구'].map((name) => ({ name, category: '과학', type: '융합선택' })),
  ...['체육1', '체육2'].map((name) => ({ name, category: '체육', type: '일반선택' })),
  ...['운동과 건강', '스포츠 문화', '스포츠 과학'].map((name) => ({ name, category: '체육', type: '진로선택' })),
  ...['스포츠 생활1', '스포츠 생활2'].map((name) => ({ name, category: '체육', type: '융합선택' })),
  ...['음악', '미술', '연극'].map((name) => ({ name, category: '예술', type: '일반선택' })),
  ...['음악 연주와 창작', '음악 감상과 비평', '미술 창작', '미술 감상과 비평'].map((name) => ({ name, category: '예술', type: '진로선택' })),
  ...['음악과 미디어', '미술과 매체'].map((name) => ({ name, category: '예술', type: '융합선택' })),
  ...['진로와 직업', '생태와 환경'].map((name) => ({ name, category: '교양', type: '일반선택' })),
  ...['인간과 철학', '논리와 사고', '인간과 심리', '교육의 이해', '삶과 종교', '보건'].map((name) => ({ name, category: '교양', type: '진로선택' })),
  ...['인간과 경제활동', '논술'].map((name) => ({ name, category: '교양', type: '융합선택' })),
  ...['독일어', '프랑스어', '스페인어', '중국어', '일본어', '러시아어', '아랍어', '베트남어', '한문'].map((name) => ({ name, category: '제2외국어/한문', type: '일반선택' })),
  ...['독일어 회화', '프랑스어 회화', '스페인어 회화', '중국어 회화', '일본어 회화', '러시아어 회화', '아랍어 회화', '베트남어 회화', '심화 독일어', '심화 프랑스어', '심화 스페인어', '심화 중국어', '심화 일본어', '심화 러시아어', '심화 아랍어', '심화 베트남어', '한문 고전 읽기'].map((name) => ({ name, category: '제2외국어/한문', type: '진로선택' })),
  ...['독일어권 문화', '프랑스어권 문화', '스페인어권 문화', '중국 문화', '일본 문화', '러시아 문화', '아랍 문화', '베트남 문화', '언어생활과 한자'].map((name) => ({ name, category: '제2외국어/한문', type: '융합선택' })),
  ...['기술·가정', '정보'].map((name) => ({ name, category: '기술·가정/정보', type: '일반선택' })),
  ...['로봇과 공학세계', '생활과학 탐구', '인공지능 기초', '데이터 과학'].map((name) => ({ name, category: '기술·가정/정보', type: '진로선택' })),
  ...['창의 공학 설계', '지식 재산 일반', '생애 설계와 자립', '아동발달과 부모', '소프트웨어와 생활'].map((name) => ({ name, category: '기술·가정/정보', type: '융합선택' })),
];

// 2022 개정 전문 교과 (총론 <표 6>·<표 7>): 특목고 계열 선택 과목과 직업 계열 교과(군). 피그마 373:20101
const { GROUPS: SPECIAL_GROUPS, SPECIAL_TYPES, SPECIAL_CATEGORIES, SPECIAL_SUBJECTS } = require('./subjects-specialized');

// S21: 고를 수 있는 값 (매크로 '교육과정기초입력'의 목록과 같음, curriculum-macro.md 3번)
// category·type은 보통 교과, special*은 전문 교과. 과목 고치기는 둘 다 받는다
const OPTIONS = {
  category: ['국어', '수학', '영어', '사회(역사/도덕 포함)', '과학', '체육', '예술', '교양', '제2외국어/한문', '기술·가정/정보'],
  type: ['공통과목', '일반선택', '진로선택', '융합선택'],
  kind: ['', '학교 밖 교육', '학교간 공동', '온라인 공동', '대학연계 공동'], // '' = 학교에서 여는 과목
  subjects: [...SUBJECT_LIST, ...SPECIAL_SUBJECTS],
  specialCategory: SPECIAL_CATEGORIES,
  specialType: SPECIAL_TYPES,
  tracks: SPECIAL_GROUPS.map(({ track, category }) => ({ track, category })),
};
const ALL_CATEGORIES = [...OPTIONS.category, ...SPECIAL_CATEGORIES];
const isSpecial = (s) => SPECIAL_CATEGORIES.includes(s.category) || SPECIAL_TYPES.includes(s.type);

// input: { id?, area: '학교지정'|'학생선택', group?, category, type, kind?, name, note?, credit, sems: [6] }
function validateSubject(cur, input) {
  const errors = [];
  const name = String(input.name ?? '').trim();
  if (!name) errors.push('과목 이름을 넣어 주세요.');
  if (!['학교지정', '학생선택'].includes(input.area)) errors.push('학교 지정인지 학생 선택인지 골라 주세요.');
  if (input.area === '학생선택' && !cur.groups.some((g) => g.name === input.group)) errors.push('학생 선택 과목은 그룹을 골라 주세요.');
  if (!ALL_CATEGORIES.includes(input.category)) errors.push('교과(군)를 목록에서 골라 주세요.');
  if (![...OPTIONS.type, ...SPECIAL_TYPES].includes(input.type)) errors.push('과목유형을 목록에서 골라 주세요.');
  if (!OPTIONS.kind.includes(input.kind ?? '')) errors.push('과목구분을 목록에서 골라 주세요.');
  const credit = Number(input.credit);
  if (!Number.isInteger(credit) || credit < 1 || credit > 10) errors.push('학점을 1~10 사이 숫자로 넣어 주세요.');
  const sems = (input.sems ?? []).map((v) => (v === '' || v == null ? 0 : Number(v)));
  if (sems.length !== 6 || sems.some((n) => !Number.isInteger(n) || n < 0 || n > 10)) errors.push('학기 칸은 비우거나 0~10 사이 숫자로 넣어 주세요.');
  else if (input.area === '학교지정' && sems.every((n) => n === 0)) errors.push('학교 지정 과목은 적어도 한 학기에 학점을 넣어 주세요.');
  if (name && cur.subjects.some((s) => s.name === name && s.id !== input.id && s.group === (input.area === '학생선택' ? input.group : null))) {
    errors.push(`"${name}"은(는) 같은 구분 안에 이미 있어요.`);
  }
  return errors;
}

// 더하기(id 없음) 또는 고치기. 고치면 나이스 파일의 합계와 더 이상 같지 않으므로 그 비교는 끈다.
function upsertSubject(cur, input) {
  const select = input.area === '학생선택';
  const value = {
    area: input.area, category: input.category, type: input.type, kind: input.kind ?? '', name: String(input.name).trim(),
    note: String(input.note ?? '').trim(), credit: Number(input.credit), outside: Boolean(input.outside), // 고시외 과목 (피그마 '과목 고치는 중')
    sems: input.sems.map((v) => (v === '' || v == null ? 0 : Number(v))), group: select ? input.group : null,
  };
  const old = cur.subjects.find((s) => s.id === input.id);
  if (old) Object.assign(old, value);
  else cur.subjects.push({ id: Math.max(0, ...cur.subjects.map((s) => s.id)) + 1, ...value });
  cur.file_totals = null;
  return cur;
}

function removeSubject(cur, id) {
  cur.subjects = cur.subjects.filter((s) => s.id !== id);
  cur.file_totals = null;
  return cur;
}

// S22 선택 그룹 설정 (curriculum-macro.md 9~11번).
// input: { classes: 학급수, groups: [{ from: 원래 이름|null, name, sem: 0~5, min, max, credits }], details: [{ id, classes: 개설반수, dept: 담당교과, teachers: 교사 수(S50) }] }
const int = (v) => (v === '' || v == null ? null : Number(v));
const okInt = (v, lo, hi) => v === null || (Number.isInteger(v) && v >= lo && v <= hi);
function validateGroups(cur, input) {
  const errors = [];
  if (!okInt(int(input.classes), 1, 30)) errors.push('학급수는 비우거나 1~30 사이 숫자로 넣어 주세요.');
  const groups = input.groups ?? [];
  const names = groups.map((g) => String(g.name ?? '').trim());
  groups.forEach((g, i) => {
    const label = names[i] || `${i + 1}번째 그룹`;
    if (!names[i]) errors.push(`${i + 1}번째 그룹 이름을 넣어 주세요.`);
    else if (names.indexOf(names[i]) !== i) errors.push(`그룹 이름 "${names[i]}"이(가) 두 번 있어요.`);
    if (!okInt(int(g.sem), 0, 5) || int(g.sem) === null) errors.push(`${label}: 학기를 골라 주세요.`);
    const [min, max, credits] = [int(g.min), int(g.max), int(g.credits)];
    if (min === null || max === null || !okInt(min, 1, 20) || !okInt(max, 1, 20)) errors.push(`${label}: 택 최소·최대를 1~20 사이 숫자로 넣어 주세요.`);
    else if (min > max) errors.push(`${label}: 택 최소가 최대보다 커요.`);
    if (credits === null || !okInt(credits, 1, 60)) errors.push(`${label}: 그룹 학점을 1~60 사이 숫자로 넣어 주세요.`);
  });
  const kept = new Set(groups.map((g) => g.from).filter(Boolean));
  for (const g of cur.groups) {
    const n = cur.subjects.filter((s) => s.group === g.name).length;
    if (!kept.has(g.name) && n) errors.push(`"${g.name}"에 과목이 ${n}개 있어요. 과목표에서 과목을 다른 그룹으로 옮기거나 지운 뒤에 그룹을 지워 주세요.`);
  }
  for (const d of input.details ?? []) {
    const s = cur.subjects.find((x) => x.id === d.id);
    if (!s) continue;
    if (!okInt(int(d.classes), 0, 30)) errors.push(`${s.name}: 개설반수는 비우거나 0~30 사이 숫자로 넣어 주세요.`);
    if (String(d.dept ?? '').trim().length > 20) errors.push(`${s.name}: 담당 교사 소속은 20자 안으로 넣어 주세요.`);
    if (!okInt(int(d.teachers), 0, 50)) errors.push(`${s.name}: 교사 수는 비우거나 0~50 사이 숫자로 넣어 주세요.`);
  }
  return errors;
}

function applyGroups(cur, input) {
  const before = JSON.stringify(cur.groups.map((g) => [g.sem ?? semIndex(g.name), g.credits]));
  const renamed = new Map(input.groups.filter((g) => g.from).map((g) => [g.from, String(g.name).trim()]));
  for (const s of cur.subjects) if (s.group && renamed.has(s.group)) s.group = renamed.get(s.group);
  cur.groups = input.groups.map((g) => ({
    ...(cur.groups.find((x) => x.name === g.from) ?? { label: '학생선택' }),
    name: String(g.name).trim(), sem: int(g.sem), min: int(g.min), max: int(g.max), credits: int(g.credits),
  }));
  cur.classes = int(input.classes);
  for (const d of input.details ?? []) {
    const s = cur.subjects.find((x) => x.id === d.id);
    if (s) Object.assign(s, { classes: int(d.classes), dept: String(d.dept ?? '').trim(), teachers: int(d.teachers) });
  }
  // 그룹 학기·학점이 바뀌면 나이스 파일 합계와 비교하지 않는다
  if (JSON.stringify(cur.groups.map((g) => [g.sem, g.credits])) !== before) cur.file_totals = null;
  return cur;
}

// S23 학점 기준 (curriculum-macro.md 7·14번, decisions 21). 기본값은 2022 개정 확정 발표 숫자.
// 과목별 기본 학점·증감 범위: 총론(교육부 고시, 2024.8.16 개정) <표 3> ③④, <표 5> ①~③. 학교가 넣은 값이 있으면 그 값을 쓴다.
const TWO_CREDIT = ['스포츠문화', '스포츠과학', '생애설계와자립']; // <표 5> * 과목
function creditRule(s) {
  const n = s.name.replace(/\s/g, '');
  if (n.includes('한국사')) return { base: 3, min: 3, max: 3 };
  if (n.includes('과학탐구실험')) return { base: 1, min: 1, max: 1 };
  if (s.type === '공통과목') return { base: 4, min: 3, max: 4 }; // 1학점 범위에서 감만
  if (TWO_CREDIT.includes(n)) return { base: 2, min: 1, max: 2 };
  if (isSpecial(s) || !OPTIONS.type.includes(s.type)) return { base: null, min: null, max: null }; // 전문 교과는 시·도 교육감이 정함 (총론)
  return ['체육', '예술', '교양'].includes(s.category) ? { base: 3, min: 2, max: 4 } : { base: 4, min: 3, max: 5 };
}
const withRule = (s) => {
  const r = creditRule(s);
  return { ...s, base: s.base ?? r.base, min_credit: s.min_credit ?? r.min, max_credit: s.max_credit ?? r.max };
};
const REQUIRED_AREAS = ['국어', '수학', '영어', '한국사', '사회', '과학', '체육', '예술', '생활·교양'];
const DEFAULT_STANDARDS = {
  total: 192, subject: 174, cca: 18, kme_max: 81,
  required: { 국어: 8, 수학: 8, 영어: 8, 한국사: 6, 사회: 8, 과학: 10, 체육: 10, 예술: 10, '생활·교양': 16 },
};
// 필수 이수 학점을 세는 칸: 한국사는 사회(역사/도덕 포함)에서 따로, 기술·가정/정보·제2외국어/한문·교양은 생활·교양으로 묶음
function requiredArea(s) {
  if (s.name.includes('한국사')) return '한국사';
  if (s.category.startsWith('사회')) return '사회';
  if (['교양', '제2외국어/한문', '기술·가정/정보'].includes(s.category)) return '생활·교양';
  return REQUIRED_AREAS.includes(s.category) ? s.category : null;
}
// 학교 유형별 편성 기준 (총론 Ⅲ.4.가.2) <표 3>·<표 4>, Ⅲ.4.나.2)~4), 2024.8.16 개정 반영). 피그마 379:20492
// 학교 정보의 학교 유형을 main이 setSchoolKind로 알려 준다 (교점은 한 번에 한 학교만 다룸)
const KIND_OF = { '자율형 공립고': '자율고', '자율형 사립고': '자율고', 특수목적고: '특목고', 특성화고: '특성화고', 마이스터고: '특성화고' };
const VOCATIONAL = SPECIAL_GROUPS.filter((g) => g.track === '직업 계열').map((g) => g.category);
const isVocational = (s) => VOCATIONAL.includes(s.category) || SPECIAL_TYPES.includes(s.type);
const isMajor = (s) => SPECIAL_CATEGORIES.includes(s.category) && !isVocational(s); // 특목고 계열 전문 교과
const LIGHT = { ...DEFAULT_STANDARDS.required, 예술: 5, '생활·교양': 12 }; // <표 3> ⑤ 자율고·특목고
const KIND_RULES = {
  일반고: { areas: REQUIRED_AREAS, required: DEFAULT_STANDARDS.required, kme: true },
  자율고: { areas: REQUIRED_AREAS, required: LIGHT, kme: true,
    memo: '자율고 필수 이수 학점: 총론 본문은 84학점인데 <표 3> 주석의 교과(군)별 학점(예술 5·생활·교양 12)을 더하면 75학점이에요. 교육청 지침으로 확인해 주세요.' },
  특목고: { areas: REQUIRED_AREAS, required: LIGHT, kme: true,
    major: { title: '전공 관련 선택 과목 68학점 이상 (특목고)', min: 68, pick: isMajor, what: '특목고 계열 전문 교과' },
    memo: '외국어 관련 전공은 2개 외국어를 포함해 68학점 이상, 그중 전공 외국어 60% 이상. 국제 관련 전공은 68학점 이상, 그중 사회(역사/도덕 포함) 50% 이상 (총론 Ⅲ.4.나.3)).' },
  특성화고: { areas: ['국·수·영', '한국사', '사회·과학', '체육', '예술', '생활·교양'], kme: false,
    merge: { 국어: '국·수·영', 수학: '국·수·영', 영어: '국·수·영', 사회: '사회·과학', 과학: '사회·과학' },
    required: { '국·수·영': 24, 한국사: 6, '사회·과학': 12, 체육: 8, 예술: 6, '생활·교양': 8 },
    major: { title: '전문 교과 80학점 이상 (특성화고)', min: 80, pick: isVocational, what: '직업 계열 전문 교과' } },
};
let schoolKind = '일반고';
const setSchoolKind = (kind) => { schoolKind = KIND_OF[kind] ?? '일반고'; return schoolKind; };
const kindRules = () => KIND_RULES[schoolKind];
const areasOf = () => kindRules().areas;
// 학교 유형에 맞춘 필수 이수 칸 (특성화고는 국·수·영, 사회·과학을 합쳐 셈)
const areaOf = (s) => { const a = requiredArea(s); return a ? kindRules().merge?.[a] ?? a : null; };
// 학교가 고친 기준값은 그 학교 유형일 때만 쓴다 (예전 파일은 일반고로 본다)
const standardsOf = (cur) => ((cur.standards && (cur.standards.kind ?? '일반고') === schoolKind) ? cur.standards
  : { ...structuredClone(DEFAULT_STANDARDS), kind: schoolKind, required: { ...kindRules().required } });

// input: { total, subject, cca, kme_max, required: { 국어: '8', … }, ccaRows: [{ sems: [6] }], subjects: [{ id, base, min, max }] }
function validateStandards(cur, input) {
  const errors = [];
  const labels = { total: '총 이수 학점', subject: '교과 이수 학점', cca: '창체 이수 학점', kme_max: '국·수·영 합 상한' };
  for (const [k, label] of Object.entries(labels)) if (!okInt(int(input[k]), 0, 300) || int(input[k]) === null) errors.push(`${label}을 0~300 사이 숫자로 넣어 주세요.`);
  for (const a of areasOf()) {
    const v = int(input.required?.[a]);
    if (v === null || !okInt(v, 0, 100)) errors.push(`${a} 필수 이수 학점을 0~100 사이 숫자로 넣어 주세요.`);
  }
  const rows = input.ccaRows ?? [];
  if (rows.length !== (cur.cca ?? []).length || rows.some((r) => r.sems?.length !== 6 || r.sems.some((v) => !okInt(int(v), 0, 9)))) {
    errors.push('창체 칸은 비우거나 0~9 사이 숫자로 넣어 주세요.');
  } else {
    SEMS.forEach((sem, i) => {
      const n = rows.reduce((a, r) => a + (int(r.sems[i]) ?? 0), 0);
      if (n > 9) errors.push(`${sem} 창체 합이 ${n}이에요. 학기마다 9 이하로 넣어 주세요.`);
    });
  }
  for (const d of input.subjects ?? []) {
    const s = cur.subjects.find((x) => x.id === d.id);
    if (!s) continue;
    const [base, min, max] = [int(d.base), int(d.min), int(d.max)];
    if (![base, min, max].every((v) => okInt(v, 1, 10))) errors.push(`${s.name}: 기준·최소·최대 학점은 비우거나 1~10 사이 숫자로 넣어 주세요.`);
    else if (min !== null && max !== null && min > max) errors.push(`${s.name}: 최소 학점이 최대보다 커요.`);
  }
  return errors;
}

function applyStandards(cur, input) {
  cur.standards = {
    kind: schoolKind, total: int(input.total), subject: int(input.subject), cca: int(input.cca), kme_max: int(input.kme_max),
    required: Object.fromEntries(areasOf().map((a) => [a, int(input.required[a])])),
  };
  input.ccaRows.forEach((r, i) => {
    const sems = r.sems.map((v) => int(v) ?? 0);
    Object.assign(cur.cca[i], { sems, credit: sems.reduce((a, n) => a + n, 0) });
  });
  for (const d of input.subjects ?? []) {
    const s = cur.subjects.find((x) => x.id === d.id);
    if (s) Object.assign(s, { base: int(d.base), min_credit: int(d.min), max_credit: int(d.max) });
  }
  return cur;
}

// S24 점검 (curriculum-macro.md 19~29d). status: ok 충족 · guide 지도 필요(학생 선택에 달림) · fail 미충족 · info 참고 · memo 직접 확인
// 학생 한 명이 들을 수 있는 학점 범위: 학교 지정은 그대로, 선택 그룹은 그 교과 과목을 가장 적게/많이 고를 때.
function checkCurriculum(cur) {
  const st = standardsOf(cur);
  const sum = curriculumSummary(cur);
  const items = [];
  const add = (no, title, status, detail, rows) => items.push({ no, title, status, detail, rows: rows ?? null });
  const worst = (list) => ['fail', 'guide', 'ok'].find((x) => list.includes(x)) ?? 'ok';
  const gsem = new Map(cur.groups.map((g) => [g.name, g.sem ?? semIndex(g.name)]));
  const firstSem = (s) => (s.group ? gsem.get(s.group) ?? 9 : Math.min(...s.sems.flatMap((n, i) => (n > 0 ? [i] : [])), 9));
  const school = cur.subjects.filter((s) => !s.group);
  const range = (pred) => {
    let lo = school.filter(pred).reduce((a, s) => a + s.credit, 0);
    let hi = lo;
    for (const g of cur.groups) {
      const subs = cur.subjects.filter((s) => s.group === g.name);
      const top = (list) => Math.min(g.credits, list.map((s) => s.credit).sort((a, b) => b - a).slice(0, g.max).reduce((a, n) => a + n, 0));
      hi += top(subs.filter(pred));
      lo += Math.max(0, g.credits - top(subs.filter((s) => !pred(s))));
    }
    return [lo, hi];
  };
  const span = ([lo, hi]) => (lo === hi ? `${lo}` : `${lo}~${hi}`);

  const all = sum.totals.map((n, i) => n + sum.ccaTotals[i]);
  add('19', '학기별 이수 학점', 'info', `가장 많은 학기 ${Math.max(...all)}학점, 가장 적은 학기 ${Math.min(...all)}학점, 차이 ${Math.max(...all) - Math.min(...all)}학점`,
    [['', ...SEMS], ['교과', ...sum.totals], ['창체', ...sum.ccaTotals], ['계', ...all]]);

  const cca = sum.ccaTotals.reduce((a, n) => a + n, 0);
  const totals = [['교과', sum.total, st.subject], ['창체', cca, st.cca], ['총', sum.total + cca, st.total]];
  add('20', `총 이수 학점 (교과 ${st.subject}·창체 ${st.cca}·총 ${st.total} 이상)`, totals.every(([, n, min]) => n >= min) ? 'ok' : 'fail',
    totals.map(([k, n, min]) => `${k} ${n}${n < min ? ` (${min - n} 모자람)` : ''}`).join(' · '));

  // 화면은 교과(군)마다 따로 카드로 보인다 (피그마 '/curriculum/check'): 필요·지금(최소~최대)·그 교과 과목
  const areas = areasOf().map((a) => {
    const [lo, hi] = range((s) => areaOf(s) === a);
    const need = st.required[a];
    const subjects = cur.subjects.filter((s) => areaOf(s) === a)
      .map((s) => ({ name: s.name, group: s.group, sems: s.group ? [gsem.get(s.group)].filter((i) => i != null) : s.sems.flatMap((n, i) => (n > 0 ? [i] : [])), credit: s.credit }));
    return { area: a, need, lo, hi, status: lo >= need ? 'ok' : hi >= need ? 'guide' : 'fail', subjects };
  });
  const areaRows = areas.map((x) => [x.area, x.need, span([x.lo, x.hi]), x.status]);
  add('21', '교과(군)별 필수 이수 학점', worst(areaRows.map((r) => r[3])), '학생이 들을 수 있는 학점 범위로 봐요. "지도 필요"는 학생 선택에 따라 모자랄 수 있다는 뜻이에요.',
    [['교과(군)', '필수', '학생 학점', '결과'], ...areaRows]);
  items.at(-1).areas = areas;
  // 특목고 전공 관련 선택 과목 68 · 특성화고 전문 교과 80 (학교 유형별, 379:20492)
  const major = kindRules().major;
  if (major) {
    const [lo, hi] = range(major.pick);
    add('21b', major.title, lo >= major.min ? 'ok' : hi >= major.min ? 'guide' : 'fail',
      lo >= major.min ? `${major.what} ${span([lo, hi])}학점` : hi >= major.min ? `학생 선택에 따라 ${lo}학점까지 줄 수 있어요. 필요 ${major.min}학점이에요.`
        : `필요 ${major.min}학점인데 지금 ${span([lo, hi])}학점이에요. ${major.what}를 더 넣어야 해요.`);
  }
  if (kindRules().memo) add('21c', `${schoolKind} 기준 확인`, 'memo', kindRules().memo);

  const late = [];
  for (const cat of new Set(cur.subjects.map((s) => s.category))) {
    const common = cur.subjects.filter((s) => s.category === cat && s.type === '공통과목');
    if (!common.length) continue;
    const last = Math.max(...common.map(firstSem));
    cur.subjects.filter((s) => s.category === cat && s.type !== '공통과목' && firstSem(s) < last).forEach((s) => late.push(`${s.name}(${SEMS[firstSem(s)]})`));
  }
  add('22', '공통 과목을 선택 과목보다 먼저 또는 같은 학기에', late.length ? 'fail' : 'ok', late.length ? `공통 과목보다 앞선 선택 과목: ${late.join(', ')}` : '');

  const withRange = cur.subjects.map(withRule).filter((s) => s.min_credit != null || s.max_credit != null);
  const outRange = withRange.filter((s) => s.credit < (s.min_credit ?? 0) || s.credit > (s.max_credit ?? 99));
  add('23', '과목별 운영 학점 (과목 기준표의 최소~최대)', !withRange.length ? 'info' : outRange.length ? 'fail' : 'ok',
    !withRange.length ? '학점 기준 탭의 과목 기준표에 최소·최대를 넣으면 봐요.'
      : outRange.length ? outRange.map((s) => `${s.name} ${s.credit}학점(${s.min_credit ?? ''}~${s.max_credit ?? ''})`).join(', ') : `${withRange.length}과목 확인`);

  const pe = SEMS.map((_, i) => (school.some((s) => s.category === '체육' && s.sems[i] > 0) ? 'ok'
    : cur.subjects.some((s) => s.category === '체육' && s.group && gsem.get(s.group) === i) ? 'guide' : 'fail'));
  add('24', '체육을 매 학기 편성', worst(pe), pe.includes('fail') ? `체육이 없는 학기: ${SEMS.filter((_, i) => pe[i] === 'fail').join(', ')}` : pe.includes('guide') ? `선택 그룹에만 체육이 있는 학기: ${SEMS.filter((_, i) => pe[i] === 'guide').join(', ')}` : '');

  const byName = new Map();
  cur.subjects.forEach((s) => byName.set(s.name, [...(byName.get(s.name) ?? []), s.credit]));
  const diff = [...byName].filter(([, list]) => new Set(list).size > 1);
  add('25', '같은 과목은 같은 학점', diff.length ? 'fail' : 'ok', diff.map(([n, list]) => `${n}(${[...new Set(list)].join('·')}학점)`).join(', '));

  const kme = range((s) => ['국어', '수학', '영어'].includes(requiredArea(s)));
  const limit = kmeLimit(st,sum.total,cur.entry_year);
  if (!kindRules().kme) add('26', '국어·수학·영어 합 상한', 'info', '특성화고·마이스터고는 국·수·영 합 상한 규정이 없어요 (총론 <표 4>).');
  else add('26', `국어·수학·영어 합 · 편제표 기준 상한 ${limit}학점`, kme[0] > limit ? 'fail' : kme[1] > limit ? 'guide' : 'ok',
    `교과 ${sum.total}학점 · 국·수·영 ${span(kme)}학점 · 기본 ${st.kme_max}학점${cur.entry_year>=2025?' + '+Math.max(0,limit-st.kme_max)+'학점 (교과 '+st.subject+'학점 초과분의 절반, 정수 기준)':''} · 공동교육과정은 학생별 이수학점에서 확인해요.`);
  Object.assign(items.at(-1), { range: kme, limit });

  const foreign = [...new Set(cur.subjects.filter((s) => s.category === '제2외국어/한문' && !s.name.includes('한문')).map((s) => s.name))];
  add('27', '(권장) 제2외국어는 2과목 이상 함께 개설', !foreign.length ? 'info' : foreign.length >= 2 ? 'ok' : 'guide',
    !foreign.length ? '제2외국어 과목이 없어요.' : foreign.join(', '));

  // 사용자 2026-12-28: 한문·제2외국어는 학생이 고를 수 있어야 한다 (선택 그룹 안에 있으면 충족)
  const lang = cur.subjects.filter((s) => s.category === '제2외국어/한문');
  const langPick = lang.filter((s) => s.group);
  add('27b', '한문·제2외국어 과목 선택권 부여', langPick.length ? 'ok' : lang.length ? 'guide' : 'fail',
    langPick.length ? `선택 그룹에 ${[...new Set(langPick.map((s) => s.name))].join(', ')}`
      : lang.length ? `학교 지정으로만 있어 학생이 고를 수 없어요: ${[...new Set(lang.map((s) => s.name))].join(', ')}` : '한문·제2외국어 과목이 없어요.');

  const multi = school.filter((s) => s.sems.filter((n) => n > 0).length > 1 && !/교차|무학기/.test(s.note));
  add('28', '학기 단위 편제 (한 과목은 한 학기에)', multi.length ? 'fail' : 'ok', multi.length ? `여러 학기에 걸친 과목: ${multi.map((s) => s.name).join(', ')} (교차·무학기면 비고에 적어 주세요)` : '');

  const norm = (n) => n.replace(/\s+/g, '').replace(/II$/, 'Ⅱ').replace(/I$/, 'Ⅰ');
  const order = [];
  for (const s2 of cur.subjects.filter((s) => ['수학', '영어'].includes(s.category) && norm(s.name).endsWith('Ⅱ'))) {
    const s1 = cur.subjects.find((s) => norm(s.name) === `${norm(s2.name).slice(0, -1)}Ⅰ`);
    if (s1 && firstSem(s2) <= firstSem(s1)) order.push(`${s2.name}(${SEMS[firstSem(s2)] ?? '-'})이 ${s1.name}(${SEMS[firstSem(s1)] ?? '-'})보다 먼저이거나 같아요`);
  }
  add('29a', '수학·영어 Ⅱ 과목은 Ⅰ 과목을 들은 뒤에', order.length ? 'fail' : 'ok', order.join(', '));
  add('29b', '(권장) 수능 국어·수학·영어·탐구 응시 과목을 모두 편성', 'memo', '수능 출제 과목 목록과 직접 맞춰 봐 주세요.');
  add('29c', '(권장) 수능 제2외국어 응시가 가능하게 개설', 'memo', '');
  add('29d', '그 밖에 확인할 것', 'memo', '새 과목 개설 승인, 전문 교과는 진로 선택으로, 고시 외 과목 교육감 승인, 수학·과학 권장 이수 순서');
  return items;
}

// S27 한 학년도의 1~3학년 편제표 (decisions 18). 학년마다 그 학년 입학년도 편제표에서 그 학년 두 학기만.
// 같은 폴더의 '{입학년도}학년도_입학_편제표.gyojeom'을 읽는다. 없으면 found: false.
function yearView(dir, schoolYear) {
  return [1, 2, 3].map((grade) => {
    const entryYear = Number(schoolYear) - grade + 1;
    const cur = readCurriculum(path.join(dir, `${entryYear}학년도_입학_편제표.gyojeom`));
    const idx = [(grade - 1) * 2, (grade - 1) * 2 + 1];
    if (!cur) return { grade, entryYear, found: false };
    const s = curriculumSummary(cur);
    return {
      grade, entryYear, found: true, sems: idx.map((i) => SEMS[i]),
      school: s.school.filter((x) => idx.some((i) => x.sems[i] > 0)).map((x) => ({ name: x.name, category: x.category, note: x.note, credits: idx.map((i) => x.sems[i]) })),
      groups: s.groups.filter((g) => idx.includes(g.sem)).map((g) => ({ name: g.name, min: g.min, max: g.max, credits: g.credits, half: idx.indexOf(g.sem), subjects: g.subjects.map((x) => x.name) })),
      totals: idx.map((i) => s.totals[i]), cca: idx.map((i) => s.ccaTotals[i]),
    };
  });
}

// S28 수강신청 결과와 편제표 맞춰 보기 (decisions 16). 이 작업 학년의 두 학기만 본다.
// 이름은 띄어쓰기·로마 숫자(I/Ⅰ, II/Ⅱ) 차이를 무시하고 비교한다.
const normName = (n) => String(n).replace(/\s+/g, '').replace(/II$/, 'Ⅱ').replace(/I$/, 'Ⅰ');
function matchEnrollment(cur, enrollSubjects, grade) {
  const idx = [(grade - 1) * 2, (grade - 1) * 2 + 1];
  const s = curriculumSummary(cur);
  const where = new Map();
  const put = (x, sems) => { const k = normName(x.name); where.set(k, [...(where.get(k) ?? []), ...sems]); };
  s.school.forEach((x) => put(x, x.sems.flatMap((n, i) => (n > 0 ? [i] : []))));
  s.groups.forEach((g) => g.subjects.forEach((x) => put(x, g.sem == null ? [] : [g.sem])));
  const enrolled = new Set(enrollSubjects.map((x) => normName(x.name)));
  const missing = enrollSubjects.filter((x) => !where.has(normName(x.name))).map((x) => x.name);
  const otherSem = enrollSubjects.filter((x) => {
    const sems = where.get(normName(x.name));
    return sems && x.semester && !sems.includes(idx[x.semester - 1]);
  }).map((x) => ({ name: x.name, asked: SEMS[idx[x.semester - 1]], plan: where.get(normName(x.name)).map((i) => SEMS[i]).join('·') }));
  const notEnrolled = s.groups.filter((g) => idx.includes(g.sem))
    .flatMap((g) => g.subjects.filter((x) => !enrolled.has(normName(x.name))).map((x) => ({ name: x.name, group: g.name })));
  return { entryYear: s.entryYear, sems: idx.map((i) => SEMS[i]), missing, otherSem, notEnrolled };
}

// 빈 표로 시작: 창체는 기본 학기마다 3학점(자율·자치, 동아리, 진로 1학점씩 — 고칠 수 있게 될 때까지 기본값)
const emptyCurriculum = (entryYear) => newCurriculum(entryYear, {
  subjects: [], groups: [], file_totals: null,
  cca: ['자율·자치활동', '동아리활동', '진로활동'].map((name) => ({ name, credit: 6, sems: [1, 1, 1, 1, 1, 1] })),
}, '빈 표에서 시작');

// 지난해 편제표 복사: 같은 폴더에서 이 입학년도보다 앞선 가장 가까운 편제표
function findPreviousCurriculum(dir, entryYear) {
  const years = fs.readdirSync(dir).map((f) => f.match(/^(\d{4})학년도_입학_편제표\.gyojeom$/)).filter(Boolean)
    .map((m) => Number(m[1])).filter((y) => y < entryYear).sort((a, b) => b - a);
  return years.length ? { year: years[0], file: path.join(dir, `${years[0]}학년도_입학_편제표.gyojeom`) } : null;
}

// 지난해 편제표 고르기 창 (피그마 161:16719): 같은 폴더의 앞선 입학년도 편제표 모두, 최근 것부터
function listPreviousCurricula(dir, entryYear, includeLater = false) {
  return fs.readdirSync(dir).map((f) => f.match(/^(\d{4})학년도_입학_편제표\.gyojeom$/)).filter((m) => m && (includeLater ? Number(m[1]) !== Number(entryYear) : Number(m[1]) < entryYear))
    .map((m) => {
      const file = path.join(dir, m[0]);
      let cur = null;
      try { cur = readCurriculum(file); } catch { /* 읽을 수 없는 파일은 목록에서 뺀다 */ }
      return Array.isArray(cur?.subjects) && Number(cur.entry_year) === Number(m[1]) && { year: Number(m[1]), file, subjects: cur.subjects.length, changed: fs.statSync(file).mtime.toISOString() };
    }).filter(Boolean).sort((a, b) => Math.abs(a.year - entryYear) - Math.abs(b.year - entryYear) || a.year - b.year); // 가까운 입학년도부터, 같으면 앞선 해
}

// 함께 가져올 것: groups 선택 그룹(학생 선택 과목 포함) · details 학급수·개설반수·담당교과 · cca 창체 학기별 시수 (끄면 기본 1·1·1)
const copyCurriculum = (from, entryYear, { groups = true, details = true, cca = true } = {}) => {
  const cur = { ...structuredClone(from), entry_year: entryYear, source_file: `${from.entry_year}학년도 입학 편제표 복사`, created_at: new Date().toISOString(), file_totals: null };
  delete cur.ask; delete cur.checked; delete cur.submitted;
  if (!groups) { cur.subjects = cur.subjects.filter((x) => !x.group); cur.groups = []; }
  if (!details) { delete cur.classes; cur.subjects.forEach((x) => { delete x.classes; delete x.dept; delete x.teachers; }); }
  if (!cca) cur.cca = emptyCurriculum(entryYear).cca;
  return cur;
};

// 나이스 파일을 읽은 뒤 학점이 애매한 과목 (피그마 136:2103): 교차·무학기 학교 지정 과목 중 학기 칸 합이 과목 학점과 다른 것
// (나이스는 그 과목을 열 수 있는 학기마다 과목 학점을 다 적는다). 고를 것: 학기마다 똑같이(나눠질 때) · 한 학기에 다 ·
// 교차는 '반마다 번갈아'(음악·미술처럼 반마다 학기를 바꿔 들음, 학기 합계에서 반으로 셈 — 지금까지의 교차 규칙)도.
// 똑같이 나누면 비고를 '무학기'로(한 학생이 두 학기에 나눠 들음), 한 학기에 다 넣으면 교차·무학기 표시를 뺀다.
function ambiguousOptions(x) {
  const on = x.sems.flatMap((n, i) => (n > 0 ? [i] : []));
  const note = String(x.note ?? '');
  if (x.group || !/교차|무학기/.test(note) || on.length < 2 || x.sems.reduce((a, n) => a + n, 0) === x.credit) return null;
  const at = (vals) => SEMS.map((_, i) => (on.includes(i) ? vals[on.indexOf(i)] : 0));
  const label = (sems) => on.map((i) => sems[i]).join(' · ');
  const words = note.split(/[\s,·]+/).filter((t) => t && !/교차|무학기/.test(t));
  const opts = [];
  if (x.credit % on.length === 0) {
    const sems = at(on.map(() => x.credit / on.length));
    opts.push({ label: label(sems), sems, note: [...words, '무학기'].join(' ') });
  }
  on.forEach((k) => { const sems = at(on.map((i) => (i === k ? x.credit : 0))); opts.push({ label: label(sems), sems, note: words.join(' ') }); });
  if (note.includes('교차')) opts.push({ label: '반마다 번갈아', sems: x.sems, note });
  return opts;
}

// picks: [{ id, pick: 고른 번호 }]. 물어본 과목을 모두 골라야 한다
function resolveAmbiguous(cur, picks) {
  const ask = (cur.ask ?? []).map((id) => cur.subjects.find((x) => x.id === id)).filter((x) => x && ambiguousOptions(x));
  const chosen = ask.map((x) => ambiguousOptions(x)[picks.find((p) => p.id === x.id)?.pick]);
  if (chosen.some((o) => !o)) return ['학점이 애매한 과목을 모두 골라 주세요.'];
  ask.forEach((x, i) => {
    if (chosen[i].sems.join() !== x.sems.join()) cur.file_totals = null; // 나이스 파일 합계와 더는 같지 않다
    Object.assign(x, { sems: chosen[i].sems, note: chosen[i].note });
  });
  delete cur.ask;
  return [];
}

// 과목표 아래 창체 칸에서 학기 합만 바로 고친다 (피그마 159:9239). 활동 3개 중 자율·자치활동에서 늘리고 줄인다
// (0이 되면 다음 활동에서). 활동별로 나누려면 학점 기준 탭에서 고친다.
function setCcaTotal(cur, sem, value) {
  const n = int(value);
  if (!Number.isInteger(sem) || sem < 0 || sem > 5) return ['학기를 골라 주세요.'];
  if (n === null || !okInt(n, 0, 9)) return ['창체 시수는 학기마다 0~9 사이 숫자로 넣어 주세요.'];
  if (!cur.cca?.length) cur.cca = emptyCurriculum(cur.entry_year).cca.map((r) => ({ ...r, credit: 0, sems: [0, 0, 0, 0, 0, 0] }));
  let diff = n - cur.cca.reduce((a, r) => a + r.sems[sem], 0);
  if (diff > 0) cur.cca[0].sems[sem] += diff;
  for (const r of cur.cca) { if (diff >= 0) break; const take = Math.min(r.sems[sem], -diff); r.sems[sem] -= take; diff += take; }
  cur.cca.forEach((r) => { r.credit = r.sems.reduce((a, k) => a + k, 0); });
  return [];
}

// 과목 기준표 화면 (피그마 '/curriculum/rules' 136:4228 · 전문 교과 373:20101): 이 편제표 과목 먼저, 그다음 2022 개정 보통·전문 교과 목록.
// 기준·최소·최대는 총론 원문 기본값(creditRule), 학교가 넣은 값이 있으면 그 값. 고칠 수 있는 줄은 이 편제표에 있는 과목만.
function ruleRows(cur) {
  const mine = new Map();
  for (const x of [...cur.subjects].sort(byCategory)) if (!mine.has(x.name)) mine.set(x.name, withRule(x));
  return [...[...mine.values()].map((x) => ({ ...x, mine: true })), ...OPTIONS.subjects.filter((x) => !mine.has(x.name)).map((x) => ({ ...withRule(x), mine: false }))]
    .map((x) => ({ name: x.name, category: x.category, type: x.type, base: x.base, min: x.min_credit, max: x.max_credit, dept: x.dept ?? '', mine: x.mine, special: isSpecial(x) }));
}

// 한 칸씩 바로 저장: { area, value } 필수 이수 학점 / { name, field: base·min·max·dept, value } 그 이름의 과목 모두
function setRule(cur, input) {
  if (input.area != null) {
    const v = int(input.value);
    if (!areasOf().includes(input.area)) return ['교과(군)를 찾지 못했어요.'];
    if (v === null || !okInt(v, 0, 100)) return [`${input.area} 필수 이수 학점을 0~100 사이 숫자로 넣어 주세요.`];
    cur.standards = standardsOf(cur);
    cur.standards.required[input.area] = v;
    return [];
  }
  const list = cur.subjects.filter((x) => x.name === input.name);
  const key = { base: 'base', min: 'min_credit', max: 'max_credit', dept: 'dept' }[input.field];
  if (!list.length || !key) return ['이 편제표에 있는 과목만 고칠 수 있어요.'];
  if (key === 'dept') {
    const v = String(input.value ?? '').trim();
    if (v.length > 20) return [`${input.name}: 담당 교사 소속은 20자 안으로 넣어 주세요.`];
    list.forEach((x) => { x.dept = v; });
    return [];
  }
  const v = int(input.value);
  if (!okInt(v, 1, 10)) return [`${input.name}: 기준·최소·최대 학점은 비우거나 1~10 사이 숫자로 넣어 주세요.`];
  const r = withRule({ ...list[0], [key]: v });
  if (r.min_credit != null && r.max_credit != null && r.min_credit > r.max_credit) return [`${input.name}: 최소 운영 학점이 최대보다 커요.`];
  list.forEach((x) => { x[key] = v; });
  return [];
}

// 처음 값으로 되돌리기: 기준 학점·필수 이수 학점과 과목별 기준·최소·최대를 총론 기본값으로 (담당교과는 그대로)
function resetRules(cur) {
  delete cur.standards;
  cur.subjects.forEach((x) => { delete x.base; delete x.min_credit; delete x.max_credit; });
  return cur;
}

// 교육청 제출 파일 3장(세로·가로·점검표) 상태 (피그마 161:16065 잠김 · 161:16280 저장 완료).
// 점검 탭을 열면 그때 편제표 내용의 지문을 남긴다. 그 뒤 과목을 고치면 지문이 달라져 '점검 전'(제출 파일 잠김)으로 돌아간다.
const contentSig = (cur) => require('node:crypto').createHash('sha1')
  .update(JSON.stringify([cur.subjects, cur.groups, cur.cca, cur.standards ?? null, cur.classes ?? null])).digest('hex');
function markChecked(cur) {
  const sig = contentSig(cur);
  if (cur.checked?.sig === sig) return false;
  cur.checked = { at: new Date().toISOString(), sig };
  return true;
}
function submitState(cur) {
  const sig = contentSig(cur);
  const checked = cur.checked?.sig === sig;
  const saved = checked && cur.submitted?.sig === sig ? cur.submitted : null;
  return { checked, checkedAt: checked ? cur.checked.at : null, savedAt: saved?.at ?? null, savedFile: saved?.file ?? null };
}
const markSubmitted = (cur, file) => { cur.submitted = { at: new Date().toISOString(), file: path.basename(file), sig: contentSig(cur) }; };

// 2022 개정 총론 표 3 주석 ⑥. 창체 제외, 정수 학점으로 넘지 않는 최대치.
function kmeLimit(st,total,entryYear){
  return st.kme_max+(Number(entryYear)>=2025?Math.floor(Math.max(0,total-st.subject)/2):0);
}
module.exports = {
  kmeLimit,
  SEMS, OPTIONS, readCurriculumFile, parseCurriculumSheet, semesterTotals, entryYearOf, curriculumPath, readCurriculum, writeCurriculum, newCurriculum,
  curriculumSummary, autoClasses, validateSubject, upsertSubject, removeSubject, validateGroups, applyGroups,
  REQUIRED_AREAS, DEFAULT_STANDARDS, setSchoolKind, areasOf, areaOf, KIND_RULES, kmeApplies: () => kindRules().kme, creditRule, requiredArea, standardsOf, validateStandards, applyStandards, checkCurriculum, yearView, matchEnrollment, emptyCurriculum, findPreviousCurriculum, copyCurriculum,
  listPreviousCurricula, ambiguousOptions, resolveAmbiguous, setCcaTotal, ruleRows, setRule, resetRules, markChecked, submitState, markSubmitted,
};

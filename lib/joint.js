// S29 공동교육과정 (decisions 27). 우리 학교 학생이 다른 학교·온라인·대학·학교 밖에서 듣는 과목.
// 교점은 성적을 만들지 않고, 누가 무엇을 언제 듣는지와 거점학교에서 성적·세특을 받았는지만 관리한다.
// 수강신청에도 같은 과목이 있으면 그 학생의 그 과목은 이동반 배정에서 뺀다 (schedule.groupData).

const { OPTIONS, curriculumSummary } = require('./curriculum');

const TYPES = ['학교 간 공동교육과정', '온라인 공동교육과정', '대학 연계 공동교육과정', '학교 밖 교육'];
const normName = (n) => String(n).replace(/\s+/g, '').replace(/II$/, 'Ⅱ').replace(/I$/, 'Ⅰ');
const keyOf = (no, subject) => `${no}|${normName(subject)}`;

// 이동반 배정에서 뺄 (학번|과목) 묶음
const jointKeys = (doc) => new Set((doc.joint ?? []).map((j) => keyOf(j.student_no, j.subject)));

const clean = (v) => String(v ?? '').trim();
function validateJoint(doc, input) {
  const errors = [];
  const no = clean(input.student_no);
  if (!/^\d{4,6}$/.test(no)) errors.push('학번을 숫자 4~6자리로 넣어 주세요.');
  else if (doc.student.length && !doc.student.some((s) => s.student_no === no)) errors.push(`학번 ${no} 학생이 수강신청 결과에 없어요. 학번을 확인해 주세요.`);
  const subject = clean(input.subject);
  if (!subject) errors.push('과목 이름을 넣어 주세요.');
  else if (subject.length > 40) errors.push('과목 이름은 40자 안으로 넣어 주세요.');
  if (!TYPES.includes(input.type)) errors.push('유형을 골라 주세요.');
  if (!OPTIONS.category.includes(input.category)) errors.push('교과(군)를 골라 주세요. 학생별 이수학점(국·수·영 합 등)에 들어가요.');
  for (const [k, label] of [['school', '개설학교'], ['when', '요일·시간']]) if (clean(input[k]).length > 40) errors.push(`${label}은(는) 40자 안으로 넣어 주세요.`);
  const credit = clean(input.credit);
  if (credit && !(Number.isInteger(Number(credit)) && Number(credit) >= 1 && Number(credit) <= 10)) errors.push('학점은 비우거나 1~10 사이 숫자로 넣어 주세요.');
  if (subject && (doc.joint ?? []).some((j) => keyOf(j.student_no, j.subject) === keyOf(no, subject))) errors.push(`${no} 학생의 "${subject}"은(는) 이미 있어요.`);
  return errors;
}

// 이 학생이 수강신청에서 고른 같은 과목 (없으면 null)
function enrolledSubject(doc, no, subject) {
  const ids = new Set(doc.enrollment.filter((e) => e.student_no === no).map((e) => e.subject_id));
  return doc.subject.find((s) => ids.has(s.id) && normName(s.name) === normName(subject)) ?? null;
}

function addJoint(doc, input) {
  doc.joint ??= [];
  const j = {
    id: Math.max(0, ...doc.joint.map((x) => x.id)) + 1, student_no: clean(input.student_no), subject: clean(input.subject), type: input.type, category: input.category,
    school: clean(input.school), when: clean(input.when), credit: clean(input.credit) ? Number(input.credit) : null, received: false,
  };
  doc.joint.push(j);
  // 이미 배정했으면 그 과목 배정만 지운다 (그 분반 자리가 빈다)
  const s = enrolledSubject(doc, j.student_no, j.subject);
  if (s) doc.assignment = doc.assignment.filter((a) => !(a.student_no === j.student_no && a.subject_id === s.id));
  return doc;
}

function removeJoint(doc, id) {
  const j = (doc.joint ?? []).find((x) => x.id === id);
  if (!j) return doc;
  doc.joint = doc.joint.filter((x) => x.id !== id);
  // 배정을 이미 했으면 그 과목을 '미배정·다시 확인'으로 되돌린다 (S13과 같은 표시)
  const s = enrolledSubject(doc, j.student_no, j.subject);
  if (s && doc.assignment.length && !doc.assignment.some((a) => a.student_no === j.student_no && a.subject_id === s.id)) {
    doc.assignment.push({ student_no: j.student_no, subject_id: s.id, section_id: null, manual: false, recheck: true });
  }
  return doc;
}

function setReceived(doc, id, on) {
  const j = (doc.joint ?? []).find((x) => x.id === id);
  if (j) j.received = Boolean(on);
  return doc;
}

// cur(편제표)가 있으면 같은 이름 과목의 교과(군)·학점을 화면에서 미리 채우도록 함께 보낸다
function jointSummary(doc, cur, region) {
  const name = new Map(doc.student.map((s) => [s.student_no, s.name]));
  const s = cur ? curriculumSummary(cur) : null;
  const known = s ? [...s.school, ...s.groups.flatMap((g) => g.subjects)].map((x) => ({ name: x.name, category: x.category, credit: x.credit })) : [];
  const list = [...(doc.joint ?? [])].sort((a, b) => a.student_no.localeCompare(b.student_no) || a.id - b.id)
    .map((j) => ({ ...j, name: name.get(j.student_no) ?? '', fromEnroll: enrolledSubject(doc, j.student_no, j.subject)?.name ?? null }));
  return { types: TYPES, categories: OPTIONS.category, known, region: region ?? doc.work.joint_region ?? '', list, received: list.filter((j) => j.received).length };
}

function setCategory(doc, id, category) {
  const j = (doc.joint ?? []).find((x) => x.id === id);
  if (j && OPTIONS.category.includes(category)) j.category = category;
  return doc;
}

// D4 명단 파일 올리기 (피그마 '명단 올린 직후'). 도교육청 명단은 시·도마다 양식이 달라서(사용자 2026-12-28)
// 꼭 필요한 칸만 이름으로 찾는다: 이름·과목(제목 줄), 학교명(우리 학교 줄만), 학번 또는 학년·반·번호. 나머지 칸은 있으면 쓴다.
const { ParseError, readWorkbook } = require('./feedback');
const HEAD = {
  home: ['학교명', '소속학교', '소속 학교', '학교'], no: ['학번'], grade: ['학년'], cls: ['반'], num: ['번호'],
  name: ['이름', '성명', '학생명'], subject: ['과목', '과목명', '강좌명', '강좌'], type: ['종류', '유형', '구분', '공동교육과정 유형'],
  school: ['개설학교', '거점학교', '개설(거점)학교', '운영학교', '개설 학교'], day: ['요일'], time: ['시간', '교시', '수업시간', '수업 시간'],
  credit: ['학점'], category: ['교과', '교과(군)'],
};
const typeOf = (t) => (/온라인/.test(t) ? TYPES[1] : /대학/.test(t) ? TYPES[2] : /학교\s*밖/.test(t) ? TYPES[3] : TYPES[0]);
const cellText = (c) => (c == null ? '' : String(c.text ?? '').trim());
const digits = (v) => String(v).replace(/[^\d]/g, '');

async function readJointFile(file) {
  const ws = (await readWorkbook(file)).worksheets[0];
  const common=ws.name==='공동교육과정 입력';
  let headRow = null;
  const cols = {};
  for (let r = 1; r <= Math.min(ws.rowCount, 15) && !headRow; r++) {
    const vals = [];
    for (let c = 1; c <= ws.columnCount; c++) vals.push(cellText(ws.getRow(r).getCell(c)));
    if (vals.some((v) => HEAD.name.includes(v)) && vals.some((v) => HEAD.subject.includes(v))) {
      headRow = r;
      for (const [k, names] of Object.entries(HEAD)) { const i = vals.findIndex((v) => names.includes(v)); if (i >= 0) cols[k] = i + 1; }
    }
  }
  if (!headRow) throw new ParseError('위쪽 15줄 안에서 "이름"과 "과목" 칸을 찾지 못했어요. 공동교육과정 명단 파일이 맞는지 확인해 주세요.');
  const get = (row, k) => (cols[k] ? cellText(row.getCell(cols[k])) : '');
  const rows = [];
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const name = get(row, 'name');
    if(common ? !Object.keys(cols).some(k=>get(row,k)) : (!name || !get(row,'subject') && !get(row,'no')))continue; // 빈 줄·합계 줄
    const credit = Number(get(row, 'credit'));
    rows.push({
      common,templateError: !common?'':!/^\d{4,6}$/.test(get(row,'no'))?'학번을 확인해 주세요':!name?'이름을 입력해 주세요':!TYPES.includes(get(row,'type'))?'종류를 선택해 주세요':!OPTIONS.category.includes(get(row,'category'))?'교과(군)를 선택해 주세요':!(Number.isInteger(credit)&&credit>=1&&credit<=20)?'학점을 확인해 주세요':'',
      row: r, home: get(row, 'home'), student_no: digits(get(row, 'no')), grade: digits(get(row, 'grade')), cls: digits(get(row, 'cls')), num: digits(get(row, 'num')),
      name, subject: get(row, 'subject'), type: typeOf(get(row, 'type')), school: get(row, 'school'),
      when: [get(row, 'day'), get(row, 'time')].filter(Boolean).join(' '), credit: Number.isInteger(credit) && credit > 0 ? credit : null, category: get(row, 'category'),
    });
  }
  if (!rows.length) throw new ParseError('학생 줄이 하나도 없어요. 제목 줄 아래에 이름과 과목이 있는지 확인해 주세요.');
  return rows;
}

// "○○고"와 "○○고등학교"를 같은 학교로 본다
const sameSchool = (a, b) => {
  const n = (s) => String(s).replace(/\s+/g, '').replace(/고등학교$/, '고').replace(/학교$/, '');
  return n(a) === n(b);
};
// 명단 줄의 학생을 우리 학교 학생에서 찾는다: 학번 → 학년·반·번호(새 반·번호, 없으면 지금 학번) → 이름이 한 명뿐일 때
function findStudent(doc, r) {
  const list = doc.student;
  if (r.student_no) {
    const s = list.find((x) => x.student_no === r.student_no || x.new_student_no === r.student_no);
    if (s) return s;
  }
  if (r.cls && r.num) {
    const s = list.find((x) => Number(x.new_class) === Number(r.cls) && Number(x.new_number) === Number(r.num))
      ?? list.find((x) => [`${r.grade}${r.cls}${r.num.padStart(2, '0')}`, `${r.grade}${r.cls.padStart(2, '0')}${r.num.padStart(2, '0')}`].includes(x.student_no));
    if (s) return s;
  }
  const same = list.filter((x) => x.name === r.name);
  return same.length === 1 ? same[0] : null;
}

// 줄마다 우리 학교인지·학생이 누구인지·문제가 있는지 본다. 교과(군)가 없으면 편제표의 같은 이름 과목에서 가져온다
function checkJointRows(doc, rows, cur, schoolName = '') {
  const s = cur ? curriculumSummary(cur) : null;
  const known = new Map(s ? [...s.school, ...s.groups.flatMap((g) => g.subjects)].map((x) => [normName(x.name), x]) : []);
  const have = jointKeys(doc);
  const seen = new Set();
  return rows.map((r) => {
    if (r.home && schoolName && !sameSchool(r.home, schoolName)) return { ...r, other: true, problem: '' }; // 다른 학교 학생은 뺀다
    const st = doc.student.length ? findStudent(doc, r) : null;
    const wrongNo=r.templateError!==undefined && r.common && st && ![st.student_no,st.new_student_no].includes(r.student_no);
    const no = st?.student_no ?? r.student_no;
    const k = known.get(normName(r.subject));
    const category = OPTIONS.category.includes(r.category) ? r.category : k?.category ?? '';
    const key = keyOf(no, r.subject);
    const problem = r.templateError || (wrongNo ? "학번을 확인해 주세요" : doc.student.length && !st ? '우리 학교 학생 중에서 찾지 못했어요'
      : !no ? '학번이나 학년·반·번호가 없어요'
        : st && r.name && st.name && st.name !== r.name ? `이름이 달라요 (우리 학교: ${st.name})`
          : !r.subject ? '과목 이름이 비어 있어요'
            : have.has(key) ? '이미 있는 학생·과목이에요'
              : seen.has(key) ? '같은 줄이 두 번 있어요' : '');
    if (!problem) seen.add(key); // 문제 있는 줄은 빼고 같은 줄을 센다
    return { ...r, student_no: no, category, credit: r.credit ?? k?.credit ?? null, problem };
  });
}

module.exports = { TYPES, jointKeys, keyOf, validateJoint, addJoint, removeJoint, setReceived, setCategory, jointSummary, readJointFile, checkJointRows };

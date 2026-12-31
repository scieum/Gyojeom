const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const c = require('../lib/curriculum');
const { ParseError } = require('../lib/enroll');
const { makeCurriculumXlsx } = require('../scripts/fixtures');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-curriculum-'));

test('S20: 나이스 편제 파일 읽기 — 학교지정·학생선택 그룹·창체, 합계가 파일과 같음', async () => {
  const f = path.join(tmp, 'c.xlsx');
  await makeCurriculumXlsx(f);
  const parsed = await c.readCurriculumFile(f);
  assert.equal(parsed.subjects.length, 14);
  assert.deepEqual(parsed.groups.map((g) => [g.name, g.min, g.max, g.credits]), [['2-1 A그룹', 2, 2, 8], ['2-2 B그룹', 1, 1, 4]]);
  const kor2 = parsed.subjects.find((s) => s.name === '공통국어2');
  assert.deepEqual([kor2.area, kor2.category, kor2.sems], ['학교지정', '국어', [0, 4, 0, 0, 0, 0]]); // 합친 칸은 위의 값을 이어 씀
  assert.equal(parsed.subjects.find((s) => s.name === '화학').group, '2-1 A그룹');
  const sum = c.curriculumSummary(c.newCurriculum(2025, parsed, 'c.xlsx'));
  assert.deepEqual(sum.totals, sum.fileTotals); // 교차 과목은 반으로 세서 나이스 합계와 같다
  assert.equal(sum.total, 44);
  assert.deepEqual(sum.ccaTotals, [3, 3, 3, 3, 3, 3]);
  assert.equal(sum.school.length, 9);
  assert.equal(sum.groups[0].subjects.length, 3);
});

test('S20: 편제표 파일은 입학년도마다 작업 파일과 같은 폴더', () => {
  const p = c.curriculumPath(path.join('C:', 'w', '2027학년도_3학년.gyojeom'), { school_year: 2027, grade: 3 });
  assert.equal(path.basename(p), '2025학년도_입학_편제표.gyojeom');
});

test('S20: 이상한 파일은 알아듣게 거절', async () => {
  await assert.rejects(c.readCurriculumFile(path.join(tmp, 'x.xls')), ParseError);
});

test('S21: 과목 더하기·고치기·지우기 — 고를 수 있는 값만, 합계 다시 계산', async () => {
  const f = path.join(tmp, 'c21.xlsx');
  await makeCurriculumXlsx(f);
  const cur = c.newCurriculum(2025, await c.readCurriculumFile(f), 'c21.xlsx');
  const base = { area: '학교지정', category: '과학', type: '일반선택', kind: '', name: '지구과학', note: '', credit: 4, sems: ['', '', '', '', '4', ''] };
  assert.deepEqual(c.validateSubject(cur, base), []);
  assert.match(c.validateSubject(cur, { ...base, category: '물리' }).join(), /교과\(군\)를 목록에서/);
  assert.match(c.validateSubject(cur, { ...base, sems: ['', '', '', '', '', ''] }).join(), /적어도 한 학기/);
  assert.match(c.validateSubject(cur, { ...base, area: '학생선택', group: '없는 그룹' }).join(), /그룹을 골라/);
  assert.match(c.validateSubject(cur, { ...base, name: '공통국어1' }).join(), /이미 있어요/);

  c.upsertSubject(cur, base);
  let sum = c.curriculumSummary(cur);
  assert.equal(sum.totals[4], 4);
  assert.equal(sum.fileTotals, null); // 고치면 나이스 합계와 비교하지 않음
  const added = cur.subjects.find((s) => s.name === '지구과학');
  c.upsertSubject(cur, { ...base, id: added.id, credit: 2, sems: ['', '', '', '', '2', ''] });
  assert.equal(c.curriculumSummary(cur).totals[4], 2);
  c.removeSubject(cur, added.id);
  assert.equal(c.curriculumSummary(cur).totals[4], 0);
  assert.equal(cur.subjects.length, 14);
});

test('S21: 빈 표로 시작, 지난해 편제표 복사', () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'prev-'));
  const empty = c.emptyCurriculum(2026);
  assert.deepEqual([empty.subjects.length, c.curriculumSummary(empty).ccaTotals.join()], [0, '3,3,3,3,3,3']);
  assert.equal(c.findPreviousCurriculum(dir, 2026), null);
  c.writeCurriculum(path.join(dir, '2024학년도_입학_편제표.gyojeom'), c.emptyCurriculum(2024));
  c.writeCurriculum(path.join(dir, '2025학년도_입학_편제표.gyojeom'), c.upsertSubject(c.emptyCurriculum(2025),
    { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] }));
  const prev = c.findPreviousCurriculum(dir, 2026);
  assert.equal(prev.year, 2025); // 가장 가까운 앞 해
  const copy = c.copyCurriculum(c.readCurriculum(prev.file), 2026);
  assert.deepEqual([copy.entry_year, copy.subjects[0].name, copy.source_file], [2026, '공통국어1', '2025학년도 입학 편제표 복사']);
});

test('S22: 선택 그룹 고치기 — 이름·학기·택 n·학점, 과목 있는 그룹은 못 지움, 개설반수·담당교과', async () => {
  const f = path.join(tmp, 'c22.xlsx');
  await makeCurriculumXlsx(f);
  const cur = c.newCurriculum(2025, await c.readCurriculumFile(f), 'c22.xlsx');
  const A = { from: '2-1 A그룹', name: '3-1 A그룹', sem: '4', min: '2', max: '2', credits: '8' };
  const B = { from: '2-2 B그룹', name: '2-2 B그룹', sem: '3', min: '1', max: '1', credits: '4' };
  const D = { from: null, name: '3-2 D그룹', sem: '5', min: '2', max: '3', credits: '6' };
  assert.match(c.validateGroups(cur, { groups: [A] }).join(), /"2-2 B그룹"에 과목이 \d+개/);
  assert.match(c.validateGroups(cur, { groups: [A, B, { ...D, name: '3-1 A그룹' }] }).join(), /두 번/);
  assert.match(c.validateGroups(cur, { groups: [A, B, { ...D, min: '4' }] }).join(), /최소가 최대보다/);
  assert.match(c.validateGroups(cur, { groups: [A, B, { ...D, sem: '' }] }).join(), /학기를 골라/);
  assert.match(c.validateGroups(cur, { classes: '0', groups: [A, B] }).join(), /학급수/);

  const chem = cur.subjects.find((s) => s.name === '화학');
  const input = { classes: '8', groups: [A, B, D], details: [{ id: chem.id, classes: '2', dept: '과학', teachers: '3' }] };
  assert.match(c.validateGroups(cur, { ...input, details: [{ id: chem.id, teachers: '2.5' }] }).join(), /화학: 교사 수/); // S50
  assert.deepEqual(c.validateGroups(cur, input), []);
  c.applyGroups(cur, input);
  const sum = c.curriculumSummary(cur);
  assert.equal(chem.group, '3-1 A그룹'); // 이름을 바꾸면 그 그룹 과목도 따라감
  assert.deepEqual(sum.totals, [17, 11, 4, 4, 8, 6]); // 8학점이 2-1에서 3-1로, 새 그룹 6학점은 3-2
  assert.deepEqual(sum.groups.map((g) => [g.name, g.sem, g.subjects.length]), [['3-1 A그룹', 4, 3], ['2-2 B그룹', 3, sum.groups[1].subjects.length], ['3-2 D그룹', 5, 0]]);
  assert.equal(sum.fileTotals, null);
  assert.deepEqual([sum.classes, chem.classes, chem.dept, chem.teachers], [8, 2, '과학', 3]);
  assert.deepEqual(c.validateGroups(cur, { classes: '8', groups: [{ ...A, from: '3-1 A그룹' }, { ...B }] }), []); // 빈 그룹 D는 지울 수 있음
});

test('S23: 학점 기준 — 2022 개정 기본값, 고치기, 창체 학기별 시수, 과목 기준·최소·최대 학점', async () => {
  const f = path.join(tmp, 'c23.xlsx');
  await makeCurriculumXlsx(f);
  const cur = c.newCurriculum(2025, await c.readCurriculumFile(f), 'c23.xlsx');
  const st = c.curriculumSummary(cur).standards;
  assert.deepEqual([st.total, st.subject, st.cca, st.kme_max], [192, 174, 18, 81]);
  assert.equal(Object.values(st.required).reduce((a, n) => a + n, 0), 84); // decisions 21: 필수 84
  assert.deepEqual(['한국사', '통합사회1', '정보', '일본어'].map((name, i) => c.requiredArea({ name, category: ['사회(역사/도덕 포함)', '사회(역사/도덕 포함)', '기술·가정/정보', '제2외국어/한문'][i] })), ['한국사', '사회', '생활·교양', '생활·교양']);

  const chem = cur.subjects.find((s) => s.name === '화학');
  const input = { ...st, required: { ...st.required, 한국사: '5' }, ccaRows: cur.cca.map((r) => ({ sems: r.sems.map(String) })), subjects: [{ id: chem.id, base: '4', min: '3', max: '5' }] };
  assert.deepEqual(c.validateStandards(cur, input), []);
  assert.match(c.validateStandards(cur, { ...input, total: '' }).join(), /총 이수 학점/);
  assert.match(c.validateStandards(cur, { ...input, subjects: [{ id: chem.id, base: '4', min: '5', max: '3' }] }).join(), /최소 학점이 최대보다/);
  const big = cur.cca.map((r) => ({ sems: r.sems.map(String) }));
  big[0].sems[0] = '8';
  assert.match(c.validateStandards(cur, { ...input, ccaRows: big }).join(), /1-1 창체 합이 10/);

  input.ccaRows[0].sems = ['2', '2', '1', '1', '0', ''];
  c.applyStandards(cur, input);
  const sum = c.curriculumSummary(cur);
  assert.equal(sum.standards.required.한국사, 5);
  assert.deepEqual(sum.ccaTotals, [4, 4, 3, 3, 2, 2]);
  assert.equal(cur.cca[0].credit, 6);
  assert.deepEqual([chem.base, chem.min_credit, chem.max_credit], [4, 3, 5]);
});

test('S24: 점검 — 총 학점, 교과(군) 필수 범위, 공통 먼저, 운영 학점, 체육 매 학기, 같은 과목 같은 학점, 학기 단위, Ⅰ→Ⅱ', async () => {
  const f = path.join(tmp, 'c24.xlsx');
  await makeCurriculumXlsx(f);
  const cur = c.newCurriculum(2025, await c.readCurriculumFile(f), 'c24.xlsx');
  const get = () => Object.fromEntries(c.checkCurriculum(cur).map((i) => [i.no, i]));
  let r = get();
  assert.equal(r['20'].status, 'fail'); // 가짜 편제표는 교과 44학점뿐
  const area = Object.fromEntries(r['21'].rows.slice(1).map(([a, need, span, st]) => [a, [span, st]]));
  assert.deepEqual([area.국어, area.수학, area.과학, area.한국사], [['8', 'ok'], ['8~12', 'ok'], ['4~8', 'fail'], ['0', 'fail']]); // 과학: A그룹 택2 중 기하 하나만 다른 교과
  assert.match(r['24'].detail, /체육이 없는 학기: 1-2/);
  assert.deepEqual(['22', '25', '28', '29a'].map((n) => r[n].status), ['ok', 'ok', 'ok', 'ok']);
  assert.equal(r['23'].status, 'ok'); // 기준표가 비면 총론 기본값으로 봄
  assert.equal(r['27'].status, 'guide'); // 제2외국어 1과목
  assert.equal(r['27b'].status, 'ok'); // 일본어가 B그룹(선택)에 있어 선택권 있음

  const base = { area: '학교지정', type: '일반선택', kind: '', note: '' };
  c.upsertSubject(cur, { ...base, category: '국어', name: '문학', credit: 4, sems: [4, 0, 0, 0, 0, 0] }); // 공통국어2(1-2)보다 먼저
  c.upsertSubject(cur, { ...base, category: '영어', name: '영어 II', credit: 4, sems: [0, 0, 4, 0, 0, 0] }); // 영어Ⅰ과 같은 2-1
  c.upsertSubject(cur, { ...base, category: '과학', name: '물리학', credit: 3, sems: [0, 0, 0, 3, 0, 0] }); // A그룹 물리학은 4학점
  c.upsertSubject(cur, { ...base, category: '과학', name: '지구과학', credit: 4, sems: [0, 0, 0, 2, 2, 0] }); // 두 학기에 걸침
  cur.subjects.find((s) => s.name === '화학').min_credit = 5;
  r = get();
  assert.match(r['22'].detail, /문학\(1-1\)/);
  assert.match(r['25'].detail, /물리학\(4·3학점\)/);
  assert.match(r['28'].detail, /지구과학/);
  assert.match(r['29a'].detail, /영어 II/);
  assert.match(r['23'].detail, /화학 4학점\(5~5\)/);
});

test('S26: 교육청 제출 파일(세로·가로·점검표)과 시수취합용 파일', async () => {
  const ExcelJS = require('exceljs');
  const x = require('../lib/curriculum-export');
  const f = path.join(tmp, 'c26.xlsx');
  await makeCurriculumXlsx(f);
  const cur = c.newCurriculum(2025, await c.readCurriculumFile(f), 'c26.xlsx');
  cur.classes = 8;
  Object.assign(cur.subjects.find((s) => s.name === '화학'), { classes: 2, dept: '과학' });

  const out = path.join(tmp, 'submit.xlsx');
  await require('../lib/curriculum-submit').writeSubmission(cur, out, new Date(), '테스트고');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(out);
  // 학교 매크로 '교육과정 편제 및 점검 프로그램'과 같은 시트 3개 (사용자 2026-12-31)
  assert.deepEqual(wb.worksheets.map((ws) => ws.name), ['교육과정편제표', '교육과정편제표(가로)', '교육과정편성점검표']);
  const v = wb.getWorksheet('교육과정편제표');
  assert.equal(v.getCell('B2').value, '테스트고 2025학년도 입학생 교육과정 편제표');
  const geo = v.getColumn(5).values.findIndex((t) => t === '기하');
  const semCell = v.getCell(geo, 8 + 2); // 2-1 칸
  assert.equal(semCell.value, '택2\n8학점');
  assert.equal(v.getCell(geo + 2, 10).master.address, semCell.address); // 그룹 과목 3줄이 한 칸으로 합쳐짐
  const sum = v.getColumn(2).values.findIndex((t) => t === '교과 합계');
  assert.deepEqual(v.getRow(sum).values.slice(8, 15), [17, 11, 12, 4, 0, 0, 44]);
  assert.equal(v.getRow(v.rowCount).getCell(2).value, '총 합계');
  const h = wb.getWorksheet('교육과정편제표(가로)');
  assert.equal(h.getCell('B6').value, '1학년 1학기 (2025년)');
  const check = wb.getWorksheet('교육과정편성점검표');
  const texts = [];
  check.eachRow((row) => row.eachCell((c) => texts.push(String(c.value))));
  assert.ok(texts.some((t) => t.startsWith('□ 수학·영어 Ⅱ 과목은')));
  assert.ok(texts.includes('충족') || texts.includes('미충족'));

  const rows = x.hoursRows(cur);
  assert.equal(rows.length, 16); // 학교 지정 과목·학기 11줄(교차 음악·미술은 두 학기) + 선택 과목 5줄
  assert.deepEqual(rows.find((r) => r[3] === '공통국어1'), [2025, '1-1', '공통과목', '공통국어1', 4, '지정', 8, '국어', '2025학년도 1학기', '국어', null]);
  assert.deepEqual(rows.find((r) => r[3] === '화학'), [2025, '2-1', '일반선택', '화학', 4, '선택', 2, '과학', '2026학년도 1학기', '과학', '2-1 A그룹 택2']);
});

test('S27: 한 학년도의 1~3학년 편제표 — 학년마다 그 입학년도 편제표의 두 학기', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'year-'));
  const f = path.join(tmp, 'c27.xlsx');
  await makeCurriculumXlsx(f);
  c.writeCurriculum(path.join(dir, '2026학년도_입학_편제표.gyojeom'), c.newCurriculum(2026, await c.readCurriculumFile(f), 'c27.xlsx'));
  const y1 = c.emptyCurriculum(2027);
  c.upsertSubject(y1, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] });
  c.writeCurriculum(path.join(dir, '2027학년도_입학_편제표.gyojeom'), y1);
  const [g1, g2, g3] = c.yearView(dir, 2027);
  assert.deepEqual([g1.entryYear, g1.sems, g1.school.map((x) => x.name), g1.totals], [2027, ['1-1', '1-2'], ['공통국어1'], [4, 0]]);
  assert.deepEqual([g2.entryYear, g2.sems, g2.totals], [2026, ['2-1', '2-2'], [12, 4]]);
  assert.deepEqual(g2.groups.map((g) => [g.name, g.half, g.credits]), [['2-1 A그룹', 0, 8], ['2-2 B그룹', 1, 4]]);
  assert.deepEqual([g3.entryYear, g3.found], [2025, false]);
  // 학년도 보기 저장 (피그마 635:24967): 선택 그룹은 첫 과목 줄의 그 학기 칸에 '택n 학점', 편제표 없는 학년은 시트 없음
  const yf = require('../lib/curriculum-year-file');
  const r2 = yf.rows(g2);
  assert.deepEqual(r2.find((r) => r[0] === '학생 선택').slice(0, 2), ['학생 선택', 'A그룹']);
  assert.ok(r2.some((r) => /^택\d/.test(r[3]) && / 8$/.test(r[3])));
  const wb = yf.xlsx({ schoolYear: 2027, grades: [g1, g2, g3] });
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['1학년', '2학년']);
  assert.equal(wb.getWorksheet('1학년').getCell('A1').value, '2027학년도 1학년 (2027학년도 입학)');
  assert.match(yf.html({ schoolYear: 2027, grades: [g1, g2, g3] }, '교점고'), /size:A4 landscape/);
});

test('S28: 수강신청 결과와 편제표 맞춰 보기 — 편제표에 없는 과목, 학기가 다른 과목, 신청 파일에 없는 선택 과목', () => {
  const cur = c.emptyCurriculum(2025);
  cur.groups.push({ name: '3-1 A그룹', sem: 4, min: 2, max: 2, credits: 8 }, { name: '3-2 B그룹', sem: 5, min: 1, max: 1, credits: 4 });
  const sel = (name, group) => c.upsertSubject(cur, { area: '학생선택', group, category: '과학', type: '일반선택', name, credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  sel('물리학 II', '3-1 A그룹'); sel('화학', '3-1 A그룹'); sel('기하', '3-1 A그룹'); sel('생명과학', '3-2 B그룹');
  const enroll = [
    { name: '물리학Ⅱ', semester: 1 }, { name: '화 학', semester: 1 }, // 띄어쓰기·로마 숫자 차이는 같은 과목
    { name: '기하', semester: 2 }, // 편제표는 3-1
    { name: '확률과 통계', semester: 1 }, // 편제표에 없음
  ];
  const m = c.matchEnrollment(cur, enroll, 3);
  assert.deepEqual(m.sems, ['3-1', '3-2']);
  assert.deepEqual(m.missing, ['확률과 통계']);
  assert.deepEqual(m.otherSem, [{ name: '기하', asked: '3-2', plan: '3-1' }]);
  assert.deepEqual(m.notEnrolled, [{ name: '생명과학', group: '3-2 B그룹' }]);
});

test('과목 기준표 기본값 — 2022 개정 총론 <표 3>·<표 5>', () => {
  const r = (name, type, category = '국어') => Object.values(c.creditRule({ name, type, category }));
  assert.deepEqual(r('공통국어1', '공통과목'), [4, 3, 4]);
  assert.deepEqual(r('한국사1', '공통과목', '사회(역사/도덕 포함)'), [3, 3, 3]);
  assert.deepEqual(r('과학탐구실험2', '공통과목', '과학'), [1, 1, 1]);
  assert.deepEqual(r('문학', '일반선택'), [4, 3, 5]);
  assert.deepEqual(r('체육1', '일반선택', '체육'), [3, 2, 4]);
  assert.deepEqual(r('정보', '일반선택', '기술·가정/정보'), [4, 3, 5]);
  assert.deepEqual(r('스포츠 문화', '진로선택', '체육'), [2, 1, 2]);
  assert.deepEqual(r('스포츠과학', '진로선택', '체육'), [2, 1, 2]);
  assert.deepEqual(r('생애 설계와 자립', '융합선택', '기술·가정/정보'), [2, 1, 2]); // 1학점 또는 2학점
  assert.deepEqual(r('아동발달과 부모', '융합선택', '기술·가정/정보'), [4, 3, 5]);
  assert.deepEqual(r('전공 실무', '전문교과'), [null, null, null]);
});

test('개설반수 기본값: 비면 학급 수, 교차 과목은 절반(올림), 직접 넣은 값은 그대로', () => {
  const { autoClasses } = require('../lib/curriculum');
  assert.strictEqual(autoClasses({ note: '' }, 8), 8);
  assert.strictEqual(autoClasses({ note: '교차' }, 8), 4);
  assert.strictEqual(autoClasses({ note: '교차' }, 7), 4);
  assert.strictEqual(autoClasses({ note: '교차', classes: 3 }, 8), 3);
  assert.strictEqual(autoClasses({ note: '교차' }, null), null);
});

// D8 편제표 남은 기능 (docs/audit-2026-12-29/curriculum.md '기능 없음(큰 작업)')
test('D8: 나이스 파일 읽기 실패 — 어느 단계에서 막혔는지', async () => {
  const bad = path.join(tmp, 'bad.txt');
  fs.writeFileSync(bad, 'x');
  await assert.rejects(c.readCurriculumFile(bad), (e) => e.steps.map((x) => x.state).join() === 'bad,skip,skip,skip');
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('s').addRow(['과목', '학점', '1-1']);
  const f = path.join(tmp, 'nosem.xlsx');
  await wb.xlsx.writeFile(f);
  await assert.rejects(c.readCurriculumFile(f), (e) => e instanceof ParseError && e.steps.map((x) => x.state).join() === 'ok,ok,bad,skip');
});

test('D8: 학점이 애매한 교차·무학기 과목만 묻고, 고른 대로 학기를 나눔', async () => {
  const f = path.join(tmp, 'ask.xlsx');
  await makeCurriculumXlsx(f);
  const cur = c.newCurriculum(2025, await c.readCurriculumFile(f), 'ask.xlsx');
  cur.ask = cur.subjects.filter((x) => c.ambiguousOptions(x)).map((x) => x.id);
  const ask = c.curriculumSummary(cur).ask;
  assert.deepEqual(ask.map((x) => [x.name, x.options.join('/')]), [['음악', '3 · 0/0 · 3/반마다 번갈아'], ['미술', '3 · 0/0 · 3/반마다 번갈아']]); // 학생 선택 무학기는 묻지 않음
  assert.deepEqual(c.ambiguousOptions({ note: '무학기', credit: 4, sems: [0, 0, 4, 4, 0, 0] }).map((o) => [o.label, o.note]), [['2 · 2', '무학기'], ['4 · 0', ''], ['0 · 4', '']]);
  assert.deepEqual(c.resolveAmbiguous(cur, [{ id: ask[0].id, pick: 0 }]), ['학점이 애매한 과목을 모두 골라 주세요.']);
  assert.deepEqual(c.resolveAmbiguous(cur, [{ id: ask[0].id, pick: 0 }, { id: ask[1].id, pick: 2 }]), []);
  const [music, art] = ['음악', '미술'].map((n) => cur.subjects.find((x) => x.name === n));
  assert.deepEqual([music.sems.join(), music.note, art.sems.join(), art.note], ['3,0,0,0,0,0', '', '3,3,0,0,0,0', '교차']);
  assert.equal(cur.file_totals, null); // 학기가 바뀌었으니 나이스 합계와는 비교하지 않음
  assert.equal(c.curriculumSummary(cur).ask.length, 0);
});

test('D8: 지난해 편제표 고르기 — 여러 해 목록, 함께 가져올 것', () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'list-'));
  const from = c.emptyCurriculum(2024);
  from.groups = [{ name: '2-1 A그룹', sem: 2, min: 1, max: 1, credits: 4 }];
  from.classes = 8;
  from.cca[0].sems = [2, 2, 2, 2, 2, 2];
  c.upsertSubject(from, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] });
  c.upsertSubject(from, { area: '학생선택', group: '2-1 A그룹', category: '과학', type: '일반선택', name: '화학', credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  from.subjects[0].dept = '국어';
  c.writeCurriculum(path.join(dir, '2024학년도_입학_편제표.gyojeom'), from);
  c.writeCurriculum(path.join(dir, '2025학년도_입학_편제표.gyojeom'), c.emptyCurriculum(2025));
  assert.deepEqual(c.listPreviousCurricula(dir, 2026).map((x) => [x.year, x.subjects]), [[2025, 0], [2024, 2]]);
  // 2023 입학처럼 앞선 해가 없으면 뒤 해도 가까운 해부터 고른다 (370:19680)
  assert.deepEqual(c.listPreviousCurricula(dir, 2023, true).map((x) => x.year), [2024, 2025]);
  assert.deepEqual(c.listPreviousCurricula(dir, 2023).map((x) => x.year), []);
  const copy = c.copyCurriculum(from, 2026, { groups: false, details: false, cca: false });
  assert.deepEqual([copy.subjects.map((x) => x.name), copy.groups.length, copy.classes, copy.subjects[0].dept, copy.cca[0].sems.join()], [['공통국어1'], 0, undefined, undefined, '1,1,1,1,1,1']);
});

test('D8: 창체 칸에서 학기 합 고치기 — 자율·자치에서 늘리고 줄임', () => {
  const cur = c.emptyCurriculum(2026);
  assert.deepEqual(c.setCcaTotal(cur, 2, 4), []);
  assert.deepEqual(cur.cca.map((r) => r.sems[2]), [2, 1, 1]);
  c.setCcaTotal(cur, 2, 3);
  assert.deepEqual(cur.cca.map((r) => r.sems[2]), [1, 1, 1]); // 되돌리면 처음과 같다
  c.setCcaTotal(cur, 2, 1);
  assert.deepEqual(cur.cca.map((r) => r.sems[2]), [0, 0, 1]);
  assert.match(c.setCcaTotal(cur, 2, 10)[0], /0~9/);
});

test('D8: 과목 기준표 — 편제표 과목 먼저, 고치기와 처음 값으로 되돌리기', () => {
  const cur = c.emptyCurriculum(2026);
  c.upsertSubject(cur, { area: '학교지정', category: '수학', type: '융합선택', name: '실용 통계', credit: 4, sems: [0, 0, 0, 0, 2, 2], note: '무학기' });
  const rows = c.ruleRows(cur);
  assert.deepEqual([rows[0].name, rows[0].mine, rows[0].base, rows[0].min, rows[0].max], ['실용 통계', true, 4, 3, 5]);
  assert.equal(rows.length, c.OPTIONS.subjects.length); // 실용 통계는 목록에도 있어 한 번만
  assert.deepEqual(c.setRule(cur, { name: '실용 통계', field: 'min', value: '6' }), ['실용 통계: 최소 운영 학점이 최대보다 커요.']);
  assert.deepEqual(c.setRule(cur, { name: '실용 통계', field: 'dept', value: '수학' }), []);
  assert.deepEqual(c.setRule(cur, { area: '국어', value: '10' }), []);
  assert.deepEqual(c.setRule(cur, { name: '물리학', field: 'base', value: '3' }), ['이 편제표에 있는 과목만 고칠 수 있어요.']);
  c.setRule(cur, { name: '실용 통계', field: 'max', value: '4' });
  assert.equal(c.ruleRows(cur)[0].max, 4);
  c.resetRules(cur);
  assert.deepEqual([c.ruleRows(cur)[0].max, c.ruleRows(cur)[0].dept, c.standardsOf(cur).required.국어], [5, '수학', 8]);
});

test('D8: 교육청 제출 파일 — 점검 전 잠김, 점검 뒤 고치면 다시 잠김, 저장 완료', () => {
  const cur = c.emptyCurriculum(2026);
  assert.equal(c.submitState(cur).checked, false);
  assert.equal(c.markChecked(cur), true);
  assert.equal(c.markChecked(cur), false); // 그대로면 다시 쓰지 않음
  c.markSubmitted(cur, path.join('C:', 'x', '2026학년도_입학_편제표_검토용.xlsx'));
  assert.deepEqual([c.submitState(cur).checked, c.submitState(cur).savedFile], [true, '2026학년도_입학_편제표_검토용.xlsx']);
  c.setCcaTotal(cur, 0, 4);
  assert.deepEqual(c.submitState(cur), { checked: false, checkedAt: null, savedAt: null, savedFile: null });
});

test('전문 교과 (2022 개정 총론 <표 6>·<표 7>): 등록·고치기, 기준 학점 비움, 과목 기준표, 정렬', () => {
  const sp = require('../lib/subjects-specialized');
  assert.equal(sp.SPECIAL_SUBJECTS.length, 663);
  assert.equal(sp.SPECIAL_CATEGORIES.length, 22);
  assert.ok(sp.SPECIAL_SUBJECTS.every((x) => !x.name.includes('⋅'))); // 가운뎃점은 교점·나이스와 같은 ·
  const normal = new Set(c.OPTIONS.subjects.filter((x) => !x.special).map((x) => x.name));
  assert.ok(sp.SPECIAL_SUBJECTS.every((x) => !normal.has(x.name))); // 보통 교과와 같은 이름은 보통 교과 쪽
  const cur = c.emptyCurriculum(2026);
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] });
  assert.deepEqual(c.validateSubject(cur, { area: '학교지정', category: '기계', type: '전공실무', name: '선반 가공', credit: 4, sems: [0, 0, 4, 0, 0, 0] }), []);
  c.upsertSubject(cur, { area: '학교지정', category: '기계', type: '전공실무', name: '선반 가공', credit: 4, sems: [0, 0, 4, 0, 0, 0] });
  c.upsertSubject(cur, { area: '학교지정', category: '과학 계열', type: '진로선택', name: '고급 물리학', credit: 4, sems: [0, 0, 0, 4, 0, 0] });
  assert.deepEqual(c.validateSubject(cur, { area: '학교지정', category: '없는 교과', type: '전공실무', name: '가', credit: 4, sems: [4, 0, 0, 0, 0, 0] }), ['교과(군)를 목록에서 골라 주세요.']);
  const rows = c.ruleRows(cur);
  const lathe = rows.find((x) => x.name === '선반 가공');
  assert.deepEqual([lathe.base, lathe.min, lathe.max, lathe.special, lathe.mine], [null, null, null, true, true]); // 시·도 교육감이 정함
  assert.equal(rows.find((x) => x.name === '고급 물리학').base, null); // 계열 진로선택도 보통 교과 기본값을 쓰지 않는다
  assert.equal(rows.find((x) => x.name === '공통국어1').special, false);
  assert.equal(rows.filter((x) => x.special).length, 663);
  // 과목표 순서: 보통 교과 다음 계열, 그다음 직업 계열 교과(군)
  assert.deepEqual(c.curriculumSummary(cur).school.map((x) => x.name), ['공통국어1', '고급 물리학', '선반 가공']);
});

test('학교 유형별 필수 이수 학점과 점검 (총론 <표 3>·<표 4>, 379:20492)', (t) => {
  t.after(() => c.setSchoolKind('일반고'));
  const cur = c.emptyCurriculum(2026);
  const add = (category, type, name, credit, sem) => c.upsertSubject(cur, { area: '학교지정', category, type, name, credit, sems: [0, 1, 2, 3, 4, 5].map((i) => (i === sem ? credit : 0)) });
  add('국어', '공통과목', '공통국어1', 4, 0); add('수학', '공통과목', '공통수학1', 4, 0); add('영어', '공통과목', '공통영어1', 4, 0);
  add('기계', '전공일반', '기계 제도', 4, 1); add('기계', '전공실무', '선반 가공', 4, 2); add('과학 계열', '진로선택', '고급 물리학', 4, 3);
  const item = (no) => c.checkCurriculum(cur).find((i) => i.no === no);
  // 일반고: 지금과 같다
  assert.equal(c.setSchoolKind('일반고'), '일반고');
  assert.equal(c.areasOf().length, 9);
  assert.equal(item('21b'), undefined);
  assert.notEqual(item('26').status, 'info');
  // 특성화고·마이스터고: 국·수·영 합 24, 사회·과학 합 12, 전문 교과 80, 국·수·영 상한 없음
  assert.equal(c.setSchoolKind('마이스터고'), '특성화고');
  assert.deepEqual(c.areasOf(), ['국·수·영', '한국사', '사회·과학', '체육', '예술', '생활·교양']);
  assert.deepEqual(Object.values(c.standardsOf(cur).required).reduce((a, n) => a + n, 0), 64);
  assert.deepEqual(item('21').areas.find((a) => a.area === '국·수·영').lo, 12);
  assert.deepEqual([item('21b').status, item('21b').title], ['fail', '전문 교과 80학점 이상 (특성화고)']); // 직업 계열 8학점뿐 (과학 계열은 세지 않음)
  assert.equal(item('26').status, 'info');
  // 특목고: 예술 5·생활·교양 12, 전공 관련 선택 과목 68 (특목고 계열 전문 교과만)
  assert.equal(c.setSchoolKind('특수목적고'), '특목고');
  assert.deepEqual([c.standardsOf(cur).required.예술, c.standardsOf(cur).required['생활·교양']], [5, 12]);
  assert.match(item('21b').detail, /지금 4학점/);
  assert.equal(item('21c').status, 'memo');
  // 자율고: 원문 84·75가 맞지 않아 확인 안내
  assert.equal(c.setSchoolKind('자율형 사립고'), '자율고');
  assert.match(item('21c').detail, /84학점.*75학점/);
  // 학교가 고친 기준값은 그 유형일 때만 (일반고에서 고친 값은 특성화고에서 쓰지 않음)
  c.setSchoolKind('일반고');
  cur.standards = { ...c.DEFAULT_STANDARDS, kme_max: 70 };
  assert.equal(c.standardsOf(cur).kme_max, 70);
  c.setSchoolKind('특성화고');
  assert.equal(c.standardsOf(cur).required['국·수·영'], 24);
});

test('편제표 세로·가로 PDF는 검토용 엑셀 시트(학교 매크로 모양)를 그대로 그린다', async () => {
  const ExcelJS = require('exceljs');
  const { sheetPage } = require('../lib/curriculum-print');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cur-pdf-')), 'c.xlsx');
  await makeCurriculumXlsx(file);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const cur = c.parseCurriculumSheet(wb.worksheets[0]);
  cur.entry_year ??= 2027;
  const v = sheetPage(cur, 'vertical', '속초고등학교'), h = sheetPage(cur, 'horizontal', '속초고등학교');
  assert.match(v, /size:A4 portrait/);
  assert.match(v, /background:#0B3041/); // 짙은 남색 머리줄
  assert.match(v, /rowspan="\d+"/); // 합친 칸(택N 묶음·교과)
  assert.match(v, /속초고등학교 2027학년도 입학생 교육과정 편제표/);
  assert.match(h, /size:A4 landscape/);
  assert.match(h, /학교지정 과목<br>/); // 위쪽 요약 상자
  assert.match(h, /zoom:0\.\d+/); // A4 한 장에 맞춰 줄임
});

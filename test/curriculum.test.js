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
  const input = { classes: '8', groups: [A, B, D], details: [{ id: chem.id, classes: '2', dept: '과학' }] };
  assert.deepEqual(c.validateGroups(cur, input), []);
  c.applyGroups(cur, input);
  const sum = c.curriculumSummary(cur);
  assert.equal(chem.group, '3-1 A그룹'); // 이름을 바꾸면 그 그룹 과목도 따라감
  assert.deepEqual(sum.totals, [17, 11, 4, 4, 8, 6]); // 8학점이 2-1에서 3-1로, 새 그룹 6학점은 3-2
  assert.deepEqual(sum.groups.map((g) => [g.name, g.sem, g.subjects.length]), [['3-1 A그룹', 4, 3], ['2-2 B그룹', 3, sum.groups[1].subjects.length], ['3-2 D그룹', 5, 0]]);
  assert.equal(sum.fileTotals, null);
  assert.deepEqual([sum.classes, chem.classes, chem.dept], [8, 2, '과학']);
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
  assert.equal(r['23'].status, 'info'); // 기준표가 비면 참고만
  assert.equal(r['27'].status, 'guide'); // 제2외국어 1과목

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
  assert.match(r['23'].detail, /화학 4학점\(5~\)/);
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
  await x.writeSubmission(cur, out);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(out);
  assert.deepEqual(wb.worksheets.map((ws) => ws.name), ['세로 편제표', '가로 편제표', '점검표']);
  const v = wb.getWorksheet('세로 편제표');
  const chemRow = v.getColumn(3).values.findIndex((t) => t === '기하');
  const semCell = v.getCell(chemRow, 7 + 2); // 2-1 칸
  assert.equal(semCell.value, '2-1 A그룹\n택2\n8');
  assert.equal(v.getCell(chemRow + 2, 9).master.address, semCell.address); // 그룹 과목 3줄이 한 칸으로 합쳐짐
  const last = v.getRow(v.rowCount - 2).values; // 교과 계
  assert.deepEqual([last[1], last[6], ...last.slice(7, 13)], ['교과 계', 44, 17, 11, 12, 4, 0, 0]);
  const check = wb.getWorksheet('점검표');
  assert.ok(check.getColumn(1).values.includes('29a'));

  const rows = x.hoursRows(cur);
  assert.equal(rows.length, 16); // 학교 지정 과목·학기 11줄(교차 음악·미술은 두 학기) + 선택 과목 5줄
  assert.deepEqual(rows.find((r) => r[3] === '공통국어1'), [2025, '1-1', '공통과목', '공통국어1', 4, '지정', 8, '국어', '2025학년도 1학기', '국어', null]);
  assert.deepEqual(rows.find((r) => r[3] === '화학'), [2025, '2-1', '일반선택', '화학', 4, '선택', 2, '과학', '2026학년도 1학기', '과학', '2-1 A그룹 택2']);
});

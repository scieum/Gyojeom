const test = require('node:test');
const assert = require('node:assert');
const j = require('../lib/joint');
const schedule = require('../lib/schedule');

const base = () => ({
  work: { school_year: 2027, grade: 3 },
  student: [{ student_no: '2101', name: '학생001' }, { student_no: '2102', name: '학생002' }],
  subject: [{ id: 1, name: '물리학 II', group: '1학기 [택1]', pick: 1 }, { id: 2, name: '화학', group: '1학기 [택1]', pick: 1 }],
  enrollment: [{ student_no: '2101', subject_id: 1 }, { student_no: '2102', subject_id: 2 }],
  block_group: [{ group: '1학기 [택1]', pick: 1, blocks: 1 }],
  section: [{ id: 1, subject_id: 1, index: 1, block: 1 }, { id: 2, subject_id: 2, index: 1, block: 1 }],
  assignment: [],
  joint: [],
});
const input = { student_no: '2101', subject: '물리학Ⅱ', type: '온라인 공동교육과정', category: '과학', school: '○○고등학교', when: '화 7~8교시', credit: '4' };

test('S29: 공동교육과정 더하기 검사 — 학번·과목·유형·학점, 같은 학생 같은 과목은 한 번', () => {
  const doc = base();
  assert.deepEqual(j.validateJoint(doc, input), []);
  assert.match(j.validateJoint(doc, { ...input, student_no: '2199' }).join(), /수강신청 결과에 없어요/);
  assert.match(j.validateJoint(doc, { ...input, type: '거점형' }).join(), /유형을 골라/);
  assert.match(j.validateJoint(doc, { ...input, credit: '12' }).join(), /학점은/);
  assert.match(j.validateJoint(doc, { ...input, category: '' }).join(), /교과\(군\)를 골라/);
  j.addJoint(doc, input);
  assert.match(j.validateJoint(doc, { ...input, subject: '물리학 II' }).join(), /이미 있어요/); // 띄어쓰기·로마 숫자 차이는 같은 과목
});

test('S29: 수강신청에도 있는 공동교육과정 과목은 이동반 배정에서 빠지고, 지우면 미배정·다시 확인으로', () => {
  const doc = base();
  schedule.assignStudents(doc);
  assert.equal(doc.assignment.length, 2);
  j.addJoint(doc, input);
  assert.deepEqual(doc.assignment.map((a) => a.student_no), ['2102']); // 배정해 둔 것도 지움
  schedule.assignStudents(doc);
  assert.deepEqual(doc.assignment.map((a) => a.student_no), ['2102']); // 다시 배정해도 빠짐
  const sum = j.jointSummary(doc);
  assert.deepEqual([sum.list[0].name, sum.list[0].fromEnroll, sum.list[0].credit], ['학생001', '물리학 II', 4]);

  j.setReceived(doc, sum.list[0].id, true);
  assert.equal(j.jointSummary(doc).received, 1);
  j.removeJoint(doc, sum.list[0].id);
  assert.deepEqual(doc.assignment.find((a) => a.student_no === '2101'), { student_no: '2101', subject_id: 1, section_id: null, manual: false, recheck: true });
});

test('S29 보강: 학생별 이수학점 — 학교 지정 3년 + 이번 학년 선택 + 공동교육과정, 국·수·영 합 상한 초과', () => {
  const c = require('../lib/curriculum');
  const { studentCredits } = require('../lib/credits');
  const cur = c.emptyCurriculum(2025);
  const school = (name, category, credit) => c.upsertSubject(cur, { area: '학교지정', category, type: '공통과목', name, credit, sems: [credit, 0, 0, 0, 0, 0] });
  school('공통국어1', '국어', 40); school('공통수학1', '수학', 30); // 학교 지정만으로 국·수·영 70
  cur.groups.push({ name: '3-1 A그룹', sem: 4, min: 1, max: 1, credits: 4 });
  c.upsertSubject(cur, { area: '학생선택', group: '3-1 A그룹', category: '과학', type: '일반선택', name: '물리학 II', credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  c.upsertSubject(cur, { area: '학생선택', group: '3-1 A그룹', category: '수학', type: '일반선택', name: '화학', credit: 4, sems: [0, 0, 0, 0, 0, 0] }); // 시험용: 수학 교과로 둠
  const doc = base();
  let r = Object.fromEntries(studentCredits(doc, cur).rows.map((x) => [x.student_no, x]));
  assert.deepEqual([r['2101'].kme, r['2101'].areas.과학, r['2102'].kme], [70, 4, 74]); // 2101 물리학Ⅱ(과학), 2102 화학(수학)
  j.addJoint(doc, { ...input, subject: '심화 영어', category: '영어', credit: '8' }); // 2101 공동교육과정 영어 8
  j.addJoint(doc, { ...input, student_no: '2102', subject: '화학', category: '수학', credit: '4' }); // 수강신청과 같은 과목은 두 번 세지 않음
  const res = studentCredits({ ...doc, work: doc.work }, cur);
  r = Object.fromEntries(res.rows.map((x) => [x.student_no, x]));
  assert.deepEqual([r['2101'].kme, r['2101'].joint, r['2101'].over], [78, 8, false]);
  assert.deepEqual([r['2102'].kme, r['2102'].joint], [74, 4]);
  cur.standards = { ...c.DEFAULT_STANDARDS, kme_max: 75 };
  assert.equal(studentCredits(doc, cur).over, 1); // 2101(78)만 초과
});

test('D4: 공동교육과정 명단 파일 — 칸 이름으로 읽고, 없는 학번·중복·빈 과목은 확인할 줄로, 교과(군)는 편제표에서', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const ExcelJS = require('exceljs');
  const c = require('../lib/curriculum');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'joint-')), '명단.xlsx');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('명단');
  ws.addRow(['○○도교육청 공동교육과정 수강생']);
  ws.addRow(['학번', '성명', '과목명', '유형', '거점학교', '요일', '교시', '학점']);
  ws.addRow(['2101', '학생001', '물리학 II', '온라인 공동교육과정', '○○온라인학교', '수', '7~8교시', 2]);
  ws.addRow(['2102', '학생002', '화학', '학교간', '△△고', '화', '7~8교시', '']);
  ws.addRow(['2999', '학생999', '심리학', '대학 연계', '○○대', '토', '오전', 2]);
  ws.addRow(['2102', '학생002', '화학', '학교간', '△△고', '화', '7~8교시', '']);
  await wb.xlsx.writeFile(file);
  const rows = await j.readJointFile(file);
  assert.deepEqual(rows.map((r) => [r.row, r.student_no, r.type, r.when]), [[3, '2101', '온라인 공동교육과정', '수 7~8교시'], [4, '2102', '학교 간 공동교육과정', '화 7~8교시'], [5, '2999', '대학 연계 공동교육과정', '토 오전'], [6, '2102', '학교 간 공동교육과정', '화 7~8교시']]);
  const cur = c.emptyCurriculum(2025);
  cur.groups.push({ name: '3-1 A그룹', sem: 4, min: 1, max: 1, credits: 4 });
  c.upsertSubject(cur, { area: '학생선택', group: '3-1 A그룹', category: '과학', type: '일반선택', name: '화학', credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  const checked = j.checkJointRows(base(), rows, cur);
  assert.deepEqual(checked.map((r) => r.problem), ['', '', '우리 학교 학생 중에서 찾지 못했어요', '같은 줄이 두 번 있어요']);
  assert.deepEqual([checked[1].category, checked[1].credit], ['과학', 4]); // 편제표의 같은 과목에서 교과(군)·학점
  await assert.rejects(j.readJointFile(path.join(path.dirname(file), '없음.xlsx')));
});

test('명단 파일(시·도마다 다른 양식): 학교명·학년·반·번호·이름·과목만으로 — 다른 학교 줄은 빼고, 새 반·번호로 학생 찾기, 이름이 다르면 확인할 줄', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const ExcelJS = require('exceljs');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'joint2-')), '도교육청명단.xlsx');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('수강생');
  ws.addRow(['연번', '학교명', '학년', '반', '번호', '성명', '강좌명']);
  ws.addRow([1, '○○고등학교', 3, 1, 1, '학생001', '인공지능 기초']);
  ws.addRow([2, '△△고등학교', 3, 1, 1, '다른학생', '인공지능 기초']);
  ws.addRow([3, '○○고', 3, 2, 5, '학생099', '천문학']); // 새 반·번호로는 학생002인데 이름이 다름
  ws.addRow([4, '○○고', 3, 2, 5, '학생002', '천문학']);
  await wb.xlsx.writeFile(file);
  const doc = base();
  doc.student[0] = { ...doc.student[0], new_class: 1, new_number: 1 };
  doc.student[1] = { ...doc.student[1], new_class: 2, new_number: 5 };
  const rows = j.checkJointRows(doc, await j.readJointFile(file), null, '○○고등학교');
  assert.deepEqual(rows.map((r) => [r.other ?? false, r.student_no, r.problem]), [
    [false, '2101', ''], [true, '', ''], [false, '2102', '이름이 달라요 (우리 학교: 학생002)'], [false, '2102', ''],
  ]);
});

test('지난 학년도 수강신청: 이름(같은 이름이면 진급자료의 지난 학번)으로 이어 붙이고, 학교 지정은 빼고 선택 과목만 더한다 (피그마 395:522)', () => {
  const c = require('../lib/curriculum');
  const { studentCredits, matchPrior } = require('../lib/credits');
  const cur = c.emptyCurriculum(2025);
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 8, sems: [4, 4, 0, 0, 0, 0] });
  cur.groups.push({ name: '2-1 A그룹', sem: 2, min: 1, max: 1, credits: 4 });
  c.upsertSubject(cur, { area: '학생선택', group: '2-1 A그룹', category: '과학', type: '일반선택', name: '물리학', credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  const doc = base();
  doc.work.grade = 3;
  doc.student.push({ student_no: '2103', name: doc.student[0].name, prev_no: '1207' }); // 2101과 같은 이름
  doc.student[0].prev_no = '1105';
  const parsed = { students: [{ student_no: '1105', name: doc.student[0].name }, { student_no: '1207', name: doc.student[0].name }, { student_no: '1301', name: '없는학생' }],
    subjects: [{ id: 1, name: '물리학' }, { id: 2, name: '공통국어1' }],
    enrollments: [{ student_no: '1105', subject_id: 1 }, { student_no: '1105', subject_id: 2 }, { student_no: '1207', subject_id: 1 }] };
  const m = matchPrior(doc, parsed);
  assert.deepEqual([m.matched, m.unmatched], [2, [{ no: '1301', name: '없는학생' }]]);
  assert.deepEqual(m.picks['2101'], ['물리학', '공통국어1']);
  const before = Object.fromEntries(studentCredits(doc, cur).rows.map((x) => [x.student_no, x]));
  doc.prior_enroll = [{ grade: 2, file: '2학년.xlsx', at: '2026-12-29', ...m }];
  const res = studentCredits(doc, cur);
  const r = Object.fromEntries(res.rows.map((x) => [x.student_no, x]));
  assert.equal(r['2101'].prior, 4); // 공통국어1(학교 지정)은 이미 셌으니 물리학 4만
  assert.equal(r['2101'].areas.과학, before['2101'].areas.과학 + 4);
  assert.equal(r['2101'].areas.국어, before['2101'].areas.국어);
  assert.equal(r['2103'].prior, 4);
  assert.deepEqual(res.prior.map((p) => [p.grade, p.year, p.file ?? null]), [[1, 2025, null], [2, 2026, '2학년.xlsx']]);
});

// 교과서 (사용자 2026-12-29, 피그마 401:20849 · 401:21242 · 401:21668)
const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const c = require('../lib/curriculum');
const tb = require('../lib/textbook');

function setup() {
  const cur = c.emptyCurriculum(2025);
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] }); // 1학년 과목: 빠짐
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '일반선택', name: '문학', credit: 4, sems: [0, 0, 4, 0, 0, 0] });
  c.upsertSubject(cur, { area: '학교지정', category: '체육', type: '일반선택', name: '스포츠 생활1', credit: 2, sems: [0, 0, 0, 2, 0, 0] });
  const doc = {
    work: { grade: 2, school_year: 2026 },
    student: [{ student_no: '20101', name: '학생1' }, { student_no: '20102', name: '학생2' }, { student_no: '20201', name: '학생3', new_class: 2, new_student_no: '20201' }],
    subject: [{ id: 1, name: '물리학', group: '1학기 [택1]' }, { id: 2, name: '화학', group: '1학기 [택1]' }, { id: 3, name: '정치', group: '2학기 [택1]' }],
    enrollment: [{ student_no: '20101', subject_id: 1 }, { student_no: '20101', subject_id: 3 }, { student_no: '20102', subject_id: 2 }, { student_no: '20201', subject_id: 1 }],
  };
  return { cur, doc };
}
const picksOf = (v, no) => v.students.find((s) => s.student_no === no).picks.map((k) => k.split('|')[1]);

test('수령 안내: 학교 지정은 이 학년 두 학기 과목만, 선택 과목은 수강신청에서, 인원과 교과서 없음', () => {
  const { cur, doc } = setup();
  let v = tb.textbookView(doc, cur);
  assert.deepEqual(v.subjects.map((x) => [x.group, x.name, x.count]), [['학교 지정', '문학', 3], ['학교 지정', '스포츠 생활1', 3], ['1학기 [택1]', '물리학', 2], ['1학기 [택1]', '화학', 1], ['2학기 [택1]', '정치', 1]]);
  assert.deepEqual(v.classes, [1, 2]);
  tb.setNone(doc, '학교 지정|스포츠 생활1', true);
  v = tb.textbookView(doc, cur);
  assert.equal(v.subjects.find((x) => x.name === '스포츠 생활1').none, true);
  tb.setNone(doc, '학교 지정|스포츠 생활1', false);
  assert.equal(tb.textbookView(doc, cur).subjects.find((x) => x.name === '스포츠 생활1').none, false);
});

test('주문 뒤 바뀐 학생: 기본은 주문 때 과목, 학생마다 지금 과목으로 바꿀 수 있고, 주문 뒤 없어진 과목도 남는다', () => {
  const { cur, doc } = setup();
  tb.setBase(doc, doc, '지금 상태');
  // 주문 뒤 학생1이 물리학 → 화학, 정치 과목은 수강신청에서 없어짐
  doc.enrollment = [{ student_no: '20101', subject_id: 2 }, { student_no: '20102', subject_id: 2 }, { student_no: '20201', subject_id: 1 }];
  doc.subject = doc.subject.filter((x) => x.id !== 3);
  let v = tb.textbookView(doc, cur);
  assert.deepEqual(v.changed.map((x) => [x.student_no, x.before, x.now, x.use]), [['20101', ['물리학', '정치'], ['화학'], 'base']]);
  assert.deepEqual(picksOf(v, '20101'), ['문학', '스포츠 생활1', '물리학', '정치']); // 주문 때 과목으로 받음
  assert.equal(v.subjects.find((x) => x.name === '정치').count, 1);
  tb.setUse(doc, '20101', 'now');
  v = tb.textbookView(doc, cur);
  assert.deepEqual(picksOf(v, '20101'), ['문학', '스포츠 생활1', '화학']);
  assert.equal(v.changed[0].use, 'now');
  assert.equal(v.subjects.some((x) => x.name === '정치'), false); // 받는 학생이 없으면 목록에서 빠짐
});

test('반별 수령 목록 엑셀: 전체 + 반마다 시트, 묶음 머리 칸 합침, 합계 줄, 교과서 없는 과목은 열만 남김 · 학생별 수령 확인표', async () => {
  const { cur, doc } = setup();
  tb.setNone(doc, '학교 지정|스포츠 생활1', true);
  const v = tb.textbookView(doc, cur);
  const reopen = async (wb) => { const x = new Excel.Workbook(); await x.xlsx.load(await wb.xlsx.writeBuffer()); return x; };
  const book = await reopen(tb.classBook(v));
  assert.deepEqual(book.worksheets.map((w) => w.name), ['전체', '2-1', '2-2']);
  const ws = book.getWorksheet('2-1');
  assert.deepEqual(ws.getRow(1).values.slice(1, 5), ['순번', '신학번', '이름', '과목수']);
  assert.deepEqual(ws.getRow(2).values.slice(5), ['문학', '스포츠 생활1\n교과서 없음', '물리학', '화학', '정치']);
  assert.equal(ws.getCell(1, 5).value, '학교 지정');
  assert.equal(ws.getCell(1, 7).value, '1학기 [택1]');
  assert.equal(ws.getCell(1, 8).isMerged, true);
  assert.deepEqual(ws.getRow(3).values.slice(4), [5, 2, '—', 1, 1, 1]); // 합계: 과목수 합 5(교과서 없음 뺌), 문학 2 · 물리학 1 · 화학 1 · 정치 1
  assert.deepEqual([...ws.getRow(4).values].slice(1), [1, 20101, '학생1', 3, 1, undefined, 1, undefined, 1]);
  const slips = await reopen(tb.slipBook(v));
  const s = slips.getWorksheet('2-1');
  assert.equal(s.getCell('A2').value, '교과서 수령 확인서');
  assert.equal(s.getCell('D2').text, '받을 교과서 3권');
  assert.equal(s.getCell('D2').value.richText[1].font.color.argb, 'FF364FC7');
  assert.deepEqual([s.getCell('A4').value, s.getCell('C4').value, s.getCell('D4').value], ['1반 1번', 20101, '학생1']);
  assert.deepEqual([7, 8, 9].map((r) => s.getCell(r, 2).value), ['문학', '물리학', '정치']);
  // 신청했지만 교과서가 없는 과목은 받음 칸 '—'와 안내로 남긴다
  assert.equal(s.getCell(10, 2).text, '스포츠 생활1  교과서 없음');
  assert.equal(s.getCell(10, 5).value, '—');
  const texts = []; s.eachRow((r) => texts.push(r.getCell(1).text));
  assert.equal(texts.filter((t) => t.startsWith('교과서 없음 과목은 받을 책이 없어요')).length, 2); // 학생1, 학생2 모두 학교 지정 과목
});

test('학생별 수령 확인서: 주문 때 과목으로 받는 과목은 ※ 표시와 지금 과목, 아래 설명 · 학생 둘마다 쪽 나눔', async () => {
  const { cur, doc } = setup();
  tb.setBase(doc, doc, '지금 상태');
  doc.enrollment[0] = { student_no: '20101', subject_id: 2 }; // 주문 뒤 물리학 → 화학
  const x = new Excel.Workbook(); await x.xlsx.load(await tb.slipBook(tb.textbookView(doc, cur)).xlsx.writeBuffer());
  const s = x.getWorksheet('2-1');
  const texts = []; s.eachRow((r) => texts.push(r.values.map((c) => (c?.richText ? c.richText.map((t) => t.text).join('') : c)).filter(Boolean).join(' ')));
  assert.ok(texts.some((t) => t.includes('※ 물리학') && t.includes('주문 때 과목') && t.includes('지금은 화학')));
  assert.ok(texts.some((t) => t.startsWith('※ 표시 과목은 꼭 받아 가세요')));
  assert.equal(texts.filter((t) => t.includes('※ 표시 과목은')).length, 1); // 바꾼 과목이 없는 학생2는 설명 없음
  assert.ok(texts.some((t) => t.includes('자르는 선')));
});

test('주문 기준을 주문 때 수강신청 엑셀로: 묶음 이름을 고친 과목도 같은 과목으로 본다', () => {
  const { cur, doc } = setup();
  doc.subject[0] = { ...doc.subject[0], file_group: '1학기 선택', group: '1학기 [택1]' };
  doc.subject[1] = { ...doc.subject[1], file_group: '1학기 선택', group: '1학기 [택1]' };
  const parsed = { students: doc.student.map((s) => ({ student_no: s.student_no, name: s.name })),
    subjects: [{ id: 11, name: '물리학', group: '1학기 선택' }, { id: 12, name: '화학', group: '1학기 선택' }, { id: 13, name: '정치', group: '2학기 [택1]' }],
    enrollments: [{ student_no: '20101', subject_id: 12 }, { student_no: '20101', subject_id: 13 }, { student_no: '20102', subject_id: 12 }, { student_no: '20201', subject_id: 11 }] };
  tb.baseFromFile(doc, parsed, '‘주문.xlsx’ 파일');
  const v = tb.textbookView(doc, cur);
  assert.equal(v.base.label, '‘주문.xlsx’ 파일');
  assert.deepEqual(v.changed.map((c) => [c.student_no, c.before, c.now]), [['20101', ['화학'], ['물리학']]]);
});

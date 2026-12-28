const test = require('node:test');
const assert = require('node:assert');
const ex = require('../lib/export');

const doc = {
  work: { school_year: 2027, grade: 3 },
  student: [
    { student_no: '2101', name: '학생001', new_class: 3, new_number: 7 },
    { student_no: '2102', name: '학생002', new_class: 1, new_number: 12 },
  ],
  subject: [{ id: 1, name: '역학과 에너지', group: '1학기 [택6]' }],
  section: [{ id: 1, subject_id: 1, index: 1 }, { id: 2, subject_id: 1, index: 2 }],
  assignment: [
    { student_no: '2101', subject_id: 1, section_id: 1 },
    { student_no: '2102', subject_id: 1, section_id: 1 },
  ],
};

test('S11: 과목·반마다 파일 하나, 진급반·번호 순서, 글자 값', () => {
  const files = ex.neisFiles(doc, {});
  assert.deepEqual(files.map((f) => f.name), ['01_1학기 [택6]_역학과 에너지_1반.xlsx', '02_1학기 [택6]_역학과 에너지_2반.xlsx']);
  assert.equal(ex.NEIS_HEADER.at(-1), '성명'); // 학교에서 받은 나이스 양식(2026-12-28)
  assert.deepEqual(files[0].rows, [
    ['2027', '주간', '일반계', '3', '일반학과', '1', '12', '학생002'],
    ['2027', '주간', '일반계', '3', '일반학과', '3', '7', '학생001'],
  ]);
  assert.deepEqual(files[1].rows, []);
  assert.equal(ex.neisFiles(doc, { pad: true, course: '야간' })[0].rows[0][5], '01');
  assert.equal(ex.neisFiles(doc, { course: '야간' })[0].rows[0][1], '야간');
});

test('S11 보강: 순서 — 선택 묶음 → 시간 묶음(A타임…) → 과목 → 분반, 파일 이름 앞 번호', () => {
  const d = structuredClone(doc);
  d.subject.push({ id: 2, name: '경제', group: '1학기 [택6]' }, { id: 3, name: '세계사', group: '2학기 [택6]' });
  d.section = [
    { id: 1, subject_id: 3, index: 1, block: 1 }, { id: 2, subject_id: 1, index: 2, block: 2 },
    { id: 3, subject_id: 2, index: 1, block: 1 }, { id: 4, subject_id: 1, index: 1, block: 1 },
  ];
  assert.deepEqual(ex.neisFiles(d, {}).map((f) => f.name), [
    '01_1학기 [택6]_A타임_역학과 에너지_1반.xlsx', '02_1학기 [택6]_A타임_경제_1반.xlsx',
    '03_1학기 [택6]_B타임_역학과 에너지_2반.xlsx', '04_2학기 [택6]_A타임_세계사_1반.xlsx',
  ]);
});

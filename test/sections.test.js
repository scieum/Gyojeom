const test = require('node:test');
const assert = require('node:assert');
const { validateSections, applySections, sectionsSummary } = require('../lib/sections');

const doc = () => ({
  work: {},
  subject: [
    { id: 1, name: '물리학Ⅱ', group: '1학기 [택2]', pick: 2 },
    { id: 2, name: '화학Ⅱ', group: '1학기 [택2]', pick: 2 },
    { id: 3, name: '기하', group: '1학기 [택2]', pick: 2 },
  ],
  enrollment: [{ student_no: 'a', subject_id: 1 }, { student_no: 'a', subject_id: 2 }, { student_no: 'b', subject_id: 1 }],
  block_group: [], section: [], assignment: [],
});
const input = (blocks, secs = ['2', '1', '0'], max = ['', '', '']) => ({
  groups: [{ group: '1학기 [택2]', blocks }],
  subjects: secs.map((s, i) => ({ id: i + 1, sections: s, max: max[i] })),
});

test('시간 묶음 기본값은 고를 개수', () => {
  assert.equal(sectionsSummary(doc()).groups[0].blocks, 2);
});

test('시간 묶음이 고를 개수보다 적거나 분반 수가 비면 막음', () => {
  assert.match(validateSections(doc(), input('1')).join(), /고를 개수\(2\)보다 적어요/);
  assert.match(validateSections(doc(), input('2', ['', '1', '0'])).join(), /물리학Ⅱ: 분반 수/);
  assert.match(validateSections(doc(), input('2', ['1', '0', '0'])).join(), /화학Ⅱ: 분반 수를 1 이상/); // 신청자가 있는데 0개
  assert.deepEqual(validateSections(doc(), input('3')), []);
});

test('저장하면 분반이 생기고 이전 배정은 지움', () => {
  const d = doc();
  d.assignment = [{}];
  applySections(d, input('3', ['2', '1', '0'], ['30', '', '']));
  assert.equal(d.section.length, 3);
  assert.deepEqual(d.section[0], { id: 1, subject_id: 1, index: 1, block: null, max_size: 30 });
  assert.equal(d.block_group[0].blocks, 3);
  assert.deepEqual(d.assignment, []);
});

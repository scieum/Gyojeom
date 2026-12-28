const test = require('node:test');
const assert = require('node:assert');
const { validateSections, applySections, sectionsSummary } = require('../lib/sections');

const doc = () => ({
  work: {},
  subject: [
    { id: 1, name: '역학과 에너지', group: '1학기 [택2]', pick: 2 },
    { id: 2, name: '물질과 에너지', group: '1학기 [택2]', pick: 2 },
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
  assert.match(validateSections(doc(), input('2', ['', '1', '0'])).join(), /역학과 에너지: 분반 수/);
  assert.match(validateSections(doc(), input('2', ['1', '0', '0'])).join(), /물질과 에너지: 분반 수를 1 이상/); // 신청자가 있는데 0개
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

test('S16: 분반별 정원 — 고르게 나눈 값, 하나 또는 분반 수만큼, 고르게면 묶지 않음', () => {
  const { evenSplit } = require('../lib/sections');
  assert.deepEqual(evenSplit(31, 2), [16, 15]);
  assert.deepEqual(evenSplit(30, 3), [10, 10, 10]);
  assert.match(validateSections(doc(), input('3', ['2', '1', '0'], ['1, 2, 3', '', ''])).join(), /분반 수\(2\)만큼/);
  assert.match(validateSections(doc(), input('3', ['2', '1', '0'], ['1, 0', '', ''])).join(), /1 이상의 숫자/);
  const d = doc(); // 역학과 에너지 신청 2명
  applySections(d, input('3', ['2', '1', '0'], ['1, 1', '', '']));
  assert.deepEqual(d.section.filter((x) => x.subject_id === 1).map((x) => x.max_size), [null, null]); // 고르게 나눈 값 그대로
  applySections(d, { ...input('3', ['2', '1', '0'], ['2, 1', '', '']), classSize: '25' });
  assert.deepEqual(d.section.filter((x) => x.subject_id === 1).map((x) => x.max_size), [2, 1]);
  assert.equal(d.work.class_size, 25);
  assert.equal(sectionsSummary(d).subjects[0].max, '2, 1');
});

test('S18: 선택 묶음 고치기 — 새 묶음으로 과목 옮기기, 이름·고를 개수 검사', () => {
  const { validateGroups, applyGroups } = require('../lib/sections');
  const d = doc();
  const bad = { groups: [{ from: '1학기 [택2]', name: '', pick: '0' }], subjects: d.subject.map((s) => ({ id: s.id, group: '' })) };
  assert.ok(validateGroups(d, bad).length >= 3);
  const input = {
    groups: [{ from: '1학기 [택2]', name: '1학기 [택1]', pick: '1' }, { from: null, name: '1학기 과학', pick: '1' }],
    subjects: [{ id: 1, group: '1학기 과학' }, { id: 2, group: '1학기 과학' }, { id: 3, group: '1학기 [택1]' }],
  };
  assert.deepEqual(validateGroups(d, input), []);
  d.section = [{ id: 1, subject_id: 1, index: 1, block: 2, pinned: true, max_size: null }];
  applyGroups(d, input);
  assert.deepEqual(d.subject.map((s) => [s.group, s.pick, s.file_group]), [['1학기 과학', 1, '1학기 [택2]'], ['1학기 과학', 1, '1학기 [택2]'], ['1학기 [택1]', 1, '1학기 [택2]']]);
  assert.deepEqual(d.block_group.map((g) => g.group), ['1학기 [택1]', '1학기 과학']);
  assert.deepEqual([d.section[0].block, d.section[0].pinned], [null, false]);
  assert.equal(sectionsSummary(d).groups.length, 2);
});

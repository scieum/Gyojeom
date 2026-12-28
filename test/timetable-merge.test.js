const test = require('node:test');
const assert = require('node:assert/strict');
const { merge } = require('../lib/timetable-merge');
const timetable = require('../lib/timetable');

const periods = [2, 2, 2, 2, 2];
const grade = (g, standard) => ({
  grade: g,
  input: {
    days: 5, periods,
    teachers: [{ id: 't1', name: '수학 이○○', standard, off: [{ day: 0, period: 0 }] }, { id: 't2', name: '국어 ' + g + '○○' }],
    lessons: [
      { id: 'm', name: '수학', teachers: ['t1'], groups: [g + '-1'], hours: 3 },
      { id: 'k', name: '국어', teachers: ['t2'], groups: [g + '-1'], hours: 2 },
      { id: 'a', name: 'A타임', teachers: ['t2'], groups: ['A타임'], hours: 1 },
    ],
    rooms: { 과학실: g === 2 ? 1 : 2 },
  },
});

test('학년 합치기: 같은 이름은 한 교사, 학년 없는 학급 이름은 학년을 붙임, 다른 값은 알림', () => {
  const { input, problems } = merge([grade(2, 18), grade(3, 16)]);
  assert.deepEqual(input.teachers.map((t) => t.name), ['수학 이○○', '국어 2○○', '국어 3○○']);
  assert.equal(input.teachers[0].standard, 18);
  assert.deepEqual(input.teachers[0].off, [{ day: 0, period: 0 }]);
  assert.equal(input.lessons.length, 6);
  assert.deepEqual(input.lessons.find((l) => l.id === '3:m').groups, ['3-1']);
  assert.deepEqual(input.lessons.find((l) => l.id === '3:a').groups, ['3:A타임']);
  assert.deepEqual(input.rooms, { 과학실: 2 });
  assert.equal(problems.length, 2);
  assert.match(problems[0], /기준 시수가 학년마다 달라요\(18·16\)/);
});

test('합친 입력으로 계산하면 두 학년을 맡는 교사가 겹치지 않는다', () => {
  const { input } = merge([grade(2, 18), grade(3, 18)]);
  const r = timetable.solve(input);
  assert.deepEqual(r.hard, []);
  const math = r.placed.filter((x) => x.lesson.endsWith(':m')).map((x) => x.day + ',' + x.period);
  assert.equal(math.length, 6);
  assert.equal(new Set(math).size, 6);
  assert.ok(!math.includes('0,0'), '안 되는 시간 지킴');
});

test('학급을 적지 않은 공통 칸은 그 학년 학급에만 걸린다', () => {
  const one = (grade, fixed) => ({ grade, input: {
    days: 5, periods: [7, 7, 7, 7, 7], fixed,
    teachers: [{ id: 't' + grade, name: '교사' + grade }],
    lessons: [{ id: 'x', name: '수업', teachers: ['t' + grade], groups: [grade + '-1'], hours: 2 }],
  } });
  const { input } = require('../lib/timetable-merge').merge([one(2, []), one(3, [{ day: 4, period: 6, name: '동아리' }])]);
  assert.deepEqual(input.fixed, [{ day: 4, period: 6, name: '동아리', groups: ['3-1'] }]);
});

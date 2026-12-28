const test = require('node:test');
const assert = require('node:assert/strict');
const { precheck } = require('../lib/timetable-precheck');

// 3학년 8학급: 타임 6개(4교시씩) = 24칸이 모든 반 같은 시간, 문학 4학점
function input(perTeacher) {
  const classes = Array.from({ length: 8 }, (_, i) => `3-${i + 1}`);
  const teachers = Array.from({ length: 8 / perTeacher }, (_, i) => ({ id: 'k' + i, name: `문학 교사${i + 1}` }));
  const lessons = classes.map((c, i) => ({ id: 'lit' + c, name: '문학 ' + c, teachers: ['k' + Math.floor(i / perTeacher)], groups: [c], hours: 4 }));
  for (let b = 1; b <= 6; b++) lessons.push({ id: '3:' + b, name: `3학년 ${'ABCDEF'[b - 1]}타임`, teachers: [], groups: classes, hours: 4 });
  return { periods: [7, 7, 7, 7, 7], teachers, lessons, fixed: [] };
}

test('타임 24칸을 빼면 11칸: 문학 교사 2명(16시간씩)은 안 된다고 미리 알린다', () => {
  const msgs = precheck(input(4));
  assert.equal(msgs.length, 2);
  assert.match(msgs[0], /문학 교사1 교사는 3학년 반 수업이 주 16시간인데, 이동반 타임과 공통 시간을 빼면 남는 칸이 11개예요/);
});

test('문학 교사 4명(8시간씩)이면 알림이 없다', () => {
  assert.deepEqual(precheck(input(2)), []);
});

test('공통 시간도 뺀다: 금 6·7교시 공통이면 9칸', () => {
  const x = input(2);
  x.fixed = [{ day: 4, period: 5, name: '창체' }, { day: 4, period: 6, name: '동아리' }];
  x.lessons[0].hours = 10;
  assert.match(precheck(x)[0], /주 14시간인데.*남는 칸이 9개예요/);
});

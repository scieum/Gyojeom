const test = require('node:test');
const assert = require('node:assert/strict');
const timetable = require('../lib/timetable');

// 계산 결과와 따로, 놓인 칸만 보고 교사·학급 겹침을 다시 센다.
function clashes(input, placed) {
  const byId = new Map(input.lessons.map((l) => [l.id, l]));
  const seen = new Set();
  let n = 0;
  for (const x of placed) for (const who of [...byId.get(x.lesson).teachers.map((t) => 't' + t), ...byId.get(x.lesson).groups.map((g) => 'g' + g)]) {
    const key = who + '@' + x.day + ',' + x.period;
    if (seen.has(key)) n++;
    seen.add(key);
  }
  return n;
}
const of = (input, placed, teacher) => placed.filter((x) => input.lessons.find((l) => l.id === x.lesson).teachers.includes(teacher));

function small() {
  const teachers = [
    { id: 'kor', name: '국어 김○○', standard: 18 },
    { id: 'math', name: '수학 이○○', standard: 18 },
    { id: 'eng', name: '영어 정○○', standard: 18, childcare: { hours: 2 } },
    { id: 'sci', name: '과학 윤○○', standard: 18, off: [{ day: 0, period: 0 }] },
    { id: 'pe', name: '체육 한○○', standard: 18 },
    { id: 'soc', name: '사회 임○○', standard: 18, avoid: [{ day: 4, period: 6 }] },
  ];
  const plan = [['kor', 4], ['math', 4], ['eng', 4], ['sci', 3], ['pe', 2], ['soc', 3]];
  const lessons = [];
  for (const c of ['2-1', '2-2', '2-3']) for (const [t, hours] of plan) lessons.push({ id: t + c, name: t + ' ' + c, teachers: [t], groups: [c], hours });
  return { days: 5, periods: [7, 7, 7, 7, 7], teachers, lessons };
}

test('작은 학교 3학급: 겹침 없음, 육아시간·안 되는 시간 지킴, 피할 시간 피함', () => {
  const input = small();
  const r = timetable.solve(input);
  assert.deepEqual(r.hard, []);
  assert.equal(r.placed.length, 60);
  assert.equal(clashes(input, r.placed), 0);
  assert.ok(of(input, r.placed, 'eng').every((x) => x.period < 5), '육아시간: 6·7교시 비움');
  assert.ok(of(input, r.placed, 'sci').every((x) => !(x.day === 0 && x.period === 0)));
  assert.ok(of(input, r.placed, 'soc').every((x) => !(x.day === 4 && x.period === 6)));
  assert.ok(!r.soft.some((m) => m.includes('피하고 싶은')));
});

test('칸이 모자라면 계산 전에 쉬운 말로 알려 준다 + 주 시수', () => {
  const input = {
    days: 5, periods: [6, 6, 6, 6, 6],
    teachers: [{ id: 'm', name: '수학 이○○', standard: 18, childcare: { hours: 2 }, off: [{ day: 0, period: 0 }, { day: 1, period: 0 }] }],
    lessons: Array.from({ length: 5 }, (_, i) => ({ id: 'L' + i, name: '대수 2-' + (i + 1), teachers: ['m'], groups: ['2-' + (i + 1)], hours: 4 })),
  };
  assert.deepEqual(timetable.solve(input).hard, ['수학 이○○ 교사는 주 20시간인데 수업할 수 있는 칸이 18개예요']);
  assert.deepEqual(timetable.load(input), [{ id: 'm', name: '수학 이○○', hours: 20, standard: 18, over: 2 }]);
});

test('8학급 학년: 전 학급 타임 4개 + 학급 수업, 주 33/34시간이 3초 안에 겹침 0', () => {
  const classes = Array.from({ length: 8 }, (_, i) => '2-' + (i + 1));
  const teachers = [];
  const add = (id, extra = {}) => { teachers.push({ id, name: id, standard: 18, ...extra }); return id; };
  const lessons = [];
  const fixed = [['국어', 4, 2], ['수학', 4, 2], ['영어', 4, 2], ['체육', 2, 1]];
  const fixedTeachers = {};
  for (const [subject, hours, count] of fixed) {
    fixedTeachers[subject] = Array.from({ length: count }, (_, i) => add(subject + (i + 1), subject === '국어' && i === 0 ? { childcare: { hours: 2 } } : {}));
    classes.forEach((c, i) => lessons.push({ id: subject + c, name: subject + ' ' + c, teachers: [fixedTeachers[subject][i % count]], groups: [c], hours }));
  }
  classes.forEach((c) => lessons.push({ id: '창체' + c, name: '창체 ' + c, teachers: [], groups: [c], hours: 3 }));
  const pool = Array.from({ length: 10 }, (_, i) => add('선택' + (i + 1)));
  for (let b = 0; b < 4; b++) {
    // 타임마다 8분반: 선택 교사 7명 + 국어·수학 교사 한 명이 돌아가며 들어간다.
    const ts = [...pool.slice(b, b + 7), b % 2 ? fixedTeachers['수학'][0] : fixedTeachers['국어'][0]];
    lessons.push({ id: '타임' + b, name: 'ABCD'[b] + '타임', teachers: ts, groups: classes, hours: 4 });
  }
  const input = { days: 5, periods: [7, 7, 7, 7, 6], teachers, lessons };
  const started = Date.now();
  const r = timetable.solve(input, { ms: 1000 });
  assert.ok(Date.now() - started < 3000);
  assert.deepEqual(r.hard, []);
  assert.equal(clashes(input, r.placed), 0);
  const limits = [6, 6, 6, 6, 5];
  assert.ok(of(input, r.placed, '국어1').every((x) => x.period < limits[x.day] - 1), '육아시간: 그날 마지막 2교시 비움');
});

test('담임 반 수업 1교시: 켜면 담임 수업이 모두 1교시, 끄면 따지지 않음', () => {
  const homerooms = { '2-1': 'kor', '2-2': 'math', '2-3': 'eng' };
  const own = (input, placed) => placed.filter((x) => {
    const l = input.lessons.find((y) => y.id === x.lesson);
    return l.teachers.includes(homerooms[l.groups[0]]);
  });
  const on = { ...small(), homerooms, homeroomFirst: true };
  const r = timetable.solve(on);
  assert.deepEqual(r.hard, []);
  assert.equal(own(on, r.placed).length, 12);
  assert.ok(own(on, r.placed).every((x) => x.period === 0), '담임 반 수업은 1교시');
  assert.ok(!r.soft.some((m) => m.includes('담임')));
  const off = timetable.solve({ ...small(), homerooms });
  assert.deepEqual(off.hard, []);
  assert.ok(!off.soft.some((m) => m.includes('담임')));
});

const lessonOf = (input, x) => input.lessons.find((l) => l.id === x.lesson);

test('전교 공통 칸: 금 6·7교시 창체에는 어느 반도 수업이 없고, 칸이 모자라면 미리 알린다', () => {
  const input = { ...small(), fixed: [{ day: 4, period: 5, name: '창체' }, { day: 4, period: 6, name: '창체' }] };
  const r = timetable.solve(input, { ms: 1500 });
  assert.deepEqual(r.hard, []);
  assert.ok(r.placed.every((x) => !(x.day === 4 && x.period >= 5)));
  const tight = {
    days: 5, periods: [7, 7, 7, 7, 7], fixed: [{ day: 0, period: 0, name: '조회', groups: ['2-1'] }],
    teachers: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }],
    lessons: [{ id: 'x', name: 'x', teachers: ['a'], groups: ['2-1'], hours: 17 }, { id: 'y', name: 'y', teachers: ['b'], groups: ['2-1'], hours: 18 }],
  };
  assert.deepEqual(timetable.check(tight), ['2-1: 주 35시간인데 칸이 34개예요']);
});

test('연강: 2시간씩 같은 날 이어서, 홀수 시간은 1시간 따로', () => {
  const input = small();
  for (const l of input.lessons) if (l.teachers[0] === 'kor' || l.teachers[0] === 'sci') l.double = true;
  const r = timetable.solve(input, { ms: 1500 });
  assert.deepEqual(r.hard, []);
  assert.equal(r.placed.length, 60);
  for (const l of input.lessons.filter((x) => x.double)) {
    const byDay = new Map();
    for (const x of r.placed.filter((y) => y.lesson === l.id)) byDay.set(x.day, [...(byDay.get(x.day) ?? []), x.period]);
    const sizes = [...byDay.values()].map((ps) => ps.sort((a, b) => a - b));
    assert.equal(sizes.filter((ps) => ps.length === 2 && ps[1] === ps[0] + 1).length, Math.floor(l.hours / 2), l.name);
    assert.equal(sizes.filter((ps) => ps.length === 1).length, l.hours % 2, l.name);
  }
});

test('특별실: 과학실 1개면 같은 시간에 한 반만, 모자라면 미리 알린다', () => {
  const input = { ...small(), rooms: { 과학실: 1 } };
  for (const l of input.lessons) if (l.teachers[0] === 'sci') l.room = '과학실';
  const r = timetable.solve(input, { ms: 1500 });
  assert.deepEqual(r.hard, []);
  const used = new Map();
  for (const x of r.placed) if (lessonOf(input, x).room) used.set(x.day + ',' + x.period, (used.get(x.day + ',' + x.period) ?? 0) + 1);
  assert.ok([...used.values()].every((n) => n <= 1));
  const full = {
    days: 5, periods: [2, 2, 2, 2, 2], rooms: { 과학실: 1 },
    teachers: Array.from({ length: 4 }, (_, i) => ({ id: 't' + i, name: 't' + i })),
    lessons: Array.from({ length: 4 }, (_, i) => ({ id: 'L' + i, name: 'L' + i, teachers: ['t' + i], groups: ['2-' + (i + 1)], hours: 3, room: '과학실' })),
  };
  assert.deepEqual(timetable.check(full), ['과학실: 주 12시간 써야 하는데 1개로는 10칸뿐이에요']);
});

test('요일 통째로 비우기: 월·수에 안 오는 교사는 그날 수업이 없다', () => {
  const input = small();
  input.teachers.find((t) => t.id === 'sci').offDays = [0, 2];
  const r = timetable.solve(input, { ms: 1500 });
  assert.deepEqual(r.hard, []);
  assert.ok(of(input, r.placed, 'sci').every((x) => x.day !== 0 && x.day !== 2));
});

test('공강: 몰기는 수업 사이 빈 시간 없이, 퍼뜨리기는 하루 몫(올림) 이하로', () => {
  const input = small();
  input.teachers.find((t) => t.id === 'math').gaps = 'pack';
  input.teachers.find((t) => t.id === 'kor').gaps = 'spread';
  const r = timetable.solve(input, { ms: 1500 });
  assert.deepEqual(r.hard, []);
  for (let d = 0; d < 5; d++) {
    const ps = of(input, r.placed, 'math').filter((x) => x.day === d).map((x) => x.period).sort((a, b) => a - b);
    if (ps.length) assert.equal(ps[ps.length - 1] - ps[0] + 1, ps.length, '수학 ' + d + '요일 공강');
    assert.ok(of(input, r.placed, 'kor').filter((x) => x.day === d).length <= 3, '국어 하루 3시간 이하');
  }
  assert.ok(!r.soft.some((m) => m.includes('공강')));
});

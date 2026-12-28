// 실제 학교 규모(3개 학년 24학급, 교사 42명)로 시간표 계산이 겹침 없이 끝나는지 본다 (decisions 34).
const test = require('node:test');
const assert = require('node:assert/strict');
const timetable = require('../lib/timetable');

function school() {
  const pools = { 국어: 6, 수학: 6, 영어: 6, 사회: 7, 과학: 6, 한국사: 2, 체육: 3, 예술: 2, 정보: 2, 기가: 2 };
  const teachers = [];
  for (const [dept, n] of Object.entries(pools)) for (let i = 1; i <= n; i++) teachers.push({ id: `${dept}${i}`, name: `${dept} 교사${i}`, dept, standard: 20 });
  teachers.find((t) => t.id === '영어2').childcare = { hours: 2, at: 'end' };
  teachers.find((t) => t.id === '국어3').childcare = { hours: 1, at: 'start' };
  teachers.find((t) => t.id === '정보1').offDays = [2];
  teachers.find((t) => t.id === '예술2').offDays = [4];
  teachers.find((t) => t.id === '수학1').avoid = [{ day: 0, period: 0 }, { day: 4, period: 5 }];
  const load = new Map(teachers.map((t) => [t.id, 0]));
  const pick = (depts, hours, not = new Set()) => {
    const t = teachers.filter((x) => depts.includes(x.dept) && !not.has(x.id)).sort((a, b) => load.get(a.id) - load.get(b.id))[0];
    load.set(t.id, load.get(t.id) + hours);
    return t.id;
  };
  const lessons = [];
  const fixedSubjects = {
    1: [['국어', '국어', 4], ['수학', '수학', 4], ['영어', '영어', 4], ['통합사회', '사회', 4], ['통합과학', '과학', 4], ['한국사', '한국사', 3], ['체육', '체육', 2], ['음악', '예술', 2], ['정보', '정보', 2], ['기술·가정', '기가', 2]],
    2: [['문학', '국어', 4], ['대수', '수학', 4], ['영어Ⅰ', '영어', 4], ['운동과 건강', '체육', 2]],
    3: [['언어와 매체', '국어', 4], ['영어Ⅱ', '영어', 4], ['스포츠 생활', '체육', 2]],
  };
  const blocks = { 1: 0, 2: 4, 3: 5 };
  for (const g of [1, 2, 3]) {
    const classes = Array.from({ length: 8 }, (_, i) => `${g}-${i + 1}`);
    for (const [name, dept, hours] of fixedSubjects[g]) for (const c of classes) {
      lessons.push({ id: `${g}:${name}:${c}`, name: `${name} ${c}`, teachers: [pick([dept], hours)], groups: [c], hours });
    }
    for (let b = 1; b <= blocks[g]; b++) {
      const used = new Set();
      for (let k = 0; k < 8; k++) used.add(pick(['국어', '수학', '영어', '사회', '과학'], 4, used));
      lessons.push({ id: `${g}:${b}`, name: `${g}학년 ${'ABCDE'[b - 1]}타임`, teachers: [...used], groups: classes, hours: 4 });
    }
  }
  const fixed = [{ day: 2, period: 6, name: '자율' }, { day: 4, period: 5, name: '창체' }, { day: 4, period: 6, name: '동아리' }];
  return { input: { days: 5, periods: [7, 7, 7, 7, 7], teachers, lessons, fixed }, load };
}

test('24학급·교사 42명·타임 9개: 겹침 없이 짜고, 육아시간·오는 요일·공통 칸을 지킨다', () => {
  const { input, load } = school();
  assert.equal(input.teachers.length, 42);
  assert.ok(Math.max(...load.values()) <= 20, '교사 주 시수 20 이하로 나눔');
  const started = Date.now();
  const r = timetable.solve(input, { ms: 30000 });
  const took = Date.now() - started;
  assert.deepEqual(r.hard, []);
  const byId = new Map(input.lessons.map((l) => [l.id, l]));
  const of = (id) => r.placed.filter((x) => byId.get(x.lesson).teachers.includes(id));
  assert.ok(of('영어2').every((x) => x.period < 5), '영어2: 육아시간 6·7교시');
  assert.ok(of('국어3').every((x) => x.period > 0), '국어3: 육아시간 1교시');
  assert.ok(of('정보1').every((x) => x.day !== 2) && of('예술2').every((x) => x.day !== 4), '오는 요일');
  assert.ok(!r.placed.some((x) => input.fixed.some((f) => f.day === x.day && f.period === x.period)), '공통 칸 비움');
  assert.ok(took < 30000, `계산 시간 ${took}ms`);
  console.log(`  24학급 계산 ${took}ms, 되도록 조건 ${r.soft.length}곳`);
});

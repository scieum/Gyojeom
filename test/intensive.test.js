// S56 학기 집중이수: 두 학기에 나눠 듣는 학교 지정 과목을 한 학기로 몰았을 때의 비교
const test = require('node:test');
const assert = require('node:assert');
const blockplan = require('../lib/blockplan');
const intensive = require('../lib/intensive');

// 주 14교시(창체 0). 1학기 택3 4·4·4·4 (12학점), 2학기 택2 4·4·4 (8학점).
// 학교 지정: 음악 2+2, 체육 2+2. 1학기 선택 칸 = 14 − 4 = 10 < 12 → 지금은 1학기 안이 없다.
const cur = {
  subjects: [
    { id: 1, area: '학교지정', category: '예술', name: '음악', sems: [2, 2, 0, 0, 0, 0] },
    { id: 2, area: '학교지정', category: '체육', name: '체육', sems: [2, 2, 0, 0, 0, 0] },
    { id: 3, area: '학교지정', category: '국어', name: '문학', sems: [0, 0, 4, 0, 0, 0] },
  ],
  groups: [
    { sem: 0, min: 3, max: 3, credits: 12, subjects: [4, 4, 4, 4].map((credit, i) => ({ name: `가${i}`, credit })) },
    { sem: 1, min: 2, max: 2, credits: 8, subjects: [4, 4, 4].map((credit, i) => ({ name: `나${i}`, credit })) },
  ],
};
const evaluate = (c, sem) => {
  const budget = 14 - c.subjects.reduce((a, s) => a + s.sems[sem], 0);
  const r = blockplan.recommend(c.groups.filter((g) => g.sem === sem), { budget });
  return r.error ? { message: r.error } : r;
};

test('S56 두 학기에 나눠 듣는 학교 지정 과목만 후보 (체육은 매 학기라 뺌)', () => {
  assert.deepStrictEqual(intensive.spread(cur, 0).map((s) => s.name), ['음악']);
  assert.deepStrictEqual(intensive.spread(cur, 2), []);
});

test('S56 몰아 넣은 사본은 원본을 바꾸지 않는다', () => {
  const moved = intensive.move(cur, 1, 1);
  assert.deepStrictEqual(moved.subjects[0].sems.slice(0, 2), [0, 4]);
  assert.deepStrictEqual(cur.subjects[0].sems.slice(0, 2), [2, 2]);
});

test('S56 음악을 2학기로 몰면 1학기 안이 생기고, 1학기로 몰면 그대로', () => {
  const r = intensive.compare(cur, 0, evaluate);
  assert.deepStrictEqual(r.before.map((t) => t.ok), [false, true]);
  const [best, other] = r.options;
  assert.strictEqual(best.to, 1);
  assert.strictEqual(best.better, true);
  assert.strictEqual(best.text, '안이 없던 학기에 쓸 수 있는 구성이 생겨요');
  assert.deepStrictEqual(best.terms.map((t) => t.ok), [true, true]);
  assert.strictEqual(other.to, 0);
  assert.strictEqual(other.better, false);
  assert.strictEqual(other.text, '두 학기 추천 결과가 지금과 같아요');
});

test('S56 몰면 다른 학기의 안이 없어지면 그 이유를 보여 준다', () => {
  // 2학기 택3 4·4·4 (12학점)로 바꾸면 2학기 선택 칸 = 14 − 2 − 4(음악) = 8 < 12
  const tight = structuredClone(cur);
  tight.groups[0] = { sem: 0, min: 2, max: 2, credits: 8, subjects: [4, 4, 4].map((credit, i) => ({ name: `가${i}`, credit })) };
  tight.groups[1] = { sem: 1, min: 2, max: 2, credits: 8, subjects: [4, 4, 4].map((credit, i) => ({ name: `나${i}`, credit })) };
  const r = intensive.compare(tight, 0, (c, sem) => {
    const budget = 12 - c.subjects.reduce((a, s) => a + s.sems[sem], 0);
    const x = blockplan.recommend(c.groups.filter((g) => g.sem === sem), { budget });
    return x.error ? { message: x.error } : x;
  });
  const toSecond = r.options.find((o) => o.to === 1);
  assert.strictEqual(toSecond.better, false);
  assert.match(toSecond.text, /^2학기에 맞는 구성이 없어져요/);
});

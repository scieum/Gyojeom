// 타임 구성 추천 계산 (docs/block-plan.md 5절 예시)
const test = require('node:test');
const assert = require('node:assert');
const p = require('../lib/blockplan.js');

const subjects = (...credits) => credits.map((credit, i) => ({ name: `과목${i + 1}`, credit }));
const find = (list, label) => list.find((x) => x.label === label);

test('S51: 학생이 고를 수 있는 학점 조합 — 개수 최소~최대, 합이 그룹 학점', () => {
  assert.deepEqual(p.combos({ min: 2, max: 4, credits: 8, subjects: subjects(4, 4, 4, 2, 2, 2) }), [[4, 4], [4, 2, 2]]);
  assert.deepEqual(p.combos({ min: 3, max: 3, credits: 12, subjects: subjects(5, 4, 4, 4, 3) }), [[5, 4, 3], [4, 4, 4]]);
  assert.deepEqual(p.combos({ min: 2, max: 2, credits: null, subjects: subjects(4, 3, 3) }), [[4, 3], [3, 3]]);
});

test('S51: 묶기 타임은 과목 하나 또는 앞뒤 칸에 작은 과목 둘', () => {
  const split4 = { width: 4, split: true };
  assert.equal(p.fits([2, 2], [split4]), true);
  assert.equal(p.fits([4], [split4]), true);
  assert.equal(p.fits([4, 2], [split4]), false);
  assert.equal(p.fits([3, 2], [{ width: 3, split: false }, { width: 2, split: false }]), true);
  assert.equal(p.fits([3, 3], [{ width: 3, split: false }, { width: 2, split: false }]), false);
});

test('S51 예시 1: 택2~4 (8학점), 4·4·4·2·2·2학점, 12교시 — 2+2 묶기가 가장 적게 씀', () => {
  const r = p.candidates({ min: 2, max: 4, credits: 8, subjects: subjects(4, 4, 4, 2, 2, 2) }, { budget: 12 });
  assert.equal(r.ok[0].total, 8);
  assert.ok(find(r.ok, '4·4(2+2)'));
  assert.equal(find(r.ok, '4·4·2').total, 10);
  assert.equal(find(r.ok, '4·4·4').total, 12);
  assert.deepEqual(find(r.rejected, '4·4·4·4').reasons, ['타임이 4교시 넘쳐요']);
  assert.deepEqual(find(r.rejected, '2·2·2').reasons, ['4학점 과목이 들어갈 타임이 없어요']);
  assert.deepEqual(find(r.rejected, '4·2·2').reasons, ['4·4학점을 고른 학생이 들어갈 자리가 없어요']);
});

test('S51 예시 2: 택3 (12학점), 5·4·4·4·3학점, 13교시', () => {
  const r = p.candidates({ min: 3, max: 3, credits: 12, subjects: subjects(5, 4, 4, 4, 3) }, { budget: 13 });
  assert.deepEqual(r.ok.map((x) => x.label), ['5·4·4']);
  assert.deepEqual(find(r.rejected, '5·5·5').reasons, ['타임이 2교시 넘쳐요']);
  assert.deepEqual(find(r.rejected, '4·4·4').reasons, ['5학점 과목이 들어갈 타임이 없어요']);
  assert.deepEqual(find(r.rejected, '5·4·3').reasons, ['4·4·4학점을 고른 학생이 들어갈 자리가 없어요']);
  assert.ok(r.rejected.every((x) => x.label !== '5·4·4')); // 같은 구성이 두 번 나오지 않음
});

test('S51: 그룹 학점을 맞출 수 없거나 과목이 없으면 알려 준다', () => {
  assert.match(p.candidates({ min: 2, max: 2, credits: 9, subjects: subjects(4, 4) }).error, /그룹 학점 9/);
  assert.match(p.candidates({ min: 1, max: 1, credits: null, subjects: [] }).error, /과목이 없어요/);
});

test('S52 조건 ③: 같은 타임에 같은 과목 분반은 교사 수 이하', () => {
  const group = (classes, teachers) => ({ min: 3, max: 3, credits: 12, subjects: [
    { name: '미적분Ⅱ', credit: 5 }, { name: '물리학', credit: 4, classes, teachers }, { name: '화학', credit: 4 }, { name: '생명과학', credit: 4 }, { name: '경제', credit: 3 }] });
  assert.ok(find(p.candidates(group(3, 1), { budget: 13 }).ok, '5·4·4')); // 폭 4 이상 타임 3개 = 필요 3개
  const r = p.candidates(group(5, 1), { budget: 13 });
  assert.deepEqual(find(r.rejected, '5·4·4').reasons, ['물리학 교사 1명, 분반 5개라 타임이 5개 필요한데 3개예요']);
  assert.equal(p.candidates(group(5, 2), { budget: 13 }).ok[0].label, '5·4·4');
  assert.match(find(p.candidates(group(2, 0), { budget: 13 }).rejected, '5·4·4').reasons.join(), /물리학 교사 수가 0명/);
  assert.equal(p.candidates(group(5, null), { budget: 13 }).ok[0].label, '5·4·4'); // 교사 수를 모르면 보지 않음
  // 묶기 타임 앞뒤 칸은 서로 다른 시간: 2학점 과목 분반 2·교사 1이면 묶기 타임 하나로 충분
  const split = p.electiveTeachers({ subjects: [{ name: '논술', credit: 2, classes: 2, teachers: 1 }] }, [{ width: 4, split: true }]);
  assert.deepEqual(split.reasons, []);
});

test('S52 조건 ④: 학교지정 과목 학급 수 × 학점 ≤ 교사 수 × 고정 시간', () => {
  const group = { min: 3, max: 3, credits: 12, subjects: subjects(5, 4, 4, 4, 3) };
  const fixed = (t) => [{ name: '국어', credit: 4, classes: 8, teachers: t }, { name: '수학', credit: 4 }, { name: '영어', credit: 4 }, { name: '체육', credit: 2 }];
  const r = p.candidates(group, { budget: 13, fixed: fixed(2) });
  assert.equal(r.ok.length, 0);
  assert.deepEqual(find(r.rejected, '5·4·4').reasons, ['국어 8학급 × 4 = 32시간인데 교사 2명 × 고정 14교시 = 28이에요. 교사가 3명 필요해요']);
  const ok = p.candidates(group, { budget: 13, fixed: fixed(3) }).ok[0];
  assert.deepEqual([ok.label, ok.tight.name], ['5·4·4', '국어']);
});

test('S52 조건 ⑤ (교육청 규칙): 타임마다 이동반 수 ≥ 기준반(학급) 수', () => {
  const sub = (credit, classes, teachers) => ({ name: `${credit}학점${classes}`, credit, classes, teachers });
  // 예시 1 그룹: 4학점 과목 분반 4개씩, 2학점 과목 분반 1개씩, 학급 4개
  const g1 = { min: 2, max: 4, credits: 8, subjects: [sub(4, 4), sub(4, 4), sub(4, 4), sub(2, 1), sub(2, 1), sub(2, 1)] };
  const r1 = p.candidates(g1, { budget: 12, baseClasses: 4 });
  assert.deepEqual(find(r1.rejected, '4·4·2').reasons, ['타임마다 이동반이 4개(학급 수) 이상이어야 하는데, C타임에는 3개만 열 수 있어요']);
  assert.ok(find(r1.ok, '4·4(2+2)'));
  assert.ok(find(p.candidates(g1, { budget: 12 }).ok, '4·4·2')); // 규칙을 끄면 그대로 남음
  // 분반 합이 모자람: 분반 10개, 학급 4개, 타임 3개 → 12개 필요
  const g2 = { min: 3, max: 3, credits: 12, subjects: [sub(5, 2), sub(4, 2), sub(4, 2), sub(4, 2), sub(3, 2)] };
  assert.match(find(p.candidates(g2, { budget: 13, baseClasses: 4 }).rejected, '5·4·4').reasons.join(), /분반이 모두 10개라 타임 3개에 4개씩/);
  // 교사 수가 적으면 그 시간에 열 수 있는 분반도 준다
  assert.deepEqual(p.baseClassRule({ subjects: [sub(4, 4, 1), sub(4, 4, 2)] }, [{ width: 4, split: false }], 4), ['타임마다 이동반이 4개(학급 수) 이상이어야 하는데, A타임에는 3개만 열 수 있어요']);
  // 개설반수를 모르면 보지 않고 알려 줌
  const g3 = { min: 3, max: 3, credits: 12, subjects: subjects(5, 4, 4, 4, 3) };
  const r3 = p.candidates(g3, { budget: 13, baseClasses: 4 });
  assert.deepEqual([r3.ok[0].label, r3.notes.length], ['5·4·4', 1]);
});

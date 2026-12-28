// 시간표 타임 구성 추천 (docs/block-plan.md, slices S51~).
// 타임 하나 = { width: 주 교시 수, split: 앞뒤 두 칸(width/2씩)으로 나눈 묶기 타임인지 }.
// 화면·파일을 모르는 계산만 둔다.

const label = (blocks) => blocks.map((b) => (b.split ? `${b.width}(${b.width / 2}+${b.width / 2})` : String(b.width))).join('·');
const total = (blocks) => blocks.reduce((a, b) => a + b.width, 0);

// 학생이 고를 수 있는 학점 조합 (같은 학점 조합은 하나로). 큰 학점부터 적는다.
// group: { min, max, credits(그룹 학점, 없으면 null), subjects: [{ credit }] }
function combos(group) {
  const count = new Map();
  for (const s of group.subjects) count.set(s.credit, (count.get(s.credit) ?? 0) + 1);
  const kinds = [...count.keys()].sort((a, b) => b - a);
  const out = [];
  const walk = (i, picked) => {
    if (picked.length > group.max) return;
    if (i === kinds.length) {
      const sum = picked.reduce((a, n) => a + n, 0);
      if (picked.length >= group.min && (group.credits == null || sum === group.credits)) out.push(picked);
      return;
    }
    for (let k = 0; k <= count.get(kinds[i]); k++) walk(i + 1, [...picked, ...Array(k).fill(kinds[i])]);
  };
  walk(0, []);
  const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (b[i] ?? 0) - (a[i] ?? 0); return 0; };
  return out.sort(cmp);
}

// 한 조합(학점 목록)을 타임들에 넣을 수 있는지. 보통 타임은 과목 하나(학점 ≤ 폭),
// 묶기 타임은 과목 하나(학점 ≤ 폭) 또는 앞뒤 칸에 하나씩(학점 ≤ 폭/2).
function fits(credits, blocks) {
  const cs = [...credits].sort((a, b) => b - a);
  const used = blocks.map(() => 0); // 0 비었음, 1 앞 칸만 씀, 2 꽉 참
  const put = (i) => {
    if (i === cs.length) return true;
    const c = cs[i];
    for (let j = 0; j < blocks.length; j++) {
      const b = blocks[j];
      if (used[j] === 0 && c <= b.width) {
        used[j] = 2;
        if (put(i + 1)) return true;
        used[j] = 0;
      }
      if (b.split && used[j] < 2 && c <= b.width / 2) {
        const before = used[j];
        used[j] = before + 1;
        if (put(i + 1)) return true;
        used[j] = before;
      }
    }
    return false;
  };
  return put(0);
}

// 만들어 볼 타임 종류: 과목 학점마다 보통 타임, 같은 학점 과목이 둘 이상이고 두 배가 가장 큰 학점 이하이면 묶기 타임
function blockKinds(group) {
  const credits = [...new Set(group.subjects.map((s) => s.credit))].sort((a, b) => b - a);
  const top = credits[0];
  const kinds = credits.map((w) => ({ width: w, split: false }));
  for (const h of credits) {
    const two = group.subjects.filter((s) => s.credit === h).length >= 2;
    if (two && 2 * h <= top && !kinds.some((k) => k.split && k.width === 2 * h)) kinds.push({ width: 2 * h, split: true });
  }
  return kinds.sort((a, b) => b.width - a.width || a.split - b.split);
}

// 과목 하나가 들어갈 수 있는 시간 수: 폭이 넉넉한 타임 1, 묶기 타임은 앞뒤 칸에 들어가면 2
const slotsFor = (credit, blocks) => blocks.reduce((a, b) => a + (b.split && credit <= b.width / 2 ? 2 : credit <= b.width ? 1 : 0), 0);

// S52 조건 ③: 같은 시간에 같은 과목 분반은 교사 수 이하 → 들어갈 시간 수 ≥ 올림(분반 ÷ 교사)
// 교사 수나 분반 수를 모르는 과목은 보지 않는다.
function electiveTeachers(group, blocks) {
  const reasons = [];
  const spare = [];
  for (const s of group.subjects) {
    if (s.teachers == null || !s.classes) continue;
    if (s.teachers === 0) { reasons.push(`${s.name} 교사 수가 0명이에요`); continue; }
    const need = Math.ceil(s.classes / s.teachers);
    const have = slotsFor(s.credit, blocks);
    if (have < need) reasons.push(`${s.name} 교사 ${s.teachers}명, 분반 ${s.classes}개라 타임이 ${need}개 필요한데 ${have}개예요`);
    else spare.push({ name: s.name, ratio: have / need });
  }
  return { reasons, spare };
}

// S52 조건 ④: 학교지정 과목은 고정 시간에 학급별로 듣는다. 학급 수 × 학점 ≤ 교사 수 × 고정 시간이면
// 고정 시간 안에 학급 시간표를 반드시 짤 수 있다 (이분 그래프 색칠, König 정리).
// shortcut: 교차 과목(음악·미술)도 학급 수 전체로 세서 실제보다 빡빡하게 본다. 교차 학급 수를 받게 되면 고친다.
function fixedTeachers(fixed, periods) {
  const reasons = [];
  const spare = [];
  for (const s of fixed) {
    if (s.teachers == null || !s.classes) continue;
    const hours = s.classes * s.credit;
    const can = s.teachers * periods;
    if (hours > can) reasons.push(`${s.name} ${s.classes}학급 × ${s.credit} = ${hours}시간인데 교사 ${s.teachers}명 × 고정 ${periods}교시 = ${can}이에요. 교사가 ${Math.ceil(hours / periods)}명 필요해요`);
    else spare.push({ name: s.name, ratio: can / hours });
  }
  return { reasons, spare };
}

// S51: 후보를 빠짐없이 만들고 조건 ①(조합이 다 들어감)·②(쓸 수 있는 교시 안)로 나눈다.
// budget: 이 그룹에 쓸 수 있는 교시 (모르면 null).
// S52: fixed(학교지정 과목 [{ name, credit, classes, teachers }])를 주면 조건 ④도 본다.
//   고정 시간 = budget + 학교지정 학점 합 − 이 구성의 폭 합 (타임을 덜 쓰면 고정 시간이 는다)
function candidates(group, { budget = null, fixed = [] } = {}) {
  if (!group.subjects.length) return { error: '그룹에 과목이 없어요.' };
  const all = combos(group);
  if (!all.length) return { error: `택 ${group.min}~${group.max}개로 그룹 학점 ${group.credits}을 맞출 수 있는 과목 조합이 없어요.` };
  const kinds = blockKinds(group);
  const top = Math.max(...group.subjects.map((s) => s.credit));
  const ok = [];
  const rejected = [];
  const check = (blocks) => {
    const reasons = [];
    const widest = Math.max(...blocks.map((b) => b.width));
    const bad = top > widest ? null : all.find((c) => !fits(c, blocks));
    if (top > widest) reasons.push(`${top}학점 과목이 들어갈 타임이 없어요`);
    else if (bad) reasons.push(`${bad.join('·')}학점을 고른 학생이 들어갈 자리가 없어요`);
    if (budget != null && total(blocks) > budget) reasons.push(`타임이 ${total(blocks) - budget}교시 넘쳐요`);
    const t3 = electiveTeachers(group, blocks);
    const t4 = budget != null && fixed.length ? fixedTeachers(fixed, budget + fixed.reduce((a, s) => a + s.credit, 0) - total(blocks)) : { reasons: [], spare: [] };
    reasons.push(...t3.reasons, ...t4.reasons);
    const tight = [...t3.spare, ...t4.spare].sort((a, b) => a.ratio - b.ratio)[0] ?? null; // 가장 빠듯한 과목 (S53 순위)
    const item = { blocks, label: label(blocks), total: total(blocks), tight };
    (reasons.length ? rejected : ok).push(reasons.length ? { ...item, reasons } : item);
  };
  // 종류 목록에서 겹치지 않게 고르기 (앞 종류부터 차례로 → 같은 구성이 두 번 안 나옴).
  // 과목 칸 수는 가장 많이 고르는 조합의 과목 수 ~ +2
  const need = Math.max(...all.map((c) => c.length));
  const walk = (from, blocks, slots) => {
    if (slots > need + 2) return;
    if (slots >= need) check(blocks);
    for (let k = from; k < kinds.length; k++) walk(k, [...blocks, kinds[k]], slots + (kinds[k].split ? 2 : 1));
  };
  walk(0, [], 0);
  ok.sort((a, b) => a.total - b.total);
  return { combos: all, ok, rejected };
}

module.exports = { combos, fits, candidates, label, electiveTeachers, fixedTeachers };

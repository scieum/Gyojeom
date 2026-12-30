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
// 교차 과목은 개설반수 기본값이 학급의 절반이라(curriculum.autoClasses) 절반만 센다.
function fixedTeachers(fixed, periods) {
  const reasons = [];
  const spare = [];
  for (const s of fixed) {
    // S57 체육 시설: 같은 시간에 together반까지만 수업할 수 있다
    if (s.together != null && s.classes && s.classes * s.credit > s.together * periods)
      reasons.push(`${s.name} ${s.classes}학급 × ${s.credit} = ${s.classes * s.credit}시간인데 동시 수업 ${s.together}반 × 고정 ${periods}교시 = ${s.together * periods}이에요`);
    if (s.teachers == null || !s.classes) continue;
    const hours = s.classes * s.credit;
    const can = s.teachers * periods;
    if (hours > can) reasons.push(`${s.name} ${s.classes}학급 × ${s.credit} = ${hours}시간인데 교사 ${s.teachers}명 × 고정 ${periods}교시 = ${can}이에요. 교사가 ${Math.ceil(hours / periods)}명 필요해요`);
    else spare.push({ name: s.name, ratio: can / hours });
  }
  return { reasons, spare };
}

// S52 조건 ⑤ (일부 교육청 규칙, 켜고 끄기): 타임마다 여는 이동반 수 ≥ 기준반(학급) 수.
// 개설반수가 빈 과목이 있으면 셀 수 없어 null을 돌려준다.
// shortcut: 두 가지 필요조건만 본다 — 분반 합 ≥ 학급 수 × 타임 수, 시간마다 들어갈 수 있는 분반(교사 수 이하) ≥ 학급 수.
//   한 분반을 두 시간에 겹쳐 세지 않는지는 분반을 실제로 타임에 놓을 때(S5) 다시 확인된다.
function baseClassRule(group, blocks, base) {
  if (group.subjects.some((s) => !s.classes)) return null;
  const reasons = [];
  const sum = group.subjects.reduce((a, s) => a + s.classes, 0);
  if (sum < base * blocks.length) reasons.push(`타임마다 이동반이 ${base}개(학급 수) 이상이어야 하는데, 분반이 모두 ${sum}개라 타임 ${blocks.length}개에 ${base}개씩 열 수 없어요`);
  const open = (fit) => group.subjects.filter(fit).reduce((a, s) => a + Math.min(s.classes, s.teachers ?? s.classes), 0);
  blocks.forEach((b, i) => {
    const name = `${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? i + 1}타임`;
    const times = b.split ? [`${name} 앞 칸`, `${name} 뒤 칸`] : [name];
    for (const where of times) {
      const n = open((s) => s.credit <= b.width);
      if (n < base) { reasons.push(`타임마다 이동반이 ${base}개(학급 수) 이상이어야 하는데, ${where}에는 ${n}개만 열 수 있어요`); break; }
    }
  });
  return reasons;
}

// S51: 후보를 빠짐없이 만들고 조건 ①(조합이 다 들어감)·②(쓸 수 있는 교시 안)로 나눈다.
// budget: 이 그룹에 쓸 수 있는 교시 (모르면 null).
// S52: fixed(학교지정 과목 [{ name, credit, classes, teachers }])를 주면 조건 ④도 본다.
//   고정 시간 = budget + 학교지정 학점 합 − 이 구성의 폭 합 (타임을 덜 쓰면 고정 시간이 는다)
// S52: baseClasses(학급 수)를 주면 조건 ⑤(타임마다 이동반 ≥ 학급 수)도 본다. 끄려면 null.
function candidates(group, { budget = null, fixed = [], baseClasses = null } = {}) {
  if (!group.subjects.length) return { error: '그룹에 과목이 없어요.' };
  const all = group.actual ? [...new Map([...group.actual.values()].map((cs) => [cs.join(), cs])).values()] : combos(group);
  if (!all.length) return { error: `택 ${group.min}~${group.max}개로 그룹 학점 ${group.credits}을 맞출 수 있는 과목 조합이 없어요.` };
  const kinds = blockKinds(group);
  const top = Math.max(...group.subjects.map((s) => s.credit));
  const ok = [];
  const restricted = [];
  const rejected = [];
  const check = (blocks) => {
    const reasons = [];
    const widest = Math.max(...blocks.map((b) => b.width));
    const blocked = top > widest ? [] : all.filter((c) => !fits(c, blocks));
    const bad = blocked[0];
    if (top > widest) reasons.push(`${top}학점 과목이 들어갈 타임이 없어요`);
    else if (bad) reasons.push(`${bad.join('·')}학점을 고른 학생이 들어갈 자리가 없어요`);
    if (budget != null && total(blocks) > budget) reasons.push(`타임이 ${total(blocks) - budget}교시 넘쳐요`);
    const t3 = electiveTeachers(group, blocks);
    const t4 = budget != null && fixed.length ? fixedTeachers(fixed, budget + fixed.reduce((a, s) => a + s.credit, 0) - total(blocks)) : { reasons: [], spare: [] };
    reasons.push(...t3.reasons, ...t4.reasons, ...(baseClasses ? baseClassRule(group, blocks, baseClasses) ?? [] : []));
    const tight = [...t3.spare, ...t4.spare].sort((a, b) => a.ratio - b.ratio)[0] ?? null; // 가장 빠듯한 과목 (S53 순위)
    const item = { blocks, label: label(blocks), total: total(blocks), tight };
    // 조합만 문제이고, 제한 뒤에도 각 학점의 과목을 고를 길이 남아야 한다.
    if (bad && reasons.length === 1 && blocked.length < all.length) {
      const allowed = all.filter((c) => !blocked.includes(c));
      const remaining = new Set(allowed.flat());
      if (group.actual || all.every((c) => c.every((n) => remaining.has(n)))) restricted.push({ ...item, blocked });
    }
    if (group.actual && bad && blocked.length === all.length) reasons[0] = `신청 학생 ${group.actual.size}명이 모두 막혀요`;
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
  const notes = baseClasses && group.subjects.some((s) => !s.classes) ? ['개설반수가 빈 과목이 있어 "타임마다 이동반 ≥ 학급 수" 규칙은 보지 않았어요'] : [];
  return { combos: all, ok, restricted, rejected, notes };
}

function score(item, all) {
  const blocked = item.blocked ?? [];
  const gaps = all.filter((c) => !blocked.includes(c)).map((c) => item.total - c.reduce((a, n) => a + n, 0));
  const widths = new Set(item.blocks.map((b) => b.width)).size;
  const splits = item.blocks.filter((b) => b.split).length;
  const method = blocked.length ? '조합 제한' : splits ? '묶기' : widths === 1 ? '같은 폭' : '학점별 폭';
  return { ...item, blocked, method, widths, splits, count: blocked.length,
    gap: { min: Math.min(...gaps), max: Math.max(...gaps), avg: gaps.reduce((a, n) => a + n, 0) / gaps.length } };
}

const compare = (a, b) => (a.students ?? 0) - (b.students ?? 0) || a.count - b.count || a.total - b.total || a.widths - b.widths ||
  a.splits - b.splits || (b.tight?.ratio ?? 0) - (a.tight?.ratio ?? 0);

// 같은 방식은 최대 세 자리만 필요하다. 같은 제한을 반복해서 제안하지 않는다.
function shortlist(items) {
  const counts = new Map();
  const bans = new Set();
  return items.sort(compare).filter((x) => {
    const n = counts.get(x.method) ?? 0;
    // 같은 뒷그룹을 붙여도 앞선 세 방식보다 유리해지지 않는다.
    if (n >= 3 || (!n && counts.size >= 3)) return false;
    if (x.count) {
      const key = JSON.stringify([x.method, x.blocked]);
      if (bans.has(key)) return false;
      bans.add(key);
    }
    counts.set(x.method, n + 1);
    return true;
  });
}

// budget은 창체·학교지정을 뺀 학기 전체 선택 교시. 그룹 순서는 입력 순서와 같다.
function recommend(groups, { budget = null, fixed = [], baseClasses = null } = {}) {
  if (!groups.length) return { error: '선택 그룹이 없어요.' };
  const results = groups.map((g) => candidates(g, { budget, baseClasses }));
  const invalid = results.findIndex((r) => r.error);
  if (invalid >= 0) return { error: `${invalid + 1}번째 그룹: ${results[invalid].error}` };
  const notes = results.flatMap((r, i) => r.notes.map((note) => `${i + 1}번째 그룹: ${note}`));
  const fixedSum = fixed.reduce((a, s) => a + (s.periods ?? s.credit), 0);
  const failures = new Map();
  let plans = [{ groups: [], total: 0, count: 0, widths: 0, splits: 0, tight: null }];
  const actual = groups.every((g) => g.actual);
  const roster = actual ? new Set(groups.flatMap((g) => [...g.actual.keys()])) : null;
  for (const [index, r] of results.entries()) {
    const choices = shortlist([...r.ok, ...r.restricted].map((x) => {
      const choice = score(x, r.combos);
      if (actual) {
        const bad = new Set(choice.blocked.map((cs) => cs.join()));
        choice.students = [...groups[index].actual.values()].filter((cs) => bad.has(cs.join())).length;
        if (choice.students) choice.method = '신청 조정';
      }
      return choice;
    }));
    const next = [];
    for (const prev of plans) for (const x of choices) {
      const sum = prev.total + x.total;
      if (budget != null && sum > budget) continue;
      const parts = [...prev.groups, x];
      const periods = budget == null ? null : budget + fixedSum - sum;
      const check = periods == null ? { reasons: [], spare: [] } : fixedTeachers(fixed, periods);
      if (check.reasons.length) {
        const name = parts.map((p) => p.label).join(' / ');
        failures.set(name, check.reasons.join(' · '));
        continue;
      }
      const tight = [prev.tight, x.tight, ...check.spare].filter(Boolean).sort((a, b) => a.ratio - b.ratio)[0] ?? null;
      const gap = { min: 0, max: 0, avg: 0 };
      let students = null;
      if (actual) {
        // 한 학생이 여러 그룹에서 막혀도 한 번만 센다. 공강도 학생별로 합산한다.
        const bad = parts.map((p) => new Set(p.blocked.map((cs) => cs.join())));
        const free = [];
        for (const no of roster) {
          const lists = parts.map((_, i) => groups[i].actual.get(no) ?? []);
          if (lists.some((cs, i) => bad[i].has(cs.join()))) continue;
          free.push(sum - lists.flat().reduce((a, n) => a + n, 0));
        }
        students = roster.size - free.length;
        if (!free.length) continue;
        Object.assign(gap, { min: Math.min(...free), max: Math.max(...free), avg: free.reduce((a, b) => a + b, 0) / free.length });
      } else for (const part of parts) for (const key of Object.keys(gap)) gap[key] += part.gap[key];
      next.push({ groups: parts, total: sum, periods, tight, gap, students,
        method: parts.map((p) => p.method).join(' / '), blocked: parts.map((p) => p.blocked),
        count: prev.count + x.count, widths: prev.widths + x.widths, splits: prev.splits + x.splits });
    }
    plans = shortlist(next);
  }
  const picks = [];
  const missing = [];
  for (const rank of 'ABC') {
    const unused = plans.filter((x) => !picks.includes(x));
    const plan = unused.find((x) => picks.every((p) => p.method !== x.method)) ?? unused[0];
    if (!plan) {
      const limit = budget == null ? '' : `선택 수업 ${budget}교시 안에서 `;
      missing.push(`${rank}안 없음: ${limit}조건을 만족하는 다른 구성이 없어요.`);
      continue;
    }
    plan.rank = rank;
    const bans = plan.blocked.flatMap((list, i) => list.map((c) =>
      `${groups.length > 1 ? (i + 1) + '그룹 ' : ''}${c.join('·')} 막기`));
    const extra = plan.total - (picks[0]?.total ?? plan.total);
    const difference = extra === 0 ? 'A안과 공강이 같아요' : `A안보다 공강이 ${extra}교시 많아요`;
    plan.reason = actual ? (plan.students ? `${plan.students}명의 신청 조합이 들어가지 않아요.` :
      rank === 'A' ? '신청한 조합이 모두 들어가고 공강이 가장 적어요.' : `${plan.method} 방식이고 ${difference}.`) :
      bans.length ? `수강신청에서 ${bans.join(', ')}` :
      rank === 'A' ? '조합 제한 없이 공강이 가장 적어요.' : `${plan.method} 방식이고 ${difference}.`;
    picks.push(plan);
  }
  return { picks, missing, notes, results, fixedFailures: [...failures.values()],
    fixedRejected: [...failures].map(([label, reason]) => ({ name: '학교 지정', label, reason })) };
}

module.exports = { combos, fits, candidates, label, electiveTeachers, fixedTeachers, baseClassRule, recommend };

// 시간 묶음 개수와 과목별 분반 수 (slices S4, decisions 4·15번)

function groupsOf(doc) {
  const saved = new Map(doc.block_group.map((g) => [g.group, g]));
  const out = new Map();
  for (const s of doc.subject) {
    if (!out.has(s.group)) out.set(s.group, { group: s.group, pick: s.pick, blocks: saved.get(s.group)?.blocks ?? s.pick ?? null });
  }
  return [...out.values()];
}

// S16: n개 분반에 고르게 나눈 정원 (31명·2반 → [16, 15])
function evenSplit(count, n) {
  return Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0));
}

// 분반별 정원 칸: 비면 [], "30"이면 [30], "16, 14"면 [16, 14]
const parseQuotas = (v) => (v == null || String(v).trim() === '' ? [] : String(v).trim().split(/[\s,·]+/).map(Number));

function sectionsSummary(doc) {
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  return {
    groups: groupsOf(doc),
    classSize: doc.work.class_size ?? null,
    subjects: doc.subject.map((s) => {
      const secs = doc.section.filter((x) => x.subject_id === s.id);
      const caps = secs.map((x) => x.max_size);
      const max = caps.every((c) => c === caps[0]) ? caps[0] ?? null : caps.join(', ');
      return { id: s.id, name: s.name, group: s.group, count: count.get(s.id) ?? 0, sections: secs.length || null, max };
    }),
    hasResult: doc.section.some((x) => x.block != null) || doc.assignment.length > 0,
  };
}

// input: { groups: [{group, blocks}], subjects: [{id, sections, max}] } — 화면에서 넣은 값
function validateSections(doc, input) {
  const errors = [];
  const groups = groupsOf(doc);
  for (const g of groups) {
    const v = input.groups.find((x) => x.group === g.group);
    const n = Number(v?.blocks);
    if (!Number.isInteger(n) || n < 1) errors.push(`${g.group}: 시간 묶음 개수를 1 이상의 숫자로 넣어 주세요.`);
    else if (g.pick != null && n < g.pick) errors.push(`${g.group}: 시간 묶음(${n})이 고를 개수(${g.pick})보다 적어요.`);
  }
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  for (const s of doc.subject) {
    const v = input.subjects.find((x) => x.id === s.id) ?? {};
    const n = Number(v.sections);
    const c = count.get(s.id) ?? 0;
    if (v.sections === '' || v.sections == null || !Number.isInteger(n) || n < (c > 0 ? 1 : 0)) {
      errors.push(`${s.name}: 분반 수를 ${c > 0 ? 1 : 0} 이상의 숫자로 넣어 주세요.`);
    }
    const q = parseQuotas(v.max);
    if (q.some((x) => !Number.isInteger(x) || x < 1)) errors.push(`${s.name}: 분반별 정원은 비우거나 1 이상의 숫자로 넣어 주세요.`);
    else if (q.length > 1 && q.length !== n) errors.push(`${s.name}: 분반별 정원을 분반 수(${n})만큼 넣어 주세요.`);
  }
  return errors;
}

// 저장하면 이전 자동 편성 결과(시간 묶음 배치·배정)는 지운다.
function applySections(doc, input) {
  doc.block_group = groupsOf(doc).map((g) => ({ group: g.group, pick: g.pick, blocks: Number(input.groups.find((x) => x.group === g.group).blocks) }));
  doc.section = [];
  if (input.classSize !== undefined) doc.work.class_size = input.classSize === '' ? null : Number(input.classSize);
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  let id = 1;
  for (const s of doc.subject) {
    const v = input.subjects.find((x) => x.id === s.id);
    const n = Number(v.sections);
    let q = parseQuotas(v.max);
    // 고르게 나눈 값 그대로면 정원으로 묶지 않는다 (배정이 원래대로 고르게 맞춘다). 바꾼 경우에만 지킨다.
    if (q.length === n && n > 1 && q.join() === evenSplit(count.get(s.id) ?? 0, n).join()) q = [];
    for (let k = 1; k <= n; k++) doc.section.push({ id: id++, subject_id: s.id, index: k, block: null, max_size: q.length === 0 ? null : q.length === 1 ? q[0] : q[k - 1] });
  }
  doc.assignment = [];
  return doc;
}

module.exports = { groupsOf, sectionsSummary, validateSections, applySections, evenSplit, parseQuotas };

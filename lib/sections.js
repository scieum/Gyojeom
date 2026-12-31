// 시간 묶음 개수와 과목별 분반 수 (slices S4, decisions 4·15번)

const mobile = require('./mobile');
function groupsOf(doc) {
  doc = mobile.view(doc);
  const saved = new Map(doc.block_group.map((g) => [g.group, g]));
  const out = new Map();
  for (const s of doc.subject) {
    const prev = saved.get(s.group);
    if (!out.has(s.group)) out.set(s.group, { group: s.group, pick: s.pick, blocks: prev?.blocks ?? s.pick ?? null,
      ...(prev?.layout ? { layout: prev.layout, credits: prev.credits } : {}), ...(prev?.mobile ? { mobile: prev.mobile } : {}) });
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
  doc = mobile.view(doc);
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  return {
    groups: groupsOf(doc),
    classSize: doc.work.class_size ?? null,
    termSizes: doc.work.section_term_sizes ?? {},
    subjects: doc.subject.map((s) => {
      const secs = doc.section.filter((x) => x.subject_id === s.id);
      const caps = secs.map(x=>Object.hasOwn(x,'base_size')?x.base_size:x.max_size);
      const max = caps.every((c) => c === caps[0]) ? caps[0] ?? null : caps.join(', ');
      const spec = doc.block_group.find((g) => g.group === s.group)?.mobile?.specs.find((x) => mobile.norm(x.name) === mobile.norm(s.name));
      const semester = Number(s.semester || s.group.match(/([12])\s*학기/)?.[1]) || 0;
      const splitAt = secs.findIndex(x => x.second_part);
      return { id: s.id, name: s.name, group: s.group, semester, splitAt: splitAt > 0 ? splitAt : null,
        file_group: s.file_group ?? null, count: count.get(s.id) ?? 0, sections: secs.length || spec?.classes || null, max };
    }),
    hasResult: doc.section.some((x) => x.block != null) || doc.assignment.length > 0,
  };
}

// input: { groups: [{group, blocks}], subjects: [{id, sections, max}] } — 화면에서 넣은 값
function validateSections(doc, input) {
  doc = mobile.view(doc);
  const errors = [];
  const groups = groupsOf(doc);
  for (const g of groups) {
    const v = input.groups.find((x) => x.group === g.group);
    const n = Number(v?.blocks);
    if (g.mobile && n !== g.blocks) errors.push('통합 이동반 타임 수는 타임 추천에서 변경해 주세요.');
    for (const s of g.mobile?.required ?? []) {
      if (Number(input.subjects.find((x) => x.id === s.id)?.sections) !== s.classes) errors.push(s.name + ' 이동반은 ' + s.classes + '분반으로 편성해 주세요.');
    }
    const extra = Number(v?.extra || 0); // 분반별 추가 허용 (예전 시간 묶음 화면에서 편성 조건으로 옮김, 피그마 624:24790)
    if (!Number.isInteger(extra) || extra < 0 || extra > 50) errors.push(`${g.group}: 분반별 추가 허용은 0~50명으로 넣어 주세요.`);
    if (!Number.isInteger(n) || n < 1) errors.push(`${g.group}: 시간 묶음 개수를 1 이상의 숫자로 넣어 주세요.`);
    else if (g.pick != null && n < g.pick && !(g.layout && n === g.blocks && n + g.layout.filter((b) => b.split).length >= g.pick)) errors.push(`${g.group}: 시간 묶음(${n})이 고를 개수(${g.pick})보다 적어요. 시간 묶음을 ${g.pick}개 이상으로 늘려 주세요.`);
  }
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  for (const s of doc.subject) {
    const v = input.subjects.find((x) => x.id === s.id) ?? {};
    if (v.pending && !doc.section.some(x => x.subject_id === s.id) && v.sections === '') continue;
    const n = Number(v.sections);
    const c = count.get(s.id) ?? 0;
    if (v.sections === '' || v.sections == null || !Number.isInteger(n) || n < (c > 0 ? 1 : 0)) {
      errors.push(`${s.name}: 분반 수를 ${c > 0 ? 1 : 0} 이상의 숫자로 넣어 주세요.`);
    }
    const q = parseQuotas(v.max);
    if (v.splitAt != null && (!Number.isInteger(v.splitAt) || v.splitAt < 1 || v.splitAt >= n || q.length !== n))
      errors.push(`${s.name}: 두 줄의 분반 수와 정원을 확인해 주세요.`);
    if (q.some((x) => !Number.isInteger(x) || x < 1)) errors.push(`${s.name}: 분반별 정원은 비우거나 1 이상의 숫자로 넣어 주세요.`);
    else if (q.length > 1 && q.length !== n) errors.push(`${s.name}: 분반별 정원을 분반 수(${n})만큼 넣어 주세요.`);
  }
  return errors;
}

// 저장하면 이전 자동 편성 결과(시간 묶음 배치·배정)는 지운다.
function applySections(doc, input) {
  const projected = mobile.view(doc);
  doc.block_group = groupsOf(doc).map((g) => {
    const blocks = Number(input.groups.find((x) => x.group === g.group).blocks);
    return blocks === g.blocks ? g : { group: g.group, pick: g.pick, blocks };
  });
  doc.section = [];
  if (input.classSize !== undefined) doc.work.class_size = input.classSize === '' ? null : Number(input.classSize);
  if (input.termSizes) doc.work.section_term_sizes = input.termSizes;
  const count = new Map();
  for (const e of projected.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  let id = 1;
  for (const s of projected.subject) {
    const v = input.subjects.find((x) => x.id === s.id);
    const n = Number(v.sections);
    let q = parseQuotas(v.max);
    // 고르게 나눈 값 그대로면 정원으로 묶지 않는다 (배정이 원래대로 고르게 맞춘다). 바꾼 경우에만 지킨다.
    if (!v.splitAt && q.length === n && n > 1 && q.join() === evenSplit(count.get(s.id) ?? 0, n).join()) q = [];
    for (let k = 1; k <= n; k++) doc.section.push({ id: id++, subject_id: s.id, index: k, block: null,
      ...(v.splitAt && k === v.splitAt + 1 ? { second_part: true } : {}),
      max_size: q.length === 0 ? null : q.length === 1 ? q[0] : q[k - 1] });
  }
  doc.assignment = [];
  // 0명은 '정하지 않음'으로 둔다. 0을 넣으면 빈 정원이 고르게 나눈 정원으로 굳어 미배정이 생긴다
  for (const g of input.groups) if (g.extra != null && doc.block_group.some((x) => x.group === g.group)) {
    if (Number(g.extra) > 0) (doc.work.section_allowance ??= {})[g.group] = Number(g.extra);
    else if (doc.work.section_allowance) delete doc.work.section_allowance[g.group];
  }
  for(const g of doc.block_group)if(Object.hasOwn(doc.work.section_allowance??{},g.group))require("./block-allowance")(doc,g.group,doc.work.section_allowance[g.group]);
  return doc;
}

// S18: 선택 묶음 고치기. input: { groups: [{ from, name, pick }], subjects: [{ id, group }] }
// from = 원래 묶음 이름(새 묶음이면 비움). 묶음이 바뀌면 시간 묶음 배치와 배정은 다시 해야 한다.
function validateGroups(doc, input) {
  if (doc.block_group.some((g) => g.mobile)) return ['통합 이동반을 먼저 해제해 주세요.'];
  const errors = [];
  const names = input.groups.map((g) => String(g.name ?? '').trim());
  names.forEach((n, i) => {
    if (!n) errors.push(`${i + 1}번째 묶음: 이름을 넣어 주세요.`);
    else if (names.indexOf(n) !== i) errors.push(`"${n}": 같은 이름의 묶음이 있어요. ${i + 1}번째 묶음에 다른 이름을 넣어 주세요.`);
    const p = Number(input.groups[i].pick);
    if (!Number.isInteger(p) || p < 1) errors.push(`"${n || i + 1}": 고를 개수를 1 이상의 숫자로 넣어 주세요.`);
  });
  for (const s of doc.subject) {
    const g = input.subjects.find((x) => x.id === s.id)?.group;
    if (!g || !names.includes(g)) errors.push(`${s.name}: 묶음을 골라 주세요.`);
  }
  return errors;
}

function applyGroups(doc, input) {
  const byName = new Map(input.groups.map((g) => [String(g.name).trim(), g]));
  for (const s of doc.subject) {
    const g = byName.get(input.subjects.find((x) => x.id === s.id).group);
    const name = String(g.name).trim();
    if (s.group !== name || s.pick !== Number(g.pick)) {
      s.file_group ??= s.group; // 파일에 적힌 원래 묶음 (다시 올릴 때 찾는 열쇠)
      Object.assign(s, { group: name, pick: Number(g.pick) });
    }
  }
  const used = new Set(doc.subject.map((s) => s.group));
  const oldBlocks = new Map(doc.block_group.map((g) => [g.group, g.blocks]));
  doc.block_group = [...byName.values()].filter((g) => used.has(String(g.name).trim())).map((g) => {
    const name = String(g.name).trim();
    return { group: name, pick: Number(g.pick), blocks: Math.max(oldBlocks.get(g.from ?? name) ?? 0, Number(g.pick)) };
  });
  for (const x of doc.section) Object.assign(x, { block: null, pinned: false });
  for (const x of doc.section) delete x.half;
  doc.assignment = [];
  return doc;
}

module.exports = { groupsOf, sectionsSummary, validateSections, applySections, evenSplit, parseQuotas, validateGroups, applyGroups };

// 시간 묶음 개수와 과목별 분반 수 (slices S4, decisions 4·15번)

function groupsOf(doc) {
  const saved = new Map(doc.block_group.map((g) => [g.group, g]));
  const out = new Map();
  for (const s of doc.subject) {
    if (!out.has(s.group)) out.set(s.group, { group: s.group, pick: s.pick, blocks: saved.get(s.group)?.blocks ?? s.pick ?? null });
  }
  return [...out.values()];
}

function sectionsSummary(doc) {
  const count = new Map();
  for (const e of doc.enrollment) count.set(e.subject_id, (count.get(e.subject_id) ?? 0) + 1);
  return {
    groups: groupsOf(doc),
    subjects: doc.subject.map((s) => {
      const secs = doc.section.filter((x) => x.subject_id === s.id);
      return { id: s.id, name: s.name, group: s.group, count: count.get(s.id) ?? 0, sections: secs.length || null, max: secs[0]?.max_size ?? null };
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
    if (v.max !== '' && v.max != null && (!Number.isInteger(Number(v.max)) || Number(v.max) < 1)) {
      errors.push(`${s.name}: 최대 인원은 비우거나 1 이상의 숫자로 넣어 주세요.`);
    }
  }
  return errors;
}

// 저장하면 이전 자동 편성 결과(시간 묶음 배치·배정)는 지운다.
function applySections(doc, input) {
  doc.block_group = groupsOf(doc).map((g) => ({ group: g.group, pick: g.pick, blocks: Number(input.groups.find((x) => x.group === g.group).blocks) }));
  doc.section = [];
  let id = 1;
  for (const s of doc.subject) {
    const v = input.subjects.find((x) => x.id === s.id);
    const max = v.max === '' || v.max == null ? null : Number(v.max);
    for (let k = 1; k <= Number(v.sections); k++) doc.section.push({ id: id++, subject_id: s.id, index: k, block: null, max_size: max });
  }
  doc.assignment = [];
  return doc;
}

module.exports = { groupsOf, sectionsSummary, validateSections, applySections };

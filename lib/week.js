const mobile = require('./mobile');
const schedule = require('./schedule');

// 주간표에는 학생 식별자 대신 분반별 인원과 수업 구간만 전달한다.
function lessons(doc, counted) {
  const counts = new Map();
  for (const a of doc.assignment) counts.set(a.section_id, (counts.get(a.section_id) || 0) + 1);
  const subjects = new Map(doc.subject.map(s => [s.id, s]));
  return doc.section.flatMap(x => {
    const s = subjects.get(x.subject_id);
    const group = doc.block_group.findIndex(g => g.group === s.group);
    const bg = doc.block_group[group];
    const width = bg.layout[x.block - 1].width;
    const start = x.half === 2 ? width / 2 : 0;
    const credit = new Map(bg.credits).get(s.name);
    return (x.times || [{ block: x.block, start, end: start + credit }]).map(t => ({
      ...t, group, name: s.name, index: x.index, count: counted ? counts.get(x.id) || 0 : null,
    }));
  });
}

function preview(doc, groups, plan, links, update) {
  let subject = [], block_group = [], id = 0;
  if (update) {
    block_group = [update];
    subject = update.mobile.specs.filter(s => !update.mobile.required.some(r => r.name === s.name))
      .map(s => ({ ...s, group: update.group, id: ++id }));
  } else {
    groups.forEach((g, i) => {
      const group = links?.[i].name ?? g.name;
      const layout = plan.groups[i].blocks;
      const list = links ? doc.subject.filter(s => s.group === group).map(s => ({
        ...s, classes: g.subjects.find(v => mobile.norm(s.name) === mobile.norm(v.name))?.classes,
      })) : g.subjects.map(s => ({ ...s, id: ++id, group }));
      subject.push(...list);
      block_group.push({ group, blocks: layout.length, layout, pick: g.min,
        credits: links?.[i].credits ?? list.map(s => [s.name, s.credit]) });
    });
  }
  const trial = { ...doc, student: links ? doc.student : [], enrollment: links ? doc.enrollment : [],
    joint: links ? doc.joint : [], subject, block_group, section: [], assignment: [] };
  for (const s of update ? subject.concat(update.mobile.required) : subject) {
    const old = links ? doc.section.filter(x => x.subject_id === s.id) : [];
    const count = old.length || s.classes;
    if (!count) return { note: s.name + ' 개설반수를 입력하면 과목을 표시할 수 있어요.' };
    for (let i = 0; i < count; i++) trial.section.push({ id: ++id, subject_id: s.id,
      index: i + 1, block: null, max_size: old[i]?.max_size ?? null });
  }
  try {
    schedule.placeBlocks(trial);
    if (links) schedule.assignStudents(trial);
    return { lessons: lessons(trial, !!links) };
  } catch (e) { return { note: e.message }; }
}

function validFixed(fixed) {
  return fixed && typeof fixed === 'object' && !Array.isArray(fixed) &&
    Object.entries(fixed).every(([k, v]) => /^(?:[0-9]|[12][0-9]|3[0-4])$/.test(k) &&
      ([0, 1, 2].includes(v) || (v === 4 && +k%7 > 0 && (+k%7===6 || fixed[+k+1]===4))));
}

module.exports = { lessons, preview, validFixed };

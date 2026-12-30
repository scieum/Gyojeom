const { groupData } = require('./schedule');

const normalize = (name) => name.normalize('NFKC').replace(/\s+/g, '');

// 그룹 이름은 수강신청 파일과 달라도 된다. 한 묶음의 과목이 모두 같은 그룹에 있어야 한다.
function connect(doc, summary, sem, groups) {
  if (Number(doc.work.grade) !== Math.floor(sem / 2) + 1) return { note: '현재 작업 학년의 수강신청만 적용할 수 있어요.' };
  if (!doc.enrollment.length) return { note: '학생 자료에서 수강신청 결과를 올리면 실제 조합으로 다시 계산해요.' };
  const match = new Map();
  const students = new Set();
  for (const name of new Set(doc.subject.map((s) => s.group))) {
    const { subjects, picks } = groupData(doc, name);
    if (!subjects.some((s) => s.semester == null || s.semester === sem % 2 + 1)) continue;
    const keys = subjects.map((s) => normalize(s.name));
    const options = summary.groups.filter((g) => Math.floor(g.sem / 2) === Math.floor(sem / 2) &&
      subjects.every((s, i) => (s.semester == null || s.semester === g.sem % 2 + 1) &&
        g.subjects.filter((x) => normalize(x.name) === keys[i]).length === 1));
    if (options.length === 1 && options[0].sem !== sem) continue;
    if (options.length !== 1 || match.has(options[0]) || new Set(keys).size !== keys.length)
      return { note: `‘${name}’ 묶음의 과목명이나 학기를 한 그룹에 연결할 수 없어요. 선택 그룹을 확인해 주세요.` };
    const g = options[0];
    const credits = subjects.map((s, i) => [s.name, g.subjects.find((x) => normalize(x.name) === keys[i]).credit]);
    const byId = new Map(subjects.map((s, i) => [s.id, credits[i][1]]));
    const actual = new Map();
    for (const [no, ids] of picks) {
      actual.set(no, ids.map((id) => byId.get(id)).sort((a, b) => b - a));
      students.add(no);
    }
    if (actual.size) match.set(g, { name, credits, actual });
  }
  if (!groups.every((g) => match.has(g))) return { note: '이 학기의 모든 선택 그룹에 대응하는 수강신청 결과가 필요해요.' };
  return { links: groups.map((g) => match.get(g)), size: students.size };
}

function changes(doc, links, plan) {
  return links.map(({ name, credits }, i) => {
    const layout = plan.groups[i].blocks;
    const prev = doc.block_group.find((g) => g.group === name);
    const pick = doc.subject.find((s) => s.group === name).pick;
    return { group: name, pick, blocks: layout.length, layout, credits, prev };
  }).filter((g) => JSON.stringify([g.layout, g.credits]) !== JSON.stringify([g.prev?.layout, g.prev?.credits]))
    .map(({ prev, ...g }) => g);
}

function apply(doc, updates) {
  for (const g of updates) if (g.mobile) {
    const prev = doc.block_group.find((x) => x.group === g.group);
    const generated = new Set(prev?.mobile?.required.map((s) => s.id) ?? []);
    doc.section = doc.section.filter((x) => !generated.has(x.subject_id));
    doc.assignment = doc.assignment.filter((x) => !generated.has(x.subject_id));
    doc.block_group = doc.block_group.filter((x) => !g.mobile.sources.includes(x.group));
  }
  const names = new Set(updates.map((g) => g.group));
  for (const g of updates) for (const name of g.mobile?.sources ?? []) names.add(name);
  const ids = new Set(doc.subject.filter((s) => names.has(s.group)).map((s) => s.id));
  for (const g of updates) {
    const old = doc.block_group.find((x) => x.group === g.group);
    if (old) Object.assign(old, g);
    else doc.block_group.push(g);
  }
  for (const x of doc.section) if (ids.has(x.subject_id)) {
    Object.assign(x, { block: null, pinned: false });
    delete x.half;
    delete x.times;
  }
  for (const a of doc.assignment) if (ids.has(a.subject_id)) Object.assign(a, { section_id: null, manual: false, recheck: true });
  if (doc.assignment.every((a) => ids.has(a.subject_id))) doc.assignment = [];
}

// 신청 개수만 맞아도 단일 분반이 겹칠 수 있다. 저장 전 별도 복사본에 실제 배치를 시도한다.
function previewMobile(doc, update) {
  const schedule = require('./schedule');
  const mobile = require('./mobile');
  const sources = new Set(update.mobile.sources);
  const trial = mobile.view({ ...doc, block_group: [update], section: [], assignment: [],
    artPartners: doc.block_group.filter((g) => g.mobile && g.group !== update.group),
    subject: doc.subject.filter((s) => sources.has(s.group)) });
  let id = 1;
  for (const s of trial.subject) {
    const spec = update.mobile.specs.find((x) => mobile.norm(x.name) === mobile.norm(s.name));
    const old = doc.section.filter((x) => x.subject_id === s.id);
    const required = update.mobile.required.find((x) => x.id === s.id);
    const count = required ? required.classes : old.length || spec?.classes;
    if (!count) return { note: s.name + ' 개설반수를 입력하면 실제 분반 배치를 시험할 수 있어요.' };
    for (let i = 0; i < count; i++) trial.section.push({ id: id++, subject_id: s.id, index: i + 1,
      block: null, max_size: old[i]?.max_size ?? null });
  }
  try {
    schedule.placeBlocks(trial);
    const blocked = schedule.blocksSummary(trial).groups[0].blocked;
    schedule.assignStudents(trial);
    const summary=schedule.assignSummary(trial);
    return { lessons: require('./week').lessons(trial,true), blocked, unassigned:summary.unassigned, coverage:summary.coverage?.[0],
      missingCaps: trial.section.filter((s) => s.max_size == null).length };
  } catch (err) {
    return { note: err.message };
  }
}

// S57 예체능을 고정 시간에 두는 일반 묶음 안도 지금 분반 수·정원(없으면 편제표 개설반수)으로 시험 배치한다
function previewPlan(doc, links, plan, groups) {
  const schedule = require('./schedule');
  const updates = changes({ ...doc, block_group: [] }, links, plan);
  const names = new Set(updates.map((g) => g.group));
  const trial = { ...doc, block_group: updates, section: [], assignment: [], subject: doc.subject.filter((s) => names.has(s.group)) };
  const specs = groups.flatMap((g) => g.subjects);
  let id = 1;
  for (const s of trial.subject) {
    const old = doc.section.filter((x) => x.subject_id === s.id);
    const count = old.length || specs.find((x) => normalize(x.name) === normalize(s.name))?.classes;
    if (!count) return { note: s.name + ' 개설반수를 입력하면 실제 분반 배치를 시험할 수 있어요.' };
    for (let i = 0; i < count; i++) trial.section.push({ id: id++, subject_id: s.id, index: i + 1, block: null, max_size: old[i]?.max_size ?? null });
  }
  try {
    schedule.placeBlocks(trial);
    const blocked = schedule.blocksSummary(trial).groups.reduce((n, g) => n + (g.blocked ?? 0), 0);
    schedule.assignStudents(trial);
    return { blocked, unassigned: schedule.assignSummary(trial).unassigned, missingCaps: trial.section.filter((s) => s.max_size == null).length };
  } catch (err) {
    return { note: err.message };
  }
}

module.exports = { connect, changes, apply, previewMobile, previewPlan };

// 전 학년 이동반. 원본 수강신청에는 학교 지정 과목을 쓰지 않고 분반·배정 때만 합친다.
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, '');
const nameOf = (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[b - 1] ?? String(b);
const times = (x) => x.times ?? [{ block: x.block, start: 0, end: Infinity }];
const clash = (a, b) => times(a).some((x) => times(b).some((y) =>
  x.block === y.block && x.start < y.end && y.start < x.end));
const timeText = (x) => x.times.map((t) => nameOf(t.block) + '타임 ' + (t.start + 1) +
  (t.end > t.start + 1 ? '~' + t.end : '') + '교시').join(' · ');

const view=require('./mobile-view');
const { placeAnneal } = require('./anneal');

// 같은 학생이 학교 지정 한 과목을 여러 번 들으면 한 분반에 여러 시간대를 연결한다.
function rotation(m, n) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const left = [], right = [];
    for (let j = 0; j < m.repeat; j++) {
      const k = i * m.repeat + j;
      const block = k % m.blocks + 1;
      const reverse = Math.floor(k / m.blocks) % 2 === 1;
      const cut = reverse ? m.unit : m.width - m.unit;
      const first = { block, start: 0, end: cut };
      const last = { block, start: cut, end: m.width };
      left.push(reverse ? last : first);
      right.push(reverse ? first : last);
    }
    rows.push({ left, right });
  }
  return rows;
}

// who: 문구의 앞부분 (기본 '교사 N명'). 체육 시설은 '동시 수업 N반'으로 같은 계산을 쓴다
function teacherError(name, teachers, list, who = '교사 ' + teachers + '명') {
  if (teachers == null) return null;
  const loads = new Map();
  for (const x of list) for (const t of x.times) for (let p = t.start; p < t.end; p++) {
    const key = nameOf(t.block) + '타임 ' + (p + 1) + '교시';
    const n = (loads.get(key) ?? 0) + 1;
    if (n > teachers) return name + ' ' + who + '으로 ' + key + '에 ' + n + '분반을 열 수 없어요.';
    loads.set(key, n);
  }
  return null;
}

// free: 2+2 구성에 더할 공강 타임 수 (S57). 학생마다 그만큼 4교시 공강이 생기는 대신 배치 여유가 커진다
function recommend(groups, fixed, links, info, weekly, enforceBase, roster, free = 0) {
  const { sem, classes, cca } = info;
  if (!groups.length || groups.some((g) => !g.subjects.length || g.min !== g.max ||
      g.subjects.some((s) => s.credit !== g.subjects[0].credit))) return null;
  const width = Math.max(...groups.map((g) => g.subjects[0].credit));
  const full = groups.filter((g) => g.subjects[0].credit === width);
  const small = groups.filter((g) => !full.includes(g));
  let arts = fixed.filter((s) => s.cross);
  if (!arts.length && classes) {
    const half = fixed.filter((s) => s.explicit * 2 === classes && /음악|미술/.test(s.name));
    if (half.length === 2 && half.some((s) => /음악/.test(s.name)) && half.some((s) => /미술/.test(s.name))) arts = half;
  }
  const regular = fixed.filter((s) => !arts.includes(s));
  const mixed=!free&&require('./mixed-mobile').recommend(groups,arts,regular,links,info,weekly,enforceBase,roster);
  if(mixed)return mixed;
  const pair = arts.length === 2 && arts[0].credit === arts[1].credit && !small.length;
  if (free && !pair) return null;
  if (!pair && (arts.length || !small.length || new Set(small.map((g) => g.subjects[0].credit)).size !== 1)) return null;
  const repeat = pair ? 1 : small.reduce((a, g) => a + g.min, 0);
  const unit = width - (pair ? arts[0].credit : small[0].subjects[0].credit);
  const pe = regular.find((s) => s.credit === unit * repeat && /체육/.test(s.name)) ??
    regular.find((s) => s.credit === unit * repeat);
  if (!pe || unit <= 0 || !repeat) return null;
  const extras = regular.filter((s) => s !== pe);
  const blocks = full.reduce((a, g) => a + g.min, 0) + repeat + free;
  const total = blocks * width;
  const budget = weekly - cca - extras.reduce((a, s) => a + s.periods, 0);
  const group = (sem % 2 + 1) + '학기 통합 이동반';
  const out = { ...info, budget, required: weekly - cca - budget, names: [group], mobile: true,
    picks: [], rejected: [], missing: [], notes: [], links };
  const fail = (message) => ({ ...out, message });
  if (links?.some((l) => l.name === group)) return fail('수강신청의 묶음 이름이 통합 이동반 이름과 같아요. 묶음 이름을 바꿔 주세요.');
  if (groups.some((g) => g.min > g.subjects.length || (g.credits != null && g.min * g.subjects[0].credit !== g.credits)))
    return fail('선택 그룹의 과목 수와 학점 합을 확인해 주세요.');
  if (total > budget) return fail('통합 이동반에 ' + total + '교시가 필요해 ' + (total - budget) + '교시가 부족해요.');
  for (const s of extras) if (s.teachers != null && s.classes && s.classes * s.credit > (weekly - cca - total) * s.teachers)
    return fail(s.name + ' 교사 수가 통합 타임 외 시간에 수업을 맡기에 부족해요.');
  const n = pe.classes ?? classes;
  if (!n) return fail('학교 지정 이동반의 개설반수 또는 학급 수를 입력해 주세요.');
  if (pair && n % 2) return fail('교차 과목을 절반씩 나누려면 짝수 개의 이동반이 필요해요.');
  const id = 1000000 + sem * 10;
  const required = [{ ...pe, id, classes: n }, ...arts.map((s, side) => ({ ...s, id: id + 1 + side, side, classes: s.explicit ?? n / 2 }))];
  if (pair && required.slice(1).some((s) => s.classes !== n / 2)) return fail('교차 과목은 각각 ' + n / 2 + '분반으로 입력해 주세요.');
  const subjects = groups.flatMap((g) => g.subjects);
  const all = [...subjects, ...required];
  if (new Set(all.map((s) => norm(s.name))).size !== all.length) return fail('통합할 과목 이름이 겹쳐요. 과목명을 확인해 주세요.');
  const m = { sem, blocks, width, unit, repeat, required, sources: links?.map((l) => l.name) ?? [], ...(info.swap === false ? { swap: false } : {}),
    base: enforceBase ? classes : null, specs: all.map(({ name, credit, teachers, classes }) => ({ name, credit, teachers, classes })) };
  const rows = rotation(m, n);
  const assigned = required.map((s, i) => i === 0 ? rows.map((r) => ({ times: r.right })) :
    rows.slice((i - 1) * n / 2, i * n / 2).map((r) => ({ times: r.left })));
  let tight = null;
  for (const [i, s] of all.entries()) {
    if (s.teachers === 0) return fail(s.name + ' 교사 수가 0명이에요.');
    if (!s.classes || s.teachers == null) continue;
    const ratio = i < subjects.length ? blocks * s.teachers / s.classes :
      s.teachers / Math.max(...assigned[i - subjects.length].flatMap((x) => x.times.map((t) =>
        assigned[i - subjects.length].filter((y) => clash({ times: [t] }, y)).length)));
    if (i < subjects.length && ratio < 1 && s.credit > width / 2) return fail(s.name + ' 분반을 열 교사가 부족해요.');
    if (!tight || ratio < tight.ratio) tight = { name: s.name, ratio };
  }
  for (const [i, s] of required.entries()) {
    const error = teacherError(s.name, s.teachers, assigned[i]) ?? teacherError(s.name, s.together, assigned[i], '동시 수업 ' + s.together + '반');
    if (error) return fail(error);
  }
  if (enforceBase && all.every((s) => s.classes) && all.reduce((a, s) => a + s.credit * s.classes, 0) < classes * total)
    return fail('전체 분반 시수가 기준반 수 × 통합 이동반 교시보다 적어요.');
  if (all.some((s) => !s.classes || s.teachers == null)) out.notes.push('교사 수 또는 개설반수가 비어 있는 과목은 해당 조건을 확인하지 못했어요.');
  if (enforceBase) out.notes.push('타임별 기준반 수는 실제 분반을 배치할 때 교시마다 확인해요.');
  if (links) {
    out.students = roster.length;
    out.blocked = roster.filter((s) => groups.some((g, i) => links[i].actual.get(s.student_no)?.length !== g.min)).length;
  }
  const layout = Array.from({ length: blocks }, () => ({ width, split: true, parts: [width - unit, unit] }));
  out.studentLoad = '학생 1명 기준 · ' + width + '학점 선택 ' + (blocks - repeat - free) + '타임 + (' +
    (width - unit) + '+' + unit + ') ' + repeat + '타임' + (free ? ' + 공강 ' + free + '타임' : '') + ' = 주 ' + total + '교시';
  m.studentLoad = out.studentLoad;
  const label = JSON.stringify([m, layout]);
  const pattern = pair ? arts.map((a) => a.name + ' ' + a.credit + ' + ' + pe.name + ' ' + unit).join(' 또는 ') :
    (width - unit) + '학점 선택 + ' + pe.name + ' ' + unit + '교시를 ' + repeat + '회';
  out.notes.push(pair ? '교차 과목은 학번순으로 번갈아 나눠 배정하고 다음 학기에는 순서를 바꿔요.' :
    pe.name + '은 같은 분반으로 주 ' + repeat + '회 들어요.');
  const gap = free * width;
  out.picks.push({ rank: 'A', method: free ? '통합 이동반 + 공강 타임' : '통합 이동반', groups: [{ blocks: layout, label }], total, tight,
    students: out.blocked ?? null, periods: weekly - cca - total, gap: { min: gap, max: gap, avg: gap },
    reason: pattern + '. 학생마다 묶어 듣는 타임이 달라질 수 있어요.', count: 0 });
  out.preview = rows.map((row, i) => ({ course: pair ? arts[i < n / 2 ? 0 : 1].name : '선택', left: timeText({ times: row.left }),
    right: timeText({ times: row.right }) }));
  out.pe = pe.name;
  out.staff = required.map((s) => ({ name: s.name, teachers: s.teachers, classes: s.classes, hours: s.credit * s.classes }));
  out.update = { group, mobile: m, pick: blocks - free + 1, blocks, layout, credits: all.map((s) => [s.name, s.credit]) };
  return out;
}

function validate(bg, subjects, sections) {
  const m = bg.mobile;
  for (const s of subjects) {
    const spec = m.specs.find((a) => norm(a.name) === norm(s.name));
    if (!spec) throw new Error(s.name + '의 학점을 확인할 수 없어요. 타임 추천을 다시 적용해 주세요.');
    const error = teacherError(s.name, spec.teachers, sections.filter((x) => x.subject_id === s.id));
    if (error) throw new Error(error);
  }
  if (m.base) for (let block = 1; block <= m.blocks; block++) for (let p = 0; p < (bg.layout?.[block-1]?.width??m.width); p++) {
    const n = sections.filter((x) => x.times.some((t) => t.block === block && t.start <= p && p < t.end)).length;
    if (n < m.base) throw new Error(nameOf(block) + '타임 ' + (p + 1) + '교시의 이동반이 ' + n + '개로 기준반 ' + m.base + '개보다 적어요.');
  }
}

// 2+2 타임: 학생은 체육과 음악·미술 중 하나를 같은 타임 앞뒤로 듣고, 남은 타임마다 4학점 과목 하나를 듣는다.
// 그 한 쌍(rotation의 한 행: 예술 k반 + 체육 k반)을 '타임 하나를 다 쓰는 분반'으로 바꾸면 일반 선택 묶음과 같은 문제가 된다.
// 4학점 분반은 그대로 두고, 쌍 분반(art·pe로 원래 분반을 가리킴)과 바꾼 신청 목록을 돌려준다. 쌍이 어긋나 있으면 null
function pairs(m, sections, picks) {
  const [pe, ...arts] = m.required;
  const peRows = sections.filter((x) => x.subject_id === pe.id);
  const pair = new Map(arts.map((a) => [a.id, 'pair' + a.id]));
  const out = sections.filter((x) => !m.required.some((a) => a.id === x.subject_id));
  for (const a of arts) for (const [i, art] of sections.filter((x) => x.subject_id === a.id).entries()) {
    const k = a.side * peRows.length / 2 + i, sport = peRows[k];
    if (!sport || art.block == null || sport.block !== art.block || clash(art, sport)) return null;
    out.push({ id: 'pair' + k, subject_id: pair.get(a.id), block: art.block, pinned: true, art, pe: sport,
      max_size: Math.min(art.max_size ?? Infinity, sport.max_size ?? Infinity) });
  }
  return { sections: out, picks: new Map([...picks].map(([no, list]) => [no, list.filter((id) => id !== pe.id).map((id) => pair.get(id) ?? id)])) };
}

// 같이 고른 과목을 서로 다른 타임으로 떼어 놓는 다듬기(placeAnneal)를 일반 선택 묶음과 똑같이 쓴다
function untangle(m, subjects, sections, picks, random) {
  const r = pairs(m, sections, picks);
  if (!r) return;
  const every = Array.from({ length: m.blocks }, (_, i) => ({ block: i + 1 }));
  const teachers = new Map(subjects.map((s) => [s.id, m.specs.find((a) => norm(a.name) === norm(s.name))?.teachers ?? Infinity]));
  placeAnneal({ sections: r.sections, choices: new Map(r.sections.map((x) => [x.subject_id, every])), picks: r.picks,
    blocks: m.blocks, minimum: m.base ?? 0, teachers, random });
  for (const x of r.sections) if (!x.pinned) x.times = [{ block: x.block, start: 0, end: m.width }];
}

function place(bg, subjects, sections, picks=new Map(), random) {
  if(bg.mobile.mixed){
    const copy=sections.map(x=>({...x}));
    require('./mixed-mobile').place(bg,subjects,copy,picks);
    validate(bg,subjects,copy);
    copy.forEach((x,i)=>{Object.assign(sections[i],x);delete sections[i].half});
    return;
  }
  const m = bg.mobile;
  const rows = rotation(m, m.required[0].classes);
  const small = rows.flatMap((r) => r.left);
  const fullLoad = Array(m.blocks).fill(0);
  for (const t of small) fullLoad[t.block - 1]++;
  const smallLoad = small.map(() => 0);
  const set = (x, list) => {
    x.times = list;
    x.block = list[0].block;
    delete x.half;
  };
  for (const s of subjects) {
    const mine = sections.filter((x) => x.subject_id === s.id);
    const required = m.required.find((a) => a.id === s.id);
    const spec = m.specs.find((a) => norm(a.name) === norm(s.name));
    if (!spec) throw new Error(s.name + '의 학점을 다시 확인해 주세요.');
    if (required) {
      if (mine.length !== required.classes) throw new Error(s.name + ' 분반 수를 먼저 저장해 주세요.');
      mine.forEach((x, i) => set(x, required.side == null ? rows[i].right : rows[required.side * rows.length / 2 + i].left));
      continue;
    }
    const wide = spec.credit === m.width;
    const choices = wide ? fullLoad.map((_, i) => ({ block: i + 1, start: 0, end: m.width })) : small;
    const load = wide ? fullLoad : smallLoad;
    const placed = [];
    for (const x of mine) {
      // 자리가 비슷하면 random으로 골라, 여러 번 편성할 때 매번 다른 배치에서 출발한다
      const options = choices.map((t, i) => ({ t, i, n: placed.filter((y) => clash(y, { times: [t] })).length, r: random ? random() : i }))
        .filter((o) => o.n < (spec.teachers ?? Infinity))
        .sort((a, b) => a.n - b.n || load[a.i] - load[b.i] || a.r - b.r);
      if (!options.length) throw new Error(s.name + ' 교사 수로 모든 분반을 열 수 없어요.');
      const best = options[0];
      set(x, [best.t]);
      load[best.i]++;
      placed.push(x);
    }
  }
  // 연간 4학기 편성(annualFour)은 과목마다 분반을 다른 타임에 두는 자기 규칙이 있어 따로 둔다
  if (picks.size && twoPlusTwo(m) && !m.annualFour) untangle(m, subjects, sections, picks, random);
  validate(bg, subjects, sections);
}
// 체육 + 교차 예술 두 과목(2+2)인 구성.
// shortcut: 3+1 묶기(작은 선택과목이 앞칸을 나눠 씀)는 이 축소가 안 맞아 다듬지 않음, 그런 학교에서 미배정이 나오면 같은 방식으로 확장
const twoPlusTwo = (m) => m.required.length === 3 && m.repeat === 1 && m.required.slice(1).every((a) => a.side != null);

function release(doc, bg) {
  const ids = new Set(view(doc).subject.filter((s) => s.group === bg.group).map((s) => s.id));
  const generated = new Set(bg.mobile.required.map((s) => s.id));
  doc.section = doc.section.filter((x) => !generated.has(x.subject_id));
  for (const x of doc.section) if (ids.has(x.subject_id)) {
    x.block = null;
    x.pinned = false;
    delete x.times;
  }
  doc.assignment = doc.assignment.filter((x) => !generated.has(x.subject_id));
  for (const x of doc.assignment) if (ids.has(x.subject_id)) Object.assign(x, { section_id: null, recheck: true, manual: false });
  if (doc.assignment.every((x) => ids.has(x.subject_id))) doc.assignment = [];
  doc.block_group = doc.block_group.filter((x) => x !== bg);
  for (const group of bg.mobile.sources) {
    const s = doc.subject.find((a) => a.group === group);
    if (s) doc.block_group.push({ group, pick: s.pick, blocks: s.pick || 1 });
  }
}

module.exports = { recommend, view, rotation, times, clash, teacherError, timeText, norm, place, validate, release, pairs, twoPlusTwo };

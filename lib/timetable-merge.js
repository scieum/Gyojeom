// 학년별 작업 파일(학년도·학년마다 하나)에서 만든 시간표 입력을 학교 전체 입력 하나로 합친다.
// 같은 이름 = 같은 교사. 여러 학년을 맡는 교사가 학년 사이에서 겹치지 않게 하려고 한 번에 계산한다.
// inputs: [{ grade, input: { days, periods, teachers, lessons, fixed?, rooms? } }]
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uniq = (list) => [...new Map(list.map((x) => [JSON.stringify(x), x])).values()];

function merge(inputs) {
  const problems = [];
  const first = inputs[0]?.input;
  if (!first) return { input: null, problems: ['합칠 학년이 없어요.'] };
  const byName = new Map();
  const lessons = [], fixed = [], rooms = {};
  for (const { grade, input } of inputs) {
    if (!same(input.periods, first.periods)) problems.push(`${grade}학년 교시 수가 다른 학년과 달라요. ${inputs[0].grade}학년 것을 써요.`);
    const idToName = new Map();
    for (const t of input.teachers) {
      idToName.set(t.id, t.name);
      const m = byName.get(t.name);
      if (!m) { byName.set(t.name, { ...t, id: t.name }); continue; }
      if (t.standard != null && m.standard != null && t.standard !== m.standard) {
        problems.push(`${t.name} 교사의 기준 시수가 학년마다 달라요(${m.standard}·${t.standard}). 큰 값 ${Math.max(m.standard, t.standard)}시간으로 봐요.`);
      }
      m.standard = Math.max(m.standard ?? -Infinity, t.standard ?? -Infinity);
      if (m.standard === -Infinity) m.standard = undefined;
      m.off = uniq([...(m.off ?? []), ...(t.off ?? [])]);
      m.avoid = uniq([...(m.avoid ?? []), ...(t.avoid ?? [])]);
      m.childcare ??= t.childcare;
      for (const k of ['maxPerDay', 'maxRun']) if (t[k] != null) m[k] = Math.min(m[k] ?? Infinity, t[k]);
      m.dept ??= t.dept;
      m.major ??= t.major;
    }
    // 학급 이름에 학년이 없으면(예: 'A타임') 학년을 붙여 다른 학년과 섞이지 않게 한다.
    const g = (id) => (String(id).startsWith(grade + '-') ? id : `${grade}:${id}`);
    for (const l of input.lessons) {
      lessons.push({ ...l, id: `${grade}:${l.id}`, teachers: l.teachers.map((id) => idToName.get(id) ?? id), groups: l.groups.map(g) });
    }
    // 학급을 적지 않은 공통 칸은 그 학년 학급에만 건다 (합친 뒤 다른 학년까지 막지 않게).
    const own = [...new Set(input.lessons.flatMap((l) => l.groups))];
    fixed.push(...(input.fixed ?? []).map((f) => ({ ...f, groups: (f.groups ?? own).map(g) })));
    for (const [name, count] of Object.entries(input.rooms ?? {})) {
      const m = rooms[name];
      if (m != null && m !== count) problems.push(`${name} 수가 학년마다 달라요(${m}·${count}). 큰 값으로 봐요.`);
      rooms[name] = Math.max(m ?? 0, count);
    }
  }
  const input = { ...first, teachers: [...byName.values()], lessons };
  if (fixed.length) input.fixed = uniq(fixed);
  if (Object.keys(rooms).length) input.rooms = rooms;
  return { input, problems };
}

module.exports = { merge };

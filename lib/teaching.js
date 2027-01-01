// 교과 담당 표의 '교사마다 분반 몇 개'를 실제 분반에 붙인다 (decisions 31·33).
// 고정반 수업은 담임이 자기 반을 먼저 맡고, 남은 분반은 교사 순서대로 앞에서부터 붙인다.
// subjects: [{ id, name, dept, fixed, sections: ['2-1', …], takes: { 교사id: 분반 수 } }]
// homerooms: { '2-1': 교사id }
// 받침이 있으면 앞 조사, 없으면 뒤 조사. 한글로 끝나지 않으면 둘 다 적는다.
function josa(word, a, b) {
  const c = word.charCodeAt(word.length - 1) - 0xAC00;
  return word + (c < 0 || c > 11171 ? a + '(' + b + ')' : c % 28 ? a : b);
}

function assign({ teachers, subjects, homerooms = {}, allocations = {} }) {
  const byId = new Map(teachers.map((t) => [t.id, t]));
  const name = (id) => byId.get(id)?.name ?? id;
  const sections = [], problems = [];
  for (const s of subjects) {
    if (s.sections.length && s.sections.every(cls => allocations[s.id + '|' + cls])) continue;
    const left = new Map();
    for (const [id, n] of Object.entries(s.takes ?? {})) {
      if (!(n > 0)) continue;
      const t = byId.get(id);
      if (!t) { problems.push(`${s.name}: 등록되지 않은 교사(${id})예요.`); continue; }
      if (t.dept && s.dept && t.dept !== s.dept) {
        problems.push(`${t.name} 교사는 ${t.dept} 담당이라 ${josa(s.name, '을', '를')} 맡을 수 없어요.`);
        continue;
      }
      left.set(id, n);
    }
    const total = [...left.values()].reduce((a, b) => a + b, 0);
    const count = s.sections.length || s.planned || 0; // 분반 만들기 전이면 편제표 개설반수로 센다
    if (total > count) problems.push(`${josa(s.name, '은', '는')} 분반이 ${count}개인데 ${total}개를 나눴어요.`);
    const owner = s.sections.map(() => null);
    if (s.fixed) s.sections.forEach((cls, i) => {
      const id = homerooms[cls];
      if (left.get(id) > 0) { owner[i] = id; left.set(id, left.get(id) - 1); }
    });
    for (const [id, n] of left) {
      for (let i = 0, k = n; k > 0 && i < owner.length; i++) if (owner[i] == null) { owner[i] = id; k--; }
    }
    s.sections.forEach((section, i) => { if (owner[i]) sections.push({ subject: s.id, section, teacher: owner[i] }); });
    const rest = owner.filter((x) => x == null).length;
    if (rest) problems.push(`${s.name} ${rest}개 분반은 맡을 교사가 없어요.`);
  }
  for (const [cls, id] of Object.entries(homerooms)) {
    if (id && !sections.some((x) => x.teacher === id && x.section === cls && !allocations[x.subject+'|'+cls])
        && !subjects.some(s => s.sections.includes(cls) && allocations[s.id+'|'+cls]?.[id] > 0))
      problems.push(`${cls}반 담임 ${name(id)} 교사가 ${cls}반 수업을 맡지 않아요. ${cls}반 과목을 하나 이상 맡겨 주세요.`);
  }
  return { sections, problems };
}

// 교사 수로 자동 채우기 (사용자 2026-12-29): 분반 하나하나를 시수가 큰 것부터, 지금까지 시수가 가장 적은 교사에게 준다.
// 교사끼리 시수 차이는 분반 하나 시수 이하로 줄어든다.
// 세부 전공 (사용자 2026-12-31): 전공 과목(major 있는 과목)을 먼저, 같은 전공 교사에게 평균 시수까지 준다.
// 넘치는 분반과 공통 과목은 시수가 가장 적은 교사에게 간다.
// subjects: [{ id, hours, count(분반 수), major? }], teacherIds: [교사id], majors: { 교사id: 전공 } → takes { 과목id: { 교사id: 분반 수 } }
function autoFill(teacherIds, subjects, majors = {}, grades = [], allocations = {}) {
  // 같은 교시에 실제로 겹치는 이동반만 묶는다. 반 타임·여러 타임에 걸친 분반도 각 교시로 확인한다.
  const sections = new Map(), slots = new Map();
  for (const g of grades) {
    for (const s of g.subjects) if (!s.fixed) sections.set(s.key, s.sections);
    for (const b of g.blocks) for (const ids of b.parts) {
      const busy = new Set();
      for (const id of ids) {
        if (!slots.has(id)) slots.set(id, []);
        slots.get(id).push(busy);
      }
    }
  }
  const load = new Map(teacherIds.map((id) => [id, 0]));
  // 모든 반의 시수를 따로 지정한 과목은 유지하고 그 시수부터 합산한다.
  const byKey = new Map(grades.flatMap(g => g.subjects.map(s => [s.key, s])));
  subjects = subjects.filter(s => {
    const keys = byKey.get(s.id)?.sections.map(cls => s.id + '|' + cls);
    if (!keys?.length || !keys.every(key => allocations[key])) return true;
    for (const [i,key] of keys.entries()) {
      const times = slots.get(sections.get(s.id)?.[i]);
      let start = 0;
      for (const [id, h] of Object.entries(allocations[key])) {
        if (load.has(id)) load.set(id, load.get(id) + h);
        for (const busy of times?.slice(start,start+h) ?? []) busy.add(id);
        start += h;
      }
    }
    return false;
  });
  const takes = Object.fromEntries(subjects.map((s) => [s.id, {}]));
  const target = subjects.reduce((a, s) => a + s.count * s.hours, [...load.values()].reduce((a,b)=>a+b,0)) / teacherIds.length;
  const least = (ids) => ids.reduce((best, t) => (load.get(t) < load.get(best) ? t : best));
  const has = new Set(Object.values(majors)); // 그 전공 교사가 있는 과목만 먼저. 전공을 안 정하면 예전 순서 그대로
  const first = (s) => has.has(s.major);
  const units = subjects.flatMap((s) => Array.from({ length: s.count }, (_, i) => ({ ...s, section: sections.get(s.id)?.[i] }))).sort((a, b) => first(b) - first(a) || b.hours - a.hours);
  for (const s of units) {
    const times = slots.get(s.section) ?? [];
    const free = times.length ? teacherIds.filter(t => times.every(busy => !busy.has(t))) : teacherIds;
    const pool = free.length ? free : teacherIds; // 인원이 부족해도 누락하지 않고 기존 겹침 검사에서 알린다.
    const own = s.major ? pool.filter((t) => majors[t] === s.major && load.get(t) + s.hours <= target) : [];
    const id = least(own.length ? own : pool);
    for (const busy of times) busy.add(id);
    takes[s.id][id] = (takes[s.id][id] ?? 0) + 1;
    load.set(id, load.get(id) + s.hours);
  }
  return takes;
}

module.exports = { assign, autoFill };

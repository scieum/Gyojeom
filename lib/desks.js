// 책걸상 필요 수 (사용자 결정 2026-12-31)
// 일반 교실: 그 학년 모든 분반 중 가장 많은 인원. 그보다 반(고정반) 인원이 많으면 반 인원
// 특별실: 그 실을 쓰는 분반 중 가장 큰 인원 (학교 지정 과목은 반 전체가 가므로 그 학년 가장 큰 반 인원)
// docs: 학년 → 작업 문서, year: 시간표 연도 자료(rooms 특별실 수, roomOf '학년:과목' → 특별실), classCounts: 학년별 학급 수
const view = require('./mobile-view');

function desks({ docs = {}, year = null, classCounts = [] } = {}) {
  const roomOf = year?.roomOf ?? {}, roomCount = year?.rooms ?? {};
  const classes = [], special = new Map();
  // uses: 과목·학년마다 가장 큰 인원 (운영 관리에서 학년별로 거르려고 학년을 함께 둔다)
  const use = (room, label, n, grade) => {
    const r = special.get(room) ?? { need: 0, uses: new Map() };
    r.need = Math.max(r.need, n);
    r.uses.set(label, { grade, n: Math.max(r.uses.get(label)?.n ?? 0, n) });
    special.set(room, r);
  };
  for (const g of [1, 2, 3]) {
    if (!docs[g]) continue;
    const d = view(docs[g]);
    // 진급반을 연결했으면 새 반, 아니면 이 학년 학번(예: 30215 → 2반)의 반
    const size = new Map();
    for (const s of d.student) {
      const no = String(s.student_no), c = Number(s.new_class) || (no[0] === String(g) && /^\d{4,5}$/.test(no) ? Number(no.slice(1, -2)) : 0);
      if (c) size.set(c, (size.get(c) ?? 0) + 1);
    }
    const count = new Map();
    for (const a of d.assignment) if (a.section_id != null) count.set(a.section_id, (count.get(a.section_id) ?? 0) + 1);
    let mobile = 0;
    for (const x of d.section) {
      const sub = d.subject.find((s) => s.id === x.subject_id);
      if (!sub) continue;
      const n = count.get(x.id) ?? 0, room = roomOf[g + ':' + sub.name];
      if (room) use(room, `${sub.name} (${g}학년 분반)`, n, g);
      mobile = Math.max(mobile, n);
    }
    const n = Number(classCounts[g - 1]) || Math.max(0, ...size.keys());
    for (let c = 1; c <= n; c++) {
      const students = size.get(c) ?? 0;
      classes.push({ grade: g, cls: c, name: `${g}-${c}`, students, mobile, need: Math.max(students, mobile) });
    }
    // 분반이 없는 과목(학교 지정)이 특별실을 쓰면 반 전체가 간다
    const biggest = Math.max(0, ...size.values());
    for (const [key, room] of Object.entries(roomOf)) {
      if (!room || !key.startsWith(g + ':')) continue;
      const name = key.slice(String(g).length + 1);
      if (d.subject.some((s) => s.name === name && d.section.some((x) => x.subject_id === s.id))) continue;
      use(room, `${name} (${g}학년 반)`, biggest, g);
    }
  }
  for (const name of Object.keys(roomCount)) if (!special.has(name)) special.set(name, { need: 0, uses: new Map() });
  const rooms = [...special].map(([name, r]) => ({ name, count: Number(roomCount[name]) || 1, need: r.need, uses: [...r.uses].map(([l, u]) => ({ text: `${l} ${u.n}명`, grade: u.grade, n: u.n })) }));
  // 고사실 이름으로 찾기: 교실 '3-1', 특별실 '음악실' 또는 여러 실이면 '과학실 1'
  const byRoom = {};
  for (const c of classes) byRoom[c.name] = c.need;
  for (const r of rooms) if (r.need) {
    if (r.count === 1) byRoom[r.name] = r.need;
    else for (let i = 1; i <= r.count; i++) byRoom[`${r.name} ${i}`] = r.need;
  }
  const total = classes.reduce((a, c) => a + c.need, 0) + rooms.reduce((a, r) => a + r.need * r.count, 0);
  return { classes, rooms, byRoom, total };
}

module.exports = { desks };

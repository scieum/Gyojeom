// 이동반 편성 다듬기: 조금씩 바꿔 보고 나아지면 받아들이되, 초반에는 조금 나빠져도 가끔 받아들여 막다른 길을 피한다.
// 1) placeAnneal: 분반을 타임에 놓는 자리를 바꿔 시간이 겹쳐 못 듣는 학생을 줄인다.
// 2) repairStudents: 정원이 넘친 칸의 학생을 그 학생이 들을 수 있는 다른 타임 조합으로 옮긴다.
// 어느 분반 배치에서 정원 안에 다 들어가는지는 배치마다 다르므로, 여러 배치를 빠르게 시도하는 쪽(block-search)이 함께 쓴다.

const seeded = (seed) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// 고른 과목(번호 목록)을 서로 다른 타임에 넣을 때 못 넣는 과목 수. mask[s] = 과목 s의 분반이 있는 타임(비트)
function missing(list, mask) {
  const used = new Int32Array(32).fill(-1); // 타임 → list 안 위치
  const tryPut = (i, seen) => {
    for (let m = mask[list[i]], b = 0; m; b++, m >>>= 1) {
      if (!(m & 1) || seen[b]) continue;
      seen[b] = 1;
      if (used[b] < 0 || tryPut(used[b], seen)) { used[b] = i; return true; }
    }
    return false;
  };
  let out = 0;
  for (let i = 0; i < list.length; i++) if (!tryPut(i, new Uint8Array(32))) out++;
  return out;
}

// 고른 과목을 서로 다른 타임에 넣는 방법을 모두 셀 때, 과목이 타임 b에 들어가는 방법의 비율.
// 앞에서부터 센 표(f)와 뒤에서부터 센 표(g)를 곱해, 방법을 하나하나 늘어놓지 않고 구한다. 방법이 없으면 null
function spread(list, mask) {
  const k = list.length;
  const f = [new Map([[0, 1]])];
  for (let i = 0; i < k; i++) {
    const next = new Map();
    for (const [used, v] of f[i]) for (let m = mask[list[i]] & ~used; m; m &= m - 1) {
      const bit = m & -m;
      next.set(used | bit, (next.get(used | bit) ?? 0) + v);
    }
    if (next.size > 20000) return null; // 타임이 아주 많으면 어림하지 않는다
    f.push(next);
  }
  const g = Array(k + 1);
  g[k] = new Map([...f[k].keys()].map((used) => [used, 1]));
  for (let i = k - 1; i >= 0; i--) {
    g[i] = new Map();
    for (const used of f[i].keys()) {
      let v = 0;
      for (let m = mask[list[i]] & ~used; m; m &= m - 1) v += g[i + 1].get(used | (m & -m)) ?? 0;
      if (v) g[i].set(used, v);
    }
  }
  const ways = g[0].get(0) ?? 0;
  if (!ways) return null;
  const out = [];
  for (let i = 0; i < k; i++) {
    const at = new Map();
    for (const [used, v] of f[i]) for (let m = mask[list[i]] & ~used; m; m &= m - 1) {
      const bit = m & -m, w = v * (g[i + 1].get(used | bit) ?? 0);
      if (w) at.set(bit, (at.get(bit) ?? 0) + w);
    }
    for (const [bit, w] of at) out.push([list[i], 32 - Math.clz32(bit), w / ways]); // 비트 0 → 1타임
  }
  return out;
}

// sections: 이 묶음 분반(block은 1부터), choices: 과목 id → 놓을 수 있는 타임 목록, picks: 학번 → 과목 id 목록.
// 고정 분반은 옮기지 않고, 타임마다 분반 minimum개 이상을 지킨다. 남은 막힌 학생 수를 돌려준다.
// 1단계: 시간이 겹쳐 못 듣는 학생을 0명으로. 2단계(정원이 있을 때): 겹침 0을 지키면서 정원이 넘칠 것 같은 칸을 줄인다.
// teachers: 과목 id → 한 타임에 놓을 수 있는 그 과목 분반 수 (교사 수). 없으면 제한 없음
function placeAnneal({ sections, choices, picks, blocks, minimum = 0, teachers = new Map(), iterations = 40000, patience = 20000, random = Math.random }) {
  const index = new Map([...new Set(sections.map((x) => x.subject_id))].map((id, i) => [id, i]));
  const combos = new Map();
  for (const list of picks.values()) {
    const ids = list.filter((id) => index.has(id)).map((id) => index.get(id));
    const key = ids.join();
    if (!combos.has(key)) combos.set(key, { ids, weight: 0, miss: 0, share: [] });
    combos.get(key).weight++;
  }
  const rows = [...combos.values()];
  const bySubject = Array.from({ length: index.size }, () => []);
  rows.forEach((r) => r.ids.forEach((s) => bySubject[s].push(r)));
  const n = Array.from({ length: index.size }, () => Array(blocks + 1).fill(0));
  const mask = Array(index.size).fill(0);
  const count = Array(blocks + 1).fill(0);
  const refresh = (s) => { mask[s] = 0; for (let b = 1; b <= blocks; b++) if (n[s][b]) mask[s] |= 1 << (b - 1); };
  // 비용: 막힌 학생 한 명에 10, 못 넣는 과목 하나에 10, 같은 과목 분반이 한 타임에 몰리면 1 (분반이 퍼질수록 학생이 고를 조합이 많다)
  const crowd = (s) => n[s].reduce((a, k) => a + Math.max(0, k - 1), 0);
  let cost = 0, stuck = 0;
  const score = (r, sign) => { cost += sign * (r.miss ? 10 + 10 * r.miss : 0) * r.weight; if (r.miss) stuck += sign * r.weight; };
  // 정원 어림: 학생이 가능한 타임 조합에 고르게 나뉜다고 치고 (과목, 타임) 칸의 예상 인원을 센다 (2단계에서만)
  const cap = Array(index.size).fill(0), many = Array(index.size).fill(0);
  for (const x of sections) { const s = index.get(x.subject_id); cap[s] += x.max_size ?? Infinity; many[s]++; }
  for (let s = 0; s < index.size; s++) cap[s] /= many[s]; // 분반 하나의 평균 정원
  const expect = Array.from({ length: index.size }, () => Array(blocks + 1).fill(0));
  const share = (r, sign) => {
    if (sign > 0) r.share = (spread(r.ids, mask) ?? []).map(([s, b, v]) => [s, b, v * r.weight]);
    for (const [s, b, v] of r.share) expect[s][b] += sign * v;
  };
  const excess = () => {
    let e = 0;
    for (let s = 0; s < index.size; s++) if (Number.isFinite(cap[s])) for (let b = 1; b <= blocks; b++) e += Math.max(0, expect[s][b] - n[s][b] * cap[s]);
    return e;
  };
  const reset = (shares) => { // 지금 배치로 모든 값을 다시 센다
    for (const row of n) row.fill(0);
    count.fill(0);
    for (const x of sections) { n[index.get(x.subject_id)][x.block]++; count[x.block]++; }
    for (let s = 0; s < index.size; s++) refresh(s);
    cost = 0; stuck = 0;
    for (let s = 0; s < index.size; s++) cost += crowd(s);
    for (const r of rows) { r.miss = missing(r.ids, mask); score(r, 1); }
    for (const row of expect) row.fill(0);
    if (shares) for (const r of rows) share(r, 1);
  };
  reset(false);

  const free = sections.filter((x) => !x.pinned && choices.get(x.subject_id)?.length);
  const allowed = new Map(free.map((x) => [x, [...new Set(choices.get(x.subject_id).map((c) => c.block))]]));
  const room = (x, to) => n[index.get(x.subject_id)][to] < (teachers.get(x.subject_id) ?? Infinity);
  const touched = new Set(); // 열린 타임이 바뀐 과목
  const shift = (x, to) => {
    const s = index.get(x.subject_id), from = x.block, before = mask[s];
    cost -= crowd(s);
    n[s][from]--; n[s][to]++; count[from]--; count[to]++; x.block = to;
    cost += crowd(s);
    refresh(s);
    if (mask[s] === before) return; // 과목이 열린 타임이 그대로면 학생 쪽은 바뀌지 않는다
    touched.add(s);
    for (const r of bySubject[s]) { score(r, -1); r.miss = missing(r.ids, mask); score(r, 1); }
  };
  // 분반 하나를 옮기거나 두 분반을 맞바꾼다. 되돌리는 함수를 돌려준다 (못 하면 null)
  const move = () => {
    const x = free[Math.floor(random() * free.length)], from = x.block;
    if (random() < 0.5) { // 맞바꾸기: 타임별 분반 수는 그대로
      const y = free[Math.floor(random() * free.length)], to = y.block;
      if (to === from || !allowed.get(x).includes(to) || !allowed.get(y).includes(from)) return null;
      if (x.subject_id !== y.subject_id && (!room(x, to) || !room(y, from))) return null;
      shift(x, to); shift(y, from);
      return () => { shift(y, to); shift(x, from); };
    }
    const list = allowed.get(x), to = list[Math.floor(random() * list.length)];
    if (to === from || count[from] <= minimum || !room(x, to)) return null;
    shift(x, to);
    return () => shift(x, from);
  };
  const snapshot = () => sections.map((x) => x.block);
  let best = { stuck, blocks: snapshot() }, since = 0, heat = 3, again = 3;
  const cool = Math.pow(0.05 / heat, 1 / iterations);
  for (let it = 0; it < iterations && free.length && stuck > 0; it++, heat *= cool, since++) {
    if (since >= patience) { // 오래 막히면 가장 좋았던 배치로 돌아가 크게 흔들어 다시 찾는다
      if (!again--) break;
      sections.forEach((x, i) => { x.block = best.blocks[i]; });
      reset(false);
      heat = 1.5; since = 0;
    }
    const before = cost, undo = move();
    if (!undo) continue;
    const d = cost - before;
    if (d <= 0 || random() < Math.exp(-d / heat)) {
      if (stuck < best.stuck) { best = { stuck, blocks: snapshot() }; since = 0; }
    } else undo();
  }
  sections.forEach((x, i) => { x.block = best.blocks[i]; });
  if (!free.length || !cap.some(Number.isFinite)) return best.stuck;

  // 2단계: 막힌 학생 수를 늘리는 이동은 바로 버리고, 남은 이동만 예상 인원을 다시 세어 정원 어림 초과를 줄인다
  // (겹침을 다 못 없앴어도 돌린다. 안 그러면 정원 때문에 미배정이 크게 늘어난다)
  const limit = best.stuck;
  reset(true);
  const recount = () => {
    const list = new Set();
    for (const s of touched) for (const r of bySubject[s]) list.add(r);
    for (const r of list) { share(r, -1); share(r, 1); }
  };
  let over = excess(), top = { over, blocks: snapshot() };
  since = 0; heat = 1;
  const cool2 = Math.pow(0.02 / heat, 1 / iterations);
  for (let it = 0; it < iterations && over > 1e-6 && since < patience / 4; it++, heat *= cool2, since++) {
    touched.clear();
    const undo = move();
    if (!undo) continue;
    if (stuck > limit) { undo(); continue; }
    recount();
    const next = excess(), d = next - over;
    if (d <= 0 || random() < Math.exp(-d / heat)) {
      over = next;
      if (over < top.over - 1e-9) { top = { over, blocks: snapshot() }; since = 0; }
    } else { undo(); recount(); }
  }
  sections.forEach((x, i) => { x.block = top.blocks[i]; });
  return limit;
}

// placed: 학번 → Map(과목 → 분반), load: 분반 id → 인원. 고른 과목을 모두 다른 타임에 넣을 수 있는 학생만 다시 짠다.
// 넘친 칸의 학생을 다른 타임 조합으로 옮기고, 넘침이 없으면 같은 과목 분반 인원을 고르게 맞춘다.
// 오래 나아지지 않으면(patience) 그 배치는 포기한다.
function repairStudents({ picks, bySubject, placed, load, iterations = 60000, patience = 20000, random = seeded(7) }) {
  const cells = new Map(); // 과목 id → (타임 → 칸)
  const all = [];
  for (const [s, list] of bySubject) for (const x of list) {
    if (!cells.has(s)) cells.set(s, new Map());
    let c = cells.get(s).get(x.block);
    if (!c) { c = { s, b: x.block, sections: [], cap: 0, n: 0, mean: 0 }; cells.get(s).set(x.block, c); all.push(c); }
    c.sections.push(x);
    c.cap += x.max_size ?? Infinity;
  }
  const total = new Map();
  for (const list of picks.values()) for (const s of list) total.set(s, (total.get(s) ?? 0) + 1);
  for (const c of all) c.mean = c.sections.length * total.get(c.s) / bySubject.get(c.s).length;
  const over = (c) => Math.max(0, c.n - c.cap);
  const pen = (c) => over(c) * 1000 + (c.n - c.mean) ** 2 / c.sections.length;

  // 학생마다 가능한 타임 조합 (칸 목록으로). 같은 과목 조합은 한 번만 만든다
  const optionsOf = new Map();
  const options = (list) => {
    const key = list.join();
    if (optionsOf.has(key)) return optionsOf.get(key);
    const out = [], cur = [], used = new Set();
    const rows = list.map((s) => [...(cells.get(s)?.values() ?? [])]);
    const walk = (i) => {
      if (out.length >= 5000) return; // 고른 과목과 타임이 아주 많을 때 끝없이 늘지 않게
      if (i === list.length) { out.push(cur.slice()); return; }
      for (const c of rows[i]) if (!used.has(c.b)) { used.add(c.b); cur.push(c); walk(i + 1); cur.pop(); used.delete(c.b); }
    };
    walk(0);
    optionsOf.set(key, out);
    return out;
  };
  const people = [];
  for (const [no, list] of picks) {
    const opts = options(list);
    if (opts.length) people.push({ no, list, opts, cur: null });
  }
  if (!people.length) return;
  const mine = new Set(people.map((p) => p.no));
  for (const [no, m] of placed) if (!mine.has(no)) for (const [s, x] of m) cells.get(s).get(x.block).n++;
  const apply = (o, sign) => { for (const c of o) c.n += sign; };
  for (const p of people) { // 처음 자리: 가장 덜 넘치는 조합
    let low = Infinity;
    for (const o of p.opts) {
      apply(o, 1);
      const v = o.reduce((a, c) => a + over(c), 0);
      apply(o, -1);
      if (v < low) { low = v; p.cur = o; }
    }
    apply(p.cur, 1);
  }
  const change = (p, o) => {
    const touched = new Set([...p.cur, ...o]);
    let d = 0;
    for (const c of touched) d -= pen(c);
    apply(p.cur, -1); apply(o, 1);
    for (const c of touched) d += pen(c);
    apply(o, -1); apply(p.cur, 1);
    return d;
  };
  let excess = all.reduce((a, c) => a + over(c), 0), best = excess, plan = people.map((p) => p.cur), since = 0;
  for (let it = 0; it < iterations && since < patience; it++, since++) {
    const bad = excess ? all.filter((c) => over(c) > 0) : null;
    let p;
    if (bad) {
      const c = bad[Math.floor(random() * bad.length)];
      const who = people.filter((q) => q.cur.includes(c));
      p = who[Math.floor(random() * who.length)];
    } else p = people[Math.floor(random() * people.length)];
    let low = Infinity, cand = [];
    for (const o of p.opts) {
      if (o === p.cur) continue;
      const d = change(p, o);
      if (d < low) { low = d; cand = [o]; } else if (d === low) cand.push(o);
    }
    // 넘침이 있을 때는 같은 값이면 늘, 나빠져도 가끔 옮겨 갇히지 않게 한다. 넘침이 없으면 나아질 때만
    if (!cand.length || !(low < 0 || bad && (low === 0 || random() < 0.1))) continue;
    const o = cand[Math.floor(random() * cand.length)];
    const touched = new Set([...p.cur, ...o]);
    for (const c of touched) excess -= over(c);
    apply(p.cur, -1); apply(o, 1); p.cur = o;
    for (const c of touched) excess += over(c);
    if (excess < best || excess === 0) { if (excess < best) since = 0; best = excess; plan = people.map((q) => q.cur); }
  }
  people.forEach((p, i) => { apply(p.cur, -1); p.cur = plan[i]; apply(p.cur, 1); });
  // 타임 조합을 실제 분반으로: 칸 안에서는 덜 찬 분반부터, 정원이 차면 미배정
  for (const p of people) for (const x of placed.get(p.no).values()) load.set(x.id, load.get(x.id) - 1);
  for (const p of people) {
    const m = new Map();
    p.cur.forEach((c, k) => {
      const room = c.sections.filter((x) => x.max_size == null || load.get(x.id) < x.max_size)
        .sort((a, b) => load.get(a.id) - load.get(b.id) || a.id - b.id)[0];
      if (room) { m.set(p.list[k], room); load.set(room.id, load.get(room.id) + 1); }
    });
    placed.set(p.no, m);
  }
}

module.exports = { placeAnneal, repairStudents, seeded };

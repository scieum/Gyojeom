// 교사 조건을 지키며 수업을 요일·교시에 놓는다. AI 없이 계산만 한다 (decisions 29·32).
// 이동반 타임 하나는 수업 하나로 넣는다: groups = 그 학년 모든 학급, teachers = 그 타임의 모든 교사.
// day·period는 0부터 센다 (월=0, 1교시=0).
const DAY = '월화수목금토일';
const W = { hard: 1000, avoid: 3, day: 5, run: 4, spread: 2, first: 2, gap: 1, even: 2, room: 6, pair: 4 };
// 조건 탭의 규칙 세기: 꼭(hard)·되도록(soft)·끔(off). 넣지 않은 규칙은 예전과 같게 동작한다.
const STRENGTH = { rooms: 'hard', double: 'hard', avoid: 'soft', spread: 'soft', day: 'soft', first: 'soft' };
// 세기를 계산이 바로 쓰는 모양으로 바꾼다: 꼭 지킬 원하지 않는 시간은 안 되는 시간으로, 끈 규칙은 뺀다.
function prepare(input) {
  if (input.s) return input;
  const s = { ...STRENGTH, ...input.strength };
  const teachers = input.teachers.map((t) => {
    const x = { ...t };
    if (s.avoid === 'hard') x.off = [...(t.off ?? []), ...(t.avoid ?? [])];
    if (s.avoid !== 'soft') x.avoid = [];
    if (s.day === 'off') { delete x.maxPerDay; delete x.maxRun; }
    return x;
  });
  // 되도록 연강은 1시간씩 놓고 이어지지 않으면 벌점(pair), 끄면 그냥 1시간씩
  const lessons = input.lessons.map((l) => (!l.double || s.double === 'hard' ? l : { ...l, double: undefined, pair: s.double === 'soft' || undefined }));
  const rooms = input.rooms ?? {};
  return { ...input, s, teachers, lessons, rooms: s.rooms === 'hard' ? rooms : {}, softRooms: s.rooms === 'soft' ? rooms : {}, homeroomFirst: !!input.homeroomFirst && s.first !== 'off' };
}
const obj = (word) => {
  const c = word.charCodeAt(word.length - 1) - 0xAC00;
  return word + (c < 0 || c > 11171 ? '을(를)' : c % 28 ? '을' : '를');
};

function mulberry32(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// 육아시간은 법으로 보장되므로 안 되는 시간과 같이 꼭 지킨다. 기본은 하루 마지막 2교시.
function blockedSlots(teacher, periods) {
  const out = [...(teacher.off ?? []), ...(teacher.away ?? [])];
  for (const day of teacher.offDays ?? []) for (let period = 0; period < (periods[day] ?? 0); period++) out.push({ day, period });
  const c = teacher.childcare;
  if (c) for (const day of c.days ?? periods.map((_, d) => d)) for (let i = 0; i < (c.hours ?? 2); i++)
    out.push({ day, period: c.at === 'start' ? i : periods[day] - 1 - i });
  return out.filter((x) => x.period >= 0 && x.period < (periods[x.day] ?? 0));
}

// 전교 공통 칸(창체·동아리 등). groups가 없으면 모든 학급.
function fixedOf(input, group) {
  return (input.fixed ?? []).filter((x) => x.period >= 0 && x.period < (input.periods[x.day] ?? 0) && (!x.groups || x.groups.includes(group)));
}

function load({ teachers, lessons }) {
  return teachers.map((t) => {
    const hours = lessons.reduce((a, l) => a + (l.teachers.includes(t.id) ? l.hours : 0), 0);
    const standard = t.standard ?? null;
    const outside=(t.away||[]).filter(x=>x.kind==='teach').length;
    return { id: t.id, name: t.name, hours, standard, over: standard == null ? 0 : hours+outside-standard,
      ...(outside?{outside,total:hours+outside}:{}) };
  });
}

function check(input) {
  const { periods, teachers, lessons, rooms = {} } = input;
  const total = periods.reduce((a, b) => a + b, 0);
  const msgs = [];
  for (const t of load(input)) {
    const blocked = new Set(blockedSlots(teachers.find((x) => x.id === t.id), periods).map((x) => x.day + ',' + x.period));
    const free = total - blocked.size;
    if (t.hours > free) msgs.push(`${t.name} 교사는 주 ${t.hours}시간인데 수업할 수 있는 칸이 ${free}개예요`);
  }
  const byGroup = new Map();
  for (const l of lessons) for (const g of l.groups) byGroup.set(g, (byGroup.get(g) ?? 0) + l.hours);
  for (const [g, h] of byGroup) {
    const free = total - new Set(fixedOf(input, g).map((x) => x.day + ',' + x.period)).size;
    if (h > free) msgs.push(`${g}: 주 ${h}시간인데 칸이 ${free}개예요`);
  }
  for (const [r, cap] of Object.entries(rooms)) {
    const h = lessons.reduce((a, l) => a + (l.room === r ? l.hours : 0), 0);
    if (h > cap * total) msgs.push(`${r}: 주 ${h}시간 써야 하는데 ${cap}개로는 ${cap * total}칸뿐이에요`);
  }
  return msgs.concat(require('./visit-check')(input,blockedSlots));
}

function solve(input, opts = {}) {
  input = prepare(input);
  const early = check(input);
  if (early.length) return { placed: [], hard: early, soft: [], issues: [], score: Infinity };
  const { periods, teachers, lessons, homerooms = {}, homeroomFirst = false, s: rule } = input;
  const rooms = { ...input.softRooms, ...input.rooms };
  const started = Date.now();
  let lastTick = 0;
  // 짜는 중 화면(피그마 162:12103)에 단계와 놓은 칸 수를 알린다. 0.1초에 한 번만.
  const tick = (stage, done) => {
    if (!opts.progress || Date.now() - lastTick < 100) return;
    lastTick = Date.now();
    opts.progress({ stage, done, total: uLen.reduce((a, b) => a + b, 0), t: (Date.now() - started) / (opts.ms ?? 3000) });
  };
  const days = periods.length, P = Math.max(...periods), S = days * P;
  const rng = mulberry32(opts.seed ?? 1);
  const slots = [];
  for (let d = 0; d < days; d++) for (let p = 0; p < periods[d]; p++) slots.push(d * P + p);
  const tIndex = new Map(teachers.map((t, i) => [t.id, i]));
  const groupIds = [...new Set(lessons.flatMap((l) => l.groups))];
  const gIndex = new Map(groupIds.map((g, i) => [g, i]));
  const roomIds = Object.keys(rooms), cap = roomIds.map((r) => rooms[r]), hardRoom = roomIds.map((r) => r in input.rooms);
  const mark = (list) => { const a = new Uint8Array(S); for (const x of list) a[x.day * P + x.period] = 1; return a; };
  const gfix = groupIds.map((g) => mark(fixedOf(input, g)));
  // 연강 수업은 2시간짜리 덩어리로 놓는다. 홀수면 1시간 하나가 남는다.
  const lens = (l) => l.double ? [...Array(Math.floor(l.hours / 2)).fill(2), ...Array(l.hours % 2).fill(1)] : Array(l.hours).fill(1);
  const L = lessons.map((l) => ({
    ...l, t: l.teachers.map((id) => tIndex.get(id)), g: l.groups.map((id) => gIndex.get(id)), r: roomIds.indexOf(l.room),
    spread: lens(l).length <= days,
    // 조건 탭에서 켰을 때만: 담임이 자기 반에 들어가는 수업은 되도록 1교시에 (decisions 33).
    first: homeroomFirst && l.groups.length === 1 && l.teachers.includes(homerooms[l.groups[0]]),
  }));
  for (const l of L) if (l.pair) l.spread = Math.ceil(l.hours / 2) <= days;
  // 시작할 수 있는 칸: 그날 안에 들어가고 전교 공통 칸에 걸리지 않는 곳.
  const blocked = teachers.map((t) => mark(blockedSlots(t, periods)));
  const ok = L.map((l) => [1, 2].map((len) => {
    const a = new Uint8Array(S);
    for (const s of slots) if (s % P + len <= periods[Math.floor(s / P)] &&
      l.t.every(ti => !blocked[ti][s] && (len===1 || !blocked[ti][s+1])) && (!l.first || rule.first !== 'hard' || s % P === 0) &&
      l.g.every((gi) => { for (let c = s; c < s + len; c++) if (gfix[gi][c]) return false; return true; })) a[s] = 1;
    return a;
  }));
  const starts = ok.map((x) => x.map((a) => slots.filter((s) => a[s])));
  // 한 요일에만 가능한 수업은 그날 집중 배치하고, 연속 빈칸을 줄인다.
  const oneDay=starts.map(a=>new Set(a[0].map(s=>Math.floor(s/P))).size===1);
  const visiting=teachers.map((t,i)=>new Set(slots.filter(s=>!blocked[i][s]).map(s=>Math.floor(s/P))).size===1);
  const units = [], uLen = [];
  L.forEach((l, i) => { for (const n of lens(l)) { units.push(i); uLen.push(n); } });
  // 같은 수업의 여러 회차 중 지정한 회차만 고정한다.
  const pins=new Map(), unitIndex=new Map();
  const unitKey=(lesson,index)=>JSON.stringify([lesson,index]);
  let offset=0;
  units.forEach((li,k)=>{
    if(!k||units[k-1]!==li)offset=0;
    unitIndex.set(unitKey(L[li].id,offset),k);
    offset+=uLen[k];
  });
  for(const pin of opts.locks||[]){
    const k=unitIndex.get(unitKey(pin.lesson,pin.index)), s=pin.day*P+pin.period;
    if(k==null||pins.has(k)||uLen[k]!==pin.len||pin.period>=periods[pin.day]||
       !starts[units[k]][pin.len-1].includes(s)){
      return {placed:[],hard:[pin.name+' '+DAY[pin.day]+' '+(pin.period+1)+'교시 잠금이 현재 조건과 맞지 않아요.'],soft:[],score:Infinity};
    }
    pins.set(k,s);
  }
  const stuck = units.findIndex((li, k) => !starts[li][uLen[k] - 1].length);
  if (stuck >= 0) return { placed: [], hard: [`${L[units[stuck]].name}: 놓을 수 있는 칸이 없어요`], soft: [], issues: [], score: Infinity };
  const avoid = teachers.map((t) => mark((t.avoid ?? []).filter((x) => x.period < (periods[x.day] ?? 0))));
  const tc = teachers.map(() => new Int16Array(S)), td = teachers.map(() => new Int16Array(days));
  const gc = groupIds.map(() => new Int16Array(S)), gu = groupIds.map(() => Array.from({ length: S }, () => []));
  const rc = roomIds.map(() => new Int16Array(S));
  const lc = L.map((l) => (l.pair ? new Int8Array(S) : null));
  // 되도록 연강: 그날 두 시간씩 이어지지 않고 남은 시간 수
  const pairCost = (li, d) => {
    let c = 0, run = 0;
    for (let p = 0; p <= periods[d]; p++) { if (p < periods[d] && lc[li][d * P + p]) run++; else { c += run % 2; run = 0; } }
    return c;
  };
  const dayHard = rule.day === 'hard';
  // 2+2 앞·뒤에 다른 교사가 들어가도 같은 타임은 하루에 몰리지 않도록 함께 센다.
  const sharedDays = new Map();
  const ld = L.map(l => {
    if (!l.blockKey) return new Int16Array(days);
    if (!sharedDays.has(l.blockKey)) sharedDays.set(l.blockKey, new Int16Array(days));
    return sharedDays.get(l.blockKey);
  });
  const forced = new Map([...sharedDays.values()].map(a=>[a,new Int16Array(days)]));
  const isBlock = l => l.blockKey || /^\d+학년 .+타임$/.test(l.name);

  const at = new Int32Array(units.length).fill(-1);
  const weekly = load(input).map((x) => x.hours);
  // 공강 퍼뜨리기의 하루 몫: 주 시수 ÷ 수업할 수 있는 요일 수 (올림).
  const even = teachers.map((t, ti) => {
    const open = periods.filter((n, d) => { for (let p = 0; p < n; p++) if (!blocked[ti][d * P + p]) return true; return false; }).length;
    return open ? Math.ceil(weekly[ti] / open) : Infinity;
  });
  let hard = 0, soft = 0;

  // 하루 단위 무른 조건: 연속 최대, 공강 몰기(수업 사이 빈 시간), 공강 퍼뜨리기(하루 몫보다 많은 시간).
  const tday = (ti, d) => {
    const t = teachers[ti];
    let c = 0, x = 0, n = 0, first = -1, last = -1, h = 0;
    for (let p = 0; p < periods[d]; p++) {
      const on = tc[ti][d * P + p] > 0;
      n = on ? n + 1 : 0;
      if (t.maxRun && n > t.maxRun) { if (dayHard) x++; else c += W.run; }
      if (on) { if (first < 0) first = p; last = p; h++; }
    }
    if ((t.gaps === 'pack'||(!t.gaps&&(visiting[ti]||opts.profile==='compact'))) && h)
      c += (last-first+1-h)*(opts.profile==='compact'?5:W.gap);
    if (t.gaps === 'spread') c += Math.max(0, h - even[ti]) * W.even;
    return [c, x];
  };

  // 덩어리 하나(1~2시간)를 칸에 넣거나(+1) 빼고(-1), 그만큼 바뀐 벌점을 돌려준다.
  function place(k, s, sign) {
    const li = units[k], l = L[li], d = Math.floor(s / P);
    let dh = 0, ds = 0, dr = 0, dx = 0;
    const before = l.t.map((ti) => tday(ti, d)), pb = l.pair ? pairCost(li, d) : 0;
    for (let c = s; c < s + uLen[k]; c++) {
      for (const ti of l.t) {
        const t = teachers[ti];
        if (sign < 0) { tc[ti][c]--; td[ti][d]--; }
        dh += (tc[ti][c] > 0) + blocked[ti][c];
        const many = t.maxPerDay && td[ti][d] >= t.maxPerDay;
        ds += avoid[ti][c] * W.avoid + (many && !dayHard ? W.day : 0);
        dh += many && dayHard ? 1 : 0;
        if (sign > 0) { tc[ti][c]++; td[ti][d]++; }
      }
      for (const gi of l.g) {
        const list = gu[gi][c];
        if (sign < 0) { gc[gi][c]--; list.splice(list.indexOf(k), 1); }
        dh += gc[gi][c] > 0;
        if (sign > 0) { gc[gi][c]++; list.push(k); }
      }
      if (l.r >= 0) {
        if (sign < 0) rc[l.r][c]--;
        if (hardRoom[l.r]) dh += rc[l.r][c] >= cap[l.r]; else ds += rc[l.r][c] >= cap[l.r] ? W.room : 0;
        if (sign > 0) rc[l.r][c]++;
      }
      if (lc[li]) lc[li][c] += sign;
    }
    l.t.forEach((ti, i) => { const [c, x] = tday(ti, d); dr += c - before[i][0]; dx += x - before[i][1]; });
    if (l.pair) dr += (pairCost(li, d) - pb) * W.pair;
    if (sign < 0) ld[li][d]--;
    const pinned = forced.get(ld[li]);
    if (pinned && oneDay[li]) pinned[d] += sign;
    const repeats = oneDay[li] ? (pinned ? ld[li][d] - pinned[d] + (sign > 0 ? 1 : 0) : 0) : ld[li][d];
    // 하루에 같은 과목 한 번 (되도록 연강은 하루 두 시간까지)
    const again = !isBlock(l) && !oneDay[li] && l.spread && ld[li][d] > (l.pair ? 1 : 0);
    ds += (isBlock(l) ? (opts.profile==='spread'?24:14)*repeats : again && rule.spread === 'soft' ? (opts.profile==='spread'?10:W.spread) : 0) + (l.first && s % P ? W.first : 0);
    dh += again && rule.spread === 'hard' ? 1 : 0;
    if (sign > 0) ld[li][d]++;
    at[k] = sign > 0 ? s : -1;
    hard += sign * dh + dx;
    soft += sign * ds + dr;
    return W.hard * (sign * dh + dx) + sign * ds + dr;
  }
  const trial = (k, s) => { const c = place(k, s, 1); place(k, s, -1); return c; };
  const bad = (k) => {
    const s = at[k], li = units[k], l = L[li], d = Math.floor(s / P);
    for (let c = s; c < s + uLen[k]; c++)
      if (l.t.some((ti) => tc[ti][c] > 1 || blocked[ti][c]) || l.g.some((gi) => gc[gi][c] > 1) || (l.r >= 0 && hardRoom[l.r] && rc[l.r][c] > cap[l.r])) return true;
    if (dayHard && l.t.some((ti) => tday(ti, d)[1] || (teachers[ti].maxPerDay && td[ti][d] > teachers[ti].maxPerDay))) return true;
    return rule.spread === 'hard' && !isBlock(l) && !oneDay[li] && l.spread && ld[li][d] > (l.pair ? 2 : 1);
  };

  // 처음 놓기: 여러 학급·교사가 묶인 수업(타임), 연강, 칸이 적은 교사의 수업부터.
  const free = L.map((l, i) => starts[i][0].filter((s) => l.t.every((ti) => !blocked[ti][s])).length);
  const order = units.map((_, k) => k).sort((a, b) => {
    const x = L[units[a]], y = L[units[b]];
    return Number(pins.has(b))-Number(pins.has(a)) || Number(oneDay[units[b]]) - Number(oneDay[units[a]]) || (y.t.length + y.g.length) - (x.t.length + x.g.length) || uLen[b] - uLen[a] || free[units[a]] - free[units[b]] || units[a] - units[b];
  });
  let placedHours = 0;
  if(opts.replay){
    // 직접 옮긴 결과는 재배치하지 않고 자동 배치와 같은 계산으로 검증한다.
    let cursor=0;
    for(let k=0;k<units.length;k++){
      const row=opts.replay[cursor],li=units[k],len=uLen[k];
      if(!row||!Number.isInteger(row.day)||!Number.isInteger(row.period)||(pins.has(k)&&pins.get(k)!==row.day*P+row.period)||row.lesson!==L[li].id||row.period<0||row.period>=periods[row.day]||
        !ok[li][len-1][row.day*P+row.period])return null;
      if(len===2){
        const tail=opts.replay[cursor+1];
        if(!tail||tail.lesson!==row.lesson||tail.day!==row.day||tail.period!==row.period+1)return null;
      }
      place(k,row.day*P+row.period,1);
      cursor+=len;
    }
    if(cursor!==opts.replay.length || hard)return null;
    if(opts.from){
      // 같은 학급의 타임 전체 또는 교사별 화면에서 보이는 수업을 맞교환한다.
      // 계산 중에만 옮겨 보고, 지정한 목적지가 유효할 때만 그 상태를 남긴다.
      const {day,period,lesson}=opts.from;
      if(!Number.isInteger(day)||!Number.isInteger(period)||period<0||!(period<periods[day]))return null;
      const clicked=day*P+period;
      const k=units.findIndex((li,i)=>L[li].id===lesson && at[i]<=clicked && clicked<at[i]+uLen[i]);
      if(k<0||pins.has(k))return null;
      const from=at[k], len=uLen[k], l=L[units[k]], options=[];
      if(opts.teacher!=null&&!l.teachers.includes(opts.teacher))return null;
      let accepted=false;
      for(const s of starts[units[k]][len-1]){
        const day=Math.floor(s/P),period=s%P;
        if(Math.abs(s-from)<len || (opts.to&&(opts.to.day!==day||opts.to.period!==period)))continue;
        const js=[];
        for(let j=0;j<units.length;j++){
          if(at[j]>=s+len||at[j]+uLen[j]<=s)continue;
          const other=L[units[j]];
          if(opts.teacher!=null ? other.teachers.includes(opts.teacher) : other.g.some(g=>l.g.includes(g)))js.push(j);
        }
        if(js.some(j=>pins.has(j)||units[j]===units[k]||at[j]!==s||uLen[j]!==len||!ok[units[j]][len-1][from]))continue;
        place(k,from,-1);
        for(const j of js)place(j,s,-1);
        place(k,s,1);
        for(const j of js)place(j,from,1);
        if(!hard){
          options.push({day,period,swap:js.map(j=>L[units[j]].name)});
          if(opts.to){accepted=true;break}
        }
        for(const j of js)place(j,from,-1);
        place(k,s,-1);
        for(const j of js)place(j,s,1);
        place(k,from,1);
      }
      if(!opts.to)return {options,len,name:l.name,start:from%P};
      if(!accepted)return null;
    }
  }else for (const k of order) {
    tick(0, placedHours);
    if(pins.has(k)){place(k,pins.get(k),1);continue}
    let best = -1, bestCost = Infinity;
    for (const s of starts[units[k]][uLen[k] - 1]) {
      const c = trial(k, s) + rng() * 0.5;
      if (c < bestCost) { bestCost = c; best = s; }
    }
    place(k, best, 1);
    placedHours += uLen[k];
    tick(L[units[k]].g.length > 1 ? 1 : 2, placedHours);
  }

  // 고쳐 나가기: 겹친 수업은 가장 나은 칸으로 옮기거나 같은 학급 수업과 맞바꾼다 (min-conflicts + 금지 목록).
  // 겹침이 없으면 무른 조건을 담금질(SA)로 줄인다.
  const cost = () => W.hard * hard + soft;
  let bestCost = cost(), bestHard = hard, bestAt = at.slice(), T = 3;
  const lastFrom = new Int32Array(units.length).fill(-1), lastIt = new Int32Array(units.length).fill(-1e9);
  const end = Date.now() + (opts.ms ?? 3000), maxIt = opts.iterations ?? 200000, U = units.length;
  const movable=units.map((_,k)=>k).filter(k=>!pins.has(k));
  for (let it = 0; !opts.replay && movable.length && it < maxIt && cost() > 0 && Date.now() < end; it++) {
    let k = movable[Math.floor(rng() * movable.length)];
    const fixing = hard > 0 && rng() < 0.9;
    if (fixing) for (let i = 0; i < U && !bad(k); i++) k = (k + 1) % U;
    if(pins.has(k))continue;
    const from = at[k], li = units[k], len = uLen[k];
    const removed = place(k, from, -1);
    let pick = null, pickCost = Infinity;
    for (const s of starts[li][len - 1]) {
      if (s === from || (s === lastFrom[k] && it - lastIt[k] < 10)) continue;
      let c = removed + trial(k, s) + rng() * 0.5;
      if (c < pickCost) { pickCost = c; pick = { s }; }
      // 맞바꾸기: 그 칸에 있는 같은 학급들의 수업을 모두 원래 칸으로 보낸다 (타임처럼 큰 수업도 옮길 수 있게).
      // 같은 칸에서 시작하고 길이가 같은 덩어리끼리만 바꿔야 연강이 쪼개지지 않는다.
      const set = new Set();
      for (let q = s; q < s + len; q++) for (const gi of L[li].g) for (const x of gu[gi][q]) if (units[x] !== li) set.add(x);
      const js = [...set];
      if (!js.length || js.some((j) => pins.has(j) || at[j] !== s || uLen[j] !== len || !ok[units[j]][len - 1][from])) continue;
      c = removed;
      for (const j of js) c += place(j, s, -1);
      c += place(k, s, 1);
      for (const j of js) c += place(j, from, 1);
      for (const j of js) place(j, from, -1);
      place(k, s, -1);
      for (const j of js) place(j, s, 1);
      c += rng() * 0.5;
      if (c < pickCost) { pickCost = c; pick = { s, js }; }
    }
    if (pick && (fixing || pickCost <= 0 || rng() < Math.exp(-pickCost / T))) {
      for (const j of pick.js ?? []) place(j, pick.s, -1);
      place(k, pick.s, 1);
      for (const j of pick.js ?? []) place(j, from, 1);
      lastFrom[k] = from; lastIt[k] = it;
    } else place(k, from, 1);
    T = Math.max(0.05, T * 0.9995);
    if (opts.progress && Date.now() - lastTick >= 100) tick(hard ? 3 : 4, units.reduce((a, _, j) => a + (bad(j) ? 0 : uLen[j]), 0));
    if (hard < bestHard || (hard === bestHard && cost() < bestCost)) { bestHard = hard; bestCost = cost(); bestAt = at.slice(); }
  }
  for (let k = 0; k < U; k++) place(k, at[k], -1);
  for (let k = 0; k < U; k++) place(k, bestAt[k], 1);

  const when = (s) => `${DAY[Math.floor(s / P)]} ${s % P + 1}교시`;
  const hardMsgs = [], softMsgs = [], issues = [];
  // 다 짠 뒤 지키지 못한 곳 표(피그마 162:12277): 글줄과 함께 조건·칸·누구·무엇을 따로 돌려준다
  const note = (level, rule, msg, x) => { (level === 'hard' ? hardMsgs : softMsgs).push(msg); issues.push({ level, rule, ...x }); };
  const here = (s, f) => units.filter((li, k) => at[k] <= s && s < at[k] + uLen[k] && f(L[li])).map((li) => L[li].name);
  const slotOf = (s) => ({ day: Math.floor(s / P), period: s % P });
  teachers.forEach((t, ti) => {
    const who = { who: t.name, teacher: t.id }, mine = (l) => l.t.includes(ti);
    for (const s of slots) {
      if (tc[ti][s] > 1) note('hard', '교사 겹침', `${when(s)}: ${t.name} 교사 수업이 ${tc[ti][s]}개 겹쳐요`, { ...slotOf(s), ...who, what: `${here(s, mine).join('과 ')}이 같은 시간이에요` });
      if (tc[ti][s] && blocked[ti][s]) note('hard', '안 되는 시간', `${t.name} 교사의 안 되는 시간(${when(s)})에 수업이 있어요`, { ...slotOf(s), ...who, what: `${here(s, mine).join(', ')} 수업이 들어갔어요` });
      if (tc[ti][s] && avoid[ti][s]) note('soft', '원하지 않는 시간', `${t.name} 교사가 피하고 싶은 ${when(s)}에 수업이 있어요`, { ...slotOf(s), ...who, what: `${here(s, mine).join(', ')} 수업이 들어갔어요` });
    }
    const dayLevel = dayHard ? 'hard' : 'soft';
    for (let d = 0; d < days; d++) {
      if (t.maxPerDay && td[ti][d] > t.maxPerDay) note(dayLevel, '교사 하루 수업', `${t.name} 교사 ${DAY[d]}요일 ${td[ti][d]}시간 (하루 최대 ${t.maxPerDay}시간)`, { day: d, ...who, what: `하루 ${td[ti][d]}시간이에요 (최대 ${t.maxPerDay}시간)` });
      let n = 0, longest = 0, first = -1, last = -1, h = 0;
      for (let p = 0; p < periods[d]; p++) {
        const on = tc[ti][d * P + p] > 0;
        n = on ? n + 1 : 0; longest = Math.max(longest, n);
        if (on) { if (first < 0) first = p; last = p; h++; }
      }
      if (t.maxRun && longest > t.maxRun) note(dayLevel, '교사 하루 수업', `${t.name} 교사 ${DAY[d]}요일 ${longest}시간 연속 (최대 ${t.maxRun}시간)`, { day: d, ...who, what: `${longest}시간 연속이에요 (최대 ${t.maxRun}시간)` });
      if (t.gaps === 'pack' && h && last - first + 1 > h) note('soft', '빈 시간', `${t.name} 교사 ${DAY[d]}요일 수업 사이 공강 ${last - first + 1 - h}시간 (공강 몰기)`, { day: d, ...who, what: `수업 사이 빈 시간이 ${last - first + 1 - h}시간이에요` });
      if (t.gaps === 'spread' && h > even[ti]) note('soft', '빈 시간', `${t.name} 교사 ${DAY[d]}요일 ${h}시간 (공강 퍼뜨리기: 하루 ${even[ti]}시간까지)`, { day: d, ...who, what: `하루 ${h}시간이에요 (흩어서: ${even[ti]}시간까지)` });
    }
  });
  groupIds.forEach((g, gi) => {
    for (const s of slots) if (gc[gi][s] > 1) note('hard', '학급 겹침', `${g} ${when(s)}에 수업이 ${gc[gi][s]}개 겹쳐요`, { ...slotOf(s), who: `${g}반`, group: g, what: `${here(s, (l) => l.g.includes(gi)).join('과 ')}이 같은 시간이에요` });
  });
  roomIds.forEach((r, ri) => {
    for (const s of slots) if (rc[ri][s] > cap[ri]) note(hardRoom[ri] ? 'hard' : 'soft', '특별실', `${when(s)}: ${obj(r)} ${rc[ri][s]}개 반이 써요 (${cap[ri]}개)`, { ...slotOf(s), who: r, room: r, what: `${r}은(는) ${cap[ri]}개인데 ${rc[ri][s]}반이 써요` });
  });
  L.forEach((l, li) => {
    if(l.blockKey && ld.indexOf(ld[li])!==li)return;
    if(oneDay[li]&&!l.blockKey)return;
    if (!isBlock(l) && rule.spread === 'off') return;
    const level = !isBlock(l) && rule.spread === 'hard' ? 'hard' : 'soft', who = l.groups.length === 1 ? { who: `${l.groups[0]}반`, group: l.groups[0] } : { who: `${l.groups[0].split('-')[0]}학년 이동반`, group: l.groups[0] };
    for (let d = 0; d < days; d++) if (l.spread && ld[li][d] > Math.max(l.pair ? 2 : 1,forced.get(ld[li])?.[d] || 0)) note(level, '하루에 같은 과목 한 번', `${l.name} 수업이 ${DAY[d]}요일에 ${ld[li][d]}번 있어요`, { day: d, ...who, what: `${l.name} 수업이 하루에 ${ld[li][d]}번 있어요` });
    if (l.pair) for (let d = 0; d < days; d++) if (pairCost(li, d)) note('soft', '연강·블록 수업', `${l.name} 수업이 ${DAY[d]}요일에 2시간 이어지지 않았어요`, { day: d, ...who, what: `${l.name} 수업이 2시간 이어지지 않았어요` });
  });
  units.forEach((li, k) => {
    if (L[li].first && at[k] % P) note('soft', '담임 반 수업은 1교시에', `${L[li].groups[0]}반 담임 수업(${L[li].name})이 ${when(at[k])}에 있어요`, { ...slotOf(at[k]), who: `${L[li].groups[0]}반`, group: L[li].groups[0], what: `담임 수업 ${L[li].name}이 1교시가 아니에요` });
  });
  const placed = units.flatMap((li, k) => Array.from({ length: uLen[k] }, (_, i) =>
    ({ lesson: lessons[li].id, day: Math.floor(at[k] / P), period: at[k] % P + i })));
  return { placed, hard: hardMsgs, soft: softMsgs, issues, score: cost() };
}

module.exports = { solve, load, check, blockedSlots, prepare };

// S56 학기 집중이수 (사용자 2026-12-29: '학기 바꿔 듣기' = 한 과목을 한 학기에 몰아 듣기).
// 한 학년 두 학기에 나눠 듣는 학교 지정 과목을 한 학기로 몰면 두 학기 타임 추천이 어떻게 바뀌는지 비교한다.
// 화면·파일을 모르는 계산만 둔다. 학기 하나의 추천은 evaluate(cur, sem)이 돌려준다 (main.js semesterPlans).

// 총론: 체육은 매 학기 편성한다 → 몰아 듣기 후보에서 뺀다.
const everyTerm = (s) => s.category === '체육' || /체육/.test(s.name);

// 이 학년(first, first + 1) 두 학기에 모두 학점이 있는 학교 지정 과목
function spread(cur, first) {
  return cur.subjects.filter((s) => s.area === '학교지정' && s.sems[first] > 0 && s.sems[first + 1] > 0 && !everyTerm(s));
}

// 과목 하나를 to 학기로 몰아 넣은 편제표 사본 (원본은 그대로)
function move(cur, id, to) {
  const copy = structuredClone(cur);
  const s = copy.subjects.find((x) => x.id === id);
  const first = to - (to % 2);
  const sum = s.sems[first] + s.sems[first + 1];
  s.sems[first] = s.sems[first + 1] = 0;
  s.sems[to] = sum;
  copy.file_totals = null;
  return copy;
}

// 학기 추천 결과 하나를 비교용 숫자로. 안이 없으면 이유를 남긴다.
function grade(r) {
  const a = r.picks?.[0];
  if (!a) return { ok: false, why: r.message ?? r.missing?.[0] ?? '조건에 맞는 구성이 없어요' };
  return { ok: true, students: a.students ?? 0, count: a.count ?? 0, gap: a.gap?.avg ?? 0 };
}

// 두 학기를 합친 순위: 안이 없는 학기 수 → 막히는 학생 → 조합 제한 → 공강 (block-plan.md 4-3과 같은 순서)
function key(terms) {
  const ok = terms.filter((t) => t.ok);
  const sum = (f) => ok.reduce((a, t) => a + t[f], 0);
  return [terms.length - ok.length, sum('students'), sum('count'), Math.round(sum('gap') * 10) / 10];
}

function verdict(before, terms, names) {
  const [b, a] = [key(before), key(terms)];
  const bad = terms.findIndex((t, i) => !t.ok && before[i].ok);
  if (a[0] > b[0]) return { better: false, text: `${names[bad]}에 맞는 구성이 없어져요: ${terms[bad].why}` };
  if (a[0] < b[0]) return { better: true, text: '안이 없던 학기에 쓸 수 있는 구성이 생겨요' };
  const words = ['', '막히는 학생', '조합 제한', '공강 합'];
  const unit = ['', '명', '개', '교시'];
  for (let i = 1; i < 4; i++) {
    const d = Math.round((a[i] - b[i]) * 10) / 10;
    if (d) return { better: d < 0, text: `${words[i]}이 ${Math.abs(d)}${unit[i]} ${d < 0 ? '줄어요' : '늘어요'}` };
  }
  return { better: false, text: '두 학기 추천 결과가 지금과 같아요' };
}

// 몰아 듣기 후보마다 두 학기 A안을 지금과 비교한다. 좋아지는 것부터.
function compare(cur, first, evaluate, names = ['1학기', '2학기']) {
  const sems = [first, first + 1];
  const before = sems.map((sem) => grade(evaluate(cur, sem)));
  const options = [];
  for (const s of spread(cur, first)) for (const to of sems) {
    const moved = move(cur, s.id, to);
    const terms = sems.map((sem) => grade(evaluate(moved, sem)));
    options.push({ id: s.id, name: s.name, to, from: sems.map((x) => s.sems[x]),
      credit: s.sems[first] + s.sems[first + 1], terms, key: key(terms), ...verdict(before, terms, names) });
  }
  const cmp = (x, y) => x.key.reduce((d, n, i) => d || n - y.key[i], 0);
  return { before, options: options.sort((x, y) => (y.better - x.better) || cmp(x, y)) };
}

module.exports = { spread, move, grade, compare, everyTerm };

// 전체 교사 평균 시수 (사용자 2026-12-29): 학기마다 교과별 주당 수업 시수를 세고, 사회·과학은 세부 과목까지, 교양은 합계만.
// 학교 지정 = 학급 수 × 시수(교차는 반), 선택 = 분반 수 × 학점(분반 만들기 전이면 편제표 개설반수).
// 공강 = 타임 추천의 공강 칸 × 그 학년 학급 수 (공강마다 반별 감독 1명으로 본다). 평균은 화면에서 교사 수로 나눈다.
const tf = require('./timetable-file');

const CATS = ['국어', '수학', '영어', '사회(역사/도덕 포함)', '과학', '체육', '예술', '교양', '제2외국어/한문', '기술·가정/정보'];
// 사회·과학은 세부 교과별로 한 번 더 묶는다 (사용자 2026-12-29). 모두가 가르치는 과목은 '공통',
// 사회 융합선택은 정해진 세부 교과로, 과학 융합선택은 누구나 가르치므로 따로. 목록에 없는 과목은 '기타'
const STRANDS = {
  '사회(역사/도덕 포함)': [['공통', ['통합사회1', '통합사회2']],
    ['역사', ['한국사1', '한국사2', '세계사', '동아시아 역사 기행', '역사로 탐구하는 현대 세계']],
    ['지리', ['세계시민과 지리', '한국지리 탐구', '도시의 미래 탐구', '여행지리', '기후변화와 지속가능한 세계']],
    ['일반사회', ['사회와 문화', '정치', '법과 사회', '경제', '국제 관계의 이해', '사회문제 탐구', '금융과 경제생활']],
    ['윤리', ['현대사회와 윤리', '윤리와 사상', '인문학과 윤리', '윤리문제 탐구']]],
  과학: [['공통', ['통합과학1', '통합과학2', '과학탐구실험1', '과학탐구실험2']],
    ['물리', ['물리학', '역학과 에너지', '전자기와 양자']], ['화학', ['화학', '물질과 에너지', '화학 반응의 세계']],
    ['생명과학', ['생명과학', '세포와 물질대사', '생물의 유전']], ['지구과학', ['지구과학', '지구시스템과학', '행성우주과학']],
    ['융합 (누구나)', ['과학의 역사와 문화', '기후변화와 환경생태', '융합과학 탐구']]],
};
const DETAIL = new Set(Object.keys(STRANDS));
const flat = (s) => String(s).normalize('NFKC').replace(/\s+/g, '').replace(/I/g, 'Ⅰ');
const strandOf = (cat, name) => STRANDS[cat].find(([, list]) => list.some((n) => flat(n) === flat(name)))?.[0] ?? '기타';
// 교사 세부 전공 (사용자 2026-12-31): 사회·과학 교사만 고른다. 과목의 세부 교과가 전공과 같으면 자동 채우기에서 먼저 맡는다
const MAJORS = { '사회(역사/도덕 포함)': ['일반사회', '윤리', '지리', '역사'], 과학: ['물리학', '화학', '생명과학', '지구과학'] };
function majorOf(cat, name) {
  if (!MAJORS[cat]) return null;
  const s = strandOf(cat, name), m = s === '물리' ? '물리학' : s;
  return MAJORS[cat].includes(m) ? m : null;
}

function termHours({ grades }) {
  const cats = new Map();
  let gap = 0;
  for (const g of grades) {
    for (const s of g.subjects) {
      const n = s.sections.length || s.planned || 0;
      const h = n * (s.hours ?? 0);
      if (!h) continue;
      const name = s.category || s.dept || '기타';
      const c = cats.get(name) ?? cats.set(name, { name, hours: 0, subjects: [] }).get(name);
      c.hours += h;
      if (DETAIL.has(name)) {
        const x = c.subjects.find((y) => y.name === s.name);
        if (x) x.hours += h; else c.subjects.push({ name: s.name, hours: h });
      }
    }
    gap += g.fixed.filter((f) => f.name === '공강').reduce((a, f) => a + f.groups.length, 0);
  }
  const order = (x) => (CATS.includes(x.name) ? CATS.indexOf(x.name) : CATS.length);
  const list = [...cats.values()].sort((a, b) => order(a) - order(b));
  return { cats: list, total: list.reduce((a, c) => a + c.hours, 0), gap };
}

// 1·2학기를 한 표로: 교과(와 세부 과목)마다 [1학기, 2학기]
function yearHours(dir, data, classCounts = []) {
  const terms = [1, 2].map((t) => termHours(tf.gather(dir, data.school_year, t, classCounts, undefined, data.cross)));
  const names = [...new Set(terms.flatMap((t) => t.cats.map((c) => c.name)))];
  const order = (n) => (CATS.includes(n) ? CATS.indexOf(n) : CATS.length);
  const rows = names.sort((a, b) => order(a) - order(b)).map((name) => {
    const [a, b] = terms.map((t) => t.cats.find((c) => c.name === name));
    const subs = [...new Set([...(a?.subjects ?? []), ...(b?.subjects ?? [])].map((x) => x.name))]
      .map((n) => ({ name: n, hours: [a, b].map((c) => c?.subjects.find((x) => x.name === n)?.hours ?? 0) }));
    // 세부 교과(공통·역사…·기타) 순서대로, 과목은 그 아래에
    const strands = DETAIL.has(name) ? [...STRANDS[name].map(([k]) => k), '기타'].map((k) => {
      const list = subs.filter((x) => strandOf(name, x.name) === k);
      return { name: k, hours: [0, 1].map((i) => list.reduce((t, x) => t + x.hours[i], 0)), subjects: list };
    }).filter((x) => x.subjects.length) : [];
    return { name, hours: [a?.hours ?? 0, b?.hours ?? 0], strands };
  });
  return { rows, total: terms.map((t) => t.total), gap: terms.map((t) => t.gap) };
}

// 교과별 교사 수로 평균 (사용자 2026-12-29). counts: { 교과: n, '교과|세부 교과': n }
// 사회·과학은 세부 교과 교사 수의 합이 교과 교사 수. 공통·융합(누구나) 시수는 그 교과 교사 모두가 나눠 맡는다고 보고
// 세부 교과 평균 = 자기 시수 ÷ 자기 교사 수 + 함께 하는 시수 ÷ 교과 교사 수. 교사 수가 없으면 평균은 null
const SHARED = new Set(['공통', '융합 (누구나)']);
const avg = (h, n) => (n > 0 ? Math.round((h / n) * 10) / 10 : null);
function withAverages(rows, counts = {}) {
  return rows.map((r) => {
    if (!r.strands.length) return { ...r, count: counts[r.name] ?? null, avg: r.hours.map((h) => avg(h, counts[r.name])) };
    const own = r.strands.filter((x) => !SHARED.has(x.name));
    const count = own.reduce((a, x) => a + (counts[r.name + '|' + x.name] ?? 0), 0) || null;
    const shared = [0, 1].map((i) => r.strands.filter((x) => SHARED.has(x.name)).reduce((a, x) => a + x.hours[i], 0));
    const strands = r.strands.map((x) => {
      if (SHARED.has(x.name)) return { ...x, shared: true, count: null, avg: [null, null] };
      const n = counts[r.name + '|' + x.name] ?? null;
      return { ...x, count: n, avg: [0, 1].map((i) => (n > 0 && count ? Math.round((x.hours[i] / n + shared[i] / count) * 10) / 10 : null)) };
    });
    return { ...r, count, avg: r.hours.map((h) => avg(h, count)), strands };
  });
}

// 교사 수: 저장한 값(saved) 우선, 없으면 교과 담당에 등록한 그 교과 교사 수 (세부 교과는 기본값 없음)
function staffCounts(rows, teachers = [], saved = {}) {
  const counts = {};
  for (const r of rows) if (!r.strands.length) {
    const n = teachers.filter((t) => t.category === r.name).length;
    if (n) counts[r.name] = n;
  }
  return { ...counts, ...saved };
}

module.exports = { termHours, yearHours, strandOf, withAverages, staffCounts, MAJORS, majorOf };

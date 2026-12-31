// 시안 맞추기 게이트: npm run check:match [화면이름]
// 프로그램을 시안 크기(1000×720)로 띄우고 시안과 같은 가짜 자료를 넣은 뒤, 찍은 화면을 피그마 시안 그림과 픽셀로 비교한다.
// 비교 칸 안에서 색이 다른 픽셀 비율이 기준(max)을 넘으면 실패. 다른 곳을 빨갛게 칠한 그림을 남긴다.
// 시안 그림: docs/design/run/match/*.png (피그마 get_screenshot 1000×720 그대로)
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, newWork, go } from './check-helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const refDir = path.join(root, 'docs/design/run/match');
const TOL = 48; // 한 픽셀에서 RGB 중 가장 큰 차이가 이보다 크면 '다름'
// 작업 판(사이드바 오른쪽) 중 제목 줄 아래. 제목 줄 탭은 사용자 결정으로 시안보다 많아 따로 본다
const PANEL = { x: 181, y: 57, width: 810, height: 654 };

// 시안 '/curriculum'(피그마 116:378)과 같은 편제표: 2026학년도 입학, 학교 지정 35 · 학생 선택 26, 학기 합 30·30·28·28·29·29
function curriculumFixture() {
  const sub = [];
  const add = (category, type, name, sems, extra = {}) => sub.push({ id: sub.length + 1, area: '학교지정', group: null, category, type, kind: '', name, note: '', credit: sems.reduce((a, n) => a + n, 0), sems, ...extra });
  const at = (i, n = 4) => Object.assign([0, 0, 0, 0, 0, 0], { [i]: n });
  [['공통국어1', '공통과목', 0], ['공통국어2', '공통과목', 1], ['문학', '일반선택', 2], ['독서와 작문', '일반선택', 3], ['화법과 언어', '일반선택', 4]].forEach(([n, t, i]) => add('국어', t, n, at(i)));
  [['공통수학1', '공통과목', 0], ['공통수학2', '공통과목', 1], ['대수', '일반선택', 2], ['미적분Ⅰ', '일반선택', 3], ['확률과 통계', '일반선택', 4]].forEach(([n, t, i]) => add('수학', t, n, at(i)));
  add('수학', '융합선택', '실용 통계', [0, 0, 0, 0, 2, 2]);
  add('영어', '공통과목', '공통영어1', at(0)); add('영어', '공통과목', '공통영어2', at(1));
  add('영어', '일반선택', '영어Ⅰ', at(2)); add('영어', '일반선택', '영어Ⅱ', at(3));
  [0, 1].forEach((i) => {
    add('사회(역사/도덕 포함)', '공통과목', `한국사${i + 1}`, at(i, 3)); add('사회(역사/도덕 포함)', '공통과목', `통합사회${i + 1}`, at(i));
    add('과학', '공통과목', `통합과학${i + 1}`, at(i)); add('과학', '공통과목', `과학탐구실험${i + 1}`, at(i, 1));
    add('체육', '일반선택', `체육${i + 1}`, at(i, 2));
  });
  add('예술', '일반선택', '음악', at(0, 2)); add('예술', '일반선택', '미술', at(1, 2));
  add('기술·가정/정보', '일반선택', '정보', at(0, 2)); add('기술·가정/정보', '일반선택', '기술·가정', at(1, 2));
  add('사회(역사/도덕 포함)', '일반선택', '세계사', at(2)); add('사회(역사/도덕 포함)', '일반선택', '사회와 문화', at(3));
  add('체육', '융합선택', '스포츠 생활1', [0, 0, 2, 2, 0, 0]); add('교양', '일반선택', '진로와 직업', [0, 0, 2, 2, 0, 0]);
  add('체육', '융합선택', '스포츠 생활2', [0, 0, 0, 0, 2, 3]); add('교양', '융합선택', '논술', [0, 0, 0, 0, 2, 4]);
  const groups = [['2-1 A그룹', 2, 2, 8, ['물리학', '화학', '생명과학', '지구과학', '세계시민과 지리', '현대사회와 윤리']],
    ['2-2 B그룹', 3, 2, 8, ['기하', '미적분Ⅱ', '경제', '정치', '역학과 에너지', '물질과 에너지']],
    ['3-1 C그룹', 4, 5, 15, ['주제 탐구 독서', '영미 문학 읽기', '심화 영어', '법과 사회', '윤리와 사상', '인공지능 기초', '데이터 과학']],
    ['3-2 D그룹', 5, 5, 20, ['문학과 영상', '영어 발표와 토론', '국제 관계의 이해', '화학 반응의 세계', '생물의 유전', '지구시스템과학', '소프트웨어와 생활']]];
  for (const [name, , , , names] of groups) for (const n of names) sub.push({ id: sub.length + 1, area: '학생선택', group: name, category: '과학', type: '진로선택', kind: '', name: n, note: '', credit: 4, sems: [0, 0, 0, 0, 0, 0] });
  return {
    format: 'gyojeom-curriculum', version: 1, entry_year: 2026, source_file: '편제표.xlsx', created_at: '2026-12-01T00:00:00.000Z',
    subjects: sub, classes: 8, file_totals: null,
    groups: groups.map(([name, sem, k, credits]) => ({ name, label: '학생선택', sem, min: k, max: k, credits })),
    cca: ['자율·자치 활동', '동아리 활동', '진로 활동'].map((name) => ({ name, sems: [1, 1, 1, 1, 1, 1], credit: 6 })),
  };
}


// 시안 '/curriculum/groups'(116:650)와 같은 편제표: 2-1 학교 지정 6과목 18학점 + A그룹(택2·8) · C그룹(택1·2), 학기 칩 2-1 2 · 2-2 2 · 3-1 2 · 3-2 3
function groupsFixture() {
  const sub = [];
  const add = (o) => sub.push({ id: sub.length + 1, area: '학교지정', group: null, type: '일반선택', kind: '', note: '', sems: [0, 0, 0, 0, 0, 0], ...o });
  [['문학', '국어', 4, '국어'], ['대수', '수학', 4, '수학'], ['영어Ⅰ', '영어', 4, '영어'], ['운동과 건강', '체육', 2, '체육'], ['미술', '예술', 2, '미술'], ['기술·가정', '기술·가정/정보', 2, '기술·가정']]
    .forEach(([name, category, n, dept]) => add({ name, category, credit: n, sems: Object.assign([0, 0, 0, 0, 0, 0], { 2: n }), dept }));
  const grp = (name, list) => list.forEach(([n, category, credit, classes, dept]) => add({ area: '학생선택', group: name, name: n, category, credit, classes, dept, type: '진로선택' }));
  grp('2-1 A그룹', [['물리학', '과학', 4, 4, '물리'], ['화학', '과학', 4, 4, '화학'], ['생명과학', '과학', 4, 5, '생명과학'], ['지구과학', '과학', 4, 3, '지구과학']]);
  grp('2-1 C그룹', [['일본어', '제2외국어/한문', 2, 5, '일본어'], ['중국어', '제2외국어/한문', 2, 3, '중국어']]);
  const groups = [['2-1 A그룹', 2, 2, 8], ['2-1 C그룹', 2, 1, 2], ['2-2 B그룹', 3, 2, 8], ['2-2 D그룹', 3, 1, 2], ['3-1 E그룹', 4, 2, 8], ['3-1 F그룹', 4, 1, 4], ['3-2 G그룹', 5, 2, 8], ['3-2 H그룹', 5, 1, 4], ['3-2 I그룹', 5, 1, 2]];
  return { format: 'gyojeom-curriculum', version: 1, entry_year: 2026, source_file: '편제표.xlsx', created_at: '2026-12-01T00:00:00.000Z', subjects: sub, classes: 8, file_totals: null,
    groups: groups.map(([name, sem, k, credits]) => ({ name, label: '학생선택', sem, min: k, max: k, credits })), cca: [] };
}

// 시안 '/curriculum/check'(116:840)와 같은 점검 결과: 생활·교양 12/16(미충족), 국·수·영 최대 85(지도 필요), 나머지 충족
function checkFixture() {
  const sub = [];
  const at = (i, n) => Object.assign([0, 0, 0, 0, 0, 0], { [i]: n });
  const add = (category, type, name, sem, n) => sub.push({ id: sub.length + 1, area: '학교지정', group: null, category, type, kind: '', note: '', name, credit: n, sems: at(sem, n) });
  const G = '공통과목', I = '일반선택', J = '진로선택', U = '융합선택';
  [['공통국어1', 0], ['공통국어2', 1]].forEach(([n, s]) => add('국어', G, n, s, 4));
  [['문학', 2], ['독서와 작문', 3], ['화법과 언어', 4]].forEach(([n, s]) => add('국어', I, n, s, 4));
  [['공통수학1', 0], ['공통수학2', 1]].forEach(([n, s]) => add('수학', G, n, s, 4));
  [['대수', 2], ['미적분Ⅰ', 3], ['확률과 통계', 4]].forEach(([n, s]) => add('수학', I, n, s, 4));
  [['공통영어1', 0], ['공통영어2', 1]].forEach(([n, s]) => add('영어', G, n, s, 4));
  [['영어Ⅰ', 2], ['영어Ⅱ', 3]].forEach(([n, s]) => add('영어', I, n, s, 4));
  const SOC = '사회(역사/도덕 포함)';
  add(SOC, G, '한국사1', 0, 3); add(SOC, G, '한국사2', 1, 3); add(SOC, G, '통합사회1', 0, 4); add(SOC, G, '통합사회2', 1, 4); add(SOC, I, '사회와 문화', 2, 4);
  add('과학', G, '통합과학1', 0, 4); add('과학', G, '통합과학2', 1, 4); add('과학', G, '과학탐구실험1', 0, 1); add('과학', G, '과학탐구실험2', 1, 1);
  add('체육', I, '체육1', 0, 2); add('체육', I, '체육2', 1, 2); add('체육', J, '운동과 건강', 2, 2); add('체육', J, '스포츠 문화', 3, 2); add('체육', J, '스포츠 과학', 4, 2); add('체육', U, '스포츠 생활1', 5, 2);
  add('예술', I, '음악', 0, 3); add('예술', I, '미술', 1, 3); add('예술', J, '음악 연주와 창작', 2, 2); add('예술', J, '미술 창작', 3, 2);
  add('기술·가정/정보', I, '정보', 0, 4); add('기술·가정/정보', I, '기술·가정', 1, 4);
  const groups = [];
  const grp = (name, sem, k, credits, list) => { groups.push({ name, label: '학생선택', sem, min: k, max: k, credits }); list.forEach(([n, category, c]) => sub.push({ id: sub.length + 1, area: '학생선택', group: name, category, type: J, kind: '', note: '', name: n, credit: c, sems: [0, 0, 0, 0, 0, 0] })); };
  grp('2-1 A그룹', 2, 1, 4, [['일본어', '제2외국어/한문', 4], ['중국어', '제2외국어/한문', 4]]);
  grp('2-2 B그룹', 3, 2, 8, [['수학과제 탐구', '수학', 4], ['직무 영어', '영어', 4], ['세계사', SOC, 4], ['물리학', '과학', 4]]);
  grp('3-1 C그룹', 4, 2, 8, [['기하', '수학', 4], ['미적분Ⅱ', '수학', 4], ['화학', '과학', 4], ['지구과학', '과학', 4]]);
  grp('3-2 D그룹', 5, 3, 13, [['심화 영어', '영어', 5], ['경제 수학', '수학', 4], ['주제 탐구 독서', '국어', 4], ['생명과학', '과학', 4], ['정치', SOC, 4], ['경제', SOC, 4]]);
  // 교과 174가 되도록 3학년 사회·과학 학교 지정 과목으로 채운다 (한 학기 4학점씩)
  const names = ['한국지리 탐구', '윤리와 사상', '법과 사회', '세계시민과 지리', '현대사회와 윤리', '역학과 에너지', '물질과 에너지', '세포와 물질대사', '지구시스템과학', '전자기와 양자', '생물의 유전', '행성우주과학', '화학 반응의 세계', '기후변화와 환경생태', '융합과학 탐구', '과학의 역사와 문화'];
  const total = () => sub.filter((s) => !s.group).reduce((a, s) => a + s.credit, 0) + groups.reduce((a, g) => a + g.credits, 0);
  let k = 0;
  while (total() + 4 <= 174) { const n = names[k]; add(k < 5 ? SOC : '과학', J, n, 2 + (k % 4), 4); k++; }
  if (total() < 174) add('과학', J, '과학과제 연구', 5, 174 - total());
  return { format: 'gyojeom-curriculum', version: 1, entry_year: 2026, source_file: '편제표.xlsx', created_at: '2026-12-01T00:00:00.000Z', subjects: sub, classes: 8, file_totals: null, groups,
    cca: ['자율·자치 활동', '동아리 활동', '진로 활동'].map((name) => ({ name, sems: [1, 1, 1, 1, 1, 1], credit: 6 })) };
}


// 시안 '/curriculum/year'(116:961)와 같은 2027학년도: 1학년(2027 입학) 17과목 30·30, 2학년(2026 입학) 19과목 28·28, 3학년(2025 입학) 25과목 29·29
function yearFixtures() {
  const make = (entry, school, groups) => {
    const sub = [];
    for (const [name, category, type, sems] of school) sub.push({ id: sub.length + 1, area: '학교지정', group: null, category, type, kind: '', note: '', name, credit: sems.reduce((a, n) => a + n, 0), sems });
    for (const g of groups) for (const n of g.subjects) sub.push({ id: sub.length + 1, area: '학생선택', group: g.name, category: '과학', type: '진로선택', kind: '', note: '', name: n, credit: 4, sems: [0, 0, 0, 0, 0, 0] });
    return { format: 'gyojeom-curriculum', version: 1, entry_year: entry, source_file: '편제표.xlsx', created_at: '2026-12-01T00:00:00.000Z', subjects: sub, classes: 8, file_totals: null,
      groups: groups.map((g) => ({ name: g.name, label: '학생선택', sem: g.sem, min: g.k, max: g.k, credits: g.credits })), cca: [] };
  };
  const s = (a, b, i) => Object.assign([0, 0, 0, 0, 0, 0], { [i]: a, [i + 1]: b });
  const G = '공통과목', I = '일반선택', J = '진로선택';
  const y1 = make(2027, [['공통국어1', '국어', G, s(4, 0, 0)], ['공통국어2', '국어', G, s(0, 4, 0)], ['공통수학1', '수학', G, s(4, 0, 0)], ['공통수학2', '수학', G, s(0, 4, 0)],
    ['공통영어1', '영어', G, s(4, 0, 0)], ['공통영어2', '영어', G, s(0, 4, 0)], ['한국사1', '사회(역사/도덕 포함)', G, s(3, 0, 0)], ['한국사2', '사회(역사/도덕 포함)', G, s(0, 3, 0)],
    ['통합사회1', '사회(역사/도덕 포함)', G, s(4, 0, 0)], ['통합사회2', '사회(역사/도덕 포함)', G, s(0, 4, 0)], ['통합과학1', '과학', G, s(4, 0, 0)], ['통합과학2', '과학', G, s(0, 4, 0)],
    ['과학탐구실험1', '과학', G, s(1, 0, 0)], ['과학탐구실험2', '과학', G, s(0, 1, 0)], ['체육1', '체육', I, s(2, 2, 0)], ['음악', '예술', I, s(2, 2, 0)], ['정보', '기술·가정/정보', I, s(2, 2, 0)]], []);
  const y2 = make(2026, [['문학', '국어', I, s(4, 0, 2)], ['독서와 작문', '국어', I, s(0, 4, 2)], ['대수', '수학', I, s(4, 0, 2)], ['미적분Ⅰ', '수학', I, s(0, 4, 2)], ['영어Ⅰ', '영어', I, s(4, 0, 2)], ['영어Ⅱ', '영어', I, s(0, 4, 2)],
    ['운동과 건강', '체육', J, s(2, 2, 2)], ['미술', '예술', I, s(2, 2, 2)], ['기술·가정', '기술·가정/정보', I, s(2, 2, 2)]],
  [{ name: '2-1 A그룹', sem: 2, k: 2, credits: 8, subjects: ['물리학', '화학', '생명과학', '지구과학'] }, { name: '2-1 C그룹', sem: 2, k: 1, credits: 2, subjects: ['일본어', '중국어'] },
    { name: '2-2 B그룹', sem: 3, k: 2, credits: 10, subjects: ['경제', '정치', '사회와 문화', '윤리와 사상'] }]);
  const y3 = make(2025, [['화법과 언어', '국어', I, s(4, 0, 4)], ['확률과 통계', '수학', I, s(4, 0, 4)], ['실용 통계', '수학', '융합선택', s(2, 2, 4)], ['영어 독해와 작문', '영어', I, s(0, 4, 4)],
    ['스포츠 생활1', '체육', '융합선택', s(2, 2, 4)], ['음악 연주와 창작', '예술', J, s(2, 2, 4)], ['진로와 직업', '교양', I, s(2, 2, 4)], ['논술', '교양', '융합선택', s(1, 1, 4)]],
  [{ name: '3-1 D그룹', sem: 4, k: 1, credits: 4, subjects: ['기하', '미적분Ⅱ', '경제 수학'] }, { name: '3-1 E그룹', sem: 4, k: 2, credits: 8, subjects: ['영미 문학 읽기', '심화 영어', '주제 탐구 독서', '문학과 영상', '직무 영어'] },
    { name: '3-2 F그룹', sem: 5, k: 2, credits: 8, subjects: ['역학과 에너지', '물질과 에너지', '세포와 물질대사', '지구시스템과학'] }, { name: '3-2 G그룹', sem: 5, k: 2, credits: 8, subjects: ['한국지리 탐구', '법과 사회', '윤리문제 탐구', '여행지리', '사회문제 탐구'] }]);
  return { 2027: y1, 2026: y2, 2025: y3 };
}


// 실제 AI를 부르지 않고 delay 뒤 편제표 답을 주는 가짜 (scripts/check-ai-read.mjs와 같은 방식)
async function fakeAi(ctx, delay, reply = { groups: [], subjects: [{ area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] }] }, file = '예전 편제표.xlsx') {
  await ctx.app.evaluate(({ ipcMain }, [delay, reply, file]) => {
    const fake = (ch, fn) => { ipcMain.removeHandler(ch); ipcMain.handle(ch, fn); };
    const answer = JSON.stringify(reply);
    fake('ai:usage', () => [{ key: 'claude', limit: false, windows: [] }]);
    fake('ai:status', () => ({ online: true, claude: { state: 'on' }, chatgpt: { state: 'off' } }));
    fake('ai:ask', () => new Promise((r) => setTimeout(() => r({ key: 'claude', model: 'sonnet', answer }), delay)));
    fake('ai:cancel', () => {});
    fake('curriculum:ai-file', () => ({ name: file, text: '과목 표 글' }));
  }, [delay, reply, file]);
}

const CASES = [
  {
    name: 'curriculum', ref: 'curriculum.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      const work = await newWork(ctx, '2027', '2'); // 2026학년도 입학 · 2학년
      current = work;
      fs.writeFileSync(path.join(path.dirname(work), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(curriculumFixture()));
      await go(ctx.page, '#/curriculum');
      await ctx.page.locator('#curriculum-table').waitFor();
    },
  },
  {
    // 피그마 '과목 고치는 중'(158:6810): 실용 통계를 고치는 중, 과목유형 목록을 연 상태
    name: 'curriculum-edit', ref: 'curriculum-edit.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx); // 이 화면만 돌릴 때도 편제표부터 만든다
      await go(ctx.page, '#/curriculum');
      await ctx.page.click('.subject-edit:text("실용 통계")');
      await ctx.page.locator('#subject-edit-row').waitFor();
      await ctx.page.evaluate(() => { document.getElementById('curriculum-scroll').scrollTop = 144; });
      await ctx.page.click('#f-type');
      await ctx.page.mouse.move(5, 715); // 마우스를 치워 글자가 파래지지 않게
    },
  },
  {
    // 피그마 261:15690: 과목 줄에 마우스를 올리면 줄 바탕과 수정·삭제 아이콘이 진해짐 (사용자 2026-12-29)
    name: 'curriculum-hover', ref: 'curriculum-hover.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await ctx.page.keyboard.press('Escape');
      await go(ctx.page, '#/curriculum/standards'); // 고치는 중이던 표를 새로 그리게 다른 탭에 다녀온다
      await go(ctx.page, '#/curriculum');
      await ctx.page.locator('#curriculum-table').waitFor();
      const box = await ctx.page.locator('button.subject-edit:text-is("문학")').boundingBox();
      await ctx.page.mouse.move(box.x + 300, box.y + box.height / 2);
    },
  },
  {
    // 제목 줄 오른쪽 초기화·내보내기 (116:378). 탭 개수는 사용자 결정으로 시안보다 많아 버튼 칸만 본다
    name: 'curriculum-title', ref: 'curriculum.png', max: 0.021, region: { x: 820, y: 9, width: 171, height: 47 },
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await go(ctx.page, '#/curriculum/standards');
      await go(ctx.page, '#/curriculum');
      await ctx.page.locator('#curriculum-table').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    name: 'curriculum-groups', ref: 'curriculum-groups.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      fs.writeFileSync(path.join(path.dirname(current), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(groupsFixture()));
      await go(ctx.page, '#/curriculum/groups');
      await ctx.page.locator('#groups-list').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    name: 'curriculum-check', ref: 'curriculum-check.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      fs.writeFileSync(path.join(path.dirname(current), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(checkFixture()));
      await go(ctx.page, '#/curriculum/check');
      await ctx.page.locator('#check-list').waitFor();
      await ctx.page.mouse.move(5, 715);
      // 점검 시각은 시안과 같은 글로 바꿔 찍는다 (날마다 달라서)
      await ctx.page.evaluate(() => { const t = [...document.querySelectorAll('.gyo-checks span')].find((x) => / 점검$/.test(x.textContent)); if (t) t.textContent = '12월 28일 14:40 점검'; });
    },
  },
  {
    name: 'curriculum-year', ref: 'curriculum-year.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      for (const [entry, cur] of Object.entries(yearFixtures())) fs.writeFileSync(path.join(path.dirname(current), `${entry}학년도_입학_편제표.gyojeom`), JSON.stringify(cur));
      await go(ctx.page, '#/curriculum/year');
      await ctx.page.locator('#year-view .year-card').first().waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  // 피그마 135:804, 290:16075·16216·16357. 실제 파일 처리는 check:backup에서 따로 확인.
  ...['backup','backup-empty','backup-saved','backup-error'].map(name => ({
    name, ref: name + '.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      const usb = 'E:\\교점 백업\\2026입학_2학년.gyojeom';
      const disk = 'D:\\학교\\백업\\2026입학_2학년.gyojeom';
      const rows = ['27T18:30','20T17:05','15T16:40'].map((v,i) => ({
        file:i === 1 ? disk : usb, at:new Date('2026-12-' + v).toISOString(),
      }));
      await ctx.app.evaluate(({ipcMain}, result) => {
        ipcMain.removeHandler('work:backup');
        ipcMain.handle('work:backup', () => result);
      }, {rows:name === 'backup-empty' ? [] : rows, saved:name === 'backup-saved' ? usb : null,
        error:name === 'backup-error' ? '학년도나 학년이 달라요. 2027학년도 2학년 백업을 골라 주세요.' : null});
      await go(ctx.page, '#/work');
      await ctx.page.waitForSelector('#work-title');
      await go(ctx.page, '#/work/backup');
      await ctx.page.waitForSelector('#backup-export');
      await ctx.page.mouse.move(5,715);
    },
  })),
  {
    // 피그마 135:643 버전: 7개 · '반편성안 1차'를 고르면 지금과 다른 점 3줄. 실제 버전 쌓기·되돌리기는 check:versions에서 따로 확인
    name: 'versions', ref: 'versions.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      const row = (id, name, stage, at, more = {}) => ({ id, name, stage, at: new Date('2026-12-' + at).toISOString(), named: false, current: false, ...more });
      const rows = [row('a', '학생 옮기기 (자동)', '학생 옮기기', '28T14:52', { current: true }), row('b', '학생 배정 (자동)', '학생 배정', '28T14:40'),
        row('c', '반편성안 1차', '학생 배정', '27T16:20', { named: true }), row('d', '시간 묶음 편성 (자동)', '시간 묶음', '27T15:05'),
        row('e', '분반 수 저장 (자동)', '분반 수', '27T14:30'), row('f', '수강신청 올리기 (자동)', '학생 자료', '26T10:12'), row('g', '처음 만든 상태', '새 작업', '26T10:05')];
      await ctx.app.evaluate(({ ipcMain }, rows) => {
        ipcMain.removeHandler('work:versions');
        ipcMain.handle('work:versions', (e, file, action) => action === 'diff'
          ? { diff: [['배정이 바뀐 학생', '12명'], ['물리학 분반', '3개 → 지금 4개'], ['미배정', '0명 → 지금 3명']], confirmed: false }
          : { rows, confirmed: false });
      }, rows);
      await go(ctx.page, '#/work');
      await ctx.page.waitForSelector('#work-title');
      await go(ctx.page, '#/work/versions');
      await ctx.page.locator('#versions-table tr[data-id="c"]').click();
      await ctx.page.locator('#version-diff', { hasText: '물리학 분반' }).waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 시안 '/work/export'(136:3464, D7): 확정한 3학년 편성(시험 자료 201명) + 편제표 7줄. 나이스 학생편성은 아직 저장 전
    name: 'export', ref: 'export.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      const { prepare } = await import('./check-helpers.mjs');
      const { createRequire } = await import('node:module');
      const fx = createRequire(import.meta.url)('./fixtures.js');
      const enrollFile = path.join(ctx.tmp, 'export-수강신청.xlsx'), promoteFile = path.join(ctx.tmp, 'export-진급.xlsx');
      await fx.makeEnrollXlsx(enrollFile);
      await fx.makePromoteXlsx(promoteFile);
      await go(ctx.page, '#/');
      const work = await prepare(ctx, 'assign', { sections: '5', enrollFile, promoteFile });
      fs.writeFileSync(path.join(path.dirname(work), '2025학년도_입학_편제표.gyojeom'), JSON.stringify({ ...checkFixture(), entry_year: 2025 }));
      await go(ctx.page, '#/curriculum/check'); // 시안은 점검을 마친 상태(검토용 편제표·점검표 '준비됨', 161:16065 잠김 아님)
      await ctx.page.locator('#check-list').waitFor();
      await go(ctx.page, '#/work/confirm');
      await ctx.page.click('#confirm-run');
      await ctx.page.locator('#confirm-done').waitFor();
      await go(ctx.page, '#/work/export');
      await ctx.page.locator('.xh-cols').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 접힌 사이드바(피그마 261:18244, 부품 147:1567): 로고 · 펼치기 · 찾기 · 메뉴 아이콘 · 저장 점. 사이드바 칸만 본다
    name: 'sidebar-compact', ref: 'sidebar-compact.png', max: 0.021, region: { x: 0, y: 0, width: 48, height: 720 },
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await go(ctx.page, '#/curriculum');
      await ctx.page.locator('#curriculum-table').waitFor();
      if (!(await ctx.page.locator('#side.compact').count())) await ctx.page.click('#side-toggle');
      await ctx.page.mouse.move(500, 715);
    },
    async after(ctx) { if (await ctx.page.locator('#side.compact').count()) await ctx.page.click('#side-toggle'); }, // 접힘은 다음에도 남으니 되돌린다
  },
  {
    // 피그마 261:17219: AI가 편제표를 읽는 중 (교점 캐릭터·막대·그만 읽기). 실제 AI 대신 답을 늦게 주는 가짜, 움직임은 멈춘 상태로 찍는다
    name: 'ai-wait', ref: 'ai-wait.png', max: 0.021, region: PANEL,
    mask: [{ x: 640, y: 431, width: 60, height: 18 }], // 매초 바뀌는 '0:42' 시계
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await fakeAi(ctx, 10 * 60 * 1000);
      await ctx.page.emulateMedia({ reducedMotion: 'reduce' });
      await go(ctx.page, '#/curriculum/standards');
      await go(ctx.page, '#/curriculum');
      await ctx.page.click('#curriculum-ai');
      await ctx.page.click('#ai-send-ok');
      await ctx.page.locator('#curriculum-ai-wait').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await ctx.page.click('#curriculum-ai-stop'); await ctx.page.emulateMedia({ reducedMotion: null }); },
  },
  {
    // 피그마 261:18116: 다른 메뉴(분반)에 있을 때 다 읽으면 사이드바에 '편제표를 다 읽었어요 · 확인하기'
    name: 'ai-side-done', ref: 'ai-side-done.png', max: 0.021, region: { x: 8, y: 585, width: 164, height: 54 },
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await fakeAi(ctx, 300);
      await go(ctx.page, '#/curriculum/standards');
      await go(ctx.page, '#/curriculum');
      await ctx.page.click('#curriculum-ai');
      await ctx.page.click('#ai-send-ok');
      await go(ctx.page, '#/work/sections');
      await ctx.page.locator('#side-ai-job.ai-job-done').waitFor();
      await ctx.page.mouse.move(500, 715);
    },
    async after(ctx) { await ctx.page.click('#side-ai-job'); await ctx.page.click('#curriculum-ai-discard'); },
  },
  {
    // 피그마 227:15310: AI가 읽은 편제표를 과목표 모양 그대로 (노란 칸 4개: 독서와 작문 2-2, 미적분Ⅰ 학점, 실용 통계 3-1·3-2)
    name: 'ai-draft', ref: 'ai-draft.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      const cur = curriculumFixture();
      const unsure = { '독서와 작문': ['sems'], '미적분Ⅰ': ['credit'], '실용 통계': ['sems'] };
      await fakeAi(ctx, 50, { groups: cur.groups, subjects: cur.subjects.map(({ area, group, category, type, name, note, credit, sems }) => ({ area, group, category, type, name, note, credit, sems, unsure: unsure[name] })) }, '2025 편제표(예전 양식).xlsx');
      await go(ctx.page, '#/curriculum/standards');
      await go(ctx.page, '#/curriculum');
      await ctx.page.click('#curriculum-ai');
      await ctx.page.click('#ai-send-ok');
      await ctx.page.locator('#curriculum-ai-table').waitFor();
      // 시안에는 아래 AI 사용량 띠가 없다: 사용량을 비워 띠를 내린다
      await ctx.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('ai:usage'); ipcMain.handle('ai:usage', () => []); });
      await ctx.page.evaluate(() => import('./ai.mjs').then((m) => m.meter()));
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await ctx.page.click('#curriculum-ai-discard'); },
  },
  {
    // 피그마 292:16374: 사회 교사 10명의 이름을 입력하기 전
    name: 'timetable-names', ref: 'timetable-names.png', max: 0.021, region: { x: 357, y: 57, width: 634, height: 654 },
    async setup(ctx) {
      const { teachingFixture } = await import('./check-teaching-auto.mjs');
      await go(ctx.page, '#/');
      const work = await newWork(ctx, '2032', '2');
      teachingFixture(path.dirname(work), 2032);
      await go(ctx.page, '#/timetable');
      await ctx.page.click('[data-pick="사회(역사/도덕 포함)"]');
      await ctx.page.fill('#tt-count', '10');
      await ctx.page.locator('#tt-count').blur();
      assert.equal(await ctx.page.locator('#tt-name-grid input').count(),10);
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 피그마 292:16673: 시간표 교과 담당에서 사회 교사 3명으로 자동 채운 뒤 (오른쪽 판만. 왼쪽 교과 목록은 자료가 달라 보지 않는다)
    name: 'timetable-auto', ref: 'timetable-auto.png', max: 0.021, region: { x: 357, y: 57, width: 634, height: 654 },
    async setup(ctx) {
      const { teachingFixture } = await import('./check-teaching-auto.mjs');
      await go(ctx.page, '#/');
      const work = await newWork(ctx, '2031', '2');
      teachingFixture(path.dirname(work), 2031);
      await go(ctx.page, '#/timetable');
      await ctx.page.click('[data-pick="사회(역사/도덕 포함)"]');
      await ctx.page.fill('#tt-count', '3');
      await ctx.page.click('#tt-auto');
      await ctx.page.locator('#tt-takes th:text-is("사회 3")').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 피그마 654:25468: 사회 교사 4명에게 세부 전공을 정하고 자동 채운 뒤, 이름 칸을 다시 연 화면 (오른쪽 판만)
    name: 'timetable-major', ref: 'timetable-major.png', max: 0.021, region: { x: 357, y: 57, width: 634, height: 654 },
    async setup(ctx) {
      const { teachingFixture } = await import('./check-teaching-auto.mjs');
      await go(ctx.page, '#/');
      const work = await newWork(ctx, '2034', '2');
      const dir = path.dirname(work);
      teachingFixture(dir, 2034);
      fs.rmSync(path.join(dir, '2032학년도_입학_편제표.gyojeom')); // 3학년 사회와 문화 대신 2학년 선택 과목 4개
      const SOC = '사회(역사/도덕 포함)', g = '2-1 A그룹';
      fs.writeFileSync(path.join(dir, '2033학년도_입학_편제표.gyojeom'), JSON.stringify({
        format: 'gyojeom-curriculum', version: 1, entry_year: 2033, classes: 8, cca: [], groups: [{ name: g, sem: 2, min: 1, max: 1, credits: 4 }],
        subjects: [['세계사', 4], ['사회와 문화', 3], ['윤리와 사상', 2], ['한국지리 탐구', 2]].map(([name, classes], i) => ({ id: i + 1, area: '학생선택', group: g, category: SOC, type: '일반선택', note: '', name, credit: 4, sems: [0, 0, 0, 0, 0, 0], classes })),
      }));
      await go(ctx.page, '#/timetable');
      await ctx.page.click(`[data-pick="${SOC}"]`);
      await ctx.page.fill('#tt-count', '4');
      for (const [i, [name, major]] of [['김민준', '일반사회'], ['이서연', '윤리'], ['박지훈', '지리'], ['최유나', '역사']].entries()) {
        await ctx.page.fill(`[data-name-index="${i}"]`, name);
        await ctx.page.selectOption(`[data-major-index="${i}"]`, major);
      }
      await ctx.page.click('#tt-auto');
      await ctx.page.locator('#tt-takes th:has-text("최유나")').waitFor();
      assert.equal(await ctx.page.locator('[data-take="2:세계사"]').count(), 4);
      await ctx.page.click('#tt-count'); // 이름 칸을 다시 연다
      await ctx.page.locator('[data-major-index="3"]').waitFor();
      await ctx.page.locator('#tt-count').blur();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 피그마 659:25569: 반별 시수 · 1학년 미술(교차)을 듣는 반을 직접 고른 화면 (1-1·1-3·1-5·1-7). 오른쪽 판만
    name: 'timetable-cross', ref: 'timetable-cross.png', max: 0.021, region: { x: 357, y: 57, width: 634, height: 654 },
    async setup(ctx) {
      await go(ctx.page, '#/');
      const work = await newWork(ctx, '2035', '1');
      const sub = (id, name) => ({ id, area: '학교지정', group: null, category: '예술', type: '일반선택', kind: '', name, note: '교차', credit: 3, sems: [3, 3, 0, 0, 0, 0] });
      fs.writeFileSync(path.join(path.dirname(work), '2035학년도_입학_편제표.gyojeom'), JSON.stringify({ format: 'gyojeom-curriculum', version: 1, entry_year: 2035, classes: 8, cca: [], groups: [], subjects: [sub(1, '음악'), sub(2, '미술')] }));
      await ctx.page.evaluate((w) => window.gyojeom.timetableTask(w, 'save', { term: 1, patch: { teachers: [{ id: 't1', name: '주리리', category: '예술', standard: null }, { id: 't2', name: '차동희', category: '예술', standard: null }] } }), work);
      await go(ctx.page, '#/timetable');
      await ctx.page.click('[data-pick="반별 시수"]');
      await ctx.page.locator('.tt-scroll-hours table').waitFor();
      await ctx.page.selectOption('#tt-allocation select', '1:미술');
      await ctx.page.click('[data-cross="pick"]');
      for (const c of ['1-1', '1-3', '1-6', '1-8']) { await ctx.page.click(`[data-cross-class="${c}"]`); await ctx.page.locator(`[data-cross-class="${c}"]`).waitFor(); }
      assert.deepEqual(await ctx.page.locator('.tt-scroll-hours tbody th').allInnerTexts(), ['1-1', '1-3', '1-5', '1-7']);
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 피그마 294:16572: 시간표 > 전체 시수 · 교과별 교사 수와 평균 (34명, 공강 넣기 끔, 사회 > 역사 펼침). 오른쪽 판만
    name: 'timetable-hours', ref: 'timetable-hours.png', max: 0.021, region: { x: 357, y: 57, width: 634, height: 654 },
    async setup(ctx) {
      const { hoursFixture, STAFF } = await import('./check-teacher-hours.mjs');
      await go(ctx.page, '#/');
      const work = await newWork(ctx, '2033', '2');
      hoursFixture(path.dirname(work), 2033, STAFF); // 교과별 교사 34명
      await go(ctx.page, '#/timetable');
      await ctx.page.click('[data-pick="전체"]');
      await ctx.page.locator('#tt-avg b').first().waitFor();
      await ctx.page.click('[data-strand="사회(역사/도덕 포함)|역사"]'); // 시안처럼 역사만 펼친 피벗
      await ctx.page.locator('#tt-hours >> text=한국사1').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  // 진급반 성적 읽는 중 (피그마 158:8647): 고르기 창을 열어 둔 채 프로그램 안쪽에서 진행 소식을 보낸다
  {
    name: 'promote-reading', ref: 'promote-reading.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      await promoteWork(ctx);
      await ctx.app.evaluate(({ dialog }) => { dialog.showOpenDialog = () => new Promise((r) => { globalThis.__release = r; }); });
      await ctx.page.click('#pick-scores');
      const files = Array.from({ length: 8 }, (_, i) => `2학년${i + 1}반_교과학습발달상황.xlsx`);
      await promoteSend(ctx, { kind: 'scores', index: 2, files: files.map((name, i) => (i < 2 ? { name, state: 'done', students: 26, subjects: 41 } : { name, state: i === 2 ? 'reading' : 'waiting' })) });
      await ctx.page.locator('#pm-reading').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await ctx.app.evaluate(() => globalThis.__release({ canceled: true })); await ctx.page.locator('#pick-scores').waitFor(); },
  },
  {
    // 피그마 158:8873: 8개 중 5반(출결상황 파일)·7반(열 수 없는 파일)만 못 읽음. 나머지 6개 · 156명은 읽음
    name: 'promote-failed', ref: 'promote-failed.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      await promoteWork(ctx);
      const files = await promoteFiles(ctx.tmp);
      const bad5 = path.join(ctx.tmp, '2학년5반_출결상황.xlsx');
      const Excel = (await import('exceljs')).default;
      const book = new Excel.Workbook();
      book.addWorksheet('출결').addRows([['2학년 5반 출결상황'], ['날짜', '이름', '사유']]);
      await book.xlsx.writeFile(bad5);
      const bad7 = path.join(ctx.tmp, 'bad', '2학년7반_교과학습발달상황.xlsx');
      fs.mkdirSync(path.dirname(bad7), { recursive: true });
      fs.writeFileSync(bad7, 'not excel');
      await ctx.app.evaluate(({ dialog }, list) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: list }); }, [...files.slice(0, 4), bad5, files[5], bad7, files[7]]);
      await ctx.page.click('#pick-scores');
      await ctx.page.locator('.pm-banner-top').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  {
    // 피그마 159:7628: 순위 탭을 열면 계산이 끝날 때까지 단계·빈 표. 자료를 늦게 돌려주고 진행 소식(208명 중 132명)을 보낸다
    name: 'promote-ranking', ref: 'promote-ranking.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      await promoteWork(ctx);
      await promoteSlow(ctx, 60 * 1000);
      await go(ctx.page, '#/promote/rank');
      await ctx.page.locator('#pm-ranking').waitFor();
      await promoteSend(ctx, { kind: 'rank', step: 1, done: 132, total: 208 });
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await promoteSlow(ctx, 0); await go(ctx.page, '#/promote/scores'); },
  },
  {
    // 피그마 161:9593: 자동 배정 중 (사이드바 접힘). 학생 208명 · 8반, 둘째 단계, 반별 인원 26·26·24·22·25·19·23·21
    name: 'promote-assigning', ref: 'promote-assigning.png', max: 0.021, region: { x: 49, y: 57, width: 942, height: 654 },
    async setup(ctx) {
      const work = await promoteWork(ctx);
      const files = await promoteFiles(ctx.tmp);
      await ctx.app.evaluate(({ dialog }, list) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: list }); }, files);
      await ctx.page.click('#pick-scores');
      await ctx.page.locator('.pm-metrics').waitFor();
      const { createRequire } = await import('node:module');
      const workLib = createRequire(import.meta.url)('../lib/work.js');
      const doc = workLib.readDoc(work);
      doc.promotion.rules = { count: 8, limits: { a: [1, 2], b: [3, 4] }, pairs: [['20105', '20508'], ['20208', '20725'], ['20412', '20803']] };
      workLib.writeDoc(work, doc);
      await go(ctx.page, '#/promote/rules');
      await ctx.page.locator('#pm-rules').waitFor();
      await promoteSlow(ctx, 60 * 1000, 'compare');
      if (!(await ctx.page.locator('#side.compact').count())) await ctx.page.click('#side-toggle');
      await ctx.page.click('#assign');
      await ctx.page.locator('#pm-assigning').waitFor();
      await promoteSend(ctx, { kind: 'assign', step: 1, sizes: [26, 26, 24, 22, 25, 19, 23, 21], total: 208 });
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await promoteSlow(ctx, 0); if (await ctx.page.locator('#side.compact').count()) await ctx.page.click('#side-toggle'); await go(ctx.page, '#/promote/scores'); },
  },
  // 진급반 반 배정 위쪽 점검 표시 4개와 배정 조건 줄 끝 단추 (피그마 589:23928 → 엑셀로 저장 단추 621:24695): 운동부 3명 · 같은 반 희망 2쌍을 넣고 바로 배정. 사이드바 접힘, 제목 줄과 배정 조건 줄만 본다
  {
    name: 'promote-flags', ref: 'promote-flags.png', max: 0.021, region: { x: 49, y: 9, width: 942, height: 104 },
    async setup(ctx) {
      const work = await promoteScores(ctx);
      const rules = { count: 8, limits: {}, pairs: [], sports: [['20101'], ['20201'], ['20301']], together: [['20102', '20202'], ['20302', '20402']] };
      const res = await ctx.page.evaluate(([f, x]) => window.gyojeom.schoolTask(f, 'promote', 'assign', x), [work, rules]);
      if (res?.error) throw new Error(res.error);
      if (!(await ctx.page.locator('#side.compact').count())) await ctx.page.click('#side-toggle');
      await go(ctx.page, '#/promote/rules');
      await go(ctx.page, '#/promote');
      await ctx.page.locator('#pm-wish').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { if (await ctx.page.locator('#side.compact').count()) await ctx.page.click('#side-toggle'); await go(ctx.page, '#/promote/scores'); },
  },
  {
    // 진급번호를 붙일 수 없는 이유 (피그마 592:23984, 576:25780을 이 자료로): 반을 나눈 뒤 3명을 반 미정으로 되돌림
    name: 'promote-blocked', ref: 'promote-blocked.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      const work = await promoteScores(ctx);
      const res = await ctx.page.evaluate((f) => window.gyojeom.schoolTask(f, 'promote', 'assign', { count: 8, limits: {}, pairs: [] }), work);
      if (res?.error) throw new Error(res.error);
      const workLib = (await import('node:module')).createRequire(import.meta.url)('../lib/work.js');
      const doc = workLib.readDoc(work);
      for (const no of Object.keys(doc.promotion.plan).sort().slice(0, 3)) delete doc.promotion.plan[no];
      workLib.writeDoc(work, doc);
      await go(ctx.page, '#/promote/export');
      await ctx.page.locator('.pm-blocked').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await go(ctx.page, '#/promote/scores'); },
  },
  // 피그마 348:22692 위쪽 [업데이트] 알약: 개발 실행에서는 새 버전을 안 받으니 메인에서 상태만 보내 찍는다. 로고~작업 고르기 줄만 본다
  ...[['update-available', { state: 'available', version: '0.6.1' }], ['update-downloading', { state: 'downloading', version: '0.6.1', percent: 42 }],
    ['update-ready', { state: 'ready', version: '0.6.1' }]].map(([name, state]) => ({
    name, ref: name + '.png', max: 0.021, region: { x: 0, y: 0, width: 180, height: 120 },
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      fs.writeFileSync(path.join(path.dirname(current), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(groupsFixture()));
      await go(ctx.page, '#/curriculum/groups');
      await ctx.page.locator('#groups-list').waitFor();
      await updateSend(ctx, state);
      await ctx.page.locator('#update-pill').waitFor();
      await ctx.page.mouse.move(500, 715);
    },
    async after(ctx) { await updateSend(ctx, null); },
  })),
  // 피그마 366:19498 업데이트 묻는 창: 메인이 보내는 ask를 그대로 보내 찍는다 (처음 안내 · 이번에 미루면 자동인 마지막 안내)
  ...[['update-ask', 0, false], ['update-ask-last', 4, true]].map(([name, skips, last]) => ({
    name, ref: name + '.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      fs.writeFileSync(path.join(path.dirname(current), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(groupsFixture()));
      await go(ctx.page, '#/curriculum/groups');
      await ctx.page.locator('#groups-list').waitFor();
      await updateSend(ctx, { state: 'available', version: '0.6.2', ask: { version: '0.6.2', current: '0.6.0', mb: 121, skips, limit: 5, last,
        notes: ['진급반 조건에서 학교 유형(남녀공학·남고·여고)을 고를 수 있어요', '분리 필요·운동부·쌍둥이·같은 반 희망을 엑셀 한 번으로 올려요', '빈 화면에서 할 일로 바로 가는 버튼이 생겼어요'].join('\n') } });
      await ctx.page.locator('#update-ask[open]').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await updateSend(ctx, null); },
  })),
  // 피그마 382:20690 업데이트 실패 창: 받다가 멈춤 · 설치가 안 됨
  ...[['update-fail', 'download'], ['update-fail-install', 'install']].map(([name, stage]) => ({
    name, ref: name + '.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      fs.writeFileSync(path.join(path.dirname(current), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(groupsFixture()));
      await go(ctx.page, '#/curriculum/groups');
      await ctx.page.locator('#groups-list').waitFor();
      await updateSend(ctx, { state: 'available', version: '0.6.4', fail: { stage, version: '0.6.4', current: '0.6.2', mb: 121 } });
      await ctx.page.locator('#update-fail[open]').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await updateSend(ctx, null); },
  })),
  {
    name: 'update-compact', ref: 'update-compact.png', max: 0.021, region: { x: 0, y: 0, width: 48, height: 160 },
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await go(ctx.page, '#/curriculum');
      await ctx.page.locator('#curriculum-table').waitFor();
      if (!(await ctx.page.locator('#side.compact').count())) await ctx.page.click('#side-toggle');
      await updateSend(ctx, { state: 'available', version: '0.6.1' });
      await ctx.page.locator('#update-pill').waitFor();
      await ctx.page.mouse.move(500, 715);
    },
    async after(ctx) { await updateSend(ctx, null); if (await ctx.page.locator('#side.compact').count()) await ctx.page.click('#side-toggle'); },
  },
  // 빈 화면 (피그마 '빈 화면과 고사실 정리' 348:21774): 편제표만 있고 수강신청 전인 작업. 캐릭터 움직임이 끝난 뒤 찍는다
  ...[['empty-sections', '#/work/sections', '#sections-empty'], ['empty-assign', '#/work/assign', '#assign-empty'],
    ['empty-unassigned', '#/work/unassigned', '#unassigned-empty'], ['empty-credits', '#/work/credits', '#credits-empty'],
    ['exam-rooms-empty', '#/exam/rooms', '#ex-rooms-empty']].map(([name, hash, id]) => ({
    name, ref: name + '.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await go(ctx.page, hash);
      await ctx.page.locator(id).waitFor();
      await ctx.page.mouse.move(5, 715);
      await ctx.page.waitForTimeout(1800);
    },
  })),
  // 수강신청 올리기 빈 화면 (피그마 377:19995 한 번에 · 377:20140 학기별): 올리는 방법은 작업마다 이 PC에 기억(localStorage)
  ...[['enroll-one-empty', 'one', '#enroll-drop'], ['enroll-split-empty', 'split', '#enroll-drop-2']].map(([name, mode, id]) => ({
    name, ref: name + '.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await ctx.page.evaluate(([k, v]) => localStorage.setItem(k, v), ['enroll-mode:' + current, mode]);
      await go(ctx.page, '#/work/credits');
      await go(ctx.page, '#/work/upload/enroll');
      await ctx.page.locator(id).waitFor();
      await ctx.page.mouse.move(5, 715);
      await ctx.page.waitForTimeout(1800);
    },
    async after(ctx) { await ctx.page.evaluate((k) => localStorage.removeItem(k), 'enroll-mode:' + current); },
  })),
  {
    // 피그마 348:24618: 고사실이 없을 때 '교실 한 번에 불러오기'를 막 누른 상태 (2학년 교실 8실 모두 고름, 목록은 비어 있음)
    name: 'exam-rooms-import', ref: 'exam-rooms-import.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      await go(ctx.page, '#/exam/rooms');
      await ctx.page.click('#ex-rooms-import');
      await ctx.page.locator('#ex-room-edit').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
  // 운영 관리 9개 화면 (피그마 562:22816 '교점 · 운영 관리 1000×720'). 판 전체(운영 관리 제목 줄 포함)를 본다. 변경 자료는 확정까지 하므로 맨 뒤
  opsCase('ops-summary', 0),
  opsCase('ops-students', 2),
  opsCase('ops-course', 3, async (page) => { await page.click('#op-try'); await page.locator('#op-list').getByText(/적용 검토/).first().waitFor(); }),
  opsCase('ops-status', 4, async (page) => { await page.selectOption('#op-type', '위탁교육'); await page.fill('#op-start', '2027-03-01'); await page.fill('#op-end', '2027-07-15'); await page.locator('#op-end').blur(); }),
  opsCase('ops-neis', 5, async (page, ctx) => {
    // 저장한 나이스 파일 48개 중 하나는 고르지 않고(미확인), 하나는 마지막 학생을 지운다(차이)
    const { createRequire } = await import('node:module');
    const req = createRequire(import.meta.url), Excel = (await import('exceljs')).default;
    const folder = path.join(ctx.tmp, 'ops-neis');
    fs.rmSync(folder, { recursive: true, force: true });
    const files = (await req('../lib/export.js').writeNeis(JSON.parse(fs.readFileSync(opsFile, 'utf8')), folder, {})).map((f) => path.join(folder, f.name));
    const book = new Excel.Workbook(); await book.xlsx.readFile(files[0]);
    book.worksheets[0].spliceRows(book.worksheets[0].rowCount, 1); await book.xlsx.writeFile(files[0]);
    await ctx.app.evaluate(({ dialog }, list) => { const o = dialog.showOpenDialog; dialog.showOpenDialog = async () => { dialog.showOpenDialog = o; return { filePaths: list, canceled: false }; }; }, files.slice(0, -1));
    await page.click('#op-batch'); await page.getByText('확인 필요', { exact: true }).first().waitFor();
  }),
  opsCase('ops-scenario', 6, async (page) => { await page.fill('#op-시수', '3'); await page.fill('#op-정원', '30'); await page.fill('#op-분반', '1'); await page.click('#op-add'); await page.getByText('증설안 1').waitFor(); }),
  opsCase('ops-handoff', 8),
  {
    ...opsCase('ops-faculty', 7),
    async setup(ctx) {
      // 시간표를 짜지 않고 교사 세 명의 1학기 수업 칸만 넣은 가짜 시간표 (계산은 src/operations.mjs workload가 한다)
      await ctx.app.evaluate(({ ipcMain }) => {
        globalThis.__ttTask ??= ipcMain._invokeHandlers.get('timetable:task');
        const L = (id, t, name) => ({ id, teachers: [t], name });
        const at = (lesson, cells) => cells.map(([day, period]) => ({ lesson, day, period }));
        const v = { periods: [7, 7, 7, 7, 7], data: { teachers: [{ id: 'a', name: '물리 교사' }, { id: 'b', name: '화학 교사' }, { id: 'c', name: '국어 교사' }] },
          lessons: [L('p', 'a', '물리학 3-1'), L('q', 'a', '물리학 3-2'), L('h', 'b', '화학 3-1'), L('k', 'c', '문학 3-1')],
          result: { hard: [], placed: [...at('p', [[0, 0], [0, 1], [0, 2], [1, 3], [2, 0], [3, 5]]), ...at('q', [[1, 4], [2, 1], [4, 6]]), ...at('h', [[0, 6], [2, 0], [2, 4], [3, 1]]), ...at('k', [[1, 0], [1, 1], [3, 2], [4, 3]])] } };
        ipcMain.removeHandler('timetable:task');
        ipcMain.handle('timetable:task', (e, file, action, payload) => (action === 'get' && payload?.term === 1 ? v : globalThis.__ttTask(e, file, action, payload)));
      });
      await opsOpen(ctx, 7);
      await ctx.page.mouse.move(5, 715);
    },
    async after(ctx) { await ctx.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('timetable:task'); ipcMain.handle('timetable:task', globalThis.__ttTask); }); },
  },
  opsCase('ops-desks', 9), // 책걸상 · 학년 고르기 (피그마 584:23817)
  // 교과서 (운영 관리와 같은 가상 3학년 작업): 주문 기준 전 빈 화면 (피그마 577:23394) · 학생별 위쪽 단추 줄, 반 전체 인쇄 (피그마 586:23828)
  ...[['textbook-empty', '#/work/textbooks/changed', '#textbook-base', PANEL], ['textbook-student', '#/work/textbooks/student', '#books-class', { x: 181, y: 57, width: 810, height: 42 }]].map(([name, hash, id, region]) => ({
    name, ref: name + '.png', max: 0.021, region,
    async setup(ctx) {
      await opsOpen(ctx, 0);
      await go(ctx.page, hash);
      await ctx.page.locator(id).waitFor();
      await ctx.page.mouse.move(5, 715);
      await ctx.page.waitForTimeout(1800);
    },
  })),
  {
    // 자동 버전 기록 실패 뒤 메뉴 아래 알림 (피그마 571:23006). 720px 창에서 메뉴가 넘치지 않는지도 본다. 확정 전 '다음' 문구라서 변경 자료 앞
    name: 'side-warn', ref: 'side-warn.png', max: 0.021, region: { x: 8, y: 648, width: 164, height: 68 },
    async setup(ctx) {
      await opsOpen(ctx, 0);
      const doc = JSON.parse(fs.readFileSync(opsFile, 'utf8'));
      doc.work.versionWarning = '2027-03-02T09:00:00.000Z';
      fs.writeFileSync(opsFile, JSON.stringify(doc));
      await opsOpen(ctx, 0);
      await ctx.page.locator('#save-state', { hasText: '자동 버전 실패' }).waitFor();
      if (!(await ctx.page.evaluate(() => { const s = document.querySelector('#side'); return s.scrollHeight <= s.clientHeight; }))) throw new Error('왼쪽 메뉴가 720px 창에서 넘쳐요');
      await ctx.page.mouse.move(500, 715);
    },
  },
  opsCase('ops-changes', 1, async (page, ctx) => {
    // 확정 → 나이스 저장 → 한 학생을 같은 과목 다른 분반으로 옮기면 분반 2개가 바뀐다
    await go(page, '#/work/confirm'); await page.click('#confirm-run'); await page.waitForSelector('#confirm-done');
    await go(page, '#/work/export'); await page.click('#x-neis'); await ctx.queue([ctx.tmp]); await page.click('#neis-save'); await page.waitForSelector('#neis-checklist');
    const doc = JSON.parse(fs.readFileSync(opsFile, 'utf8'));
    const a = doc.assignment.find((x) => x.section_id != null && doc.section.some((z) => z.subject_id === x.subject_id && z.id !== x.section_id));
    a.section_id = doc.section.find((z) => z.subject_id === a.subject_id && z.id !== a.section_id).id;
    fs.writeFileSync(opsFile, JSON.stringify(doc));
    await opsOpen(ctx, 1);
  }),
  // 학급 변경(2반)을 기록해 명단에 반영한 뒤 같은 입력을 다시 채운 상태. 명단이 바뀌므로 맨 뒤
  opsCase('ops-status-class', 4, async (page) => {
    const fill = async () => { await page.selectOption('#op-type', '학급 변경'); await page.fill('#op-start', '2027-03-02'); await page.selectOption('#op-cls', '2'); };
    await fill(); await page.click('#op-record'); await page.getByText('학급 변경 · 처리 대기').waitFor();
    await fill(); await page.locator('#op-start').blur();
  }),
];

// 운영 관리: 가상 201명 3학년 작업(과목마다 분반 5개)을 한 번 만들고, 학적 변동 1건(위탁교육)을 기록해 둔다. 어느 화면만 따로 검사해도 같은 자료가 되게
let opsFile = null;
async function opsOpen(ctx, tab) {
  const { page } = ctx;
  if (!opsFile) {
    const { prepare } = await import('./check-helpers.mjs');
    const { createRequire } = await import('node:module');
    const fx = createRequire(import.meta.url)('./fixtures.js');
    const enrollFile = path.join(ctx.tmp, 'ops-수강신청.xlsx'), promoteFile = path.join(ctx.tmp, 'ops-진급.xlsx');
    await fx.makeEnrollXlsx(enrollFile);
    await fx.makePromoteXlsx(promoteFile);
    await go(page, '#/');
    opsFile = await prepare(ctx, 'assign', { sections: '5', enrollFile, promoteFile }); // 내보내기 시안과 같은 분반 5개씩
    await go(page, '#/work/ops/4');
    await page.selectOption('#op-type', '위탁교육'); await page.fill('#op-start', '2027-03-01'); await page.fill('#op-end', '2027-07-15');
    await page.click('#op-record'); await page.locator('[id^="op-done"]').first().waitFor();
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('gyojeom.workload.')) localStorage.removeItem(k); });
  }
  await go(page, '#/work');
  await go(page, '#/work/ops/' + tab);
  await page.locator('#op-list').waitFor({ state: 'attached' }); // 나이스 대조는 처음에 표가 비어 있다
  await page.waitForFunction(() => !/운영 자료를 확인하고 있어요/.test(document.querySelector('#operations')?.innerText ?? ''));
}
function opsCase(name, tab, act) {
  return { name, ref: name + '.png', max: 0.021, region: { x: 181, y: 9, width: 810, height: 702 },
    async setup(ctx) { await opsOpen(ctx, tab); await act?.(ctx.page, ctx); await ctx.page.mouse.move(5, 715); } };
}

const updateSend = (ctx, state) => ctx.app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].webContents.send('update:state', s), state);

// 진급반: 2027학년도 3학년 작업 (2학년 성적을 올림)
async function promoteWork(ctx) {
  await go(ctx.page, '#/');
  // 앞 시안의 부분 성공 자료가 남아 있으면 다음 시안에서 처음 올리기 버튼이 사라진다.
  const work = await newWork(ctx, String(2028 + (ctx.promotionIndex ?? 0)), '3');
  ctx.promotionIndex = (ctx.promotionIndex ?? 0) + 1;
  await go(ctx.page, '#/promote/scores');
  await ctx.page.locator('#pick-scores').waitFor();
  return work;
}
// 새 진급반 작업에 성적 파일 8개를 올린다
async function promoteScores(ctx) {
  const work = await promoteWork(ctx);
  const files = await promoteFiles(ctx.tmp);
  await ctx.app.evaluate(({ dialog }, list) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: list }); }, files);
  await ctx.page.click('#pick-scores');
  await ctx.page.locator('.pm-metrics').waitFor();
  return work;
}
// 반마다 26명 × 41과목 성적 파일 8개 (가짜 이름)
async function promoteFiles(dir) {
  const Excel = (await import('exceljs')).default;
  const out = [];
  for (let c = 1; c <= 8; c++) {
    const book = new Excel.Workbook();
    const ws = book.addWorksheet('성적');
    ws.addRows([[`2학년 ${c}반`], ['번호', '이름', '학년', '학기', '교과', '과목', '단위', '석차등급']]);
    for (let n = 1; n <= 26; n++) for (let k = 0; k < 41; k++) ws.addRow([n, `학생${c}-${n}`, k < 20 ? 1 : 2, 1 + (k % 2), '교과', '과목' + k, 2, 1 + ((n + k) % 9)]);
    const f = path.join(dir, `2학년${c}반_교과학습발달상황.xlsx`);
    await book.xlsx.writeFile(f);
    out.push(f);
  }
  return out;
}
const promoteSend = (ctx, step) => ctx.app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].webContents.send('school:progress', s), step);
// 진급반 자료를 ms만큼 늦게 돌려준다 (기다리는 화면을 찍으려고). 0이면 바로
async function promoteSlow(ctx, ms, act = '') {
  await ctx.app.evaluate(({ ipcMain, dialog, BrowserWindow }, [ms, act, root]) => {
    globalThis.__slow = ms;
    globalThis.__slowAct = act;
    if (globalThis.__slowSet) return;
    globalThis.__slowSet = true;
    ipcMain.removeHandler('school:task');
    ipcMain.handle('school:task', async (e, ...args) => {
      const wait = !globalThis.__slowAct || args[2] === globalThis.__slowAct ? globalThis.__slow : 0;
      if (wait) await new Promise((r) => { const t = setInterval(() => { if (!globalThis.__slow) { clearInterval(t); r(); } }, 100); setTimeout(() => { clearInterval(t); r(); }, wait); });
      return process.mainModule.require(root + '/lib/school')(dialog, BrowserWindow.fromWebContents(e.sender), ...args);
    });
  }, [ms, act, root.replace(/\\/g, '/')]);
}

const only = process.argv[2];
let current = null; // 편제표 자료를 넣은 작업 (setup이 정함)
process.env.GYOJEOM_MATCH = '1'; // 피그마처럼 회색 글자 다듬기 (main.js)
const ctx = await launch('match');
const { app, page, tmp } = ctx;
const results = [];
try {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1000, 720));
  await page.waitForFunction(() => window.innerWidth === 1000 && window.innerHeight === 720);
  for (const c of CASES.filter((x) => !only || only.split(",").includes(x.name))) { // 이름 여러 개는 쉼표로
    if (c.pending && !only) { console.log(`SKIP ${c.name}: ${c.pending}`); continue; }
    try { await c.setup(ctx); } catch (e) { console.log(`${c.name} 준비 실패 · 화면 ${await page.evaluate(() => location.hash + ' ' + document.body.innerText.slice(0, 300).replace(/\s+/g, ' ') + ' · ' + (document.querySelector('dialog[open]')?.id ?? '열린 창 없음'))}`); throw e; }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    if (process.env.PROBE) console.log(c.name, await page.evaluate(process.env.PROBE)); // 크기 재기용: PROBE='자바스크립트 식'
    const shot = await page.screenshot();
    const ref = fs.readFileSync(path.join(refDir, c.ref));
    // 비교는 Electron nativeImage로 한다 (그림 비교 패키지를 더하지 않음). 비트맵은 BGRA 순서
    const r = await app.evaluate(({ nativeImage }, [a, b, reg, tol, masks]) => {
      const bmp = (b64) => { const im = nativeImage.createFromBuffer(Buffer.from(b64, 'base64')); const { width } = im.getSize(); return { width, data: im.toBitmap() }; };
      const [A, B] = [bmp(a), bmp(b)];
      const out = Buffer.alloc(reg.width * reg.height * 4);
      let diff = 0;
      for (let y = 0; y < reg.height; y++) for (let x = 0; x < reg.width; x++) {
        const pa = ((reg.y + y) * A.width + reg.x + x) * 4; const pb = ((reg.y + y) * B.width + reg.x + x) * 4; const po = (y * reg.width + x) * 4;
        const d = Math.max(Math.abs(A.data[pa] - B.data[pb]), Math.abs(A.data[pa + 1] - B.data[pb + 1]), Math.abs(A.data[pa + 2] - B.data[pb + 2]));
        const ax = reg.x + x; const ay = reg.y + y;
        if (masks.some((k) => ax >= k.x && ax < k.x + k.width && ay >= k.y && ay < k.y + k.height)) { out[po] = out[po + 1] = out[po + 2] = 255; out[po + 3] = 255; continue; }
        if (d > tol) { diff++; out[po] = 30; out[po + 1] = 30; out[po + 2] = 230; out[po + 3] = 255; } else { const g = 200 + (B.data[pb] + B.data[pb + 1] + B.data[pb + 2]) / 3 / 255 * 55; out[po] = out[po + 1] = out[po + 2] = g; out[po + 3] = 255; }
      }
      const png = nativeImage.createFromBitmap(out, { width: reg.width, height: reg.height }).toPNG().toString('base64');
      const area = reg.width * reg.height - masks.reduce((a, k) => a + k.width * k.height, 0);
      return { ratio: diff / area, png };
    }, [shot.toString('base64'), ref.toString('base64'), c.region, TOL, c.mask ?? []]);
    const shotFile = path.join(tmp, `${c.name}-app.png`);
    const diffFile = path.join(tmp, `${c.name}-diff.png`);
    fs.writeFileSync(shotFile, shot);
    fs.writeFileSync(diffFile, Buffer.from(r.png, 'base64'));
    results.push({ ...c, ratio: r.ratio, shotFile, diffFile });
    await c.after?.(ctx);
    console.log(`${r.ratio <= c.max ? 'OK  ' : 'FAIL'} ${c.name}: 다른 픽셀 ${(r.ratio * 100).toFixed(2)}% (기준 ${(c.max * 100).toFixed(1)}% 이하)\n     화면 ${shotFile}\n     차이 ${diffFile}`);
  }
} finally {
  await app.close();
}
assert.ok(results.length, '비교할 화면이 없어요');
const bad = results.filter((x) => x.ratio > x.max);
if (bad.length) { console.log(`\n시안과 다름: ${bad.map((x) => x.name).join(', ')}`); process.exit(1); }
console.log('\n시안 맞추기 통과');

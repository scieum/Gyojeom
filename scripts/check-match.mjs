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
    name: 'curriculum-groups', ref: 'curriculum-groups.png', max: 0.021, region: PANEL,
    async setup(ctx) {
      if (!current) await CASES[0].setup(ctx);
      fs.writeFileSync(path.join(path.dirname(current), '2026학년도_입학_편제표.gyojeom'), JSON.stringify(groupsFixture()));
      await go(ctx.page, '#/curriculum/groups');
      await ctx.page.locator('#groups-list').waitFor();
      await ctx.page.mouse.move(5, 715);
    },
  },
];

const only = process.argv[2];
let current = null; // 편제표 자료를 넣은 작업 (setup이 정함)
process.env.GYOJEOM_MATCH = '1'; // 피그마처럼 회색 글자 다듬기 (main.js)
const ctx = await launch('match');
const { app, page, tmp } = ctx;
const results = [];
try {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1000, 720));
  await page.waitForFunction(() => window.innerWidth === 1000 && window.innerHeight === 720);
  for (const c of CASES.filter((x) => !only || x.name === only)) {
    await c.setup(ctx);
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
    console.log(`${r.ratio <= c.max ? 'OK  ' : 'FAIL'} ${c.name}: 다른 픽셀 ${(r.ratio * 100).toFixed(2)}% (기준 ${(c.max * 100).toFixed(1)}% 이하)\n     화면 ${shotFile}\n     차이 ${diffFile}`);
  }
} finally {
  await app.close();
}
assert.ok(results.length, '비교할 화면이 없어요');
const bad = results.filter((x) => x.ratio > x.max);
if (bad.length) { console.log(`\n시안과 다름: ${bad.map((x) => x.name).join(', ')}`); process.exit(1); }
console.log('\n시안 맞추기 통과');

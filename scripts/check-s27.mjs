// S27 완료 조건 확인: npm run check:s27 — 한 학년도의 1~3학년 편제표 나란히 보기
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeCurriculumXlsx } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const ctx = await launch('s27');
const { page, tmp } = ctx;
const card = (g) => page.locator(`#year-view .year-card[data-grade="${g}"]`);
try {
  const workFile = await newWork(ctx); // 2027학년도 → 1학년 2027 입학, 2학년 2026 입학, 3학년 2025 입학
  const dir = path.dirname(workFile);
  const f = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(f);
  c.writeCurriculum(path.join(dir, '2026학년도_입학_편제표.gyojeom'), c.newCurriculum(2026, await c.readCurriculumFile(f), '편제표.xlsx'));
  const y1 = c.emptyCurriculum(2027);
  c.upsertSubject(y1, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] });
  c.writeCurriculum(path.join(dir, '2027학년도_입학_편제표.gyojeom'), y1);

  await go(page, '#/curriculum/year');
  await page.locator('#year-view').waitFor();
  assert.equal(await page.locator('#year-view .year-card').count(), 3);
  // 피그마 '/curriculum/year': 카드 머리 '○학년도 입학 · n과목', 아래 '합계'(교과 학점)
  assert.match(await card(1).innerText(), /2027학년도 입학 · 1과목[\s\S]*공통국어1\s+4[\s\S]*합계\s+4\s+0/);
  assert.match(await card(2).innerText(), /2026학년도 입학 · 6과목[\s\S]*2-1[\s\S]*2-2[\s\S]*영어Ⅰ\s+4[\s\S]*학생\s+선택[\s\S]*A그룹[\s\S]*택2\s+8[\s\S]*합계\s+12\s+4/);
  assert.notEqual(await card(2).locator('.year-pick').first().evaluate((e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)'); // 그룹 색은 택n 학기 칸에
  assert.equal(await card(3).locator('.year-missing').count(), 1);
  assert.match(await card(3).innerText(), /2025학년도 입학 편제표가 없어요/);
  await page.screenshot({ path: path.join(tmp, 's27.png'), fullPage: true });
  ok('1: 2027학년도 1학년(2027 입학 1-1·1-2), 2학년(2026 입학 2-1·2-2, 선택 그룹 택 n), 3학년은 편제표가 없다고 안내');
  // 엑셀·PDF로 저장 (피그마 635:24967)
  for (const kind of ['xlsx', 'pdf']) {
    const out = path.join(tmp, '학년도 편제표.' + kind);
    await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, out);
    await page.click('#year-' + kind);
    await page.locator('#notice', { hasText: '.' + kind + '을(를) 저장했어요' }).waitFor({ timeout: 30000 });
    assert.ok(fs.statSync(out).size > 1000, kind);
  }
  ok('2: 엑셀로 저장, PDF로 저장');

  console.log(`\nS27 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's27.png')}`);
} finally {
  await ctx.app.close();
}

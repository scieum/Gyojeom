// AI 편제표 읽기를 하다가 다른 메뉴로 가도 계속 읽고, 사이드바에 읽는 중·다 읽음이 보이는지 (사용자 2026-12-29, 피그마 261:17219·261:17988·261:18116)
// 실제 AI는 부르지 않는다: 프로그램 안의 AI 묻기·파일 고르기를 2초 뒤 답하는 가짜로 바꾼다
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';

const ANSWER = JSON.stringify({
  groups: [{ name: '2-1 A그룹', sem: 2, min: 2, max: 2, credits: 8 }],
  subjects: [
    { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] },
    { area: '학교지정', category: '수학', type: '공통과목', name: '공통수학1', credit: 4, sems: [4, 0, 0, 0, 0, 0] },
    { area: '학생선택', group: '2-1 A그룹', category: '과학', type: '일반선택', name: '물리학', credit: 4, sems: [0, 0, 4, 0, 0, 0], unsure: ['sems'] },
    { area: '학생선택', group: '2-1 A그룹', category: '과학', type: '일반선택', name: '화학', credit: 4, sems: [0, 0, 4, 0, 0, 0] },
  ],
});

const ctx = await launch('ai-read');
const { app, page, tmp } = ctx;
page.setDefaultTimeout(8000);
try {
  await app.evaluate(({ ipcMain }, answer) => {
    const fake = (ch, fn) => { ipcMain.removeHandler(ch); ipcMain.handle(ch, fn); };
    globalThis.__aiDelay = 2000;
    fake('ai:usage', () => [{ key: 'claude', limit: false, windows: [] }]);
    fake('ai:status', () => ({ online: true, claude: { state: 'on' }, chatgpt: { state: 'off' } }));
    fake('ai:ask', () => new Promise((r) => setTimeout(() => r({ key: 'claude', model: 'sonnet', answer }), globalThis.__aiDelay)));
    fake('ai:cancel', () => { globalThis.__aiCanceled = true; });
    fake('curriculum:ai-file', () => ({ name: '예전 편제표.xlsx', text: '과목 표 글' }));
  }, ANSWER);
  await newWork(ctx, '2027', '2');
  await go(page, '#/curriculum');
  await page.click('#curriculum-ai');
  await page.click('#ai-send-ok');
  await page.locator('#curriculum-ai-wait svg').waitFor();
  assert.match(await page.innerText('#curriculum-ai-wait'), /AI가 편제표를 읽고 있어요[\s\S]*다른 메뉴로 가도 계속 읽어요[\s\S]*예전 편제표\.xlsx · Claude로 읽는 중/);
  await page.screenshot({ path: path.join(tmp, 'ai-wait.png') });

  // 다른 메뉴로 가도 사이드바에서 읽는 중 → 다 읽음
  await go(page, '#/work/sections');
  await page.locator('#side-ai-job.ai-job-reading').waitFor();
  assert.match(await page.innerText('#side-ai-job'), /AI가 편제표를 읽는 중/);
  await page.locator('#side-ai-job.ai-job-done').waitFor({ timeout: 6000 });
  assert.match(await page.innerText('#side-ai-job'), /편제표를 다 읽었어요[\s\S]*확인하기/);
  await page.screenshot({ path: path.join(tmp, 'ai-done-side.png') });
  await page.click('#side-ai-job');
  await page.locator('#curriculum-ai-banner').waitFor();
  assert.match(await page.innerText('#curriculum-ai-table'), /공통국어1[\s\S]*물리학/);
  await page.click('#curriculum-ai-save');
  await page.locator('#curriculum-table').waitFor();
  assert.equal(await page.locator('#side-ai-job').count(), 0);

  // 그만 읽기: 멈추고 과목표로, 상자 없음, 늦게 온 답은 버림
  await page.evaluate(() => { location.hash = '#/curriculum/standards'; });
  await go(page, '#/curriculum');
  await page.locator('#curriculum-table').waitFor();
  await page.click('#curriculum-ai');
  await page.click('#ai-send-ok');
  await page.locator('#curriculum-ai-wait').waitFor();
  await page.click('#curriculum-ai-stop');
  await page.locator('#curriculum-table').waitFor();
  assert.equal(await app.evaluate(() => globalThis.__aiCanceled), true);
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('#side-ai-job, #curriculum-ai-banner').count(), 0);
  console.log('AI 편제표 읽기 이어 하기 통과', tmp);
} finally {
  await app.close();
}

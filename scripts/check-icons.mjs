import assert from 'node:assert/strict';
import { launch, newWork, go } from './check-helpers.mjs';

const ctx = await launch('icons');
const { page, app } = ctx;
page.setDefaultTimeout(7000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
async function capture(name) {
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  if (process.env.GYOJEOM_PREVIEWS) {
    await page.screenshot({ path: process.env.GYOJEOM_PREVIEWS + '/' + name + '.png' });
  }
}
try {
  await page.click('#profile-open');
  await page.check('input[value="mint"]');
  await go(page, '#/');
  await newWork(ctx);
  await page.locator('#nav-ai').waitFor();
  assert.equal(await page.locator('#side .gyo-nav-icon').count(), 13); // 메뉴 12개 + 찾기(D1)
  assert.equal(await page.locator('#side .gyo-logo stop').first().getAttribute('stop-color'), '#a4f7df');
  for (const key of ['curriculum', 'promote', 'timetable', 'exam', 'backup', 'versions', 'ai', 'export']) {
    await page.click('#nav-' + key);
    await page.locator('#nav-' + key + '[aria-current="page"]').waitFor();
    if (key === 'ai') await page.locator('#ai-card-chatgpt img').waitFor({ timeout: 60000 }); // AI 연결 화면: 카드마다 로고 (두 프로그램 로그인 상태를 묻느라 늦을 수 있음)
    else if (key === 'export') await page.locator('.xh-cols').waitFor(); // D7: 나이스 양식 값은 저장을 누를 때 뜨는 창 안
    else if (key === 'promote' || key === 'exam' || key === 'timetable') await page.locator('#app h1').waitFor(); // 진급반·고사(src/school.mjs)·시간표(src/timetable.mjs)는 그림 없음
    else if (key === 'curriculum') await page.locator('#curriculum-empty').waitFor(); // 편제표 빈 화면은 시안(136:953)대로 그림 없이 시작 방법 카드
    else if (key === 'backup') await page.locator('#backup-export').waitFor();
    else if (key === 'versions') await page.locator('#check-update').waitFor(); // 지금 '버전'은 교점 업데이트 화면 (D9에서 작업 버전과 나눔)
    else await page.locator('#app .gyo-art').waitFor();
    await capture(key);
  }
  await page.click('#side a[title="처음으로"]');
  await page.locator('.recent-row').first().waitFor(); // D2: 최근 작업 줄은 폴더 아이콘
  await capture('recent');
  assert.deepEqual(errors, []);
  console.log('OK: 12 navigation icons, selected color, 8 destinations and recent file');
} finally {
  await app.close();
}

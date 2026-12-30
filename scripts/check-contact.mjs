// 문의 화면 (피그마 610:24889): 처음 화면·작업 화면 메뉴에서 열리고, 썸네일이 보이고, 정해 둔 이름만 열 수 있는지 본다
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';

const ctx = await launch('contact');
const { app, page, tmp } = ctx;
page.setDefaultTimeout(6000);
page.on('pageerror', e => console.error(e.message));
const shot = name => page.screenshot({ path: path.join(tmp, name + '.png') });
console.log(tmp);
try {
  await go(page, '#/');
  await page.click('#side-contact');
  await page.waitForSelector('#contact');
  assert.equal(await page.textContent('.gyo-title h1'), '문의');
  assert.deepEqual(await page.locator('#contact [data-link]').evaluateAll(bs => bs.map(b => b.dataset.link)), ['form', 'unavi', 'labstock']);
  assert.ok(await page.locator('#contact img').evaluateAll(xs => xs.every(x => x.complete && x.naturalWidth === 1200)), '썸네일을 불러오지 못했어요');
  assert.match(await page.textContent('#contact'), /김하연\s*속초고등학교 교육과정부장/);
  await shot('home');
  // 화면이 아무 주소나 열게 할 수 없다
  assert.deepEqual(await page.evaluate(() => window.gyojeom.openLink('https://example.com')), { error: '열 수 없는 주소예요.' });
  assert.deepEqual(await page.evaluate(() => window.gyojeom.openLink('toString')), { error: '열 수 없는 주소예요.' });

  await go(page, '#/');
  await newWork(ctx, '2027', '2');
  await page.click('#nav-contact');
  await page.waitForSelector('#contact');
  assert.equal(await page.getAttribute('#nav-contact', 'aria-current'), 'page');
  await shot('work');
  console.log('문의 화면 확인 완료');
} finally {
  await app.close();
}

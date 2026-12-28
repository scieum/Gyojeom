import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch, newWork, go, ok } from './check-helpers.mjs';

process.env.GYOJEOM_MATCH = '1';
const ctx = await launch('ai-dot');
const { app, page } = ctx;
try {
  // 실제 구독이나 로그인 없이 연결 상태만 바꿔 본다.
  await app.evaluate(({ ipcMain }) => {
    for (const key of ['status', 'usage', 'set', 'ping']) ipcMain.removeHandler('ai:' + key);
    const state = { online: true, claude: { state: 'off', models: [''] }, chatgpt: { state: 'off', models: [''] } };
    ipcMain.handle('ai:status', () => state);
    ipcMain.handle('ai:usage', () => [{ key: 'claude', windows: [] }]);
    ipcMain.handle('ai:set', (_, key, opts) => { state[key].state = opts.on ? 'on' : 'off'; });
    ipcMain.handle('ai:ping', () => true);
    globalThis.testAi = state;
  });
  const dot = async (id, expected) => {
    const label = page.locator('#' + id + ' .gyo-nav-label');
    await label.waitFor();
    assert.equal(await label.evaluate(el => getComputedStyle(el, '::after').backgroundColor === 'rgb(47, 158, 68)'), expected);
  };
  const ref = fs.readFileSync(new URL('../docs/design/run/match/ai-sidebar.png', import.meta.url)).toString('base64');
  async function compare(on) {
    await page.mouse.move(400, 300);
    await page.evaluate(() => document.fonts.ready);
    const shot = await page.locator('#side-ai').screenshot({ animations: 'disabled' });
    const ratio = await app.evaluate(({ nativeImage }, [a, b, y]) => {
      const decode = data => nativeImage.createFromBuffer(Buffer.from(data, 'base64'));
      const actual = decode(a);
      const { width, height } = actual.getSize();
      if (width !== 164 || height !== 32) throw Error('AI 연결 메뉴 크기가 시안과 달라요.');
      const expected = decode(b).crop({ x: 8, y, width, height }).toBitmap();
      const pixels = actual.toBitmap();
      let diff = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if ([0, 1, 2].some(j => Math.abs(pixels[i+j] - expected[i+j]) > 48)) diff++;
      }
      return diff / (width * height);
    }, [shot.toString('base64'), ref, on ? 48 : 8]);
    console.log(on ? '연결됨' : '연결 안 함', (ratio * 100).toFixed(2) + '%');
    assert.ok(ratio <= 0.021, 'AI 연결 메뉴가 시안과 달라요.');
  }
  await page.waitForSelector('#side-ai');
  await compare(false);
  await page.click('#side-ai');
  await page.click('#ai-on-claude');
  await page.waitForSelector('#ai-off-claude');
  await dot('side-ai', true);
  await go(page, '#/');
  await compare(true);
  await newWork(ctx);
  await go(page, '#/settings/ai');
  await page.click('#ai-off-claude');
  await page.click('#ai-off-ok');
  await page.waitForSelector('#ai-on-claude');
  await dot('nav-ai', false);
  for (const [state, online, visible] of [['limit', true, false], ['on', false, false], ['on', true, true]]) {
    await app.evaluate((_, [s, net]) => {
      globalThis.testAi.online = net;
      globalThis.testAi.chatgpt.state = s;
      globalThis.testAi.claude.state = 'login';
    }, [state, online]);
    await go(page, '#/settings/help');
    await page.waitForSelector('#help-body');
    await go(page, '#/settings/ai');
    await page.waitForSelector('#ai-card-chatgpt[data-state="' + (online ? state : 'offline') + '"]');
    await dot('nav-ai', visible);
  }
  ok('처음 화면과 작업 화면에서 연결된 AI가 있을 때만 초록 점 표시');
} finally { await app.close(); }

// AI 연결과 도움말 확인: npm run check:ai
// 이 PC에 깔린 Claude Code·Codex의 로그인 상태를 그대로 읽는다. 연결·끊기는 교점 설정(ai.json)만 바꾸고 프로그램 로그인은 건드리지 않는다
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const ctx = await launch('ai');
const { page, tmp } = ctx;
const shot = (name) => page.screenshot({ path: path.join(tmp, `${name}.png`) });
try {
  await page.setViewportSize({ width: 1000, height: 720 });
  await page.locator('#new-work').waitFor();
  await page.click('#side-ai'); // 작업을 열기 전에도 들어온다
  await page.locator('#ai-card-claude').waitFor();
  await go(page, '#/');
  await newWork(ctx);
  await go(page, '#/settings/ai');
  await page.locator('#ai-card-chatgpt').waitFor();
  await page.locator('#nav-ai[aria-current="page"]').waitFor();
  const states = await page.$$eval('[id^="ai-card-"]', (els) => els.map((e) => e.dataset.state));
  for (const s of states) assert.ok(['on', 'off', 'login', 'missing', 'offline'].includes(s), s);
  assert.match(await page.locator('#ai-note').innerText(), /학생 이름·학번을 가린 뒤/);
  await shot('ai');
  ok(`1: AI 연결 카드 2개 (Claude ${states[0]}, ChatGPT ${states[1]}), 작업 전·후 모두 열림`);

  // 로그인된 프로그램이 있으면 연결 → 모델 고르기 → 끊기(확인 창)를 해 본다
  const key = ['claude', 'chatgpt'][states.indexOf('off')];
  if (key) {
    await page.click(`#ai-on-${key}`);
    await page.locator(`#ai-card-${key}[data-state="on"]`).waitFor();
    const second = await page.$eval(`#ai-model-${key}`, (s) => s.options[1].value);
    await page.selectOption(`#ai-model-${key}`, second);
    // 연결하면 짧게 한 번 물어서 오른쪽 아래에 사용량이 뜬다 (실제 구독을 아주 조금 씀)
    await page.locator('#ai-meter').filter({ hasText: /\d+%/ }).waitFor({ timeout: 120000 });
    await go(page, '#/work/sections');
    await page.locator('#ai-meter').filter({ hasText: /\d+%/ }).waitFor();
    await shot('meter');
    ok(`2a: 오른쪽 아래 사용량 "${(await page.locator('#ai-meter').innerText()).replace(/\s+/g, ' ')}" — 다른 화면에서도 보임`);
    await go(page, '#/settings/ai');
    await page.locator(`#ai-model-${key}`).waitFor();
    await shot('ai-on');
    await page.click(`#ai-off-${key}`);
    await page.locator('#ai-off-dialog').waitFor();
    await shot('ai-off');
    await page.click('#ai-off-cancel');
    await page.locator(`#ai-card-${key}[data-state="on"]`).waitFor();
    await page.click(`#ai-off-${key}`);
    await page.click('#ai-off-ok');
    await page.locator(`#ai-card-${key}[data-state="off"]`).waitFor();
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'userdata', 'ai.json'), 'utf8'));
    assert.deepEqual([saved[key].on, saved[key].model], [false, second]);
    await go(page, '#/work/sections');
    await page.locator('#ai-meter').waitFor({ state: 'detached' }); // 끊으면 사용량도 사라짐
    ok(`2: ${key} 연결 → 모델 ${second} → 끊기(취소하면 그대로)가 이 PC 설정에만 남음`);
  } else ok('2: 로그인된 AI 프로그램이 없어 연결·끊기는 건너뜀');

  await page.keyboard.press('Control+K');
  await page.fill('#search-input', '도움말');
  await page.keyboard.press('Enter');
  await page.locator('#help-body').waitFor();
  assert.equal(await page.locator('#help-topics [data-topic]').count(), 12);
  await page.click('[data-topic="assign"]');
  assert.match(await page.locator('#help-body').innerText(), /학생 배정과 옮기기[\s\S]*다시 배정/);
  await shot('help');
  await page.fill('#help-search', '육아시간');
  assert.deepEqual(await page.$$eval('#help-topics [data-topic]', (b) => b.map((x) => x.dataset.topic)), ['timetable']);
  assert.match(await page.locator('#help-body h2').innerText(), /시간표/);
  await page.fill('#help-search', '없는말없는말');
  await page.locator('#help-none').waitFor();
  await page.fill('#help-search', '업데이트');
  await page.click('[data-topic="update"]');
  await page.locator('#help-version').filter({ hasText: /\d+\.\d+\.\d+/ }).waitFor();
  ok('3: 찾기(Ctrl K)로 도움말, 주제 12개, 도움말 찾기로 걸러 보기, 교점 업데이트에 지금 버전');
  console.log(`그림: ${tmp}`);
} finally {
  await ctx.app.close();
}

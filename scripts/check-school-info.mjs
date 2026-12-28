// 학교 정보·공통 틀(D1)·찾기 창(D3) 확인: npm run check:school-info
// 처음 켜면 학교 정보부터, 그 값을 나이스 내보내기 기본값으로, Ctrl K 찾기, 사이드바 작업 고르기
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const ctx = await launch('school-info', { school: false });
const { page, tmp } = ctx;
try {
  await page.locator('#school-first').waitFor();
  ok('1: 처음 켜면 학교 정보 화면부터 ("처음이에요. 학교 정보부터 넣어 주세요.")');

  await page.click('#school-save');
  await page.locator('#school-errors').waitFor();
  assert.match(await page.locator('#school-errors').innerText(), /학교 이름을 넣어 주세요[\s\S]*시·도 교육청을 골라 주세요/);
  await page.fill('#s-name', '○○고등학교');
  await page.selectOption('#s-kind', '일반고');
  await page.selectOption('#s-office', '강원특별자치도교육청');
  assert.equal(await page.inputValue('#s-region'), '꿈 더하기 공동교육과정'); // 교육청을 고르면 공동교육과정 이름이 채워짐
  await page.selectOption('#s-office', '충청남도교육청');
  assert.equal(await page.inputValue('#s-region'), '참학력 공동교육과정'); // 다시 고르면 따라 바뀜
  await page.selectOption('#s-office', '강원특별자치도교육청');
  for (const i of [0, 1, 2]) await page.fill(`#s-classes-${i}`, '8');
  await page.fill('#s-region', '꿈 더하기');
  await page.selectOption('#s-office', '충청남도교육청');
  assert.equal(await page.inputValue('#s-region'), '꿈 더하기'); // 직접 고친 이름은 교육청을 바꿔도 그대로
  await page.selectOption('#s-office', '강원특별자치도교육청');
  await page.fill('#s-dept', '7차일반');
  await page.click('#school-save');
  await page.locator('#new-work').waitFor();
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'userdata', 'school.json'), 'utf8'));
  assert.deepEqual([saved.name, saved.office, saved.classes, saved.joint_region, saved.neis.dept], ['○○고등학교', '강원특별자치도교육청', [8, 8, 8], '꿈 더하기', '7차일반']);
  ok('2: 빈 칸은 막고, 교육청을 고르면 공동교육과정 이름이 채워지고(직접 고친 값은 유지), 넣으면 이 PC에 저장한 뒤 처음 화면으로');

  await newWork(ctx);
  await go(page, '#/work/export');
  await page.locator('#neis-form').waitFor({ state: 'attached' }); // D7: 값 칸은 '저장'을 눌러야 뜨는 창 안에 있다
  assert.equal(await page.inputValue('#neis-dept'), '7차일반');
  ok('3: 나이스 내보내기 과정·계열·학과는 학교 정보 값으로 채워짐');

  // 고칠 때: 저장하면 들어오기 전 화면으로, '뒤로'는 저장 없이 돌아감
  await go(page, '#/settings/school');
  await page.locator('#school-form').waitFor();
  await page.fill('#s-dept', '일반');
  await page.click('#school-save');
  await page.waitForFunction(() => location.hash === '#/work/export');
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'userdata', 'school.json'), 'utf8')).neis.dept, '일반');
  await go(page, '#/settings/school');
  await page.locator('#school-back').waitFor();
  await page.fill('#s-dept', '저장 안 함');
  await page.click('#school-back');
  await page.waitForFunction(() => location.hash === '#/work/export');
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'userdata', 'school.json'), 'utf8')).neis.dept, '일반');
  ok('3b: 학교 정보를 고쳐 저장하면 원래 화면으로 돌아가고, "뒤로"는 저장하지 않고 돌아감');

  // 사이드바: 작업 고르기 · 찾기 · 저장됨
  assert.match(await page.locator('#nav-work').innerText(), /2025학년도 입학 · 3학년/);
  await page.click('#nav-work');
  await page.locator('#work-menu:not([hidden]) .work-pick').first().waitFor();
  assert.match(await page.locator('#work-menu').innerText(), /모든 작업 보기/);
  await page.click('#nav-work');
  assert.match(await page.locator('#save-state').innerText(), /저장됨/);
  ok('4: 사이드바 — "2025학년도 입학 · 3학년 ▾" 작업 고르기, 저장됨 표시');

  await page.keyboard.press('Control+K');
  await page.locator('#search-dialog').waitFor();
  await page.fill('#search-input', '학교');
  await page.keyboard.press('Enter');
  await page.locator('#school-form').waitFor();
  await page.click('#search-open');
  await page.fill('#search-input', '시간 묶음');
  await page.locator('#search-hit-0').waitFor();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash === '#/work/blocks');
  await page.keyboard.press('Control+K');
  await page.fill('#search-input', '없는말없는말');
  await page.locator('#search-none').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#search-dialog').count(), 0);
  await page.screenshot({ path: path.join(tmp, 'school-info.png') });
  ok('5: Ctrl K 찾기 — "학교" → 학교 정보, "시간 묶음" → 분반 · 시간 묶음, 없으면 안내, Esc로 닫기');

  console.log(`\n학교 정보·공통 틀·찾기 확인 통과. 화면 캡처: ${path.join(tmp, 'school-info.png')}`);
} finally {
  await ctx.app.close();
}

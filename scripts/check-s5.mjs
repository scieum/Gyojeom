// S5 완료 조건 확인: npm run check:s5
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, ok } from './check-helpers.mjs';

const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
// 한 학기에 24분반을 7타임에 나누는 가상 학교
const ctx = await launch('s5', { classes: [8, 8, 3] });
const { page, tmp, queue, asked } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const workFile = await newWork(ctx);
  await page.click('#go-enroll');
  await queue([enrollFile]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await page.goto(page.url().replace(/#.*$/, '#/work/sections'));
  await page.locator('#sections-form').waitFor();
  await page.fill('#blocks-0', '7');
  for (let id = 1; id <= 24; id++) await page.fill(`#sec-${id}`, '2');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();

  await page.goto(page.url().replace(/#.*$/, '#/work/blocks'));
  await page.locator('#blocks-empty').waitFor();
  assert.equal(await page.inputValue('#blocks-trials'),'1');
  assert.equal(await page.locator('.trial-controls button').count(),1);
  assert.ok(await page.evaluate(()=>document.querySelector('#blocks-trials').getBoundingClientRect().top ===
    document.querySelector('#blocks-extra').getBoundingClientRect().top));
  ok('1: 편성 전 상태');

  // 완료 조건: '자동 편성'을 누르면 모든 분반이 시간 묶음 표의 한 칸에 들어가 보인다
  await ctx.popups.keep();
  await page.click('#blocks-run');
  // 결과 창 (피그마 500:22507): 편성이 끝나면 미배정 수를 알려 준다. 이 자료는 모두 배정된다
  const popup = page.locator('.br-dialog');
  await popup.waitFor();
  assert.equal(await popup.locator('h2').innerText(), '모든 학생을 배정했어요');
  assert.equal(await popup.locator('p').innerText(), '미배정 학생 0명이에요. 결과는 저장됐어요.');
  await page.screenshot({ path: path.join(tmp, 'result-all.png') });
  await popup.locator('button').click();
  await popup.waitFor({ state: 'detached' });
  // 미배정 있음 상태 (피그마 500:22466): 같은 창을 4명으로 그려 글과 배치를 본다
  await page.evaluate(() => import('./block-trials.mjs').then((m) => m.result(4)));
  await popup.waitFor();
  assert.equal(await popup.locator('h2').innerText(), '미배정 학생 4명');
  assert.match(await popup.innerText(), /4명은 고른 과목을 모두 넣지 못했어요/);
  const box = await popup.boundingBox();
  assert.equal(Math.round(box.width), 420);
  await page.screenshot({ path: path.join(tmp, 'result-some.png') });
  await page.keyboard.press('Escape');
  await popup.waitFor({ state: 'detached' });
  await ctx.popups.auto();
  ok('결과 창: 모두 배정이면 "모든 학생을 배정했어요", 미배정이 있으면 "미배정 학생 N명"을 띄우고 확인·Esc로 닫힘');
  await page.locator('#blocks-result h2').first().waitFor();
  const cells = await page.locator('#blocks-result li').count();
  assert.equal(cells, 48);
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.ok(doc.section.every((x) => x.block >= 1));
  assert.ok((await page.locator('.blk-group ul').evaluateAll(rows=>rows.map(r=>r.children.length))).every(n=>n>=3));
  assert.match(await page.locator('#blocks-result').innerText(), /1학기 \[택6\] 시간이 겹쳐 미배정 학생 0명/);
  assert.equal(await page.locator('#blocks-result h2').count(), 2);
  await page.screenshot({ path: path.join(tmp, 's5.png'), fullPage: true });
  ok('2: 분반 48개가 모두 시간 묶음 표에 들어감 (1학기 A~G, 2학기 A~F), 미배정 학생 0명');

  await page.selectOption('#moving-term','1');
  await page.locator('#blocks-result h2').first().waitFor();
  await page.locator('#blocks-trials').fill('500');
  await page.locator('#blocks-extra').fill('2');
  const extra=await page.waitForSelector('#blocks-extra');
  await page.locator('.trial-controls').filter({hasText:'추가 허용'}).locator('button').click();
  await extra.waitForElementState('hidden');
  assert.equal(await page.inputValue('#blocks-extra'),'2');
  assert.equal(await page.inputValue('#blocks-trials'),'500');
  await page.click('#blocks-run');
  await page.getByText(/\d+회 완료/).waitFor({timeout:120000}); // 미배정 0명을 찾으면 500회 전에 멈춘다
  // 결과 상태는 횟수 지정과 같은 줄, 그 아래 경계선 (피그마 483:22368)
  await page.screenshot({path:path.join(tmp,'trials-narrow.png')});
  await ctx.app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1720,900));
  await page.waitForFunction(()=>innerWidth>=1600);
  await page.screenshot({path:path.join(tmp,'trials-wide.png')});
  assert.ok(await page.evaluate(()=>{const n=document.querySelector('.block-settings .trial-note'),t=document.querySelector('#blocks-trials').getBoundingClientRect();const r=n.getBoundingClientRect();return Math.abs((r.top+r.bottom)/2-(t.top+t.bottom)/2)<2&&n.parentElement.scrollWidth<=n.parentElement.clientWidth&&getComputedStyle(n.parentElement).borderBottomStyle==='solid'}));
  const updated=JSON.parse(fs.readFileSync(workFile,'utf8'));
  assert.ok((await page.locator('.blk-group ul').evaluateAll(rows=>rows.map(r=>r.children.length))).every(n=>n>=3));
  assert.ok((await page.locator('.blk-group li span:last-child').allTextContents()).every(s=>/^\d+명$/.test(s)));
  const other=doc.subject.filter(x=>x.group.includes('2학기')).map(x=>x.id);
  assert.ok(other.length);
  const second=x=>other.includes(x.subject_id);
  assert.deepEqual(updated.section.filter(second),doc.section.filter(second));
  assert.ok(updated.section.filter(x=>!second(x)).every(x=>x.max_size>=2));
  await page.screenshot({path:path.join(tmp,'trials.png')});
  await page.selectOption('#moving-term','all');
  await page.waitForFunction(()=>document.querySelectorAll('.blk-group').length===2);
  // 배정 결과가 있으면 다시 돌리기 전에 묻고, 취소하면 그대로
  doc.assignment = [{ student_no: '2101', subject_id: 1, section_id: 1, manual: false }];
  fs.writeFileSync(workFile, JSON.stringify(doc));
  await queue([], [1]);
  await page.click('#blocks-run');
  await page.waitForTimeout(300);
  assert.match((await asked())[0], /학생 배정 결과가 있어요/);
  assert.equal(JSON.parse(fs.readFileSync(workFile, 'utf8')).assignment.length, 1);
  ok('3: 배정 결과가 있으면 다시 편성 전에 묻고, 취소하면 그대로');

  console.log(`\nS5 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's5.png')}`);
} finally {
  await ctx.app.close();
}

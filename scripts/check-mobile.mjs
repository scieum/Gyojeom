import assert from 'node:assert/strict';
import path from 'node:path';
import ExcelJS from 'exceljs';
import c from '../lib/curriculum.js';
import w from '../lib/work.js';
import { launch, newWork, go } from './check-helpers.mjs';

const ctx = await launch('mobile');
const { page, tmp, queue } = ctx;
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  const work = await newWork(ctx);
  const cur = c.emptyCurriculum(2025);
  cur.classes = 8;
  cur.groups = [{ name: '선택', sem: 4, min: 6, max: 6, credits: 24 }];
  const names = Array.from({ length: 8 }, (_, i) => '선택과목' + (i + 1));
  cur.subjects = [...names, '체육', '음악', '미술'].map((name, i) => ({
    id: i + 1, name, category: i < 8 ? '과학' : i === 8 ? '체육' : '예술', type: '일반선택',
    area: i < 8 ? '학생선택' : '학교지정', group: i < 8 ? '선택' : null,
    credit: i < 8 ? 4 : 2, classes: i < 8 ? 6 : null, teachers: 1, note: i > 8 ? '교차' : '',
    sems: [0, 0, 0, 0, i < 8 ? 4 : 2, 0],
  }));
  c.writeCurriculum(path.join(path.dirname(work), '2025학년도_입학_편제표.gyojeom'), cur);
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('신청');
  sheet.addRow(['', '', '1학기 [택6]']);
  sheet.addRow(['학번', '이름', ...names]);
  for (let i = 0; i < 240; i++) sheet.addRow([String(2101 + i), '예시' + i, ...names.map((_, j) => (i + j) % 8 < 6 ? 1 : 0)]);
  const xlsx = path.join(tmp, '신청.xlsx');
  await wb.xlsx.writeFile(xlsx);
  await go(page, '#/work/upload/enroll');
  await queue([xlsx]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await go(page, '#/curriculum/plans');
  await page.locator('#mobile-preview').waitFor();
  await page.check('#plan-base');
  await page.locator('#mobile-preview').waitFor();
  assert.equal(await page.locator('#mobile-preview tbody tr').count(), 8);
  assert.match(await page.innerText('#mobile-load'), /4학점 선택 6타임 \+ \(2\+2\) 1타임 = 주 28교시/);
  // S57 (피그마 583:23628): 2+2 학교는 여러 안을 시험 배정해 순위·이유를 붙이고, 체육 동시 수업 반 수를 받는다
  assert.match(await page.innerText('#plan-result h2'), /타임 구성 비교 · \d개 안/);
  assert.ok(await page.locator('#plan-together-label').isVisible());
  assert.equal(await page.locator('.plan-card').first().getByText('교점 추천').count(), 1);
  assert.match(await page.locator('.plan-card').first().innerText(), /시험 배정 미배정[\s\S]*학년 전체 이동 시간[\s\S]*체육 동시 수업\s*최대 1반/);
  assert.ok(await page.locator('#plan-rejected[open] tbody tr').count() > 0, '제외한 구성과 이유를 펼쳐 보여 준다');
  await page.screenshot({ path: path.join(tmp, 'options.png') });
  await page.fill('#plan-together', '1');
  await page.locator('#plan-together').dispatchEvent('change');
  await page.locator('#plan-result h2', { hasText: '타임 구성 비교' }).waitFor();
  await page.fill('#plan-together', '');
  await page.locator('#plan-together').dispatchEvent('change');
  await page.locator('#mobile-preview').waitFor();
  for (const name of ['음악', '미술']) assert.equal(await page.locator('#mobile-preview tbody tr', { hasText: name }).count(), 4);
  await ctx.app.evaluate(({ipcMain})=>{
    for(const k of ['usage','ask','refresh'])ipcMain.removeHandler('ai:'+k);
    ipcMain.handle('ai:usage',()=>[{key:'claude',windows:[]}]);
    ipcMain.handle('ai:refresh',()=>{});
    ipcMain.handle('ai:ask',(_,text)=>({answer:text.includes('분반')?'분반 설명 확인':'오류'}));
  });
  await page.click('#mobile-preview > button');
  await page.click('#ai-send-ok');
  await page.locator('#mobile-preview output',{hasText:'분반 설명 확인'}).waitFor();
  await page.locator('#mobile-preview').screenshot({path:path.join(tmp,'ai-preview.png')});
  const grid=page.locator('#week-grid');
  assert.equal(await grid.locator('td').count(),35);
  assert.equal(await grid.locator('[data-slot]').count(),28);
  const music=page.getByLabel('음악 교사 수',{exact:true});
  if(!await music.count()){
    await page.selectOption('#week-teachers select',{label:'음악'});
    await page.click('#week-teachers aside button');
    assert.equal(await music.inputValue(),'1');
  }
  const original=await music.inputValue();
  await music.fill(original==='5'?'6':'5');
  await page.click('#week-teachers > button');
  await page.locator('#week-teachers output',{hasText:'반영'}).waitFor();
  await music.fill(original);await page.click('#week-teachers > button');
  await page.locator('#week-teachers output',{hasText:'반영'}).waitFor();
  await page.click('#week-edit');
  await page.getByLabel('금요일 마지막 교시').selectOption('6');
  // 일찍 끝남: 목요일 6교시 칸을 누르면 6·7교시가 수업 종료, 첫 칸을 다시 누르면 되돌린다 (피그마 426:22001)
  await page.click('[data-tool="4"]');
  await grid.locator('[data-pos="26"]').click();
  assert.equal(await grid.locator('[data-pos="26"].wk-end, [data-pos="27"].wk-end').count(),2);
  assert.equal(await page.getByLabel('목요일 마지막 교시').inputValue(),'5');
  assert.match(await page.innerText('.wk-foot'),/일찍 끝나는 날 목\(5교시까지\) 금\(6교시까지\)/);
  await page.locator('#plan-weekly').screenshot({path:path.join(tmp,'early.png')});
  await grid.locator('[data-pos="26"]').click();
  assert.equal(await grid.locator('[data-pos="26"].wk-end, [data-pos="27"].wk-end').count(),0);
  await page.click('[data-tool="1"]');
  await grid.locator('[data-pos="0"]').click();
  await page.click('[data-tool="2"]');
  await grid.locator('[data-pos="13"]').click();
  await page.click('#week-save');
  await page.locator('#week-edit').waitFor();
  assert.deepEqual(w.readDoc(work).weekFixed[4],{0:1,13:2,34:4});
  await grid.locator('[data-pos="1"]').hover();
  assert.match(await page.innerText('#week-tip'),/월요일 2교시[\s\S]*선택과목/);
  assert.match(await page.innerText('#week-tip'),/명/);
  await page.keyboard.press('Escape');
  await page.selectOption('#week-order','spread');
  for(let i=0;i<7;i++){
    const days=await grid.locator('[data-slot="'+i+'"]').evaluateAll(items=>items.map(b=>Math.floor(Number(b.dataset.pos)/7)));
    assert.equal(days.length,4);
    assert.equal(new Set(days).size,4);
  }
  assert.equal(await grid.locator('.wk-fixed').count(),2);
  const colors=await grid.locator('[data-slot]').evaluateAll(items=>items.map(b=>getComputedStyle(b).backgroundColor));
  assert.equal(new Set(colors).size,7);
  await page.mouse.move(0,0);
  await page.locator('#week-tip').waitFor({state:'hidden'});
  await page.locator('#plan-weekly').screenshot({path:path.join(tmp,'spread.png')});
  await page.screenshot({ path: path.join(tmp, 'mobile.png'), fullPage: true });
  await page.click('[data-plan="A"]');
  await page.locator('[data-release]').waitFor();
  assert.match(await page.innerText('.plan-widths'), /4학점 선택 6타임/);
  assert.equal(await page.inputValue('#blocks-0'), '7');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await go(page, '#/work/blocks');
  await page.click('#blocks-run');
  await page.locator('#blocks-result h2, #blocks-error').first().waitFor();
  assert.match(await page.innerText('#app'), /미배정 학생 0명/);
  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-table').waitFor();
  const doc = w.readDoc(work);
  assert.equal(doc.assignment.length, 240 * 8);
  const full = doc.section.filter((x) => x.subject_id <= 8);
  assert.deepEqual(Array.from({ length: 7 }, (_, i) => full.filter((x) => x.block === i + 1).length), [6, 7, 7, 7, 7, 7, 7]);
  assert.ok(doc.assignment.every((x) => x.section_id != null));
  assert.equal(doc.enrollment.length, 240 * 6);
  for (const name of ['음악', '미술']) {
    const rows = page.locator('#assign-table tr', { hasText: name });
    assert.equal(await rows.count(), 4);
    assert.deepEqual(await rows.evaluateAll((trs) => trs.map((tr) => Number(tr.dataset.load))), [30, 30, 30, 30]);
  }
  await go(page, '#/work/sections');
  await queue([], [0]);
  await page.click('[data-release]');
  await page.locator('[data-release]').waitFor({ state: 'detached' });
  assert.equal(w.readDoc(work).section.length, 48);
  assert.deepEqual(errors, []);
  console.log('통합 이동반 240명 검사 통과', tmp);
} finally {
  await ctx.app.close();
}

import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, prepare, go } from './check-helpers.mjs';
const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('grid', { classes: [8, 8, 3] });
const {page, tmp} = ctx;
console.log(tmp);
page.on('pageerror', e=>console.error(e));
page.setDefaultTimeout(6000);
// 이동반 작업표는 새 창으로 열린다 (피그마 514:22653): 단추를 누르고 뜬 창을 돌려준다
async function openGrid(button = '#open-grid') {
  const [win] = await Promise.all([ctx.app.waitForEvent('window'), page.click(button)]);
  win.on('pageerror', e=>console.error(e));
  win.setDefaultTimeout(6000);
  await win.waitForSelector('#ag-left button');
  return win;
}
try {
  const enrollFile = path.join(tmp,'sample.xlsx');
  await makeEnrollXlsx(enrollFile);
  const file = await prepare(ctx,'blocks',{enrollFile});
  await go(page,'#/work/assign');
  let grid = await openGrid();
  assert.equal(await grid.title(), '이동반 작업표 — Gyojeom');
  assert.match(await grid.locator('#ag-left button').first().innerText(),/^[A-Z]$/); // 학생 배정 전에도 시간 묶음 배치로 본 예상 타임 글자
  await Promise.all([grid.waitForEvent('close'), grid.click('#ag-close')]); // 닫기는 창을 닫는다
  await page.click('#assign-run');
  await page.waitForSelector('#assign-unassigned');
  grid = await openGrid();
  await grid.screenshot({path:path.join(tmp,'grid-window.png')});
  await grid.locator('#ag-left button').first().click();
  await grid.waitForSelector('#ag-detail b');
  await grid.screenshot({path:path.join(tmp,'grid.png')});
  await grid.fill('.ag input[type=search]','XXXXX');
  assert.equal(await grid.locator('#ag-left button').count(),0);
  await grid.fill('.ag input[type=search]','');
  await grid.check('.ag input[type=checkbox]');
  assert.equal(await grid.locator('#ag-left button').count(),0);
  await grid.uncheck('.ag input[type=checkbox]');
  await grid.selectOption('.ag select',{index:1});
  await grid.waitForSelector('#ag-left button');
  await grid.click('#ag-settings');
  await grid.screenshot({path:path.join(tmp,'groups.png')});
  await Promise.all([grid.waitForEvent('close'), grid.click('#ag-edit')]); // 그룹 편집은 교점 창의 분반 화면에서
  await page.waitForSelector('#group-save');
  const doc = JSON.parse(fs.readFileSync(file,'utf8'));
  const first = doc.assignment[0], original = first.section_id;
  first.section_id = null;
  fs.writeFileSync(file, JSON.stringify(doc));
  await go(page,'#/work/assign');
  grid = await openGrid();
  const group = doc.subject.find(s=>s.id===first.subject_id).group;
  await grid.selectOption('.ag select',{label:group});
  await grid.check('.ag input[type=checkbox]');
  await grid.click('.ag-miss');
  await grid.waitForSelector('#ag-fix');
  await grid.screenshot({path:path.join(tmp,'missing.png')});
  const k = doc.section.filter(s=>s.subject_id===first.subject_id).findIndex(s=>s.id===original);
  await grid.click('[data-k="'+k+'"]');
  await grid.click('#ag-detail output button');
  await grid.getByText(/반에 배정했어요/).waitFor(); // 옮긴 뒤 창 안에서 새 결과로 다시 그린다
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).assignment[0].section_id,original);
  assert.equal(await grid.locator('.ag-miss').count(),0);
  await grid.click('#ag-settings');
  await Promise.all([grid.waitForEvent('close'), grid.click('#ag-cap')]);
  await page.waitForSelector('#class-size');
  console.log('grid ok');
} finally { await ctx.app.close(); }

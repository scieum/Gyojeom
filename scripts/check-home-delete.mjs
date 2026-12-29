import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import c from '../lib/curriculum.js';
import { launch, newWork, go } from './check-helpers.mjs';

const ctx = await launch('home-delete');
const { app, page, tmp } = ctx;
page.setDefaultTimeout(6000);
page.on('pageerror', e => console.error(e.message));
const shot = name => page.screenshot({ path: path.join(tmp, name + '.png') });
console.log(tmp);
try {
  const work = await newWork(ctx, '2027', '2');
  const dir = path.dirname(work);
  const file = y => path.join(dir, y + '학년도_입학_편제표.gyojeom');
  const read = f => fs.readFileSync(f, 'utf8');
  c.writeCurriculum(file(2026), c.emptyCurriculum(2026));
  const before = read(file(2026));
  await go(page, '#/curriculum');
  await page.click('#curriculum-copy');
  await page.waitForSelector('#curriculum-error');
  for (const y of [2025, 2027]) {
    const cur = c.emptyCurriculum(y);
    c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] });
    c.writeCurriculum(file(y), cur);
  }
  const original = read(file(2027));
  await page.click('#curriculum-copy');
  assert.deepEqual(await page.locator('#copy-dialog [name=year]').evaluateAll(xs => xs.map(x => x.value)), ['2027', '2025']);
  await shot('copy');
  await page.click('#copy-cancel');
  assert.equal(read(file(2026)), before);
  await page.click('#curriculum-copy');
  fs.appendFileSync(file(2026), ' ');
  await page.click('#copy-confirm');
  await page.getByText('현재 편제표가 바뀌었어요.', { exact: false }).waitFor();
  assert.equal(read(file(2026)), before + ' ');
  fs.writeFileSync(file(2026), before);
  await page.click('#curriculum-copy');
  await page.click('#copy-confirm');
  await page.waitForSelector('.subject-edit');
  assert.equal(c.readCurriculum(file(2026)).entry_year, 2026);
  assert.equal(read(file(2027)), original);
  const backup = path.join(dir, fs.readdirSync(dir).find(n => n.includes('불러오기 전')));
  assert.equal(read(backup), before);
  await shot('table');
  await go(page, '#/');
  await page.waitForSelector('#recent-list .home-delete');
  await shot('home');
  assert.ok((await page.evaluate(f => window.gyojeom.trashHomeFile(f), work)).error);
  await page.click('#quick-works .home-delete');
  await shot('confirm');
  await page.keyboard.press('Escape');
  assert.ok(fs.existsSync(work));
  await page.click('#quick-works .home-delete');
  fs.appendFileSync(work, ' ');
  await page.click('.trash-confirm');
  await page.getByText('파일이 바뀌었어요.', { exact: false }).waitFor();
  assert.ok(fs.existsSync(work));
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForSelector('#recent-list .home-delete');
  // 실제 휴지통을 사용하지 않고 이 검사 폴더 안에서만 이름을 바꾼다.
  await app.evaluate(({ shell }, folder) => {
    let fail = true;
    shell.trashItem = async file => {
      if (fail) { fail = false; throw Error('busy'); }
      if (process.getBuiltinModule('path').dirname(file) !== folder) throw Error('outside fixture');
      process.getBuiltinModule('fs').renameSync(file, file + '.trashed');
    };
  }, dir);
  await page.click('#recent-list .home-delete');
  await page.click('.trash-confirm');
  await page.waitForSelector('.home-trash [role=alert]');
  assert.ok(fs.existsSync(work));
  await page.click('.trash-confirm');
  await page.waitForSelector('#recent-empty');
  assert.ok(!fs.existsSync(work) && fs.existsSync(file(2026)));
  await page.click('.quick-curriculum[data-grade="2"] + .home-delete');
  await page.click('.trash-confirm');
  await page.waitForSelector('.quick-curriculum[data-grade="2"] + .home-delete', { state: 'detached' });
  assert.ok(!fs.existsSync(file(2026)) && fs.existsSync(backup));
  assert.equal(read(file(2027)), original);
  await page.click('.quick-work[data-grade="2"]');
  await page.waitForSelector('#work-title');
  assert.ok(fs.existsSync(work));
  console.log('OK home delete and curriculum copy');
} finally { await app.close(); }

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const ctx = await launch('backup');
const {app, page, tmp, queue} = ctx;
try {
  const file = await newWork(ctx, '2027', '2');
  const original = fs.readFileSync(file, 'utf8');
  const target = path.join(tmp, '사본.gyojeom');
  await app.evaluate(({dialog}, target) => {
    dialog.showSaveDialog = async () => ({filePath:target, canceled:false});
  }, target);
  await page.click('#nav-backup');
  await page.waitForSelector('#nav-backup[aria-current="page"]');
  assert.match(await page.innerText('#backup-last'), /아직 백업 안 함/);
  for (const img of await page.locator('#backup-body img').all()) {
    await img.evaluate(el => el.decode());
    assert.deepEqual(await img.evaluate(el => [el.naturalWidth,el.naturalHeight,el.width,el.height]), [16,16,16,16]);
  }
  await page.click('#backup-export');
  await page.waitForSelector('#backup-saved');
  assert.equal(fs.readFileSync(target,'utf8'), original);
  await go(page,'#/work');
  await page.waitForSelector('#work-title');
  await page.click('#nav-backup');
  await page.waitForSelector('[data-record="0"]');
  assert.match(await page.innerText('#backup-last'), /마지막 백업/);
  ok('백업 파일과 다시 열어도 남는 기록');
  const modified = JSON.parse(original);
  modified.work.note = '바꾼 작업';
  fs.writeFileSync(file, JSON.stringify(modified));
  const wrong = path.join(tmp, '다른 학년.gyojeom');
  fs.writeFileSync(wrong, JSON.stringify({...modified,work:{...modified.work,grade:3}}));
  await queue([wrong]);
  await page.click('#backup-import');
  await page.waitForSelector('#backup-error');
  assert.match(await page.innerText('#backup-error'), /학년이 달라요/);
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(modified));
  ok('다른 학년의 백업을 거부하고 원본 보존');
  await queue([target],[1]);
  await page.click('#backup-import');
  await page.waitForSelector('#backup-restored');
  assert.equal(fs.readFileSync(file,'utf8'),original);
  assert.match(await page.innerText('[data-record="0"]'), /복원 전/);
  await queue([],[1]);
  await page.click('[data-record="0"]');
  await page.waitForSelector('[data-record="2"]');
  assert.equal(fs.readFileSync(file,'utf8'), JSON.stringify(modified));
  assert.equal(fs.readFileSync(target,'utf8'),original);
  ok('불러오기 후 복원 전 기록으로 되돌리기');
} finally { await app.close(); }

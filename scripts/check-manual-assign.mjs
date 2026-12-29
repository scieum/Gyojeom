import assert from 'node:assert/strict';
import {launch,newWork,go} from './check-helpers.mjs';
import work from '../lib/work.js';
import fixture from './manual-fixture.cjs';

const ctx=await launch('manual-assign'), {page}=ctx;
try {
  const file=await newWork(ctx), doc=work.readDoc(file);
  work.writeDoc(file,{...doc,...fixture(),work:{...doc.work,enroll_file:'신청.xlsx'}});
  await go(page,'#/work/unassigned');
  await page.click('#unassigned-table [data-student="20101"]');
  await page.waitForSelector('#move-go');
  assert.ok(await page.isEnabled('#move-go'));
  await page.click('#move-cards [data-id="11"]');
  const selects=page.locator('#manual-changes select');
  assert.equal(await selects.count(),2);
  await selects.first().selectOption('0');
  assert.ok(await page.isDisabled('#move-go'));
  await selects.last().selectOption('0');
  assert.match(await page.innerText('#manual-changes output'),/학생하나.*화학[\s\S]*학생둘.*물리학/);
  assert.equal(work.readDoc(file).assignment[0].section_id,null);
  await page.click('#move-go');
  await page.waitForSelector('#assign-table');
  assert.deepEqual(work.readDoc(file).assignment.map(a=>a.section_id),[11,22,12]);
  await go(page,'#/work/unassigned');
  await page.waitForSelector('#unassigned-none');
  console.log('수동 배정 · 동시 이동 · 저장 후 미배정 0명 확인');
} finally { await ctx.app.close(); }

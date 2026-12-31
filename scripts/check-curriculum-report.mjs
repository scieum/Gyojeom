// node scripts/check-curriculum-report.mjs 같은편성표.xlsx 같은편성표.pdf
// 원본은 저장소 밖에 둔다. 파일·덮어쓰기 대화상자만 대체하고 학점은 실제 화면에서 선택한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';

const [xlsx, pdf] = process.argv.slice(2);
assert.ok(xlsx && pdf && fs.existsSync(xlsx) && fs.existsSync(pdf), '같은 나이스 인쇄용 엑셀과 PDF 경로를 차례로 지정하세요.');
const ctx = await launch('report');
const { app, page, queue } = ctx;
page.setDefaultTimeout(12000);
try {
  const work = await newWork(ctx, '2027', '2');
  const file = path.join(path.dirname(work), '2026학년도_입학_편제표.gyojeom');
  const saved = () => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  const modal = page.locator('#report-credits');
  const start = async source => {
    await queue([path.resolve(source)], [0]);
    await page.click('#curriculum-import');
    await modal.waitFor();
    assert.ok(await modal.locator('.cm-btn').isDisabled());
  };
  await page.click('#nav-curriculum');
  let first;
  for (const source of [xlsx, pdf]) {
    const before = saved();
    await start(source);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#curriculum-import:enabled');
    assert.equal(saved(), before);
    await start(source);
    const picks = [];
    for (const row of await modal.locator('.cm-credit-row').all()) {
      const options = row.locator('input:enabled');
      const input = options.nth(picks.length % await options.count());
      picks.push(Number(await input.getAttribute('value')));
      await input.check();
    }
    await modal.locator('.cm-btn').click();
    await page.waitForSelector('#curriculum-import:enabled');
    const data = JSON.parse(saved());
    assert.equal(data.source_file, path.basename(source));
    assert.equal(data.groups.length, picks.length);
    data.groups.forEach((g, i) => {
      assert.equal(g.min, g.max);
      assert.equal(g.min * picks[i], g.credits);
      const subjects = data.subjects.filter(x => x.group === g.name);
      assert.ok(subjects.length >= g.min);
      for (const s of subjects) {
        assert.equal(s.credit, picks[i]);
        assert.equal(s.sems[g.sem], picks[i]);
      }
    });
    await go(page, '#/');
    await page.reload();
    await page.click('#recent-list .recent-row');
    await page.click('#nav-curriculum');
    await page.waitForSelector('#curriculum-table');
    assert.equal(await page.locator('.subj-row').count(), data.subjects.length);
    assert.deepEqual((await page.locator('.sem-total').allInnerTexts()).map(Number), data.file_totals);
    if (first) for (const key of ['subjects', 'groups', 'cca', 'file_totals']) assert.deepEqual(data[key], first[key]);
    first = data;
    console.log(path.extname(source), data.subjects.length, '행, 학점', picks, '취소·저장·재열기 확인');
  }
} finally {
  await app.close();
}

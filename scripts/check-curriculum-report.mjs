// 인수 없이 가상 학기별 묶음 검사. 같은 편성표의 .xlsx와 .pdf 경로를 주면 두 원본도 대조한다.
// 원본은 저장소 밖에 둔다. 파일·덮어쓰기 대화상자만 대체하고 학점은 실제 화면에서 선택한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { launch, newWork, go } from './check-helpers.mjs';

// 같은 파일에서 교양만 있는 학기와 주요 교과가 섞인 학기를 함께 확인한다.
async function makeChoiceReport(file) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('편성표');
  ws.addRow(['구분', '교과(군)', '과목구분', '과목명', '1학년', '', '2학년', '', '3학년', '', '이수학점']);
  ws.addRow(['', '', '', '', '1학기', '2학기', '1학기', '2학기', '1학기', '2학기']);
  for (const col of [5, 7, 9]) ws.mergeCells(1, col, 1, col + 1);
  ws.addRow(['학교지정', '국어', '일반선택', '독서와 작문', 0, 0, 4, 0, 0, 0, 4]);
  const liberal = ['진로와 직업', '생태와 환경', '인간과 철학', '논리와 사고', '인간과 심리', '교육의 이해'];
  const offerings = [liberal.slice(0, 2), ['진로와 직업', '생태와 환경', '대수'], liberal, liberal.slice(0, 4)];
  for (const [i, credits] of [4, 6, 12, 8].entries()) {
    const sem = '선택과목군' + (i + 1);
    const values = Array(6).fill('');
    values[i + 2] = '택' + credits + '학점';
    for (const name of offerings[i]) {
      const type = liberal.slice(2).includes(name) ? '진로선택' : '일반선택';
      ws.addRow(['학생선택', sem, type, name, ...values, credits]);
    }
  }
  ws.addRow(['교과 이수 학점 소계', '', '', '', 0, 0, 8, 6, 12, 8, 34]);
  ws.addRow(['창의적 체험활동 이수 학점(시수) 소계', '', '', '', ...Array(6).fill('3(48)'), 18]);
  ws.addRow(['학기별 총 이수 학점 소계', '', '', '', 3, 3, 11, 9, 15, 11, 52]);
  await wb.xlsx.writeFile(file);
}

const originals = process.argv.slice(2);
assert.ok(!originals.length || (originals.length === 2 && originals.every(f => fs.existsSync(f))),
  '같은 나이스 인쇄용 엑셀과 PDF 경로를 차례로 지정하세요.');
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
  const sample = path.join(ctx.tmp, '학기별 교양과 수학.xlsx');
  await makeChoiceReport(sample);
  let first;
  for (const source of [...originals, sample]) {
    const before = saved();
    await start(source);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#curriculum-import:enabled');
    assert.equal(saved(), before);
    await start(source);
    const picks = [];
    const rows = await modal.locator('.cm-credit-row').all();
    for (const [i, row] of rows.entries()) {
      assert.equal(await row.locator('input:checked').count(), 0);
      assert.deepEqual(await row.locator('input').evaluateAll(nodes => nodes.map(n => Number(n.value))), [2, 3, 4]);
      const options = await row.locator('input:enabled').evaluateAll(nodes => nodes.map(n => Number(n.value)));
      if (source === sample) assert.equal(await row.locator('small').innerText(), '선택과목군' + (i + 1));
      if (source === sample) assert.deepEqual(options, [[2, 4], [3], [2, 3, 4], [2, 4]][i]);
      const pick = source === sample ? [2, 3, 2, 4][i] : options[i % options.length];
      picks.push(pick);
      await row.locator(`input[value="${pick}"]`).check();
      assert.equal(await modal.locator('.cm-btn').isDisabled(), picks.length < rows.length);
    }
    if (source === sample) await page.screenshot({ path: path.join(ctx.tmp, 'named-groups.png') });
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
    if (source === sample) assert.deepEqual(data.groups.map(g => g.min), [2, 2, 6, 2]);
    else if (first) for (const key of ['subjects', 'groups', 'cca', 'file_totals']) assert.deepEqual(data[key], first[key]);
    first = data;
    console.log(path.extname(source), data.subjects.length, '행, 학점', picks, '취소·저장·재열기 확인');
  }
} finally {
  await app.close();
}

// S25 완료 조건 확인: npm run check:s25 — 세로·가로·학생용 편제표 보기와 PDF·HWPX 저장
import assert from 'node:assert';
import fs from 'node:fs';
import JSZip from 'jszip';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const { makeCurriculumXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s25');
const { page, tmp, queue } = ctx;
try {
  const file = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(file);
  await newWork(ctx);

  await go(page, '#/curriculum/view');
  await page.locator('#view-empty').waitFor();
  ok('1: 편제표가 없으면 과목표에서 시작하라고 안내');

  await go(page, '#/curriculum');
  await queue([file]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await page.click('.gyo-title a[href="#/curriculum/view"]');
  await page.locator('#view-vertical').waitFor();
  await checkFrame(page, '#view-vertical');
  // 인쇄용 시안(161:8091): 교과(군)마다 '소계' 줄 — 학기 6칸 뒤 이수 합계
  const subs = await page.locator('#view-vertical .subtotal').allInnerTexts();
  assert.equal(subs[0].replace(/\s+/g, ' ').trim(), '소계 4 4 8', subs.join('\n')); // 국어: 1-1 4 · 1-2 4 · 이수 8
  assert.ok(subs.some((t) => /소계\s+3\s+3\s+6$/.test(t.trim()))); // 교차(음악·미술)는 학기 합계를 반으로
  assert.ok(subs.some((t) => /학생 선택 소계\s+8\s+4\s+12/.test(t)));
  assert.match(await page.locator('.cm-paper h2').innerText(), /2025학년도 입학생 교육과정 편성표/);
  // 같은 그룹(택) 과목들은 그 학기 칸 하나를 세로로 합치고 '택n / 학점' (엑셀 편제표 모양)
  const groupSem = page.locator('#view-vertical .group-sem');
  assert.deepEqual(await groupSem.evaluateAll((list) => list.map((td) => [td.rowSpan, td.innerText.replace(/\s+/g, ' ')])), [[3, '택2 8'], [2, '택1 4']]);
  assert.match(await page.locator('#view-vertical tfoot').innerText(), /교과 계\s+17\s+11\s+12\s+4\s+44/);
  await page.screenshot({ path: path.join(tmp, 's25-vertical.png'), fullPage: true });
  ok('2: 세로 편제표 — 교과(군)별 소계, 학교 지정·학생 선택 소계, 교과 계 44');

  await page.click('#view-horizontal-tab');
  await page.locator('#view-horizontal').waitFor();
  await checkFrame(page, '#view-horizontal');
  // 가로 시안(161:8647): 교과(군)마다 한 줄, 소계, 선택 그룹 줄, 교과 합계·창체·총계
  assert.match(await page.locator('#view-horizontal .group-row').innerText(), /A그룹 택2 · 8학점[\s\S]*화학[\s\S]*B그룹 택1 · 4학점[\s\S]*12/);
  assert.equal(await page.locator('#view-horizontal .cm-options div').count(),5);
  await page.screenshot({path:path.join(tmp,'horizontal.png')});
  assert.match(await page.locator('#view-horizontal .subtotal').nth(1).innerText(), /교과 합계\s+17\s+11\s+12\s+4/);
  ok('3: 가로 편제표 — 학기 6칸에 학교 지정 과목과 선택 그룹(택 n·학점), 소계');

  await page.click('#view-student-tab');
  await page.locator('#view-student').waitFor();
  assert.equal(await page.locator('#view-student .sem-card').count(), 6);
  assert.match(await page.locator('#view-student .sem-card').nth(2).innerText(), /2학년 1학기[\s\S]*A그룹 · 택2 · 8학점[\s\S]*화학/); // 학생용 시안(136:6645)
  ok('4: 학생용 편제표 — 학기 카드 6개, 선택 그룹 택 n과 과목');

  const out = path.join(tmp, 'pdf');
  fs.mkdirSync(out);
  await queue([out]);
  await page.click('#view-pdf');
  await page.locator('#view-notice').waitFor();
  const pdf = path.join(out, '2025학년도_입학_편제표_학생용.pdf');
  assert.equal(fs.readFileSync(pdf).subarray(0, 4).toString(), '%PDF');
  assert.ok(fs.statSync(pdf).size > 5000);
  await page.screenshot({ path: path.join(tmp, 's25.png'), fullPage: true });
  ok('5: 지금 보는 편제표(학생용)를 고른 폴더에 PDF로 저장');

  for (const [kind, label, columns] of [['vertical', '세로', 12], ['horizontal', '가로', 7], ['student', '학생용', 4]]) {
    await page.click(`#view-${kind}-tab`);
    await page.locator(`#view-${kind}`).waitFor();
    await queue([out]);
    await page.click('#view-hwpx');
    const name = `2025학년도_입학_편제표_${label}.hwpx`;
    await page.locator('#view-notice').filter({ hasText: name }).waitFor();
    const zip = await JSZip.loadAsync(fs.readFileSync(path.join(out, name)), { checkCRC32: true });
    assert.equal(await zip.file('mimetype').async('string'), 'application/hwp+zip');
    const section = await zip.file('Contents/section0.xml').async('string');
    assert.ok(section.includes(`colCnt="${columns}"`));
    for (const text of ['공통국어1', '화학', '택2', '44', '62']) assert.ok(section.includes(text), text);
  }
  ok('6: 세로·가로·학생용 한글 편제표의 HWPX 형식과 과목·학점 확인');

  for (const kind of ['vertical', 'horizontal', 'student']) {
    await go(page, '#/work/export');
    const row = page.locator(`#x-view-${kind}-row`);
    assert.equal(await row.locator('.xh-text p').innerText(), 'PDF · HWPX');
    await row.locator('button').click();
    assert.equal(await page.locator('.cs-dialog input:checked').getAttribute('value'), kind + '-pdf');
    await page.locator('.cs-dialog input[value="' + kind + '"]').check();
    await page.keyboard.press('Escape');
    await page.locator('.cs-dialog').waitFor({ state: 'detached' });
  }
  ok('7: 내보내기 목록 세 곳의 PDF · HWPX 표기와 형식 선택 및 취소 확인');

  await go(page, '#/curriculum/check'); // 교육청 제출 파일(검토용)은 점검한 뒤에 (161:16065)
  await page.locator('#check-list').waitFor();
  await go(page, '#/work/export');
  const batch = path.join(tmp, 'batch');
  fs.mkdirSync(batch);
  await page.click('#x-batch');
  assert.ok(await page.isDisabled('#cs-confirm'));
  await page.check('#cs-all');
  assert.equal(await page.locator('.cs-dialog [name=file]:checked').count(), 10);
  await page.screenshot({ path: path.join(tmp, 'batch.png') });
  await page.click('#cs-confirm');
  await page.locator('.cs-summary').waitFor();
  await page.click('.cs-preview summary');
  assert.equal(await page.locator('.cs-preview th').count(), 12);
  assert.match(await page.locator('.cs-preview tbody').innerText(), /최소선택/);
  await page.screenshot({ path: path.join(tmp, 'review.png') });
  await queue([batch]);
  await page.click('#cs-confirm');
  await page.locator('.xh-good, #export-error').first().waitFor();
  assert.equal(await page.locator('#export-error').count(), 0, await page.locator('#export-error').allTextContents().then(a => a.join()));
  const files = fs.readdirSync(batch);
  for (const ext of ['pdf', 'hwpx', 'xlsx']) assert.equal(files.filter(f => f.endsWith('.' + ext)).length, ext === 'xlsx' ? 4 : 3);
  const book = new (createRequire(import.meta.url)('exceljs').Workbook)();
  await book.xlsx.readFile(path.join(batch, files.find(f => f.includes('입력참고용'))));
  assert.match(book.worksheets[0].getCell('A1').text, /참고용/);
  assert.ok(book.worksheets[0].rowCount >= 16);
  const intake = files.find(f => f.endsWith('_교육과정편제표.xlsx'));
  const parsed = await createRequire(import.meta.url)('../lib/curriculum').readCurriculumFile(path.join(batch, intake));
  assert.deepEqual(parsed.file_totals, [17, 11, 12, 4, 0, 0]);
  assert.equal(parsed.subjects.length, 14);
  assert.equal(parsed.groups.length, 2);
  assert.equal(parsed.cca.length, 3);
  ok('8: 전체 선택 후 제출 전 확인, 한 폴더에 10개 저장, 나이스 입력 참고용 표시');

  console.log(`\nS25 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's25.png')}\nPDF: ${pdf}`);
} finally {
  await ctx.app.close();
}

async function checkFrame(page, selector) {
  const result = await page.locator(selector).evaluate(table => {
    const active = document.body.classList.contains('ai-meter-on');
    document.body.classList.add('ai-meter-on');
    const paper = table.closest('.cm-paper');
    const rows = Array.from({length: 60}, () => table.tBodies[0].appendChild(table.tBodies[0].rows[0].cloneNode(true)));
    const bottom = () => table.tFoot.getBoundingClientRect().bottom;
    const before = bottom();
    paper.scrollTop = 300;
    const fixed = paper.scrollTop > 0 && Math.abs(before - bottom()) < 1 && bottom() <= innerHeight - 36 && document.documentElement.scrollHeight <= innerHeight;
    paper.scrollTop = 0;
    rows.forEach(row => row.remove());
    document.body.classList.toggle('ai-meter-on', active);
    return fixed;
  });
  assert.ok(result, selector + ' 고정 합계와 사용량 영역');
}

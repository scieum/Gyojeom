// 교과서 확인: npm run check:textbook (피그마 401:20849 수령 안내 · 401:21242 수령 목록 · 401:21668 주문 뒤 바뀐 학생 · 410:519 주문 기준 정하기 · 408:22895 학생별 수령 확인서)
// 가짜 학교: 수강신청·진급자료를 올리고 편제표(3학년 학교 지정 2과목)를 두어 교과서 탭 셋을 차례로 확인한다.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeEnrollXlsx, makePromoteXlsx } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const Excel = require('exceljs');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

const ctx = await launch('textbook');
const { page, tmp } = ctx;
try {
  await page.setViewportSize({ width: 1000, height: 720 });
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'promote', { enrollFile, promoteFile });
  const doc = read(workFile);
  const cur = c.emptyCurriculum(Number(doc.work.school_year) - Number(doc.work.grade) + 1);
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '일반선택', name: '문학', credit: 4, sems: [0, 0, 0, 0, 4, 0] });
  c.upsertSubject(cur, { area: '학교지정', category: '체육', type: '일반선택', name: '스포츠 생활2', credit: 2, sems: [0, 0, 0, 0, 0, 2] });
  c.writeCurriculum(c.curriculumPath(workFile, doc.work), cur);

  // 1. 수령 안내: 사이드바 '교과서' → 학교 지정 2과목 + 선택 과목, 교과서 없음으로 바꾸면 줄이 흐려지고 요약이 바뀜
  await go(page, '#/work');
  await page.click('#nav-textbooks');
  await page.locator('#textbook-subjects').waitFor();
  assert.deepEqual(await page.locator('.gyo-title a').allInnerTexts(), ['수령 안내', '수령 목록', '학생별', '주문 뒤 바뀐 학생']);
  const text = await page.locator('#textbook-subjects').innerText();
  assert.match(text, /학교 지정[\s\S]*문학[\s\S]*스포츠 생활2/);
  assert.match(text, new RegExp(doc.subject[0].name));
  await page.locator('[data-none$=":1"]').nth(1).click(); // 스포츠 생활2 → 없음
  await page.locator('#textbook-summary', { hasText: '없음 1과목' }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(tmp, 'textbook-subjects.png') });
  ok('1: 수령 안내 — 학교 지정(이 학년 두 학기) + 선택 과목, 교과서 없음 1과목');

  // 2. 수령 목록: 반 칩, 반별 미리보기(묶음 머리 · 합계 · 학생마다 1), 반별 수령 목록과 학생별 수령 확인표 저장
  await page.click('.gyo-title a:has-text("수령 목록")');
  await page.locator('#textbook-table').waitFor();
  assert.match(await page.locator('#textbook-table thead').innerText(), /스포츠 생활2\s*교과서 없음/); // 교과서 없는 과목은 열만 남김 (피그마 632:24954)
  await page.locator('#textbook-classes [data-class="1"]').click();
  await page.locator('#textbook-list-note', { hasText: '3-1' }).waitFor();
  await page.screenshot({ path: path.join(tmp, 'textbook-list.png') });
  const out = path.join(tmp, '반별.xlsx');
  await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, out);
  await page.click('#textbook-classes-save');
  // 저장이 끝날 때까지 (파일 크기가 0보다 크고 더 늘지 않을 때)
  for (let i = 0, last = -1; i < 100; i++) { const size = fs.existsSync(out) ? fs.statSync(out).size : 0; if (size > 0 && size === last) break; last = size; await page.waitForTimeout(150); }
  const book = new Excel.Workbook();
  await book.xlsx.readFile(out);
  assert.equal(book.worksheets[0].name, '전체');
  assert.ok(book.worksheets.length > 2);
  assert.equal(book.getWorksheet('3-1').getCell(1, 5).value, '학교 지정');
  ok(`2: 수령 목록 — 반 칩·미리보기, 반별 수령 목록 ${book.worksheets.length}시트(전체 + 반마다)`);

  // 3. 주문 뒤 바뀐 학생: 기준 없음 → 지금 상태로 정하기 → 학생 한 명의 수강신청을 바꾸면 그 학생이 뜨고, '지금'으로 바꿀 수 있음
  await page.click('.gyo-title a:has-text("주문 뒤 바뀐 학생")');
  await page.locator('#textbook-base').waitFor();
  await page.click('#textbook-base');
  await page.locator('#textbook-base-dialog').waitFor();
  await page.click('#textbook-base-dialog [data-way="now"]');
  await page.click('#textbook-base-ok');
  await page.locator('#textbook-base-note').waitFor();
  const d = read(workFile);
  const d0 = d.enrollment[0];
  const st = d0.student_no;
  const mine = new Set(d.enrollment.filter((e) => e.student_no === st).map((e) => e.subject_id));
  const other = d.subject.find((s) => !mine.has(s.id) && s.group === d.subject.find((x) => x.id === d.enrollment[0].subject_id).group);
  d.enrollment[0] = { ...d.enrollment[0], subject_id: other.id };
  fs.writeFileSync(workFile, JSON.stringify(d));
  await go(page, '#/work/textbooks');
  await go(page, '#/work/textbooks/changed');
  await page.locator('#textbook-changed').waitFor();
  assert.match(await page.locator('#textbook-changed-summary').innerText(), /바뀐 학생 1명/);
  await page.click(`[data-use="${st}:now"]`);
  await page.locator(`[data-use="${st}:now"][aria-pressed="true"]`).waitFor();
  await page.screenshot({ path: path.join(tmp, 'textbook-changed.png') });
  ok('3: 주문 뒤 바뀐 학생 — 지금 상태로 기준, 바뀐 학생 1명, 지금 과목으로 바꾸기');

  // 4. 주문 기준을 주문 때 수강신청 엑셀로: 처음 올린 수강신청 파일을 고르면 그 파일이 기준이 되고, 학생별 '지금'은 다시 주문 때로
  await ctx.app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, enrollFile);
  await page.click('#textbook-base');
  await page.locator('#textbook-base-dialog [data-way="file"][aria-pressed="true"]').waitFor();
  await page.screenshot({ path: path.join(tmp, 'textbook-base-dialog.png') });
  await page.click('#textbook-base-pick');
  await page.locator('#textbook-base-note', { hasText: '수강신청.xlsx' }).waitFor();
  assert.match(await page.locator('#textbook-changed-summary').innerText(), /바뀐 학생 1명/);
  await page.locator(`[data-use="${st}:base"][aria-pressed="true"]`).waitFor();
  ok('4: 주문 기준 정하기 — 주문 때 수강신청 엑셀을 고르면 그 파일이 기준, 바뀐 학생 1명');

  // 5. 학생별 수령 확인서: 바꾼 학생의 주문 때 과목에 ※ 표시와 설명
  const slipFile = path.join(tmp, '확인서.xlsx');
  await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, slipFile);
  await page.click('.gyo-title a:has-text("수령 목록")');
  await page.click('#textbook-slips');
  for (let i = 0, last = -1; i < 100; i++) { const size = fs.existsSync(slipFile) ? fs.statSync(slipFile).size : 0; if (size > 0 && size === last) break; last = size; await page.waitForTimeout(150); }
  const slips = new Excel.Workbook();
  await slips.xlsx.readFile(slipFile);
  const lines = []; slips.eachSheet((ws) => ws.eachRow((r) => lines.push(r.values.map((c) => (c?.richText ? c.richText.map((t) => t.text).join('') : c)).filter(Boolean).join(' '))));
  assert.ok(lines.some((t) => t.includes(`※ ${d.subject.find((x) => x.id === d0.subject_id).name}`) && t.includes('주문 때 과목')));
  assert.equal(lines.filter((t) => t.startsWith('※ 표시 과목은 꼭 받아 가세요')).length, 1);
  ok(`5: 학생별 수령 확인서 — ${slips.worksheets.length}반, ※ 주문 때 과목과 설명 1명`);

  await go(page,'#/work/textbooks/student');
  const receipt=page.locator('.student-view .book-receipt').first(); // 확인서는 학생 순서대로 이어 붙는다
  await receipt.waitFor();
  assert.deepEqual(await receipt.locator('th').allTextContents(), ['번호','과목','구분','받음']);
  assert.equal(await receipt.locator('.book-check').count(),await receipt.locator('tbody tr:not(.none)').count()); // 교과서 없음 줄은 받음 '—'
  assert.equal(await receipt.locator('.ordered small').innerText(),'주문 때 과목');
  assert.equal(await receipt.locator('.book-note:not(.none)').count(),1);
  const pdf=path.join(tmp,'student.pdf');
  await ctx.app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({filePath,canceled:false})},pdf);
  await page.click('#books-print');
  await page.locator('#book-preview section').waitFor();
  assert.equal(await page.locator('#book-preview footer').count(),1);
  // 신청했지만 교과서가 없는 과목: 회색 줄과 안내 (피그마 632:25253)
  assert.match(await page.innerText('#book-preview tr.none'),/스포츠 생활2\s*교과서 없음/);
  assert.match(await page.innerText('#book-preview .book-note.none'),/받을 책이 없어요/);
  await page.locator('#book-preview .book-note.none').first().scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(tmp,'preview-none.png')});
  await page.click('#book-preview .book-scope button:has-text("반별 전체")');
  await page.screenshot({path:path.join(tmp,'preview.png')});
  assert.ok(await page.locator('#book-preview section').count()>1);
  const oneClass=await page.locator('#book-preview section').count();
  await page.click('#book-preview .book-scope button:has-text("모든 학생")');
  await page.locator('#book-preview header output',{hasText:/^\d+명 · A4 \d+장$/}).waitFor();
  assert.ok(await page.locator('#book-preview section').count()>oneClass);
  await page.screenshot({path:path.join(tmp,'preview-all.png')});
  const otherGrade=await page.locator('#book-preview select option:not(:checked)').first().getAttribute('value');
  await page.selectOption('#book-preview select',otherGrade);
  await page.locator('#book-preview header output',{hasText:/작업 파일이 없어요|명 · A4/}).waitFor();
  await page.click('#book-preview .book-scope button:has-text("반별 전체")');
  const pair=page.locator('#book-preview .book-paper.paired').first();
  assert.equal(await pair.locator('section').count(),2);
  assert.equal(await pair.locator('.book-cut').innerText(),'자르는 선');
  assert.equal(await page.locator('#book-preview .book-note:not(.none)').count(),1);
  await page.evaluate(()=>window.print=()=>document.body.dataset.printed='yes');
  await page.click('#book-preview header>button:last-child');
  assert.equal(await page.locator('body').getAttribute('data-printed'),'yes');
  await page.keyboard.press('Escape');
  await page.click('#books-pdf');
  await page.locator('.student-view output',{hasText:'저장했어요'}).waitFor();
  assert.equal(fs.readFileSync(pdf).subarray(0,4).toString(),'%PDF');
  assert.equal(await page.locator('#book-pdf').count(),0);
  ok('6: 학생별 확인서, 반별 전체·모든 학생(학년 고르기) 인쇄 미리보기, 개인 PDF 저장');
  // 휠로 내리면 다음 학생 확인서와 왼쪽 선택이 함께 바뀌고, 반 전체 인쇄는 반 범위로 바로 열린다 (피그마 577:23528)
  assert.equal(await page.locator('.student-view .book-stack').count(),await page.locator('.student-view aside button').count());
  const second=await page.locator('.student-view .book-stack').nth(1).getAttribute('data-index');
  await page.locator('.student-view article').evaluate((a)=>{const p=a.querySelectorAll('.book-stack')[1];a.scrollTop=p.offsetTop-a.offsetTop+2;a.dispatchEvent(new Event('scroll'))});
  await page.locator(`.student-view aside button[data-index="${second}"][aria-pressed="true"]`).waitFor();
  await page.click('#books-class');
  await page.locator('#book-preview .book-scope button[aria-pressed="true"]',{hasText:'반별 전체'}).waitFor();
  assert.ok(await page.locator('#book-preview section').count()>1);
  await page.keyboard.press('Escape');
  ok('6-1: 확인서 이어 보기(휠로 다음 학생 선택), 반 전체 인쇄');

  await page.locator('.student-view aside button').nth(1).click();
  assert.equal(await page.locator(`.student-view .book-stack[data-index="${second}"] .book-note:not(.none)`).count(),0);
  const all=path.join(tmp,'all-slips.xlsx');
  await ctx.app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({filePath,canceled:false})},all);
  await page.click('#books-all');
  await page.locator('.student-view output',{hasText:'저장했어요'}).waitFor();
  const allSlips=new Excel.Workbook();
  await allSlips.xlsx.readFile(all);
  assert.equal(allSlips.worksheets.length,slips.worksheets.length);
  assert.equal(allSlips.worksheets[0].getCell('A2').text,'교과서 수령 확인서');
  ok('7: 학생별 화면에서 전체 확인서 엑셀 저장');
  console.log(`\n교과서 확인 완료. 화면 캡처: ${tmp}`);
} finally {
  await ctx.app.close();
}

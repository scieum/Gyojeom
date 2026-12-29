// S83·S84 완료 조건 확인: npm run check:s84 — 별도 고사실(학생 고르기·더하기 창·배정 판·출석부)과 교사별 감독 설정 (피그마 408:21522~408:22468)
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const root = process.cwd();
const require = createRequire(path.join(root, 'x.js'));
const { launch, go } = await import('./check-helpers.mjs');
const work = require('./lib/work'), tf = require('./lib/timetable-file'), school = require('./lib/school');
const ctx = await launch('s84');
const { page, tmp, app, queue } = ctx;
const out = tmp;
try {
  const dir = path.join(tmp, 'works'); fs.mkdirSync(dir, { recursive: true });
  const year = tf.newYear(2027);
  year.teachers = Array.from({ length: 10 }, (_, i) => ({ id: 't' + i, name: '교사' + String(i + 1).padStart(2, '0') }));
  year.examPolicy = { separate: true, weights: [3, 2, 1, 1] };
  tf.writeYear(dir, year);
  const { filePath } = work.createWorkFile(dir, { schoolYear: 2027, grade: 2 });
  const doc = work.readDoc(filePath);
  doc.student = Array.from({ length: 16 }, (_, i) => ({ student_no: String(20101 + i), name: '학생' + String(i + 1).padStart(3, '0') }));
  for (const [id, name, from, to] of [[1, '물리학', 0, 8], [2, '화학', 8, 16]]) {
    doc.subject.push({ id, group: '선택', name, semester: 1 }); doc.section.push({ id, subject_id: id });
    for (const s of doc.student.slice(from, to)) { const e = { student_no: s.student_no, subject_id: id }; doc.enrollment.push(e); doc.assignment.push({ ...e, section_id: id }); }
  }
  work.writeDoc(filePath, doc);
  const run = (a, p) => school(null, null, filePath, 'exam', a, p);
  await run('rooms', { term: 1, rooms: [{ name: '2-1 교실', kind: '고사실', capacity: 28, columns: 4, rows: 7, location: '본관 3층' }, { name: '2-2 교실', kind: '고사실', capacity: 28, columns: 4, rows: 7, location: '본관 3층' },
    { name: '시청각실', kind: '자습실', capacity: 40 }, { name: '상담실', kind: '별도 고사실', capacity: 4, columns: 2, rows: 2, location: '본관 1층' }] });
  await run('round', 1);
  const entries = [{ date: '2027-04-26', period: 1, key: '선택 · 물리학' }, { date: '2027-04-26', period: 1, key: '선택 · 화학' }];
  await run('schedule', entries);
  await run('special', { ids: ['20105', '20110', '20111'] });
  const a = await run('allocate', entries); assert.equal(a.error, undefined, a.error);
  await run('rules', { id: 't0', avoid: ['2-1 교실'] }); await run('rules', { id: 't2', skip: true }); await run('rules', { id: 't3', max: 2, start: 12 });
  const st = await run('staff', { halls: 1, excluded: [], avoidSubject: true }); assert.equal(st.error, undefined, st.error);

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1000, 720));
  await page.locator('#open-other, #open-other-empty').first().waitFor();
  await queue([filePath]);
  await page.locator('#open-other, #open-other-empty').first().click();
  await page.locator('#work-title').waitFor();
  const shot = async n => { await page.waitForTimeout(500); await page.mouse.move(5, 715); await page.screenshot({ path: path.join(out, n + '.png') }); };
  // 고사실 목록 + 별도 고사실 학생
  await go(page, '#/exam/rooms'); await page.locator('#ex-apart-box').waitFor(); await shot('rooms');
  assert.match(await page.innerText('#ex-apart-box'), /3명[\s\S]*20105 학생005/);
  assert.match(await page.innerText('.ex-sum'), /별도 고사실 1개 4석/);
  // 칩 × 로 빼고, 학번으로 다시 더하기
  await page.click('[data-apart-remove="20111"]');
  await page.waitForFunction(() => !document.querySelector('[data-apart-remove="20111"]'));
  await page.fill('#ex-apart-add', '20111'); await page.dispatchEvent('#ex-apart-add', 'change');
  await page.locator('[data-apart-remove="20111"]').waitFor();
  console.log('OK 별도 고사실 학생 빼기·더하기');
  // 고사실 더하기 창: 별도 고사실을 고르면 안내와 버튼이 바뀐다
  await page.click('#ex-room-add'); await page.check('#new-room-apart');
  await page.dispatchEvent('#ex-room-dialog form', 'input');
  assert.equal(await page.innerText('#new-room-save'), '별도 고사실 더하기');
  await page.fill('#new-room-name', '상담실2'); await page.fill('#new-room-location', '본관 1층'); await page.fill('#new-room-columns', '2'); await page.fill('#new-room-rows', '2'); await page.dispatchEvent('#ex-room-dialog form', 'input');
  await shot('room-add');
  await page.click('#new-room-cancel');
  // 다시 나누고 배정 판
  await go(page, '#/exam/schedule'); await page.locator('#allocate').waitFor(); await page.click('#allocate');
  await page.waitForFunction(() => location.hash === '#/exam/assign'); await page.locator('#ex-apart .ex-card').first().waitFor();
  const widths=await page.locator('.ex-cards').evaluateAll(grids=>grids.map(g=>g.querySelector('.ex-card').getBoundingClientRect().width));
  assert.ok(widths.length>=3&&Math.max(...widths)-Math.min(...widths)<1);
  await page.screenshot({path:path.join(tmp,'rooms-width.png')});
  await shot('board');
  await page.locator('#ex-board .ex-card').first().click();
  await page.locator('.ex-map').waitFor();
  const seats=await page.locator('.ex-map tr').evaluateAll(rows=>rows.map(tr=>[...tr.cells].map(td=>parseInt(td.innerText))));
  assert.ok(seats.length>=2);
  seats.forEach((row,i)=>row.forEach((seat,j)=>assert.equal(seat,j*seats.length+i+1)));
  await page.locator('.ex-map').screenshot({path:path.join(tmp,'seats.png')});
  assert.match(await page.innerText('#ex-apart'), /상담실[\s\S]*물리학[\s\S]*1명[\s\S]*화학[\s\S]*2명/);
  console.log('OK 배정 판 별도 고사실 카드');
  // 출석부: 목록과 종이에 학생마다 과목
  await go(page, '#/exam/roster'); await page.locator('#ex-room-list').waitFor();
  await page.click('#ex-room-list [data-sheet]:has-text("상담실")');
  assert.match(await page.innerText('#ex-sheet'), /별도 고사실 출석부[\s\S]*물리학[\s\S]*화학/);
  assert.equal(await page.isDisabled('#apart-book'), false);
  assert.deepEqual(await page.locator('#ex-sheet .ex-roster-cols table').evaluateAll(ts=>ts.map(t=>[...t.tBodies[0].rows].map(r=>r.cells[0].textContent))),[['1','2'],['3']]);
  await page.locator('#ex-sheet').screenshot({path:path.join(tmp,'roster-two.png')});
  console.log('OK 별도 고사실 출석부');
  // 감독: 교사별 감독 설정
  await go(page, '#/exam/assign'); await page.locator('#ex-assign').waitFor(); await page.click('#ex-assign');
  await page.locator('#ex-rules').waitFor();
  await page.locator('#ex-rule-sum').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('#ex-rule-sum').scrollIntoView({ block: 'start' }));
  await shot('rules');
  assert.match(await page.innerText('#ex-rule-sum'), /한 사람 \d+~\d+번 · 하루 최대 \d+번/);
  assert.match(await page.innerText('#ex-rules'), /3명 설정함/);
  await page.selectOption('[data-rule-avoid="t1"]', '상담실');
  await page.locator('[data-rule-unavoid="t1"]').waitFor();
  await page.uncheck('[data-rule-skip="t4"]');
  await page.waitForFunction(() => /5명 설정함/.test(document.querySelector('#ex-rules')?.innerText));
  const saved = tf.openYear(dir, 2027).examRules;
  assert.deepEqual(saved.t1, { avoid: ['상담실'] }); assert.deepEqual(saved.t4, { skip: true });
  console.log('OK 교사별 감독 설정 저장', JSON.stringify(saved));
  console.log('\nS83·S84 완료 조건 통과. 화면 캡처: ' + out);
} finally { await app.close(); }

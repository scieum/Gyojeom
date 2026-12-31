// S67~S72 완료 조건 확인: npm run check:timetable — 교과 담당·담임·교사 조건·조건 탭을 넣고 시간표를 만들어 학급별·교사별로 보고 엑셀로 저장한다.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const ctx = await launch('timetable');
const { app, page, tmp } = ctx;
// 파일이 바뀔 때까지 기다린다 (최대 5초)
const until = async (fn) => { for (let i = 0; i < 50; i++) { const x = fn(); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } return fn(); };
const year = () => JSON.parse(fs.readFileSync(path.join(tmp, 'works', '2027학년도_시간표.gyojeom'), 'utf8'));
try {
  const workFile = await newWork(ctx, '2027', '2');
  // 2026 입학 편제표: 2학년 1학기 문학·대수 4학점, 2학급 (편제표 화면을 거치지 않고 파일로 넣는다)
  const sems = (n) => [0, 0, n, 0, 0, 0];
  fs.writeFileSync(path.join(path.dirname(workFile), '2026학년도_입학_편제표.gyojeom'), JSON.stringify({
    format: 'gyojeom-curriculum', version: 1, entry_year: 2026, classes: 2, groups: [], cca: [],
    subjects: [
      { id: 1, area: '학교지정', category: '국어', type: '공통과목', name: '문학', note: '', credit: 4, sems: sems(4) },
      { id: 2, area: '학교지정', category: '수학', type: '공통과목', name: '대수', note: '', credit: 4, sems: sems(4) },
    ],
  }));
  // 학생 2명: 진급반 2-1·2-2 (학생별 시간표 확인용 가짜 자료)
  const work = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  work.student = [{ student_no: '10101', name: '가나다', new_class: 1, new_student_no: '20101' }, { student_no: '10102', name: '라마바', new_class: 2, new_student_no: '20201' }];
  fs.writeFileSync(workFile, JSON.stringify(work));
  const addTeacher = async (name) => {
    await page.click('#tt-add');
    await page.locator('#tt-name-grid input').last().fill(name);
    assert.equal(await page.locator('#tt-new-standard').count(),0);
    await page.click('#tt-new-ok');
    await page.locator('#tt-takes th', { hasText: name.split(' ')[1] }).waitFor();
  };
  const take = async (subject, who, n) => {
    const box = page.locator(`#tt-takes input[aria-label="${subject} ${who} 분반 수"]`);
    await box.fill(n);
    await box.press('Tab');
    await page.waitForFunction(([s, w, v]) => document.querySelector(`#tt-takes input[aria-label="${s} ${w} 분반 수"]`)?.value === v, [subject, who, n]);
  };

  await go(page, '#/timetable');
  await page.locator('.tt-item[data-pick="국어"]').click();
  await addTeacher('국어 김○○');
  await addTeacher('국어 박○○');
  await take('문학', '국어 김○○', '1');
  await take('문학', '국어 박○○', '1');
  await page.locator('.tt-item[data-pick="수학"]').click();
  await addTeacher('수학 이○○');
  await take('대수', '수학 이○○', '2');
  assert.equal(await page.locator('.tt-item[data-pick="수학"] .n').count(), 0);
  await page.screenshot({ path: path.join(tmp, 'timetable-subjects.png') });
  ok('1: 교과마다 교사를 더하고 분반 수를 넣으면 남은 분반이 0');

  await page.locator('.tt-item[data-pick="담임"]').click();
  const kim = year().teachers.find((t) => t.name === '국어 김○○').id;
  await page.selectOption('select[data-home="2-2"]', kim);
  await page.locator('#tt-homerooms tr', { hasText: '2-2' }).locator('text=문학 4시간').waitFor();
  assert.equal(year().homerooms['2-2'], kim);
  ok('2: 2-2 담임 김○○ → 김○○이 2-2 문학을 먼저 맡음');

  await go(page, '#/timetable/teachers');
  await page.locator('#tt-teachers tr', { hasText: '국어 박○○' }).click();
  await page.locator('#tt-detail h2', { hasText: '국어 박○○' }).waitFor();
  await page.click('[data-care="4"]');
  await page.locator('[data-care="4"].on').waitFor();
  await page.click('[data-day="2"]');
  await page.locator('[data-day="2"][aria-pressed="false"]').waitFor();
  const park = year().teachers.find((t) => t.name === '국어 박○○');
  assert.deepEqual(park.childcare, { hours: 2, at: 'end' });
  assert.deepEqual(park.offDays, [2]);
  await page.screenshot({ path: path.join(tmp, 'timetable-teachers.png') });
  ok('3: 박○○ 육아시간(끝 2시간)·수요일 안 옴 저장');

  await go(page, '#/timetable/rules');
  await page.click('td[data-fix="4,6"]');
  await page.locator('td[data-fix="4,6"]', { hasText: '창체' }).waitFor();
  assert.deepEqual(year().fixed, [{ day: 4, period: 6, name: '창체' }]);
  // 두 칸 화면(피그마 218:14930): 왼쪽 규칙을 고르면 오른쪽에 자세히, 규칙마다 꼭·되도록·끔
  assert.equal(await page.locator('.tt-rule').count(), 9);
  assert.equal(await page.locator('#tt-fixed td').first().evaluate((n) => Math.round(n.getBoundingClientRect().width)), 44);
  await page.click('[data-strength="spread:hard"]');
  await page.locator('[data-strength="spread:hard"].on').waitFor();
  assert.equal(year().rules.strength.spread, 'hard');
  await page.click('[data-rule="rooms"]');
  await page.locator('#tt-rule-detail h2', { hasText: '특별실' }).waitFor();
  await page.fill('#tt-room-name', '수학실');
  await page.click('#tt-room-add');
  await page.locator('select[data-roomof="2:대수"] option', { hasText: '수학실' }).waitFor({ state: 'attached' });
  await page.selectOption('select[data-roomof="2:대수"]', '수학실');
  await page.waitForFunction(() => document.querySelector('select[data-roomof="2:대수"]')?.value === '수학실');
  assert.deepEqual(year().rooms, { 수학실: 1 });
  ok('4: 금 7교시 전교 공통 창체, 하루에 같은 과목 한 번 = 꼭, 특별실 수학실 1개에 대수');

  await page.click('#tt-solve');
  await page.locator('#tt-progress, #tt-grid').first().waitFor(); // 짜는 중 카드(피그마 162:12103)는 짧게 보였다 사라진다
  await page.locator('#tt-grid').waitFor();
  assert.match(await page.locator('#tt-status').innerText(), /꼭 지킬 조건을 모두 지켰어요/);
  const result = year().terms[1].result;
  assert.equal(result.placed.length, 16);
  assert.ok(!result.placed.some((x) => x.day === 4 && x.period === 6), '금 7교시 비움');
  const parkLessons = result.placed.filter((x) => x.lesson.endsWith('2-1') && x.lesson.includes('문학'));
  assert.ok(parkLessons.every((x) => x.period < 5 && x.day !== 2), '박○○: 6·7교시와 수요일 없음');
  for (const id of new Set(result.placed.map((x) => x.lesson))) {
    const days = result.placed.filter((x) => x.lesson === id).map((x) => x.day);
    assert.equal(new Set(days).size, days.length, `${id}: 하루에 같은 과목 한 번(꼭)`);
  }
  assert.match(await page.locator('#tt-grid').innerText(), /창체/);
  await page.screenshot({ path: path.join(tmp, 'timetable-classes.png'), fullPage: true });
  ok('5: 시간표 만들기 → 학급별 시간표, 조건을 모두 지킴');

  await go(page, '#/timetable/teacher');
  await page.click(`[data-who="${kim}"]`);
  await page.locator('#tt-grid', { hasText: '문학' }).waitFor();
  const out = path.join(tmp, '교사 시간표.xlsx');
  await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, out);
  await page.click('#tt-export');
  await page.locator('#tt-error', { hasText: '저장했어요' }).waitFor();
  assert.ok(fs.statSync(out).size > 0);
  ok('6: 교사별 시간표와 교사 시간표 엑셀 저장');

  await go(page, '#/timetable/classes');
  await page.click('#tt-print');
  await page.locator('.tt-paper h2', { hasText: '2학년 1반' }).waitFor();
  assert.match(await page.locator('.tt-paper').innerText(), /창체/);
  await page.check('#tt-print-all');
  await page.locator('.tt-paper').nth(1).waitFor();
  assert.equal(await page.locator('.tt-paper').count(), 2);
  const pdf = path.join(tmp, '학급 시간표.pdf');
  await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, pdf);
  await page.click('#tt-pdf');
  await page.locator('#tt-print-status', { hasText: '저장했어요' }).waitFor();
  assert.ok(fs.readFileSync(pdf).subarray(0, 4).toString() === '%PDF');
  await go(page, '#/timetable/print/all');
  await page.locator('.tt-print-all tbody tr').nth(2).waitFor();
  assert.equal(await page.locator('.tt-print-all tbody tr').count(), 3);
  await page.screenshot({ path: path.join(tmp, 'timetable-print-all.png') });
  await go(page, '#/timetable/print/teacher');
  await page.locator('.tt-paper h2', { hasText: '국어' }).waitFor();
  await page.screenshot({ path: path.join(tmp, 'timetable-print-teacher.png') });
  ok('7: 학급·교사·전체 교사 시간표 인쇄 화면, 모든 반 한 번에 2장, PDF 저장');

  await go(page, '#/timetable/student');
  await page.click('[data-stu="20201"]');
  await page.locator('.tt-main h2', { hasText: '라마바 · 20201 · 2-2반' }).waitFor();
  assert.match(await page.locator('#tt-grid').innerText(), /문학/);
  await page.screenshot({ path: path.join(tmp, 'timetable-student.png') });
  await go(page, '#/timetable/print/student');
  await page.locator('.tt-paper h2', { hasText: '라마바 (20201)' }).waitFor();
  ok('8: 학생별 시간표(진급반 2-2 라마바)와 학생별 인쇄');

  await go(page, '#/timetable/rooms');
  await page.locator('#tt-room').waitFor();
  assert.match(await page.locator('#tt-grid').innerText(), /대수\s+2-1 · /);
  assert.match(await page.locator('.tt-main .tt-top').innerText(), /겹침 없음/);
  await page.screenshot({ path: path.join(tmp, 'timetable-rooms.png') });
  await go(page, '#/timetable/export');
  await page.locator('#tt-exports').waitFor();
  const xlsx = path.join(tmp, '학급 시간표.xlsx');
  await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, xlsx);
  await page.click('#tt-x-class');
  await page.locator('#tt-x-status', { hasText: '저장했어요' }).waitFor();
  assert.ok(fs.statSync(xlsx).size > 0);
  ok('9: 교실별(수학실, 겹침 없음), 내보내기 화면에서 학급 시간표 엑셀 저장');

  // 교실별 오른쪽 칸(피그마 164:11927): 칸을 고르면 쓰는 반과 옮길 칸, 옮기기
  await go(page, '#/timetable/rooms');
  const before = year().terms[1].result.placed.find((x) => x.lesson.endsWith('대수:2-1'));
  await page.click(`td[data-rslot="${before.day},${before.period}"]`);
  await page.locator('#tt-room-detail h2', { hasText: '수학실' }).waitFor();
  await page.locator('#tt-room-detail [data-rpick]').first().click();
  await page.locator('#tt-room-targets input').first().waitFor();
  await page.screenshot({ path: path.join(tmp, 'timetable-rooms-move.png') });
  const picked = await page.locator('#tt-room-detail [data-rpick].on').getAttribute('data-rpick');
  const was = year().terms[1].result.placed.filter((x) => x.lesson === picked).map((x) => `${x.day},${x.period}`).sort().join();
  await page.locator('#tt-room-targets input').first().check();
  await page.click('#tt-room-move');
  const now = await until(() => { const n = year().terms[1].result.placed.filter((x) => x.lesson === picked).map((x) => `${x.day},${x.period}`).sort().join(); return n !== was && n; });
  assert.notEqual(now, was, '교실별에서 고른 칸으로 옮김');
  ok('10: 교실별 칸 고르기 → 이 시간에 쓰는 반 · 옮길 칸 → 옮기기');

  // 지키지 못한 곳 표(피그마 162:12277): 결과에 남은 되도록 조건을 조건·칸·누구·무엇으로, 보기를 누르면 그 반 시간표
  const y = year();
  y.terms[1].result.issues = [{ level: 'soft', rule: '원하지 않는 시간', day: 0, period: 0, who: '국어 김○○', teacher: kim, what: '문학 2-2 수업이 들어갔어요' }, { level: 'soft', rule: '담임 반 수업은 1교시에', day: 1, period: 2, who: '2-2반', group: '2-2', what: '담임 수업이 1교시가 아니에요' }];
  fs.writeFileSync(path.join(tmp, 'works', '2027학년도_시간표.gyojeom'), JSON.stringify(y));
  await go(page, '#/timetable/classes');
  await page.click('#tt-open-issues');
  await page.locator('#tt-issues tbody tr').nth(1).waitFor();
  assert.match(await page.locator('.tt-main h2').innerText(), /지키지 못한 곳이 2곳/);
  await page.click('[data-issue-filter="담임 반 수업은 1교시에"]');
  assert.equal(await page.locator('#tt-issues tbody tr').count(), 1);
  await page.click('[data-issue="1"]');
  await page.locator('#tt-grid').waitFor();
  assert.equal(await page.inputValue('#tt-pick'), '2-2');
  ok('11: 지키지 못한 곳 표 · 종류별 거르기 · 보기 → 그 반 시간표');

  // 분반 넘기기 (피그마 138:1730): 김○○의 문학 1개를 박○○에게
  await go(page, '#/timetable/teachers');
  await page.locator('#tt-teachers tr', { hasText: '국어 김○○' }).click();
  await page.click('#tt-handoff');
  await page.locator('#tt-ho-to').waitFor();
  await page.selectOption('#tt-ho-to', year().teachers.find((t) => t.name === '국어 박○○').id);
  await page.click('#tt-ho-ok');
  await page.locator('.tt-handoff').waitFor({ state: 'detached' });
  const park2 = year().teachers.find((t) => t.name === '국어 박○○').id;
  await until(() => year().terms[1].takes['2:문학']?.[park2] === 2);
  assert.deepEqual(year().terms[1].takes['2:문학'], { [park2]: 2 });
  ok('12: 분반을 다른 교사에게 넘기기 → 교과 담당 수가 옮겨 감');

  await go(page,'#/timetable');
  await page.click('[data-pick="반별 시수"]');
  await page.selectOption('#tt-allocation select','2:문학');
  assert.match(await page.innerText('#tt-allocation .tt-scroll-hours'),/교과 선생님 \d+명만 보여요/); // 그 교과 선생님만 (피그마 634:24967)
  await page.screenshot({path:path.join(tmp,'class-hours.png')});
  const cells=page.locator('#tt-allocation tbody tr').first().locator('input');
  await cells.nth(0).fill('2');
  assert.ok(await page.locator('#tt-allocation button').isDisabled());
  await cells.nth(1).fill('2'); // 국어 선생님 2명만 보임
  await page.click('#tt-allocation button');
  assert.ok(await until(()=>year().terms[1].allocations?.['2:문학|2-1']));
  await page.click('[data-pick="최종 자료집"]');
  await page.locator('#tt-allocation h3',{hasText:'반별 시수 검증'}).waitFor();
  assert.match(await page.innerText('#tt-allocation'),/배치 전/);
  await page.screenshot({path:path.join(tmp,'report.png')});
  const report=path.join(tmp,'report.xlsx');
  await app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({filePath,canceled:false})},report);
  await page.click('#tt-allocation button');
  await page.getByText('엑셀 저장 완료',{exact:false}).waitFor();
  assert.ok(fs.statSync(report).size>5000);
  ok('13: 2+1+1 분담, 시수 불일치 차단, 최종 자료집 저장');
  console.log(`\n시간표 화면 확인 통과. 화면 캡처: ${path.join(tmp, 'timetable-classes.png')}`);
} finally {
  await app.close();
}

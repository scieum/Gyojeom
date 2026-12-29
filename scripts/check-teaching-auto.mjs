// 시간표 교과 담당: 편제표로 교과·과목을 읽고(분반 만들기 전 과목 포함), 교사 수로 자동 채우기 (사용자 2026-12-29, 피그마 292:16374·292:16673)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, newWork, go } from './check-helpers.mjs';

export function teachingFixture(dir, year = 2027) { // year학년도: 1학년 = year 입학
  const SOC = '사회(역사/도덕 포함)';
  const cur = (entry, subjects, groups = []) => fs.writeFileSync(path.join(dir, `${entry}학년도_입학_편제표.gyojeom`), JSON.stringify({
    format: 'gyojeom-curriculum', version: 1, entry_year: entry, classes: 8, cca: [], groups,
    subjects: subjects.map((x, i) => ({ id: i + 1, type: '일반선택', note: '', category: SOC, ...x })),
  }));
  cur(year, [{ area: '학교지정', name: '통합사회2', credit: 4, sems: [4, 0, 0, 0, 0, 0] }, { area: '학교지정', name: '한국사2', credit: 3, sems: [3, 0, 0, 0, 0, 0] }]);
  cur(year - 1, [{ area: '학생선택', group: '2-1 A그룹', name: '세계사', credit: 4, sems: [0, 0, 0, 0, 0, 0], classes: 4 }], [{ name: '2-1 A그룹', sem: 2, min: 1, max: 1, credits: 4 }]);
  cur(year - 2, [{ area: '학생선택', group: '3-1 A그룹', name: '사회와 문화', credit: 4, sems: [0, 0, 0, 0, 0, 0], classes: 3 }], [{ name: '3-1 A그룹', sem: 4, min: 1, max: 1, credits: 4 }]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ctx = await launch('teaching-auto');
  const { page, tmp } = ctx;
  page.setDefaultTimeout(8000);
  try {
    const work = await newWork(ctx, '2027', '2');
    teachingFixture(path.dirname(work));
    await go(page, '#/timetable');
    await page.click('[data-pick="사회(역사/도덕 포함)"]');
    await page.locator('#tt-takes').waitFor();
    const text = await page.innerText('#tt-takes');
    assert.match(text, /세계사\s*2학년 · 4반\s*분반 만들기 전/);
    assert.match(text, /사회와 문화\s*3학년 · 3반\s*분반 만들기 전/);
    assert.match(await page.innerText('.tt-main'), /분반 23개 · 남은 분반 23개[\s\S]*교사 수를 입력하면/);
    const names=page.locator('#tt-name-grid input');
    await page.fill('#tt-count','10');
    assert.equal(await names.count(),10);
    assert.equal(await names.first().getAttribute('placeholder'),'홍길동');
    assert.equal(await names.first().inputValue(),'');
    assert.doesNotMatch(await page.innerText('.tt-main'),/기준 시수/);
    await names.last().fill('김교사');
    await page.fill('#tt-count','3');
    await page.fill('#tt-count','10');
    assert.equal(await names.last().inputValue(),'김교사');
    await page.click('#tt-new-cancel');
    assert.equal(await names.count(),0);
    await page.fill('#tt-count', '0');
    await page.click('#tt-auto');
    assert.match(await page.innerText('#tt-error'), /교사 수는 1~50/);
    await page.fill('#tt-count', '3');
    await page.click('#tt-auto');
    await page.locator('#tt-takes th:text-is("사회 3")').waitFor();
    assert.match(await page.innerText('.tt-main'), /분반 23개 · 남은 분반 0개/);
    assert.match(await page.innerText('#tt-takes'), /주 시수\s*29\s*29\s*26/);
    const year = JSON.parse(fs.readFileSync(path.join(path.dirname(work), '2027학년도_시간표.gyojeom'), 'utf8'));
    assert.deepEqual(year.teachers.map((t) => t.name), ['사회 1', '사회 2', '사회 3']);
    // 다시 누르면 교사는 그대로 3명, 나눈 것도 같다
    await page.click('#tt-auto');
    await page.waitForTimeout(500);
    assert.equal(JSON.parse(fs.readFileSync(path.join(path.dirname(work), '2027학년도_시간표.gyojeom'), 'utf8')).teachers.length, 3);
    await page.screenshot({ path: path.join(tmp, 'teaching-auto.png') });
    await page.fill('#tt-count','10');
    assert.equal(await names.count(),10);
    assert.equal(await names.first().inputValue(),'사회 1');
    await names.nth(3).fill('김교사');
    await names.nth(4).fill('김교사');
    await page.click('#tt-new-ok');
    assert.match(await page.innerText('#tt-error'),/같은 이름/);
    await names.nth(4).fill('박교사');
    await page.click('#tt-new-ok');
    await page.locator('#tt-takes th:text-is("사회 10")').waitFor();
    const saved=JSON.parse(fs.readFileSync(path.join(path.dirname(work),'2027학년도_시간표.gyojeom'),'utf8'));
    assert.equal(saved.teachers.length,10);
    assert.deepEqual(saved.teachers.slice(0,3),year.teachers);
    assert.deepEqual(saved.teachers.slice(3,5).map(t=>t.name),['김교사','박교사']);
    assert.deepEqual(saved.terms[1].takes,year.terms[1].takes);
    await page.fill('#tt-count','2');
    await page.click('#tt-new-ok');
    assert.match(await page.innerText('#tt-error'),/이미 등록된 교사/);
    await page.fill('#tt-count','10');
    await names.last().fill('이교사');
    await page.click('#tt-auto');
    await page.locator('#tt-takes th:text-is("이교사")').waitFor();
    const final=JSON.parse(fs.readFileSync(path.join(path.dirname(work),'2027학년도_시간표.gyojeom'),'utf8'));
    assert.deepEqual(final.teachers.map(t=>t.id),saved.teachers.map(t=>t.id));
    assert.equal(final.teachers[9].name,'이교사');
    assert.equal(final.teachers[3].name,'김교사');
    assert.match(await page.innerText('.tt-main'),/남은 분반 0개/);
    console.log('교과 담당 자동 채우기 통과', path.join(tmp, 'teaching-auto.png'));
  } finally {
    await ctx.app.close();
  }
}

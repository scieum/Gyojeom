// S14 완료 조건 확인: npm run check:s14
import assert from 'node:assert';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const { makeEnrollXlsx, makePromoteXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('s14', { classes: [8, 8, 3] });
const { page, tmp } = ctx;
const MENU = ['편제표','학생 자료','이동반 편성','진급반','진급 적용','시간표','교과서','운영 관리','내보내기','고사'];
const navNames = () => page.locator('#side a[id^="nav-"]:not(#nav-work):not(#nav-next) > span:first-child').allInnerTexts();
try {
  const enrollFile = path.join(tmp, '수강신청-미배정.xlsx');
  // 김민준(20101)이 1학기에 7과목을 골라 미배정이 생기는 파일 (S7과 같음)
  await makeEnrollXlsx(enrollFile, { edit: (p) => { p.get('20101').add('0:0'); p.get('20101').add('0:1'); } });
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makePromoteXlsx(promoteFile);
  await prepare(ctx, 'assign', { enrollFile, promoteFile, blocks: ['6', '6'] });

  // 어느 작업 화면을 열어도 주제별 메뉴 10개 (진급 적용은 진급반 다음, 피그마 509:22679)
  for (const hash of ['#/work', '#/work/upload/enroll', '#/work/sections', '#/work/assign', '#/work/export']) {
    await go(page, hash);
    await page.locator('#side:not([hidden]) #nav-sections').waitFor();
    const names = await navNames();
    assert.deepEqual(names.slice(0, MENU.length), MENU, `${hash} 메뉴`);
  }
  ok('1: 어느 작업 화면이든 왼쪽에 주제별 메뉴 10개');

  // 수강신청 결과가 있어도 편제표를 별도로 시작할 수 있다.
  await page.click('#nav-curriculum');
  await page.locator('#curriculum-empty #curriculum-import').waitFor();
  await page.click('#nav-sections');
  await page.locator('#sections-form').waitFor();
  await page.click('#nav-operations');
  await page.waitForSelector('#op-menu summary');
  assert.equal(await page.locator('#nav-operations').getAttribute('aria-current'),'page');
  assert.equal(await page.locator('.xh-cols').count(),0);
  await page.click('#nav-export');
  await page.waitForFunction(() => location.hash === '#/work/export');
  ok('2: 편제표 → 분반 → 내보내기를 순서 없이 바로 엶');

  await page.locator('#nav-assign .work-dot').waitFor(); // 미배정 점은 진급 적용 메뉴에
  assert.doesNotMatch(await page.locator('#nav-assign').innerText(),/\d/);
  const n=(await page.locator('#nav-next').innerText()).match(/미배정 (\d+)/)[1];
  assert.match(await page.locator('#nav-next').innerText(), new RegExp(`^다음: 미배정 ${n}명 배정\\s*→$`)); // 화살표는 오른쪽 끝 (시안 147:757)
  await go(page, '#/work/unassigned');
  await page.locator('#unassigned-count').waitFor();
  assert.match(await page.locator('#unassigned-count').innerText(), new RegExp(`미배정 ${n}명`));
  await page.screenshot({ path: path.join(tmp, 's14.png') });
  ok(`3: 진급 적용 상태 점, "다음: 미배정 ${n}명 배정"`);

  console.log(`\nS14 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's14.png')}`);
} finally {
  await ctx.app.close();
}

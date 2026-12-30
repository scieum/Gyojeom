// S11 완료 조건 확인: npm run check:s11
// 나이스에 실제로 올려 보는 것은 사람이 해야 한다. 여기서는 파일이 양식대로 만들어지는지까지 본다.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeEnrollXlsx, makePromoteXlsx } = require('./fixtures.js');
const ExcelJS = require('exceljs');
const { NEIS_HEADER } = require('../lib/export.js');

const ctx = await launch('s11', { classes: [8, 8, 3] });
const { page, tmp, queue, asked } = ctx;
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'assign', { enrollFile, promoteFile });

  // 1) 확정 전에는 버튼이 꺼져 있다
  await go(page, '#/work/export');
  await page.locator('#export-locked').waitFor();
  assert.equal(await page.locator('#neis-save').isDisabled(), true);
  ok('1: 확정 전에는 "나이스 자료 저장" 꺼짐');

  // 2) 완료 조건: 확정 뒤 '나이스 자료 저장'을 누르면 과목·반마다 엑셀 파일이 생긴다
  await go(page, '#/work/confirm');
  await page.click('#confirm-run');
  await page.locator('#confirm-done').waitFor();
  await go(page, '#/work/export');
  await page.click('#x-neis'); // D7: 저장을 누르면 나이스 양식 값 창이 뜬다
  await page.fill('#neis-dept', '7차일반');
  await page.check('#neis-pad');
  const out = path.join(tmp, 'out');
  fs.mkdirSync(out);
  await queue([out]);
  await page.click('#neis-save');
  await page.locator('#neis-saved').waitFor();
  const folder = path.join(out, '나이스_학생편성_2027학년도_3학년');
  const files = fs.readdirSync(folder);
  const doc = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.equal(files.length, doc.section.length + 1); // 이동반 파일 + 00_올리기_목록.xlsx
  assert.ok(files.includes('00_올리기_목록.xlsx'));
  assert.match(await page.locator('#neis-saved').innerText(), new RegExp(`파일 ${doc.section.length}개`));

  // 파일 하나를 열어 칸과 값이 양식대로인지 본다
  const sec = doc.section[0];
  const subj = doc.subject.find((s) => s.id === sec.subject_id);
  const name = files.find((f) => f.endsWith(`_${subj.name}_${sec.index}반.xlsx`) && f.includes(subj.group));
  assert.ok(name, `${subj.name} ${sec.index}반 파일`);
  assert.match(name, /^\d{2}_/); // 올리는 순서 번호
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(folder, name));
  const rows = [];
  wb.worksheets[0].eachRow((r) => rows.push(r.values.slice(1)));
  assert.deepEqual(rows[0], NEIS_HEADER);
  const members = doc.assignment.filter((a) => a.section_id === sec.id);
  assert.equal(rows.length - 1, members.length);
  for (const r of rows.slice(1)) {
    assert.ok(r.every((v) => typeof v === 'string'), '모든 칸이 글자');
    assert.deepEqual(r.slice(0, 5), ['2027', '주간', '일반계', '3', '7차일반']);
    assert.match(r[5], /^0\d$/);
    const st = doc.student.find((s) => s.name === r[7]);
    assert.equal(Number(r[5]), st.new_class);
    assert.equal(Number(r[6]), st.new_number);
  }
  // 올리기 체크리스트: 표시하면 작업 파일에 남는다
  await page.locator('#neis-checklist').waitFor();
  assert.equal(await page.locator('.neis-done').count(), doc.section.length);
  await page.locator('.neis-done').first().check();
  await page.waitForFunction((n) => document.getElementById('neis-progress').textContent === `1/${n}`, doc.section.length);
  const again = JSON.parse(fs.readFileSync(workFile, 'utf8'));
  assert.equal(again.work.neis_export.done.length, 1);
  ok(`2: 파일 ${doc.section.length}개 + 올리기 목록 저장, 체크리스트 표시가 작업 파일에 남음, "${name}"에 학생 ${members.length}명이 진급반·번호로 들어감`);

  // 3) 같은 곳에 다시 저장하면 덮어쓸지 묻고, 넣은 값은 다음에도 남아 있다
  await queue([out], [1]);
  await page.click('#x-neis');
  await page.click('#neis-save');
  await page.waitForTimeout(300);
  assert.match((await asked()).pop(), /같은 이름 파일이 있어요/);
  await go(page, '#/work');
  await go(page, '#/work/export');
  assert.equal(await page.locator('#neis-dept').inputValue(), '7차일반');
  await page.screenshot({ path: path.join(tmp, 's11.png'), fullPage: true });
  ok('3: 다시 저장하면 덮어쓸지 묻고, 학과 값은 작업 파일에 남음');

  // 4) 쓸 수 없는 폴더면 제목에 이유, 아래에 고른 폴더와 할 일 (피그마 '저장 실패' 161:15476). 쓰기 실패는 가짜로 만든다
  await ctx.app.evaluate(() => { const ex = process.mainModule.require('./lib/export'); ex.__write = ex.writeNeis; ex.writeNeis = async () => { throw Object.assign(new Error('x'), { code: 'EPERM' }); }; });
  await queue([out], [0]);
  await page.click('#x-neis');
  await page.click('#neis-save');
  await page.locator('#export-error').waitFor();
  assert.match(await page.locator('#export-error b').innerText(), /저장하지 못했어요 · 이 폴더에 쓸 수 없어요/);
  assert.equal(await page.locator('#export-error p').innerText(), out + ' · 다른 폴더를 골라 주세요');
  assert.equal(await page.locator('#export-retry').count(), 1);
  await ctx.app.evaluate(() => { const ex = process.mainModule.require('./lib/export'); ex.writeNeis = ex.__write; });
  ok('4: 저장 실패 때 이유와 폴더를 나눠 보여 줌');

  console.log(`\nS11 파일 만들기까지 통과. 나이스에 실제로 올려 보는 것은 직접 확인해야 해요. 화면 캡처: ${path.join(tmp, 's11.png')}`);
} finally {
  await ctx.app.close();
}

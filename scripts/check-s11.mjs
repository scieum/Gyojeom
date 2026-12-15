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

const ctx = await launch('s11');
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
  assert.equal(files.length, doc.section.length);
  assert.match(await page.locator('#neis-saved').innerText(), new RegExp(`파일 ${files.length}개`));

  // 파일 하나를 열어 칸과 값이 양식대로인지 본다
  const sec = doc.section[0];
  const subj = doc.subject.find((s) => s.id === sec.subject_id);
  const name = `${subj.group}_${subj.name}-${sec.index}반.xlsx`;
  assert.ok(files.includes(name), name);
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
  ok(`2: 파일 ${files.length}개 저장, "${name}"에 학생 ${members.length}명이 진급반·번호로 들어감`);

  // 3) 같은 곳에 다시 저장하면 덮어쓸지 묻고, 넣은 값은 다음에도 남아 있다
  await queue([out], [1]);
  await page.click('#neis-save');
  await page.waitForTimeout(300);
  assert.match((await asked()).pop(), /덮어쓸까요/);
  await go(page, '#/work');
  await go(page, '#/work/export');
  assert.equal(await page.locator('#neis-dept').inputValue(), '7차일반');
  await page.screenshot({ path: path.join(tmp, 's11.png'), fullPage: true });
  ok('3: 다시 저장하면 덮어쓸지 묻고, 학과 값은 작업 파일에 남음');

  console.log(`\nS11 파일 만들기까지 통과. 나이스에 실제로 올려 보는 것은 직접 확인해야 해요. 화면 캡처: ${path.join(tmp, 's11.png')}`);
} finally {
  await ctx.app.close();
}

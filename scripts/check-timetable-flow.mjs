// 처음부터 끝까지: 편제표 → 수강신청 → 진급반 → 타임 추천 → 분반 → 시간 묶음 → 배정 → 시간표 (npm run check:timetable-flow)
// 가짜 학생 201명·8학급(scripts/fixtures.js)으로 실제 순서대로 해 보고, 학생별 시간표에 든 분반이 다 들어가는지 본다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, newWork, go, ok, placeReal } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeStudents, makeEnrollXlsx, makePromoteXlsx, GROUPS } = require('./fixtures.js');
const c = require('../lib/curriculum.js');
const tf = require('../lib/timetable-file.js');
const ctx = await launch('timetable-flow');
const { page, tmp, queue } = ctx;
page.setDefaultTimeout(20000);
try {
  const workFile = await newWork(ctx);
  const dir = path.dirname(workFile);
  // 2025 입학 편제표: 3-1 학교 지정 문학 4학점 + 학기마다 12과목 중 6과목(4학점), 학급 8
  const cur = c.emptyCurriculum(2025);
  cur.classes = 8;
  cur.groups = GROUPS.map((g, i) => ({ name: `3-${i + 1} ${'AB'[i]}그룹`, sem: 4 + i, min: 6, max: 6, credits: 24 }));
  cur.subjects = [{ id: 1, name: '문학', area: '학교지정', category: '국어', type: '일반선택', note: '', credit: 4, sems: [0, 0, 0, 0, 4, 0] }];
  GROUPS.forEach((g, i) => g.subjects.forEach((name) => cur.subjects.push({ id: cur.subjects.length + 1, name, area: '학생선택', category: '과학', type: '일반선택', note: '', group: cur.groups[i].name, credit: 4, sems: [0, 0, 0, 0, i ? 0 : 4, i ? 4 : 0] })));
  c.writeCurriculum(path.join(dir, '2025학년도_입학_편제표.gyojeom'), cur);

  const students = makeStudents();
  const enroll = path.join(tmp, '수강신청.xlsx'), promote = path.join(tmp, '진급.xlsx');
  await makeEnrollXlsx(enroll, { students });
  await makePromoteXlsx(promote, { students });
  await go(page, '#/work/upload/enroll');
  await queue([enroll]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  await go(page, '#/work/upload/promote');
  await queue([promote]);
  await page.click('#promote-pick');
  await page.locator('#promote-summary').waitFor();
  ok('1: 편제표(문학 + 학기마다 12과목 중 6), 수강신청 201명, 진급반');

  await go(page, '#/curriculum/plans');
  await page.locator('.plan-card').first().waitFor();
  await page.click('[data-plan="A"]');
  await page.locator('.plan-widths').waitFor();
  await go(page, '#/curriculum/plans'); // 2학기 선택 묶음도 A안 (7단계 2학기 시간표)
  await page.locator('.plan-card').first().waitFor();
  await page.selectOption('#plan-sem', '5');
  await page.locator('.plan-card').first().waitFor();
  await page.click('[data-plan="A"]');
  await page.locator('.plan-widths').nth(1).waitFor();
  const ids = await page.locator('tr[data-id]').evaluateAll((rows) => rows.map((r) => r.dataset.id));
  for (const id of ids) await page.fill(`#sec-${id}`, '4');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await placeReal(page);
  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();
  const unassigned = await page.locator('#assign-unassigned').innerText();
  ok(`2: 타임 추천 A안 → 분반 4개씩 → 시간 묶음 → 배정 (${unassigned.replace(/\s+/g, ' ').trim()})`);

  // 교사: 문학 2명, 선택 과목마다 2명이 2분반씩. 교과 담당 표에 넣는 것과 같은 값을 파일로 넣는다.
  const { grades, problems } = tf.gather(dir, 2027, 1, [8, 8, 8]);
  assert.deepEqual(problems, []);
  const data = tf.openYear(dir, 2027);
  const subjects = grades.flatMap((g) => g.subjects);
  for (const s of subjects) {
    const per = s.fixed ? 2 : 2;
    const each = Math.ceil(s.sections.length / per);
    const row = {};
    for (let k = 1; k <= per; k++) {
      const id = `${s.name}${k}`;
      data.teachers.push({ id, name: `${s.name} 교사${k}`, category: s.category ?? '과학', standard: 18 });
      row[id] = Math.min(each, s.sections.length - each * (k - 1));
    }
    data.terms[1].takes[s.key] = row;
  }
  data.homerooms = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`3-${i + 1}`, null]));
  tf.writeYear(dir, data);
  const blocks = grades[0].blocks.length;
  // 타임 6개 × 4교시 = 24칸은 모든 반이 같은 시간이라 반 수업은 11칸 안에: 문학 교사 2명(16시간씩)은 미리 막혀야 한다
  const { precheck } = require('../lib/timetable-precheck.js');
  const warn = precheck(tf.buildInput(dir, data, 1, [8, 8, 8]).input);
  assert.equal(warn.length, 2, warn.join('\n'));
  assert.match(warn[0], /주 16시간인데, 이동반 타임과 공통 시간을 빼면 남는 칸이 11개예요/);
  data.teachers = data.teachers.filter((t) => !t.id.startsWith('문학'));
  for (let k = 1; k <= 4; k++) data.teachers.push({ id: `문학${k}`, name: `문학 교사${k}`, category: '국어', standard: 18 });
  data.terms[1].takes['3:문학'] = { 문학1: 2, 문학2: 2, 문학3: 2, 문학4: 2 };
  tf.writeYear(dir, data);
  assert.deepEqual(precheck(tf.buildInput(dir, data, 1, [8, 8, 8]).input), []);
  ok(`3: 교사 ${data.teachers.length}명, 과목 ${subjects.length}개, 타임 ${blocks}개 — 문학 교사 2명이면 미리 알림, 4명으로 바꿈`);

  await go(page, '#/timetable/classes');
  const started = Date.now();
  await page.click('#tt-solve');
  await page.locator('#tt-grid').waitFor({ timeout: 60000 });
  const took = Date.now() - started;
  const result = tf.openYear(dir, 2027).terms[1].result;
  assert.deepEqual(result.hard, [], result.hard.join('\n'));
  await page.screenshot({ path: path.join(tmp, 'flow-classes.png') });
  ok(`4: 시간표 만들기 ${took}ms, 꼭 지킬 조건을 모두 지킴, 놓인 수업 ${result.placed.length}칸`);

  await go(page, '#/timetable/student');
  await page.locator('#tt-grid').waitFor();
  const first = await page.locator('.tt-main h2').innerText();
  const mobile = await page.locator('#tt-grid td.tt-mobile').count();
  const own = await page.locator('#tt-grid td:has(b)').count();
  await page.screenshot({ path: path.join(tmp, 'flow-student.png') });
  assert.ok(mobile >= 20, `이동반 칸 ${mobile}개`);
  assert.ok(own >= 24, `수업 칸 ${own}개`);
  ok(`5: 학생별 시간표 (${first}) — 수업 ${own}칸 중 이동반 ${mobile}칸`);
  for(const [selector,ext] of [['#tt-one-pdf','pdf'],['#tt-all-xlsx','xlsx']]){
    const dest=path.join(tmp,'student.'+ext);
    await ctx.app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({filePath,canceled:false})},dest);
    await page.click(selector);
    for(let i=0;i<150&&(!fs.existsSync(dest)||fs.statSync(dest).size<500);i++)await page.waitForTimeout(100);
    assert.equal(fs.readFileSync(dest).subarray(0,2).toString(),ext==='pdf'?'%P':'PK');
  }
  ok('6: 학생 개인 PDF와 전체 시간표 엑셀');
  // 이동반 강의실표 (피그마 644:25263): 분반마다 학급 교실, 같은 타임 한 교실엔 한 분반, 같은 과목 분반끼리는 다른 교실
  await go(page, '#/timetable/export');
  await page.locator('#tt-x-moving').waitFor();
  const movingFile = path.join(tmp, 'moving-rooms.xlsx');
  await ctx.app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ filePath, canceled: false }); }, movingFile);
  await page.click('#tt-x-moving');
  await page.locator('#tt-x-status', { hasText: '저장했어요' }).waitFor();
  const roomBook = new (require('exceljs').Workbook)();
  await roomBook.xlsx.readFile(movingFile);
  const roomRows = roomBook.getWorksheet('이동반 강의실').getSheetValues().slice(2).map((r) => r.slice(1));
  assert.ok(roomRows.length >= 24, `분반 ${roomRows.length}줄`);
  assert.ok(roomRows.every((r) => /^\d-\d+$/.test(r[4])), '분반마다 학급 교실');
  const seen = new Set();
  for (const [block, , name, , room] of roomRows) {
    const subject = name.replace(/ \d+반$/, '');
    for (const key of [block + '|' + room, subject + '|' + room]) { assert.ok(!seen.has(key) || roomBook.getWorksheet('확인할 것'), '겹침: ' + key); seen.add(key); }
  }
  // 학년마다 '타임 × 반' 표 (피그마 647:25370): 칸 과목 수 = 분반 수
  const grids = roomBook.worksheets.filter((w) => w.name.endsWith('타임×반'));
  assert.ok(grids.length, '타임×반 시트');
  assert.equal(grids[0].getRow(2).getCell(2).value, '1반');
  const filled = grids.reduce((n, w) => n + w.getSheetValues().slice(3).reduce((m, r) => m + r.slice(2).filter(Boolean).reduce((k, v) => k + String(v).split(' / ').length, 0), 0), 0);
  assert.ok(filled >= roomRows.length / 2 && filled <= roomRows.length, `표 칸 ${filled} · 분반 ${roomRows.length}`);
  ok(`6-1: 이동반 강의실표 ${roomRows.length}줄 — 같은 타임·같은 과목은 다른 교실${roomBook.getWorksheet('확인할 것') ? ' (확인할 것 시트 있음)' : ''}`);

  // 7: 2학기 시간표와 1·2학기 고사까지 있는 학생을 운영 관리에서 조회하고 개인 자료 PDF로 저장 (roadmap v0.8.0 남은 확인)
  const two = tf.gather(dir, 2027, 2, [8, 8, 8]);
  assert.deepEqual(two.problems, []);
  const year2 = tf.openYear(dir, 2027);
  for (const s of two.grades.flatMap((g) => g.subjects)) {
    const each = Math.ceil(s.sections.length / 2), row = {};
    for (let k = 1; k <= 2; k++) {
      year2.teachers.push({ id: `${s.name}${k}`, name: `${s.name} 교사${k}`, category: s.category ?? '과학', standard: 18 });
      row[`${s.name}${k}`] = Math.min(each, s.sections.length - each * (k - 1));
    }
    year2.terms[2].takes[s.key] = row;
  }
  tf.writeYear(dir, year2);
  for (const term of [1, 2]) { // 교사를 더하면 1학기 조건도 바뀌므로 두 학기 모두 다시 만든다
    const solved = await page.evaluate(([f, term]) => window.gyojeom.timetableTask(f, 'solve', { term }), [workFile, term]);
    assert.ok(!solved.error, solved.error);
    assert.deepEqual(tf.openYear(dir, 2027).terms[term].result.hard, []);
  }
  const work = require('../lib/work.js'), { exam, examRoster } = require('../lib/exam.js');
  const doc = work.readDoc(workFile);
  const rooms = [...Array.from({ length: 8 }, (_, i) => ({ name: `고사실${i + 1}`, kind: '고사실', capacity: 30 })), { name: '자습실', kind: '자습실', capacity: 210 }];
  let exams = 0;
  for (const term of [1, 2]) { // 과목마다 다른 교시에 시험 (하루 4교시)
    const keys = examRoster(doc, term).subjects.map((s) => s.key);
    exam(doc, 'rooms', { term, rooms });
    exam(doc, 'allocate', keys.map((key, i) => ({ date: `2027-${term === 1 ? '04' : '09'}-${20 + Math.floor(i / 4)}`, period: i % 4 + 1, key })));
    exams += keys.length;
  }
  work.writeDoc(workFile, doc);
  await go(page, '#/work');
  await go(page, '#/work/ops/2');
  await page.locator('#op-pdf').waitFor();
  const lookup = await page.innerText('#op-list');
  for (const t of [1, 2]) for (const day of '월화수목금') assert.match(lookup, new RegExp(`${t}학기 ${day}요일\\s+\\d+교시 `), `${t}학기 ${day}요일 시간표가 비어 있어요`);
  assert.doesNotMatch(lookup, /재계산 필요|미작성|기준반 미연결/);
  const seats = lookup.match(/고사실\d+ \d+번/g) ?? [];
  assert.ok(seats.length >= 12, `고사 좌석 ${seats.length}줄`); // 학기마다 선택 6과목
  const pdf = path.join(tmp, '개인 자료.pdf');
  await ctx.app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ filePath, canceled: false }); }, pdf);
  await page.click('#op-pdf');
  await page.locator('#op-message').getByText('저장했어요.').waitFor();
  const bytes = fs.readFileSync(pdf);
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF');
  const pages = (bytes.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
  await page.locator('#operations').screenshot({ path: path.join(tmp, 'flow-ops-student.png') });
  ok(`7: 2학기 시간표 + 1·2학기 고사 ${exams}과목 → 운영 관리 학생 조회(두 학기 요일 10줄, 고사 좌석 ${seats.length}줄)와 개인 PDF ${pages}쪽 ${pdf}`);
  console.log(`\n처음부터 끝까지 확인 통과. 화면 캡처: ${path.join(tmp, 'flow-student.png')}`);
} finally {
  await ctx.app.close();
}

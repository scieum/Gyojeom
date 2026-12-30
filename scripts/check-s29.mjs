// S29 완료 조건 확인: npm run check:s29 — 공동교육과정 탭: 학생 더하기, 이동반 배정에서 빼기, 성적·세특 받음, 지우면 다시 배정 대상
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, prepare, go, ok } from './check-helpers.mjs';

const require = createRequire(import.meta.url);
const { makeEnrollXlsx, makePromoteXlsx } = require('./fixtures.js');
const ctx = await launch('s29', { classes: [8, 8, 3] });
const { page, tmp, queue } = ctx;
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
try {
  const enrollFile = path.join(tmp, '수강신청.xlsx');
  const promoteFile = path.join(tmp, '진급자료.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  const workFile = await prepare(ctx, 'assign', { enrollFile, promoteFile });
  // 학번 20101 학생이 신청한 과목 하나를 공동교육과정으로 듣는다고 넣는다
  let doc = read(workFile);
  const subjectId = doc.enrollment.find((e) => e.student_no === '20101').subject_id;
  const subject = doc.subject.find((s) => s.id === subjectId).name;
  assert.ok(doc.assignment.some((a) => a.student_no === '20101' && a.subject_id === subjectId && a.section_id != null));

  await go(page, '#/work/upload/joint');
  await page.locator('#joint-empty').waitFor();
  assert.ok((await page.locator('.gyo-title a').allInnerTexts()).includes('공동교육과정'));
  ok('1: 학생 자료 메뉴에 공동교육과정 탭, 처음에는 비어 있음');

  // D4: 직접 더하기 창 (학생 찾기 · 종류 · 교과(군) · 개설학교 · 학점 · 요일·시간)
  await page.click('#joint-add-open');
  await page.locator('#joint-add-dialog').waitFor();
  const colors = await page.locator('.j-type').evaluateAll(items => items.map(el => getComputedStyle(el).backgroundColor));
  assert.equal(new Set(colors).size, 4);
  await page.fill('#j-no', '20199');
  await page.fill('#j-subject', subject);
  await page.click('#joint-add');
  await page.locator('#joint-errors [role=alert]').waitFor();
  assert.match(await page.locator('#joint-errors').innerText(), /수강신청 결과에 없어요/);
  assert.equal(await page.inputValue('#j-subject'), subject); // 넣은 값은 남김
  await page.fill('#j-no', '');
  await page.type('#j-no', '20101');
  await page.click('.j-hit[data-no="20101"]');
  await page.click('.j-type[data-v="온라인 공동교육과정"]');
  assert.equal(await page.locator('.j-type[aria-pressed="true"]').innerText(), '온라인');
  await page.selectOption('#j-category', '과학');
  await page.fill('#j-school', '○○고등학교');
  await page.selectOption('#j-day', '화');
  await page.fill('#j-time', '7~8교시');
  await page.selectOption('#j-credit', '4');
  await page.click('#joint-add');
  await page.locator('#joint-table').waitFor();
  for (const selector of ['#joint-table .joint-chip', '.joint-filter[data-v="온라인 공동교육과정"]']) {
    assert.equal(await page.locator(selector).first().evaluate(el => getComputedStyle(el).backgroundColor), colors[1]);
  }
  assert.equal(await page.locator('#joint-add-dialog').count(), 0);
  // 피그마 D4: 과목 칸은 한 줄, '수강신청에서 뺌'은 요일·시간 아래 (교과(군)는 자세히 칸에서 고침)
  assert.match(await page.locator('.joint-row').first().innerText(), new RegExp(`20101[\\s\\S]*${subject}[\\s\\S]*온라인[\\s\\S]*○○고등학교[\\s\\S]*화 7~8교시[\\s\\S]*수강신청에서 뺌[\\s\\S]*4[\\s\\S]*기다림`));
  assert.equal(read(workFile).joint[0].category, '과학');
  doc = read(workFile);
  assert.ok(!doc.assignment.some((a) => a.student_no === '20101' && a.subject_id === subjectId));
  ok(`2: 더하기 창 — 없는 학번은 막고, 학생 찾기로 20101 학생 "${subject}"(온라인)를 더하면 그 과목 이동반 배정이 빠짐`);

  // 다시 배정해도 빠지고, 미배정으로 세지 않음
  await go(page, '#/work/assign');
  await page.click('#assign-run');
  await page.locator('#assign-unassigned').waitFor();
  doc = read(workFile);
  assert.ok(!doc.assignment.some((a) => a.student_no === '20101' && a.subject_id === subjectId));
  ok('3: 다시 배정해도 그 과목은 이동반에 넣지 않음');

  await go(page, '#/work/upload/joint');
  await page.locator('.joint-received').first().click();
  await page.waitForFunction(() => document.getElementById('joint-count')?.innerText.includes('받음 1 · 기다림 0'));
  doc = read(workFile);
  assert.equal(doc.joint[0].received, true);
  // 시·도 이름은 학교 정보에서 넣고, 학교 간 과목에 함께 보인다
  await go(page, '#/settings/school');
  await page.locator('#school-form').waitFor();
  await page.fill('#s-region', '꿈 더하기 공동교육과정');
  await page.click('#school-save');
  await go(page, '#/work/upload/joint');
  await page.locator('#joint-table').waitFor();
  await page.screenshot({ path: path.join(tmp, 's29.png'), fullPage: true });
  ok('4: 성적·세특 받음 표시가 작업 파일에 남음 (받음 1 · 기다림 0)');

  // 학생을 고르면 오른쪽 자세히 칸, 거기서 지우기 (먼저 묻는다)
  await page.locator('.joint-row').first().click();
  await page.locator('#joint-detail').waitFor();
  assert.match(await page.locator('#joint-detail').innerText(), /20101 · 공동교육과정 1과목/);
  await queue([], [0]);
  await page.locator('#joint-detail .joint-remove').click();
  await page.locator('#joint-empty').waitFor();
  doc = read(workFile);
  assert.deepEqual(doc.assignment.find((a) => a.student_no === '20101' && a.subject_id === subjectId), { student_no: '20101', subject_id: subjectId, section_id: null, manual: false, recheck: true });
  ok('5: 학생을 고르면 자세히 칸, 지우기 전에 묻고, 지우면 그 과목은 미배정·다시 확인으로 돌아옴');

  // 명단 파일 올리기: 미리 보기에서 확인할 줄(없는 학번)을 보이고, 반영하면 문제없는 줄만 더한다
  const ExcelJS = require('exceljs');
  const roster = path.join(tmp, '공동교육과정_명단.xlsx');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('명단');
  ws.addRow(['학번', '이름', '과목', '종류', '개설학교', '요일', '시간', '학점']);
  ws.addRow(['20102', '이민준', '인공지능 기초', '학교 간', '△△고등학교', '화', '7~8교시', 2]);
  ws.addRow(['20103', '박민준', '천문학', '온라인', '○○온라인학교', '수', '19:00~21:00', 2]);
  ws.addRow(['20999', '학생999', '심리학', '대학', '○○대학교', '토', '10:00~13:00', 2]);
  await wb.xlsx.writeFile(roster);
  await queue([roster]);
  await page.click('#joint-upload');
  await page.locator('#joint-read').waitFor();
  assert.match(await page.locator('#joint-read').innerText(), /3명 읽었어요 · 확인할 줄 1개/);
  assert.match(await page.locator('#joint-preview-bad').innerText(), /20999[\s\S]*우리 학교 학생 중에서 찾지 못했어요/);
  await page.click('#joint-apply');
  await page.locator('#joint-table').waitFor();
  assert.equal(await page.locator('.joint-row').count(), 2);
  await page.click('.joint-filter[data-v="온라인 공동교육과정"]');
  await page.waitForFunction(() => document.querySelectorAll('.joint-row').length === 1);
  assert.match(await page.locator('.joint-row').first().innerText(), /천문학/);
  assert.match(await page.locator('.joint-filter[data-v="학교 간 공동교육과정"]').innerText(), /학교 간\s*1/);
  await page.click('.joint-filter[data-v="all"]');
  await page.waitForFunction(() => document.querySelectorAll('.joint-row').length === 2);
  assert.match(await page.locator('#joint-table').innerText(), /꿈 더하기 공동교육과정/); // 학교 간 과목 아래 시·도 이름
  ok('6: 명단 파일 — 3명 중 없는 학번 1줄은 확인할 줄로, 반영하면 2줄만 더함, 종류별 걸러 보기, 학교 간 아래 시·도 이름');

  // 학생별 이수학점: 편제표(학교 지정 국어 10 + 선택 과목은 모두 4학점, 심화 영어만 과학·나머지 수학)로 세고 국·수·영 상한 초과 표시
  await go(page, '#/work/credits');
  await page.locator('#credits-empty').waitFor();
  const c = require('../lib/curriculum.js');
  const cur = c.emptyCurriculum(2025);
  c.upsertSubject(cur, { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 10, sems: [10, 0, 0, 0, 0, 0] });
  cur.groups.push({ name: '3-1 A그룹', sem: 4, min: 6, max: 6, credits: 24 }, { name: '3-2 B그룹', sem: 5, min: 6, max: 6, credits: 24 });
  doc = read(workFile);
  doc.subject.forEach((x) => c.upsertSubject(cur, { area: '학생선택', group: x.group.startsWith('1') ? '3-1 A그룹' : '3-2 B그룹', category: x.name === '심화 영어' ? '과학' : '수학', type: '일반선택', name: x.name, credit: 4, sems: [0, 0, 0, 0, 0, 0] }));
  cur.standards = { ...c.DEFAULT_STANDARDS, kme_max: 57 };
  c.writeCurriculum(path.join(path.dirname(workFile), '2025학년도_입학_편제표.gyojeom'), cur);
  const kmeSubjects = new Set(doc.subject.filter((x) => x.name !== '심화 영어').map((x) => x.id));
  const expectOver = doc.student.filter((st) => 10 + 4 * doc.enrollment.filter((e) => e.student_no === st.student_no && kmeSubjects.has(e.subject_id)).length > 57).length;
  assert.ok(expectOver > 0 && expectOver < doc.student.length);
  await go(page, '#/work');
  await go(page, '#/work/credits');
  await page.locator('#credits-table').waitFor();
  assert.equal(await page.locator('.credit-row').count(), doc.student.length);
  assert.match(await page.locator('#credits-summary').innerText(), new RegExp(`국·수·영 합 57학점 초과 ${expectOver}명`));
  await page.check('#credits-over-only');
  assert.equal(await page.locator('.credit-row:not([hidden])').count(), expectOver);
  await page.screenshot({ path: path.join(tmp, 's29-credits.png') });
  ok(`7: 학생별 이수학점 — ${doc.student.length}명, 국·수·영 합 상한 초과 ${expectOver}명, 초과만 보기`);

  // 지난 학년도 수강신청 (피그마 395:522): 2학년 때 파일(그때 학번 1xxxx, 같은 이름)을 올리면 선택 과목 학점이 '지난 학년도' 칸에, 학교 지정은 빼고
  await page.uncheck('#credits-over-only');
  assert.equal(await page.locator('#credits-prior [data-prior][data-term="1"]').count(), 2); // 3학년 작업: 1학년 때 · 2학년 때
  const Excel = require('exceljs');
  const priorBook = new Excel.Workbook();
  const priorSheet = priorBook.addWorksheet('2학년');
  priorSheet.addRow(['학번', '이름', doc.subject[0].name, '공통국어1']);
  doc.student.slice(0, 3).forEach((st, i) => priorSheet.addRow(['1' + st.student_no.slice(1), st.name, 1, i === 0 ? 1 : null]));
  priorSheet.addRow(['10999', '없는학생', 1, null]);
  const priorFile = path.join(tmp, '2학년_수강신청결과.xlsx');
  await priorBook.xlsx.writeFile(priorFile);
  await ctx.app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, priorFile);
  await page.click('#credits-prior [data-prior="2"][data-term="1"]');
  await page.locator('#credits-prior', { hasText: /학생 3명 이어 붙임[\s\S]*1명 못 찾음/ }).waitFor();
  const first = page.locator(`.credit-row[data-no="${doc.student[0].student_no}"] td`);
  const cells = await first.allInnerTexts();
  assert.equal(cells[cells.length - 3], '4'); // 지난 학년도 칸: 선택 과목 4, 공통국어1(학교 지정)은 빼고
  await page.setViewportSize({ width: 1000, height: 720 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(tmp, 's29-prior.png') });
  ok('8: 지난 학년도 수강신청 — 이름으로 3명 이어 붙이고 1명 못 찾음, 선택 과목 학점만 지난 학년도 칸에');

  await page.click('[data-prior="2"][data-term="2"]');
  await page.locator('[data-prior-remove="2"][data-term="2"]').waitFor();
  assert.equal((await first.allInnerTexts()).at(-3),'4');
  await first.last().locator('button').click();
  const dialog=page.locator('dialog[open]');
  await dialog.getByLabel('과목').fill('이전학교 선택 과목');
  await dialog.getByLabel('학점').fill('3');
  await dialog.getByText('저장',{exact:true}).click();
  await first.last().getByText('수기 수정',{exact:false}).waitFor();
  assert.equal((await first.allInnerTexts()).at(-3),'7');
  await go(page,'#/work/upload/joint');
  const template=path.join(tmp,'template.xlsx');
  await ctx.app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({filePath,canceled:false})},template);
  await page.click('#joint-template');
  for(let i=0;i<60&&!fs.existsSync(template);i++)await page.waitForTimeout(100);
  await page.waitForTimeout(400);
  const templateBook=new Excel.Workbook();await templateBook.xlsx.readFile(template);
  templateBook.worksheets[0].addRow([doc.student[0].student_no,doc.student[0].name,'추가 과목','학교 간 공동교육과정','국어',3]);
  await templateBook.xlsx.writeFile(template);
  assert.equal((await require('../lib/joint').readJointFile(template))[0].subject,'추가 과목');
  await go(page,'#/curriculum');
  await page.fill('#cur-classes','9');await page.click('#cur-save');
  await page.locator('#cur-save-state',{hasText:'저장 완료'}).waitFor();
  await go(page,'#/work/credits');await page.locator('#credits-table').waitFor();
  await go(page,'#/curriculum');await page.locator('#cur-classes').waitFor();
  assert.equal(await page.inputValue('#cur-classes'),'9');
  await page.screenshot({path:path.join(tmp,'saved.png')});
  ok('9: 학기 추가·중복 방지, 수기 입력, 공통양식 왕복, 학급수 저장 및 재진입');
  console.log(`\nS29 완료 조건 통과. 화면 캡처: ${path.join(tmp, 's29.png')}`);
} finally {
  await ctx.app.close();
}

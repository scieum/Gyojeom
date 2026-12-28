// S1 완료 조건을 실제 프로그램을 띄워 확인한다. 폴더 고르기 창만 가짜로 대신한다.
// 실행: npm run check:s1
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-s1-'));
const folder = path.join(tmp, 'works');
fs.mkdirSync(folder);
// 학교 정보는 처음 한 번 넣는다 (check-school-info에서 확인). 여기서는 가짜 학교를 미리 넣어 둔다
fs.mkdirSync(path.join(tmp, 'userdata'));
fs.writeFileSync(path.join(tmp, 'userdata', 'school.json'), JSON.stringify({ name: '○○고등학교', kind: '일반고', office: '강원특별자치도교육청', classes: [8, 8, 8], joint_region: '', neis: { course: '주간', track: '일반계', dept: '일반학과' } }));

const appRun = await electron.launch({ args: ['.'], env: { ...process.env, GYOJEOM_USER_DATA: path.join(tmp, 'userdata') } });
try {
  await appRun.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
    dialog.showMessageBox = async () => ({ response: 1 }); // 덮어쓰기 질문에는 '취소'
  }, folder);
  const page = await appRun.firstWindow();

  // 1) 처음에는 최근 작업이 없다
  await page.locator('#recent-empty').waitFor();
  console.log('OK 1: 처음 화면에 "최근 작업이 없어요"');

  // 2) 잘못된 학년도는 막는다
  await page.click('#new-work');
  await page.fill('#entry-other', '1999');
  await page.locator('#entry-other').dispatchEvent('change');
  await page.click('.grade-card[data-v="1"]');
  await page.click('#create');
  assert.match(await page.locator('#form-error').innerText(), /학년도/);
  console.log('OK 2: 1999 입력 시 오류 문구');

  // 3) 완료 조건: 2027학년도 3학년으로 만들면 제목이 보이고 파일이 생긴다
  await page.fill('#entry-other', '2025');
  await page.locator('#entry-other').dispatchEvent('change');
  await page.click('.grade-card[data-v="3"]');
  assert.match(await page.locator('#new-summary').innerText(), /2025학년도 입학 · 3학년 \(2027학년도\)/);
  await page.click('#create');
  assert.equal(await page.locator('#work-title').innerText(), '2027학년도 3학년');
  const file = path.join(folder, '2027학년도_3학년.gyojeom');
  assert.ok(fs.existsSync(file));
  await page.screenshot({ path: path.join(tmp, 'work.png') });
  console.log('OK 3: 작업 화면 제목 "2027학년도 3학년", 파일 생성됨');

  // 4) 시작 화면의 최근 작업 목록에 보인다
  await page.click('text=처음으로');
  await page.locator('#recent-list').waitFor();
  assert.match(await page.locator('#recent-list').innerText(), /2025학년도 입학[\s\S]*3학년[\s\S]*2027학년도[\s\S]*고침/);
  console.log('OK 4: 최근 작업 목록에 표시');

  // 5) 같은 이름이면 덮어쓰기 전에 묻고, 취소하면 파일이 그대로다
  const before = fs.readFileSync(file, 'utf8');
  await page.click('#new-work');
  await page.fill('#entry-other', '2025');
  await page.locator('#entry-other').dispatchEvent('change');
  await page.click('.grade-card[data-v="3"]');
  await page.click('#create');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#new-form').count(), 1);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  console.log('OK 5: 같은 이름 → 덮어쓰기 취소 시 파일 그대로');

  console.log(`\nS1 완료 조건 통과. 화면 캡처: ${path.join(tmp, 'work.png')}`);
} finally {
  await appRun.close();
}

// S1 완료 조건을 실제 프로그램을 띄워 확인한다. 작업 파일은 폴더를 묻지 않고 GYOJEOM_WORK_DIR에 만든다.
// 실행: npm run check:s1
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-s1-'));
const folder = path.join(tmp, 'works');
// 학교 정보는 처음 한 번 넣는다 (check-school-info에서 확인). 여기서는 가짜 학교를 미리 넣어 둔다
fs.mkdirSync(path.join(tmp, 'userdata'));
fs.writeFileSync(path.join(tmp, 'userdata', 'school.json'), JSON.stringify({ name: '○○고등학교', kind: '일반고', office: '강원특별자치도교육청', classes: [8, 8, 8], joint_region: '', neis: { course: '주간', track: '일반계', dept: '일반학과' } }));

const appRun = await electron.launch({ args: ['.'], env: { ...process.env, GYOJEOM_USER_DATA: path.join(tmp, 'userdata'), GYOJEOM_WORK_DIR: folder } });
try {
  const page = await appRun.firstWindow();

  // 1) 처음에는 최근 작업이 없다
  await page.locator('#recent-empty').waitFor();
  console.log('OK 1: 처음 화면에 "최근 작업이 없어요"');

  // 2) 잘못된 학년도는 막는다
  await page.click('#new-work');
  await page.fill('#year-other', '1999');
  await page.locator('#year-other').dispatchEvent('change');
  await page.click('.grade-card[data-v="1"]');
  await page.click('#create');
  assert.match(await page.locator('#form-error').innerText(), /학년도/);
  console.log('OK 2: 1999 입력 시 오류 문구');

  // 3) 완료 조건: 2027학년도 3학년으로 만들면 제목이 보이고 파일이 생긴다
  await page.fill('#year-other', '2027');
  await page.locator('#year-other').dispatchEvent('change');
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

  // 5) 같은 작업을 또 만들면 덮어쓰지 않고 그 작업을 연다
  const before = fs.readFileSync(file, 'utf8');
  await page.click('#new-work');
  await page.fill('#year-other', '2027');
  await page.locator('#year-other').dispatchEvent('change');
  await page.click('.grade-card[data-v="3"]');
  await page.click('#create');
  assert.equal(await page.locator('#work-title').innerText(), '2027학년도 3학년');
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  console.log('OK 5: 같은 작업 → 덮어쓰지 않고 그 작업을 엶');

  // 6) 처음 화면의 이번 학년도 카드: 없으면 폴더를 묻지 않고 바로 만들고, 있으면 연다
  await page.click('text=처음으로');
  await page.locator('#quick-works').waitFor();
  const y = new Date().getFullYear() + (new Date().getMonth() >= 7 ? 1 : 0);
  await page.click('.quick-work[data-grade="1"]');
  await page.locator('#work-title').waitFor();
  assert.equal(await page.locator('#work-title').innerText(), `${y}학년도 1학년`);
  assert.ok(fs.existsSync(path.join(folder, `${y}학년도_1학년.gyojeom`)));
  await page.click('text=처음으로');
  assert.match(await page.locator('.quick-work[data-grade="1"]').innerText(), /열기/);
  await page.click('.quick-curriculum[data-grade="2"]');
  await page.waitForFunction(() => location.hash === '#/curriculum');
  assert.ok(fs.existsSync(path.join(folder, `${y}학년도_2학년.gyojeom`)));
  console.log('OK 6: 이번 학년도 카드로 바로 시작, 편제표 카드는 그 입학년도 편제표로');

  // 7) 처음 화면에서 학년도를 넘기면 1·2·3학년 입학년도가 따라 바뀌고, 새 작업 화면도 그 학년도로 열림
  await page.evaluate(() => { location.hash = '#/'; });
  await page.locator('#year-next').waitFor();
  await page.click('#year-next');
  assert.equal(await page.locator('#quick-year').innerText(), `${y + 1}학년도 작업`);
  assert.match(await page.locator('.quick-work[data-grade="1"]').innerText(), new RegExp(`${y + 1}학년도 입학`));
  assert.match(await page.locator('.quick-work[data-grade="3"]').innerText(), new RegExp(`${y - 1}학년도 입학`));
  await page.screenshot({ path: path.join(tmp, 'home.png') });
  await page.click('#new-work');
  assert.equal(await page.locator('.year-card[aria-pressed="true"]').innerText(), `${y + 1}학년도`);
  assert.match(await page.locator('.grade-card[data-v="2"]').innerText(), new RegExp(`${y}학년도 입학`));
  await page.screenshot({ path: path.join(tmp, 'new.png') });
  console.log('OK 7: 학년도를 넘기면 학년마다 입학년도가 자동으로 바뀜 (처음 화면·새 작업)');

  console.log(`\nS1 완료 조건 통과. 화면 캡처: ${path.join(tmp, 'work.png')}`);
} finally {
  await appRun.close();
  fs.rmSync(path.join(tmp, 'userdata'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // 캐시가 쌓여 C 드라이브를 채우지 않게
}

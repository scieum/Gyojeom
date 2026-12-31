// 슬라이스 완료 조건 확인용 공통 도구. 실제 프로그램을 띄우고, 파일·폴더 고르기 창과 질문 창만 가짜로 대신한다.
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function launch(name, { school = true, classes = [8, 8, 8] } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `gyojeom-${name}-`));
  // 학교 정보는 처음 한 번 넣는다. 확인 장치는 가짜 학교를 미리 넣어 두고 시작한다 (school: false면 처음 켠 상태)
  if (school) {
    fs.mkdirSync(path.join(tmp, 'userdata'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'userdata', 'school.json'), JSON.stringify({ name: '○○고등학교', kind: '일반고', office: '강원특별자치도교육청', classes, joint_region: '', neis: { course: '주간', track: '일반계', dept: '일반학과' } }));
  }
  const app = await electron.launch({ args: ['.'], env: { ...process.env, GYOJEOM_USER_DATA: path.join(tmp, 'userdata'), GYOJEOM_WORK_DIR: path.join(tmp, 'works') } });
  // 고르기 창은 queue에 넣어 둔 경로를 차례로 돌려주고, 질문 창은 answers 차례대로 답한다(없으면 첫 버튼).
  await app.evaluate(({ dialog }) => {
    globalThis.__open = [];
    globalThis.__answers = [];
    globalThis.__asked = [];
    globalThis.__nativeBox = dialog.showMessageBox; // 화면 안 알림창을 직접 볼 검사(check-ask)가 되돌려 쓴다
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [globalThis.__open.shift()] });
    dialog.showMessageBox = async (win, opts) => {
      globalThis.__asked.push((opts ?? win).message);
      return { response: globalThis.__answers.shift() ?? 0 };
    };
  });
  const page = await app.firstWindow();
  // 자동 편성 결과 창(피그마 500:22466)이 다음 클릭을 막으면 확인을 눌러 닫는다. 창 자체를 검사할 때는 popups.keep()으로 끈다
  const popup = page.locator('.br-dialog');
  const close = () => popup.locator('button').click();
  await page.addLocatorHandler(popup, close);
  const popups = { keep: () => page.removeLocatorHandler(popup), auto: () => page.addLocatorHandler(popup, close) };
  const queue =(paths, answers = []) => app.evaluate((_, [p, a]) => { globalThis.__open.push(...p); globalThis.__answers.push(...a); }, [paths, answers]);
  const asked = () => app.evaluate(() => globalThis.__asked.splice(0));
  // 검사가 끝나면 프로그램 설정·캐시(userdata)를 지운다. 검사마다 수십 MB씩 남아 C 드라이브를 채웠다 (2026-12-29, 5천 개·54GB).
  // 닫았다 다시 켜는 검사가 있어 닫을 때가 아니라 스크립트가 끝날 때 지운다. 화면 그림·작업 파일은 남긴다
  process.once('exit', () => { try { fs.rmSync(path.join(tmp, 'userdata'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 지우지 못해도 검사 결과는 그대로 */ } });
  return { app, page, tmp, queue, asked, popups };
}

export async function newWork({ page, tmp, queue }, year = '2027', grade = '3') {
  const folder = path.join(tmp, 'works'); // 작업은 폴더를 묻지 않고 GYOJEOM_WORK_DIR에 만들어진다
  await page.click('#new-work');
  // D2 새 작업: 입학년도(다른 입학년도 칸)와 학년 카드
  await page.fill('#year-other', String(year)); // 학년도를 넣으면 학년마다 입학년도가 따라 바뀐다
  await page.locator('#year-other').dispatchEvent('change');
  await page.click(`.grade-card[data-v="${grade}"]`);
  await page.click('#create');
  await page.locator('#work-title').waitFor();
  return path.join(folder, `${year}학년도_${grade}학년.gyojeom`);
}

const go = (page, hash) => page.goto(page.url().replace(/#.*$/, hash));

// 실제 편성에 분반 시간을 놓는다 (진급 적용 이후 단계 검사용). 시간 묶음 화면은 모의안만 다룬다 (2026-12-31)
export async function placeReal(page) {
  const r = await page.evaluate(() => window.gyojeom.placeBlocks(current.filePath, 1, movingTerm()));
  if (r?.error) throw new Error(r.error);
  return r;
}

// 앞 단계들을 화면으로 차례로 해 둔다. upTo: 'enroll' | 'promote' | 'sections' | 'blocks' | 'assign'
export async function prepare(ctx, upTo, { enrollFile, promoteFile, blocks = ['7', '6'], sections = '2' } = {}) {
  const { page, queue } = ctx;
  const steps = ['enroll', 'promote', 'sections', 'blocks', 'assign'];
  const until = steps.indexOf(upTo);
  const workFile = await newWork(ctx);
  await go(page, '#/work/upload/enroll');
  await queue([enrollFile]);
  await page.click('#enroll-pick');
  await page.locator('#enroll-summary').waitFor();
  if (until >= 1 && promoteFile) {
    await go(page, '#/work/upload/promote');
    await queue([promoteFile]);
    await page.click('#promote-pick');
    await page.locator('#promote-summary').waitFor();
  }
  if (until >= 2) {
    await go(page, '#/work/sections');
    await page.locator('#sections-form').waitFor();
    for (let i = 0; i < blocks.length; i++) await page.fill(`#blocks-${i}`, blocks[i]);
    const ids = await page.locator('tr[data-id]').evaluateAll((rows) => rows.map((r) => r.dataset.id));
    for (const id of ids) await page.fill(`#sec-${id}`, sections);
    await page.click('#sections-save');
    await page.locator('#sections-saved').waitFor();
  }
  if (until >= 3) await placeReal(page);
  if (until >= 4) {
    await go(page, '#/work/assign');
    await page.click('#assign-run');
    await page.locator('#assign-unassigned').waitFor();
  }
  return workFile;
}

export { go };

export function ok(msg) {
  console.log(`OK ${msg}`);
}

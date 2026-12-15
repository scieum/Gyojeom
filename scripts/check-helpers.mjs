// 슬라이스 완료 조건 확인용 공통 도구. 실제 프로그램을 띄우고, 파일·폴더 고르기 창과 질문 창만 가짜로 대신한다.
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function launch(name) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `gyojeom-${name}-`));
  const app = await electron.launch({ args: ['.'], env: { ...process.env, GYOJEOM_USER_DATA: path.join(tmp, 'userdata') } });
  // 고르기 창은 queue에 넣어 둔 경로를 차례로 돌려주고, 질문 창은 answers 차례대로 답한다(없으면 첫 버튼).
  await app.evaluate(({ dialog }) => {
    globalThis.__open = [];
    globalThis.__answers = [];
    globalThis.__asked = [];
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [globalThis.__open.shift()] });
    dialog.showMessageBox = async (win, opts) => {
      globalThis.__asked.push((opts ?? win).message);
      return { response: globalThis.__answers.shift() ?? 0 };
    };
  });
  const page = await app.firstWindow();
  const queue = (paths, answers = []) => app.evaluate((_, [p, a]) => { globalThis.__open.push(...p); globalThis.__answers.push(...a); }, [paths, answers]);
  const asked = () => app.evaluate(() => globalThis.__asked.splice(0));
  return { app, page, tmp, queue, asked };
}

export async function newWork({ page, tmp, queue }, year = '2027', grade = '3') {
  const folder = path.join(tmp, 'works');
  fs.mkdirSync(folder, { recursive: true });
  await queue([folder]);
  await page.click('#new-work');
  await page.fill('#school-year', year);
  await page.selectOption('#grade', grade);
  await page.click('#create');
  await page.locator('#work-title').waitFor();
  return path.join(folder, `${year}학년도_${grade}학년.gyojeom`);
}

export function ok(msg) {
  console.log(`OK ${msg}`);
}

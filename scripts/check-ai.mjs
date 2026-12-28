// AI 연결과 도움말 확인: npm run check:ai
// 이 PC에 깔린 Claude Code·Codex의 로그인 상태를 그대로 읽는다. 연결·끊기는 교점 설정(ai.json)만 바꾸고 프로그램 로그인은 건드리지 않는다
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { launch, newWork, go, ok } from './check-helpers.mjs';

const { makeCurriculumXlsx } = createRequire(import.meta.url)('./fixtures.js');

const ctx = await launch('ai');
const { page, tmp } = ctx;
const shot = (name) => page.screenshot({ path: path.join(tmp, `${name}.png`) });
try {
  await page.setViewportSize({ width: 1000, height: 720 });
  await page.locator('#new-work').waitFor();
  await page.click('#side-ai'); // 작업을 열기 전에도 들어온다
  await page.locator('#ai-card-claude').waitFor();
  await go(page, '#/');
  await newWork(ctx);
  await go(page, '#/settings/ai');
  await page.locator('#ai-card-chatgpt').waitFor();
  await page.locator('#nav-ai[aria-current="page"]').waitFor();
  const states = await page.$$eval('[id^="ai-card-"]', (els) => els.map((e) => e.dataset.state));
  for (const s of states) assert.ok(['on', 'off', 'login', 'missing', 'offline'].includes(s), s);
  assert.match(await page.locator('#ai-note').innerText(), /학생 이름·학번을 가린 뒤/);
  await shot('ai');
  ok(`1: AI 연결 카드 2개 (Claude ${states[0]}, ChatGPT ${states[1]}), 작업 전·후 모두 열림`);

  // 로그인된 프로그램이 있으면 연결 → 모델 고르기 → 끊기(확인 창)를 해 본다
  const key = ['claude', 'chatgpt'][states.indexOf('off')];
  if (key) {
    await page.click(`#ai-on-${key}`);
    await page.locator(`#ai-card-${key}[data-state="on"]`).waitFor();
    const second = await page.$eval(`#ai-model-${key}`, (s) => s.options[1].value);
    await page.selectOption(`#ai-model-${key}`, second);
    // 연결하면 짧게 한 번 물어서 오른쪽 아래에 사용량이 뜬다 (실제 구독을 아주 조금 씀)
    await page.locator('#ai-meter').filter({ hasText: /\d+%/ }).waitFor({ timeout: 120000 });
    await go(page, '#/work/sections');
    await page.locator('#ai-meter').filter({ hasText: /\d+%/ }).waitFor();
    await shot('meter');
    ok(`2a: 오른쪽 아래 사용량 "${(await page.locator('#ai-meter').innerText()).replace(/\s+/g, ' ')}" — 다른 화면에서도 보임`);
    await go(page, '#/settings/ai');
    await page.locator(`#ai-model-${key}`).waitFor({ timeout: 60000 }); // 화면을 열 때 두 프로그램의 로그인 상태를 묻느라 늦을 수 있음
    await shot('ai-on');
    await page.click(`#ai-off-${key}`);
    await page.locator('#ai-off-dialog').waitFor();
    await shot('ai-off');
    await page.click('#ai-off-cancel');
    await page.locator(`#ai-card-${key}[data-state="on"]`).waitFor();
    await page.click(`#ai-off-${key}`);
    await page.click('#ai-off-ok');
    await page.locator(`#ai-card-${key}[data-state="off"]`).waitFor();
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'userdata', 'ai.json'), 'utf8'));
    assert.deepEqual([saved[key].on, saved[key].model], [false, second]);
    await go(page, '#/work/sections');
    await page.locator('#ai-meter').waitFor({ state: 'detached' }); // 끊으면 사용량도 사라짐
    ok(`2: ${key} 연결 → 모델 ${second} → 끊기(취소하면 그대로)가 이 PC 설정에만 남음`);
  } else ok('2: 로그인된 AI 프로그램이 없어 연결·끊기는 건너뜀');

  await page.keyboard.press('Control+K');
  await page.fill('#search-input', '도움말');
  await page.keyboard.press('Enter');
  await page.locator('#help-body').waitFor();
  assert.equal(await page.locator('#help-topics [data-topic]').count(), 12);
  await page.click('[data-topic="assign"]');
  assert.match(await page.locator('#help-body').innerText(), /학생 배정과 옮기기[\s\S]*다시 배정/);
  await shot('help');
  await page.fill('#help-search', '육아시간');
  assert.deepEqual(await page.$$eval('#help-topics [data-topic]', (b) => b.map((x) => x.dataset.topic)), ['timetable']);
  assert.match(await page.locator('#help-body h2').innerText(), /시간표/);
  await page.fill('#help-search', '없는말없는말');
  await page.locator('#help-none').waitFor();
  await page.fill('#help-search', '업데이트');
  await page.click('[data-topic="update"]');
  await page.locator('#help-version').filter({ hasText: /\d+\.\d+\.\d+/ }).waitFor();
  ok('3: 찾기(Ctrl K)로 도움말, 주제 12개, 도움말 찾기로 걸러 보기, 교점 업데이트에 지금 버전');

  // 4: 편제표 점검 + AI로 풀어 보기 (시안 1·2번)
  const xlsx = path.join(tmp, '편제표.xlsx');
  await makeCurriculumXlsx(xlsx);
  await go(page, '#/curriculum');
  await ctx.queue([xlsx]);
  await page.click('#curriculum-import');
  await page.locator('#curriculum-table').waitFor();
  await go(page, '#/curriculum/check');
  await page.locator('#check-ai-link').waitFor(); // AI가 없으면 버튼 대신 'AI 연결하기 →'
  if (key) {
    fs.writeFileSync(path.join(tmp, 'userdata', 'ai.json'), JSON.stringify({ [key]: { on: true } }));
    await go(page, '#/curriculum/standards');
    await go(page, '#/curriculum/check');
    await page.click('#check-ai');
    const sent = await page.locator('#ai-send-text').innerText();
    assert.match(sent, /\[학교 지정\][\s\S]*\[점검\] (미충족|지도 필요)/);
    assert.doesNotMatch(sent, /\d{5,}/); // 학번처럼 보이는 숫자 없음
    assert.match(await page.locator('#ai-send-dialog').innerText(), /학생 이름·학번·성적은 들어 있지 않아요/);
    await shot('ai-send');
    await page.click('#ai-send-cancel');
    assert.equal(await page.locator('#check-ai-panel').count(), 0); // 취소하면 보내지 않음
    await page.click('#check-ai');
    await page.click('#ai-send-ok');
    await page.locator('#check-ai-panel').waitFor();
    await page.locator('#check-ai-panel').filter({ hasText: /으로 답했어요|한도|답하지 못했어요/ }).waitFor({ timeout: 180000 });
    await shot('check-ai');
    const items = await page.locator('#check-ai-body > div').count();
    ok(`4: 점검 AI로 풀어 보기 — 보낼 내용 확인 창(취소하면 안 보냄), 오른쪽 AI 설명 ${items}개`);

    // 5: 도움말 + AI에게 묻기 (시안 3번)
    await go(page, '#/settings/help');
    await page.locator('#help-ask-input').waitFor();
    await page.fill('#help-ask-input', '교차 과목은 학점을 어떻게 세요?');
    await page.click('#help-ask-form button[type=submit]');
    assert.match(await page.locator('#ai-send-text').innerText(), /\[교점 도움말\][\s\S]*\[질문\]\s*교차 과목은 학점을 어떻게 세요\?/);
    await page.click('#ai-send-ok');
    await page.locator('#help-ask-answer').filter({ hasText: /으로 답했어요|한도|답하지 못했어요/ }).waitFor({ timeout: 180000 });
    await shot('help-ask');
    await page.click('[data-topic="start"]');
    await page.locator('#help-ask-answer').waitFor(); // 주제를 바꿔도 마지막 답이 남음
    ok('5: 도움말 AI에게 묻기 — 보낼 내용 확인 후 답, 주제를 바꿔도 남음');

    // 6: 타임 추천 + AI 의견 (시안 5번)
    await go(page, '#/curriculum/plans');
    await page.locator('#plan-result .plan-card, #plan-result p').first().waitFor({ timeout: 60000 });
    if (await page.locator('.plan-card').count()) {
      await page.click('#plans-ai');
      assert.match(await page.locator('#ai-send-text').innerText(), /\[A안\][\s\S]*학생 공강/);
      await page.click('#ai-send-ok');
      await page.locator('#plans-ai-panel').filter({ hasText: /으로 답했어요|한도|답하지 못했어요/ }).waitFor({ timeout: 180000 });
      await shot('plans-ai');
      ok('6: 타임 추천 AI 의견 — A·B·C안 숫자만 보내고 카드 아래 의견');
    } else ok('6: 시험 편제표에 타임 구성안이 없어 AI 의견은 건너뜀');

    // 7: 다른 양식 편제표 읽기 (시안 4번) — 가짜 예전 양식 엑셀
    const old = path.join(tmp, '예전 편제표.xlsx');
    const ExcelJS = createRequire(import.meta.url)('exceljs');
    const book = new ExcelJS.Workbook();
    const sh = book.addWorksheet('편제');
    sh.addRow(['구분', '교과', '과목', '학점', '1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '비고']);
    for (const r of [['학교지정', '국어', '공통국어1', 4, 4], ['학교지정', '국어', '공통국어2', 4, '', 4], ['학교지정', '수학', '공통수학1', 4, 4], ['학교지정', '영어', '공통영어1', 4, 4],
      ['2학년 선택(2과목, 8학점)', '과학', '물리학', 4, '', '', 4], ['2학년 선택(2과목, 8학점)', '과학', '화학', 4, '', '', 4], ['2학년 선택(2과목, 8학점)', '과학', '생명과학', 4, '', '', 4]]) sh.addRow(r);
    await book.xlsx.writeFile(old);
    await go(page, '#/curriculum');
    await page.locator('#curriculum-ai').waitFor();
    await ctx.queue([old]);
    await page.click('#curriculum-ai');
    assert.match(await page.locator('#ai-send-text').innerText(), /교점 편제표 JSON[\s\S]*\[파일 내용\][\s\S]*물리학/);
    await page.click('#ai-send-ok');
    await page.locator('#curriculum-ai-table, #curriculum-error').first().waitFor({ timeout: 300000 });
    if (await page.locator('#curriculum-ai-table').count()) {
      assert.match(await page.locator('#curriculum-ai-banner').innerText(), /아직 저장 안 됨/);
      assert.match(await page.locator('#curriculum-ai-table').innerText(), /공통국어1[\s\S]*물리학/);
      await shot('curriculum-ai');
      await page.click('#curriculum-ai-save'); // 이미 편제표가 있어 묻는 창에는 '바꾸기'
      await page.locator('#curriculum-table').waitFor();
      assert.match(await page.locator('#curriculum-table').innerText(), /물리학/);
      ok(`7: 다른 양식 편제표 읽기 — 보낼 내용 확인, 노란 칸 ${await page.locator('.ai-unsure').count()}개 미리 보기, 과목표에 저장`);
    } else ok(`7: AI가 편제표를 읽지 못함 — 오류 안내 "${await page.locator('#curriculum-error').innerText()}"`);

    // 8·9: PDF(Claude만, 파일 그대로)와 예전 엑셀(.xls, 이 PC의 엑셀로 바꿔 읽음)
    const readOld = async (file, label, re) => {
      await go(page, '#/curriculum');
      await page.locator('#curriculum-ai').waitFor();
      await ctx.queue([file]);
      await page.click('#curriculum-ai');
      const sent = await page.locator('#ai-send-dialog').innerText();
      assert.match(sent, re);
      await page.click('#ai-send-ok');
      await page.locator('#curriculum-ai-table, #curriculum-error').first().waitFor({ timeout: 300000 });
      const table = await page.locator('#curriculum-ai-table').count();
      if (table) assert.match(await page.locator('#curriculum-ai-table').innerText(), /공통국어1[\s\S]*물리학/);
      ok(`${label} — ${table ? '과목표 미리 보기까지' : `오류 안내 "${await page.locator('#curriculum-error').innerText()}"`}`);
      if (table) await page.click('#curriculum-ai-discard');
    };
    const html = '<meta charset="utf-8"><table border=1><tr><th>구분</th><th>교과</th><th>과목</th><th>학점</th><th>1-1</th><th>2-1</th></tr>'
      + '<tr><td>학교지정</td><td>국어</td><td>공통국어1</td><td>4</td><td>4</td><td></td></tr><tr><td>2학년 선택(택1, 4학점)</td><td>과학</td><td>물리학</td><td>4</td><td></td><td>4</td></tr>'
      + '<tr><td>2학년 선택(택1, 4학점)</td><td>과학</td><td>화학</td><td>4</td><td></td><td>4</td></tr></table>';
    const pdf = path.join(tmp, '옛 편제표.pdf');
    fs.writeFileSync(pdf, Buffer.from(await ctx.app.evaluate(async ({ BrowserWindow }, h) => {
      const w = new BrowserWindow({ show: false });
      await w.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(h)}`);
      const buf = await w.webContents.printToPDF({});
      w.destroy();
      return buf.toString('base64');
    }, html), 'base64'));
    await readOld(pdf, '8: PDF 편제표 읽기', /PDF[\s\S]*그대로 붙여요[\s\S]*PDF 안의 내용은 그대로 가요/);
    const xls = path.join(tmp, '옛 편제표.xls');
    try {
      execFileSync('powershell', ['-NoProfile', '-Command', '$x=New-Object -ComObject Excel.Application; $x.DisplayAlerts=$false; $w=$x.Workbooks.Open($env:S); $w.SaveAs($env:D,56); $w.Close($false); $x.Quit()'],
        { env: { ...process.env, S: old, D: xls }, windowsHide: true });
    } catch { /* 엑셀 없음 */ }
    if (fs.existsSync(xls)) await readOld(xls, '9: 예전 엑셀(.xls) 편제표 읽기', /글 \d[\d,]*자/);
    else ok('9: 이 PC에 엑셀이 없어 .xls는 건너뜀');
  } else ok('4: AI 연결하기 링크만 확인 (로그인된 AI 프로그램 없음)');
  console.log(`그림: ${tmp}`);
} finally {
  await ctx.app.close();
}

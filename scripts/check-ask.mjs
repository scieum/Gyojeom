// 교점 알림창 (피그마 604:24279): Windows 기본 창 대신 화면 안에 뜨는지, 고른 단추가 돌아오는지 실제 앱에서 본다
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch } from './check-helpers.mjs';

const ctx = await launch('ask');
const { app, page, tmp } = ctx;
page.setDefaultTimeout(6000);
page.on('pageerror', e => console.error(e.message));
const shot = name => page.screenshot({ path: path.join(tmp, name + '.png') });
console.log(tmp);
try {
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = globalThis.__nativeBox; }); // 가짜 질문 창을 빼고 진짜 길로
  // 1) 프로그램 쪽 창: [업데이트 확인] 안내가 화면 안 창으로 뜨고 Esc로 닫힌다
  const done = page.evaluate(() => window.gyojeom.checkUpdate().then(() => 'closed'));
  await page.waitForSelector('dialog.ask[open]');
  assert.equal(await page.textContent('dialog.ask h2'), await app.evaluate(({app})=>app.isPackaged) ? '최신 버전이에요' : '개발 환경에서는 업데이트를 받지 않습니다.');
  await shot('main-side');
  await page.keyboard.press('Escape');
  assert.equal(await done, 'closed');
  assert.equal(await page.locator('dialog.ask').count(), 0);

  // 2) 시안 4종을 그대로 띄우고 단추 순서·색·답을 본다
  const states = {
    latest: { message: '최신 버전이에요', detail: '지금 쓰는 교점 0.8.0이 가장 새 버전이에요.', buttons: ['확인'] },
    confirm: { type: 'question', message: '편성안을 확정할까요?', buttons: ['확정하기', '취소'], defaultId: 0, cancelId: 1,
      detail: '학생 240명 · 분반 36개 · 미배정 0명\n\n확정하면 학생 옮기기와 앞 단계 바꾸기가 잠겨요.\n\n확정한 순간은 버전으로 남아요.' },
    overwrite: { type: 'warning', message: '같은 이름의 파일 2개가 이미 있어요. 덮어쓸까요?', buttons: ['덮어쓰기', '취소'], defaultId: 1, cancelId: 1,
      detail: 'D:\\교육과정\\2026 입학 편제표.xlsx\nD:\\교육과정\\2026 입학 편제표 (학년별).xlsx' },
    failed: { message: '업데이트를 완료하지 못했어요', detail: '현재 버전을 계속 쓸 수 있어요.\n인터넷과 저장 공간을 확인하고 다시 시도해 주세요.', buttons: ['확인'] },
  };
  const expect = { latest: [['확인', 'ask-primary']], confirm: [['취소', ''], ['확정하기', 'ask-primary']],
    overwrite: [['취소', ''], ['덮어쓰기', 'trash-confirm']], failed: [['확인', 'ask-primary']] };
  for (const [name, opts] of Object.entries(states)) {
    const answer = page.evaluate(o => window.ask(o), opts);
    await page.waitForSelector('dialog.ask[open]');
    assert.deepEqual(await page.locator('dialog.ask footer button').evaluateAll(bs => bs.map(b => [b.textContent, b.className])), expect[name]);
    if (name === 'overwrite') assert.equal(await page.evaluate(() => document.activeElement.textContent), '취소'); // 되돌리기 어려운 일은 취소에 먼저
    await shot(name);
    await page.locator('dialog.ask footer button').last().click();
    assert.equal(await answer, 0);
  }
  assert.equal(await page.evaluate(() => { const p = window.confirmAsk('지울까요?', { yes: '지우기', warning: true }); document.querySelector('dialog.ask footer button').click(); return p; }), false);
  console.log('교점 알림창 확인 완료');
} finally {
  await app.close();
}

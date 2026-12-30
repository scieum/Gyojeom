// showMessageBox를 교점 화면 안 알림창(src/ask.js)으로 띄운다. 나머지 dialog 기능(파일 고르기 등)은 그대로.
// 화면이 알림창을 못 띄우면(아직 안 열림·다른 페이지) Windows 기본 창으로 띄운다.
function wrap(dialog, ipcMain) {
  const waits = new Map();
  const original = dialog.showMessageBox;
  let seq = 0;
  ipcMain.on('ask:answer', (event, id, response) => {
    const w = waits.get(id);
    if (w && w.sender === event.sender) { waits.delete(id); w.done(response); }
  });
  async function showMessageBox(win, opts) {
    if (!opts) return dialog.showMessageBox(win); // 창 없이 부른 경우
    // 검사 도구(scripts/check-helpers.mjs)가 가짜 질문 창을 끼워 두었으면 그것이 답한다
    if (dialog.showMessageBox !== original) return dialog.showMessageBox(win, opts);
    const wc = win?.webContents;
    if (!wc || wc.isDestroyed()) return dialog.showMessageBox(opts);
    const ready = await wc.executeJavaScript("typeof window.ask === 'function'").catch(() => false);
    if (!ready || wc.isDestroyed()) return dialog.showMessageBox(win, opts);
    const cancel = (opts.buttons?.length ?? 1) > 1 ? opts.cancelId ?? opts.buttons.length - 1 : 0;
    const { title, ...rest } = opts; // 제목줄 글자는 화면 창에 없다
    const id = ++seq;
    return new Promise((resolve) => {
      // 답 없이 화면이 바뀌거나 닫히면 취소로 본다
      const stop = (_e, _url, inPlace) => { if (!inPlace) finish(cancel); }; // #주소만 바뀌는 건 그대로
      const finish = (response) => {
        waits.delete(id);
        wc.removeListener('did-start-navigation', stop);
        wc.removeListener('destroyed', stop);
        resolve({ response: Number.isInteger(response) && response >= 0 && response < (opts.buttons?.length ?? 1) ? response : cancel, checkboxChecked: false });
      };
      waits.set(id, { sender: wc, done: finish });
      wc.on('did-start-navigation', stop);
      wc.once('destroyed', stop);
      wc.send('ask:show', id, rest);
    });
  }
  return Object.assign(Object.create(dialog), { showMessageBox });
}
module.exports = { wrap };

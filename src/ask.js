// 교점 알림창 (피그마 604:24279): Windows 기본 알림창 대신 화면 안에 띄운다.
// 받는 값은 Electron showMessageBox와 같다 {message, detail, buttons, cancelId, defaultId, type}. 고른 단추 번호를 돌려준다.
// 단추는 오른쪽 아래 [취소][할 일] 순서. 할 일은 파랑, type 'warning'이면 빨강. Esc는 취소.
(() => {
  window.ask = ({ message = '', detail = '', buttons = ['확인'], cancelId, defaultId, type } = {}) => new Promise((resolve) => {
    const cancel = buttons.length > 1 ? cancelId ?? buttons.length - 1 : 0;
    let answer = cancel;
    const box = document.createElement('dialog');
    box.className = 'home-trash ask';
    const title = document.createElement('h2');
    title.textContent = message;
    box.append(title);
    if (detail) {
      const p = document.createElement('p');
      p.textContent = String(detail).replace(/\n{2,}/g, '\n'); // 빈 줄 없이 문장마다 한 줄 (시안과 같게)
      box.append(p);
    }
    const foot = document.createElement('footer');
    const order = buttons.map((_, i) => i).sort((a, b) => (b === cancel) - (a === cancel));
    for (const i of order) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = buttons[i];
      if (i !== cancel || buttons.length === 1) b.className = type === 'warning' ? 'trash-confirm' : 'ask-primary';
      if (i === (defaultId ?? (type === 'warning' ? cancel : order.at(-1)))) b.autofocus = true;
      b.onclick = () => { answer = i; box.close(); };
      foot.append(b);
    }
    box.append(foot);
    box.onclose = () => { box.remove(); resolve(answer); };
    document.body.append(box);
    box.showModal();
  });
  // confirm() 대신: [취소][yes] 두 단추, yes를 고르면 true. 되돌리기 어려운 일은 warning으로 빨간 단추
  window.confirmAsk = (message, { detail, yes = '확인', warning } = {}) =>
    window.ask({ message, detail, buttons: [yes, '취소'], cancelId: 1, type: warning ? 'warning' : 'question' }).then((r) => r === 0);
  // 프로그램 쪽에서 띄우라고 보낸 창 (lib/ask-box.js)
  window.gyojeom?.onAsk?.((id, opts) => window.ask(opts).then((r) => window.gyojeom.answerAsk(id, r)));
})();

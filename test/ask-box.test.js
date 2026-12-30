const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { wrap } = require('../lib/ask-box');

function setup(ready) {
  const ipc = new EventEmitter();
  const calls = [];
  const native = { showMessageBox: async (...a) => { calls.push(a); return { response: 9 }; }, showOpenDialog: () => 'open' };
  const wc = Object.assign(new EventEmitter(), {
    sent: [], destroyed: false, isDestroyed() { return this.destroyed; },
    executeJavaScript: async () => ready, send(...a) { this.sent.push(a); },
  });
  return { ipc, calls, wc, win: { webContents: wc }, dialog: wrap(native, { on: (n, f) => ipc.on(n, f) }) };
}

test('화면이 준비 안 됐으면 Windows 창, 다른 dialog 기능은 그대로', async () => {
  const s = setup(false);
  assert.deepStrictEqual(await s.dialog.showMessageBox(s.win, { message: 'a' }), { response: 9 });
  assert.strictEqual(s.calls.length, 1);
  assert.strictEqual(s.dialog.showOpenDialog(), 'open');
});

test('검사 도구가 끼운 가짜 창이 있으면 화면 안 창 대신 그것이 답한다', async () => {
  const s = setup(true);
  const native = Object.getPrototypeOf(s.dialog);
  native.showMessageBox = async () => ({ response: 4 });
  assert.deepStrictEqual(await s.dialog.showMessageBox(s.win, { message: 'a', buttons: ['a', 'b'] }), { response: 4 });
  assert.strictEqual(s.wc.sent.length, 0);
});

test('화면 안 창: 고른 단추를 돌려주고, 이상한 답·다른 창의 답·창 닫힘은 취소', async () => {
  const s = setup(true);
  const opts = { title: '교점 업데이트', message: 'm', buttons: ['확정하기', '취소'], cancelId: 1 };
  let p = s.dialog.showMessageBox(s.win, opts);
  await new Promise((r) => setImmediate(r));
  const [channel, id, sent] = s.wc.sent[0];
  assert.strictEqual(channel, 'ask:show');
  assert.strictEqual(sent.title, undefined);
  s.ipc.emit('ask:answer', { sender: {} }, id, 0); // 다른 창이 보낸 답은 무시
  s.ipc.emit('ask:answer', { sender: s.wc }, id, 0);
  assert.strictEqual((await p).response, 0);

  p = s.dialog.showMessageBox(s.win, opts);
  await new Promise((r) => setImmediate(r));
  s.ipc.emit('ask:answer', { sender: s.wc }, s.wc.sent[1][1], 7);
  assert.strictEqual((await p).response, 1);

  p = s.dialog.showMessageBox(s.win, opts);
  await new Promise((r) => setImmediate(r));
  s.wc.emit('did-start-navigation', {}, 'x#/a', true); // #주소만 바뀌면 그대로
  s.wc.emit('destroyed');
  assert.strictEqual((await p).response, 1);
  assert.strictEqual(s.calls.length, 0);
});

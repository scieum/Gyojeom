const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAi, loggedIn } = require('../lib/ai');

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ai-')), 'ai.json');

test('로그인 상태 읽기', () => {
  assert.equal(loggedIn('claude', { code: 0, out: '{"loggedIn": true}' }), true);
  assert.equal(loggedIn('claude', { code: 1, out: '{"loggedIn": false}' }), false);
  assert.equal(loggedIn('claude', { code: 1, out: 'garbled' }), false);
  assert.equal(loggedIn('chatgpt', { code: 0, out: 'Logged in using ChatGPT' }), true);
  assert.equal(loggedIn('chatgpt', { code: 1, out: 'Not logged in' }), false);
});

test('없음 · 로그인 필요 · 연결 안 함 · 연결됨', async () => {
  const file = tmp();
  let claudeIn = false;
  const ai = createAi({
    file,
    find: async (cmd) => (cmd === 'claude' ? 'claude.exe' : null),
    exec: async (_f, args) => (args.includes('login') && !args.includes('status')
      ? ((claudeIn = true), { code: 0, out: '' })
      : { code: 0, out: JSON.stringify({ loggedIn: claudeIn }) }),
  });
  let s = await ai.status();
  assert.equal(s.chatgpt.state, 'missing');
  assert.equal(s.claude.state, 'login');
  await ai.login('claude'); // 로그인에 성공하면 바로 연결한다
  assert.equal((await ai.status()).claude.state, 'on');
  ai.set('claude', { on: false, model: 'opus' }); // 연결 끊기는 교점에서만 끊고 프로그램 로그인은 둔다
  s = await ai.status();
  assert.equal(s.claude.state, 'off');
  assert.equal(s.claude.model, 'opus');
  assert.throws(() => ai.set('claude', { model: 'rm -rf' }));
  assert.throws(() => ai.set('other', { on: true }));
});

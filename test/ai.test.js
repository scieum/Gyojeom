const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAi, loggedIn, codexUsage, claudeUsage, codexLimits } = require('../lib/ai');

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

test('묻기: 켜 둔 AI만, 한도·실패·학번 막기', async () => {
  const file = tmp();
  const sent = [];
  const events = [
    { type: 'rate_limit_event', rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.24, resetsAt: 1 }, seven_day: { utilization: 0.17, resetsAt: 2 } } } },
    { type: 'result', is_error: false, result: ' 답이에요 ' },
  ];
  let reply = { code: 0, stdout: events.map((e) => JSON.stringify(e)).join('\n'), out: '' };
  const ai = createAi({ file, find: async () => 'x.exe', exec: async (_f, args, o) => {
    if (args.includes('status')) return { code: 0, out: args.includes('--json') ? '{"loggedIn": true}' : 'Logged in using ChatGPT' };
    sent.push([args, o?.input]);
    return reply;
  } });
  assert.match((await ai.ask('질문')).error, /연결된 AI가 없어요/);
  ai.set('claude', { on: true, model: 'opus' });
  assert.deepEqual(await ai.ask('편제표 점검'), { key: 'claude', model: 'opus', answer: '답이에요' });
  assert.deepEqual(ai.usage(), [{ key: 'claude', limit: false, at: ai.usage()[0].at, windows: [{ win: '5h', pct: 24, resetsAt: 1 }, { win: 'wk', pct: 17, resetsAt: 2 }] }]);
  const [args, input] = sent.at(-1);
  assert.equal(input, '편제표 점검'); // 글은 인자가 아니라 stdin으로
  assert.ok(args.includes('--tools') && args[args.indexOf('--tools') + 1] === '' && args.includes('opus'));
  reply = { code: 1, stdout: '', out: 'Claude AI usage limit reached' };
  assert.equal((await ai.ask('질문')).limit, true);
  assert.equal((await ai.status()).claude.state, 'limit'); // AI 연결 화면에 '한도 다 참'
  ai.set('chatgpt', { on: true });
  sent.length = 0;
  await ai.ask('질문'); // Claude 한도면 켜 둔 ChatGPT로 넘어간다
  assert.equal(sent.length, 2);
  assert.equal(sent[1][0][0], 'exec');
  // 가볍게: 기본은 Sonnet·GPT-6.2 Sol, 생각은 적게, 짧은 안내문, Codex는 안 쓰는 기능 끔
  assert.ok(['--effort', 'low', '--system-prompt'].every((a) => sent[0][0].includes(a)));
  assert.ok(['gpt-6.2-sol', '--ignore-user-config', 'model_reasoning_effort=low', 'features.plugins=false'].every((a) => sent[1][0].includes(a)));
  assert.equal((await ai.status()).chatgpt.model, 'gpt-6.2-sol');
  ai.set('chatgpt', { on: false });
  reply = { code: 1, stdout: 'oops', out: '' };
  assert.match((await ai.ask('질문')).error, /답하지 못했어요/);
  await assert.rejects(ai.ask('20301 김철수'), /학번처럼/);
});

test('Codex 사용량: 기록 파일의 마지막 rate_limits', () => {
  const line = (pct, reached = null) => JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', rate_limits: { primary: { used_percent: pct, window_minutes: 10080, resets_at: 9 }, secondary: null, rate_limit_reached_type: reached } } });
  assert.deepEqual(codexUsage(['{"type":"session_meta"}', line(12), line(13)].join('\n')), { usage: [{ win: 'wk', pct: 13, resetsAt: 9 }], limit: false });
  assert.equal(codexUsage(line(100, 'primary')).limit, true);
  assert.deepEqual(codexUsage(''), { usage: null, limit: false });
});

test('PDF 붙이기: Claude만, 그 파일 하나만 든 폴더에서 읽기만', async () => {
  const file = tmp();
  const pdf = path.join(path.dirname(file), '원본.pdf');
  fs.writeFileSync(pdf, '%PDF-1.4 가짜');
  const seen = [];
  const ai = createAi({ file, find: async () => 'x.exe', exec: async (_f, args, o) => {
    if (args.includes('status')) return { code: 0, out: args.includes('--json') ? '{"loggedIn": true}' : 'Logged in using ChatGPT' };
    seen.push({ args, files: fs.readdirSync(o.cwd) });
    return { code: 0, stdout: JSON.stringify({ type: 'result', is_error: false, result: '{}' }), out: '' };
  } });
  ai.set('chatgpt', { on: true });
  assert.match((await ai.ask('편제표', { attach: pdf })).error, /PDF는 Claude로만/); // ChatGPT만 켜 두면 보내지 않음
  assert.equal(seen.length, 0);
  ai.set('claude', { on: true });
  await ai.ask('편제표', { attach: pdf });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].args[seen[0].args.indexOf('--tools') + 1], 'Read');
  assert.deepEqual(seen[0].files, ['편제표.pdf']);
});

test('사용량 새로 받기: Claude /usage 글과 Codex 사용량 읽기 답을 읽는다 (AI를 부르지 않는 방법)', () => {
  const now = new Date(2026, 11, 29, 13, 0);
  const text = 'You are currently using your subscription\n\nCurrent session: 5% used · resets Dec 29, 5:50pm (Asia/Seoul)\nCurrent week (all models): 31% used · resets Jan 3, 2027, 11am (Asia/Seoul)\nCurrent week (Fable): 0% used · resets Jan 3, 2027, 11am (Asia/Seoul)';
  const r = claudeUsage(JSON.stringify({ result: text }), now);
  assert.deepEqual(r.usage.map((w) => [w.win, w.pct]), [['5h', 5], ['wk', 31], ['주간 · Fable', 0]]);
  assert.equal(new Date(r.usage[0].resetsAt * 1000).getHours(), 17);
  assert.equal(new Date(r.usage[1].resetsAt * 1000).getFullYear(), 2027);
  assert.equal(new Date(claudeUsage(JSON.stringify({ result: 'Current session: 100% used · resets Jan 2, 9am' }), now).usage[0].resetsAt * 1000).getFullYear(), 2027); // 해 넘김
  assert.equal(claudeUsage(JSON.stringify({ result: 'Current session: 100% used · resets Jan 2, 9am' }), now).limit, true);
  assert.deepEqual(claudeUsage('not json'), { usage: null, limit: false });
  const codex = ['{"id":1,"result":{}}', JSON.stringify({ id: 2, result: { rateLimits: { primary: { usedPercent: 5, windowDurationMins: 10080, resetsAt: 9 }, secondary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 3 }, rateLimitReachedType: null } } })].join('\n');
  assert.deepEqual(codexLimits(codex), { usage: [{ win: 'wk', pct: 5, resetsAt: 9 }, { win: '5h', pct: 40, resetsAt: 3 }], limit: false });
  assert.deepEqual(codexLimits(''), { usage: null, limit: false });
  const sample=JSON.stringify({id:2,result:{rateLimits:{planType:'Pro',credits:{hasCredits:true,balance:'0'}}}});
  assert.deepEqual(codexLimits(sample).meta,{plan:'Pro',credits:0});
  const extra=claudeUsage(JSON.stringify({result:'Plan: Max 5x\nExtra usage: Disabled\nCurrent week (Fable): 100% used'}));
  assert.equal(extra.meta.plan,'Max 5x');
  assert.equal(extra.meta.extra,'Disabled');
  assert.equal(extra.limit,false);
});

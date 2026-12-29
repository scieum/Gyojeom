const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');

// 구독 연결 (decisions 29): 이 PC의 Claude Code·Codex 프로그램에 로그인됐는지만 묻는다.
// 교점은 로그인 정보를 읽거나 저장하지 않는다. 인자는 아래 고정값뿐이다.
const PROGRAMS = {
  claude: { cmd: 'claude', status: ['auth', 'status', '--json'], login: ['auth', 'login', '--claudeai'], install: 'https://github.com/anthropics/claude-code' },
  chatgpt: { cmd: 'codex', status: ['login', 'status'], login: ['login'], install: 'https://github.com/openai/codex' },
};
// 첫 모델이 기본 (가벼운 모델). 예전에 고른 '기본'·gpt-5는 목록에 없어 첫 모델로 바뀐다
const MODELS = { claude: ['sonnet', 'opus'], chatgpt: ['gpt-6.2-sol', 'gpt-6.3-astra'] };
const pick = (key, m) => (MODELS[key].includes(m) ? m : MODELS[key][0]);
// 사용량을 줄이려고 프로그램의 긴 기본 안내문 대신 짧은 안내문을 쓰고, 생각은 적게 한다 (따옴표·% 없이: 명령 창으로 넘어감)
const SYSTEM = '고등학교 교육과정 프로그램 교점을 쓰는 교사를 돕는 도우미예요. 받은 글의 요청에만 답해요. 파일을 고치거나 명령을 실행하지 않아요.';
// Codex에서 이 질문에 안 쓰는 기능(브라우저·플러그인·명령 실행·여러 에이전트 등)을 끈다. 켜 두면 질문마다 도구 설명 약 2만 토큰이 붙는다
const CODEX_OFF = ['apps', 'browser_use', 'browser_use_external', 'computer_use', 'image_generation', 'multi_agent', 'plugins', 'shell_tool', 'unified_exec',
  'skill_search', 'goals', 'tool_suggest', 'view_image', 'sleep_tool', 'code_mode_host', 'hooks', 'in_app_browser'].flatMap((f) => ['-c', `features.${f}=false`]);

function locate(cmd) {
  return new Promise((resolve) => execFile(process.platform === 'win32' ? 'where' : 'which', [cmd], { windowsHide: true }, (err, out) => {
    const lines = err ? [] : String(out).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    resolve(lines.find((l) => /\.exe$/i.test(l)) || lines.find((l) => /\.cmd$/i.test(l)) || (process.platform === 'win32' ? null : lines[0]) || null);
  }));
}

// npm으로 깐 Windows 판은 .cmd라 명령 창(shell)으로만 돌릴 수 있다
// 물을 글은 인자가 아니라 stdin으로 보내서 명령 창이 글을 해석하지 않게 한다
// until: stdin을 열어 둔 채 기다리다 그 답이 오면 끈다 (codex app-server는 stdin이 닫히면 답하지 않는다)
function run(file, args, { timeout = 15000, keep, input, cwd, until } = {}) {
  return new Promise((resolve) => {
    const child = /\.cmd$/i.test(file)
      ? spawn(`"${file}" ${args.map((a) => `"${a}"`).join(' ')}`, { shell: true, windowsHide: true, timeout, cwd })
      : spawn(file, args, { windowsHide: true, timeout, cwd });
    let out = '';
    let stdout = '';
    const timer = until && setTimeout(() => kill(child), timeout);
    child.stdout.on('data', (d) => { out += d; stdout += d; if (until?.(stdout)) kill(child); });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', () => resolve({ code: -1, out, stdout }));
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out, stdout }); });
    if (until) child.stdin.write(input ?? ''); else child.stdin.end(input ?? '');
    keep?.(child);
  });
}
// 명령 창으로 띄운 경우 창만 닫으면 안쪽 프로그램이 남아서 통째로 끈다
function kill(c) {
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {});
  else c.kill();
}

function loggedIn(key, { code, out }) {
  if (key === 'claude') { try { return JSON.parse(out).loggedIn === true; } catch { return false; } }
  return code === 0 && /logged in/i.test(out) && !/not logged in/i.test(out);
}

function createAi({ file, find = locate, exec = run, codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex') }) {
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
  const write = (v) => { fs.writeFileSync(file + '.tmp', JSON.stringify(v)); fs.renameSync(file + '.tmp', file); };
  let waiting = null;

  async function one(key) {
    const saved = read()[key] ?? {};
    const base = { model: pick(key, saved.model), models: MODELS[key] };
    if (waiting?.key === key) return { ...base, state: 'waiting' };
    const where = await find(PROGRAMS[key].cmd);
    if (!where) return { ...base, state: 'missing' };
    if (!loggedIn(key, await exec(where, PROGRAMS[key].status))) return { ...base, state: 'login' };
    return { ...base, state: !saved.on ? 'off' : saved.limit ? 'limit' : 'on' };
  }
  const status = async () => ({ claude: await one('claude'), chatgpt: await one('chatgpt') });

  function set(key, input) {
    if (!PROGRAMS[key]) throw new Error('알 수 없는 AI예요.');
    const all = read();
    const next = { ...all[key] };
    if ('on' in input) {
      next.on = input.on === true;
      if(!next.on){display.delete(key);delete next.usage;delete next.limit}
    }
    if ('model' in input) { if (!MODELS[key].includes(input.model)) throw new Error('고를 수 없는 모델이에요.'); next.model = input.model; }
    write({ ...all, [key]: next });
  }

  // 로그인은 그 프로그램이 브라우저에 Anthropic·OpenAI 화면을 연다. 끝나면 바로 연결한다
  async function login(key) {
    if (!PROGRAMS[key] || waiting) return;
    const where = await find(PROGRAMS[key].cmd);
    if (!where) return;
    waiting = { key };
    try {
      await exec(where, PROGRAMS[key].login, { timeout: 10 * 60 * 1000, keep: (c) => { if (waiting) waiting.child = c; } });
    } finally { waiting = null; }
    if (loggedIn(key, await exec(where, PROGRAMS[key].status))) set(key, { on: true });
  }
  let asking = null; // 편제표 읽기처럼 오래 걸리는 묻기도 '그만 읽기'로 끈다
  const cancel = () => {
    const c = waiting?.child ?? asking;
    if (c) kill(c);
  };

  // 마지막으로 받은 한도와 사용량(5시간·주간 %)을 이 PC에 둔다. AI를 쓸 때와 refresh 때 새로 받는다
  const display=new Map();
  const remember = (key, usage, limit,meta={}) => {
    const {email,displayName,...details}=meta;
    if(email||displayName)display.set(key,{email,displayName});
    else display.delete(key);
    const all = read();
    write({ ...all, [key]: { ...all[key], limit, ...(usage?.length ? { usage: { at: Date.now(), windows: usage,...details } } : {}) } });
  };
  const usage = () => {
    const all = read();
    return ['claude', 'chatgpt'].filter((k) => all[k]?.on).map((k) => ({ key: k, ...display.get(k), limit: !!all[k].limit, ...(all[k].usage ?? { windows: [] }) }));
  };

  // 다른 곳(Claude Code·Codex 직접 사용)에서 쓴 양까지 맞추려고, AI를 부르지 않는 방법으로 지금 숫자만 받는다 (사용량이 줄지 않음)
  // Claude: '/usage' 명령 · Codex: app-server의 사용량 읽기. 로그인 정보는 읽지 않는다
  let refreshing = null;
  const refresh = (only) => (refreshing ??= (async () => {
    const saved = read();
    for (const key of ['claude', 'chatgpt']) {
      if (!saved[key]?.on || (only && key!==only)) continue;
      const where = await find(PROGRAMS[key].cmd);
      if (!where) continue;
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-ai-'));
      try {
        const r = key === 'claude'
          ? claudeUsage((await exec(where, ['-p', '/usage', '--output-format', 'json', '--strict-mcp-config', '--no-session-persistence', '--setting-sources', 'project', '--tools', ''], { cwd: dir, timeout: 30000 })).stdout)
          : codexLimits((await exec(where, ['app-server'], { cwd: dir, timeout: 30000, input: CODEX_READ, until: (s) => /"id":2,/.test(s) })).stdout);
        if (r.usage?.length) remember(key, r.usage, r.limit,r.meta);
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    }
  })().finally(() => { refreshing = null; }));

  // 묻기: 켜 둔 AI를 Claude → ChatGPT 순서로 고른다(only면 그 AI만). 도구 없이 빈 임시 폴더에서 글만 주고받는다
  // attach(PDF)는 Claude만 읽을 수 있다: 그 파일 하나만 든 임시 폴더에서 읽기(Read)만 허락한다
  async function ask(text, { only, attach } = {}) {
    if (/\d{5,}/.test(text)) throw new Error('학번처럼 보이는 숫자가 있어 보내지 않았어요.'); // 학생 자료가 섞이지 않게 마지막으로 막는다
    const saved = read();
    let limited = null;
    for (const key of ['claude', 'chatgpt']) {
      if (!saved[key]?.on || (only && only !== key) || (attach && key !== 'claude')) continue;
      const where = await find(PROGRAMS[key].cmd);
      if (!where) continue;
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-ai-'));
      try {
        const model = pick(key, saved[key].model);
        const out = path.join(dir, 'answer.txt');
        if (attach) fs.copyFileSync(attach, path.join(dir, '편제표.pdf'));
        const inst = path.join(dir, 'instructions.md');
        if (key === 'chatgpt') fs.writeFileSync(inst, SYSTEM);
        const args = key === 'claude'
          ? ['-p', '--output-format', 'stream-json', '--verbose', '--tools', attach ? 'Read' : '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--setting-sources', 'project',
            '--model', model, '--effort', 'low', '--system-prompt', SYSTEM]
          : ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '-C', dir, '-o', out, '-m', model,
            '-c', 'model_reasoning_effort=low', '-c', 'web_search=disabled', '-c', 'include_apply_patch_tool=false', '-c', `model_instructions_file=${inst.replace(/\\/g, '/')}`, ...CODEX_OFF, '-'];
        const res = await exec(where, args, { timeout: 5 * 60 * 1000, input: text, cwd: dir, keep: (c) => { asking = c; } }).finally(() => { asking = null; });
        const r = key === 'claude' ? claudeReply(res.stdout) : { ...codexUsage(takeRollout(res.stdout, codexHome)), answer: fs.existsSync(out) ? fs.readFileSync(out, 'utf8').trim() : '' };
        // 한도가 차면 기억해 두고 다음 AI로 넘어간다. 돈이 나가는 방식으로 바꾸지 않는다
        const limit = r.limit || (!r.answer && /usage limit|rate limit|limit reached/i.test(res.out));
        remember(key, r.usage, limit);
        if (limit) { limited = { key, model, limit: true }; continue; }
        if (r.answer) return { key, model, answer: r.answer };
        return { key, model, error: 'AI가 답하지 못했어요. 잠시 뒤 다시 해 주세요.' };
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    }
    if (attach && !limited && saved.chatgpt?.on && !saved.claude?.on) return { error: 'PDF는 Claude로만 읽을 수 있어요. Claude를 연결하거나, 편제표를 엑셀(xlsx)로 저장해 올려 주세요.' };
    return limited ?? { error: '연결된 AI가 없어요. AI 연결에서 먼저 연결해 주세요.' };
  }
  // 연결하자마자 짧게 한 번 물어 연결이 되는지와 사용량을 받는다
  const ping = (key) => ask('한 단어로만 답해 주세요: 안녕', { only: key });

  return { status, set, login, cancel, ask, ping, usage, refresh, installUrl: (key) => PROGRAMS[key]?.install };
}

// Claude '/usage' 글: "Current session: 5% used · resets Dec 29, 5:50pm (Asia/Seoul)", "Current week (all models): 31% used · resets Jan 3, 2027, 11am (…)"
// 시각은 이 PC 시간대로 찍혀 나온다. 모양이 바뀌어 못 읽으면 빈 목록 (예전 숫자를 그대로 둠)
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function resetTime(text, now = new Date()) {
  const m = /resets (\w{3})\w* (\d+)(?:, (\d{4}))?,? (\d+)(?::(\d+))?\s*(am|pm)/i.exec(text);
  if (!m || !MON.includes(m[1].toLowerCase())) return undefined;
  const h = (Number(m[4]) % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0);
  const d = new Date(Number(m[3] ?? now.getFullYear()), MON.indexOf(m[1].toLowerCase()), Number(m[2]), h, Number(m[5] ?? 0));
  if (!m[3] && d < now - 864e5) d.setFullYear(d.getFullYear() + 1); // 12월에 본 1월 초기화
  return Math.round(d / 1000);
}
function claudeUsage(stdout, now) {
  let text = '';
  try { text = String(JSON.parse(stdout).result ?? ''); } catch { return { usage: null, limit: false }; }
  const usage = [[/^Current session:/m, '5h'], [/^Current week \(all models\):/m, 'wk']].map(([re, win]) => {
    const line = text.split(/\r?\n/).find((l) => re.test(l)) ?? '';
    const pct = /(\d+)% used/.exec(line)?.[1];
    return pct == null ? null : { win, pct: Number(pct), resetsAt: resetTime(line, now) };
  }).filter(Boolean);
  for(const line of text.split(/\r?\n/)){
    const m=/^Current week \(([\w .-]{1,35})\):.*?(\d+)% used/i.exec(line);
    if(m&&m[1].toLowerCase()!=='all models')usage.push({win:'주간 · '+m[1],pct:Number(m[2]),resetsAt:resetTime(line,now)});
  }
  const extra=/^Extra usage:\s*([^\r\n]{1,50})/im.exec(text)?.[1];
  const plan=/^(?:Plan|Subscription):\s*([^\r\n]{1,36})/im.exec(text)?.[1];
  const email=/^(?:Email|Account):\s*([^\s@]+@[^\s@]+)$/im.exec(text)?.[1];
  const displayName=/^Name:\s*([^\r\n]{1,40})/im.exec(text)?.[1];
  return { usage, limit: usage.some(w=>['5h','wk'].includes(w.win)&&w.pct>=100),...(extra||plan||email||displayName?{meta:{extra,plan,email,displayName}}:{}) };
}
const CODEX_READ = [{ id: 1, method: 'initialize', params: { clientInfo: { name: 'gyojeom', version: '1' } } }, { method: 'initialized' }, { id: 2, method: 'account/rateLimits/read' }]
  .map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\n';
function codexLimits(stdout) {
  for (const line of String(stdout).split(/\r?\n/)) {
    let j;
    try { j = JSON.parse(line); } catch { continue; }
    if (j.id !== 2 || !j.result?.rateLimits) continue;
    const rl = j.result.rateLimits;
    const usage = [rl.primary, rl.secondary].filter(Boolean).map((w) => ({ win: w.windowDurationMins <= 300 ? '5h' : 'wk', pct: Math.round(w.usedPercent), resetsAt: w.resetsAt }));
    const meta={};
    if(typeof rl.email==='string')meta.email=rl.email;
    if(typeof rl.displayName==='string')meta.displayName=rl.displayName;
    if(typeof rl.planType==='string')meta.plan=rl.planType;
    if(rl.credits?.hasCredits===false&&!rl.credits?.unlimited)meta.credits=0;
    else if(!rl.credits?.unlimited&&rl.credits?.balance!=null&&Number.isFinite(Number(rl.credits.balance)))meta.credits=Number(rl.credits.balance);
    return { usage, limit: !!rl.rateLimitReachedType,...(Object.keys(meta).length?{meta}:{}) };
  }
  return { usage: null, limit: false };
}

// Claude: 답과 함께 오는 rate_limit_event에 5시간·주간 사용량이 있다
function claudeReply(stdout) {
  const r = { answer: '', usage: null, limit: false };
  for (const line of String(stdout).split(/\r?\n/)) {
    let j;
    try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'rate_limit_event') {
      const w = j.rate_limit_info?.unifiedWindows ?? {};
      r.usage = [['five_hour', '5h'], ['seven_day', 'wk']].filter(([k]) => w[k]).map(([k, win]) => ({ win, pct: Math.round(w[k].utilization * 100), resetsAt: w[k].resetsAt }));
      if (j.rate_limit_info?.status === 'rejected') r.limit = true;
    }
    if (j.type === 'result') {
      if (!j.is_error && j.result) r.answer = String(j.result).trim();
      else if (/limit/i.test(String(j.result ?? ''))) r.limit = true;
    }
  }
  return r;
}

// Codex: 사용량은 그 질문의 기록 파일에만 남는다. 교점이 만든 그 파일 하나만 읽고 지운다(다른 대화 기록은 읽지 않음)
function takeRollout(stdout, home) {
  const id = String(stdout).match(/"thread_id"\s*:\s*"([0-9a-f-]{36})"/)?.[1];
  if (!id) return '';
  const pad = (n) => String(n).padStart(2, '0');
  for (const back of [0, 1]) {
    const d = new Date(Date.now() - back * 864e5);
    const dir = path.join(home, 'sessions', String(d.getFullYear()), pad(d.getMonth() + 1), pad(d.getDate()));
    const name = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.endsWith(`${id}.jsonl`));
    if (!name) continue;
    const text = fs.readFileSync(path.join(dir, name), 'utf8');
    fs.rmSync(path.join(dir, name), { force: true });
    return text;
  }
  return '';
}
function codexUsage(rollout) {
  let rl = null;
  for (const line of rollout.split(/\r?\n/)) { try { rl = JSON.parse(line).payload?.rate_limits ?? rl; } catch { /* 다른 줄 */ } }
  if (!rl) return { usage: null, limit: false };
  const usage = [rl.primary, rl.secondary].filter(Boolean).map((w) => ({ win: w.window_minutes <= 300 ? '5h' : 'wk', pct: Math.round(w.used_percent), resetsAt: w.resets_at }));
  return { usage, limit: !!rl.rate_limit_reached_type };
}

module.exports = { createAi, loggedIn, claudeReply, codexUsage, claudeUsage, codexLimits, MODELS };

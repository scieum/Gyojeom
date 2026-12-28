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
const MODELS = { claude: ['', 'sonnet', 'opus'], chatgpt: ['', 'gpt-5'] };

function locate(cmd) {
  return new Promise((resolve) => execFile(process.platform === 'win32' ? 'where' : 'which', [cmd], { windowsHide: true }, (err, out) => {
    const lines = err ? [] : String(out).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    resolve(lines.find((l) => /\.exe$/i.test(l)) || lines.find((l) => /\.cmd$/i.test(l)) || (process.platform === 'win32' ? null : lines[0]) || null);
  }));
}

// npm으로 깐 Windows 판은 .cmd라 명령 창(shell)으로만 돌릴 수 있다
// 물을 글은 인자가 아니라 stdin으로 보내서 명령 창이 글을 해석하지 않게 한다
function run(file, args, { timeout = 15000, keep, input, cwd } = {}) {
  return new Promise((resolve) => {
    const child = /\.cmd$/i.test(file)
      ? spawn(`"${file}" ${args.map((a) => `"${a}"`).join(' ')}`, { shell: true, windowsHide: true, timeout, cwd })
      : spawn(file, args, { windowsHide: true, timeout, cwd });
    let out = '';
    let stdout = '';
    child.stdout.on('data', (d) => { out += d; stdout += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', () => resolve({ code: -1, out, stdout }));
    child.on('close', (code) => resolve({ code, out, stdout }));
    child.stdin.end(input ?? '');
    keep?.(child);
  });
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
    const base = { model: saved.model ?? '', models: MODELS[key] };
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
    if ('on' in input) next.on = input.on === true;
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
  // 명령 창으로 띄운 경우 창만 닫으면 안쪽 프로그램이 남아서 통째로 끈다
  const cancel = () => {
    const c = waiting?.child;
    if (!c) return;
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {});
    else c.kill();
  };

  // 마지막으로 받은 한도와 사용량(5시간·주간 %)을 이 PC에 둔다. AI를 쓸 때마다 새로 받는다
  const remember = (key, usage, limit) => {
    const all = read();
    write({ ...all, [key]: { ...all[key], limit, ...(usage?.length ? { usage: { at: Date.now(), windows: usage } } : {}) } });
  };
  const usage = () => {
    const all = read();
    return ['claude', 'chatgpt'].filter((k) => all[k]?.on).map((k) => ({ key: k, limit: !!all[k].limit, ...(all[k].usage ?? { windows: [] }) }));
  };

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
        const model = saved[key].model || '';
        const out = path.join(dir, 'answer.txt');
        if (attach) fs.copyFileSync(attach, path.join(dir, '편제표.pdf'));
        const args = key === 'claude'
          ? ['-p', '--output-format', 'stream-json', '--verbose', '--tools', attach ? 'Read' : '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--setting-sources', 'project', ...(model ? ['--model', model] : [])]
          : ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '-C', dir, '-o', out, ...(model ? ['-m', model] : []), '-'];
        const res = await exec(where, args, { timeout: 5 * 60 * 1000, input: text, cwd: dir });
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

  return { status, set, login, cancel, ask, ping, usage, installUrl: (key) => PROGRAMS[key]?.install };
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

module.exports = { createAi, loggedIn, claudeReply, codexUsage, MODELS };

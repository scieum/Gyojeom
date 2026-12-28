const fs = require('node:fs');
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
function run(file, args, { timeout = 15000, keep } = {}) {
  return new Promise((resolve) => {
    const child = /\.cmd$/i.test(file)
      ? spawn(`"${file}" ${args.join(' ')}`, { shell: true, windowsHide: true, timeout })
      : spawn(file, args, { windowsHide: true, timeout });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', () => resolve({ code: -1, out }));
    child.on('close', (code) => resolve({ code, out }));
    keep?.(child);
  });
}

function loggedIn(key, { code, out }) {
  if (key === 'claude') { try { return JSON.parse(out).loggedIn === true; } catch { return false; } }
  return code === 0 && /logged in/i.test(out) && !/not logged in/i.test(out);
}

function createAi({ file, find = locate, exec = run }) {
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
    return { ...base, state: saved.on ? 'on' : 'off' };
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

  return { status, set, login, cancel, installUrl: (key) => PROGRAMS[key]?.install };
}

module.exports = { createAi, loggedIn, MODELS };

// check:design 판정이 게이트마다 통과·실패를 맞게 내는지 확인한다 (R8 준비)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.join(__dirname, '../scripts/check-design.mjs');
const SCREENS = ['/', '/work/new', '/work/upload/enroll', '/work/upload/promote', '/work/sections', '/work/blocks', '/work/assign', '/work/unassigned', '/work/confirm', '/work/export', '/settings/ai', '/work/versions'];
const KEY = ['/work/upload/enroll', '/work/assign', '/work/export'];

function setup(stage, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-design-'));
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ stage, fails: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), typeof text === 'string' ? text : JSON.stringify(text));
  }
  return dir;
}
const run = (dir) => {
  const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr, state: JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')) };
};

const refs = (n) => SCREENS.map((r) => `## \`${r}\`\n` + Array.from({ length: n }, (_, i) => `- https://uibowl.io/ui/${i}`).join('\n')).join('\n\n');
const concept = KEY.map((r) => `- \`${r}\` https://www.figma.com/design/abc 1000×720`).join('\n');
const okScreens = (nodes = []) => ({ screens: SCREENS.map((route) => ({ route, width: 1000, height: 720, nodes })) });
const allZero = { rules: Array.from({ length: 11 }, (_, i) => ({ id: i + 1, violations: 0 })) };

test('G1: 레퍼런스 6개면 통과, 5개면 실패', () => {
  assert.equal(run(setup(1, { '01/references.md': refs(6) })).state.stage, 2);
  const r = run(setup(1, { '01/references.md': refs(5) }));
  assert.equal(r.code, 1);
  assert.equal(r.state.fails[1], 1);
});

test('G2: 손으로 고치는 단계가 있으면 실패', () => {
  const spec = (extra) => SCREENS.map((r) => `## ${r}\n### 목적\n가\n### 요소\n나\n### 상태\n다${extra}`).join('\n');
  assert.equal(run(setup(2, { '02/screen-spec.md': spec('') })).code, 0);
  assert.match(run(setup(2, { '02/screen-spec.md': spec('\n엑셀을 열어 고친다') })).out, /★②/);
});

test('G3: 승인이 없거나 지난 승인이면 기다림, 맞으면 통과', () => {
  const dir = setup(3, { '03/concept.md': concept });
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /승인 기다림/);
  assert.equal(r.state.fails[3], 0);
  const hash = crypto.createHash('sha256').update(concept).digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(dir, 'approval.md'), `날짜: 2026-12-26\n시안: 1\n이유: 깔끔함\n확인값: 000000000000\n`);
  assert.match(run(dir).out, /승인 기다림/);
  fs.writeFileSync(path.join(dir, 'approval.md'), `날짜: 2026-12-26\n시안: 1\n이유: 깔끔함\n확인값: ${hash}\n`);
  assert.equal(run(dir).code, 0);
});

test('G4: 가짜가 아닌 학번이 있으면 막힘, 가짜 학번이면 통과', () => {
  const files = (text) => ({ '04/tokens.json': {}, '04/components.json': [], '04/screens.json': okScreens([{ type: 'text', text }]) });
  assert.equal(run(setup(4, files('2101 학생001 · 2027학년도 · 2026-12-26'))).code, 0);
  assert.equal(run(setup(4, files('30101 김철수'))).code, 3);
});

test('G4: JSON이 깨지면 오류(2)', () => {
  assert.equal(run(setup(4, { '04/tokens.json': '{', '04/components.json': [], '04/screens.json': okScreens() })).code, 2);
});

test('G5: 위반 0이면 통과, 한 화면에 키컬러가 5개면 실패하고 제작으로 돌아감', () => {
  const base = { '04/tokens.json': {}, '04/components.json': [], '05/review.json': allZero };
  const btn = { type: 'button', fill: '#4C6EF5', radius: 8 };
  assert.equal(run(setup(5, { ...base, '04/screens.json': okScreens([btn]) })).code, 0);
  const r = run(setup(5, { ...base, '04/screens.json': okScreens(Array(5).fill(btn)) }));
  assert.equal(r.code, 1);
  assert.equal(r.state.stage, 4);
  assert.match(r.out, /규칙 2/);
});

test('정해진 것 말고 다른 파일이 있으면 막힘', () => {
  assert.equal(run(setup(1, { '01/references.md': refs(6), '01/memo.txt': 'x' })).code, 3);
});

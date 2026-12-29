// 디자인 하네스 판정: npm run check:design  (시험할 때는 run 폴더를 직접 줌: node scripts/check-design.mjs <폴더>)
// 지금 단계(state.json의 stage) 게이트만 검사한다. 인터넷에 접속하지 않고 run 폴더와 docs/design 문서만 읽는다.
// 끝 번호: 0 통과 · 1 실패 또는 "승인 기다림" · 2 파일 깨짐 · 3 막힘 (docs/design/harness-orchestrator.md)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = path.join(root, 'docs/design');
const runDir = path.resolve(process.argv[2] ?? path.join(docs, 'run'));
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

// 기준은 모두 문서에서 읽는다 (숫자를 여기 다시 적지 않음)
const rules = JSON.parse(read(path.join(docs, 'design.md')).match(/```json\n([\s\S]*?)```/)[1]);
const SCREENS = [...read(path.join(docs, 'harness-purpose.md')).split('\n').find((l) => l.includes('그릴 화면 목록')).matchAll(/`(\/[^`]*)`/g)].map((m) => m[1]);
const KEY = [...read(path.join(docs, 'harness-pipeline.md')).split('## 컨셉 키스크린')[1].split('\n## ')[0].matchAll(/^\d+\. `([^`]+)`/gm)].map((m) => m[1]);
const MIN_REFS = Number(read(path.join(docs, 'harness-purpose.md')).match(/1개당 \*\*(\d+)개 이상/)[1]);
const SIZE = `${rules.frame.width}×${rules.frame.height}`;
// ★② 손으로 고치는 단계를 가리키는 말. shortcut: 낱말로만 찾음, 다른 표현이 나오면 여기에 더한다
const MANUAL = ['엑셀을 열어', '엑셀에서 고', '손으로 고', '직접 고쳐', '직접 고친', '직접 수정'];
const FILES = { '01': ['references.md'], '02': ['screen-spec.md'], '03': ['concept.md'], '04': ['tokens.json', 'components.json', 'screens.json'], '05': ['review.json', 'review.md'] };

FILES['03'].push('ai-features.md');
// 비교 대상과 동적으로 이름을 만드는 백업 4종, 기존 사이드바 원본만 허용한다.
FILES.match = [...read(path.join(root, 'scripts', 'check-match.mjs')).matchAll(/\bref:\s*['"]([\w-]+\.png)['"]/g)].map(m => m[1]);
FILES.match.push('backup.png','backup-empty.png','backup-saved.png','backup-error.png','ai-sidebar.png');

class Stop extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}
const problems = [];
const fail = (msg) => { problems.push(msg); }; // 숫자를 돌려주면 g1~g5가 '승인 기다림'으로 오해함
const has = (f) => fs.existsSync(path.join(runDir, f));
const md = (f) => read(path.join(runDir, f));
const json = (f) => {
  try { return JSON.parse(md(f)); } catch (e) { throw new Stop(2, `${f}이(가) JSON으로 읽히지 않아요: ${e.message}`); }
};
// "## 제목" 마다 나눔. 제목 첫 낱말(` 뺀 것) → 본문
const sections = (text, mark = '## ') => new Map(text.split(new RegExp(`^${mark}`, 'm')).slice(1).map((s) => {
  const [head, ...body] = s.split('\n');
  return [head.replace(/`/g, '').trim().split(/\s/)[0], body.join('\n')];
}));
const conceptHash = () => crypto.createHash('sha256').update(md('03/concept.md')).digest('hex').slice(0, 12);

// 막힘 ①: run 폴더에 정해진 것 말고 다른 파일
function strayFiles() {
  const stray = [];
  for (const name of fs.readdirSync(runDir)) {
    if (['state.json', 'approval.md'].includes(name)) continue;
    if (!FILES[name]) { stray.push(name); continue; }
    for (const f of fs.readdirSync(path.join(runDir, name))) if (!FILES[name].includes(f)) stray.push(`${name}/${f}`);
  }
  if (stray.length) throw new Stop(3, `정해진 파일 말고 다른 파일이 있어요: ${stray.join(', ')}`);
}

// 막힘 ②(★①): 가짜 학번이 아닌 학번. shortcut: 4~5자리 숫자를 학번으로 봄(2027학년도·날짜는 뺌), 학번 모양이 다르면 고친다
function realStudentIds(nodes) {
  const { makeStudents } = createRequire(import.meta.url)('./fixtures.js');
  const fake = new Set(makeStudents().map((s) => s.student_no));
  // 초기 시안은 같은 가상 학생의 반을 한 자리로 적었다 (20101 → 2101).
  for (const no of [...fake]) if (/^\d0[1-9]\d{2}$/.test(no)) fake.add(no[0]+no.slice(2));
  const found = new Set();
  for (const n of nodes) for (const m of String(n.text ?? '').matchAll(/(?<![\d\-./:])\d{4,5}(?![\d가-힣\-./:])/g)) if (!fake.has(m[0])) found.add(m[0]);
  if (found.size) throw new Stop(3, `가짜가 아닌 학번이 화면에 있어요: ${[...found].join(', ')}`);
}

function g1() {
  if (!has('01/references.md')) return fail('01/references.md가 없어요');
  const s = sections(md('01/references.md'));
  for (const r of SCREENS) {
    const links = new Set((s.get(r) ?? '').match(/https:\/\/(www\.)?uibowl\.io\/\S+/g));
    if (links.size < MIN_REFS) fail(`${r}: uibowl 링크 레퍼런스 ${links.size}개 (${MIN_REFS}개 이상 필요)`);
  }
}

function g2() {
  if (!has('02/screen-spec.md')) return fail('02/screen-spec.md가 없어요');
  const text = md('02/screen-spec.md');
  const s = sections(text);
  for (const r of SCREENS) {
    const sub = sections(s.get(r) ?? '', '### ');
    for (const k of ['목적', '요소', '상태']) if (!sub.get(k)?.trim()) fail(`${r}: '${k}' 칸이 비었어요`);
  }
  for (const w of MANUAL) if (text.includes(w)) fail(`★② 손으로 고치는 단계가 있어요: "${w}"`);
}

function g3() {
  if (!has('03/concept.md')) return fail('03/concept.md가 없어요');
  const lines = md('03/concept.md').split('\n');
  for (const r of KEY) {
    const line = lines.find((l) => l.includes(`\`${r}\``) && /https:\/\/(www\.)?figma\.com\//.test(l));
    if (!line) fail(`${r}: Figma 링크가 있는 줄이 없어요`);
    else if (!line.replace(/x/gi, '×').includes(SIZE)) fail(`${r}: 크기 ${SIZE}가 적혀 있지 않아요`);
  }
  if (problems.length) return;
  const want = conceptHash();
  const a = has('approval.md') ? md('approval.md') : '';
  const field = (k) => a.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].trim();
  const missing = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(field('날짜') ?? '')) missing.push('날짜');
  if (!field('시안')) missing.push('시안');
  if (!field('이유')) missing.push('이유');
  // 지난번 승인을 다시 쓰지 못하게: 승인할 때의 concept.md 확인값과 지금 값이 같아야 함
  if (field('확인값') !== want) missing.push(`확인값(지금 concept.md: ${want})`);
  if (missing.length) return 'wait:' + missing.join(', ');
}

function nodesOf(screens, components) {
  return [...components.map((n) => ({ ...n, screen: null })), ...screens.flatMap((s) => (s.nodes ?? []).map((n) => ({ ...n, screen: s.route })))];
}

function g4() {
  for (const f of FILES['04']) if (!has(`04/${f}`)) fail(`04/${f}가 없어요`);
  if (problems.length) return;
  json('04/tokens.json');
  const components = json('04/components.json');
  const { screens = [] } = json('04/screens.json');
  realStudentIds(nodesOf(screens, components));
  for (const r of SCREENS) {
    const s = screens.find((x) => x.route === r);
    if (!s) fail(`${r}: screens.json에 없어요`);
    else if (s.width !== rules.frame.width || s.height !== rules.frame.height) fail(`${r}: 크기 ${s.width}×${s.height} (${SIZE}이어야 함)`);
  }
}

// design.md 규칙 11개 위반을 직접 센다
function countViolations(screens, components) {
  const nodes = nodesOf(screens, components);
  const v = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i + 1, 0]));
  const lc = (c) => String(c).toLowerCase();
  const palette = new Set(rules.colors.map(lc));
  const accent = lc(rules.accent.color);
  const colorsOf = (n) => [n.fill, n.stroke, n.textColor].filter(Boolean).map(lc);
  const perScreen = {};
  for (const n of nodes) {
    v[1] += colorsOf(n).filter((c) => !palette.has(c)).length;
    if (n.screen && colorsOf(n).includes(accent)) perScreen[n.screen] = (perScreen[n.screen] ?? 0) + 1;
    if (!rules.accent.allowAsButtonFill && n.type === 'button' && lc(n.fill) === accent) v[2]++;
    if (n.shadow && !rules.shadow.allowedComponents.includes(n.type)) v[3]++;
    if (n.radius !== undefined && !rules.radius.allowed.includes(n.radius)) v[4]++;
    if (rules.radius.controlComponents.includes(String(n.type).replace(/-active$/, '')) && n.radius !== rules.radius.controlRadius) v[5]++;
    if (n.fontFamily && !rules.font.families.includes(n.fontFamily)) v[6]++;
    if (n.fontSize !== undefined && !rules.font.sizes.includes(n.fontSize)) v[7]++;
    if (n.fontWeight !== undefined && !rules.font.weights.includes(n.fontWeight)) v[7]++;
    if (n.heading && n.fontWeight !== rules.font.headingWeight) v[7]++;
    if (n.letterSpacing !== undefined && !rules.letterSpacing.allowed.includes(n.letterSpacing)) v[8]++;
    if (n.uppercase && !rules.textCase.uppercase) v[8]++;
    v[9] += (n.spacing ?? []).filter((x) => !rules.spacing.allowed.includes(x)).length;
    if (n.type === 'input' && (n.state ?? 'rest') === 'rest' && n.stroke && !rules.input.restingBorder) v[10]++;
  }
  for (const c of Object.values(perScreen)) v[2] += Math.max(0, c - rules.accent.maxPerScreen);
  for (const s of screens) if (s.width !== rules.frame.width || s.height !== rules.frame.height) v[11]++;
  return v;
}

function g5() {
  if (!has('05/review.json')) return fail('05/review.json이 없어요');
  const components = json('04/components.json');
  const { screens = [] } = json('04/screens.json');
  const { rules: review = [] } = json('05/review.json');
  const v = countViolations(screens, components);
  for (const [id, n] of Object.entries(v)) {
    const r = review.find((x) => String(x.id) === id);
    if (n > 0) fail(`규칙 ${id}: 위반 ${n}개`);
    // 검토 에이전트가 Figma에서 센 숫자와 04 파일로 센 숫자가 다르면 어느 한쪽이 틀린 것
    if (!r) fail(`review.json에 규칙 ${id}이 없어요`);
    else if (r.violations !== n) fail(`규칙 ${id}: 검토는 ${r.violations}개, 스크립트는 ${n}개로 달라요`);
  }
}

// ── 실행
fs.mkdirSync(runDir, { recursive: true });
const statePath = path.join(runDir, 'state.json');
let state = { stage: 1, fails: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
let code = 0;
try {
  if (fs.existsSync(statePath)) state = json('state.json');
  else fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  strayFiles();
  const st = state.stage;
  if (st > 5) {
    console.log('모든 단계 통과');
  } else if (state.fails[st] >= 3) {
    console.log(`멈춤: ${st}단계에서 3번 실패했어요. 사람에게 물어요`);
    code = 1;
  } else {
    const wait = [g1, g2, g3, g4, g5][st - 1]();
    if (wait) {
      console.log(`승인 기다림: approval.md에 ${wait.slice(5)}이(가) 필요해요`);
      code = 1;
    } else if (problems.length) {
      state.fails[st] += 1;
      if (st === 5) state.stage = 4; // 검토에서 위반이 나오면 제작으로
      console.log(`G${st} 실패 (${state.fails[st]}번째)\n- ${problems.join('\n- ')}`);
      code = 1;
    } else {
      state.stage = st + 1;
      console.log(`G${st} 통과`);
    }
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  }
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.log(`${e.code === 3 ? '막힘' : '오류'}: ${e.message}`);
  code = e.code;
}
process.exitCode = code;

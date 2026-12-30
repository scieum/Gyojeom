// 작업 파일 자동 버전 (decisions 28, 피그마 135:643). 작업 파일을 고칠 때마다 그때 상태를 압축해 작업 파일 안 versions에 남긴다.
// 버전도 작업 파일 안에만 있어 이 PC 밖으로 나가지 않는다 (decisions 12).
const fs = require('node:fs');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const MAX_AUTO = 30; // 자동 버전은 최근 30개만 (이름 붙인 버전은 지우지 않음)
const MERGE_MS = 10 * 60 * 1000; // 10분 안에 이어진 같은 일(학생 옮기기 여러 번)은 한 버전으로

const content = ({ versions, planVersions, ...rest }) => rest;
// 나이스 저장 기록 같은 work 안 기록은 버전을 나누지 않는다. 확정 여부만 본다
const keyOf = (doc) => { const { work, ...rest } = content(doc); return crypto.createHash('sha256').update(JSON.stringify([rest, work?.confirmed_at ?? null])).digest('hex'); };
const pack = (doc) => zlib.gzipSync(JSON.stringify(content(doc))).toString('base64');
const unpack = (v) => JSON.parse(zlib.gunzipSync(Buffer.from(v.data, 'base64')).toString('utf8'));
const same = (a, b, k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null);

// 무엇을 고쳤는지로 버전 이름과 단계를 정한다
function label(prev, next) {
  const was = prev.work?.confirmed_at ?? null, now = next.work?.confirmed_at ?? null;
  if (was !== now) return now ? ['확정 (자동)', '확정'] : ['확정 풀기 (자동)', '확정'];
  if (!same(prev, next, 'enrollment')) return ['수강신청 올리기 (자동)', '학생 자료'];
  if (!same(prev, next, 'promote_row')) return ['진급자료 올리기 (자동)', '학생 자료']; // 진급자료는 학생 반·번호도 맞춰 바꾼다
  if (!same(prev, next, 'student')) return ['학생 자료 고침 (자동)', '학생 자료'];
  if (!same(prev, next, 'joint')) return ['공동교육과정 고치기 (자동)', '학생 자료'];
  const ids = (d) => JSON.stringify((d.section ?? []).map((x) => [x.id, x.subject_id, x.max_size]));
  if (ids(prev) !== ids(next)) return ['분반 수 저장 (자동)', '분반 수'];
  if (!same(prev, next, 'subject')) return ['선택 묶음 바꾸기 (자동)', '분반 수'];
  if (!same(prev, next, 'section') || !same(prev, next, 'block_group')) return ['시간 묶음 편성 (자동)', '시간 묶음'];
  if (!same(prev, next, 'assignment')) {
    const old = new Set((prev.assignment ?? []).map((a) => JSON.stringify(a)));
    const moved = (next.assignment ?? []).filter((a) => !old.has(JSON.stringify(a))).length;
    return prev.assignment?.length && moved <= 3 ? ['학생 옮기기 (자동)', '학생 옮기기'] : ['학생 배정 (자동)', '학생 배정'];
  }
  if (!same(prev, next, 'promotion')) return ['진급반 편성 (자동)', '진급반'];
  return ['작업 고침 (자동)', '기타'];
}

const entry = (doc, name, stage, now, auto = true) => ({ id: crypto.randomUUID(), name, stage, at: now.toISOString(), auto, key: keyOf(doc), data: pack(doc) });

// work.writeDoc이 쓰기 직전에 부른다. next.versions를 고쳐 함께 저장되게 한다
function record(file, next, now = new Date()) {
  if (next?.format !== 'gyojeom-work') return;
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* 새 파일 */ }
  const list = [...(next.versions ?? prev?.versions ?? [])];
  const key = keyOf(next);
  if (prev && !list.length) list.unshift(entry(prev, '버전 기록 전 상태', '이전', now)); // 버전 기능 전에 만든 작업
  if (list.some((v) => v.key === key)) { next.versions = list; return; } // 되돌리기처럼 이미 남은 상태
  const [name, stage] = prev ? label(prev, next) : ['처음 만든 상태', '새 작업'];
  const top = list[0];
  if (top?.auto && top.name === name && now - Date.parse(top.at) < MERGE_MS && prev && top.key === keyOf(prev)) list.shift();
  list.unshift(entry(next, name, stage, now));
  let autos = 0;
  next.versions = list.filter((v) => !v.auto || ++autos <= MAX_AUTO);
}

// 화면용 목록 (압축한 자료는 빼고)
function rows(doc) {
  const key = keyOf(doc);
  const now = (doc.versions ?? []).findIndex((v) => v.key === key);
  return (doc.versions ?? []).map(({ id, name, stage, at, auto }, i) => ({ id, name, stage, at, named: !auto, current: i === now }));
}

// '지금과 다른 점': 배정이 바뀐 학생 · 과목별 분반 수 · 미배정 · 학생 수 · 확정
function diff(old, cur) {
  const out = [];
  if (!old.work?.confirmed_at !== !cur.work?.confirmed_at)
    out.push(['확정', `${old.work?.confirmed_at ? '확정됨' : '확정 전'} → 지금 ${cur.work?.confirmed_at ? '확정됨' : '확정 전'}`]);
  if ((old.student ?? []).length !== (cur.student ?? []).length) out.push(['학생', `${(old.student ?? []).length}명 → 지금 ${(cur.student ?? []).length}명`]);
  const plan = (d) => {
    const m = new Map();
    for (const a of d.assignment ?? []) m.set(a.student_no, [...(m.get(a.student_no) ?? []), a.subject_id + ':' + a.section_id]);
    return new Map([...m].map(([k, v]) => [k, v.sort().join()]));
  };
  if ((old.assignment ?? []).length || (cur.assignment ?? []).length) {
    const a = plan(old), b = plan(cur);
    const changed = new Set([...a.keys(), ...b.keys()].filter((no) => a.get(no) !== b.get(no))).size;
    if (changed) out.push(['배정이 바뀐 학생', `${changed}명`]);
  }
  const names = new Map([...(old.subject ?? []), ...(cur.subject ?? [])].map((s) => [s.id, s.name]));
  const count = (d) => (d.section ?? []).reduce((m, x) => m.set(x.subject_id, (m.get(x.subject_id) ?? 0) + 1), new Map());
  const ca = count(old), cb = count(cur);
  for (const id of new Set([...ca.keys(), ...cb.keys()])) {
    if ((ca.get(id) ?? 0) !== (cb.get(id) ?? 0)) out.push([`${names.get(id) ?? '과목'} 분반`, `${ca.get(id) ?? 0}개 → 지금 ${cb.get(id) ?? 0}개`]);
  }
  const unassigned = (d) => (d.assignment ?? []).length ? new Set(d.assignment.filter((a) => a.section_id == null).map((a) => a.student_no)).size + '명' : '배정 전';
  if (unassigned(old) !== unassigned(cur)) out.push(['미배정', `${unassigned(old)} → 지금 ${unassigned(cur)}`]);
  return out;
}

// IPC 'work:versions': list · diff · save(이름 붙여 저장) · restore(되돌리기)
function versions(file, action = 'list', arg) {
  const work = require('./work');
  const doc = work.readDoc(file);
  const list = doc.versions ?? [];
  const find = () => { const v = list.find((x) => x.id === arg); if (!v) throw new Error('버전을 찾지 못했어요. 목록을 다시 열어 주세요.'); return v; };
  if (action === 'list') return { rows: rows(doc), confirmed: !!doc.work.confirmed_at };
  if (action === 'diff') { const v = find(); const old = unpack(v); return { diff: diff(old, doc), confirmed: !!old.work?.confirmed_at }; }
  if (action === 'save') {
    const name = String(arg ?? '').trim();
    if (!name || name.length > 60) throw new Error('이름을 1~60자로 넣어 주세요.');
    if (list.some((v) => v.name === name)) throw new Error('이미 있는 이름이에요. 다른 이름을 넣어 주세요.');
    const stage = list.find((v) => v.key === keyOf(doc))?.stage ?? '기타';
    doc.versions = [entry(doc, name, stage, new Date(), false), ...list];
    work.writeDoc(file, doc);
    return { rows: rows(doc), saved: name };
  }
  if (action === 'restore') {
    const v = find();
    let kept = list.find((x) => x.key === keyOf(doc));
    if (!kept) { kept = entry(doc, '되돌리기 전 (자동)', '되돌리기', new Date()); list.unshift(kept); }
    const next = { ...unpack(v), versions: list, ...(doc.planVersions ? { planVersions: doc.planVersions } : {}) };
    work.writeDoc(file, next);
    return { rows: rows(next), restored: v.name, kept: kept.name, work: next.work };
  }
  throw new Error('작업 종류를 확인해 주세요.');
}

// 그 버전 때의 작업 내용 (교과서 주문 기준을 지난 버전으로 정할 때)
function docAt(doc, id) {
  const v = (doc.versions ?? []).find((x) => x.id === id);
  if (!v) throw new Error('버전을 찾지 못했어요. 목록을 다시 열어 주세요.');
  return { doc: unpack(v), name: v.name, at: v.at };
}

function checkpoint(doc,name,stage='수강 변경') {
  const v=entry(doc,name,stage,new Date(),false);
  (doc.versions??=[]).unshift(v);
  return v.id;
}

module.exports = { checkpoint, record, versions, keyOf, label, diff, docAt };

const test = require('node:test');
const assert = require('node:assert/strict');
const mobile = require('../lib/mobile');
const schedule = require('../lib/schedule');
const sections = require('../lib/sections');
const bridge = require('../lib/plan-enrollment');
const { applyEnroll } = require('../lib/enroll');

function school(repeat, arts = false, teachers = 1) {
  const groups = [];
  const doc = { work: { grade: 2 }, subject: [], enrollment: [], block_group: [], section: [], assignment: [],
    student: Array.from({ length: 32 }, (_, i) => ({ student_no: String(2101 + i) })) };
  function add(count, credit) {
    const subjects = [];
    for (let i = 0; i < count; i++) {
      const id = doc.subject.length + 1;
      const name = '과목' + id;
      subjects.push({ name, credit, classes: 8, teachers: 2 });
      doc.subject.push({ id, name, group: credit + '학점', semester: 1, pick: count });
      for (const s of doc.student) doc.enrollment.push({ student_no: s.student_no, subject_id: id });
    }
    groups.push({ sem: 2, min: count, max: count, credits: count * credit, subjects });
  }
  add(7 - repeat, 4);
  if (!arts) add(repeat, 3);
  const fixed = [{ name: '체육', credit: arts ? 2 : repeat, classes: 8, teachers }];
  if (arts) for (const name of ['음악', '미술']) fixed.push({ name, cross: true, credit: 2, classes: 8, teachers: 1 });
  const { links } = bridge.connect(doc, { groups }, 2, groups);
  const r = mobile.recommend(groups, fixed, links, { sem: 2, classes: 8, cca: 3 }, 32, true, doc.student);
  return { doc, r };
}

for (const [repeat, arts, teachers] of [[1, false, 1], [2, false, 2], [1, true, 1]]) {
  test('통합 이동반 7타임: ' + (arts ? '체육2 + 음악·미술 각 4분반, 교사 각 1명' : '3+1 묶기 ' + repeat + '회'), () => {
    const { doc, r } = school(repeat, arts, teachers);
    assert.equal(r.message, undefined);
    assert.equal(r.picks[0].total, 28);
    assert.equal(r.picks[0].gap.avg, 0);
    const raw = structuredClone(doc);
    bridge.apply(doc, [r.update]);
    const input = sections.sectionsSummary(doc);
    assert.deepEqual(sections.validateSections(doc, input), []);
    sections.applySections(doc, input);
    schedule.placeBlocks(doc);
    const bg = doc.block_group[0];
    const { subjects, sections: list } = schedule.groupData(doc, bg.group);
    mobile.validate(bg, subjects, list);
    const pe = list.filter((x) => x.subject_id === bg.mobile.required[0].id);
    assert.equal(pe.length, 8);
    assert.ok(pe.every((x) => x.times.length === repeat));
    if (arts) {
      for (const s of bg.mobile.required.slice(1)) {
        const classes = list.filter((x) => x.subject_id === s.id);
        assert.equal(classes.length, 4);
        assert.equal(mobile.teacherError(s.name, 1, classes), null);
      }
    }
    assert.equal(schedule.blocksSummary(doc).groups[0].blocked, 0);
    schedule.assignStudents(doc);
    assert.equal(schedule.assignSummary(doc).unassigned, 0);
    for (const s of doc.student) {
      const mine = doc.assignment.filter((a) => a.student_no === s.student_no).map((a) => list.find((x) => x.id === a.section_id));
      assert.equal(mine.length, 8);
      assert.equal(mine.flatMap((x) => x.times).reduce((n, t) => n + t.end - t.start, 0), 28);
      assert.ok(mine.every((x, i) => mine.slice(i + 1).every((y) => !mobile.clash(x, y))));
    }
    assert.deepEqual(doc.enrollment, raw.enrollment);
    assert.deepEqual(doc.subject, raw.subject);
    const before = structuredClone(doc.assignment);
    applyEnroll(doc, { students: raw.student, subjects: raw.subject, enrollments: raw.enrollment }, '신청.xlsx');
    const order = (a, b) => a.student_no.localeCompare(b.student_no) || a.subject_id - b.subject_id;
    assert.deepEqual(doc.assignment.sort(order), before.sort(order));
    mobile.release(doc, bg);
    assert.ok(doc.section.every((x) => x.subject_id < 1000000 && !x.times));
  });
}
test('주 2회 체육 8분반은 교사 1명으로 7타임 앞뒤에 모두 넣을 수 없다', () => {
  assert.match(school(2, false, 1).r.message, /체육 교사 1명/);
});

test('신청 개수가 맞아도 단일 분반이 겹치면 시험 배정에서 잡는다', () => {
  const { doc, r } = school(1, true, 1);
  r.update.mobile.base = null;
  r.update.mobile.required.forEach((s, i) => { s.classes = i ? 3 : 6; });
  for (const s of r.update.mobile.specs.slice(0, 6)) s.classes = 1;
  const copy = structuredClone(doc);
  const result = bridge.previewMobile(doc, r.update);
  assert.equal(r.blocked, 0);
  assert.ok(result.blocked > 0);
  assert.ok(result.unassigned >= result.blocked);
  assert.deepEqual(doc, copy);
  r.update.mobile.specs[0].classes = null;
  assert.match(bridge.previewMobile(doc, r.update).note, /개설반수/);
});

// 실제 3학년(택6 + 체육·음악/미술 2+2) 모양: 학생마다 고른 4학점 과목이 다르고 분반 정원이 빠듯하다.
// 예전에는 4학점 분반을 '분반 수가 적은 타임'에만 놓아 같이 고른 과목이 겹쳤고, 여러 번 돌려도 같은 배치 하나만 나왔다.
function varied(weekly) {
  const random = require('../lib/anneal').seeded(31);
  const doc = { work: { grade: 3 }, subject: [], enrollment: [], block_group: [], section: [], assignment: [],
    student: Array.from({ length: 168 }, (_, i) => ({ student_no: String(30101 + i) })) };
  const weight = [9, 8, 6, 5, 4, 4, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1];
  for (const [i] of weight.entries()) doc.subject.push({ id: i + 1, name: '과목' + (i + 1), group: '택6', semester: 1, pick: 6 });
  for (const s of doc.student) {
    const mine = new Set();
    while (mine.size < 6) {
      let r = random() * weight.reduce((a, w, i) => a + (mine.has(i) ? 0 : w), 0);
      const i = weight.findIndex((w, k) => !mine.has(k) && (r -= w) < 0);
      mine.add(i);
    }
    for (const i of mine) doc.enrollment.push({ student_no: s.student_no, subject_id: i + 1 });
  }
  const count = (id) => doc.enrollment.filter((e) => e.subject_id === id).length;
  const groups = [{ sem: 4, min: 6, max: 6, credits: 24,
    subjects: doc.subject.map((s) => ({ name: s.name, credit: 4, classes: Math.ceil(count(s.id) / 24), teachers: 2 })) }];
  const fixed = [{ name: '체육', credit: 2, periods: 2, classes: 8, teachers: 4 },
    ...['음악', '미술'].map((name) => ({ name, cross: true, credit: 2, periods: 1, classes: 4, explicit: 4, teachers: 2 }))];
  const { links } = bridge.connect(doc, { groups }, 4, groups);
  const info = { sem: 4, classes: 8, cca: 3 };
  const r = mobile.recommend(groups, fixed, links, info, weekly, false, doc.student);
  assert.equal(r.message, undefined);
  bridge.apply(doc, [r.update]);
  const input = sections.sectionsSummary(doc);
  for (const v of input.subjects) v.max = String(Math.ceil(v.count / v.sections) + 2);
  sections.applySections(doc, input);
  return { doc, groups, fixed, links, info, r };
}

test('통합 이동반 2+2: 고른 과목이 학생마다 달라도 여러 번 편성하면 미배정 0명, 매번 다른 배치', () => {
  const search = require('../lib/block-search');
  const { doc } = varied(32);

  const found = search(doc, 30);
  assert.equal(found.best, 0, '미배정 ' + found.best + '명');
  assert.equal(found.distinct, found.total, '여러 번 편성하면 매번 다른 배치여야 해요');
  doc.section = found.section;
  schedule.assignStudents(doc);
  assert.equal(schedule.assignSummary(doc).unassigned, 0);
  const list = schedule.groupData(doc, doc.block_group[0].group).sections;
  mobile.validate(doc.block_group[0], schedule.groupData(doc, doc.block_group[0].group).subjects, list);
  for (const x of list) assert.ok(doc.assignment.filter((a) => a.section_id === x.id).length <= x.max_size, '정원 넘음');
  for (const s of doc.student) {
    const mine = doc.assignment.filter((a) => a.student_no === s.student_no).map((a) => list.find((x) => x.id === a.section_id));
    assert.equal(mine.length, 8);
    assert.ok(mine.every((x, i) => mine.slice(i + 1).every((y) => !mobile.clash(x, y))), '시간 겹침');
  }
});

// S57 (block-plan.md 4-8): 2+2 학교는 통합 이동반, 공강 타임을 더한 통합 이동반, 예체능 고정반 안을 모두 시험 배정해 줄 세운다
test('S57: 2+2 학교의 여러 안을 미배정 → 공강 → 교시 순으로 세우고, 체육 동시 수업 반 수를 넘는 안은 뺀다', () => {
  const { options } = require('../lib/plan-options');
  const { doc, groups, fixed, links, info, r } = varied(35);
  const ctx = { groups, fixed, links, info, weekly: 35, enforceBase: false };
  r.trial = bridge.previewMobile(doc, r.update);
  const out = options(doc, r, ctx);
  const methods = out.picks.map((p) => p.method);
  for (const m of ['통합 이동반', '통합 이동반 + 공강 타임', '예체능 고정반 · 6타임', '예체능 고정반 · 7타임']) assert.ok(methods.includes(m), m);
  assert.deepEqual(out.picks.map((p) => p.rank), [...'ABCDEFGH'.slice(0, out.picks.length)]);
  assert.ok(out.picks.every((p) => p.trial?.unassigned != null), '모든 안을 시험 배정');
  for (let i = 1; i < out.picks.length; i++) assert.ok(out.picks[i - 1].trial.unassigned <= out.picks[i].trial.unassigned);
  assert.match(out.picks[0].reason, /가장 좋아요/);
  assert.match(out.picks[1].reason, /^A안보다/);
  assert.equal(out.picks.find((p) => p.method === '통합 이동반 + 공강 타임').update.blocks, 8);
  assert.equal(out.picks.find((p) => p.method === '통합 이동반 + 공강 타임').update.pick, 8);
  assert.ok(out.rejected.some((x) => /8타임|넘쳐요/.test(x.label + x.reason)), '35교시에 안 들어가는 고정반 8타임은 이유와 함께 뺀다');

  // 체육 시설 1반: 2+2는 교시마다 체육 1분반이라 되고, 고정반은 8학급 × 2 = 16시간을 고정 시간에 못 넣는다
  const one = fixed.map((x) => x.name === '체육' ? { ...x, together: 1 } : x);
  const shared = mobile.recommend(groups, one, links, info, 35, false, doc.student);
  const limited = options(doc, shared, { ...ctx, fixed: one, quick: true });
  assert.ok(limited.picks.every((p) => p.kind === 'mobile'));
  assert.ok(limited.rejected.some((x) => /동시 수업 1반/.test(x.reason)));
  assert.ok(limited.picks.every((p) => p.trial == null), 'quick이면 시험 배정을 건너뛴다');

  // 2학기가 이미 2+2(학생별 음악·미술)이고 반드시 바꿔 들으면, 학급 단위 예체능 고정반 안은 이유와 함께 뺀다
  const later = { group: '2학기 통합 이동반', pick: 8, mobile: { sem: 5, sources: [], required: [{ id: 1000050, name: '체육', credit: 2 },
    { id: 1000051, name: '음악', side: 0, credit: 2 }, { id: 1000052, name: '미술', side: 1, credit: 2 }] } };
  doc.block_group.push(later);
  const swapped = options(doc, r, { ...ctx, quick: true });
  assert.ok(swapped.picks.every((p) => p.kind === 'mobile'));
  assert.ok(swapped.rejected.some((x) => /2학기 통합 이동반과 반대로/.test(x.reason)));
  later.mobile.required[1].name = '음악 감상과 비평'; later.mobile.required[2].name = '미술 감상과 비평'; later.mobile.swap = false;
  assert.ok(options(doc, r, { ...ctx, quick: true }).picks.some((p) => p.kind === 'fixed'), '과목명이 다르고 설정을 끄면 고정반 안도 남는다');
});

// 음악·미술 교차는 같은 학년도 두 학기에 학생마다 반드시 바꿔 듣는다 (사용자 2026-12-31).
// 학교마다 두 학기 과목명과 순서가 다를 수 있다: 이름이 같으면 이름으로, 아니면 이름 속 음악·미술로 짝짓는다
test('통합 이동반 두 학기: 과목명·순서가 달라도 음악·미술을 반드시 바꿔 듣고, 학기별 화면에서도 같다', () => {
  const view = require('../lib/mobile-view');
  const scope = require('../lib/moving-term').scope;
  const group = (sem, names) => ({ group: (sem % 2 + 1) + '학기 통합 이동반', pick: 8, mobile: { sem, sources: [], required: [
    { id: 1000000 + sem * 10, name: '체육', credit: 2 }, ...names.map((name, side) => ({ id: 1000001 + sem * 10 + side, name, side, credit: 2 }))] } });
  const student = Array.from({ length: 9 }, (_, i) => ({ student_no: String(30101 + i) }));
  const kinds = (doc, sem) => {
    const v = view(doc), names = new Map(v.subject.map((s) => [s.id, s.name]));
    return new Map(student.map((s) => [s.student_no, v.enrollment.filter((e) => e.student_no === s.student_no && names.get(e.subject_id) &&
      Math.floor((e.subject_id - 1000000) / 10) === sem && /음악|미술|가|나/.test(names.get(e.subject_id))).map((e) => names.get(e.subject_id))]));
  };
  for (const [first, second, same] of [
    [['음악과 미디어', '미술과 매체'], ['미술 창작', '음악 연주와 창작'], (a, b) => a.slice(0, 2) === b.slice(0, 2)],
    [['가 예술', '나 예술'], ['나 예술', '가 예술'], (a, b) => a === b],
  ]) {
    const doc = { student, subject: [], enrollment: [], section: [], assignment: [], block_group: [group(4, first), group(5, second)] };
    const one = kinds(doc, 4), two = kinds(doc, 5);
    for (const s of student) {
      assert.equal(one.get(s.student_no).length, 1);
      assert.equal(two.get(s.student_no).length, 1);
      assert.ok(!same(one.get(s.student_no)[0], two.get(s.student_no)[0]), s.student_no + ': ' + one.get(s.student_no) + ' → ' + two.get(s.student_no));
    }
    for (const sem of [4, 5]) {
      const part = scope(doc, sem % 2 + 1).doc;
      assert.equal(part.block_group.length, 1);
      assert.deepEqual(kinds(part, sem), sem === 4 ? one : two, '학기별 화면과 전체가 같다');
    }
    assert.equal(view.pairing(doc.block_group[0].mobile, doc.block_group[1].mobile).guessed, false);
  }
  // 학교 설정을 끄면: 과목명이 다른 두 학기는 미술/미술도 가능, 과목명이 같으면 그래도 반드시 바꿔 듣는다
  const off = (names) => { const g = group(5, names); g.mobile.swap = false; return { student, subject: [], enrollment: [], section: [], assignment: [], block_group: [group(4, ['음악과 미디어', '미술과 매체']), g] }; };
  const free = off(['미술 창작', '음악 연주와 창작']), a = kinds(free, 4), b = kinds(free, 5);
  assert.ok(student.some((s) => a.get(s.student_no)[0].slice(0, 2) === b.get(s.student_no)[0].slice(0, 2)), '설정을 끄면 같은 종류도 가능');
  const fixedNames = off(['미술과 매체', '음악과 미디어']), c = kinds(fixedNames, 4), d = kinds(fixedNames, 5);
  assert.ok(student.every((s) => c.get(s.student_no)[0] !== d.get(s.student_no)[0]), '과목명이 같으면 설정과 상관없이 바꿔 듣는다');
  const odd = { student, subject: [], enrollment: [], section: [], assignment: [], block_group: [group(4, ['가', '나']), group(5, ['다', '라'])] };
  assert.equal(view.pairing(odd.block_group[0].mobile, odd.block_group[1].mobile).guessed, true, '짝을 알 수 없으면 알린다');
});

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

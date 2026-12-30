// 가짜 학교 자료로 이동반 자동 편성(lib/anneal.js)을 본다. 실제 학생 자료는 저장소에 넣지 않는다(AGENTS.md).
// 과목 인기도가 다르고, 계열(인문·자연)마다 함께 고르는 과목 무리가 있어 실제 자료처럼 겹침과 정원이 빠듯하다.
const test = require('node:test');
const assert = require('node:assert');
const schedule = require('../lib/schedule');
const search = require('../lib/block-search');
const { seeded } = require('../lib/anneal');

function school({ students = 200, subjects = 22, blocks = 6, size = 25, extra = 1, seed = 11 } = {}) {
  const random = seeded(seed);
  const track = (s) => (s < subjects / 2 ? 0 : 1); // 앞 절반은 인문, 뒤 절반은 자연 과목
  const weight = Array.from({ length: subjects }, (_, s) => 1 + ((s * 7) % 5)); // 인기 과목과 덜 인기 과목
  const picks = [];
  for (let n = 0; n < students; n++) {
    const mine = n % 3 === 0 ? 1 : 0; // 3분의 1은 자연, 나머지는 인문
    const list = new Set();
    while (list.size < blocks) {
      const pool = [...Array(subjects).keys()].filter((s) => !list.has(s));
      const w = pool.map((s) => weight[s] * (track(s) === mine ? 4 : 1));
      let r = random() * w.reduce((a, b) => a + b, 0), i = 0;
      while ((r -= w[i]) > 0) i++;
      list.add(pool[i]);
    }
    picks.push([...list].sort((a, b) => a - b));
  }
  const subject = Array.from({ length: subjects }, (_, i) => ({ id: i + 1, name: '과목' + (i + 1), group: 'G' }));
  const enrollment = picks.flatMap((list, n) => list.map((s) => ({ student_no: String(30001 + n), subject_id: s + 1 })));
  const section = [];
  subject.forEach((x, s) => {
    const count = picks.filter((list) => list.includes(s)).length;
    const k = Math.ceil(count / size);
    for (let j = 1; j <= k; j++) section.push({ id: section.length + 1, subject_id: x.id, index: j, block: null, max_size: Math.ceil(count / k) + extra });
  });
  return { subject, section, enrollment, student: [], block_group: [{ group: 'G', blocks }], assignment: [] };
}
const missing = (doc) => new Set(doc.assignment.filter((a) => a.section_id == null).map((a) => a.student_no)).size;

test('가짜 학교: 여러 번 편성하면 미배정 0명을 찾고, 정원을 넘기지 않는다', () => {
  const doc = school();
  const result = search(doc, 40);
  assert.equal(result.best, 0, `미배정 ${result.best}명`);
  doc.section = result.section;
  schedule.assignStudents(doc);
  assert.equal(missing(doc), 0);
  for (const x of doc.section) assert.ok(doc.assignment.filter((a) => a.section_id === x.id).length <= x.max_size, '정원 넘음');
  for (const s of new Set(doc.assignment.map((a) => a.student_no))) { // 한 학생의 분반은 모두 다른 타임
    const times = doc.assignment.filter((a) => a.student_no === s).map((a) => doc.section.find((x) => x.id === a.section_id).block);
    assert.equal(new Set(times).size, times.length);
  }
});

test('가짜 학교: 고정한 분반은 그대로, 타임마다 최소 분반 수를 지킨다', () => {
  const doc = school({ seed: 5 });
  doc.section[0].block = 2; doc.section[0].pinned = true;
  doc.section[5].block = 6; doc.section[5].pinned = true;
  schedule.placeBlocks(doc, true, 7);
  assert.equal(doc.section[0].block, 2);
  assert.equal(doc.section[5].block, 6);
  for (let b = 1; b <= 6; b++) assert.ok(doc.section.filter((x) => x.block === b).length >= 7, `${b}타임 분반 부족`);
});

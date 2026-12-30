// 실제 학교 선택 자료(이름·학번 없음, 학생 순서 섞음)로 이동반 자동 편성이 미배정 0명을 찾는지 본다.
// 같은 자료로 다른 프로그램(압핀)은 네 학기 모두 0명이었다. 정원 = 분반 인원 + 추가 허용 3명.
// 실제 학생 자료는 저장소에 넣지 않는다(AGENTS.md): 개발 PC의 GYOJEOM_REAL 또는 ~/.gyojeom-private에 있을 때만 돈다.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const schedule = require('../lib/schedule');
const search = require('../lib/block-search');
const file = process.env.GYOJEOM_REAL || path.join(os.homedir(), '.gyojeom-private', 'moving-real.json');
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
if (!fs.existsSync(file)) test('실제 선택 자료가 없어 건너뜀', { skip: true }, () => {});

function makeDoc({ blocks, subjects, size, picks }, extra) {
  const subject = subjects.map((name, i) => ({ id: i + 1, name, group: 'G' }));
  const enrollment = picks.flatMap((list, n) => list.map((s) => ({ student_no: String(10001 + n), subject_id: s + 1 })));
  const section = [];
  subjects.forEach((_, s) => {
    const count = picks.filter((list) => list.includes(s)).length;
    for (let k = 1; k <= Math.ceil(count / size[s]); k++) section.push({ id: section.length + 1, subject_id: s + 1, index: k, block: null, max_size: size[s] + extra });
  });
  return { subject, section, enrollment, student: [], block_group: [{ group: 'G', blocks }], assignment: [] };
}
const unassigned = (doc) => new Set(doc.assignment.filter((a) => a.section_id == null).map((a) => a.student_no)).size;

for (const [term, d] of Object.entries(data)) {
  test(`실제 선택 자료 ${term}: 여러 번 편성하면 미배정 0명`, () => {
    const doc = makeDoc(d, 3);
    const result = search(doc, 300);
    assert.equal(result.best, 0, `${term} 미배정 ${result.best}명`);
    doc.section = result.section;
    schedule.assignStudents(doc);
    assert.equal(unassigned(doc), 0);
    for (const x of doc.section) assert.ok(doc.assignment.filter((a) => a.section_id === x.id).length <= x.max_size, '정원 넘음');
  });
}

test('실제 선택 자료: 한 번만 편성해도 시간이 겹쳐 못 듣는 학생이 없다', () => {
  for (const [term, d] of Object.entries(data)) {
    const doc = makeDoc(d, 3);
    schedule.placeBlocks(doc);
    assert.equal(schedule.blocksSummary(doc).groups[0].blocked, 0, term);
  }
});

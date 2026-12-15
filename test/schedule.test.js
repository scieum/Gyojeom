const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readEnrollFile, applyEnroll } = require('../lib/enroll');
const { applySections } = require('../lib/sections');
const s = require('../lib/schedule');
const { makeEnrollXlsx } = require('../scripts/fixtures');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-schedule-'));

async function fixtureDoc(blocks = ['6', '6'], secs = '2') {
  const f = path.join(tmp, `e${Math.random()}.xlsx`);
  await makeEnrollXlsx(f);
  const doc = applyEnroll({ work: {}, student: [], block_group: [], section: [], assignment: [] }, await readEnrollFile(f), 'e.xlsx');
  applySections(doc, {
    groups: [{ group: '1학기 [택6]', blocks: blocks[0] }, { group: '2학기 [택6]', blocks: blocks[1] }],
    subjects: doc.subject.map((x) => ({ id: x.id, sections: secs, max: '' })),
  });
  return doc;
}

test('feasible: 시간 묶음이 겹치면 다 못 넣음', () => {
  const bs = new Map([[1, new Set([1])], [2, new Set([1])], [3, new Set([1, 2])]]);
  assert.equal(s.feasible([1, 3], bs), 2);
  assert.equal(s.feasible([1, 2], bs), 1);
});

test('S5: 모든 분반이 시간 묶음에 들어가고, 시간 묶음 6개로 막히는 학생 0명', async () => {
  const doc = await fixtureDoc(['6', '6']);
  s.placeBlocks(doc);
  assert.ok(doc.section.every((x) => x.block >= 1 && x.block <= 6));
  const sum = s.blocksSummary(doc);
  assert.deepEqual(sum.groups.map((g) => g.blocked), [0, 0]);
  assert.equal(sum.groups[0].blocks.length, 6);
});

test('S5: 시간 묶음 7개도 막히는 학생 0명', async () => {
  const doc = await fixtureDoc(['7', '7']);
  s.placeBlocks(doc);
  assert.deepEqual(s.blocksSummary(doc).groups.map((g) => g.blocked), [0, 0]);
});

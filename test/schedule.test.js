const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readEnrollFile, applyEnroll } = require('../lib/enroll');
const { applySections } = require('../lib/sections');
const s = require('../lib/schedule');
const { makeEnrollXlsx } = require('../scripts/fixtures');

for (const [size, sections] of [[24, 1], [300, 5]]) {
  test('서로 겹치지 않는 선택 과목 쌍을 찾아 정원이 딱 맞는 '+size+'명 전원 배정', () => {
    const doc = { subject: [], enrollment: [], section: [], block_group: [{ group:'선택', blocks:6 }] };
    for (let id=1; id<=12; id++) {
      doc.subject.push({ id, name:'과목'+id, group:'선택' });
      for (let j=0; j<sections; j++) doc.section.push({
        id:doc.section.length+1, subject_id:id, index:j+1, max_size:size/(2*sections),
      });
    }
    for (let i=0; i<size; i++) for (let pair=0; pair<6; pair++) {
      const pick = ((Math.floor(i/2)*37 >> pair) & 1) ^ (i%2);
      doc.enrollment.push({ student_no:String(10101+i), subject_id:2*pair+1+pick });
    }
    s.placeBlocks(doc);
    s.assignStudents(doc);
    assert.equal(doc.assignment.length, size*6);
    assert.ok(doc.assignment.every(a=>a.section_id!=null));
    for (const x of doc.section) assert.equal(doc.assignment.filter(a=>a.section_id===x.id).length,x.max_size);
  });
}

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

test('S6: 미배정 0명, 같은 과목 분반 인원 차이 2명 이하, 시간 겹침 없음, 최대 인원 지킴', async () => {
  const doc = await fixtureDoc(['7', '6'], '2');
  doc.section.filter((x) => x.subject_id === 1).forEach((x) => { x.max_size = 50; });
  s.placeBlocks(doc);
  s.assignStudents(doc);
  const sum = s.assignSummary(doc);
  assert.equal(sum.unassigned, 0);
  const bySubject = new Map();
  for (const x of sum.sections) bySubject.set(x.subject_id, [...(bySubject.get(x.subject_id) ?? []), x.load]);
  for (const loads of bySubject.values()) assert.ok(Math.max(...loads) - Math.min(...loads) <= 2, `분반 인원 ${loads}`);
  assert.ok(sum.sections.filter((x) => x.subject_id === 1).every((x) => x.load <= 50));
  // 한 학생의 같은 묶음 분반들은 시간 묶음이 모두 달라야 한다
  const sec = new Map(doc.section.map((x) => [x.id, x]));
  const subj = new Map(doc.subject.map((x) => [x.id, x]));
  const seen = new Set();
  for (const a of doc.assignment) {
    const key = `${a.student_no}|${subj.get(a.subject_id).group}|${sec.get(a.section_id).block}`;
    assert.ok(!seen.has(key), `시간 겹침 ${key}`);
    seen.add(key);
  }
});

test('S6: 넣을 수 없는 과목은 미배정으로 남김', () => {
  const doc = {
    subject: [{ id: 1, name: 'A', group: 'G', pick: 2 }, { id: 2, name: 'B', group: 'G', pick: 2 }],
    enrollment: [{ student_no: '1', subject_id: 1 }, { student_no: '1', subject_id: 2 }],
    section: [{ id: 1, subject_id: 1, index: 1, block: 1, max_size: null }, { id: 2, subject_id: 2, index: 1, block: 1, max_size: null }],
    block_group: [{ group: 'G', pick: 2, blocks: 2 }],
    assignment: [],
  };
  s.assignStudents(doc);
  assert.equal(s.assignSummary(doc).unassigned, 1);
  assert.equal(doc.assignment.filter((a) => a.section_id == null).length, 1);
});

test('S7: 시간 겹침과 분반 꽉 참을 구분해 이유를 붙임', () => {
  const doc = {
    student: [{ student_no: '1', name: '학생001' }, { student_no: '2', name: '학생002' }, { student_no: '3', name: '학생003' }],
    subject: [{ id: 1, name: '역학과 에너지', group: 'G', pick: 2 }, { id: 2, name: '물질과 에너지', group: 'G', pick: 2 }],
    // 학생002·003이 물질과 에너지 한 자리를 다툼 → 한 명은 꽉 참
    enrollment: [{ student_no: '1', subject_id: 1 }, { student_no: '1', subject_id: 2 }, { student_no: '2', subject_id: 2 }, { student_no: '3', subject_id: 2 }],
    section: [{ id: 1, subject_id: 1, index: 1, block: 1, max_size: null }, { id: 2, subject_id: 2, index: 1, block: 1, max_size: 1 }],
    block_group: [{ group: 'G', pick: 2, blocks: 2 }],
    assignment: [],
  };
  s.assignStudents(doc);
  const d = s.unassignedDetails(doc);
  assert.equal(d.length, 2);
  assert.ok(d.some((x) => /역학과 에너지 ↔ 물질과 에너지 시간 겹침|물질과 에너지 ↔ 역학과 에너지 시간 겹침/.test(x.reason)));
  assert.ok(d.some((x) => ['2', '3'].includes(x.student_no) && x.reason === '물질과 에너지 분반이 꽉 참'));
});

test('S8: 같은 과목 안에서만, 시간 겹침·최대 인원이면 못 옮김', () => {
  const doc = {
    subject: [{ id: 1, name: 'A', group: 'G', pick: 2 }, { id: 2, name: 'B', group: 'G', pick: 2 }, { id: 3, name: 'C', group: 'H', pick: 1 }],
    section: [
      { id: 1, subject_id: 1, index: 1, block: 1, max_size: null }, { id: 2, subject_id: 1, index: 2, block: 2, max_size: null },
      { id: 3, subject_id: 1, index: 3, block: 3, max_size: 1 }, { id: 4, subject_id: 1, index: 4, block: 3, max_size: null },
      { id: 5, subject_id: 2, index: 1, block: 2, max_size: null }, { id: 6, subject_id: 3, index: 1, block: 4, max_size: null },
    ],
    assignment: [
      { student_no: '1', subject_id: 1, section_id: 1, manual: false }, { student_no: '1', subject_id: 2, section_id: 5, manual: false },
      { student_no: '1', subject_id: 3, section_id: 6, manual: false }, { student_no: '2', subject_id: 1, section_id: 3, manual: false },
    ],
  };
  assert.equal(s.moveStudent(doc, '1', 1, 5), '옮길 수 없음: 같은 과목의 분반이 아니에요');
  assert.equal(s.moveStudent(doc, '1', 1, 2), '옮길 수 없음: 시간 겹침');
  assert.equal(s.moveStudent(doc, '1', 1, 3), '옮길 수 없음: 최대 인원이 넘쳐요');
  assert.equal(s.moveStudent(doc, '1', 1, 4), null);
  assert.deepEqual(doc.assignment[0], { student_no: '1', subject_id: 1, section_id: 4, manual: true });
  assert.deepEqual(s.studentPlan(doc, '1')[0].options.map((o) => o.id), [1, 2, 3]);
});

test('S5: 시간 묶음 7개도 막히는 학생 0명', async () => {
  const doc = await fixtureDoc(['7', '7']);
  s.placeBlocks(doc);
  assert.deepEqual(s.blocksSummary(doc).groups.map((g) => g.blocked), [0, 0]);
});

// 김민준(20101)의 1학기 첫 짝(0:0 ↔ 0:1) 신청을 바꾼다
const flip20101 = (p) => {
  const set = p.get('20101');
  const [from, to] = set.has('0:0') ? ['0:0', '0:1'] : ['0:1', '0:0'];
  set.delete(from);
  set.add(to);
};

test('S13: 다시 올려도 분반·배정은 남고, 신청이 바뀐 학생만 다시 확인 필요', async () => {
  const doc = await fixtureDoc(['6', '6']);
  s.placeBlocks(doc);
  s.assignStudents(doc);
  const sections = doc.section.map((x) => x.id).join();
  const kept = doc.assignment.filter((a) => a.student_no === '20102' && a.section_id != null).length;

  const f = path.join(tmp, 'changed.xlsx');
  await makeEnrollXlsx(f, { edit: flip20101 });
  applyEnroll(doc, await readEnrollFile(f), 'changed.xlsx');

  assert.equal(doc.section.map((x) => x.id).join(), sections);
  assert.equal(doc.assignment.filter((a) => a.student_no === '20102' && a.section_id != null).length, kept);
  const u = s.unassignedDetails(doc);
  assert.deepEqual([...new Set(u.map((x) => x.student_no))], ['20101']);
  assert.equal(u.length, 1);
  assert.match(u[0].reason, /다시 확인 필요 · 신청이 바뀌었어요 · .+ → .+/); // 바뀌기 전 과목도 보여 줌 (피그마 161:13171)
});

test('S15: 인원표 — 배정 전엔 예상, 배정 뒤엔 칸 합이 묶음 신청 수와 같음', async () => {
  const doc = await fixtureDoc(['7', '6']);
  s.placeBlocks(doc);
  const before = s.headcountTable(doc);
  assert.ok(before.every((g) => g.placed && g.rows.every((r) => r.cells.flat().length > 0)));
  s.assignStudents(doc);
  assert.equal(s.assignSummary(doc).unassigned, 0);
  for (const g of s.headcountTable(doc)) {
    assert.equal(g.totals.reduce((a, t) => a + t, 0), g.asked, g.group);
    assert.ok(g.rows.every((r) => r.total === r.asked), g.group);
  }
});

test('S16: 바꾼 분반별 정원(예: 16·14)대로 배정', async () => {
  const doc = await fixtureDoc(['7', '6']);
  const c = doc.enrollment.filter((e) => e.subject_id === 1).length;
  const a = Math.ceil(c / 2) + 3;
  applySections(doc, {
    groups: [{ group: '1학기 [택6]', blocks: '7' }, { group: '2학기 [택6]', blocks: '6' }],
    subjects: doc.subject.map((x) => ({ id: x.id, sections: '2', max: x.id === 1 ? `${a}, ${c - a}` : '' })),
  });
  s.placeBlocks(doc);
  s.assignStudents(doc);
  const loads = s.assignSummary(doc).sections.filter((x) => x.subject_id === 1).map((x) => x.load);
  assert.deepEqual(loads, [a, c - a]);
});

test('S17: 손으로 놓은 분반은 자동 편성이 그대로 두고, 나머지만 놓음', async () => {
  const doc = await fixtureDoc(['7', '6']);
  const first = doc.section[0];
  assert.equal(s.setBlock(doc, first.id, 1), null);
  assert.match(s.setBlock(doc, first.id, 99), /다시 골라/);
  s.placeBlocks(doc);
  assert.equal(first.block, 1);
  assert.equal(first.pinned, true);
  assert.ok(doc.section.every((x) => x.block != null));
  s.setBlock(doc, first.id, null);
  assert.equal(first.pinned, false);
  s.placeBlocks(doc);
  assert.ok(first.block != null);
});

test('S18: 묶음을 고친 뒤 수강신청을 다시 올려도 고친 묶음과 분반이 남음', async () => {
  const { applyGroups } = require('../lib/sections');
  const doc = await fixtureDoc(['7', '6']);
  const moved = doc.subject.filter((x) => x.group === '1학기 [택6]').slice(0, 2).map((x) => x.id);
  applyGroups(doc, {
    groups: [{ from: '1학기 [택6]', name: '1학기 [택6]', pick: '5' }, { from: null, name: '1학기 [택1]', pick: '1' }, { from: '2학기 [택6]', name: '2학기 [택6]', pick: '6' }],
    subjects: doc.subject.map((x) => ({ id: x.id, group: moved.includes(x.id) ? '1학기 [택1]' : x.group })),
  });
  const sections = doc.section.length;
  const f = path.join(tmp, 'again.xlsx');
  await makeEnrollXlsx(f);
  applyEnroll(doc, await readEnrollFile(f), 'again.xlsx');
  assert.equal(doc.subject.filter((x) => x.group === '1학기 [택1]').length, 2);
  assert.equal(doc.section.length, sections);
  assert.deepEqual(doc.block_group.map((g) => g.group).sort(), ['1학기 [택1]', '1학기 [택6]', '2학기 [택6]']);
});

test('막힘의 원인: 같은 시간 묶음에만 있는 두 과목을 짚는다 (피그마 160:8537)', () => {
  const { blockCause } = require('../lib/schedule');
  // 물리(1)·화학(2)은 B타임에만, 생명(3)은 A·B. 물리+화학을 고른 2명이 막힌다
  const sections = [{ id: 1, subject_id: 1, block: 2 }, { id: 2, subject_id: 2, block: 2 }, { id: 3, subject_id: 3, block: 1 }, { id: 4, subject_id: 3, block: 2 }];
  const picks = new Map([['a', [1, 2]], ['b', [2, 1]], ['c', [1, 3]], ['d', [3, 2]]]);
  assert.deepEqual(blockCause(picks, sections), { subjects: [1, 2], students: 2, blocks: [2] });
  assert.equal(blockCause(new Map([['c', [1, 3]]]), sections), null);
});

test('두 줄로 나눈 과목: 첫 줄 분반은 한 타임에, 둘째 줄 분반은 다른 한 타임에 함께 (손으로 옮기면 줄째로)', async () => {
  const doc = await fixtureDoc(['6', '6'], '2');
  const first = doc.subject.find((x) => x.group === '1학기 [택6]');
  const n = doc.enrollment.filter((e) => e.subject_id === first.id).length;
  applySections(doc, { groups: [{ group: '1학기 [택6]', blocks: '6' }, { group: '2학기 [택6]', blocks: '6' }],
    subjects: doc.subject.map((x) => x.id === first.id ? { id: x.id, sections: '7', max: Array(7).fill(Math.ceil(n / 7) + 5).join(', '), splitAt: 5 } : { id: x.id, sections: '2', max: '' }) });
  const rows = doc.section.filter((x) => x.subject_id === first.id).sort((a, b) => a.index - b.index);
  const blocksOf = (list) => [...new Set(list.map((x) => x.block))];
  s.placeBlocks(doc);
  assert.equal(blocksOf(rows.slice(0, 5)).length, 1);
  assert.equal(blocksOf(rows.slice(5)).length, 1);
  assert.notEqual(rows[0].block, rows[5].block);
  assert.ok(rows.every((x) => !x.pinned)); // 줄을 맞추려고 잠시 고정한 것은 풀어 둔다
  const to = [1, 2, 3, 4, 5, 6].find((b) => b !== rows[0].block && b !== rows[5].block);
  assert.equal(s.setBlock(doc, rows[2].id, to), null);
  assert.deepEqual(rows.slice(0, 5).map((x) => [x.block, x.pinned]), Array(5).fill([to, true]));
  assert.ok(!rows[5].pinned && rows[5].block !== to);
  s.placeBlocks(doc); // 손으로 놓은 첫 줄은 그대로, 둘째 줄은 다른 한 타임
  assert.ok(rows.slice(0, 5).every((x) => x.block === to));
  assert.equal(blocksOf(rows.slice(5)).length, 1);
  assert.notEqual(rows[5].block, to);
});

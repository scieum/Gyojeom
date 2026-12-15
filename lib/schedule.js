// 이동반 편성 계산 (slices S5~).
// 선택 묶음마다 시간 묶음이 B개 있고, 분반 하나는 시간 묶음 하나에 들어간다.
// 학생은 고른 과목마다 분반 하나를 듣고, 그 분반들의 시간 묶음은 서로 달라야 한다.

const BLOCK_NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const blockName = (b) => BLOCK_NAMES[b - 1] ?? String(b);

// 선택 묶음별로 필요한 자료를 모은다.
function groupData(doc, group) {
  const subjects = doc.subject.filter((s) => s.group === group);
  const ids = new Set(subjects.map((s) => s.id));
  const picks = new Map(); // 학번 → 이 묶음에서 고른 과목 id 목록
  for (const e of doc.enrollment) {
    if (!ids.has(e.subject_id)) continue;
    if (!picks.has(e.student_no)) picks.set(e.student_no, []);
    picks.get(e.student_no).push(e.subject_id);
  }
  return { subjects, ids, picks, sections: doc.section.filter((x) => ids.has(x.subject_id)) };
}

// 학생 한 명이 고른 과목을 서로 다른 시간 묶음에 모두 넣을 수 있는지 (이분 매칭)
function feasible(subjectIds, blocksOf) {
  const used = new Map(); // 시간 묶음 → 과목
  const tryPut = (s, seen) => {
    for (const b of blocksOf.get(s) ?? []) {
      if (seen.has(b)) continue;
      seen.add(b);
      if (!used.has(b) || tryPut(used.get(b), seen)) { used.set(b, s); return true; }
    }
    return false;
  };
  let ok = 0;
  for (const s of subjectIds) if (tryPut(s, new Set())) ok++;
  return ok;
}

function blocksBySubject(sections) {
  const m = new Map();
  for (const x of sections) {
    if (x.block == null) continue;
    if (!m.has(x.subject_id)) m.set(x.subject_id, new Set());
    m.get(x.subject_id).add(x.block);
  }
  return m;
}

// 시간이 겹쳐 고른 과목을 다 못 듣는 학생 수
function blockedStudents(picks, sections) {
  const bs = blocksBySubject(sections);
  let n = 0;
  for (const list of picks.values()) if (feasible(list, bs) < list.length) n++;
  return n;
}

// S5: 분반을 시간 묶음에 놓는다. 1) 함께 고른 학생이 적은 쪽으로 차례로 놓고 2) 막히는 학생이 줄면 옮긴다.
function placeBlocks(doc) {
  for (const bg of doc.block_group) {
    const { subjects, picks, sections } = groupData(doc, bg.group);
    const B = bg.blocks;
    const co = new Map(); // "a|b" → 둘 다 고른 학생 수
    for (const list of picks.values()) {
      for (const a of list) for (const b of list) if (a !== b) co.set(`${a}|${b}`, (co.get(`${a}|${b}`) ?? 0) + 1);
    }
    const nSec = new Map(subjects.map((s) => [s.id, sections.filter((x) => x.subject_id === s.id).length]));
    const count = new Map(subjects.map((s) => [s.id, 0]));
    for (const list of picks.values()) for (const s of list) count.set(s, count.get(s) + 1);

    const cost = (x, b) => {
      let c = 0;
      for (const y of sections) {
        if (y === x || y.block !== b) continue;
        if (y.subject_id === x.subject_id) c += 1e6; // 같은 과목 분반은 되도록 다른 시간에
        else c += (co.get(`${x.subject_id}|${y.subject_id}`) ?? 0) / nSec.get(y.subject_id);
      }
      return c;
    };
    const load = (b) => sections.filter((y) => y.block === b).length;

    for (const x of sections) x.block = null;
    const order = [...sections].sort((a, b) => count.get(b.subject_id) - count.get(a.subject_id) || a.id - b.id);
    for (const x of order) {
      let best = 1;
      let bestKey = [Infinity, Infinity];
      for (let b = 1; b <= B; b++) {
        const key = [cost(x, b), load(b)];
        if (key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) { best = b; bestKey = key; }
      }
      x.block = best;
    }

    // 고쳐 놓기: 분반 하나를 다른 시간 묶음으로 옮겨서 막히는 학생이 줄면 받아들인다.
    let blocked = blockedStudents(picks, sections);
    for (let pass = 0; pass < 5 && blocked > 0; pass++) {
      let improved = false;
      for (const x of order) {
        const from = x.block;
        for (let b = 1; b <= B && blocked > 0; b++) {
          if (b === from) continue;
          x.block = b;
          const n = blockedStudents(picks, sections);
          if (n < blocked) { blocked = n; improved = true; break; }
          x.block = from;
        }
      }
      if (!improved) break;
    }
  }
  doc.assignment = [];
  return doc;
}

function blocksSummary(doc) {
  const subjectName = new Map(doc.subject.map((s) => [s.id, s.name]));
  return {
    placed: doc.section.length > 0 && doc.section.every((x) => x.block != null),
    hasAssignment: doc.assignment.length > 0,
    groups: doc.block_group.map((bg) => {
      const { picks, sections } = groupData(doc, bg.group);
      return {
        group: bg.group,
        blocks: Array.from({ length: bg.blocks }, (_, i) => ({
          name: blockName(i + 1),
          sections: sections.filter((x) => x.block === i + 1).map((x) => `${subjectName.get(x.subject_id)} ${x.index}반`),
        })),
        unplaced: sections.filter((x) => x.block == null).length,
        blocked: sections.every((x) => x.block != null) ? blockedStudents(picks, sections) : null,
      };
    }),
  };
}

module.exports = { placeBlocks, blocksSummary, blockName, groupData, feasible, blocksBySubject, blockedStudents };

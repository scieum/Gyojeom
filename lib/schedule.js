// 이동반 편성 계산 (slices S5~).
// 선택 묶음마다 시간 묶음이 B개 있고, 분반 하나는 시간 묶음 하나에 들어간다.
// 학생은 고른 과목마다 분반 하나를 듣고, 그 분반들의 시간 묶음은 서로 달라야 한다.

const { jointKeys, keyOf } = require('./joint');
const mobile = require('./mobile');
const { placeAnneal, repairStudents, seeded } = require('./anneal');
class BlockMinimumError extends Error {}

const BLOCK_NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const blockName = (b) => `${BLOCK_NAMES[b - 1] ?? b}타임`; // 사용자 결정 2026-12-28: 시간 묶음은 'A타임'
const halfName = (x) => x.half === 1 ? ' 앞' : x.half === 2 ? ' 뒤' : '';
const overlaps = (x, y) => x.times || y.times ? mobile.clash(x, y) :
  x.block === y.block && (!x.half || !y.half || x.half === y.half);
const timeLabel = (x) => x.times ? mobile.timeText(x) : blockName(x.block) + halfName(x);

function slots(bg, subject) {
  const credit = bg.layout ? new Map(bg.credits).get(subject.name) : 0;
  const out = [];
  for (let block = 1; block <= bg.blocks; block++) {
    const b = bg.layout?.[block - 1];
    if (b && !(credit <= b.width)) continue;
    if (b?.split && credit <= b.width / 2) out.push({ block, half: 1 }, { block, half: 2 });
    else out.push({ block });
  }
  return out;
}

function put(x, slot) {
  x.block = slot.block;
  if (slot.half) x.half = slot.half;
  else delete x.half;
}

// 두 줄로 나눈 과목의 줄별 분반 (sections.js가 둘째 줄 첫 분반에 second_part를 단다)
function splitParts(sections) {
  const out = [];
  for (const id of new Set(sections.map((x) => x.subject_id))) {
    const list = sections.filter((x) => x.subject_id === id).sort((a, b) => a.index - b.index);
    const at = list.findIndex((x) => x.second_part);
    if (at > 0) out.push(list.slice(0, at), list.slice(at));
  }
  return out;
}

// 묶기 타임에서는 긴 수업이 앞뒤 칸을 모두 차지하므로 두 칸을 함께 검사한다.
function splitMatch(ids, options) {
  const rows = ids.map((id) => options(id)).sort((a, b) => a.length - b.length);
  const chosen = [];
  let best = [];
  function walk(i) {
    if (chosen.length > best.length) best = chosen.slice();
    if (chosen.length + rows.length - i <= best.length) return;
    const seen = new Set();
    for (const x of rows[i]) {
      const key = x.times ? JSON.stringify(x.times) : x.block * 3 + (x.half ?? 0);
      if (seen.has(key) || chosen.some((y) => overlaps(x, y))) continue;
      seen.add(key);
      chosen.push(x);
      walk(i + 1);
      chosen.pop();
      if (best.length === rows.length) return;
    }
    walk(i + 1);
  }
  walk(0);
  return best;
}

// 선택 묶음별로 필요한 자료를 모은다.
function groupData(doc, group) {
  if (doc.block_group?.some((g) => g.group === group && g.mobile)) doc = mobile.view(doc);
  const subjects = doc.subject.filter((s) => s.group === group);
  const ids = new Set(subjects.map((s) => s.id));
  const picks = new Map(); // 학번 → 이 묶음에서 고른 과목 id 목록
  const joint = jointKeys(doc); // S29: 공동교육과정으로 듣는 과목은 이동반 배정에서 뺀다
  const nameOf = new Map(subjects.map((s) => [s.id, s.name]));
  for (const e of doc.enrollment) {
    if (!ids.has(e.subject_id)) continue;
    if (joint.has(keyOf(e.student_no, nameOf.get(e.subject_id)))) continue;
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
  if (sections.some((x) => x.half || x.times)) {
    const bySubject = new Map();
    for (const x of sections) if (x.block != null) {
      if (!bySubject.has(x.subject_id)) bySubject.set(x.subject_id, []);
      bySubject.get(x.subject_id).push(x);
    }
    const cache = new Map();
    let blocked = 0;
    for (const ids of picks.values()) {
      const key = ids.join();
      if (!cache.has(key)) cache.set(key, splitMatch(ids, (id) => bySubject.get(id) ?? []).length < ids.length);
      if (cache.get(key)) blocked++;
    }
    return blocked;
  }
  const bs = blocksBySubject(sections);
  let n = 0;
  for (const list of picks.values()) if (feasible(list, bs) < list.length) n++;
  return n;
}

// 막힘의 원인 (피그마 160:8537): 함께 고른 과목들의 분반이 과목 수보다 적은 시간 묶음에만 있는 가장 작은 과목 묶음.
// 가장 많은 학생을 막는 것 하나를 돌려준다. 반쪽·교시 단위 분반(통합 이동반)은 따지지 않는다
function blockCause(picks, sections) {
  if (sections.some((x) => x.half || x.times)) return null;
  const bs = blocksBySubject(sections);
  const subsets = (list, k, from = 0) => (k === 0 ? [[]] : list.slice(from).flatMap((x, i) => subsets(list, k - 1, from + i + 1).map((r) => [x, ...r])));
  const count = new Map();
  for (const list of picks.values()) {
    if (feasible(list, bs) === list.length) continue;
    let found = null;
    for (let k = 2; k <= list.length && !found; k++) found = subsets([...list].sort((a, b) => a - b), k).find((set) => new Set(set.flatMap((id) => [...(bs.get(id) ?? [])])).size < k);
    if (found) count.set(found.join(), (count.get(found.join()) ?? 0) + 1);
  }
  const [key, students] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!key) return null;
  const ids = key.split(',').map(Number);
  return { subjects: ids, students, blocks: [...new Set(ids.flatMap((id) => [...(bs.get(id) ?? [])]))].sort((a, b) => a - b) };
}

// 모든 학생이 두 과목 중 하나씩 고른 경우에는 쌍마다 한 타임을 쓰면 된다.
// 분반을 여러 타임에 나눈 기존 안으로 전원 배정이 되면 그 안을 유지한다.
function tryPairedBlocks(doc, bg, subjects, sections, choices, co, count, size, blocked, minimum) {
  if (!size || subjects.length !== 2 * bg.blocks || sections.some(x => x.pinned || x.times) ||
      bg.layout?.some(b => b.split) || !blocked && sections.every(x => x.max_size == null)) return;
  const remaining = new Set(subjects.map(s => s.id));
  const plan = new Map();
  for (const a of remaining) {
    remaining.delete(a);
    const b = [...remaining].find(id => !co.has(a+'|'+id) && count.get(a)+count.get(id) === size);
    if (b == null) return;
    remaining.delete(b);
    const block = plan.size / 2 + 1;
    for (const id of [a,b]) {
      const rows = sections.filter(x => x.subject_id === id);
      if (!count.get(id) || !choices.get(id).some(x => x.block === block) ||
          rows.reduce((sum,x) => sum + (x.max_size ?? Infinity), 0) < count.get(id)) return;
      plan.set(id, block);
    }
  }
  if (minimum) {
    const counts = Array(bg.blocks).fill(0);
    for (const x of sections) counts[plan.get(x.subject_id) - 1]++;
    if (counts.some(n => n < minimum)) return;
  }
  if (!blocked) {
    const trial = assignStudents({ ...doc, block_group: [bg] });
    if (!trial.assignment.some(a => a.section_id == null)) return;
  }
  for (const x of sections) put(x, { block: plan.get(x.subject_id) });
}

// 부족한 타임에서 출발해 여유가 있는 타임까지 이동 경로를 찾는다.
// 학점 때문에 바로 옮길 수 없다면 중간 타임을 거친다. 고정 분반은 옮기지 않는다.
function fillMinimum(bg, sections, choices, cost, minimum) {
  const counts = Array(bg.blocks + 1).fill(0);
  for (const x of sections) counts[x.block]++;
  for (let target = 1; target <= bg.blocks; target++) {
    while (counts[target] < minimum) {
      const queue = [target], moves = new Map();
      let donor;
      for (const to of queue) {
        const candidates = [];
        for (const x of sections) {
          if (x.pinned || x.block === target || moves.has(x.block)) continue;
          for (const slot of choices.get(x.subject_id)) {
            if (slot.block === to) candidates.push({ x, slot, delta: cost(x, slot) - cost(x, x) });
          }
        }
        candidates.sort((a,b) => a.delta - b.delta || counts[b.x.block] - counts[a.x.block]);
        for (const move of candidates) {
          const from = move.x.block;
          if (moves.has(from)) continue;
          moves.set(from, move);
          if (counts[from] > minimum) { donor = from; break; }
          queue.push(from);
        }
        if (donor) break;
      }
      if (!donor) throw new BlockMinimumError(`${bg.group} · ${blockName(target)}에 ${minimum}분반을 놓을 수 없어요. 손으로 고정한 분반과 과목별 학점을 확인해 주세요.`);
      counts[donor]--;
      counts[target]++;
      while (donor !== target) {
        const { x, slot } = moves.get(donor);
        put(x, slot);
        donor = slot.block;
      }
    }
  }
  return counts;
}

// S5: 함께 고른 학생이 적은 쪽으로 놓고, 학급 수 하한을 지키면서 겹침을 줄인다.
function placeBlocks(doc, explore=false, minimum=0) {
  for (const bg of doc.block_group) {
    const { subjects, picks, sections } = groupData(doc, bg.group);
    if (bg.mobile) {
      mobile.place(bg, subjects, sections, picks, explore ? Math.random : seeded(bg.blocks * 7919 + sections.length));
      if(bg.mobile.annualFour){
        if(!require('./annual-four')(bg,subjects,sections,picks))throw Error('연간 편성 조건이 바뀌었어요. 연간 계산을 다시 실행해 주세요.');
        mobile.validate(bg,subjects,sections);
      }
      if (minimum) for (let b = 1; b <= bg.blocks; b++) {
        const n = sections.filter(x => mobile.times(x).some(t => t.block === b)).length;
        if (n < minimum) throw new BlockMinimumError(`${bg.group} · ${blockName(b)}에 ${n}분반만 있어요. 고정반 ${minimum}개 이상이 되도록 통합 이동반 구성을 확인해 주세요.`);
      }
      continue;
    }
    // 두 줄로 나눈 과목 (사용자 2026-12-31): 첫 줄 분반은 한 타임에 함께, 둘째 줄 분반은 다른 한 타임에 함께.
    // 줄마다 대표 분반 하나로 먼저 놓아 줄의 타임을 정하고, 줄 분반을 그 타임에 잠시 고정한 채 모두 다시 놓는다
    const parts = splitParts(sections), pins = sections.map((x) => [x, x.pinned]);
    try {
      if (parts.length) {
        const lead = parts.map((p) => p.find((x) => x.pinned) ?? p[0]);
        const rest = new Set(parts.flat().filter((x) => !lead.includes(x)));
        placeGroup(doc, bg, subjects, picks, sections.filter((x) => !rest.has(x)), explore, 0, false);
        parts.forEach((p, i) => { for (const x of p) { put(x, lead[i]); x.pinned = true; } });
      }
      placeGroup(doc, bg, subjects, picks, sections, explore, minimum, !explore);
    } finally {
      for (const [x, p] of pins) if (p) x.pinned = p; else delete x.pinned;
    }
  }
  doc.assignment = [];
  return doc;
}

// 선택 묶음 하나의 분반을 타임에 놓는다. paired면 두 과목 한 쌍씩 한 타임 안도 본다
function placeGroup(doc, bg, subjects, picks, sections, explore, minimum, paired) {
    const required = minimum * bg.blocks;
    if (sections.length < required) throw new BlockMinimumError(`${bg.group} · 고정반 ${minimum}개 × ${bg.blocks}타임에 최소 ${required}분반이 필요해요. 현재 ${sections.length}분반으로 ${required - sections.length}분반이 부족해요.`);
    const choices = new Map(subjects.map((s) => [s.id, slots(bg, s)]));
    const missing = subjects.find((s) => sections.some((x) => x.subject_id === s.id) && !choices.get(s.id).length);
    if (missing) throw new Error(`${missing.name}의 학점에 맞는 타임이 없어요. 타임 추천을 다시 적용해 주세요.`);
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
        if (y === x || !overlaps(y, b)) continue;
        if (y.subject_id === x.subject_id) c += 1e6; // 같은 과목 분반은 되도록 다른 시간에
        else c += (co.get(`${x.subject_id}|${y.subject_id}`) ?? 0) / nSec.get(y.subject_id);
      }
      return c;
    };
    const load = (b) => sections.filter((y) => overlaps(y, b)).length;

    // S17: 손으로 놓은 분반(pinned)은 그대로 두고 나머지만 놓는다
    for (const x of sections) if (!x.pinned) x.block = null;
    const order = sections.filter((x) => !x.pinned).sort((a, b) => count.get(b.subject_id) - count.get(a.subject_id) || a.id - b.id);
    if(explore)for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
    for (const x of order) {
      let best;
      let bestKey = [Infinity, Infinity];
      for (const b of choices.get(x.subject_id)) {
        const key = [cost(x, b), load(b)];
        if (key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) { best = b; bestKey = key; }
      }
      put(x, best);
    }

    // 고쳐 놓기: 분반 하나를 다른 시간 묶음으로 옮겨서 막히는 학생이 줄면 받아들인다.
    const counts = fillMinimum(bg, sections, choices, cost, minimum);
    let blocked = blockedStudents(picks, sections);
    for (let pass = 0; pass < (explore?0:5) && blocked > 0; pass++) {
      let improved = false;
      for (const x of order) {
        const from = { block: x.block, half: x.half };
        for (const b of choices.get(x.subject_id)) {
          if (!blocked || (b.block === from.block && b.half === from.half)) continue;
          if (b.block !== from.block && counts[from.block] <= minimum) continue;
          put(x, b);
          const n = blockedStudents(picks, sections);
          if (n < blocked) {
            counts[from.block]--;
            counts[b.block]++;
            blocked = n; improved = true; break;
          }
          put(x, from);
        }
      }
      if (!improved) break;
    }
    // 그래도 막히거나 정원이 정해져 있으면, 분반을 옮기고 맞바꾸며 겹침과 정원 넘침을 더 줄인다 (반쪽 타임이 있는 묶음은 위 방식만 쓴다)
    if ((blocked > 0 || sections.some((x) => x.max_size != null)) && !bg.layout?.some((b) => b.split)) {
      blocked = placeAnneal({ sections, choices, picks, blocks: bg.blocks, minimum, random: explore ? Math.random : seeded(bg.blocks * 7919 + sections.length) });
    }
    if(paired)tryPairedBlocks(doc, bg, subjects, sections, choices, co, count, picks.size, blocked, minimum);
}

// S17: 분반 하나를 손으로 시간 묶음에 놓는다(block = null이면 다시 자동에 맡김). 배치가 바뀌므로 배정은 지운다.
function setBlock(doc, sectionId, block) {
  const x = doc.section.find((y) => y.id === sectionId);
  if (!x) return '그런 분반이 없어요.';
  const bg = doc.block_group.find((g) => g.group === mobile.view(doc).subject.find((s) => s.id === x.subject_id)?.group);
  if (bg?.mobile) return '통합 이동반은 연결된 수업을 함께 자동 편성해 주세요.';
  if (block != null && (!Number.isInteger(block) || block < 1 || block > (bg?.blocks ?? 0))) return '시간 묶음을 다시 골라 주세요.';
  const subject = doc.subject.find((s) => s.id === x.subject_id);
  const options = block == null ? [{ block }] : slots(bg, subject).filter((b) => b.block === block);
  if (!options.length) return '과목 학점보다 타임 폭이 작아요.';
  // 두 줄로 나눈 과목은 그 줄 분반을 함께 옮긴다
  const part = splitParts(doc.section.filter((y) => y.subject_id === x.subject_id)).find((p) => p.includes(x)) ?? [x];
  const load = (slot) => doc.section.filter((y) => !part.includes(y) && y.subject_id === x.subject_id && overlaps(y, slot)).length;
  const slot = options.sort((a, b) => load(a) - load(b))[0];
  for (const y of part) { put(y, slot); y.pinned = block != null; }
  doc.assignment = [];
  return null;
}

function blocksSummary(doc) {
  const subjectName = new Map(mobile.view(doc).subject.map((s) => [s.id, s.name]));
  return {
    placed: doc.section.length > 0 && doc.section.every((x) => x.block != null),
    hasAssignment: doc.assignment.length > 0,
    groups: doc.block_group.map((bg) => {
      const { picks, sections } = groupData(doc, bg.group);
      return {
        group: bg.group,
        mobile: !!bg.mobile,
        blocks: Array.from({ length: bg.blocks }, (_, i) => ({
          name: blockName(i + 1) + (bg.layout ? ` · ${bg.layout[i].width}학점` : ''),
          sections: sections.filter((x) => mobile.times(x).some((t) => t.block === i + 1)).map((x) => {
            const t = x.times?.find((a) => a.block === i + 1);
            const when = t ? ' (' + (t.start + 1) + (t.end > t.start + 1 ? '~' + t.end : '') + '교시)' : halfName(x);
            return `${subjectName.get(x.subject_id)} ${x.index}반${when}`;
          }),
        })),
        unplaced: sections.filter((x) => x.block == null).length,
        list: sections.map((x) => ({ id: x.id, name: `${subjectName.get(x.subject_id)} ${x.index}반`, block: x.block, pinned: !!x.pinned })),
        blocked: sections.every((x) => x.block != null) ? blockedStudents(picks, sections) : null,
        cause: (() => {
          const c = sections.every((x) => x.block != null) && blockCause(picks, sections);
          return c ? { students: c.students, kinds: c.subjects.length, blocks: c.blocks.map(blockName),
            sections: sections.filter((x) => c.subjects.includes(x.subject_id)).map((x) => `${subjectName.get(x.subject_id)} ${x.index}반`) } : null;
        })(),
      };
    }),
  };
}

// S6: 학생을 분반에 배정한다. 1) 학생마다 시간이 겹치지 않게, 덜 찬 분반부터 넣고 2) 같은 과목 분반 인원을 고르게 맞춘다.
function assignStudents(doc) {
  const numbers=new Map((doc.student??[]).map(s=>[s.student_no,String(s.new_student_no||s.student_no)]));
  doc.assignment = [];
  for (const bg of doc.block_group) {
    const data = groupData(doc, bg.group);
    // 2+2 통합 이동반: 체육+예술 한 쌍을 타임 하나 쓰는 분반으로 바꿔 일반 묶음처럼 배정(정원 다시 짜기·인원 고르게)하고 마지막에 되돌린다
    const pair = bg.mobile && !bg.mobile.mixed && !bg.mobile.annualFour && mobile.twoPlusTwo(bg.mobile) ? mobile.pairs(bg.mobile, data.sections, data.picks) : null;
    const { picks, sections } = pair ?? data;
    const split = !pair && bg.layout?.some((b) => b.split);
    const load = new Map(sections.map((x) => [x.id, 0]));
    const bySubject = new Map();
    for (const x of sections) {
      if (!bySubject.has(x.subject_id)) bySubject.set(x.subject_id, []);
      bySubject.get(x.subject_id).push(x);
    }
    const hasRoom = (x) => x.max_size == null || load.get(x.id) < x.max_size;
    const placed = new Map(); // 학번 → Map(과목 → 분반)

    // 고를 수 있는 분반이 적은 학생부터
    const options = (list) => list.reduce((a, s) => a + (bySubject.get(s)?.length ?? 0), 0);
    const order = [...picks.keys()].sort((a, b) => options(picks.get(a)) - options(picks.get(b)) || (numbers.get(a)??a).localeCompare(numbers.get(b)??b));

    for (const no of order) {
      if (split) {
        const chosen = splitMatch(picks.get(no), (id) => (bySubject.get(id) ?? []).filter(hasRoom)
          .sort((a, b) => load.get(a.id) - load.get(b.id) || a.id - b.id));
        placed.set(no, new Map(chosen.map((x) => [x.subject_id, x])));
        for (const x of chosen) load.set(x.id, load.get(x.id) + 1);
        continue;
      }
      const used = new Map(); // 시간 묶음 → { s, x }
      const tryPut = (s, seen) => {
        const cands = (bySubject.get(s) ?? []).filter(hasRoom).sort((a, b) => load.get(a.id) - load.get(b.id) || a.id - b.id);
        for (const x of cands) {
          if (seen.has(x.block)) continue;
          seen.add(x.block);
          if (!used.has(x.block) || tryPut(used.get(x.block).s, seen)) { used.set(x.block, { s, x }); return true; }
        }
        return false;
      };
      for (const s of picks.get(no)) tryPut(s, new Set());
      const mine = new Map();
      for (const { s, x } of used.values()) { mine.set(s, x); load.set(x.id, load.get(x.id) + 1); }
      placed.set(no, mine);
    }

    const short = [...picks].some(([no, list]) => placed.get(no).size < list.length);
    const spread = (list) => Math.max(...list.map((x) => load.get(x.id))) - Math.min(...list.map((x) => load.get(x.id)));
    if(bg.mobile?.mixed||bg.mobile?.annualFour)require('./mixed-repair')(picks,bySubject,placed,load,!!bg.mobile.annualFour);
    // 정원 때문에 못 넣은 학생이 있으면, 넘친 칸의 학생을 다른 타임 조합으로 옮겨 자리를 만든다
    else if (!bg.mobile && !split && short) repairStudents({ picks, bySubject, placed, load });
    // 2+2는 학생 시간이 꽉 차 아래의 한 명씩 옮기기로는 인원을 못 맞추므로, 분반 인원이 3명 이상 벌어져도 (짧게) 다시 짠다
    else if (pair && (short || [...bySubject.values()].some((list) => spread(list) > 2)))
      repairStudents({ picks, bySubject, placed, load, ...(short ? {} : { patience: 3000 }) });
    // 고르게 맞추기: 가장 많은 분반에서 가장 적은 분반으로, 시간이 비는 학생을 옮긴다.
    const blockFree = (no, s, target) => [...placed.get(no)].every(([t, x]) => t === s || !overlaps(x, target));
    for (let round = 0; round < 50; round++) {
      let moved = false;
      for (const [s, secs] of bySubject) {
        if (secs.length < 2) continue;
        for (let guard = 0; guard < 500; guard++) {
          const sorted = [...secs].sort((a, b) => load.get(b.id) - load.get(a.id));
          const heavy = sorted[0];
          const light = sorted.filter(hasRoom).pop();
          if (!light || load.get(heavy.id) - load.get(light.id) <= 1) break;
          const move = (m, subj, from, to) => { m.set(subj, to); load.set(from.id, load.get(from.id) - 1); load.set(to.id, load.get(to.id) + 1); };
          const who = [...placed].find(([no, m]) => m.get(s) === heavy && blockFree(no, s, light));
          if (who) { move(who[1], s, heavy, light); moved = true; continue; }

          // 바꿔 옮기기: 그 시간에 있는 다른 과목 Y를 Y의 다른 분반으로 옮겨 자리를 비운다 (Y 인원이 나빠지지 않을 때만).
          let swapped = false;
          for (const [no, m] of placed) {
            if (m.get(s) !== heavy) continue;
            const y = [...m].find(([t, x]) => t !== s && overlaps(x, light));
            if (!y) continue;
            const [ySubj, yFrom] = y;
            if ([...m].some(([t, z]) => t !== s && t !== ySubj && overlaps(z, light))) continue;
            // Y 분반 차이는 옮긴 뒤에도 2명 이하로 남는다 (옮겨 갈 분반이 더 많지 않을 때만)
            const yTo = (bySubject.get(ySubj) ?? []).find((x) => x !== yFrom && hasRoom(x) && load.get(x.id) <= load.get(yFrom.id)
              && [...m].every(([t, z]) => t === s || t === ySubj || !overlaps(z, x)) && !overlaps(x, light));
            if (!yTo) continue;
            move(m, ySubj, yFrom, yTo);
            move(m, s, heavy, light);
            swapped = true;
            break;
          }
          if (!swapped) break;
          moved = true;
        }
      }
      if (!moved) break;
    }

    for (const [no, list] of data.picks) {
      const mine = placed.get(no);
      for (const x of [...mine.values()]) if (x.art) { mine.set(x.art.subject_id, x.art); mine.set(x.pe.subject_id, x.pe); }
      for (const s of list) doc.assignment.push({ student_no: no, subject_id: s, section_id: mine.get(s)?.id ?? null, manual: false });
    }
  }
  return doc;
}

function assignSummary(doc) {
  const subject = new Map(mobile.view(doc).subject.map((s) => [s.id, s]));
  const load = new Map(doc.section.map((x) => [x.id, 0]));
  const unassignedStudents = new Set();
  for (const a of doc.assignment) {
    if (a.section_id == null) unassignedStudents.add(a.student_no);
    else load.set(a.section_id, load.get(a.section_id) + 1);
  }
  return {
    ...(doc.assignment.length&&doc.block_group?.some(bg=>bg.mobile?.mixed||bg.mobile?.artByNo)?{coverage:doc.block_group.filter(bg=>bg.mobile?.mixed||bg.mobile?.artByNo).map(bg=>{
      const {subjects,picks,sections}=groupData(doc,bg.group);
      return require('./mixed-mobile').audit(bg,doc.student,picks,sections,doc.assignment,subjects);
    })}:{}),
    done: doc.assignment.length > 0,
    unassigned: unassignedStudents.size,
    manual: doc.assignment.filter((a) => a.manual).length,
    sections: doc.section.map((x) => ({
      id: x.id,
      group: subject.get(x.subject_id).group,
      subject: subject.get(x.subject_id).name,
      subject_id: x.subject_id,
      index: x.index,
      block: x.block == null ? null : timeLabel(x),
      load: load.get(x.id),
      max: x.max_size,
    })),
  };
}

// S7: 미배정 학생마다 못 넣은 과목과 막힌 이유
function unassignedDetails(doc) {
  doc = mobile.view(doc);
  const subject = new Map(doc.subject.map((s) => [s.id, s]));
  const section = new Map(doc.section.map((x) => [x.id, x]));
  const student = new Map(doc.student.map((s) => [s.student_no, s]));
  const mine = new Map(); // 학번 → [{ subject_id, section }]
  for (const a of doc.assignment) {
    if (!mine.has(a.student_no)) mine.set(a.student_no, []);
    mine.get(a.student_no).push({ subject_id: a.subject_id, section: a.section_id == null ? null : section.get(a.section_id), recheck: a.recheck, was: a.was });
  }
  const out = [];
  for (const [no, list] of mine) {
    for (const miss of list.filter((x) => x.section == null)) {
      const s = subject.get(miss.subject_id);
      const secs = doc.section.filter((x) => x.subject_id === s.id);
      const taken = list.filter((x) => x.section && subject.get(x.subject_id).group === s.group);
      let reason;
      let needsSections = secs.length === 0;
      if (miss.recheck) reason = secs.length === 0 ? '다시 확인 필요 · 새 과목이라 분반 수를 넣어 주세요' : '다시 확인 필요 · 신청이 바뀌었어요' + (miss.was ? ` · ${miss.was} → ${s.name}` : '');
      else if (secs.length === 0) reason = '열린 분반이 없음';
      else {
        const clash = taken.filter((x) => secs.some((y) => overlaps(y, x.section))).map((x) => subject.get(x.subject_id).name);
        const freeBlockSecs = secs.filter((y) => !taken.some((x) => overlaps(x.section, y)));
        needsSections = freeBlockSecs.length > 0;
        reason = freeBlockSecs.length > 0 ? `${s.name} 분반이 꽉 참` : `${s.name} ↔ ${[...new Set(clash)].join(', ')} 시간 겹침`;
      }
      out.push({ student_no: no, name: student.get(no)?.name ?? '', group: s.group, subject_id: s.id, subject: s.name, reason, needsSections });
    }
  }
  return out.sort((a, b) => a.student_no.localeCompare(b.student_no));
}

// S8: 한 학생의 과목별 분반과, 옮길 수 있는 분반
function studentPlan(doc, no) {
  doc = mobile.view(doc);
  const subject = new Map(doc.subject.map((s) => [s.id, s]));
  const section = new Map(doc.section.map((x) => [x.id, x]));
  const load = new Map(assignSummary(doc).sections.map((x) => [x.id, x.load]));
  const label = (x) => `${x.index}반 (${x.block == null ? '-' : timeLabel(x)})`;
  return doc.assignment.filter((a) => a.student_no === no).map((a) => {
    const s = subject.get(a.subject_id);
    const cur = a.section_id == null ? null : section.get(a.section_id);
    return {
      subject_id: s.id, subject: s.name, group: s.group, current: cur ? label(cur) : '미배정', section_id: a.section_id, manual: a.manual,
      options: doc.section.filter((x) => x.subject_id === s.id && x.id !== a.section_id)
        .map((x) => ({ id: x.id, label: label(x), load: load.get(x.id), max: x.max_size })),
    };
  });
}

// 옮길 수 없으면 이유를, 옮겼으면 null을 돌려준다 (decisions 6번: 같은 과목 안에서만)
function moveStudent(doc, no, subjectId, sectionId) {
  doc = mobile.view(doc);
  const a = doc.assignment.find((x) => x.student_no === no && x.subject_id === subjectId);
  const target = doc.section.find((x) => x.id === sectionId);
  if (!a || !target || target.subject_id !== subjectId) return '옮길 수 없음: 같은 과목의 분반이 아니에요';
  if (a.section_id === sectionId) return null;
  const subject = new Map(doc.subject.map((s) => [s.id, s]));
  const section = new Map(doc.section.map((x) => [x.id, x]));
  const group = subject.get(subjectId).group;
  // 시간 묶음은 선택 묶음마다 따로라서 같은 선택 묶음 안의 다른 과목과만 겹침을 본다
  const clash = doc.assignment.some((x) => x !== a && x.student_no === no && x.section_id != null
    && subject.get(x.subject_id).group === group && overlaps(section.get(x.section_id), target));
  if (clash) return '옮길 수 없음: 시간 겹침';
  const load = doc.assignment.filter((x) => x.section_id === sectionId).length;
  if (target.max_size != null && load >= target.max_size) return '옮길 수 없음: 최대 인원이 넘쳐요';
  a.section_id = sectionId;
  a.manual = true;
  delete a.recheck;
  delete a.was;
  return null;
}

// S15: 선택 묶음마다 시간 묶음 × 과목 인원표. 배정 전에는 예상 인원(신청 ÷ 분반 수), 배정 뒤에는 실제 인원.
function headcountTable(doc) {
  const assigned = doc.assignment.length > 0;
  const load = new Map(assignSummary(doc).sections.map((x) => [x.id, x.load]));
  return doc.block_group.map((bg) => {
    const { subjects, picks, sections } = groupData(doc, bg.group);
    const blocks = Array.from({ length: bg.blocks }, (_, i) => i + 1);
    const asked = new Map(subjects.map((s) => [s.id, 0]));
    for (const ids of picks.values()) for (const id of ids) asked.set(id, asked.get(id) + 1);
    const rows = subjects.map((s) => {
      const mine = sections.filter((x) => x.subject_id === s.id);
      const each = (x) => (assigned ? load.get(x.id) : Math.round(asked.get(s.id) / mine.length));
      const cells = blocks.map((b) => mine.filter((x) => mobile.times(x).some((t) => t.block === b)).map((x) => ({ index: x.index, n: each(x) })));
      return { subject: s.name, asked: asked.get(s.id), cells, total: mine.reduce((a, x) => a + each(x), 0) };
    });
    return {
      group: bg.group,
      blocks: blocks.map(blockName),
      placed: sections.length > 0 && sections.every((x) => x.block != null),
      rows,
      totals: blocks.map((_, i) => rows.reduce((a, r) => a + r.cells[i].reduce((t, c) => t + c.n, 0), 0)),
      asked: [...asked.values()].reduce((a, n) => a + n, 0),
    };
  });
}

module.exports = {
  BlockMinimumError,
  splitMatch, placeBlocks, blocksSummary, blockName, groupData, feasible, blocksBySubject, blockedStudents, blockCause, assignStudents, assignSummary, unassignedDetails,
  studentPlan, moveStudent, headcountTable, setBlock, overlaps,
};

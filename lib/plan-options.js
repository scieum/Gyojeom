// S57 2+2 학교(택6 + 체육·음악/미술): 통합 이동반, 공강 타임을 더한 통합 이동반, 예체능 고정반 안을
// 모두 실제 수강신청으로 시험 배정해 한 줄로 세운다 (block-plan.md 4-8).
const mobile = require('./mobile');
const blockplan = require('./blockplan');
const bridge = require('./plan-enrollment');
const view = require('./mobile-view');

// 시험 배정을 못 한 안은 뒤로. 그다음 공강, 학년 전체 이동 시간(짧을수록 반별 시간표가 자유롭다), 같으면 2+2 통합을 앞에
const missing = (p) => p.students ? 1e9 + p.students : p.trial?.unassigned ?? 2e9;
const order = (a, b) => missing(a) - missing(b) || a.gap.avg - b.gap.avg || a.total - b.total ||
  Number(a.kind === 'fixed') - Number(b.kind === 'fixed');
const num = (n) => Number(n.toFixed(1));
// 교시마다 동시에 여는 체육 반 수의 최댓값. 2+2는 실제 배치(rotation), 고정반은 고정 시간에 넣으려면 필요한 수
function sport(p, fixed) {
  if (p.kind === 'mobile') {
    const pe = p.update.mobile.required[0], load = new Map();
    for (const r of mobile.rotation(p.update.mobile, pe.classes)) for (const t of r.right) for (let k = t.start; k < t.end; k++) load.set(t.block + ':' + k, (load.get(t.block + ':' + k) ?? 0) + 1);
    return Math.max(...load.values());
  }
  const pe = fixed.find((x) => /체육|운동|스포츠/.test(x.name));
  return pe?.classes && p.periods > 0 ? Math.ceil(pe.classes * pe.credit / p.periods) : null;
}

// 카드가 좁아 저절로 줄바꿈되지 않도록 구마다 줄을 나눈다 (사용자: 두 줄이면 직접 줄바꿈)
function why(p, a) {
  const tail = p.kind === 'fixed' ? ['체육·음악/미술은', '학급별 고정 시간에 들어요.'] : p.gap.avg ? ['공강 타임만큼', '분반 배치에 여유가 생겨요.'] : [];
  const lines = (...x) => [...x, ...tail].join('\n');
  if (p.students) return [p.students + '명의 신청 개수가 맞지 않아', '시험 배정을 하지 못했어요.'].join('\n');
  const u = p.trial?.unassigned;
  if (u == null) return lines(p.trial?.note ?? '시험 배정을 하지 못했어요.');
  if (p === a) return lines('시험 배정 미배정 ' + u + '명,', '학생 공강 ' + num(p.gap.avg) + '교시로 가장 좋아요.');
  const au = a.trial?.unassigned ?? u;
  const diff = [];
  if (u !== au) diff.push('미배정이 ' + Math.abs(u - au) + '명 ' + (u > au ? '많아요' : '적어요'));
  if (p.gap.avg !== a.gap.avg) diff.push('공강이 ' + num(Math.abs(p.gap.avg - a.gap.avg)) + '교시 ' + (p.gap.avg > a.gap.avg ? '많아요' : '적어요'));
  if (p.total !== a.total) diff.push('이동 시간이 ' + Math.abs(p.total - a.total) + '교시 ' + (p.total > a.total ? '많아요' : '적어요'));
  if (!diff.length) diff.push('나은 점이 없어요');
  return lines(...diff.map((d, i) => (i ? '' : 'A안보다 ') + d + (i === diff.length - 1 ? '.' : ',')));
}

// shared: 2+2 통합 안 (semesterPlans가 이미 시험 배정한 결과). 나머지 안을 더해 순위를 붙인다
// quick: 적용할 때처럼 구성만 필요하면 시험 배정을 건너뛴다
function options(doc, shared, { groups, fixed, links, info, weekly, enforceBase, quick = false }) {
  const picks = [], rejected = [], notes = [];
  const add = (r, label) => {
    if (!r?.picks?.length) return void rejected.push({ name: '통합 이동반', label, reason: r?.message ?? '이 구성은 만들 수 없어요.' });
    const trial = r.trial ?? (r.blocked || quick ? null : bridge.previewMobile(doc, r.update));
    picks.push({ ...r.picks[0], kind: 'mobile', update: r.update, studentLoad: r.studentLoad, preview: r.preview, staff: r.staff, pe: r.pe, trial });
  };
  add(shared, '2+2 통합 · ' + shared.update?.blocks + '타임');
  add(mobile.recommend(groups, fixed, links, info, weekly, enforceBase, doc.student, 1), '2+2 + 공강 타임');
  const budget = weekly - info.cca - fixed.reduce((a, s) => a + (s.periods ?? s.credit), 0);
  const r = budget < 0 ? { error: '창체와 학교 지정 수업만으로 주 교시를 초과해요.' } :
    blockplan.recommend(groups.map((g, i) => ({ ...g, actual: links[i].actual })), { budget, fixed, baseClasses: enforceBase ? info.classes : null });
  // 음악·미술을 반드시 바꿔 듣는데 다른 학기가 2+2(학생별)이면, 학급 단위 고정반으로는 학생마다 반대 과목을 맞출 수 없다
  const other = shared.update && view.partner(doc, shared.update.mobile, false);
  const locked = other && view.pairing(other.sem < info.sem ? other : shared.update.mobile, other.sem < info.sem ? shared.update.mobile : other).must;
  if (r.error) rejected.push({ name: '예체능 고정반', label: '-', reason: r.error });
  else if (locked) rejected.push(...r.picks.map((p) => ({ name: '예체능 고정반', label: p.groups.map((g) => g.label).join(' / '),
    reason: '음악·미술을 ' + (other.sem % 2 + 1) + '학기 통합 이동반과 반대로 학생마다 맞춰야 해서 학급별 고정 시간에는 넣을 수 없어요' })));
  else {
    for (const p of r.picks) {
      const trial = p.students || quick ? null : bridge.previewPlan(doc, links, p, groups);
      if (trial?.missingCaps) notes.push('예체능 고정반 안: 정원이 없는 ' + trial.missingCaps + '개 분반은 인원 제한 없이 시험했어요.');
      picks.push({ ...p, kind: 'fixed', method: '예체능 고정반 · ' + p.groups.map((g) => g.blocks.length).join('/') + '타임', trial,
        studentLoad: '선택 ' + p.groups.map((g) => g.blocks.length).join('/') + '타임 · 체육·음악/미술은 학급별 고정 시간 ' + p.periods + '교시' });
    }
    const name = (i) => '예체능 고정반' + (groups.length > 1 ? ' · ' + groups[i].name : '');
    rejected.push(...r.results.flatMap((x, i) => x.rejected.map((y) => ({ name: name(i), label: y.label, reason: y.reasons.join(' · ') }))),
      ...r.fixedRejected.map((x) => ({ ...x, name: '예체능 고정반' })));
  }
  picks.sort(order);
  picks.forEach((p, i) => { p.rank = 'ABCDEFGH'[i]; p.reason = why(p, picks[0]); p.sport = sport(p, fixed); });
  return { ...shared, picks, options: true, rejected: [...shared.rejected, ...rejected], notes: [...shared.notes, ...new Set(notes)] };
}

module.exports = { options, order };

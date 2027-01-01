const view = require('./mobile-view');
const modes = ['auto', 'required', 'off'];
const kindOf = s => s.name.match(/음악|미술/)?.[0];
const termOf = s => Number(s.semester || s.group?.match(/([12])\s*학기/)?.[1]);
function candidates(doc) {
  const arts = view(doc).subject.filter(kindOf);
  const pair = arts.filter(s => s.side != null);
  return pair.length ? pair : arts;
}

// 검증은 배정 방식을 바꾸지 않는다. 단순히 음악·미술 과목이 개설됐다는 이유로
// 선택하지 않은 학생을 누락으로 판정하지 않도록 교차 운영 근거를 먼저 확인한다.
function policy(doc, cur) {
  const {school_year,grade,artsCheck} = doc.work;
  const mode = modes.includes(artsCheck) ? artsCheck : 'auto';
  const first = (Number(grade)-1)*2;
  const courses = candidates(doc);
  const rule = (decision,reason) => ({mode,decision,reason,year:school_year,grade,visible:!!courses.length});
  // 이 학년의 음악·미술 이동반만 검사한다. 다른 학년의 교차나 시간표에서만
  // 다루는 학급별 고정 수업이 이동반 편성의 확정을 막지 않게 한다.
  if (!courses.length) return rule('off','음악·미술 이동반이 없어요.');
  const marked = cur?.subjects?.some(s => s.area==='학교지정' && kindOf(s) &&
    s.note?.includes('교차') && (s.sems?.[first]>0 || s.sems?.[first+1]>0));
  if (marked) return {...rule('required','편제표에 음악·미술 교차 이수가 지정돼 있어 검증을 제외할 수 없어요.'),
    mode:'required',locked:true};
  if (mode === 'off') return rule('off','이 학년의 음악·미술 교차 이수를 검사하지 않아요.');
  if (mode === 'required') return rule('required','학년 전체가 두 학기에 음악과 미술을 한 번씩 듣는지 확인해요.');
  const terms = [1,2].map(term => courses.filter(s => termOf(s) === term));
  const mobile = doc.block_group.map(g=>g.mobile).filter(m=>m && [first,first+1].includes(m.sem)
    && m.required.some(s=>s.side!=null && kindOf(s)));
  if (mobile.some(m=>m.swap===false)) return rule('off','통합 이동반에서 두 학기 바꿔 듣기를 해제했어요.');
  const isPair = rows => rows.length===2 && new Set(rows.map(kindOf)).size===2;
  if (mobile.length===2 && mobile[0].sem!==mobile[1].sem && terms.every(isPair)
      && courses.every(s=>s.side!=null && s.cross===true))
    return rule('required','두 학기 통합 이동반에 음악과 미술이 교차 과목으로 지정돼 있어요.');
  if (!mobile.length && terms.some(rows=>!rows.length) && courses.every(termOf))
    return rule('off','한 학기에만 음악·미술 이동반이 있어요.');
  return rule('review','과목명만으로 교차 이수 여부를 알 수 없어요. 학교 기준을 선택해 주세요.');
}

// 검증과 학생별 명단이 같은 배정 행을 사용한다. 한 학기가 준비되지 않아도 다른 학기 명단은 보여 준다.
function details(doc, pending = [], validate = true) {
  const { student, section, assignment } = doc;
  const unavailable = wait => ({report:{wait}});
  const courses = new Map();
  const widths = new Map(doc.block_group.map(g => [g.group,g.mobile?.width]));
  for (const s of candidates(doc)) {
    const term = termOf(s), kind = kindOf(s);
    if (kind && [1, 2].includes(term)) courses.set(s.id, { term, kind, name: s.name, width: widths.get(s.group) });
  }
  const roster = new Map(student.map(s => [s.student_no, [[], []]]));
  if (!student.length) return unavailable('학생 명단을 먼저 등록해 주세요.');
  if (roster.size !== student.length || student.some(s => !s.student_no))
    return unavailable('학번이 비어 있거나 중복된 학생이 있어요. 학생 명단을 확인해 주세요.');
  const sections = new Map(section.map(s => [s.id, s]));
  let wait;
  for (const term of [1, 2]) {
    const kinds = new Set(section.map(s => courses.get(s.subject_id)).filter(s => s?.term === term).map(s => s.kind));
    if (kinds.size !== 2) wait ||= term + '학기 음악·미술 분반이 모두 필요해요.';
  }
  const available = [false, false];
  for (const a of assignment) {
    const actual = sections.get(a.section_id);
    const course = courses.get(a.subject_id) || courses.get(actual?.subject_id);
    if (!course) continue;
    const row = roster.get(a.student_no);
    if (!row) return unavailable('명단에 없는 학번의 음악·미술 배정이 있어요. 학생 자료를 확인해 주세요.');
    available[course.term - 1] = true;
    const valid = a.section_id != null && actual?.subject_id === a.subject_id;
    row[course.term - 1].push({ ...course, valid, section: valid ? actual : null });
  }
  if (available.includes(false)) wait ||= (available.indexOf(false)+1) + '학기 학생 배정 자료가 필요해요.';
  const rows = student.map(s => ({no:s.new_student_no || s.student_no, name:s.name,
    terms:roster.get(s.student_no), reasons:[]}));
  if (!validate || wait) return {available, rows, report:{wait}};
  const report = { pending, total: student.length, musicFirst: 0, artFirst: 0, same: 0, missing: 0, duplicate: 0, issues: [] };
  for (const {no, name, terms, reasons} of rows) {
    if (terms.some(rows => !rows.length || rows.some(x => !x.valid))) {
      report.missing++;
      reasons.push('누락·분반 확인');
    }
    if (terms.some(rows => rows.length > 1)) {
      report.duplicate++;
      reasons.push('중복');
    }
    if (!reasons.length) {
      const [[a], [b]] = terms;
      if (a.kind !== b.kind) {
        report[a.kind === '음악' ? 'musicFirst' : 'artFirst']++;
        continue;
      }
      report.same++;
      reasons.push('같은 과목');
    }
    report.issues.push({ no, name, reasons,
      terms: terms.map(rows => rows.map(x => x.name + (x.valid ? '' : ' (미배정)')).join(', ') || '미배정') });
  }
  return {available, rows, report};
}
module.exports = (doc, pending) => details(doc, pending).report;
module.exports.details = details;
module.exports.policy = policy;
module.exports.modes = modes;

// 재검증은 화면을 거치지 않고 확정하거나 편제표가 바뀐 경우에도 같은 결과여야 한다.
module.exports.required = function required(doc, cur, pending = []) {
  const p = policy(doc,cur);
  if (!p.locked) return null;
  const report = module.exports(doc,pending);
  const problem = report.wait || (report.issues.length ? report.issues.length+'명 확인 필요' : '');
  return {total:report.total, pending, count:report.issues?.length, wait:!!report.wait,
    error:problem ? '음악·미술 교차 검증 · '+problem : ''};
};

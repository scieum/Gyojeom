// 시간표 화면이 부르는 일: 읽기·저장·시간표 만들기·엑셀 저장 (S67~S72). 화면에서 온 값은 여기서 검사한다.
const path = require('node:path');
const { readWork } = require('./work');
const tf = require('./timetable-file');
const timetable = require('./timetable');

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const slotOk = (x) => x && int(x.day, 0, 4) && int(x.period, 0, 9);

function checkTeacher(t) {
  if (!str(t?.id, 40) || !str(t.name, 30)) return '교사 이름은 1~30자로 넣어 주세요.';
  if (t.category != null && !str(t.category, 30)) return `${t.name}: 교과가 올바르지 않아요.`;
  if (t.dept != null && typeof t.dept !== 'string') return `${t.name}: 담당교과가 올바르지 않아요.`;
  if (t.standard != null && !int(t.standard, 0, 40)) return `${t.name}: 기준 시수는 0~40 사이 정수로 넣어 주세요.`;
  for (const k of ['off', 'avoid']) if (t[k] != null && !(Array.isArray(t[k]) && t[k].every(slotOk))) return `${t.name}: 시간 칸이 올바르지 않아요.`;
  if (t.offDays != null && !(Array.isArray(t.offDays) && t.offDays.every((d) => int(d, 0, 4)))) return `${t.name}: 요일이 올바르지 않아요.`;
  if (t.childcare != null && !([1, 2].includes(t.childcare.hours) && ['start', 'end'].includes(t.childcare.at))) return `${t.name}: 육아시간은 하루 1~2시간, 아침 또는 끝으로 넣어 주세요.`;
  if (t.gaps != null && !['pack', 'spread'].includes(t.gaps)) return `${t.name}: 빈 시간 값이 올바르지 않아요.`;
  for (const k of ['maxPerDay', 'maxRun']) if (t[k] != null && !int(t[k], 1, 10)) return `${t.name}: 하루·연속 최대는 1~10 사이로 넣어 주세요.`;
  return null;
}

// 고칠 수 있는 칸만 받아 검사한 뒤 덮어쓴다.
function applyPatch(data, term, patch) {
  const errors = [];
  if (patch.teachers) {
    if (!Array.isArray(patch.teachers) || patch.teachers.length > 300) errors.push('교사 목록이 올바르지 않아요.');
    else for (const t of patch.teachers) { const e = checkTeacher(t); if (e) errors.push(e); }
    const names = patch.teachers?.map?.((t) => t.name?.trim());
    const dup = names?.find((n, i) => names.indexOf(n) !== i);
    if (dup) errors.push(`같은 이름의 교사가 두 명이에요: ${dup}`);
  }
  if (patch.homerooms && !Object.entries(patch.homerooms).every(([c, id]) => /^[1-3]-\d{1,2}$/.test(c) && (id === null || str(id, 40)))) errors.push('담임 값이 올바르지 않아요.');
  if (patch.takes && !Object.values(patch.takes).every((m) => m && Object.values(m).every((n) => int(n, 0, 40)))) errors.push('맡을 분반 수는 0~40 사이 정수로 넣어 주세요.');
  if (patch.periods && !(Array.isArray(patch.periods) && patch.periods.length === 5 && patch.periods.every((n) => int(n, 4, 10)))) errors.push('요일별 교시는 4~10 사이로 넣어 주세요.');
  if (patch.fixed && !(Array.isArray(patch.fixed) && patch.fixed.every((f) => slotOk(f) && str(f.name, 10)))) errors.push('전교 공통 시간이 올바르지 않아요.');
  if (patch.rooms && !Object.entries(patch.rooms).every(([n, c]) => str(n, 20) && int(c, 1, 20))) errors.push('특별실 이름은 20자 안, 수는 1~20으로 넣어 주세요.');
  if (patch.roomOf && !Object.values(patch.roomOf).every((r) => r === null || str(r, 20))) errors.push('과목의 특별실 값이 올바르지 않아요.');
  if (patch.doubles && !(Array.isArray(patch.doubles) && patch.doubles.every((k) => str(k, 80)))) errors.push('연강 과목 값이 올바르지 않아요.');
  if (patch.rules && (typeof patch.rules.homeroomFirst !== 'boolean' || ['maxPerDay', 'maxRun'].some((k) => patch.rules[k] != null && !int(patch.rules[k], 1, 10)))) errors.push('조건 값이 올바르지 않아요.');
  if (errors.length) return errors;
  for (const k of ['teachers', 'homerooms', 'periods', 'fixed', 'rooms', 'roomOf', 'doubles', 'rules']) if (patch[k]) data[k] = patch[k];
  if (patch.teachers) {
    const ids = new Set(data.teachers.map((t) => t.id));
    for (const [c, id] of Object.entries(data.homerooms)) if (id && !ids.has(id)) data.homerooms[c] = null;
  }
  if (patch.takes) data.terms[term].takes = patch.takes;
  if (Object.keys(patch).some((k) => k !== 'rules')) data.terms[term].result = data.terms[term].result && { ...data.terms[term].result, stale: true };
  return [];
}

function view(dir, data, term, classCounts) {
  const built = tf.buildInput(dir, data, term, classCounts);
  const { input } = built;
  return {
    year: data.school_year, term, data, subjects: built.subjects, grades: built.grades.map((g) => ({ grade: g.grade, classes: g.classes })),
    problems: built.problems, load: timetable.load(input),
    lessons: input.lessons.map((l) => ({ id: l.id, name: l.name, teachers: l.teachers, groups: l.groups, hours: l.hours })),
    fixed: input.fixed, periods: input.periods, result: data.terms[term].result,
  };
}

module.exports = async function timetableTask({ dialog, win, classCounts }, workFile, action, payload = {}) {
  try {
    const dir = path.dirname(workFile);
    const data = tf.openYear(dir, readWork(workFile).school_year);
    const term = payload.term === 2 ? 2 : 1;
    if (action === 'save') {
      const errors = applyPatch(data, term, payload.patch ?? {});
      if (errors.length) return { error: errors.join('\n') };
      tf.writeYear(dir, data);
    } else if (action === 'solve') {
      const { input } = tf.buildInput(dir, data, term, classCounts);
      if (!input.lessons.length) return { error: '시간표에 넣을 수업이 없어요. 편제표와 분반을 먼저 만들어 주세요.' };
      const r = timetable.solve(input, { ms: 8000 });
      data.terms[term].result = { at: new Date().toISOString(), placed: r.placed, hard: r.hard, soft: r.soft };
      tf.writeYear(dir, data);
    } else if (action === 'export') {
      const result = data.terms[term].result;
      if (!result?.placed?.length) return { error: '먼저 시간표를 만들어 주세요.' };
      const pick = await dialog.showSaveDialog(win, { defaultPath: `${data.school_year}학년도 ${term}학기 교사 시간표.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
      if (pick.canceled) return { canceled: true };
      const { input } = tf.buildInput(dir, data, term, classCounts);
      await require('./timetable-export').writeTeacherBook(input, result, pick.filePath);
      return { ...view(dir, data, term, classCounts), saved: pick.filePath };
    } else if (action !== 'get') return { error: '알 수 없는 요청이에요.' };
    return view(dir, data, term, classCounts);
  } catch (e) {
    return { error: e.code === 'INVALID_DOCUMENT' ? e.message : `시간표 자료를 처리하지 못했어요: ${e.message}` };
  }
};
module.exports.applyPatch = applyPatch;

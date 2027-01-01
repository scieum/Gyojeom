// 시간표 화면이 부르는 일: 읽기·저장·시간표 만들기·엑셀 저장 (S67~S72). 화면에서 온 값은 여기서 검사한다.
const path = require('node:path');
const { readWork } = require('./work');
const tf = require('./timetable-file');
const timetable = require('./timetable');
const plans = require('./timetable-plans');

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const slotOk = (x) => x && int(x.day, 0, 4) && int(x.period, 0, 9);
const RULES = ['rooms', 'double', 'avoid', 'spread', 'day', 'first']; // 꼭·되도록·끔을 고를 수 있는 규칙 (lib/timetable.js STRENGTH)

// 시간표 짜기는 한 번에 하나. 따로 돌려서 짜는 동안 화면이 진행을 묻고 멈출 수 있다.
let running = null, progress = null;
function solveApart(input, opts) {
  const { Worker } = require('node:worker_threads');
  return new Promise((resolve, reject) => {
    const w = new Worker(path.join(__dirname, 'timetable-worker.js'), { workerData: { input, opts } });
    running = w; progress = { stage: 0, done: 0, total: 0, t: 0 };
    w.on('message', (m) => { if (m.progress) progress = m.progress; else resolve(m.result); });
    w.on('error', reject);
    w.on('exit', () => { if (running === w) running = null; resolve(null); }); // 멈추면 결과 없이 끝난다
  });
}

function checkTeacher(t) {
  if (!str(t?.id, 40) || !str(t.name, 30)) return '교사 이름은 1~30자로 넣어 주세요.';
  if (t.category != null && !str(t.category, 30)) return `${t.name}: 교과가 올바르지 않아요.`;
  if (t.dept != null && typeof t.dept !== 'string') return `${t.name}: 담당교과가 올바르지 않아요.`;
  if (t.major != null && !require('./teacher-hours').MAJORS[t.category]?.includes(t.major)) return `${t.name}: 세부 전공이 올바르지 않아요.`;
  if (t.standard != null && !int(t.standard, 0, 40)) return `${t.name}: 기준 시수는 0~40 사이 정수로 넣어 주세요.`;
  for (const k of ['off', 'avoid']) if (t[k] != null && !(Array.isArray(t[k]) && t[k].every(slotOk))) return `${t.name}: 시간 칸이 올바르지 않아요.`;
  if (t.manualTravelTerms!=null && (!Array.isArray(t.manualTravelTerms)||t.manualTravelTerms.length>2||
    !t.manualTravelTerms.every(term=>term===1||term===2)))return '이동 시간 설정 학기를 확인해 주세요.';
  if (t.away != null && (!Array.isArray(t.away)||t.away.length>100||
    !t.away.every(x=>slotOk(x)&&[1,2].includes(x.term)&&['teach','travel'].includes(x.kind))||
    new Set(t.away.map(x=>[x.term,x.day,x.period].join())).size!==t.away.length))
    return t.name+' 교사의 외부 출강 시간을 확인해 주세요.';
  if (t.offDays != null && !(Array.isArray(t.offDays) && t.offDays.every((d) => int(d, 0, 4)))) return `${t.name}: 요일이 올바르지 않아요.`;
  if (t.childcare != null && !([1, 2].includes(t.childcare.hours) && ['start', 'end'].includes(t.childcare.at))) return `${t.name}: 육아시간은 하루 1~2시간, 아침 또는 끝으로 넣어 주세요.`;
  if (t.gaps != null && !['pack', 'spread'].includes(t.gaps)) return `${t.name}: 빈 시간 값이 올바르지 않아요.`;
  for (const k of ['maxPerDay', 'maxRun']) if (t[k] != null && !int(t[k], 1, 10)) return `${t.name}: 하루·연속 최대는 1~10 사이로 넣어 주세요.`;
  return null;
}

// 고칠 수 있는 칸만 받아 검사한 뒤 덮어쓴다.
function applyPatch(data, term, patch, getGrades = () => []) {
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
  if (patch.rules && (typeof patch.rules.homeroomFirst !== 'boolean' || ['maxPerDay', 'maxRun'].some((k) => patch.rules[k] != null && !int(patch.rules[k], 1, 10))
    || (patch.rules.strength != null && !Object.entries(patch.rules.strength).every(([k, v]) => RULES.includes(k) && ['hard', 'soft', 'off'].includes(v))))) errors.push('조건 값이 올바르지 않아요.');
  for(const t of (Array.isArray(patch.teachers)?patch.teachers:data.teachers)){
    if(Array.isArray(t?.away)&&t.away.some(x=>x&&x.period>=(patch.periods||data.periods)[x.day]))
      errors.push(t.name+' 교사의 외부 출강·이동이 일과 밖에 있어요. 해당 교시를 먼저 해제해 주세요.');
  }
  // 교차 과목 듣는 반 (사용자 2026-12-31): { 과목 key: ['1-1', …] }
  if (patch.cross && !(typeof patch.cross === 'object' && !Array.isArray(patch.cross) && Object.keys(patch.cross).length <= 200 && Object.entries(patch.cross).every(([k, cs]) => str(k, 80) && Array.isArray(cs) && cs.length >= 1 && cs.length <= 40 && cs.every((c) => str(c, 20)) && new Set(cs).size === cs.length))) errors.push('교차 과목의 듣는 반을 확인해 주세요.');
  if (patch.staff && !(Object.keys(patch.staff).length <= 200 && Object.entries(patch.staff).every(([k, n]) => str(k, 80) && int(n, 0, 99)))) errors.push('교사 수는 0~99 사이 정수로 넣어 주세요.');
  const auto = patch.autoFill; // 교사 수로 자동 채우기 (사용자 2026-12-29): { ids: [교사id], subjects: [{ id, hours, count }] }
  if (auto && !(Array.isArray(auto.ids) && auto.ids.length && auto.ids.length <= 50 && auto.ids.every((id) => str(id, 40)) && Array.isArray(auto.subjects)
    && auto.subjects.every((x) => str(x?.id, 80) && typeof x.hours === 'number' && x.hours > 0 && x.hours <= 20 && int(x.count, 0, 40)))) errors.push('자동 채우기 값이 올바르지 않아요.');
  if (errors.length) return errors;
  for (const k of ['teachers', 'homerooms', 'periods', 'fixed', 'rooms', 'roomOf', 'doubles', 'rules', 'staff', 'cross']) if (patch[k]) data[k] = patch[k];
  if (patch.teachers) {
    const ids = new Set(data.teachers.map((t) => t.id));
    for (const [c, id] of Object.entries(data.homerooms)) if (id && !ids.has(id)) data.homerooms[c] = null;
  }
  if(patch.allocations){
    for(const m of Object.values(patch.allocations)){
      if(!m||!Object.keys(m).length||Object.entries(m).some(([id,h])=>!data.teachers.some(t=>t.id===id)||!int(h,1,50)))return ['교사와 담당 시수를 확인해 주세요.'];
    }
    data.terms[term].allocations=patch.allocations;
  }
  if (patch.takes) data.terms[term].takes = patch.takes;
  if (patch.sharedHours) {
    const {key, hours, sections} = patch.sharedHours;
    const s = getGrades().flatMap(g => g.subjects).find(x => x.key === key);
    if (!s?.sections.length || !Number.isInteger(s.hours) || JSON.stringify(s.sections) !== JSON.stringify(sections))
      return ['분반이 바뀌었어요. 교과 담당을 다시 열어 주세요.'];
    const current = data.terms[term];
    if (hours !== null) {
      if (!hours || typeof hours !== 'object' || Array.isArray(hours)) return ['교사별 시수를 확인해 주세요.'];
      const entries = Object.entries(hours);
      if (entries.length < 2 || entries.some(([id,h]) => !int(h,1,s.hours) ||
        !data.teachers.some(t => t.id === id && t.category === (s.category || s.dept || '기타') && (!s.dept || !t.dept || s.dept === t.dept))))
        return ['횡수업을 맡을 교사 두 명 이상과 각 시수를 확인해 주세요.'];
      if (entries.reduce((sum,[,h]) => sum+h,0) !== s.hours) return ['한 반의 시수 합계를 '+s.hours+'시간으로 맞춰 주세요.'];
    }
    // 분반 수는 보존한다. 해제하면 기존 분반 수 배정으로 돌아간다.
    current.allocations ??= {};
    for (const cls of s.sections) {
      if (hours === null) delete current.allocations[key+'|'+cls];
      else current.allocations[key+'|'+cls] = {...hours};
    }
  }
  if (auto) {
    const known = new Set(data.teachers.map((t) => t.id));
    if (!auto.ids.every((id) => known.has(id))) return ['자동 채우기 교사를 찾지 못했어요. 다시 해 주세요.'];
    // 과목 id는 '학년:과목명'. 전공은 저장한 교사 값에서 읽는다
    const th = require('./teacher-hours'), chosen = data.teachers.filter((t) => auto.ids.includes(t.id));
    const majors = Object.fromEntries(chosen.filter((t) => t.major).map((t) => [t.id, t.major]));
    const subjects = auto.subjects.map((x) => ({ ...x, major: th.majorOf(chosen[0].category, x.id.slice(x.id.indexOf(':') + 1)) }));
    data.terms[term].takes = { ...data.terms[term].takes, ...require('./teaching').autoFill(auto.ids, subjects, majors, getGrades(), data.terms[term].allocations) };
  }
  if (Object.keys(patch).some((k) => !['rules', 'staff'].includes(k))) // 교사 수(전체 시수 계산용)는 시간표를 바꾸지 않는다
   data.terms[term].result = data.terms[term].result && { ...data.terms[term].result, stale: true };
  return [];
}

function view(dir, data, term, classCounts) {
  const built = tf.buildInput(dir, data, term, classCounts);
  const { input } = built;
  const result=data.terms[term].result;
  if(result?.inputKey && result.inputKey!==tf.inputKey(built))result.stale=true;
  return {
    locks:data.terms[term].locks||[], year: data.school_year, term, data, subjects: built.subjects, totals:built.totals, allGrades:[1,2,3].map(grade=>built.grades.find(g=>g.grade===grade)?.classes??Array.from({length:classCounts?.[grade-1]||0},(_,i)=>grade+'-'+(i+1))), grades: built.grades.map((g) => ({ grade: g.grade, classes: g.classes })),
    away: Object.fromEntries(input.teachers.map(t=>[t.id,t.away||[]])),
    visitWarnings: require('./visit-check')(input,timetable.blockedSlots), roomWarnings: built.roomWarnings,
    problems: built.problems, load: timetable.load(input),
    lessons: input.lessons.map((l) => ({ id: l.id, name: l.name, teachers: l.teachers, groups: l.groups, hours: l.hours, sections:built.details[l.id]?.map(x=>({...x,room:built.rooms.get(x.section)})),allocationKey:l.allocationKey })),
    fixed: input.fixed, periods: input.periods, result: data.terms[term].result,
  };
}

module.exports = async function timetableTask({ dialog, win, classCounts }, workFile, action, payload = {}) {
  if (action === 'progress') return running ? { running: true, ...progress } : { running: false };
  if (action === 'stop') { await running?.terminate(); return { stopped: true }; }
  try {
    const dir = path.dirname(workFile);
    const data = tf.openYear(dir, readWork(workFile).school_year);
    const term = payload.term === 2 ? 2 : 1;
    const section=data.terms[term], locks=section.locks||[];
    if(action==='handbook'||action==='save-handbook'){
      const h=require('./handbook'), report=h.generate(dir,data,term,classCounts);
      if(action==='handbook')return report;
      const pick=await dialog.showSaveDialog(win,{defaultPath:data.school_year+'학년도_교육과정_자료집.xlsx',filters:[{name:'엑셀',extensions:['xlsx']}]});
      if(pick.canceled)return {canceled:true};
      await h.book(report).xlsx.writeFile(pick.filePath);
      return {ok:true};
    }
    if (action === 'save') {
      const errors = applyPatch(data, term, payload.patch ?? {}, () =>
        tf.gather(dir, data.school_year, term, classCounts, undefined, data.cross).grades);
      if (errors.length) return { error: errors.join('\n') };
      tf.writeYear(dir, data);
    } else if(action==='unlockAll'){
      if(payload.at!==section.result?.at)return {error:'시간표가 바뀌었어요. 다시 열어 주세요.'};
      section.locks=[];
      if(section.result)section.result.at=new Date().toISOString();
      tf.writeYear(dir,data);
    } else if(action==='compare'||action==='adopt'||action==='lock'){
      const built=tf.buildInput(dir,data,term,classCounts), {input}=built;
      const result=section.result, inputKey=tf.inputKey(built);
      if(built.blocking.length)return {error:built.blocking.join('\n')};
      if(!input.lessons.length)return {error:'먼저 수업과 분반을 지정해 주세요.'};
      if(result?.at!==payload.at)return {error:'시간표가 바뀌었어요. 다시 열어 주세요.'};
      const fresh=result?.inputKey===inputKey&&!result.stale&&!result.hard.length;
      if((action==='lock'||payload.scope)&&!fresh)return {error:'현재 조건으로 시간표를 먼저 만들어 주세요.'};
      if(action==='lock'){
        const x=payload.from;
        const unit=plans.groups(input,result.placed).find(p=>p.lesson===x?.lesson&&p.day===x.day&&
          x.period>=p.period&&x.period<p.period+p.len);
        if(!unit||!slotOk(x))return {error:'잠글 수업을 다시 골라 주세요.'};
        const rest=locks.filter(p=>p.lesson!==unit.lesson||p.index!==unit.index);
        section.locks=rest.length===locks.length?[...locks,unit]:rest;
        result.at=new Date().toISOString();
      }else{
        const pins=plans.scoped(input,result,locks,payload.scope);
        if(action==='compare'){
          const {variants,failures}=plans.compare(input,pins,fresh?result.placed:[]);
          if(!variants.length)return plans.failure(input,pins,failures);
          return {variants,inputKey,current:fresh?plans.metrics(input,result.placed,result.placed):null};
        }
        if(payload.inputKey!==inputKey||!Array.isArray(payload.placed))return {error:'조건이 바뀌었어요. 후보를 다시 계산해 주세요.'};
        const r=timetable.solve(input,{locks:pins,replay:payload.placed});
        if(!r||r.hard.length)return {error:'현재 조건과 맞지 않아 저장하지 않았어요.'};
        section.result={at:new Date().toISOString(),inputKey,placed:r.placed,soft:r.soft,issues:r.issues,hard:[]};
      }
      tf.writeYear(dir,data);
    } else if (action === 'targets' || action === 'move') {
      const built=tf.buildInput(dir,data,term,classCounts), result=data.terms[term].result;
      if(!result?.placed?.length || result.stale || result.hard.length || result.at!==payload.at ||
         result.inputKey!==tf.inputKey(built) || built.blocking.length)
        return {error:'시간표가 바뀌었거나 충돌이 있어요. 최신 시간표를 확인해 주세요.'};
      if(!slotOk(payload.from)||(action==='move'&&!slotOk(payload.to)))return {error:'이동할 칸을 확인해 주세요.'};
      const r=timetable.solve(built.input,{locks,replay:result.placed,from:payload.from,teacher:payload.teacher,
        to:action==='move'?payload.to:null});
      if(!r||r.hard?.length)return {error:'이 조건으로는 수업을 옮길 수 없어요.'};
      if(action==='targets')return r;
      data.terms[term].result={...result,at:new Date().toISOString(),placed:r.placed,soft:r.soft,issues:r.issues,hard:r.hard};
      tf.writeYear(dir,data);
    } else if (action === 'solve') {
      const built=tf.buildInput(dir,data,term,classCounts);
      if(built.blocking.length)return {error:built.blocking.join('\n')};
      const {input}=built;
      if (!input.lessons.length) return { error: '시간표에 넣을 수업이 없어요. 편제표와 분반을 먼저 만들어 주세요.' };
      if (running) return { error: '이미 시간표를 짜고 있어요. 끝날 때까지 기다리거나 멈춰 주세요.' };
      const r = await solveApart(input, { ms: 8000, locks });
      if (!r) return { error: '시간표 짜기를 멈췄어요. 기존 시간표는 그대로예요.', stopped: true };
      if(r.hard.length)return {...plans.failure(input,locks,r.hard),issues:r.issues};
      data.terms[term].result = { inputKey:tf.inputKey(built), at: new Date().toISOString(), placed: r.placed, hard: r.hard, soft: r.soft, issues: r.issues };
      tf.writeYear(dir, data);
    } else if (action === 'export') {
      const result = data.terms[term].result;
      if (!result?.placed?.length) return { error: '먼저 시간표를 만들어 주세요.' };
      const built=tf.buildInput(dir,data,term,classCounts);
      if(result.stale||result.inputKey&&result.inputKey!==tf.inputKey(built))return {error:'시간표 조건이 바뀌었어요. 시간표를 다시 만들어 주세요.'};
      const pick = await dialog.showSaveDialog(win, { defaultPath: `${data.school_year}학년도 ${term}학기 교사 시간표.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
      if (pick.canceled) return { canceled: true };
      const {input}=built;
      await require('./timetable-export').writeTeacherBook(input, result, pick.filePath);
      return { ...view(dir, data, term, classCounts), saved: pick.filePath };
    } else if (action === 'hours') { // 전체 교사 평균 시수 (1·2학기 교과별 시수)
      const th = require('./teacher-hours'), h = th.yearHours(dir, data, classCounts);
      const rows = th.withAverages(h.rows, th.staffCounts(h.rows, data.teachers, data.staff));
      return { ...view(dir, data, term, classCounts), hours: { ...h, rows, staff: rows.reduce((a, r) => a + (r.count || 0), 0) } };
    } else if (action !== 'get') return { error: '알 수 없는 요청이에요.' };
    return view(dir, data, term, classCounts);
  } catch (e) {
    return { error: e.code === 'INVALID_DOCUMENT' ? e.message : `시간표 자료를 처리하지 못했어요: ${e.message}` };
  }
};
module.exports.applyPatch = applyPatch;

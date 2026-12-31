// 학년도 시간표 파일(교사·담임·교과 담당·조건·결과)과, 같은 폴더의 학년 자료로 계산 입력을 만든다 (decisions 34).
// 교사·담임은 학년도 전체의 것이라 학년 작업 파일이 아닌 '{학년도}학년도_시간표.gyojeom'에 둔다.
const fs = require('node:fs');
const path = require('node:path');
const work = require('./work');
const curriculum = require('./curriculum');
const teaching = require('./teaching');

const FORMAT = 'gyojeom-timetable';
const parts = require('./timetable-blocks');
const WEEK_TYPES = ['동아리', '창체', '공강', null, '수업 종료']; // 칸 번호는 요일 × 7 + 교시

const yearPath = (dir, year) => path.join(dir, `${Number(year)}학년도_시간표.gyojeom`);

// 원본에는 직접 지정한 칸만 저장한다. 출강을 바꾸면 자동 이동 칸도 다시 계산한다.
function termTeacher({manualTravelTerms=[], ...teacher},term,periods) {
  if(!teacher.away)return teacher;
  const away=teacher.away.filter(x=>x.term===term);
  if(!manualTravelTerms.includes(term)){
    const occupied=new Set(away.map(x=>x.day+','+x.period));
    for(const x of away.filter(x=>x.kind==='teach')){
      for(const period of [x.period-1,x.period+1]){
        const key=x.day+','+period;
        if(period<0||period>=periods[x.day]||occupied.has(key))continue;
        occupied.add(key);
        away.push({term,day:x.day,period,kind:'travel'});
      }
    }
  }
  return {...teacher,away};
}

function newYear(year) {
  return {
    format: FORMAT, version: 1, school_year: Number(year), created_at: new Date().toISOString(),
    periods: [7, 7, 7, 7, 7], teachers: [], homerooms: {}, rooms: {}, fixed: [],
    rules: { homeroomFirst: false }, doubles: [], roomOf: {},
    terms: { 1: { takes: {}, result: null }, 2: { takes: {}, result: null } },
  };
}

function readYear(file) {
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data?.format !== FORMAT) throw Object.assign(new Error('교점 시간표 파일이 아닙니다.'), { code: 'INVALID_DOCUMENT' });
  return { ...newYear(data.school_year), ...data };
}

const openYear = (dir, year) => readYear(yearPath(dir, year)) ?? newYear(year);
const writeYear = (dir, data) => work.writeDoc(yearPath(dir, data.school_year), data);

function readGrade(dir, year, grade) {
  const file = path.join(dir, work.workFileName({ schoolYear: year, grade }));
  return fs.existsSync(file) ? work.readDoc(file) : null;
}

// 교차 과목(음악·미술처럼 반마다 학기를 바꿔 들음, 사용자 2026-12-31)을 이번 학기에 듣는 반.
// cross[과목 key] = 그 학년도에 처음 듣는 학기의 반. 두 학기 다 있으면 다음 학기는 나머지 반.
// 정하지 않았으면 짝 과목을 정한 반의 나머지, 둘 다 없으면 편제표 순서대로 앞반·뒷반 (반 수가 홀수면 앞반이 한 반 더)
// shortcut: 한 학기에 교차 과목이 셋 이상이면 기본값은 앞반·뒷반을 번갈아 준다. 그런 학교가 나오면 묶음을 따로 다룬다
function crossClasses(x, list, { grade, term, classes, cross }) {
  const key = (y) => `${grade}:${y.name}`, first = (grade - 1) * 2;
  const second = (y) => term === 2 && y.sems[first] > 0;
  const rest = (cs) => classes.filter((c) => !cs.includes(c));
  const saved = (y) => { const cs = cross[key(y)]?.filter((c) => classes.includes(c)); return cs && (second(y) ? rest(cs) : cs); };
  const own = saved(x);
  if (own) return own;
  const other = list.find((y) => y !== x && cross[key(y)]);
  if (other) return rest(saved(other));
  const half = Math.ceil(classes.length / 2);
  return (list.indexOf(x) + (second(x) ? 1 : 0)) % 2 ? classes.slice(half) : classes.slice(0, half);
}

// 한 학기에 시간표에 들어갈 과목·타임을 학년마다 모은다.
function gather(dir, year, term, classCounts = [], trial, cross = {}) {
  const grades = [], problems = [];
  for (const grade of [1, 2, 3]) {
    const entry = Number(year) - grade + 1;
    const cur = curriculum.readCurriculum(path.join(dir, `${entry}학년도_입학_편제표.gyojeom`));
    const raw = Number(trial?.work.grade)===grade ? trial : readGrade(dir, year, grade);
    const doc = raw ? require('./mobile').view(raw) : null;
    if (!cur && !doc) continue;
    const sem = (grade - 1) * 2 + term - 1;
    const s = cur ? curriculum.curriculumSummary(cur) : null;
    const n = s?.classes ?? classCounts[grade - 1];
    if (!n) { problems.push(`${grade}학년 학급 수를 몰라요. 편제표 선택 그룹 화면에서 학급 수를 넣어 주세요.`); continue; }
    const classes = Array.from({ length: n }, (_, i) => `${grade}-${i + 1}`);
    const inMobile = new Set((doc?.block_group ?? []).filter(bg=>bg.mobile?.sem===sem).flatMap((bg) => bg.mobile?.required ?? []).map((x) => x.name));
    const subjects = [];
    const catOf = new Map((cur?.subjects ?? []).map((x) => [x.name, x.category]));
    const creditOf = new Map((cur?.subjects ?? []).map((x) => [x.name, x.credit])); // 자동 채우기에서 분반 하나의 시수
    const crossNow = (s?.school ?? []).filter((x) => x.note?.includes('교차') && x.sems[sem] > 0 && !inMobile.has(x.name));
    for (const x of s?.school ?? []) {
      const credit = x.sems[sem];
      if (!(credit > 0) || inMobile.has(x.name)) continue;
      const base = { key: `${grade}:${x.name}`, name: x.name, grade, dept: x.dept || null, category: x.category ?? null, fixed: true, hours: credit };
      if (!crossNow.includes(x)) { subjects.push({ ...base, sections: classes }); continue; }
      const first = (grade - 1) * 2;
      subjects.push({ ...base, sections: crossClasses(x, crossNow, { grade, term, classes, cross }),
        cross: { classes, partner: crossNow.filter((y) => y !== x).map((y) => y.name), both: x.sems[first] > 0 && x.sems[first + 1] > 0, second: term === 2 && x.sems[first] > 0 } });
    }
    const {active,blocks,labels}=parts.collect(doc??{subject:[],section:[],block_group:[]},grade,term,problems);
    for (const x of doc?.section ?? []) {
      const sub=active.get(x.subject_id);
      if(!sub)continue;
      const key = `${grade}:${sub.name}`;
      let e = subjects.find((y) => y.key === key && !y.fixed);
      if (!e) subjects.push(e = { key, name: sub.name, grade, dept: sub.dept || null, category: catOf.get(sub.name) ?? null, fixed: false, sections: [], labels: {}, hours: creditOf.get(sub.name) ?? null });
      const id = `${grade}:s${x.id}`;
      e.sections.push(id);
      e.labels[id] = `${sub.name} ${x.index}반${labels.get(x.id) ? ` (${labels.get(x.id)})` : ''}`;
    }
    // 분반을 아직 안 만든 학년은 편제표 선택 과목을 개설반수만큼 미리 보여 준다 (사용자 2026-12-29).
    // 교사마다 '분반 몇 개'를 미리 나눠 두면 분반이 생길 때 같은 과목 key로 그대로 붙는다
    if (!subjects.some((y) => !y.fixed)) for (const g of s?.groups ?? []) if (g.sem === sem) for (const x of g.subjects)
      subjects.push({ key: `${grade}:${x.name}`, name: x.name, grade, dept: x.dept || null, category: x.category ?? null, fixed: false, sections: [], labels: {}, planned: x.classes ?? 0, hours: x.credit });
    const week = doc?.weekFixed?.[sem] ?? {};
    const fixed = Object.entries(week).map(([pos, type]) => ({ day: Math.floor(pos / 7), period: pos % 7, name: WEEK_TYPES[type], groups: classes }));
    grades.push({ grade, classes, subjects, blocks, fixed });
  }
  return { grades, problems };
}

// 학년도 시간표 파일 + 학년 자료 → lib/timetable.js solve 입력
function buildInput(dir, data, term, classCounts, trial) {
  const { grades, problems } = gather(dir, data.school_year, term, classCounts, trial, data.cross);
  const subjects = grades.flatMap((g) => g.subjects);
  const takes = data.terms?.[term]?.takes ?? {};
  const manual=data.terms[term].allocations??{}, overrides=new Map(), totals=[];
  for(const x of subjects)for(const cls of x.sections){
    const key=x.key+'|'+cls, hours=x.hours??grades.flatMap(g=>g.blocks).flatMap(b=>b.parts).filter(ids=>ids.includes(cls)).length;
    const entries=Object.entries(manual[key]??{});
    const count=entries.reduce((n,[,h])=>n+h,0);
    if(entries.length){
      if(count!==hours || entries.some(([id])=>!data.teachers.some(t=>t.id===id)))problems.push((x.labels?.[cls]||x.name+' '+cls)+' 담당 시수 또는 교사를 확인해 주세요. '+count+'/'+hours);
      overrides.set(cls,entries.flatMap(([id,h])=>Array(h).fill(id)));
    }
    totals.push({key,cls,grade:x.grade,subject:x.name,label:x.labels?.[cls]||cls,hours,manual:entries.length>0});
  }
  const assigned = teaching.assign({ teachers: data.teachers, homerooms: data.homerooms, subjects: subjects.map((x) => ({ id: x.key, name: x.name, dept: x.dept, fixed: x.fixed, sections: x.sections, planned: x.planned, takes: takes[x.key] })) });
  const owner = new Map(assigned.sections.map((x) => [x.subject + '|' + x.section, x.teacher]));
  const lessons = [];
  const fullyManual=new Set(subjects.filter(x=>x.sections.length&&x.sections.every(c=>manual[x.key+'|'+c])).map(x=>x.name));
  assigned.problems=assigned.problems.filter(p=>!Array.from(fullyManual).some(name=>p.startsWith(name+' ')));
  for (const x of subjects.filter((y) => y.fixed)) for (const cls of x.sections) {
    const custom=manual[x.key+'|'+cls];
    if(custom){
      for(const [teacher,hours] of Object.entries(custom))lessons.push({id:x.key+':'+cls+':by:'+teacher,name:x.name+' '+cls,teachers:[teacher],groups:[cls],hours,room:data.roomOf[x.key],allocationKey:x.key+'|'+cls});
      continue;
    }
    lessons.push({ id: `${x.key}:${cls}`, name: `${x.name} ${cls}`, teachers: [owner.get(x.key + '|' + cls)].filter(Boolean), groups: [cls], hours: x.hours, double: data.doubles.includes(x.key) || undefined, room: data.roomOf[x.key] });
  }
  const split=parts.split(grades,assigned,data.teachers,problems,overrides);
  lessons.push(...split.lessons);
  const all = grades.flatMap((g) => g.classes);
  const fixed = [...data.fixed.map((f) => ({ ...f, groups: f.groups ?? all })), ...grades.flatMap((g) => g.fixed).filter(f=>f.name!=='수업 종료'||f.period<data.periods[f.day])];
  for (const f of fixed) if(f.period>=(data.periods[f.day]??0))problems.push(f.name+' 고정 시간이 요일별 교시를 벗어나요.');
  // 이동반 강의실은 시간표 계산 입력(inputKey)에 넣지 않는다. 넣으면 이미 만든 시간표가 모두 '다시 만들기'가 된다
  const classrooms=parts.classrooms(grades);
  return {
    blocking:problems,details:split.details,totals,rooms:classrooms.room,roomWarnings:classrooms.warnings,
    // 조건 탭의 교사 하루 수업(하루·연속 최대)은 모든 교사에게, 교사마다 넣은 값이 있으면 그 값으로
    input: { days: data.periods.length, periods: data.periods, teachers: data.teachers.map((t) => ({ maxPerDay: data.rules.maxPerDay ?? undefined, maxRun: data.rules.maxRun ?? undefined, ...termTeacher(t,term,data.periods) })), lessons, fixed, rooms: data.rooms, homerooms: data.homerooms, homeroomFirst: !!data.rules.homeroomFirst, ...(data.rules.strength ? { strength: data.rules.strength } : {}) },
    subjects, grades, problems: [...problems, ...assigned.problems],
  };
}

function inputKey(built) {
  return require('node:crypto').createHash('sha256').update(JSON.stringify([built.input,built.details])).digest('hex');
}
module.exports = { readGrade, termTeacher, inputKey, yearPath, newYear, readYear, openYear, writeYear, gather, buildInput };

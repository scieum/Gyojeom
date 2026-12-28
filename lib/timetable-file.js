// 학년도 시간표 파일(교사·담임·교과 담당·조건·결과)과, 같은 폴더의 학년 자료로 계산 입력을 만든다 (decisions 34).
// 교사·담임은 학년도 전체의 것이라 학년 작업 파일이 아닌 '{학년도}학년도_시간표.gyojeom'에 둔다.
const fs = require('node:fs');
const path = require('node:path');
const work = require('./work');
const curriculum = require('./curriculum');
const teaching = require('./teaching');

const FORMAT = 'gyojeom-timetable';
const BLOCK = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const WEEK_TYPES = ['동아리', '창체', '공강']; // lib/week.js의 고정 시간 종류, 칸 번호는 요일 × 7 + 교시

const yearPath = (dir, year) => path.join(dir, `${Number(year)}학년도_시간표.gyojeom`);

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

// 한 학기에 시간표에 들어갈 과목·타임을 학년마다 모은다.
function gather(dir, year, term, classCounts = []) {
  const grades = [], problems = [];
  for (const grade of [1, 2, 3]) {
    const entry = Number(year) - grade + 1;
    const cur = curriculum.readCurriculum(path.join(dir, `${entry}학년도_입학_편제표.gyojeom`));
    const doc = readGrade(dir, year, grade);
    if (!cur && !doc) continue;
    const sem = (grade - 1) * 2 + term - 1;
    const s = cur ? curriculum.curriculumSummary(cur) : null;
    const n = s?.classes ?? classCounts[grade - 1];
    if (!n) { problems.push(`${grade}학년 학급 수를 몰라요. 편제표 선택 그룹 화면에서 학급 수를 넣어 주세요.`); continue; }
    const classes = Array.from({ length: n }, (_, i) => `${grade}-${i + 1}`);
    const inMobile = new Set((doc?.block_group ?? []).flatMap((bg) => bg.mobile?.required ?? []).map((x) => x.name));
    const subjects = [];
    const catOf = new Map((cur?.subjects ?? []).map((x) => [x.name, x.category]));
    for (const x of s?.school ?? []) {
      const credit = x.sems[sem];
      if (!(credit > 0) || inMobile.has(x.name)) continue;
      // shortcut: 교차(음악·미술 번갈아) 과목은 반마다 두 과목을 반씩 듣는 것으로 본다. 학기 엇갈림을 따로 다루게 되면 바꾼다.
      const hours = x.note?.includes('교차') ? credit / 2 : credit;
      subjects.push({ key: `${grade}:${x.name}`, name: x.name, grade, dept: x.dept || null, category: x.category ?? null, fixed: true, hours, sections: classes });
    }
    const blocks = new Map();
    const subjectOf = new Map((doc?.subject ?? []).map((x) => [x.id, x]));
    for (const x of doc?.section ?? []) {
      const sub = subjectOf.get(x.subject_id);
      if (!sub || (sub.semester != null && Number(sub.semester) !== term)) continue;
      const bg = doc.block_group.find((g) => g.group === sub.group);
      // shortcut: 타임 하나를 통째로 한 수업으로 본다(앞뒤 칸·묶기도 타임 전체를 같이 씀). 교사가 덜 바빠 보이는 일은 없다.
      for (const b of new Set(x.times ? x.times.map((t) => t.block) : [x.block])) {
        if (!b || !bg?.layout?.[b - 1]) continue;
        const k = `${grade}:${b}`;
        if (!blocks.has(k)) blocks.set(k, { key: k, grade, name: `${grade}학년 ${BLOCK[b - 1]}타임`, hours: bg.layout[b - 1].width, sections: [] });
        blocks.get(k).sections.push(`${grade}:s${x.id}`);
      }
      const key = `${grade}:${sub.name}`;
      let e = subjects.find((y) => y.key === key && !y.fixed);
      if (!e) subjects.push(e = { key, name: sub.name, grade, dept: sub.dept || null, category: catOf.get(sub.name) ?? null, fixed: false, sections: [], labels: {} });
      const id = `${grade}:s${x.id}`;
      e.sections.push(id);
      e.labels[id] = `${sub.name} ${x.index}반${x.block ? ` (${BLOCK[x.block - 1]}타임)` : ''}`;
    }
    const week = doc?.weekFixed?.[sem] ?? {};
    const fixed = Object.entries(week).map(([pos, type]) => ({ day: Math.floor(pos / 7), period: pos % 7, name: WEEK_TYPES[type], groups: classes }));
    grades.push({ grade, classes, subjects, blocks: [...blocks.values()], fixed });
  }
  return { grades, problems };
}

// 학년도 시간표 파일 + 학년 자료 → lib/timetable.js solve 입력
function buildInput(dir, data, term, classCounts) {
  const { grades, problems } = gather(dir, data.school_year, term, classCounts);
  const subjects = grades.flatMap((g) => g.subjects);
  const takes = data.terms?.[term]?.takes ?? {};
  const assigned = teaching.assign({ teachers: data.teachers, homerooms: data.homerooms, subjects: subjects.map((x) => ({ id: x.key, name: x.name, dept: x.dept, fixed: x.fixed, sections: x.sections, takes: takes[x.key] })) });
  const owner = new Map(assigned.sections.map((x) => [x.subject + '|' + x.section, x.teacher]));
  const lessons = [];
  for (const x of subjects.filter((y) => y.fixed)) for (const cls of x.sections) {
    lessons.push({ id: `${x.key}:${cls}`, name: `${x.name} ${cls}`, teachers: [owner.get(x.key + '|' + cls)].filter(Boolean), groups: [cls], hours: x.hours, double: data.doubles.includes(x.key) || undefined, room: data.roomOf[x.key] });
  }
  for (const g of grades) for (const b of g.blocks) {
    const ofBlock = new Set(b.sections);
    const who = assigned.sections.filter((x) => ofBlock.has(x.section)).map((x) => x.teacher);
    lessons.push({ id: b.key, name: b.name, teachers: [...new Set(who)], groups: g.classes, hours: b.hours });
  }
  const all = grades.flatMap((g) => g.classes);
  const fixed = [...data.fixed.map((f) => ({ ...f, groups: f.groups ?? all })), ...grades.flatMap((g) => g.fixed)];
  return {
    // 조건 탭의 교사 하루 수업(하루·연속 최대)은 모든 교사에게, 교사마다 넣은 값이 있으면 그 값으로
    input: { days: data.periods.length, periods: data.periods, teachers: data.teachers.map((t) => ({ maxPerDay: data.rules.maxPerDay ?? undefined, maxRun: data.rules.maxRun ?? undefined, ...t })), lessons, fixed, rooms: data.rooms, homerooms: data.homerooms, homeroomFirst: !!data.rules.homeroomFirst },
    subjects, grades, problems: [...problems, ...assigned.problems],
  };
}

module.exports = { yearPath, newYear, readYear, openYear, writeYear, gather, buildInput };

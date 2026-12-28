// 교사별 시간표·전체 교사 시간표(총괄표)·교사별 시수표를 만들고 엑셀로 저장한다.
// input은 lib/timetable.js 입력, result는 solve() 결과.
const ExcelJS = require('exceljs');
const { load } = require('./timetable');

const DAY = '월화수목금토일';
const where = (l) => (l.groups.length === 1 ? l.groups[0] : '');

// 교사 한 명의 요일×교시 표. 칸마다 "과목 학급" (여러 학급이 함께 쓰는 타임은 과목 이름만).
function awayGrid(input,id){
  const grid=input.periods.map(n=>Array(n).fill(''));
  for(const x of input.teachers.find(t=>t.id===id)?.away||[])
    if(grid[x.day]?.[x.period]!=null)grid[x.day][x.period]=x.kind==='teach'?'타교 출강':'이동';
  return grid;
}

function teacherGrid(input, result, teacherId) {
  const byId = new Map(input.lessons.map((l) => [l.id, l]));
  const grid = awayGrid(input,teacherId);
  for (const x of result.placed) {
    const l = byId.get(x.lesson);
    if (!l?.teachers.includes(teacherId) || grid[x.day]?.[x.period] == null) continue;
    const label = [l.name, where(l)].filter(Boolean).join(' ');
    grid[x.day][x.period] = grid[x.day][x.period] ? grid[x.day][x.period] + ' / ' + label : label;
  }
  return grid;
}

// 전체 교사 시간표: 교사마다 한 줄, 칸은 "2-1 대수"처럼 짧게.
function summary(input, result) {
  const head = ['교사'];
  input.periods.forEach((n, d) => { for (let p = 0; p < n; p++) head.push(`${DAY[d]}${p + 1}`); });
  head.push('주 시수', '기준');
  const byId = new Map(input.lessons.map((l) => [l.id, l]));
  const loads = new Map(load(input).map((x) => [x.id, x]));
  const rows = input.teachers.map((t) => {
    const grid = awayGrid(input,t.id);
    for (const x of result.placed) {
      const l = byId.get(x.lesson);
      if (!l?.teachers.includes(t.id) || grid[x.day]?.[x.period] == null) continue;
      grid[x.day][x.period] = [where(l), l.name].filter(Boolean).join(' ');
    }
    const s = loads.get(t.id);
    return [t.name, ...grid.flat(), s.total??s.hours, s.standard ?? ''];
  });
  return [head, ...rows];
}

// 엑셀 시트 이름은 31자까지, : \ / ? * [ ] 는 쓸 수 없다.
const sheetName = (s) => s.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31);

async function writeTeacherBook(input, result, filePath, { perTeacher = true } = {}) {
  const wb = new ExcelJS.Workbook();
  const hours = wb.addWorksheet('교사별 시수표');
  const external=input.teachers.some(t=>t.away?.length);
  hours.addRow(['교사', '담당교과', external?'본교 시수':'주 시수', '기준 시수', external?'합계 차이':'차이', '담당 과목·분반',...(external?['타교 시수','합계','이동']:[])]);
  const loads = new Map(load(input).map((x) => [x.id, x]));
  for (const t of input.teachers) {
    const s = loads.get(t.id);
    const mine = input.lessons.filter((l) => l.teachers.includes(t.id)).map((l) => [l.name, where(l)].filter(Boolean).join(' '));
    const outside=(t.away||[]).filter(x=>x.kind==='teach').length;
    hours.addRow([t.name, t.dept ?? '', s.hours, s.standard ?? '', s.standard == null ? '' : s.over, mine.join(' · '),...(external?[outside,s.hours+outside,(t.away||[]).length-outside]:[])]);
  }
  hours.columns = [14, 10, 8, 9, 6, 60,...(external?[10,8,8]:[])].map((width) => ({ width }));
  hours.getRow(1).font = { bold: true };

  const all = wb.addWorksheet('전체 교사 시간표');
  const rows = summary(input, result);
  for (const r of rows) all.addRow(r);
  all.columns = rows[0].map((_, i) => ({ width: i === 0 ? 14 : 9 }));
  all.getRow(1).font = { bold: true };

  if (perTeacher) {
    const used = new Set(['교사별 시수표', '전체 교사 시간표']);
    for (const t of input.teachers) {
      let name = sheetName(t.name);
      for (let i = 2; used.has(name); i++) name = sheetName(t.name).slice(0, 28) + ' ' + i;
      used.add(name);
      const ws = wb.addWorksheet(name);
      const grid = teacherGrid(input, result, t.id);
      ws.addRow(['교시', ...input.periods.map((_, d) => DAY[d])]);
      const most = Math.max(...input.periods);
      for (let p = 0; p < most; p++) ws.addRow([`${p + 1}교시`, ...grid.map((col) => col[p] ?? '')]);
      ws.columns = [{ width: 7 }, ...input.periods.map(() => ({ width: 16 }))];
      ws.getRow(1).font = { bold: true };
    }
  }
  await wb.xlsx.writeFile(filePath);
  return wb.worksheets.map((ws) => ws.name);
}

module.exports = { teacherGrid, summary, writeTeacherBook };

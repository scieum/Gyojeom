const { ParseError, readWorkbook } = require('./feedback');
const check = (ok, message) => { if (!ok) throw new ParseError(message); };
const pad = n => String(n).padStart(2, '0');

function parseScores(sheet) {
  const rows = [];
  let room, header;
  sheet.eachRow((row, line) => {
    const values = [];
    row.eachCell((cell, i) => { values[i] = cell.text.trim(); });
    if (!header) {
      room ??= values.join(' ').match(/([123])\s*학년\s*(\d+)\s*반/);
      if (values.includes('번호') && values.includes('과목')) {
        header = values;
        check(room && +room[2] > 0 && +room[2] <= 99, '제목에 현재 학년과 반을 적어 주세요.');
      }
      return;
    }
    const get = key => values[header.indexOf(key)] || '';
    const valid = (ok, key) => check(ok, line + '행의 ' + key + ' 값을 확인해 주세요.');
    function number(key, min, max, integer = false) {
      if (!get(key)) return null;
      const n = Number(get(key));
      valid(Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)), key);
      return n;
    }
    const num = number('번호', 1, 99, true);
    const no = room[1] + pad(room[2]) + pad(num);
    const year = number('학년', 1, +room[1], true);
    const term = number('학기', 1, 2, true);
    const units = number('단위', 1, 99);
    const name = get('이름'), group = get('교과'), subject = get('과목');
    valid(num && name && year && term && group && subject && units, '번호·이름·학년·학기·교과·과목·단위');
    const grade = number('석차등급', 1, 9, true), level = get('성취도');
    valid(grade || level, '석차등급 또는 성취도');
    rows.push({ no, name, year, term, group, subject, units, grade, level,
      key: [year, term, group, subject].join(' · '), required: ['1','예','O'].includes(get('학교지정')),
      raw: number('원점수', 0, 100), mean: number('평균', 0, 100),
      sd: number('표준편차', 0, 100), size: number('인원', 1, 9999, true) });
  });
  check(rows.length, '임시 성적 양식의 제목과 학생 행을 확인해 주세요.');
  return rows;
}

async function importScores(paths, grade) {
  const rows = [], names = new Map(), seen = new Set();
  for (const path of paths) {
    for (const r of parseScores((await readWorkbook(path)).worksheets[0])) {
      check(+r.no[0] + 1 === grade, '현재 학년과 작업의 진급학년이 맞지 않아요.');
      check(!names.has(r.no) || names.get(r.no) === r.name, '같은 학번에 다른 이름이 있어요.');
      names.set(r.no, r.name);
      const id = r.no + r.key;
      check(!seen.has(id), '같은 학생의 같은 학기 과목이 중복됐어요.');
      seen.add(id);
      rows.push({ ...r, file:require('node:path').basename(path) }); // 성적 탭의 파일별 표
    }
  }
  return rows;
}

function weighted(rows, field) {
  let sum = 0, weight = 0;
  for (const r of rows) if (r[field] != null) {
    sum += r[field] * r.weight;
    weight += r.weight;
  }
  return weight ? sum / weight : null;
}

function ranking({ rows = [], weights = [1, 1], selected, conversions = [] }) {
  check(weights.length === 2 && weights.every(n => Number.isFinite(n) && n >= 0 && n <= 100), '학년 비율은 0~100 사이로 넣어 주세요.');
  for (const c of conversions) for (const [k,min,max] of [['grade',1,9],['raw',0,100],['z',-10,10]]) {
    check(c[k] == null || (Number.isFinite(c[k]) && c[k] >= min && c[k] <= max), '환산 등급 1~9, 원점수 0~100, z점수 -10~10을 확인해 주세요.');
  }
  const byNo = new Map(), courses = new Map();
  let skipped = 0;
  for (const r of rows) {
    if (!byNo.has(r.no)) byNo.set(r.no, { no:r.no, name:r.name, marks:[] });
    if (!courses.has(r.key)) courses.set(r.key, { ...r, graded:false });
    if (r.grade != null) courses.get(r.key).graded = true;
    const weight = weights[r.year - 1] * r.units;
    if (!weight || (selected && !selected.includes(r.key))) continue;
    const c = (!r.grade && conversions.find(x => x.level === r.level)) || {};
    const raw = r.raw ?? c.raw;
    const z = c.z ?? (raw != null && r.mean != null && r.sd > 0 ? (raw - r.mean) / r.sd : null);
    const grade = r.grade ?? c.grade ?? null;
    if (grade == null && z == null) { skipped++; continue; }
    byNo.get(r.no).marks.push({ ...r, weight, grade, z });
  }
  const students = [...byNo.values()];
  for (const field of ['grade','z']) {
    for (const s of students) s[field] = weighted(s.marks, field);
    const order = students.filter(s => s[field] != null).sort((a,b) => (a[field]-b[field]) * (field === 'z' ? -1 : 1));
    let rank;
    order.forEach((s,i) => {
      if (!i || Math.abs(s[field]-order[i-1][field]) > 1e-10) rank = i+1;
      s[field+'Rank'] = rank;
    });
  }
  return { students, courses:[...courses.values()], skipped, weights, selected, conversions,
    levels:[...new Set(rows.filter(r => !r.grade).map(r => r.level))] };
}
module.exports = { check, pad, parseScores, importScores, ranking, weighted };

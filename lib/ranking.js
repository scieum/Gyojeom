const { ParseError, readWorkbook } = require('./feedback');
const check = (ok, message) => { if (!ok) throw new ParseError(message); };
const pad = n => String(n).padStart(2, '0');

// 지금 나이스 양식의 새 머리글 이름 (2022 개정: 단위 → 학점)
const ALIAS = { 이름:'성명', 단위:'학점', 인원:'수강자수' };
// 값 없는 합친 칸은 exceljs가 글자를 꺼내다 오류를 내서 빈칸으로 본다
const text = cell => { try { return cell.text.trim(); } catch { return ''; } };

// skip 배열을 주면 잘못된 줄은 멈추지 않고 건너뛰며 [이유, 이름]을 모은다 (성적 탭의 '번호 빈칸 1명' 같은 경고)
// 나이스 원본은 머리글이 '번 호'처럼 띄어 있고, 쪽마다 쪽 번호·학교 이름·머리줄·'이수학점 합계'가 끼며,
// '<체육·예술 / 과학탐구실험>' 부분은 칸 위치가 달라 머리줄이 나올 때마다 칸을 새로 읽는다
function parseScores(sheet, skip) {
  const rows = [];
  let room, header, title = '';
  sheet.eachRow((row, line) => {
    const values = [];
    row.eachCell((cell, i) => { values[i] = text(cell); });
    const labels = values.map(v => v?.replace(/\s+/g, ''));
    if (!header) {
      title += values.join(' ') + ' ';
      room ??= values.join(' ').match(/([123])\s*학년\s*(\d+)\s*반/);
    }
    if (labels.includes('번호') && labels.includes('과목')) {
      check(room && +room[2] > 0 && +room[2] <= 99, '제목에 현재 학년과 반을 적어 주세요.');
      header = labels;
      return;
    }
    if (!header || header.includes('이수여부')) return; // 교양교과는 이수 여부만 있어 순위에 쓰지 않는다
    const col = key => (header.includes(key) || !ALIAS[key] ? header.indexOf(key) : header.indexOf(ALIAS[key]));
    const both = (values[header.indexOf('원점수/과목평균')] || '').match(/^([\d.]+)\s*\/\s*([\d.]+)(?:\s*\(([\d.]+)\))?/) || [];
    const get = key => {
      const v = (col(key) >= 0 ? values[col(key)] : { 원점수:both[1], 평균:both[2], 표준편차:both[3] }[key]) || '';
      return v === '·' ? '' : v; // 석차등급 없는 과목은 '·'
    };
    if ((!get('이름') && !get('과목')) || (get('이름') && get('이름') === get('번호'))) return; // 빈 줄·쪽 번호·학교 이름·합계 같은 합친 줄
    const valid = (ok, key) => { if (!ok) throw Object.assign(new ParseError(line + '행의 ' + key + ' 값을 확인해 주세요.'), { reason:key + (get(key) ? ' 값 확인' : ' 빈칸') }); };
    function number(key, min, max, integer = false) {
      if (!get(key)) return null;
      const n = Number(get(key));
      valid(Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)), key);
      return n;
    }
    try {
      const num = number('번호', 1, 99, true);
      const year = number('학년', 1, +room[1], true);
      const term = number('학기', 1, 2, true);
      const units = number('단위', 1, 99);
      const name = get('이름'), group = get('교과'), subject = get('과목');
      for (const [key, v] of [['번호', num], ['이름', name], ['학년', year], ['학기', term], ['교과', group], ['과목', subject], ['단위', units]]) valid(v, key);
      const grade = number('석차등급', 1, 9, true), level = get('성취도');
      valid(grade || level, '석차등급');
      rows.push({ no:room[1] + pad(room[2]) + pad(num), name, year, term, group, subject, units, grade, level,
        key: [year, term, group, subject].join(' · '), required: ['1','예','O'].includes(get('학교지정')),
        raw: number('원점수', 0, 100), mean: number('평균', 0, 100),
        sd: number('표준편차', 0, 100), size: number('인원', 1, 9999, true) });
    } catch (e) {
      if (!skip || !e.reason) throw e;
      skip.push([e.reason, get('이름') || line + '행']);
    }
  });
  // 다른 나이스 메뉴 파일이면 무엇인지 알려 준다 (피그마 158:8873 '출결상황 파일이에요')
  const kind = title.match(/출결상황|창의적 체험활동|봉사활동|수상경력|독서활동|행동특성/)?.[0];
  check(header, '교과학습발달상황 파일이 아니에요. ' + (kind ? kind + ' 파일이에요. 나이스에서 다시 저장해 주세요.' : '나이스에서 교과학습발달상황을 엑셀로 다시 저장해 주세요.'));
  check(rows.length, '읽을 수 있는 학생 줄이 없어요. 번호·이름·과목 칸을 확인해 주세요.');
  return rows;
}

// 파일마다 따로 읽는다. 한 파일이 틀려도 나머지는 읽고, 틀린 파일은 이유를 남긴다 (피그마 158:8873).
// onFile(files, i)는 i번째 파일을 읽기 전에 부른다 (읽는 중 화면 158:8647). false를 돌려주면 멈추고 null을 돌려준다.
// 작업의 학년은 '진급할 학년'이라 '2학년' 작업에 지금 2학년 파일을 올리는 실수가 잦다 (사용자 2026-12-29). 어느 작업에 올릴지 알려 준다
const gradeHint = (now, grade) => `이 파일은 지금 ${now}학년 학생 성적이에요. 이 작업은 지금 ${grade - 1}학년 학생을 ${grade}학년 반으로 나눠요. ` +
  (now < 3 ? `지금 ${now}학년 성적은 ‘${now + 1}학년’ 작업에서 올려 주세요.` : '3학년은 진급반을 나누지 않아요.');

async function importScores(paths, grade, onFile = () => true) {
  const base = require('node:path').basename;
  const rows = [], names = new Map(), seen = new Set();
  const files = paths.map(p => ({ name:base(p), state:'waiting' }));
  for (const [i, path] of paths.entries()) {
    const f = files[i];
    f.state = 'reading';
    if (onFile(files, i) === false) return null;
    try {
      const skip = [], mine = [], fileNames = new Map(), fileSeen = new Set();
      for (const r of parseScores((await readWorkbook(path)).worksheets[0], skip)) {
        check(+r.no[0] + 1 === grade, gradeHint(+r.no[0], grade));
        const known = names.get(r.no) ?? fileNames.get(r.no);
        check(!known || known === r.name, '같은 학번에 다른 이름이 있어요. ' + r.no + ' 학생의 이름을 확인해 주세요.');
        fileNames.set(r.no, r.name);
        const id = r.no + r.key;
        check(!seen.has(id) && !fileSeen.has(id), '같은 학생의 같은 학기 과목이 중복됐어요. 같은 반 파일을 두 번 올렸는지 확인해 주세요.');
        fileSeen.add(id);
        mine.push({ ...r, file:f.name }); // 성적 탭의 파일별 표
      }
      for (const [no, name] of fileNames) names.set(no, name);
      for (const id of fileSeen) seen.add(id);
      rows.push(...mine);
      const counts = new Map();
      for (const [reason, who] of skip) (counts.get(reason) ?? counts.set(reason, new Set()).get(reason)).add(who);
      Object.assign(f, { state:'done', students:new Set(mine.map(r => r.no)).size, subjects:new Set(mine.map(r => r.key)).size,
        warnings:[...counts].map(([reason, who]) => reason + ' ' + who.size + '명') });
    } catch (e) {
      if (!(e instanceof ParseError)) throw e;
      Object.assign(f, { state:'failed', error:e.message });
    }
  }
  return { rows, files };
}

function weighted(rows, field) {
  let sum = 0, weight = 0;
  for (const r of rows) if (r[field] != null) {
    sum += r[field] * r.weight;
    weight += r.weight;
  }
  return weight ? sum / weight : null;
}

// 성취도 환산 기본값 (피그마 369:19554, 사용자 12-29): 9등급제는 엑셀 반편성 매크로 값 그대로,
// 5등급제는 A·B를 매크로 값으로 두고 원점수는 20점 간격, z점수는 위아래 대칭으로 이어 붙인다. [등급, 원점수, z점수]
const DEFAULT_CONVERSIONS = {
  9: { A:[1,100,1.7], B:[3,80,0.74], C:[5,50,-0.74] },
  5: { A:[1,100,1.7], B:[2,80,0.74], C:[3,60,0], D:[4,40,-0.74], E:[5,20,-1.7] },
};
const gradeScale = rows => rows.some(r => r.grade > 5) ? 9 : 5;
function defaultConversions(rows) {
  const table = DEFAULT_CONVERSIONS[gradeScale(rows)];
  return [...new Set(rows.filter(r => !r.grade).map(r => r.level))].map(level => {
    const [grade = null, raw = null, z = null] = table[level] ?? [];
    return { level, grade, raw, z };
  });
}

// step(단계, 한 학생 수, 전체)는 순위 계산 중 화면(159:7628)에 보낼 진행 소식
// conversions에 값이 하나도 없으면(아직 안 정함) 기본값으로 계산한다
function ranking({ rows = [], weights = [1, 1], selected, conversions: picked = [] }, step = () => {}) {
  const defaults = defaultConversions(rows);
  const conversions = (picked ?? []).some(c => c.grade != null || c.raw != null || c.z != null) ? picked : defaults;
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
  step(1, 0, students.length);
  for (const field of ['grade','z']) {
    for (const s of students) s[field] = weighted(s.marks, field);
    if (field === 'z') step(2, students.length, students.length);
    const order = students.filter(s => s[field] != null).sort((a,b) => (a[field]-b[field]) * (field === 'z' ? -1 : 1));
    let rank;
    order.forEach((s,i) => {
      if (!i || Math.abs(s[field]-order[i-1][field]) > 1e-10) rank = i+1;
      s[field+'Rank'] = rank;
    });
  }
  return { students, courses:[...courses.values()], skipped, weights, selected, conversions, defaults, scale:gradeScale(rows),
    levels:[...new Set(rows.filter(r => !r.grade).map(r => r.level))] };
}
module.exports = { check, pad, parseScores, importScores, ranking, weighted, defaultConversions };

// 나이스 인쇄용 '입학생 3개년 교육과정 편성표'. 한 시트에 쪽마다 표 머리가 반복된다.
const { ParseError } = require('./feedback');
const compact = (v) => v.replace(/\s/g, '');
const sum = (values) => values.reduce((a, b) => a + b, 0);

function parseReport(ws, first, step, rules) {
  const { text, SEMS } = rules;
  function header(r) {
    const cols = new Map();
    let height = 1; // 1-1, 1-2, …를 한 줄에 쓴 표는 바로 다음 줄부터 과목이다.
    for (let c = 1; c <= ws.columnCount; c++) {
      const key = compact(text(ws.getCell(r, c)));
      if (!cols.has(key)) cols.set(key, c);
      const grade = key.match(/^([123])학년$/);
      if (!grade) continue;
      const term = compact(text(ws.getCell(r + 1, c))).match(/^([12])학기$/);
      // 인쇄 여백 때문에 한 학기가 여러 열에 걸친다. 맨 왼쪽 열만 사용한다.
      if (term) {
        height = 2;
        const sem = grade[1] + '-' + term[1];
        if (!cols.has(sem)) cols.set(sem, c);
      }
    }
    if (!['구분', '교과(군)', '과목구분', '과목명', '이수학점'].every(k => cols.has(k)))
      throw new ParseError(r + '번째 줄의 교과(군)·과목명·이수 학점 칸을 확인해 주세요.');
    step(2);
    if (!SEMS.every(k => cols.has(k))) throw new ParseError(r + '번째 줄의 학년과 다음 줄의 학기 칸을 확인해 주세요.');
    step(3);
    return { cols, height };
  }

  let head = header(first);
  const rows = [];
  const pages = [];
  for (let r = first + head.height; r <= ws.rowCount; r++) {
    const get = key => text(ws.getCell(r, head.cols.get(key)));
    const area = compact(get('구분'));
    if (area === '구분' && compact(get('과목명')) === '과목명') {
      head = header(r);
      r += head.height - 1;
      continue;
    }
    if (!area) {
      // 중간 쪽에 선택과목만 있으면 그 쪽이 빠져도 소계는 같을 수 있다.
      const cells = [];
      ws.getRow(r).eachCell(cell => { if (cell.master === cell && text(cell)) cells.push(text(cell)); });
      if (cells[1] === '/') pages.push([Number(cells[0]), Number(cells[2])]);
      continue;
    }
    rows.push({ at: r + '번째 줄', area, name: get('과목명'), label: compact(get('교과(군)')),
      typeCell: compact(get('과목구분')), values: SEMS.map(k => compact(get(k))), total: Number(get('이수학점')) });
  }
  if (pages.some(([i, count], k) => i !== k + 1 || count !== pages.length))
    throw new ParseError('편성표 쪽 번호가 맞지 않아요. 모든 쪽이 있는 엑셀을 골라 주세요.');
  return parseRows(rows, rules);
}

function parseRows(rows, { SEMS, OPTIONS, semesterTotals, creditRule }) {
  const subjects = [], groups = [], cca = [];
  let fileTotals, allTotals;
  for (const { at, area, name, label, typeCell, values, total } of rows) {
    const fail = msg => { throw new ParseError(at + ': ' + msg); };
    if (['교과이수학점소계', '창의적체험활동이수학점(시수)소계', '학기별총이수학점소계'].includes(area)) {
      // 창체의 3(48)은 3학점(48시수). 활동별로 임의 분할하지 않는다.
      const sems = values.map(v => Number(v.replace(/\(\d+\)$/, '')));
      if (!sems.every(n => Number.isInteger(n) && n >= 0) || sum(sems) !== total)
        fail('학기별 학점과 소계가 맞지 않아요.');
      if (area.startsWith('교과')) fileTotals = sems;
      else if (area.startsWith('창의')) cca.push({ name: '창의적 체험활동', credit: total, sems });
      else allTotals = sems;
      continue;
    }
    if (area === '학년별총이수학점소계') continue;
    if (!['학교지정', '학생선택'].includes(area)) fail('학교지정·학생선택 구분을 확인해 주세요.');
    const type = typeCell === '공통' ? '공통과목' : typeCell;
    if (!name || !OPTIONS.type.includes(type)) fail('과목명과 과목구분을 확인해 주세요.');
    let category, group = null, credit = total, sems = values.map(Number);
    if (area === '학교지정') {
      category = OPTIONS.category.find(x => compact(x) === label);
      if (!sems.every(n => Number.isInteger(n) && n >= 0) || sum(sems) !== credit || credit < 1 || credit > 10)
        fail('학교지정 과목의 학기별 학점과 이수 학점을 확인해 주세요.');
    } else {
      // 교과(군)이 과목군 이름이면 '택…학점'이 찍힌 학기 열이 기준이다.
      // 명시된 학기와 충돌하거나 두 열 이상에 값이 있으면 추측하지 않는다.
      category = OPTIONS.subjects.find(x => compact(x.name) === compact(name) && x.type === type)?.category;
      const named = /^선택과목군?(?:[0-9]+|[A-Za-z])?$/.test(label);
      const sem = values.indexOf('택' + total + '학점');
      if (sem < 0 || !Number.isInteger(total) || total < 1 ||
          (!named && SEMS[sem].replace('-', '학년') + '학기' !== label) ||
          values.some((v, i) => i !== sem && v && v !== '0'))
        fail('학생선택의 학기와 선택 학점을 확인해 주세요.');
      credit = null; // 선택을 마치기 전에는 과목당 학점과 택 수를 확정하지 않는다.
      group = SEMS[sem] + ' ' + (named ? label : '선택');
      sems = SEMS.map(() => 0);
      const existing = groups.find(g => g.name === group);
      if (!existing) groups.push({ name: group, label: named ? label : '학생선택', sem, credits: total });
      else if (existing.credits !== total) fail('같은 선택 묶음에 서로 다른 선택 학점이 있어요.');
    }
    if (!category) fail(name + '의 교과(군)를 확인할 수 없어요. 교과(군)가 있는 나이스 엑셀을 사용해 주세요.');
    if (subjects.some(x => x.group === group && x.name === name)) fail(name + ' 과목이 같은 구분에 두 번 있어요.');
    subjects.push({ id: subjects.length + 1, area, category, type, name, note: '', credit, sems, group });
  }
  if (!subjects.length || !fileTotals || cca.length !== 1 || !allTotals)
    throw new ParseError('과목과 교과·창체·학기별 소계가 모두 있는 편성표를 선택해 주세요.');
  const creditChoices = groups.map(({ name, label, sem, credits }) => {
    // 묶음 전체에 같은 학점을 적용한다. 기준이 없는 전문 교과는 기존 3·4학점만 허용한다.
    const ranges = subjects.filter(s => s.group === name).map(creditRule);
    const options = [2, 3, 4].filter(n =>
      credits > 0 && credits <= 60 && credits % n === 0 && credits / n <= ranges.length &&
      ranges.every(({ min, max }) => n >= (min ?? 3) && n <= (max ?? 4)));
    if (!options.length) throw new ParseError(name + ' 묶음은 모든 과목의 학점 범위에 맞게 2·3·4학점으로 나눌 수 없어요. 과목별 학점이 있는 나이스 엑셀을 사용해 주세요.');
    return { sem, credits, options, ...(label === '학생선택' ? {} : { label }) };
  });
  const totals = semesterTotals({ subjects, groups });
  if (totals.some((n, i) => n !== fileTotals[i] || n + cca[0].sems[i] !== allTotals[i]))
    throw new ParseError('읽은 과목의 학점이 편성표 소계와 달라요. 학기별 과목과 선택 묶음을 확인해 주세요.');
  return { subjects, groups, cca, file_totals: fileTotals, ...(groups.length ? { creditChoices } : {}) };
}

function applyCredits(parsed, picks) {
  const { creditChoices, groups, subjects, ...rest } = parsed;
  if (!Array.isArray(picks) || picks.length !== creditChoices.length || creditChoices.some((c, i) => !c.options.includes(picks[i])))
    throw new ParseError('학기마다 가능한 과목당 학점을 골라 주세요.');
  const byName = new Map(groups.map((g, i) => [g.name, { sem: g.sem, credit: picks[i] }]));
  return {
    ...rest,
    groups: groups.map((g, i) => ({ ...g, min: g.credits / picks[i], max: g.credits / picks[i] })),
    subjects: subjects.map(x => {
      if (!x.group) return x;
      const { sem, credit } = byName.get(x.group);
      return { ...x, credit, sems: x.sems.map((_, i) => i === sem ? credit : 0) };
    }),
  };
}

module.exports = { parseReport, parseRows, applyCredits };

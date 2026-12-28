// 조회용 문서를 업로드용으로 간주하지 않는다. 사용자가 고른 빈 양식의 열 순서를 따른다.
const { readWorkbook, ParseError } = require('./feedback');
const { SEMS, curriculumSummary } = require('./curriculum');

const aliases = {
  과목명: '과목', 교과군: '교과(군)', 교과: '교과(군)', 유형: '과목유형', 운영학점: '학점',
  이수학점: '학점', 입학학년도: '입학년도', 선택그룹명: '선택그룹', 그룹명: '선택그룹',
  최소선택과목수: '최소선택', 최대선택과목수: '최대선택', 선택그룹학점: '그룹학점', 순번: '번호',
};
const key = text => {
  const name = text.replace(/[\s*]/g, '').replace(/^([123])학년([12])학기$/, '$1-$2');
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
};

async function fillTemplate(cur, file) {
  const wb = file ? await readWorkbook(file) : new (require('exceljs').Workbook)();
  if (!file) {
    const ws = wb.addWorksheet('나이스 입력 참고용', { views: [{ state: 'frozen', xSplit: 5, ySplit: 2 }] });
    ws.mergeCells('A1:Q1');
    ws.getCell('A1').value = `${cur.entry_year}학년도 입학  ·  나이스 직접 입력 참고용  |  업로드 양식이 아닙니다.`;
    ws.addRow(['번호', '과목구분', '교과(군)', '과목유형', '과목', '비고', '학점', ...SEMS, '선택그룹', '최소선택', '최대선택', '그룹학점']);
    ws.columns = [7, 20, 24, 13, 32, 20, 8, ...SEMS.map(() => 8), 24, 12, 12, 12].map(width => ({ width }));
    for (const i of [1, 2]) {
      const row = ws.getRow(i);
      row.font = { bold: true, color: { argb: i === 1 ? 'FFFFFFFF' : 'FF203660' } };
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i === 1 ? 'FF243B66' : 'FFE6EEFF' } };
      row.height = i === 1 ? 30 : 23;
    }
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:2' };
  }
  const candidates = [];
  for (const sheet of wb.worksheets.filter(x => x.state === 'visible')) {
    for (let n = 1; n <= Math.min(sheet.rowCount, 20); n++) {
      const headers = [];
      sheet.getRow(n).eachCell((cell, col) => {
        if (cell.text.trim()) headers.push([col, key(cell.text)]);
      });
      const keys = headers.map(([, name]) => name);
      if (keys.includes('과목') && keys.includes('학점') && SEMS.every(k => keys.includes(k))) {
        candidates.push({ sheet, n, headers, keys });
      }
    }
  }
  if (candidates.length !== 1) throw new ParseError('과목·학점·1-1~3-2 열이 있는 입력 시트 한 개를 찾지 못했어요. 나이스의 빈 올리기 양식(.xlsx)을 확인해 주세요.');
  const { sheet, n, headers, keys } = candidates[0];
  if (new Set(keys).size !== keys.length) throw new ParseError('열 이름이 중복되어 양식을 채울 수 없어요.');
  const s = curriculumSummary(cur);
  if (s.groups.length && !keys.includes('선택그룹')) throw new ParseError('선택그룹 열이 없어 선택 과목을 구분할 수 없어요. 조회용 파일인지 확인해 주세요.');
  const rows = [];
  function add(x, area, group) {
    const sems = [...x.sems];
    if (group && !sems.some(Boolean)) {
      if (group.sem == null) throw new ParseError('학기가 없는 선택 그룹이 있어요. 먼저 학기를 지정해 주세요.');
      sems[group.sem] = x.credit;
    }
    rows.push({ 번호: rows.length + 1, 입학년도: s.entryYear, 과목구분: area, '교과(군)': x.category ?? '',
      과목유형: x.type ?? '', 과목: x.name, 비고: x.note ?? '', 학점: x.credit,
      선택그룹: group?.name ?? '', 최소선택: group?.min ?? null, 최대선택: group?.max ?? null,
      그룹학점: group?.credits ?? null, ...Object.fromEntries(SEMS.map((k, i) => [k, sems[i] || null])) });
  }
  s.school.forEach(x => add(x, '학교지정'));
  for (const g of s.groups) g.subjects.forEach(x => add(x, '학생선택', g));
  s.cca.forEach(x => add(x, '창의적 체험활동'));
  if (!rows.length) throw new ParseError('편제표에 과목이 없어요.');
  const unknown = keys.filter(k => !Object.hasOwn(rows[0], k));
  if (unknown.length) throw new ParseError(`지원하지 않는 열이 있어요. 양식을 확인해 주세요. (${unknown.join(', ')})`);
  sheet.eachRow((row, i) => {
    if (i > n && row.hasValues) throw new ParseError('입력 영역에 기존 내용이 있어요. 예시와 입력값이 없는 빈 양식을 골라 주세요.');
  });
  rows.forEach((values, i) => {
    const row = sheet.getRow(n + 1 + i);
    const sample = sheet.getRow(n + 1);
    if (sample.height) row.height = sample.height;
    for (const [col, name] of headers) {
      const cell = row.getCell(col);
      if (cell.isMerged) throw new ParseError('입력 영역에 합친 칸이 있어요. 양식을 확인해 주세요.');
      if (i) cell.style = { ...sample.getCell(col).style };
      cell.value = values[name];
    }
  });
  if (!file) sheet.autoFilter = `A2:Q${rows.length + 2}`;
  return { data: await wb.xlsx.writeBuffer(), count: rows.length, sheet: sheet.name, keys };
}
module.exports = { fillTemplate };

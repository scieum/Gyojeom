const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');
const timetable = require('../lib/timetable');
const ex = require('../lib/timetable-export');

const input = {
  days: 5, periods: [3, 3, 3, 3, 3],
  teachers: [{ id: 'm', name: '수학 이○○', standard: 6, dept: '수학' }, { id: 'k', name: '국어 김○○' }],
  lessons: [
    { id: 'm1', name: '대수', teachers: ['m'], groups: ['2-1'], hours: 4 },
    { id: 'm2', name: '대수', teachers: ['m'], groups: ['2-2'], hours: 4 },
    { id: 'k1', name: '문학', teachers: ['k'], groups: ['2-1'], hours: 3 },
    { id: 'a', name: 'A타임', teachers: ['m', 'k'], groups: ['2-1', '2-2'], hours: 1 },
  ],
};
const result = timetable.solve(input);

test('교사 한 명 표: 놓인 칸마다 "과목 학급", 타임은 과목 이름만', () => {
  assert.deepEqual(result.hard, []);
  const grid = ex.teacherGrid(input, result, 'm');
  assert.equal(grid.length, 5);
  const cells = grid.flat().filter(Boolean).sort();
  assert.deepEqual(cells, ['A타임', ...Array(4).fill('대수 2-1'), ...Array(4).fill('대수 2-2')]);
  for (const x of result.placed.filter((x) => x.lesson === 'm1')) assert.equal(grid[x.day][x.period], '대수 2-1');
});

test('전체 교사 시간표: 교사마다 한 줄, 월1~금3 칸과 주 시수/기준', () => {
  const rows = ex.summary(input, result);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0].slice(0, 4), ['교사', '월1', '월2', '월3']);
  assert.deepEqual(rows[0].slice(-3), ['금3', '주 시수', '기준']);
  assert.deepEqual(rows[1].slice(-2), [9, 6]);
  assert.ok(rows[1].includes('2-2 대수'));
});

test('엑셀: 시수표·전체 시간표·교사별 시트를 쓰고 다시 읽는다', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-')), '교사 시간표.xlsx');
  const names = await ex.writeTeacherBook(input, result, file);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  assert.deepEqual(wb.worksheets.map((w) => w.name), names);
  assert.deepEqual(names, ['교사별 시수표', '전체 교사 시간표', '수학 이○○', '국어 김○○']);
  assert.deepEqual(wb.getWorksheet('교사별 시수표').getRow(2).values.slice(1, 6), ['수학 이○○', '수학', 9, 6, 3]);
});

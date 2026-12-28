const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const c = require('../lib/curriculum');
const { ParseError } = require('../lib/enroll');
const { makeCurriculumXlsx } = require('../scripts/fixtures');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-curriculum-'));

test('S20: 나이스 편제 파일 읽기 — 학교지정·학생선택 그룹·창체, 합계가 파일과 같음', async () => {
  const f = path.join(tmp, 'c.xlsx');
  await makeCurriculumXlsx(f);
  const parsed = await c.readCurriculumFile(f);
  assert.equal(parsed.subjects.length, 14);
  assert.deepEqual(parsed.groups.map((g) => [g.name, g.min, g.max, g.credits]), [['2-1 A그룹', 2, 2, 8], ['2-2 B그룹', 1, 1, 4]]);
  const kor2 = parsed.subjects.find((s) => s.name === '공통국어2');
  assert.deepEqual([kor2.area, kor2.category, kor2.sems], ['학교지정', '국어', [0, 4, 0, 0, 0, 0]]); // 합친 칸은 위의 값을 이어 씀
  assert.equal(parsed.subjects.find((s) => s.name === '화학').group, '2-1 A그룹');
  const sum = c.curriculumSummary(c.newCurriculum(2025, parsed, 'c.xlsx'));
  assert.deepEqual(sum.totals, sum.fileTotals); // 교차 과목은 반으로 세서 나이스 합계와 같다
  assert.equal(sum.total, 44);
  assert.deepEqual(sum.ccaTotals, [3, 3, 3, 3, 3, 3]);
  assert.equal(sum.school.length, 9);
  assert.equal(sum.groups[0].subjects.length, 3);
});

test('S20: 편제표 파일은 입학년도마다 작업 파일과 같은 폴더', () => {
  const p = c.curriculumPath(path.join('C:', 'w', '2027학년도_3학년.gyojeom'), { school_year: 2027, grade: 3 });
  assert.equal(path.basename(p), '2025학년도_입학_편제표.gyojeom');
});

test('S20: 이상한 파일은 알아듣게 거절', async () => {
  await assert.rejects(c.readCurriculumFile(path.join(tmp, 'x.xls')), ParseError);
});

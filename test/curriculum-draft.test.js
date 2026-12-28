const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { draftFromAi, workbookText } = require('../lib/curriculum-draft');

test('AI 답을 편제표 초안으로: 검사·고치기·확인할 칸·뺀 과목', () => {
  const answer = `여기 있어요:\n${JSON.stringify({
    groups: [{ name: '2-1 A그룹', sem: 2, min: 2, max: 2, credits: 8 }, { name: '나쁜 그룹', sem: 9, min: 1, max: 1, credits: 4 }],
    subjects: [
      { area: '학교지정', category: '국어', type: '공통과목', name: '공통국어1', credit: 4, sems: [4, 0, 0, 0, 0, 0] },
      { area: '학교지정', category: '수학과', type: '일반', name: '대수', credit: 4, sems: [0, 0, 4, 0, 0, 0] }, // 목록 밖 → 과목 목록으로 고침
      { area: '학생선택', group: '2-1 A그룹', category: '과학', type: '일반선택', name: '물리학', credit: 4, sems: [0, 0, 4, 0, 0, 0], unsure: ['sems', 'rm -rf'] },
      { area: '학생선택', group: '없는 그룹', category: '과학', type: '일반선택', name: '화학', credit: 4, sems: [0, 0, 4, 0, 0, 0] },
      { area: '학교지정', category: '국어', type: '공통과목', name: '', credit: 4, sems: [4, 0, 0, 0, 0, 0] },
    ],
  })}\n끝`;
  const { draft, unsure, skipped } = draftFromAi(answer, 2026, '예전.xlsx');
  assert.equal(draft.format, 'gyojeom-curriculum');
  assert.deepEqual(draft.groups.map((g) => g.name), ['2-1 A그룹']);
  assert.deepEqual(draft.subjects.map((s) => s.name), ['공통국어1', '대수', '물리학']);
  const algebra = draft.subjects.find((s) => s.name === '대수');
  assert.deepEqual([algebra.category, algebra.type], ['수학', '일반선택']);
  assert.deepEqual(unsure[algebra.id].sort(), ['category', 'type']);
  assert.deepEqual(unsure[draft.subjects.find((s) => s.name === '물리학').id], ['sems']);
  assert.equal(skipped.length, 3); // 나쁜 그룹, 없는 그룹의 화학, 이름 없는 과목
  assert.throws(() => draftFromAi('모르겠어요', 2026, 'x'), /읽지 못했어요/);
});

test('엑셀을 보낼 글로: 칸은 탭, 긴 숫자는 가림', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cd-')), 'a.xlsx');
  const book = new (require('exceljs').Workbook)();
  const sheet = book.addWorksheet('편제');
  sheet.addRow(['교과', '과목', '학점']);
  sheet.addRow(['국어', '공통국어1', 4]);
  sheet.addRow(['작성일', 20260301]);
  await book.xlsx.writeFile(file);
  assert.equal(await workbookText(file), '[시트] 편제\n교과\t과목\t학점\n국어\t공통국어1\t4\n작성일\t#####');
});

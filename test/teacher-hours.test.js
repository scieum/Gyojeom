const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tf = require('../lib/timetable-file');
const { yearHours } = require('../lib/teacher-hours');

// 2027학년도, 학년마다 8학급. 1학년 학교 지정(국어·과학·교양), 2학년 선택(물리학·세계사 / 화학, 분반 만들기 전), 2학년 1학기 공강 1칸
test('전체 시수: 교과별 1·2학기 시수, 사회·과학은 세부 과목, 공강은 칸 × 학급 수', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-hours-'));
  const cur = (entry, subjects, groups = []) => fs.writeFileSync(path.join(dir, `${entry}학년도_입학_편제표.gyojeom`), JSON.stringify({
    format: 'gyojeom-curriculum', version: 1, entry_year: entry, classes: 8, cca: [], groups,
    subjects: subjects.map((x, i) => ({ id: i + 1, type: '일반선택', note: '', ...x })),
  }));
  const at = (i, n) => Object.assign([0, 0, 0, 0, 0, 0], { [i]: n });
  cur(2027, [
    { area: '학교지정', category: '국어', name: '공통국어1', credit: 4, sems: at(0, 4) }, { area: '학교지정', category: '국어', name: '공통국어2', credit: 4, sems: at(1, 4) },
    { area: '학교지정', category: '과학', name: '통합과학1', credit: 4, sems: at(0, 4) }, { area: '학교지정', category: '과학', name: '통합과학2', credit: 4, sems: at(1, 4) },
    { area: '학교지정', category: '교양', name: '진로와 직업', credit: 2, sems: [1, 1, 0, 0, 0, 0] },
  ]);
  cur(2026, [
    { area: '학생선택', group: '2-1 A그룹', category: '과학', name: '물리학', credit: 4, sems: at(2, 0), classes: 4 },
    { area: '학생선택', group: '2-1 A그룹', category: '사회(역사/도덕 포함)', name: '세계사', credit: 4, sems: at(2, 0), classes: 3 },
    { area: '학생선택', group: '2-2 B그룹', category: '과학', name: '화학', credit: 4, sems: at(3, 0), classes: 4 },
  ], [{ name: '2-1 A그룹', sem: 2, min: 1, max: 1, credits: 4 }, { name: '2-2 B그룹', sem: 3, min: 1, max: 1, credits: 4 }]);
  fs.writeFileSync(path.join(dir, '2027학년도_2학년.gyojeom'), JSON.stringify({ format: 'gyojeom-work', version: 1, work: { school_year: 2027, grade: 2 },
    subject: [], section: [], block_group: [], weekFixed: { 2: { 4: 2 } } }));
  const r = yearHours(dir, tf.openYear(dir, 2027));
  const row = (n) => r.rows.find((x) => x.name === n);
  assert.deepEqual(r.rows.map((x) => x.name), ['국어', '사회(역사/도덕 포함)', '과학', '교양']);
  assert.deepEqual(row('국어').hours, [32, 32]);
  assert.deepEqual(row('과학').hours, [48, 48]);
  // 과학은 세부 교과별로: 공통(통합과학) · 물리 · 화학
  assert.deepEqual(row('과학').strands.map((x) => [x.name, x.hours, x.subjects.map((y) => y.name)]),
    [['공통', [32, 32], ['통합과학1', '통합과학2']], ['물리', [16, 0], ['물리학']], ['화학', [0, 16], ['화학']]]);
  assert.deepEqual(row('사회(역사/도덕 포함)').strands.map((x) => [x.name, x.hours]), [['역사', [12, 0]]]);
  assert.deepEqual([row('교양').hours, row('교양').strands], [[8, 8], []]); // 교양은 합계만
  assert.deepEqual(r.total, [100, 88]);
  assert.deepEqual(r.gap, [8, 0]); // 2학년 1학기 공강 1칸 × 8학급
});

test('세부 교과: 사회 융합선택은 정해진 곳, 과학 융합선택은 누구나, 모르는 과목은 기타, 띄어쓰기·로마숫자 차이 무시', () => {
  const { strandOf } = require('../lib/teacher-hours');
  const S = '사회(역사/도덕 포함)';
  assert.equal(strandOf(S, '통합사회1'), '공통');
  assert.equal(strandOf(S, '여행지리'), '지리');
  assert.equal(strandOf(S, '금융과 경제생활'), '일반사회');
  assert.equal(strandOf(S, '윤리문제 탐구'), '윤리');
  assert.equal(strandOf('과학', '과학탐구실험2'), '공통');
  assert.equal(strandOf('과학', '기후변화와 환경생태'), '융합 (누구나)');
  assert.equal(strandOf('과학', '물리학 실험'), '기타');
  assert.equal(strandOf('과학', '지구시스템 과학'), '지구과학');
});

test('교과별 교사 수로 평균: 사회·과학은 세부 교과 합, 공통 시수는 교과 교사 모두가 나눔', () => {
  const { withAverages } = require('../lib/teacher-hours');
  const S = '사회(역사/도덕 포함)';
  const rows = [{ name: '국어', hours: [96, 64], strands: [] }, { name: '교양', hours: [24, 24], strands: [] },
    { name: S, hours: [96, 104], strands: [{ name: '공통', hours: [32, 32] }, { name: '역사', hours: [32, 24] }, { name: '지리', hours: [0, 12] }, { name: '일반사회', hours: [32, 24] }, { name: '윤리', hours: [0, 12] }] }];
  const r = withAverages(rows, { 국어: 5, [S + '|역사']: 2, [S + '|지리']: 1, [S + '|일반사회']: 2, [S + '|윤리']: 1 });
  assert.deepEqual([r[0].count, r[0].avg], [5, [19.2, 12.8]]);
  assert.deepEqual([r[1].count, r[1].avg], [null, [null, null]]); // 교사 수를 안 넣음
  assert.deepEqual([r[2].count, r[2].avg], [6, [16, 17.3]]);
  const st = Object.fromEntries(r[2].strands.map((x) => [x.name, [x.count, x.avg, !!x.shared]]));
  assert.deepEqual(st, { 공통: [null, [null, null], true], 역사: [2, [21.3, 17.3], false], 지리: [1, [5.3, 17.3], false], 일반사회: [2, [21.3, 17.3], false], 윤리: [1, [5.3, 17.3], false] });
});

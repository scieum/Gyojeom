const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tf = require('../lib/timetable-file');
const timetable = require('../lib/timetable');

// 2027학년도 2학년(2026 입학): 학교 지정 문학·대수 + A타임(물리학·화학, 4교시), 금 7교시 동아리
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-tt-'));
  const sems = (credit) => [0, 0, credit, 0, 0, 0];
  fs.writeFileSync(path.join(dir, '2026학년도_입학_편제표.gyojeom'), JSON.stringify({
    format: 'gyojeom-curriculum', version: 1, entry_year: 2026, classes: 2, groups: [], cca: [],
    subjects: [
      { id: 1, area: '학교지정', category: '국어', type: '공통과목', name: '문학', note: '', credit: 4, sems: sems(4), dept: '국어' },
      { id: 2, area: '학교지정', category: '수학', type: '공통과목', name: '대수', note: '', credit: 4, sems: sems(4), dept: '수학' },
    ],
  }));
  fs.writeFileSync(path.join(dir, '2027학년도_2학년.gyojeom'), JSON.stringify({
    format: 'gyojeom-work', version: 1, work: { school_year: 2027, grade: 2 },
    subject: [{ id: 11, name: '물리학', group: 'A', semester: 1, dept: '과학' }, { id: 12, name: '화학', group: 'A', semester: 1, dept: '과학' }],
    block_group: [{ group: 'A', blocks: 1, layout: [{ width: 4 }] }],
    section: [{ id: 21, subject_id: 11, index: 1, block: 1 }, { id: 22, subject_id: 12, index: 1, block: 1 }],
    weekFixed: { 2: { 34: 0 } },
  }));
  return dir;
}

test('학년도 시간표 파일: 새로 열고, 저장했다 다시 열면 남는다', () => {
  const dir = folder();
  const data = tf.openYear(dir, 2027);
  assert.equal(data.teachers.length, 0);
  data.teachers.push({ id: 'kim', name: '국어 김○○' });
  tf.writeYear(dir, data);
  assert.ok(fs.existsSync(path.join(dir, '2027학년도_시간표.gyojeom')));
  assert.equal(tf.openYear(dir, 2027).teachers[0].name, '국어 김○○');
});

test('편제표·학년 파일에서 수업을 만들고, 담임 반 먼저 붙이고, 동아리 칸을 비운다', () => {
  const dir = folder();
  const data = tf.newYear(2027);
  data.teachers = [
    { id: 'kim', name: '국어 김○○', dept: '국어' }, { id: 'park', name: '국어 박○○', dept: '국어' },
    { id: 'lee', name: '수학 이○○', dept: '수학' }, { id: 'yoon', name: '과학 윤○○', dept: '과학' }, { id: 'jang', name: '과학 장○○', dept: '과학' },
  ];
  data.homerooms = { '2-2': 'kim' };
  data.terms[1].takes = { '2:문학': { kim: 1, park: 1 }, '2:대수': { lee: 2 }, '2:물리학': { yoon: 1 }, '2:화학': { jang: 1 } };
  const { input, problems } = tf.buildInput(dir, data, 1);
  assert.deepEqual(problems, []);
  const byId = Object.fromEntries(input.lessons.map((l) => [l.id, l]));
  assert.deepEqual(byId['2:문학:2-2'].teachers, ['kim'], '담임 김○○은 자기 반 2-2');
  assert.deepEqual(byId['2:문학:2-1'].teachers, ['park']);
  assert.deepEqual(byId['2:대수:2-1'].teachers, ['lee']);
  assert.deepEqual(byId['2:1'], { id: '2:1', name: '2학년 A타임', teachers: ['yoon', 'jang'], groups: ['2-1', '2-2'], hours: 4 });
  assert.deepEqual(input.fixed, [{ day: 4, period: 6, name: '동아리', groups: ['2-1', '2-2'] }]);
  const r = timetable.solve(input);
  assert.deepEqual(r.hard, []);
  assert.ok(!r.placed.some((x) => x.day === 4 && x.period === 6), '금 7교시 동아리 칸은 비움');
});

test('학급 수를 모르면 알려 준다', () => {
  const dir = folder();
  const file = path.join(dir, '2026학년도_입학_편제표.gyojeom');
  const cur = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete cur.classes;
  fs.writeFileSync(file, JSON.stringify(cur));
  assert.match(tf.buildInput(dir, tf.newYear(2027), 1).problems[0], /2학년 학급 수를 몰라요/);
  assert.equal(tf.buildInput(dir, tf.newYear(2027), 1, [null, 2, null]).grades[0].classes.length, 2);
});

test('분반을 아직 안 만든 학년은 편제표 선택 과목을 개설반수만큼 미리 보여 주고, 미리 나눈 담당은 문제로 보지 않는다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-tt-'));
  fs.writeFileSync(path.join(dir, '2026학년도_입학_편제표.gyojeom'), JSON.stringify({
    format: 'gyojeom-curriculum', version: 1, entry_year: 2026, classes: 2, cca: [],
    groups: [{ name: '2-1 A그룹', sem: 2, min: 1, max: 1, credits: 4 }],
    subjects: [
      { id: 1, area: '학교지정', category: '국어', type: '공통과목', name: '문학', note: '', credit: 4, sems: [0, 0, 4, 0, 0, 0] },
      { id: 2, area: '학생선택', group: '2-1 A그룹', category: '사회(역사/도덕 포함)', type: '일반선택', name: '세계사', note: '', credit: 4, sems: [0, 0, 0, 0, 0, 0], classes: 3 },
    ],
  }));
  const data = tf.openYear(dir, 2027);
  data.teachers.push({ id: 'a', name: '사회 1', category: '사회(역사/도덕 포함)' });
  data.terms[1].takes = { '2:세계사': { a: 3 } };
  const built = tf.buildInput(dir, data, 1);
  const world = built.subjects.find((s) => s.name === '세계사');
  assert.deepEqual([world.planned, world.sections.length, world.hours, world.category], [3, 0, 4, '사회(역사/도덕 포함)']);
  assert.ok(!built.problems.some((p) => p.includes('세계사')), built.problems.join(' / '));
  assert.ok(!built.input.lessons.some((l) => l.name.includes('세계사'))); // 분반이 생기기 전에는 수업을 만들지 않는다
});

test('이동반 강의실: 같은 시간·같은 과목 분반은 다른 교실, 피할 수 없으면 경고', () => {
  const { classrooms } = require('../lib/timetable-blocks');
  const grade = (classes, blocks) => ({ grade: 3, classes,
    subjects: [{ fixed: false, sections: ['3:s1', '3:s2'], labels: { '3:s1': '독서와 작문 1반 (A)', '3:s2': '독서와 작문 2반 (B)' } },
      { fixed: false, sections: ['3:s3'], labels: { '3:s3': '경제 1반 (A)' } }], blocks });
  const ok = classrooms([grade(['3-1', '3-2', '3-3'], [{ name: '3학년 A타임', parts: [['3:s1', '3:s3']] }, { name: '3학년 B타임', parts: [['3:s2']] }])]);
  assert.deepEqual(ok.warnings, []);
  assert.notEqual(ok.room.get('3:s1'), ok.room.get('3:s2')); // 같은 과목은 다른 교실
  assert.notEqual(ok.room.get('3:s1'), ok.room.get('3:s3')); // 같은 시간은 다른 교실
  const one = classrooms([grade(['3-1'], [{ name: '3학년 A타임', parts: [['3:s1']] }, { name: '3학년 B타임', parts: [['3:s2']] }])]);
  assert.equal(one.room.get('3:s1'), '3-1');
  assert.equal(one.room.get('3:s2'), '3-1');
  assert.match(one.warnings[0], /독서와 작문 \d반이\(가\) 독서와 작문 \d반과\(와\) 같은 강의실\(3-1\)을 써요/);
  const full = classrooms([grade(['3-1'], [{ name: '3학년 A타임', parts: [['3:s1', '3:s3']] }])]);
  assert.match(full.warnings[0], /3학년 A타임에 분반이 교실\(1개\)보다 많아 .+의 강의실을 정하지 못했어요/);
});

test('교차 과목: 듣는 반에만 원래 시수. 기본은 앞반·뒷반, 2학기는 서로 바뀌고, 정한 반은 짝 과목과 다음 학기에 나머지로', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-cross-'));
  const sub = (id, name) => ({ id, area: '학교지정', group: null, category: '예술', type: '일반선택', kind: '', name, note: '교차', credit: 3, sems: [3, 3, 0, 0, 0, 0] });
  fs.writeFileSync(path.join(dir, '2035학년도_입학_편제표.gyojeom'), JSON.stringify({ format: 'gyojeom-curriculum', version: 1, entry_year: 2035, classes: 5, cca: [], groups: [], subjects: [sub(1, '음악'), sub(2, '미술')] }));
  const of = (term, cross) => Object.fromEntries(tf.gather(dir, 2035, term, [5, 0, 0], undefined, cross).grades[0].subjects.map((s) => [s.name, [s.hours, s.sections.join()]]));
  assert.deepEqual(of(1), { 음악: [3, '1-1,1-2,1-3'], 미술: [3, '1-4,1-5'] });
  assert.deepEqual(of(2), { 음악: [3, '1-4,1-5'], 미술: [3, '1-1,1-2,1-3'] });
  const cross = { '1:미술': ['1-1', '1-3'] }; // 1학기 미술은 1·3반
  assert.deepEqual(of(1, cross), { 음악: [3, '1-2,1-4,1-5'], 미술: [3, '1-1,1-3'] });
  assert.deepEqual(of(2, cross), { 음악: [3, '1-1,1-3'], 미술: [3, '1-2,1-4,1-5'] });
});

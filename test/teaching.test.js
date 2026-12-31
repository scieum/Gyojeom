const test = require('node:test');
const assert = require('node:assert/strict');
const { assign } = require('../lib/teaching');

const classes = Array.from({ length: 8 }, (_, i) => '2-' + (i + 1));
const teachers = [
  { id: 'lee', name: '이○○', dept: '수학' }, { id: 'choi', name: '최○○', dept: '수학' },
  { id: 'kim', name: '김○○', dept: '국어' }, { id: 'seo', name: '서○○', dept: '정보' },
];
const owners = (r, subject) => Object.fromEntries(r.sections.filter((x) => x.subject === subject).map((x) => [x.section, x.teacher]));

test('고정반: 담임이 자기 반을 먼저 맡고 나머지는 앞에서부터 이어 붙인다', () => {
  const r = assign({
    teachers,
    homerooms: { '2-3': 'lee', '2-6': 'choi' },
    subjects: [{ id: 'math', name: '대수', dept: '수학', fixed: true, sections: classes, takes: { lee: 4, choi: 4 } }],
  });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(owners(r, 'math'), {
    '2-1': 'lee', '2-2': 'lee', '2-3': 'lee', '2-4': 'lee',
    '2-5': 'choi', '2-6': 'choi', '2-7': 'choi', '2-8': 'choi',
  });
});

test('담임 반 수업 없음·담당교과 다름·남은 분반을 쉬운 말로 알린다', () => {
  const r = assign({
    teachers,
    homerooms: { '2-1': 'kim', '2-8': 'seo' },
    subjects: [
      { id: 'kor', name: '문학', dept: '국어', fixed: true, sections: classes, takes: { kim: 7 } },
      { id: 'math', name: '대수', dept: '수학', fixed: true, sections: classes, takes: { lee: 8, kim: 1 } },
    ],
  });
  assert.equal(owners(r, 'kor')['2-1'], 'kim');
  assert.equal(owners(r, 'math')['2-1'], 'lee');
  assert.deepEqual(r.problems, [
    '문학 1개 분반은 맡을 교사가 없어요.',
    '김○○ 교사는 국어 담당이라 대수를 맡을 수 없어요.',
    '2-8반 담임 서○○ 교사가 2-8반 수업을 맡지 않아요. 2-8반 과목을 하나 이상 맡겨 주세요.',
  ]);
});

test('이동반(고정반 아님)은 담임 반을 따로 챙기지 않는다', () => {
  const r = assign({
    teachers,
    homerooms: { '2-2': 'choi' },
    subjects: [{ id: 'geo', name: '기하', dept: '수학', sections: ['D1', 'D2'], takes: { lee: 1, choi: 1 } }],
  });
  assert.deepEqual(owners(r, 'geo'), { D1: 'lee', D2: 'choi' });
  assert.match(r.problems[0], /2-2반 담임 최○○/);
});

test('교사 수로 자동 채우기: 분반 수는 그대로, 교사끼리 시수 차이는 분반 하나 시수 이하', () => {
  const { autoFill } = require('../lib/teaching');
  const subs = [{ id: '1:통합사회2', hours: 4, count: 8 }, { id: '1:한국사2', hours: 3, count: 8 }, { id: '2:세계사', hours: 4, count: 4 }, { id: '3:사회와 문화', hours: 4, count: 3 }];
  const takes = autoFill(['a', 'b', 'c'], subs);
  for (const s of subs) assert.equal(Object.values(takes[s.id]).reduce((x, y) => x + y, 0), s.count);
  const load = { a: 0, b: 0, c: 0 };
  for (const s of subs) for (const [t, n] of Object.entries(takes[s.id])) load[t] += n * s.hours;
  assert.deepEqual(load, { a: 29, b: 29, c: 26 });
  assert.deepEqual(autoFill(['a'], [{ id: 'x', hours: 2, count: 0 }]), { x: {} });
});

test('세부 전공: 전공 과목은 그 전공 교사가 먼저 맡고, 넘치면 다른 교사에게. 분반 수와 시수 균형은 그대로', () => {
  const { autoFill } = require('../lib/teaching');
  const { majorOf } = require('../lib/teacher-hours');
  const cat = '사회(역사/도덕 포함)';
  const subs = [['1:통합사회2', 4, 8], ['1:한국사2', 3, 8], ['2:세계사', 4, 4], ['2:사회와 문화', 4, 3], ['2:윤리와 사상', 4, 2], ['2:한국지리 탐구', 4, 2]]
    .map(([id, hours, count]) => ({ id, hours, count, major: majorOf(cat, id.slice(2)) }));
  assert.deepEqual(subs.map((s) => s.major), [null, '역사', '역사', '일반사회', '윤리', '지리']);
  assert.equal(majorOf('과학', '역학과 에너지'), '물리학');
  assert.equal(majorOf('국어', '문학'), null);
  const majors = { kim: '일반사회', lee: '윤리', park: '지리', choi: '역사' };
  const takes = autoFill(Object.keys(majors), subs, majors);
  for (const s of subs) assert.equal(Object.values(takes[s.id]).reduce((x, y) => x + y, 0), s.count);
  assert.deepEqual(takes['2:세계사'], { choi: 4 });
  assert.deepEqual(takes['2:사회와 문화'], { kim: 3 });
  assert.deepEqual(takes['2:윤리와 사상'], { lee: 2 });
  assert.deepEqual(takes['2:한국지리 탐구'], { park: 2 });
  assert.equal(takes['1:한국사2'].choi, 3); // 평균 시수(25)까지만 맡고 나머지 한국사는 다른 교사에게
  const load = Object.fromEntries(Object.keys(majors).map((t) => [t, subs.reduce((a, s) => a + (takes[s.id][t] ?? 0) * s.hours, 0)]));
  assert.ok(Math.max(...Object.values(load)) - Math.min(...Object.values(load)) <= 4, JSON.stringify(load));
});

test('세부 전공을 아무도 안 정하면 자동 채우기 결과는 예전과 같다', () => {
  const { autoFill } = require('../lib/teaching');
  const subs = [{ id: '1:통합사회2', hours: 4, count: 8 }, { id: '1:한국사2', hours: 3, count: 8, major: '역사' }, { id: '2:세계사', hours: 4, count: 4, major: '역사' }, { id: '3:사회와 문화', hours: 4, count: 3, major: '일반사회' }];
  assert.deepEqual(autoFill(['a', 'b', 'c'], subs, {}), autoFill(['a', 'b', 'c'], subs.map(({ major, ...s }) => s)));
});

test('자동 배분은 같은 교시의 이동반 중복을 피하고 겹치지 않는 반 타임은 재사용한다', () => {
  const { autoFill } = require('../lib/teaching');
  const ids = ['a', 'b'];
  const subjects = ['x', 'y', 'z', 'w'].map(id => ({ id, hours: 1, count: 1 }));
  const g = { subjects: subjects.map(s => ({ key: s.id, sections: [s.id] })),
    blocks: [{ parts: [['x', 'z'], ['y', 'w']] }] };
  const takes = autoFill(ids, subjects, {}, [g]);
  assert.deepEqual(takes, { x: { a: 1 }, y: { b: 1 }, z: { b: 1 }, w: { a: 1 } });
  assert.deepEqual(autoFill(['a'], subjects, {}, [g]), { x: { a: 1 }, y: { a: 1 }, z: { a: 1 }, w: { a: 1 } });
});

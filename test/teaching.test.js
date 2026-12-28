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

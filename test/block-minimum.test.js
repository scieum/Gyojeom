const test = require('node:test');
const assert = require('node:assert/strict');
const schedule = require('../lib/schedule');
const search = require('../lib/block-search');

function fixture(total, blocks = 6) {
  const group = '1학기 [택6]';
  const subject = Array.from({length: 13}, (_,i) => ({id: i+1, name: '과목'+i, group}));
  const section = Array.from({length: total}, (_,i) => ({
    id: i+1, subject_id: i%13+1, index: Math.floor(i/13)+1, block: null,
  }));
  const enrollment = Array.from({length: 30}, (_,i) =>
    Array.from({length: 6}, (_,j) => ({student_no: String(i), subject_id: (i+j)%13+1}))).flat();
  return {subject, section, enrollment, block_group: [{group, blocks}], assignment: []};
}

function counts(doc) {
  return schedule.blocksSummary(doc).groups[0].blocks.map(b => b.sections.length);
}

test('고정반 8개와 6타임에 48분반이면 타임별로 정확히 8개, 고정한 위치 유지', () => {
  const doc = fixture(48);
  for (const x of doc.section.slice(0,8)) Object.assign(x,{pinned:true,block:1});
  schedule.placeBlocks(doc,false,8);
  assert.deepEqual(counts(doc),[8,8,8,8,8,8]);
  assert.ok(doc.section.slice(0,8).every(x=>x.block===1));
});

test('55분반 반복 편성에서도 최소 8개를 지키고 원본은 바꾸지 않는다', () => {
  const doc = fixture(55);
  const result = search(doc,30,()=>{},8);
  assert.ok(counts({...doc,section:result.section}).every(n=>n>=8));
  assert.equal(result.section.length,55);
  assert.ok(doc.section.every(x=>x.block===null));
});

test('분반 부족과 수동 고정에 따른 불가능을 구분한다', () => {
  assert.throws(()=>schedule.placeBlocks(fixture(47),false,8),/최소 48분반.*1분반이 부족/);
  const doc = fixture(48);
  for (const x of doc.section.slice(0,9)) Object.assign(x,{pinned:true,block:1});
  assert.throws(()=>search(doc,2,()=>{},8),/손으로 고정한 분반/);
});

test('학점이 맞는 분반을 연쇄 이동하고 불가능한 타임에는 억지로 넣지 않는다', () => {
  const doc = fixture(3,3);
  doc.enrollment=[];
  const group=doc.block_group[0];
  group.layout=[{width:3},{width:2},{width:1}];
  group.credits=doc.subject.map((s,i)=>[s.name,i+1]);
  schedule.placeBlocks(doc,false,1);
  assert.deepEqual(doc.section.map(x=>x.block),[3,2,1]);
  group.credits[0][1]=2;
  assert.throws(()=>schedule.placeBlocks(doc,false,1),/C타임/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {choices,apply} = require('../lib/manual-assign');
const fixture = require('../scripts/manual-fixture.cjs');
const preview = doc => choices(doc,'20101',1)[0].changes.map(c=>c.options[0]);

test('미배정 학생을 빈 분반에 직접 넣으면 재확인 표시를 지우고 기록한다',()=>{
  const doc=fixture();
  apply(doc,'20101',1,12,[]);
  assert.deepEqual(doc.assignment[0],{student_no:'20101',subject_id:1,section_id:12,manual:true});
  assert.equal(doc.move_log[0].from,'미배정');
});
test('시간이 겹치고 만석이면 두 이동을 모두 선택해야 배정한다',()=>{
  const doc=fixture(),before=structuredClone(doc);
  const moves=preview(doc);
  assert.deepEqual(moves.map(m=>m.to),[22,12]);
  assert.throws(()=>apply(doc,'20101',1,11,moves.slice(1)));
  assert.deepEqual(doc,before);
  apply(doc,'20101',1,11,moves);
  assert.deepEqual(doc.assignment.map(a=>a.section_id),[11,22,12]);
  assert.equal(doc.move_log.length,3);
  assert.ok(doc.assignment.every(a=>a.manual));
});
test('새로 찬 자리, 다른 학생으로 바꾼 요청, 확정된 작업은 모두 원본을 지킨다',()=>{
  for(const change of [(d,m)=>{m[1].no='20101'},d=>{d.section[1].max_size=0},d=>{d.work.confirmed_at='2026-12-29'}]){
    const doc=fixture(),moves=preview(doc);
    change(doc,moves);
    const before=structuredClone(doc);
    assert.throws(()=>apply(doc,'20101',1,11,moves));
    assert.deepEqual(doc,before);
  }
});
test('시간 미정인 분반은 배정하지 않고, 서로 다른 반 타임 앞뒤는 겹치지 않는다',()=>{
  const doc=fixture();
  doc.section[1].block=null;
  assert.throws(()=>apply(doc,'20101',1,12,[]));
  doc.section[0].half=1; doc.section[2].half=2;
  doc.section[0].max_size=2;
  apply(doc,'20101',1,11,[]);
  assert.equal(doc.assignment[0].section_id,11);
});

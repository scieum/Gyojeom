const test=require('node:test');
const assert=require('node:assert/strict');
const tt=require('../lib/timetable');
const plans=require('../lib/timetable-plans');

function example(){
  return {periods:[5,5,5,5,5],teachers:[{id:'x',name:'과학'},{id:'y',name:'영어'}],
    lessons:[{id:'a',name:'A타임',teachers:['x'],groups:['1','2'],hours:4},
      {id:'b',name:'영어',teachers:['y'],groups:['1'],hours:2,double:true},
      {id:'c',name:'과학',teachers:['x'],groups:['2'],hours:2}]};
}
test('창체로 부족한 시간과 가상 변경 결과를 보여 주고 원본을 보존',()=>{
  const input=example();
  input.lessons.length=1;
  input.teachers[0].offDays=[0,1,3,4];
  input.teachers[0].off=[{day:2,period:4}];
  input.fixed=[{day:2,period:3,name:'창체'}];
  const before=structuredClone(input);
  const result=plans.diagnose(input,[],tt.solve(input).hard);
  assert.match(result,/1교시 부족/);
  assert.match(result,/수 4교시 창체/);
  assert.match(result,/전체 배치 확인/);
  assert.deepEqual(input,before);
});
test('연강 잠금은 전체 재계산, 이동, 역방향 교환 모두에서 유지',()=>{
  const input=example(),r=tt.solve(input);
  const pin=plans.groups(input,r.placed).find(p=>p.lesson==='b');
  assert.equal(pin.len,2);
  const locks=[pin];
  const next=tt.solve(input,{locks,seed:15});
  assert.deepEqual(next.hard,[]);
  assert.deepEqual(next.placed.slice(4,6),r.placed.slice(4,6));
  assert.equal(tt.solve(input,{locks,replay:r.placed,from:r.placed[5]}),null);
  input.fixed=[{day:pin.day,period:pin.period+1,name:'창체'}];
  assert.match(tt.solve(input,{locks}).hard.join(),/잠금/);
  input.fixed=[];
  input.lessons[1].double=false;
  const placed=tt.solve(input).placed;
  const locked=plans.groups(input,placed)[0];
  assert.equal(tt.solve(input,{locks:[locked],replay:placed,from:placed[4],to:placed[0]}),null);
});
test('세 후보 모두 잠금과 다른 학급 유지, 시수와 연강 보존, 중복 제거',()=>{
  const input=example(),r=tt.solve(input);
  const pin=plans.groups(input,r.placed)[0];
  const locks=plans.scoped(input,r,[pin],{kind:'class',id:'1'});
  const {variants}=plans.compare(input,locks,r.placed,80);
  assert.equal(variants.length,3);
  for(const v of variants){
    assert.deepEqual(v.placed[0],r.placed[0]);
    assert.deepEqual(v.placed.slice(-2),r.placed.slice(-2));
    assert.deepEqual(tt.solve(input,{locks,replay:v.placed}).hard,[]);
    assert.equal(v.placed.length,8);
    assert.equal(v.placed[4].period+1,v.placed[5].period);
  }
  assert.equal(plans.compare(input,plans.groups(input,r.placed),r.placed,80).variants.length,1);
});
test('교사 범위 밖 수업은 그대로 두며 임의 변경안은 거절',()=>{
  const input=example(),r=tt.solve(input);
  const locks=plans.scoped(input,r,[],{kind:'teacher',id:'y'});
  assert.equal(locks.length,6);
  const fake=structuredClone(r.placed);
  fake[0].day=(fake[0].day+1)%5;
  assert.equal(tt.solve(input,{locks,replay:fake}),null);
  assert.equal(tt.solve(input,{locks,replay:fake.slice(1)}),null);
});

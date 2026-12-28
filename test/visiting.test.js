const test=require('node:test');
const assert=require('node:assert/strict');
const {solve}=require('../lib/timetable');
function example(){
  return {periods:[7,7,7,7,7],teachers:[
    {id:'v',name:'출강',offDays:[0,1,3,4],off:[0,5,6].map(period=>({day:2,period}))},
    {id:'f',name:'전임'}],
    lessons:[{id:'a',name:'3학년 A타임',hours:4,groups:['3-1','3-2'],teachers:['v','f']}]};
}
test('수요일 2~5교시 출강 교사가 있는 타임은 네 교시 모두 함께 배치',()=>{
  const input=example(),r=solve(input);
  assert.deepEqual(r.hard,[]);assert.deepEqual(r.soft,[]);
  assert.deepEqual(r.placed.map(x=>x.day*10+x.period).sort(),[21,22,23,24]);
  input.fixed=[{day:2,period:2,name:'창체',groups:['3-2']}];
  assert.match(solve(input).hard.join(),/A타임.*1교시 부족/);
  input.teachers[1].offDays=[0,2,3,4];
  assert.match(solve(input).hard.join(),/4교시 부족/);
});
test('같은 강사의 두 수업이 함께 쓸 수 있는 세 칸을 중복 계산하지 않음',()=>{
  const input=example();
  input.lessons=['a','b'].map(id=>({id,name:id,teachers:['v'],groups:[id],hours:2}));
  input.fixed=[{day:2,period:1}];
  assert.match(solve(input).hard.join(),/출강 교사.*1교시 부족/);
  input.lessons[0].double=true;
  input.fixed=[{day:2,period:2},{day:2,period:4}];
  assert.match(solve(input).hard.join(),/연강/);
});
test('2+2의 한 구간만 출강 교사 담당',()=>{
  const input=example();
  input.lessons=['v','f'].map(id=>({...input.lessons[0],id,hours:2,blockKey:'a',teachers:[id]}));
  const r=solve(input,{iterations:500});
  assert.equal(r.placed.filter(x=>x.day===2&&x.lesson==='v').length,2);
  assert.equal(r.placed.filter(x=>x.day!==2&&x.lesson==='f').length,2);
});
test('타임 전체 이동과 맞교환을 검증하고 역방향 출강 위반을 차단',()=>{
  const input=example();
  input.lessons[0].hours=1;
  input.lessons.push({id:'b',name:'체육',groups:['3-1'],teachers:['f'],hours:1});
  const from={lesson:'a',day:2,period:1},b={lesson:'b',day:2,period:2};
  const replay=[from,b];
  const {options}=solve(input,{replay,from});
  assert.equal(options.length,3);
  assert.deepEqual(options[0].swap,['체육']);
  assert.deepEqual(solve(input,{replay,from,to:b}).placed,[{...from,period:2},{...b,period:1}]);
  assert.equal(solve(input,{replay,from,to:{day:1,period:1}}),null);
  const other={...b,day:1};
  assert.equal(solve(input,{replay:[from,other],from:other,to:from}),null);
});
test('연강 두 번째 교시를 선택해도 두 칸씩 이동하고 특별실 충돌 제외',()=>{
  const input=example();
  input.rooms={lab:1};
  Object.assign(input.lessons[0],{hours:2,double:true,room:'lab'});
  input.lessons.push({id:'b',name:'실험',teachers:[],hours:1,room:'lab',groups:['2-1']});
  const replay=[{lesson:'a',day:2,period:1},{lesson:'a',day:2,period:2},{lesson:'b',day:2,period:4}];
  assert.deepEqual(solve(input,{replay,from:replay[1]}).options,[]);
  replay[2].day=1;
  assert.deepEqual(solve(input,{replay,from:replay[1],to:{day:2,period:3}}).placed.map(x=>x.period),[3,4,4]);
});

test('외부 출강과 이동은 본교 시간표에서 비우고 교사 시간표에 구분 표시',()=>{
  const input=example();
  input.teachers[0].away=[{day:2,period:1,kind:'travel',term:1},{day:2,period:2,kind:'teach',term:1}];
  assert.match(solve(input).hard.join(),/2교시 부족/);
  input.lessons[0].hours=2;
  const r=solve(input);
  input.teachers[0].standard=2;
  const load=require('../lib/timetable').load(input)[0];
  assert.equal(load.total,3);
  assert.equal(load.over,1);
  const ex=require('../lib/timetable-export');
  assert.deepEqual(ex.teacherGrid(input,r,'v')[2].slice(1,3),['이동','타교 출강']);
  assert.deepEqual(ex.summary(input,r)[1].slice(16,18),['이동','타교 출강']);
  const from=r.placed[0];
  assert.equal(solve(input,{replay:r.placed,from,to:{day:2,period:1}}),null);
  const {applyPatch}=require('../lib/timetable-task');
  const data=require('../lib/timetable-file').newYear(2027);
  const t=input.teachers[0];
  assert.deepEqual(applyPatch(data,1,{teachers:[t]}),[]);
  assert.ok(applyPatch(data,1,{teachers:[{...t,away:[...t.away,t.away[0]]}]}).length);
});

test('타교 출강 앞뒤 한 교시 자동 확보 · 일과 경계, 겹침, 수동 칸, 학기 구분',()=>{
  const {termTeacher}=require('../lib/timetable-file');
  const periods=[7,7,5,7,7];
  const teach=period=>({term:1,day:2,period,kind:'teach'});
  const travel=period=>({...teach(period),kind:'travel'});
  const slots=away=>termTeacher({away},1,periods).away;
  assert.deepEqual(slots([teach(2)]),[teach(2),travel(1),travel(3)]);
  assert.deepEqual(slots([teach(1),teach(2)]),[teach(1),teach(2),travel(0),travel(3)]);
  assert.deepEqual(slots([teach(0),teach(4)]),[teach(0),teach(4),travel(1),travel(3)]);
  assert.deepEqual(slots([teach(1),teach(3)]),[teach(1),teach(3),travel(0),travel(2),travel(4)]);
  const t={away:[teach(2),travel(1)],manualTravelTerms:[2]};
  assert.deepEqual(termTeacher(t,1,periods).away,[teach(2),travel(1),travel(3)]);
  assert.deepEqual(termTeacher(t,2,periods).away,[]);
  assert.deepEqual(termTeacher({...t,manualTravelTerms:[1]},1,periods).away,[teach(2),travel(1)]);
  assert.deepEqual(t.away,[teach(2),travel(1)]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const check = require('../lib/arts-check');
const tf = require('../lib/timetable-file');
const {applyPatch} = require('../lib/timetable-task');
const timetable = require('../lib/timetable');

function arts(){
  const student = ['01','02'].map(student_no=>({student_no,name:'예시'+student_no}));
  const block_group = [0,1].map(sem=>({group:sem+'조',mobile:{sem,sources:[],required:
    (sem?['미술과 매체','음악과 미디어']:['음악','미술']).map((name,side)=>({id:sem*2+side+1,name,side}))}}));
  const section = [1,2,3,4].map(id=>({id,subject_id:id}));
  const assignment = section.map(s=>({student_no:s.id%2?'01':'02',subject_id:s.id,section_id:s.id}));
  return {student,block_group,section,assignment,subject:[],enrollment:[]};
}
test('과목 순서와 이름이 바뀌어도 학생별 분반을 검사하고 원본은 유지한다',()=>{
  const d=arts(), before=structuredClone(d), r=check(d,[2]);
  assert.deepEqual([r.musicFirst,r.artFirst,r.pending,r.issues],[1,1,[2],[]]);
  assert.deepEqual(d,before);
  // 과목별 인원은 같아도 같은 학생이 두 번 듣는 경우
  d.assignment[2].student_no='02';d.assignment[3].student_no='01';
  assert.equal(check(d).same,2);
});
test('중복, 배정 누락, 과목과 다른 분반, 명단 오류, 자료 부족을 통과시키지 않는다',()=>{
  const d=arts();
  d.assignment.push({...d.assignment[0]});
  d.assignment[1].section_id=1;
  const r=check(d);
  assert.deepEqual([r.missing,r.duplicate,r.issues.length],[1,1,2]);
  d.assignment=d.assignment.slice(1,4);
  assert.equal(check(d).missing,2);
  d.assignment.pop();d.assignment.pop();
  assert.ok(check(d).wait);
  assert.ok(check({...arts(),student:[]}).wait);
  const bad=arts();bad.student.push({...bad.student[0]});
  assert.ok(check(bad).wait);
});

function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-shared-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'2027학년도_입학_편제표.gyojeom'),JSON.stringify({
    format:'gyojeom-curriculum',version:1,entry_year:2027,classes:8,cca:[],groups:[],
    subjects:[{id:1,type:'일반선택',area:'학교지정',category:'국어',name:'공통국어1',note:'',credit:4,sems:[4,0,0,0,0,0]}]
  }));
  const d=tf.newYear(2027),key='1:공통국어1';
  d.teachers=['a','b','c'].map(id=>({id,name:id,category:'국어'}));
  d.homerooms={'1-1':'b'};
  d.terms[1].takes[key]={a:8,b:8};
  const grades=()=>tf.gather(dir,2027,1).grades;
  const sections=grades()[0].classes;
  const set=(hours,list=sections)=>applyPatch(d,1,{sharedHours:{key,hours,sections:list}},grades);
  return {d,key,set,grades,build:()=>tf.buildInput(dir,d,1)};
}
test('8개 반의 2+1+1, 2+2 시수와 시간표, 자동 채우기, 기존 분반 수 복귀',t=>{
  const {d,key,set,grades,build}=setup(t);
  assert.ok(build().problems.some(p=>p.includes('16개')));
  for(const hours of [{a:2,b:1,c:1},{a:2,b:2}]){
    assert.deepEqual(set(hours),[]);
    assert.deepEqual(applyPatch(d,1,{autoFill:{ids:['a','b','c'],subjects:[{id:key,hours:4,count:8}]}},grades),[]);
    const {input,problems}=build();
    assert.deepEqual(problems,[]);
    assert.deepEqual(timetable.load(input).map(t=>t.hours),[16,hours.b*8,(hours.c||0)*8]);
    const result=timetable.solve(input,{seed:1});
    assert.deepEqual(result.hard,[]);
    assert.equal(result.placed.length,32);
    for(const cls of grades()[0].classes){
      const lessons=input.lessons.filter(x=>x.groups.includes(cls));
      assert.deepEqual(Object.fromEntries(lessons.map(l=>[l.teachers[0],l.hours])),hours);
    }
    assert.deepEqual(d.terms[2],{takes:{},result:null});
  }
  assert.deepEqual(set(null),[]);
  assert.deepEqual(d.terms[1].allocations,{});
  assert.deepEqual(d.terms[1].takes[key],{a:8,b:8});
});
test('부족·초과·소수·잘못된 교사와 변경된 반 목록은 저장 전 차단',t=>{
  const {d,set}=setup(t), before=structuredClone(d);
  for(const h of [{a:2,b:1},{a:2,b:3},{a:1.5,b:2.5},{a:4},{a:2,z:2}])assert.ok(set(h).length);
  assert.ok(set({a:2,b:2},['1-1']).length);
  assert.deepEqual(d,before);
});

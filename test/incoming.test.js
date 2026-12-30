const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../lib/curriculum');
const {forecast}=require('../lib/credit-forecast');
const {studentCredits}=require('../lib/credits');
const {validate,parseRows}=require('../lib/incoming');
const no='20101',studentName='가상 학생';
const doc=()=>({student:[{student_no:no,name:studentName}],subject:[],enrollment:[],work:{grade:2},joint:[]});
const school=(name,category,credit,sem)=>({name,category,credit,note:'',sems:Array.from({length:6},(_,i)=>sem===i?credit:0),area:'학교지정',type:'공통과목'});
const record=()=>({no,studentName,school:'예시고',grade:2,term:1,curriculum:'2022 개정',cca:6,rows:[],note:''});
const joint=(category,credit)=>({student_no:no,category,credit,subject:'추가 '+category});
test('공동교육과정 국영수와 비국영수, 홀수 학점과 이전 교육과정',()=>{
  const cur=C.emptyCurriculum(2025),d=doc();
  cur.subjects=[school('국어','국어',81,0),school('과학','과학',93,1)];
  for(const [courses,expected] of [[[],[174,81,81,false]],[[joint('과학',2)],[176,81,82,false]],[[joint('영어',2)],[176,83,82,true]],[[joint('영어',2),joint('과학',1)],[177,83,82,true]],[[joint('영어',2),joint('과학',2)],[178,83,83,false]]]){
    d.joint=courses;const r=studentCredits(d,cur).rows[0];
    assert.deepEqual([r.total,r.kme,r.limit,r.over],expected);
    assert.deepEqual(r.before,{total:174,kme:81,limit:81});
  }
  assert.equal(C.kmeLimit(C.standardsOf(cur),178,2024),81);
});
test('전입 이전 미이수 공통과목, 과목 연결, 이수 확인과 중복 방지',()=>{
  const cur=C.emptyCurriculum(2025),r=record(),d=doc();
  cur.subjects=[school('공통국어1','국어',4,0),school('공통국어2','국어',4,2)];
  let f=forecast(d,cur,r).forecast;
  assert.deepEqual(f.missed.map(x=>x.name),['공통국어1']);
  assert.equal(f.breakdown[0].now,8);assert.equal(f.breakdown[0].gap,4);
  r.rows=parseRows([['1','1','국어','전적교 국어','4','인정','공통국어1']]);
  r.done=[f.controls[0].id];f=forecast(d,cur,validate(d,cur,r)).forecast;
  assert.equal(f.missed.length,0);assert.equal(f.breakdown[0].now,0);
  r.rows.push({...r.rows[0]});assert.throws(()=>validate(d,cur,r),/중복/);
  r.rows.pop();r.rows[0].status='검토 중';assert.equal(forecast(d,cur,r).forecast.possible,null);
});
test('같은 묶음에서 하나만 고를 수 있을 때 두 교과군을 동시에 채우지 않는다',()=>{
  const cur=C.emptyCurriculum(2025),r=record(),d=doc();
  cur.standards=C.standardsOf(cur);
  for(const a of C.areasOf())cur.standards.required[a]=['국어','영어','수학'].includes(a)?4:0;
  cur.groups=[{name:'택1',min:1,max:1,sem:3,credits:4}];
  cur.subjects=[school('공통국어1','국어',4,2),...['수학','영어'].map(category=>({name:category+' 선택',category,area:'선택',group:'택1',type:'일반선택',credit:4,classes:1}))];
  let f=forecast(d,cur,r).forecast;
  assert.equal(f.selected.length,1);assert.equal(f.requiredPossible,false);
  d.joint=[joint('영어',4)];f=forecast(d,cur,r).forecast;
  assert.equal(f.requiredPossible,true);assert.equal(f.selected[0].name,'수학 선택');assert.equal(f.possible,false);
  d.subject=[{id:1,name:'영어 선택'}];d.enrollment=[{student_no:no,subject_id:1}];d.joint[0].subject='영어 선택';
  f=forecast(d,cur,r).forecast;assert.equal(f.selected.length,0);assert.equal(f.finalTotal,8);
});

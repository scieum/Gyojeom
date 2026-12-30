const test=require('node:test');
const assert=require('node:assert/strict');
const summary=require('../lib/semester-summary');
const {emptyCurriculum}=require('../lib/curriculum');
function setup(){
  const cur=emptyCurriculum(2025);
  cur.groups=[{name:'가',sem:2,credits:3},{name:'나',sem:3,credits:2}];
  cur.subjects=cur.groups.map((g,i)=>({name:'경제',id:i+1,group:g.name,area:'선택',credit:g.credits,classes:i+2,note:''}));
  const doc={work:{grade:2},student:[{student_no:'01'}],subject:[],enrollment:[],block_group:[],section:[],assignment:[],joint:[]};
  return {cur,doc};
}
test('수강신청 전 같은 이름도 해당 학년·학기 개설 예정 분반만 계산',()=>{
  const {cur,doc}=setup();
  const result=summary(doc,cur);
  assert.deepEqual(result.terms.map(t=>[t.count,t.rows[0].hours,t.hours]),[[2,3,6],[3,2,6]]);
  assert.ok(result.errors.length);
});
test('실제 분반 수 우선, 시수 미확인 과목 제외, 미완료 학기 표시',()=>{
  const {cur,doc}=setup();
  for(let i=1;i<=2;i++){
    const group=cur.groups[i-1].name;
    doc.subject.push({id:i,name:i===1?'경제':'세계사',semester:i,group});
    doc.block_group.push({group,blocks:1,pick:1});
    doc.enrollment.push({student_no:'01',subject_id:i});
    doc.section.push({id:i,index:1,subject_id:i,block:1});
  }
  doc.assignment.push({student_no:'01',subject_id:1,section_id:1});
  const r=summary(doc,cur);
  assert.equal(r.terms[0].hours,3);
  assert.equal(r.terms[1].unknown,1);
  assert.equal(r.terms[1].rows[0].total,null);
  assert.ok(r.errors.some(e=>e.includes('2학기')));
  doc.block_group[1].credits=[['세계사',4]];
  doc.assignment.push({student_no:'01',subject_id:2,section_id:2});
  const complete=summary(doc,cur);
  assert.equal(complete.terms[1].hours,4);
  assert.deepEqual(complete.errors,[]);
});

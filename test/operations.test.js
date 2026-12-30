const test=require('node:test');
const assert=require('node:assert/strict');
const op=require('../lib/operations');
const doc=()=>({
  work:{grade:2,school_year:2027,confirmed_at:'2027-01-01'},
  student:[1,2].map(i=>({student_no:'1010'+i,new_student_no:'2010'+i,new_class:1,new_number:i,name:'가상'+i})),
  subject:[1,2].map(id=>({id,name:'과목'+id,group:'A'})),
  block_group:[{group:'A',blocks:2}],joint:[],
  enrollment:[1,2].map(i=>({student_no:'1010'+i,subject_id:i})),
  assignment:[1,2].map(i=>({student_no:'1010'+i,subject_id:i,section_id:i})),
  section:[1,2].map(id=>({id,subject_id:id,block:id,index:1,max_size:1}))
});
test('재확정 후 이전 나이스 완료 상태와 삭제 분반 구분',()=>{
  const d=doc(),files=op.snapshot(d);
  d.work.neis_export={files,done:files.map(f=>f.name)};
  d.student.reverse();
  assert.equal(op.status(d).done.length,2);
  d.work.confirmed_at=null;assert.equal(op.status(d).done.length,0);
  d.work.confirmed_at='2027-01-02';d.assignment[1].section_id=null;d.section.pop();
  assert.equal(op.status(d).stale,true);
  assert.equal(op.changes(d)[0].reason,'분반 삭제');
  assert.deepEqual(op.changes(d)[0].affected,['20102']);
});
test('재조회 명단의 구학번·중복·초과·누락·다른 분반',()=>{
  const d=doc();
  d.section[1].subject_id=1;d.section[1].index=2;d.assignment[1].subject_id=1;
  assert.deepEqual(op.compare(d,1,[['20101','가상1']]),[]);
  assert.deepEqual(op.compare(d,1,[['10101','가상1'],['20101','가상1'],['20102',''],['99999','']]).map(r=>r[0]),['구학번','중복','다른 분반','추가 학생']);
  assert.deepEqual(op.compare(d,1,[['20101','오류']]).map(r=>r[0]),['이름 또는 학번 확인','누락']);
});
test('정원 1명 추가 모의 변경은 원본 보존',()=>{
  const d=doc();
  const plans=op.simulation(d,{no:'10101',from:1,to:2});
  assert.equal(plans[0].detail,'정원 1석 추가');
  assert.deepEqual(d,doc());
  d.assignment[0].manual=true;
  assert.throws(()=>op.simulation(d,{no:'10101',from:1,to:2}),/고정/);
});
test('학적 변동 기간과 완료 상태',()=>{
  const d=doc(),r={type:'위탁교육',start:'2027-03-01',end:'2027-02-28',no:'10101'};
  assert.throws(()=>op.record(d,r),/기간/);
  op.record(d,{...r,end:'2027-09-01'});
  op.record(d,{kind:'toggle',id:d.operations[0].id});
  assert.ok(d.operations[0].done);
  assert.equal(d.student.length,2);
});
test('교사별 연속 수업, 공강, 감독과 폐강·증설 비교',async()=>{
  const {workload,scenario}=await import('../src/operations.mjs');
  const v={data:{teachers:[{name:'가상',id:'t'}]},lessons:[{id:1,name:'수학 1-1',teachers:['t']}],periods:[4,4],result:{placed:[0,1,3].map(period=>({day:0,period,lesson:1}))}};
  assert.deepEqual(workload(v,[{teacher:'t'}])[0],{name:'가상',hours:3,subjects:1,run:1,first:1,last:1,gaps:1,days:[3,0],staff:1});
  v.result.stale=true;assert.deepEqual(workload(v,[]),[]);
  const d=doc(),rows=scenario({sections:d.section,enrollment:d.enrollment,assign:d.assignment},1,2,20,3);
  assert.match(rows[1][2],/1명/);assert.match(rows[2][1],/41석 · 9시수/);
});
test('학기 앞 공백을 중복 표기하지 않음',()=>{
  const data={students:[],subjects:[{id:1,group:'1 학기 A'}],enrollments:[]};
  assert.equal(require('../lib/annual-enroll').mergeSemester(doc(),data,1).subjects[0].group,'1 학기 A');
});
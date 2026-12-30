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
  const d=doc(),rows=scenario({sections:d.section,enrollment:d.enrollment,assign:d.assignment},1).rows(3,[{extra:2,cap:20,label:'증설안 1'}]);
  assert.match(rows[1][5],/1명/);assert.deepEqual(rows[2],['증설안 1','3개','41명','9시간','3실','0.3명']);
});
test('수강 변경은 검토 당시 배정에서만 적용하며 원본 학적 기록은 보존한다',()=>{
  const d=doc();d.work.confirmed_at=null;
  const original=structuredClone(d);
  const change={kind:'applyCourse',no:'10101',from:1,to:2,mode:'extra',section:2,revision:op.revision(d)};
  op.editCourse(d,change);
  assert.equal(d.enrollment[0].subject_id,2);
  assert.equal(d.section[1].max_size,2);
  assert.equal(d.versions[0].auto,false);
  assert.throws(()=>op.editCourse(d,change),/바뀌/);
  const undo={kind:'undoCourse',revision:op.revision(d),id:d.courseChange.id};
  d.operations=[{type:'학급 변경'}];
  op.editCourse(d,undo);
  assert.deepEqual(d.assignment,original.assignment);
  assert.deepEqual(d.enrollment,original.enrollment);
  assert.deepEqual(d.section,original.section);
  assert.equal(d.operations.length,1);
  assert.throws(()=>op.editCourse(d,undo));
});
test('확정 상태, 잠긴 모의안과 후속 편집 보호',()=>{
  const d=doc();
  const apply=()=>op.editCourse(d,{kind:'applyCourse',no:'10101',from:1,to:2,mode:'extra',section:2,revision:op.revision(d)});
  assert.throws(apply,/확정/);
  d.work.confirmed_at=null;
  d.flowDraft={sealedAt:1,sig:require('../lib/flow-store').signature(d)};
  assert.throws(apply,/확정/);
  delete d.flowDraft;apply();
  d.section[0].max_size=10;
  assert.throws(()=>op.editCourse(d,{kind:'undoCourse',id:d.courseChange.id,revision:op.revision(d)}),/후속/);
});
test('학번이 같은 학생의 이름 정정도 영향 명단에 포함한다',()=>{
  const d=doc();d.work.neis_export={files:op.snapshot(d),done:[]};
  d.student[0].name='가상 수정';
  assert.deepEqual(op.changes(d)[0].affected,['20101']);
});
test('여러 분반 대조에서 누락 파일과 중복 선택은 일치로 세지 않는다',async()=>{
  const d=doc(),names=op.snapshot(d).map(f=>f.name);
  const rows=await op.batch(d,[names[0],names[0],'다른 이름.xlsx']);
  assert.match(rows[0][1],/미확인 2개/);
  assert.ok(rows.some(r=>r.includes('중복 선택')));
  assert.ok(rows.some(r=>r.includes('대조 파일 없음')));
  assert.ok(rows.some(r=>r.includes('미연결 파일')));
});
test('학기 앞 공백을 중복 표기하지 않음',()=>{
  const data={students:[],subjects:[{id:1,group:'1 학기 A'}],enrollments:[]};
  assert.equal(require('../lib/annual-enroll').mergeSemester(doc(),data,1).subjects[0].group,'1 학기 A');
});
test('학급 변경은 새 반 마지막 번호 다음으로 명단에 반영하고 반영 전 버전을 남긴다',()=>{
  const d=doc();d.student.push({student_no:'10103',new_student_no:'20203',new_class:2,new_number:3,name:'가상3'});
  assert.throws(()=>op.record(d,{type:'학급 변경',no:'10101',start:'2027-03-02',cls:1},2),/같은 반/);
  assert.throws(()=>op.record(d,{type:'학급 변경',no:'10101',start:'2027-03-02',cls:3},2),/변경할 반/);
  op.record(d,{type:'학급 변경',no:'10101',start:'2027-03-02',end:'2027-12-31',cls:2},2);
  const s=d.student.find(x=>x.student_no==='10101');
  assert.deepEqual([s.new_class,s.new_number,s.new_student_no],[2,4,'20204']);
  assert.deepEqual([d.operations[0].from,d.operations[0].to,d.operations[0].end],['1반 1번','2반 4번','']);
  assert.equal(d.versions[0].stage,'학적 변동');
  const before=require('../lib/versions').docAt(d,d.versions[0].id).doc;
  assert.equal(before.student.find(x=>x.student_no==='10101').new_class,1);
  delete s.new_class;
  assert.throws(()=>op.record(d,{type:'학급 변경',no:'10101',start:'2027-03-02',cls:1},2),/진급반/);
});

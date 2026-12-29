const test=require('node:test');
const assert=require('node:assert/strict');
const {Workbook}=require('exceljs');
const {applyEnroll}=require('../lib/enroll');
const {applyPromote,matchPromote,parsePromoteSheet}=require('../lib/promote');
const {promoteBook,roster}=require('../lib/promotion');
const {findStudent}=require('../lib/student-ids');
const {fill}=require('../lib/promotion-neis');
const row=()=>({prev_no:'10101',name:'학생가',new_class:10,new_number:9});
const parsed=(no,name='학생가')=>({students:[{student_no:no,name}],subjects:[{id:1,group:'선택',name:'화학'}],enrollments:[{student_no:no,subject_id:1}]});
const doc=()=>({work:{grade:2},student:[],assignment:[],enrollment:[]});

test('구학번으로 수동 배정 후 신학번 재업로드 · 같은 분반과 수동 기록 유지',()=>{
  const d=doc();
  applyEnroll(d,parsed('1101'),'1.xlsx');
  d.section=[{id:3,subject_id:1,block:1}];
  d.assignment=[{...d.enrollment[0],section_id:3,manual:true}];
  applyPromote(d,[row()],'진급');
  assert.equal(d.student[0].new_student_no,'21009');
  applyEnroll(d,parsed('21009'),'2.xlsx');
  matchPromote(d);
  assert.equal(d.student[0].student_no,'1101');
  assert.deepEqual(d.assignment,[{student_no:'1101',subject_id:1,section_id:3,manual:true}]);
  for(const q of ['10101','1101','21009','학생가'])assert.equal(findStudent(d,q),d.student[0]);
  assert.equal(roster(d,{students:[{no:'10101',name:'학생가'}]}).list.length,1);
});
test('진급자료가 먼저인 경우와 신학번 수강신청이 먼저인 경우 모두 구학번 성적에 연결',()=>{
  for(const first of [true,false]){
    const d=doc();
    if(first)applyPromote(d,[row()],'진급');
    applyEnroll(d,parsed('21009'),'신청');
    if(!first)applyPromote(d,[row()],'진급');
    matchPromote(d);
    assert.equal(d.student[0].prev_no,'10101');
    assert.equal(d.student[0].new_student_no,'21009');
    assert.equal(d.work.promote_only.length,0);
    const list=roster(d,{students:[{no:'10101',name:'학생가',grade:2}]}).list;
    assert.equal(list.length,1);
    assert.deepEqual(list[0].choices,['선택 · 화학']);
  }
});
test('동명이인 자동 선택 금지 · 중복, 이름 불일치와 잘못된 신학번 거부',()=>{
  const d=doc();
  applyEnroll(d,parsed('10101'),'신청');
  for(const rows of [[row(),{...row(),prev_no:'10102'}],[{...row(),name:'다른이름'}],[{...row(),new_student_no:'20201'}]])
    assert.throws(()=>applyPromote(d,rows,'진급'),/중복|다릅니다/);
  assert.equal(d.promote_row,undefined);
  d.student.push({student_no:'10102',name:'학생가'});
  assert.throws(()=>findStudent(d,'학생가'),/여러 명/);
});
test('매크로 진급자료 B4:H4, J4:L4 및 구학번·신학번 열 이름 왕복',()=>{
  const rows=[{...row(),new_student_no:'21009'}];
  const ws=promoteBook(rows).worksheets[0];
  assert.equal(ws.getCell('B4').value,'학년');
  assert.equal(ws.getCell('J5').value,'10101');
  assert.equal(ws.getCell('K5').value,'학생가');
  assert.equal(ws.getCell('L5').value,'21009');
  ws.getCell('J4').value='구학번';
  ws.getCell('L4').value='신학번';
  assert.deepEqual(parsePromoteSheet(ws),rows);
});
test('나이스 사본 · 행 순서와 무관하게 대조하고 미일치 시 일부 행도 쓰지 않는다',()=>{
  const wb=new Workbook(),ws=wb.addWorksheet('반편성');
  ws.addRows([['구학번','성명','진급반 코드','진급번호','신학번','비고'],['10102','학생나','','','','보존'],['10101','오류']]);
  const rows=[{...row(),new_student_no:'21009'},{...row(),prev_no:'10102',name:'학생나',new_class:2,new_student_no:'20209'}];
  assert.throws(()=>fill(wb,rows,{2:'02',10:'10'}),/이름/);
  assert.equal(ws.getCell('C2').value,'');
  ws.getCell('B3').value='학생가';
  assert.throws(()=>fill(wb,rows,{2:'02',10:'02'}),/코드/);
  assert.equal(fill(wb,rows,{2:'02',10:'10'}),2);
  assert.deepEqual(ws.getRow(2).values.slice(3),['02',9,'20209','보존']);
});

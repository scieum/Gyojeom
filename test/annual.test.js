const test=require('node:test');
const assert=require('node:assert/strict');
const ExcelJS=require('exceljs');
const annual=require('../lib/annual');
const combined=require('../lib/annual-enroll');
const sample=require('../scripts/mixed-school.cjs');
const mobile=require('../lib/mobile');
const tf=require('../lib/timetable-file');
const os=require('node:os');
const fs=require('node:fs');
const path=require('node:path');

function fixture(){
  const a=sample.school({mode:'diverse'}),b=sample.school({sem:5,mode:'free'});
  const doc=structuredClone(a.doc);
  doc.student.forEach((s,i)=>s.new_class=i%8+1);
  const second=b.plan.update;
  second.mobile.sources=second.mobile.sources.map(x=>'후기 '+x);
  doc.subject.push(...b.doc.subject.map(x=>({...x,id:x.id+100,group:'후기 '+x.group})));
  doc.enrollment.push(...b.doc.enrollment.map(x=>({...x,subject_id:x.subject_id+100})));
  doc.section.push(...b.doc.section.map(x=>({...x,id:x.id+1000,subject_id:x.subject_id>=1000000?x.subject_id:x.subject_id+100})));
  doc.block_group.push(second);
  return {doc,updates:[a.plan.update,second]};
}
test('두 학기 선택이 달라도 201명 기준반, 원본, 음악·미술 교차, 정원과 시수 유지',()=>{
  const {doc,updates}=fixture(),before=structuredClone(doc);
  const {doc:out,summary}=annual.optimize(doc,updates);
  assert.deepEqual(doc,before);
  assert.deepEqual(out.student,doc.student);
  assert.deepEqual(out.enrollment,doc.enrollment);
  assert.equal(summary.switched,201);
  assert.equal(summary.rooms,201);
  assert(summary.terms.every(r=>r.times===29&&r.complete===201&&r.missingCaps===0));
  assert(summary.ready);
  const projected=mobile.view(out);
  for(const s of out.student){
    const ids=projected.enrollment.filter(e=>e.student_no===s.student_no).map(x=>x.subject_id);
    assert.equal(projected.subject.filter(x=>ids.includes(x.id)&&x.name==='음악').length,1);
    assert.equal(projected.subject.filter(x=>ids.includes(x.id)&&x.name==='미술').length,1);
  }
});
test('2학기의 정원만 부족해도 연간 완료를 막는다',()=>{
  const {doc,updates}=fixture();
  for(const x of doc.section)if(x.subject_id===1000050)x.max_size=25;
  const {summary}=annual.optimize(doc,updates);
  assert.equal(summary.terms[0].missing,0);
  assert(summary.terms[1].missing>0);
  assert(!summary.ready);
});
test('한 학기의 출강 불가 조건은 해당 학기만 충돌로 표시',()=>{
  const {doc,updates}=fixture();
  const {doc:trial}=annual.optimize(doc,updates);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'annual-check-'));
  const year=tf.newYear(2027);
  year.teachers=[{id:'a',name:'예술',away:year.periods.flatMap((n,day)=>Array.from({length:n},(_,period)=>({day,period,term:2,kind:'teach'})))}];
  for(const t of [1,2])year.terms[t].takes={'3:음악':{a:4}};
  const c=annual.teacherChecks(dir,year,[8,8,8],trial);
  assert.equal(c[0].blocked,false);assert.equal(c[1].blocked,true);
  assert.equal(c[0].status,'담당 확인 필요');
  fs.rmdirSync(dir);
});
test('원본의 같은 과목 두 열은 한 과목으로 읽고 기존 타임은 보존',()=>{
  const wb=new ExcelJS.Workbook();
  const sheet=wb.addWorksheet('배정');
  sheet.addRow(['학생과목선택 내역(3학년 2학기)']);
  sheet.addRow(['순번','학반','번호','성명','문학','문학','대수','배정','신청']);
  sheet.addRow([1,'2-1',1,'가상1','A','','B',2,2]);
  sheet.addRow([2,'2-1',2,'가상2','','B','A',2,2]);
  const parsed=combined.parseSheet(sheet);
  assert.equal(parsed.subjects.length,2);
  assert.deepEqual(parsed.enrollments.map(x=>x.sourceBlock),['A','B','B','A']);
  const wrong=structuredClone(parsed);wrong.students[0].name='다른 이름';
  assert.throws(()=>combined.merge(parsed,wrong),/학번 또는 이름/);
  sheet.getRow(4).getCell(7).value='B';
  assert.throws(()=>combined.parseSheet(sheet),/중복/);
});

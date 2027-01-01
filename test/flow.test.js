const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const flow=require('../lib/flow');
const store=require('../lib/flow-store');
const search=require('../lib/flow-search');
function fixture(){
  return {format:'gyojeom-work',work:{grade:2},student:['01','02'].map(student_no=>({student_no,name:'가상'+student_no})),
    subject:[{id:1,name:'경제',group:'선택',semester:1}],block_group:[{group:'선택',blocks:2,pick:1}],
    enrollment:['01','02'].map(student_no=>({student_no,subject_id:1})),
    section:[1,2].map(id=>({id,index:id,block:id,subject_id:1,max_size:1})),
    assignment:[{student_no:'01',subject_id:1,section_id:1},{student_no:'02',subject_id:1,section_id:null}],
    joint:[],promote_row:[]};
}

function twoTerms(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'blocks-terms-'));
  const file=path.join(dir,'terms.gyojeom');
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const d=fixture();
  d.assignment[0].manual=true;
  d.assignment[1].section_id=2;
  d.subject.push({id:2,group:'두번째',semester:2,name:'화학'});
  d.enrollment.push({student_no:'01',subject_id:2});
  d.block_group.push({group:'두번째',blocks:1,pick:1});
  d.section.push({id:3,index:1,subject_id:2,block:1,max_size:1});
  d.flowDraft={sig:'이전 배치',data:{section:[],assignment:[]},sealedAt:'이전 확정'};
  const sender=new EventEmitter();
  const call=(term,kind,revision)=>store.execute(sender,file,term,{kind,revision},0);
  const save=()=>fs.writeFileSync(file,JSON.stringify(d));
  save();
  return {d,call,save,read:()=>JSON.parse(fs.readFileSync(file))};
}
test('저장된 1학기 수동 배정과 2학기 예상 인원을 함께 검토하고 2학기만 확정한다',async t=>{
  const {d,call,read}=twoTerms(t);
  const view=await call('all','semesters');
  assert.deepEqual(view.terms.map(x=>[x.preview,x.students,x.missing]),[[false,2,0],[true,1,0]]);
  assert.deepEqual(view.errors,[]);
  assert.deepEqual(read(),d);
  await call(2,'confirmAssignments',view.revision);
  assert.deepEqual(read().assignment.slice(0,2),d.assignment);
  assert.equal(read().assignment[2].section_id,3);
  await assert.rejects(call(2,'confirmAssignments',view.revision),/바뀌었어요/);
  const saved=await call('all','semesters');
  assert.equal(saved.preview,false);
  await call('all','seal',saved.revision);
  assert.equal((await call('all','semesters')).sealed,true);
  assert.deepEqual(read().assignment.slice(0,2),d.assignment);
});
test('전체 학기 확정도 이미 입력한 반은 유지하고 미배정·미배치·동시 수정을 차단한다',async t=>{
  const {d,call,save,read}=twoTerms(t);
  const initial=await call('all','semesters');
  d.assignment[0].manual=false;save();
  await assert.rejects(call('all','confirmAssignments',initial.revision),/바뀌었어요/);
  d.section[2].block=null;save();
  let view=await call('all','semesters');
  assert.equal(view.terms[1].students,0);
  await assert.rejects(call(2,'confirmAssignments',view.revision),/없어요/);
  d.section[2].block=1;
  d.enrollment.push({student_no:'02',subject_id:2});save();
  view=await call('all','semesters');
  assert.equal(view.terms[1].missing,1);
  await assert.rejects(call(2,'confirmAssignments',view.revision),/미배정/);
  assert.deepEqual(read(),d);
  d.section[2].max_size=2;save();
  await call('all','confirmAssignments',(await call('all','semesters')).revision);
  assert.equal(read().assignment.length,4);
  assert.deepEqual(read().assignment.slice(0,2),d.assignment);
});
test('정원이 찬 반은 교환 경로를 검증하고 원본을 보존한다',()=>{
  const d=fixture(),op={kind:'move',id:1,no:'02',subject:1};
  const r=flow.preview(d,op);
  assert.equal(r.changes.length,2);
  assert.deepEqual(r.doc.assignment.map(x=>x.section_id),[2,1]);
  assert.deepEqual(d.assignment.map(x=>x.section_id),[1,null]);
  d.assignment[0].locked=true;
  assert.throws(()=>flow.preview(d,op),/정원/);
  assert.equal(flow.preview(d,{...op,kind:'extra'}).doc.section[0].max_size,2);
});
test('같은 학생의 여러 미배정과 중복 신청 행을 구별한다',()=>{
  const d=fixture();
  d.assignment.push({...d.assignment[1]});
  assert.equal(flow.metrics(d).missing,1);
  assert.equal(flow.audit(d).invalid,1);
});
test('일반 추천과 조건을 바꾼 대안을 분리하고 정원과 분반 수를 비교한다',()=>{
  const d=fixture();d.section.pop();d.assignment=[];
  const {plans}=search(d,3,()=>{},0,{mode:'normal',control:new Int32Array(new SharedArrayBuffer(4))});
  assert.equal(plans[0].score.missing,1);
  assert.equal(plans[1].score.missing,0);
  assert.equal(plans[2].score.count,2);
  assert.equal(d.section.length,1);
});
test('진급반 짝 확인 전 반영 차단, 학기별 모의안 저장 및 수강신청 변경 후 무효화',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-unit-'));
  const file=path.join(dir,'fixture.gyojeom');
  t.after(()=>{fs.unlinkSync(file);fs.rmdirSync(dir)});
  const d=fixture();
  d.subject.push({id:2,group:'다른 학기',semester:2,name:'과학'});
  d.section.push({id:3,index:1,subject_id:2,block:1,max_size:2});
  d.block_group.push({group:'다른 학기',blocks:1,pick:1});
  d.enrollment.push({student_no:'01',subject_id:2});
  d.assignment.push({student_no:'01',subject_id:2,section_id:3});
  fs.writeFileSync(file,JSON.stringify(d));
  const sender=new EventEmitter();
  const call=(kind,revision,extra={},term=1)=>store.execute(sender,file,term,{kind,revision,...extra},0);
  const initial=await call('read');
  const r=await call('preview',initial.revision,{edit:{kind:'move',id:1,no:'02',subject:1}});
  await call('save',initial.revision,{token:r.token,index:0});
  const after=JSON.parse(fs.readFileSync(file));
  assert.deepEqual(after.assignment,d.assignment);
  assert.deepEqual(after.flowDraft.data.assignment.find(a=>a.subject_id===2),d.assignment[2]);
  const revision=(await call('read')).revision;
  await assert.rejects(call('apply',revision,{},'all'),/진급반/);
  after.enrollment.pop();fs.writeFileSync(file,JSON.stringify(after));
  assert.equal((await call('read')).stale,true);
  await assert.rejects(call('apply',revision,{},'all'),/바뀌었어요/);
});

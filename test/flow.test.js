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

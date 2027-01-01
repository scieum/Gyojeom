const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const check = require('../lib/arts-check');
const {roster,workbook} = require('../lib/arts-roster');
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
test('학생별 명단은 새 학번순으로 교차 과목, 분반, 부분 타임과 학기별 출처만 표시한다',async()=>{
  const doc={...arts(),work:{grade:1,school_year:2027,artsCheck:'required'}};
  doc.student[0].new_student_no='0012';
  doc.student[1].new_student_no='0002';
  doc.student[1].name='=예시';
  doc.block_group[0].mobile.width=4;
  Object.assign(doc.section[1],{index:3,times:[{block:2,start:0,end:2}]});
  Object.assign(doc.section[3],{index:2,block:1});
  doc.subject.push({id:5,semester:2,name:'수학'});
  doc.assignment.push({student_no:'02',subject_id:5,section_id:5});
  const before=structuredClone(doc);
  const data=roster({doc,pending:[2]},check.policy(doc,null),false);
  assert.deepEqual(data.rows[0],{no:'0002',name:'=예시',terms:['미술 · 3반 B(1~2)','음악과 미디어 · 2반 A'],issue:false,result:'정상'});
  assert.match(data.summary,/음악 → 미술 1명 · 미술 → 음악 1명 · 확인 필요 0명/);
  assert.doesNotMatch(JSON.stringify(data),/수학/);
  assert.deepEqual(data.sources,['저장','예상']);
  const book=new (require('exceljs').Workbook)();
  await book.xlsx.load(await workbook(data).xlsx.writeBuffer());
  const sheet=book.worksheets[0];
  assert.equal(sheet.getCell('D3').value,'2학기 (예상)');
  assert.equal(sheet.getCell('A4').value,'0002');
  assert.equal(sheet.getCell('B4').value,'=예시');
  assert.equal(sheet.getCell('C4').value,data.rows[0].terms[0]);
  assert.equal(sheet.getCell('E4').value,'정상');
  assert.deepEqual(doc,before);
});
test('명단과 교차 검증은 중복과 분반 오류를 똑같이 표시하며 미검증 상태를 정상으로 보이지 않는다',()=>{
  const doc={...arts(),work:{grade:1,school_year:2027,artsCheck:'required'}};
  const read=()=>roster({doc,pending:[]},check.policy(doc,null),true);
  doc.assignment.push({...doc.assignment[0]});
  doc.assignment[1].section_id=1;
  const data=read();
  assert.deepEqual(data.sources,['모의안','모의안']);
  assert.deepEqual(data.rows.map(r=>r.result),check(doc).issues.map(i=>i.reasons.join(' · ')));
  assert.ok(data.rows.every(r=>r.issue));
  assert.equal(data.rows[0].terms[0].split('\n').length,2);
  assert.match(data.rows[1].terms[0],/미배정/);
  doc.work.artsCheck='off';
  assert.ok(read().rows.every(r=>!r.issue&&r.result==='검증 제외'));
  doc.work.artsCheck='auto';
  assert.equal(read().rows[0].result,'기준 미정');
  doc.work.artsCheck='required';
  doc.assignment=doc.assignment.slice(0,2);
  assert.equal(read().rows[0].result,'검증 대기');
  assert.deepEqual(read().sources,['모의안','배정 전']);
  doc.student.push({...doc.student[0]});
  assert.match(read().error,/중복/);
});
test('편제표의 해당 학년 예술 교차 표시는 검증 제외와 통합 이동반 설정에 우선한다',()=>{
  const doc={...arts(),work:{school_year:2027,grade:1}};
  const cur={subjects:doc.block_group.flatMap(({mobile:m})=>m.required.map(s=>({
    name:s.name,area:'학교지정',note:'교차',sems:[m.sem?0:2,m.sem?2:0,0,0,0,0]
  })))};
  assert.equal(check.policy(doc,cur).decision,'required');
  doc.work.grade=2;
  assert.equal(check.policy(doc,cur).decision,'review');
  doc.work.grade=1;
  doc.work.artsCheck='off';
  doc.block_group[0].mobile.swap=false;
  cur.subjects=cur.subjects.slice(0,1);
  assert.equal(check.policy(doc,cur).locked,true);
  assert.equal(check.required(doc,cur).error,'');
  cur.subjects[0].name='체육';
  assert.equal(check.required(doc,cur),null);
  assert.equal(check.policy({...doc,block_group:[]},null).visible,false);
});
test('편제표 필수 검증은 누락과 동일 과목 재수강을 막고 일반 선택은 허용한다',async t=>{
  const flow=require('../lib/flow-store');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-arts-lock-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'work.gyojeom'),sender={};
  const doc={format:'gyojeom-work',work:{grade:1,school_year:2027,artsCheck:'off'},student:arts().student,
    subject:[],block_group:[],enrollment:[],section:[],assignment:[],joint:[]};
  for(const semester of [1,2]){
    const group=semester+'학기 예술';
    doc.block_group.push({group,pick:1,blocks:1});
    for(const [i,name] of ['음악','미술'].entries()){
      const id=semester*10+i,student_no=doc.student[i].student_no;
      doc.subject.push({id,semester,name,group,pick:1});
      doc.section.push({id,subject_id:id,index:1,block:1,base_size:4,max_size:4});
      doc.enrollment.push({student_no,subject_id:id});
      doc.assignment.push({student_no,subject_id:id,section_id:id});
    }
  }
  const cur={entry_year:2027,classes:2,cca:[],groups:[],subjects:doc.subject.slice(0,2).map(s=>({
    name:s.name,area:'학교지정',category:'예술',sems:[2,2,0,0,0,0],note:'교차',credit:2
  }))};
  fs.writeFileSync(file,JSON.stringify(doc));
  const run=(kind,term='all',plan=cur)=>flow.execute(sender,file,term,{kind,mode:'off',revision:flow.revisionOf(doc,0)},0,plan);
  assert.deepEqual((await run('semesters','all',null)).errors,[]);
  assert.equal((await run('semesters')).artsRequired.count,2);
  await assert.rejects(run('artsPolicy'),/변경할 수 없어요/);
  await assert.rejects(run('seal'),/교차 검증 · 2명/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),doc);
  doc.assignment=[];
  fs.writeFileSync(file,JSON.stringify(doc));
  assert.equal((await run('confirmAssignments',1)).ok,true);
  Object.assign(doc,JSON.parse(fs.readFileSync(file)));
  await assert.rejects(run('confirmAssignments',2),/교차 검증/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),doc);
  doc.enrollment[2].student_no='02';doc.enrollment[3].student_no='01';
  fs.writeFileSync(file,JSON.stringify(doc));
  assert.equal((await run('confirmAssignments',2)).ok,true);
  Object.assign(doc,JSON.parse(fs.readFileSync(file)));
  assert.equal((await run('seal')).ok,true);
});
test('교차 여부 추정은 명시된 설정만 사용하고 담당자 선택이 우선한다',()=>{
  const doc={...arts(),work:{school_year:2027,grade:1}};
  assert.equal(check.policy(doc,null).decision,'review');
  for(const g of doc.block_group)for(const s of g.mobile.required)s.cross=true;
  assert.equal(check.policy(doc,null).decision,'required');
  doc.work.artsCheck='off';
  assert.equal(check.policy(doc,null).decision,'off');
  delete doc.work.artsCheck;
  doc.block_group[1].mobile.swap=false;
  assert.equal(check.policy(doc,null).decision,'off');
  doc.work.artsCheck='required';
  assert.equal(check.policy(doc,null).decision,'required');
});
test('검증 제외 시 명단을 대조하지 않고 저장한 기준은 편성안 잠금과 배정을 유지한다',async t=>{
  const flow=require('../lib/flow-store');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-arts-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'test.gyojeom'),sender={};
  const doc={...arts(),format:'gyojeom-work',work:{grade:1,school_year:2027},joint:[]};
  doc.assignment[0].section_id=null;
  doc.flowDraft={sig:flow.signature(doc),sealedAt:'2027-01-01',data:{section:doc.section}};
  fs.writeFileSync(file,JSON.stringify(doc));
  const revision=flow.revisionOf(doc,0);
  const run=(kind,mode,rev=revision)=>flow.execute(sender,file,'all',{kind,mode,revision:rev},0);
  await assert.rejects(run('artsPolicy','unknown'),/검증 기준/);
  const saved=await run('artsPolicy','off');
  const result=await run('checkArts',null,saved.revision);
  assert.equal(result.policy.decision,'off');
  assert.equal(result.issues,undefined);
  await assert.rejects(run('artsPolicy','required'),/바뀌었어요/);
  const after=JSON.parse(fs.readFileSync(file));
  assert.deepEqual(after.assignment,doc.assignment);
  assert.deepEqual(after.flowDraft,doc.flowDraft);
  assert.equal(after.flowDraft.sig,flow.signature(after));
  const required=await run('artsPolicy','required',saved.revision);
  assert.equal((await run('checkArts',null,required.revision)).missing,1);
  after.work.confirmed_at='2027-01-01';
  fs.writeFileSync(file,JSON.stringify(after));
  await assert.rejects(run('artsPolicy','auto',flow.revisionOf(after,0)),/확정된 작업/);
});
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

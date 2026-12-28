const test=require('node:test');
const assert=require('node:assert/strict');
const {school,run,weekly}=require('../scripts/mixed-school.cjs');
const schedule=require('../lib/schedule');
const mobile=require('../lib/mobile');
const tt=require('../lib/timetable');

test('201명 서로 다른 선택 · 4×4 + 3×2 + 2×2 + 체육1 + 예술2 · 모든 수업과 학생을 교시별 검증',()=>{
  const {doc,plan,unassigned,blocked}=run({mode:'diverse'});
  assert.deepEqual(plan.update.layout.map(b=>b.width),[4,4,4,4,3,3,3,2,2]);
  assert.equal(new Set(doc.student.map(s=>doc.enrollment.filter(x=>x.student_no===s.student_no).map(x=>x.subject_id).join())).size,201);
  assert.equal(unassigned+blocked,0);
  const rows=new Map(doc.student.map(s=>[s.student_no,new Set()]));
  const courses=new Map(doc.section.map(x=>[x.id,x]));
  const used=new Map();
  for(const a of doc.assignment){
    const x=courses.get(a.section_id),cells=rows.get(a.student_no);
    assert.equal(x.subject_id,a.subject_id);
    used.set(x.id,(used.get(x.id)||0)+1);
    assert(used.get(x.id)<=26);
    for(const t of x.times)for(let p=t.start;p<t.end;p++){
      const k=t.block+','+p;
      assert(!cells.has(k));cells.add(k);
    }
  }
  assert([...rows.values()].every(x=>x.size===29));
  assert.equal(doc.assignment.length,2010);
  const g=doc.section.filter(x=>x.block===7);
  assert.deepEqual([...new Set(g.map(x=>x.times[0].start+'-'+x.times[0].end))].sort(),['0-1','0-2','0-3','1-3','2-3']);
  const {input,result,details}=weekly(doc);
  assert.deepEqual(result.hard,[]);
  assert.equal(new Set(result.placed.map(x=>x.day+','+x.period)).size,29);
  for(const x of result.placed){
    const sections=details[x.lesson];
    assert.equal(sections.length,8);
    assert.equal(new Set(sections.map(y=>y.teacher)).size,8);
    for(const [name,n] of [['체육',2],['음악',1],['미술',1]])assert(sections.filter(y=>y.name.startsWith(name)).length<=n);
    assert(!input.fixed.some(f=>f.day===x.day&&f.period===x.period));
  }
  assert.equal(tt.load(input).find(x=>x.name==='음악1').hours,8);
  assert.match(weekly(doc,true).result.hard.join(),/음악1/);
});
test('거꾸로 듣는 체육·선택 구간, 2학기 교차와 원본 보존',()=>{
  const a=run({mode:'diverse'}),b=run({mode:'diverse',sem:5});
  assert.deepEqual(a.doc.enrollment,b.doc.enrollment);
  for(const s of a.doc.student){
    const side=t=>mobile.view(t.doc).enrollment.find(x=>x.student_no===s.student_no&&x.subject_id>t.plan.update.mobile.required[0].id).subject_id%10;
    assert.notEqual(side(a),side(b));
  }
  assert.equal(schedule.assignSummary(b.doc).coverage[0].complete,201);
});
test('시간 충돌이 없어도 정원이 한 자리 모자라면 0명으로 표시하지 않음',()=>{
  const r=run({cap:25});
  assert.equal(r.blocked,0);assert.equal(r.unassigned,1);
  const a=schedule.assignSummary(r.doc).coverage[0];
  assert.equal(a.complete,200);assert.equal(a.gaps,1);assert.equal(a.over,0);
});
test('단일 분반 32개는 분산하고, 네 타임에 다섯 과목의 모든 쌍이 겹치면 적발',()=>{
  assert.equal(run({mode:'single'}).unassigned,0);
  const r=run({mode:'clique',base:false,size:25,cap:26});
  assert(r.blocked>0&&r.unassigned>0);
});
test('교사 부족과 시간 부족, 홀수 학급, 교차 슬롯 부족은 이 구성에서 별도 안내',()=>{
  for(const [opt,msg] of [[{pe:1},/체육/],[{art:0},/0명/],[{n:7},/짝수/],[{weekly:33},/1교시 부족/],[{n:12},/분산/]]){
    assert.match(school(opt).plan.message,msg);
  }
});
test('정원 포화에서도 잘못된 해를 통과시키지 않고 결과를 재현',()=>{
  const opts={mode:'diverse',size:208},a=run(opts),b=run(opts);
  assert.deepEqual(a.doc.assignment,b.doc.assignment);
  assert.equal(a.unassigned,0);
  assert.equal(run({mode:'diverse',size:256,cap:32}).unassigned,0);
  const report=schedule.assignSummary(a.doc).coverage[0];
  assert.equal(report.overlaps+report.over,0);
  assert.equal(report.complete+a.unassigned,208);
  const x=a.doc.assignment.find(a=>a.section_id!=null);
  a.doc.assignment.push({...x});
  assert(schedule.assignSummary(a.doc).coverage[0].complete<report.complete);
});

test('선택 과목의 고정 짝이 없는 자유 조합에서 양 학기 201명 정원 검증',()=>{
  for(const sem of [4,5]){
    const {doc}=run({sem,mode:'free'});
    const r=schedule.assignSummary(doc).coverage[0];
    assert.equal(r.complete,201);assert.equal(r.over+r.overlaps+r.gaps,0);
  }
});

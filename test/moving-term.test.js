const test=require('node:test');
const assert=require('node:assert/strict');
const {scope,missing}=require('../lib/moving-term');
const setExtra=require('../lib/block-allowance');
const sections=require('../lib/sections');
const schedule=require('../lib/schedule');
function fixture(){
 const terms=[1,2];
 return {work:{grade:3},student:[{student_no:'20101'},{student_no:'20102'}],
 subject:terms.map(id=>({id,group:id+'학기',name:'선택',pick:1})),
 enrollment:terms.flatMap(subject_id=>['20101','20102'].map(student_no=>({student_no,subject_id}))),
 section:terms.map(id=>({subject_id:id,id,index:1,block:1,max_size:2})),
 block_group:terms.map(id=>({group:id+'학기',blocks:1,pick:1})),assignment:[]};
}
test('학기별 저장, 재편성, 배정에서 반대편 학기의 수동 배정과 식별자를 유지한다',()=>{
 const full=schedule.assignStudents(fixture());
 full.assignment.find(x=>x.subject_id===2).manual=true;
 const before=scope(full,2).doc;
 const {doc,merge}=scope(full,1);
 merge(sections.applySections(doc,{termSizes:{1:28,2:99},subjects:[{id:1,sections:2,max:1}],groups:[{group:'1학기',blocks:2}]}),true);
 assert.ok(missing(full));
 assert.deepEqual(full.work.section_term_sizes,{1:28});
 assert.equal(new Set(full.section.map(x=>x.id)).size,3);
 const first=scope(full,1);
 schedule.placeBlocks(first.doc);
 first.merge(schedule.assignStudents(first.doc));
 assert.equal(missing(full),false);
 for(const k of ['assignment','section','block_group'])assert.deepEqual(scope(full,2).doc[k],before[k]);
});
test('추가 허용 인원은 기본 정원에 한 번만 더하고 초과 인원이 있는 동안 낮출 수 없다',()=>{
 const d=fixture();
 d.section[0].max_size=1;
 setExtra(d,'1학기',1);setExtra(d,'1학기',1);
 assert.equal(d.section[0].max_size,2);
 assert.equal(sections.sectionsSummary(d).subjects[0].max,1);
 schedule.assignStudents(d);
 assert.throws(()=>setExtra(d,'1학기',0),/정원/);
 assert.equal(d.section[0].max_size,2);
});
test('진급 학번 순으로 배정하면서 수강신청 원래 키는 유지한다',()=>{
 const d=fixture();
 d.promote_row=d.student.map((s,i)=>({prev_no:s.student_no,new_class:1,new_number:2-i}));
 require('../lib/promote').matchPromote(d,new Map(d.promote_row.map(row=>[row.prev_no,{row}])));
 assert.deepEqual(d.student.map(s=>s.new_student_no),['30102','30101']);
 d.section[0].max_size=1;
 d.section.push({id:3,subject_id:1,index:2,block:2,max_size:1});
 d.block_group[0].blocks=2;
 assert.equal(schedule.assignStudents(d).assignment.find(x=>x.section_id===1).student_no,'20102');
});

test('편성 조건의 분반별 추가 허용: 0명은 정하지 않음, 2명이면 정원에 더함', () => {
  const sections = require('../lib/sections');
  const make = () => ({ work: { grade: 2 }, section: [], assignment: [], block_group: [], student: [],
    subject: [{ id: 1, name: '물리학', semester: 1, group: '1학기', pick: 1 }],
    enrollment: ['1', '2', '3', '4', '5'].map((student_no) => ({ student_no, subject_id: 1 })) });
  const input = (extra) => ({ groups: [{ group: '1학기', blocks: '2', extra }], subjects: [{ id: 1, sections: '2', max: '' }] });
  const doc = make();
  assert.deepEqual(sections.validateSections(doc, input('0')), []);
  sections.applySections(doc, input('0'));
  assert.deepEqual(doc.section.map((s) => s.max_size), [null, null]); // 빈 정원은 그대로 (0명을 넣어도 정원이 굳지 않음)
  assert.ok(!doc.work.section_allowance?.['1학기']);
  sections.applySections(doc, input('2'));
  assert.equal(doc.work.section_allowance['1학기'], 2);
  assert.deepEqual(doc.section.map((s) => s.max_size), [5, 4]);
  sections.applySections(doc, input('0'));
  assert.ok(!Object.hasOwn(doc.work.section_allowance, '1학기'));
  assert.deepEqual(sections.validateSections(make(), input('51')), ['1학기: 분반별 추가 허용은 0~50명으로 넣어 주세요.']);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {Workbook} = require('exceljs');
const enroll = require('../lib/enroll');
const promote = require('../lib/promote');
const sections = require('../lib/sections');
const schedule = require('../lib/schedule');
const work = require('../lib/work');
const timetable = require('../lib/timetable');
const {termTeacher} = require('../lib/timetable-file');
const exam = require('../lib/exam');

function sheet(n,rare){
  const ws=new Workbook().addWorksheet('가상 신청');
  ws.addRow(['학번','이름','1학기 [택1]']);
  ws.mergeCells('C1:E1');
  ws.addRow(['학번','이름','인기','소인수','미신청']);
  ws.getCell('A1').value=ws.getCell('B1').value=null;
  for(let i=0;i<n;i++){
    const id=10000+100*(1+Math.floor(i/30))+i%30+1;
    ws.addRow([id,'가상'+i,i<rare?null:1,i<rare?1:null,null]);
  }
  return ws;
}
function school(n,rare,cap=30){
  const doc=enroll.applyEnroll({work:{grade:2},student:[]},enroll.parseEnrollSheet(sheet(n,rare)),'신청.xlsx');
  promote.applyPromote(doc,doc.student.map((s,i)=>({
    prev_no:s.student_no,name:s.name,new_class:1+Math.floor(i/30),new_number:i%30+1,
  })),'진급.xlsx');
  const input={groups:[{group:doc.subject[0].group,blocks:1}],subjects:doc.subject.map(s=>({
    id:s.id,sections:s.name==='인기'?Math.ceil((n-rare)/30):s.name==='소인수'?1:0,
    max:s.name==='인기'?30:cap
  }))};
  assert.deepEqual(sections.validateSections(doc,input),[]);
  sections.applySections(doc,input);
  schedule.placeBlocks(doc);
  schedule.assignStudents(doc);
  return doc;
}
const blockers=doc=>work.confirmBlockers({assign:schedule.assignSummary(doc),promote:promote.promoteSummary(doc)});

for(const rare of [3,5])test('1,200명 중 소인수 '+rare+'명, 나머지는 한 과목, 신청 0명인 과목은 미개설',()=>{
  const doc=school(1200,rare,rare);
  assert.deepEqual(blockers(doc),[]);
  assert.equal(doc.section.length,41);
  assert.equal(new Set(doc.assignment.map(a=>a.student_no)).size,1200);
  const sizes=doc.section.map(x=>doc.assignment.filter(a=>a.section_id===x.id).length);
  assert.equal(sizes.pop(),rare);
  assert.equal(Math.max(...sizes),30);
  assert.ok(Math.min(...sizes)>=29);
  assert.equal(require('../lib/export').neisFiles(doc,{}).flatMap(f=>f.rows).length,1200);
});

test('소인수 한 자리 부족 · 확정 차단 후 정원을 복원하면 미배정 해소',()=>{
  const doc=school(60,5,4);
  assert.deepEqual(blockers(doc),['미배정 1명']);
  assert.match(schedule.unassignedDetails(doc)[0].reason,/꽉 참/);
  doc.section.at(-1).max_size=5;
  schedule.assignStudents(doc);
  assert.deepEqual(blockers(doc),[]);
});

test('신청 변경과 중복 학번 · 기존 배정 보존과 재확인',()=>{
  const doc=school(300,3);
  const ws=sheet(300,5);
  const before=structuredClone(doc.assignment);
  ws.getCell('A3').value=ws.getCell('A4').value;
  assert.throws(()=>enroll.parseEnrollSheet(ws),/중복/);
  enroll.applyEnroll(doc,enroll.parseEnrollSheet(sheet(300,5)),'변경.xlsx');
  promote.matchPromote(doc);
  assert.deepEqual(blockers(doc),['미배정 2명']);
  assert.equal(doc.assignment.filter(a=>a.recheck).length,2);
  assert.deepEqual(doc.assignment.filter(a=>!a.recheck),before.filter((_,i)=>i!==3&&i!==4));
  assert.ok(schedule.unassignedDetails(doc).every(x=>x.reason.includes('다시 확인')));
  schedule.assignStudents(doc);
  assert.deepEqual(blockers(doc),[]);
});

test('세 과목을 두 개씩 모든 조합으로 신청 · 두 타임으로 불가, 세 타임이면 가능',()=>{
  const doc=school(30,3);
  doc.enrollment=doc.student.flatMap((s,i)=>doc.subject.filter((_,j)=>j!==i%3)
    .map(x=>({student_no:s.student_no,subject_id:x.id})));
  for(const s of doc.subject)s.pick=2;
  for(const blocks of [2,3]){
    sections.applySections(doc,{groups:[{group:doc.subject[0].group,blocks}],
      subjects:doc.subject.map(s=>({id:s.id,sections:1,max:20}))});
    schedule.placeBlocks(doc);
    schedule.assignStudents(doc);
    assert.equal(schedule.assignSummary(doc).unassigned,blocks===2?10:0);
    assert.equal(blockers(doc).length,blocks===2?1:0);
    if(blocks===2)assert.ok(schedule.unassignedDetails(doc).every(x=>x.reason.includes('시간 겹침')));
  }
});

test('일주일에 하루만 출근 · 연속 출강과 이동 시간 사이에서 가능한 한 칸만 사용',()=>{
  const periods=[5,5,5,5,5];
  const t=termTeacher({id:'a',name:'출강교사',offDays:[1,2,3,4],
    away:[1,2].map(period=>({term:1,kind:'teach',day:0,period}))},1,periods);
  const input={periods,teachers:[t],lessons:[{id:'l',name:'과학',groups:['1-1'],teachers:['a'],hours:2}]};
  assert.match(timetable.solve(input).hard.join(),/칸이 1개/);
  input.lessons[0].hours=1;
  const r=timetable.solve(input,{ms:100});
  assert.deepEqual(r.hard,[]);
  assert.deepEqual(r.placed.map(p=>[p.day,p.period]),[[0,4]]);
});

test('고사실 정원 1석 부족, 자습실 1석 부족, 정확한 정원에서 전원 수용',()=>{
  const data=exam.examRoster(school(300,3),1);
  const entries=[{date:'2027-04-27',period:1,key:data.subjects[0].key}];
  const rooms=[{kind:'고사실',name:'대강당',capacity:296},{kind:'자습실',name:'도서실',capacity:3}];
  assert.throws(()=>exam.allocate(data,rooms,entries),/부족|정원|모자/);
  rooms[0].capacity=297;
  rooms[1].capacity=2;
  assert.throws(()=>exam.allocate(data,rooms,entries),/자습실 정원/);
  rooms[1].capacity=3;
  const [slot]=exam.allocate(data,rooms,entries);
  assert.equal(new Set(slot.groups.flatMap(g=>g.people.map(p=>p.id))).size,300);
});

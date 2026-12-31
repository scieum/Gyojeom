const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const { parseScores, ranking, importScores } = require('../lib/ranking');
const fs = require('node:fs');
const path = require('node:path');
function sheet(room=1) {
  const wb = new Excel.Workbook();
  const ws = wb.addWorksheet('○○고등학교');
  ws.addRows([['1학년 '+room+'반'],['번호','이름','학년','학기','교과','과목','단위','석차등급','성취도','원점수','평균','표준편차'],
    [17,'학생017',1,1,'수학','수학',2,2,'',80,70,10]]);
  return ws;
}
const mark = parseScores(sheet())[0];
test('S30 여러 반과 중복 검사',async t=>{
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fake-grades-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true}));
  const files=[1,2].map(n=>path.join(tmp,n+'.xlsx'));
  for (const [i,file] of files.entries()) await sheet(i+1).workbook.xlsx.writeFile(file);
  assert.equal((await importScores(files,2)).rows.length,2);
  // 같은 반 파일을 두 번 올리면 두 번째 파일만 못 읽고 이유를 남긴다
  const twice=await importScores([files[0],files[0]],2);
  assert.equal(twice.rows.length,1);
  assert.match(twice.files[1].error,/중복/);
  // 지금 1학년 파일을 3학년 작업에 올리면 어느 작업에 올릴지 알려 준다 (작업 학년 = 진급할 학년)
  const wrong=await importScores([files[0]],3);
  assert.equal(wrong.files[0].error,'이 파일은 지금 1학년 학생 성적이에요. 이 작업은 지금 2학년 학생을 3학년 반으로 나눠요. 지금 1학년 성적은 ‘2학년’ 작업에서 올려 주세요.');
});
test('S30 일부 파일만 실패해도 나머지는 읽고, 잘못된 줄은 파일별 경고로 모은다 (피그마 158:8873 · 136:3849)',async t=>{
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fake-grades-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true}));
  const good=path.join(tmp,'2학년1반_교과학습발달상황.xlsx'),bad=path.join(tmp,'2학년5반_출결상황.xlsx');
  const ws=sheet(1);
  ws.addRows([['','학생019',1,1,'수학','수학',2,2,'',80,70,10],[20,'학생020',1,1,'수학','수학',2,12,'',80,70,10]]);
  await ws.workbook.xlsx.writeFile(good);
  const other=new Excel.Workbook();
  other.addWorksheet('출결').addRows([['1학년 5반 출결상황'],['날짜','이름','사유']]);
  await other.xlsx.writeFile(bad);
  const read=await importScores([good,bad],2);
  assert.equal(read.rows.length,1);
  assert.deepEqual(read.files[0].warnings,['번호 빈칸 1명','석차등급 값 확인 1명']);
  assert.match(read.files[1].error,/교과학습발달상황 파일이 아니에요/);
  // 파일마다 읽기 전에 알리고, false면 멈춘다 (읽는 중 [멈추기])
  const seen=[];
  assert.equal(await importScores([good,bad],2,(files,i)=>{seen.push(files[i].state);return i<1;}),null);
  assert.deepEqual(seen,['reading','reading']);
  // 작업 파일: 못 읽은 파일은 반과 함께 남고, 그 파일을 고쳐 다시 올리면(더 올리기) 지워진다
  const file=saved(t),schoolTask=require('../lib/school');
  let r=await schoolTask({},null,file,'promote','import',{paths:[good,bad]});
  assert.deepEqual(r.failed.map(f=>[f.name,f.room]),[['2학년5반_출결상황.xlsx',5]]);
  assert.deepEqual(r.files[0].warnings,['번호 빈칸 1명','석차등급 값 확인 1명']);
  const fixed=sheet(5);
  await fixed.workbook.xlsx.writeFile(bad);
  r=await schoolTask({},null,file,'promote','import',{paths:[bad],add:true});
  assert.deepEqual(r.failed,[]);
  assert.deepEqual(r.files.map(f=>f.room),[1,5]);
});
test('S31 과목 선택, 환산, 비율',()=>{
  const rows=[mark,{...mark,key:'과학',year:2,grade:null,level:'A',raw:null}];
  const conversions=[{level:'A',grade:1,raw:90}];
  const s=ranking({rows,weights:[1,3],conversions}).students[0];
  assert.equal(s.grade,1.25);
  assert.equal(s.z,1.75);
  assert.equal(ranking({rows,selected:[]}).students[0].grade,null);
  assert.throws(()=>ranking({rows,weights:[-1,1]}));
});
test('S32 동점, 표준편차 0',()=>{
  const list=ranking({rows:[mark,{...mark,no:'10118'},{...mark,no:'10119',grade:3,sd:0}]}).students;
  assert.deepEqual(list.map(s=>s.gradeRank),[1,1,3]);
  assert.deepEqual(list.map(s=>s.zRank),[1,1,undefined]);
});

const { roster, constraints, assign, promotion } = require('../lib/promotion');
function fake() {
  return { work:{grade:2}, student:[17,18,19,20].map(n=>({student_no:String(10100+n),name:'학생0'+n,gender:n%2?'남':'여'})),
    subject:[{id:1,name:'화학Ⅱ',semester:2,group:'2학기'}],enrollment:[{student_no:'10117',subject_id:1}] };
}
const ranked=()=>ranking({rows:[mark]});
test('S33 신청만 있는 학생과 과학 점검',()=>{
  const {list,subjects}=roster(fake(),ranked());
  assert.equal(list.length,4);
  assert.equal(subjects[0].sum,2);
  assert.deepEqual(list[0].science,['화학Ⅱ']);
});
const rules={count:2,limits:{'2학기 · 화학Ⅱ':[1]},pairs:[['10117','10118']]};
test('S34 조건 교집합과 잘못된 분리',()=>{
  const d=roster(fake(),ranked());
  constraints(d,rules);
  assert.deepEqual(d.list[0].allowed,[1]);
  assert.throws(()=>constraints(d,{pairs:[['10117','10117']]}));
});
test('통반: 그 과목 반에는 그 과목 학생만',()=>{
  const d=roster(fake(),ranked());
  constraints(d,{count:3,limits:{'2학기 · 화학Ⅱ':[1]},whole:['2학기 · 화학Ⅱ']});
  assert.deepEqual(d.list.map(s=>s.allowed),[[1],[2,3],[2,3],[2,3]]);
  const plan=assign(d.list,[1,2,3]);
  assert.equal(plan['10117'],1);
  assert.ok(Object.entries(plan).every(([no,n])=>n!==1||no==='10117'));
});
test('통반 안 찾기: 모두 듣는 과목은 빼고, 겹치지 않는 과목으로 반을 채운다',()=>{
  const { wholeCases }=require('../lib/promotion');
  const list=Array.from({length:8},(_,i)=>({no:String(i),choices:['공통국어',i<4?'미적분':'확률과 통계',...(i<3?['물리학']:[])]}));
  const subjects=['공통국어','미적분','확률과 통계','물리학'].map(name=>({key:name,name}));
  const {cases,everyone}=wholeCases(list,subjects,2);
  assert.deepEqual(everyone,['공통국어']);
  assert.deepEqual(cases[0].subjects.map(s=>[s.name,s.rooms]),[['미적분',[1]],['확률과 통계',[2]]]);
  assert.equal(cases[0].covered,8);
  assert.ok(cases.every(c=>!c.subjects.some(s=>s.name==='미적분')||!c.subjects.some(s=>s.name==='물리학'))); // 겹치는 학생이 있으면 함께 묶지 않는다
  assert.deepEqual(wholeCases([],subjects,2).cases,[]);
});
test('반 배정 엑셀: 반마다 등급 순, 미배정은 맨 뒤, 반별 요약',()=>{
  const { boardBook }=require('../lib/promotion');
  const list=[{no:'20102',name:'나',gender:'여',grade:2.5,room:1},{no:'20101',name:'가',gender:'남',grade:1.25,room:1},{no:'20103',name:'다',gender:'남',grade:3,room:2},{no:'20104',name:'라',gender:'여',grade:null}];
  const wb=boardBook(list,[1,2]);
  const rows=wb.getWorksheet('반 배정').getSheetValues().slice(2).map(r=>r.slice(1));
  assert.deepEqual(rows,[['1반','20101','가','남',1.25],['1반','20102','나','여',2.5],['2반','20103','다','남',3],['미배정','20104','라','여','']]);
  assert.deepEqual(wb.getWorksheet('반별 요약').getRow(2).values.slice(1),['1반',2,1,1,1.88]);
});
test('S35 분리와 불가능 조건',()=>{
  const d=roster(fake(),ranked());
  const plan=assign(d.list,constraints(d,rules));
  assert.equal(plan['10118'],2);
  assert.equal(plan['10117'],1);
  const r=promotion(fake(),ranked(),{},'assign',{...rules,limits:{...rules.limits,남:[2]}});
  assert.equal(r.list[0].problem,'미배정');
});

const { rowsFor, promoteBook, report } = require('../lib/promotion');
test('S36 이동 조건과 성별 교환',()=>{
  const state={rules,plan:{10117:1,10118:2,10119:1,10120:2}};
  assert.throws(()=>promotion(fake(),ranked(),state,'move',{no:'10118',room:1}));
  promotion(fake(),ranked(),state,'balance');
  assert.notEqual(state.plan[10117],state.plan[10119]);
  assert.notEqual(state.plan[10117],state.plan[10118]);
});
test('S37 기존 진급자료와 엑셀 호환',()=>{
  const doc=fake(), state={};
  promotion(doc,ranked(),state,'assign',rules);
  const r=promotion(doc,ranked(),state,'apply');
  assert.equal(doc.student[0].new_student_no,'20101');
  assert.deepEqual(require('../lib/promote').parsePromoteSheet(promoteBook(rowsFor(doc,r.list)).worksheets[0]),doc.promote_row);
});
test('S38 교과군·학기별 등급',()=>{
  const r=report(ranked().students[0]);
  assert.deepEqual(r.terms,[['1-1',2]]);
  assert.deepEqual(r.groups[1],['수학',2]);
  assert.equal(r.groups[0][1],null);
});

const { exam,examRoster,validateRooms }=require('../lib/exam');
const work=require('../lib/work');
function saved(t) {
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fake-work-'));
  t.after(()=>fs.rmSync(dir,{recursive:true}));
  return work.createWorkFile(dir,{schoolYear:2027,grade:2}).filePath;
}
test('S39 성적표 다시 열기',t=>{
  const file=saved(t),doc=work.readDoc(file);
  doc.promotion={rows:[mark]};
  work.writeDoc(file,doc);
  assert.deepEqual(report(ranking(work.readDoc(file).promotion).students[0]),report(ranked().students[0]));
});
function exams() {
  return {...fake(),assignment:[{student_no:'10117',subject_id:1,section_id:1}],section:[{id:1,subject_id:1}]};
}
test('S40 학기 선택과 이동반 누락',()=>{
  const d=exams();
  assert.equal(examRoster(d,1).subjects.length,0);
  assert.deepEqual(examRoster(d,2).subjects[0].missing,[]);
  d.assignment=[];
  assert.deepEqual(examRoster(d,2).subjects[0].missing,['10117']);
});
const rooms=[{name:'가',capacity:2,kind:'고사실'},{name:'나',capacity:3,kind:'자습실'}];
test('S40 학기 미지정 과목은 두 학기에서 선택하고 지정 과목은 해당 학기에만 표시',()=>{
  const doc=exams();
  doc.subject[0].semester=null;
  for(const term of [1,2]) {
    const c=examRoster(doc,term).subjects[0];
    assert.equal(c.unspecified,true);
    assert.equal(c.members.length,1);
  }
  doc.subject[0].semester=2;
  assert.equal(examRoster(doc,1).subjects.length,0);
});
test('S40 통합 이동반 201명과 학교 지정 과목을 원본 변경 없이 고사실에 배정',()=>{
  const student=Array.from({length:201},(_,i)=>({student_no:String(20101+i),name:'학생'+i}));
  const doc={student,subject:[{id:1,group:'선택',name:'물리',semester:null}],enrollment:[],
    section:[{id:3,subject_id:2}],assignment:student.map(s=>({student_no:s.student_no,section_id:3,subject_id:2})),
    block_group:[{group:'통합',mobile:{sem:2,sources:['선택'],required:[{id:2,name:'문학'}]}}]};
  assert.equal(examRoster(doc,2).subjects.length,0);
  assert.deepEqual(examRoster(doc,1).subjects.map(c=>c.key),['통합 · 물리','통합 · 문학']);
  exam(doc,'rooms',{term:1,rooms:Array.from({length:9},(_,i)=>({name:'고사실'+i,kind:'고사실',capacity:25}))});
  const result=exam(doc,'allocate',[{date:'2027-05-01',period:1,key:'통합 · 문학'}]);
  assert.equal(result.slots[0].groups.flatMap(g=>g.people).length,201);
  assert.equal(doc.subject.length,1);
  assert.equal(doc.enrollment.length,0);
  doc.block_group[0].mobile.required=[];
  assert.equal(exam(doc,'get').stale,true);
});
test('S41 정원과 실 중복',()=>{
  assert.throws(()=>validateRooms([...rooms,rooms[0]]));
  assert.throws(()=>validateRooms([{...rooms[0],capacity:0}]));
  assert.equal(exam(exams(),'rooms',{rooms,term:2}).term,2);
});

const { periods,splitRooms,allocate }=require('../lib/exam');
const entry={date:'2027-10-01',period:1,key:'2학기 · 화학Ⅱ'};
test('S42 날짜와 교시 저장',()=>{
  const doc=exams();
  exam(doc,'rooms',{term:2,rooms});
  exam(doc,'schedule',[entry]);
  assert.deepEqual(exam(doc,'get').entries,[entry]);
  assert.throws(()=>exam(doc,'schedule',[{...entry,date:'2027-02-30'}]));
});
test('S42 시험 날짜·교시 수·교시 시간과 실 위치 저장',()=>{
  const doc=exams();
  exam(doc,'rooms',{term:2,round:2,rooms:[{...rooms[0],location:'본관 3층'},rooms[1]]});
  const days=[{date:'2027-10-02',periods:2},{date:'2027-10-01',periods:3}],times=[['09:00','09:50'],['10:20','11:10']];
  const r=exam(doc,'days',{days,times});
  assert.equal(r.round,2);
  assert.deepEqual(r.days.map(d=>d.date),['2027-10-01','2027-10-02']);
  assert.deepEqual(exam(doc,'get').times,times);
  assert.equal(r.rooms[0].location,'본관 3층');
  assert.throws(()=>exam(doc,'days',{days:[days[0],days[0]],times}));
  assert.throws(()=>exam(doc,'days',{days,times:[['10:00','09:00']]}));
  assert.throws(()=>validateRooms([{...rooms[0],location:'가'.repeat(31)}]));
});
test('S43 중복·동시 응시',()=>{
  const d=examRoster(exams(),2);
  d.subjects.push({...d.subjects[0],key:'과학'});
  assert.throws(()=>periods(d,[entry,entry]),/중복/);
  assert.throws(()=>periods(d,[entry,{...entry,key:'과학'}]),/겹쳐/);
});
test('S43 겹친 칸을 그대로 두면 겹친 학생은 한 과목만 앉고 다른 과목은 따로 시험 명단에 남는다',t=>{
  const doc=exams(),file=saved(t);
  doc.subject.push({id:2,name:'생명과학Ⅱ',semester:2,group:'2학기'});
  doc.section.push({id:2,subject_id:2});
  for(const no of ['10117','10118']){doc.enrollment.push({student_no:no,subject_id:2});doc.assignment.push({student_no:no,subject_id:2,section_id:2});}
  const two=[entry,{...entry,key:'2학기 · 생명과학Ⅱ'}];
  exam(doc,'rooms',{term:2,rooms:[rooms[0],{...rooms[0],name:'다'},rooms[1]]});
  assert.throws(()=>exam(doc,'schedule',two),/겹쳐/);
  const keep={date:entry.date,period:1,keys:two.map(e=>e.key),ids:['10117']};
  exam(doc,'allocate',{entries:two,separate:[keep]});
  work.writeDoc(file,{...work.readDoc(file),...doc});
  const r=exam(work.readDoc(file),'get');
  assert.deepEqual(r.separate,[keep]);
  const slot=r.slots[0];
  const seated=slot.groups.flatMap(g=>g.people.map(p=>p.id));
  assert.equal(seated.filter(id=>id==='10117').length,1);
  assert.equal(new Set(seated).size,4);
  assert.deepEqual(slot.away.map(a=>[a.id,a.course,a.sits]),[['10117','2학기 · 생명과학Ⅱ','2학기 · 화학Ⅱ']]);
  // 되돌리면(결정을 빼면) 다시 겹쳐서 저장되지 않는다
  assert.throws(()=>exam(doc,'schedule',{entries:two,separate:[]}),/겹쳐/);
  // 과목을 다른 시간으로 옮기면 쓸모없어진 결정은 지운다
  assert.equal(exam(doc,'schedule',{entries:[entry,{...two[1],period:2}],separate:[keep]}).separate.length,0);
});
test('S44 과목 분리, 정원 부족, 여러 방 조합',()=>{
  const d=examRoster(exams(),2);
  assert.equal(allocate(d,rooms,[entry])[0].groups[0].people.length,1);
  const courses=[8,7].map(n=>({members:Array(n).fill(1)}));
  assert.throws(()=>splitRooms(courses,rooms),/부족/);
  const groups=splitRooms(courses,[7,5,3].map(capacity=>({capacity})));
  assert.deepEqual(groups.map(g=>g.people.length),[5,3,7]);
});

const { moveSeat, attendance, absentBook }=require('../lib/exam');
const slots=()=>allocate(examRoster(exams(),2),rooms,[entry]);
test('S45 응시와 자습 전원 일치',()=>{
  const groups=slots()[0].groups;
  assert.equal(groups[1].people.length,3);
  assert.equal(new Set(groups.flatMap(g=>g.people.map(p=>p.id))).size,4);
  assert.throws(()=>allocate(examRoster(exams(),2),[rooms[0]],[entry]),/자습실/);
});
test('S46 빈 실 이동과 용도 제한',()=>{
  const slot=slots()[0];
  assert.throws(()=>moveSeat(slot,rooms,{from:'가',to:'나',id:'10117'}));
  moveSeat(slot,[...rooms,{...rooms[0],name:'다'}],{from:'가',to:'다',id:'10117'});
  assert.equal(slot.groups.find(g=>g.name==='다').people[0].no,'10117');
});
test('S46 실 이름이 같으면 정원을 줄여도 배정이 남고(자리 넘침) 과목 한 덩어리를 한 번에 옮긴다',()=>{
  const doc=exams();
  const list=[rooms[0],{name:'다',capacity:2,kind:'고사실'},rooms[1]];
  exam(doc,'rooms',{term:2,rooms:list});
  const id=exam(doc,'allocate',[entry]).slots[0].id;
  const r=exam(doc,'rooms',{term:2,rooms:[{...list[0],location:'본관'},list[1],{...rooms[1],capacity:2}]});
  assert.equal(r.stale,false);
  const study=r.slots[0].groups.find(g=>g.name==='나');
  assert.deepEqual([study.people.length,study.capacity],[3,2]);
  assert.equal(r.slots[0].groups.find(g=>g.name==='가').location,'본관');
  const moved=exam(doc,'group',{slot:id,from:'가',to:'다',ids:['10117']});
  assert.deepEqual(moved.slots[0].groups.filter(g=>g.kind==='고사실').map(g=>[g.name,g.people.length]),[['다',1]]);
  assert.throws(()=>exam(doc,'group',{slot:id,from:'나',to:'가',ids:['10118']}),/실/);
  assert.equal(exam(doc,'rooms',{term:2,rooms:[{...list[0],name:'라'},list[1],rooms[1]]}).stale,true);
});
test('S47 결시 표시를 작업 파일에 저장하고 결시생 명단 엑셀로 낸다',async t=>{
  const doc=exams(),file=saved(t);
  exam(doc,'rooms',{term:2,rooms});
  const id=exam(doc,'allocate',[entry]).slots[0].id;
  assert.throws(()=>exam(doc,'absent',{slot:id,student:'10118',reason:'질병 결시'}),/학생/);
  assert.throws(()=>exam(doc,'absent',{slot:id,student:'10117',reason:'늦잠'}),/사유/);
  exam(doc,'absent',{slot:id,student:'10117',reason:'질병 결시'});
  work.writeDoc(file,{...work.readDoc(file),...doc});
  const r=exam(work.readDoc(file),'get');
  assert.deepEqual(r.absent,{[id]:{10117:'질병 결시'}});
  const book=new Excel.Workbook();
  await book.xlsx.load(await absentBook(r.slots,r.absent).xlsx.writeBuffer());
  assert.deepEqual(book.worksheets[0].getRow(2).values.slice(1),['2027-10-01',1,'가','2학기 · 화학Ⅱ','10117','학생017','질병 결시']);
  assert.throws(()=>absentBook(r.slots,exam(doc,'absent',{slot:id,student:'10117',reason:null}).absent),/결시/);
});
test('S47 고사실 출석부 엑셀 다시 읽기',async()=>{
  const book=new Excel.Workbook();
  await book.xlsx.load(await attendance(slots()).xlsx.writeBuffer());
  assert.equal(book.worksheets[0].getCell('D2').text,'가');
  assert.equal(book.worksheets[1].getCell('C4').text,'학생017');
  assert.equal(book.worksheets.length,2);
});

test('S48 자습실 출석부에 응시자 제외',()=>{
  const ws=attendance(slots(),'자습실').worksheets[1];
  assert.deepEqual(ws.getColumn(2).values.slice(4),['10118','10119','10120']);
});
test('S49 다시 열기와 변경된 명단 출력 차단',t=>{
  const doc=exams(),file=saved(t);
  exam(doc,'rooms',{term:2,rooms});
  exam(doc,'allocate',[entry]);
  work.writeDoc(file,{...work.readDoc(file),...doc});
  const loaded=work.readDoc(file);
  assert.equal(exam(loaded,'get').slots.length,1);
  loaded.student[1].name='학생099';
  assert.equal(exam(loaded,'get').stale,true);
  assert.throws(()=>exam(loaded,'attendance','고사실'),/다시 배정/);
});

test('S49 기존 네 자리 학번과 성적 대조 및 변경 안내',()=>{
  const doc=fake(),state={};
  doc.student=doc.student.map(s=>({...s,student_no:s.student_no.replace('10','1')}));
  doc.enrollment[0].student_no='1117';
  const r=promotion(doc,ranked(),state,'assign',{count:2,limits:{},pairs:[]});
  assert.equal(r.list.length,4);
  assert.equal(r.list[0].only,'');
  promotion(doc,ranked(),state,'apply');
  assert.equal(doc.student[0].new_student_no,'2101');
  doc.student[1].gender='남';
  assert.equal(promotion(doc,ranked(),state,'get').review,true);
});
test('S49 동기화 위치 성적 가져오기 차단',async t=>{
  const file=saved(t),dir=path.join(path.dirname(file),'OneDrive');
  fs.mkdirSync(dir);
  const dest=path.join(dir,'fake.gyojeom');
  fs.copyFileSync(file,dest);
  const result=await require('../lib/school')({},null,dest,'promote','import');
  assert.match(result.error,/동기화/);
});

test('S44 같은 과목의 실별 인원을 균등하게 나누고 작은 실 정원을 지킨다',()=>{
  for(const [n,caps,counts] of [[201,Array(9).fill(25),[23,23,23,22,22,22,22,22,22]],[51,[30,20,8],[23,20,8]],[31,[30,30],[16,15]]]){
    const members=Array.from({length:n},(_,i)=>i);
    const groups=splitRooms([{key:'수학',members}],caps.map(capacity=>({capacity})));
    assert.deepEqual(groups.map(g=>g.people.length),counts);
    assert.deepEqual(groups.flatMap(g=>g.people),members);
  }
});

test('4열 7행에 25명을 학번순으로 배치하고 남은 3석은 명단에 넣지 않는다',()=>{
  const doc=exams();
  doc.student=Array.from({length:25},(_,i)=>({student_no:String(20125-i),name:'학생'+i}));
  doc.enrollment=doc.student.map(s=>({student_no:s.student_no,subject_id:1}));
  doc.assignment=doc.enrollment.map(e=>({...e,section_id:1}));
  exam(doc,'rooms',{term:2,rooms:[{name:'교실',kind:'고사실',columns:4,rows:7,capacity:28}]});
  const result=exam(doc,'allocate',[entry]);
  const group=result.slots[0].groups[0];
  assert.equal(group.columns*group.rows-group.people.length,3);
  assert.deepEqual(group.people.map(p=>p.no),Array.from({length:25},(_,i)=>String(20101+i)));
  assert.equal(attendance(result.slots).worksheets[1].rowCount,28);
});
test('지금 나이스 원본 양식: 띄어 쓴 머리글·합친 칸·쪽마다 끼는 줄·체육·예술 부분·교양교과',async t=>{
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'neis-grades-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true}));
  const wb=new Excel.Workbook(),ws=wb.addWorksheet('sheet1');
  const put=(r,cells)=>{for(const [c,v] of Object.entries(cells)) ws.getCell(r,+c).value=v;};
  const merge=(r,a,b)=>ws.mergeCells(r,a,r,b);
  const head=r=>{put(r,{2:'번 호',3:'성 명',4:'학 년',5:'학 기',7:' 교 과',9:'과 목',12:'학 점',14:'원점수/\n과목평균',16:'성취도',23:'석차\n등급',24:'수강자수',26:'비 고'});merge(r,5,6);merge(r,14,15);};
  put(4,{6:'학교생활기록부 교과학습발달상황'}); put(6,{2:'2학년 1반'}); merge(6,2,7);
  head(7);
  put(8,{2:'1',3:'강하나',4:'1',5:'1',7:'국어',9:'공통국어1',12:'4',14:'77/67.2',16:'B',23:'2',24:'210'}); merge(8,5,6); merge(8,14,15);
  put(9,{2:'1',3:'강하나',4:'2',5:'1',7:'사회(역사/도덕포함)',9:'사회문제 탐구',12:'4',14:'88/79.8',16:'B',23:'·',24:'75'});
  put(10,{2:'이수학점 합계',12:'8'}); merge(10,2,11); merge(10,14,15); // 값 없는 합친 칸: 예전엔 여기서 멈췄다
  put(11,{11:'1',12:'/',13:'2',18:'○○고등학교'}); merge(11,18,26);
  head(12);
  put(13,{2:'2',3:'김둘',4:'1',5:'1',7:'국어',9:'공통국어1',12:'4',14:'60/67.2',16:'C',23:'4',24:'210'});
  put(14,{2:'<체육·예술 / 과학탐구실험>'});
  put(15,{2:'번 호',3:'성  명',4:'학 년',5:'학 기',7:'교 과',10:'과 목',17:'학 점',21:'성취도',25:'비 고'});
  put(16,{2:'1',3:'강하나',4:'1',5:'1',7:'체육',10:'체육1',17:'2',21:'A'}); merge(16,25,26);
  put(17,{2:'<교양교과>'});
  put(18,{2:'번 호',3:'성  명',4:'학 년',5:'학 기',7:'교 과',10:'과 목',16:'학 점',21:'이수여부',25:'비 고'});
  put(19,{2:'2',3:'김둘',4:'2',5:'1',7:'교양',10:'공중 보건',16:'2',21:'P'});
  const file=path.join(tmp,'2-1.xlsx');
  await wb.xlsx.writeFile(file);
  const {rows,files}=await importScores([file],3);
  assert.deepEqual(files.map(f=>[f.state,f.warnings]),[['done',[]]]);
  assert.deepEqual(rows.map(r=>[r.no,r.name,r.subject,r.units,r.grade,r.level]),[
    ['20101','강하나','공통국어1',4,2,'B'],['20101','강하나','사회문제 탐구',4,null,'B'],
    ['20102','김둘','공통국어1',4,4,'C'],['20101','강하나','체육1',2,null,'A']]); // 교양교과(이수 P)는 순위에 안 써서 뺀다
  assert.deepEqual([rows[0].raw,rows[0].mean,rows[0].size],[77,67.2,210]);
});
test('성취도 환산 기본값: 9등급제는 엑셀 매크로 값, 5등급제는 A~E, 정하지 않았으면 기본값으로 계산',()=>{
  const { defaultConversions } = require('../lib/ranking');
  const row=(no,subject,grade,level)=>({no,name:'학생'+no,year:1,term:1,group:'국어',subject,units:2,grade,level,key:'1 · 1 · 국어 · '+subject,raw:null,mean:null,sd:null});
  const five=[row('10101','국어',1,'A'),row('10101','체육',null,'A'),row('10102','국어',5,'E'),row('10102','체육',null,'E')];
  assert.deepEqual(defaultConversions(five).map(c=>[c.level,c.grade,c.raw,c.z]),[['A',1,100,1.7],['E',5,20,-1.7]]);
  const nine=[row('10101','국어',7,'C'),row('10101','체육',null,'B'),row('10102','체육',null,'D')];
  assert.deepEqual(defaultConversions(nine).map(c=>[c.level,c.grade,c.raw,c.z]),[['B',3,80,0.74],['D',null,null,null]]);
  // 아무 값도 안 정했으면(빈 칸) 기본값으로 체육도 순위에 들어간다
  const r=ranking({rows:five,conversions:[{level:'A',grade:null,raw:null,z:null},{level:'E',grade:null,raw:null,z:null}]});
  assert.equal(r.skipped,0);
  assert.equal(r.scale,5);
  assert.equal(r.students.find(s=>s.no==='10101').grade,1);
  // 직접 정한 값이 기본값보다 앞선다
  const mine=ranking({rows:five,conversions:[{level:'A',grade:3,raw:null,z:null},{level:'E',grade:3,raw:null,z:null}]});
  assert.equal(mine.students.find(s=>s.no==='10101').grade,2);
});
test('전출·위탁 기간에 든 시험만 응시 대상과 자습실에서 빼고, 기록이 생기면 기존 배정을 다시 하게 한다',()=>{
  const student=Array.from({length:30},(_,i)=>({student_no:String(20101+i),name:'학생'+i}));
  const doc={student,subject:[{id:1,group:'선택',name:'물리',semester:null}],enrollment:[],section:[{id:3,subject_id:2},{id:5,subject_id:4}],
    assignment:student.flatMap(s=>[{student_no:s.student_no,section_id:3,subject_id:2},{student_no:s.student_no,section_id:5,subject_id:4}]),
    block_group:[{group:'통합',mobile:{sem:2,sources:['선택'],required:[{id:2,name:'문학'},{id:4,name:'화학'}]}}]};
  exam(doc,'rooms',{term:1,rooms:[{name:'고사실1',kind:'고사실',capacity:40},{name:'자습실',kind:'자습실',capacity:40}]});
  const plan=[{date:'2027-05-03',period:1,key:'통합 · 문학'},{date:'2027-06-10',period:1,key:'통합 · 화학'}];
  exam(doc,'allocate',plan);
  doc.operations=[{no:'20103',type:'학급 변경',start:'2027-05-01',end:''}];
  assert.equal(exam(doc,'get').stale,false); // 전출·위탁 기록이 없으면 업데이트 전 배정을 그대로 쓴다
  doc.operations=[{no:'20101',type:'전출',start:'2027-06-01',end:''},{no:'20102',type:'위탁교육',start:'2027-05-01',end:'2027-05-31'},{no:'20103',type:'학급 변경',start:'2027-05-01',end:''}];
  assert.equal(exam(doc,'get').stale,true);
  const [may,june]=exam(doc,'allocate',plan).slots;
  const ids=s=>s.groups.flatMap(g=>g.people.map(p=>p.id));
  assert.deepEqual([ids(may).length,ids(may).includes('20102'),ids(may).includes('20101')],[29,false,true]);
  assert.deepEqual([ids(june).length,ids(june).includes('20101'),ids(june).includes('20102'),ids(june).includes('20103')],[29,false,true,true]);
});
test('교사 부담 감독은 같은 학년도 다른 학년 작업의 유효한 고사 감독까지 학기별로 합친다',()=>{
  const {staff}=require('../lib/operations');
  const make=()=>{const student=Array.from({length:4},(_,i)=>({student_no:String(20101+i),name:'학생'+i}));
    const d={student,subject:[{id:1,group:'선택',name:'물리',semester:null}],enrollment:[],section:[{id:3,subject_id:2}],
      assignment:student.map(s=>({student_no:s.student_no,section_id:3,subject_id:2})),
      block_group:[{group:'통합',mobile:{sem:2,sources:['선택'],required:[{id:2,name:'문학'}]}}]};
    exam(d,'rooms',{term:1,rooms:[{name:'고사실1',kind:'고사실',capacity:10}]});
    exam(d,'allocate',[{date:'2027-05-03',period:1,key:'통합 · 문학'}]);return d};
  const a=make(),b=make();
  a.exam.schedules['1'].staff={rows:[{teacher:'t1'}]};b.exam.schedules['1'].staff={rows:[{teacher:'t1'},{teacher:'t2'}]};
  assert.deepEqual(staff(a,[b,null]).flatMap(e=>e.rows).map(r=>r.teacher),['t1','t1','t2']);
  b.student.pop();
  assert.deepEqual(staff(a,[b]).flatMap(e=>e.rows).map(r=>r.teacher),['t1']); // 명단이 바뀐 학년은 다시 배정 전까지 빼고 센다
});
test('진급번호를 붙일 수 없으면 이유마다 학생 수와 예시를 알려 준다',()=>{
  const {blockers}=require('../lib/promotion');
  const ok={no:'20101',name:'가',room:1,problem:''};
  assert.deepEqual(blockers({work:{grade:3}},[ok],''),[]);
  const list=[ok,{no:'30102',name:'나',room:2,problem:''},{no:'2-1-3',name:'다',room:1,problem:''},{no:'20104',name:'라',room:null,problem:'미배정'},{no:'20105',name:'마',room:1,problem:'조건 위반',only:'이름 불일치'}];
  const r=blockers({work:{grade:3}},list,'');
  assert.deepEqual(r.map(x=>[x.label,x.count]),[['반을 정하지 않은 학생',1],['배정 조건에 맞지 않는 학생',1],['성적과 수강신청의 이름이 다른 학생',1],['구학번이 4~5자리 숫자가 아닌 학생',1],['구학번 학년이 2학년이 아닌 학생',1]]);
  assert.deepEqual(r.at(-1).names,['나 30102']);
  assert.match(blockers({work:{grade:3}},list,'분리 필요 학번을 확인해 주세요.')[0].label,/분리 필요/);
});

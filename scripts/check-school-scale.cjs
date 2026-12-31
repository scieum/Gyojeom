// 가상 학교 한 학년도. 실제 파일과 섞이지 않도록 매번 새 폴더를 사용한다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Workbook } = require('exceljs');
const zip = require('jszip');
const { makeStudents, GROUPS } = require('./fixtures');
const lib = name => require('../lib/' + name);
const work = lib('work'), cur = lib('curriculum'), schedule = lib('schedule');
const exam = lib('exam'), neis = lib('export');
const seq = n => Array.from({length:n}, (_,i) => i);
const out = path.resolve('outputs');
fs.mkdirSync(out, {recursive:true});
const classes=Number(process.argv[2]||10);
assert.ok([10,1,3,5].includes(classes),'학년당 학급 수는 10, 1, 3, 5 중 하나');
const size=classes===10?30:24;
const count=size*classes, sections=Math.ceil(classes/2), capacity=count/(2*sections);
const root=fs.mkdtempSync(path.join(out,'school'+count*3+'-'));
console.log(root);
const year = 2027;
const terms = [1,2];
const file = name => path.join(root,name);
const info = [];
async function readBook(f) {
  const wb = new Workbook();
  await wb.xlsx.readFile(f);
  return wb;
}

// 매 두 학생은 서로 반대 과목을 선택한다. 과목마다 학년 인원의 절반이 신청한다.
async function enrollment(grade, names, f) {
  const wb = new Workbook(), ws = wb.addWorksheet('신청');
  ws.addRow([year+'학년도 '+grade+'학년 수강신청']);
  ws.addRow([]);
  for (const i of [0,1]) {
    ws.mergeCells(2,5+i*12,2,16+i*12);
    ws.getCell(2,5+i*12).value=GROUPS[i].label;
  }
  ws.addRow(['순번','학번','이름','성별',...names]);
  const expected = [];
  makeStudents(count,classes).forEach((s,i)=>{
    const no = (grade-1)+s.student_no.slice(1);
    const picks = names.map((name,j)=>{
      const code = Math.floor(i/2)*37 + Math.floor(j/12)*13;
      if (((code >> Math.floor(j%12/2)) & 1) !== ((i+j)%2)) return null;
      expected.push(no+'/'+name);
      return 1;
    });
    ws.addRow([i+1,no,s.name,s.gender,...picks]);
  });
  await wb.xlsx.writeFile(f);
  return expected.sort();
}

async function gradeRun(grade) {
  const dir = file(grade+'학년');
  fs.mkdirSync(dir);
  const at = name => path.join(dir,name);
  const names = GROUPS.flatMap(g=>g.subjects.map(n=>grade+'학년 '+n));
  const c = cur.emptyCurriculum(year-grade+1);
  c.classes=classes;
  const sem = (grade-1)*2;
  c.groups = terms.map(t=>({name:grade+'-'+t+' 선택',sem:sem+t-1,min:6,max:6,credits:18}));
  const fixed = ['국어','수학','영어','체육'];
  c.subjects = [...names,...fixed].map((name,i)=>({
    id:i+1,name,area:i<24?'학생선택':'학교지정',type:'일반선택',category:i<24?'과학':name,
    note:'',credit:3,group:c.groups[Math.floor(i/12)]?.name,
    sems:seq(6).map(j=>j===sem+Math.floor(i/12)&&i<24 || i>=24 && [sem,sem+1].includes(j)?3:0)
  }));
  const cf=file(c.entry_year+'학년도_입학_편제표.gyojeom');
  cur.writeCurriculum(cf,c);
  const saved=cur.readCurriculum(cf), summary=cur.curriculumSummary(saved);
  await lib('curriculum-submit').writeSubmission(saved,at('편제표.xlsx'));
  assert.ok((await readBook(at('편제표.xlsx'))).worksheets.length);
  const hw=at('편제표.hwpx');
  fs.writeFileSync(hw,await lib('curriculum-hwpx').build(saved,'horizontal'));
  const xml=await (await zip.loadAsync(fs.readFileSync(hw),{checkCRC32:true})).file('Contents/section0.xml').async('string');
  for (const name of names) assert.ok(xml.includes(name),name);
  const {filePath}=work.createWorkFile(root,{schoolYear:year,grade});
  const expected=await enrollment(grade,names,at('신청.xlsx'));
  const doc=lib('enroll').applyEnroll(work.readDoc(filePath),await lib('enroll').readEnrollFile(at('신청.xlsx')),'신청.xlsx');
  const key = a=>a.student_no+'/'+doc.subject.find(s=>s.id===a.subject_id).name;
  assert.deepEqual(doc.enrollment.map(key).sort(),expected);
  assert.equal(doc.student.length,count);
  const updates=[];
  for (const g of summary.groups) {
    const link=lib('plan-enrollment').connect(doc,summary,g.sem,[g]);
    assert.equal(link.size,count,link.note);
    updates.push(...lib('plan-enrollment').changes(doc,link.links,{groups:[{blocks:seq(6).map(()=>({width:3}))}]}));
  }
  const state={}, result={students:[]}, promote=lib('promotion').promotion;
  promote(doc,result,state,'assign',{count:classes,limits:{},pairs:[]});
  assert.ok(promote(doc,result,state,'apply',{}).applied);
  assert.equal(new Set(doc.student.map(s=>s.new_student_no)).size,count);
  for (const i of seq(classes)) assert.equal(doc.student.filter(s=>s.new_class===i+1).length,size);
  await lib('promotion').promoteBook(doc.promote_row).xlsx.writeFile(at('진급반.xlsx'));
  lib('sections').applySections(doc,{
    groups:GROUPS.map(g=>({group:g.label,blocks:'6'})),
    subjects:doc.subject.map(s=>({id:s.id,sections:String(sections),max:String(capacity)}))
  });
  lib('plan-enrollment').apply(doc,updates);
  schedule.placeBlocks(doc);
  schedule.assignStudents(doc);
  const assign=schedule.assignSummary(doc);
  assert.deepEqual(work.confirmBlockers({assign,promote:lib('promote').promoteSummary(doc)}),[]);
  assert.deepEqual(doc.assignment.map(key).sort(),expected);
  for (const x of doc.section) assert.equal(doc.assignment.filter(a=>a.section_id===x.id&&a.subject_id===x.subject_id).length,capacity);
  work.writeDoc(filePath,work.setConfirmed(doc,true));
  const reopened=work.readDoc(filePath);
  assert.deepEqual(reopened.assignment,doc.assignment);
  const folder=at('나이스');
  const files=await neis.writeNeis(reopened,folder,{});
  assert.equal(files.length,24*sections);
  const actual=[];
  for(const f of files) {
    const rows=(await readBook(path.join(folder,f.name))).worksheets[0].getSheetValues().slice(2);
    assert.equal(rows.length,capacity);
    for(const r of rows) {
      const s=doc.student.find(s=>s.new_class===+r[6]&&s.new_number===+r[7]);
      assert.equal(r[8],s.name);
      actual.push(s.student_no+'/'+f.subject);
    }
  }
  assert.deepEqual(actual.sort(),expected);
  console.log(grade+'학년 배정·나이스 확인',actual.length);
  return {grade,doc:reopened,filePath,at};
}

async function midterm({grade,doc,filePath,at},term,annual){
  const rooms=['고사실','자습실'].flatMap(kind=>seq(sections).map(i=>({name:grade+'학년 '+kind+(i+1),kind,capacity})));
  const data=exam.exam(doc,'rooms',{term,rooms,round:1});
  assert.equal(data.subjects.length,12);
  const entries=data.subjects.map(({key},i)=>({key,date:year+(term===1?'-04-':'-10-')+(26+Math.floor(i/3)),period:i%3+1}));
  assert.throws(()=>exam.allocate(data,rooms.slice(0,-1),entries),/자습실 정원/);
  const view=exam.exam(doc,'allocate',entries);
  const {slots}=view;
  const staff=lib('exam-staff').staffView(root,doc,annual,view,'staff',{halls:0,excluded:[],avoidSubject:true});
  assert.deepEqual(staff.warnings,[]);
  assert.equal(slots.length,12);
  for(const slot of slots){
    const key=entries.find(e=>e.date===slot.date&&e.period===slot.period).key;
    const expected=new Set(data.subjects.find(s=>s.key===key).members.map(s=>s.id));
    const seen=new Set();
    for(const g of slot.groups){
      assert.ok(g.people.length<=g.capacity);
      for(const s of g.people){
        assert.equal(expected.has(s.id),g.kind==='고사실');
        seen.add(s.id);
      }

    }
    assert.equal(seen.size,count);
  }
  work.writeDoc(filePath,doc);
  assert.deepEqual(exam.exam(work.readDoc(filePath),'view').slots,slots);
  for(const kind of ['고사실','자습실']){
    const f=at(term+'학기 중간고사 '+kind+'.xlsx');
    await exam.attendance(slots,kind).xlsx.writeFile(f);
    const sheets=(await readBook(f)).worksheets.slice(1);
    const groups=slots.flatMap(s=>s.groups.filter(g=>g.kind===kind));
    assert.equal(sheets.length,groups.length);
    sheets.forEach((ws,i)=>assert.deepEqual(ws.getSheetValues().slice(4).map(r=>r[2]),groups[i].people.map(s=>s.no)));
  }
}

async function semester(school,term){
  const tf=lib('timetable-file'), data=tf.openYear(root,year);
  data.periods=[7,7,6,7,6];
  data.fixed=[0,1,3].map(day=>({day,period:6,name:'창체'}));
  const n=sections*2, k=classes===10?9:classes===5?3:2;
  const pools={'선택1':n,'선택2':n,'선택3':n,국어:k,수학:k,영어:k,체육:classes===10?8:k};
  data.examPolicy={separate:false,weights:[3,2,1,1]};
  data.teachers=Object.entries(pools).flatMap(([dept,n])=>seq(n).map(i=>({
    id:dept+'-'+(i+1),name:dept+' 교사'+(i+1),dept,standard:18
  })));
  const {grades,problems}=tf.gather(root,year,term);
  assert.deepEqual(problems,[]);
  const subjects=grades.flatMap(g=>g.subjects);
  for(const dept of Object.keys(pools)){
    const ids=data.teachers.filter(t=>t.dept===dept).map(t=>t.id);
    const list=subjects.filter(s=>(s.fixed?s.name:'선택'+s.grade)===dept);
    const autoFill={ids,subjects:list.map(s=>({id:s.key,hours:s.hours,count:s.sections.length}))};
    assert.deepEqual(lib('timetable-task').applyPatch(data,term,{autoFill},()=>grades),[]);
  }
  const built=tf.buildInput(root,data,term);
  assert.deepEqual(built.problems,[]);
  const {input}=built;
  assert.deepEqual(lib('timetable-precheck').precheck(input),[]);
  const result=lib('timetable').solve(input,{ms:10000,iterations:30000});
  assert.deepEqual(result.hard,[]);
  const occupied=new Set(),hours=new Map();
  for(const p of result.placed){
    const l=input.lessons.find(l=>l.id===p.lesson);
    assert.ok(l.teachers.length);
    assert.ok(!input.fixed.some(f=>f.day===p.day&&f.period===p.period));
    for(const id of [...l.teachers,...l.groups]){
      const k=id+'/'+p.day+'/'+p.period;
      assert.ok(!occupied.has(k),k);
      occupied.add(k);
      hours.set(id,(hours.get(id)||0)+1);
    }
  }
  for(const g of grades) for(const cls of g.classes) assert.equal(hours.get(cls),30);
  // 저장한 분반과 시간표를 학생별로 다시 연결해 신청한 여섯 과목의 수업을 확인한다.
  for(const {grade,doc} of school){
    const g=grades.find(g=>g.grade===grade);
    const blocks=new Map(g.blocks.flatMap(b=>b.sections.map(id=>[id,b.key])));
    const byStudent=new Map(doc.student.map(s=>[s.student_no,[]]));
    for(const a of doc.assignment){
      const block=blocks.get(grade+':s'+a.section_id);
      if(block) byStudent.get(a.student_no).push(block);
    }
    for(const s of doc.student){
      const selected=byStudent.get(s.student_no);
      assert.equal(selected.length,6);
      assert.equal(new Set(selected).size,6);
      const cls=grade+'-'+s.new_class;
      const own=input.lessons.filter(l=>l.groups.length===1 && l.groups[0]===cls && !built.details[l.id]);
      const ids=new Set([...selected,...own.map(l=>l.id)]);
      const cells=result.placed.filter(p=>ids.has(p.lesson));
      assert.equal(cells.length,30);
      assert.equal(new Set(cells.map(p=>p.day+'/'+p.period)).size,30);
    }
  }
  const load=input.teachers.map(t=>hours.get(t.id));
  const total=3*(12*classes+36*sections);
  assert.equal(load.reduce((a,b)=>a+b,0),total);
  assert.equal(lib('teacher-hours').termHours({grades}).total,total);
  data.terms[term].result={...result,inputKey:tf.inputKey(built),at:new Date().toISOString()};
  tf.writeYear(root,data);
  const f=file(term+'학기 교사 시간표.xlsx');
  await lib('timetable-export').writeTeacherBook(input,result,f);
  const wb=await readBook(f);
  assert.equal(wb.worksheets.length,load.length+2);
  assert.deepEqual(wb.worksheets[0].getSheetValues().slice(2).map(r=>r[3]),load);
  let jobs;
  for(const g of school) await midterm(g,term,data);
  const doc=work.readDoc(school[2].filePath);
  const view=exam.exam(doc,'get');
  const staff=lib('exam-staff').staffView(root,doc,data,view,'get');
  assert.deepEqual(staff.omitted,[]);
  assert.deepEqual(staff.warnings,[]);
  jobs=staff.published;
  assert.equal(jobs.length,12*3*3*sections);
  const duty=lib('exam-export').reportBook({...view,year,staff},{kind:'duty'});
  await duty.book.xlsx.writeFile(file(term+'학기 감독표.xlsx'));
  assert.equal(new Set(jobs.map(j=>j.slot+'/'+j.teacher)).size,jobs.length);
  assert.equal(tf.inputKey(tf.buildInput(root,tf.openYear(root,year),term)),tf.inputKey(built));
  const row={term,students:count*3,total,teachers:load.length,hours:[Math.min(...load),Math.max(...load)],soft:result.soft.length,duties:jobs.length};
  info.push(row);
  console.log(row);
}

async function main(){
  const school=[];
  for(const g of [1,2,3]) school.push(await gradeRun(g));
  for(const term of terms) await semester(school,term);
  fs.writeFileSync(file('검사결과.json'),JSON.stringify(info,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});

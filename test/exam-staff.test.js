const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const tf=require('../lib/timetable-file');
const work=require('../lib/work');
const school=require('../lib/school');
const {policy,assign}=require('../lib/exam-staff');
const {attendance}=require('../lib/exam');
const weights=[3,2,1,1];
const config={halls:1,excluded:[],avoidSubject:true};

test('전 학년 연가 · 기존 감독표 충돌, 출력 차단, 재배정, 수동 교체 및 삭제',async t=>{
  const {second,third}=fixture(t,9);
  const date='2027-05-03';
  for(const run of [second,third]){
    await allocate(run,1,1,date);
    await run('staff',config);
  }
  const original=(await second('get')).staff.config.rows;
  const id=original[0].teacher;
  const entry={id,kind:'연가',from:date,to:'2027-05-05',first:1,last:12};
  const saved=(await third('leave',entry)).staff;
  assert.equal(saved.conflicts[0].grade,2);
  assert.match(saved.warnings.join(),/2학년.*1교시.*복무/);
  assert.match((await second('report',{kind:'teachers'})).error,/복무/);
  assert.deepEqual((await second('get')).staff.config.rows,original);
  assert.match((await second('leave',entry)).error,/겹칩니다/);
  const fresh=(await second('staff',config)).staff;
  assert.equal(fresh.published.length,8);
  assert.ok(fresh.published.every(j=>j.teacher!==id));
  assert.match((await second('manual',{index:0,teacher:id})).error,/불가/);
  await third('leave',{remove:saved.leave[0].key});
  assert.equal((await second('manual',{index:0,teacher:id})).staff.config.rows[0].teacher,id);
});

test('특정 교시 출장과 하루 연가로 감독이 한 명 부족하면 이전 표를 보존한다',async t=>{
  const {second}=fixture(t,5);
  const date='2027-05-03';
  await allocate(second,1,1,date);
  const entry={kind:'출장',id:'t0',from:date,to:date,first:2,last:3};
  for(const bad of [{first:0},{last:13},{first:4},{from:'2027-02-29'},{to:'2027-05-02'},{id:'없는교사'}])
    assert.ok((await second('leave',{...entry,...bad})).error);
  await second('leave',entry);
  assert.deepEqual((await second('get')).staff.unavailable,[]);
  await second('leave',{...entry,first:1,last:1});
  const rows=(await second('staff',config)).staff.config.rows;
  assert.ok(rows.every(j=>j.teacher!=='t0'));
  await second('leave',{...entry,id:'t1',kind:'연가',first:1,last:12});
  assert.match((await second('staff',config)).error,/부족/);
  assert.deepEqual((await second('get')).staff.config.rows,rows);
  await allocate(second,1,2,'2027-05-04');
  assert.deepEqual((await second('get')).staff.unavailable,[]);
});

function fixture(t,n=8){
  const dir=fs.mkdtempSync(require('node:path').join(os.tmpdir(),'exam-staff-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const year=tf.newYear(2027);
  year.teachers=Array.from({length:n},(_,i)=>({id:'t'+i,name:'교사'+i}));
  year.examPolicy={separate:true,weights};
  tf.writeYear(dir,year);
  function gradeFile(grade){
    const {filePath}=work.createWorkFile(dir,{schoolYear:2027,grade});
    const doc=work.readDoc(filePath);
    doc.student=Array.from({length:4},(_,i)=>({student_no:String(grade*10000+101+i),name:'학생'+i}));
    for(const id of [1,2]){
      doc.subject.push({id,group:'선택',name:'수학',semester:id});
      doc.section.push({id,subject_id:id});
      for(const s of doc.student.slice(0,3)){
        const e={student_no:s.student_no,subject_id:id};
        doc.enrollment.push(e);
        doc.assignment.push({...e,section_id:id});
      }
    }
    work.writeDoc(filePath,doc);
    return (action,payload)=>school(null,null,filePath,'exam',action,payload);
  }
  return {dir,year,second:gradeFile(2),third:gradeFile(3)};
}
async function allocate(run,term,round,date){
  await run('rooms',{term,rooms:[{name:'가',kind:'고사실',capacity:25},{name:'나',kind:'자습실',capacity:25}]});
  await run('round',round);
  const result=await run('allocate',[{date,period:1,key:'선택 · 수학'}]);
  assert.equal(result.error,undefined);
  return result;
}
const sum=s=>s.stats.reduce((n,t)=>n+t.points.reduce((a,b)=>a+b,0),0);
test('고3 별도 실시 전환 시 5회와 4회 집계가 바뀌고 모든 학년 기록과 점수는 보존된다',async t=>{
  const {second,third}=fixture(t);
  for(const [i,[run,term,round]] of [[second,1,1],[second,1,2],[second,2,1],[second,2,2],[third,2,2]].entries()){
    await allocate(run,term,round,'2027-10-0'+(i+1));
    const {staff}=await run('staff',config);
    assert.equal(sum(staff),(i+1)*7);
  }
  const points=s=>s.stats[0].points.map((_,i)=>s.stats.reduce((n,t)=>n+t.points[i],0));
  const a=(await second('get')).staff;
  assert.deepEqual(points(a),[7,7,7,7,7]);
  const totals=a.stats.map(s=>s.points.reduce((x,y)=>x+y,0));
  assert.ok(Math.max(...totals)-Math.min(...totals)<=3);
  await second('policy',{separate:false,weights});
  assert.deepEqual(points((await third('get')).staff),[7,7,7,14]);
  await third('policy',{separate:true,weights:[4,2,1,1]});
  assert.deepEqual(points((await second('get')).staff),[8,8,8,8,8]);
  assert.equal(sum((await second('staff',config)).staff),40);
  assert.equal((await second('round',1)).entries[0].date,'2027-10-03');
});
test('전 학년 같은 교시 중복 방지 및 수동 교환 검증',async t=>{
  const {second,third}=fixture(t);
  for(const run of [second,third])await allocate(run,2,2,'2027-11-03');
  const a=(await second('staff',config)).staff.config.rows;
  const b=(await third('staff',config)).staff.config.rows;
  assert.equal(new Set([...a,...b].map(j=>j.teacher)).size,8);
  assert.match((await second('manual',{index:0,teacher:b[0].teacher})).error,/겹쳐/);
  const result=await second('manual',{index:0,teacher:a[1].teacher});
  assert.equal(result.staff.config.rows[1].teacher,a[0].teacher);
  assert.equal(sum(result.staff),14);
});
test('담당 교과, 감독 불가, 출강과 교사 부족을 확인하고 실패 시 이전 표 유지',async t=>{
  const {dir,year,second}=fixture(t,6);
  year.terms[1].takes={'2:수학':{t0:1,t1:1}};
  year.teachers[2].away=[{term:1,day:0,period:0,kind:'teach'}];
  tf.writeYear(dir,year);
  const slot=(await allocate(second,1,1,'2027-05-03')).slots[0].id;
  const excluded=[{id:'t3',slot}];
  const result=await second('staff',{...config,excluded});
  const rows=result.staff.config.rows;
  assert.deepEqual(rows.filter(j=>j.role<2).map(j=>j.teacher).sort(),['t4','t5']);
  assert.match((await second('staff',{...config,excluded,halls:2})).error,/부족/);
  assert.deepEqual((await second('get')).staff.config.rows,rows);
  assert.throws(()=>policy({separate:true,weights:[-1,2,1,1]}));
});
test('실별 좌석 교환과 열·행 설정이 학생별 일정 및 엑셀에도 반영된다',async t=>{
  const {second}=fixture(t);
  const slot=(await allocate(second,1,1,'2027-05-03')).slots[0];
  const target={slot:slot.id,to:'가'};
  assert.match((await second('layout',{...target,columns:2,rows:1})).error,/3명/);
  await second('layout',{...target,columns:3,rows:7});
  await second('swap',{...target,a:0,b:2});
  const r=await second('get');
  assert.equal(r.slots[0].groups[0].columns,3);
  assert.equal(r.slots[0].groups[0].rows,7);
  assert.equal(r.rooms[0].capacity,21);
  assert.equal(r.schedules[0].periods[0].seat,3);
  assert.equal(attendance(r.slots).worksheets[1].getCell('C4').value,'학생2');
  assert.match((await second('swap',{...target,a:1,b:3})).error,/좌석/);
});
test('먼저 배정된 교사를 옮겨야 하는 제약에서도 가능한 조합을 찾는다',()=>{
  const rows=[{slot:'A',role:0},{slot:'A',role:1}];
  const teachers=[{id:1},{id:2}];
  assign(rows,teachers,weights,(t,j)=>j.role===0||t.id===1,new Map([[1,0],[2,3]]));
  assert.deepEqual(rows.map(j=>j.teacher),[2,1]);
});

test('고사실 추가는 두 학기 배정과 감독을 보존하고 새 실에 학생을 옮기면 감독을 다시 확인한다',async t=>{
  const {second}=fixture(t);
  const saved=[];
  for(const term of [1,2]){
    await allocate(second,term,1,term===1?'2027-04-27':'2027-10-01');
    saved.push(await second('staff',config));
  }
  const room={name:'시청각실',kind:'고사실',capacity:28,columns:4,rows:7,location:'본관 3층'};
  for(const bad of [{name:' 가 '},{name:' '},{name:'a,b'},{capacity:0},{capacity:27},{columns:13,capacity:91}])
    assert.ok((await second('room-add',{...room,...bad})).error);
  const added=await second('room-add',room);
  assert.equal(added.rooms.length,3);
  assert.deepEqual(added.rooms.at(-1),room);
  assert.deepEqual(added.slots,saved[1].slots);
  assert.deepEqual(added.staff.config.rows,saved[1].staff.config.rows);
  const first=await second('rooms',{term:1,rooms:added.rooms});
  assert.deepEqual(first.slots,saved[0].slots);
  assert.deepEqual(first.staff.config.rows,saved[0].staff.config.rows);
  const slot=first.slots[0];
  const moved=await second('group',{slot:slot.id,from:'가',to:room.name,ids:[slot.groups[0].people[0].id]});
  assert.equal(moved.slots[0].groups.find(g=>g.name===room.name).people.length,1);
  assert.equal(moved.staff.stale,true);
  assert.equal((await second('staff',config)).staff.config.rows.length,6);
});

test('4열 7행 적용은 다른 회차의 실과 감독표를 유지하고 다른 회차 좌석이 부족하면 취소된다',async t=>{
  const {second}=fixture(t);
  await allocate(second,1,1,'2027-04-02');
  const previous=await second('staff',config);
  const secondSlot=(await allocate(second,1,2,'2027-07-02')).slots[0];
  const target={slot:secondSlot.id,to:'가'};
  const updated=await second('layout',{...target,columns:4,rows:7});
  assert.equal(updated.rooms[0].capacity,28);
  assert.equal(updated.slots[0].groups[0].people.length,3);
  const first=await second('round',1);
  assert.equal(first.slots[0].groups[0].rows,7);
  assert.equal(first.slots[0].groups[0].columns,4);
  assert.deepEqual(first.staff.config.rows,previous.staff.config.rows);
  await second('round',2);
  const rejected=await second('layout',{...target,columns:1,rows:2});
  assert.match(rejected.error,/2027-04-02/);
  assert.equal((await second('get')).rooms[0].capacity,28);
  assert.match((await second('layout',{...target,columns:13,rows:5})).error,/가로/);
});

const {reportBook}=require('../lib/exam-export');
const {reportPages}=require('../lib/exam-reports.mjs');
const Excel=require('exceljs');
async function reopen(data,options){
  const {book}=reportBook(data,options);
  const loaded=new Excel.Workbook();
  await loaded.xlsx.load(await book.xlsx.writeBuffer());
  return loaded;
}
test('배포용 엑셀은 같은 회차 학년만 모아 모든 교사의 근무 장소와 역할을 날짜별 감독표와 일치시킨다',async t=>{
  const {second,third}=fixture(t,10);
  for(const run of [second,third]){
    await allocate(run,2,2,'2027-11-01');
    await run('staff',config);
  }
  const separate=await second('get');
  assert.deepEqual([...new Set(separate.staff.published.map(j=>j.grade))],[2]);
  const merged=await second('policy',{separate:false,weights});
  const wb=await reopen(merged,{kind:'teachers'});
  const [all,day]=wb.worksheets;
  assert.equal(all.rowCount,13);
  assert.equal(day.rowCount,11);
  for(const j of merged.staff.published){
    const name=merged.staff.teachers.find(t=>t.id===j.teacher).name;
    const overview=all.getSheetValues().find(r=>r?.[1]===name);
    const role=merged.staff.roles[j.role];
    assert.equal(overview[2],j.grade+'학년 '+j.room+'\n'+role);
    const duty=day.getSheetValues().find(r=>r?.[1]===j.grade+'학년'&&r[2]===j.room&&r[3]===role);
    assert.equal(duty[4],name);
  }
  assert.doesNotMatch(JSON.stringify(wb.worksheets.map(ws=>ws.getSheetValues())),/학생|누적|점수/);
  await third('schedule',[]);
  const revised=await second('get');
  assert.deepEqual(revised.staff.omitted,[3]);
  assert.equal(revised.staff.published.length,4);
});
test('교시별 교실 이동과 자습 좌석, 당일 선택, 개인별 인쇄 및 게시용 정보 구분',async t=>{
  const {second}=fixture(t);
  await allocate(second,1,1,'2027-04-01');
  const a=await second('get');
  const extra={...a.slots[0],id:'2027-04-01 2교시',period:2};
  const later={...extra,id:'2027-04-02 1교시',date:'2027-04-02',period:1};
  a.slots.push(extra,later);
  const {studentSchedules}=require('../lib/exam');
  a.slots[1]={...extra,groups:extra.groups.map(g=>({...g,name:g.name+'별관'}))};
  a.schedules=studentSchedules(a.slots,a.students);
  const one=await reopen(a,{kind:'student',id:a.schedules[3].id});
  const ws=one.worksheets[0];
  assert.equal(ws.rowCount,6);
  assert.equal(ws.getCell('C4').value,'자습실');
  assert.equal(ws.getCell('D4').value,'나');
  assert.equal(ws.getCell('D5').value,'나별관');
  assert.equal(ws.getCell('E5').value,1);
  const all=await reopen(a,{kind:'student'});
  assert.equal(all.worksheets[0].rowCount,24);
  const notice=await reopen(a,{kind:'notice',id:later.date});
  assert.equal(notice.worksheets.length,1);
  assert.doesNotMatch(JSON.stringify(notice.worksheets[0].getSheetValues()),/학생|20101|교사/);
  const data=await second('staff',config);
  const jobs=data.staff.published;
  data.staff.published=[...jobs,...jobs.map(j=>({...j,slot:extra.id})),...jobs.map(j=>({...j,slot:later.id}))];
  const days=reportPages(data,'duty');
  assert.deepEqual(days[0].columns.slice(3),['1교시','2교시']);
  assert.equal(days.length,2);
  const book=await reopen(data,{kind:'teachers'});
  assert.deepEqual(book.worksheets.map(w=>w.name),['교사별 전체 일정',extra.date,later.date]);
  assert.equal(book.worksheets[0].getCell('D3').value,'2027-04-02\n1교시');
});
test('감독 일람표: 날짜마다 한 장, 고사실 줄 × 교시마다 감독·복도감독 칸, 복도감독은 맡은 고사실에 걸쳐 칸 합치기 (피그마 389:20751)',async t=>{
  const {second}=fixture(t);
  await allocate(second,1,1,'2027-04-01');
  const a=await second('get');
  const extra={...a.slots[0],id:'2027-04-01 2교시',period:2};
  const data=await second('staff',config);
  const jobs=data.staff.published;
  // 같은 날 2교시, 다음 날 1교시를 더하고 2교시는 복도감독을 둘로
  data.staff.published=[...jobs,...jobs.map(j=>({...j,slot:extra.id})),...jobs.filter(j=>j.role===2).map(j=>({...j,slot:extra.id,room:'복도 2'})),...jobs.map(j=>({...j,slot:'2027-04-02 1교시'}))];
  const pages=reportPages(data,'board');
  assert.deepEqual(pages.map(p=>p.label),['4월 1일 (목)','4월 2일 (금)']);
  const [day]=pages;
  assert.deepEqual(day.groups.map(g=>g.text.split(' ')[0]),['','1교시','2교시']);
  assert.equal(day.groups.reduce((n,g)=>n+g.span,0),day.columns.length);
  assert(day.columns.includes('복도감독'));
  const name=id=>data.staff.teachers.find(x=>x.id===id).name;
  // 고사실·자습실 감독은 그 줄 그 교시 칸에
  for(const j of jobs.filter(j=>j.role!==2)){
    const row=day.rows.find(r=>r[0]===j.room);
    assert(row.slice(1).includes(name(j.teacher)),j.room);
  }
  // 복도감독 칸 합치기는 고사실 줄을 빠짐없이 덮는다 (2교시는 둘로 나눔)
  const hallCols=[...new Set(day.merges.map(m=>m.col))];
  for(const col of hallCols)assert.equal(day.merges.filter(m=>m.col===col).reduce((n,m)=>n+m.rows,0),day.rows.length);
  assert.equal(day.merges.filter(m=>m.col===hallCols.at(-1)).length,Math.min(2,day.rows.length));
  // 엑셀: 날짜마다 시트, 교시 줄 칸 합치기, 복도감독 칸 합치기
  const book=await reopen(data,{kind:'board'});
  assert.deepEqual(book.worksheets.map(w=>w.name),['4월 1일 (목)','4월 2일 (금)']);
  const ws=book.worksheets[0];
  assert.match(String(ws.getCell(3,2).value),/^1교시/);
  assert.equal(ws.getCell(4,1).value,day.columns[0]);
  const m=day.merges[0];
  if(m.rows>1)assert.equal(ws.getCell(5+m.row+1,m.col+1).isMerged,true);
  assert.doesNotMatch(JSON.stringify(ws.getSheetValues()),/학생|점수/);
});
test('감독 일람표 층별: 위치가 같은 고사실끼리 묶고, 복도감독 수가 층 수와 같으면 층마다 한 명, 다르면 고르게 나누되 이름은 빠짐없이',()=>{
  const rooms=['2-1','2-2','2-3','2-4','2-5'];
  const loc=['본관 3층','본관 3층','본관 4층','본관 4층','본관 4층'];
  const teachers=Array.from({length:12},(_,i)=>({id:'t'+i,name:'교사'+i}));
  const job=(slot,room,role,i)=>({slot,grade:2,room,course:role===2?'':'문학',role,teacher:'t'+i});
  const s1='2027-04-26 1교시',s2='2027-04-26 2교시';
  const published=[...rooms.map((r,i)=>job(s1,r,0,i)),job(s1,'복도 1',2,5),job(s1,'복도 2',2,6),
    ...rooms.map((r,i)=>job(s2,r,0,i)),...[7,8,9,10].map((t,i)=>job(s2,'복도 '+(i+1),2,t))];
  const [day]=reportPages({rooms:rooms.map((name,i)=>({name,location:loc[i]})),staff:{published,teachers}},'board');
  assert.deepEqual(day.columns,['위치','장소','정감독','복도감독','정감독','복도감독']);
  assert.deepEqual(day.rows.map(r=>r[0]),['본관 3층','','본관 4층','','']);
  assert.deepEqual(day.merges.filter(m=>m.col===0),[{row:0,col:0,rows:2},{row:2,col:0,rows:3}]);
  assert.deepEqual(day.merges.filter(m=>m.col===3).map(m=>[m.row,m.rows]),[[0,2],[2,3]]); // 층마다 한 명
  assert.deepEqual(day.rows.map(r=>r[3]).filter(Boolean),['교사5','교사6']);
  assert.equal(day.merges.filter(m=>m.col===5).reduce((n,m)=>n+m.rows,0),5); // 4명이 고사실 5개를 나눠 맡음
  assert.deepEqual(day.rows.map(r=>r[5]).filter(Boolean),['교사7','교사8','교사9','교사10']);
});

// 남궁 고사 매크로에서 가져온 규칙 (docs/exam-macro.md)
function jobsFor(dates,periods,perSlot){
  const list=[];
  for(const d of dates)for(let p=1;p<=periods;p++)for(let k=0;k<perSlot;k++)
    list.push({slot:d+' '+p+'교시',room:'실'+(k>>1),course:'',role:[0,1,3,2][k%4]});
  return list;
}
const spread=(list,key)=>{const m=new Map();for(const j of list)m.set(key(j),(m.get(key(j))??0)+1);return m;};
test('점수가 한 교사에게 쏠려 있어도 이번 고사 감독 횟수는 고르게 (차이 1 이하)',()=>{
  const teachers=Array.from({length:6},(_,i)=>({id:'t'+i}));
  const list=jobsFor(['2027-04-26','2027-04-27'],2,3);
  assign(list,teachers,weights,()=>true,new Map(teachers.map((t,i)=>[t.id,i?100:0])));
  assert.deepEqual([...spread(list,j=>j.teacher).values()],[2,2,2,2,2,2]);
});
test('제약이 없으면 횟수·하루 감독 수가 고르고 점수 차이는 가장 무거운 역할 점수 이하 (무작위 30번)',()=>{
  let seed=7;const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  for(let run=0;run<30;run++){
    const n=5+Math.floor(rand()*20),days=2+Math.floor(rand()*3),periods=2+Math.floor(rand()*2),per=1+Math.floor(rand()*Math.min(n,8));
    const teachers=Array.from({length:n},(_,i)=>({id:'t'+i}));
    const list=jobsFor(Array.from({length:days},(_,i)=>'2027-05-0'+(i+1)),periods,per);
    const scores=new Map(teachers.map(t=>[t.id,Math.floor(rand()*12)]));
    assign(list,teachers,weights,()=>true,scores);
    const counts=teachers.map(t=>list.filter(j=>j.teacher===t.id).length);
    assert.ok(Math.max(...counts)-Math.min(...counts)<=1,'횟수 '+counts);
    for(const t of teachers){
      const d=spread(list.filter(j=>j.teacher===t.id),j=>j.slot.split(' ')[0]);
      const per=Array.from({length:days},(_,i)=>d.get('2027-05-0'+(i+1))??0);
      assert.ok(Math.max(...per)-Math.min(...per)<=1,t.id+' 날짜 '+per);
    }
    for(const slot of new Set(list.map(j=>j.slot)))assert.equal(new Set(list.filter(j=>j.slot===slot).map(j=>j.teacher)).size,per);
  }
});
test('교사별 설정: 감독 제외·최대 횟수·피할 고사실·시작 점수',async t=>{
  const {dir,year,second}=fixture(t,8);
  await allocate(second,1,1,'2027-05-03');
  const rule=p=>second('rules',p);
  for(const bad of [{id:'없음'},{id:'t0',max:-1},{id:'t0',avoid:['']},{id:'t0',start:-5}])assert.ok((await rule(bad)).error);
  await rule({id:'t0',skip:true});
  await rule({id:'t1',max:0});
  await rule({id:'t2',avoid:['가']});
  for(const id of ['t3','t4','t5','t6','t7'])await rule({id,start:id==='t7'?0:500});
  const rows=(await second('staff',config)).staff.config.rows;
  assert.ok(rows.every(j=>!['t0','t1'].includes(j.teacher)));
  assert.ok(rows.filter(j=>j.room==='가').every(j=>j.teacher!=='t2'));
  assert.equal(rows.find(j=>j.role===0).teacher,'t7'); // 시작 점수가 가장 적은 교사가 가장 무거운 정감독
  const saved=tf.openYear(dir,2027).examRules;
  assert.deepEqual(saved.t0,{skip:true});
  await rule({id:'t0'});
  assert.equal(tf.openYear(dir,2027).examRules.t0,undefined);
  assert.equal((await second('get')).staff.stats.find(s=>s.id==='t3').start,500);
});
test('배정할 교사가 모자란 곳을 한꺼번에 알린다',()=>{
  const list=jobsFor(['2027-04-26','2027-04-27'],1,2);
  assert.throws(()=>assign(list,[{id:'a'}],weights,()=>true,new Map()),/2027-04-26 1교시.*2027-04-27 1교시/);
});
test('학교 규모: 교사 60명 · 5일 × 4교시 · 교시마다 47자리, 불가 시간 10%도 3초 안에',()=>{
  let seed=3;const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  const teachers=Array.from({length:60},(_,i)=>({id:'t'+i}));
  const list=jobsFor(['2027-07-05','2027-07-06','2027-07-07','2027-07-08','2027-07-09'],4,47);
  const off=new Set([...new Set(list.map(j=>j.slot))].flatMap(s=>teachers.filter(()=>rand()<0.1).map(t=>s+t.id)));
  const start=Date.now();
  assign(list,teachers,weights,(t,j)=>!off.has(j.slot+t.id),new Map(teachers.map(t=>[t.id,Math.floor(rand()*30)])));
  assert.ok(Date.now()-start<3000,(Date.now()-start)+'ms');
  assert.ok(list.every(j=>!off.has(j.slot+j.teacher)));
  // 횟수 차이 1 이하. 불가 시간 때문에 더 할 수 없는 교사(빈 교시를 모두 맡음)만 예외
  const slots=[...new Set(list.map(j=>j.slot))];
  const counts=teachers.map(t=>list.filter(j=>j.teacher===t.id).length);
  const top=Math.max(...counts);
  teachers.forEach((t,i)=>assert.ok(counts[i]>=top-1||counts[i]===slots.filter(s=>!off.has(s+t.id)).length,t.id+' '+counts[i]+'/'+top));
});
test('별도 고사실: 지정 학생은 시험이 있을 때만 따로 앉고, 정·부감독은 그 과목 교사를 피하며 출석부·결시도 따로',async t=>{
  const {dir,year,second}=fixture(t,8);
  year.terms[1].takes={'2:수학':{t0:1,t1:1}};
  tf.writeYear(dir,year);
  const rooms=[{name:'가',kind:'고사실',capacity:25},{name:'나',kind:'자습실',capacity:25},{name:'별',kind:'별도 고사실',capacity:1}];
  await second('rooms',{term:1,rooms});
  await second('round',1);
  await second('schedule',[{date:'2027-05-03',period:1,key:'선택 · 수학'}]);
  assert.match((await second('special',{ids:['없는학생']})).error,/별도 고사실 학생/);
  await second('special',{ids:['20101','20104']}); // 20104는 수학 시험이 없다 → 자습실
  const a=await second('allocate',[{date:'2027-05-03',period:1,key:'선택 · 수학'}]);
  assert.equal(a.error,undefined);
  const [slot]=a.slots;
  const room=name=>slot.groups.find(g=>g.name===name);
  assert.deepEqual(room('별').people.map(s=>[s.id,s.course]),[['20101','선택 · 수학']]);
  assert.deepEqual(room('가').people.map(s=>s.id),['20102','20103']);
  assert.ok(room('나').people.some(s=>s.id==='20104'));
  assert.deepEqual(a.special,['20101','20104']);
  // 명단을 바꾸면 배정을 다시 하라고 한다
  assert.equal((await second('special',{ids:['20102']})).stale,true);
  await second('special',{ids:['20101']});
  const b=await second('allocate',[{date:'2027-05-03',period:1,key:'선택 · 수학'}]);
  const rows=(await second('staff',config)).staff.config.rows;
  const own=rows.filter(j=>j.room==='별');
  assert.deepEqual(own.map(j=>j.role),[0,1]);
  assert.ok(own.every(j=>!['t0','t1'].includes(j.teacher)));
  const book=attendance(b.slots,'별도 고사실');
  assert.equal(book.worksheets[1].getCell('D4').value,'선택 · 수학');
  assert.equal((await second('absent',{slot:slot.id,student:'20101',reason:'질병 결시'})).absent[slot.id]['20101'],'질병 결시');
  await second('rooms',{term:1,rooms:rooms.slice(0,2)});
  assert.match((await second('allocate',[{date:'2027-05-03',period:1,key:'선택 · 수학'}])).error,/별도 고사실을 먼저/);
});

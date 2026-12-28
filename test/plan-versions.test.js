const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const work=require('../lib/work'),versions=require('../lib/plan-versions');
const tf=require('../lib/timetable-file'),tt=require('../lib/timetable');
const spread=require('../src/week-distribute');
function example(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-version-'));
  const file=work.createWorkFile(dir,{schoolYear:2027,grade:3}).filePath;
  const doc=work.readDoc(file);
  doc.student=['20101','20102'].map((student_no,i)=>({student_no,name:'학생'+i}));
  doc.promotion={plan:{20101:1,20102:2},rules:{count:2,limits:{},pairs:[]},pins:{20101:1}};
  doc.subject=['물리','음악','체육','화학'].map((name,i)=>({id:i+1,name,semester:1,group:i===3?'두번째':'첫번째'}));
  doc.block_group=[{group:'첫번째',layout:[{width:4}],credits:[['물리',4],['음악',2],['체육',2]]},{group:'두번째',layout:[{width:3}],credits:[['화학',3]]}];
  doc.section=doc.subject.map(s=>({id:s.id,subject_id:s.id,index:1,block:1,half:s.id===2?1:s.id===3?2:undefined}));
  doc.weekFixed={4:{0:1,13:2,34:0}};
  work.writeDoc(file,doc);
  const year=tf.newYear(2027);
  year.teachers=doc.subject.map(s=>({id:s.name,name:s.name}));
  year.terms[1].takes=Object.fromEntries(doc.subject.map(s=>['3:'+s.name,{[s.name]:1}]));
  const call=(mode,action='list',args={})=>versions(file,{mode,action,...args},[2,2,2]);
  return {dir,file,year,call};
}
test('진급반 사본·복원·자동 보관과 원본 변경 보호',()=>{
 const {file,call}=example();
 const run=(action,v,args)=>call('promotion',action,{token:v.token,...args});
 const a=run('save',call('promotion'),{name:'1차'});
 const b=run('copy',a,{name:'사본',id:a.rows[0].id});
 assert.equal(b.rows.length,2);
 const doc=work.readDoc(file);doc.promotion.plan[20102]=1;work.writeDoc(file,doc);
 assert.throws(()=>run('restore',b,{id:b.rows[0].id}),/변경/);
 const changed=call('promotion');
 assert.equal(changed.rows[0].changed,1);
 const restored=run('restore',changed,{id:b.rows[0].id});
 assert.equal(work.readDoc(file).promotion.plan[20102],2);
 assert.match(restored.rows[0].name,/복원 전/);
 run('restore',restored,{id:restored.rows[0].id});
 assert.equal(work.readDoc(file).promotion.plan[20102],1);
 const modified=work.readDoc(file);modified.student.pop();work.writeDoc(file,modified);
 const stale=call('promotion');
 assert.equal(stale.rows[0].compatible,false);
 assert.throws(()=>run('restore',stale,{id:b.rows[0].id}),/자료|달라/);
});
test('이동반 복원은 진급반을 덮어쓰지 않는다',()=>{
 const {file,call}=example();
 const v=call('mobile','save',{token:call('mobile').token,name:'원안'});
 const doc=work.readDoc(file);doc.section[0].block=null;doc.promotion.plan[20102]=1;work.writeDoc(file,doc);
 call('mobile','restore',{token:call('mobile').token,id:v.rows[0].id});
 const after=work.readDoc(file);
 assert.equal(after.section[0].block,1);
 assert.equal(after.promotion.plan[20102],1);
});
test('다른 선택 그룹의 첫 타임 분리, 2+2 교사 시수와 고정 시간 유지, 시간표 변경 감지',()=>{
 const {dir,year,call}=example();
 const built=tf.buildInput(dir,year,1,[2,2,2]);
 assert.deepEqual(built.problems,[]);
 assert.deepEqual(tt.load(built.input).map(t=>t.hours),[4,2,2,3]);
 const result=tt.solve(built.input,{ms:300});
 assert.equal(result.placed.length,7);
 assert.deepEqual(result.hard,[]);
 assert.equal(new Set(result.placed.filter(x=>x.lesson.startsWith('3:1:')).map(x=>x.day)).size,4);
 assert.ok(!result.placed.some(x=>[0,13,34].includes(x.day*7+x.period)));
 year.terms[1].result={...result,inputKey:tf.inputKey(built)};
 tf.writeYear(dir,year);
 const v=call('term1','save',{token:call('term1').token,name:'1학기'});
 assert.equal(v.rows.length,1);
 assert.equal(call('term2').rows.length,0);
 year.terms[1].result.placed.reverse();
 const stored=tf.openYear(dir,2027);stored.terms[1].result=year.terms[1].result;
 tf.writeYear(dir,stored);
 call('term1','restore',{token:call('term1').token,id:v.rows[0].id});
 const after=tf.openYear(dir,2027);
 assert.deepEqual(after.terms[1].result.placed,[...result.placed].reverse());
 after.periods[0]=6;tf.writeYear(dir,after);
 assert.equal(call('term1').rows[0].compatible,false);
});
test('동시 수업 교사 충돌을 숨기지 않고 서로 다른 절반은 허용한다',()=>{
 const {dir,year}=example();
 year.terms[1].takes['3:음악']={체육:1};
 assert.equal(tf.buildInput(dir,year,1,[2,2,2]).blocking.length,0);
 year.terms[1].takes['3:물리']={체육:1};
 assert.match(tf.buildInput(dir,year,1,[2,2,2]).blocking.join(' '),/동시에/);
});
test('주간 미리보기가 불균등한 고정 칸에서도 시수와 타임 안 순서를 유지한다',()=>{
 const slots=Array.from({length:28},(_,i)=>({index:i>>2,period:i%4}));
 const fixed={0:0,1:1,2:0,3:1,4:2,13:0,29:1};
 const grid=spread(slots,fixed);
 assert.equal(grid.filter(Boolean).length,28);
 for(let i=0;i<7;i++){
   assert.deepEqual(grid.filter(s=>s?.index===i).map(s=>s.period),[0,1,2,3]);
   assert.equal(new Set(grid.flatMap((s,j)=>s.index===i?[Math.floor(j/7)]:[])).size,4);
 }
 for(const p of Object.keys(fixed))assert.equal(grid[p],undefined);
 assert.equal(spread(slots,{...fixed,10:1}),null);
});
test('같은 타임에 한 교사가 두 분반을 맡으면 과목별 담당 수와 시수를 보존해 교환한다',()=>{
  const {dir,file,year}=example();
  const doc=work.readDoc(file);
  doc.subject=doc.subject.slice(0,1);
  doc.block_group=[{group:'첫번째',layout:[{width:4},{width:4}],credits:[['물리',4]]}];
  doc.section=[1,1,2,2].map((block,i)=>({id:i+1,index:i+1,subject_id:1,block}));
  work.writeDoc(file,doc);
  year.terms[1].takes={'3:물리':{물리:2,화학:2}};
  const built=tf.buildInput(dir,year,1,[2,2,2]);
  assert.deepEqual(built.blocking,[]);
  assert.deepEqual(tt.load(built.input).map(t=>t.hours),[8,0,0,8]);
  for(const row of Object.values(built.details))assert.equal(new Set(row.map(x=>x.teacher)).size,2);
});
test('통합 이동반의 학교 지정 수업과 선택 수업을 같은 타임 안에서 교시별로 집계한다',()=>{
  const {dir,file,year}=example();
  const doc=work.readDoc(file);
  doc.subject=doc.subject.slice(0,1);
  doc.block_group=[{group:'통합',layout:[{width:4}],credits:[['물리',4],['음악',2],['체육',2]],
    mobile:{sem:4,sources:['첫번째'],required:[{id:2,name:'음악',side:0},{id:3,name:'체육'}]}}];
  doc.section=doc.section.slice(0,3);
  doc.section.forEach((s,i)=>{s.times=[{block:1,start:i===2?2:0,end:i===1?2:4}]});
  work.writeDoc(file,doc);
  const built=tf.buildInput(dir,year,1,[2,2,2]);
  assert.deepEqual(built.blocking,[]);
  assert.deepEqual(tt.load(built.input).map(t=>t.hours),[4,2,2,0]);
  assert.equal(built.input.lessons.reduce((n,l)=>n+l.hours,0),4);
  assert.equal(tf.buildInput(dir,year,2,[2,2,2]).input.lessons.length,0);
});

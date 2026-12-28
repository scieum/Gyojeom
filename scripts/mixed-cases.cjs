// 합성 자료로만 실행한다. 파일에는 집계 숫자만 남긴다.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {run,weekly}=require('./mixed-school.cjs');
const schedule=require('../lib/schedule');
const tt=require('../lib/timetable');
const rows=[];
const folder='outputs/mixed';
fs.mkdirSync(folder,{recursive:true});
const kinds={free:'자유 조합',basic:'동일 선택',single:'4학점 단일 분반',diverse:'선택 조합 분산',clique:'다섯 과목의 모든 쌍'};
function test(name,opts={},scheduleCase){
  const o={n:8,size:201,sem:4,cap:26,mode:'basic',weekly:34,cca:5,...opts};
  const row={name,n:o.n,term:o.sem%2+1,size:o.size,cap:o.cap,kind:kinds[o.mode],status:'구성 보류',note:''};
  rows.push(row);
  const r=run(o);
  if(r.error){row.note=r.error;return}
  const a=schedule.assignSummary(r.doc).coverage[0];
  assert.equal(a.overlaps+a.over,0);
  assert.equal(a.complete+r.unassigned,o.size);
  Object.assign(row,{hours:a.times,full:a.complete,blocked:r.blocked,missing:r.unassigned,status:r.unassigned?'배정 미완료':'학생 배정 통과'});
  if(o.mode==='clique')row.note='어느 두 과목이나 함께 고른 학생이 있어 서로 다른 5개 타임이 필요합니다. 이 구성에는 4개뿐입니다.';
  else if(r.blocked)row.note='현재 타임 배치에서 시간 충돌 '+r.blocked+'명. 정원을 늘려도 시간 충돌은 별도 조정이 필요합니다.';
  else if(o.n*o.cap<o.size)row.note='체육 전체 정원이 '+(o.size-o.n*o.cap)+'자리 부족합니다.';
  else if(r.unassigned)row.note='현재 탐색에서 전원 배정을 찾지 못했습니다. 불가능 판정은 아닙니다.';
  else row.note='학생별 수강 과목, 전체 시수, 교시 중복, 정원 검사 통과. 담당 교사 주간표는 별도입니다.';
  if(scheduleCase){
    const {input}=weekly(r.doc);
    scheduleCase(input);
    const solution=tt.solve(input,{ms:1200,iterations:5000});
    row.status=solution.hard.length?'주간표 미완료':'주간표 통과';
    row.note=solution.hard[0]||'가상 과목 전담 교사 '+input.teachers.length+'명 · 주간 29교시 · 고정 5교시 · 필수 조건 충돌 0건';
    if(!solution.hard.length)assert.equal(solution.placed.length,29);
  }
}
test('기준 사례 · 학생마다 다른 선택',{mode:'diverse'},()=>{});
test('음악 8교시를 수요일 하루에만',{mode:'diverse'},x=>{x.teachers.find(t=>t.name==='음악1').offDays=[0,1,3,4]});
test('미술 교사 타교 출강 · 전후 이동 포함',{mode:'diverse'},x=>{
  x.teachers.find(t=>t.name==='미술1').away=[1,2,3].map(period=>({day:0,period,kind:period===2?'teach':'travel'}));
});
test('주간 고정 시간 한 칸 추가',{mode:'diverse'},x=>x.fixed.push({day:0,period:0,name:'동아리'}));
test('G타임 양쪽 체육 교사의 출근 요일이 서로 다름',{mode:'diverse'},x=>{
  const staff=x.teachers.filter(t=>t.name.startsWith('체육'));
  staff[0].offDays=[1,2,3,4];staff[1].offDays=[0,2,3,4];
});
test('단일 분반 5개의 모든 쌍을 4타임에',{mode:'clique',size:25,base:false});
test('체육 동시 수업을 한 반으로 제한',{pe:1});
test('교차 예술 교사 없음',{art:0});
test('홀수 7학급 · 절반씩 분리 불가',{n:7,size:175});
test('12학급 · 교차 타임 부족',{n:12,size:300});
test('학생 8명 · 분반 정원 1명',{size:8,cap:1});
test('정원과 학생 수가 같은 208명',{size:208,cap:26,mode:'diverse'});
for(const cap of [25,26,27,28,30])for(const sem of [4,5])
  test('자유 조합 · '+(sem%2+1)+'학기 · 분반 정원 '+cap+'명',{sem,cap,mode:'free'});
test('정확히 256개 선택 조합',{size:256,cap:32,mode:'diverse'});
test('4학점 택3 · 3학점 택3 · 2학점 택2',{four:3,three:3,mode:'diverse'});
test('3학점 선택을 한 과목으로 축소한 편제',{three:1});
test('2학점 선택을 한 과목으로 축소한 편제',{two:1});
for(const weekly of [32,33,34,35])test('주 '+weekly+'교시 · 창체 5교시',{weekly});
for(const n of [2,4,6,8,10])for(const sem of [4,5])for(const mode of ['basic','single','diverse']){
  for(const delta of [-7,0,1,8]){
    const size=25*n+delta;
    test(n+'학급 · '+(sem%2+1)+'학기 · '+kinds[mode]+' · '+size+'명',{n,sem,size,mode,cap:25});
  }
}
const stats={};
for(const r of rows)stats[r.status]=(stats[r.status]||0)+1;
console.log(rows.length,stats);
const template=fs.readFileSync('scripts/mixed-report.html','utf8');
fs.writeFileSync(folder+'/cases.html',template.replace('/*ROWS*/[]',JSON.stringify(rows).replaceAll('<','\\u003c')));
fs.writeFileSync(folder+'/cases.json',JSON.stringify(rows,null,2));

const test=require('node:test');
const assert=require('node:assert/strict');
const {promotion}=require('../lib/promotion');
const board=require('../src/promotion-board');
function sample(){
 const names=['김민지','박민지','김민지','오수민','권가은','조규빈','이나영','우정민'];
 const student=names.map((name,i)=>({name,student_no:'2010'+(i+1),gender:i%2?'남':'여'}));
 const doc={work:{grade:3},student,subject:[],enrollment:[]};
 const rules={count:2,limits:{},pairs:[['20101','20104']],sports:[['20101']],together:[['20103','20105']]};
 const plan=Object.fromEntries(student.map((s,i)=>[s.student_no,i<3||i===4?1:2]));
 const state={rules,plan,pins:{20108:2}};
 const run=(action,payload)=>promotion(doc,{students:student.map(s=>({no:s.student_no,name:s.name,grade:2.5,marks:[]}))},state,action,payload);
 return {run,state,rules,plan};
}
test('비교는 저장 전 원본을 유지하고 세 안 모두 고정·분리 조건을 지킨다',()=>{
 const {run,state,rules}=sample(),copy=structuredClone(state);
 const data=run('compare',{rules});
 assert.deepEqual(state,copy);
 assert.deepEqual(data.plans.map(p=>p.rank),['A','B','C']);
 for(const p of data.plans){
   const s=board.summary(data,p.plan);
   assert.equal(s.missing.length+s.violations,0);
   assert.equal(p.plan['20108'],2);
   assert.equal(s.rooms.reduce((n,r)=>n+r.sports,0),1);
 }
 assert.equal(board.summary(data,data.plans[2].plan).met,1);
});
test('성만 다른 이름과 동명이인을 구분하고 맞교환 후 양쪽 분리 조건과 고정을 확인한다',()=>{
 const {run,rules,plan}=sample();
 const data=run('compare',{rules,current:true});
 const before=board.summary(data,plan);
 assert.equal(before.flags['20102'],'이름 같음');
 assert.equal(before.flags['20101'],'동명이인');
 assert.equal(before.matches.length,3);
 const {moves,swaps}=board.candidates(data,plan,'20101');
 assert.equal(moves.length,0);
 assert.deepEqual(swaps.map(s=>s.edit.other),['20104']);
 assert.equal(swaps[0].duplicates,1);
 assert.equal(board.change(data,plan,{no:'20102',other:'20104'}),null);
 assert.equal(board.change(data,plan,{no:'20102',other:'20108'}),null);
 const res=run('choose',{rules,current:true,token:data.token,rank:'현재',edits:[swaps[0].edit]});
 assert.equal(res.summary.violations,0);
 assert.equal(res.list.find(s=>s.no==='20101').room,2);
 assert.equal(res.list.find(s=>s.no==='20104').room,1);
});
test('한 명 이동은 반 인원 차를 다시 계산하고 오래된 배정안은 거절한다',()=>{
 const {run,rules,plan,state}=sample();
 const data=run('compare',{rules,current:true});
 const {moves}=board.candidates(data,plan,'20102');
 assert.equal(moves[0].sizes,2);
 const args={rules,current:true,token:data.token,rank:'현재'};
 assert.throws(()=>run('choose',{...args,edits:[{no:'20108',room:1}]}),/필수 조건/);
 state.plan['20106']=1;
 assert.throws(()=>run('choose',{...args,edits:[]}),/바뀌었/);
});
test('한 명 이동도 비교 화면과 반별 결과에서 이름·기존 희망을 똑같이 보호한다',()=>{
 const {run,rules,plan}=sample();
 const data=run('compare',{rules,current:true});
 assert.equal(board.change(data,plan,{no:'20105',room:2}),null);
 assert.throws(()=>run('move',{no:'20105',room:2}),/동일반/);
 run('move',{no:'20102',room:2});
 assert.throws(()=>run('move',{no:'20102',room:1}),/이름 중복/);
});
test('배정할 수 없는 학생이 있으면 안 적용을 막는다',()=>{
 const {run,rules}=sample();
 rules.limits={남:[2],여:[2]};
 const data=run('compare',{rules});
 assert.ok(board.summary(data,data.plans[0].plan).missing.length);
 assert.throws(()=>run('choose',{rules,rank:'A',token:data.token,edits:[]}),/미배정/);
});
test('등급 범위 경계와 성적 누락, 이름 중복, 기존 희망을 각각 확인한다',()=>{
 const {run,plan,rules}=sample();
 const data=run('compare',{rules,current:true});
 const [a,b,c,d,e,f,g]=data.list;
 const edit={no:a.no,other:d.no};
 const eligible=()=>!!board.change(data,plan,edit);
 d.grade=2.8;
 assert.ok(eligible());
 assert.equal(board.candidates(data,plan,a.no,0.2).swaps.length,0);
 d.grade=2.81;
 assert.ok(!eligible());
 assert.ok(!board.change(data,plan,{...edit,threshold:99}));
 assert.ok(board.change(data,plan,{...edit,threshold:0.5}));
 d.grade=null;
 assert.ok(!eligible());
 d.grade=2.5;
 a.grade=undefined;
 assert.ok(!eligible());
 a.grade=2.5;
 const rename=(s,name)=>{s.name=name;s.given=board.given(name)};
 rename(d,'최민지');
 assert.ok(!eligible());
 rename(d,'오수민');
 rename(f,'홍민지');
 assert.ok(!eligible());
 rename(f,'김민지');
 assert.ok(!eligible());
 rename(f,'조규빈');
 rename(e,'한수민');
 assert.ok(!eligible());
 rename(e,'권가은');
 data.soft.push([d.no,g.no]);
 // a는 한 반에 민지 셋(이름 같음 필수 위반)이라 희망 쌍보다 먼저 옮길 수 있다 (사용자 2026-12-30)
 assert.ok(eligible());
 const spread=a.spread;a.spread=[];
 assert.ok(!eligible());
 a.spread=spread;
 data.soft.pop();
 assert.ok(eligible());
});
test('가까운 평균 등급부터 정렬하며 교환 후 반 제한을 양쪽 모두 검사',()=>{
 const {run,plan,rules}=sample();
 rules.pairs=[];
 const data=run('compare',{rules,current:true});
 const [a,,,d,,f,g]=data.list;
 d.grade=2.7;f.grade=2.6;g.grade=2.45;
 const choices=()=>board.candidates(data,plan,a.no).swaps.map(s=>s.edit.other);
 assert.deepEqual(choices(),[g.no,f.no,d.no]);
 g.allowed=[2];
 assert.deepEqual(choices(),[f.no,d.no]);
 a.allowed=[1];
 assert.deepEqual(choices(),[]);
});
test('자동 배정은 같은 반 이름 중복(동명이인·이름 같음)을 피하고 분리 조건도 지킨다',()=>{
 const names=['김민지','이서준','김민지','박도윤','정하은','최유진','박민지','한지우','오수민','권도윤','조가은','윤서준'];
 const student=names.map((name,i)=>({name,student_no:'201'+String(i+1).padStart(2,'0'),gender:i%2?'남':'여'}));
 const doc={work:{grade:3},student,subject:[],enrollment:[]};
 const rules={count:3,limits:{},pairs:[['20101','20105']]};
 const grades=[1.1,1.2,1.15,1.3,2.0,2.4,1.12,3.1,2.2,1.35,2.6,1.25];
 const data=promotion(doc,{students:student.map((s,i)=>({no:s.student_no,name:s.name,grade:grades[i],marks:[]}))},{rules},'compare',{rules});
 for(const p of data.plans){
   const s=board.summary(data,p.plan);
   assert.equal(s.missing.length+s.violations,0,p.rank);
   assert.deepEqual(s.matches,[],p.rank);
 }
});
test('운동부가 반 수보다 많으면 반마다 고르게, 이름 같음은 반드시 다른 반, 쌍둥이는 기본 분리',()=>{
 const given=['서준','하준','도윤','시우','지호','예준','유준','건우','현우','민재','준서','은우'];
 const names=Array.from({length:60},(_,i)=>i<4?['김','박','이','최'][i]+'민지':'김이박최정강조윤장임'[i%10]+given[i%12]+(i>=12?'호수진영'[Math.floor(i/12)%4]:''));
 const student=names.map((name,i)=>({name,student_no:String(20101+i),gender:i%2?'남':'여'}));
 const doc={work:{grade:3},student,subject:[],enrollment:[]};
 const sports=student.slice(10,20).map(s=>[s.student_no]); // 10명 · 4반 → 한 반에 3명까지
 const rules={count:4,limits:{},pairs:[],sports,twins:[['20121','20122']]};
 const data=promotion(doc,{students:student.map((s,i)=>({no:s.student_no,name:s.name,grade:1+(i*7)%9/2,marks:[]}))},{rules},'compare',{rules});
 for(const p of data.plans){
   const s=board.summary(data,p.plan);
   assert.equal(s.missing.length+s.violations,0,p.rank);
   const perRoom=data.classes.map(n=>sports.filter(([no])=>p.plan[no]===n).length);
   assert.ok(Math.max(...perRoom)<=3&&Math.min(...perRoom)>=2,p.rank+' '+perRoom);
   assert.equal(new Set(['20101','20102','20103','20104'].map(no=>p.plan[no])).size,4,p.rank+' 민지 넷은 네 반에');
   assert.notEqual(p.plan['20121'],p.plan['20122'],p.rank+' 쌍둥이');
 }
});

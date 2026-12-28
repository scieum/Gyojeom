// 가상 학교. 실제 학생의 학번·과목 선택을 사용하지 않는다.
const mobile=require('../lib/mobile');
const bridge=require('../lib/plan-enrollment');
const sections=require('../lib/sections');
const schedule=require('../lib/schedule');
function school({n=8,size=201,sem=4,cap=26,weekly=34,cca=5,pe=2,art=1,mode='basic',four=4,three=2,two=2,base=true}={}){
  const doc={work:{grade:3},student:Array.from({length:size},(_,i)=>({student_no:String(30000+i)})),
    enrollment:[],subject:[],section:[],assignment:[],block_group:[]};
  const groups=[];
  function group(credit,pick){
    const g={sem,min:pick,max:pick,credits:credit*pick,subjects:[]};
    groups.push(g);
    const single=credit===4&&['single','clique'].includes(mode);
    const diverse=mode==='diverse'||mode==='free';
    const count=diverse?2*pick:single?(mode==='single'?pick*n:pick+1):pick;
    // 모든 자리에서 특정 짝을 고르는 규칙 없이 2k개 중 임의의 k개를 선택한다.
    let seed=credit*1337;
    const choices=Array.from({length:Math.ceil(size/2)},()=>{
      const ids=Array.from({length:count},(_,i)=>i);
      for(let j=ids.length-1;j>0;j--){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const k=Math.floor((seed/4294967296)*(j+1));
        [ids[j],ids[k]]=[ids[k],ids[j]];
      }
      return new Set(ids.slice(0,pick));
    });
    for(let i=0;i<count;i++){
      const id=doc.subject.length+1,name=credit+'학점 과목 '+(i+1);
      g.subjects.push({name,credit,classes:diverse?n/2:single?1:n,teachers:single?1:Math.ceil(n/pick)});
      doc.subject.push({name,id,group:credit+'학점',semester:sem%2+1,pick});
      doc.student.forEach(({student_no},k)=>{
        const code=(Math.floor(k/2)*73%128)^(k%2?255:0);
        if(mode==='free'&&choices[Math.floor(k/2)].has(i)===Boolean(k%2))return;
        if(mode==='diverse'&&i%2!==((code>>(Math.floor(i/2)+(credit===4?0:credit===3?4:6)))&1))return;
        if(single&&(mode==='single'?Math.floor(i/pick)!==k%n:i===k%count))return;
        doc.enrollment.push({student_no,subject_id:id});
      });
    }
  }
  group(4,four);group(3,three);group(2,two);
  const fixed=[{name:'체육',credit:1,teachers:pe,classes:n},
    ...['음악','미술'].map(name=>({name,credit:2,cross:true,teachers:art,classes:n}))];
  const {links}=bridge.connect(doc,{groups},sem,groups);
  const plan=mobile.recommend(groups,fixed,links,{sem,classes:n,cca},weekly,base,doc.student);
  if(!plan?.update)return {plan,doc};
  bridge.apply(doc,[plan.update]);
  const input=sections.sectionsSummary(doc);
  for(const s of input.subjects)s.max=cap==null?'':String(cap);
  sections.applySections(doc,input);
  return {doc,plan};
}
function run(options){
  const {doc,plan}=school(options);
  if(!plan?.update)return {error:plan?.message||'지원하지 않는 구성'};
  schedule.placeBlocks(doc);
  const blocked=schedule.blocksSummary(doc).groups[0].blocked;
  schedule.assignStudents(doc);
  const summary=schedule.assignSummary(doc);
  return {doc,plan,blocked,unassigned:summary.unassigned,empty:summary.sections.filter(x=>!x.load).length};
}
// 가상 담당 교사는 과목 전담으로 두고 실제 29개 주간 교시까지 검산한다.
function weekly(doc,conflict=false){
  const blocks=require('../lib/timetable-blocks'),tt=require('../lib/timetable');
  const data=mobile.view(doc),problems=[], term=data.block_group[0].mobile.sem%2+1;
  const {active,blocks:layout,labels}=blocks.collect(data,3,term,problems);
  const subjects=[],teachers=[],assigned={sections:[]};
  const m=data.block_group[0].mobile;
  for(const s of active.values()){
    const spec=m.specs.find(x=>s.name===x.name);
    const ids=Array.from({length:spec.teachers},(_,i)=>s.id+'-'+i);
    ids.forEach((id,i)=>teachers.push({id,name:s.name+(i+1),...(conflict&&s.name==='음악'?{offDays:[0,1,3,4]}:{})}));
    const rows=data.section.filter(x=>x.subject_id===s.id),sections=[],names={};
    const used=ids.map(()=>[]);
    for(const x of rows){
      const section='3:s'+x.id;
      const k=used.findIndex(list=>list.every(y=>!mobile.clash(x,y)));
      if(k<0)throw Error(s.name+' 동시 수업 초과');
      used[k].push(x);
      sections.push(section);names[section]=s.name+' '+x.index+'반 ('+labels.get(section)+')';
      assigned.sections.push({section,teacher:ids[k]});
    }
    subjects.push({sections,labels:names});
  }
  const classes=Array.from({length:m.required[0].classes},(_,i)=>'3-'+(i+1));
  const split=blocks.split([{subjects,blocks:layout,classes}],assigned,teachers,problems);
  if(problems.length)throw Error(problems.join(', '));
  const periods=[7,7,6,7,7],fixed=[0,1,2,3,4].map(day=>({day,period:periods[day]-1,name:'창체'}));
  const input={periods,teachers,lessons:split.lessons,fixed};
  const result=tt.solve(input,{ms:600,iterations:5000});
  return {input,result,details:split.details};
}
module.exports={school,run,weekly};

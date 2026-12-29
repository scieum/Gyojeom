const {check}=require('./ranking');
const {readDoc,workFileName}=require('./work');
const path=require('node:path');
const fs=require('node:fs');
const roles=['정감독','부감독','복도감독','자습감독'];
const defaults={separate:null,weights:[3,2,1,1]};
const leaveKinds=['연가','출장','병가','공가','기타 복무'];
function changeLeave(year,payload){
  const list=year.examLeave??=[];
  if(payload?.remove){
    const i=list.findIndex(x=>x.key===payload.remove);
    check(i>=0,'이미 삭제된 일정입니다. 다시 열어 확인하세요.');
    list.splice(i,1);
    return;
  }
  const {id,kind,from,to,first,last}=payload??{};
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
    Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  check(year.teachers.some(t=>t.id===id)&&leaveKinds.includes(kind),'교사와 복무 종류를 확인하세요.');
  check(date(from)&&date(to)&&from<=to,'복무 시작일과 종료일을 확인하세요.');
  check(Number.isInteger(first)&&Number.isInteger(last)&&first>=1&&first<=last&&last<=12,'감독 불가 교시는 1~12교시 안에서 순서대로 선택하세요.');
  check(!list.some(x=>x.id===id&&x.from<=to&&from<=x.to&&x.first<=last&&first<=x.last),
    '같은 교사의 복무 시간이 겹칩니다. 기존 일정을 확인하세요.');
  list.push({key:require('node:crypto').randomUUID(),id,kind,from,to,first,last});
  list.sort((a,b)=>a.from.localeCompare(b.from)||a.first-b.first);
}
function policy(input){
  check(typeof input.separate==='boolean','3학년 별도 실시 여부를 먼저 선택하세요.');
  check(Array.isArray(input.weights)&&input.weights.length===4&&input.weights.every(n=>Number.isFinite(n)&&n>=0&&n<=100)&&input.weights.some(n=>n>0),'역할별 점수는 0~100 사이로 넣고 한 역할 이상에 점수를 주세요.');
  return {separate:input.separate,weights:input.weights};
}
function roundNumber(grade,key,separate){
  if(key==='2-2'&&grade===3&&separate)return 4;
  return ['1','1-2','2','2-2'].indexOf(key);
}
function jobs(slots,halls){
  const list=[];
  for(const s of slots){
    for(const g of s.groups){
      for(const role of g.kind==='고사실'?[0,1]:[3])list.push({slot:s.id,room:g.name,course:g.course,role});
    }
    for(let i=0;i<halls;i++)list.push({slot:s.id,room:'복도 '+(i+1),course:'',role:2});
  }
  return list;
}
function assign(list,teachers,weights,allowed,scores){
  const totals=new Map(scores);
  for(const slot of new Set(list.map(j=>j.slot))){
    const rows=list.filter(j=>j.slot===slot);
    // 고득점 역할부터 누적 부담이 적은 교사를 찾고, 막히면 같은 교시의 앞 배정을 이동한다.
    rows.sort((a,b)=>weights[b.role]-weights[a.role]);
    const taken=new Map();
    const sorted=[...teachers].sort((a,b)=>totals.get(a.id)-totals.get(b.id));
    function fill(job,seen){
      for(const busy of [false,true])for(const t of sorted){
        if(taken.has(t.id)!==busy||seen.has(t.id)||!allowed(t,job))continue;
        seen.add(t.id);
        if(!busy||fill(taken.get(t.id),seen)){
          taken.set(t.id,job);
          job.teacher=t.id;
          return true;
        }
      }
      return false;
    }
    for(const row of rows)check(fill(row,new Set()),slot+' '+row.room+' '+roles[row.role]+'에 배정 가능한 교사가 부족해요. 불가 시간과 복도 인원을 확인하세요.');
    for(const j of rows)totals.set(j.teacher,totals.get(j.teacher)+weights[j.role]);
  }
  return list;
}

function staffView(dir,doc,year,result,action,payload){
  const {grade,school_year}=doc.work;
  const {slots,term,planKey,subjects}=result;
  const plan=doc.exam.schedules[planKey];
  const settings=year.examPolicy??defaults;
  const {separate,weights}=settings;
  const teachers=year.teachers.map(({id,name})=>({id,name}));
  const leave=year.examLeave??[];
  const onLeave=(x,slot)=>x.from<=slot.date&&slot.date<=x.to&&x.first<=slot.period&&slot.period<=x.last;
  const unavailable=new Set();
  for(const slot of slots)for(const x of leave){
    if(onLeave(x,slot))
      unavailable.add(JSON.stringify([slot.id,x.id]));
  }
  const conflicts=[];
  const totals=new Map(teachers.map(t=>[t.id,0]));
  const stats=new Map(teachers.map(t=>[t.id,{...t,counts:[0,0,0,0],points:Array(separate?5:4).fill(0)}]));
  const busy=new Set(),warnings=[],published=[],omitted=[];
  const currentRound=roundNumber(grade,planKey,separate);
  const same=(a,b)=>['slot','room','course','role'].every(k=>a[k]===b[k]);
  function include(g,config,active){
    const rows=config?.rows??[];
    const required=jobs(active,config?.halls??0);
    if(!rows.length||rows.length!==required.length||!required.every((j,i)=>same(j,rows[i])&&stats.has(rows[i].teacher))){
      omitted.push(g);
      return;
    }
    const bySlot=new Map(active.map(s=>[s.id,s]));
    const clashes=rows.filter(j=>leave.some(x=>x.id===j.teacher&&onLeave(x,bySlot.get(j.slot))));
    if(clashes.length){
      for(const j of clashes){
        conflicts.push({grade:g,slot:j.slot,teacher:j.teacher});
        warnings.push(g+'학년 '+j.slot+' '+j.room+' '+stats.get(j.teacher).name+' 교사의 복무와 겹칩니다. 감독을 교체하거나 다시 배정하세요.');
      }
      omitted.push(g);
      return;
    }
    published.push(...rows.map(j=>({...j,grade:g})));
  }
  const mark=(slot,id)=>JSON.stringify([slot,id]);
  function count(j,index){
    const t=stats.get(j.teacher);
    if(!t){warnings.push('시간표에서 삭제된 교사의 감독 기록이 있어요.');return;}
    t.counts[j.role]++;
    t.points[index]+=weights[j.role];
    totals.set(t.id,totals.get(t.id)+weights[j.role]);
    busy.add(mark(j.slot,t.id));
  }
  for(const g of [1,2,3]){
    const file=path.join(dir,workFileName({schoolYear:school_year,grade:g}));
    if(g!==grade&&!fs.existsSync(file))continue;
    let other;
    try { other=g===grade?doc:readDoc(file); }
    catch {warnings.push(g+'학년 감독 기록을 읽지 못했어요.');continue;}
    if(g!==grade&&roundNumber(g,planKey,separate)===currentRound){
      const saved=other.exam?.schedules?.[planKey];
      if(saved?.entries?.length||saved?.staff){
        const view={...other,exam:{...other.exam,term,round:result.round}};
        include(g,saved.staff,require('./exam').exam(view,'get').slots);
      }
    }
    for(const [key,p] of Object.entries(other.exam?.schedules??{})){
      if(g===grade&&key===planKey)continue;
      const index=roundNumber(g,key,separate);
      if(index<0)continue;
      for(const j of p.staff?.rows??[])count(j,index);
    }
  }
  let config=plan.staff??{halls:1,excluded:[],avoidSubject:true,rows:[]};
  if(action==='staff'||action==='manual'){
    check(separate!==null,'연간 고사 설정을 먼저 저장하세요.');
    check(!warnings.some(w=>w.includes('읽지 못')),'다른 학년의 감독 기록을 확인하세요.');
    if(action==='staff'){
      const {halls,excluded,avoidSubject}=payload;
      check(Number.isInteger(halls)&&halls>=0&&halls<=30,'교시당 복도감독 수는 0~30명으로 넣으세요.');
      check(Array.isArray(excluded)&&excluded.every(e=>stats.has(e.id)&&slots.some(s=>s.id===e.slot)),'감독 불가 시간을 다시 확인하세요.');
      config={halls,excluded,avoidSubject:!!avoidSubject,rows:[]};
    }
  }
  const off=new Set(config.excluded.map(e=>mark(e.slot,e.id)));
  const takes=year.terms?.[term]?.takes??{};
  const names=new Map(subjects.map(c=>[c.key,c.name]));
  const teacherById=new Map(year.teachers.map(t=>[t.id,t]));
  const allowed=(t,j)=>{
    const key=mark(j.slot,t.id);
    if(busy.has(key)||off.has(key)||unavailable.has(key))return false;
    const [date,period]=j.slot.split(' ');
    const day=new Date(date+'T00:00:00').getDay()-1;
    const k=parseInt(period,10)-1;
    const teacher=teacherById.get(t.id);
    const blocked=x=>x.day===day&&x.period===k;
    if(teacher.offDays?.includes(day)||teacher.off?.some(blocked)||teacher.away?.some(x=>x.term===term&&blocked(x)))return false;
    return !(config.avoidSubject&&j.role<2&&takes[grade+':'+names.get(j.course)]?.[t.id]>0);
  };
  const required=jobs(slots,config.halls);
  const matches=required.length===config.rows.length&&required.every((j,i)=>same(j,config.rows[i]));
  if(action==='staff'){
    config.rows=assign(required,teachers,weights,allowed,totals);
    plan.staff=config;
  }
  if(action==='manual'){
    const {index,teacher}=payload;
    check(matches&&Number.isInteger(index)&&config.rows[index]&&stats.has(teacher),'감독 배정표를 다시 확인하세요.');
    const row=config.rows[index];
    const other=config.rows.find(j=>j.slot===row.slot&&j.teacher===teacher);
    check(allowed(stats.get(teacher),row)&&(!other||allowed(stats.get(row.teacher),other)),'감독 불가 시간, 교과 또는 다른 학년과 겹쳐요.');
    if(other)other.teacher=row.teacher;
    row.teacher=teacher;
  }
  const stale=action!=='staff'&&config.rows.length>0&&!matches;
  if(stale)warnings.push('시험실 구성이 바뀌었어요. 기존 점수는 유지되며 감독을 다시 배정하면 교체됩니다.');
  for(const j of config.rows){
    if(!unavailable.has(mark(j.slot,j.teacher))&&(!stats.has(j.teacher)||!allowed(stats.get(j.teacher),j)))warnings.push(j.slot+' '+j.room+' 감독 조건을 다시 확인하세요.');
    count(j,roundNumber(grade,planKey,separate));
  }
  include(grade,config,slots);
  return {settings,roles,teachers,config,stale,published,omitted,leave,leaveKinds,conflicts,
    unavailable:[...unavailable].map(k=>JSON.parse(k)),warnings:[...new Set(warnings)],stats:[...stats.values()]};
}
module.exports={staffView,policy,assign,roundNumber,changeLeave};

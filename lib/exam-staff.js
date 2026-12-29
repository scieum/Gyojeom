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
// 교사별 감독 설정 (남궁 고사 매크로의 '배정할 시간·배정 불가 고사실·이전 누적 업무강도'):
// skip 감독 제외 · max 한 회차 최대 횟수 · avoid 피할 고사실 이름 · start 교점 밖 지난 시험의 시작 점수. 모두 기본값이면 지운다
function changeRules(year,{id,skip=false,max=null,avoid=[],start=0}={}){
  check(year.teachers.some(t=>t.id===id),'교사를 확인하세요.');
  check(typeof skip==='boolean'&&(max===null||Number.isInteger(max)&&max>=0&&max<=99),'최대 감독 횟수는 0~99로 넣거나 비워 두세요.');
  check(Array.isArray(avoid)&&avoid.length<=50&&avoid.every(r=>typeof r==='string'&&r.trim()&&r.length<=30),'피할 고사실 이름을 확인하세요.');
  check(Number.isFinite(start)&&start>=0&&start<=100000,'시작 점수는 0~100000으로 넣으세요.');
  const rules=year.examRules??={};
  const rule={...skip?{skip}:{},...max!==null?{max}:{},...avoid.length?{avoid:[...new Set(avoid.map(r=>r.trim()))]}:{},...start?{start}:{}};
  if(Object.keys(rule).length)rules[id]=rule;else delete rules[id];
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
      // 별도 고사실도 정·부감독. 그 방 학생들의 과목을 모두 courses에 (자기 과목 시험 감독 피하기)
      const courses=g.kind==='별도 고사실'?{courses:[...new Set(g.people.map(p=>p.course))]}:{};
      for(const role of g.kind==='자습실'?[3]:[0,1])list.push({slot:s.id,room:g.name,course:g.course,role,...courses});
    }
    for(let i=0;i<halls;i++)list.push({slot:s.id,room:'복도 '+(i+1),course:'',role:2});
  }
  return list;
}
// 남궁 고사 매크로처럼 (docs/exam-macro.md): 교시마다 '이번 고사 감독 횟수 → 그날 감독 수 → 누적 점수'가 적은 교사부터 넣고,
// 다 넣은 뒤 ① 횟수 차이 1 이하로 넘기기 ② 하루 몰림을 다른 교사와 맞바꾸기 ③ 같은 교시 역할 맞바꿔 점수 고르게를 차례로 한다.
// counts·days: 같은 회차 다른 학년에서 이미 맡은 횟수(교사 id, 교사 id|날짜). max: 이번 회차 최대 횟수
function assign(list,teachers,weights,allowed,scores,{counts=new Map(),days=new Map(),max=new Map()}={}){
  const totals=new Map(teachers.map(t=>[t.id,scores.get(t.id)??0]));
  const count=new Map(teachers.map(t=>[t.id,counts.get(t.id)??0]));
  const day=new Map(days);
  const dateOf=j=>j.slot.split(' ')[0];
  const dayCount=(id,date)=>day.get(id+'|'+date)??0;
  const add=(id,j,n)=>{
    at[n>0?'add':'delete'](j.slot+'|'+id);
    totals.set(id,totals.get(id)+n*weights[j.role]);
    count.set(id,count.get(id)+n);
    day.set(id+'|'+dateOf(j),dayCount(id,dateOf(j))+n);
  };
  const byId=new Map(teachers.map(t=>[t.id,t]));
  const ok=(id,j)=>allowed(byId.get(id),j);
  const at=new Set(); // '교시|교사': 이 목록 안에서 그 교시에 이미 맡은 교사
  const free=(id,slot)=>!at.has(slot+'|'+id);
  const short=[];
  for(const slot of new Set(list.map(j=>j.slot))){
    const rows=list.filter(j=>j.slot===slot);
    // 고득점 역할부터 덜 맡은 교사를 찾고, 막히면 같은 교시의 앞 배정을 이동한다.
    rows.sort((a,b)=>weights[b.role]-weights[a.role]);
    const taken=new Map();
    const date=dateOf(rows[0]);
    const sorted=teachers.filter(t=>count.get(t.id)<(max.get(t.id)??Infinity))
      .sort((a,b)=>count.get(a.id)-count.get(b.id)||dayCount(a.id,date)-dayCount(b.id,date)||totals.get(a.id)-totals.get(b.id));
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
    for(const row of rows)if(!fill(row,new Set()))short.push(slot+' '+row.room+' '+roles[row.role]);
    for(const j of rows)if(j.teacher!=null)add(j.teacher,j,1);
  }
  // 모자란 곳을 한 번에 알린다
  check(!short.length,short.slice(0,5).join(', ')+(short.length>5?' 외 '+(short.length-5)+'곳':'')+'에 배정 가능한 교사가 부족해요. 불가 시간과 복도 인원을 확인하세요.');
  const limit=list.length*teachers.length+10;
  // ① 횟수: 가장 많은 교사의 감독을 그 시간이 빈, 가장 적은 교사에게 (이번 회차 다른 학년 몫까지 센다)
  for(let n=0,moved=true;moved&&n<limit;n++){
    moved=false;
    const order=[...teachers].sort((a,b)=>count.get(b.id)-count.get(a.id));
    for(const hi of order){
      for(const lo of [...order].reverse()){
        if(count.get(hi.id)-count.get(lo.id)<=1)break;
        if(count.get(lo.id)>=(max.get(lo.id)??Infinity))continue;
        const j=list.find(x=>x.teacher===hi.id&&free(lo.id,x.slot)&&ok(lo.id,x));
        if(!j)continue;
        add(hi.id,j,-1);j.teacher=lo.id;add(lo.id,j,1);moved=true;break;
      }
      if(moved)break;
    }
  }
  // ② 날짜: A가 d1에 d2보다 2번 이상 많으면, d2에 더 많은 B와 d1·d2 감독을 맞바꾼다 (횟수는 그대로)
  // 바꾼 뒤에도 이어서 훑고, 한 바퀴 동안 바뀐 게 없으면 멈춘다
  const swap=(a,b)=>{const [x,y]=[a.teacher,b.teacher];add(x,a,-1);add(y,b,-1);a.teacher=y;b.teacher=x;add(y,a,1);add(x,b,1);};
  const dates=[...new Set(list.map(dateOf))];
  const onDate=new Map(dates.map(d=>[d,list.filter(j=>dateOf(j)===d)]));
  for(let n=0,moved=true;moved&&n<limit;n++){
    moved=false;
    for(const ja of list){
      const A=ja.teacher,d1=dateOf(ja);
      for(const d2 of dates){
        if(dayCount(A,d1)-dayCount(A,d2)<2)continue;
        const jb=onDate.get(d2).find(jb=>{const B=jb.teacher;
          return B!==A&&dayCount(B,d2)-dayCount(B,d1)>=1&&free(A,jb.slot)&&free(B,ja.slot)&&ok(B,ja)&&ok(A,jb);});
        if(jb){swap(ja,jb);moved=true;break;}
      }
    }
  }
  // ③ 점수: 같은 교시에서 점수 많은 교사가 무거운 역할이면, 맞바꿔 둘의 차이가 줄 때만 바꾼다 (횟수·날짜는 그대로)
  const bySlot=[...new Set(list.map(j=>j.slot))].map(s=>list.filter(j=>j.slot===s));
  for(let n=0,moved=true;moved&&n<limit;n++){
    moved=false;
    for(const rows of bySlot)for(const ja of rows)for(const jb of rows){
      const delta=weights[ja.role]-weights[jb.role],gap=totals.get(ja.teacher)-totals.get(jb.teacher);
      if(delta<=0||gap<=0||delta>=gap||!ok(ja.teacher,jb)||!ok(jb.teacher,ja))continue;
      swap(ja,jb);moved=true;
    }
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
  const rules=year.examRules??{};
  const rule=id=>rules[id]??{};
  const totals=new Map(teachers.map(t=>[t.id,rule(t.id).start??0]));
  const stats=new Map(teachers.map(t=>[t.id,{...t,counts:[0,0,0,0],points:Array(separate?5:4).fill(0),start:rule(t.id).start??0}]));
  const busy=new Set(),warnings=[],published=[],omitted=[];
  const currentRound=roundNumber(grade,planKey,separate);
  const roundCounts=new Map(),roundDays=new Map(); // 같은 회차(다른 학년 포함) 감독 횟수와 날짜별 횟수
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
    if(index===currentRound){
      roundCounts.set(t.id,(roundCounts.get(t.id)??0)+1);
      const d=t.id+'|'+j.slot.split(' ')[0];
      roundDays.set(d,(roundDays.get(d)??0)+1);
    }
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
    if(rule(t.id).skip||rule(t.id).avoid?.includes(j.room))return false;
    const [date,period]=j.slot.split(' ');
    const day=new Date(date+'T00:00:00').getDay()-1;
    const k=parseInt(period,10)-1;
    const teacher=teacherById.get(t.id);
    const blocked=x=>x.day===day&&x.period===k;
    if(teacher.offDays?.includes(day)||teacher.off?.some(blocked)||teacher.away?.some(x=>x.term===term&&blocked(x)))return false;
    return !(config.avoidSubject&&j.role<2&&(j.courses??[j.course]).some(c=>takes[grade+':'+names.get(c)]?.[t.id]>0));
  };
  const required=jobs(slots,config.halls);
  const matches=required.length===config.rows.length&&required.every((j,i)=>same(j,config.rows[i]));
  if(action==='staff'){
    const max=new Map(teachers.filter(t=>rule(t.id).max!=null).map(t=>[t.id,rule(t.id).max]));
    config.rows=assign(required,teachers,weights,allowed,totals,{counts:roundCounts,days:roundDays,max});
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
  // 화면(피그마 408:22468)의 '이번 회차' 칸과 '한 사람 a~b번 · 하루 최대 c번'
  for(const t of stats.values()){
    t.round=roundCounts.get(t.id)??0;
    t.dayMax=Math.max(0,...[...roundDays].filter(([k])=>k.startsWith(t.id+'|')).map(([,n])=>n));
  }
  return {settings,roles,teachers,config,stale,published,omitted,leave,leaveKinds,conflicts,rules,
    unavailable:[...unavailable].map(k=>JSON.parse(k)),warnings:[...new Set(warnings)],stats:[...stats.values()]};
}
module.exports={staffView,policy,assign,roundNumber,changeLeave,changeRules};

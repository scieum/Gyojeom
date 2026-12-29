const tt = require('./timetable');
const when = x => '월화수목금'[x.day]+' '+(x.period+1)+'교시';
const same = (a,b) => a.day===b.day && a.period===b.period;
const key = x => JSON.stringify([x.lesson,x.day,x.period]);

// 실제 원본을 고치지 않고 한 조건만 바꿔 전체 시간표를 다시 계산한다.
function diagnose(input,locks,hard,details=[]) {
  const lines=new Set(hard), trials=[], affected=new Set();
  const slots=input.periods.flatMap((n,day)=>Array.from({length:n},(_,period)=>({day,period})));
  const teachers=new Map(input.teachers.map(t=>[t.id,{t,off:tt.blockedSlots(t,input.periods)}]));
  const add=(label,change)=>{if(!trials.some(x=>x.label===label))trials.push({label,change})};
  for(const l of input.lessons){
    const reasons=[],free=[];
    for(const x of slots){
      const fixed=(input.fixed||[]).filter(f=>same(x,f)&&(!f.groups||l.groups.some(g=>f.groups.includes(g))));
      const busy=l.teachers.map(id=>teachers.get(id)).filter(a=>a.off.some(o=>same(o,x)));
      if(!fixed.length&&!busy.length){free.push(x);continue}
      if(busy.some(({t})=>t.offDays?.includes(x.day)))continue;
      const labels=fixed.map(f=>f.name||'고정 시간');
      for(const {t} of busy){
        const away=t.away?.find(o=>same(o,x));
        labels.push(t.name+' '+(away?(away.kind==='teach'?'타교 출강':'이동'):t.off?.some(o=>same(o,x))?'수업 불가':'육아시간'));
      }
      reasons.push({x,fixed,busy,label:when(x)+' '+labels.join('·')});
    }
    let pairs=0;
    for(let i=1;i<free.length;i++)if(free[i].day===free[i-1].day&&free[i].period===free[i-1].period+1){pairs++;i++}
    if(free.length>=l.hours&&(!l.double||pairs>=Math.floor(l.hours/2)))continue;
    affected.add(l.id);
    const coming=l.teachers.map(id=>teachers.get(id).t).filter(t=>t.offDays?.length)
      .map(t=>t.name+' 출근 '+[...'월화수목금'].filter((_,d)=>!t.offDays.includes(d)).join('·'));
    lines.add(l.name+' · 필요 '+l.hours+'교시 / 공통 가능 '+free.length+'교시'+
      (l.double?' · 연강 가능 '+pairs+'쌍':'')+' · '+[...coming,...reasons.map(r=>r.label)].join(', '));
    for(const {x,fixed,busy} of reasons){
      if(!fixed.length&&busy.length===1&&busy[0].t.off?.some(o=>same(o,x))){
        const {t}=busy[0];
        add(t.name+' '+when(x)+' 수업 가능으로 변경',copy=>{
          const teacher=copy.teachers.find(a=>a.id===t.id);
          teacher.off=teacher.off.filter(o=>!same(o,x));
        });
      }
      if(fixed.length===1&&!busy.length){
        const f=fixed[0], index=input.fixed.indexOf(f);
        const dest=slots.filter(y=>!(input.fixed||[]).some(g=>same(g,y))&&!free.includes(y));
        for(const y of dest.slice(0,2))add((f.name||'고정 시간')+' '+when(x)+' → '+when(y),copy=>Object.assign(copy.fixed[index],y));
      }
    }
  }
  if(locks.length)add('수업 잠금 전체 해제',(_,pins)=>{pins.length=0});
  const tests=trials.slice(0,5).map(({label,change})=>{
    const copy=structuredClone(input), pins=structuredClone(locks);
    change(copy,pins);
    const r=tt.solve(copy,{locks:pins,ms:350,iterations:12000});
    const status=!r.hard.length?'전체 배치 확인':'해결 미확인';
    const slots=copy.lessons.filter(l=>affected.has(l.id)||pins.length===0&&locks.some(x=>x.lesson===l.id))
      .map(l=>l.name+' · '+r.placed.filter(x=>x.lesson===l.id).sort((a,b)=>a.day-b.day||a.period-b.period).map(when).join(', '));
    details.push({label,status,success:!r.hard.length,lines:r.hard.length?r.hard.slice(0,5):slots});
    return label+' → '+status;
  });
  if(tests.length)lines.add('가상 변경 결과 (파일에는 적용하지 않았어요)\n'+tests.join('\n'));
  else lines.add('교사별 가능 시간과 고정 교시, 같은 타임의 담당 분반을 확인해 주세요.');
  return [...lines].join('\n');
}

function failure(input,locks,hard){
  const trials=[];
  const description=diagnose(input,locks,hard,trials);
  const error='조건을 만족하는 배치를 찾지 못했어요. 기존 시간표는 유지했어요.\n'+description.split('\n가상 변경 결과')[0];
  return {error,trials};
}

// 연강 두 칸이 항상 하나의 잠금으로 취급되도록 수업 내 순번으로 식별한다.
function groups(input,placed){
  input=tt.prepare(input); // 되도록·끈 연강은 1시간씩 놓였다
  const list=[];
  let cursor=0;
  for(const l of input.lessons){
    for(let i=0;i<l.hours;){
      const len=l.double&&i+1<l.hours?2:1, x=placed[cursor];
      if(x?.lesson!==l.id)throw Error('시간표를 다시 만들어 주세요.');
      list.push({lesson:l.id,index:i,len,day:x.day,period:x.period,name:l.name});
      cursor+=len;i+=len;
    }
  }
  return list;
}
function scoped(input,result,locks,scope){
  if(!scope)return locks;
  const active=new Set(input.lessons.filter(l=>(scope.kind==='teacher'?l.teachers:l.groups).includes(scope.id)).map(l=>l.id));
  if(!active.size)throw Error('선택한 대상에 수업이 없어요.');
  return [...locks,...groups(input,result.placed).filter(x=>!active.has(x.lesson)&&
    !locks.some(p=>p.lesson===x.lesson&&p.index===x.index))];
}

function metrics(input,placed,previous=[]){
  const byId=new Map(input.lessons.map(l=>[l.id,l]));
  const loads=new Map(input.teachers.map(t=>[t.id,input.periods.map(()=>new Set())]));
  const seen=new Map(), was=new Set(previous.map(key));
  let gaps=0,longest=0,repeats=0,changes=0;
  for(const x of placed){
    const l=byId.get(x.lesson);
    for(const id of l.teachers)loads.get(id)[x.day].add(x.period);
    const k=JSON.stringify([l.blockKey||l.id,x.day]);
    if(!seen.has(k))seen.set(k,new Set());
    if(seen.get(k).size&&!l.double)repeats++;
    seen.get(k).add(x.period);
    if(!was.has(key(x)))changes++;
  }
  for(const days of loads.values())for(const day of days){
    if(!day.size)continue;
    let run=0;
    for(let p=Math.min(...day);p<=Math.max(...day);p++){
      if(day.has(p))longest=Math.max(longest,++run);
      else{gaps++;run=0}
    }
  }
  return {gaps,longest,repeats,changes};
}

function compare(input,locks,previous,ms=2200){
  const variants=[],seen=new Set(),failures=[];
  for(const [i,profile] of ['balanced','compact','spread'].entries()){
    const r=tt.solve(input,{locks,profile,seed:17+i*101,ms});
    if(r.hard.length){failures.push(...r.hard);continue}
    const sig=JSON.stringify(r.placed.map(key).sort());
    if(seen.has(sig))continue;
    seen.add(sig);
    variants.push({label:['균형','교사 공강 최소화','요일 분산'][i],placed:r.placed,
      metrics:metrics(input,r.placed,previous),soft:r.soft});
  }
  return {variants,failures:[...new Set(failures)]};
}
module.exports={failure,diagnose,groups,scoped,metrics,compare,key};

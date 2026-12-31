// 분반별 수업 구간을 교시 단위로 펼친다. 서로 다른 선택 그룹은 각자 1번 타임에서 시작한다.
function collect(doc,grade,term,problems) {
  const active=new Map(doc.subject.filter(s=>s.semester==null||Number(s.semester)===term).map(s=>[s.id,s]));
  const layouts=new Map(),blocks=[],labels=new Map();
  for(const bg of doc.block_group){
    if(![...active.values()].some(s=>s.group===bg.group))continue;
    const group=[];
    for(const spec of bg.layout??[]){
      if(!Number.isInteger(spec.width)||spec.width<1||spec.width>50){
        problems.push(bg.group+' 타임의 주당 교시를 확인해 주세요.');continue;
      }
      const i=blocks.length;
      const block={key:grade+':'+(i+1),grade,name:grade+'학년 '+('ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]??i+1)+'타임',
        hours:spec.width,sections:[],parts:Array.from({length:spec.width},()=>[])};
      group.push(block);blocks.push(block);
    }
    layouts.set(bg.group,{group,credits:new Map(bg.credits??[])});
  }
  for(const x of doc.section){
    const s=active.get(x.subject_id);
    if(!s)continue;
    const layout=layouts.get(s.group),credit=layout?.credits.get(s.name);
    const names=new Set();
    let total=0;
    for(const t of x.times??[{block:x.block}]){
      const block=layout?.group[t.block-1];
      if(!block){problems.push(s.name+' '+x.index+'반의 타임과 시수를 먼저 지정해 주세요.');continue}
      const start=t.start??(x.half===2?block.hours/2:0);
      const end=t.end??(start+(credit??(x.half?block.hours/2:block.hours)));
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>block.hours){
        problems.push(s.name+' '+x.index+'반 수업 구간이 타임 범위를 벗어나요.');continue;
      }
      const id=grade+':s'+x.id;
      if(!block.sections.includes(id))block.sections.push(id);
      names.add(block.name.split(' ')[1]);
      for(let i=start;i<end;i++){
        if(block.parts[i].includes(id))problems.push(s.name+' '+x.index+'반의 수업 구간이 겹쳐요.');
        else block.parts[i].push(id);
      }
      total+=end-start;
    }
    if(credit!=null&&total!==credit)problems.push(s.name+' '+x.index+'반은 '+credit+'교시 중 '+total+'교시가 지정됐어요.');
    labels.set(x.id,[...names].join('·'));
  }
  return {active,blocks,labels};
}

// 담당표에는 교사별 분반 수만 지정된다. 같은 과목, 같은 시수 안에서만
// 담당 분반을 바꾸고 동시에 겹치는 수업 수가 줄어드는 교환만 채택한다.
function repair(g,owner) {
  const slots=new Map();
  for(const b of g.blocks)for(const ids of b.parts)for(const id of ids){
    if(!slots.has(id))slots.set(id,[]);
    slots.get(id).push(ids);
  }
  const conflicts=(id,t,except)=>slots.get(id).reduce((sum,row)=>
    sum+row.filter(k=>k!==id&&k!==except&&owner.get(k)===t).length,0);
  const lists=g.subjects.filter(s=>!s.fixed).map(s=>s.sections.filter(k=>owner.has(k)&&slots.has(k)));
  for(;;){
    let best=null;
    for(const ids of lists)for(const a of ids){
      const ta=owner.get(a);
      if(!conflicts(a,ta))continue;
      for(const b of ids){
        const tb=owner.get(b);
        if(ta===tb||slots.get(a).length!==slots.get(b).length)continue;
        const gain=conflicts(a,ta,b)+conflicts(b,tb,a)-conflicts(a,tb,b)-conflicts(b,ta,a);
        if(gain>(best?.gain??0))best={gain,a,b,ta,tb};
      }
    }
    if(!best)break;
    owner.set(best.a,best.tb);
    owner.set(best.b,best.ta);
  }
}

// 실제로 같은 분반 구성이 반복되는 교시만 하나로 합친다.
function split(grades,assigned,teachers,problems,overrides=new Map()) {
  const offset=new Map();
  const owner=new Map(assigned.sections.map(x=>[x.section,x.teacher]));
  const teacher=new Map(teachers.map(t=>[t.id,t.name]));
  const lessons=[],details={};
  for(const g of grades){
    repair(g,owner);
    const labels=new Map(g.subjects.filter(x=>!x.fixed).flatMap(s=>s.sections.map(id=>[id,s.labels[id].split(' (')[0]])));
    for(const b of g.blocks){
      const sets=new Map();
      for(const ids of b.parts){
        const people=ids.map(k=>{
          const i=offset.get(k)||0;
          offset.set(k,i+1);
          return overrides.has(k)?overrides.get(k)[i]:owner.get(k);
        });
        const key=JSON.stringify([ids,people]);
        if(!sets.has(key))sets.set(key,{ids,people,hours:0});
        sets.get(key).hours++;
      }
      let part=0;
      for(const {ids,hours,people} of sets.values()){
        const id=sets.size===1?b.key:b.key+':part'+(++part);
        const who=people.filter(Boolean);
        for(const t of new Set(who.filter((v,i)=>who.indexOf(v)!==i))){
          const courses=ids.filter((k,i)=>people[i]===t).map(k=>labels.get(k));
          problems.push(b.name+'에 '+teacher.get(t)+' 교사가 '+courses.join(', ')+' 수업을 동시에 맡아요.');
        }
        details[id]=ids.map((k,i)=>({name:labels.get(k),teacher:people[i],section:k}));
        const lesson={id,name:b.name,teachers:[...new Set(who)],groups:g.classes,hours};
        if(sets.size>1)lesson.blockKey=b.key;
        lessons.push(lesson);
      }
    }
  }
  return {lessons,details};
}
// 이동반 강의실: 분반마다 그 학년 학급 교실 하나를 정한다. 같은 시간에 한 교실에는 한 분반,
// 같은 과목의 분반끼리는 다른 교실 (나이스에 같은 과목 분반을 한 학급에 넣으면 입력이 어렵다, 사용자 2026-12-31).
// 분반이 많은 과목, 같은 시간에 함께 있는 분반이 많은 분반부터 덜 쓴 교실에 놓는다. 피할 수 없으면 경고만 남긴다.
// shortcut: 학급 교실만 쓰고 특별실은 따로 보지 않는다. 탐욕 배치라 드물게 더 나은 배치를 놓칠 수 있다(경고로 드러남).
function classrooms(grades) {
  const room=new Map(),warnings=[];
  for(const g of grades){
    const subjectOf=new Map(g.subjects.filter(s=>!s.fixed).flatMap(s=>s.sections.map(id=>[id,s])));
    const label=id=>(subjectOf.get(id)?.labels[id]??id).split(' (')[0];
    const together=new Map(),blockOf=new Map();
    for(const b of g.blocks)for(const ids of b.parts)for(const id of ids){
      if(!together.has(id))together.set(id,new Set());
      for(const o of ids)if(o!==id)together.get(id).add(o);
      if(!blockOf.has(id))blockOf.set(id,b.name);
    }
    const size=id=>subjectOf.get(id)?.sections.length??1;
    const ids=[...together.keys()].sort((a,b)=>size(b)-size(a)||together.get(b).size-together.get(a).size||a.localeCompare(b,'ko',{numeric:true}));
    const used=new Map(g.classes.map(r=>[r,0]));
    const pick=ok=>g.classes.filter(ok).sort((a,b)=>used.get(a)-used.get(b))[0];
    for(const id of ids){
      const busy=new Set([...together.get(id)].map(o=>room.get(o)).filter(Boolean));
      const mates=(subjectOf.get(id)?.sections??[]).filter(o=>o!==id&&room.has(o));
      let r=pick(x=>!busy.has(x)&&!mates.some(o=>room.get(o)===x));
      if(!r){
        r=pick(x=>!busy.has(x));
        if(!r){warnings.push(blockOf.get(id)+'에 분반이 교실('+g.classes.length+'개)보다 많아 '+label(id)+'의 강의실을 정하지 못했어요.');continue}
        const same=mates.filter(o=>room.get(o)===r).map(label);
        warnings.push(label(id)+'이(가) '+same.join('·')+'과(와) 같은 강의실('+r+')을 써요. 학급보다 분반이 많아 피할 수 없어요.');
      }
      room.set(id,r);used.set(r,used.get(r)+1);
    }
  }
  return {room,warnings};
}
module.exports={collect,split,classrooms};

// 연간 편성은 항상 복사본에서 실행한다. 저장할 때는 두 학기의 배정만 함께 반영한다.
const schedule=require('./schedule');
const mobile=require('./mobile');
const bridge=require('./plan-enrollment');
const tf=require('./timetable-file');
const tt=require('./timetable');
const check=(ok,message)=>{if(!ok)throw Error(message)};
const label=s=>/음악/.test(s.name)?'음악':/미술/.test(s.name)?'미술':null;

function prepare(source,updates){
  check(source.student.length&&updates.length===2,'두 학기의 학생과 통합 이동반 자료가 필요해요.');
  const doc=structuredClone(source);
  const saved=doc.section;
  check(!saved.some(x=>x.pinned)&&!doc.assignment.some(x=>x.manual),'수동 배정 또는 고정 분반이 있어요. 버전을 저장하고 수동 지정을 해제한 뒤 다시 계산해 주세요.');
  const ids=new Set(doc.student.map(s=>s.student_no));
  check(ids.size===doc.student.length,'중복된 학번이 있어요.');
  const names=updates.flatMap(g=>g.mobile.sources);
  check(new Set(names).size===names.length&&doc.subject.every(s=>names.includes(s.group)),'두 학기의 수강신청 묶음을 학기별로 구분해 주세요.');
  const plans=structuredClone(updates);
  plans.forEach((g,i)=>{
    const m=g.mobile;
    check(m.sem===(Number(doc.work.grade)-1)*2+i,'작업 학년과 추천 학기가 달라요.');
    const arts=m.required.filter(x=>x.side!=null);
    check(arts.length===2&&arts.some(x=>label(x)==='음악')&&arts.some(x=>label(x)==='미술'),'두 학기 모두 음악·미술 교차 과목을 지정해 주세요.');
    delete m.artByNo;
  });
  bridge.apply(doc,plans);
  doc.block_group=plans;
  doc.section=[];doc.assignment=[];
  const projected=mobile.view(doc);
  let id=Math.max(0,...saved.map(x=>x.id));
  for(const s of projected.subject){
    const m=plans.find(g=>g.group===s.group).mobile;
    const spec=m.specs.find(a=>mobile.norm(a.name)===mobile.norm(s.name));
    const old=saved.filter(x=>x.subject_id===s.id);
    const required=m.required.find(x=>x.id===s.id);
    const sourceCount=new Set(doc.enrollment.filter(e=>e.subject_id===s.id&&e.sourceBlock).map(e=>e.sourceColumn+':'+e.sourceBlock)).size;
    const count=old.length||spec?.classes||sourceCount;
    check(count,s.name+' 개설반수를 먼저 입력해 주세요.');
    if(required)check(count===required.classes,s.name+' 개설반수를 확인해 주세요.');
    for(let k=0;k<count;k++)doc.section.push({id:old[k]?.id??++id,index:k+1,subject_id:s.id,block:null,max_size:old[k]?.max_size??null});
  }
  schedule.placeBlocks(doc);
  for(const bg of plans){
    const {subjects,sections,picks}=schedule.groupData(doc,bg.group);
    if(require('./annual-four')(bg,subjects,sections,picks)){
      bg.mobile.annualFour=true;
      mobile.validate(bg,subjects,sections);
    }
  }
  return doc;
}

// 학교 지정 교차 과목의 순서는 학기마다 달라질 수 있어 이름으로 연결한다.
function candidates(doc,source){
  const people=doc.student.slice().sort((a,b)=>String(a.student_no).localeCompare(String(b.student_no)));
  const units=doc.block_group.map(bg=>{
    const {picks,subjects,sections}=schedule.groupData(doc,bg.group);
    const arts=bg.mobile.required.filter(s=>s.side!=null);
    const music=arts.find(x=>label(x)==='음악');
    const byId=new Map(subjects.map(s=>[s.id,sections.filter(x=>x.subject_id===s.id)]));
    const cache=new Map();
    function fits(no,side){
      const ids=(picks.get(no)||[]).filter(id=>!arts.some(x=>x.id===id));
      ids.push(arts.find(s=>s.side===side).id);
      const key=ids.join();
      if(!cache.has(key))cache.set(key,schedule.splitMatch(ids,id=>byId.get(id)||[]).length===ids.length);
      return cache.get(key);
    }
    return {music:music.side,fits};
  });
  const saved=source.block_group.find(g=>g.mobile?.sem===doc.block_group[0].mobile.sem)?.mobile;
  const priorMusic=saved?.required.find(x=>label(x)==='음악');
  const previous=new Map(source.assignment.filter(a=>a.section_id!=null&&a.subject_id===priorMusic?.id).map(a=>[a.student_no,0]));
  const previousArt=saved?.required.find(x=>label(x)==='미술');
  for(const a of source.assignment)if(a.section_id!=null&&a.subject_id===previousArt?.id)previous.set(a.student_no,1);
  const initial=people.map((s,i)=>previous.size===people.length?previous.get(s.student_no):i%2);
  const cost=people.map(s=>[0,1].map(v=>units.reduce((n,u,i)=>n+Number(!u.fits(s.student_no,u.music^v^i)),0)));
  const sorted=people.map((_,i)=>i).sort((a,b)=>(cost[a][0]-cost[a][1])-(cost[b][0]-cost[b][1])||initial[a]-initial[b]);
  const balanced=people.map(()=>1);
  sorted.slice(0,Math.ceil(people.length/2)).forEach(i=>balanced[i]=0);
  const groups=new Map();
  for(const [i,s] of people.entries()){
    const room=s.new_class??'';
    if(!groups.has(room))groups.set(room,[]);
    groups.get(room).push(i);
  }
  const roomOrder=[...groups.values()].flat();
  const byRoom=people.map(()=>0);
  roomOrder.forEach((i,j)=>byRoom[i]=j%2);
  const seen=new Set();
  return [['기존 순서',initial],['양 학기 선택 우선',balanced],['기준반별 교차',byRoom],['교차 순서 반전',balanced.map(v=>1-v)]]
    .filter(([,bits])=>{
      const k=bits.join('');
      if(seen.has(k)||Math.abs(bits.length-2*bits.reduce((a,b)=>a+b,0))>1)return false;
      seen.add(k);return true;
    }).map(([name,bits])=>({name,changes:bits.filter((v,i)=>v!==initial[i]).length,
      maps:units.map((u,i)=>Object.fromEntries(people.map((s,j)=>[s.student_no,u.music^bits[j]^i])))}));
}

function evaluate(doc){
  const missed=new Set(),both=new Set(),arts=new Map();
  const terms=doc.block_group.map(bg=>{
    const {picks,subjects,sections}=schedule.groupData(doc,bg.group);
    const ids=new Set(subjects.map(s=>s.id));
    const rows=doc.assignment.filter(x=>ids.has(x.subject_id));
    const art=new Map(bg.mobile.required.filter(s=>s.side!=null).map(s=>[s.id,label(s)]));
    const failed=new Set();
    for(const x of rows){
      if(x.section_id==null)failed.add(x.student_no);
      else if(art.has(x.subject_id)){
        if(!arts.has(x.student_no))arts.set(x.student_no,new Set());
        arts.get(x.student_no).add(art.get(x.subject_id));
      }
    }
    for(const no of failed){if(missed.has(no))both.add(no);missed.add(no)}
    const audit=require('./mixed-mobile').audit(bg,doc.student,picks,sections,rows,subjects);
    check(!audit.over&&!audit.overlaps,'교시 중복 또는 분반 정원 초과가 발견됐어요.');
    const sizes=new Map(sections.map(x=>[x.id,0]));
    for(const x of rows)if(x.section_id!=null)sizes.set(x.section_id,sizes.get(x.section_id)+1);
    let spread=0;
    for(const s of subjects){
      const values=sections.filter(x=>x.subject_id===s.id).map(x=>sizes.get(x.id));
      if(values.length>1)spread+=Math.pow(Math.max(...values)-Math.min(...values),2);
    }
    return {...audit,spread,smallest:Math.min(...sizes.values()),largest:Math.max(...sizes.values()),missing:failed.size,requests:rows.filter(x=>x.section_id==null).length};
  });
  return {terms,missing:missed.size,both:both.size,switched:[...arts.values()].filter(s=>s.size===2).length};
}

function optimize(source,updates){
  const doc=prepare(source,updates);
  const options=candidates(doc,source);
  let best;
  const scores=[];
  for(const option of options){
    doc.block_group.forEach((bg,i)=>{bg.mobile.artByNo=option.maps[i]});
    schedule.assignStudents(doc);
    const result=evaluate(doc);
    const score=[result.terms.reduce((n,r)=>n+r.total-r.complete,0),result.terms.reduce((n,r)=>n+r.requests,0),
      -result.switched,result.both,Math.max(...result.terms.map(x=>x.largest)),result.terms.reduce((n,t)=>n+t.spread,0),option.changes];
    scores.push({name:option.name,missing:result.missing,terms:result.terms.map(x=>x.missing)});
    const diff=best?score.findIndex((x,i)=>x!==best.score[i]):-1;
    if(!best||diff>=0&&score[diff]<best.score[diff])best={score,option,result,assignment:doc.assignment};
  }
  doc.assignment=best.assignment;
  doc.block_group.forEach((bg,i)=>{bg.mobile.artByNo=best.option.maps[i]});
  // 한 학기만 막히면 반대 학기 배정과 예술 교차를 고정하고 해당 학기만 다시 탐색한다.
  for(const [i,bg] of doc.block_group.entries()){
    if(!bg.mobile.annualFour)continue;
    const ids=schedule.groupData(doc,bg.group).ids;
    for(let round=1;round<=12&&(best.result.terms[i].missing||round<=4&&best.result.terms[i].smallest<Math.floor(doc.student.length/24));round++){
      const partial={...doc,block_group:[structuredClone(bg)],section:structuredClone(doc.section.filter(x=>ids.has(x.subject_id))),assignment:[]};
      partial.block_group[0].mobile.searchRound=round;
      schedule.placeBlocks(partial);
      schedule.assignStudents(partial);
      const trial={...doc,assignment:[...doc.assignment.filter(x=>!ids.has(x.subject_id)),...partial.assignment],
        section:[...doc.section.filter(x=>!ids.has(x.subject_id)),...partial.section]};
      const result=evaluate(trial);
      const prior=best.result.terms[i],next=result.terms[i];
      if(next.complete<prior.complete||next.complete===prior.complete&&
        (next.requests>prior.requests||next.requests===prior.requests&&
          (next.largest>prior.largest||next.largest===prior.largest&&next.spread>=prior.spread)))continue;
      doc.assignment=trial.assignment;
      const chosen=new Map(partial.section.map(x=>[x.id,x]));
      doc.section=doc.section.map(x=>chosen.get(x.id)??x);
      bg.mobile.searchRound=round;
      best.result=result;
      best.option.name=(i+1)+'학기 타임 재조정 '+round;
      scores.push({name:best.option.name,missing:result.missing,terms:result.terms.map(x=>x.missing)});
    }
  }
  const rooms=doc.student.filter(s=>s.new_class!=null).length;
  return {doc,summary:{...best.result,scores,selected:best.option.name,rooms,total:doc.student.length,
    ready:best.result.terms.every(t=>t.complete===t.total)&&best.result.switched===doc.student.length}};
}

function teacherChecks(dir,year,counts,doc){
  return [1,2].map(term=>{
    const built=tf.buildInput(dir,year,term,counts,doc);
    const {input}=built;
    const details=built.problems.slice();
    const hard=[...built.blocking,...tt.check(input)];
    if(!hard.length&&!details.length){
      const r=tt.solve(input,{locks:year.terms[term].locks||[],ms:1000,iterations:18000});
      hard.push(...r.hard);
    }
    return {status:hard.length?'충돌 확인 필요':details.length?'담당 확인 필요':'주간표 시험 통과',
      messages:[...new Set([...hard,...details])],blocked:!!hard.length};
  });
}
module.exports={prepare,optimize,evaluate,teacherChecks};

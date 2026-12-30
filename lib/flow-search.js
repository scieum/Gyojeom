const schedule=require('./schedule');
const flow=require('./flow');
function rank(a,b){
  for(const k of ['missing','pending','over','gap','imbalance'])if(a.score[k]!==b.score[k])return a.score[k]-b.score[k];
  return a.score.changed.length-b.score.changed.length;
}
module.exports=function search(doc,total,progress,minimum,{mode,control}){
  const seen=new Set(), plans=[];
  let first,last=0,improved=Date.now();
  for(let i=0;i<total;i++){
    const trial={...doc,section:structuredClone(doc.section),assignment:[]};
    schedule.placeBlocks(trial,i>0,minimum);
    const k=trial.section.map(flow.slots).join('|');
    if(!seen.has(k)){
      seen.add(k);
      if(flow.assign(trial,doc)&&!flow.issues(trial).length){
        const score=flow.metrics(trial,doc);
        if(score.missing!=null){
          first??=score.missing;
          const plan={section:trial.section,assignment:trial.assignment,score};
          if(!plans.length||rank(plan,plans[0])<0)improved=Date.now();
          plans.push(plan);plans.sort(rank);plans.splice(3);
        }
      }
    }
    const best=plans[0]?.score,now=Date.now();
    if(now-last>140||i===total-1){
      progress({first,best:best?.missing,done:i+1,total,distinct:seen.size,improved});last=now;
    }
    if(Atomics.load(control,0)||mode==='fast'&&best||mode==='normal'&&best?.missing===0&&best.gap<=1&&i>=2)break;
  }
  // Keep structural changes separate from the fixed-condition ranking.
  if(plans[0]?.score.missing&&mode!=='fast'&&!Atomics.load(control,0)){
    const winner={...doc,...plans[0]};
    const counts=new Map();
    for(const a of winner.assignment)if(a.section_id==null)counts.set(a.subject_id,(counts.get(a.subject_id)||0)+1);
    const subject=[...counts].sort((a,b)=>b[1]-a[1]).map(([id])=>doc.subject.find(x=>x.id===id))
      .find(x=>x&&doc.block_group.some(g=>g.group===x.group&&!g.mobile));
    if(subject){
      const id=subject.id,group=doc.block_group.find(g=>g.group===subject.group);
      const current=winner.section.filter(s=>s.subject_id===id);
      for(const split of [false,true]){
        if(!current.length||current.some(s=>s.second_part)||Atomics.load(control,0))break;
        const trial={...doc,section:structuredClone(winner.section),assignment:[]};
        const rows=trial.section.filter(s=>s.subject_id===id);
        if(split){
          trial.section.push({id:doc.nextSectionId??Math.max(...doc.section.map(s=>s.id))+1,
            subject_id:id,index:Math.max(...rows.map(s=>s.index))+1,block:null,max_size:rows[0].max_size});
          schedule.placeBlocks(trial,false,minimum);
        }else{
          if(rows.some(s=>s.max_size==null))continue;
          for(const s of rows){s.max_size++;if(s.base_size!=null)s.base_size++}
        }
        if(!flow.assign(trial,doc)||flow.issues(trial).length)continue;
        const score=flow.metrics(trial,doc);
        if(score.missing>=plans[0].score.missing)continue;
        score.change=subject.name+(split?' 1분반 추가':' 각 반 정원 +1명');
        score.hours=split?new Map(group.credits||[]).get(subject.name):0;
        plans.push({section:trial.section,assignment:trial.assignment,score});
      }
    }
  }
  return plans.length?{plans}:{error:'고정 조건을 유지할 수 있는 배정안이 없어요. 분반과 학생 고정을 확인해 주세요.'};
};

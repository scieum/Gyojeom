const schedule = require('./schedule');
const view = require('./mobile-view');
const key = a => JSON.stringify([a.student_no,a.subject_id]);
const locked = a => a.locked ?? a.manual;
const slots = s => JSON.stringify([s.block,s.half,s.times]);
function metrics(doc,base=doc) {
  const rows = schedule.assignSummary(doc);
  const sizes = new Map(), changed = new Set();
  for(const s of rows.sections){
    if(!sizes.has(s.subject_id)) sizes.set(s.subject_id,[]);
    sizes.get(s.subject_id).push(s.load);
  }
  const old = new Map(base.assignment.map(a=>[key(a),a.section_id]));
  const times = new Map(base.section.map(s=>[s.id,slots(s)]));
  const moved = new Set(doc.section.filter(s=>slots(s)!==times.get(s.id)).map(s=>s.id));
  for(const a of doc.assignment) if(old.has(key(a)) && (old.get(key(a))!==a.section_id || moved.has(a.section_id))) changed.add(a.student_no);
  const gaps = [...sizes.values()].map(v=>Math.max(...v)-Math.min(...v));
  return {missing:rows.done?rows.unassigned:null,over:rows.sections.filter(s=>s.max!=null&&s.load>s.max).length,
    gap:Math.max(0,...gaps),imbalance:gaps.reduce((a,b)=>a+b,0),changed:[...changed],count:doc.section.length,
    pending:doc.assignment.filter(a=>a.section_id==null).length};
}
function audit(doc){
  const d=view(doc), sections=new Map(d.section.map(s=>[s.id,s]));
  const groups=new Map(d.subject.map(s=>[s.id,s.group]));
  const taken=new Map(), counts=new Map(), requests=new Set();
  for(const bg of d.block_group)for(const [no,ids] of schedule.groupData(d,bg.group).picks)
    for(const id of ids)requests.add(key({student_no:no,subject_id:id}));
  let clash=0,invalid=0;
  for(const a of d.assignment){
    if(!requests.delete(key(a)))invalid++;
    if(a.section_id==null)continue;
    const s=sections.get(a.section_id);
    if(!s||s.subject_id!==a.subject_id||s.block==null){invalid++;continue}
    const k=JSON.stringify([a.student_no,groups.get(a.subject_id)]);
    const list=taken.get(k)||[];
    if(list.some(x=>schedule.overlaps(x,s)))clash++;
    list.push(s);taken.set(k,list);
    counts.set(s.id,(counts.get(s.id)||0)+1);
  }
  const over=d.section.filter(s=>s.max_size!=null&&counts.get(s.id)>s.max_size).length;
  return {clash,invalid,over,missing:requests.size};
}
function issues(d){
  if(!d.assignment.length)return [];
  const a=audit(d);
  return [a.clash&&'시간 겹침 '+a.clash+'건',a.invalid&&'잘못된 배정 '+a.invalid+'건',a.over&&'정원 초과 '+a.over+'개 분반',a.missing&&'신청 과목 누락 '+a.missing+'건'].filter(Boolean);
}
// Search only within the selected subjects. A tentative displacement is rolled back on failure.
function relocate(doc,root,target,depth=3){
  const d=view(doc), groups=new Map(d.subject.map(s=>[s.id,s.group]));
  const sec=new Map(d.section.map(s=>[s.id,s])), rows=d.assignment;
  const original=rows.map(a=>a.section_id);
  let budget=350;
  function put(a,x,path,left){
    if(!x||x.block==null||x.subject_id!==a.subject_id||left<0||path.has(a)||--budget<0)return false;
    const snapshot=rows.map(r=>r.section_id);
    const rollback=()=>{rows.forEach((r,i)=>r.section_id=snapshot[i]);return false};
    const next=new Set(path).add(a);
    a.section_id=x.id;
    const move=b=>!locked(b)&&!next.has(b)&&d.section.some(y=>y.subject_id===b.subject_id&&y.id!==b.section_id&&put(b,y,next,left-1));
    for(const b of rows){
      if(b!==a&&b.student_no===a.student_no&&b.section_id!=null&&groups.get(a.subject_id)===groups.get(b.subject_id)&&schedule.overlaps(x,sec.get(b.section_id))&&!move(b))return rollback();
    }
    const occupants=rows.filter(b=>b.section_id===x.id);
    if(x.max_size!=null&&occupants.length>x.max_size&&!occupants.some(move))return rollback();
    return true;
  }
  if(!put(root,sec.get(target),new Set(),depth))return null;
  const changes=[];
  rows.forEach((a,i)=>{if(original[i]!==a.section_id){
    changes.push({no:a.student_no,subject:a.subject_id,from:original[i],to:a.section_id});
    a.manual=true;a.locked=false;delete a.recheck;delete a.was;
  }});
  return changes;
}
function assign(doc,base){
  schedule.assignStudents(doc);
  const fixed=base.assignment.filter(a=>a.section_id!=null&&locked(a));
  if(!fixed.length)return doc;
  const index=new Map(doc.assignment.map(a=>[key(a),a]));
  for(const a of fixed){
    const row=index.get(key(a));
    if(!row||row.section_id!==a.section_id&&!relocate(doc,row,a.section_id))return null;
    row.locked=true;row.manual=true;
  }
  return doc;
}
function preview(base,op){
  const doc=structuredClone(base);
  const s=doc.section.find(x=>x.id===op.id);
  const a=doc.assignment.find(x=>x.student_no===op.no&&x.subject_id===op.subject);
  let changes=[];
  if(op.kind==='pin'){
    if(!s)throw Error('분반을 확인해 주세요.');
    if(op.block!=null&&op.block!==s.block){
      const error=schedule.setBlock(doc,s.id,op.block);
      if(error)throw Error(error);
      if(!assign(doc,base))throw Error('고정한 학생을 유지할 수 없어요.');
    }else s.pinned=!s.pinned;
  }else if(op.kind==='lock'&&a?.section_id!=null)a.locked=!locked(a);
  else if(a&&s&&['move','extra'].includes(op.kind)){
    if(locked(a))throw Error('학생 고정을 먼저 풀어 주세요.');
    if(op.kind==='extra'){
      if(s.max_size==null||s.max_size>=999)throw Error('정원을 확인해 주세요.');
      s.max_size++;if(s.base_size!=null)s.base_size++;
    }
    changes=relocate(doc,a,s.id,op.kind==='extra'?0:3);
    if(!changes?.length)throw Error('시간이나 정원이 맞지 않아요. 다른 분반을 선택해 주세요.');
  }else throw Error('선택한 항목을 확인해 주세요.');
  if(issues(doc).length)throw Error(issues(doc).join(' · '));
  return {doc,changes};
}
module.exports={metrics,audit,issues,assign,preview,locked,slots};

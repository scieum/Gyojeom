const {createHash,randomUUID}=require('node:crypto');
const work=require('./work'), moving=require('./moving-term'), flow=require('./flow');
const schedule=require('./schedule'),jobs=require('./block-jobs');
const {promoteSummary}=require('./promote');
const {sectionsSummary}=require('./sections');
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const signature=d=>digest([d.student.map(s=>[s.student_no,s.name]).sort(),d.subject,d.enrollment,d.block_group,d.section,d.joint,d.assignment]);
const snapshot=d=>({section:d.section,assignment:d.assignment});
const sessions=new WeakMap();
function inspect(d){
  const p=promoteSummary(d);
  const blockers=work.confirmBlockers({assign:schedule.assignSummary(d),promote:p});
  return [...blockers,...flow.issues(d)];
}
function state(doc,base){
  const rows=schedule.assignSummary(doc),group=schedule.blocksSummary(doc).groups;
  const sections=rows.sections.map(r=>{
    const s=doc.section.find(x=>x.id===r.id);
    return {...r,pinned:!!s.pinned,time:s.block,times:s.times?.map(t=>t.block)??[s.block]};
  });
  return {sections,group,subjects:sectionsSummary(doc).subjects,score:flow.metrics(doc,base),issues:flow.issues(doc),
    problems:schedule.unassignedDetails(doc),rows:doc.assignment.map(a=>({...a,locked:!!flow.locked(a)}))};
}
async function execute(sender,file,term,op,minimum,cur=null){
  const full=work.readDoc(file), sig=signature(full);
  const currentRevision=()=>digest([sig,full.flowDraft,full.work.promote_file,full.work.promote_only,full.student.map(s=>[s.new_class,s.new_student_no]),full.work.confirmed_at,minimum]);
  const revision=currentRevision();
  const valid=full.flowDraft?.sig===sig;
  const sealed=valid&&!!full.flowDraft.sealedAt;
  const actual={...full};delete actual.versions;delete actual.planVersions;delete actual.flowDraft;
  const draft={...actual,...(valid?full.flowDraft.data:{})};
  const {doc}=moving.scope(draft,term);
  let session=sessions.get(sender);
  if(!session||session.file!==file||session.revision!==revision){
    session={file,revision,undo:[],redo:[]};sessions.set(sender,session);
  }
  const stale='작업 내용이 바뀌었어요. 작업표를 다시 열어 주세요.';
  function read(){
    return {...state(doc,moving.scope(actual,term).doc),revision,valid,stale:!!full.flowDraft&&!valid,
      undo:!!session.undo.length,redo:!!session.redo.length,confirmed:!!full.work.confirmed_at,sealed,
      blockers:inspect(draft),students:full.student.map(s=>({no:s.student_no,name:s.name,next:s.new_student_no}))};
  }
  if(op.kind==='read')return read();
  if(op.kind==='semesters'){
    const summary=require('./semester-summary')(draft,cur,minimum);
    return {...summary,revision,valid,sealed,stale:!!full.flowDraft&&!valid,confirmed:!!full.work.confirmed_at,
      applied:!valid&&actual.assignment.length>0};
  }
  work.assertEditable(full);
  if(op.revision!==revision)throw Error(stale);
  if(op.kind==='seal'||op.kind==='unseal'){
    if(term!=='all'||!valid)throw Error('편성 작업표에서 모의안을 먼저 저장해 주세요.');
    if(op.kind==='seal'){
      const {errors}=require('./semester-summary')(draft,cur,minimum);
      if(errors.length)throw Error(errors.join(' · '));
      full.flowDraft.sealedAt=new Date().toISOString();
    }else delete full.flowDraft.sealedAt;
    work.writeDoc(file,full);sessions.delete(sender);return {ok:true};
  }
  if(sealed&&op.kind!=='apply')throw Error('이동반 편성에서 먼저 확정을 풀어 주세요.');
  if(op.kind==='search'||op.kind==='preview'){
    if(!doc.section.length||sectionsSummary(doc).subjects.some(x=>x.count&&!x.sections))throw Error('편성 조건에서 분반 수를 먼저 저장해 주세요.');
    let choices;
    if(op.kind==='search'){
      const count=({fast:1,normal:30,deep:250,custom:op.count})[op.mode];
      if(!Number.isInteger(count)||count<1||count>10000)throw Error('1~10,000회로 입력해 주세요.');
      const nextSectionId=1+Math.max(0,...draft.section.map(s=>s.id));
      const result=await jobs.run(sender,{...doc,nextSectionId},count,minimum,op.mode);
      if(!result)return {canceled:true};
      if(result.error)return result;
      choices=result.plans;
    }else{
      const {doc:trial,changes}=flow.preview(doc,op.edit);
      choices=[{...snapshot(trial),changes,score:flow.metrics(trial,doc)}];
    }
    const token=randomUUID();
    session.pending={token,term,choices,revision};
    return {token,plans:choices.map(({score,changes})=>({score,changes}))};
  }
  if(op.kind==='apply'){
    if(!valid||term!=='all')throw Error('전체 학기 모의안을 먼저 저장해 주세요.');
    const reasons=inspect(draft);
    if(!sealed)reasons.push('이동반 편성에서 두 학기 편성안을 먼저 확정해 주세요.');
    if(schedule.blocksSummary(draft).groups.some(g=>g.blocks.some(b=>b.sections.length<minimum)))reasons.push('타임별 최소 분반 수를 확인해 주세요.');
    if(reasons.length)throw Error(reasons.join(' · '));
    Object.assign(full,snapshot(draft));delete full.flowDraft;
    work.writeDoc(file,full);sessions.delete(sender);return {ok:true};
  }
  const past=valid?full.flowDraft:null;
  if(op.kind==='save'){
    const p=session.pending;
    if(!p||p.token!==op.token||p.term!==term||p.revision!==revision||!Number.isInteger(op.index)||!p.choices[op.index])throw Error(stale);
    const chosen=p.choices[op.index];
    const part={...doc,...snapshot(chosen)};
    if(flow.issues(part).length)throw Error('배정 조건을 확인해 주세요.');
    for(const g of schedule.blocksSummary(part).groups)if(g.blocks.some(b=>b.sections.length<minimum))throw Error('타임별 최소 분반 수를 확인해 주세요.');
    const merged=moving.scope(draft,term).merge(part);
    full.flowDraft={sig,data:snapshot(merged)};
  }else if(['undo','redo'].includes(op.kind)){
    const stack=session[op.kind];
    if(!stack.length)throw Error('되돌릴 변경이 없어요.');
    full.flowDraft=stack.at(-1);
    if(!full.flowDraft)delete full.flowDraft;
  }else throw Error('작업을 다시 선택해 주세요.');
  work.writeDoc(file,full);
  if(op.kind==='save')session.redo=[];else session[op.kind].pop();
  const dest=op.kind==='undo'?session.redo:session.undo;
  dest.push(past);if(dest.length>20)dest.shift();
  session.pending=null;
  session.revision=currentRevision();
  return {ok:true};
}
module.exports={execute,signature,inspect};

const {createHash,randomUUID}=require('node:crypto');
const work=require('./work'), moving=require('./moving-term'), flow=require('./flow');
const schedule=require('./schedule'),jobs=require('./block-jobs');
const {promoteSummary}=require('./promote');
const {sectionsSummary}=require('./sections');
const checkArts=require('./arts-check');
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// 확정은 시간 묶음 배치(분반·타임)를 잠근다. 학생 배정은 확정 뒤 진급 적용에서 하므로 배정은 서명에 넣지 않는다 (사용자 2026-12-31)
const signature=d=>digest([d.student.map(s=>[s.student_no,s.name]).sort(),d.subject,d.enrollment,d.block_group,d.section,d.joint]);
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
// 모의안이 있으면 모의안, 없으면 실제 편성 (작업표가 보여 주는 것)
function draftOf(full){
  const valid=full.flowDraft?.sig===signature(full);
  const actual={...full};delete actual.versions;delete actual.planVersions;delete actual.flowDraft;
  return {valid,actual,draft:{...actual,...(valid?full.flowDraft.data:{})}};
}
const current=(file,term)=>moving.scope(draftOf(work.readDoc(file)).draft,term).doc;
// 이미 배정된 학기는 손으로 옮긴 학생까지 그대로 둔다. 미배정 행이 있어도 자동으로 덮어쓰지 않는다.
function previewAssignments(doc,term='all'){
  const pending=[], extra=[];
  for(const t of term==='all'?[1,2]:[term]){
    const part=term==='all'?moving.scope(doc,t).doc:doc;
    if(part.assignment.length||!part.section.length||part.section.some(s=>s.block==null))continue;
    const rows=schedule.assignStudents({...part,assignment:[]}).assignment;
    if(rows.length){pending.push(t);extra.push(...rows)}
  }
  return {pending,doc:extra.length?{...doc,assignment:[...doc.assignment,...extra]}:doc};
}
function revisionOf(full,minimum,sig=signature(full)){
  return digest([sig,full.assignment,full.flowDraft,full.work.promote_file,full.work.promote_only,
    full.student.map(s=>[s.new_class,s.new_student_no]),full.work.confirmed_at,minimum,full.work.artsCheck]);
}
async function execute(sender,file,term,op,minimum,cur=null){
  const full=work.readDoc(file), sig=signature(full);
  const currentRevision=()=>revisionOf(full,minimum,sig);
  const revision=currentRevision();
  const {valid,actual,draft}=draftOf(full);
  const sealed=valid&&!!full.flowDraft.sealedAt;
  const {doc}=moving.scope(draft,term);
  let session=sessions.get(sender);
  if(!session||session.file!==file||session.revision!==revision){
    session={file,revision,undo:[],redo:[]};sessions.set(sender,session);
  }
  const stale='작업 내용이 바뀌었어요. 작업표를 다시 열어 주세요.';
  function read(){
    return {...state(doc,moving.scope(actual,term).doc),revision,valid,stale:!!full.flowDraft&&!valid,
      undo:!!session.undo.length,redo:!!session.redo.length,confirmed:!!full.work.confirmed_at,sealed,
      blockers:inspect(draft),students:full.student.map(s=>({no:s.student_no,name:s.name,next:s.new_student_no})),
      imports:require('./time-sheet').uploaded(doc),allowance:full.work.section_allowance??{}};
  }
  if(op.kind==='read')return read();
  if(op.kind==='checkArts'||op.kind==='artsRoster'){
    if(term!=='all'||revision!==op.revision)throw Error(stale);
    const policy=checkArts.policy(draft,cur);
    const simulation=valid&&!!full.flowDraft.data.assignment;
    if(op.kind==='artsRoster'){
      if(!policy.visible)throw Error(policy.reason);
      const data=require('./arts-roster').roster(previewAssignments(draft),policy,simulation);
      return {...data,token:digest(data)};
    }
    if(policy.decision!=='required')return {policy};
    const checked=previewAssignments(draft);
    return {policy,...checkArts(checked.doc,checked.pending),simulation};
  }
  // 학생을 아직 배정하지 않았으면 저장하지 않는 복사본에 배정해 예상 인원·미배정을 본다 (시간 묶음의 '미배정 학생 N명'과 같은 셈)
  if(op.kind==='semesters'){
    const checked=previewAssignments(draft);
    const summary=require('./semester-summary')(checked.doc,cur,minimum);
    const artsRequired=checkArts.required(checked.doc,cur,checked.pending);
    if(artsRequired?.error)summary.errors.push(artsRequired.error);
    for(const x of summary.terms)x.preview=checked.pending.includes(x.term);
    return {...summary,artsVisible:checkArts.policy(draft,cur).visible,artsRequired,revision,valid,sealed,stale:!!full.flowDraft&&!valid,confirmed:!!full.work.confirmed_at,preview:!!checked.pending.length};
  }
  work.assertEditable(full);
  if(op.revision!==revision)throw Error(stale);
  if(op.kind==='artsPolicy'){
    if(term!=='all'||!checkArts.modes.includes(op.mode))throw Error('음악·미술 검증 기준을 확인해 주세요.');
    if(checkArts.policy(draft,cur).locked)throw Error('편제표에 지정된 음악·미술 교차 검증은 변경할 수 없어요.');
    if(op.mode==='auto')delete full.work.artsCheck;
    else full.work.artsCheck=op.mode;
    work.writeDoc(file,full);
    return {ok:true,revision:currentRevision()};
  }
  if(op.kind==='confirmAssignments'){
    if(![1,2,'all'].includes(term)||valid)throw Error('시간 묶음에서 현재 편성안을 다시 확인해 주세요.');
    const checked=previewAssignments(doc,term);
    if(!checked.pending.length)throw Error('새로 확정할 배정이 없어요.');
    const {errors}=require('./semester-summary')(checked.doc,null,minimum);
    if(errors.length)throw Error(errors.join(' · '));
    full.assignment.push(...checked.doc.assignment.slice(doc.assignment.length));
    // 한 학기만 먼저 저장할 수 있다. 다른 학기도 저장되는 시점에 두 학기를 함께 검사한다.
    if(term==='all'||moving.scope(full,3-Number(term)).doc.assignment.length){
      const required=checkArts.required(full,cur);
      if(required?.error)throw Error(required.error);
    }
    work.writeDoc(file,full);sessions.delete(sender);return {ok:true};
  }
  if(op.kind==='seal'||op.kind==='unseal'){
    if(term!=='all')throw Error('전체 학기에서 확정해 주세요.');
    if(op.kind==='seal'){
      const checked=previewAssignments(draft);
      const {errors}=require('./semester-summary')(checked.doc,cur,minimum);
      const required=checkArts.required(checked.doc,cur);
      if(required?.error)errors.push(required.error);
      if(errors.length)throw Error(errors.join(' · '));
      full.flowDraft={sig,data:{section:actual.section},sealedAt:new Date().toISOString()}; // 실제 시간 묶음 배치를 잠근다
    }else delete full.flowDraft;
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
    const required=checkArts.required(draft,cur);
    if(required?.error)reasons.push(required.error);
    if(!sealed)reasons.push('이동반 편성에서 두 학기 편성안을 먼저 확정해 주세요.');
    if(schedule.blocksSummary(draft).groups.some(g=>g.blocks.some(b=>b.sections.length<minimum)))reasons.push('타임별 최소 분반 수를 확인해 주세요.');
    if(reasons.length)throw Error(reasons.join(' · '));
    Object.assign(full,snapshot(draft));delete full.flowDraft;
    work.writeDoc(file,full);sessions.delete(sender);return {ok:true};
  }
  const past=valid?full.flowDraft:null;
  let result={};
  if(op.kind==='save'){
    const p=session.pending;
    if(!p||p.token!==op.token||p.term!==term||p.revision!==revision||!Number.isInteger(op.index)||!p.choices[op.index])throw Error(stale);
    const chosen=p.choices[op.index];
    const part={...doc,...snapshot(chosen)};
    if(flow.issues(part).length)throw Error('배정 조건을 확인해 주세요.');
    for(const g of schedule.blocksSummary(part).groups)if(g.blocks.some(b=>b.sections.length<minimum))throw Error('타임별 최소 분반 수를 확인해 주세요.');
    const merged=moving.scope(draft,term).merge(part);
    full.flowDraft={sig,data:snapshot(merged)};
  }else if(op.kind==='import'){
    // S86 다른 프로그램에서 편성을 마친 타임대로 분반·배정을 만들고 고정한다. 모의안에 넣어 실행 취소할 수 있다
    const part=structuredClone(doc),blocks=part.block_group.find(g=>g.group===op.group)?.blocks;
    result=require('./time-sheet').place(part,op.group);
    if(result.blocks>blocks)throw Error('올린 파일은 '+result.blocks+'개 타임(A~'+'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[result.blocks-1]+')을 써요. 편성 조건에서 '+op.group+'의 시간 묶음을 '+result.blocks+'개로 바꿔 주세요.');
    const a=flow.audit(part);
    if(a.clash||a.over||a.invalid)throw Error('올린 타임대로 넣으면 '+flow.issues(part).join(' · ')+'이 생겨요. 파일을 확인해 주세요.');
    full.flowDraft={sig,data:snapshot(moving.scope(draft,term).merge(part))};
  }else if(['undo','redo'].includes(op.kind)){
    const stack=session[op.kind];
    if(!stack.length)throw Error('되돌릴 변경이 없어요.');
    full.flowDraft=stack.at(-1);
    if(!full.flowDraft)delete full.flowDraft;
  }else throw Error('작업을 다시 선택해 주세요.');
  work.writeDoc(file,full);
  if(op.kind==='save'||op.kind==='import')session.redo=[];else session[op.kind].pop();
  const dest=op.kind==='undo'?session.redo:session.undo;
  dest.push(past);if(dest.length>20)dest.shift();
  session.pending=null;
  session.revision=currentRevision();
  return {ok:true,...result};
}
module.exports={execute,signature,inspect,current,previewAssignments,revisionOf};

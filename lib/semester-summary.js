const schedule=require('./schedule');
const {sectionsSummary}=require('./sections');
const {curriculumSummary}=require('./curriculum');
const {issues}=require('./flow');
const norm=s=>String(s).normalize('NFKC').replace(/\s/g,'');
const positive=n=>Number.isFinite(Number(n))&&Number(n)>0?Number(n):null;
function semesterSummary(doc,cur,minimum=0){
  const plan=cur?curriculumSummary(cur):null;
  const {subjects}=sectionsSummary(doc);
  const assigned=schedule.assignSummary(doc);
  const errors=issues(doc);
  if(!subjects.length)errors.push('수강신청 결과를 먼저 올려 주세요.');
  if(subjects.some(s=>s.count&&!s.semester))errors.push('학기가 없는 과목을 확인해 주세요.');
  const blocks=schedule.blocksSummary(doc);
  if(!blocks.placed)errors.push('시간 배치를 마쳐 주세요.');
  if(minimum&&blocks.groups.some(g=>g.blocks.some(b=>b.sections.length<minimum)))
    errors.push('타임별 최소 분반 수를 확인해 주세요.');
  for(const a of assigned.coverage||[])if(a.complete!==a.total||a.over)errors.push(a.group+' 이수 시간과 정원을 확인해 주세요.');
  const terms=[1,2].map(term=>{
    const sem=(Number(doc.work.grade)-1)*2+term-1;
    const courses=plan?.groups.filter(g=>g.sem===sem).flatMap(g=>g.subjects)||[];
    const ids=new Set(),rows=[];
    const actual=subjects.filter(s=>s.semester===term);
    for(const x of actual){
      ids.add(x.id);
      const name=norm(x.name),g=doc.block_group.find(b=>b.group===x.group);
      const spec=g?.mobile?.specs?.find(y=>norm(y.name)===name);
      const sameName=courses.filter(y=>norm(y.name)===name);
      const exact=sameName.filter(y=>y.group===x.group);
      const matched=exact.length?exact:sameName;
      const credit=positive(spec?.credit)??positive(g?.credits?.find(([n])=>norm(n)===name)?.[1]);
      const values=new Set(matched.map(y=>positive(y.credit)).filter(Boolean));
      for(const y of plan?.school||[])if(!matched.length&&norm(y.name)===name&&positive(y.sems[sem]))
        values.add(y.sems[sem]/(y.note?.includes('교차')?2:1));
      const hours=credit??(values.size===1?[...values][0]:null);
      const sections=assigned.sections.filter(y=>y.subject_id===x.id);
      const count=sections.length||positive(spec?.classes);
      const planned=count??(matched.length===1?positive(matched[0].classes):null);
      rows.push({name:x.name,group:x.group,asked:x.count,count:planned,estimate:!sections.length&&!!planned,
        hours,total:hours&&planned?hours*planned:null,slots:sections.map(s=>({block:s.block,index:s.index,load:s.load}))});
    }
    if(!actual.length)for(const course of courses){
      const count=positive(course.classes),hours=positive(course.credit);
      rows.push({name:course.name,group:course.group,asked:0,count,estimate:!!count,hours,
        total:hours&&count?hours*count:null,slots:[],plannedOnly:true});
    }
    const records=doc.assignment.filter(a=>ids.has(a.subject_id));
    const students=new Set(records.map(a=>a.student_no)).size;
    const missing=new Set(records.filter(a=>a.section_id==null).map(a=>a.student_no)).size;
    const needed=rows.some(r=>r.asked>0);
    if(needed&&(!students||rows.some(r=>r.asked&&!r.slots.length)))errors.push(term+'학기 편성 작업을 마쳐 주세요.');
    if(missing)errors.push(term+'학기 미배정 '+missing+'명');
    return {term,rows,students,missing,count:rows.reduce((n,r)=>n+(r.count||0),0),
      hours:rows.reduce((n,r)=>n+(r.total||0),0),unknown:rows.filter(r=>r.total==null).length};
  });
  return {terms,errors:[...new Set(errors)],unclassified:subjects.filter(s=>!s.semester).map(s=>s.name)};
}
module.exports=semesterSummary;

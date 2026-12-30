const view=require('./mobile-view');
function scope(full,term){
 const t=Number(term);
 if(t!==1&&t!==2)return {doc:full,merge:x=>x};
 const projected=view(full);
 const selected=s=>Number(s.semester||s.group.match(/([12])\s*학기/)?.[1])===t;
 const subjects=projected.subject.filter(selected);
 const ids=new Set(subjects.map(s=>s.id)), groups=new Set(subjects.map(s=>s.group));
 if(projected.subject.some(s=>groups.has(s.group)&&!selected(s)))throw Error('서로 다른 학기가 같은 묶음에 있어요. 학기별로 묶음을 나눠 주세요.');
 const filters={subject:x=>ids.has(x.id),enrollment:x=>ids.has(x.subject_id),section:x=>ids.has(x.subject_id),assignment:x=>ids.has(x.subject_id),block_group:x=>groups.has(x.group)};
 const doc={...full,work:structuredClone(full.work)};
 for(const [k,match] of Object.entries(filters))doc[k]=structuredClone(full[k].filter(match));
 // 음악·미술을 두 학기에 바꿔 듣도록 다른 학기 통합 이동반을 함께 넘긴다 (mobile-view)
 doc.artPartners=full.block_group.filter(g=>g.mobile&&!groups.has(g.group));
 function merge(part,renew=false,groupsChanged=false){
  if(groupsChanged)full.subject=full.subject.map(s=>part.subject.find(x=>x.id===s.id)||s);
  if(renew){
   let id=full.section.reduce((max,x)=>Math.max(max,x.id),0);
   for(const x of part.section)x.id=++id;
   full.work.section_term_sizes={...full.work.section_term_sizes,[t]:part.work.section_term_sizes?.[t]??part.work.class_size};
  }
  for(const k of ['block_group','section','assignment']){
   const match=filters[k];
   full[k]=[...full[k].filter(x=>!match(x)),...part[k]];
  }
  return full;
 }
 return {doc,merge};
}
function missing(doc){
 const keys=new Set(doc.assignment.map(a=>a.student_no+'|'+a.subject_id));
 return doc.assignment.length>0&&view(doc).enrollment.some(e=>!keys.has(e.student_no+'|'+e.subject_id));
}
module.exports={scope,missing};

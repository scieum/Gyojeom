const view=require('./mobile-view');
function setExtra(doc,group,n){
 if(!Number.isInteger(n)||n<0||n>50||!doc.block_group.some(g=>g.group===group))throw Error('묶음과 추가 허용 인원(0~50명)을 확인하세요.');
 const v=view(doc), updates=[];
 for(const s of v.subject.filter(x=>x.group===group)){
  const rows=v.section.filter(x=>x.subject_id===s.id);
  const total=v.enrollment.filter(x=>x.subject_id===s.id).length;
  rows.forEach((x,i)=>{
   const base=Object.hasOwn(x,'base_size')?x.base_size:x.max_size;
   const cap=(base??(Math.floor(total/rows.length)+Number(i<total%rows.length)))+n;
   if(doc.assignment.filter(a=>a.section_id===x.id).length>cap)throw Error(s.name+' '+x.index+'반 배정 인원이 새 정원을 넘어요.');
   updates.push([x,base,cap]);
  });
 }
 for(const [x,base,cap] of updates){x.base_size=base;x.max_size=cap}
 (doc.work.section_allowance??={})[group]=n;
}
module.exports=setExtra;

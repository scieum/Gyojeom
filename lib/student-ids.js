// 파일의 4자리/5자리 표기를 비교할 때만 반을 두 자리로 맞춘다.
const {ParseError}=require('./feedback');
const canonical=no=>/^\d{4}$/.test(no)?no[0]+'0'+no.slice(1):String(no);
const pad=n=>String(n).padStart(2,'0');
// digits: 진급자료에서 고른 신학번 자리수(4·5). 안 고르면 구학번 자리수를 따른다
const numberFor=(grade,room,num,prev,digits)=>String(grade)+((digits||String(prev).length)===4?String(room):pad(room))+pad(num);
const sameName=(a,b)=>!a||!b||a.replace(/\s/g,'')===b.replace(/\s/g,'');
function indexRows(rows,grade){
  const ids=new Map(),positions=new Set();
  for(const r of rows){
    const {prev_no:old,new_class:c,new_number:n}=r;
    if(!/^\d{4,5}$/.test(old)||![c,n].every(v=>Number.isInteger(v)&&v>=1&&v<=99))
      throw new ParseError('구학번과 진급반·번호(1~99)를 확인하세요. '+old);
    const target=Number(grade)||Number(old[0])+1;
    const next=numberFor(target,c,n,old);
    if(r.new_student_no&&canonical(r.new_student_no)!==canonical(next))
      throw new ParseError('구학번 '+old+'의 신학번과 진급 학년·반·번호가 다릅니다. 예상 학번 '+next);
    if(positions.has(c+'-'+n))throw new ParseError('진급반과 번호가 중복됩니다. '+c+'반 '+n+'번');
    positions.add(c+'-'+n);
    r.new_student_no=String(r.new_student_no||next);
    for(const no of new Set([canonical(old),canonical(r.new_student_no)])){
      if(ids.has(no))throw new ParseError('구학번·신학번이 중복됩니다. '+no);
      ids.set(no,r);
    }
  }
  return ids;
}
function links(students,rows,grade,existing=[]){
  const ids=indexRows(rows,grade);
  const keys=new Map(existing.map(s=>[canonical(s.prev_no||s.student_no),s.student_no]));
  const seen=new Set(),links=new Map();
  for(const s of students){
    const r=ids.get(canonical(s.prev_no||s.student_no));
    if(!r)continue;
    if(!sameName(s.name,r.name))throw new ParseError('학번 '+s.student_no+'의 이름이 진급자료와 다릅니다. 두 파일을 확인하세요.');
    if(seen.has(r))throw new ParseError('같은 학생의 구학번·신학번이 중복되어 있습니다. '+r.prev_no);
    seen.add(r);
    links.set(s.student_no,{row:r,key:keys.get(canonical(r.prev_no))||keys.get(canonical(r.new_student_no))||r.prev_no});
  }
  return links;
}
function normalizeEnrollment(doc,parsed){
  if(!doc.promote_row?.length)return parsed;
  const matched=links(parsed.students,doc.promote_row,doc.work.grade,doc.student);
  const remap=x=>({...x,student_no:matched.get(x.student_no)?.key??x.student_no});
  const students=parsed.students.map(s=>{
    const row=matched.get(s.student_no)?.row;
    return row?{...remap(s),prev_no:row.prev_no}:s;
  });
  return {...parsed,students,enrollments:parsed.enrollments.map(remap)};
}
function findStudent(doc,query){
  const q=String(query??'').trim();
  if(!q)return null;
  const matches=doc.student.filter(s=>s.name===q||[s.prev_no||s.student_no,s.new_student_no].some(n=>n&&canonical(n)===canonical(q)));
  if(matches.length>1)throw new ParseError('같은 이름이나 학번이 여러 명입니다. 구학번을 확인하세요.');
  return matches[0];
}
module.exports={findStudent,canonical,numberFor,indexRows,links,normalizeEnrollment};

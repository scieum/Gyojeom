export function preview(d,edit,plan,esc){
  const name=no=>esc(d.students.find(x=>x.no===no)?.name||no);
  function label(id){
    const s=d.sections.find(x=>x.id===id);
    return s?esc(s.block+' '+s.index+'반'):'미배정';
  }
  const s=d.sections.find(x=>x.id===edit.id);
  return '<h2>변경 미리보기</h2><p>'+esc(edit.title)+'</p>'+
    (edit.kind==='extra'?'<p>정원 '+s.max+'명 → '+(s.max+1)+'명</p>':'')+
    plan.changes.map(x=>'<p>'+name(x.no)+' · '+esc(d.subjects.find(y=>y.id===x.subject)?.name)+'<br>'+label(x.from)+' → '+label(x.to)+'</p>').join('')+
    '<p>미배정 '+d.score.missing+'명 → '+plan.score.missing+'명</p><p>변경 학생 '+plan.score.changed.length+'명</p>'+
    (plan.changes.length?'':'<p>'+plan.score.changed.map(name).join(', ')+'</p>')+
    '<button class="primary" data-save="0">모의안 변경</button> <button data-back>취소</button>';
}
export function sidebar(d,ui,esc){
  const g=d.group[ui.group];
  const issues=d.problems.filter(p=>p.group===g.group);
  const groups=new Map();
  for(const p of issues){
    if(!groups.has(p.reason))groups.set(p.reason,new Set());
    groups.get(p.reason).add(p.student_no);
  }
  let html='<h2>해결할 문제</h2>'+([...groups].sort((a,b)=>b[1].size-a[1].size).map(([reason,nos])=>'<button class="flow-bad" data-row="'+d.rows.findIndex(a=>a.student_no===[...nos][0]&&a.subject_id===issues.find(p=>p.reason===reason).subject_id)+'">'+esc(reason)+' · '+nos.size+'명</button>').join('')||'<p>'+(d.rows.length?'이 묶음의 미배정 0명':'자동 편성으로 모의안을 만드세요.')+'</p>');
  const s=d.sections.find(x=>x.id===ui.section);
  if(s){
    html+='<h3>'+esc(s.subject)+' '+s.index+'반 · '+esc(s.block)+'</h3><p>배정 '+s.load+'명 / 정원 '+(s.max??'제한 없음')+'</p>';
    if(!g.mobile)html+='<button data-pin="">'+(s.pinned?'시간 고정 풀기':'시간 고정')+'</button><p>시간 변경</p>'+g.blocks.map((b,i)=>s.time===i+1?'':'<button data-pin="'+(i+1)+'">'+esc(b.name)+'</button>').join('');
    return html+'<p>'+d.rows.filter(a=>a.section_id===s.id).map(a=>esc(d.students.find(x=>x.no===a.student_no)?.name||a.student_no)).join(', ')+'</p>';
  }
  const a=d.rows.find(x=>x.student_no===ui.no&&x.subject_id===ui.subject);
  if(!a)return html;
  const student=d.students.find(x=>x.no===ui.no);
  const options=d.sections.filter(x=>x.subject_id===a.subject_id&&x.id!==a.section_id);
  html+='<h3>'+esc(student?.name||ui.no)+' · '+esc(d.subjects.find(x=>x.id===a.subject_id)?.name)+'</h3>';
  if(a.section_id!=null)html+='<button data-lock>'+(a.locked?'학생 고정 풀기':'학생 배정 고정')+'</button>';
  if(!a.locked){
    html+='<p>이동 및 연쇄 교환 미리보기</p>'+options.map(x=>'<button data-move="'+x.id+'">'+esc(x.block)+' '+x.index+'반 · '+x.load+'/'+(x.max??'∞')+'</button>'+(x.max!=null&&x.load>=x.max?'<button data-extra="'+x.id+'">정원 1명 추가 검토</button>':'')).join('');
    if(options.length)html+='<button class="primary" data-suggest>가능한 해결 방법 찾기</button>';
  }
  if(issues.length)html+='<button data-next>다음 미배정 학생</button>';
  return html+'<p><a href="#/work/sections">분반 조건 검토</a></p>';
}

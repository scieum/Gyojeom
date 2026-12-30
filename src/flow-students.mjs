export function students(d,ui,esc){
  const group=d.group[ui.group].group, subjects=d.subjects.filter(x=>x.group===group);
  const byId=new Map(d.sections.map(s=>[s.id,s]));
  const byNo=new Map();
  d.rows.forEach((a,i)=>{
    if(!byNo.has(a.student_no))byNo.set(a.student_no,new Map());
    byNo.get(a.student_no).set(a.subject_id,i);
  });
  const body=d.students.map(s=>{
    const entries=byNo.get(s.no);
    if(!entries||!subjects.some(x=>entries.has(x.id)&&(!ui.only||d.rows[entries.get(x.id)].section_id==null)))return '';
    return '<tr class="'+(ui.no===s.no?'flow-selected':'')+'" data-search="'+esc([s.name,s.no,s.next].join(' '))+'"><th>'+esc(s.name)+' <small>'+esc(s.next||s.no)+'</small></th>'+subjects.map(x=>{
      const i=entries.get(x.id),a=d.rows[i],sec=byId.get(a?.section_id);
      return '<td>'+(a?'<button data-row="'+i+'" class="'+(!sec?'flow-bad':ui.no===s.no&&ui.subject===x.id?'flow-full':'')+'">'+(a.locked?'고정 ':'')+esc(sec?sec.block+' '+sec.index+'반':'미배정')+'</button>':'—')+'</td>';
    }).join('')+'</tr>';
  }).join('');
  return '<table><thead><tr><th>학생</th>'+subjects.map(x=>'<th>'+esc(x.name)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>'+
    '<p class="flow-hint">엑셀로 저장하면 학반·번호·성명과 과목 칸에 타임(A, B …)을 적은 학생과목선택내역 모양이에요.<br>다시 올릴 수도 있어요.</p>';
}

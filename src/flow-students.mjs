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
      // 칸은 듣는 타임 글자만(A·B·C), 몇 반인지는 마우스를 올리면 (피그마 622:24869)
      return '<td>'+(a?'<button data-row="'+i+'" class="'+(!sec?'flow-bad':ui.no===s.no&&ui.subject===x.id?'flow-full':'')+'"'+(sec?' title="'+esc(sec.block+' '+sec.index+'반')+'"':'')+'>'+(a.locked?'고정 ':'')+esc(sec?String(sec.block).replace(/타임$/,''):'미배정')+'</button>':'—')+'</td>';
    }).join('')+'</tr>';
  }).join('');
  const asked=x=>d.rows.filter(a=>a.subject_id===x.id).length, placed=x=>d.rows.filter(a=>a.subject_id===x.id&&a.section_id!=null).length;
  return '<table><thead><tr><th>학생</th>'+subjects.map(x=>'<th>'+esc(x.name)+'</th>').join('')+'</tr>'+
    '<tr class="flow-count"><th>신청</th>'+subjects.map(x=>'<td>'+asked(x)+'</td>').join('')+'</tr>'+
    '<tr class="flow-count"><th>배정</th>'+subjects.map(x=>'<td class="'+(placed(x)<asked(x)?'flow-bad':'')+'">'+placed(x)+'</td>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>'+
    '<p class="flow-hint">칸은 이 과목을 듣는 타임이에요. 마우스를 올리면 몇 반인지 보여요.<br>엑셀로 저장하면 학생과목선택내역 모양이라 다시 올릴 수도 있어요.</p>';
}

export function loads(d,ui,esc){
  const g=d.group[ui.group];
  const subjects=d.subjects.filter(x=>x.group===g.group);
  const totals=ui.view===2;
  const ids=new Set(subjects.map(x=>x.id));
  const headings=totals?['신청','배정','미배정','인원 차이']:g.blocks.map(x=>x.name);
  const foot=totals?'':'<tfoot><tr><th>총 분반 수</th>'+g.blocks.map((_,i)=>'<td>'+d.sections.filter(s=>ids.has(s.subject_id)&&s.times.includes(i+1)).length+'</td>').join('')+'</tr></tfoot>';
  const rows=subjects.map(x=>{
    const ss=d.sections.filter(s=>s.subject_id===x.id);
    const asked=d.rows.filter(a=>a.subject_id===x.id).length;
    const assigned=ss.reduce((a,s)=>a+s.load,0);
    const bad=ss.some(s=>s.max!=null&&s.load>s.max)||asked>assigned;
    if(ui.only&&!bad)return '';
    const sizes=ss.map(s=>s.load);
    const cells=totals?[d.rows.length?asked:x.count,assigned,d.rows.length?asked-assigned:'—',sizes.length?Math.max(...sizes)-Math.min(...sizes):'—'].map((v,i)=>'<td class="'+(i===2&&bad?'flow-bad':'')+'">'+v+'</td>').join(''):
      headings.map((_,i)=>'<td>'+ss.filter(s=>s.times.includes(i+1)).map(s=>'<button data-section="'+s.id+'" class="'+(s.max!=null&&s.load>s.max?'flow-bad':s.load===s.max?'flow-full':'')+'" title="'+esc(s.index+'반 · '+s.block+' · 정원 '+(s.max??'제한 없음'))+'">'+(s.pinned?'고정 ':'')+s.load+'</button>').join(' ')+'</td>').join('');
    return '<tr class="'+(ui.subject===x.id?'flow-selected':'')+'"><th><button data-subject="'+x.id+'">'+esc(x.name)+'</button></th>'+cells+'</tr>';
  }).join('');
  return '<table><thead><tr><th>과목</th>'+headings.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody>'+foot+'</table>';
}

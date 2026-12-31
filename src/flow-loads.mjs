// 용어 설명 (src/term-tip.js). 두 줄이면 문장 경계에서 직접 끊는다
const TIPS={'신청':'이 과목을 신청한 학생 수예요.','배정':'분반에 들어간 학생 수예요.','미배정':'신청했지만 분반에 못 들어간 학생 수예요.',
  '인원 차이':'분반끼리 학생 수가 얼마나 다른지예요.\n가장 많은 반에서 가장 적은 반 인원을 빼요.'};
export const tipped=(h,esc)=>TIPS[h]?'<th tabindex="0" data-tip="'+esc(TIPS[h])+'">'+esc(h)+'</th>':'<th>'+esc(h)+'</th>';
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
  return '<table><thead><tr><th>과목</th>'+headings.map(h=>totals?tipped(h,esc):'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody>'+foot+'</table>';
}

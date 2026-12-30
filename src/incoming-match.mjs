export function options(list,value,esc){
  return list.map(n=>'<option '+(String(n)===String(value)?'selected':'')+'>'+esc(String(n))+'</option>').join('');
}
export function matches(data,r,esc){
  const names=[...new Set(data.courses.filter(x=>x.category===r.category).map(x=>x.name))];
  return '<option value="">과목명 기준</option>'+(r.match&&!names.includes(r.match)?'<option selected value="'+esc(r.match)+'">재확인 · '+esc(r.match)+'</option>':'')+options(names,r.match,esc);
}
export function courseLine(data,r,i,esc){
  const select=(k,list,label)=>'<td><select aria-label="'+label+'" data-key="'+k+'">'+options(list,r[k],esc)+'</select></td>';
  return '<tr data-index="'+i+'">'+select('grade',[1,2,3],'학년')+select('term',[1,2],'학기')+
    select('category',data.categories,'교과군')+'<td><input aria-label="과목명" data-key="subject" maxlength="80" value="'+esc(r.subject)+'"></td>'+
    '<td><input aria-label="학점" data-key="credit" type="number" min="1" max="20" value="'+(Number(r.credit)||'')+'"></td>'+
    select('status',['검토 중','인정','제외'],'인정 상태')+'<td><select aria-label="본교 인정 과목" data-key="match">'+matches(data,r,esc)+'</select></td>'+
    '<td><button data-remove="'+i+'" aria-label="'+(i+1)+'행 삭제">삭제</button></td></tr>';
}

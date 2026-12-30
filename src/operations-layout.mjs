const columns=[
  ['업무','현재 상태','바로가기'],['대상','변경 내용','후속 업무'],['구분','내용','상세'],
  ['희망 분반','변경 영향','적용'],['구분','처리 내용','후속 업무'],['대상','대조 결과','확인 사항'],
  [],['항목','현재 상태','바로가기'],['항목','내용','확인 사항'],['교실','근거','필요 수']
];
const groups={
  1:[['changed','save']],2:[['search','student']],3:[['search','student'],['options','try'],['undo']],
  4:[['search','student'],['type','start','end','cls'],['note','record']],
  5:[['section','compare','batch']],7:[['term','기준','연속','공강','only']],8:[['memo']]
};
const names={changed:'마지막 저장 이후',search:'학생 찾기',student:'학생',type:'변동 유형',start:'시작일',end:'종료일',note:'사유',cls:'변경할 반',section:'분반',term:'학기',기준:'기준 시수',연속:'연속',공강:'공강',memo:'전달 사항'};
export function arrange(host,tab,el){
  const fields=el('tools').querySelector('.tools');
  if(!fields)return;
  const action=({2:'pdf',5:'result',7:'report',8:'handoff',9:'desks'})[tab];
  if(action&&el(action)){
    const node=el(action);
    node.textContent=({2:'PDF 저장',5:'결과 엑셀 저장',7:'PDF 저장',8:'엑셀 저장',9:'엑셀 저장'})[tab];
    el('export').replaceWith(node);
  }
  const lines=[];
  for(const keys of groups[tab]??[]){
    const line=document.createElement('div');
    line.className='ops-row';
    for(const key of keys){
      const field=el(key);
      if(!field)continue;
      if(key==='only'){const box=document.createElement('div');box.className='ops-check';box.append('표시',field.closest('label'));line.append(box);continue}
      if(!names[key]){line.append(field);continue}
      const label=document.createElement('label');
      label.textContent=names[key];label.append(field);line.append(label);
    }
    if(line.children.length)lines.push(line);
  }
  fields.replaceChildren(...lines);
  if(!lines.length)fields.remove();
}
export function tableHTML(tab,rows,esc,button){
  if(!rows.length)return '';
  const teachers=tab===7&&rows[0].length>3;
  const head=teachers?rows[0]:columns[tab];
  const data=teachers?rows.slice(1):rows;
  const cell=c=>c?.hash?`<a href="${esc(c.hash)}">${esc(c.title)}</a>`:c?.action?button(c.action,c.title):esc(c);
  return `<table class="ops-data ${teachers?'ops-faculty':''}"><thead><tr>${head.map(v=>'<th scope="col">'+esc(v)+'</th>').join('')}</tr></thead><tbody>${data.map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+cell(v)+'</td>':'<th scope="row">'+cell(v)+'</th>').join('')+'</tr>').join('')}</tbody></table>`;
}
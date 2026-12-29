export function recommend(x,n,rec,size){
  const cell=document.getElementById('rec-'+x.id);
  if(!rec){cell.textContent='–';return}
  if(n===rec){cell.textContent=rec+'반';return}
  cell.innerHTML='<button type="button" data-rec="'+x.id+'" data-n="'+rec+'" title="반 인원 '+size+'명 기준으로 적용">'+rec+'반 적용</button>';
}
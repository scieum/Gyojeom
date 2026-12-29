export function recommend(x,n,rec,size){
  const cell=document.getElementById('rec-'+x.id);
  if(!rec){cell.textContent='–';return}
  if(n===rec){cell.textContent=rec+'반';return}
  cell.innerHTML='<button type="button" data-rec="'+x.id+'" data-n="'+rec+'" title="반 인원 '+size+'명 기준으로 적용">'+rec+'반 적용</button>';
}
export function bindFillMissing(s,terms,parts,recSize,recalc,split,auto){
  const b=document.createElement('button');
  b.type='button';b.id='fill-missing';b.textContent='빈칸에 추천 적용';
  document.querySelector('#class-size').parentElement.append(b);
  const msg=document.createElement('span');
  msg.setAttribute('role','status');b.after(msg);
  b.onclick=()=>{
    let count=0;
    for(const x of s.subjects){
      if(!terms.includes(x)||parts.has(x.id)||!x.count||!recSize(x))continue;
      const input=document.getElementById('sec-'+x.id),max=document.getElementById('max-'+x.id);
      if(input.value.trim()||max.value.trim())continue;
      const n=Math.ceil(x.count/recSize(x));
      input.value=n;max.value=n>1?split(x.count,n):'';auto.add(x.id);count++;
    }
    recalc(true);msg.textContent=count?count+'과목 적용':'적용할 추천이 없어요';
  };
  b.parentElement.addEventListener('click',e=>{if(e.target!==b)msg.textContent=''});
}

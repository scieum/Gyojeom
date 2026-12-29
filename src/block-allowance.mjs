export function allowance(root,file,g,work,refresh){
 const box=document.createElement('div');box.className='trial-controls';
 box.innerHTML='<label>분반별 추가 허용 <input id="blocks-extra" type="number" min="0" max="50" required> 명</label><button>저장</button><small>기본 정원에 더해요. 같은 시간 수업은 중복 배정하지 않아요.</small><output role="status"></output>';
 root.prepend(box);
 const input=box.querySelector('input');
 input.value=work.section_allowance?.[g.group]??0;
 box.querySelector('button').onclick=async()=>{
  if(!input.reportValidity())return;
  const r=await window.gyojeom.setExtra(file,g.group,Number(input.value));
  if(r.ok)refresh();else box.querySelector('output').textContent=r.error;
 };
}

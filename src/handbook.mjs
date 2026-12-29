export async function mount(root,path,v,esc,btn){
  const get=action=>window.gyojeom.timetableTask(path,action,{term:v.term});
  const res=await get('handbook');
  if(res.error){root.textContent=res.error;return}
  root.innerHTML='<div class="tt-top"><h2>최종 자료집</h2><button class="'+btn+'">전체 엑셀 저장</button></div><p role="status" class="tt-sub">'+esc(res.status)+'</p><div class="tt-scroll-hours">'+res.sheets.map(({name,rows})=>'<h3>'+esc(name)+'</h3><table class="tt-table">'+rows.map((r,i)=>'<tr>'+r.map(x=>i?'<td>'+esc(String(x??''))+'</td>':'<th>'+esc(String(x))+'</th>').join('')+'</tr>').join('')+'</table>').join('')+'</div>';
  root.querySelector('button').onclick=async()=>{const r=await get('save-handbook');if(!r.canceled)root.querySelector('p').textContent=r.error||'엑셀 저장 완료 · '+res.status};
}
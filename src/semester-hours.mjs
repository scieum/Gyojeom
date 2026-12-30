export function renderHours(root,d,esc){
  const tools=root.querySelector('.sem-tools');
  tools.innerHTML='<div role="group" aria-label="학기 선택">'+['전체','1학기','2학기'].map((v,i)=>'<button data-term="'+i+'">'+v+'</button>').join('')+'</div><input type="search" aria-label="과목 검색" placeholder="과목 검색">';
  const search=tools.querySelector('input');
  let term=0;
  function draw(){
    for(const b of tools.querySelectorAll('button'))b.setAttribute('aria-pressed',Number(b.dataset.term)===term);
    const query=search.value.trim().replace(/\s/g,'');
    const panes=root.querySelector('.sem-panes');
    panes.innerHTML=d.terms.filter(x=>!term||x.term===term).map(x=>{
      const rows=x.rows.filter(r=>r.name.replace(/\s/g,'').includes(query));
      const unknown=rows.filter(r=>r.total==null).length;
      const sum=rows.reduce((n,r)=>n+(r.total??0),0);
      const count=rows.reduce((n,r)=>n+(r.count??0),0);
      const summary=rows.length===0?'':(unknown===rows.length?'':'주 '+sum+'시간')+(unknown?(unknown===rows.length?'':' · ')+'확인 필요 '+unknown+'과목':'');
      return '<section><header><h3>'+x.term+'학기</h3><strong>'+count+'분반</strong><strong>'+summary+'</strong></header>'+
      '<table><thead><tr><th>과목</th><th>분반 수</th><th>분반당</th><th>주당 합계</th></tr></thead><tbody>'+
      rows.map(r=>'<tr><th title="'+esc(r.group)+'">'+esc(r.name)+'</th><td>'+(r.count??'—')+(r.estimate?' 예정':'')+'</td><td>'+(r.hours??'<span class="sem-warn">확인 필요</span>')+'</td><td>'+(r.total??'—')+'</td></tr>').join('')+'</tbody></table>'+
      (rows.length?'':'<p>'+(query?'검색 결과가 없어요.':'이 학기에 등록된 이동반 과목이 없어요.')+'</p>')+'</section>';
    }).join('');
  }
  search.oninput=draw;
  tools.onclick=e=>{if(e.target.dataset.term!=null){term=Number(e.target.dataset.term);draw()}};
  draw();
}

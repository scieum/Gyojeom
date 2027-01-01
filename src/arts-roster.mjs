export function mountRoster(root,load,save,esc){
  const button=document.createElement('button');
  button.id='arts-roster-open';
  button.type='button';
  button.textContent='학생별 명단';
  button.setAttribute('aria-haspopup','dialog');
  root.querySelector('.sem-main > header').append(button);
  button.onclick=async()=>{
    button.disabled=true;
    const output=root.querySelector('.sem-main > output');
    output.textContent='';
    try{
      const data=await load();
      if(!button.isConnected)return;
      if(data.error){output.textContent=data.error;return}
      showRoster(root,data,save,esc);
    }finally{button.disabled=false}
  };
}

function showRoster(root,data,save,esc){
  const dialog=document.createElement('dialog');
  dialog.id='arts-roster';
  dialog.setAttribute('aria-labelledby','roster-title');
  const source=data.sources.map((s,i)=>(i+1)+'학기 '+s).join(' · ');
  dialog.innerHTML=
    '<header><div><h2 id="roster-title">음악·미술 학생별 명단</h2>'+
    '<p>'+esc(data.title)+' · '+esc(source)+'</p></div>'+
    '<button type="button" data-download>전체 엑셀 저장</button><button type="button" data-close>닫기</button></header>'+
    '<b>'+esc(data.summary)+'</b>'+
    '<div class="roster-tools"><input type="search" placeholder="학번 또는 이름 검색" aria-label="학번 또는 이름 검색" autofocus>'+
    (data.verified?'<label><input type="checkbox"> 확인 필요만</label>':'')+
    '<span aria-live="polite"></span></div>'+
    '<div class="roster-table"><table aria-labelledby="roster-title"><thead><tr>'+
    ['학번','이름','1학기','2학기','검증 결과'].map(h=>'<th scope="col">'+h+'</th>').join('')+
    '</tr></thead><tbody></tbody></table><p hidden>검색 조건에 맞는 학생이 없어요.</p></div>'+
    '<div><p>'+esc(data.note)+'</p><output role="status"></output></div>';
  const search=dialog.querySelector('[type=search]'),issues=dialog.querySelector('[type=checkbox]');
  const table=dialog.querySelector('.roster-table'),count=dialog.querySelector('.roster-tools span');
  function filter(){
    const query=search.value.trim().toLowerCase();
    const rows=data.rows.filter(r=>(!issues?.checked||r.issue)&&
      (r.no.includes(query)||r.name.toLowerCase().includes(query)));
    count.textContent=rows.length+'명 표시';
    table.querySelector('p').hidden=!!rows.length;
    table.querySelector('tbody').innerHTML=rows.map(r=>
      '<tr class="'+(r.issue?'issue':data.verified?'ok':'')+'">'+
      [r.no,r.name,...r.terms,r.result].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
    table.scrollTop=0;
  }
  search.oninput=filter;
  if(issues)issues.onchange=filter;
  filter();
  const download=dialog.querySelector('[data-download]'),status=dialog.querySelector('output');
  download.onclick=async()=>{
    status.textContent='';
    download.disabled=true;
    try{
      const result=await save(data.token);
      status.classList.toggle('error',!!result.error);
      if(!result.canceled)status.textContent=result.error||'전체 '+data.rows.length+'명의 명단을 엑셀로 저장했어요.';
    }finally{download.disabled=false}
  };
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  root.append(dialog);
  dialog.showModal();
}

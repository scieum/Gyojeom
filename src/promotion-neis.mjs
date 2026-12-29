export function openNeis({api,path,rows,esc}){
  const dialog=document.createElement('dialog');
  dialog.id='pm-neis';
  dialog.setAttribute('aria-labelledby','pm-neis-title');
  const rooms=[...new Set(rows.map(r=>r.new_class))].sort((a,b)=>a-b);
  dialog.innerHTML=`<h2 id="pm-neis-title">나이스 양식 채우기</h2>
    <p>나이스에서 내려받은 엑셀 파일을 선택하세요.<br>원본은 그대로 두고 사본으로 저장합니다.</p>
    <div><button id="pm-template">양식 선택</button> <span id="pm-file"></span></div>
    <h3>진급반 코드</h3><p>나이스에 등록된 코드를 반마다 직접 입력하세요.</p>
    <div class="pm-codes">${rooms.map(n=>`<label>${esc(n)}반<input maxlength="24" data-code="${esc(n)}" required></label>`).join('')}</div>
    <p role="status" id="pm-neis-status"></p>
    <footer><button id="pm-close">취소</button><button id="pm-copy" disabled>사본 저장</button></footer>`;
  document.getElementById('pm-main').append(dialog);
  const $=id=>dialog.querySelector('#'+id);
  const save=$('pm-copy'),pick=$('pm-template'),status=$('pm-neis-status');
  let token;
  $('pm-close').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  async function request(action,payload){
    status.textContent='';
    pick.disabled=save.disabled=true;
    try{
      const result=await api.schoolTask(path,'promote',action,payload);
      if(result.error){status.textContent=result.error;return;}
      if(result.canceled)return;
      if(action==='neis-pick'){
        token=result.token;
        $('pm-file').textContent=result.name;
      }else{
        token=null;
        status.textContent=result.count+'명의 진급자료를 사본으로 저장했어요.';
        $('pm-close').textContent='닫기';
      }
    }catch{status.textContent='엑셀 파일을 확인하고 다시 시도하세요.';}
    finally{pick.disabled=false;save.disabled=!token;}
  }
  pick.onclick=()=>{token=null;$('pm-file').textContent='';request('neis-pick');};
  save.onclick=()=>{
    const inputs=[...dialog.querySelectorAll('[data-code]')];
    if(inputs.every(el=>el.reportValidity()))request('neis-save',{token,codes:Object.fromEntries(inputs.map(el=>[el.dataset.code,el.value.trim()]))});
  };
  dialog.showModal();
}

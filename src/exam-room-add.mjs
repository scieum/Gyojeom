export function setupRoomAdd({$,button,rooms,run,action}){
  const trigger=$('ex-room-add');
  if(!trigger)return;
  if(action==='room-add'){
    const row=$('ex-room-rows').lastElementChild;
    if(rooms.at(-1).kind==='고사실'){
      const study=$('ex-room-rows').querySelector('[data-room-kind="자습실"]');
      if(study)study.before(row);
    }
    row.classList.add('ex-room-new');
    row.scrollIntoView({block:'nearest'});
    const status=document.createElement('span');
    status.setAttribute('role','status');
    status.textContent='‘'+rooms.at(-1).name+'’ 더하기 완료';
    status.className='ex-added';
    $('ex-room-rows').closest('.ex-roomtab').querySelector('.ex-bar').append(status);
  }
  trigger.onclick=()=>{
    const dialog=document.createElement('dialog');
    dialog.id='ex-room-dialog';
    dialog.setAttribute('aria-labelledby','ex-room-title');
    dialog.innerHTML=`<form>
      <h2 id="ex-room-title">고사실 더하기</h2>
      <p id="new-room-guide">두 학기에 함께 쓰며 기존 배정은 그대로 유지합니다.</p>
      <div class="ex-mode"><b>용도</b><div class="ex-seg">
        <label><input type="radio" name="kind" value="고사실" checked>고사실</label>
        <label><input type="radio" name="kind" value="자습실" id="new-room-study">자습실</label>
        <label><input type="radio" name="kind" value="별도 고사실" id="new-room-apart">별도 고사실</label>
      </div></div>
      <div class="ex-new-fields">
        <label>이름<input id="new-room-name" required autofocus placeholder="예) 시청각실"></label>
        <label>위치 (선택)<input id="new-room-location" maxlength="30" placeholder="예) 본관 3층"></label>
      </div>
      <div class="ex-mode"><b>자리</b><div class="ex-seg">
        <label><input type="radio" name="mode" id="new-room-grid" checked> 책상 배치</label>
        <label><input type="radio" name="mode" id="new-room-only"> 정원만</label>
      </div></div>
      <div class="ex-tools" id="new-room-shape">
        <label>가로 <input type="number" id="new-room-columns" min="1" max="12" value="4" required> 열</label> ×
        <label>세로 <input type="number" id="new-room-rows" min="1" max="99" value="7" required> 행</label>
        <strong id="new-room-total" aria-live="polite"></strong>
      </div>
      <label id="new-room-count" hidden>정원 (명)<input type="number" id="new-room-cap" min="1" max="999" value="28" required></label>
      <p id="new-room-error" role="alert"></p>
      <footer>${button('new-room-cancel','취소')}<button id="new-room-save" type="submit">고사실 더하기</button></footer>
    </form>`;
    trigger.closest('.ex-work').append(dialog);
    const grid=$('new-room-grid'),cols=$('new-room-columns'),rows=$('new-room-rows'),cap=$('new-room-cap');
    const name=$('new-room-name'),error=$('new-room-error'),save=$('new-room-save');
    const form=dialog.querySelector('form');
    // 별도 고사실 (피그마 408:21522): 안내 문장과 버튼 이름이 바뀐다
    function refresh(){
      error.textContent='';
      const apart=form.elements.kind.value==='별도 고사실';
      $('new-room-guide').textContent=apart?'특별 관리 학생이 시험 있는 교시에만 따로 앉는 방이에요. 과목이 섞여도 되고, 정·부감독이 붙어요.':'두 학기에 함께 쓰며 기존 배정은 그대로 유지합니다.';
      save.textContent=apart?'별도 고사실 더하기':'고사실 더하기';
      $('new-room-shape').hidden=cols.disabled=rows.disabled=!grid.checked;
      $('new-room-count').hidden=cap.disabled=grid.checked;
      $('new-room-total').textContent=cols.validity.valid&&rows.validity.valid?cols.value*rows.value+'석':'';
    }
    form.oninput=refresh;
    refresh();
    dialog.onclose=()=>dialog.remove();
    $('new-room-cancel').onclick=()=>dialog.close();
    form.onsubmit=async e=>{
      e.preventDefault();
      const title=name.value.trim();
      if(!title||title.includes(','))error.textContent='쉼표 없이 실 이름을 입력하세요.';
      else if(rooms.some(r=>r.name.trim()===title))error.textContent='이미 등록된 실 이름입니다. 다른 이름을 입력하세요.';
      if(error.textContent){name.focus();return;}
      const capacity=grid.checked?cols.value*rows.value:+cap.value;
      if(capacity>999){error.textContent='정원은 999명까지 입력하세요.';return;}
      save.disabled=true;
      try{
        const result=await run('room-add',{name:title,location:$('new-room-location').value.trim(),
          kind:form.elements.kind.value,capacity,...(grid.checked?{columns:+cols.value,rows:+rows.value}:{})});
        if(!result&&dialog.isConnected)error.textContent=$('task-error')?.textContent||'실을 저장하지 못했습니다.';
      }finally{save.disabled=false;}
    };
    dialog.showModal();
  };
}

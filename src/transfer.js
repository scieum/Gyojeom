(() => {
  const api=(action,input)=>window.gyojeom.transfer(action,input);
  const dialog=document.createElement('dialog');
  dialog.id='transfer';
  dialog.setAttribute('aria-label','백업과 자료 공유');
  document.body.append(dialog);
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const q=s=>dialog.querySelector(s);
  const btn=(id,text,primary=false)=>'<button type="button" data-do="'+id+'" class="'+(primary?'primary':'')+'">'+text+'</button>';
  const date=d=>new Date(d).toLocaleString('ko-KR');
  const pwd='<label>비밀번호<input name="secret" type="password" autocomplete="off" maxlength="256" placeholder="10자 이상" required></label>';
  let state,view,busy=false,refresh=false;
  const frame=(title,html)=>{
    dialog.innerHTML='<header><h2>'+title+'</h2>'+btn('close','닫기 ×')+'</header><div class="tr-body">'+html+
      '</div><div role="alert" class="tr-error"></div>';
    dialog.scrollTop=0;
  };
  function home(data) {
    state=data;
    view=null;
    frame('백업과 자료 공유','<p>내 작업을 백업하거나 다른 선생님이 보낸 자료를 읽기 전용으로 확인하세요.</p>'+
      (data.warning?'<p>'+safe(data.warning)+'</p>':'')+
      '<div class="tr-actions">'+(data.warning?'':btn('share','공유본 만들기',true)+btn('backup','전체 백업'))+btn('pick','공유본 열기 · 백업 복원')+'</div>'+
      '<h3>받은 공유본</h3><p>같은 발신 PC의 자료끼리 비교합니다. 새 파일을 받으면 열어서 적용하세요.</p>'+
      (data.history.map((h,i)=>'<button class="tr-entry" data-do="history" data-index="'+i+'"><span><b>'+safe(h.school)+'　v'+h.revision+
        (h.active?'　·　적용 중':'')+'</b><small>'+safe(h.author)+'　·　'+date(h.date)+'</small></span>열기 →</button>').join('')||
        '<div class="tr-note">아직 받은 자료가 없습니다. 공유본을 적용해도 내 작업은 바뀌지 않습니다.</div>'));
  }
  let mode;
  function compose(kind,previous) {
    mode=kind;
    const backup=kind==='backup';
    const files=state.items.map((f,i)=>'<label class="tr-file"><input type="checkbox" name="item" value="'+i+'" '+
      (backup?'checked disabled':previous?.ids.includes(f.id)?'checked':'')+'><span>'+safe(f.title)+'<small>'+safe(f.file)+'</small></span></label>').join('');
    frame(backup?'전체 백업':'공유본 만들기','<form id="tr-write"><p>'+(backup?
      '학교 설정과 아래 원본 전체를 암호화합니다. 성적도 포함될 수 있습니다. 개인 복구용으로 보관하세요.':
      '선택한 작업의 현황·분반 인원과 선택한 편제표를 공유합니다. 받는 사람은 조회만 할 수 있습니다.')+'</p>'+
      '<div class="tr-line"><h3>자료 선택 · '+state.items.length+'개</h3>'+btn('folder','폴더 추가')+'</div>'+
      '<p>기본 작업 폴더와 최근 작업을 찾았습니다. 다른 폴더는 직접 추가하세요.</p>'+
      '<div class="tr-files">'+(files||'작업 파일이 없습니다.')+'</div>'+
      (backup?'':'<fieldset><legend>개인정보 추가 포함</legend>'+[['roster','학생 명단·이동반'],['exam','고사 좌석·이름'],['scores','성적·이름']].map(([k,l])=>
        '<label><input type="checkbox" name="'+k+'" '+(previous?.fields[k]?'checked':'')+'> '+l+'</label>').join('')+'</fieldset>')+
      '<div class="tr-grid"><label>작성자<input name="author" required maxlength="40" value="'+safe(previous?.author??state.author)+'"></label>'+
      '<label>변경 내용<input name="note" maxlength="300" value="'+safe(previous?.note)+'" placeholder="예: 2학년 분반 조정"></label>'+pwd+
      '<label>비밀번호 확인<input name="repeat" type="password" required autocomplete="off" maxlength="256"></label></div>'+
      '<p>비밀번호는 복구할 수 없습니다. 공유할 때는 파일과 별도로 전달하세요.</p>'+
      '<footer>'+btn('back','돌아가기')+'<button class="primary" type="submit">암호화하여 저장</button></footer></form>');
  }
  function inputs(){
    const f=new FormData(q('form'));
    return {kind:mode,author:f.get('author'),note:f.get('note'),password:f.get('secret'),
      ids:mode==='backup'?state.items.map(item=>item.id):f.getAll('item').map(i=>state.items[i].id),
      fields:{roster:f.has('roster'),exam:f.has('exam'),scores:f.has('scores')}};
  }
  let selectedId;
  function requestPassword(name,id){
    selectedId=id;
    frame('자료 열기','<p>'+safe(name)+'</p><form id="tr-read">'+pwd+'<footer>'+btn('back','돌아가기')+
      '<button class="primary">내용 확인</button></footer></form>');
    q('input').focus();
  }
  function preview(data) {
    view=data;
    const info='<div class="tr-note"><b>'+safe(data.school)+'　v'+data.revision+'</b>　'+safe(data.author)+' · '+date(data.date)+
      (data.note?'<p>'+safe(data.note)+'</p>':'')+'</div>';
    if(data.kind==='backup'){
      frame('전체 백업 복원',info+'<p>선택한 위치에 새 폴더를 만듭니다. 기존 작업 파일은 그대로 유지됩니다. 신뢰하는 백업만 복원하세요.</p>'+
        '<div class="tr-files">'+data.files.map(s=>'<p>'+safe(s)+'</p>').join('')+'</div>'+
        (data.hasSchool?'<label><input type="checkbox" name="school"> 이 PC의 학교 설정도 교체하기</label><p>기존 설정은 복원 폴더에 별도로 저장합니다.</p>':'')+
        '<footer>'+btn('back','돌아가기')+btn('restore','새 폴더에 복원',true)+'</footer>');
      return;
    }
    frame('공유본 · 읽기 전용',info+'<p>'+(data.current?'현재 v'+data.current+'　→　열어 본 자료 v'+data.revision:'처음 받은 자료입니다.')+
      (!data.canApply&&!data.saved?'　이미 같은 버전 또는 더 최신인 자료가 있어 적용할 수 없습니다.':'')+'</p>'+
      '<details><summary>변경 내용 보기</summary>'+data.changes.map(c=>'<p>'+c.status+'　'+safe(c.label)+'</p>').join('')+'</details>'+
      '<div class="tr-grid"><label>자료<select id="tr-table">'+data.tables.map((t,i)=>'<option value="'+i+'">'+safe(t.title)+' ('+t.rows.length+')</option>').join('')+
      '</select></label><label>검색<input id="tr-search" placeholder="과목, 이름, 학번 등"></label></div><div class="tr-table"></div><div class="tr-page"></div>'+
      '<footer>'+btn('back','돌아가기')+(data.canApply?btn('apply',data.saved?'이 버전으로 전환':'공유본 적용',true):'')+'</footer>');
    q('#tr-table').onchange=()=>{q('#tr-search').value='';render(0);};
    q('#tr-search').oninput=()=>render(0);
    render(0);
  }
  let page=0;
  function render(n){
    const t=view.tables[+q('#tr-table').value],key=q('#tr-search').value.trim().toLowerCase();
    const rows=key?t.rows.filter(r=>r.some(x=>x.toLowerCase().includes(key))):t.rows;
    page=n;
    q('.tr-table').innerHTML='<table><thead><tr>'+t.head.map(s=>'<th>'+safe(s)+'</th>').join('')+'</tr></thead><tbody>'+
      rows.slice(n*50,n*50+50).map(r=>'<tr>'+r.map(s=>'<td>'+safe(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    q('.tr-page').innerHTML=(n?btn('prev','이전'):'')+' '+rows.length+'행 · '+(n+1)+' / '+Math.max(1,Math.ceil(rows.length/50))+' '+((n+1)*50<rows.length?btn('next','다음'):'');
  }
  async function act(action,index){
    if(busy)return;
    busy=true;
    const error=q('.tr-error');
    if(error)error.textContent='';
    dialog.setAttribute('aria-busy','true');
    try{
      if(action==='close'){dialog.close();return;}
      if(action==='prev'||action==='next')return render(page+(action==='next'?1:-1));
      if(action==='history'){
        const h=state.history[index];
        return requestPassword(h.school+' · v'+h.revision,h.id);
      }
      if(action==='share'||action==='backup')return compose(action);
      if(action==='back'){await api('clear');action='list';}
      const previous=action==='folder'?inputs():null;
      let input={};
      if(action==='export'){
        input=inputs();
        if(input.password!==q('[name=repeat]').value)throw Error('비밀번호가 서로 다릅니다.');
        if(input.password.trim().length<10)throw Error('비밀번호를 10자 이상 입력하세요.');
        if(input.kind==='share'&&Object.values(input.fields).some(Boolean)&&!await confirmAsk('권한이 있는 선생님에게만 전달할까요?',{detail:'학생 개인정보가 포함돼요.',yes:'전달하기'}))return;
      }
      if(action==='open')input={password:q('[name=secret]').value,id:selectedId};
      if(action==='restore'){
        input.school=!!q('[name=school]')?.checked;
        if(input.school&&!await confirmAsk('현재 학교 설정을 백업의 설정으로 바꿀까요?',{yes:'바꾸기',warning:true}))return;
      }
      const result=await api(action,input);
      if(result.error)throw Error(result.error);
      if(result.canceled)return;
      if(action==='list')home(result);
      if(action==='folder'){if(result.warning)return home(result);state=result;compose(mode,previous);}
      if(action==='pick')requestPassword(result.name);
      if(action==='open')preview(result);
      if(action==='apply')home(await api('list'));
      if(action==='export'||action==='restore'){
        refresh=!!result.restored;
        frame(result.saved?'저장 완료 · v'+result.revision:'복원 완료','<div class="tr-note">'+safe(result.saved||result.restored)+'</div>'+
          (refresh?'<p>창을 닫으면 최근 작업을 새로 불러옵니다. 목록에 없는 자료는 다른 작업 파일 열기로 여세요.</p>':'')+'<footer>'+btn('close','확인',true)+'</footer>');
      }
    }catch(e){q('.tr-error').textContent=e.message;}
    finally{busy=false;dialog.removeAttribute('aria-busy');}
  }
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-transfer]'))return;
    frame('백업과 자료 공유','<p>자료를 확인하고 있습니다…</p>'+btn('pick','공유본 열기 · 백업 복원'));
    dialog.showModal();
    act('list');
  });
  dialog.onclick=e=>{const b=e.target.closest('[data-do]');if(b)act(b.dataset.do,b.dataset.index);};
  dialog.onsubmit=e=>{e.preventDefault();act(e.target.id==='tr-write'?'export':'open');};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{
    api('clear');dialog.replaceChildren();state=view=null;
    if(refresh){
      history.replaceState(null,'',location.pathname ? location.href.split('#')[0] : location.href);
      location.reload();
    }
  };
})();

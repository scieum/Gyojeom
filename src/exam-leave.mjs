// 연간 복무 기록은 학년별 '추가 감독 불가 시간'과 별도로 저장한다.
export function setupLeave(data,{esc,$,button,table,run,action}){
  const {teachers,leave,leaveKinds}=data.staff;
  if(!teachers.length&&!leave.length)return;
  const names=new Map(teachers.map(t=>[t.id,t.name]));
  const date=data.slots[0]?.date??data.entries[0]?.date??data.days[0]?.date??'';
  const periods=Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'교시</option>').join('');
  const records=leave.map(x=>{
    const who=esc(names.get(x.id)??'삭제된 교사');
    const when=x.from===x.to?x.from:x.from+' ~ '+x.to;
    const time=x.first===1&&x.last===12?'하루 종일':x.first===x.last?x.first+'교시':x.first+'~'+x.last+'교시';
    return [who,esc(x.kind),esc(when),time,
      `<button type="button" data-leave-remove="${esc(x.key)}" aria-label="${who} ${esc(when)} ${time} 삭제">삭제</button>`];
  });
  $('ex-staff-box').insertAdjacentHTML('afterbegin',`<section id="ex-leave" class="ex-box">
    <header><h2>연가·복무 등록</h2><span>같은 학년도 모든 학년의 감독 배정에 적용합니다.</span></header>
    <div class="ex-leave-fields">
      <label>교사<select id="leave-teacher" required><option value="">교사 선택</option>${teachers.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
      <label>사유<select id="leave-kind">${leaveKinds.map(k=>`<option>${esc(k)}</option>`).join('')}</select></label>
      <label>시작일<input type="date" id="leave-from" value="${esc(date)}" required></label>
      <label>종료일<input type="date" id="leave-to" value="${esc(date)}" required></label>
    </div>
    <div class="ex-tools"><label><input type="checkbox" id="leave-all" checked> 하루 종일</label>
      <label>시작<select aria-label="시작 교시" id="leave-first" disabled>${periods}</select></label>
      <label>종료<select aria-label="종료 교시" id="leave-last" disabled>${periods}</select></label>
      ${button('leave-add','추가',true)}</div>
    <p id="leave-repeat" hidden>선택한 기간 동안 매일 같은 교시에 적용합니다.</p>
    ${records.length?'<div class="ex-scroll">'+table('교사|사유|기간|감독 불가 시간|',records)+'</div>':''}
  </section>`);
  const from=$('leave-from'),to=$('leave-to'),first=$('leave-first'),last=$('leave-last');
  let previous=from.value;
  const repeat=()=>{$('leave-repeat').hidden=from.value===to.value||$('leave-all').checked;};
  to.onchange=repeat;
  from.onchange=()=>{
    if(!to.value||to.value===previous||to.value<from.value)to.value=from.value;
    previous=from.value;
    repeat();
  };
  $('leave-all').onchange=e=>{first.disabled=last.disabled=e.target.checked;repeat();};
  first.onchange=()=>{if(+last.value<+first.value)last.value=first.value;};
  async function save(payload){
    // 복무 저장으로 화면이 갱신되어도 배정 전 입력하던 학년별 조건은 보존한다.
    const fields=()=>[$('ex-halls'),$('ex-avoid'),...document.querySelectorAll('#ex-staff [data-off]')].filter(Boolean);
    const pending=fields().map(el=>[el.value,el.checked]);
    const panel=$('ex-leave');
    await run('leave',payload);
    if(!panel.isConnected&&$('ex-leave')){
      fields().forEach((el,i)=>{if(pending[i])[el.value,el.checked]=pending[i];});
    }
  }
  $('leave-add').onclick=()=>{
    if(![$('leave-teacher'),from,to].every(el=>el.reportValidity()))return;
    const all=$('leave-all').checked;
    save({id:$('leave-teacher').value,kind:$('leave-kind').value,from:from.value,to:to.value,
      first:all?1:+first.value,last:all?12:+last.value});
  };
  for(const el of $('ex-leave').querySelectorAll('[data-leave-remove]')){
    el.onclick=()=>save({remove:el.dataset.leaveRemove});
  }
  if(action==='leave')$('ex-leave').scrollIntoView({block:'start'});
}

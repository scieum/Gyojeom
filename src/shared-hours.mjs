// 반별 시수와 같은 저장값을 쓴다. 서로 다르게 입력한 반은 일괄 적용 전까지 보존한다.
export function distribution(s, allocations = {}) {
  const rows = s.sections.map(cls => allocations[s.key+'|'+cls]).filter(Boolean);
  const first = rows[0];
  const full = rows.length > 0 && rows.length === s.sections.length;
  const same = full && rows.every(row => Object.keys(row).length === Object.keys(first).length &&
    Object.keys(first).every(id => row[id] === first[id]));
  return { full, uniform: same ? first : null, custom: rows.length > 0, rows };
}

export function editHours(button, s, teachers, allocations, save, esc, confirmAsk) {
  const table = button.closest('table');
  table.querySelectorAll('.shared-editor').forEach(el => el.remove());
  const info = distribution(s, allocations);
  const row = button.closest('tr');
  const inputs = table.insertRow(row.rowIndex+1), actions = table.insertRow(row.rowIndex+2);
  inputs.className = actions.className = 'shared-editor';
  const n = s.sections.length;
  inputs.innerHTML = '<td><b>횡수업 · '+n+'개 반에 같은 시수 적용</b><p class="tt-sub">교사별로 한 반에서 맡을 주당 시수를 입력하세요.</p></td>'+
    teachers.map(t => '<td class="c"><input type="number" min="0" max="'+s.hours+'" step="1" aria-label="'+
      esc(t.name)+' 반당 시수" value="'+(info.uniform?.[t.id] || '')+'" '+(s.dept && t.dept && s.dept!==t.dept?'disabled':'')+
      '><small></small></td>').join('')+'<td></td>';
  const footer = actions.insertCell();
  footer.colSpan = teachers.length+2;
  footer.innerHTML = '<div class="tt-row"><span class="tt-grow" role="status"></span>'+
    (info.custom?'<button type="button" class="tt-soft" data-reset>분반 수 배정으로 복귀</button>':'')+
    '<button type="button" class="tt-soft" data-cancel>취소</button><button type="button" class="tt-soft" data-apply>전체 반 적용</button></div>';
  const label = footer.querySelector('span'), apply = footer.querySelector('[data-apply]');
  function update() {
    const hours = {};
    let total = 0, valid = true;
    inputs.querySelectorAll('input').forEach((input,i) => {
      const h = input.valueAsNumber || 0;
      if (!input.checkValidity()) valid = false;
      if (h) hours[teachers[i].id] = h;
      total += h;
      input.nextElementSibling.textContent = '주 '+(h*n)+'시간';
    });
    const diff = s.hours-total;
    const error = !valid ? '0~'+s.hours+' 사이 정수로 입력하세요' : diff ? Math.abs(diff)+'시간 '+(diff>0?'부족':'초과') :
      Object.keys(hours).length<2 ? '교사 두 명 이상을 지정하세요' : '';
    label.textContent = total+' / '+s.hours+'시간 · '+(error || '합계 일치');
    apply.disabled = !!error;
    label.className = 'tt-grow '+(error?'tt-bad':'shared-ok');
    return hours;
  }
  const commit = hours => save({sharedHours:{key:s.key,sections:s.sections,hours}});
  inputs.oninput = update;
  update();
  inputs.querySelector('input:enabled')?.focus();
  footer.querySelector('[data-cancel]').onclick = () => { inputs.remove();actions.remove();button.focus(); };
  footer.querySelector('[data-reset]')?.addEventListener('click',async()=>{
    if(await confirmAsk(s.name+'의 반별 시수를 지우고 기존 분반 수 배정으로 돌아갈까요?',{yes:'복귀',warning:true}))await commit(null);
  });
  apply.onclick = async () => {
    const hours = update();
    if (apply.disabled) return;
    if (info.custom && !info.uniform && !await confirmAsk('서로 다른 반별 시수를 모두 바꿀까요?',{detail:s.name+' '+n+'개 반에 입력한 시수를 똑같이 적용해요.',yes:'전체 반 적용',warning:true})) return;
    await commit(hours);
  };
}

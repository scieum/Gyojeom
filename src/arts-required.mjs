// 확정 화면에서는 필수 검증 결과를 명단을 열지 않아도 볼 수 있게 한다.
export function showRequired(button,result,simulation){
  if(!result)return;
  const status=document.createElement('span');
  status.className='arts-required'+(result.error?' sem-error':' arts-ok');
  const source=simulation?'모의안':result.pending.length?'예상':'저장';
  const message=result.wait?'검증 대기':result.count?result.count+'명 확인 필요':source+' '+result.total+'명 통과';
  status.textContent='편제표 필수 · '+message;
  button.after(status);
}

export function requiredDetails(policy,esc){
  return '<b>'+esc(String(policy.year))+'학년도 '+esc(String(policy.grade))+'학년 · 편제표 필수 검증</b>'+
    '<p>'+esc(policy.reason)+'</p>';
}

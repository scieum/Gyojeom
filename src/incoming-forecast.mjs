export const term=i=>(Math.floor(i/2)+1)+'학년 '+(i%2+1)+'학기';
export const verdict=v=>v==null?'확인 필요':v?'충족 가능':'추가 이수 검토';
export function forecastView(f,esc){
  const gap=n=>n?'<strong class="inc-warn">'+n+' 부족</strong>':'충족';
  return '<h3>필수 이수학점 전망 · '+verdict(f.requiredPossible)+'</h3>'+
    '<table><thead><tr><th>교과군</th><th>기준</th><th>이수 확인</th><th>현재 부족</th><th>본교 예정</th><th>선택 예시</th><th>최종 부족</th></tr></thead><tbody>'+
    f.breakdown.map(x=>'<tr><td>'+esc(x.area)+'</td><td>'+x.required+'</td><td>'+x.earned+'</td><td>'+gap(x.now)+'</td><td>'+x.planned+'</td><td>'+x.option+'</td><td>'+gap(x.gap)+'</td></tr>').join('')+
    '</tbody></table><p>이수 확인은 전적교 인정분과 직접 확인한 본교 학점입니다. 선택 예시는 묶음별 과목 수와 학점에 맞춘 한 가지 조합입니다.</p>'+
    '<h3>공통과목 누락 확인</h3>'+(f.missed.length?f.missed.map(x=>'<p class="inc-warn">'+esc(x.name)+' · '+x.remaining+'학점 확인 · '+(x.past.length?'전입 전 '+x.past.map(term).join(', ')+' 편성 · ':'')+
    (x.later.length?'선택 가능 학기 '+x.later.map(term).join(', '):'이후 대체 개설 없음')+'</p>').join(''):'<p>등록된 본교 편제표에서 추가로 찾은 누락 과목이 없습니다.</p>')+
    (f.selected.length?'<h3>남은 선택 과목 예시</h3>'+[...new Set(f.selected.map(s=>s.sem))].map(i=>'<p>'+term(i)+'　'+f.selected.filter(s=>s.sem===i).map(s=>esc(s.name)+' '+s.credit+'학점').join(' · ')+'</p>').join(''):'');
}

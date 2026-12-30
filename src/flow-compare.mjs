import {alternative} from './flow-alternatives.mjs';
export function compare(d,plans,esc){
  const scores=[d.score,...plans.map(x=>x.score)];
  return '<h2>편성안 비교</h2><div class="flow-scroll"><table><thead><tr><th>편성안</th><th>미배정</th><th>정원 초과</th><th>최대 인원 차이</th><th>변경 학생</th><th>분반 수</th><th>추가 시수</th><th></th></tr></thead><tbody>'+
    scores.map((s,i)=>'<tr class="'+(i===1?'flow-selected':'')+'"><th>'+(i?alternative(s,i,esc).label:'현재')+'</th><td>'+(s.missing==null?'배정 전':s.missing+'명')+'</td><td>'+s.over+'개</td><td>'+s.gap+'명</td><td>'+
    (i&&d.rows.length?'<details><summary>'+s.changed.length+'명</summary>'+s.changed.map(no=>esc(d.students.find(x=>x.no===no)?.name||no)).join(', ')+'</details>':'—')+'</td><td>'+s.count+'</td><td>'+alternative(s,i,esc).hours+'</td><td>'+(i?'<button class="primary" data-save="'+(i-1)+'">모의안 저장</button>':'')+'</td></tr>').join('')+'</tbody></table></div><p>추천안은 분반 수와 정원을 유지해요. 조건을 바꾸는 대안은 과목명과 함께 표시해요.</p><button data-back>현재 편성 유지</button>';
}

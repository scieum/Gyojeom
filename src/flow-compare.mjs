import {alternative} from './flow-alternatives.mjs';
// 용어 설명 (src/term-tip.js, 피그마 627:24790)
const TIPS={'미배정':'신청했지만 분반에 못 들어간 학생 수예요.','정원 초과':'정원보다 학생이 많이 들어간 분반 개수예요.',
  '최대 인원 차이':'과목마다 분반 인원 차이를 재요.\n그 가운데 가장 큰 값이에요.','변경 학생':'분반이나 수업 시간이 바뀌는 학생 수예요.\n지금 편성과 비교해요.',
  '분반 수':'이 안의 전체 분반 개수예요.','추가 시수':'이 안을 쓰면 늘어나는 주당 수업 시간이에요.\n분반을 늘리면 교사 시수도 늘어요.'};
export function compare(d,plans,esc){
  const scores=[d.score,...plans.map(x=>x.score)];
  return '<h2>편성안 비교</h2><div class="flow-scroll"><table><thead><tr><th>편성안</th>'+Object.keys(TIPS).map(h=>'<th tabindex="0" data-tip="'+esc(TIPS[h])+'">'+h+'</th>').join('')+'<th></th></tr></thead><tbody>'+
    scores.map((s,i)=>'<tr class="'+(i===1?'flow-selected':'')+'"><th>'+(i?alternative(s,i,esc).label:'현재')+'</th><td>'+(s.missing==null?'배정 전':s.missing+'명')+'</td><td>'+s.over+'개</td><td>'+s.gap+'명</td><td>'+
    (i&&d.rows.length?'<details><summary>'+s.changed.length+'명</summary>'+s.changed.map(no=>esc(d.students.find(x=>x.no===no)?.name||no)).join(', ')+'</details>':'—')+'</td><td>'+s.count+'</td><td>'+alternative(s,i,esc).hours+'</td><td>'+(i?'<button class="primary" data-save="'+(i-1)+'">모의안 저장</button>':'')+'</td></tr>').join('')+'</tbody></table></div><p>추천안은 분반 수와 정원을 유지해요. 조건을 바꾸는 대안은 과목명과 함께 표시해요.</p><button data-back>현재 편성 유지</button>';
}

export function reviewBody(d,esc){
  if(!d.valid)return appearance.empty('review-empty',d.stale?'편성 조건이 바뀌었어요':'아직 저장한 모의안이 없어요',
    d.stale?'학생 자료와 편성 조건을 확인하고 모의안을 다시 계산해 주세요.':'시간 묶음에서 모의안을 저장한 뒤 이곳에서 검토하세요.','#/work/blocks','시간 묶음으로 이동');
  const warnings=d.subjects.map(x=>{
    const sizes=d.sections.filter(s=>s.subject_id===x.id).map(s=>s.load);
    const diff=Math.max(...sizes)-Math.min(...sizes);
    return diff>=5?'<p class="flow-note">검토 권장 · '+esc(x.name)+' 분반 간 '+diff+'명 차이</p>':'';
  }).join('');
  return '<h2>진급 적용 · 모의안 검토</h2>'+
    '<p>모의 배정 '+new Set(d.rows.map(x=>x.student_no)).size+'명 · 미배정 '+d.score.missing+'명 · 실제 배정에서 변경 '+d.score.changed.length+'명</p>'+
    (d.blockers.length?d.blockers.map(x=>'<p class="flow-bad">'+esc(x)+'</p>').join(''):'<p>진급반 짝 확인 완료</p><p>신청 과목 누락 없음</p><p>시간 겹침 없음</p><p>정원 초과 없음</p><p>고정한 학생 배정 '+d.rows.filter(x=>x.locked).length+'건</p>')+warnings+
    (d.valid&&!d.sealed?'<p><a href="#/work/semester-confirm">두 학기 편성안을 먼저 확정해 주세요.</a></p>':'')+
    '<div class="flow-tools"><a href="#/work/blocks">시간 묶음</a><a href="#/work/upload/promote">진급반 자료 확인</a><a href="#/work/confirm">확정 화면</a></div>';
}

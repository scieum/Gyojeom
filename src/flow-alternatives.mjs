export function alternative(s,i,esc){
  const label=s.change?esc(s.change):'추천 '+i;
  const hours=s.hours==null?(s.change?'확인 필요':'0'):'+'+s.hours;
  return {label,hours};
}

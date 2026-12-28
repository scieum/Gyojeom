// 큰 방부터 배치하되, 한 과목이 여러 실을 써도 다른 과목과 합치지 않는다.
export function planRooms(courses,rooms) {
  const needs=courses.map(c=>c.members.length);
  const available=[...rooms].sort((a,b)=>b.capacity-a.capacity);
  const groups=courses.map(()=>[]);
  let budget=50000;
  function place(i) {
    const pending=needs.map((n,j)=>({n,j})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
    if (!pending.length) return true;
    if (--budget<0 || pending.length>available.length-i ||
      pending.reduce((n,x)=>n+x.n,0)>available.slice(i).reduce((n,r)=>n+r.capacity,0)) return false;
    const room=available[i];
    for (const [k,{n,j}] of pending.entries()) {
      if (k && pending[k-1].n===n) continue;
      groups[j].push(room);
      needs[j]-=room.capacity;
      if (place(i+1)) return true;
      needs[j]+=room.capacity;
      groups[j].pop();
    }
    return false;
  }
  if(!place(0)) return {error:budget<0?'실 배정 탐색 한도에 도달했어요. 시험 시간을 나눠 주세요.':'실 수 또는 정원이 부족해요.'};
  return {groups};
}

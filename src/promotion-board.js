// 미리보기와 저장 직전에 같은 규칙으로 검사한다. 학생을 찾는 키는 이름이 아니라 학번이다.
(function () {
  function given(name) {
    const n=name.trim().normalize('NFC');
    if(!/^[가-힣]{2,5}$/.test(n))return '';
    return n.slice(n.length>=4 && /^(남궁|황보|선우|제갈|사공|서문|독고|동방|어금|망절)/.test(n)?2:1);
  }
  function names(a,b) {
    if(a.name===b.name)return '동명이인';
    return a.given && a.given===b.given && a.name.slice(0,-a.given.length)!==b.name.slice(0,-b.given.length)?'이름 같음':'';
  }
  // 가능 반 · 분리 필요(쌍둥이 포함) · 반마다 고르게(운동부, 이름이 같은 학생: 한 반에 cap명까지)
  function valid(s,n,plan) {
    return s.allowed.includes(n)&&!s.separate.some(no=>plan[no]===n)&&(s.spread??[]).every(g=>g.others.filter(no=>plan[no]===n).length<g.cap);
  }
  const thresholds=[0.1,0.2,0.3,0.5];
  const defaultThreshold=0.3;
  function change(data,plan,edit) {
    const a=data.list.find(s=>s.no===edit.no);
    const b=edit.other==null?null:data.list.find(s=>s.no===edit.other);
    if(!a||a.pinned||(edit.other!=null&&(!b||b.pinned||!plan[b.no]||!plan[a.no])))return null;
    if(b){
      const threshold=edit.threshold??defaultThreshold;
      if(!thresholds.includes(threshold)||!Number.isFinite(a.grade)||!Number.isFinite(b.grade)||
        Math.abs(a.grade-b.grade)>threshold+1e-9||names(a,b))return null;
    }
    const room=b?plan[b.no]:edit.room;
    if(room===plan[a.no]||!data.classes.includes(room))return null;
    const next={...plan,[a.no]:room};
    if(b)next[b.no]=plan[a.no];
    if(!valid(a,room,next)||(b&&!valid(b,plan[a.no],next)))return null;
    // 1반에서 중복을 해소하더라도 2반에 새 중복이 생기면 제외한다.
    for(const s of data.list){
      if(s.no===a.no||s.no===b?.no)continue;
      if(next[s.no]===room&&names(a,s))return null;
      if(b&&next[s.no]===next[b.no]&&names(b,s))return null;
    }
    // 이미 반영한 희망 쌍은 다른 쌍으로 대체하지 않는다. 단 필수 조건 위반(분리·이름 같음 등)을 푸는 이동은 희망보다 먼저다.
    const fixing=!valid(a,plan[a.no],plan)||(b&&!valid(b,plan[b.no],plan));
    if(!fixing&&data.soft.some(([x,y])=>plan[x]&&plan[x]===plan[y]&&next[x]!==next[y]))return null;
    return next;
  }
  function summary(data,plan) {
    const rooms=data.classes.map(room=>({room,total:0,male:0,female:0,graded:0,sum:0,sports:0,pairs:0,violations:0}));
    const flags={},missing=[],seen=new Map(),matches=[];
    for(const s of data.list){
      const r=rooms[plan[s.no]-1];
      if(!r){missing.push(s.no);continue}
      r.total++;
      if(s.gender==='남')r.male++;
      if(s.gender==='여')r.female++;
      if(s.sport)r.sports++;
      if(Number.isFinite(s.grade)){r.graded++;r.sum+=s.grade}
      if(!valid(s,r.room,plan))r.violations++;
      const key=r.room+'|'+(s.given||s.name);
      if(!seen.has(key))seen.set(key,[]);
      for(const t of seen.get(key)){
        const label=names(s,t);
        if(label){
          matches.push([s.no,t.no,label]);
          for(const no of [s.no,t.no])if(flags[no]!=='동명이인')flags[no]=label;
        }
      }
      seen.get(key).push(s);
    }
    const unmet=[];
    for(const [a,b] of data.soft){
      if(plan[a]&&plan[a]===plan[b])rooms[plan[a]-1].pairs++;
      else unmet.push([a,b]);
    }
    for(const r of rooms)r.average=r.graded?r.sum/r.graded:null;
    const diff=v=>Math.max(...v)-Math.min(...v);
    const means=rooms.filter(r=>r.graded).map(r=>r.average);
    return {rooms,flags,matches,missing,unmet,met:data.soft.length-unmet.length,
      violations:rooms.reduce((n,r)=>n+r.violations,0),spread:means.length>=2?diff(means):null,
      sizes:diff(rooms.map(r=>r.total)),genderGap:diff(rooms.map(r=>r.male))+diff(rooms.map(r=>r.female))};
  }
  function candidates(data,plan,no,threshold=defaultThreshold) {
    const student=data.list.find(s=>s.no===no);
    const before=summary(data,plan),moves=[],swaps=[];
    function add(edit,arr,peer){
      const next=change(data,plan,edit);
      if(!next)return;
      const after=summary(data,next);
      const loss=before.met-after.met;
      const collisions=after.matches.length-before.matches.length;
      const cost=collisions*1000+loss*100+after.sizes*5+after.genderGap+(after.spread||0);
      const difference=peer?Math.abs(student.grade-peer.grade):null;
      arr.push({edit,difference,cost,collisions,loss,spread:after.spread,sizes:after.sizes,met:after.met,duplicates:after.matches.length});
    }
    for(const room of data.classes)add({no,room},moves);
    for(const s of data.list)add({no,other:s.no,threshold},swaps,s);
    swaps.sort((a,b)=>a.difference-b.difference||a.cost-b.cost||a.edit.other.localeCompare(b.edit.other));
    return {moves,swaps};
  }
  const api={given,valid,summary,change,candidates,thresholds,defaultThreshold};
  if(typeof module!=='undefined')module.exports=api;
  else window.promotionBoard=api;
})();

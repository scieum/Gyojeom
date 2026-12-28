// 교사가 주 1일만 올 때 같은 시간에 수업하는 교사·학급의 공통 가능 칸을 찾는다.
// 각 교사 및 학급별로 여러 수업이 같은 빈 칸을 중복 계산하지 않게 한다.
function inspect(input, blockedSlots) {
  const {teachers,periods,lessons}=input;
  const key=x=>x.day+':'+x.period;
  const slots=periods.flatMap((n,day)=>Array.from({length:n},(_,period)=>({day,period})));
  const blocked=new Map(teachers.map(t=>[t.id,new Set(blockedSlots(t,periods).map(key))]));
  const visitors=new Set(teachers.filter(t=>new Set(slots.filter(x=>!blocked.get(t.id).has(key(x))).map(x=>x.day)).size<=1).map(t=>t.id));
  if(!visitors.size)return [];
  const items=lessons.map(l=>{
    const options=slots.filter(x=>l.teachers.every(id=>!blocked.get(id)?.has(key(x)))&&
      !(input.fixed||[]).some(f=>f.day===x.day&&f.period===x.period&&(!f.groups||l.groups.some(g=>f.groups.includes(g)))));
    return {l,options,limited:l.teachers.some(id=>visitors.has(id))};
  });
  const messages=new Set();
  const resources=new Map();
  for(const item of items){
    const {l,options,limited}=item;
    if(limited){
      const names=teachers.filter(t=>l.teachers.includes(t.id)).map(t=>t.name).join('·');
      if(options.length<l.hours){
        messages.add(l.name+' ('+names+') 수업은 '+l.hours+'교시가 필요하지만 함께 가능한 시간이 '+options.length+'교시라 '+(l.hours-options.length)+'교시 부족해요.');
      }else if(l.double){
        let pairs=0;
        for(let i=1;i<options.length;i++)if(options[i].day===options[i-1].day&&options[i].period===options[i-1].period+1){pairs++;i++}
        if(pairs<Math.floor(l.hours/2))messages.add(l.name+' ('+names+') 수업을 연강으로 놓을 연속 교시가 부족해요.');
      }
    }
    for(const k of [...l.teachers.map(id=>'t:'+id),...l.groups.map(g=>'g:'+g)]){
      if(!resources.has(k))resources.set(k,[]);
      resources.get(k).push(item);
    }
  }
  if(messages.size)return [...messages];
  for(const [k,items] of resources){
    if(!items.some(x=>x.limited)||items.length<2)continue;
    const used=new Map();
    function match(item,seen){
      for(const x of item.options){
        const s=key(x);
        if(seen.has(s))continue;
        seen.add(s);
        if(!used.has(s)||match(used.get(s),seen)){used.set(s,item);return true}
      }
      return false;
    }
    let missing=0;
    for(const item of items)for(let i=0;i<item.l.hours;i++)if(!match(item,new Set()))missing++;
    if(missing){
      const name=k.startsWith('t:')?teachers.find(t=>t.id===k.slice(2))?.name+' 교사':k.slice(2)+'반';
      const labels=[...new Set(items.filter(x=>x.limited).map(x=>x.l.name))];
      messages.add(name+'의 '+labels.join('·')+' 등 수업 가능 시간이 겹쳐 '+missing+'교시 부족해요.');
    }
  }
  return [...messages];
}
module.exports=inspect;

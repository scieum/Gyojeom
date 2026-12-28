// 4학점 택6 + 체육2 + 음악/미술2. 4개 타임에서 체육 2분반과 예술 각 1분반이 앞뒤로 만난다.
// 교사 수가 허용된 경우만 이 구조를 사용한다. 분반을 맞바꿔도 총 개설 수는 변하지 않는다.
function arrange(bg,subjects,sections,picks){
  const m=bg.mobile;
  const [sport,...arts]=m.required;
  const electives=subjects.filter(s=>!m.required.some(r=>r.id===s.id));
  if(m.mixed||m.blocks!==7||m.width!==4||m.unit!==2||m.repeat!==1||arts.length!==2||
    sport.classes!==8||sport.teachers<2||!sport.teachers||arts.some(x=>x.classes!==4||x.credit!==2)||
    electives.some(s=>m.specs.find(a=>a.name.normalize('NFKC').replace(/\s/g,'')===s.name.normalize('NFKC').replace(/\s/g,''))?.credit!==4))return false;
  const set=(x,block,start,end)=>{x.block=block;x.times=[{block,start,end}];delete x.half};
  const group=id=>sections.filter(x=>x.subject_id===id);
  const rows=electives.map(s=>group(s.id));
  const ids=new Map(electives.map((s,i)=>[s.id,i]));
  const loads=Array(7).fill(0),items=[],masks=rows.map(()=>0);
  if(rows.some(r=>r.length>7||!r.length))return false;
  for(const [i,list] of rows.entries()){
    for(const x of list){
      const b=x.block-1;
      if(masks[i]&(1<<b))return false;
      loads[b]++;masks[i]|=1<<b;items.push({i,b,x});
    }
  }
  if(m.base&&loads.some((n,b)=>n+(b<4?2:0)<m.base))return false;
  const students=[...picks.values()].map(list=>list.filter(id=>ids.has(id)).map(id=>ids.get(id))
    .sort((a,b)=>rows[a].length-rows[b].length));
  if(students.some(r=>r.length!==6))return false;
  const bySubject=rows.map((_,i)=>students.map((r,k)=>r.includes(i)?k:-1).filter(k=>k>=0));
  const memo=new Int32Array(128),stamp=new Int32Array(128);
  let serial=0;
  function penalty(k){
    const list=students[k];
    ++serial;
    function visit(i,used){
      if(i===6)return (~used)&15;
      if(stamp[used]===serial)return memo[used];
      let left=masks[list[i]]&~used,possible=0;
      while(left){
        const bit=left&-left;left-=bit;
        possible|=visit(i+1,used|bit);
        if(possible===15)break;
      }
      stamp[used]=serial;memo[used]=possible;
      return possible;
    }
    const ways=visit(0,0);
    return !ways?1000:(ways&(ways-1))?0:1;
  }
  let seed=123+m.sem+(m.searchRound||0)*7919;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // 2+2가 있는 타임에는 선택 수업을 듣는 학생이 두 분반만큼 줄어든다. 선택 과목의 예상 인원과 정원도 맞춘다.
  const goal=Array.from({length:7},(_,i)=>students.length*(i<4?0.75:1));
  const demand=rows.map((r,i)=>bySubject[i].length/r.length);
  function imbalance(){
    const sizes=Array(7).fill(0),capacity=Array(7).fill(0);
    for(const item of items){
      sizes[item.b]+=demand[item.i];
      capacity[item.b]+=item.x.max_size??students.length;
    }
    return goal.reduce((sum,n,b)=>sum+Math.abs(n-sizes[b])*.35+Math.max(0,n-capacity[b])*10,0);
  }
  const penalties=students.map((_,k)=>penalty(k));
  let deviation=imbalance(),cost=penalties.reduce((a,b)=>a+b,0)+deviation,best=cost,plan=items.map(x=>x.b);
  const swap=(a,b)=>{
    const diff=(1<<a.b)|(1<<b.b);
    masks[a.i]^=diff;masks[b.i]^=diff;
    [a.b,b.b]=[b.b,a.b];
  };
  for(let step=0;step<16000&&best>20;step++){
    const a=items[Math.floor(rand()*items.length)],b=items[Math.floor(rand()*items.length)];
    if(a.b===b.b||masks[a.i]&(1<<b.b)||masks[b.i]&(1<<a.b))continue;
    const affected=[...new Set([...bySubject[a.i],...bySubject[b.i]])];
    swap(a,b);
    const next=affected.map(penalty);
    const diff=imbalance();
    const delta=affected.reduce((sum,k,j)=>sum+next[j]-penalties[k],diff-deviation);
    if(delta>0&&rand()>Math.exp(-delta/(440*(1-step%4000/4000)+1))){swap(a,b);continue}
    affected.forEach((k,j)=>{penalties[k]=next[j]});cost+=delta;deviation=diff;
    if(cost<best){best=cost;plan=items.map(x=>x.b)}
  }
  items.forEach((a,i)=>set(a.x,plan[i]+1,0,4));
  group(sport.id).forEach((x,i)=>set(x,1+Math.floor(i/2),0,2));
  for(const art of arts)group(art.id).forEach((x,i)=>set(x,1+i,2,4));
  return true;
}
module.exports=arrange;

// 타임별 시수와 요일별 빈 칸을 연결한다. 같은 날 중복을 먼저 최소화하고 요일별 수업 수도 맞춘다.
function distributeWeek(slots,fixed) {
  const blocks=[...new Set(slots.map(s=>s.index))].map(index=>slots.filter(s=>s.index===index));
  const days=Array.from({length:5},(_,d)=>Array.from({length:7},(_,p)=>d*7+p).filter(pos=>!(pos in fixed)));
  if(slots.length>days.flat().length)return null;
  const end=blocks.length+6,graph=Array.from({length:end+1},()=>[]);
  function edge(from,to,cap,cost) {
    const f={to,cap,cost,back:graph[to].length};
    graph[to].push({to:from,cap:0,cost:-cost,back:graph[from].length});
    graph[from].push(f);return f;
  }
  const links=blocks.map((block,i)=>{
    edge(0,6+i,block.length,0);
    return days.map((day,d)=>day.slice(0,block.length).map((_,j)=>edge(6+i,d+1,1,j*1000)));
  });
  days.forEach((day,d)=>day.forEach((_,i)=>edge(d+1,end,1,i)));
  for(let k=0;k<slots.length;k++){
    const dist=graph.map(()=>Infinity),prev=[],queue=[0];
    dist[0]=0;
    for(let h=0;h<queue.length;h++){
      const u=queue[h];
      for(const e of graph[u])if(e.cap&&dist[u]+e.cost<dist[e.to]){
        dist[e.to]=dist[u]+e.cost;prev[e.to]=[u,e];queue.push(e.to);
      }
    }
    if(!prev[end])return null;
    for(let v=end;v!==0;){
      const [u,e]=prev[v];e.cap--;graph[v][e.back].cap++;v=u;
    }
  }
  const grid=[],offsets=blocks.map(()=>0),used=blocks.map(()=>new Set());
  for(const [d,day] of days.entries()){
    const left=links.map(row=>row[d].filter(e=>!e.cap).length);
    let last=-1;
    for(const pos of day){
      const order=left.map((_,i)=>i).filter(i=>left[i]>0);
      if(!order.length)break;
      const cost=i=>100*Number(i===last)-10*left[i]+Number(used[i].has(pos%7));
      const i=order.sort((a,b)=>cost(a)-cost(b))[0];
      grid[pos]=blocks[i][offsets[i]++];used[i].add(pos%7);left[i]--;last=i;
    }
  }
  return grid;
}
if(typeof module!=='undefined')module.exports=distributeWeek;

// 시간대가 같은 동일 과목 분반은 한 자리 묶음으로 센다.
// 정원을 넘기는 임시 경로는 탐색 중에만 사용하고, 모든 제한을 지킨 결과만 반영한다.
function repair(picks,bySubject,placed,load,annual=false){
  for(const wide of (annual?[null]:[true,false])){
    const pools=[],byId=new Map(),cache=new Map();
    for(const [id,list] of bySubject){
      if(!list.length||!annual&&((list[0].times[0].end-list[0].times[0].start===4)!==wide))continue;
      const map=new Map();
      for(const x of list){
        const {block,start,end}=x.times[0], k=block+','+start+','+end;
        if(!map.has(k)){
          const item={id,block,start,end,cap:0,used:0,list:[]};
          pools.push(item);map.set(k,item);
        }
        const item=map.get(k);
        item.cap+=x.max_size??picks.size;
        item.list.push(x);
      }
      byId.set(id,[...map.values()]);
    }
    if(!annual&&![...picks].some(([no,ids])=>ids.some(id=>byId.has(id)&&!placed.get(no).has(id))))continue;
    function paths(ids){
      const key=ids.join();
      if(cache.has(key))return cache.get(key);
      const routes=[],stack=[];
      const rows=ids.map(id=>byId.get(id)).sort((a,b)=>a.length-b.length);
      let nodes=0;
      function walk(i){
        if(++nodes>8000||routes.length>=256)return;
        if(i===rows.length){routes.push(stack.slice());return}
        for(const pool of rows[i]){
          if(stack.some(x=>x.block===pool.block&&x.start<pool.end&&pool.start<x.end))continue;
          stack.push(pool);walk(i+1);stack.pop();
        }
      }
      walk(0);
      cache.set(key,routes);
      return routes;
    }
    const students=[...picks].map(([no,ids])=>({no,paths:paths(ids.filter(id=>byId.has(id)))}))
      .sort((a,b)=>a.paths.length-b.paths.length);
    if(students.some(s=>!s.paths.length))continue;
    let seed=37;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    // 정원이 꽉 찬 경우에는 남은 초과 자리만 미배정으로 남기되, 기존보다 나빠지면 폐기한다.
    let best=null,limit=students.filter(s=>picks.get(s.no).some(id=>byId.has(id)&&!placed.get(s.no).has(id))).length;
    if(annual&&limit===0)limit=1;
    if([...byId].some(([id,ps])=>ps.reduce((n,x)=>n+x.cap,0)<students.filter(s=>picks.get(s.no).includes(id)).length))continue;
    let bestSpread=Infinity;
    const ideal=new Map();
    const target=annual?Math.ceil(students.length/Math.max(...[...bySubject.values()].map(list=>list.length))):0;
    if(annual)for(const [id,items] of byId)ideal.set(id,students.filter(s=>picks.get(s.no).includes(id)).length/bySubject.get(id).length);
    for(let round=0;round<120;round++){
      for(const s of students){
        if(!annual&&round&&round%8&&!s.path.some(x=>x.used>x.cap)&&random()>.13)continue;
        if(s.path)for(const x of s.path)x.used--;
        let best=Infinity;
        for(const route of s.paths){
          let cost=random()*(round===0?.01:1);
          for(const x of route)cost+=x.used>=x.cap?1000*(x.used-x.cap+1):x.used/x.cap;
          if(annual)for(const x of route){
            const n=(x.used+0.5)/x.list.length;
            cost+=(n-ideal.get(x.id))*0.6+Math.max(0,n-target)**2;
          }
          if(cost<best){best=cost;s.path=route}
        }
        for(const x of s.path)x.used++;
      }
      const excess=pools.reduce((n,x)=>n+Math.max(0,x.used-x.cap),0);
      const spread=annual?pools.reduce((n,x)=>n+(x.used/x.list.length-ideal.get(x.id))**2,0):0;
      if(excess<limit||annual&&excess===limit&&spread<bestSpread){best=students.map(s=>s.path);limit=excess;bestSpread=spread}
      if(!excess&&(!annual||round>=14))break;
    }
    // 정원에 여유가 없을 때 한 자리의 초과를 다른 곳으로 일시적으로 넘겨 국소 해를 벗어난다.
    if(best&&limit&&limit<=8){
      for(const x of pools)x.used=0;
      students.forEach((s,i)=>{s.path=best[i];for(const x of s.path)x.used++});
      const excess=()=>pools.reduce((n,x)=>n+Math.max(0,x.used-x.cap),0);
      let current=limit;
      for(let step=0;step<8000&&limit;step++){
        const hot=students.filter(s=>s.path.some(x=>x.used>x.cap));
        const s=hot[Math.floor(random()*hot.length)];
        if(!s)break;
        const old=s.path;
        for(const x of old)x.used--;
        const next=s.paths[Math.floor(random()*s.paths.length)];
        for(const x of next)x.used++;
        const cost=excess();
        if(cost<=current||random()<Math.exp((current-cost)*4)){
          s.path=next;current=cost;
          if(cost<limit){limit=cost;best=students.map(a=>a.path)}
        }else{
          for(const x of next)x.used--;
          for(const x of old)x.used++;
        }
      }
    }
    // 서로의 분반을 동시에 바꿔야만 가능한 경우도 검사한다.
    if(best&&limit&&limit<=8){
      for(const x of pools)x.used=0;
      students.forEach((s,i)=>{s.path=best[i];for(const x of s.path)x.used++});
      let budget=120000;
      const adjust=(path,delta)=>{for(const x of path)x.used+=delta};
      const excess=()=>pools.reduce((n,x)=>n+Math.max(0,x.used-x.cap),0);
      outer:for(const s of students){
        if(!limit||budget<=0)break;
        if(!s.path.some(x=>x.used>x.cap))continue;
        adjust(s.path,-1);
        for(const t of students){
          if(t===s)continue;
          adjust(t.path,-1);
          for(const a of s.paths){
            adjust(a,1);
            if(excess()<limit)for(const b of t.paths){
              if(--budget<0)break;
              adjust(b,1);
              const next=excess();
              if(next<limit){limit=next;s.path=a;t.path=b;continue outer}
              adjust(b,-1);
            }
            adjust(a,-1);
          }
          adjust(t.path,1);
          if(budget<=0)break;
        }
        adjust(s.path,1);
      }
      best=students.map(s=>s.path);
    }
    // 포화 상태에서는 한 사람만 옮기면 다른 분반이 넘친다. 연결된 학생을 함께 옮겨 본다.
    if(best&&limit){
      for(const pool of pools)pool.used=0;
      students.forEach((s,i)=>{s.path=best[i];for(const pool of s.path)pool.used++});
      let budget=24000;
      const visiting=new Set();
      function free(pool,depth){
        if(!depth||budget<=0)return false;
        for(const s of students){
          if(visiting.has(s)||!s.path.includes(pool))continue;
          const old=s.path;
          visiting.add(s);
          for(const x of old)x.used--;
          for(const route of s.paths){
            if(--budget<0)break;
            if(route.includes(pool))continue;
            const full=route.filter(x=>!old.includes(x)&&x.used>=x.cap);
            if(full.length>1)continue;
            for(const x of route)x.used++;
            if(!full.length||free(full[0],depth-1)){
              s.path=route;
              visiting.delete(s);
              return true;
            }
            for(const x of route)x.used--;
          }
          for(const x of old)x.used++;
          visiting.delete(s);
          if(budget<=0)break;
        }
        return false;
      }
      for(let depth=1;depth<=4&&budget>0;depth++){
        for(const x of pools)while(x.used>x.cap&&free(x,depth))limit--;
      }
      limit=pools.reduce((n,x)=>n+Math.max(0,x.used-x.cap),0);
      best=students.map(s=>s.path);
    }
    if(!best)continue;
    const incomplete=new Set(students.filter(s=>picks.get(s.no).some(id=>!byId.has(id)&&!placed.get(s.no).has(id))).map(s=>s.no));
    const original=students.filter(s=>placed.get(s.no).size<picks.get(s.no).length).length;
    if(limit+incomplete.size>original)continue;
    students.forEach((s,i)=>{s.path=best[i]});
    for(const pool of pools)for(const x of pool.list)load.set(x.id,0);
    for(const s of students)for(const pool of s.path){
      const x=pool.list.filter(y=>y.max_size==null||load.get(y.id)<y.max_size)
        .sort((a,b)=>load.get(a.id)-load.get(b.id))[0];
      if(!x){placed.get(s.no).delete(pool.id);continue}
      placed.get(s.no).set(pool.id,x);
      load.set(x.id,load.get(x.id)+1);
    }
  }
}
module.exports=repair;

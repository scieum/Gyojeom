// 3교시 안에 3 / 2+1 / 1+2를 병행한다. 모든 구간은 [start,end).
const norm=s=>s.normalize('NFKC').replace(/\s+/g,'');
const slot=(block,start,end)=>({block,start,end});
const label=t=>String.fromCharCode(64+t.block)+'타임 '+(t.start+1)+(t.end>t.start+1?'~'+t.end:'')+'교시';

function recommend(groups,arts,regular,links,info,weekly,enforce,roster){
  const count=c=>groups.filter(g=>g.subjects[0].credit===c).reduce((a,g)=>a+g.min,0);
  const a=count(4), b=count(3)+1, c=count(2);
  const pe=regular.find(x=>x.credit===1&&/체육/.test(x.name));
  if(!pe||arts.length!==2||arts.some(x=>x.credit!==2)||b<2||!c||
     groups.some(g=>![2,3,4].includes(g.subjects[0].credit)))return null;
  const {classes:n,sem,cca}=info, extras=regular.filter(x=>x!==pe);
  const total=4*a+3*b+2*c, required=extras.reduce((sum,x)=>sum+(x.periods??x.credit),0);
  const budget=weekly-cca-required,group=(sem%2+1)+'학기 통합 이동반';
  const out={...info,budget,required,mobile:true,names:[group],notes:[],missing:[],rejected:[],picks:[],links};
  const fail=message=>({...out,message});
  if(!n||n%2||pe.classes!=null&&pe.classes!==n||arts.some(x=>x.explicit!=null&&x.explicit!==n/2))
    return fail('이 교차 배치에는 짝수 학급과 체육 전체, 음악·미술 각 절반의 분반이 필요해요.');
  if(links?.some(l=>l.name===group))return fail('통합 이동반과 같은 이름의 신청 그룹을 변경해 주세요.');
  if(groups.some(g=>g.min>g.subjects.length||g.credits!=null&&g.credits!==g.min*g.subjects[0].credit))
    return fail('선택 개수와 그룹 학점 합을 확인해 주세요.');
  if(total>budget)return fail('통합 이동반에 '+total+'교시가 필요해 '+(total-budget)+'교시 부족해요.');
  if(n/2>Math.min(b*2,b+c))return fail('이 구성으로는 교차 수업을 분산할 타임이 부족해요. 다른 구성을 검토해 주세요.');
  for(const x of extras)if(x.teachers!=null&&x.classes*x.credit>(weekly-cca-total)*x.teachers)
    return fail(x.name+' 교사가 통합 타임 밖에서 수업할 시간이 부족해요.');
  const id=1000000+sem*10;
  const fixed=[{...pe,id,classes:n},...arts.map((x,side)=>({...x,id:id+1+side,side,classes:n/2}))];
  const all=[...groups.flatMap(g=>g.subjects),...fixed];
  if(new Set(all.map(x=>norm(x.name))).size!==all.length)return fail('통합할 과목 이름이 겹쳐요.');
  const zero=all.find(x=>x.teachers===0);
  if(zero)return fail(zero.name+' 교사가 0명이에요.');
  if(pe.teachers!=null&&pe.teachers<2)return fail('이 구성은 체육 2분반이 동시에 열려요. 체육 교사가 2명 필요해요.');
  const layout=[...Array.from({length:a},()=>({width:4})),...Array.from({length:b},()=>({width:3,split:true,parts:[2,1]})),
    ...Array.from({length:c},()=>({width:2}))];
  const windows={2:[],3:[],4:[]},reserved=[[],[],[]],preview=[];
  const add=(credit,t,target)=>{if(target>0)windows[credit].push({t,target})};
  for(let i=1;i<=a;i++)add(4,slot(i,0,4),n);
  // 한 쌍은 음악·미술 각 한 분반. 넘치는 쌍은 별도 2교시에 예술을 듣는다.
  const overflow=Math.max(0,n/2-b);
  for(let i=0;i<b;i++){
    const block=a+i+1,first=i<n/2,last=i>=b-overflow;
    add(3,slot(block,0,3),n-(first?2:0)-(last?2:0));
    if(first)for(let j=0;j<2;j++){
      const art=slot(block,0,2),sport=slot(block,2,3);
      reserved[j+1].push(art);reserved[0].push(sport);
      preview.push({course:arts[j].name,left:label(art),right:label(sport)});
    }
    if(last){
      const elective=slot(block,1,3);
      add(2,elective,2);
      for(let j=0;j<2;j++){
        const sport=slot(block,0,1),art=slot(a+b+1+i-(b-overflow),0,2);
        reserved[j+1].push(art);reserved[0].push(sport);
        preview.push({course:arts[j].name,left:label(art)+' · 선택 '+label(elective),right:label(sport)});
      }
    }
  }
  for(let i=0;i<c;i++)add(2,slot(a+b+1+i,0,2),n-(i<overflow?2:0));
  for(const s of groups.flatMap(g=>g.subjects)){
    if(s.teachers!=null&&s.classes>windows[s.credit].length*s.teachers)
      return fail(s.name+' '+s.classes+'분반을 열기에는 이 구성의 타임 또는 교사가 부족해요.');
  }
  const studentLoad='학생 1명 기준 · 선택 '+(total-3)+' + 체육 1 + 음악 또는 미술 2 = 주 '+total+'교시';
  const m={sem,blocks:layout.length,required:fixed,sources:links?.map(l=>l.name)??[],studentLoad,
    base:enforce?n:null,mixed:{windows,reserved},specs:all.map(({name,credit,classes,teachers})=>({name,credit,classes,teachers}))};
  if(links){
    out.students=roster.length;
    out.blocked=roster.filter(s=>groups.some((g,i)=>links[i].actual.get(s.student_no)?.length!==g.min)).length;
  }
  if(all.some(x=>!x.classes||x.teachers==null))out.notes.push('미입력한 개설반수·교사 수는 검증하지 못했어요.');
  out.notes.push('음악·미술은 학번순으로 번갈아 배정하고 다음 학기에 바꿔요. 실제 교사별 시간표는 시간표 메뉴에서 확인하세요.');
  out.preview=preview;out.studentLoad=studentLoad;out.pe=pe.name;
  out.staff=fixed.map(x=>({...x,hours:x.classes*x.credit}));
  const tight=out.staff.filter(x=>x.teachers!=null).map((x,i)=>({name:x.name,ratio:x.teachers/(x.name===pe.name?2:1)}))
    .sort((a,b)=>a.ratio-b.ratio)[0];
  out.picks.push({rank:'A',method:'혼합 이동반',tight,groups:[{blocks:layout,label:JSON.stringify([m,layout])}],
    total,students:out.blocked??null,periods:weekly-cca-total,gap:{min:0,max:0,avg:0},count:0,
    reason:'3교시 타임에서 3학점 선택과 2+1 수업을 함께 열어요.'+(overflow?' 일부 분반은 체육 1+선택 2 순서로 들어요.':'')});
  out.update={group,mobile:m,pick:a+b+c+1,blocks:layout.length,layout,credits:all.map(s=>[s.name,s.credit])};
  return out;
}
// 한 분반뿐인 과목 사이의 동시 신청 인원을 먼저 줄이고, 나머지는 타임별 필요 분반 수에 맞춘다.
function place(bg,subjects,sections,picks){
  const {required,mixed,specs,base}=bg.mobile;
  const byId=new Map(subjects.map(s=>[s.id,sections.filter(x=>x.subject_id===s.id)]));
  const set=(x,t)=>{x.times=[{...t}];x.block=t.block;delete x.half};
  const co=new Map(),counts=new Map();
  for(const ids of picks.values())for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
  const pair=(a,b)=>a+':'+b;
  for(const ids of picks.values())for(const a of ids)for(const b of ids)if(a!==b)
    co.set(pair(a,b),(co.get(pair(a,b))||0)+1);
  const singles=subjects.filter(s=>byId.get(s.id).length===1);
  const weight=id=>singles.reduce((sum,s)=>sum+(co.get(pair(id,s.id))||0),0);
  const pending=[];
  for(const s of subjects){
    const fixed=required.findIndex(r=>r.id===s.id),list=byId.get(s.id);
    if(fixed>=0){
      if(list.length!==mixed.reserved[fixed].length)throw Error(s.name+' 분반 수를 확인해 주세요.');
      list.forEach((x,i)=>set(x,mixed.reserved[fixed][i]));
    }else{
      const spec=specs.find(x=>norm(x.name)===norm(s.name));
      if(!spec)throw Error(s.name+' 학점을 확인해 주세요.');
      pending.push({id:s.id,list,spec,weight:weight(s.id)});
    }
  }
  for(const [credit,windows] of Object.entries(mixed.windows)){
    const rows=pending.filter(r=>r.spec.credit===Number(credit)&&r.list.length);
    const buckets=windows.map(w=>({...w,items:[]}));
    const count=(bucket,id)=>bucket.items.filter(x=>x.subject_id===id).length;
    const capacity=new Map(rows.map(r=>[r.id,r.spec.teachers??Infinity]));
    const total=rows.reduce((a,r)=>a+r.list.length,0),target=buckets.reduce((a,w)=>a+w.target,0);
    if(base&&total<target)throw Error(credit+'학점 선택에서 기준반을 채우려면 '+(target-total)+'분반이 더 필요해요.');
    rows.sort((a,b)=>a.list.length-b.list.length||b.weight-a.weight);
    const previous=[];
    for(const {list,id,spec} of rows){
      // A/B 두 과목 중 한 과목을 전원이 고르면, 두 과목을 같은 시간대에 열 수 있다.
      const alt=previous.find(y=>!co.has(pair(id,y))&&counts.get(y)+counts.get(id)===picks.size);
      for(const x of list){
      const score=w=>{
        const conflicts=list.length===1?w.items.reduce((sum,y)=>sum+(co.get(pair(id,y.subject_id))||0),0):0;
        const partner=alt!=null&&count(w,alt)>count(w,id)?1:0;
        return conflicts*10000-partner*5+(w.items.length>=w.target?100:0)+
          count(w,id)/w.target+(w.items.length+1)/w.target;
      };
      const options=buckets.filter(w=>count(w,id)<capacity.get(id)).sort((a,b)=>score(a)-score(b));
      if(!options.length)throw Error(spec.name+' 교사 수로 모든 분반을 열 수 없어요.');
      options[0].items.push(x);
      }
      previous.push(id);
    }
    // 초과한 타임에서 부족한 타임으로 옮긴다. 직접 이동이 막히면 중간 타임을 경유한다.
    function fill(dest,visited){
      visited.add(dest);
      for(const src of buckets.slice().sort((a,b)=>(b.items.length-b.target)-(a.items.length-a.target))){
        if(visited.has(src))continue;
        const x=src.items.slice().reverse().find(x=>count(dest,x.subject_id)<capacity.get(x.subject_id)&&
          (byId.get(x.subject_id).length>1||!dest.items.some(y=>co.has(pair(x.subject_id,y.subject_id)))));
        if(!x)continue;
        if(src.items.length>src.target||fill(src,visited)){
          src.items.splice(src.items.indexOf(x),1);dest.items.push(x);return true;
        }
      }
      return false;
    }
    for(const w of buckets)while(w.items.length<w.target&&fill(w,new Set())){}
    for(const w of buckets)for(const x of w.items)set(x,w.t);
  }
}
// 배정 건수가 아니라 각 학생이 실제로 점유하는 교시를 별도로 검산한다.
function audit(bg,roster,picks,sections,assignments,subjectsList){
  const times=bg.layout.reduce((n,b)=>n+b.width,0);
  const credits=new Map(subjectsList.map(s=>[s.id,bg.mobile.specs.find(a=>norm(a.name)===norm(s.name))?.credit]));
  const subjects=new Set(credits.keys());
  const byId=new Map(sections.map(x=>[x.id,x]));
  const rows=new Map(roster.map(x=>[x.student_no,{seen:new Set(),ids:new Set(),invalid:false}]));
  const load=new Map();
  let overlaps=0,gaps=0,complete=0;
  for(const a of assignments){
    if(!subjects.has(a.subject_id))continue;
    const row=rows.get(a.student_no),x=byId.get(a.section_id);
    if(!row)continue;
    if(!x||x.subject_id!==a.subject_id||row.ids.has(a.subject_id)){row.invalid=true;continue}
    row.ids.add(a.subject_id);
    load.set(x.id,(load.get(x.id)||0)+1);
    if((x.times||[]).reduce((n,t)=>n+t.end-t.start,0)!==credits.get(a.subject_id))row.invalid=true;
    for(const t of x.times||[]){
      if(t.start<0||t.end>bg.layout[t.block-1]?.width||!bg.layout[t.block-1]||t.start>=t.end){row.invalid=true;continue}
      for(let p=t.start;p<t.end;p++){
        const k=t.block+','+p;
        if(row.seen.has(k))row.overlap=true;
        row.seen.add(k);
      }
    }
  }
  for(const [no,row] of rows){
    const requested=picks.get(no)||[];
    if(row.seen.size<times)gaps++;
    if(row.overlap)overlaps++;
    if(!row.invalid&&!row.overlap&&row.seen.size===times&&requested.length===row.ids.size&&
       requested.every(id=>row.ids.has(id)))complete++;
  }
  const over=sections.filter(x=>x.max_size!=null&&(load.get(x.id)||0)>x.max_size).length;
  const missingCaps=sections.filter(x=>x.max_size==null).length;
  return {group:bg.group,times,total:rows.size,complete,gaps,overlaps,over,missingCaps};
}
module.exports={recommend,place,audit};

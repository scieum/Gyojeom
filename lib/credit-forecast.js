// Future electives must be feasible together. Merge equivalent partial selections,
// retaining repeated course names where they can constrain a later group.
const C=require('./curriculum');
const norm=value=>String(value||'').normalize('NFKC').replace(/\s+/g,'');
const core=x=>['국어','수학','영어'].includes(C.requiredArea(x));
const semester=i=>Math.floor(i/2)+1+'학년 '+(i%2+1)+'학기';
function search(groups,base,st,year,needed){
  const areas=C.areasOf(),frequency=new Map();
  for(const g of groups)for(const s of g.subjects)frequency.set(norm(s.name),(frequency.get(norm(s.name))||0)+1);
  const repeated=new Set([...frequency].filter(([n,k])=>k>1||needed.has(n)).map(([n])=>n));
  const empty={total:0,kme:0,areas:{},chosen:[],used:[]};
  let states=[empty],steps=0;
  const signature=x=>[...areas.map(a=>Math.min(x.areas[a]||0,Math.max(0,st.required[a]-base.areas[a]))),x.total,x.kme,...x.used].join('|');
  for(const g of groups){
    let pool=new Map(states.map(s=>[signature(s),{...s,n:0,h:0}]));
    for(const sub of g.subjects){
      const name=norm(sub.name),area=C.areaOf(sub);
      for(const s of [...pool.values()]){
        if(++steps>90000)return {uncertain:'선택 조합이 많아 판정을 보류했어요. 실제 수강 과목을 더 입력해 주세요.'};
        if(s.n>=g.max||s.h+sub.credit>g.credits||s.used.includes(name))continue;
        const t={...s,n:s.n+1,h:s.h+sub.credit,total:s.total+sub.credit,kme:s.kme+(core(sub)?sub.credit:0),
          areas:{...s.areas},chosen:[...s.chosen,{sem:g.sem,group:g.name,name:sub.name,credit:sub.credit}],
          used:repeated.has(name)?[...s.used,name].sort():s.used};
        if(area)t.areas[area]=(t.areas[area]||0)+sub.credit;
        pool.set(t.n+':'+t.h+':'+signature(t),t);
      }
    }
    const valid=new Map();
    for(const s of pool.values())if(s.n>=g.min&&s.n<=g.max&&s.h===g.credits)valid.set(signature(s),s);
    states=[...valid.values()];
    if(!states.length)return {uncertain:g.name+' 선택 수와 학점을 맞추지 못했어요. 중복 이수와 개설 조건을 확인하세요.'};
  }
  function score(s){
    const total=base.total+s.total;
    const limit=C.kmeLimit(st,total,year);
    const shortage=areas.reduce((n,a)=>n+Math.max(0,st.required[a]-base.areas[a]-(s.areas[a]||0)),0);
    const missing=[...needed].filter(n=>!s.used.includes(n)).length;
    return [shortage+missing+(C.kmeApplies()?Math.max(0,base.kme+s.kme-limit):0),shortage,missing,s.kme];
  }
  let best,rank;
  for(const s of states){
    const cost=score(s);
    const i=rank&&cost.findIndex((v,j)=>v!==rank[j]);
    if(!rank||i>=0&&cost[i]<rank[i]){best=s;rank=cost}
  }
  return best;
}
function forecast(doc,cur,record,includeOptions=true){
  const plan=C.curriculumSummary(cur),st=C.standardsOf(cur),areas=C.areasOf();
  const start=(record.grade-1)*2+record.term-1,grade=Number(doc.work.grade),no=record.no;
  const zeros=()=>Object.fromEntries(areas.map(a=>[a,0]));
  const row={student_no:no,name:record.studentName,areas:zeros(),previous:zeros(),completed:zeros(),planned:zeros(),
    prior:0,total:0,kme:0,joint:0,jointKme:0,unknown:[],warnings:[],details:[],transfer:true};
  const add=(s,credit,bucket,sem,source)=>{
    const area=C.areaOf(s);
    if(!(credit>0)||!s.category){row.unknown.push(s.name);return}
    row.total+=credit;
    if(area){row.areas[area]+=credit;row[bucket][area]+=credit}
    if(core(s))row.kme+=credit;
    if(bucket==='previous')row.prior+=credit;
    if(source==='공동교육과정'){row.joint+=credit;if(core(s))row.jointKme+=credit}
    row.details.push({sem,name:s.name,category:s.category,credit,bucket,source});
  };
  const accepted=new Map(),taken=new Set(),toCheck=[],missed=[],common=new Map();
  for(const r of record.rows){
    if(r.status==='검토 중'){toCheck.push(r.subject+' 인정 여부');continue}
    if(r.status!=='인정')continue;
    const name=r.match||r.subject,k=norm(name);
    if(r.match&&!cur.subjects.some(x=>norm(x.name)===k&&x.category===r.category)){
      toCheck.push(r.subject+' 본교 인정 과목 재확인');continue;
    }
    if(cur.subjects.some(x=>norm(x.name)===k&&C.requiredArea(x)!==C.requiredArea({name,category:r.category}))){
      toCheck.push(name+' 교과군 불일치');continue;
    }
    accepted.set(k,(accepted.get(k)||0)+r.credit);taken.add(k);
    add({name,category:r.category},r.credit,'previous',2*(r.grade-1)+r.term-1,'전적교');
  }
  const counted=new Set();
  const local=(s,credit,sem,source)=>{
    const name=norm(s.name),id=JSON.stringify([sem,name]);
    if(sem<start||counted.has(id))return;
    counted.add(id);
    if(accepted.has(name)){
      row.warnings.push(semester(sem)+' '+s.name+' · 전적교와 중복 가능, 본교분 합산 제외');
      return;
    }
    taken.add(name);
    if(record.skip?.includes(id))return;
    if(sem<2*(grade-1)&&!record.done?.includes(id))toCheck.push(s.name+' 지난 학년도 이수 여부');
    add(s,credit,record.done?.includes(id)?'completed':'planned',sem,source);
  };
  const controls=[];
  function include(s,credit,sem,source){
    const id=JSON.stringify([sem,norm(s.name)]);
    if(sem>=start&&!accepted.has(norm(s.name))&&!counted.has(id))controls.push({id,name:s.name,sem,credit,source});
    local(s,credit,sem,source);
  }
  for(const s of plan.school){
    let entries=s.sems.map((n,i)=>[i,n]).filter(([,n])=>n>0);
    if(!entries.length){toCheck.push(s.name+' 개설 학기');continue}
    if(entries.length>1&&/교차/.test(s.note)&&entries.reduce((n,[,v])=>n+v,0)>s.credit){
      const choices=entries.filter(([i])=>i>=start);
      const id=i=>JSON.stringify([i,norm(s.name)]);
      const confirmed=choices.find(([i])=>record.done?.includes(id(i)));
      if(choices.length&&choices.length<entries.length&&!confirmed&&!accepted.has(norm(s.name))&&!choices.every(([i])=>record.skip?.includes(id(i)))){
        toCheck.push(s.name+' 교차 편성 · 실제 이수 학기 확인');
      }
      const pick=confirmed||choices.find(([i])=>!record.skip?.includes(id(i)))||choices[0]||entries[0];
      entries=[[pick[0],s.credit]];
    }
    if(s.type==='공통과목'){
      const k=norm(s.name);
      const a=common.get(k)||{name:s.name,past:[],future:[],credit:0};
      for(const [i,n] of entries){(i<start?a.past:a.future).push(i);a.credit+=n}
      common.set(k,a);
    }
    for(const [i,n] of entries)if(i>=start)include(s,n,i,'학교 지정');
  }
  const bySubject=new Map(doc.subject.map(s=>[s.id,s]));
  const joint=(doc.joint||[]).filter(j=>j.student_no===no);
  const jointNames=new Set(joint.map(j=>norm(j.subject)));
  const fixed=new Map(),seen=new Set();
  function pick(name,y,t,manual){
    const k=norm(name);
    if(y<record.grade||y===record.grade&&t&&t<record.term)return;
    if(y===grade&&jointNames.has(k))return;
    if(plan.school.some(x=>norm(x.name)===k))return;
    if(seen.has(y+'|'+k))return;
    const matches=plan.groups.filter(g=>g.sem!=null&&Math.floor(g.sem/2)+1===y&&(!t||g.sem%2+1===t)&&g.subjects.some(x=>norm(x.name)===k));
    const g=matches.length===1?matches[0]:null;
    const sem=g?.sem??(t?(y-1)*2+t-1:null);
    if(sem==null){toCheck.push(name+' 이수 학기');return}
    if(sem<start)return;
    const s=manual?{name,category:manual.category,credit:manual.credit}:g?.subjects.find(x=>norm(x.name)===k);
    if(!s){row.unknown.push(name);return}
    seen.add(y+'|'+k);
    if(g)fixed.set(g,[...(fixed.get(g)||[]),s]);
    include(s,s.credit,sem,manual?'수기 입력':'수강신청');
  }
  for(const e of doc.enrollment)if(e.student_no===no){
    const s=bySubject.get(e.subject_id);if(s)pick(s.name,grade,Number(s.semester)||0);
  }
  for(const m of doc.manual_credits||[])if(m.no===no&&m.studentName===record.studentName)pick(m.subject,m.grade,m.term,m);
  for(const p of doc.prior_enroll||[])for(const n of p.picks[no]||[])pick(n,p.grade,p.term);
  // Joint courses with a matching enrollment occupy its existing group slot.
  for(const j of joint){
    const n=norm(j.subject);
    if(taken.has(n)){row.warnings.push(j.subject+' · 공동교육과정 중복 확인, 추가 합산 제외');continue}
    if(!j.credit||!j.category){row.unknown.push(j.subject);continue}
    const matching=plan.groups.filter(g=>g.sem!=null&&Math.floor(g.sem/2)+1===grade&&g.subjects.some(s=>norm(s.name)===n));
    const term=Number(j.term);
    const sem=term?(grade-1)*2+term-1:matching.length===1?matching[0].sem:Math.max(start,(grade-1)*2);
    if(sem<start)continue;
    if(matching.length===1&&doc.enrollment.some(e=>e.student_no===no&&norm(bySubject.get(e.subject_id)?.name)===n)){
      const g=matching[0];
      fixed.set(g,[...(fixed.get(g)||[]),g.subjects.find(s=>norm(s.name)===n)]);
    }
    const source='공동교육과정';
    include({name:j.subject,category:j.category},j.credit,sem,source);
    if(!term&&matching.length!==1){
      row.warnings.push(j.subject+' · 공동교육과정 학기가 없어 해당 학년 첫 재학 학기로 표시');
    }
  }
  if(!includeOptions)return row;
  const groups=[];
  for(const g of plan.groups){
    if(g.sem==null){toCheck.push(g.name+' 개설 학기');continue}
    if(g.sem<start)continue;
    const pinned=fixed.get(g)||[],used=pinned.reduce((n,s)=>n+s.credit,0);
    const credits=g.credits-used,min=Math.max(0,g.min-pinned.length),max=g.max-pinned.length;
    if(![g.credits,g.min,g.max].every(Number.isInteger)||credits<0||max<0||!credits&&min>0){
      toCheck.push(g.name+' 선택 조건');continue;
    }
    if(!credits)continue;
    if(g.sem<2*(grade-1)){toCheck.push(g.name+' 지난 학년도 이수 내역');continue}
    const subjects=g.subjects.filter(x=>!taken.has(norm(x.name))&&x.credit>0&&x.classes!==0);
    groups.push({...g,credits,min,max,subjects});
  }
  const needed=new Set();
  for(const [k,a] of common){
    const prior=accepted.get(k)||0;
    const future=row.details.filter(r=>r.bucket!=='previous'&&norm(r.name)===k).reduce((n,r)=>n+r.credit,0);
    if(prior&&prior<a.credit)toCheck.push(a.name+' 인정 학점 차이 ('+prior+' / '+a.credit+')');
    if(prior+future>=a.credit)continue;
    const later=groups.filter(g=>g.subjects.some(s=>norm(s.name)===k));
    missed.push({...a,later:later.map(g=>g.sem),remaining:a.credit-future-prior});
    needed.add(k);
  }
  const result=search(groups,row,st,plan.entryYear,needed);
  if(result.uncertain)toCheck.push(result.uncertain);
  const selected=result.chosen||[],finalTotal=row.total+(result.total||0);
  const finalKme=row.kme+(result.kme||0);
  const limit=C.kmeApplies()?C.kmeLimit(st,finalTotal,plan.entryYear):null;
  const cca=record.cca+plan.ccaTotals.slice(start).reduce((a,b)=>a+b,0);
  const breakdown=areas.map(a=>{
    const required=st.required[a],earned=row.previous[a]+row.completed[a],planned=row.planned[a],option=result.areas?.[a]||0;
    return {area:a,required,earned,planned,option,now:Math.max(0,required-earned),gap:Math.max(0,required-earned-planned-option)};
  });
  const unmet=missed.filter(m=>!selected.some(s=>norm(s.name)===norm(m.name)&&s.credit>=m.remaining));
  const missing=Math.max(0,st.subject-finalTotal),ccaGap=Math.max(0,st.cca-cca),totalGap=Math.max(0,st.total-finalTotal-cca);
  if(plan.entryYear<2025||record.curriculum!=='2022 개정')toCheck.push('적용 교육과정과 과목 인정 기준 확인');
  if(!plan.school.some(s=>s.type==='공통과목'))toCheck.push('본교 공통과목 편제 확인');
  if(st.kind==='특성화고'||st.kind==='특목고')toCheck.push('전문 교과·전공 필수 조건 별도 확인');
  const uncertain=[...new Set([...toCheck,...row.unknown.map(n=>n+' 학점 확인')])];
  const requiredPossible=uncertain.length?null:!(unmet.length||breakdown.some(x=>x.gap));
  const possible=requiredPossible==null?null:requiredPossible&&!(missing||ccaGap||totalGap||limit!=null&&finalKme>limit);
  row.forecast={controls,missed,selected,breakdown,finalTotal,finalKme,limit,cca,missing,ccaGap,totalGap,possible,requiredPossible,uncertain,required:st.subject,ccaRequired:st.cca};
  return row;
}
module.exports={forecast,semester,norm};

const { check, pad } = require('./ranking');
const considerations = require('./considerations');

function roster(doc, result) {
  const canonical=no=>/^\d{4}$/.test(no)?no[0]+'0'+no.slice(1):no;
  const oldNos=new Map(doc.student.map(s=>[s.student_no,s.prev_no||s.student_no]));
  const aliases=new Map(doc.student.map(s=>[canonical(oldNos.get(s.student_no)),oldNos.get(s.student_no)]));
  check(aliases.size===doc.student.length,'수강신청에 같은 학생을 가리키는 중복 학번이 있어요.');
  const people = new Map(result.students.map(s=>{
    const no=aliases.get(s.no)??s.no;
    return [no,{...s,no,only:'성적만',choices:[]}];
  }));
  const subjects = doc.subject.map(s=>({ ...s, key:s.group+' · '+s.name, count:0, sum:0, graded:0 }));
  const seen = new Set();
  for (const s of doc.student) {
    const no = oldNos.get(s.student_no);
    check(!seen.has(no),'수강신청에 중복 학번이 있어요.');
    seen.add(no);
    const old = people.get(no);
    people.set(no, { ...old, no, name:s.name, gender:s.gender?.[0], choices:[], marks:old?.marks??[],
      only:!old?'신청만':old.name!==s.name?'이름 불일치':'' });
  }
  const byId = new Map(subjects.map(s=>[s.id,s]));
  for (const e of doc.enrollment) {
    const s=people.get(oldNos.get(e.student_no)), sub=byId.get(e.subject_id);
    check(s && sub,'수강신청 명단과 과목을 다시 확인해 주세요.');
    s.choices.push(sub.key);
    sub.count++;
    if (s.grade != null) { sub.sum+=s.grade; sub.graded++; }
  }
  const list=[...people.values()];
  for (const s of list) {
    const picked=subjects.filter(c=>s.choices.includes(c.key));
    s.science=picked.filter(c=>/^(물리학?|화학|생명과학|지구과학)\s*(Ⅱ|II|2)$/.test(c.name) &&
      !picked.some(p=>p.name.replace(/\s*(Ⅰ|I|1)$/,'')===c.name.replace(/\s*(Ⅱ|II|2)$/,'') && p.semester<c.semester)).map(c=>c.name);
  }
  return { list, subjects };
}

function constraints({list,subjects}, rules, pins={}) {
  const {count=3, limits={}, whole=[]}=rules;
  const {hard:pairs,groups}=considerations.expand(rules,list);
  check(Number.isInteger(count)&&count>=1&&count<=99,'반 수는 1~99로 넣어 주세요.');
  const classes=Array.from({length:count},(_,i)=>i+1);
  for (const [key,rooms] of Object.entries(limits)) {
    check(['남','여',...subjects.map(c=>c.key)].includes(key) && rooms.every(n=>classes.includes(n)), '가능 반이나 변경된 과목을 확인해 주세요.');
  }
  for (const s of list) {
    // 통반(whole): 그 과목의 가능 반에는 그 과목을 고른 학생만 간다 (사용자 2026-12-31)
    s.allowed=classes.filter(n=>[s.gender,...s.choices].every(k=>!limits[k]?.length || limits[k].includes(n)) &&
      whole.every(k=>!limits[k]?.includes(n) || s.choices.includes(k)));
    s.pinned=Object.hasOwn(pins,s.no);
    if(s.pinned){
      check(s.allowed.includes(pins[s.no]),s.no+' 학생의 고정 반과 배정 조건이 맞지 않아요. 고정을 먼저 해제해 주세요.');
      s.allowed=[pins[s.no]];
    }
    s.separate=[];
  }
  for (const pair of pairs) {
    const [a,b]=pair.map(no=>list.find(s=>s.no===no));
    check(pair.length===2 && a && b && a!==b,'분리할 서로 다른 두 학번을 한 줄에 적어 주세요.');
    check(!a.pinned||!b.pinned||pins[a.no]!==pins[b.no],'분리 대상이 같은 반에 고정돼 있어요.');
    a.separate.push(b.no);
    b.separate.push(a.no);
  }
  // 반마다 고르게: 운동부, 이름이 같은 학생(동명이인·이름 같음). 한 반에 ⌈인원÷반 수⌉명까지 (사용자 2026-12-30)
  const named=new Map();
  for (const s of list) { const key=board.given(s.name)||s.name.trim(); named.set(key,[...(named.get(key)??[]),s.no]); }
  const byNo=new Map(list.map(s=>[s.no,s]));
  for (const s of list) s.spread=[];
  for (const g of [...groups,...[...named.values()].filter(g=>g.length>1)]) {
    const cap=Math.ceil(g.length/classes.length);
    for (const no of g) byNo.get(no)?.spread.push({others:g.filter(x=>x!==no),cap});
  }
  return classes;
}

// 통반 안 찾기 (피그마 608:24636). 학년 전체가 듣는 과목은 빼고(어느 반이든 통반), 신청 인원이 반 몇 개에 맞는 과목을
// 겹치는 학생 없이 묶는다. 남은 학생도 남은 반에 맞아야 한다. 한 반에는 과목 하나만 통반으로 한다.
// shortcut: 조합은 3000개까지만 본다. 과목이 아주 많은 학교에서 좋은 안을 놓치면 늘린다.
function wholeCases(list,subjects,count) {
  const total=list.length;
  if(!total||!Number.isInteger(count)||count<1)return {cases:[],everyone:[]};
  const avg=total/count, tol=Math.max(2,Math.round(avg*0.15));
  const ok=(n,k)=>k>=1&&n>=k&&Math.ceil(n/k)-avg<=tol&&avg-Math.floor(n/k)<=tol;
  const takers=new Map(subjects.map(c=>[c.key,new Set(list.filter(s=>s.choices.includes(c.key)).map(s=>s.no))]));
  const everyone=subjects.filter(c=>takers.get(c.key).size===total).map(c=>c.name);
  const pool=subjects.map(c=>({key:c.key,name:c.name,n:takers.get(c.key).size,k:Math.round(takers.get(c.key).size/avg)}))
    .filter(c=>c.n<total&&ok(c.n,c.k)).sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'ko'));
  const apart=(a,b)=>![...takers.get(a.key)].some(no=>takers.get(b.key).has(no));
  const sizes=(n,k)=>Array.from({length:k},(_,i)=>Math.floor(n/k)+(i<n%k?1:0));
  const cases=[]; let steps=0;
  const visit=(start,picked,rooms,covered)=>{
    if(++steps>3000)return;
    const rest=total-covered, left=count-rooms;
    if(picked.length&&(left?ok(rest,left):!rest)){
      let r=0;
      const all=[...picked.flatMap(c=>sizes(c.n,c.k)),...sizes(rest,left)];
      cases.push({covered,min:Math.min(...all),max:Math.max(...all),
        subjects:picked.map(c=>({key:c.key,name:c.name,n:c.n,rooms:Array.from({length:c.k},()=>++r)}))});
    }
    for(let i=start;i<pool.length;i++){
      const c=pool[i];
      if(rooms+c.k<=count&&picked.every(p=>apart(p,c)))visit(i+1,[...picked,c],rooms+c.k,covered+c.n);
    }
  };
  visit(0,[],0,0);
  cases.sort((a,b)=>b.covered-a.covered||(a.max-a.min)-(b.max-b.min));
  return {cases:cases.slice(0,5),everyone};
}

function canPlace(s,n,plan) {
  return board.valid(s,n,plan);
}

function assign(list,classes) {
  const plan={};
  const members=n=>list.filter(s=>plan[s.no]===n);
  const tied=s=>s.separate.length+s.spread.length;
  const sorted=[...list].sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||a.allowed.length-b.allowed.length || tied(b)-tied(a) ||
    (a.grade??10)-(b.grade??10) || a.no.localeCompare(b.no));
  const rooms=classes.map(n=>({n,size:0,score:0,male:0,female:0}));
  for (const s of sorted) {
    const gender=s.gender==='남'?'male':'female';
    const room=rooms.filter(r=>canPlace(s,r.n,plan)).sort((a,b)=>a.size-b.size ||
      a[gender]-b[gender] || a.score-b.score)[0];
    if (!room) continue;
    plan[s.no]=room.n;
    room.size++;
    room.score+=s.grade==null?0:10-s.grade;
    if (s.gender) room[gender]++;
  }
  // 한 명을 옮겨 인원 차가 줄어드는 경우에만 반복한다.
  for (;;) {
    let moved=false;
    rooms.sort((a,b)=>a.size-b.size);
    for (const big of [...rooms].reverse()) {
      const candidate=members(big.n).find(s=>rooms.some(r=>big.size-r.size>=2 && canPlace(s,r.n,plan)));
      if (!candidate) continue;
      const small=rooms.find(r=>big.size-r.size>=2 && canPlace(candidate,r.n,plan));
      plan[candidate.no]=small.n;
      small.size++;
      big.size--;
      moved=true;
      break;
    }
    if (!moved) return plan;
  }
}

// 맞바꾼 뒤의 반(room)으로 가능 반·분리·반마다 고르게 조건을 본다 (board.valid와 같은 규칙)
function fits(s,n,room) {
  return s.allowed.includes(n) && !s.separate.some(no=>room(no)===n) && (s.spread??[]).every(g=>g.others.filter(no=>room(no)===n).length<g.cap);
}

// 같은 성별끼리 바꿔 학급별 평균의 차이를 줄인다.
// 두 명 모두 이동할 수 있고 등급이 있는 경우에만 바꿔 인원과 산출 인원을 보존한다.
function improveGrades(list, plan) {
  const groups=new Map();
  const graded=list.filter(s=>plan[s.no] && Number.isFinite(s.grade));
  for (const s of graded) {
    const room=plan[s.no];
    if (!groups.has(room)) groups.set(room,{sum:0,count:0});
    const group=groups.get(room);
    group.sum+=s.grade;
    group.count++;
  }
  // 최선의 교환을 한 번씩 적용한다. 촘촘한 소수점 차이로 계산이 길어지지 않게 제한한다.
  for (let round=0;round<Math.min(graded.length,100);round++) {
    let best, gain=1e-8;
    for (let i=0;i<graded.length;i++) {
      const a=graded[i], x=plan[a.no], first=groups.get(x);
      for (let j=i+1;j<graded.length;j++) {
        const b=graded[j], y=plan[b.no];
        if (x===y || a.gender!==b.gender || a.grade===b.grade) continue;
        const second=groups.get(y);
        const diff=a.grade-b.grade;
        // 교환 전후의 인원 가중 제곱합 차이
        const delta=2*diff*(first.sum/first.count-second.sum/second.count)
          -diff*diff*(1/first.count+1/second.count);
        if (delta<=gain) continue;
        const room=no=>no===a.no?y:no===b.no?x:plan[no];
        if (!fits(a,y,room) || !fits(b,x,room)) continue;
        gain=delta;
        best={a,b,x,y,diff};
      }
    }
    if (!best) break;
    const {a,b,x,y,diff}=best;
    plan[a.no]=y;
    plan[b.no]=x;
    groups.get(x).sum-=diff;
    groups.get(y).sum+=diff;
  }
}

function roomSummary(list,classes) {
  const rooms=classes.map(room=>{
    const group=list.filter(s=>s.room===room);
    const graded=group.filter(s=>Number.isFinite(s.grade));
    const male=group.filter(s=>s.gender==='남').length;
    const female=group.filter(s=>s.gender==='여').length;
    return {room,total:group.length,male,female,unknown:group.length-male-female,
      graded:graded.length,average:graded.length?graded.reduce((n,s)=>n+s.grade,0)/graded.length:null};
  });
  const means=rooms.map(r=>r.average).filter(Number.isFinite);
  return {rooms,spread:means.length>1?Math.max(...means)-Math.min(...means):null,
    unassigned:list.filter(s=>!s.room).length,violations:list.filter(s=>s.room&&s.problem).length};
}

function balance(list, plan) {
  // 남학생 수 차이가 줄고 두 학생 모두 조건을 지키는 경우만 맞바꾼다.
  const male={};
  for (const s of list) if (s.gender==='남' && plan[s.no]) male[plan[s.no]]=(male[plan[s.no]]??0)+1;
  for (const a of list.filter(s=>s.gender==='남')) {
    const x=plan[a.no];
    if (!x) continue;
    for (const b of list.filter(s=>s.gender==='여').sort((b,c)=>Math.abs(b.grade-a.grade)-Math.abs(c.grade-a.grade))) {
      const y=plan[b.no];
      if (!y || male[x]-(male[y]??0)<2) continue;
      const next={...plan,[a.no]:y,[b.no]:x};
      if (canPlace(a,y,next)&&canPlace(b,x,next)) {
        Object.assign(plan,next);
        male[x]--;
        male[y]=(male[y]??0)+1;
        break;
      }
    }
  }
}

function rowsFor(doc,list,digits) {
  check(list.length && list.every(s=>!s.problem && s.only!=='이름 불일치' && /^\d{4,5}$/.test(s.no) && +s.no[0]+1===doc.work.grade),
    '학번·이름과 배정 조건을 먼저 확인해 주세요.');
  const counts={};
  return [...list].sort((a,b)=>a.room-b.room || a.name.localeCompare(b.name,'ko') || a.no.localeCompare(b.no)).map(s=>{
    const num=counts[s.room]=(counts[s.room]??0)+1;
    check(num<=99,'한 반에 99명까지만 번호를 붙일 수 있어요.');
    check(digits!==4||s.room<=9,'4자리 학번은 9반까지만 만들 수 있어요. 5자리로 바꿔 주세요.');
    return {prev_no:s.no,name:s.name,new_class:s.room,new_number:num,new_student_no:require('./student-ids').numberFor(doc.work.grade,s.room,num,s.no,digits)};
  });
}

// 진급번호를 붙일 수 없는 이유 (진급자료 탭에 학생 수와 예시를 보여 준다). rowsFor와 같은 조건
function blockers(doc,list,warning) {
  const grade=Number(doc.work.grade),out=[];
  const add=(label,hit,go,extra={})=>{const s=list.filter(hit);if(s.length)out.push({label,count:s.length,names:s.slice(0,3).map(x=>x.name+' '+x.no),go,...extra})};
  if(warning)out.push({label:'배정 조건을 다시 확인해 주세요. '+warning,count:0,names:[],go:'#/promote/rules'});
  add('반을 정하지 않은 학생',s=>!s.room,'#/promote');
  if(!warning)add('배정 조건에 맞지 않는 학생',s=>s.room&&s.problem,'#/promote');
  add('성적과 수강신청의 이름이 다른 학생',s=>s.only==='이름 불일치','#/promote/scores',{level:'warn'});
  add('구학번이 4~5자리 숫자가 아닌 학생',s=>!/^\d{4,5}$/.test(s.no),'#/promote/scores');
  add(`구학번 학년이 ${grade-1}학년이 아닌 학생`,s=>/^\d{4,5}$/.test(s.no)&&+s.no[0]+1!==grade,'#/promote/scores',{note:`작업은 ${grade}학년이라 ${grade-1}학년 학번(${grade-1}○○○○)이어야 해요`});
  return out;
}

function promoteBook(rows) {
  const wb=new (require('exceljs').Workbook)();
  const ws=wb.addWorksheet('진급자료');
  ws.getRow(2).values=['','진급자료','리로스쿨-진급자료양식'];
  ws.getRow(4).values=['','학년','반','번호','이름','진급학년','진급반','진급번호','','이전학번','이름','진급학번'];
  for (const r of rows) ws.addRow(['',+r.prev_no[0],+r.prev_no.slice(1,-2),+r.prev_no.slice(-2),r.name,+r.new_student_no[0],r.new_class,r.new_number,'',r.prev_no,r.name,r.new_student_no]);
  for(const col of ['J','L'])ws.getColumn(col).numFmt='@';
  ws.getRow(4).font={bold:true};
  ws.views=[{state:'frozen',ySplit:4}];
  ws.columns.forEach(c=>{ c.width=16; });
  return wb;
}

// 반 배정 엑셀 (피그마 621:24695): 화면처럼 반마다 등급 순, 미배정은 맨 뒤. 둘째 시트는 반별 인원·남녀·평균 등급
function boardBook(list,classes) {
  const wb=new (require('exceljs').Workbook)();
  const ws=wb.addWorksheet('반 배정');
  ws.addRow(['진급반','구학번','이름','성별','평균 등급']);
  const order=[...list].sort((a,b)=>(a.room||Infinity)-(b.room||Infinity)||(a.grade??10)-(b.grade??10)||a.name.localeCompare(b.name,'ko'));
  for(const s of order)ws.addRow([s.room?s.room+'반':'미배정',s.no,s.name,s.gender??'',Number.isFinite(s.grade)?Number(s.grade.toFixed(2)):'']);
  const sum=wb.addWorksheet('반별 요약');
  sum.addRow(['반','인원','남','여','평균 등급']);
  for(const r of roomSummary(list,classes).rooms)sum.addRow([r.room+'반',r.total,r.male,r.female,r.average==null?'':Number(r.average.toFixed(2))]);
  for(const sheet of [ws,sum]){sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];sheet.columns.forEach(c=>{c.width=12;});}
  ws.getColumn(2).numFmt='@';
  return wb;
}

function report(s) {
  const avg=marks=>require('./ranking').weighted(marks,'grade');
  const groups=['국어','수학','영어','사회','과학','기타'];
  const groupOf=r=>groups.slice(0,5).find(g=>r.group.startsWith(g))??'기타';
  const terms=[...new Set(s.marks.map(r=>r.year+'-'+r.term))].sort();
  return { groups:groups.map(g=>[g,avg(s.marks.filter(r=>groupOf(r)===g))]),
    terms:terms.map(t=>[t,avg(s.marks.filter(r=>r.year+'-'+r.term===t))]) };
}

const board=require('../src/promotion-board');

// 같은 자료에서 여러 배정 후보를 만든 뒤 각 기준에 가장 잘 맞는 후보를 고른다.
// tell({step, sizes})는 자동 배정 중 화면(161:9593)에 단계와 반별 인원을 보낸다
// 같은 반 이름 중복(동명이인·이름 같음)을 성별이 같고 등급이 가까운 학생과 맞바꿔 푼다.
// 가능 반·분리·고정·희망 쌍과 새 중복 검사는 반 배정 화면과 같은 board.change가 한다.
// shortcut: 등급이 없는 학생이나 등급 차가 0.5를 넘는 경우는 그대로 둔다. 그런 학교가 생기면 한 명 이동도 검토한다.
function splitNames(view,plan) {
  for (let round=0;round<view.list.length;round++) {
    let swapped=false;
    for (const [x,y] of board.summary(view,plan).matches) {
      for (const no of [x,y]) {
        const a=view.list.find(s=>s.no===no);
        const gap=b=>Math.abs(b.grade-a.grade);
        const others=view.list.filter(b=>b.gender===a.gender&&plan[b.no]&&plan[b.no]!==plan[no]&&Number.isFinite(b.grade)).sort((b,c)=>gap(b)-gap(c));
        for (const b of others) {
          const threshold=board.thresholds.find(t=>gap(b)<=t+1e-9);
          if (threshold==null) break;
          const next=board.change(view,plan,{no,other:b.no,threshold});
          if (next) { Object.assign(plan,next); swapped=true; break; }
        }
        if (swapped) break;
      }
      if (swapped) break;
    }
    if (!swapped) return;
  }
}

function compare(doc,result,state,rules,current=false,tell=()=>{}) {
  const data=roster(doc,result);
  const {list}=data;
  check(list.length,'먼저 성적이나 수강신청을 올려 주세요.');
  check(!list.some(s=>s.only==='이름 불일치'),'이름 불일치를 먼저 해결해 주세요.');
  const classes=constraints(data,rules,state.pins);
  const {hard,soft}=considerations.expand(rules,list);
  const athletes=new Set((rules.sports||[]).map(row=>row[0]));
  const view={grade:doc.work.grade,classes,soft,hard:hard.length,list:list.map(s=>({
    no:s.no,name:s.name,gender:s.gender,grade:s.grade,allowed:s.allowed,separate:s.separate,spread:s.spread,
    pinned:s.pinned,sport:athletes.has(s.no),given:board.given(s.name),choices:s.choices
  }))};
  const token=require('node:crypto').createHash('sha256').update(JSON.stringify([view,state.plan,state.rules,rules,current])).digest('hex');
  if(current)return {...view,token,plans:[{rank:'현재',title:'현재 배정',plan:state.plan||{}}]};
  const pool=[];
  const add=plan=>{splitNames(view,plan);pool.push({plan:{...plan},stats:board.summary(view,plan)})};
  const counts=plan=>classes.map(n=>list.filter(s=>plan[s.no]===n).length);
  tell({step:0,sizes:classes.map(()=>0),total:list.length});
  for(const order of [classes,[...classes].reverse()]){
    const plan=assign(list,order);
    if(order===classes)tell({step:1,sizes:counts(plan),total:list.length});
    balance(list,plan);
    add(plan);
    improveGrades(list,plan);
    if(order===classes)tell({step:2,sizes:counts(plan),total:list.length});
    add(plan);
    considerations.prefer(list,plan,soft,canPlace);
    if(order===classes)tell({step:3,sizes:counts(plan),total:list.length});
    add(plan);
    // 맞교환으로 모으지 못한 경우에는 한 명 이동도 검토한다.
    const sizes=classes.map(n=>list.filter(s=>plan[s.no]===n).length);
    const limit=Math.max(...sizes,Math.ceil(list.length/classes.length)+1);
    for(const [a,b] of soft){
      if(!plan[a]||!plan[b]||plan[a]===plan[b])continue;
      for(const [x,y] of [[a,b],[b,a]]){
        const from=plan[x],to=plan[y];
        if(sizes[from-1]<=1||sizes[to-1]>=limit)continue;
        const next=board.change(view,plan,{no:x,room:to});
        if(!next)continue;
        const met=p=>soft.reduce((n,[u,v])=>n+Number(!!p[u]&&p[u]===p[v]),0);
        if(met(next)<=met(plan))continue;
        plan[x]=to;sizes[from-1]--;sizes[to-1]++;break;
      }
    }
    add(plan);
  }
  const compareBy=(a,b,rank)=>{
    const keys=s=>{
      const spread=s.spread??Infinity;
      // 필수 조건 다음으로 같은 반 이름 중복이 적은 안을 고른다 (사용자 2026-12-30)
      const common=[s.missing.length+s.violations,s.rooms.filter(r=>!r.total).length,s.matches.length];
      const priority=rank==='A'?[spread,s.sizes,-s.met,s.genderGap]:
        rank==='B'?[s.sizes,s.genderGap,-s.met,spread]:[-s.met,s.sizes,s.genderGap,spread];
      return [...common,...priority];
    };
    const x=keys(a.stats),y=keys(b.stats);
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
    return 0;
  };
  const plans=['성적 균형','인원 균형','같은 반 희망 우선'].map((title,i)=>{
    const rank='ABC'[i];
    const best=pool.slice().sort((a,b)=>compareBy(a,b,rank))[0];
    return {rank,title,plan:best.plan};
  });
  return {...view,token,plans};
}

function promotion(doc,result,state,action,payload,tell) {
  if(action==='compare')return compare(doc,result,state,payload.rules,payload.current,tell);
  if(action==='choose'){
    const view=compare(doc,result,state,payload.rules,payload.current);
    check(view.token===payload.token,'학생 자료나 배정 조건이 바뀌었어요. 비교 화면을 다시 열어 주세요.');
    let plan=view.plans.find(p=>p.rank===payload.rank)?.plan;
    check(plan,'배정안을 다시 선택해 주세요.');
    for(const edit of payload.edits){
      plan=board.change(view,plan,edit);
      check(plan,'등급 차이, 이름 중복 또는 필수 조건과 동일반 희망을 확인해 주세요.');
    }
    const stats=board.summary(view,plan);
    check(!stats.missing.length&&!stats.violations,'미배정과 조건 위반을 먼저 해결해 주세요.');
    state.rules=payload.rules;
    state.plan=plan;
  }
  if(action==='pin'){
    const room=state.plan?.[payload.no];
    check(room,'배정된 학생만 고정할 수 있어요.');
    state.pins??={};
    if(payload.lock)state.pins[payload.no]=room;
    else delete state.pins[payload.no];
  }
  const data=roster(doc,result);
  const { list, subjects }=data;
  if (action==='rules' || action==='assign') state.rules=payload;
  // 신학번 자리수 (사용자 2026-12-31, 피그마 636:25063)
  if (action==='digits') {
    check([4,5].includes(payload?.digits),'학번 자리수를 다시 골라 주세요.');
    check(payload.digits===5||Object.values(state.plan??{}).every(r=>r<=9),'4자리 학번은 9반까지만 만들 수 있어요.');
    state.digits=payload.digits;
  }
  const rules=state.rules??{count:3,limits:{},pairs:[]};
  let classes=[], warning='';
  try { classes=constraints(data,rules,state.pins); }
  catch (err) {
    if (['rules','assign','choose'].includes(action)) throw err;
    warning=err.message;
  }
  const basis=JSON.stringify(list.map(s=>[s.no,s.name,s.gender,s.choices,s.grade,s.z]));
  if(action==='choose')state.basis=basis;
  if (action==='assign') {
    state.basis=basis;
    check(list.length,'먼저 성적이나 수강신청을 올려 주세요.');
    check(!list.some(s=>s.only==='이름 불일치'),'이름 불일치를 먼저 해결해 주세요.');
    state.plan=assign(list,classes);
    balance(list,state.plan);
    improveGrades(list,state.plan);
  }
  // 남녀 고르게 나누기를 되돌린다. 조건에 안 맞으면 아래 점검에서 조건 위반으로 보인다
  if (action==='restore') { check(payload?.plan&&typeof payload.plan==='object','되돌릴 배정이 없어요.'); state.plan={...payload.plan}; }
  const plan=state.plan??{};
  if (action==='move') {
    check(!warning,'배정 조건을 먼저 확인해 주세요.');
    const {soft}=considerations.expand(rules,list);
    const view={classes,soft,list:list.map(s=>({...s,given:board.given(s.name)}))};
    const next=board.change(view,plan,{no:payload.no,room:payload.room});
    check(next,'가능 반, 분리·고정 조건, 이름 중복과 이미 반영한 동일반 희망을 확인해 주세요.');
    Object.assign(plan,next);
    state.plan=plan;
  }
  if (action==='balance' && !warning) {
    balance(list,plan);
    improveGrades(list,plan);
  }
  const soft=warning?[]:considerations.expand(rules,list).soft;
  if(action==='assign'||action==='balance')considerations.prefer(list,plan,soft,canPlace);
  const unmet=soft.filter(([a,b])=>!plan[a]||plan[a]!==plan[b]);
  for (const s of list) {
    s.report=report(s);
    s.sameName=list.some(p=>p.no!==s.no && p.name===s.name);
    s.room=plan[s.no];
    s.problem=!s.room?'미배정':warning||!canPlace(s,s.room,plan)?'조건 위반':'';
  }
  if (action==='apply') {
    check(!warning,'조건을 다시 확인해 주세요.');
    require('./promote').applyPromote(doc,rowsFor(doc,list,state.digits),'교점 진급반');
  }
  const review=state.basis && state.basis!==basis;
  if (action==='apply') state.basis=basis;
  let numbers=null,blocked=[]; // 진급자료 탭: 반·이름순 진급번호. 붙일 수 없으면 이유(blocked)를 보여 준다
  if (list.some(s=>s.room)) {
    blocked=blockers(doc,list,warning);
    if (!blocked.length) try { numbers=rowsFor(doc,list,state.digits); } catch (e) { blocked=[{label:e.message,count:0,names:[]}]; }
  }
  return { unmet, preferred:soft.length, soft, numbers, digits:state.digits??(list[0]?.no.length===4?4:5), whole:wholeCases(list,subjects,rules.count), blocked, summary:roomSummary(list,classes), review:review && action!=='apply', applied:!warning && list.every(s=>!s.problem && s.only!=='이름 불일치') && doc.work.promote_file==='교점 진급반' && list.length===doc.promote_row?.length &&
      !review && !!numbers && numbers.every(s=>doc.promote_row.some(r=>r.prev_no===s.prev_no && r.name===s.name && r.new_class===s.new_class && r.new_number===s.new_number && r.new_student_no===s.new_student_no)), ...result, list, subjects, rules, classes, warning };
}
module.exports={ roster, constraints, assign, wholeCases, boardBook, promotion, rowsFor, blockers, promoteBook, report };

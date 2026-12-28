const { check, pad } = require('./ranking');

function roster(doc, result) {
  const people = new Map(result.students.map(s=>[s.no,{...s, only:'성적만', choices:[]}]));
  const subjects = doc.subject.map(s=>({ ...s, key:s.group+' · '+s.name, count:0, sum:0, graded:0 }));
  const seen = new Set();
  for (const s of doc.student) {
    const no = s.student_no;
    check(!seen.has(no),'수강신청에 중복 학번이 있어요.');
    seen.add(no);
    const old = people.get(no);
    people.set(no, { ...old, no, name:s.name, gender:s.gender?.[0], choices:[], marks:old?.marks??[],
      only:!old?'신청만':old.name!==s.name?'이름 불일치':'' });
  }
  const byId = new Map(subjects.map(s=>[s.id,s]));
  for (const e of doc.enrollment) {
    const s=people.get(e.student_no), sub=byId.get(e.subject_id);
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

function constraints({list,subjects}, {count=3, limits={}, pairs=[]}) {
  check(Number.isInteger(count)&&count>=1&&count<=99,'반 수는 1~99로 넣어 주세요.');
  const classes=Array.from({length:count},(_,i)=>i+1);
  for (const [key,rooms] of Object.entries(limits)) {
    check(['남','여',...subjects.map(c=>c.key)].includes(key) && rooms.every(n=>classes.includes(n)), '가능 반이나 변경된 과목을 확인해 주세요.');
  }
  for (const s of list) {
    s.allowed=classes.filter(n=>[s.gender,...s.choices].every(k=>!limits[k]?.length || limits[k].includes(n)));
    s.separate=[];
  }
  for (const pair of pairs) {
    const [a,b]=pair.map(no=>list.find(s=>s.no===no));
    check(pair.length===2 && a && b && a!==b,'분리할 서로 다른 두 학번을 한 줄에 적어 주세요.');
    a.separate.push(b.no);
    b.separate.push(a.no);
  }
  return classes;
}

function canPlace(s,n,plan) {
  return s.allowed.includes(n) && !s.separate.some(no=>plan[no]===n);
}

function assign(list,classes) {
  const plan={};
  const members=n=>list.filter(s=>plan[s.no]===n);
  const sorted=[...list].sort((a,b)=>a.allowed.length-b.allowed.length || b.separate.length-a.separate.length ||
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

function promotion(doc,result,state,action,payload) {
  const data=roster(doc,result);
  const { list, subjects }=data;
  if (action==='rules' || action==='assign') state.rules=payload;
  const rules=state.rules??{count:3,limits:{},pairs:[]};
  let classes=[], warning='';
  try { classes=constraints(data,rules); }
  catch (err) {
    if (['rules','assign'].includes(action)) throw err;
    warning=err.message;
  }
  if (action==='assign') {
    check(list.length,'먼저 성적이나 수강신청을 올려 주세요.');
    check(!list.some(s=>s.only==='이름 불일치'),'이름 불일치를 먼저 해결해 주세요.');
    state.plan=assign(list,classes);
  }
  const plan=state.plan??{};
  for (const s of list) {
    s.room=plan[s.no];
    s.problem=!s.room?'미배정':!canPlace(s,s.room,plan)?'조건 위반':'';
  }
  return { ...result, list, subjects, rules, classes, warning };
}
module.exports={ roster, constraints, assign, promotion };

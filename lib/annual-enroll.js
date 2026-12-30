// 학기별 원본의 과목 번호가 같아도 하나의 작업 안에서는 별개로 보존한다.
const {ParseError,readWorkbook}=require('./feedback');
const enroll=require('./enroll');
const clean=v=>String(v??'').normalize('NFKC').replace(/\s/g,'');
function parseSheet(sheet){
  const cell=(i,j)=>sheet.getRow(i).getCell(j).text.trim();
  const meta=clean(cell(1,1)).match(/학생과목선택내역.*?([1-3])학년([12])학기/);
  if(!meta)return enroll.parseEnrollSheet(sheet);
  if(!['학반','번호','성명'].every((key,i)=>clean(cell(2,i+2))===key))
    throw new ParseError('학생과목선택 내역의 학반·번호·성명 열을 확인해 주세요.');
  const semester=Number(meta[2]), grade=Number(meta[1]);
  const students=[],subjects=[],enrollments=[],byName=new Map(),seen=new Set(),cols=[];
  for(let j=5;j<=sheet.columnCount;j++){
    const name=cell(2,j);
    if(['배정','신청'].includes(clean(name)))break;
    if(!name)continue;
    const k=clean(name);
    if(!byName.has(k)){
      const subject={id:subjects.length+1,name,semester};
      subjects.push(subject);byName.set(k,subject);
    }
    cols.push([j,byName.get(k).id]);
  }
  const patterns=new Set();
  for(let i=3;i<=sheet.rowCount;i++){
    const room=clean(cell(i,2)).match(/^([1-3])[-반](\d{1,2})$/);
    if(!room){
      if(/^\d+$/.test(cell(i,1))||/^\d+$/.test(cell(i,3)))throw new ParseError(i+'행 학반을 확인해 주세요.');
      continue;
    }
    const num=Number(cell(i,3));
    if(!Number.isInteger(num)||num<1||num>99||!Number(room[2])||!cell(i,4))throw new ParseError(i+'행 번호와 성명을 확인해 주세요.');
    const student_no=room[1]+String(Number(room[2])).padStart(2,'0')+String(num).padStart(2,'0');
    if(seen.has(student_no))throw new ParseError(i+'행 학반과 번호가 중복돼요.');
    seen.add(student_no);
    students.push({student_no,name:cell(i,4),gender:'',new_class:null,new_number:null,new_student_no:null});
    const slots=new Set(),picked=new Set();
    for(const [j,subject_id] of cols){
      const code=clean(cell(i,j)).toUpperCase();
      if(!code)continue;
      if(!/^[A-Z]$/.test(code)||slots.has(code)||picked.has(subject_id))
        throw new ParseError(i+'행의 타임 또는 중복 선택 과목을 확인해 주세요.');
      slots.add(code);picked.add(subject_id);
      enrollments.push({student_no,subject_id,sourceBlock:code,sourceColumn:j});
    }
    patterns.add(slots.size);
  }
  // 공강 타임이 있으면 학생마다 쓰는 타임 글자는 달라도 된다. 고른 과목 수(글자 수)만 같아야 한다 (S86)
  if(!students.length||patterns.size!==1||!patterns.values().next().value)
    throw new ParseError('학생마다 배정된 타임이 달라요. 두 파일의 미배정 내역을 먼저 확인해 주세요.');
  const pick=patterns.values().next().value;
  for(const s of subjects)Object.assign(s,{pick,group:semester+'학기 [택'+pick+']'});
  return {grade,students,subjects,enrollments};
}

async function readPair(files,grade){
  if(files.length!==2)throw new ParseError('1학기와 2학기 파일을 하나씩 골라 주세요.');
  const pair=[];
  for(const file of files){
    const parsed=parseSheet((await readWorkbook(file)).worksheets[0]);
    const terms=new Set(parsed.subjects.map(s=>s.semester));
    const term=parsed.subjects[0]?.semester;
    if(terms.size!==1||![1,2].includes(term)||pair[term])throw new ParseError('파일마다 서로 다른 한 학기가 표시돼 있어야 해요.');
    if(parsed.grade&&parsed.grade!==Number(grade))throw new ParseError('작업 학년과 파일 제목의 학년이 달라요.');
    pair[term]=parsed;
  }
  return merge(pair[1],pair[2]);
}

function merge(a,b){
  const names=new Map(b.students.map(x=>[x.student_no,clean(x.name)]));
  if(a.students.length!==b.students.length||a.students.some(x=>names.get(x.student_no)!==clean(x.name)))
    throw new ParseError('두 학기 학번 또는 이름이 달라요. 전입·전출과 학번 변경을 확인한 뒤 다시 올려 주세요.');
  const subjects=[],enrollments=[];
  for(const term of [a,b]){
    const map=new Map();
    for(const s of term.subjects){
      const id=subjects.length+1;
      map.set(s.id,id);subjects.push({...s,id});
    }
    for(const e of term.enrollments)enrollments.push({...e,subject_id:map.get(e.subject_id)});
  }
  return {students:a.students,subjects,enrollments};
}
function alignRoster(doc,parsed){
  const canonical=no=>/^\d{4}$/.test(no)?no[0]+'0'+no.slice(1):no;
  const prior=new Map();
  for(const s of [...(doc.promote_row||[]).map(r=>({student_no:r.prev_no,name:r.name})),...doc.student])
    prior.set(canonical(s.student_no),s);
  const aliases=new Map();
  for(const s of parsed.students){
    const old=prior.get(canonical(s.student_no));
    if(!old)continue;
    if(old.name&&clean(s.name)!==clean(old.name))throw new ParseError('기존 자료와 이름이 다른 학번이 있어요. 기준반을 연결하기 전에 확인해 주세요.');
    aliases.set(s.student_no,old.student_no);
    s.student_no=old.student_no;
    s.gender=s.gender||old.gender||'';
  }
  if(new Set(parsed.students.map(s=>s.student_no)).size!==parsed.students.length)throw new ParseError('기존 학번 변환 결과가 중복돼요.');
  for(const e of parsed.enrollments)e.student_no=aliases.get(e.student_no)??e.student_no;
  return parsed;
}
// 학기별로 나눠 올리기: 이 학기 과목·신청만 새 파일로 바꾸고 다른 학기는 그대로 둔다. applyEnroll이 '묶음+이름'으로 분반·배정을 잇는다
function mergeSemester(doc,parsed,sem){
  const wrong=parsed.subjects.find(s=>s.semester&&s.semester!==sem);
  if(wrong)throw new ParseError('이 파일은 '+wrong.semester+'학기 수강신청이에요. '+wrong.semester+'학기 칸에 올려 주세요.');
  alignRoster(doc,parsed);
  for(const s of parsed.subjects){
    const g=s.group??'';
    s.semester=sem;
    s.group=/[12]\s*학기/.test(g)?g:g.startsWith('선택 과목')?g.replace('선택 과목',sem+'학기'):g==='선택 묶음 없음'||!g?sem+'학기':sem+'학기 '+g;
  }
  const subjects=[],keep=new Map(),fresh=new Map();
  for(const s of doc.subject)if(s.semester&&s.semester!==sem){keep.set(s.id,subjects.length+1);subjects.push({...s,id:subjects.length+1});}
  for(const s of parsed.subjects){fresh.set(s.id,subjects.length+1);subjects.push({...s,id:subjects.length+1});}
  const enrollments=[...doc.enrollment.filter(e=>keep.has(e.subject_id)).map(e=>({...e,subject_id:keep.get(e.subject_id)})),
    ...parsed.enrollments.map(e=>({...e,subject_id:fresh.get(e.subject_id)}))];
  const here=new Set(parsed.students.map(s=>s.student_no)),other=new Set(enrollments.map(e=>e.student_no));
  return {students:[...parsed.students,...doc.student.filter(s=>!here.has(s.student_no)&&other.has(s.student_no))],subjects,enrollments};
}
module.exports={merge,parseSheet,readPair,alignRoster,mergeSemester};

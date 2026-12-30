const {createHash,randomUUID}=require('node:crypto');
const ExcelJS=require('exceljs');
const view=require('./mobile-view');
const {neisFiles}=require('./export');
const schedule=require('./schedule');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const key=f=>JSON.stringify([f.group,f.subject,f.index]);
const label=f=>[f.group,f.subject,f.index+'반'].join(' ');
function snapshot(doc,opts=doc.work.neis){
  return neisFiles(doc,opts).map(({rows,...f})=>({...f,
    rowDigests:rows.map(hash),
    members:rows.map(r=>String(r[3])+r[5].padStart(2,'0')+r[6].padStart(2,'0')),
    digest:hash([f.block,rows.map(hash).sort()])}));
}
function affected(last,f){
  if(!last?.members||last.block!==f.block)return [...new Set([...(last?.members??[]),...f.members])];
  const old=new Map(last.members.map((n,i)=>[n,last.rowDigests?.[i]]));
  const next=new Map(f.members.map((n,i)=>[n,f.rowDigests[i]]));
  if(!last.rowDigests&&last.digest!==f.digest&&last.members.length===f.members.length&&last.members.every(n=>next.has(n)))return f.members;
  return [...new Set([...old.keys(),...next.keys()])].filter(n=>!old.has(n)||!next.has(n)||last.rowDigests&&old.get(n)!==next.get(n));
}
function changes(doc){
  const old=doc.work.neis_export;
  if(!old)return [];
  const current=snapshot(doc), before=new Map(old.files.map(f=>[key(f),f]));
  const diff=[];
  for(const f of current){
    const last=before.get(key(f));
    if(!last||last.digest!==f.digest||last.name!==f.name)
      diff.push({label:label(f),name:f.name,affected:affected(last,f),reason:!last?'신규':!last.digest?'이전 버전 · 재검토':last.digest!==f.digest?'명단 또는 타임 변경':'파일 순서 변경'});
    before.delete(key(f));
  }
  for(const f of before.values())diff.push({label:label(f),affected:f.members??[],reason:'분반 삭제'});
  return diff;
}
function status(doc){
  const old=doc.work.neis_export;
  if(!old)return null;
  if(!doc.work.confirmed_at)return {...old,stale:true,done:[]};
  const diff=changes(doc);
  return diff.length?{...old,stale:true,done:[]}:old;
}
const revision=doc=>hash([doc.student,doc.subject,doc.enrollment,doc.assignment,doc.section,doc.block_group,doc.joint,doc.flowDraft,doc.work.confirmed_at,doc.move_log]);
function simulation(doc,{no,from,to},accept){
  const d=view(doc), origin=d.subject.find(s=>s.id===from), target=d.subject.find(s=>s.id===to);
  const mine=a=>a.student_no===no;
  const a=d.assignment.find(x=>mine(x)&&x.subject_id===from);
  if(!a||!target||!origin||!doc.subject.some(s=>s.id===from)||!doc.subject.some(s=>s.id===to)||origin.group!==target.group||d.enrollment.some(x=>mine(x)&&x.subject_id===to))
    throw Error('같은 선택 묶음에서 아직 신청하지 않은 과목을 골라 주세요.');
  if(doc.subject.find(s=>s.id===from).group!==doc.subject.find(s=>s.id===to).group)throw Error('통합 전 같은 선택 묶음의 과목끼리 변경하세요.');
  if(require('./flow').locked(a))throw Error('기존 배정이 고정돼 있어요. 고정 해제를 먼저 검토하세요.');
  const copy=structuredClone({...d,versions:[],planVersions:[],flowDraft:null});
  const pick=copy.enrollment.find(x=>mine(x)&&x.subject_id===from);
  if(!pick)throw Error('신청 내역을 확인하세요.');
  pick.subject_id=to;
  Object.assign(copy.assignment.find(x=>mine(x)&&x.subject_id===from),{subject_id:to,section_id:null});
  const plans=[];
  for(const s of copy.section.filter(x=>x.subject_id===to)){
    const load=d.assignment.filter(x=>x.section_id===s.id).length;
    const full=s.max_size!=null&&load>=s.max_size;
    const clashes=d.assignment.filter(x=>mine(x)&&x.subject_id!==from&&x.section_id!=null)
      .map(x=>d.section.find(y=>y.id===x.section_id)).filter(x=>x&&d.subject.some(t=>t.id===x.subject_id&&t.group===target.group)&&schedule.overlaps(s,x));
    const title=target.name+' '+s.index+'반 · '+load+'/'+(s.max_size??'제한 없음');
    for(const kind of full?['move','extra']:['move']){
      try{
        const result=require('./flow').preview(copy,{kind,no,subject:to,id:s.id});
        if(accept)accept(s.id,kind,result);
        const other=result.changes.filter(c=>c.no!==no||c.subject!==to);
        plans.push({title,section:s.id,mode:kind,count:new Set(other.filter(c=>c.no!==no).map(c=>c.no)).size,detail:kind==='extra'?'정원 1석 추가':other.length?'연쇄 이동':'기존 배정 유지',
          moves:other.map(c=>c.no+' '+d.subject.find(x=>x.id===c.subject)?.name+' '+[c.from,c.to].map(id=>d.section.find(x=>x.id===id)?.index??'미배정').join('→')+'반').join(', ')});
      }catch(e){plans.push({title,detail:(full?'정원 가득 참 · ':'')+(clashes.length?'시간 충돌 · ':'')+(kind==='extra'?'증원 검토 · ':'')+e.message})}
    }
  }
  return plans.sort((a,b)=>(a.count??Infinity)-(b.count??Infinity));
}
function editCourse(doc,op){
  require('./work').assertEditable(doc);
  if(doc.flowDraft?.sealedAt&&doc.flowDraft.sig===require('./flow-store').signature(doc))throw Error('이동반 편성의 확정을 먼저 풀어 주세요.');
  if(op.revision!==revision(doc))throw Error('검토한 뒤 자료가 바뀌었어요. 다시 검토하세요.');
  const versions=require('./versions');
  if(op.kind==='undoCourse'){
    const last=doc.courseChange;
    if(!last||op.id!==last.id||last.after!==revision(doc))throw Error('후속 편집이 있어요. 버전에서 변경 내용을 확인하세요.');
    const before=versions.docAt(doc,last.id).doc;
    if(revision(before)!==last.before)throw Error('이전 버전을 확인할 수 없어요.');
    for(const k of ['enrollment','assignment','section','move_log']){
      if(before[k]===undefined)delete doc[k];else doc[k]=before[k];
    }
    delete doc.courseChange;
    return;
  }
  let candidate;
  simulation(doc,op,(id,kind,result)=>{if(id===op.section&&kind===op.mode)candidate=result});
  if(!candidate)throw Error('현재 조건에서 적용할 수 없는 안이에요.');
  const e=doc.enrollment.find(r=>r.student_no===op.no&&r.subject_id===op.from);
  if(!e)throw Error('기존 수강신청을 확인하세요.');
  const subject=id=>doc.subject.find(s=>s.id===id)?.name;
  const title=op.no+' '+subject(op.from)+' → '+subject(op.to)+' '+doc.section.find(s=>s.id===op.section).index+'반';
  const id=versions.checkpoint(doc,'변경 전 '+title+' · '+new Date().toISOString());
  const at=new Date().toISOString();
  for(const c of candidate.changes){
    if(c.no===op.no&&c.subject===op.to)continue;
    require('./later').logMove(doc,c.no,c.subject,c.from,c.to);
  }
  (doc.move_log??=[]).unshift({at,no:op.no,name:doc.student.find(s=>s.student_no===op.no)?.name,subject:'수강 변경',from:subject(op.from),to:subject(op.to)});
  e.subject_id=op.to;
  doc.assignment=candidate.doc.assignment;
  doc.section=candidate.doc.section;
  doc.courseChange={id,title,at,before:op.revision,after:revision(doc)};
}
async function batch(doc,paths){
  const path=require('node:path'), {LIST_FILE}=require('./export');
  const files=neisFiles(doc,doc.work.neis);
  const d=view(doc), rows=[],groups=new Map();
  const normalized=s=>s.normalize('NFC').toLowerCase();
  for(const file of paths){
    const name=path.basename(file);
    if(name===LIST_FILE)continue;
    const f=files.find(x=>normalized(x.name)===normalized(name));
    if(!f){rows.push(['미연결 파일',name,'분반별로 대조']);continue}
    if(!groups.has(f.name))groups.set(f.name,[]);
    groups.get(f.name).push(file);
  }
  let matched=0,different=0;
  for(const f of files){
    const paths=groups.get(f.name)??[];
    if(paths.length!==1){rows.push([label(f),paths.length?'중복 선택':'대조 파일 없음','미확인']);continue}
    const subjects=d.subject.filter(s=>s.group===f.group&&s.name===f.subject);
    const sections=d.section.filter(s=>subjects.some(u=>u.id===s.subject_id)&&s.index===f.index);
    if(sections.length!==1){rows.push([label(f),'분반 식별 불가','미확인']);continue}
    try{
      const input=await readRoster(paths[0],doc.work.grade);
      const issues=compare(doc,sections[0].id,input);
      if(!issues.length){matched++;continue}
      different++;
      for(const [kind,no,detail] of issues)rows.push([label(f),kind+' · '+no,detail]);
    }catch(e){rows.push([label(f),e.message,'미확인'])}
  }
  const missing=files.length-matched-different;
  rows.unshift(['전체 '+files.length+'개 분반','일치 '+matched+'개 · 차이 '+different+'개 · 미확인 '+missing+'개',!files.length||rows.length?'확인 필요':'모두 일치']);
  return rows;
}
function compare(doc,section,rows){
  const d=view(doc), sec=d.section.find(s=>s.id===section);
  if(!sec)throw Error('대조할 분반을 골라 주세요.');
  const aliases=new Map(), expected=new Set(), seen=new Set(), out=[];
  for(const s of d.student){
    for(const id of new Set([s.student_no,s.new_student_no,s.new_class&&s.new_number?''+d.work.grade+String(s.new_class).padStart(2,'0')+String(s.new_number).padStart(2,'0'):null].filter(Boolean).map(String))){
      const list=aliases.get(id)??[];list.push(s);aliases.set(id,list);
    }
  }
  for(const a of d.assignment)if(a.section_id===section)expected.add(a.student_no);
  for(const [id,name] of rows){
    const matches=(aliases.get(id)??[]).filter(s=>!name||s.name.trim()===name);
    if(matches.length!==1){out.push([aliases.has(id)?'이름 또는 학번 확인':'추가 학생',id,name]);continue}
    const s=matches[0],no=s.student_no;
    if(seen.has(no))out.push(['중복',id,name]);
    seen.add(no);
    if(!expected.has(no)){
      const a=d.assignment.find(x=>x.student_no===no&&x.subject_id===sec.subject_id);
      const own=d.section.find(x=>x.id===a?.section_id);
      out.push([own?'다른 분반':'추가 학생',id,own?own.index+'반 → '+sec.index+'반':name]);
    }
    if(s.new_student_no&&String(s.new_student_no)!==id)out.push(['구학번',id,s.new_student_no]);
  }
  for(const id of expected)if(!seen.has(id))out.push(['누락',id,d.student.find(s=>s.student_no===id)?.name]);
  return out;
}
async function readRoster(file,grade){
  const book=new ExcelJS.Workbook();await book.xlsx.readFile(file);
  const sheet=book.worksheets[0], rows=[];
  let cols;
  if(!sheet)throw Error('첫 시트에 명단이 없어요.');
  sheet.eachRow(row=>{
    const cell=i=>i>0?row.getCell(i).text.trim():'';
    if(!cols){
      const header=row.values.map((_,i)=>cell(i).replace(/\s/g,''));
      const find=(...names)=>header.findIndex(c=>names.includes(c));
      const id=find('학번','학생번호'),cls=find('반','학급'),num=find('번호','출석번호');
      if(id>0||(cls>0&&num>0))cols={id,cls,num,grade:find('학년'),name:find('성명','이름','학생명')};
      return;
    }
    const two=i=>cell(i).padStart(2,'0');
    const id=cell(cols.id)||(cell(cols.cls)&&cell(cols.num)?(cell(cols.grade)||grade)+two(cols.cls)+two(cols.num):'');
    if(!id&&!cell(cols.name)&&!cell(cols.cls)&&!cell(cols.num))return;
    if(!id)throw Error(row.number+'행의 학번 또는 반·번호를 확인하세요.');
    rows.push([id,cell(cols.name)]);
  });
  if(!cols)throw Error('학번 또는 반·번호가 있는 첫 시트를 선택하세요.');
  if(!rows.length)throw Error('명단이 비어 있어요. 재조회 파일과 첫 시트를 확인하세요.');
  return rows;
}
// 학급 변경은 새 반의 마지막 번호 다음으로 명단에 반영하고, 반영 전 상태를 이름 붙인 버전으로 남긴다
function record(doc,op,classes=0){
  const list=doc.operations??=[];
  if(op.kind==='toggle'){
    const item=list.find(x=>x.id===op.id);
    if(!item)throw Error('다시 열어 주세요.');
    item.done=!item.done;return;
  }
  const s=doc.student.find(x=>x.student_no===op.no);
  const valid=x=>/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
  if(!['전입','전출','학급 변경','복학','위탁교육'].includes(op.type)||!valid(op.start)||op.end&&(!valid(op.end)||op.end<op.start)||!s)
    throw Error('등록된 학생과 적용 기간을 확인하세요.');
  const rec={id:randomUUID(),no:s.student_no,type:op.type,start:op.start,end:op.end||'',note:String(op.note??'').slice(0,500),done:false};
  if(op.type==='학급 변경'){
    const cls=Number(op.cls),max=Number(classes)||Math.max(0,...doc.student.map(x=>Number(x.new_class)||0));
    if(!s.new_class)throw Error('진급반을 먼저 연결한 학생만 반을 바꿀 수 있어요.');
    if(!Number.isInteger(cls)||cls<1||cls>max)throw Error('변경할 반을 골라 주세요.');
    if(cls===Number(s.new_class))throw Error('지금과 같은 반이에요.');
    const num=Math.max(0,...doc.student.filter(x=>Number(x.new_class)===cls).map(x=>Number(x.new_number)||0))+1;
    require('./versions').checkpoint(doc,'학급 변경 전 '+s.student_no+' · '+new Date().toISOString(),'학적 변동');
    const pad=n=>String(n).padStart(2,'0'),same=(old,v)=>typeof old==='string'?String(v):v;
    Object.assign(rec,{end:'',from:s.new_class+'반 '+s.new_number+'번',to:cls+'반 '+num+'번'});
    s.new_class=same(s.new_class,cls);s.new_number=same(s.new_number,num);
    if(s.new_student_no)s.new_student_no=String(doc.work.grade)+pad(cls)+pad(num);
  }
  list.unshift(rec);
}
// 교사 부담 감독: 이 작업과 같은 학년도 다른 학년 작업에서 다시 배정할 필요가 없는 고사 감독을 학기별로 모은다. 읽지 못한 작업은 뺀다
function staff(doc,others=[]){
  const {exam}=require('./exam'),out=[];
  for(const d of [doc,...others])for(const [key,p] of Object.entries(d?.exam?.schedules??{})){
    const term=Number(key[0]),round=key.endsWith('-2')?2:1;
    try{if(!exam({...d,exam:{...d.exam,term,round}},'get',{}).stale)out.push({term,rows:p.staff?.rows??[]})}catch{}
  }
  return out;
}
module.exports={staff,revision,editCourse,batch,snapshot,changes,status,simulation,compare,readRoster,record};
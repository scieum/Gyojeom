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
    members:rows.map(r=>String(r[3])+r[5].padStart(2,'0')+r[6].padStart(2,'0')),
    digest:hash([f.block,rows.map(hash).sort()])}));
}
function changes(doc){
  const old=doc.work.neis_export;
  if(!old)return [];
  const current=snapshot(doc), before=new Map(old.files.map(f=>[key(f),f]));
  const diff=[];
  for(const f of current){
    const last=before.get(key(f));
    if(!last||last.digest!==f.digest||last.name!==f.name)
      diff.push({label:label(f),name:f.name,affected:last?.members&&last.block===f.block?[...last.members.filter(n=>!f.members.includes(n)),...f.members.filter(n=>!last.members.includes(n))]:[...new Set([...(last?.members??[]),...f.members])],reason:!last?'신규':!last.digest?'이전 버전 · 재검토':last.digest!==f.digest?'명단 또는 타임 변경':'파일 순서 변경'});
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
function simulation(doc,{no,from,to}){
  const d=view(doc), origin=d.subject.find(s=>s.id===from), target=d.subject.find(s=>s.id===to);
  const mine=a=>a.student_no===no;
  const a=d.assignment.find(x=>mine(x)&&x.subject_id===from);
  if(!a||!target||!origin||!doc.subject.some(s=>s.id===from)||!doc.subject.some(s=>s.id===to)||origin.group!==target.group||d.enrollment.some(x=>mine(x)&&x.subject_id===to))
    throw Error('같은 선택 묶음에서 아직 신청하지 않은 과목을 골라 주세요.');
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
        const other=result.changes.filter(c=>c.no!==no||c.subject!==to);
        plans.push({title,count:new Set(other.map(c=>c.no)).size,detail:kind==='extra'?'정원 1석 추가':other.length?'연쇄 이동':'기존 배정 유지',
          moves:other.map(c=>c.no+' '+d.subject.find(x=>x.id===c.subject)?.name+' '+[c.from,c.to].map(id=>d.section.find(x=>x.id===id)?.index??'미배정').join('→')+'반').join(', ')});
      }catch(e){plans.push({title,detail:(full?'정원 가득 참 · ':'')+(clashes.length?'시간 충돌 · ':'')+(kind==='extra'?'증원 검토 · ':'')+e.message})}
    }
  }
  return plans.sort((a,b)=>(a.count??Infinity)-(b.count??Infinity));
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
function record(doc,op){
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
  list.unshift({id:randomUUID(),no:s.student_no,type:op.type,start:op.start,end:op.end||'',note:String(op.note??'').slice(0,500),done:false});
}
module.exports={snapshot,changes,status,simulation,compare,readRoster,record};
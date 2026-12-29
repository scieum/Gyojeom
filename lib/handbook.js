const path=require('node:path');
const tf=require('./timetable-file');
const curriculum=require('./curriculum');
function generate(dir,data,selected,counts){
  const year=data.school_year, sheets=[],days=['월','화','수','목','금'];
  const sheet=(name,header)=>{const rows=[header];sheets.push({name,rows});return rows};
  const overview=sheet('전 학년 교육과정',['학년','구분','교과군','과목','1학기','2학기']);
  const stats=sheet('과목별 시수',['교과군','과목','학년','학기','단위','선택 인원','개설 학급','수업 시수','연간 시수']);
  const checks=sheet('반별 시수 검증',['학기','학년','반','과목','담당 교사와 시수','필요','담당 합','배치 합','검증']);
  const annual=new Map();
  for(let grade=1;grade<=3;grade++){
    const entry=year-grade+1,cur=curriculum.readCurriculum(path.join(dir,entry+'학년도_입학_편제표.gyojeom'));
    if(!cur)continue;
    const rows=sheet(entry+' 입학생 편제표',['구분','교과군','유형','선택 그룹','과목','기준 학점','운영 학점','1-1','1-2','2-1','2-2','3-1','3-2']);
    for(const x of cur.subjects){
      const terms=Array.from({length:6},(_,i)=>x.sems?.[i]||((cur.groups??[]).some(g=>g.name===x.group&&g.sem===i)?x.credit:''));
      rows.push([x.area,x.category,x.type,x.group,x.name,x.base??x.standard??'',x.credit,...terms]);
      const [a,b]=terms.slice(grade*2-2,grade*2);
      if(a||b)overview.push([grade,x.area,x.category,x.name,a,b]);
    }
  }
  for(const term of [selected,3-selected]){
    const built=tf.buildInput(dir,data,term,counts), result=data.terms[term].result;
    const placed=result&&!result.stale&&result.inputKey===tf.inputKey(built)?result.placed:null;
    const lessons=built.input.lessons, teacher=id=>data.teachers.find(t=>t.id===id)?.name||'미지정';
    const distribution=sheet(term+'학기 선택 과목별 인원',['학년','그룹','과목','분반 수','인원',...Array.from({length:Math.max(0,...built.grades.map(g=>g.classes.length))},(_,i)=>i+1+'반'),'반 미지정']);
    const blocks=sheet(term+'학기 타임형 이동반',['학년','타임','교시','과목과 분반','배정 인원','배정 반수']);
    const week=sheet(term+'학기 일과 운영',['학년','반','교시',...days]);
    for(const g of built.grades){
      const raw=tf.readGrade(dir,year,g.grade),doc=raw?require('./mobile').view(raw):null;
      const byNo=new Map((doc?.student||[]).map(s=>[s.student_no,Number(s.new_class)]));
      for(const x of g.subjects){
        const sub=doc?.subject.find(s=>s.name===x.name&&(s.semester==null||Number(s.semester)===term));
        const students=(doc?.enrollment||[]).filter(e=>e.subject_id===sub?.id);
        const n=x.sections.length||x.planned||0,h=(x.hours||0)*n;
        annual.set(x.key,(annual.get(x.key)||0)+h);
        stats.push([x.category,x.name,g.grade,term,x.hours,x.fixed?doc?.student.length:students.length,n,h,x.key]);
        if(!x.fixed){
          const nums=distribution[0].slice(5,-1).map((_,i)=>students.filter(e=>byNo.get(e.student_no)===i+1).length);
          distribution.push([g.grade,sub?.group,x.name,n,students.length,...nums,students.length-nums.reduce((a,b)=>a+b,0)]);
        }
      }
      for(const b of g.blocks){
        const ids=new Set(b.sections.map(k=>Number(k.split(':s')[1])));
        const names=g.subjects.filter(x=>!x.fixed).flatMap(x=>x.sections.filter(k=>b.sections.includes(k)).map(k=>x.labels[k]));
        blocks.push([g.grade,b.name,b.hours,names.join(' · '),new Set((doc?.assignment||[]).filter(a=>ids.has(a.section_id)).map(a=>a.student_no)).size,ids.size]);
      }
      for(const cls of g.classes)for(let p=0;p<Math.max(...data.periods);p++)week.push([g.grade,cls,p+1,...days.map((_,day)=>{
        if(p>=data.periods[day])return '수업 종료';
        const f=built.input.fixed.find(a=>a.groups.includes(cls)&&a.day===day&&a.period===p);
        if(f)return f.name;
        if(!placed)return '미확정';
        return placed.filter(a=>a.day===day&&a.period===p).map(a=>lessons.find(l=>l.id===a.lesson&&l.groups.includes(cls))?.name).filter(Boolean).join(' · ');
      })]);
    }
    for(const x of built.totals){
      let sum=0,count=0;const people=new Map();
      for(const l of lessons){
        const part=built.details[l.id]?.find(d=>d.section===x.cls);
        if(!part&&l.allocationKey!==x.key&&l.id!==x.grade+':'+x.subject+':'+x.cls)continue;
        const id=part?part.teacher:l.teachers[0];
        if(id){sum+=l.hours;people.set(id,(people.get(id)||0)+l.hours)}
        count+=placed?.filter(a=>a.lesson===l.id).length||0;
      }
      checks.push([term,x.grade,x.label,x.subject,[...people].map(([id,n])=>teacher(id)+' '+n).join(' + '),x.hours,sum,placed?count:'',sum!==x.hours?'담당 불일치':!placed?'배치 전':count!==x.hours?'배치 불일치':'일치']);
    }
    for(const problem of built.blocking)checks.push([term,'','','',problem,'','','','확인 필요']);
  }
  for(const r of stats.slice(1))r[8]=annual.get(r[8]);
  const bad=checks.slice(1).filter(r=>r[8]!=='일치').length;
  return {sheets,status:checks.length===1?'검증할 수업이 없어요.':bad?'배치 전 또는 확인 필요 '+bad+'건 · 반별 시수 검증표를 확인하세요.':'담당 시수와 배치 시수가 모두 일치해요.'};
}
function book(report){
  const wb=new (require('exceljs').Workbook)();
  for(const {name,rows} of report.sheets){
    const s=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:1,xSplit:1}]});
    s.addRows(rows);
    s.columns.forEach((c,i)=>{c.width=Math.min(64,Math.max(12,...rows.map(r=>String(r[i]??'').length*2+3)));c.alignment={wrapText:true,vertical:'middle'}});
    s.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF354E99'}}});
  }
  return wb;
}
module.exports={generate,book};
const Excel=require('exceljs');
const {readWorkbook}=require('./feedback');
const {OPTIONS}=require('./curriculum');
const {norm,semester,forecast}=require('./credit-forecast');
const work=require('./work');
const digest=x=>require('node:crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex');
const categories=OPTIONS.category;
const headers=['학년','학기','교과군','과목명','학점','인정 상태','본교 인정 과목'];
function parseRows(matrix){
  const rows=matrix.filter(r=>r.some(v=>String(v??'').trim()));
  if(rows[0]?.[0]?.trim?.()==='학년')rows.shift();
  if(!rows.length||rows.length>300)throw Error('한 학생의 과목을 1~300행으로 입력해 주세요.');
  return rows.map((r,i)=>{
    const [grade,term,category,subject,credit,status,match]=r.map(v=>String(v??'').trim());
    if(!grade||!term||!category||!subject||!credit||r.slice(7).some(Boolean))throw Error((i+1)+'행 · 학년, 학기, 교과군, 과목명, 학점 순서로 입력하세요.');
    const parsed={grade:Number(grade.replace('학년','')),term:Number(term.replace('학기','')),category:category==='사회'?'사회(역사/도덕 포함)':category,subject,credit:Number(credit),status:status||'검토 중',match:match||''};
    validateRow(parsed,i);
    return parsed;
  });
}
function validateRow(r,i){
  if(![1,2,3].includes(r.grade)||![1,2].includes(r.term)||!categories.includes(r.category)||!r.subject?.trim()||r.subject.length>80||
    !Number.isInteger(r.credit)||r.credit<1||r.credit>20||!['인정','검토 중','제외'].includes(r.status))
    throw Error((i+1)+'행 · 학년, 학기, 교과군, 과목명, 학점(1~20), 인정 상태를 확인하세요.');
}
function validate(doc,cur,r){
  const student=doc.student.find(x=>x.student_no===r.no&&x.name===r.studentName);
  if(!student)throw Error('학생 명단이 바뀌었어요. 학생을 다시 선택하세요.');
  if(!r.school?.trim()||r.school.length>100||!Number.isInteger(r.grade)||r.grade<1||r.grade>Number(doc.work.grade)||![1,2].includes(r.term)||
    !['2022 개정','2015 개정','기타'].includes(r.curriculum)||!Number.isInteger(r.cca)||r.cca<0||r.cca>100||typeof r.note!=='string'||r.note.length>3000)throw Error('전적교, 전입 학기, 교육과정, 전적교 창체 학점과 검토 의견을 확인하세요.');
  if(!Array.isArray(r.rows)||r.rows.length>300)throw Error('한 학생당 300행까지 등록할 수 있어요.');
  const seen=new Set();
  const rows=r.rows.map((x,i)=>{
    validateRow(x,i);
    if(x.grade*2+x.term>r.grade*2+r.term)throw Error((i+1)+'행 · 전입 학기보다 늦은 전적교 과목입니다.');
    if(x.match&&!cur?.subjects.some(y=>y.name===x.match&&y.category===x.category))throw Error((i+1)+'행 · 본교 과목과 교과군이 일치하는지 확인하세요.');
    const k=[x.grade,x.term,norm(x.match||x.subject)].join('|');
    if(seen.has(k))throw Error((i+1)+'행 · 같은 학기 같은 과목이 중복됐어요.');
    seen.add(k);
    return {grade:x.grade,term:x.term,category:x.category,subject:x.subject.trim(),credit:x.credit,status:x.status,match:x.match||''};
  });
  const ids=list=>Array.isArray(list)?[...new Set(list.filter(x=>typeof x==='string'&&x.length<=160))].slice(0,500):[];
  return {no:r.no,studentName:student.name,grade:r.grade,term:r.term,school:r.school.trim(),curriculum:r.curriculum,
    note:r.note.trim(),cca:r.cca,rows,done:ids(r.done),skip:ids(r.skip)};
}
async function workbook(r,row){
  const wb=new Excel.Workbook();
  function sheet(name,widths,head,rows){
    const ws=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:1}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}});
    widths.forEach((n,i)=>ws.getColumn(i+1).width=n);
    ws.addRows([head,...rows]);
    ws.eachRow((line,n)=>{
      line.height=Math.min(409,Math.max(26,...line.values.slice(1).map((v,i)=>18*Math.ceil(String(v??'').length*2/widths[i]))));
      line.eachCell(c=>{
        c.alignment={vertical:'middle',wrapText:true,indent:1};
        c.font={name:'맑은 고딕',size:10,bold:n===1,color:{argb:n===1?'FFFFFFFF':'FF202834'}};
        c.fill={type:'pattern',pattern:'solid',fgColor:{argb:n===1?'FF344DAD':n%2?'FFF3F6FF':'FFFFFFFF'}};
      });
    });
  }
  if(!r){sheet('전적교 이수 과목',[11,11,28,35,12,17,35],headers,[]);sheet('입력 안내',[26,70],['항목','입력 방법'],[['교과군',categories.join(', ')],['인정 상태','인정, 검토 중, 제외 중 선택 · 비워 두면 검토 중'],['본교 인정 과목','다른 이름을 같은 과목으로 인정한 경우에만 본교 과목명 입력']]);return wb}
  const f=row.forecast;
  sheet('이수 검토표',[24,80],['전입생 교육과정 이수 검토표','검토 내용'],[
    ['학생',r.no+' '+r.studentName],['전적교',r.school],['전입',r.grade+'학년 '+r.term+'학기 · '+r.curriculum],
    ['편제표 기준 전망',f.possible==null?'확인 필요':f.possible?'충족 가능':'추가 이수 검토'],
    ['예상 학점','교과 '+f.finalTotal+' · 창체 '+f.cca+' · 국·수·영 '+f.finalKme+' / '+(f.limit??'상한 미적용')],
    ['공통과목 확인',f.missed.map(m=>m.name+' '+m.remaining+'학점 · '+(m.later.map(semester).join(', ')||'이후 개설 없음')).join(', ')||'없음'],
    ['확인 사항',[...row.warnings,...f.uncertain].join(' / ')||'없음'],['추가 이수 계획 및 검토 의견',r.note],
    ['검토 범위','수강신청·편제표 기준 예상치입니다. 실제 개설, 시간표, 학점 인정과 졸업 요건은 별도로 확인하세요.']]);
  sheet('교과군별 전망',[22,12,14,14,14,14,14,14],['교과군','기준','전적교 인정','본교 이수','현재 부족','본교 예정','선택 예시','최종 부족'],
    f.breakdown.map(x=>[x.area,x.required,row.previous[x.area],row.completed[x.area],x.now,x.planned,x.option,x.gap]));
  sheet('전적교 이수 과목',[10,10,26,30,10,16,30],headers,r.rows.map(x=>[x.grade,x.term,x.category,x.subject,x.credit,x.status,x.match]));
  sheet('본교 이수 계획',[22,30,26,14,34],['학기','과목','구분','학점','근거'],[
    ...row.details.filter(x=>x.bucket!=='previous').map(x=>[semester(x.sem),x.name,x.bucket==='completed'?'이수 확인':'예정',x.credit,x.source]),
    ...f.selected.map(x=>[semester(x.sem),x.name,'선택 예시',x.credit,x.group])]);
  return wb;
}
async function task({file,action,input,cur,win,dialog,pickExcel}){
  const doc=work.readDoc(file);
  const revision=digest([doc.incoming,doc.student,doc.work.grade,cur,doc.enrollment,doc.manual_credits,doc.prior_enroll,doc.joint]);
  const list=doc.incoming||[];
  if(action==='get')return {revision,students:doc.student.map(x=>({no:x.student_no,name:x.name})),list,grade:Number(doc.work.grade),
    categories,courses:cur?.subjects.map(x=>({name:x.name,category:x.category}))||[],year:cur?.entry_year,manual:doc.manual_credits||[]};
  if(action==='import'){
    const picked=await pickExcel(win,null,'전적교 이수 과목 불러오기',['xlsx']);
    if(!picked.file)return picked;
    const ws=(await readWorkbook(picked.file)).worksheets[0],matrix=[];
    ws.eachRow(line=>{if(matrix.length>301)throw Error('한 학생의 과목만 입력해 주세요.');matrix.push(Array.from({length:8},(_,i)=>line.getCell(i+1).text))});
    return {rows:parseRows(matrix)};
  }
  if(action==='paste')return {rows:parseRows(input.text.trim().split(/\r?\n/).map(l=>l.split('\t')))};
  if(input.revision!==revision)throw Error('작업 자료가 바뀌었어요. 화면을 다시 열고 확인하세요.');
  const saved=list.find(x=>x.no===input.no&&x.studentName===input.studentName);
  if(action==='export'||action==='template'){
    if(action==='export'&&(!saved||!cur))throw Error('저장한 전입생과 편제표를 확인하세요.');
    const r=action==='export'?saved:null;
    const target=await dialog.showSaveDialog(win,{defaultPath:r?'전입생_이수_검토표.xlsx':'전적교_과목_입력양식.xlsx',filters:[{name:'Excel',extensions:['xlsx']}]});
    if(target.canceled||!target.filePath)return {canceled:true};
    if(!/\.xlsx$/i.test(target.filePath))throw Error('xlsx 파일로 저장하세요.');
    const wb=await workbook(r,r?forecast(doc,cur,r):null);await wb.xlsx.writeFile(target.filePath);return {ok:true};
  }
  if(action==='review')return {row:saved&&cur?forecast(doc,cur,saved):null};
  if(!['save','remove'].includes(action))throw Error('지원하지 않는 작업입니다.');
  work.assertEditable(doc);
  const rest=list.filter(x=>x!==saved);
  if(action==='save')rest.push(validate(doc,cur,input));
  doc.incoming=rest;work.writeDoc(file,doc);return {ok:true};
}
module.exports={task,parseRows,validate,workbook};

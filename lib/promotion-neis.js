// 내려받은 학교 양식에서 학생을 대조한 후 인식한 진급 열만 채운다.
const {ParseError,readWorkbook}=require('./feedback');
const {canonical,indexRows}=require('./student-ids');
const path=require('node:path'),fs=require('node:fs/promises');
const selected=new Map();
function check(ok,msg){if(!ok)throw new ParseError(msg);}
const norm=v=>String(v??'').replace(/\s+/g,'');
function columns(wb){
  const found=[];
  for(const sheet of wb.worksheets) for(let i=1;i<=Math.min(30,sheet.rowCount);i++){
    const headers=new Map();
    sheet.getRow(i).eachCell((c,k)=>{
      const key=norm(c.text).replace(/\*/g,'');
      if(key)headers.set(key,headers.has(key)?-1:k);
    });
    const col=(...labels)=>labels.map(k=>headers.get(k)).find(Boolean);
    const old=col('구학번','이전학번','현재학번','학번');
    const grade=col('현재학년','원학년','학년'),room=col('현재반','원반','반'),num=col('현재번호','원번호','번호');
    const name=col('성명','학생성명','이름','학생명');
    const code=col('진급반코드','진급학급코드','진급반','진급학급','배정반코드');
    const number=col('진급번호','진급반번호','신번호','배정번호');
    const next=col('진급학번','신학번'),target=col('진급학년');
    if((old||(grade&&room&&num))&&code){
      check(![old,grade,room,num,name,code,number,next,target].includes(-1),'같은 열 제목이 반복됩니다. 원본 양식을 확인하세요.');
      found.push({sheet,i,old,grade,room,num,name,code,number,next,target});
    }
  }
  check(found.length===1,'구학번 또는 학년·반·번호와 진급반 코드가 있는 표 하나를 확인해야 합니다. 양식이 달라 저장하지 않았어요.');
  return found[0];
}
function fill(wb,rows,codes){
  const {sheet,i,old,grade,room,num,name,code,number,next,target}=columns(wb);
  check(rows.length>0,'진급자료를 먼저 확인하세요.');
  const ids=indexRows(rows,+rows[0].new_student_no[0]);
  const rooms=[...new Set(rows.map(r=>r.new_class))];
  const values=rooms.map(n=>codes?.[n]);
  check(values.every(x=>typeof x==='string'&&/^[\p{L}\d_-]{1,24}$/u.test(x))&&new Set(values).size===rooms.length,'진급반 코드를 반마다 다르게 입력하세요.');
  const changes=[],seen=new Set();
  sheet.eachRow((row,k)=>{
    if(k<=i)return;
    const get=j=>j?norm(row.getCell(j).text):'';
    const parts=[get(grade),get(room),get(num)];
    if(!get(old)&&!get(name)&&!parts.some(Boolean))return;
    const no=old?get(old):parts[0]+parts[1].padStart(2,'0')+parts[2].padStart(2,'0');
    const r=ids.get(canonical(no));
    check(r&&canonical(no)===canonical(r.prev_no)&&!seen.has(r),k+'행의 구학번이 일치하지 않거나 중복됩니다.');
    check(!name||get(name)===norm(r.name),k+'행의 이름이 진급자료와 다릅니다.');
    if(old&&grade&&room&&num)check(parts.every(x=>/^\d+$/.test(x))&&parts.map(Number).join('/')===[+no[0],+no.slice(1,-2),+no.slice(-2)].join('/'),k+'행의 구학번과 학년·반·번호가 다릅니다.');
    seen.add(r);
    for(const [j,value] of [[code,codes[r.new_class]],[number,r.new_number],[next,r.new_student_no],[target,+r.new_student_no[0]]]){
      if(!j)continue;
      const cell=row.getCell(j);
      check(!cell.isMerged&&!cell.formula,k+'행의 진급 칸이 병합되었거나 수식이 있어요. 원본을 확인하세요.');
      changes.push([cell,value]);
    }
  });
  check(seen.size===rows.length&&seen.size>0,'양식의 학생 수와 진급자료가 다릅니다. 전체 학년 명단을 확인하세요.');
  for(const [cell,value] of changes)cell.value=value;
  return seen.size;
}
async function handle(dialog,win,work,action,payload,rows){
  const filters=[{name:'Excel',extensions:['xlsx']}];
  if(action==='neis-pick'){
    selected.delete(work);
    const pick=await dialog.showOpenDialog(win,{properties:['openFile'],filters});
    if(pick.canceled)return {canceled:true};
    const source=pick.filePaths[0];
    check(path.extname(source).toLowerCase()==='.xlsx','엑셀 통합 문서(.xlsx)를 선택하세요.');
    columns(await readWorkbook(source));
    const token=require('node:crypto').randomUUID();
    selected.set(work,{source,token});
    return {name:path.basename(source),token};
  }
  const item=selected.get(work);
  check(item&&item.token===payload?.token,'양식을 다시 선택하세요.');
  const wb=await readWorkbook(item.source);
  const count=fill(wb,rows,payload.codes);
  const out=await dialog.showSaveDialog(win,{defaultPath:'진급반편성_사본.xlsx',filters});
  if(out.canceled)return {canceled:true};
  check(path.resolve(out.filePath).toLowerCase()!==path.resolve(item.source).toLowerCase(),'원본과 다른 파일 이름을 선택하세요.');
  const bytes=await wb.xlsx.writeBuffer();
  try{await fs.writeFile(out.filePath,bytes,{flag:'wx'});}
  catch{throw new ParseError('기존 파일을 덮어쓰지 않도록 새 이름과 저장 위치를 확인하세요.');}
  selected.delete(work);
  return {count};
}
module.exports={handle,fill};

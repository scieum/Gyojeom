const { check } = require('./ranking');
const { readWorkbook } = require('./feedback');
const titles = ['운동부','쌍둥이','분리 희망 대상 명단','동일반 배정 희망 명단'];
const keys = ['sports','twins','pairs','together'];
const canonical = no => /^\d{4}$/.test(no) ? no[0]+'0'+no.slice(1) : no;

function template() {
  const book = new (require('exceljs').Workbook)();
  const sheet = book.addWorksheet('반편성 고려 사항');
  sheet.columns = [10,16,18,16,18,32].map(width=>({width}));
  function title(text, color) {
    const row=sheet.addRow([text]);
    sheet.mergeCells(row.number,1,row.number,6);
    row.height=24;
    row.getCell(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:color}};
    row.getCell(1).font={bold:true,color:{argb:'FFFFFFFF'}};
    row.getCell(1).alignment={vertical:'middle',indent:1};
  }
  title('진급반 편성 시 고려 사항','FF263657');
  sheet.addRow(['현재 학번과 성명을 입력하세요. 운동부와 쌍둥이의 배정 방법은 교점에서 고릅니다.']);
  sheet.mergeCells('A2:F2');
  sheet.views=[{state:'frozen',ySplit:2}];
  titles.forEach((t,i)=>{
    title('['+t+']','FF4764BC');
    const h=sheet.addRow(i ? ['연번','학번','성명','학번2','성명2'] : ['연번','학번','성명']);
    h.font={bold:true};
    for(let n=1;n<=[15,8,40,20][i];n++){
      const r=sheet.addRow([n]);
      for(let j=1;j<=(i?5:3);j++){
        const c=r.getCell(j); c.numFmt='@';
        c.border={bottom:{style:'thin',color:{argb:'FFE1E5EF'}}};
        c.alignment={horizontal:'center'};
      }
    }
    sheet.addRow([]);
  });
  return book;
}

function parse(book,list) {
  const roster=new Map(list?.map(s=>[canonical(s.no),s]));
  const out={sports:[],twins:[],pairs:[],together:[],duplicates:0,issues:[]};
  let found=false;
  for(const sheet of book.worksheets){
    let key;
    sheet.eachRow((row,i)=>{
      const cell=j=>row.getCell(j).text.trim();
      const a=cell(1).replace(/\s/g,'');
      if(a.startsWith('[')){
        key=/동일반|같은반/.test(a)?'together':/분리/.test(a)?'pairs':/쌍둥/.test(a)?'twins':/부\]$/.test(a)?'sports':null;
        check(key,i+'행의 명단 구분을 확인해 주세요.');
        found=true;return;
      }
      if(!key||a==='연번'||a.startsWith('예시')||![2,3,4,5].some(cell))return;
      const refs=key==='sports'?[2]:[2,4];
      const before=out.issues.length;
      const ids=refs.map(j=>{
        const no=cell(j),name=cell(j+1);
        check(/^\d{4,5}$/.test(no),i+'행의 학번을 확인해 주세요.');
        const s=roster.get(canonical(no));
        if(list){
          if(!s||name&&s.name.trim()!==name)out.issues.push(sheet.name+' '+i+'행 '+(j===2?'B':'D')+'열 · '+(!s?'학번 없음':'성명 불일치'));
        }
        return s?.no??no;
      });
      if(out.issues.length!==before)return;
      check(ids.length===1||ids[0]!==ids[1],i+'행에 서로 다른 학생을 적어 주세요.');
      if(out[key].some(p=>p.slice().sort().join()===ids.slice().sort().join()))out.duplicates++;
      else out[key].push(ids);
    });
  }
  check(found&&(out.issues.length||keys.some(k=>out[k].length)),'반편성 고려 사항 양식에 학생을 입력해 주세요.');
  return out;
}

function expand(rules,list) {
  const pairs=[...(rules.pairs||[])],together=[...(rules.together||[])];
  const sports=(rules.sports||[]).map(p=>p[0]);
  const twins=rules.twins||[];
  for(const [k,n] of [['sports',1],['twins',2],['pairs',2],['together',2]]){
    for(const row of rules[k]||[])check(row.length===n&&new Set(row).size===n&&row.every(no=>list.some(s=>s.no===no)),titles[keys.indexOf(k)]+' 학번을 확인해 주세요.');
  }
  // 운동부·쌍둥이는 기본이 분리 (사용자 2026-12-30). 예전 기본값 '명단만'(info)도 분리로 읽고, 명단만은 'list'로 고른다.
  // 운동부 분리는 반마다 고르게(groups): 반 수보다 많아도 한 반에 ⌈인원÷반 수⌉명까지만.
  const groups=[];
  const mode=m=>{check(!m||['info','apart','same','list'].includes(m),'배정 방법을 확인해 주세요.');return !m||m==='info'?'apart':m};
  const sportMode=mode(rules.sportMode),twinMode=mode(rules.twinMode);
  if(sportMode==='apart'&&sports.length>1)groups.push(sports);
  if(sportMode==='same')together.push(...sports.flatMap((a,i)=>sports.slice(i+1).map(b=>[a,b])));
  if(twinMode==='apart')pairs.push(...twins);
  if(twinMode==='same')together.push(...twins);
  const unique=rows=>[...new Map(rows.map(p=>[p.slice().sort().join(),p])).values()];
  const hard=unique(pairs),soft=unique(together);
  for(const [a,b] of soft)check(!hard.some(p=>p.includes(a)&&p.includes(b)),a+' · '+b+' 학생의 분리와 동일반 조건이 겹쳐요.');
  return {hard,soft,groups};
}

// 배정된 두 학생을 맞바꾼다. 학급 인원과 필수 조건을 지키고 충족하는 희망 쌍이 늘 때만 반영한다.
function prefer(list,plan,soft,canPlace) {
  const byNo=new Map(list.map(s=>[s.no,s]));
  const partners=new Map();
  for(const [a,b] of soft)for(const [x,y] of [[a,b],[b,a]]){
    if(!partners.has(x))partners.set(x,[]);
    partners.get(x).push(y);
  }
  const score=(x,y,n)=>(partners.get(x)||[]).filter(k=>k!==y&&plan[k]===n).length;
  for(let round=0;round<soft.length;round++){
    let best;
    for(const [x,peers] of partners){
      const a=byNo.get(x),from=plan[x];
      if(!from)continue;
      const wanted=new Set(peers.map(k=>plan[k]));
      for(const b of list){
        const y=b.no,to=plan[y];
        if(!to||to===from||!wanted.has(to))continue;
        const gain=score(x,y,to)+score(y,x,from)-score(x,y,from)-score(y,x,to);
        const cost=(a.gender!==b.gender?10:0)+Math.abs((a.grade??5)-(b.grade??5));
        if(gain<1||best&&(gain<best.gain||gain===best.gain&&cost>=best.cost))continue;
        const next={...plan,[x]:to,[y]:from};
        if(canPlace(a,to,next)&&canPlace(b,from,next))best={x,y,from,to,gain,cost};
      }
    }
    if(!best)break;
    plan[best.x]=best.to;plan[best.y]=best.from;
  }
}
module.exports={template,parse,expand,prefer,read:async(file,list)=>parse(await readWorkbook(file),list)};

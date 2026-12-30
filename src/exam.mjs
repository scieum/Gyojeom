import {setupReports} from './exam-reports.mjs';
import {setupStaff,setupSeats} from './exam-staff.mjs';
import {setupRoomAdd} from './exam-room-add.mjs';
import { planRooms } from '../lib/exam-rooms.mjs';

// 피그마 '고사' 시안: 기간 · 고사실 · 시간표 · 고사실 배정 · 출석부 탭. 한 번 그리고 지금 탭만 보인다 (다른 탭 칸은 숨김)
const TABS={'#/exam':'period','#/exam/rooms':'rooms','#/exam/schedule':'schedule','#/exam/assign':'assign','#/exam/roster':'roster'};
const pick={key:null,slot:0}; // 탭을 옮겨도 고른 시험 시간을 기억한다
// 출석부 탭 안의 보기: 종이 한 장(sheet) · 전체 인쇄 미리보기(print, 피그마 165:12830) · 결시생 표시(absent, 165:13439)
let rosterMode='sheet',sheetRoom=null,absentRoom=null,absentScroll=0;
const printPick={scope:'slot',day:null,off:new Set()}; // off: 인쇄에서 뺀 '시험시간|실'
// 저장 안 한 시간표·실 목록이 있으면 다른 화면으로 가기 전에 저장한다 (저장 못 하면 머문다)
let leave=null;
addEventListener('hashchange',async e=>{
  if(!leave)return;
  const to=location.hash,save=leave;
  e.stopImmediatePropagation(); // capture라 renderer의 route보다 먼저 온다: 지금 화면을 지우지 않게 막는다
  history.replaceState(null,'',e.oldURL);
  if(await save()){leave=null;location.hash=to;}
},true);
const WEEK='일월화수목금토';
const wd=d=>WEEK[new Date(d+'T00:00:00').getDay()];
const md=d=>{const [,m,dd]=d.split('-');return `${+m}월 ${+dd}일 (${wd(d)})`;};
const dotted=d=>{const [y,m,dd]=d.split('-');return `${y}. ${+m}. ${+dd}. (${wd(d)})`;};
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const minutes=t=>+t.slice(0,2)*60+ +t.slice(3);
// 받침에 따라 조사를 고른다 (숫자는 읽는 소리로: 0·3·6 받침, 1·7·8 ㄹ받침)
const tail=w=>{const c=String(w).trim().slice(-1),h=c.charCodeAt(0)-0xac00;return h>=0&&h<11172?h%28:'036'.includes(c)?1:'178'.includes(c)?8:0;};
const josa=(w,[a,b])=>w+(tail(w)?a:b);
const toward=w=>w+(tail(w)&&tail(w)!==8?'으로':'로');
const joinNames=list=>list.length<2?list.join(''):list.slice(0,-2).map(n=>n+', ').join('')+josa(list.at(-2),['과','와'])+' '+list.at(-1);
const short=d=>{const [,m,dd]=d.split('-');return `${+m}/${+dd} (${wd(d)})`;};
// 교시 시간을 아직 안 넣었으면 시안처럼 9시부터 50분 시험 · 30분 쉼
const MAX_PERIODS=12;
const timeOf=(times,p)=>times?.[p-1]??[clock(540+(p-1)*80),clock(Math.min(1439,590+(p-1)*80))];
// 마지막 시험이 늦게 끝나면 쉬는 시간을 먼저 줄이고 자정 전까지만 잡는다.
function nextTime(times){
  const end=minutes(times.at(-1)[1]);
  if(end>=1439)return null;
  const start=Math.max(end,Math.min(end+30,1439-50));
  return [clock(start),clock(Math.min(start+50,1439))];
}

function initPlanner({data,$,esc,button,readRooms,addDate,refresh,dayList,times,separate}){
  const {subjects,students}=data;
  let selected=null;
  let clashAt=null,fix=0; // 누른 겹침 칸('날짜/교시')과 고른 고치는 방법 (피그마 164:12210)
  const byKey=new Map(subjects.map(c=>[c.key,c]));
  const {grade,classes,specialRooms={},desks={}}=data; // desks: 고사실 이름별 책걸상 수 (lib/desks.js, 피그마 578:23491)
  const names=Array.from({length:classes||0},(_,i)=>`${grade}-${i+1}`);
  const special=Object.entries(specialRooms).flatMap(([name,n])=>Array.from({length:n},(_,i)=>n===1?name:name+' '+(i+1)));
  $('ex-source').innerHTML=[names,special].map((list,i)=>`<option value="${i}" ${list.length?'':'disabled'}>${i?'시간표 특별실':grade+'학년 교실'} · ${list.length}실</option>`).join('');
  $('ex-source').value=names.length?'0':'1';
  // 고른 교실 수 · 전체 선택 글자 · 목록마다 실 수를 지금 상태로 (피그마 348:24618)
  function counts(){
    const list=$('ex-source').value==='0'?names:special;
    const inputs=[...$('ex-pick').querySelectorAll('input')];
    const existing=new Set(readRooms().map(r=>r.name));
    const fresh=list.filter((name,i)=>inputs[i]?.checked&&!existing.has(name)).length;
    $('ex-import').textContent=fresh?`고른 ${fresh}실 더하기`:'고른 실 더하기';
    $('ex-toggle').textContent=inputs.length&&inputs.every(el=>el.checked)?'전체 해제':'전체 선택';
    for(const i of [0,1]){const n=document.querySelector(`[data-room-count="${i}"]`);if(n)n.textContent=$('room'+i).value.split('\n').filter(l=>l.trim()).length;}
  }
  function listRooms(){
    const list=$('ex-source').value==='0'?names:special;
    $('ex-pick').innerHTML=list.map(name=>`<label><input type="checkbox" checked>${esc(name)}</label>`).join('');
    $('ex-import').disabled=!list.length;
    counts();
  }
  listRooms();
  $('ex-source').addEventListener('change',listRooms);
  $('ex-pick').addEventListener('change',counts);
  for(const i of [0,1])$('room'+i).addEventListener('input',counts);
  $('ex-toggle').onclick=()=>{
    const inputs=[...$('ex-pick').querySelectorAll('input')];
    const all=inputs.every(el=>el.checked);
    inputs.forEach(el=>el.checked=!all);
    counts();
  };
  function bulk(importing){
    const byDesk=$('ex-use-desks')?.checked;
    const grid=!byDesk&&$('ex-use-grid').checked;
    const inputs=byDesk?[]:grid?[$('ex-width'),$('ex-height')]:[$('ex-cap')];
    if(!inputs.every(el=>el.reportValidity()))return;
    const fixed=inputs.map(el=>el.value).join(' × ');
    const sizeOf=name=>byDesk?desks[name.trim()]:fixed; // 책걸상 수를 모르는 실은 비운다
    const area=$('room'+document.querySelector('input[name="ex-kind"]:checked').value);
    const list=$('ex-source').value==='0'?names:special;
    const existing=new Set(readRooms().map(r=>r.name));
    if(importing){
      const picked=list.filter((name,i)=>$('ex-pick').children[i].firstChild.checked&&!existing.has(name));
      const chosen=picked.filter(n=>sizeOf(n)),unknown=picked.filter(n=>!sizeOf(n));
      if(!chosen.length){$('ex-feedback').textContent=unknown.length?'고른 실의 책걸상 수를 몰라요. 운영 관리 › 책걸상을 확인하세요.':'새로 더할 실을 선택하세요. 이미 등록한 실은 제외합니다.';return;}
      area.value=[area.value.trim(),...chosen.map(n=>n+', '+sizeOf(n))].filter(Boolean).join('\n');
      $('ex-feedback').textContent=chosen.length+'실을 더했어요.'+(unknown.length?' 책걸상 수를 모르는 '+unknown.join(', ')+'은 뺐어요.':'')+' 실 목록을 저장하세요.';
      $('ex-room-lists').open=true; // 더한 실을 바로 보게
    }else{
      // 이름과 위치는 두고 크기만 바꾼다
      area.value=area.value.split('\n').filter(l=>l.trim()).map(l=>{const [n,old,...rest]=l.split(',');return [n.trim(),sizeOf(n)||old.trim(),...rest.map(x=>x.trim())].join(', ');}).join('\n');
      $('ex-feedback').textContent=area.value?'정원을 변경했어요. 실 목록을 저장하세요.':'변경할 실이 없어요.';
    }
    refresh();
    counts();
  }
  function updateSize(){
    const byDesk=$('ex-use-desks')?.checked,grid=!byDesk&&$('ex-use-grid').checked;
    const list=$('ex-source').value==='0'?names:special;
    $('ex-cap-label').hidden=grid||byDesk;
    $('ex-grid-in').hidden=!grid;
    $('ex-cap').disabled=grid||byDesk;
    $('ex-width').disabled=$('ex-height').disabled=!grid;
    $('ex-size').classList.toggle('ex-gray',!!byDesk);
    $('ex-size').textContent=byDesk?'교실마다 책걸상 수로 채워요 · '+list.slice(0,3).map(n=>n+' '+(desks[n]?desks[n]+'석':'모름')).join(' · ')+(list.length>3?' · …':''):grid?(+$('ex-width').value * +$('ex-height').value)+'석':'';
  }
  for(const id of ['ex-use-grid','ex-use-cap','ex-use-desks','ex-width','ex-height'])$(id).addEventListener('input',updateSize);
  $('ex-source').addEventListener('change',updateSize);
  updateSize();
  $('ex-import').onclick=()=>bulk(true);
  $('ex-bulk').onclick=()=>bulk(false);
  function draw(dates,locked){
    if(locked)selected=null;
    const assigned=new Set(dates.map(d=>d.key));
    const per=new Map(dayList.map(d=>[d.date,d.periods]));
    for(const d of dates) if(d.date) per.set(d.date,Math.max(per.get(d.date)??0,d.period));
    const sorted=[...per.keys()].sort();
    const count=Math.max(0,...per.values());
    const rooms=readRooms();
    const chip=c=>`<button type="button" draggable="${!locked}" class="ex-chip" data-course="${subjects.indexOf(c)}" aria-pressed="${selected===c.key}" title="${esc(c.key)}" ${locked?'disabled':''}>${esc(c.name)}</button>`;
    const left=subjects.filter(c=>!assigned.has(c.key));
    $('ex-bank').innerHTML=left.map(c=>chip(c).replace('</button>',` ${c.members.length}명</button>`)).join('')||
      `<span class="ex-gray">${subjects.length?'모든 과목을 넣었어요':'넣을 과목이 없어요'}</span>`;
    const rowMap=new Map();
    dates.forEach((d,i)=>{
      if(!d.date)return;
      const key=d.date+'/'+d.period;
      if(!rowMap.has(key))rowMap.set(key,[]);
      rowMap.get(key).push(i);
    });
    let clashes=0;
    // 이 과목들을 한 시간에 보면 모자라는 실 ('' 이면 실이 넉넉함)
    function lackOf(courses){
      const study=students.length-new Set(courses.flatMap(c=>c.members.map(s=>s.id))).size;
      const lack=(kind,items)=>{
        const available=rooms.filter(r=>r.kind===kind&&Number.isInteger(r.capacity)&&r.capacity>0);
        if(!planRooms(items,available).error)return '';
        const cap=Math.max(0,...available.map(r=>r.capacity));
        return kind+(cap?' 최소 '+items.reduce((n,c)=>n+Math.ceil(c.members.length/cap),0)+'실 · 부족':' 없음');
      };
      return [lack('고사실',courses),study?lack('자습실',[{members:{length:study}}]):''].filter(Boolean).join(' / ');
    }
    function cell(day,p){
      const indices=rowMap.get(day+'/'+p)||[];
      if(p>per.get(day)&&!indices.length)return '<td class="ex-none"><span>교시 없음</span></td>';
      const courses=indices.map(i=>byKey.get(dates[i].key)).filter(Boolean);
      const ids=new Set(),overlap=new Set();
      for(const c of courses) for(const s of c.members){
        if(ids.has(s.id))overlap.add(s.no);
        ids.add(s.id);
      }
      const kept=overlap.size&&separate.some(r=>r.date===day&&r.period===p&&
        students.every(s=>!overlap.has(s.no)||r.ids.includes(s.id)));
      if(overlap.size&&!kept)clashes++;
      const groups=new Set(courses.map(c=>c.key.split(' · ')[0]));
      const label=courses.length>1&&groups.size===1?[...groups][0]:'';
      const short=courses.length&&!overlap.size?lackOf(courses):'';
      const head=label||overlap.size?`<div class="ex-cellhead"><span>${esc(label)}</span>${overlap.size?`<strong>${kept?'따로 시험':'겹침'} ${overlap.size}명</strong>`:''}</div>`:'';
      return `<td data-day="${day}" data-p="${p}" class="${overlap.size?'ex-clash':''} ${overlap.size&&clashAt===day+'/'+p?'ex-clash-on':''}" ${overlap.size?`title="겹치는 학생 ${esc([...overlap].join(', '))}"`:''}>${head}
        ${indices.map(i=>{const c=byKey.get(dates[i].key);return `<div class="ex-course">${c?chip(c):'<span>과목 재확인</span>'}<span>${c?c.members.length+'명':''}</span><button type="button" class="ex-x" data-remove="${i}" aria-label="${esc(dates[i].key)} 빼기" ${locked?'disabled':''}>×</button></div>`;}).join('')}
        ${indices.length?'':'<span class="ex-gray">비어 있음</span>'}${short?`<small>${esc(short)}</small>`:''}${selected&&!locked?`<button class="ex-drop" type="button" aria-label="${day} ${p}교시에 놓기">여기에 놓기</button>`:''}</td>`;
    }
    $('ex-matrix').innerHTML=sorted.length?`<table><thead><tr><th></th>${sorted.map(d=>`<th>${md(d)}</th>`).join('')}</tr></thead><tbody>${Array.from({length:count},(_,i)=>`<tr><th><b>${i+1}교시</b><span>${timeOf(times,i+1)[0]}</span></th>${sorted.map(d=>cell(d,i+1)).join('')}</tr>`).join('')}</tbody></table>`:'';
    $('ex-empty').hidden=!!sorted.length;
    let hint='';
    if(!locked && sorted.length){
      if(selected)hint=byKey.get(selected)?.name+' — 놓을 칸을 눌러요';
      else if(left.length)hint='과목을 칸으로 끌어 놓아요';
    }
    $('ex-choice').textContent=hint;
    if($('ex-clashes'))$('ex-clashes').textContent=clashes?'겹침 '+clashes:'';
    // 겹침 자세히: 겹치는 학생 명단과, 겹친 과목 하나를 겹치지 않는 시간(빈 시간 먼저)으로 옮기는 방법
    const panel=$('ex-clash-panel');
    const at=!locked&&clashAt&&rowMap.get(clashAt);
    const inCell=at?at.map(i=>byKey.get(dates[i].key)).filter(Boolean):[];
    const taking=new Map(); // 학생마다 이 칸에서 보는 시험 수
    for(const c of inCell)for(const s of c.members)taking.set(s.id,(taking.get(s.id)??0)+1);
    const people=[...new Map(inCell.flatMap(c=>c.members).filter(s=>taking.get(s.id)>1).map(s=>[s.id,s])).values()].sort((a,b)=>a.no.localeCompare(b.no,'ko',{numeric:true}));
    $('schedule').classList.toggle('ex-side',!!people.length);
    panel.hidden=!people.length;
    if(!people.length){clashAt=null;panel.innerHTML='';}
    else{
      const [day,p]=clashAt.split('/');
      const involved=inCell.filter(c=>c.members.some(s=>taking.get(s.id)>1));
      const previous=separate.findIndex(r=>r.date===day&&r.period===+p);
      const kept=previous>=0&&people.every(s=>separate[previous].ids.includes(s.id));
      const fixes=[...involved].sort((a,b)=>a.members.length-b.members.length).flatMap(c=>{
        const ids=new Set(c.members.map(s=>s.id));
        let best=null;
        for(const d of sorted)for(let q=1;q<=per.get(d);q++){
          const key=d+'/'+q,there=(rowMap.get(key)??[]).map(i=>byKey.get(dates[i].key)).filter(Boolean);
          if(key===clashAt||there.some(o=>o.members.some(s=>ids.has(s.id)))||lackOf([...there,c]))continue;
          if(!best||!there.length&&!best.empty)best={course:c,day:d,p:q,empty:!there.length};
        }
        return best?[best]:[];
      }).slice(0,3);
      fix=Math.min(fix,Math.max(0,fixes.length-1));
      panel.innerHTML=`<header><h2>겹치는 학생 ${people.length}명</h2><button type="button" class="ex-x" id="ex-clash-close" aria-label="닫기">×</button></header>
        <p class="ex-gray">${md(day)} ${p}교시 · ${esc(joinNames(involved.map(c=>c.name)))}</p>
        <ul>${people.map(s=>`<li><span>${esc(s.name)}</span><span class="ex-gray">${esc(s.no)}</span></li>`).join('')}</ul>
        <h3>고치는 방법</h3>${fixes.map((f,i)=>`<button type="button" class="ex-fix" data-fix="${i}" aria-pressed="${i===fix}"><b>${esc(josa(f.course.name,['을','를']))} ${short(f.day)} ${f.p}교시로</b><span>겹침 0명${f.empty?' · 빈 시간이에요':''}</span></button>`).join('')||
          '<p class="ex-gray">겹치지 않는 시간이 없어요. 기간 탭에서 날짜나 교시를 더해요.</p>'}
        ${fixes.length?button('ex-fix-go',esc(fixes[fix].course.name)+' 옮기기',true):''}
        <p class="ex-gray">학생마다 먼저 넣은 과목을 보고 나머지는 따로 시험을 봐요.</p>
        ${button('ex-keep',kept?'따로 시험 취소':'그대로 두기 ('+people.length+'명은 따로 시험)')}`;
      $('ex-keep').onclick=()=>{
        if(previous>=0)separate.splice(previous,1);
        if(!kept)separate.push({date:day,period:+p,keys:inCell.map(c=>c.key),ids:people.map(s=>s.id)});
        clashAt=null;
        refresh();
      };
      $('ex-clash-close').onclick=()=>{clashAt=null;refresh();};
      for(const el of panel.querySelectorAll('[data-fix]'))el.onclick=()=>{fix=+el.dataset.fix;refresh();};
      if(fixes.length)$('ex-fix-go').onclick=()=>{
        const f=fixes[fix];
        $('dates').children[dates.findIndex(d=>d.key===f.course.key)].remove();
        addDate({date:f.day,period:f.p,key:f.course.key});
        fix=0;
        refresh();
      };
    }
    if(locked)return clashes>0;
    for(const el of $('schedule').querySelectorAll('[data-course]')){
      const c=subjects[+el.dataset.course];
      el.onclick=()=>{selected=selected===c.key?null:c.key;refresh();};
      el.ondragend=()=>{selected=null;document.querySelectorAll('#ex-matrix .ex-over').forEach(td=>td.classList.remove('ex-over'));};
      el.ondragstart=e=>{selected=c.key;e.dataTransfer.setData('text/plain',c.key);e.dataTransfer.effectAllowed='move';};
    }
    for(const el of $('ex-matrix').querySelectorAll('[data-remove]'))el.onclick=()=>{$('dates').children[+el.dataset.remove].remove();selected=null;refresh();};
    for(const td of $('ex-matrix').querySelectorAll('td[data-day]')){
      function place(){
        if(!selected){$('ex-choice').textContent='먼저 과목을 고르세요.';return;}
        const index=dates.findIndex(d=>d.key===selected);
        if(index>=0)$('dates').children[index].remove();
        addDate({date:td.dataset.day,period:+td.dataset.p,key:selected});
        selected=null;
        refresh();
      }
      td.onclick=e=>{
        if(e.target.closest('button:not(.ex-drop)'))return;
        if(!selected&&td.classList.contains('ex-clash')){clashAt=td.dataset.day+'/'+td.dataset.p;fix=0;refresh();return;}
        place();
      };
      td.ondragover=e=>{if(selected){e.preventDefault();td.classList.add('ex-over');}};
      td.ondragleave=()=>td.classList.remove('ex-over');
      td.ondrop=e=>{e.preventDefault();if(e.dataTransfer.getData('text/plain')===selected)place();};
    }
    return clashes>0;
  }
  return draw;
}

export function renderExam(data,opts) {
  const {action,moved,app,workHeader,esc,button,table,$,on,run,printPages}=opts;
  const redraw=()=>renderExam(data,{...opts,action:'get',moved:null});
  if(!$('exam-styles')){
    const css=document.createElement('link');
    Object.assign(css,{id:'exam-styles',rel:'stylesheet',href:'exam.css'});
    document.head.append(css);
  }
  leave=null;
  const tab=TABS[location.hash]??'period';
  if(tab!=='roster'||!data.slots.length)rosterMode='sheet';
  const absentTotal=data.slots.reduce((n,s)=>n+s.groups.filter(g=>g.kind!=='자습실').reduce((m,g)=>m+g.people.filter(p=>data.absent?.[s.id]?.[p.id]).length,0),0);
  const {subjects,students,issues,term,round,rooms,entries,slots,year,grade}=data;
  const special=data.special??[];
  // 별도 고사실: 특별 관리 학생이 시험 있는 교시에만 따로 앉는 방 (피그마 408:21836, decisions 35)
  const kinds=['고사실','자습실','별도 고사실'];
  const lists=kinds.map(kind=>rooms.filter(r=>r.kind===kind));
  const seats=lists.map(list=>list.reduce((n,r)=>n+r.capacity,0));
  // 고사실은 수강신청 전에도 넣어 둘 수 있어 이 탭에서는 막는 말이 아니라 안내로 (CSS로 노란 띠)
  const emptySchedule=tab==='schedule'&&!students.length&&!subjects.length&&!entries.length;
  const showGuide=emptySchedule||(!slots.length&&(tab==='assign'||tab==='roster'));
  const warnings=issues.filter(w=>!(showGuide&&!students.length&&/수강신청 결과를 올려/.test(w)))
    .map(w=>tab==='rooms'&&/수강신청 결과를 올려/.test(w)?'수강신청 결과를 아직 올리지 않았어요. 고사실은 먼저 넣어 둬도 돼요.':w);
  if(data.stale) warnings.push('명단이나 일정이 달라졌어요. 확인 후 실을 다시 배정해 주세요.');
  const nameOf=new Map(subjects.map(c=>[c.key,c.name]));
  const courseName=g=>g.kind==='자습실'?'시험 없는 학생':g.kind==='별도 고사실'?[...new Set(g.people.map(s=>nameOf.get(s.course)??s.course))].join('·'):nameOf.get(g.course)??g.course;
  const subjectOf=(g,s)=>s.course?nameOf.get(s.course)??s.course:courseName(g); // 별도 고사실은 학생마다 자기 과목
  // 날짜: 저장한 날 + 시험을 넣은 날 (교시 수는 넣은 교시보다 작지 않게)
  const dayMap=new Map((data.days??[]).map(d=>[d.date,d.periods]));
  for(const e of entries) if(e.date) dayMap.set(e.date,Math.max(dayMap.get(e.date)??3,e.period));
  const dayList=[...dayMap].sort(([a],[b])=>a.localeCompare(b)).map(([date,periods])=>({date,periods}));
  const times=data.times;
  const periodCount=Math.max(3,times?.length??0,...dayList.map(d=>d.periods));
  const removable=periodCount>3&&!entries.some(e=>e.period>=periodCount);
  // 한 시간에 가장 많이 보는 학생
  const bySlot=new Map();
  for(const e of entries){const c=subjects.find(x=>x.key===e.key);if(!c)continue;const k=e.date+'/'+e.period;if(!bySlot.has(k))bySlot.set(k,new Set());c.members.forEach(s=>bySlot.get(k).add(s.id));}
  const peak=Math.max(0,...[...bySlot.values()].map(s=>s.size));
  const exams=[[1,1],[1,2],[2,1],[2,2]];
  const seg=(attrs,items)=>`<div class="ex-seg">${items.map(([label,attr,on])=>`<button type="button" ${attr} aria-pressed="${on}">${label}</button>`).join('')}</div>`;
  function dayPeriods(d,i,used){
    if(periodCount<=6)return seg('',[1,2,3,4,5,6].map(n=>[n,`data-day-periods="${i}" data-n="${n}" ${n<used?'disabled':''}`,n===d.periods]));
    const options=Array.from({length:periodCount},(_,j)=>j+1).map(n=>`<option ${n<used?'disabled':''} ${n===d.periods?'selected':''}>${n}</option>`);
    return `<select aria-label="${i+1}일차 교시 수" data-day-count="${i}">${options.join('')}</select>`;
  }
  const header={
    period:['',button('ex-next','다음: 고사실',true)],
    rooms:[`자리 ${seats[0]}석`,(rooms.length?button('ex-room-list-edit','목록 편집'):'')+button('ex-room-add','+ 고사실 더하기')+button('ex-next','다음: 시험 시간표',true)],
    schedule:['<span id="ex-clashes" class="ex-warn"></span>',button('allocate','다음: 고사실 배정',true)],
    assign:['<span id="ex-slot-status"></span>',(slots.length?button('ex-cancel-move','취소')+button('ex-redo','다시 나누기'):'')+button('ex-next','다음: 출석부',true)],
    roster:!slots.length?['','']:rosterMode==='print'?['<span id="ex-print-count"></span>',button('ex-pdf-many','PDF로 저장')+button('ex-print-many','모두 인쇄',true)]:
      rosterMode==='absent'?[absentTotal?`<span class="ex-warn">결시 ${absentTotal}명</span>`:'',button('ex-absent-save','결시생 명단 저장',true)]:
      ['',button('ex-pdf','PDF로 저장')+button('ex-print','인쇄',true)],
  }[tab];
  const next={period:'#/exam/rooms',rooms:'#/exam/schedule',assign:'#/exam/roster'}[tab];
  const roster=subjects.length?table('선택 묶음 · 과목|응시 인원|배정 확인 필요|응시 명단',subjects.map(c=>[
    esc(c.key+(c.unspecified?' (학기 미지정)':'')),c.members.length+'명',c.missing.length?`<details><summary>${c.missing.length}명 확인</summary>${esc(c.missing.join(', '))}</details>`:'없음',
    `<details><summary>명단 보기</summary>${esc(c.members.map(s=>s.no+' '+s.name).join(', '))}</details>`
  ])):`<p class="ex-note">${term}학기에 표시할 과목이 없어요. 다른 학기를 선택하거나 <a href="#/work/upload/enroll">수강신청 결과</a>와 <a href="#/curriculum/plans">이동반 구성</a>을 확인해 주세요.</p>`;
  const roomLine=r=>r.name+', '+(r.rows?r.columns+' × '+r.rows:r.capacity)+(r.location?', '+r.location:'');
  const noSlots=()=>!students.length?
    appearance.empty('','수강신청 결과를 먼저 올려 주세요','학생별 응시 과목을 확인한 뒤 고사실을 배정할 수 있어요.','#/work/upload/enroll','수강신청 결과 올리기','upload'):
    appearance.empty('','아직 고사실을 나누지 않았어요',(data.stale?'명단이나 일정이 달라졌어요. ':'')+'시험 시간표를 확인한 뒤 고사실을 배정해 주세요.','#/exam/schedule','시험 시간표로 이동');
  app.innerHTML=`<section class="ex-work ex-tab-${tab} ${tab==='rooms'||showGuide?'gyo-full':''} ${showGuide?'ex-no-slots':''}">${workHeader('고사',{status:header[0],action:header[1]})}
    <p role="alert" id="task-error">${esc(warnings.join(' '))}</p>
    <div class="ex-body">
    <div data-tab="period" class="ex-form">
      <div class="ex-line"><div><h2>시험</h2><p>${year}학년도</p></div><div>${seg('',exams.map(([t,r])=>[`${t}학기 ${r}회고사`,`data-term="${t}" data-round="${r}"`,t===term&&r===round]))}</div></div>
      <div class="ex-line"><div><h2>보는 학생</h2></div><div><p><b>${grade}학년 ${students.length}명</b> <span class="ex-gray">수강신청 결과로 학생마다 볼 과목을 알아요</span></p>
        <details id="ex-roster"><summary>${term}학기 시험 과목 ${subjects.length}개${subjects.some(c=>c.missing.length)?' · 배정 확인 필요':''}</summary>
        ${subjects.some(c=>c.unspecified)?'<p>학기 미지정 과목은 두 학기에 표시됩니다. 이번 학기에 시험을 보는 과목만 시간표에 넣으세요.</p>':''}
        ${roster}${subjects.some(c=>c.missing.length)?'<a href="#/work/assign">학생 배정 확인하기</a>':''}</details></div></div>
      <div class="ex-line"><div><h2>시험 날짜</h2><p>날마다 교시 수를 정해요</p></div><div id="ex-days">
        ${dayList.map((d,i)=>{const used=Math.max(0,...entries.filter(e=>e.date===d.date).map(e=>e.period));return `<div class="ex-day"><b>${i+1}일차</b>
          <label class="ex-date"><span>${dotted(d.date)}</span><input type="date" data-day-date="${i}" value="${d.date}" aria-label="${i+1}일차 날짜"></label><span class="ex-gray">교시</span>
          ${dayPeriods(d,i,used)}
          ${used?'':`<button type="button" class="ex-x" data-day-remove="${i}" aria-label="${i+1}일차 빼기">×</button>`}</div>`;}).join('')}
        ${button('ex-new-day','+ 날짜 더하기')}</div></div>
      <div class="ex-line"><div><h2>교시 시간</h2><p>모든 날에 같게 써요</p></div><div id="ex-times">
        ${Array.from({length:periodCount},(_,i)=>{
          const [a,b]=timeOf(times,i+1);
          const remove=removable&&i===periodCount-1?`<button type="button" class="ex-x" id="ex-remove-time" aria-label="${periodCount}교시 삭제">×</button>`:'';
          return `<div class="ex-time"><b>${i+1}교시</b><input data-time="${i}" value="${a}" aria-label="${i+1}교시 시작" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" required><span class="ex-gray">–</span><input data-time="${i}" value="${b}" aria-label="${i+1}교시 끝" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" required><span class="ex-gray">${minutes(b)-minutes(a)}분</span>${remove}</div>`;
        }).join('')}
        ${periodCount<MAX_PERIODS?button('ex-new-time','+ 교시 추가'):'<span class="ex-gray">최대 12교시까지 추가할 수 있어요.</span>'}</div></div>
      <div class="ex-line"><div><h2>감독</h2><p>1년 동안 같게 써요</p></div><div><fieldset id="annual"></fieldset></div></div>
    </div>
    <div data-tab="rooms" class="ex-roomtab">
      <div class="ex-bar" ${rooms.length?'':'hidden'}><div class="ex-chips">${[['전체',rooms.length],...kinds.map((k,i)=>[k,lists[i].length])].map(([k,n],i)=>`<button type="button" data-room-filter="${k}" aria-pressed="${!i}">${k} <span>${n}</span></button>`).join('')}</div>
        ${peak?`<span class="ex-gray">한 시간에 가장 많이 보는 학생 ${peak}명</span>`:''}</div>
      <div class="ex-scroll"><table class="ex-table" ${rooms.length?'':'hidden'}><thead><tr><th>이름</th><th>위치</th><th>쓰는 곳</th><th>책상 배치</th><th>자리</th></tr></thead><tbody id="ex-room-rows">
        ${rooms.map(r=>`<tr data-room-kind="${r.kind}"><td><b>${esc(r.name)}</b></td><td class="ex-gray">${esc(r.location||'')}</td><td><span class="ex-pill${r.kind==='별도 고사실'?' ex-pill-apart':''}">${r.kind}</span></td><td class="ex-gray">${r.rows?`${r.columns}줄 × ${r.rows}`:'—'}</td><td>${r.capacity}</td></tr>`).join('')}</tbody></table>
      ${lists[2].length?`<section id="ex-apart-box" class="ex-apart"><header><b>별도 고사실 학생</b><span class="ex-gray">${term}학기 ${round}회</span><span>${special.length}명</span></header>
        <div class="ex-apart-line">${special.map(id=>{const s=students.find(x=>x.id===id);return `<button type="button" class="ex-apart-chip" data-apart-remove="${esc(id)}" aria-label="${esc(s?s.no+' '+s.name:id)} 빼기">${esc(s?s.no+' '+s.name:id)}<span aria-hidden="true">×</span></button>`;}).join('')}
          <input id="ex-apart-add" list="ex-apart-list" placeholder="학번이나 이름으로 더하기" aria-label="별도 고사실 학생 더하기"><datalist id="ex-apart-list">${students.filter(s=>!special.includes(s.id)).map(s=>`<option value="${esc(s.no+' '+s.name)}"></option>`).join('')}</datalist></div>
        <p class="ex-gray">시험이 있는 교시에만 ${esc(lists[2].map(r=>r.name).join('·'))}에 앉고, 없는 교시는 자습실로 가요. 명단을 바꾸면 고사실을 다시 나눠요.</p></section>`:''}
      ${rooms.length?'':`<div id="ex-rooms-empty" class="gyo-empty" ${action==='rooms'?'hidden':''}>${appearance.art('inspect',120)}<h2>아직 고사실이 없어요</h2>
        <p>${grade}학년 교실을 한 번에 불러오거나, 시청각실 같은 실을 하나씩 더해요.</p><div class="gyo-empty-act">${button('ex-rooms-import','교실 한 번에 불러오기',true)}${button('ex-rooms-add','+ 고사실 더하기')}</div></div>`}
      <section id="ex-room-edit" class="ex-edit" ${action==='rooms'?'':'hidden'}><h2>교실 불러오기</h2>
        <fieldset id="ex-room-tools">
          <div class="ex-field"><span>교실</span><select id="ex-source" aria-label="불러올 교실"></select><button type="button" id="ex-toggle" class="ex-link">전체 해제</button></div>
          <div class="ex-field"><span></span><div id="ex-pick" role="group" aria-label="불러올 교실 고르기"></div></div>
          <div class="ex-field"><span>용도</span><div class="ex-seg" role="radiogroup" aria-label="용도">${kinds.slice(0,2).map((k,i)=>`<label><input type="radio" name="ex-kind" id="ex-kind-${i}" value="${i}" ${i?'':'checked'}>${k}</label>`).join('')}</div></div>
          <div class="ex-field"><span>자리</span><div class="ex-seg" role="radiogroup" aria-label="자리 세는 법"><label><input type="radio" name="ex-grid" id="ex-use-grid" checked>책상 배치</label><label><input type="radio" name="ex-grid" id="ex-use-cap">정원만</label><label${Object.keys(data.desks??{}).length?'':' title="운영 관리 › 책걸상에서 셀 학생·분반 자료가 없어요"'}><input type="radio" name="ex-grid" id="ex-use-desks" ${Object.keys(data.desks??{}).length?'':'disabled'}>책걸상 수</label></div>
            <span id="ex-grid-in" class="ex-gray"><input type="number" id="ex-width" value="4" min="1" max="12" required aria-label="가로 열 수" title="가로 열 수">×<input type="number" id="ex-height" value="7" min="1" max="99" required aria-label="세로 행 수" title="세로 행 수"></span>
            <label id="ex-cap-label" class="ex-gray">정원 <input type="number" id="ex-cap" value="25" min="1" max="999" required> 명</label><strong id="ex-size"></strong></div>
          <div class="ex-act"><button type="button" id="ex-bulk" class="ex-link" title="고른 용도 목록에 있는 실의 자리를 모두 이 값으로 바꿔요">자리 일괄 바꾸기</button>${button('ex-import','고른 실 더하기',true).replace('<button','<button title="이미 넣은 실은 빼고 더해요"')}</div>
          <p id="ex-feedback" role="status">${esc(data.roomWarnings.join(' '))}</p>
        </fieldset>
        <details id="ex-room-lists" ${rooms.length?'open':''}><summary><b>목록 보기·고치기</b><span class="ex-gray">${kinds.map((k,i)=>i<2||lists[i].length?`${k} <span data-room-count="${i}">${lists[i].length}</span>실`:'').filter(Boolean).join(' · ')}</span></summary>
        <div class="ex-rooms">${lists.map((list,i)=>i>=2&&!list.length?'':`<label><span>${kinds[i]}</span><textarea id="room${i}" rows="4" placeholder="예) ${['2-1 교실, 4 × 7, 본관 3층','시청각실, 40, 별관 1층','상담실, 4, 본관 1층'][i]}">${esc(list.map(roomLine).join('\n'))}</textarea></label>`).join('')}</div></details>
        <footer><span id="ex-undo-rooms">${button('undo-rooms','변경 취소')}</span>${button('save-rooms','실 목록 저장',true)}</footer>
      </section></div>
      <footer class="ex-sum"><b>고사실 ${lists[0].length}개 ${seats[0]}석 · 자습실 ${lists[1].length}개 ${seats[1]}석${lists[2].length?` · 별도 고사실 ${lists[2].length}개 ${seats[2]}석`:''}</b><span class="ex-gray">학생 ${students.length}명</span></footer>
    </div>
    <div data-tab="schedule" id="schedule">
      <aside id="ex-clash-panel" hidden></aside>
      <div id="ex-matrix"></div>
      ${emptySchedule?appearance.empty('ex-empty','응시 과목을 먼저 확인해 주세요','수강신청 결과를 올리면 시험 과목을 시간표에 배치할 수 있어요.','#/work/upload/enroll','수강신청 결과 올리기','upload'):
        `<p id="ex-empty" class="ex-note">${subjects.length?'<a href="#/exam">기간</a>에서 시험 날짜를 더한 뒤 과목을 칸에 놓아요.':'응시 과목을 먼저 확인해 주세요.'}</p>`}
      <div class="ex-bankrow"><strong>아직 안 넣은 과목</strong><span id="ex-choice" class="ex-gray" aria-live="polite"></span></div>
      <div id="ex-bank"></div>
      <footer class="ex-foot"><details id="ex-lines"><summary>목록으로 고치기</summary><div id="dates"></div>${button('add-date','＋ 시험 추가')}</details>
        <span id="ex-state" class="ex-gray">${slots.length?'고사실 배정 완료 · '+slots.length+'개 교시':entries.length?'일정 저장됨':''}</span><span id="ex-undo-dates">${button('undo-dates','변경 취소')}</span>${button('save-dates','일정 저장')}</footer>
    </div>
    <div data-tab="assign" id="preview">${slots.length?`
      <div class="ex-bar"><div id="ex-day-seg"></div><div id="ex-period-seg"></div><span id="ex-slot-note" class="ex-gray"></span></div>
      <div id="ex-away"></div><div id="ex-overflow"></div>
      <h3>고사실</h3><div class="ex-cards" id="ex-board"></div>
      <h3>자습실</h3><div class="ex-cards" id="ex-study"></div>
      ${lists[2].length?'<h3>별도 고사실</h3><div class="ex-cards" id="ex-apart"></div>':''}
      <div id="ex-detail"></div>`:tab==='assign'?noSlots():''}
      <div id="ex-staff-box"></div>
    </div>
    <div data-tab="roster" data-mode="sheet" class="ex-roster">${slots.length?`
      <aside><select id="ex-slot" aria-label="시험 시간"></select><div id="ex-room-list"></div>${button('ex-absent-open','결시생 표시')}${button('print-slot','이 시간 출석부 모두 인쇄')}</aside>
      <div class="ex-paperbox"><div id="ex-sheet"></div></div>`:tab==='roster'?noSlots():''}
    </div>${slots.length?`
    <div data-tab="roster" data-mode="print" class="ex-roster">
      <aside><div class="ex-seg">${[['slot','이 시간'],['day','하루'],['all','기간 전체']].map(([k,l])=>`<button type="button" data-scope="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
        <select id="ex-print-at" aria-label="인쇄할 시간"></select><div id="ex-print-list"></div><p class="ex-gray">빈 고사실은 빼고 인쇄해요</p></aside>
      <div class="ex-paperbox"><div id="ex-thumbs"></div></div>
    </div>
    <div data-tab="roster" data-mode="absent" class="ex-absent">
      <div class="ex-bar"><select id="ex-absent-slot" aria-label="시험 시간"></select><div class="ex-chips" id="ex-absent-rooms"></div><span class="ex-gray">시험이 끝난 뒤 표시해요</span></div>
      <div class="ex-scroll" id="ex-absent-box"><table><thead><tr><th>번호</th><th>학번</th><th>이름</th><th>과목</th><th>결시</th><th>사유</th></tr></thead><tbody id="ex-absent-rows"></tbody></table></div>
      <footer class="ex-sum"><b id="ex-absent-sum"></b><span class="ex-gray" id="ex-absent-note">결시생은 따로 시험 볼 명단으로 이어져요</span></footer>
    </div>`:''}
    <section data-tab="roster" data-mode="sheet" class="ex-more"><h2>다른 출력물</h2>
      <div class="ex-tools">${button('exam-book','시험 시간표와 고사실 출석부 저장')} ${button('study-book','자습실 출석부 저장')}${lists[2].length?' '+button('apart-book','별도 고사실 출석부 저장'):''} ${button('print-all','전체 출석부 인쇄')}</div>
      <div id="ex-reports-box"></div></section>
    </div></section>`;
  for(const el of app.querySelectorAll('[data-tab]'))el.hidden=el.dataset.tab!==tab||!!el.dataset.mode&&el.dataset.mode!==rosterMode;
  // 출석부 탭을 다시 누르면 미리보기·결시 보기에서 종이 한 장 보기로 돌아온다
  const rosterLink=app.querySelector('.gyo-title a[href="#/exam/roster"]');
  if(tab==='roster'&&rosterLink)rosterLink.onclick=e=>{if(rosterMode!=='sheet'){e.preventDefault();rosterMode='sheet';redraw();}};
  if(next)$('ex-next').onclick=()=>{location.hash=next;};
  const segments=[...app.querySelectorAll('[data-term]')];
  for(const el of segments)el.onclick=()=>{
    const t=+el.dataset.term,r=+el.dataset.round;
    if(t!==term)run('rooms',{term:t,rooms,round:r});
    else if(r!==round)run('round',r);
  };
  // 시험 날짜·교시 시간: 바꾸면 바로 저장한다
  const readTimes=()=>{
    const inputs=[...$('ex-times').querySelectorAll('input')];
    if(!inputs.every(el=>el.reportValidity()))return null;
    return Array.from({length:inputs.length/2},(_,i)=>[inputs[2*i].value,inputs[2*i+1].value]);
  };
  const saveDays=async(list,count=periodCount)=>{
    const t=readTimes();
    if(!t)return;
    if(count>t.length){
      const next=nextTime(t);
      if(!next){
        $('task-error').textContent='교시를 추가하려면 마지막 교시가 23:59보다 일찍 끝나도록 조정해 주세요.';
        $('task-error').scrollIntoView({block:'nearest'});
        return;
      }
      t.push(next);
    }
    return run('days',{days:list,times:t.slice(0,count)});
  };
  // 마지막 교시까지 운영하는 날만 늘리고 단축일은 그대로 둔다.
  on('ex-new-time',async()=>{
    const days=dayList.map(d=>d.periods===periodCount?{...d,periods:periodCount+1}:d);
    if(await saveDays(days,periodCount+1)){
      const start=$('ex-times')?.querySelector(`[data-time="${periodCount}"]`);
      start?.focus();
      start?.select();
    }
  });
  on('ex-remove-time',()=>saveDays(dayList.map(d=>({...d,periods:Math.min(d.periods,periodCount-1)})),periodCount-1));
  for(const el of app.querySelectorAll('[data-day-date]')){
    el.onclick=()=>el.showPicker?.();
    el.onchange=()=>{if(el.value)saveDays(dayList.map((d,i)=>i===+el.dataset.dayDate?{...d,date:el.value}:d));};
  }
  const changePeriods=(index,n)=>saveDays(dayList.map((d,i)=>i===index?{...d,periods:n}:d),Math.max(periodCount,n));
  for(const el of app.querySelectorAll('[data-day-periods]'))el.onclick=()=>changePeriods(+el.dataset.dayPeriods,+el.dataset.n);
  for(const el of app.querySelectorAll('[data-day-count]'))el.onchange=()=>changePeriods(+el.dataset.dayCount,+el.value);
  for(const el of app.querySelectorAll('[data-day-remove]'))el.onclick=()=>saveDays(dayList.filter((_,i)=>i!==+el.dataset.dayRemove));
  $('ex-new-day').onclick=()=>{
    // 마지막 날 다음 평일 (없으면 오늘)
    const last=dayList.at(-1)?.date;
    const d=last?new Date(last+'T00:00:00'):new Date();
    if(last)do d.setDate(d.getDate()+1);while([0,6].includes(d.getDay()));
    const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    saveDays([...dayList,{date,periods:periodCount}]);
  };
  for(const el of $('ex-times').querySelectorAll('input'))el.onchange=()=>saveDays(dayList);
  for(const el of app.querySelectorAll('[data-room-filter]'))el.onclick=()=>{
    for(const b of app.querySelectorAll('[data-room-filter]'))b.setAttribute('aria-pressed',String(b===el));
    for(const row of $('ex-room-rows').querySelectorAll('[data-room-kind]'))row.hidden=el.dataset.roomFilter!=='전체'&&row.dataset.roomKind!==el.dataset.roomFilter;
  };
  const openEditor=()=>{$('ex-rooms-empty')?.setAttribute('hidden','');$('ex-room-edit').hidden=false;$('ex-room-edit').scrollIntoView({block:'start'});};
  on('ex-room-list-edit',openEditor);
  on('ex-rooms-import',openEditor);
  on('ex-rooms-add',()=>$('ex-room-add')?.click());
  if(tab==='rooms')setupRoomAdd({$,button,rooms,run,action});
  for(const row of $('ex-room-rows').querySelectorAll('tr'))row.onclick=openEditor;
  // 별도 고사실 학생: 학번·'학번 이름'·이름(한 명일 때)으로 더하고, 칩의 ×로 뺀다
  if($('ex-apart-add'))$('ex-apart-add').onchange=e=>{
    const v=e.target.value.trim();
    const hit=students.filter(s=>s.no+' '+s.name===v||s.no===v||s.name===v);
    if(hit.length!==1){$('task-error').textContent=hit.length?'같은 이름이 여럿이에요. 학번으로 골라 주세요.':'학생을 찾지 못했어요. 학번이나 이름을 확인해 주세요.';return;}
    if(!special.includes(hit[0].id))run('special',{ids:[...special,hit[0].id]});
  };
  for(const el of app.querySelectorAll('[data-apart-remove]'))el.onclick=()=>run('special',{ids:special.filter(id=>id!==el.dataset.apartRemove)});
  // 별도 고사실이 없으면 편집 칸을 그리지 않는다 → 그 종류는 지금 목록 그대로
  const readRooms=()=>lists.flatMap((list,i)=>!$('room'+i)?list:$('room'+i).value.split('\n').filter(l=>l.trim()).map(l=>{
    const [name,n,...rest]=l.split(',');
    const location=rest.join(',').trim();
    const where=location?{location}:{};
    const shape=n?.trim().match(/^(\d+)\s*[×xX*]\s*(\d+)$/);
    if(shape){
      const columns=+shape[1],rows=+shape[2];
      return {name:name.trim(),capacity:columns*rows,kind:kinds[i],columns,rows,...where};
    }
    return {name:name.trim(),capacity:Number(n),kind:kinds[i],...where};
  }));
  const readDates=()=>[...$('dates').children].map(row=>{
    const [date,period,course]=row.children;
    return {date:date.value,period:+period.value,key:course.value};
  });
  function addDate(entry={}) {
    const row=document.createElement('div');
    row.className='ex-row';
    row.innerHTML='<input type="date" aria-label="시험일"><select aria-label="교시"></select><select aria-label="시험 과목"></select><button type="button">삭제</button>';
    const [date,period,course,remove]=row.children;
    date.value=entry.date??'';
    for(let i=1;i<=MAX_PERIODS;i++) period.add(new Option(i+'교시',i));
    period.value=entry.period??1;
    if(entry.key&&!subjects.some(c=>c.key===entry.key)) course.add(new Option('다시 확인 · '+entry.key,entry.key));
    for(const c of subjects) course.add(new Option(c.key+' · '+c.members.length+'명',c.key));
    if(entry.key) course.value=entry.key;
    remove.onclick=()=>{row.remove(); refresh();};
    $('dates').append(row);
  }
  const initialState=$('ex-state').textContent;
  const dis=(id,v)=>{const el=$(id);if(el)el.disabled=v;};
  let conflict=false;
  const separate=[...(data.separate??[])];
  const changed=dates=>JSON.stringify(dates)!==JSON.stringify(entries)||JSON.stringify(separate)!==JSON.stringify(data.separate??[]);
  function refresh(){
    const dates=readDates();
    for(let i=separate.length-1;i>=0;i--){
      const r=separate[i];
      const keys=dates.filter(d=>d.date===r.date&&d.period===r.period).map(d=>d.key);
      if(JSON.stringify(keys)!==JSON.stringify(r.keys))separate.splice(i,1);
    }
    const dirty=changed(dates);
    const roomDirty=lists.some((_,i)=>$('room'+i)&&$('room'+i).value!==$('room'+i).defaultValue); // 별도 고사실 칸은 없을 수 있다
    $('preview').hidden=tab!=='assign'||dirty||roomDirty;
    $('ex-state').textContent=roomDirty?'실 목록 편집 중':dirty?'일정 편집 중':initialState;
    $('annual').disabled=dirty||roomDirty;
    for(const el of segments)el.disabled=dirty||roomDirty;
    $('save-rooms').disabled=!roomDirty;
    dis('ex-room-add',dirty||roomDirty);
    $('ex-undo-dates').hidden=!dirty;
    $('ex-undo-rooms').hidden=!roomDirty;
    $('save-dates').disabled=roomDirty||!dirty;
    $('save-dates').hidden=$('ex-state').hidden=!dirty&&tab==='schedule'; // 시안에는 저장 버튼이 없다 ('다음'이 저장한다)
    dis('allocate',roomDirty||!dates.length);
    $('add-date').disabled=roomDirty||!subjects.length;
    for(const el of $('dates').querySelectorAll('input,select,button')) el.disabled=roomDirty;
    for(const i of [0,1,2]) if($('room'+i))$('room'+i).disabled=dirty;
    $('ex-room-tools').disabled=dirty;
    conflict=draw(dates,roomDirty);
    if(conflict){
      $('save-dates').disabled=true;
      dis('allocate',true);
    }
    leave=roomDirty?()=>run('rooms',{term,rooms:readRooms()}):!dirty?null:
      conflict?()=>confirmAsk('고친 시험 시간표를 버리고 옮길까요?',{detail:'겹치는 시험이 있어 시간표를 저장할 수 없어요.',yes:'버리고 옮기기',warning:true}):()=>run('schedule',{entries:dates,separate});
    $('task-error').textContent=[...warnings,conflict&&tab!=='schedule'?'겹치는 과목을 다른 교시로 옮겨 주세요.':roomDirty?'실 목록을 저장해야 시간표를 고칠 수 있어요.':dirty&&tab!=='schedule'?'학기나 실을 바꾸려면 일정을 먼저 저장하세요.':''].filter(Boolean).join(' ');
  }
  const draw=initPlanner({data,$,esc,button,readRooms,addDate,refresh,dayList,times,separate});
  entries.forEach(addDate);
  on('undo-dates',()=>{
    separate.splice(0,separate.length,...(data.separate??[]));
    $('dates').replaceChildren();
    entries.forEach(addDate);
    refresh();
  });
  on('undo-rooms',()=>{
    $('ex-feedback').textContent='';
    for(const i of [0,1,2]) if($('room'+i))$('room'+i).value=$('room'+i).defaultValue;
    refresh();
  });
  on('add-date',()=>{
    const dates=readDates();
    const next=subjects.find(c=>!dates.some(d=>d.key===c.key));
    addDate({date:dates.at(-1)?.date,period:Math.min(12,(dates.at(-1)?.period??0)+1),key:next?.key});
    refresh();
    $('ex-lines').open=true;
    $('dates').lastElementChild.firstElementChild.focus();
  });
  for(const id of ['dates','room0','room1']) on(id,refresh,'input');
  on('save-rooms',()=>run('rooms',{term,rooms:readRooms()}));
  on('save-dates',()=>run('schedule',{entries:readDates(),separate}));
  // 다음: 고사실 배정 — 고친 일정이 있거나 아직 안 나눴을 때만 새로 나눈다 (손으로 옮긴 자리를 지키려고)
  if($('allocate'))$('allocate').onclick=async()=>{
    const dates=readDates();
    if(!slots.length||changed(dates)){if(!await run('allocate',{entries:dates,separate}))return;}
    location.hash='#/exam/assign';
  };
  if($('ex-redo'))$('ex-redo').onclick=async()=>{if(await confirmAsk('고사실을 다시 나눌까요?',{detail:'손으로 옮긴 자리가 처음 나눈 대로 돌아가요.',yes:'다시 나누기',warning:true}))run('allocate',entries);};
  refresh();
  const staffContext={esc,$,on,button,table,run,printPages,action};
  if(!slots.length){setupStaff(data,staffContext);return;}

  // 고사실 배정 · 출석부: 같은 시험 시간을 본다
  if(pick.key!==data.planKey)pick.slot=0;
  pick.key=data.planKey;
  if(moved)pick.slot=Math.max(0,slots.findIndex(s=>s.id===moved.slot));
  pick.slot=Math.min(pick.slot,slots.length-1);
  const supervisor=(slot,g)=>{
    if(data.staff?.conflicts?.some(x=>x.grade===grade&&x.slot===slot.id))return '';
    const rows=data.staff?.config?.rows??[];
    const j=rows.filter(r=>r.slot===slot.id&&r.room===g.name).sort((a,b)=>a.role-b.role)[0];
    return j?data.staff.teachers.find(t=>t.id===j.teacher)?.name??'':'';
  };
  // 화면과 인쇄가 좌석 번호와 페이지 경계를 공유한다.
  const PER=28;
  const sheet=(slot,g,page)=>{
    if(page==null)return Array.from({length:Math.max(1,Math.ceil(g.people.length/PER))},(_,i)=>sheet(slot,g,i)).join('');
    const start=page*PER;
    const rows=g.people.slice(start,start+PER).map((s,i)=>[start+i+1,esc(s.no),esc(s.name),esc(g.kind==='자습실'?'자습':subjectOf(g,s)),'','']);
    const half=Math.ceil(rows.length/2);
    const column=part=>table('좌석|학번|이름|과목|출결|비고',part);
    return `<article class="ex-sheetpaper"><h2>${g.kind} 출석부</h2><p class="ex-sub">${esc(data.schoolName?data.schoolName+' · ':'')}${year}학년도 ${term}학기 ${round}회고사</p>
    <div class="ex-info"><span>${md(slot.date)} ${slot.period}교시 · ${esc(g.name)}${g.kind!=='자습실'?' · '+esc(courseName(g)):''}</span><span>${g.people.length}명</span></div>
    <div class="ex-roster-cols">${column(rows.slice(0,half))}${rows.length>half?column(rows.slice(half)):""}</div>
    <p class="ex-sign">${g.kind==='자습실'?'담당':'감독'} 교사 ${esc(supervisor(slot,g))||'<span class="ex-blank"></span>'} (서명)</p></article>`;
  };
  const slotDays=[...new Set(slots.map(s=>s.date))];
  // 이 시간에 n명을 더 받을 수 있는 같은 용도의 실 → 옮긴 뒤 인원 (빈 실이거나 같은 과목만: 한 실에 두 과목을 섞지 않는다)
  const roomsFor=(slot,g,n)=>new Map(rooms.filter(r=>r.kind===g.kind&&r.name!==g.name).flatMap(r=>{
    const other=slot.groups.find(u=>u.name===r.name),have=other?.people.length??0;
    return (!other||other.course===g.course)&&have+n<=r.capacity?[[r.name,have+n]]:[];
  }));
  let moving=null; // 옮기는 중인 실 (slot.groups 번호)
  function markTargets(){
    const slot=slots[pick.slot],g=slot.groups[moving];
    const fit=g?roomsFor(slot,g,g.people.length):new Map();
    for(const card of app.querySelectorAll('#preview .ex-card')){
      const after=fit.get(card.dataset.room);
      card.classList.toggle('ex-target',after!=null);
      card.classList.toggle('ex-source',!!g&&card.dataset.room===g.name);
      card.classList.remove('ex-drop-on');
      card.querySelector('small').textContent=after!=null?`여기에 놓으면 ${after} / ${card.dataset.cap}`:'';
    }
    const exam=slot.groups.filter(u=>u.kind!=='자습실');
    const total=exam.reduce((n,u)=>n+u.people.length,0);
    const overs=slots.reduce((n,s)=>n+s.groups.filter(u=>u.people.length>u.capacity).length,0);
    if(!$('ex-slot-status'))return;
    $('ex-slot-status').className=g?'ex-gray':overs?'ex-bad':'';
    $('ex-slot-status').textContent=g?`${josa(courseName(g)+' '+g.people.length+'명',['을','를'])} 옮기는 중`:overs?`자리 넘침 ${overs}`:`응시 ${total}명 · 자습 ${students.length-total}명`;
    $('ex-cancel-move').hidden=!g;
    $('ex-redo').hidden=!!g;
  }
  if($('ex-cancel-move'))$('ex-cancel-move').onclick=()=>{moving=null;markTargets();};
  function showSlot(){
    const slot=slots[pick.slot];
    $('ex-away').innerHTML=slot.away?.length?`<details open><summary>따로 시험 ${new Set(slot.away.map(s=>s.id)).size}명</summary>${slot.away.map(s=>`<p>${esc(s.no)} ${esc(s.name)} · 지금 보는 과목 ${esc(s.sits)} · 따로 볼 과목 ${esc(s.course)}</p>`).join('')}</details>`:'';
    const exam=slot.groups.filter(g=>g.kind==='고사실');
    moving=null;
    const courses=[...new Set(exam.map(g=>g.course))];
    const groups=new Set(courses.map(k=>k.split(' · ')[0]));
    $('ex-slot-note').textContent=courses.length===1?courseName(exam[0]):(groups.size===1?[...groups][0]+' ':'')+courses.length+'과목';
    const segOf=(items)=>`<div class="ex-seg">${items.map(([label,i,on])=>`<button type="button" data-slot="${i}" aria-pressed="${on}">${label}</button>`).join('')}</div>`;
    $('ex-day-seg').innerHTML=segOf(slotDays.map(d=>{const [,m,dd]=d.split('-');return [`${+m}/${+dd} ${wd(d)}`,slots.findIndex(s=>s.date===d),d===slot.date];}));
    $('ex-period-seg').innerHTML=segOf(slots.map((s,i)=>[s,i]).filter(([s])=>s.date===slot.date).map(([s,i])=>[s.period+'교시',i,i===pick.slot]));
    for(const el of app.querySelectorAll('[data-slot]'))el.onclick=()=>{pick.slot=+el.dataset.slot;$('ex-slot').value=pick.slot;showSlot();};
    // 카드: 이 시간에 쓰는 실은 누를 수 있고, 안 쓰는 실은 흐리게
    const used=new Map(slot.groups.map((g,i)=>[g.name,i]));
    // 과목 한 덩어리는 카드째 끌어(또는 과목 줄을 눌러) 다른 카드에 놓는다 (피그마 164:12468)
    const cards=kind=>[...rooms.filter(r=>r.kind===kind),...slot.groups.filter(g=>g.kind===kind&&!rooms.some(r=>r.name===g.name))].map(r=>{
      if(!used.has(r.name))return `<div class="ex-card ex-idle" data-room="${esc(r.name)}" data-cap="${r.capacity}"><header><b>${esc(r.name)}</b><span>0 / ${r.capacity}</span></header><p class="ex-gray">${kind==='고사실'?'비어 있음':'이 시간엔 안 써요'}</p><small></small><i></i></div>`;
      const i=used.get(r.name),g=slot.groups[i],n=g.people.length;
      return `<button type="button" draggable="true" class="ex-card ${n>g.capacity?'ex-over':n===g.capacity?'ex-full':''}" data-group="${i}" data-room="${esc(g.name)}" data-cap="${g.capacity}" aria-pressed="false"><header><b>${esc(g.name)}</b><span>${n} / ${g.capacity}</span></header>
        ${kind==='별도 고사실'?Object.entries(Object.groupBy(g.people,s=>subjectOf(g,s))).map(([c,list])=>`<p data-pick title="눌러서 또는 끌어서 다른 실로 옮겨요"><span>${esc(c)}</span><span>${list.length}명</span></p>`).join(''):
          `<p data-pick title="눌러서 또는 끌어서 다른 실로 옮겨요"><span>${esc(courseName(g))}</span><span>${n}명</span></p>`}<small></small><i data-fill="${Math.min(100,n/g.capacity*100)}"></i></button>`;
    }).join('');
    $('ex-board').innerHTML=cards('고사실');
    $('ex-study').innerHTML=cards('자습실');
    if($('ex-apart'))$('ex-apart').innerHTML=cards('별도 고사실');
    const drop=card=>{const g=slot.groups[moving];run('group',{slot:slot.id,from:g.name,to:card.dataset.room,ids:g.people.map(s=>s.id)});};
    for(const card of app.querySelectorAll('#preview .ex-card')){
      card.onclick=e=>{
        if(moving!=null){
          if(card.classList.contains('ex-target'))drop(card);
          else if(+card.dataset.group===moving){moving=null;markTargets();}
          return;
        }
        if(card.dataset.group==null)return;
        if(e.target.closest('[data-pick]')){moving=+card.dataset.group;markTargets();return;}
        selectRoom(+card.dataset.group);
      };
      card.ondragstart=e=>{moving=+card.dataset.group;e.dataTransfer.setData('text/plain',card.dataset.room);e.dataTransfer.effectAllowed='move';markTargets();};
      card.ondragend=()=>{moving=null;markTargets();};
      card.ondragover=e=>{if(card.classList.contains('ex-target')){e.preventDefault();card.classList.add('ex-drop-on');}};
      card.ondragleave=()=>card.classList.remove('ex-drop-on');
      card.ondrop=e=>{e.preventDefault();if(card.classList.contains('ex-target'))drop(card);};
    }
    // 자리 넘침: 넘친 학생을 같은 과목의 빈자리나 빈 실로 옮기는 단추 (피그마 164:12745)
    const over=slot.groups.find(g=>g.people.length>g.capacity);
    const elsewhere=over?-1:slots.findIndex(s=>s.groups.some(g=>g.people.length>g.capacity));
    if(over){
      const n=over.people.length-over.capacity;
      const fit=roomsFor(slot,over,n);
      const to=[...fit.keys()].sort((a,b)=>fit.get(b)-fit.get(a))[0]; // 이미 같은 과목이 있는 실을 먼저
      const free=to&&rooms.find(r=>r.name===to).capacity-fit.get(to)+n;
      const left=to&&slot.groups.some(g=>g.name===to)?`${esc(to)}에 자리가 ${free}개 남아요`:to?`${esc(josa(to,['이','가']))} 비어 있어요`:'옮길 빈자리가 없어요. 고사실을 더하거나 다시 나눠요';
      $('ex-overflow').innerHTML=`<div class="ex-band"><p>${esc(over.name)}에 ${n}명이 넘어요. ${left}</p>${to?button('ex-overflow-move',esc(toward(to.replace(/\s*교실$/,'')))+' '+n+'명 옮기기'):''}</div>`;
      if(to)$('ex-overflow-move').onclick=()=>run('group',{slot:slot.id,from:over.name,to,ids:over.people.slice(over.capacity).map(s=>s.id)});
    }else if(elsewhere>=0){
      $('ex-overflow').innerHTML=`<div class="ex-band"><p>${md(slots[elsewhere].date)} ${slots[elsewhere].period}교시에 자리 넘침이 있어요</p>${button('ex-overflow-go','그 시간 보기')}</div>`;
      $('ex-overflow-go').onclick=()=>{pick.slot=elsewhere;$('ex-slot').value=pick.slot;showSlot();};
    }else $('ex-overflow').innerHTML='';
    markTargets();
    for(const bar of app.querySelectorAll('[data-fill]'))bar.style.setProperty('--fill',bar.dataset.fill+'%'); // 화면 보안 규칙이 style 속성을 막아서
    $('ex-detail').innerHTML='';
    const keep=moved&&slot.id===moved.slot?slot.groups.findIndex(g=>g.name===moved.to):-1;
    if(keep>=0)selectRoom(keep);
    // 출석부 목록
    const row=(g,i)=>`<button type="button" class="ex-row" data-sheet="${i}" aria-pressed="false"><span>${esc(g.name)}</span><span class="ex-gray">${g.kind==='자습실'?g.people.length+'명':esc(courseName(g))+' '+g.people.length}</span></button>`;
    const examRooms=[...rooms.filter(r=>r.kind==='고사실'),...exam.filter(g=>!rooms.some(r=>r.name===g.name))];
    const study=slot.groups.map((g,i)=>[g,i]).filter(([g])=>g.kind==='자습실');
    const apart=slot.groups.map((g,i)=>[g,i]).filter(([g])=>g.kind==='별도 고사실');
    $('ex-room-list').innerHTML=`<h3>고사실 ${examRooms.length}</h3>${examRooms.map(r=>used.has(r.name)?row(slot.groups[used.get(r.name)],used.get(r.name)):`<div class="ex-row ex-idle"><span>${esc(r.name)}</span><span>비어 있음</span></div>`).join('')}
      ${study.length?`<h3>자습실 ${study.length}</h3>${study.map(([g,i])=>row(g,i)).join('')}`:''}
      ${apart.length?`<h3>별도 고사실 ${apart.length}</h3>${apart.map(([g,i])=>row(g,i)).join('')}`:''}`;
    for(const el of $('ex-room-list').querySelectorAll('[data-sheet]'))el.onclick=()=>selectSheet(+el.dataset.sheet);
    $('print-slot').textContent=`이 시간 출석부 모두 인쇄 · ${slot.groups.length}장`;
    $('print-slot').onclick=()=>{printPick.scope='slot';rosterMode='print';redraw();};
    const named=slot.groups.findIndex(g=>g.name===sheetRoom); // 미리보기에서 누른 종이
    sheetRoom=null;
    selectSheet(keep>=0?keep:named>=0?named:+($('ex-room-list').querySelector('[data-sheet]')?.dataset.sheet??0));
  }
  function selectSheet(i){
    const slot=slots[pick.slot],g=slot.groups[i];
    for(const el of $('ex-room-list').querySelectorAll('[data-sheet]'))el.setAttribute('aria-pressed',String(+el.dataset.sheet===i));
    const pages=Math.max(1,Math.ceil(g.people.length/PER));
    const show=p=>{
      $('ex-sheet').innerHTML=sheet(slot,g,p)+`<p class="ex-pages"><button type="button" data-page="${p-1}" ${p?'':'disabled'} aria-label="앞쪽">‹</button>${p+1} / ${pages}쪽<button type="button" data-page="${p+1}" ${p<pages-1?'':'disabled'} aria-label="다음 쪽">›</button></p>`;
      for(const el of $('ex-sheet').querySelectorAll('[data-page]'))el.onclick=()=>show(+el.dataset.page);
    };
    show(0);
    if($('ex-print'))$('ex-print').onclick=()=>printPages(sheet(slot,g));
    if($('ex-pdf'))$('ex-pdf').onclick=()=>savePdf(`${slot.date} ${slot.period}교시 ${g.name} 출석부`,sheet(slot,g));
  }
  async function savePdf(name,html){
    const pages=document.createElement('div');
    pages.id='school-print';
    pages.innerHTML=html;
    document.body.append(pages);
    try{
      const res=await window.gyojeom.saveTimetablePdf({name,pageSize:'A4',landscape:false});
      if(res?.error||res?.saved)$('task-error').textContent=res.error??'PDF로 저장했어요 · '+res.saved;
    }finally{pages.remove();}
  }
  // 전체 인쇄 미리보기: 이 시간 · 하루 · 기간 전체에서 실마다 체크하고 작은 종이로 본다
  function showPrint(){
    const scope=printPick.scope,slot=slots[pick.slot];
    if(!slotDays.includes(printPick.day))printPick.day=slot.date;
    const scoped=scope==='slot'?[slot]:scope==='day'?slots.filter(s=>s.date===printPick.day):slots;
    const place=g=>{const i=rooms.findIndex(r=>r.name===g.name);return i<0?rooms.length:i;};
    const items=scoped.flatMap(s=>[...s.groups].sort((a,b)=>place(a)-place(b)).map(g=>({s,g,key:s.id+'|'+g.name})));
    const what=g=>(g.kind==='자습실'?'자습':esc(courseName(g)))+' '+g.people.length;
    for(const el of app.querySelectorAll('[data-scope]')){
      el.setAttribute('aria-pressed',String(el.dataset.scope===scope));
      el.onclick=()=>{printPick.scope=el.dataset.scope;showPrint();};
    }
    const at=$('ex-print-at');
    at.hidden=scope==='all';
    at.innerHTML=scope==='slot'?slots.map((s,i)=>`<option value="${i}">${md(s.date)} ${s.period}교시</option>`).join(''):slotDays.map(d=>`<option value="${d}">${md(d)}</option>`).join('');
    at.value=scope==='slot'?pick.slot:printPick.day;
    at.onchange=()=>{if(scope==='slot')pick.slot=+at.value;else printPick.day=at.value;showPrint();};
    // 실 목록 차례대로, 이 시간에 안 쓰는 고사실은 '비어 있음'으로 (인쇄에서 빠짐)
    const idle=scope==='slot'?rooms.filter(r=>r.kind==='고사실'&&!slot.groups.some(g=>g.name===r.name)).map(r=>({name:r.name,idle:true})):[];
    $('ex-print-list').innerHTML=scoped.map(s=>(scope==='slot'?'':`<h3>${md(s.date)} ${s.period}교시</h3>`)+[...s.groups,...idle].sort((a,b)=>place(a)-place(b)).map(g=>g.idle?
      `<label class="ex-check ex-idle"><input type="checkbox" disabled><span>${esc(g.name)}</span><span>비어 있음</span></label>`:
      `<label class="ex-check"><input type="checkbox" data-key="${esc(s.id+'|'+g.name)}" ${printPick.off.has(s.id+'|'+g.name)?'':'checked'}><span>${esc(g.name)}</span><span class="ex-gray">${what(g)}</span></label>`).join('')).join('');
    const chosen=()=>items.filter(it=>!printPick.off.has(it.key));
    function thumbs(){
      const list=chosen();
      $('ex-print-count').textContent=list.length+'장';
      $('ex-thumbs').innerHTML=list.map((it,i)=>`<button type="button" class="ex-thumb" data-thumb="${i}" aria-label="${esc(it.g.name)} 출석부 크게 보기"><div class="ex-mini">${sheet(it.s,it.g,0)}</div><span>${esc(it.g.name)} · ${what(it.g)}</span></button>`).join('')||'<p class="ex-gray">인쇄할 출석부를 골라요</p>';
      for(const el of $('ex-thumbs').querySelectorAll('[data-thumb]'))el.onclick=()=>{const it=list[+el.dataset.thumb];pick.slot=slots.indexOf(it.s);sheetRoom=it.g.name;rosterMode='sheet';redraw();};
      $('ex-print-many').disabled=$('ex-pdf-many').disabled=!list.length;
    }
    for(const el of $('ex-print-list').querySelectorAll('[data-key]'))el.onchange=()=>{printPick.off[el.checked?'delete':'add'](el.dataset.key);thumbs();};
    thumbs();
    $('ex-print-many').onclick=()=>printPages(chosen().map(it=>sheet(it.s,it.g)).join(''));
    $('ex-pdf-many').onclick=()=>savePdf((scope==='slot'?`${slot.date} ${slot.period}교시`:scope==='day'?printPick.day:`${year}학년도 ${term}학기 ${round}회고사`)+' 출석부',chosen().map(it=>sheet(it.s,it.g)).join(''));
  }
  // 결시생 표시: 고사실마다 학생별 결시 체크와 사유. 바꾸면 바로 작업 파일에 저장한다
  function showAbsent(){
    const slot=slots[pick.slot],marks=data.absent?.[slot.id]??{};
    const exam=slot.groups.filter(g=>g.kind!=='자습실');
    if(!exam.some(g=>g.name===absentRoom))absentRoom=exam[0]?.name;
    const g=exam.find(u=>u.name===absentRoom);
    const at=$('ex-absent-slot');
    at.innerHTML=slots.map((s,i)=>`<option value="${i}">${md(s.date)} ${s.period}교시</option>`).join('');
    at.value=pick.slot;
    at.onchange=()=>{pick.slot=+at.value;absentScroll=0;showAbsent();};
    const count=u=>u.people.filter(s=>marks[s.id]).length;
    $('ex-absent-rooms').innerHTML=exam.map(u=>`<button type="button" data-absent-room="${esc(u.name)}" aria-pressed="${u===g}">${esc(u.name)} <span>${count(u)}</span></button>`).join('');
    for(const el of $('ex-absent-rooms').querySelectorAll('button'))el.onclick=()=>{absentRoom=el.dataset.absentRoom;absentScroll=0;showAbsent();};
    $('ex-absent-rows').innerHTML=g?g.people.map((s,i)=>`<tr class="${marks[s.id]?'ex-absent-on':''}"><td>${i+1}</td><td class="ex-gray">${esc(s.no)}</td><td><b>${esc(s.name)}</b></td><td>${esc(subjectOf(g,s))}</td>
      <td><input type="checkbox" data-absent="${esc(s.id)}" aria-label="${esc(s.name)} 결시" ${marks[s.id]?'checked':''}></td>
      <td>${marks[s.id]?`<select data-reason="${esc(s.id)}" aria-label="${esc(s.name)} 결시 사유">${data.reasons.map(r=>`<option ${r===marks[s.id]?'selected':''}>${r}</option>`).join('')}</select>`:''}</td></tr>`).join(''):
      '<tr><td colspan="6" class="ex-gray">이 시간엔 시험 보는 고사실이 없어요</td></tr>';
    const save=(student,reason)=>{absentScroll=$('ex-absent-box').scrollTop;run('absent',{slot:slot.id,student,reason});};
    for(const el of $('ex-absent-rows').querySelectorAll('[data-absent]'))el.onchange=()=>save(el.dataset.absent,el.checked?data.reasons[0]:null);
    for(const el of $('ex-absent-rows').querySelectorAll('[data-reason]'))el.onchange=()=>save(el.dataset.reason,el.value);
    $('ex-absent-sum').textContent=(g?`${g.name} 결시 ${count(g)}명 · `:'')+`전체 결시 ${absentTotal}명`;
    $('ex-absent-box').scrollTop=absentScroll;
  }
  function selectRoom(i){
    const slot=slots[pick.slot],g=slot.groups[i];
    for(const card of app.querySelectorAll('.ex-card[data-group]'))card.setAttribute('aria-pressed',String(+card.dataset.group===i));
    const targets=[...roomsFor(slot,g,1).keys()];
    $('ex-detail').innerHTML=`<section class="ex-edit"><h2>${esc(g.name)} · ${esc(courseName(g))} ${g.people.length}명</h2>
      <div class="ex-tools">${targets.length?'<select id="ex-person" aria-label="옮길 학생"></select><select id="ex-target" aria-label="옮길 실"></select>'+button('ex-move','다른 실로 옮기기'):'같은 과목으로 옮길 빈자리가 없어요.'}</div></section>`;
    setupSeats(slot,g,staffContext);
    if(!targets.length) return;
    $('ex-person').add(new Option(`${courseName(g)} 모두 ${g.people.length}명`,'')); // 키보드로도 과목 한 덩어리를 옮긴다
    g.people.forEach(s=>$('ex-person').add(new Option(s.no+' '+s.name,s.id)));
    $('ex-person').selectedIndex=1;
    targets.forEach(r=>$('ex-target').add(new Option(r,r)));
    on('ex-move',()=>{
      const all=!$('ex-person').value;
      run(all?'group':'seat',{slot:slot.id,from:g.name,to:$('ex-target').value,...all?{ids:g.people.map(s=>s.id)}:{id:$('ex-person').value}});
    });
  }
  slots.forEach((s,i)=>$('ex-slot').add(new Option(`${md(s.date)} ${s.period}교시`,i)));
  $('ex-slot').value=pick.slot;
  on('ex-slot',()=>{pick.slot=+$('ex-slot').value;showSlot();},'change');
  showSlot();
  if(rosterMode==='print')showPrint();
  if(rosterMode==='absent')showAbsent();
  on('ex-absent-open',()=>{rosterMode='absent';redraw();});
  if($('ex-absent-save')){
    $('ex-absent-save').disabled=!absentTotal;
    $('ex-absent-save').onclick=async()=>{const r=await run('absent-book');if(r?.saved)$('ex-absent-note').textContent='결시생 명단을 저장했어요 · '+r.saved;};
  }
  if(moved&&tab==='assign') $('ex-detail').scrollIntoView({block:'nearest'});
  on('study-book',()=>run('attendance','자습실'));
  $('study-book').disabled=!slots.some(s=>s.groups.some(g=>g.kind==='자습실'));
  on('exam-book',()=>run('attendance','고사실'));
  on('apart-book',()=>run('attendance','별도 고사실'));
  if($('apart-book'))$('apart-book').disabled=!slots.some(s=>s.groups.some(g=>g.kind==='별도 고사실'));
  on('print-all',()=>printPages(slots.flatMap(s=>s.groups.map(g=>sheet(s,g))).join('')));
  setupReports(data,staffContext);
  setupStaff(data,staffContext);
}

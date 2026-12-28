import {setupReports} from './exam-reports.mjs';
import {setupStaff,setupSeats} from './exam-staff.mjs';
import { planRooms } from '../lib/exam-rooms.mjs';

function initPlanner({data,$,on,esc,readDates,readRooms,addDate,refresh,title}){
  const {subjects,students,grade,classes,specialRooms={}}=data;
  const days=new Set();
  let selected=null;
  const byKey=new Map(subjects.map(c=>[c.key,c]));
  const names=Array.from({length:classes||0},(_,i)=>`${grade}-${i+1}`);
  const special=Object.entries(specialRooms).flatMap(([name,n])=>Array.from({length:n},(_,i)=>n===1?name:name+' '+(i+1)));
  $('ex-source').innerHTML=[names,special].map((list,i)=>`<option value="${i}" ${list.length?'':'disabled'}>${i?'시간표 특별실':grade+'학년 교실'} · ${list.length}실</option>`).join('');
  $('ex-source').value=names.length?'0':'1';
  function listRooms(){
    const list=$('ex-source').value==='0'?names:special;
    $('ex-pick').innerHTML=list.map(name=>`<label><input type="checkbox" checked> ${esc(name)}</label>`).join('');
    $('ex-import').disabled=!list.length;
  }
  listRooms();
  on('ex-source',listRooms,'change');
  on('ex-toggle',()=>{
    const inputs=[...$('ex-pick').querySelectorAll('input')];
    const all=inputs.every(el=>el.checked);
    inputs.forEach(el=>el.checked=!all);
  });
  function bulk(importing){
    const grid=$('ex-use-grid').checked;
    const inputs=grid?[$('ex-width'),$('ex-height')]:[$('ex-cap')];
    if(!inputs.every(el=>el.reportValidity()))return;
    const size=inputs.map(el=>el.value).join(' × ');
    const index=$('ex-kind').value;
    const area=$('room'+index);
    const list=$('ex-source').value==='0'?names:special;
    const existing=new Set(readRooms().map(r=>r.name));
    if(importing){
      const chosen=list.filter((name,i)=>$('ex-pick').children[i].firstChild.checked&&!existing.has(name));
      if(!chosen.length){$('ex-feedback').textContent='새로 추가할 실을 선택하세요. 이미 등록한 실은 제외합니다.';return;}
      area.value=[area.value.trim(),...chosen.map(n=>n+', '+size)].filter(Boolean).join('\n');
      $('ex-feedback').textContent=chosen.length+'실을 추가했어요. 실 목록을 저장하세요.';
    }else{
      area.value=area.value.split('\n').filter(l=>l.trim()).map(l=>l.split(',')[0].trim()+', '+size).join('\n');
      $('ex-feedback').textContent=area.value?'정원을 변경했어요. 실 목록을 저장하세요.':'변경할 실이 없어요.';
    }
    refresh();
  }
  function updateSize(){
    const grid=$('ex-use-grid').checked;
    $('ex-cap-label').hidden=grid;
    $('ex-cap').disabled=grid;
    $('ex-width').disabled=$('ex-height').disabled=!grid;
    $('ex-size').textContent=grid?'정원 '+(+$('ex-width').value * +$('ex-height').value)+'명':'';
  }
  for(const id of ['ex-use-grid','ex-width','ex-height'])on(id,updateSize,'input');
  updateSize();
  on('ex-import',()=>bulk(true));
  on('ex-bulk',()=>bulk(false));
  on('ex-new-day',()=>{
    const input=$('ex-day');
    if(!input.reportValidity()) return;
    days.add(input.value);
    input.value='';
    refresh();
  });
  on('ex-periods',refresh,'change');
  function draw(dates,locked){
    $('ex-tools').disabled=locked;
    if(locked)selected=null;
    const assigned=new Set(dates.map(d=>d.key));
    for(const d of dates) if(d.date) days.add(d.date);
    const sorted=[...days].sort();
    const count=Math.max(+$('ex-periods').value,...dates.map(d=>d.period));
    $('ex-periods').value=count;
    const rooms=readRooms();
    const chip=(c,i)=>`<button type="button" draggable="${!locked}" class="ex-chip" data-course="${subjects.indexOf(c)}" aria-pressed="${selected===c.key}" title="${esc(title(c))}" ${locked?'disabled':''}>${esc(i===undefined?title(c):c.name)} · ${c.members.length}명</button>`;
    $('ex-bank').innerHTML=subjects.filter(c=>!assigned.has(c.key)).map(c=>chip(c)).join('')||
      (subjects.length?'모든 과목을 배치했어요.':'배치할 과목이 없어요.');
    const rowMap=new Map();
    dates.forEach((d,i)=>{
      if(!d.date)return;
      const key=d.date+'/'+d.period;
      if(!rowMap.has(key))rowMap.set(key,[]);
      rowMap.get(key).push(i);
    });
    let conflict=false;
    function cell(day,p){
      const indices=rowMap.get(day+'/'+p)||[];
      const courses=indices.map(i=>byKey.get(dates[i].key)).filter(Boolean);
      const ids=new Set(),overlap=new Set();
      for(const c of courses) for(const s of c.members){
        if(ids.has(s.id))overlap.add(s.no);
        ids.add(s.id);
      }
      const study=students.length-ids.size;
      let hint='';
      if(overlap.size){
        conflict=true;
        hint=`<strong>동시 응시 ${overlap.size}명 · ${esc([...overlap].slice(0,3).join(', '))}</strong>`;
      }else if(courses.length){
        const summary=(kind,items)=>{
          const available=rooms.filter(r=>r.kind===kind&&Number.isInteger(r.capacity)&&r.capacity>0);
          const result=planRooms(items,available);
          if(!result.error)return kind+' '+result.groups.flat().length+'실';
          const cap=Math.max(0,...available.map(r=>r.capacity));
          return '<b>'+kind+(cap?' 최소 '+items.reduce((n,c)=>n+Math.ceil(c.members.length/cap),0)+'실 · 부족':' 미등록')+'</b>';
        };
        hint=`응시 ${ids.size} · 자습 ${study}<br>${summary('고사실',courses)}${study?' / '+summary('자습실',[{members:{length:study}}]):''}`;
      }
      return `<td data-day="${day}" data-p="${p}" class="${overlap.size?'ex-clash':''}">
        ${indices.map(i=>`<div>${byKey.has(dates[i].key)?chip(byKey.get(dates[i].key),i):'과목 재확인'}<button type="button" data-remove="${i}" aria-label="${esc(dates[i].key)} 배치 해제" ${locked?'disabled':''}>×</button></div>`).join('')}
        <small>${hint}</small><button class="ex-drop" type="button" aria-label="${day} ${p}교시 배치" ${locked?'disabled':''}>＋</button></td>`;
    }
    $('ex-matrix').innerHTML=sorted.length?`<table><thead><tr><th>교시</th>${sorted.map(d=>`<th>${d} ${'일월화수목금토'[new Date(d+'T00:00:00').getDay()]}${dates.some(x=>x.date===d)?'':`<button type="button" data-clear="${d}" aria-label="빈 날짜 삭제"> ×</button>`}</th>`).join('')}</tr></thead><tbody>${Array.from({length:count},(_,i)=>`<tr><th>${i+1}교시</th>${sorted.map(d=>cell(d,i+1)).join('')}</tr>`).join('')}</tbody></table>`:'';
    $('ex-choice').textContent=selected?'선택한 과목 · '+selected+' — 배치할 칸을 누르세요.':sorted.length?'과목을 끌어 놓거나 과목과 칸을 차례로 누르세요.':'시험일을 추가한 뒤 과목을 배치하세요.';
    if(locked)return false;
    for(const el of $('schedule').querySelectorAll('[data-course]')){
      const c=subjects[+el.dataset.course];
      el.onclick=()=>{selected=selected===c.key?null:c.key;refresh();};
      el.ondragend=()=>{selected=null;document.querySelectorAll('#ex-matrix .ex-over').forEach(td=>td.classList.remove('ex-over'));};
      el.ondragstart=e=>{selected=c.key;e.dataTransfer.setData('text/plain',c.key);e.dataTransfer.effectAllowed='move';};
    }
    for(const el of $('ex-matrix').querySelectorAll('[data-clear]'))el.onclick=()=>{days.delete(el.dataset.clear);refresh();};
    for(const el of $('ex-matrix').querySelectorAll('[data-remove]'))el.onclick=()=>{$('dates').children[+el.dataset.remove].remove();selected=null;refresh();};
    for(const td of $('ex-matrix').querySelectorAll('td')){
      function place(){
        if(!selected){$('ex-choice').textContent='먼저 과목을 선택하세요.';return;}
        const index=dates.findIndex(d=>d.key===selected);
        if(index>=0)$('dates').children[index].remove();
        addDate({date:td.dataset.day,period:+td.dataset.p,key:selected});
        selected=null;
        refresh();
      }
      td.onclick=e=>{if(!e.target.closest('button:not(.ex-drop)'))place();};
      td.ondragover=e=>{if(selected){e.preventDefault();td.classList.add('ex-over');}};
      td.ondragleave=()=>td.classList.remove('ex-over');
      td.ondrop=e=>{e.preventDefault();if(e.dataTransfer.getData('text/plain')===selected)place();};
    }
    return conflict;
  }
  return draw;
}

export function renderExam(data,{action,moved,app,workHeader,esc,button,metrics,table,input,$,on,run,printPages}) {
  const {subjects,students,issues,term,rooms,entries,slots}=data;
  const kinds=['고사실','자습실'];
  const lists=kinds.map(kind=>rooms.filter(r=>r.kind===kind));
  const title=c=>c.key+(c.unspecified?' (학기 미지정)':'');
  const warnings=[...issues];
  if(data.stale) warnings.push('명단이나 일정이 달라졌어요. 확인 후 실을 다시 배정해 주세요.');
  const roster=subjects.length?table('선택 묶음 · 과목|응시 인원|배정 확인 필요|응시 명단',subjects.map(c=>[
    esc(title(c)),c.members.length+'명',c.missing.length?`<details><summary>${c.missing.length}명 확인</summary>${esc(c.missing.join(', '))}</details>`:'없음',
    `<details><summary>명단 보기</summary>${esc(c.members.map(s=>s.no+' '+s.name).join(', '))}</details>`
  ])):`<p class="ex-note">${term}학기에 표시할 과목이 없어요. 다른 학기를 선택하거나 <a href="#/work/upload/enroll">수강신청 결과</a>와 <a href="#/curriculum/plans">이동반 구성</a>을 확인해 주세요.</p>`;
  app.innerHTML=`<section>${workHeader('고사 기간 업무')}<div class="gyo-panel ex-work text-sm">
    <fieldset id="annual"></fieldset>
    <header><label><select id="term" aria-label="학기"><option value="1">1학기</option><option value="2">2학기</option></select> <select id="ex-round" aria-label="고사 회차"><option value="1">1회고사</option><option value="2">2회고사</option></select> 고사 준비</label>
    <span id="ex-state">${slots.length?'배정 완료 · '+slots.length+'개 교시':entries.length?'일정 저장됨':'시험 일정을 입력해 주세요'}</span></header>
    <p role="alert" id="task-error">${esc(warnings.join(' '))}</p>
    ${metrics([['전체 학생',students.length+'명'],['시험 과목 후보',subjects.length+'개'],...lists.map((list,i)=>[kinds[i]+' '+list.length+'실',list.reduce((n,r)=>n+r.capacity,0)+'석'])])}
    <div class="ex-grid">
      <section class="ex-box" id="schedule">
        <header><h2>시험 시간표</h2>${button('add-date','＋ 시험 추가')}</header>
        <fieldset id="ex-tools" class="ex-tools">
          <label>시험일 <input type="date" id="ex-day" required></label>${button('ex-new-day','날짜 추가')}
          <label>마지막 교시 <select id="ex-periods">${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${i===3?'selected':''}>${i+1}교시</option>`).join('')}</select></label>
        </fieldset>
        <p id="ex-choice" aria-live="polite"></p>
        <div id="ex-bank"></div><div id="ex-matrix"></div>
        <details id="ex-lines"><summary>목록으로 편집</summary><div id="dates"></div></details>
        <div id="ex-empty">${subjects.length?'시험일을 추가하거나 시험 추가로 한 줄씩 입력하세요.':'응시 과목을 먼저 확인해 주세요.'}</div>
        <footer><span id="ex-undo-dates">${button('undo-dates','변경 취소')}</span>${button('save-dates','일정 저장')} ${button('allocate','실 배정',true)}</footer>
      </section>
      <section class="ex-box"><h2>고사실과 자습실</h2>
        <p>두 학기에 함께 쓸 실 이름과 정원을 한 줄에 하나씩 적으세요.</p>
        <fieldset id="ex-room-tools">
          <div class="ex-tools"><select id="ex-source" aria-label="불러올 교실"></select>${button('ex-toggle','전체 선택 / 해제')}</div>
          <div id="ex-pick"></div>
          <div class="ex-tools"><select id="ex-kind" aria-label="용도"><option value="0">고사실</option><option value="1">자습실</option></select>
          <label><input type="checkbox" id="ex-use-grid" checked> 열·행 직접 지정</label>
          <label>가로 <input type="number" id="ex-width" value="4" min="1" max="12" required>열</label>
          <label>세로 <input type="number" id="ex-height" value="7" min="1" max="99" required>행</label>
          <strong id="ex-size"></strong>
          <label id="ex-cap-label">정원 <input type="number" id="ex-cap" value="25" min="1" max="999" required> 명</label>
          ${button('ex-import','선택한 실 추가')}${button('ex-bulk','선택한 용도에 일괄 적용')}</div>
          <p id="ex-feedback" role="status">${esc(data.roomWarnings.join(' '))}</p>
        </fieldset>
        <p>실마다 다르면 한 줄씩 ‘고사실1, 4 × 7’처럼 가로 열 × 세로 행을 적으세요. 정원만 적어도 됩니다.</p>
        <div class="ex-rooms">${lists.map((list,i)=>`<label>${kinds[i]}<textarea id="room${i}" rows="4" placeholder="${kinds[i]}1, 25&#10;${kinds[i]}2, 25">${esc(list.map(r=>r.name+', '+(r.rows?r.columns+' × '+r.rows:r.capacity)).join('\n'))}</textarea></label>`).join('')}</div>
        <footer><span id="ex-undo-rooms">${button('undo-rooms','변경 취소')}</span>${button('save-rooms','실 목록 저장')}</footer>
      </section>
    </div>
    <details class="ex-box" ${!subjects.length||subjects.some(c=>c.missing.length)?'open':''}><summary>${term}학기 이동반 응시 명단 · ${subjects.length}과목${subjects.some(c=>c.missing.length)?' · 배정 확인 필요':''}</summary>
    ${subjects.some(c=>c.unspecified)?'<p>학기 미지정 과목은 두 학기에 표시됩니다. 이번 학기에 시험을 보는 과목만 시간표에 넣으세요.</p>':''}
    ${roster}${subjects.some(c=>c.missing.length)?'<a href="#/work/assign">학생 배정 확인하기</a>':''}</details>
    <div id="preview"></div></div></section>`;
  $('term').value=term;
  $('ex-round').value=data.round;
  on('ex-round',()=>{const round=+$('ex-round').value;$('ex-round').value=data.round;run('round',round);},'change');
  const readRooms=()=>lists.flatMap((_,i)=>$('room'+i).value.split('\n').filter(l=>l.trim()).map(l=>{
    const [name,n,...rest]=l.split(',');
    const shape=n?.trim().match(/^(\d+)\s*[×xX*]\s*(\d+)$/);
    if(shape&&!rest.length){
      const columns=+shape[1],rows=+shape[2];
      return {name:name.trim(),capacity:columns*rows,kind:kinds[i],columns,rows};
    }
    return {name:name.trim(),capacity:rest.length?null:Number(n),kind:kinds[i]};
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
    for(let i=1;i<=12;i++) period.add(new Option(i+'교시',i));
    period.value=entry.period??1;
    if(entry.key&&!subjects.some(c=>c.key===entry.key)) course.add(new Option('다시 확인 · '+entry.key,entry.key));
    for(const c of subjects) course.add(new Option(title(c)+' · '+c.members.length+'명',c.key));
    if(entry.key) course.value=entry.key;
    remove.onclick=()=>{row.remove(); refresh();};
    $('dates').append(row);
  }
  const initialState=$('ex-state').textContent;
  function refresh(){
    const dates=readDates();
    const dirty=JSON.stringify(dates)!==JSON.stringify(entries);
    const roomDirty=lists.some((_,i)=>$('room'+i).value!==$('room'+i).defaultValue);
    $('preview').hidden=dirty||roomDirty;
    $('ex-state').textContent=roomDirty?'실 목록 편집 중':dirty?'일정 편집 중':initialState;
    $('annual').disabled=$('ex-round').disabled=$('term').disabled=dirty||roomDirty;
    $('save-rooms').disabled=!roomDirty;
    $('ex-undo-dates').hidden=!dirty;
    $('ex-undo-rooms').hidden=!roomDirty;
    $('save-dates').disabled=roomDirty||!dirty;
    $('allocate').disabled=roomDirty||!dates.length;
    $('add-date').disabled=roomDirty||!subjects.length;
    for(const el of $('dates').querySelectorAll('input,select,button')) el.disabled=roomDirty;
    for(const i of [0,1]) $('room'+i).disabled=dirty;
    $('ex-empty').hidden=!!dates.length;
    $('ex-room-tools').disabled=dirty;
    const conflict=draw(dates,roomDirty);
    if(conflict){
      $('save-dates').disabled=true;
      $('allocate').disabled=true;
    }
    $('task-error').textContent=[...warnings,conflict?'동시 응시가 겹친 과목을 다른 교시로 옮겨 주세요.':roomDirty?'실 목록을 저장해야 시간표를 편집할 수 있어요.':dirty?'학기나 실을 변경하려면 일정을 먼저 저장하세요.':''].filter(Boolean).join(' ');
  }
  const draw=initPlanner({data,$,on,esc,readDates,readRooms,addDate,refresh,title});
  entries.forEach(addDate);
  on('undo-dates',()=>{
    $('dates').replaceChildren();
    entries.forEach(addDate);
    refresh();
  });
  on('undo-rooms',()=>{
    $('ex-feedback').textContent='';
    for(const i of [0,1]) $('room'+i).value=$('room'+i).defaultValue;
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
  on('term',()=>{const next=+$('term').value;$('term').value=term;run('rooms',{term:next,rooms});},'change');
  on('save-rooms',()=>run('rooms',{term,rooms:readRooms()}));
  on('save-dates',()=>run('schedule',readDates()));
  on('allocate',()=>run('allocate',readDates()));
  refresh();
  const staffContext={esc,$,on,button,table,run,printPages,action};
  if(!slots.length){setupStaff(data,staffContext);return;}
  const sheet=(slot,g)=>`<article><h2>${esc(slot.id)} · ${esc(g.kind)} ${esc(g.name)} · ${g.people.length}명</h2><p>감독 확인 __________________　결시 인원 ______명</p>`+
    table('좌석|학번|이름|과목|출결|비고',g.people.map((s,i)=>[i+1,esc(s.no),esc(s.name),esc(g.course),'','']))+'</article>';
  $('preview').innerHTML=`<section class="ex-box"><header><h2>실 배정 현황</h2><select id="ex-slot" aria-label="배정 교시"></select></header>
    <div id="ex-total"></div><div id="ex-board"></div>
    <div id="ex-sheet"></div>
    <div id="output">${button('exam-book','시험 시간표와 고사실 출석부 저장')} ${button('study-book','자습실 출석부 저장')} ${button('print-all','전체 출석부 인쇄')}</div></section>`;
  const selector=$('ex-slot');
  slots.forEach((s,i)=>selector.add(new Option(s.id,i)));
  if(moved) selector.selectedIndex=Math.max(0,slots.findIndex(s=>s.id===moved.slot));
  function showSlot(){
    const slot=slots[+selector.value];
    const total=slot.groups.filter(g=>g.kind==='고사실').reduce((n,g)=>n+g.people.length,0);
    $('ex-total').textContent=`응시 ${total}명 · 자습 ${students.length-total}명 · 사용 중인 실 ${slot.groups.length}개`;
    $('ex-board').innerHTML=slot.groups.map(g=>`<button type="button"><strong>${esc(g.name)}</strong> · ${esc(g.kind)}<br>${esc(g.course)}<br>${g.people.length} / ${g.capacity}명<meter min="0" max="${g.capacity}" value="${g.people.length}"></meter></button>`).join('');
    const cards=[...$('ex-board').children];
    function selectRoom(g,i){
      cards.forEach((card,j)=>card.setAttribute('aria-pressed',String(i===j)));
      const targets=rooms.filter(r=>{
        const used=slot.groups.find(u=>u.name===r.name);
        return r.kind===g.kind&&r.name!==g.name&&(!used||(used.course===g.course&&used.people.length<r.capacity));
      });
      $('ex-sheet').innerHTML=`<header><h2>출석부 미리보기</h2>${button('ex-print','이 실 인쇄')}</header>${sheet(slot,g)}
        <footer>${targets.length?'<select id="ex-person" aria-label="이동할 학생"></select><select id="ex-target" aria-label="이동할 실"></select>'+button('ex-move','실 이동'):'같은 과목으로 이동할 빈자리가 없어요.'}</footer>`;
      $('ex-seats')?.remove();
      setupSeats(slot,g,staffContext);
      on('ex-print',()=>printPages(sheet(slot,g)));
      if(!targets.length) return;
      g.people.forEach(s=>$('ex-person').add(new Option(s.no+' '+s.name,s.id)));
      targets.forEach(r=>$('ex-target').add(new Option(r.name,r.name)));
      on('ex-move',()=>run('seat',{slot:slot.id,from:g.name,to:$('ex-target').value,id:g.people[$('ex-person').selectedIndex].id}));
    }
    cards.forEach((card,i)=>card.onclick=()=>selectRoom(slot.groups[i],i));
    const index=Math.max(0,slot.groups.findIndex(g=>g.name===moved?.to&&slot.id===moved.slot));
    selectRoom(slot.groups[index],index);
  }
  on('ex-slot',showSlot,'change');
  showSlot();
  if(moved) $(action==='seat'?'ex-sheet':'ex-seats').scrollIntoView({block:'nearest'});
  on('study-book',()=>run('attendance','자습실'));
  $('study-book').disabled=!slots.some(s=>s.groups.some(g=>g.kind==='자습실'));
  on('exam-book',()=>run('attendance','고사실'));
  on('print-all',()=>printPages(slots.flatMap(s=>s.groups.map(g=>sheet(s,g))).join('')));
  setupReports(data,staffContext);
  setupStaff(data,staffContext);

}

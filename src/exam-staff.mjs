import {setupLeave} from './exam-leave.mjs';
export function setupStaff(data,{esc,$,on,button,table,run,printPages,action}){
  const {staff,slots,grade,round,term}=data;
  if(!staff)return;
  const {settings,roles,config,teachers,stats,stale,warnings}=staff;
  const {separate,weights}=settings;
  const fmt=n=>Number(n.toFixed(2));
  const labels=['1학기 1회','1학기 2회','2학기 1회',separate?'2학기 2회 (1·2학년)':'2학기 2회'];
  if(separate)labels.push('고3 별도');
  $('annual').innerHTML=`<details class="ex-box" ${separate===null||action==='policy'?'open':''}><summary>연간 고사 설정 · ${separate===null?'실시 방식 선택':separate?'고3 별도 실시 · 연 5회':'통합 실시 · 연 4회'}</summary>
    <div class="ex-tools"><label>3학년 2학기 2회고사 <select id="ex-separate"><option value="">선택하세요</option><option value="0">통합 실시 · 연 4회</option><option value="1">별도 실시 · 연 5회</option></select></label></div>
    <p>학년도 전체에 적용합니다. 점수를 변경하면 이전 회차도 새 기준으로 계산합니다.</p>
    <div class="ex-tools">${roles.map((r,i)=>`<label>${r} <input class="ex-score" type="number" min="0" max="100" step="0.1" value="${weights[i]}" required>점</label>`).join('')}${button('ex-policy','연간 설정 저장',true)}</div><p id="annual-note" role="status"></p></details>`;
  $('ex-separate').value=separate===null?'':String(+separate);
  const scores=[...$('annual').querySelectorAll('input')];
  on('ex-policy',()=>{
    if(!scores.every(el=>el.reportValidity()))return;
    if(!$('ex-separate').value){$('ex-separate').focus();return;}
    run('policy',{separate:$('ex-separate').value==='1',weights:scores.map(el=>+el.value)});
  });

  const label=grade+'학년 · '+labels[grade===3&&separate&&term===2&&round===2?4:(term-1)*2+round-1];
  const names=new Map(teachers.map(t=>[t.id,t.name]));
  const options=teachers.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
  const rows=config.rows;
  const totals=stats.map(t=>t.points.reduce((a,b)=>a+b,t.start??0)); // 시작 점수(교점 밖 지난 시험)까지
  const scoresTable=table(['교사','합계',...labels,...roles.map(r=>r+' 횟수')].join('|'),stats.map((t,i)=>[esc(t.name),`<strong>${fmt(totals[i])}점</strong>`,...t.points.map(fmt),...t.counts]));
  const summary='<h2>연간 누적 감독 점수</h2><p>같은 폴더의 전 학년 기록을 합산합니다. '+(totals.length?'최고·최저 점수 차이 '+fmt(Math.max(...totals)-Math.min(...totals))+'점':'')+'</p><div class="ex-scroll" id="ex-totals">'+scoresTable+'</div>';
  if(!slots.length&&teachers.length&&separate!==null){
    $('ex-staff-box').innerHTML='<section class="ex-box" id="ex-staff"><p>실 배정 후 이 회차의 감독을 배정할 수 있어요.</p><p>'+esc(warnings.join(' '))+'</p>'+summary+'</section>';
  }
  const staffTable=editable=>table('날짜·교시|장소|과목|역할|감독교사',rows.map((j,i)=>[esc(j.slot),esc(j.room),esc(j.course||'—'),roles[j.role],
    editable?`<select data-staff="${i}" aria-label="${esc(j.slot+' '+j.room+' '+roles[j.role])}">${options}</select>`:esc(names.get(j.teacher)||'확인 필요')]));
  const policyDirty=()=>$('ex-separate').value!==(separate===null?'':String(+separate))||scores.some((el,i)=>el.value===''||+el.value!==weights[i]);
  on('annual',()=>{
    const dirty=policyDirty();
    $('annual-note').textContent=dirty?'연간 설정 저장을 눌러 변경한 기준을 적용하세요.':'';
    for(const el of document.querySelectorAll('#ex-staff select,#ex-staff input,#ex-staff button'))el.disabled=dirty;
    if($('ex-assign'))$('ex-assign').disabled=dirty||separate===null||!teachers.length;
    if($('ex-totals'))$('ex-totals').hidden=dirty;
  },'input');
  setupLeave(data,{esc,$,button,table,run,action});
  if(!slots.length)return;
  // 교사별 감독 설정 (피그마 408:22468, decisions 35): 바꾸면 바로 학년도 시간표 파일에 저장한다
  const rules=staff.rules??{};
  const rule=id=>rules[id]??{};
  const roomNames=[...new Set([...data.rooms.map(r=>r.name),...rows.map(j=>j.room)])];
  const working=stats.filter(t=>!rule(t.id).skip);
  const spread=rows.length&&working.length?` 지금: 한 사람 ${Math.min(...working.map(t=>t.round))}~${Math.max(...working.map(t=>t.round))}번 · 하루 최대 ${Math.max(...working.map(t=>t.dayMax))}번`:'';
  const set=Object.keys(rules).filter(id=>names.has(id)).length;
  const rulesCard=`<section class="ex-rules" id="ex-rules"><header><b>교사별 감독 설정</b><span class="ex-gray">${set}명 설정함 · 학년도 전체에 적용</span></header>
    <div class="ex-scroll">${table('교사|감독|최대 횟수|피할 고사실|시작 점수|이번 회차',stats.map(t=>{const r=rule(t.id),on=!r.skip,id=esc(t.id);return [`<b>${esc(t.name)}</b>`,
      `<label class="ex-rule-on"><input type="checkbox" data-rule-skip="${id}" ${on?'checked':''}> ${on?'함':'<span class="ex-bad">제외</span>'}</label>`,
      on?`<input type="number" min="0" max="99" data-rule-max="${id}" value="${r.max??''}" placeholder="없음" aria-label="${esc(t.name)} 최대 감독 횟수">`:'<span class="ex-gray">—</span>',
      on?`<div class="ex-rule-rooms">${(r.avoid??[]).map(n=>`<button type="button" class="ex-avoid-chip" data-rule-unavoid="${id}" data-room="${esc(n)}" aria-label="${esc(t.name)} ${esc(n)} 빼기">${esc(n)}<span aria-hidden="true">×</span></button>`).join('')}
        <select data-rule-avoid="${id}" aria-label="${esc(t.name)} 피할 고사실 더하기"><option value="">+ 고사실</option>${roomNames.filter(n=>!(r.avoid??[]).includes(n)).map(n=>`<option>${esc(n)}</option>`).join('')}</select></div>`:'<span class="ex-gray">—</span>',
      on?`<input type="number" min="0" max="100000" step="0.1" data-rule-start="${id}" value="${r.start||''}" placeholder="0" aria-label="${esc(t.name)} 시작 점수">`:'<span class="ex-gray">—</span>',
      `<span class="${on?'':'ex-gray'}">${t.round}번</span>`];}))}</div></section>`;
  $('ex-staff-box').insertAdjacentHTML('beforeend',`<section class="ex-box" id="ex-staff"><header><h2>감독교사 배정</h2><span>${label}</span></header>
    ${warnings.length?`<p role="alert">${esc(warnings.join(' '))}</p>`:''}
    ${separate===null?'<p>화면 위에서 연간 고사 설정을 먼저 저장하세요.</p>':''}
    ${!teachers.length?'<p><a href="#/timetable/teachers">시간표에서 교사 명단을 등록하세요.</a></p>':''}
    <p>고사실마다 정감독과 부감독 각 1명, 자습실마다 1명을 배정합니다. 시간표의 불가 시간과 출강, 다른 학년의 같은 교시 감독을 제외합니다.</p>
    <div class="ex-tools"><label>학년별 교시당 복도감독 <input id="ex-halls" type="number" min="0" max="30" required value="${config.halls}">명</label>
      <label><input id="ex-avoid" type="checkbox" ${config.avoidSubject?'checked':''}> 담당 시험 과목의 정·부감독 제외</label></div>
    <p class="ex-gray" id="ex-rule-sum">이번 회차 감독 횟수 → 그날 감독 수 → 누적 점수 순으로 고르게 나눠요.${spread}</p>
    ${rulesCard}
    <details><summary>추가 감독 불가 시간 · 교사별 선택</summary>
      <div class="ex-scroll">${table(['교사',...slots.map(s=>s.id)].join('|'),teachers.map((t,i)=>[esc(t.name),...slots.map((s,k)=>`<input type="checkbox" data-off="${i}" data-index="${k}" aria-label="${esc(t.name+' '+s.id)}" ${config.excluded.some(e=>e.id===t.id&&e.slot===s.id)?'checked':''}>`)]))}</div></details>
    <div class="ex-tools">${button('ex-assign',rows.length?'감독 다시 배정':'감독 자동 배정',true)}${rows.length&&!stale?button('ex-print-staff','감독표 인쇄'):''}</div>
    ${rows.length&&!stale?`<p>교사를 바꾸면 바로 저장합니다. 같은 교시에 이미 배정된 교사를 선택하면 두 사람의 역할을 맞바꿉니다.</p><div class="ex-scroll" id="ex-duty-table">${staffTable(true)}</div>`:''}
    ${summary}</section>`);
  $('ex-assign').disabled=separate===null||!teachers.length;
  if(staff.conflicts.length)$('ex-print-staff')?.remove();
  on('ex-assign',()=>{
    if(!$('ex-halls').reportValidity())return;
    const excluded=[...$('ex-staff').querySelectorAll('[data-off]:checked')].map(el=>({id:teachers[+el.dataset.off].id,slot:slots[+el.dataset.index].id}));
    run('staff',{halls:+$('ex-halls').value,avoidSubject:$('ex-avoid').checked,excluded});
  });
  for(const el of $('ex-staff').querySelectorAll('[data-staff]')){
    const index=+el.dataset.staff;
    el.value=rows[index].teacher;
    for(const option of el.options){
      if(staff.unavailable.some(([slot,id])=>slot===rows[index].slot&&id===option.value)){
        option.disabled=true;
        option.textContent+=' (복무)';
        if(option.selected)el.setAttribute('aria-invalid','true');
      }
    }
    el.onchange=()=>{
      const teacher=el.value;
      el.value=rows[index].teacher;
      run('manual',{index,teacher});
    };
  }
  const saveRule=(id,change)=>{const r={...rule(id),...change};run('rules',{id,skip:!!r.skip,max:r.max??null,avoid:r.avoid??[],start:r.start??0});};
  for(const el of $('ex-rules').querySelectorAll('[data-rule-skip]'))el.onchange=()=>saveRule(el.dataset.ruleSkip,{skip:!el.checked});
  for(const el of $('ex-rules').querySelectorAll('[data-rule-max]'))el.onchange=()=>{if(el.reportValidity())saveRule(el.dataset.ruleMax,{max:el.value===''?null:+el.value});};
  for(const el of $('ex-rules').querySelectorAll('[data-rule-start]'))el.onchange=()=>{if(el.reportValidity())saveRule(el.dataset.ruleStart,{start:+el.value||0});};
  for(const el of $('ex-rules').querySelectorAll('[data-rule-avoid]'))el.onchange=()=>{if(el.value)saveRule(el.dataset.ruleAvoid,{avoid:[...(rule(el.dataset.ruleAvoid).avoid??[]),el.value]});};
  for(const el of $('ex-rules').querySelectorAll('[data-rule-unavoid]'))el.onclick=()=>saveRule(el.dataset.ruleUnavoid,{avoid:(rule(el.dataset.ruleUnavoid).avoid??[]).filter(n=>n!==el.dataset.room)});
  on('ex-print-staff',()=>{
    document.querySelector('[data-report="duty"]').click();
    $('report-all').click();
  });
  if(['staff','manual'].includes(action))$('ex-staff').scrollIntoView({block:'start'});
}

export function setupSeats(slot,g,ctx){
  const {$,esc,button,on,run,printPages}=ctx;
  const columns=g.columns??5;
  const rows=g.rows??Math.ceil(g.people.length/columns);
  const map=()=>`<article class="ex-map"><h2>${esc(slot.id)} · ${esc(g.name)} · ${esc(g.kind==='별도 고사실'?'별도 고사실':g.course)}</h2><div>교탁</div><table style="--cols:${columns}"><tbody>${Array.from({length:rows},(_,row)=>`<tr>${Array.from({length:columns},(_,col)=>{
    const i=col*rows+row,s=g.people[i];
    return s?`<td><button type="button" data-desk="${i}" aria-pressed="false">${i+1}번 · ${esc(s.no)}<br><strong>${esc(s.name)}</strong></button></td>`:`<td><div class="ex-vacant">${i+1}번<br>빈자리</div></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></article>`;
  $('ex-detail').insertAdjacentHTML('beforeend',`<div id="ex-seats"><header><h2>좌석 배치도</h2>${button('ex-print-map','배치도 인쇄')}</header>
    <div class="ex-tools"><label>가로 <input type="number" id="ex-columns" min="1" max="12" value="${columns}" required>열</label> ×
      <label>세로 <input type="number" id="ex-rows" min="1" max="99" value="${rows}" required>행</label>
      <strong id="ex-space" role="status"></strong>${button('ex-layout','이 실에 적용',true)}</div>
    <p>적용하면 이 실의 모든 학기와 회차에 같은 좌석 수와 정원을 사용합니다.</p>
    <p id="ex-swap" role="status">학번순으로 왼쪽 열을 교탁 앞에서 뒤까지 채운 뒤 다음 열로 넘어갑니다. 학생 두 명을 누르면 자리를 맞바꿉니다.</p>${map()}</div>`);
  const target={slot:slot.id,to:g.name};
  const width=$('ex-columns'),height=$('ex-rows');
  function showSize(){
    const n=+width.value * +height.value;
    const valid=width.validity.valid&&height.validity.valid&&n<=999;
    const dirty=!g.rows||+width.value!==columns||+height.value!==rows;
    $('ex-space').textContent=!valid?'열·행을 확인하세요. 최대 999석입니다.':n<g.people.length?
      `좌석 ${g.people.length-n}개 부족`:`${n}석 · 배정 ${g.people.length}명 · 빈자리 ${n-g.people.length}개`;
    $('ex-layout').disabled=!valid||n<g.people.length||!dirty;
    const pending=+width.value!==columns||+height.value!==rows;
    $('ex-print-map').disabled=pending;
    for(const el of $('ex-seats').querySelectorAll('[data-desk]'))el.disabled=pending;
  }
  for(const id of ['ex-columns','ex-rows'])on(id,showSize,'input');
  showSize();
  on('ex-layout',()=>run('layout',{...target,columns:+width.value,rows:+height.value}));
  on('ex-print-map',()=>printPages(map()));
  let first=null;
  for(const el of $('ex-seats').querySelectorAll('[data-desk]'))el.onclick=()=>{
    const i=+el.dataset.desk;
    if(first!==null&&first!==i){run('swap',{...target,a:first,b:i});return;}
    first=first===null?i:null;
    el.setAttribute('aria-pressed',String(first!==null));
    $('ex-swap').textContent=first===null?'학생 두 명을 차례로 선택하세요.':g.people[i].name+' 학생과 자리를 바꿀 학생을 선택하세요.';
  };
}

function graph(values, radar) {
  const point=(i,r)=>{
    const angle=2*Math.PI*i/6;
    return radar?[140+Math.sin(angle)*r,112-Math.cos(angle)*r]:[values.length===1?140:40+190*i/(values.length-1),24+2*r];
  };
  const coords=r=>values.map((_,i)=>point(i,r).join(',')).join(' ');
  const frame=[1,3,5,7,9].map(n=>radar?
    `<polygon points="${coords(9*n)}" fill="none" stroke="#ced4da"/>`:
    `<path d="M30 ${24+18*n}h220" stroke="#ced4da"/><text x="12" y="${28+18*n}">${n}</text>`).join('');
  const points=values.map(([,n],i)=>n==null?null:point(i,n*9));
  const edges=points.map((p,i)=>{
    const q=points[i+1]??(radar&&i===5?points[0]:null);
    return p&&q?`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#4c6ef5" stroke-width="2"/>`:'';
  }).join('');
  return `<svg width="280" height="230" viewBox="0 0 280 230" font-size="11" role="img" aria-label="${radar?'교과군':'학기'}별 평균 등급">${frame}${edges}${values.map(([label,n],i)=>{
    const [x,y]=point(i,99);
    const p=points[i];
    return `<text text-anchor="middle" x="${x}" y="${y+4}">${String(label).replace(/[^0-9가-힣-]/g,'')}</text>`+(p?`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#4c6ef5"/><text x="${p[0]+5}" y="${p[1]-4}">${n.toFixed(1)}</text>`:'');
  }).join('')}</svg>`;
}
export async function openPanel({ app, path, esc, btn, btnGhost, workHeader, renderSide }, mode) {
  const api = window.gyojeom;
  const hash = location.hash;
  const fmt = n => n == null ? '—' : n.toFixed(2);
  const button = (id, label, primary=false) => `<button type="button" id="${id}" class="${primary ? btn : btnGhost}">${label}</button>`;
  const metrics = pairs=>`<dl class="school-metrics">${pairs.map(([name,value])=>`<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  const input = (id, value='', type='text') => `<input class="w-24 p-2" type="${type}" id="${id}" aria-label="${esc(id)}" value="${esc(value ?? '')}">`;
  const table = (titles, rows) => `<div class="overflow-auto"><table class="w-full text-left text-sm"><thead><tr>${titles.split('|').map(t=>'<th class="py-2">'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr class="border-t">'+row.map(cell=>'<td class="py-2">'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  const $ = id => document.getElementById(id);
  const on = (id, fn, event='click') => $(id)?.addEventListener(event, fn);
  const num = id => $(id).value.trim() === '' ? null : Number($(id).value);
  function printPages(html) {
    const pages=document.createElement('div');
    pages.id='school-print';
    pages.innerHTML=html;
    document.body.append(pages);
    try { window.print(); } finally { pages.remove(); }
  }
  if (!$('school-styles')) {
    const css=document.createElement('link');
    css.id='school-styles';
    css.rel='stylesheet';
    css.href='school.css';
    document.head.append(css);
  }
  let tab = 'scores';
  async function run(action='get', payload) {
    const previous=$('task-error');
    const data = await api.schoolTask(path, mode, action, payload);
    if (location.hash !== hash) return;
    if (action!=='get' && previous!==$('task-error')) return;
    if (data.canceled) return;
    if (data.error) {
      if (!$('task-error')) app.replaceChildren(document.createElement('p'));
      ($('task-error') || app.firstChild).textContent = data.error;
      return;
    }
    if (mode==='exam') {
      const { subjects,students,issues,term,rooms }=data;
      app.innerHTML=`<section>${workHeader('고사 기간 업무')}<div class="gyo-panel space-y-4 text-sm">
        <p role="alert" id="task-error" class="text-red-700">${esc(issues.join(' '))}</p>
        <label>학기 <select id="term"><option value="1">1학기</option><option value="2">2학기</option></select></label>
        <p>한 줄에 실 이름, 정원을 쉼표로 나눠 적으세요. 두 학기가 같은 실 목록을 씁니다.</p>
        <div class="flex gap-4">${['고사실','자습실'].map((kind,i)=>`<label>${kind}<br><textarea id="room${i}" rows="4" placeholder="${kind}1, 25">${esc(rooms.filter(r=>r.kind===kind).map(r=>r.name+', '+r.capacity).join('\n'))}</textarea></label>`).join('')}</div>
        ${button('save-rooms','학기와 실 저장',true)}
        <h2 class="font-semibold">${term}학기 이동반 · 전체 ${students.length}명</h2>
        ${table('선택 묶음 · 과목|신청|배정 확인 필요|응시 명단',subjects.map(c=>[esc(c.key),c.members.length,esc(c.missing.join(', ')||'없음'),
          '<details><summary>보기</summary>'+esc(c.members.map(s=>s.no+' '+s.name).join(', '))+'</details>']))}
        <div id="schedule" class="space-y-3"></div></div></section>`;
      $('term').value=term;
      on('save-rooms',()=>run('rooms',{term:+$('term').value,rooms:['고사실','자습실'].flatMap((kind,i)=>
        $('room'+i).value.split('\n').filter(l=>l.trim()).map(l=>{
          const [name,n,...rest]=l.split(',');
          return {name:name.trim(),capacity:rest.length?null:Number(n),kind};
        }))}));
      const {entries,slots}=data;
      $('schedule').innerHTML=`<h2 class="font-semibold">시험 시간표</h2>
        <p>한 과목에 한 줄씩 넣으세요. 같은 날 같은 교시에 여러 과목을 넣을 수 있어요.</p>
        <div id="dates"></div>${button('add-date','시험 추가')} ${button('save-dates','일정 저장')} ${button('allocate','실 배정',true)}
        <div id="preview">${slots.map(slot=>`<h3 class="mt-4 font-semibold">${esc(slot.id)} · 응시 ${slot.groups.filter(g=>g.kind==='고사실').reduce((n,g)=>n+g.people.length,0)}명 · 자습 ${slot.groups.filter(g=>g.kind==='자습실').reduce((n,g)=>n+g.people.length,0)}명</h3>`+
          table('실|과목|배정 / 정원',slot.groups.map(g=>[esc(g.name),esc(g.course),g.people.length+' / '+esc(g.capacity)]))).join('')}</div>`;
      function addDate(entry={}) {
        const row=document.createElement('div');
        row.className='flex gap-2 my-2';
        row.innerHTML='<input type="date" aria-label="시험일"><select aria-label="교시"></select><select aria-label="시험 과목"></select><button type="button">삭제</button>';
        const [date,period,course,remove]=row.children;
        date.value=entry.date??'';
        for(let i=1;i<=12;i++) period.add(new Option(i+'교시',i));
        period.value=entry.period??1;
        if (entry.key && !subjects.some(s=>s.key===entry.key)) course.add(new Option('다시 확인 · '+entry.key,entry.key));
        for(const c of subjects) course.add(new Option(c.key,c.key));
        if (entry.key) course.value=entry.key;
        remove.onclick=()=>{row.remove(); $('dates').dispatchEvent(new Event('input'));};
        $('dates').append(row);
      }
      entries.forEach(addDate);
      on('add-date',()=>{addDate(); $('dates').dispatchEvent(new Event('input'));});
      const readDates=()=>[...$('dates').children].map(row=>{
        const [date,period,course]=row.children;
        return {date:date.value,period:+period.value,key:course.value};
      });
      on('save-dates',()=>run('schedule',readDates()));
      on('allocate',()=>run('allocate',readDates()));
      for (const id of ['room0','room1','term']) on(id,()=>{
        $('allocate').disabled=true;
        $('save-dates').disabled=true;
        $('task-error').textContent='학기와 실을 먼저 저장해 주세요.';
      },'input');
      if (data.stale) $('task-error').textContent='명단이나 일정이 달라졌어요. 다시 확인하고 실을 배정해 주세요.';
      if (slots.length) {
        $('preview').insertAdjacentHTML('beforebegin',`<div id="output">${button('exam-book','시험 시간표와 고사실 출석부 저장')} ${button('study-book','자습실 출석부 저장')} ${button('print-all','전체 출석부 인쇄')}</div>`);
        for (const id of ['dates','room0','room1','term']) on(id,()=>{
          $('output').hidden=true;
          $('preview').hidden=true;
          $('task-error').textContent='변경한 내용을 저장하고 배정을 확인해 주세요.';
        },'input');
        on('study-book',()=>run('attendance','자습실'));
        on('print-all',()=>printPages(slots.flatMap(slot=>slot.groups.map(g=>
          `<article><h2>${esc(slot.id)} · ${esc(g.kind)} ${esc(g.name)} · ${g.people.length}명</h2><p>감독 확인 __________________　결시 인원 ______명</p>`+
          table('좌석|학번|이름|과목|출결|비고',g.people.map((s,i)=>[i+1,esc(s.no),esc(s.name),esc(g.course),'','']))+'</article>')).join('')));
        on('exam-book',()=>run('attendance','고사실'));
        $('preview').insertAdjacentHTML('afterbegin',`<section class="school-lookup">
          <h2>학생별 시험과 자습 장소</h2>
          <label>학번 또는 이름 ${input('exam-search')}</label> <select id="exam-student" aria-label="응시 학생"></select>
          <div id="exam-plan"></div></section>`);
        const showPlan=()=>{
          const s=data.schedules.find(p=>p.id===$('exam-student').value);
          $('exam-plan').innerHTML=s?table('날짜와 교시|과목|구분|실 이름|좌석',s.periods.map(p=>
            [esc(p.time),esc(p.course),esc(p.kind),esc(p.room),p.seat])):'해당 학생이 없어요.';
        };
        const findStudent=()=>{
          const matches=data.schedules.filter(p=>(p.no+p.name).includes($('exam-search').value.trim()));
          $('exam-student').replaceChildren(...matches.map(p=>new Option(p.no+' '+p.name,p.id)));
          showPlan();
        };
        on('exam-search',findStudent,'input');
        on('exam-student',showPlan,'change');
        findStudent();
        for (const slot of slots) for (const g of slot.groups) {
          const panel=document.createElement('details');
          panel.innerHTML=`<summary>${esc(slot.id)} · ${esc(g.kind)} ${esc(g.name)} · ${esc(g.course)} · ${g.people.length}명</summary>`+
            table('좌석|학번|이름|실 이동',g.people.map((s,i)=>[i+1,esc(s.no),esc(s.name),
              `<select aria-label="실 이동"><option value="">이동할 실</option>${rooms.filter(r=>r.kind===g.kind&&r.name!==g.name).map(r=>'<option>'+esc(r.name)+'</option>').join('')}</select>`]));
          panel.querySelectorAll('select').forEach((select,i)=>select.onchange=()=>{
            if(select.value) run('seat',{slot:slot.id,from:g.name,to:select.value,id:g.people[i].id});
          });
          $('preview').append(panel);
        }
      }
      return;
    }
    const { students, courses, selected, weights, conversions, levels, skipped } = data;
    app.innerHTML = `<section>${workHeader('진급반 편성')}<div class="gyo-panel space-y-4 text-sm">
      <div class="flex flex-wrap gap-2">${button('scores','성적과 순위',tab==='scores')} ${button('rules','조건과 배정',tab==='rules')} ${button('rooms','반별 결과',tab==='rooms')} ${button('reports','학생별 성적표',tab==='reports')}</div>
      <p role="alert" class="text-red-700" id="task-error"></p><div id="task-body" class="space-y-4"></div></div></section>`;
    const body = $('task-body');
    if (data.review) $('task-error').textContent='성적이나 신청 자료가 달라졌어요. 기존 배정을 다시 확인한 뒤 진급자료에 반영하세요.';
    on('scores',()=>{tab='scores';run();});
    on('rules',()=>{tab='rules';run();});
    for (const key of ['rooms','reports']) on(key,()=>{tab=key;run();});
    const {list,classes,subjects}=data;
    const reportCard=s=>{
      const room=data.summary.rooms.find(r=>r.room===s.room);
      const chart=(title,values,radar)=>`<figure><figcaption>${title}</figcaption>
        ${values.some(([,n])=>n!=null)?graph(values,radar):'<p>산출할 등급이 없어요.</p>'}
        <p>${values.map(([label,n])=>esc(label)+' '+fmt(n)).join(' · ')}</p></figure>`;
      return `<article class="school-report"><h2>${s.room?esc(s.room)+'반':'미배정'} · ${esc(s.no)} ${esc(s.name)}</h2>
        ${metrics([['평균 등급',fmt(s.grade)],['평균 z점수',fmt(s.z)],['학급 평균 등급',fmt(room?.average)],['학급 산출 인원',room?room.graded+'명':'—']])}
        <div class="school-charts">${chart('교과군별 등급',s.report.groups,true)}${chart('학기별 등급',s.report.terms,false)}</div>
        <p class="school-hint">방사형 그래프는 중심에 가까울수록, 꺾은선 그래프는 위에 있을수록 1등급에 가깝습니다. — 는 산출값이 없는 항목입니다.</p></article>`;
    };
    if (tab==='reports') {
      body.innerHTML=`<label>학번이나 이름 ${input('search')}</label> <select id="person"></select>${button('single','개인 인쇄')} ${button('whole','학급 인쇄')}<div id="card"></div>`;
      function show() {
        const s=list.find(p=>p.no===$('person').value);
        $('card').innerHTML=s?reportCard(s):'해당 학생이 없어요.';
      }
      function search() {
        $('person').replaceChildren(...list.filter(s=>(s.no+s.name).includes($('search').value)).map(s=>new Option(s.no+' '+s.name,s.no)));
        show();
      }
      on('search',search,'input');
      on('person',show,'change');
      for (const id of ['single','whole']) on(id,()=>{
        const s=list.find(p=>p.no===$('person').value);
        if (!s || (id==='whole'&&!s.room)) { $('task-error').textContent='학생과 배정된 반을 확인해 주세요.'; return; }
        printPages((id==='whole'?list.filter(p=>p.room===s.room):[s]).map(reportCard).join(''));
      });
      search();
      return;
    }
    if (tab==='rooms') {
      body.innerHTML=`<p>${esc(data.warning)} ${data.applied?'진급자료에 반영됨':'배정안을 확인한 뒤 진급자료에 반영하세요.'}</p>
        ${button('balance','성별·등급 균형 조정')} ${button('apply','진급자료에 반영',true)} ${button('export','진급 엑셀 저장')}
        <div><select id="order"><option>이름순</option><option>등급순</option><option>z점수순</option></select>
        <select id="choice"><option value="">전체 과목</option>${subjects.map(c=>`<option>${esc(c.key)}</option>`).join('')}</select></div>
        <div id="room-summary"></div>
        <label>학생 찾기 ${input('room-search')}</label>
        <select id="room-filter" aria-label="반 선택"><option value="">전체 반</option><option value="issues">점검 필요</option>${classes.map(n=>`<option value="${n}">${n}반</option>`).join('')}</select>
        <div id="lists"></div>`;
      function draw() {
        const key=$('choice').value, order=$('order').selectedIndex;
        const filter=$('room-filter').value, query=$('room-search').value.trim();
        const {rooms,spread,unassigned,violations}=data.summary;
        $('room-summary').innerHTML=metrics([['대상',list.length+'명'],['미배정',unassigned+'명'],['조건 위반',violations+'명'],['반 평균 등급 차',spread==null?'—':spread.toFixed(3)]])+
          table('반|인원|남|여|성별 미상|산출 인원|평균 등급'+(key?'|선택 인원':''),rooms.map(r=>[
            r.room+'반',r.total,r.male,r.female,r.unknown,r.graded,fmt(r.average),
            ...(key?[list.filter(s=>s.room===r.room && s.choices.includes(key)).length]:[])]));
        const visible=list.filter(s=>(s.no+s.name).includes(query)&&(!filter||(filter==='issues'?s.problem||s.sameName||s.only==='이름 불일치':s.room===+filter)));
        $('lists').innerHTML=[...classes,undefined].map(n=>{
          const group=visible.filter(s=>s.room===n || (n==null&&!classes.includes(s.room))).sort((a,b)=>order===1?(a.grade??10)-(b.grade??10):order===2?(b.z??-99)-(a.z??-99):a.name.localeCompare(b.name,'ko'));
          if (!group.length) return '';
          return `<h2 class="mt-4 font-semibold">${n?n+'반':'미배정·반 확인'} · ${group.length}명 ${key?' · 선택 '+group.filter(s=>s.choices.includes(key)).length+'명':''}</h2>`+
            table('학번|이름|성별|등급|z점수|점검|옮기기',group.map(s=>[esc(s.no),s.choices.includes(key)?'<mark>'+esc(s.name)+'</mark>':esc(s.name),
            `<span class="${s.gender==='남'?'text-blue-700':'text-purple-700'}">${esc(s.gender||'—')}</span>`,fmt(s.grade),fmt(s.z),s.problem+(s.sameName?' 동명이인':''),
            `<select data-move="${esc(s.no)}"><option value="">반 선택</option>${classes.map(r=>`<option value="${r}">${r}반</option>`).join('')}</select>`]));
        }).join('')||'<p>해당 학생이 없어요.</p>';
      }
      on('room-search',draw,'input');
      on('room-filter',draw,'change');
      on('lists',e=>{if(e.target.value) run('move',{no:e.target.dataset.move,room:+e.target.value});},'change');
      on('choice',draw,'change');
      on('order',draw,'change');
      on('balance',()=>run('balance'));
      on('apply',async()=>{if(confirm('기존 진급자료를 현재 배정안으로 바꿀까요?')) {await run('apply');renderSide();}});
      on('export',()=>run('export'));
      draw();
      return;
    }
    if (tab==='rules') {
      const {rules,list,subjects,warning}=data;
      const keys=['남','여',...subjects.map(c=>c.key)];
      body.innerHTML=`<p>진급반 수 ${input('count',rules.count,'number')} · 가능 반은 쉼표로 나눠 적어요. 비우면 모든 반이 가능해요.</p>
        <p class="text-red-700">${esc(warning)}</p>
        ${table('조건|선택 인원|평균 등급|가능 반',keys.map((k,i)=>{
          const c=subjects[i-2];
          return [esc(k),c?.count??list.filter(s=>s.gender===k).length,c?.graded?fmt(c.sum/c.graded):'—',input('limit'+i,rules.limits[k]?.join(','))];
        }))}
        <label>분리할 학번 두 개씩 한 줄에 입력 <textarea id="pairs" rows="3" placeholder="10117 10118">${esc(rules.pairs.map(p=>p.join(' ')).join('\n'))}</textarea></label>
        <div>${button('save-rules','조건 저장')} ${button('assign','자동 배정',true)}</div>
        <p>성적과 신청 중 한쪽에만 있어도 배정 대상입니다. 과학 Ⅱ의 이전 학기 Ⅰ 선택 여부는 참고용입니다.</p>
        ${table('학번|이름|자료 대조|선수 과목 확인|진급반|점검',list.map(s=>[esc(s.no),esc(s.name),s.only||'일치',esc(s.science.join(', ')),esc(s.room??'—'),s.problem]))}`;
      const save=action=>run(action,{count:num('count'),
        limits:Object.fromEntries(keys.map((k,i)=>[k,$('limit'+i).value.trim().split(/[,\s]+/).filter(Boolean).map(Number)]).filter(([,v])=>v.length)),
        pairs:$('pairs').value.split('\n').filter(l=>l.trim()).map(l=>l.trim().split(/[,\s]+/))});
      on('save-rules',()=>save('rules'));
      on('assign',()=>{if (!list.some(s=>s.room)||confirm('현재 배정안을 새로 계산할까요?')) save('assign');});
      return;
    }
    body.innerHTML = `<p>성적은 이 PC에서만 처리합니다. 동기화되지 않는 로컬 폴더의 작업 파일을 사용하세요.</p>
      ${button('pick-scores','반별 성적 엑셀 고르기',true)}
      <details><summary>임시 엑셀 양식 안내</summary>첫 시트 맨 위에 1학년 1반처럼 적고, 다음 줄에 번호, 이름, 학년, 학기, 교과, 과목, 단위, 석차등급, 성취도, 원점수, 평균, 표준편차, 인원, 학교지정(예)을 넣어요. 학생별 한 과목에 한 줄입니다.</details>`;
    on('pick-scores',()=>{ if (!courses.length || confirm('이전 성적을 교체합니다. 모든 반 파일을 함께 선택하세요.')) run('import'); });
    if (!courses.length) return;
    const filters = ['전체','전체 해제','등급 과목만','학교 지정만','1학년 해제','2학년 해제','무등급 해제'];
    body.insertAdjacentHTML('beforeend', `<details><summary>반영 과목과 환산 설정 · ${courses.length}과목</summary>
      <div class="my-3 flex flex-wrap gap-2">${filters.map((t,i)=>button('filter'+i,t)).join('')}</div>
      ${table('반영|학년 · 학기 · 교과 · 과목|단위|평균|표준편차|인원',courses.map((r,i)=>[
        `<input type="checkbox" id="course${i}" aria-label="${esc(r.key)}" ${!selected || selected.includes(r.key)?'checked':''}>`,esc(r.key),esc(r.units),esc(r.mean??'—'),esc(r.sd??'—'),esc(r.size??'—')]))}
      <p>학년별 상대 비율 ${weights.map((n,i)=> (i+1)+'학년 '+input('weight'+i,n,'number')).join(' ')}</p>
      ${levels.length ? table('성취도|환산 등급|환산 원점수|환산 z점수',levels.map((level,i)=>[esc(level),...['grade','raw','z'].map(k=>input(k+i,conversions.find(c=>c.level===level)?.[k]))])) : ''}
      ${button('recalculate','저장하고 순위 계산',true)}</details>
      <p>${students.length}명 · 등급과 z점수가 모두 없어 제외한 기록 ${skipped}건 · 산출할 수 없는 값은 — 로 표시해요.</p>
      ${button('grade-sort','등급 석차순')} ${button('z-sort','z점수 석차순')}<div id="ranks"></div>`);
    filters.forEach((_,i)=>on('filter'+i,()=>courses.forEach((c,j)=>{
      const box=$('course'+j);
      box.checked=[true,false,c.graded,c.required,box.checked&&c.year!==1,box.checked&&c.year!==2,box.checked&&c.graded][i];
    })));
    on('recalculate',()=>run('settings',{
      selected:courses.filter((_,i)=>$('course'+i).checked).map(c=>c.key),
      weights:weights.map((_,i)=>num('weight'+i)),
      conversions:levels.map((level,i)=>({level,grade:num('grade'+i),raw:num('raw'+i),z:num('z'+i)}))
    }));
    function sort(field) {
      $('ranks').innerHTML=table('학번|이름|과목 수|평균 등급|등급 석차|평균 z|z 석차',
        [...students].sort((a,b)=>(a[field]??Infinity)-(b[field]??Infinity)).map(s=>[esc(s.no),esc(s.name),s.marks.length,fmt(s.grade),s.gradeRank??'—',fmt(s.z),s.zRank??'—']));
    }
    on('grade-sort',()=>sort('gradeRank'));
    on('z-sort',()=>sort('zRank'));
    sort('gradeRank');
  }
  await run();
}

import { renderExam } from './exam.mjs';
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
    if(mode==='exam'&&data.saved){
      const status=$('ex-saved');
      if(status)status.textContent='엑셀 저장 완료 · '+data.saved;
      return;
    }
    if (data.error) {
      if (!$('task-error')) app.replaceChildren(document.createElement('p'));
      ($('task-error') || app.firstChild).textContent = data.error;
      if (mode==='exam') $('task-error')?.scrollIntoView({block:'nearest'});
      return;
    }
    if(action==='choose')tab='rooms';
    if (mode==='exam') {
      if(!data.classes) data.classes=(await api.getSchool()).school?.classes?.[data.grade-1];
      if(location.hash!==hash) return;
      renderExam(data,{action,moved:["seat","swap","layout"].includes(action)?payload:null,app,workHeader,esc,button,metrics,table,input,$,on,run,printPages});
      return;
    }
    const { students, courses, selected, weights, conversions, levels, skipped } = data;
    app.innerHTML = `<section>${workHeader('진급반 편성')}<div class="gyo-panel space-y-4 text-sm">
      <div class="flex flex-wrap gap-2">${button('scores','성적과 순위',tab==='scores')} ${button('rules','조건과 배정',tab==='rules')} ${button('rooms','반별 결과',tab==='rooms')} ${button('reports','학생별 성적표',tab==='reports')}</div>
      <p role="alert" class="text-red-700" id="task-error"></p><div id="task-body" class="space-y-4"></div></div></section>`;
    const body = $('task-body');
    async function compare(rules,current=false) {
      const trigger=$(current?'trade':'assign');
      trigger.disabled=true;
      const error=$('task-error');
      error.textContent='';
      try {
        const preview=await api.schoolTask(path,mode,'compare',{rules,current});
        if(!body.isConnected)return;
        if(preview.error){error.textContent=preview.error;error.scrollIntoView({block:'nearest'});return}
        const {renderComparison}=await import('./promotion-compare.mjs');
        if(!body.isConnected)return;
        const panel=document.createElement('div');
        panel.className='promotion-compare';
        body.after(panel);
        body.hidden=true;
        renderComparison(panel,preview,esc,edit=>run('choose',{...edit,rules,current}),()=>{
          panel.remove();body.hidden=false;trigger.scrollIntoView({block:'center'});
        });
        panel.scrollIntoView({block:'start'});
      } finally {trigger.disabled=false}
    }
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
        ${button('trade','학생 이동·맞교환')} ${button('balance','성별·등급 균형 조정')} ${button('apply','진급자료에 반영',true)} ${button('export','진급 엑셀 저장')}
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
            table('학번|이름|성별|등급|z점수|점검|고정|옮기기',group.map(s=>[esc(s.no),s.choices.includes(key)?'<mark>'+esc(s.name)+'</mark>':esc(s.name),
            `<span class="${s.gender==='남'?'text-blue-700':'text-purple-700'}">${esc(s.gender||'—')}</span>`,fmt(s.grade),fmt(s.z),s.problem+(s.sameName?' 동명이인':''),
            `<input type="checkbox" aria-label="${esc(s.no)} 반 고정" data-pin="${esc(s.no)}" ${s.pinned?'checked':''} ${s.room?'':'disabled'}>`,
            `<select data-move="${esc(s.no)}" ${s.pinned?'disabled':''}><option value="">반 선택</option>${classes.map(r=>`<option value="${r}">${r}반</option>`).join('')}</select>`]));
        }).join('')||'<p>해당 학생이 없어요.</p>';
      }
      on('room-search',draw,'input');
      on('room-filter',draw,'change');
      on('trade',()=>compare(data.rules,true));
      on('lists',e=>{
        if(e.target.dataset.pin)run('pin',{no:e.target.dataset.pin,lock:e.target.checked});
        else if(e.target.value)run('move',{no:e.target.dataset.move,room:+e.target.value});
      },'change');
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
      const fields=[['sports','운동부','sportMode'],['twins','쌍둥이','twinMode'],['pairs','분리 필수'],['together','같은 반 희망']];
      const modeSelect=id=>`<select aria-label="${id==='sportMode'?'운동부':'쌍둥이'} 배정 방법" id="${id}">${[['info','명단만'],['apart','분리 필수'],['same','같은 반 희망']].map(([v,l])=>`<option value="${v}" ${rules[id]===v?'selected':''}>${l}</option>`).join('')}</select>`;
      body.innerHTML=`<p>진급반 수 ${input('count',rules.count,'number')} · 가능 반은 쉼표로 나눠 적어요. 비우면 모든 반이 가능해요.</p>
        <p class="text-red-700">${esc(warning)}</p>
        ${table('조건|선택 인원|평균 등급|가능 반',keys.map((k,i)=>{
          const c=subjects[i-2];
          return [esc(k),c?.count??list.filter(s=>s.gender===k).length,c?.graded?fmt(c.sum/c.graded):'—',input('limit'+i,rules.limits[k]?.join(','))];
        }))}
        <div class="gyo-panel flex flex-wrap items-center gap-2"><h2 class="mr-auto">반편성 고려 사항</h2>${button('rule-template','양식 내려받기')} ${button('rule-import','엑셀 올리기')}</div>
        <p>운동부는 한 줄에 한 명, 나머지는 두 학번씩 적어 주세요. 같은 반 희망은 필수 조건이 맞을 때 반영해요.</p>
        <p id="rule-status" role="status"></p>
        <div class="grid grid-cols-2 gap-4">${fields.map(([key,label,modeId])=>`<div><div class="flex items-center justify-between h-9"><label for="${key}" class="font-semibold">${label}</label>${modeId?modeSelect(modeId):''}</div>
          <textarea class="w-full rounded-lg border border-[#dedede] p-2" rows="3" id="${key}" placeholder="${key==='sports'?'20101':'20101 20102'}">${esc((rules[key]||[]).map(p=>p.join(' ')).join('\n'))}</textarea></div>`).join('')}</div>
        ${data.preferred&&list.some(s=>s.room)?`<p>같은 반 희망 ${data.preferred-data.unmet.length}/${data.preferred}쌍 반영</p>${data.unmet.length?`<details><summary>미반영 명단</summary>${data.unmet.map(pair=>pair.map(no=>esc(no+' '+list.find(s=>s.no===no)?.name)).join(' · ')).join('<br>')}</details>`:''}`:''}
        <div>${button('save-rules','조건 저장')} ${button('assign','자동 배정안 비교',true)}</div>
        <p>성적과 신청 중 한쪽에만 있어도 배정 대상입니다. 과학 Ⅱ의 이전 학기 Ⅰ 선택 여부는 참고용입니다.</p>
        ${table('학번|이름|자료 대조|선수 과목 확인|진급반|점검',list.map(s=>[esc(s.no),esc(s.name),s.only||'일치',esc(s.science.join(', ')),esc(s.room??'—'),s.problem]))}`;
      const readRules=()=>({count:num('count'),
        limits:Object.fromEntries(keys.map((k,i)=>[k,$('limit'+i).value.trim().split(/[,\s]+/).filter(Boolean).map(Number)]).filter(([,v])=>v.length)),
        sportMode:$('sportMode').value,twinMode:$('twinMode').value,
        ...Object.fromEntries(fields.map(([k])=>[k,$(k).value.split('\n').filter(l=>l.trim()).map(l=>l.trim().split(/[,\s]+/))]))});
      async function fileAction(action) {
        const status=$('rule-status');
        const res=await api.schoolTask(path,mode,action);
        if(!status.isConnected||res.canceled)return;
        if(res.error){status.textContent=res.error;return}
        if(action==='template'){status.textContent='양식을 저장했어요.';return}
        if(res.issues.length){
          status.textContent='확인 필요 — '+res.issues.join(' / ');
          if(!confirm(status.textContent+'\n이 행은 빼고 일치하는 명단만 입력할까요?'))return;
        }
        for(const [k] of fields){
          const lines=$(k).value.split('\n').filter(l=>l.trim());
          const known=new Set(lines.map(l=>l.trim().split(/[,\s]+/).sort().join()));
          for(const ids of res[k])if(!known.has(ids.slice().sort().join()))lines.push(ids.join(' '));
          $(k).value=lines.join('\n');
        }
        status.textContent=(res.issues.length?'제외한 항목 — '+res.issues.join(' / ')+' · ':'')+fields.map(([k,l])=>l+' '+res[k].length+(k==='sports'?'명':'쌍')).join(' · ')+(res.duplicates?' · 중복 '+res.duplicates+'건 제외':'')+' — 기존 입력과 합쳤어요. 확인 후 조건을 저장해 주세요.';
      }
      on('rule-template',()=>fileAction('template'));
      on('rule-import',()=>fileAction('considerations'));
      on('save-rules',()=>run('rules',readRules()));
      on('assign',()=>compare(readRules()));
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

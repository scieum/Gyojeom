window.mountWeek = function mountWeek(root, result, weekly, file) {
  const days = '월화수목금';
  const types = ['동아리','창체','공강','지우기'];
  const tools = [[0,'동아리'],[1,'창체'],[2,'공강'],[4,'일찍 끝남'],[3,'지우기']]; // 피그마 426:22001
  const palette = ['eaf0ff 3456bd','e1f5f0 147461','fff1db 925608','f0eaff 7050ac','fce9ed a23d5c','e2f3fc 20688d','eff4dc 556e23','fcece1 a04e1b','e8eafa 565697','e7f5e1 407637'];
  let saved = result.weekFixed, draft = null, tool = 0, active, timer;
  root.innerHTML = `<div class="wk-row"><h2>${Math.floor(result.sem/2)+1}학년 ${result.sem%2+1}학기 주간 배치 예시</h2>
    <select aria-label="주간 배치 추천안" id="week-rank"></select><select id="week-order" aria-label="타임 배치 방식"><option value="sequence">순서대로</option><option value="spread">요일별 분산</option></select><button id="week-edit">고정 시간 설정</button></div>
    <p class="wk-info"></p><div class="wk-row" id="week-tools" hidden>
    ${tools.map(([i,v])=>`<button data-tool="${i}">${v}</button>`).join('')}
    <button id="week-clear">모두 지우기</button><button id="week-cancel">취소</button><button id="week-save">저장</button></div>
    <p role="alert" class="wk-error"></p><table id="week-grid"><thead><tr><th>교시</th>${[...days].map(d=>'<th>'+d+'</th>').join('')}</tr></thead><tbody></tbody></table>
    <p class="wk-foot"></p><aside id="week-tip" role="tooltip" hidden></aside>`;
  const get = sel => root.querySelector(sel);
  const rank = get('#week-rank'), body = get('tbody'), tip = get('aside'), error = get('.wk-error');
  result.picks.forEach((p,i)=>rank.add(new Option(p.rank+'안',i)));
  rank.hidden = result.picks.length===1;
  const plan = ()=>result.picks[Number(rank.value)];
  const buttons = [...root.parentElement.querySelectorAll('[data-plan]')];
  const disabled = buttons.map(b=>b.disabled);
  function shortage(p,fixed) {
    const reserved = Object.values(fixed);
    // 동아리와 창체는 편제표의 창체 총시수에 먼저 포함한다.
    const extra = reserved.filter(t=>t===2).length + Math.max(result.cca,reserved.filter(t=>t===0||t===1).length);
    return Math.max(0,Math.ceil(p.total+extra+result.required-Math.min(weekly,35-reserved.filter(t=>t===4).length)));
  }
  function close() {
    clearTimeout(timer);
    active?.classList.remove('current');
    active?.removeAttribute('aria-describedby');
    active=null;
    tip.hidden=true;
  }
  const leave=()=>{clearTimeout(timer);timer=setTimeout(close,140)};
  tip.onpointerenter=()=>clearTimeout(timer);
  tip.onpointerleave=leave;
  root.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  function show(el,slot,when) {
    close();
    active=el;
    el.classList.add('current');
    el.setAttribute('aria-describedby','week-tip');
    const view=plan().week;
    const rows=(view.lessons||[]).filter(x=>x.group===slot.group&&x.block===slot.block&&x.start<=slot.period&&slot.period<x.end);
    const title=document.createElement('strong');
    title.textContent=el.textContent+' · '+when;
    tip.replaceChildren(title);
    for(const row of rows){
      const line=document.createElement('div'), count=document.createElement('span');
      line.textContent=row.name+' '+row.index+'반';
      count.textContent=row.count==null?'':row.count+'명';
      line.append(count);tip.append(line);
    }
    if(!rows.length)tip.append(view.note||'이 교시에 배치된 분반이 없어요.');
    tip.hidden=false;
    const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
    tip.style.left=Math.max(8,r.right+8+w<=innerWidth-8?r.right+8:r.left-w-8)+'px';
    tip.style.top=Math.max(8,Math.min(r.top,innerHeight-h-8))+'px';
  }
  // d요일을 last교시까지만 수업하고, 그 뒤는 수업 종료로 둔다
  function endDay(d,last) {
    const next={...draft};
    for(let j=0;j<7;j++){
      const pos=d*7+j;
      if(next[pos]===4)delete next[pos];
      if(j<last)continue;
      if(pos in next){error.textContent=days[d]+'요일 '+(j+1)+'교시 고정 시간을 먼저 해제해 주세요.';return false}
      next[pos]=4;
    }
    draft=next;draw();return true;
  }
  function edit(pos) {
    const d=Math.floor(pos/7),j=pos%7;
    // 일찍 끝남: 누른 칸부터 수업 종료. 수업 종료의 첫 칸을 다시 누르면 7교시까지로 되돌린다
    if(tool===4){
      const first=draft[pos]===4&&(j===0||draft[pos-1]!==4);
      if(endDay(d,first?7:j))get('[data-pos="'+pos+'"]')?.focus({preventScroll:true});
      return;
    }
    if(draft[pos]===4){error.textContent='수업 종료 칸은 ‘일찍 끝남’으로 바꾸거나 요일 옆에서 마지막 교시를 골라 주세요.';return}
    const next={...draft};
    if(tool===3||next[pos]===tool)delete next[pos];
    else next[pos]=tool;
    const need=shortage(plan(),next);
    if(need&&need>shortage(plan(),draft)){
      error.textContent='이 시간을 고정하면 '+need+'교시가 부족해요. 수업 시수는 그대로 유지합니다.';return;
    }
    draft=next;draw();
    get('[data-pos="'+pos+'"]').focus({preventScroll:true});
  }
  function draw() {
    close();
    const fixed=draft||saved,p=plan(),need=shortage(p,fixed);
    [...days].forEach((day,d)=>{
      const th=root.querySelector('thead tr').cells[d+1];
      const end=7-Array.from({length:7},(_,j)=>fixed[d*7+j]).filter(t=>t===4).length;
      th.textContent=day;
      if (!draft) { if(end<7) th.append(' · '+end+'교시까지'); return; }
      const select=document.createElement('select');
      select.setAttribute('aria-label',day+'요일 마지막 교시');
      for(let n=1;n<=7;n++)select.add(new Option(n+'교시까지',n,false,n===end));
      select.classList.toggle('wk-early',end<7);
      th.append(select);
      select.onchange=()=>{if(!endDay(d,Number(select.value)))select.value=end};
    });
    rank.disabled=!!draft;
    get('#week-edit').hidden=!!draft;
    get('#week-tools').hidden=!draft;
    buttons.forEach((b,i)=>b.disabled=disabled[i]||!!draft||!!shortage(result.picks[i],saved));
    get('#week-save').disabled=!!need;
    root.classList.toggle('editing',!!draft);
    get('.wk-info').textContent=draft?'종류를 고르고 칸을 누르세요. 같은 종류로 다시 누르면 해제돼요. ‘일찍 끝남’을 고르고 칸을 누르면 그 교시부터 수업이 없어요. 동아리는 창체 시수에 포함해요.':order.value==='spread'?'고정 시간을 피해 같은 타임을 여러 요일에 나눈 예시예요. 교사 조건은 시간표 메뉴에서 확인해요.':'고정 시간을 건너뛰고 월요일 1교시부터 타임 순서대로 채운 예시예요.';
    error.textContent=need?need+'교시가 부족해요. 고정 시간이나 주당 교시를 확인해 주세요.':'';
    const slots=[];
    let index=0;
    for(const [group,g] of p.groups.entries())for(const [i,b] of g.blocks.entries()){
      if(!Number.isInteger(b.width)){body.replaceChildren();error.textContent='정수 교시만 주간표에 표시할 수 있어요.';return}
      for(let period=0;period<b.width;period++)slots.push({index,group,block:i+1,period});
      index++;
    }
    const grid=order.value==='spread'?distributeWeek(slots,fixed):[];
    if(!grid||slots.length>35-Object.keys(fixed).length){
      body.replaceChildren();get('.wk-foot').textContent='고정 시간을 줄여야 모든 타임을 표시할 수 있어요.';
      if(!draft)return;
    }
    let cursor=0;
    const arranged=grid||[];
    if(order.value==='sequence'&&slots.length<=35-Object.keys(fixed).length)
      for(let pos=0;pos<35;pos++)if(!(pos in fixed))arranged[pos]=slots[cursor++];
    body.replaceChildren();
    for(let j=0;j<7;j++){
      const tr=body.insertRow();
      tr.innerHTML='<th scope="row">'+(j+1)+'</th>';
      for(let d=0;d<5;d++){
        const pos=d*7+j,slot=arranged[pos],td=tr.insertCell(),when=days[d]+'요일 '+(j+1)+'교시';
        if(!slot&&!(pos in fixed)&&!draft)continue;
        const el=document.createElement('button');
        el.dataset.pos=pos;td.append(el);
        if(fixed[pos]===4){
          el.textContent='수업 종료';el.className='wk-end';el.disabled=!draft;
        }else if(pos in fixed){
          el.className='wk-fixed';el.textContent=types[fixed[pos]];el.disabled=!draft;
          el.style.setProperty('--dot',['#5567ba','#138774','#888'][fixed[pos]]);
        }else if(slot){
          const [bg,ink]=palette[slot.index]?.split(' ') || [];
          el.style.setProperty('--bg',bg?'#'+bg:'hsl('+slot.index*137+' 60% 94%)');
          el.style.setProperty('--ink',ink?'#'+ink:'hsl('+slot.index*137+' 55% 32%)');
          el.textContent=('ABCDEFGHIJKLMNOPQRSTUVWXYZ'[slot.index]??slot.index+1)+'타임';
          el.dataset.slot=slot.index;
          if(!draft){
            el.onpointerenter=e=>{if(e.pointerType==='mouse')show(el,slot,when)};
            el.onfocus=el.onclick=()=>show(el,slot,when);
            el.onblur=el.onpointerleave=leave;
          }
        }
        el.setAttribute('aria-label',when+' '+(el.textContent||'빈 칸'));
        if(draft)el.onclick=()=>edit(pos);
      }
    }
    const ended=Object.values(fixed).filter(t=>t===4).length;
    const early=[...days].map((day,d)=>[day,7-Array.from({length:7},(_,j)=>fixed[d*7+j]).filter(t=>t===4).length]).filter(([,n])=>n<7);
    get('.wk-foot').textContent=draft?'타임 '+slots.length+'교시 · 고정 '+(Object.keys(fixed).length-ended)+'교시 · 수업 종료 후 '+ended+'교시'+(early.length?' · 일찍 끝나는 날 '+early.map(([day,n])=>day+'('+n+'교시까지)').join(' '):''):
      '타임에 마우스를 올리면 함께 열리는 과목을 볼 수 있어요. '+(p.week.note||'분반과 인원은 시험 배정 기준이에요.');
  }
  function choose(i){
    tool=i;
    root.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.tool)===i));
  }
  root.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>choose(Number(b.dataset.tool)));
  const order=get('#week-order');
  order.onchange=rank.onchange=draw;
  get('#week-edit').onclick=()=>{draft={...saved};choose(0);draw()};
  get('#week-clear').onclick=()=>{draft={};draw()};
  get('#week-cancel').onclick=()=>{draft=null;draw()};
  get('#week-save').onclick=async()=>{
    const next=draft;
    get('#week-save').disabled=true;
    const res=await window.gyojeom.saveWeekFixed(file,result.sem,next);
    if(res.error){error.textContent=res.error;get('#week-save').disabled=false;return}
    saved=next;draft=null;draw();
  };
  draw();
};

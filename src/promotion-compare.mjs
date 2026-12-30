// 선택한 안의 편집 기록만 쌓는다. 적용 전까지는 작업 파일을 바꾸지 않는다.
export function renderComparison(root,data,esc,accept,cancel) {
  const board=window.promotionBoard;
  const options=data.plans.map(p=>({...p,history:[p.plan],edits:[]}));
  const people=new Map(data.list.map(s=>[s.no,s]));
  const label=no=>esc(people.get(no).name)+' '+esc(no);
  const fmt=v=>v==null?'—':v.toFixed(2);
  const pairText=pair=>label(pair[0])+' · '+label(pair[1]);
  const rankName=p=>p.rank==='현재'?'현재 배정':p.rank+'안';
  let threshold=board.defaultThreshold,onlyCandidates=false;
  let active=0,selected='',pending=null,query='',onlyNames=false,subject='';
  root.innerHTML=`<div class="pc-top"><h2>${data.plans.length>1?'자동 배정안 비교':'학생 이동·맞교환'}</h2>
    <span>${esc(data.grade)}학년 · ${data.classes.length}개 반 · ${data.list.length}명</span><em id="pc-check"></em>
    <button id="pc-back">돌아가기</button><button id="pc-apply"></button></div>
    <div id="pc-cards"></div><div id="pc-result"></div>
    <div class="pc-top"><h2>학생 이동·맞교환</h2><input id="pc-search" aria-label="학번 또는 이름" placeholder="학번 또는 이름">
    <label><input id="pc-duplicates" type="checkbox"> 같은 반 이름 중복만</label>
    <button id="pc-undo">되돌리기</button></div>
    <div id="pc-guide"></div><div id="pc-board"></div>`;
  const get=id=>root.querySelector('#pc-'+id)??document.getElementById('pc-'+id);
  let stats,plan,option;
  function draw(){
    option=options[active];plan=option.history.at(-1);
    const summaries=options.map(p=>board.summary(data,p.history.at(-1)));
    stats=summaries[active];
    const best=(f,min=true)=>{const v=summaries.map(f);return min?Math.min(...v):Math.max(...v)};
    const blue=(v,b)=>options.length>1&&v===b?' class="pc-best"':'';
    const clean=summaries.every(s=>!s.missing.length&&!s.violations);
    get('check').className=clean?'ok':'warn';
    get('check').textContent=options.length===1?'':clean?`${options.length===3?'세':options.length+'개'} 안 모두 미배정 0명 · 필수 조건 위반 0건`:summaries.map((s,i)=>options[i].rank+'안 미배정 '+s.missing.length+'명 · 위반 '+s.violations+'건').join(' / ');
    get('cards').innerHTML=options.length===1?'':options.map((p,i)=>{
      const s=summaries[i];
      const same=options.findIndex((o,k)=>k<i&&data.list.every(v=>o.history.at(-1)[v.no]===p.history.at(-1)[v.no]));
      const note=p.edits.length?'직접 조정 '+p.edits.length+'건':same>=0?options[same].rank+'안과 같은 배정':s.missing.length?'미배정 '+s.missing.length+'명':'';
      return `<button data-rank="${i}" aria-pressed="${active===i}"><strong><em>${p.rank}안</em>${p.title}</strong>
        <span>반 평균 등급 차이<b${blue(s.spread,best(x=>x.spread??Infinity))}>${fmt(s.spread)}등급</b></span><span>최대 인원 차이<b${blue(s.sizes,best(x=>x.sizes))}>${s.sizes}명</b></span>
        <span>같은 반 희망 반영<b${blue(s.met,best(x=>x.met,false))}>${s.met} / ${data.soft.length}쌍</b></span>
        ${note?`<small>${note}</small>`:''}</button>`;
    }).join('');
    get('cards').querySelectorAll('button').forEach(b=>b.onclick=()=>{active=+b.dataset.rank;selected='';pending=null;draw()});
    get('apply').textContent=options.length>1?rankName(option)+' 적용':'변경 적용';
    get('apply').disabled=!!(stats.missing.length||stats.violations||pending);
    get('undo').disabled=!option.edits.length;
    const subjects=[...new Set(data.list.flatMap(s=>s.choices))];
    const rows=stats.rooms;
    get('result').innerHTML=`<div class="pc-top"><h2>${rankName(option)} 반별 결과</h2>
      <span>${describe(option,stats)}</span>
      <select id="pc-subject" aria-label="선택과목 분포"><option value="">선택과목 분포</option>${subjects.map(k=>`<option ${subject===k?'selected':''}>${esc(k)}</option>`).join('')}</select></div>
      <div class="pc-scroll"><table><thead><tr><th>진급반</th><th>인원</th><th>남학생</th><th>여학생</th>${rows.some(r=>r.male+r.female<r.total)?'<th>미상</th>':''}<th>평균 등급</th><th>운동부</th><th>동일반 희망</th><th>필수 위반</th>${subject?'<th>선택 인원</th>':''}</tr></thead><tbody>
      ${rows.map(r=>`<tr><td>${r.room}반</td><td>${r.total}명</td><td>${r.male}</td><td><meter min="0" max="${r.male+r.female||1}" value="${r.male}" aria-label="남학생 비율"></meter>${r.female}</td>
      ${rows.some(x=>x.male+x.female<x.total)?'<td>'+(r.total-r.male-r.female)+'</td>':''}<td title="등급 산출 ${r.graded}명">${fmt(r.average)}</td><td>${r.sports}명</td><td>${r.pairs}쌍</td><td>${r.violations}건</td>${subject?'<td>'+data.list.filter(s=>plan[s.no]===r.room&&s.choices.includes(subject)).length+'명</td>':''}</tr>`).join('')}</tbody></table></div>
      <p>필수 조건은 과목별·성별 배정 가능 반, 분리 대상 ${data.hard}쌍, 고정 학생 ${data.list.filter(s=>s.pinned).length}명이에요.</p>
      ${stats.unmet.length?`<details><summary>같은 반 희망 미반영 ${stats.unmet.length}쌍</summary>${stats.unmet.map(pairText).join('<br>')}</details>`:''}`;
    get('subject').onchange=e=>{subject=e.target.value;draw()};
    drawBoard();
  }
  // 반별 결과 제목 옆 한 줄: 그 안이 무엇을 가장 잘 맞췄는지
  function describe(p,s){
    const sizes=s.rooms.map(r=>r.total),gap=Math.max(...s.rooms.map(r=>Math.abs(r.male-r.female)));
    const range=Math.min(...sizes)===Math.max(...sizes)?`모든 반이 ${sizes[0]}명이에요`:`반별 인원은 ${Math.min(...sizes)}~${Math.max(...sizes)}명이에요`;
    if(p.rank==='A')return `반 평균 등급 차이가 ${fmt(s.spread)}${options.every(o=>(board.summary(data,o.history.at(-1)).spread??Infinity)>=(s.spread??Infinity))?'로 가장 작아요':'예요'}.`;
    if(p.rank==='B')return s.sizes?range+'.':`모든 반이 ${sizes[0]}명이고 남녀 인원 차이는 반마다 ${gap}명 이내예요.`;
    if(p.rank==='C')return (data.soft.length&&s.met===data.soft.length?`희망한 ${s.met}쌍 모두 같은 반이에요. `:`같은 반 희망 ${s.met} / ${data.soft.length}쌍을 반영했어요. `)+range+'.';
    return `미배정 ${s.missing.length}명 · 조건 위반 ${s.violations}명 · 이름 중복 ${s.matches.length}쌍`;
  }
  function drawBoard(){
    const {moves,swaps}=selected?board.candidates(data,plan,selected,threshold):{moves:[],swaps:[]};
    const candidates=new Map(swaps.map((s,i)=>[s.edit.other,{...s,order:i}]));
    const source=people.get(selected);
    const help=!Number.isFinite(source?.grade)?'평균 등급이 없어 맞교환 후보를 계산할 수 없어요.':
      swaps.length?'진한 민트는 등급 차이가 작은 추천 후보, 연한 민트는 그 밖의 적합한 후보예요.':
      '이 범위에서 이름 중복 없이 양쪽 배정 조건과 기존 동일반 희망을 지킬 수 있는 후보가 없어요.';
    const guide=get('guide');
    get('apply').disabled=!!(stats.missing.length||stats.violations||pending);
    guide.innerHTML=selected?`<div class="pc-top"><strong>${label(selected)} · ${plan[selected]?plan[selected]+'반':'미배정'} · 평균 ${fmt(source.grade)}</strong><button id="pc-reset">선택 해제</button>
      <select id="pc-move" aria-label="혼자 옮길 반"><option value="">한 명만 이동</option>${moves.map((m,i)=>`<option value="${i}">${m.edit.room}반으로 이동</option>`).join('')}</select>
      <label>등급 차이 <select id="pc-grade">${board.thresholds.map(v=>`<option value="${v}" ${threshold===v?'selected':''}>${v.toFixed(2)} 이내</option>`).join('')}</select></label>
      <label><input id="pc-eligible" type="checkbox" ${onlyCandidates?'checked':''}> 맞교환 후보만 보기 (${swaps.length}명)</label></div>
      <p>${help}</p>
      ${pending?`<div class="pc-preview" role="status"><strong>${pending.edit.other?label(pending.edit.other)+' 학생과 맞교환 · 등급 차이 '+fmt(pending.difference):pending.edit.room+'반으로 이동'}</strong>
      <span>인원 차 ${stats.sizes} → ${pending.sizes}명 · 등급 차 ${fmt(stats.spread)} → ${fmt(pending.spread)} · 이름 중복 ${stats.matches.length} → ${pending.duplicates}쌍 · 희망 반영 ${stats.met} → ${pending.met}쌍</span>
      <button id="pc-confirm">이 안에 반영</button><button id="pc-dismiss">취소</button></div>`:''}`:
      '<p>학생을 고르면 평균 등급이 비슷하고 양쪽 반의 조건을 지키는 후보가 민트색으로 표시돼요. 같은 반의 이름 중복은 주황색이에요.</p>';
    if(selected){
      get('eligible').onchange=e=>{onlyCandidates=e.target.checked;drawBoard()};
      get('grade').onchange=e=>{threshold=Number(e.target.value);pending=null;drawBoard()};
      get('reset').onclick=()=>{selected='';pending=null;drawBoard()};
      get('move').onchange=e=>{pending=moves[e.target.value]||null;drawBoard()};
      if(pending){
        get('dismiss').onclick=()=>{pending=null;drawBoard()};
        get('confirm').onclick=()=>{
          const next=board.change(data,plan,pending.edit);
          if(!next)return;
          option.history.push(next);option.edits.push(pending.edit);
          selected='';pending=null;draw();
        };
      }
    }
    const visible=data.list.filter(s=>s.no===selected||
      (!selected||!onlyCandidates||candidates.has(s.no))&&(!onlyNames||stats.flags[s.no])&&(s.name+s.no).includes(query));
    const rooms=stats.missing.length?[0,...data.classes]:data.classes;
    const panel=get('board');
    panel.innerHTML=rooms.map(n=>{
      const group=visible.filter(s=>(plan[s.no]||0)===n);
      if(!group.length)return '';
      group.sort((a,b)=>(candidates.get(a.no)?.order??9999)-(candidates.get(b.no)?.order??9999)||a.name.localeCompare(b.name,'ko'));
      return `<section><strong>${n?n+'반':'미배정'} · ${group.length}명</strong>${group.map(s=>{
        const c=candidates.get(s.no),flag=stats.flags[s.no],chosen=s.no===selected;
        const css=chosen?'chosen':c?c.order<3?'best':'possible':flag?'duplicate':'';
        return `<button data-no="${esc(s.no)}" class="${css}" aria-pressed="${!!chosen}" ${s.pinned||selected&&!c&&!chosen?'disabled':''}><b>${esc(s.name)}</b> ${esc(s.no)}
          <small>${[flag,s.pinned?'고정':'',chosen?'선택':c?(css==='best'?'추천 · ':'')+'평균 '+fmt(s.grade)+' · 차이 '+fmt(c.difference):''].filter(Boolean).join(' · ')}</small></button>`;
      }).join('')}</section>`;
    }).join('')||'<p>해당 학생이 없어요.</p>';
    panel.onclick=e=>{
      const b=e.target.closest('button[data-no]');if(!b||b.disabled)return;
      const no=b.dataset.no;
      if(!selected||no===selected){
        selected=selected?'':no;pending=null;
        query='';get('search').value='';onlyNames=false;get('duplicates').checked=false;
      }else pending=candidates.get(no);
      drawBoard();if(!pending)panel.scrollTop=0;guide.scrollIntoView({block:'nearest'});
    };
  }
  get('search').oninput=e=>{query=e.target.value.trim();drawBoard()};
  get('duplicates').onchange=e=>{onlyNames=e.target.checked;drawBoard()};
  get('undo').onclick=()=>{if(option.edits.length){option.edits.pop();option.history.pop();selected='';pending=null;draw()}};
  get('back').onclick=async()=>{if(!options.some(p=>p.edits.length)||await confirmAsk('비교 중에 조정한 내용을 버릴까요?',{yes:'버리기',warning:true}))cancel()};
  get('apply').onclick=async()=>{
    if(!await confirmAsk(rankName(option)+'을 반별 결과에 적용할까요?',{detail:'다른 안의 조정 내용은 저장되지 않아요.\n진급자료 반영은 따로 해요.',yes:'적용하기'}))return;
    const apply=get('apply');apply.disabled=true;
    try{await accept({rank:option.rank,token:data.token,edits:option.edits})}finally{apply.disabled=false}
  };
  draw();
}

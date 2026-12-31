// 학생별 화면, 개인 PDF와 반별 인쇄에서 같은 확인서를 사용한다.
export function receipt(v,s,esc){
  const books=v.subjects.filter(x=>!x.none && s.picks.includes(x.key));
  const info=[['반 · 번호',s.cls+'반 '+s.number+'번'],[s.no===s.student_no?'학번':'신학번',s.no],['이름',s.name]];
  const node=document.createElement('section');
  node.className='book-receipt';
  const ordered=new Map(s.ordered.map(o=>[o.key,o.now]));
  const rows=books.map((x,i)=>{
    const now=ordered.get(x.key);
    const subject=now
      ? `<b>※ ${esc(x.name)}</b> <small>주문 때 과목</small>${now.length?` <em>지금은 ${esc(now.join('·'))}</em>`:''}`
      : esc(x.name);
    return `<tr${now?' class="ordered"':''}><td>${i+1}</td><td>${subject}</td><td>${esc(x.group)}</td><td><span class="book-check"></span></td></tr>`;
  });
  // 신청했지만 교과서가 없는 과목도 보여 줘야 빠졌다고 오해하지 않는다 (사용자 2026-12-31, 피그마 632:25253)
  const without=v.subjects.filter(x=>x.none && s.picks.includes(x.key));
  for(const x of without)rows.push(`<tr class="none"><td></td><td>${esc(x.name)} <small>교과서 없음</small></td><td>${esc(x.group)}</td><td>—</td></tr>`);
  node.innerHTML=`
    <div class="book-year">${esc(v.year)}학년도 · ${esc(v.grade)}학년</div>
    <h2>교과서 수령 확인서<span>받을 교과서 <strong>${books.length}권</strong></span></h2>
    <div class="book-info">${info.map(([k,x])=>`<span>${k}<b>${esc(x)}</b></span>`).join('')}</div>
    <table><thead><tr><th>번호</th><th>과목</th><th>구분</th><th>받음</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    ${books.some(x=>ordered.has(x.key))?`<div class="book-note"><b>※ 표시 과목은 꼭 받아 가세요</b>
      교과서를 주문한 뒤에 수강신청을 바꾼 과목이에요. 교과서는 주문할 때 신청한 과목으로 나왔어요.<br>
      지금 듣는 과목이 아니어도 이 교과서를 꼭 받아 가야 해요.</div>`:''}
    ${without.length?`<div class="book-note none"><b>교과서 없음 과목은 받을 책이 없어요</b>
      신청한 과목이지만 학교에서 나눠 주는 교과서가 없는 과목이에요.<br>수업은 그대로 들어요.</div>`:''}
    <footer><span>받은 날</span><span>학생 서명</span></footer>`;
  return node;
}

function paper(){
  const el=document.createElement('article');
  el.className='book-paper';
  return el;
}

// 긴 과목명이나 변경 안내로 높이가 늘어날 때만 여백과 행 높이를 줄인다.
function fit(item,limit){
  item.classList.remove('compact','dense');
  for(const mode of ['compact','dense']){
    if(item.offsetHeight<=limit)return true;
    item.classList.add(mode);
  }
  return item.offsetHeight<=limit;
}

export async function saveReceipt(title,item){
  const sheet=paper();
  sheet.id='book-pdf';
  sheet.append(item.cloneNode(true));
  document.body.append(sheet);
  try{
    await document.fonts.ready;
    fit(sheet.firstElementChild,1006);
    return await window.gyojeom.studentOutput({title,format:'pdf',kind:'book-receipt'});
  }finally{sheet.remove()}
}

// 인쇄 범위: 선택 학생 · 반별 전체(반 고르기) · 모든 학생(학년 고르기) (피그마 483:22397, 483:22432)
export function preview(v,student,esc,tb,scope0=0){
  const box=document.createElement('dialog');
  box.id='book-preview';
  box.innerHTML='<header>인쇄 미리보기 · A4<span class="book-scope" role="group" aria-label="인쇄 범위"><button aria-pressed="true">선택 학생</button><button aria-pressed="false">반별 전체</button><button aria-pressed="false">모든 학생</button></span><select hidden></select><output></output><button>닫기</button><button>인쇄</button></header><main></main>';
  document.body.append(box);
  const main=box.querySelector('main'),pick=box.querySelector('select'),note=box.querySelector('output'),tabs=[...box.querySelectorAll('.book-scope button')];
  let scope=0,run=0;
  const views={[v.grade]:v};
  async function draw(){
    const ticket=++run;
    let view=v,students=[student];
    if(scope===1)students=v.students.filter(x=>x.cls===Number(pick.value));
    if(scope===2){
      view=views[pick.value]??=await tb('grade',{grade:Number(pick.value)});
      if(ticket!==run)return;
      if(view.error){delete views[pick.value];main.replaceChildren();note.textContent=view.error;return}
      students=view.students;
    }
    main.replaceChildren();
    for(let i=0;i<students.length;){
      const sheet=paper();
      main.append(sheet);
      const first=receipt(view,students[i++],esc);
      sheet.append(first);
      if(i<students.length && fit(first,466)){
        const second=receipt(view,students[i],esc);
        sheet.append(second);
        if(fit(second,466)){
          const cut=document.createElement('div');
          cut.className='book-cut';
          cut.textContent='자르는 선';
          first.after(cut);
          sheet.classList.add('paired');
          i++;
          continue;
        }
        second.remove();
      }
      fit(first,1006);
    }
    note.textContent=scope?students.length+'명 · A4 '+main.children.length+'장':'';
    main.scrollTop=0;
  }
  tabs.forEach((b,i)=>b.onclick=()=>{
    scope=i;
    tabs.forEach((t,j)=>t.setAttribute('aria-pressed',String(i===j)));
    pick.hidden=!i;
    pick.setAttribute('aria-label',i===1?'반':'학년');
    pick.innerHTML=i===1?v.classes.map(c=>`<option value="${c}"${c===student.cls?' selected':''}>${c}반</option>`).join('')
      :[1,2,3].map(g=>`<option value="${g}"${g===Number(v.grade)?' selected':''}>${g}학년</option>`).join('');
    draw();
  });
  pick.onchange=draw;
  box.querySelector('header>button').onclick=()=>box.close();
  box.querySelector('header>button:last-child').onclick=()=>window.print();
  box.onclose=()=>box.remove();
  box.showModal();
  if(scope0)tabs[scope0].click();else draw();
}

import {reportPages,reportNames,examTitle} from '../lib/exam-reports.mjs';

export function setupReports(data,ctx){
  const {$,esc,on,button,table,printPages,run}=ctx;
  const {staff}=data;
  const board=reportPages(data,'board');
  const daily=reportPages(data,'duty');
  const personal=reportPages(data,'student');
  const notice=reportPages(data,'notice');
  const teacher=reportPages(data,'teachers')[0];
  const kinds=['board','duty','teachers','student','notice'];
  const byKind={board,duty:daily,teachers:teacher?[teacher]:[],student:personal,notice};
  // 감독 일람표: 교시 줄 + 역할 줄, 복도감독은 맡은 고사실에 걸쳐 칸을 합친다 (피그마 389:20751)
  const boardTable=page=>{
    const span=new Map(page.merges.map(m=>[m.row+':'+m.col,m.rows]));
    const room=page.columns[0]==='위치'?1:0; // 위치(층) 칸이 있으면 장소는 둘째 칸
    const hidden=new Set(page.merges.flatMap(m=>Array.from({length:m.rows-1},(_,k)=>(m.row+k+1)+':'+m.col)));
    return `<table class="ex-board"><thead><tr>${page.groups.map(g=>`<th colspan="${g.span}">${esc(g.text)}</th>`).join('')}</tr>
      <tr>${page.columns.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${page.rows.map((row,i)=>`<tr>${row.map((v,c)=>hidden.has(i+':'+c)?'':`<td${span.has(i+':'+c)?` rowspan="${span.get(i+':'+c)}"`:''}${c===room?' class="ex-board-room"':c<room?' class="ex-board-loc"':''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  };
  const article=(kind,page)=>`<article class="ex-paper"><header><h2>${esc(examTitle(data,kind))} · ${reportNames[kind]}</h2><strong>${esc(page.label)}</strong></header>${page.groups?boardTable(page):table(page.columns.join('|'),page.rows.map(row=>row.map(v=>esc(v))))}</article>`;
  $('ex-reports-box').insertAdjacentHTML('afterbegin',`<section class="ex-box" id="ex-reports">
    <header><h2>고사 출력물</h2><span id="ex-saved" role="status"></span></header>
    <div class="ex-tools">${kinds.map(k=>`<button type="button" data-report="${k}">${reportNames[k]}</button>`).join('')}</div>
    <p id="ex-report-hint"></p>
    <div class="ex-tools"><label id="ex-find">학번 또는 이름 <input id="exam-search" type="search" placeholder="학생 찾기"></label>
      <select id="exam-student" aria-label="응시 학생"></select><select id="ex-report-day" aria-label="출력 날짜"></select></div>
    <div id="exam-plan"></div>
    <footer>${button('report-one','선택 인쇄')}${button('report-all','전체 인쇄')}${button('report-save-one','선택 엑셀')}${button('report-save','전체 엑셀 저장',true)}</footer>
  </section>`);
  let kind;
  const day=$('ex-report-day'),student=$('exam-student');
  const selected=()=>byKind[kind].find(p=>p.id===(kind==='student'?student.value:kind==='teachers'?'all':day.value));
  function show(){
    const page=selected();
    const conflict=(kind==='teachers'||kind==='duty'||kind==='board')&&staff?.conflicts?.length;
    $('exam-plan').innerHTML=page?article(kind,page):kind==='student'?'해당 학생이 없어요.':'실 배정 현황 아래에서 감독교사를 먼저 배정해 주세요.';
    $('report-one').disabled=$('report-save-one').disabled=!page;
    if(conflict)$('exam-plan').textContent='연가·복무와 겹치는 감독이 있어요. 감독교사 배정에서 교체한 뒤 출력하세요.';
    $('report-save').disabled=$('report-all').disabled=!byKind[kind].length;
  }
  function find(){
    const q=$('exam-search').value.trim();
    student.replaceChildren(...personal.filter(p=>p.label.includes(q)).map(p=>new Option(p.label,p.id)));
    show();
  }
  function choose(key){
    kind=key;
    $('ex-saved').textContent='';
    for(const el of $('ex-reports').querySelectorAll('[data-report]'))el.setAttribute('aria-pressed',String(el.dataset.report===kind));
    const isStudent=kind==='student',isTeacher=kind==='teachers';
    $('ex-find').hidden=student.hidden=!isStudent;
    day.hidden=isStudent||isTeacher||!byKind[kind].length;
    day.replaceChildren(...(day.hidden?[]:byKind[kind].map(p=>new Option(p.label,p.id))));
    const hints={
      board:'날짜마다 한 장이에요. 고사실에 위치(층)를 적어 두면 층별로 묶고, 복도감독도 층마다 맡겨요.',
      duty:'날짜를 선택하면 학급과 장소별로 매 교시 근무하는 감독교사를 볼 수 있습니다.',
      teachers:'첫 시트는 전 교사의 날짜·교시별 장소와 역할입니다. 뒤에는 날짜별 감독표가 있습니다. 업무 점수는 제외합니다.',
      student:'시험과 자습 모두 교시별로 이동할 교실과 좌석을 표시합니다. 전체 인쇄는 학생마다 새 페이지에서 시작합니다.',
      notice:'게시용에는 학번과 이름 없이 과목, 장소, 인원만 표시합니다.'
    };
    $('ex-report-hint').textContent=hints[kind]+((isTeacher||kind==='duty'||kind==='board')&&staff?.omitted.length?' · 제외된 학년(미배정 또는 재확인 필요) '+staff.omitted.join(', ')+'학년':'');
    $('report-one').hidden=$('report-save-one').hidden=$('report-all').hidden=isTeacher;
    $('report-one').textContent=isStudent?'이 학생 인쇄':'이 날짜 인쇄';
    $('report-save-one').textContent=isStudent?'이 학생 엑셀':'이 날짜 엑셀';
    $('report-all').textContent=isStudent?'전원 인쇄 ('+personal.length+'명)':'전 날짜 인쇄';
    $('report-save').textContent=isTeacher?'전 교사 배포용 엑셀 저장':'전체 엑셀 저장';
    if(isStudent)find();else show();
  }
  for(const el of $('ex-reports').querySelectorAll('[data-report]'))el.onclick=()=>choose(el.dataset.report);
  on('exam-search',find,'input');
  on('exam-student',show,'change');
  on('ex-report-day',show,'change');
  on('report-one',()=>printPages(article(kind,selected())));
  on('report-all',()=>printPages(byKind[kind].map(p=>article(kind,p)).join('')));
  on('report-save-one',()=>run('report',{kind,id:selected().id}));
  on('report-save',()=>run('report',{kind}));
  choose(board.length?'board':'student');
}

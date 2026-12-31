import {loads} from './flow-loads.mjs';
import {students} from './flow-students.mjs';
import {sidebar,preview} from './flow-preview.mjs';
import {progress} from './flow-progress.mjs';
import {compare} from './flow-compare.mjs';
import {reviewBody} from './flow-review.mjs';

const states=new Map();
export async function openBoard({app,file,term,esc,btn,workHeader,renderSide,confirmBox,review}){
  const api=window.gyojeom,key=JSON.stringify([file,term]);
  const ui=states.get(key)||{view:0,group:0,only:false,query:'',count:30,scroll:{}};
  states.set(key,ui);
  const shell=document.createElement('section');
  shell.className='gyo-full';
  app.replaceChildren(shell);
  let d,pending,edit,busy=false,notice='';
  const call=(kind,extra={})=>api.flow(file,term,{kind,revision:d?.revision,...extra});
  const $=s=>shell.querySelector(s);
  function select(row){
    ui.no=row?.student_no;ui.subject=row?.subject_id;ui.section=null;
  }
  const problems=()=>d.problems.filter(p=>p.group===d.group[ui.group]?.group);
  function next(){
    const list=problems();
    select(list[(list.findIndex(x=>x.student_no===ui.no&&x.subject_id===ui.subject)+1)%list.length]);
  }
  async function read(){
    d=await call('read');
    if(!shell.isConnected)return;
    if(d.error){shell.textContent=d.error;return}
    ui.group=Math.min(ui.group,Math.max(0,d.group.length-1));
    if(!ui.no&&!ui.section)select(problems()[0]);
    draw();
  }
  function filter(){
    for(const tr of shell.querySelectorAll('[data-search]'))tr.hidden=!tr.dataset.search.includes(ui.query.trim());
  }
  function remember(){
    const scroll=$('.flow-grid');
    if(scroll)ui.scroll[scroll.dataset.slot]=[scroll.scrollLeft,scroll.scrollTop];
  }
  function draw(){
    if(!shell.isConnected)return;
    const hadFocus=shell.contains(document.activeElement);
    remember();
    const disabled=d.confirmed||!!pending||(!review&&d.sealed);
    const action=review?'<button id="flow-apply" class="'+btn+'" '+(!d.sealed||d.blockers.length||disabled?'disabled':'')+'>최종 반영</button>':
      '<button class="'+btn+'" id="flow-run" '+(disabled||!d.sections.length||!d.group.length?'disabled':'')+'>자동 편성</button>';
    // S86 올린 학생과목선택내역에 타임 글자가 있으면 그대로 가져오기 (피그마 594:24168·594:24231)
    const groupName=d.group[ui.group]?.group,imp=d.imports?.find(x=>x.group===groupName);
    const canImport=imp&&!imp.done&&!d.sealed&&!d.confirmed;
    // 시간 묶음이 메인 (피그마 622:24784): 실행 취소·다시 실행 옆에 엑셀로 저장 · 가져오기 · 배정 확정
    const tools=review?'':'<button class="push" data-history="undo" '+(!d.undo||disabled?'disabled':'')+'>실행 취소</button><button data-history="redo" '+(!d.redo||disabled?'disabled':'')+'>다시 실행</button>'+
      '<button data-sheet class="flow-sheet" '+(d.rows.length?'':'disabled')+'>엑셀로 저장</button>'+
      '<button class="flow-sheet" '+(canImport?'data-import="'+esc(imp.group)+'"':'disabled title="타임이 적힌 학생과목선택내역을 학생 자료에서 올리면 그 타임대로 가져올 수 있어요"')+'>가져오기</button>'+
      '<button id="flow-seal" class="'+btn+'" '+(d.confirmed||pending?'disabled':'')+'>'+(d.sealed?'확정 풀기':'배정 확정')+'</button>';
    shell.innerHTML=workHeader('이동반 편성',{data:{assign:{sections:d.sections},sections:{groups:d.group}},action})+ // groups가 있으면 제목 줄에 이동반 작업표(새 창)
      '<div class="flow"><div class="flow-tools"><strong>'+ (review?'전체 학기':term==='all'?'전체 학기':term+'학기')+' · 학생 '+d.students.length+'명</strong>'+
      '<button data-missing class="'+(d.score.missing?'flow-bad':'')+'">'+(d.score.missing==null?'배정 전':'미배정 '+d.score.missing+'명')+'</button>'+
      '<span>정원 초과 '+d.score.over+'개</span>'+
      tools+
      '</div><output role="status"></output><div class="flow-content"></div><footer>'+
      (review?'진급반과 학생 짝을 확인한 뒤 현재 배정을 모의안으로 교체합니다. 반영 후 확정할 수 있어요.':d.sealed?'확정된 편성안입니다. <a href="#/work/semester-confirm">확정 풀기</a>':'모의 편성 중 · <a href="#/work/semester-confirm">두 학기 편성안 확인</a>')+'</footer></div>';
    if(review)$('#moving-term')?.remove();
    $('output').textContent=notice||(d.stale?'조건이 바뀌어 이전 모의안을 사용할 수 없어요. 다시 편성해 주세요.':d.confirmed?'확정된 작업입니다.':d.issues.join(' · '));
    const root=$('.flow-content');
    if((review&&!d.valid)||(!review&&(!d.sections.length||!d.group.length))){
      const guide=review?reviewBody(d,esc):d.students.length?
        appearance.empty('flow-empty','먼저 분반 수를 저장해 주세요','편성 조건에서 과목별 분반 수를 저장하면 시간 묶음에서 자동 편성을 시작할 수 있어요.','#/work/sections','편성 조건으로 이동'):
        appearance.empty('flow-empty','수강신청 결과를 먼저 올려 주세요','학생별 신청 과목을 불러오면 분반 수를 정하고 편성을 시작할 수 있어요.','#/work/upload/enroll','수강신청 결과 올리기','upload');
      $('.flow').replaceWith(document.createRange().createContextualFragment(guide));
      return;
    }
    if(review){root.innerHTML=reviewBody(d,esc);return}
    if(pending&&!edit){root.innerHTML=compare(d,pending.plans,esc);return}
    const slot=ui.group+'-'+ui.view;
    const band=imp?.done&&ui.imported?.group===groupName?'<div class="flow-import done"><div><strong>다른 프로그램 편성을 가져왔어요 · 분반 '+ui.imported.sections+'개, 학생 '+ui.imported.students+'명 모두 고정</strong><p>'+
      (ui.imported.split.length?esc(ui.imported.split.join(', '))+'은 한 타임에 학생이 몰려 지금 분반 수대로 학번순으로 나눴어요.<br>':'')+'자동 편성은 고정한 자리를 바꾸지 않아요.</p></div></div>':
      canImport?'<div class="flow-import"><div><strong>올린 학생과목선택내역에 타임('+imp.from+'~'+imp.to+')이 들어 있어요</strong><p>다른 프로그램에서 편성을 마쳤다면 그 타임대로 가져와<br>시간표·고사·나이스 자료를 이어서 할 수 있어요.</p></div>'+
      '<button class="primary" data-import="'+esc(imp.group)+'">그 타임대로 가져오기</button></div>':'';
    root.innerHTML='<div class="flow-tools">'+['시간 배치','학생별 배정','과목별 인원'].map((v,i)=>'<button data-view="'+i+'" aria-pressed="'+(ui.view===i)+'">'+v+'</button>').join('')+
      '<select aria-label="선택 묶음" id="flow-group">'+d.group.map((g,i)=>'<option value="'+i+'" '+(ui.group===i?'selected':'')+'>'+esc(g.group)+'</option>').join('')+'</select>'+
      (ui.view===1?'<input type="search" placeholder="이름 또는 학번" aria-label="학생 찾기" value="'+esc(ui.query)+'">':'')+
      // 횟수 지정 · 분반별 추가 허용 (예전 시간 묶음 화면 위쪽, 사용자 2026-12-31 · 피그마 622:24785)
      '<label class="push">횟수 지정 <input id="flow-count" type="number" min="1" max="10000" value="'+ui.count+'"> 회</label>'+
      '<label>분반별 추가 허용 <input id="flow-extra" type="number" min="0" max="50" value="'+(d.allowance[groupName]??0)+'" '+(d.sealed||d.confirmed?'disabled':'')+'> 명</label>'+
      '<button data-allow '+(d.sealed||d.confirmed?'disabled':'')+'>저장</button>'+
      '<label><input type="checkbox" id="flow-only" '+(ui.only?'checked':'')+'> 문제만 보기</label>'+
      '</div>'+
      '<div class="flow-panes">'+band+'<div class="flow-grid flow-scroll" tabindex="0" data-slot="'+slot+'">'+
      (!d.rows.length?'<p>자동 편성을 누르면 시간 배치와 학생 배정을 함께 계산해요.</p>':ui.view===1?students(d,ui,esc):loads(d,ui,esc))+
      '</div><aside>'+(pending?preview(d,edit,pending.plans[0],esc):sidebar(d,ui,esc))+'</aside></div>';
    filter();$('.flow-grid').scrollTo(...(ui.scroll[slot]||[0,0]));
    if(d.sealed||d.confirmed)for(const b of shell.querySelectorAll('[data-pin],[data-lock],[data-move],[data-extra],[data-suggest]'))b.disabled=true;
    if(hadFocus)$('.flow-grid').focus({preventScroll:true});
  }
  async function propose(e){
    const r=await call('preview',{edit:e});
    if(r.error){notice=r.error;return false}
    notice='';pending=r;edit=e;return true;
  }
  async function action(b){
    const a=b.dataset;
    notice='';
    if(b.id==='flow-run'){
      b.disabled=true;
      const r=await progress($('.flow-content'),()=>call('search',{mode:'custom',count:ui.count}),api);
      if(r.error||r.canceled)notice=r.error||'계산을 중단했어요.';
      else {pending=r;edit=null}
    }else if('allow' in a){
      // 정원에 더할 인원은 실제 편성 조건이라 저장하면 모의안은 다시 편성해야 한다
      const input=$('#flow-extra');
      if(!input.reportValidity())return;
      const r=await api.setExtra(file,d.group[ui.group].group,Number(input.value));
      if(r.error){notice=r.error;draw();return}
      notice='분반별 추가 허용을 '+input.value+'명으로 저장했어요. 자동 편성을 다시 눌러 주세요.';
      await read();renderSide();return;
    }else if(b.id==='flow-seal'){
      // 확정 탭과 같은 두 학기 확정 (lib/flow-store.js seal은 전체 학기 기준)
      const all=await api.flow(file,'all',{kind:'semesters'});
      if(!shell.isConnected)return;
      if(all.error)notice=all.error;
      else if(!all.sealed&&(!all.valid||all.errors.length))notice=!all.valid?'자동 편성 뒤 모의안을 먼저 저장해 주세요.':all.errors.join(' · ');
      else{
        const ok=await confirmBox(all.sealed?{id:'flow-seal',title:'편성안 확정을 풀까요?',lines:['편성 조건과 모의안을 다시 수정할 수 있어요.'],ok:'확정 풀기'}:
          {id:'flow-seal',title:'두 학기 편성안을 확정할까요?',lines:['확정하면 시간 묶음에서 편성을 고칠 수 없어요.','진급반이 끝나면 모의안 검토에서 실제 배정에 반영해요.'],ok:'확정하기'});
        if(!ok||!shell.isConnected)return;
        const r=await api.flow(file,'all',{kind:all.sealed?'unseal':'seal',revision:all.revision});
        if(r.error)notice=r.error;
        else{notice=all.sealed?'확정을 풀었어요. 다시 고칠 수 있어요.':'두 학기 편성안을 확정했어요. 진급반이 끝나면 모의안 검토에서 반영해요.';await read();renderSide();return}
      }
    }else if(b.id==='flow-apply'){
      if(!await confirmBox({id:'flow-final',title:'모의안을 실제 배정에 반영할까요?',lines:['전체 학기의 시간 배치와 학생 배정을 교체합니다.','반영 뒤 확정 화면에서 결과를 확인하세요.'],ok:'최종 반영'}))return;
      if(!shell.isConnected)return;
      const r=await call('apply');
      if(r.ok){location.hash='#/work/confirm';return}
      notice=r.error;
    }else if('save' in a||a.history){
      const r=await call(a.history||'save',{token:pending?.token,index:Number(a.save)});
      if(r.error){notice=r.error;draw();return}
      const advance=edit&&['move','extra'].includes(edit.kind);
      pending=null;edit=null;notice=a.history?'모의안 변경을 반영했어요.':'모의안을 저장했어요. 실제 학생 배정은 그대로예요.';
      await read();if(!shell.isConnected)return;
      if(advance){
        if(!problems().length&&d.problems.length)ui.group=d.group.findIndex(g=>g.group===d.problems[0].group);
        select(problems()[0]);ui.query='';if(!d.problems.length)ui.only=false;draw();
      }
      renderSide();return;
    }else if('back' in a){pending=null;edit=null}
    else if('import' in a){
      const r=await call('import',{group:a.import});
      if(r.error){notice=r.error;draw();return}
      ui.imported={group:a.import,...r};pending=null;edit=null;
      await read();if(!shell.isConnected)return;
      renderSide();return;
    }else if('sheet' in a){
      const r=await api.flowSheet(file,term);
      notice=r.error||(r.ok?'학생별 과목 타임표를 저장했어요 · '+r.path:'');
    }
    else if(pending)return;
    else if('view' in a)ui.view=Number(a.view);
    else if('missing' in a){
      if(review){location.hash='#/work/blocks';return}
      ui.view=1;ui.only=true;ui.query='';
      const index=d.group.findIndex(g=>g.group===d.problems[0]?.group);
      if(index>=0)ui.group=index;
      select(problems()[0]);
    }else if('section' in a){ui.section=Number(a.section);ui.subject=d.sections.find(x=>x.id===ui.section)?.subject_id}
    else if('subject' in a){
      ui.view=1;ui.query='';select(problems().find(p=>p.subject_id===Number(a.subject))||d.rows.find(x=>x.subject_id===Number(a.subject)));
    }else if('row' in a){select(d.rows[Number(a.row)]);if(b.closest('aside')){ui.view=1;ui.query=''}}
    else if('next' in a)next();
    else if('pin' in a)await propose({kind:'pin',id:ui.section,block:Number(a.pin)||null,title:a.pin?'시간 변경 및 고정 · '+d.group[ui.group].blocks[Number(a.pin)-1].name:'시간 고정 상태 변경'});
    else if('lock' in a)await propose({kind:'lock',no:ui.no,subject:ui.subject,title:'학생 배정 고정 상태 변경'});
    else if('move' in a||'extra' in a||'suggest' in a){
      const ids='suggest' in a?[...shell.querySelectorAll('[data-move]')].map(x=>Number(x.dataset.move)):[Number(a.move||a.extra)];
      for(const id of ids)if(await propose({kind:a.extra?'extra':'move',id,no:ui.no,subject:ui.subject,title:a.extra?'정원 추가 후 배정':'학생 이동 및 연쇄 교환'}))break;
    }else return;
    draw();
    if('next' in a||'row' in a||'subject' in a||'missing' in a)
      $('.flow-selected .flow-full,.flow-selected .flow-bad,.flow-selected')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  shell.onclick=async e=>{
    const b=e.target.closest('button');
    if(!b||busy||b.disabled)return;
    busy=true;
    try{await action(b)}catch(err){notice=err.message;draw()}finally{busy=false}
  };
  shell.onchange=e=>{
    const t=e.target;
    if(t.id==='flow-only')ui.only=t.checked;
    else if(t.id==='flow-group'){ui.group=Number(t.value);select(problems()[0])}
    else return;
    draw();
  };
  shell.oninput=e=>{
    if(e.target.type==='search'){ui.query=e.target.value;filter()}
    if(e.target.id==='flow-count')ui.count=Number(e.target.value);
  };
  shell.onkeydown=e=>{
    if(e.target.matches('input,select,textarea'))return;
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
      e.preventDefault();$('[data-history="'+(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo')+'"]')?.click();return;
    }
    const cell=e.target.closest('td,th');
    if(!cell)return;
    if(e.ctrlKey&&e.key==='c'){e.preventDefault();navigator.clipboard.writeText(cell.innerText);return}
    const row=cell.parentElement;
    const dir={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowDown:[1,0],ArrowUp:[-1,0]}[e.key];
    if(!dir)return;
    e.preventDefault();
    const rows=[...row.parentElement.rows].filter(x=>!x.hidden);
    const dest=rows[rows.indexOf(row)+dir[0]]?.cells[cell.cellIndex+dir[1]];
    if(dest){dest.tabIndex=-1;(dest.querySelector('button')||dest).focus()}
  };
  await read();
}

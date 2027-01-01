import {renderHours} from './semester-hours.mjs';
import {showRequired,requiredDetails} from './arts-required.mjs';
import {mountRoster} from './arts-roster.mjs';
function artsResult(r,esc){
  if(r.wait||r.error)return '<b>검증 대기</b><p>'+esc(r.wait||r.error)+'</p>';
  const source=r.simulation?'모의안':r.pending.length?'예상 배정':'저장된 배정';
  const title=r.issues.length?r.issues.length+'명 확인 필요':r.total+'명 모두 교차 배정';
  const labels=[['음악 → 미술',r.musicFirst],['미술 → 음악',r.artFirst],['같은 과목',r.same],['누락',r.missing],['중복',r.duplicate]];
  return '<b class="'+(r.issues.length?'sem-error':'arts-ok')+'">'+source+' · '+title+'</b>'+
    '<div class="arts-counts">'+labels.map(([label,n])=>'<span>'+label+' '+n+'명</span>').join('')+'</div>'+
    (r.pending.length?'<p>'+r.pending.join('·')+'학기 예상 배정이 포함돼요. 저장 후 다시 검증해 주세요.</p>':'')+
    (r.issues.length?'<div class="arts-list"><table><thead><tr><th>학번</th><th>이름</th><th>1학기</th><th>2학기</th><th>확인 사항</th></tr></thead><tbody>'+
      r.issues.map(x=>'<tr>'+[x.no,x.name,...x.terms,x.reasons.join(' · ')].map(t=>'<td>'+esc(String(t))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'');
}
function mountArts(root,d,call,esc){
  if(!d.artsVisible)return;
  const check=document.createElement('button'),panel=document.createElement('div');
  check.type='button';check.id='arts-check';check.textContent='음악·미술 검증';
  panel.id='arts-result';panel.hidden=true;panel.setAttribute('aria-live','polite');
  check.setAttribute('aria-controls',panel.id);
  root.querySelector('.sem-main > header').append(check);
  showRequired(check,d.artsRequired,d.valid&&!d.sealed);
  mountRoster(root,()=>call('artsRoster',d.revision),
    token=>call('saveArtsRoster',d.revision,undefined,token),esc);
  root.querySelector('.sem-panes').before(panel);
  const labels={auto:'자동 판단',required:'교차 필수',off:'검증 제외',review:'담당자 확인 필요'};
  const keep='수강신청과 학생 배정은 그대로 유지돼요.';
  let busy=false;
  function render(r,mode=r.policy?.mode){
    const p=r.policy,edited=p && mode!==p.mode;
    const close='<button type="button" data-close>닫기</button>';
    const controls=p&&!p.locked?'<div class="arts-controls"><b>'+esc(String(p.year))+'학년도 '+esc(String(p.grade))+'학년 · 검증 기준</b>'+
      ['auto','required','off'].map(key=>'<button type="button" data-mode="'+key+'" aria-pressed="'+(key===mode)+'" '+(d.confirmed?'disabled':'')+'>'+labels[key]+'</button>').join('')+
      (edited?'<button type="button" data-save>기준 저장</button><button type="button" data-cancel>취소</button>':'')+'</div>':'';
    let body;
    if(!p)body=artsResult(r,esc);
    else if(p.locked)body=requiredDetails(p,esc)+'<div class="arts-report">'+artsResult(r,esc)+'</div>';
    else if(edited)body='<b>검증 기준 변경</b><p>검증 기준만 저장해요. '+keep+'</p>';
    else body='<b class="'+(p.decision==='review'?'sem-warn':'')+'">'+(mode==='auto'?labels.auto:'담당자 지정')+' · '+labels[p.decision]+'</b>'+
      '<p>'+esc(p.reason)+'</p>'+(p.decision==='required'?'<div class="arts-report">'+artsResult(r,esc)+'</div>':'<p>검증 기준을 바꿔도 '+keep+'</p>');
    panel.innerHTML=close+controls+body+(d.confirmed&&!p?.locked?'<p>확정된 작업이에요. 기준을 변경하려면 작업 확정을 풀어 주세요.</p>':'');
    panel.hidden=false;
    panel.onclick=async event=>{
      const b=event.target.closest('button');
      if(!b||busy)return;
      if(b.hasAttribute('data-close')){panel.hidden=true;check.focus();return}
      if(b.dataset.mode||b.hasAttribute('data-cancel')){
        const next=b.dataset.mode||p.mode;
        render(r,next);
        panel.querySelector('[data-mode="'+next+'"]').focus();
      }else if(b.hasAttribute('data-save'))await run(mode);
    };
  }
  async function run(mode){
    if(busy)return;
    busy=true;check.disabled=true;panel.setAttribute('aria-busy','true');
    try{
      if(mode){
        const saved=await call('artsPolicy',d.revision,mode);
        if(saved.error){render(saved);return}
        d.revision=saved.revision;
      }
      render(await call('checkArts',d.revision));
    }finally{busy=false;check.disabled=false;panel.removeAttribute('aria-busy')}
  }
  check.onclick=()=>run();
}
function summary(x,esc,canSave){
  const status=x.students?(x.preview?'예상 ':'')+'학생 '+x.students+'명 · 미배정 '+x.missing+'명':x.rows.length?'배정 전':'과목 없음';
  const link=!x.students?'시간 묶음에서 편성하기':x.preview&&canSave&&!x.missing?'시간 묶음에서 배정 확정하기':'시간 묶음 보기';
  return '<section><header><h3>'+x.term+'학기</h3><strong>'+x.count+'분반</strong><strong class="'+(x.missing||(!x.students&&x.rows.length)?'sem-error':'')+'">'+status+'</strong></header>'+
    '<table><thead><tr><th>과목</th><th>신청</th><th>분반</th><th>타임별 배정 인원</th></tr></thead><tbody>'+
    x.rows.map(r=>'<tr><th title="'+esc(r.group)+'">'+esc(r.name)+'</th><td>'+r.asked+'</td><td>'+r.slots.length+'</td><td>'+
      (x.students&&r.slots.length?r.slots.map(s=>'<span title="'+s.index+'반">'+esc((s.block||'미배치').replace('타임',''))+' '+s.load+'</span>').join(' · '):'배정 전')+'</td></tr>').join('')+
    '</tbody></table>'+(x.rows.length?'<a data-open="'+x.term+'" href="#/work/blocks">'+link+'</a>':'<p>이 학기에 등록된 이동반 과목이 없어요.</p>')+'</section>';
}
export async function openSemesters({app,file,esc,btn,workHeader,renderSide,confirmBox,selectMovingTerm,hours}){
  if(!document.getElementById('semester-style')){
    const link=document.createElement('link');link.id='semester-style';link.rel='stylesheet';
    link.href=new URL('./semester.css',import.meta.url).href;document.head.append(link);
    document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:new URL('./arts-check.css',import.meta.url).href}));
    document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:new URL('./arts-roster.css',import.meta.url).href}));
  }
  const root=document.createElement('section');root.className='gyo-full sem-shell';app.replaceChildren(root);
  const call=(kind,revision,mode,token)=>window.gyojeom.flow(file,'all',{kind,revision,mode,token});
  async function draw(){
    const d=await call('semesters');
    if(!root.isConnected)return;
    if(d.error){root.textContent=d.error;return}
    if(!hours)for(const x of d.terms){
      x.rows=x.rows.filter(r=>!r.plannedOnly);
      x.count=x.rows.reduce((n,r)=>n+r.slots.length,0);
    }
    const total=d.terms.reduce((n,x)=>n+x.count,0);
    const label=d.sealed?'확정 풀기':'편성안 확정';
    const disabled=!d.sealed&&d.errors.length>0;
    const action=hours||d.confirmed?'':'<button id="sem-seal" class="'+btn+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
    const source=d.sealed?'확정안':d.terms.some(x=>x.rows.some(r=>r.estimate))?'편제표·편성 조건':'시간 묶음';
    const canSave=!d.valid&&!d.confirmed;
    const hint=d.sealed?'편성안을 확정했어요. 진급 적용에서 학생 배정을 확인하세요.':
      d.errors.join(' · ')||(d.preview&&canSave?'예상 인원은 시간 묶음에서 배정 확정을 누르면 저장돼요.':'두 학기의 시간 배치와 인원을 확인하세요.');
    const footer=hours?'분반 수나 시수가 확인되지 않은 과목은 합계에서 제외해요. 예정 분반은 편제표 기준이에요.':
      d.sealed?'<a href="#/work/assign">진급 적용에서 학생 배정</a>':'확정 후 수정하려면 먼저 확정을 풀어 주세요.';
    root.innerHTML=workHeader('이동반 편성',{data:{assign:{sections:{length:total}}},action})+
      '<div class="sem-main"><header><h2>'+(hours?'과목별 주당 시수':'두 학기 편성안')+'</h2>'+(hours?'<strong>'+source+' 기준</strong>':'')+'</header>'+
      '<p class="'+(!hours&&!d.sealed&&disabled?'sem-error':'')+'">'+(hours?'분반당 주당 시수에 분반 수를 곱한 값이에요. 학생 배정 전에도 확인할 수 있어요.':esc(hint))+'</p>'+
      (d.unclassified.length?'<p class="sem-warn">학기 확인 필요 · '+esc(d.unclassified.join(', '))+'</p>':'')+
      (hours?'<div class="sem-tools"></div>':'')+'<div class="sem-panes">'+(hours?'':d.terms.map(x=>summary(x,esc,canSave)).join(''))+'</div>'+
      '<output role="status"></output><footer>'+footer+'</footer></div>';
    root.querySelector('#moving-term')?.remove();
    if(!d.unclassified.length&&!d.terms.some(x=>x.rows.length)&&!d.sealed){
      root.querySelector('.sem-main').outerHTML=hours?
        appearance.empty('hours-empty','표시할 이동반 과목이 없어요','편제표를 등록하거나 수강신청 결과를 올려 주세요.','#/curriculum','편제표로 이동'):
        appearance.empty('semester-empty','확인할 편성안이 없어요','수강신청 결과를 올리고 분반 수를 저장해 주세요.','#/work/sections','편성 조건으로 이동');
      return;
    }
    if(hours){renderHours(root,d,esc);return}
    mountArts(root,d,call,esc);
    for(const a of root.querySelectorAll('[data-open]'))a.onclick=()=>selectMovingTerm(Number(a.dataset.open));
    const b=root.querySelector('#sem-seal');
    if(b)b.onclick=async()=>{
      if(!await confirmBox({id:'semester-choice',title:d.sealed?'편성안 확정을 풀까요?':'두 학기 편성안을 확정할까요?',lines:[d.sealed?'편성 조건과 시간 묶음을 다시 고칠 수 있어요.':d.preview?'시간 묶음 배치를 잠가요. 예상 인원으로 표시된 학기는 진급 적용에서 학생을 배정해 주세요.':'시간 묶음 배치를 잠가요. 저장한 학생 배정은 그대로 유지해요.'],ok:label})||!root.isConnected)return;
      b.disabled=true;
      const r=await call(d.sealed?'unseal':'seal',d.revision);
      if(!root.isConnected)return;
      if(r.error){root.querySelector('output').textContent=r.error;b.disabled=false;return}
      await draw();renderSide();
    };
  }
  await draw();
}

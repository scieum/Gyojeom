import {renderHours} from './semester-hours.mjs';
function summary(x,esc){
  const status=x.students?'학생 '+x.students+'명 · 미배정 '+x.missing+'명':x.rows.length?'배정 전':'과목 없음';
  return '<section><header><h3>'+x.term+'학기</h3><strong>'+x.count+'분반</strong><strong class="'+(x.missing||(!x.students&&x.rows.length)?'sem-error':'')+'">'+status+'</strong></header>'+
    '<table><thead><tr><th>과목</th><th>신청</th><th>분반</th><th>타임별 배정 인원</th></tr></thead><tbody>'+
    x.rows.map(r=>'<tr><th title="'+esc(r.group)+'">'+esc(r.name)+'</th><td>'+r.asked+'</td><td>'+r.slots.length+'</td><td>'+
      (x.students&&r.slots.length?r.slots.map(s=>'<span title="'+s.index+'반">'+esc((s.block||'미배치').replace('타임',''))+' '+s.load+'</span>').join(' · '):'배정 전')+'</td></tr>').join('')+
    '</tbody></table>'+(x.rows.length?'<a data-open="'+x.term+'" href="#/work/flow">편성 작업표'+(x.students?' 보기':'에서 배정하기')+'</a>':'<p>이 학기에 등록된 이동반 과목이 없어요.</p>')+'</section>';
}
export async function openSemesters({app,file,esc,btn,workHeader,renderSide,confirmBox,selectMovingTerm,hours}){
  if(!document.getElementById('semester-style')){
    const link=document.createElement('link');link.id='semester-style';link.rel='stylesheet';
    link.href=new URL('./semester.css',import.meta.url).href;document.head.append(link);
  }
  const root=document.createElement('section');root.className='gyo-full sem-shell';app.replaceChildren(root);
  const call=(kind,revision)=>window.gyojeom.flow(file,'all',{kind,revision});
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
    const disabled=!d.valid||(!d.sealed&&d.errors.length);
    const action=hours||d.confirmed||d.applied?'':'<button id="sem-seal" class="'+btn+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
    const source=d.sealed?'확정안':d.valid?'저장한 모의안':d.applied?'실제 배정':d.terms.some(x=>x.rows.some(r=>r.estimate))?'편제표·편성 조건':'편성 조건';
    const hint=d.stale?'학생 자료나 편성 조건이 바뀌었어요. 편성 작업표에서 다시 계산해 주세요.':
      d.sealed?'편성안을 확정했어요. 실제 학생 배정은 진급 적용에서 반영해요.':d.applied?'진급 적용에 반영된 실제 배정입니다.':
      !d.valid?'편성 작업표에서 모의안을 먼저 저장해 주세요.':d.errors.join(' · ')||'두 학기의 시간 배치와 인원을 확인하세요. 실제 학생 배정은 바뀌지 않아요.';
    const footer=hours?'분반 수나 시수가 확인되지 않은 과목은 합계에서 제외해요. 예정 분반은 편제표 기준이에요.':
      d.sealed?'<a href="#/work/flow-review">진급 적용에서 모의안 검토</a>':d.applied?'<a href="#/work/confirm">실제 배정 확인</a>':'확정 후 수정하려면 먼저 확정을 풀어 주세요.';
    root.innerHTML=workHeader('이동반 편성',{data:{assign:{sections:{length:total}}},action})+
      '<div class="sem-main"><header><h2>'+(hours?'과목별 주당 시수':'두 학기 편성안')+'</h2>'+(hours?'<strong>'+source+' 기준</strong>':'')+'</header>'+
      '<p class="'+(!hours&&!d.sealed&&!d.applied&&disabled?'sem-error':'')+'">'+(hours?'분반당 주당 시수에 분반 수를 곱한 값이에요. 학생 배정 전에도 확인할 수 있어요.':esc(hint))+'</p>'+
      (d.unclassified.length?'<p class="sem-warn">학기 확인 필요 · '+esc(d.unclassified.join(', '))+'</p>':'')+
      (hours?'<div class="sem-tools"></div>':'')+'<div class="sem-panes">'+(hours?'':d.terms.map(x=>summary(x,esc)).join(''))+'</div>'+
      '<output role="status"></output><footer>'+footer+'</footer></div>';
    root.querySelector('#moving-term')?.remove();
    if(!d.unclassified.length&&!d.terms.some(x=>x.rows.length)&&!d.sealed&&!d.applied){
      root.querySelector('.sem-main').outerHTML=hours?
        appearance.empty('hours-empty','표시할 이동반 과목이 없어요','편제표를 등록하거나 수강신청 결과를 올려 주세요.','#/curriculum','편제표로 이동'):
        appearance.empty('semester-empty','확인할 편성안이 없어요','수강신청 결과를 올리고 분반 수를 저장해 주세요.','#/work/sections','편성 조건으로 이동');
      return;
    }
    if(hours){renderHours(root,d,esc);return}
    for(const a of root.querySelectorAll('[data-open]'))a.onclick=()=>selectMovingTerm(Number(a.dataset.open));
    const b=root.querySelector('#sem-seal');
    if(b)b.onclick=async()=>{
      if(!await confirmBox({id:'semester-choice',title:d.sealed?'편성안 확정을 풀까요?':'두 학기 편성안을 확정할까요?',lines:[d.sealed?'편성 조건과 모의안을 다시 수정할 수 있어요.':'시간 배치와 모의안을 잠급니다. 실제 학생 배정은 진급 적용에서 반영해요.'],ok:label})||!root.isConnected)return;
      b.disabled=true;
      const r=await call(d.sealed?'unseal':'seal',d.revision);
      if(!root.isConnected)return;
      if(r.error){root.querySelector('output').textContent=r.error;b.disabled=false;return}
      await draw();renderSide();
    };
  }
  await draw();
}

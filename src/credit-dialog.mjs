const link=document.createElement('link');
link.rel='stylesheet';link.href=new URL('./credit-dialog.css',import.meta.url);document.head.append(link);

export function showLimit(c,r,esc){
  const dlg=document.createElement('dialog');
  dlg.className='credit-dialog';
  dlg.setAttribute('aria-labelledby','credit-dialog-title');
  const limit=r.limit,diff=limit==null?null:limit-r.kme,prev=r.before;
  const status=diff==null?'상한 미적용':diff<0?-diff+'학점 초과':diff===0?'상한 도달':diff+'학점 여유';
  const metric=(label,key)=>'<div>'+label+'<b>'+prev[key]+' → '+r[key]+'</b></div>';
  const extra=Math.max(0,r.total-c.subjectBase);
  const dynamic=c.active&&c.entryYear>=2025;
  const formula=!c.active?'이 학교 유형에는 국·수·영 상한을 적용하지 않습니다.':
    dynamic&&extra?'기본 '+c.kmeMax+' + 교과 초과분 '+extra+'학점 ÷ 2'+(extra%2?' (소수점 버림)':'')+' = 상한 '+limit+'학점':
    (dynamic?'교과 '+c.subjectBase+'학점까지 ':'')+'기본 상한은 '+limit+'학점입니다. 창체는 제외합니다.';
  const compare=r.joint>0||prev.kme!==r.kme||prev.total!==r.total;
  dlg.innerHTML='<header><div><h2 id="credit-dialog-title">국·수·영 학점 상세</h2>'+esc(r.student_no+'　'+r.name)+'</div>'+
    '<button aria-label="닫기">×</button></header>'+
    '<div class="cd-score'+(diff<0?' cd-over':'')+'"><div><strong>'+r.kme+'</strong><span>'+(limit==null?'학점':'/ '+limit+'학점')+'</span><b>'+status+'</b></div>'+
    (limit==null?'':'<div class="cd-bar" aria-hidden="true"><i></i><em></em></div>')+'</div>'+
    '<section>'+(compare?
      '<div class="cd-label"><h3>공동교육과정 반영 전후</h3><span>'+r.joint+'학점 중 국·수·영 '+r.jointKme+'학점</span></div>'+
      '<div class="cd-grid">'+metric('교과 합계','total')+metric('국·수·영','kme')+(limit==null?'':metric('개인 상한','limit'))+'</div>'+
      '<p><b>'+formula+'</b></p><p>'+(r.jointKme?'국·수·영 공동 과목은 교과 합계와 국·수·영에 모두 포함됩니다.':'공동 과목은 교과 합계에만 포함됩니다.')+
      (r.total-prev.total!==r.joint?' 대체 수강은 한 번만 합산합니다.':'')+'</p>':
      '<div class="cd-label"><h3>교과 합계 '+r.total+'학점</h3><span>'+(r.hasJoint?'공동교육과정 추가 합산 없음':'공동교육과정 없음')+'</span></div><p>'+formula+'</p>')+
    (r.unknown.length?'<p class="cd-note">학점 미확인 · '+esc(r.unknown.join(', '))+'</p>':'')+
    '</section><footer><button autofocus>확인</button></footer>';
  const bar=dlg.querySelector('.cd-bar');
  if(bar){
    const total=Math.max(1,r.kme,limit);
    bar.firstElementChild.style.width=100*Math.min(r.kme,limit)/total+'%';
    if(diff<0)bar.lastElementChild.style.width=100*(-diff)/total+'%';
  }
  dlg.querySelectorAll('button').forEach(b=>b.onclick=()=>dlg.close());
  dlg.onclose=()=>{window.removeEventListener('hashchange',close);dlg.remove()};
  const close=()=>dlg.close();
  window.addEventListener('hashchange',close,{once:true});
  document.body.append(dlg);dlg.showModal();
}

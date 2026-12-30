import {matchingMascot} from './flow-mascot.mjs';
export async function progress(root,run,api){
  root.innerHTML='<div class="flow-wait"><h2>더 좋은 편성안을 찾고 있어요</h2><output>학생을 분반에 넣고 있어요.</output><progress></progress><p></p><div><button class="primary" disabled>현재 결과 사용</button> <button>중단</button></div></div>';
  root.firstElementChild.insertAdjacentHTML('afterbegin',matchingMascot());
  root.querySelector('progress').setAttribute('aria-label','편성안 탐색 진행률');
  const [use,stop]=root.querySelectorAll('button');
  use.onclick=()=>api.blockStatus('use');stop.onclick=()=>api.blockStatus(true);
  const timer=setInterval(async()=>{
    const p=await api.blockStatus();
    if(!p||!root.isConnected||!root.querySelector('progress')||!p.total)return;
    const bar=root.querySelector('progress');bar.max=p.total;bar.value=p.done;
    if(p.best!=null){
      use.disabled=false;
      root.querySelector('output').textContent='처음 '+p.first+'명  ·  현재 미배정 '+p.best+'명  ·  '+(p.first-p.best)+'명 개선';
      root.querySelector('p').textContent='서로 다른 배치 '+p.distinct+'개 · 마지막 개선 후 '+Math.floor((Date.now()-p.improved)/1000)+'초';
    }
  },200);
  try{return await run()}finally{clearInterval(timer)}
}

import {matchingMascot} from './flow-mascot.mjs';

export function trials(root){
 const panel=document.createElement('div');panel.className='trial-controls';
 panel.innerHTML='<label>횟수 지정 <input type="number" required min="1" max="10000" id="blocks-trials" title="미배정 학생이 가장 적은 결과를 저장해요."> 회</label>';
 const n=panel.querySelector('input');
 n.value=sessionStorage.getItem('moving.trials')||1;
 n.oninput=()=>{if(n.validity.valid)sessionStorage.setItem('moving.trials',n.value)};
 root.prepend(panel);
 return ()=>{if(n.reportValidity())return Number(n.value)};
}
export async function runTrials(file,n,term,root,count){
 const api=window.gyojeom;
 const many=n>1;
 root.innerHTML=`<div id="blocks-busy" class="flow-wait" role="status">
   ${matchingMascot()}<h2>${many?'더 좋은 편성안을 찾고 있어요':'시간 묶음을 배치하고 있어요'}<span class="trial-dots" aria-hidden="true"><i>·</i><i>·</i><i>·</i></span></h2>
   <progress aria-label="자동 편성 진행률"></progress>
   <output>${many?'편성 준비 중…':'분반 '+count+'개를 시간 묶음에 놓고 있어요.'}</output>
   ${many?'<button type="button">중단</button>':''}</div>`;
 const busy=root.firstElementChild;
 let timer;
 if(many){
  const bar=busy.querySelector('progress');bar.max=n;
  const stop=busy.querySelector('button');
  stop.onclick=()=>{stop.disabled=true;api.blockStatus(true)};
  timer=setInterval(async()=>{
   if(!busy.isConnected)return;
   const p=await api.blockStatus();
   if(!p||!p.done||!busy.isConnected)return;
   bar.value=p.done;
   busy.querySelector('output').textContent=p.done+' / '+n+'회'+(p.best==null?'':' · 최소 미배정 '+p.best+'명');
  },200);
 }
 let res;
 try{res=await api.placeBlocks(file,n,term)}finally{clearInterval(timer)}
 if(busy.isConnected&&res?.ok&&Number.isInteger(res.unassigned))result(res.unassigned);
 return res;
}
// 자동 편성 결과 창 (피그마 500:22466 미배정 있음 · 500:22507 모두 배정)
export function result(count){
 const box=document.createElement('dialog');
 box.className='br-dialog';box.setAttribute('aria-labelledby','br-title');
 box.innerHTML=`<form method="dialog"><h2 id="br-title">${count?'예상 미배정 학생 '+count+'명':'시간 묶음을 저장했어요'}</h2>`+
  (count?`<p>${count}명은 고른 과목을 모두 넣지 못했어요.</p><p>추가 허용 인원이나 횟수를 늘려 다시 편성해 보세요.</p>`:'<p>예상 미배정 학생은 0명이에요. ‘배정 확정’을 누르면 학생별 배정도 저장돼요.</p>')+
  '<footer><button autofocus>확인</button></footer></form>';
 box.onclose=()=>box.remove();
 document.body.append(box);
 box.showModal();
}

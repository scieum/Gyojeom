export function trials(root){
 const panel=document.createElement('div');panel.className='trial-controls';
 panel.innerHTML='<label>횟수 지정 <input type="number" required min="1" max="10000" id="blocks-trials" title="미배정 학생이 가장 적은 결과를 저장해요."> 회</label>';
 const n=panel.querySelector('input');
 n.value=sessionStorage.getItem('moving.trials')||1;
 n.oninput=()=>{if(n.validity.valid)sessionStorage.setItem('moving.trials',n.value)};
 root.prepend(panel);
 return ()=>{if(n.reportValidity())return Number(n.value)};
}
export async function runTrials(file,n,term){
 const api=window.gyojeom;
 const busy=document.getElementById('blocks-busy');
 let timer;
 if(n>1){
  busy.innerHTML='<progress value="0"></progress><output>편성 준비 중…</output><button>중단</button>';
  const bar=busy.querySelector('progress');bar.max=n;
  busy.querySelector('button').onclick=()=>api.blockStatus(true);
  timer=setInterval(async()=>{const p=await api.blockStatus();if(p){bar.value=p.done;busy.querySelector('output').textContent=p.done+' / '+n+'회 · 최소 '+(p.best??'–')+'명'}},200);
 }
 let res;
 try{res=await api.placeBlocks(file,n,term)}finally{clearInterval(timer)}
 if(res?.ok&&Number.isInteger(res.unassigned))result(res.unassigned);
 return res;
}
// 자동 편성 결과 창 (피그마 500:22466 미배정 있음 · 500:22507 모두 배정)
export function result(count){
 const box=document.createElement('dialog');
 box.className='br-dialog';box.setAttribute('aria-labelledby','br-title');
 box.innerHTML=`<form method="dialog"><h2 id="br-title">${count?'미배정 학생 '+count+'명':'모든 학생을 배정했어요'}</h2>`+
  (count?`<p>${count}명은 고른 과목을 모두 넣지 못했어요. 학생 배정에서 이유를 확인해 주세요.</p><p>추가 허용 인원이나 횟수를 늘려 다시 편성해 볼 수 있어요.</p>`:'<p>미배정 학생 0명이에요. 결과는 저장됐어요.</p>')+
  '<footer><button autofocus>확인</button></footer></form>';
 box.onclose=()=>box.remove();
 document.body.append(box);
 box.showModal();
}

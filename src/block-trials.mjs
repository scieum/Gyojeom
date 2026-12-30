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
 try{return await api.placeBlocks(file,n,term)}finally{clearInterval(timer)}
}

export function conditions(form,s,parts){
  const bar=document.createElement('div');
  bar.className='flow-impact';bar.setAttribute('role','status');form.prepend(bar);
  const undo=[],redo=[];
  const inputs=()=>[...form.querySelectorAll('input[id^="sec-"],input[id^="max-"],input[id^="blocks-"]')];
  const capture=()=>inputs().map(x=>x.value);
  let before=capture(),selected;
  function draw(){
    const now=capture();
    if(now.some((v,i)=>v!==before[i])){undo.push(before);if(undo.length>40)undo.shift();redo.length=0;before=now}
    const rows=[];
    for(const x of s.subjects){
      const {n,max,invalid}=parts.read(x);
      if(invalid||!Number.isInteger(n)||n<1||n>500||form.querySelector('#sec-'+x.id).closest('tbody').hidden)continue;
      const caps=max.trim().split(/[\s,·]+/).filter(Boolean).map(Number);
      const total=caps.length===1?caps[0]*n:caps.reduce((a,b)=>a+b,0);
      const gap=total-x.count,cap=Math.ceil(x.count/n);
      const group=s.groups.find(g=>g.group===x.group);
      const credits=new Map(group?.credits||[]).get(x.name);
      const extra=Math.ceil(x.count/(total/n))-n;
      const text=x.name+' · 예상 '+Array.from({length:n},(_,i)=>Math.floor(x.count/n)+(i<x.count%n?1:0)).join('·')+'명'+
        (!total?' · 정원 제한 없음':gap>=0?' · '+gap+'자리 여유':' · '+(-gap)+'자리 부족  /  정원 각 '+cap+'명'+(caps.length===1&&!group?.mobile?' 또는 '+(n+extra)+'분반 (평균 '+(x.count/(n+extra)).toFixed(1)+'명'+(credits?' · 주 '+credits*extra+'시수 추가':'')+')':''));
      rows.push({id:x.id,text,bad:total>0&&gap<0});
    }
    const row=rows.find(r=>r.id===selected)||rows.find(r=>r.bad)||rows[0];
    bar.replaceChildren();
    for(const [name,from,to] of [['실행 취소',undo,redo],['다시 실행',redo,undo]]){
      const b=document.createElement('button');b.type='button';b.textContent=name;b.disabled=!from.length;
      b.onclick=()=>{to.push(before);before=from.pop();inputs().forEach((x,i)=>x.value=before[i]);form.dispatchEvent(new Event('input',{bubbles:true}));draw()};
      bar.append(b);
    }
    const label=document.createElement('span');label.textContent=row?.text||'분반 수와 정원을 입력하면 예상 인원을 확인할 수 있어요.';
    if(row?.bad)label.className='flow-bad';bar.append(label);
  }
  let batch=false;
  form.addEventListener('input',e=>{if(!batch){selected=Number(e.target.closest('tr[data-id]')?.dataset.id);draw()}});
  form.addEventListener('paste',e=>{
    const start=e.target.closest('tr[data-id]');
    const value=e.clipboardData?.getData('text/plain')?.trim();
    if(!start||!value||!/[\n\t]/.test(value))return;
    e.preventDefault();
    const rows=[...form.querySelectorAll('tr[data-id]')].filter(r=>!r.closest('tbody').hidden);
    const offset=rows.indexOf(start),data=value.split(/\r?\n/).map(s=>s.split('\t'));
    const quota=e.target.id.startsWith('max-');
    if(offset<0||offset+data.length>rows.length||data.some((cells,i)=>cells.length>(quota?1:2)||parts.has(Number(rows[offset+i].dataset.id))||
      cells.some((v,j)=>!(quota||j?/^[1-9]\d*(?:[ ,]+[1-9]\d*)*$/:/^[1-9]\d{0,2}$/).test(v)))){
      bar.querySelector('span').textContent='붙여넣을 행 수와 분반 수·정원 열을 확인해 주세요.';return;
    }
    batch=true;
    try{data.forEach((cells,i)=>cells.forEach((v,j)=>{
      const x=form.querySelector((quota||j?'#max-':'#sec-')+rows[offset+i].dataset.id);
      x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));
    }))}finally{batch=false;draw()}
  });
  form.addEventListener('keydown',e=>{
    if(!(e.ctrlKey||e.metaKey)||!['z','y'].includes(e.key.toLowerCase()))return;
    e.preventDefault();bar.querySelectorAll('button')[e.shiftKey||e.key.toLowerCase()==='y'?1:0].click();
  });
  form.addEventListener('change',draw);
  form.addEventListener('focusin',e=>{const tr=e.target.closest('tr[data-id]');if(tr){selected=Number(tr.dataset.id);draw()}});
  draw();
}

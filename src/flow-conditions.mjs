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
      // 과목 이름 · 예상 반 인원 · 여유/부족 표시 · 고칠 방법 (피그마 639:25202·639:25214)
      const sizes=Array.from({length:n},(_,i)=>Math.floor(x.count/n)+(i<x.count%n?1:0)).join('·')+'명';
      const bad=total>0&&gap<0;
      const tag=!total?'정원 제한 없음':bad?(-gap)+'자리 부족':'여유 '+gap+'자리';
      const note=!bad?'':'정원 각 '+cap+'명으로 늘리'+(caps.length===1&&!group?.mobile?'거나 '+(n+extra)+'분반으로 (평균 '+(x.count/(n+extra)).toFixed(1)+'명'+(credits?' · 주 '+credits*extra+'시수 추가':'')+')':'면 돼요');
      rows.push({id:x.id,name:x.name,sizes,tag,note,bad,open:!total});
    }
    const row=rows.find(r=>r.id===selected)||rows.find(r=>r.bad)||rows[0];
    bar.replaceChildren();
    const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
    const seg=el('div','flow-undo');
    for(const [name,shown,from,to] of [['실행 취소','↶ 실행 취소',undo,redo],['다시 실행','다시 실행 ↷',redo,undo]]){
      const b=el('button','',shown);b.type='button';b.disabled=!from.length;b.setAttribute('aria-label',name);
      b.onclick=()=>{to.push(before);before=from.pop();inputs().forEach((x,i)=>x.value=before[i]);form.dispatchEvent(new Event('input',{bubbles:true}));draw()};
      seg.append(b);
    }
    const card=el('div','flow-impact-card'+(row?.bad?' bad':''));
    if(!row)card.append(el('span','flow-impact-hint','분반 수와 정원을 넣으면 예상 반 인원을 보여 줘요.'));
    else card.append(el('b','',row.name),el('span','flow-impact-hint','예상 반 인원'),el('strong','',row.sizes),
      el('span','flow-impact-tag'+(row.bad?' bad':row.open?' open':''),row.tag),...(row.note?[el('span','flow-impact-hint',row.note)]:[]));
    bar.append(seg,card);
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
      const card=bar.querySelector('.flow-impact-card');card.className='flow-impact-card bad';card.replaceChildren('붙여넣을 행 수와 분반 수·정원 열을 확인해 주세요.');return;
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

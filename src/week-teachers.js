window.mountWeekTeachers = function(result,r,file,render) {
  const panel=document.createElement('section');
  panel.id='week-teachers';
  panel.innerHTML='<h2>과목별 교사 수</h2><p>선택 그룹의 교사 수와 함께 바뀌어요. 빈칸은 교사 수 제한을 두지 않아요.</p><div class="wk-counts"></div><output role="status"></output><button type="button">교사 수 저장하고 다시 계산</button>';
  const grid=panel.querySelector('div'), button=panel.querySelector('button'), msg=panel.querySelector('output');
  const week=result.querySelector('#plan-weekly');
  if(week)week.after(panel);else result.append(panel);
  const fields=r.weekSubjects.map(x=>{
    const label=document.createElement('label'), title=document.createElement('b'), need=document.createElement('small'), input=document.createElement('input');
    title.textContent=x.name;
    input.type='number';input.min=0;input.max=50;input.value=x.teachers??'';
    input.setAttribute('aria-label',x.name+' 교사 수');
    label.append(title,need,input,'명');grid.append(label);
    return {x,input,label,need};
  });
  function check(){
    const plan=r.picks?.[Number(result.querySelector('#week-rank')?.value||0)];
    for(const {x,input,label,need} of fields){
      const list=(plan?.week?.lessons||[]).filter(l=>l.name===x.name);
      const peak=Math.max(0,...list.map(a=>list.filter(b=>a.group===b.group&&a.block===b.block&&b.start<=a.start&&a.start<b.end).length));
      const gap=input.value===''?0:peak-Number(input.value);
      label.classList.toggle('wk-low',gap>0);
      need.textContent=gap>0?gap+'명 부족':peak?'동시 '+peak+'반':'';
    }
  }
  grid.oninput=check;
  result.querySelector('#week-rank')?.addEventListener('change',check);
  check();
  button.onclick=async()=>{
    if(week?.classList.contains('editing')){msg.textContent='고정 시간을 먼저 저장하거나 취소해 주세요.';return}
    const edits=[];
    for(const {x,input} of fields){
      if(!input.reportValidity())return;
      const value=input.value===''?null:Number(input.value);
      if(value!==x.teachers)edits.push({id:x.id,name:x.name,before:x.teachers,value});
    }
    button.disabled=true;
    const res=edits.length?await window.gyojeom.saveWeekTeachers(file,edits):{ok:true};
    if(!panel.isConnected)return;
    if(!res.ok){msg.textContent=res.error;button.disabled=false;return}
    await render();
    const out=result.querySelector('#week-teachers output');
    if(out)out.textContent='교사 수를 반영해 다시 계산했어요.';
  };
};

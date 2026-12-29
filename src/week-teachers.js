window.mountWeekTeachers = function(result,r,file,render) {
  const panel=document.createElement('section');
  panel.id='week-teachers';
  panel.innerHTML='<h2>과목별 교사 수</h2><p>교사가 한 명인 과목부터 추가하세요. 추가하지 않은 과목은 제한 없이 계산해요.</p><aside><select aria-label="추가할 과목"></select><button type="button">+ 과목 추가</button></aside><div class="wk-counts"></div><output role="status"></output><button type="button">교사 수 저장하고 다시 계산</button>';
  const grid=panel.querySelector('div'), button=panel.querySelector(':scope > button'), msg=panel.querySelector('output');
  const week=result.querySelector('#plan-weekly');
  if(week)week.after(panel);else result.append(panel);
  const picker=panel.querySelector('select'), add=panel.querySelector('aside button');
  const fields=[];
  function options(){
    picker.replaceChildren();
    r.weekSubjects.forEach((x,i)=>{if(!fields.some(f=>f.x===x))picker.add(new Option(x.name,i))});
    picker.disabled=add.disabled=!picker.length;
  }
  function insert(x,value){
    const label=document.createElement('label'), title=document.createElement('b'), need=document.createElement('small'), input=document.createElement('input');
    title.textContent=x.name;
    input.type='number';input.min=0;input.max=50;input.value=value;
    input.setAttribute('aria-label',x.name+' 교사 수');
    label.append(title,need,input,'명');grid.append(label);
    const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',x.name+' 삭제');
    label.append(remove);
    const field={x,input,label,need};fields.push(field);
    remove.onclick=()=>{fields.splice(fields.indexOf(field),1);label.remove();options()};
    return input;
  }
  for(const x of r.weekSubjects)if(x.teachers!=null)insert(x,x.teachers);
  options();
  add.onclick=()=>{const input=insert(r.weekSubjects[Number(picker.value)],1);options();check();input.focus();input.select()};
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
    const edits=r.weekSubjects.filter(x=>x.teachers!=null&&!fields.some(f=>f.x===x)).map(x=>({id:x.id,name:x.name,before:x.teachers,value:null}));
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

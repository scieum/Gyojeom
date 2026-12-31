export function mount(root,v,state,save,esc,btn){
  v={...v,grades:v.allGrades.map((classes,i)=>({grade:i+1,classes}))};
  const saved=v.data.terms[v.term].allocations||{}, teachers=v.data.teachers;
  root.innerHTML='<div class="tt-top"><h2>반별 시수</h2><button class="'+btn+'">시수 저장</button></div><p class="tt-sub">'+v.grades.map(g=>g.grade+'학년 '+g.classes.length+'반').join(' · ')+'　같은 과목을 여러 교사가 나눠 맡을 수 있어요. 비워 두면 교과 담당 설정을 사용해요.</p><select class="tt-select" aria-label="학년과 과목"></select><div class="tt-scroll-hours"></div>';
  const select=root.querySelector('select'), body=root.lastElementChild, button=root.querySelector('button');
  const subjects=v.subjects.filter(x=>x.sections.length);
  for(const s of subjects)select.add(new Option(s.grade+'학년 · '+s.name,s.key));
  if(subjects.some(x=>x.key===state.hourKey))select.value=state.hourKey;
  if(!subjects.length||!teachers.length){
    body.innerHTML='<p class="tt-sub">편제표의 학급수와 과목, 교사 명단을 먼저 등록해 주세요.</p>'+v.grades.map(g=>'<p>'+g.classes.join('　')+'</p>').join('');
    button.disabled=true;return;
  }
  const draft=structuredClone(saved);
  function draw(){
    state.hourKey=select.value;
    const rows=v.totals.filter(x=>x.grade+':'+x.subject===select.value);
    // 그 교과 선생님만 (교과 담당과 같은 규칙, 피그마 634:24967). 이미 시수를 넣은 선생님은 지워지지 않게 남긴다
    const s=subjects.find(x=>x.key===select.value),cat=s.category||s.dept||'기타';
    let ts=teachers.filter(t=>t.category===cat&&(!s.dept||!t.dept||t.dept===s.dept)||rows.some(x=>draft[x.key]?.[t.id]));
    const none=!ts.length;if(none)ts=teachers;
    body.innerHTML='<p class="tt-sub">'+esc(none?cat+' 교과 선생님이 없어 모든 선생님을 보여요. 교과 담당에서 교과를 정해 주세요.':cat+' 교과 선생님 '+ts.length+'명만 보여요. 다른 선생님은 교과 담당에서 교과를 정해요.')+'</p>'+
      '<table class="tt-table"><thead><tr><th>반 / 분반</th><th>필요</th><th>확인</th>'+ts.map(t=>'<th>'+esc(t.name)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr><th>'+esc(x.label)+'</th><td>'+x.hours+'</td><td></td>'+ts.map(t=>'<td><input type="number" min="0" max="50" step="1" aria-label="'+esc(x.label+' '+t.name)+'" value="'+(draft[x.key]?.[t.id]??'')+'"></td>').join('')+'</tr>').join('')+'</tbody></table>';
    function update(){
      for(const [i,tr] of [...body.querySelectorAll('tbody tr')].entries()){
        const x=rows[i],m={};let n=0;
        tr.querySelectorAll('input').forEach((el,k)=>{if(el.valueAsNumber){n+=el.valueAsNumber;m[ts[k].id]=el.valueAsNumber}});
        if(Object.keys(m).length)draft[x.key]=m;else delete draft[x.key];
        tr.cells[2].textContent=!Object.keys(m).length?'자동':n===x.hours?'일치':Math.abs(x.hours-n)+(n<x.hours?' 부족':' 초과');
        tr.cells[2].style.color=n&&n!==x.hours?'#c2410c':'#187456';
      }
      button.disabled=!!body.querySelector(':invalid')||v.totals.some(x=>draft[x.key]&&Object.values(draft[x.key]).reduce((a,b)=>a+b,0)!==x.hours);
      select.disabled=!!body.querySelector(':invalid');
    }
    body.oninput=update;update();
  }
  select.onchange=draw;button.onclick=()=>save({allocations:draft});draw();
}
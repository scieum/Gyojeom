export function scenario(x,id){
    let n,k,seats,missing;
    const matches=r=>r.subject_id===id;
    const sections=x.sections.filter(matches);
    n=x.enrollment.filter(r=>matches(r)&&!r.joint).length;
    k=sections.length;
    seats=sections.every(s=>s.max_size!=null)?sections.reduce((a,s)=>a+Number(s.max_size),0):null;
    missing=Math.max(0,n-x.assign.filter(a=>matches(a)&&a.section_id!=null).length);
    const avg=count=>count?Number((n/count).toFixed(1))+'명':'—';
    function rows(hours,options){
    const row=(label,count,total,closed=false)=>[label,count+'개',total==null?'미지정':total+'명',!count?'0시간':hours?count*hours+'시간':'미입력',count+'실',closed?n+'명 재선택':avg(count)];
    return [row('현재',k,seats),row('폐강',0,0,true),...options.map(p=>row(p.label,k+p.extra,seats==null?null:seats+p.extra*p.cap))];
    }
    return {n,k,missing,avg,rows};
}
// 업무 전환은 한 곳에 모으고, 비교표는 숫자를 그대로 출력 자료에도 사용한다.
export function topbar(tabs,tab,button){
  return `<header class="ops-head"><span>운영 관리</span><span aria-hidden="true">/</span>
    <details id="op-menu"><summary aria-label="업무 선택, 현재 ${tabs[tab]}">${tabs[tab]}</summary>
      <div class="ops-popup">${tabs.map((t,i)=>`<button type="button" id="op-tab${i}" aria-pressed="${i===tab}">${t}</button>`).join('')}</div>
    </details>${tab===6?button('report','PDF 저장'):button('export','내보내기 ↓')}</header>`;
}
export function comparison({x,host,el,on,select,button,esc,message,api}){
  const list=el('list');
  if(!x.subjects.length){
    list.innerHTML='<p>수강신청 자료를 먼저 등록해 주세요. <a href="#/work/upload/enroll">학생 자료 열기</a></p>';
    el('report').disabled=true;
    return;
  }
  const fields=[['분반','추가 분반','개',1,50,1],['정원','분반당 정원','명',1,999,30],['시수','주당 시수','시간',0,40,0]];
  const controls=fields.map(([key,title,unit,min,max,start])=>`<div><label for="op-${key}">${title}</label>
    <div class="ops-step"><button type="button" id="op-minus${key}" aria-label="${title} 줄이기">−</button>
    <span><input type="number" id="op-${key}" min="${min}" max="${max}" value="${start}" required><span>${unit}</span></span>
    <button type="button" id="op-plus${key}" aria-label="${title} 늘리기">+</button></div></div>`).join('');
  el('tools').innerHTML=select('subject','과목',x.subjects.map(s=>[s.id,s.group+' · '+s.name]))+
    '<dl id="op-metrics"></dl><div class="ops-settings">'+controls+button('add','비교안 추가')+'</div>';
  list.innerHTML='<div class="ops-heading"><h3>편성안 비교</h3>'+button('clear','초기화')+'</div><div class="ops-scroll"><table><thead></thead><tbody></tbody></table></div><p>교실은 동시 수업 기준입니다. 실제 배정은 <a href="#/work/sections">이동반 모의 편성</a>에서 확인하세요.</p>';
  const columns=['편성안','분반','총정원','주당 시수','교실','반당 평균'];
  list.querySelector('thead').innerHTML='<tr>'+columns.map(v=>'<th scope="col">'+v+'</th>').join('')+'</tr>';
  let plans=[],data=[],subject,model;
  function changeSubject(){
    plans=[];
    subject=x.subjects[el('subject').selectedIndex];
    model=scenario(x,subject.id);const {n,k,missing,avg}=model;
    el('시수').value=subject.credit||0;
    el('metrics').innerHTML=[['신청 인원',n+'명'],['현재 분반',k+'개'],['반당 평균',avg(k)],['미배정',missing+'명']].map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('');
    draw();
  }
  function draw(add=false){
    const invalid=fields.find(([key])=>!el(key).checkValidity());
    message(invalid?invalid[1]+'에 '+invalid[3]+'~'+invalid[4]+' 사이 정수를 입력하세요.':'');
    for(const [key,,,min,max] of fields){
      el('minus'+key).disabled=+el(key).value<=min;
      el('plus'+key).disabled=+el(key).value>=max;
    }
    const extra=+el('분반').value,cap=+el('정원').value,hours=el('시수').checkValidity()?+el('시수').value:0;
    const duplicate=plans.some(p=>p.extra===extra&&p.cap===cap);
    if(add&&!invalid&&!duplicate)plans.push({extra,cap});
    el('add').disabled=!!invalid||duplicate||add;
    el('report').disabled=!!invalid;
    const options=plans.map((p,i)=>({...p,label:'증설안 '+(i+1)}));
    if(!invalid&&!duplicate&&!add)options.push({extra,cap,label:'미리보기'});
    data=model.rows(hours,options);
    const max=Math.max(1,...data.map((r,i)=>i===1?0:parseFloat(r[5])||0));
    list.querySelector('tbody').innerHTML=data.map((r,i)=>{
      const pct=i===1?0:Math.min(100,(parseFloat(r[5])||0)/max*100);
      const detail=i>=2?'+'+options[i-2].extra+'반 × '+options[i-2].cap+'명':'';
      return '<tr><th scope="row">'+r[0]+(detail?'<small>'+detail+'</small>':'')+'</th>'+r.slice(1,5).map(v=>'<td>'+v+'</td>').join('')+
        '<td><div>'+(pct?'<progress class="ops-bar" aria-hidden="true" max="100" value="'+pct+'"></progress>':'')+r[5]+'</div></td></tr>';
    }).join('');
    for(let i=2;i<data.length;i++)data[i][0]+=' (+'+options[i-2].extra+'반 × '+options[i-2].cap+'명)';
  }
  for(const [key] of fields){
    on(key,()=>draw(),'input');
    for(const [prefix,fn] of [['minus','stepDown'],['plus','stepUp']]){
      el(prefix+key).onclick=()=>{el(key)[fn]();draw()};
    }
  }
  on('subject',changeSubject,'change');
  el('add').onclick=()=>draw(true);
  on('clear',()=>{for(const [key,,,,,start] of fields)el(key).value=start;changeSubject()});
  on('report',async()=>{
    const {n,missing}=model;
    const res=await api.studentOutput({title:'폐강과 증설 비교 '+subject.name,format:'pdf',rows:[columns,...data,['신청 '+n+'명',subject.group,subject.name,'미배정 '+missing+'명','동시 수업 기준','예상 평균']]});
    if(host.isConnected&&!res.canceled)message(res.error||'저장했어요.');
  });
  changeSubject();
}
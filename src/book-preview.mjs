export function preview(v,student,esc){
 const box=document.createElement('dialog');
 box.id='book-preview';
 box.innerHTML='<header>인쇄 미리보기 · A4<select aria-label="인쇄 범위"><option>선택 학생</option><option>같은 반 전체</option></select><button>닫기</button><button>인쇄</button></header><main></main>';
 document.body.append(box);
 const main=box.querySelector('main'),scope=box.querySelector('select');
 function slip(s){
  const books=v.subjects.filter(x=>!x.none&&s.picks.includes(x.key));
  const node=document.createElement('section');
  node.innerHTML='<small>'+esc(v.year)+'학년도 · '+esc(v.grade)+'학년</small><h2>교과서 수령 확인서<strong>받을 교과서 '+books.length+'권</strong></h2><div>'+[['반 · 번호',s.cls+'반 '+s.number+'번'],[s.no===s.student_no?'학번':'신학번',s.no],['이름',s.name]].map(([k,x])=>'<span>'+k+'<b>'+esc(x)+'</b></span>').join('')+'</div><table><thead><tr><th>번호</th><th>과목</th><th>구분</th><th>받음</th></tr></thead><tbody>'+books.map((x,i)=>{
   const o=s.ordered.find(a=>a.key===x.key);
   return '<tr class="'+(o?'ordered':'')+'"><td>'+(i+1)+'</td><td>'+(o?'※ ':'')+esc(x.name)+(o?' <small>주문 때 과목 '+(o.now.length?' · 지금은 '+esc(o.now.join('·')):'')+'</small>':'')+'</td><td>'+esc(x.group)+'</td><td>□</td></tr>';
  }).join('')+'</tbody></table>'+(books.some(x=>s.ordered.some(a=>a.key===x.key))?'<p><b>※ 표시 과목은 꼭 받아 가세요</b><br>교과서를 주문한 뒤 수강신청을 바꾼 과목이에요. 지금 듣는 과목이 아니어도 이 교과서를 꼭 받아 가야 해요.</p>':'')+'<footer>받은 날 ______________　　 학생 서명 ______________</footer>';
  return node;
 }
 function draw(){
  main.replaceChildren();
  let prev;
  for(const s of scope.selectedIndex?v.students.filter(x=>x.cls===student.cls):[student]){
   const paper=document.createElement('article');main.append(paper);
   const item=slip(s);paper.append(item);
   const short=item.offsetHeight<=paper.clientWidth*0.61;
   if(prev&&short){prev.append(item);paper.remove();prev=null}else prev=short?paper:null;
  }
  main.scrollTop=0;
 }
 scope.onchange=draw;
 box.querySelector('button').onclick=()=>box.close();
 box.querySelector('button:last-child').onclick=()=>window.print();
 box.onclose=()=>box.remove();box.showModal();draw();
}

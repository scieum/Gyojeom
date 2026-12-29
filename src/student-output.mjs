export function bookStudents(v,page,tb,esc,btn,ghost){
  page(`<div class="student-view"><aside><input type="search" placeholder="이름·학번 찾기" aria-label="학생 찾기"><div></div></aside><article></article></div>`,
    `<button class="${ghost}" id="books-all">전체 엑셀 저장</button><button class="${ghost}" id="books-print">인쇄 미리보기</button><button class="${btn}" id="books-pdf">개인 PDF 저장</button>`,true);
  const root=document.querySelector('.student-view'), list=root.querySelector('aside div'), article=root.querySelector('article');
  const pdf=document.getElementById('books-pdf');
  let selected;
  function show(s){
    selected=s;
    const print=document.getElementById('books-print');
    print.disabled=pdf.disabled=!s;
    print.onclick=async()=> (await import('./book-preview.mjs')).preview(v,s,esc);
    for(const b of list.children)b.setAttribute('aria-pressed',String(v.students[b.dataset.index]===s));
    if(!s){article.textContent='해당 학생이 없어요.';return}
    const books=v.subjects.filter(x=>!x.none&&s.picks.includes(x.key));
    const title=v.year+'학년도 '+s.no+' '+s.name+' 교과서 수령 확인서';
    const rows=[['순번','구분','과목','받음'],...books.map((x,i)=>[i+1,x.group,x.name,'□'])];
    article.innerHTML='<h2>'+esc(title)+'</h2><p>받을 교과서 '+books.length+'권</p><table>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</table><output></output>';
    pdf.onclick=()=>save(window.gyojeom.studentOutput({title,rows,format:'pdf'}));
  }
  async function save(job){
    const res=await job;
    if(!res.canceled && article.querySelector('output'))article.querySelector('output').textContent=res.error||'저장했어요.';
  }
  function filter(){
    const q=root.querySelector('input').value.trim();
    list.innerHTML=v.students.map((s,i)=>(s.no+' '+s.name).includes(q)?`<button data-index="${i}">${esc(s.no)}　${esc(s.name)}</button>`:'').join('');
    show(v.students[list.firstElementChild?.dataset.index]);
  }
  root.querySelector('input').oninput=filter;
  list.onclick=e=>{if(e.target.dataset.index)show(v.students[e.target.dataset.index])};
  document.getElementById('books-all').onclick=()=>save(tb('save-classes'));
  filter();
}

import {preview,receipt,saveReceipt} from './book-preview.mjs';

export function bookStudents(v,page,tb,esc,btn,ghost){
  // 확인서를 학생 순서대로 이어 붙여 휠로 다음 학생을 보고, 반 전체 인쇄는 바로 반 범위로 연다 (피그마 577:23528)
  page(`<div class="student-view"><aside><input type="search" placeholder="이름·학번 찾기" aria-label="학생 찾기"><div></div></aside><article></article></div>`,
    `<button class="${ghost}" id="books-all">전체 엑셀 저장</button><button class="${ghost}" id="books-print">인쇄 미리보기</button><button class="${ghost}" id="books-class">반 전체 인쇄</button><button class="${btn}" id="books-pdf">개인 PDF 저장</button>`,true);
  const root=document.querySelector('.student-view'), list=root.querySelector('aside div'), article=root.querySelector('article');
  const pdf=document.getElementById('books-pdf'), print=document.getElementById('books-print'), cls=document.getElementById('books-class');
  const status=document.createElement('output');
  let current=null;
  function select(index,scroll){
    const s=v.students[index], part=article.querySelector(`.book-stack[data-index="${index}"]`);
    current=s;
    print.disabled=cls.disabled=pdf.disabled=!s;
    for(const b of list.children)b.setAttribute('aria-pressed',String(b.dataset.index===String(index)));
    if(!s||!part)return;
    if(scroll)part.scrollIntoView({block:'start'});
    list.querySelector(`[data-index="${index}"]`)?.scrollIntoView({block:'nearest'});
    print.onclick=()=>preview(v,s,esc,tb);
    cls.onclick=()=>preview(v,s,esc,tb,1);
    pdf.onclick=async()=>{
      pdf.disabled=true;
      try{part.append(status);await save(saveReceipt(v.year+'학년도 '+s.no+' '+s.name+' 교과서 수령 확인서',part.firstElementChild))}
      finally{pdf.disabled=false}
    };
  }
  async function save(job){
    status.textContent='';
    if(!status.isConnected)(article.querySelector(`.book-stack[data-index="${v.students.indexOf(current)}"]`)??article).append(status);
    const res=await job;
    if(!res.canceled)status.textContent=res.error||'저장했어요.';
  }
  // 휠로 내리면 맨 위에 보이는 확인서의 학생을 왼쪽 목록에서도 고른다
  let frame=0;
  article.onscroll=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      const top=article.getBoundingClientRect().top+40;
      let pick=null;
      for(const part of article.querySelectorAll('.book-stack'))if(part.getBoundingClientRect().top<=top)pick=part;else break;
      pick??=article.querySelector('.book-stack');
      if(pick&&v.students[pick.dataset.index]!==current)select(pick.dataset.index,false);
    });
  };
  function filter(){
    const q=root.querySelector('input').value.trim();
    const shown=v.students.map((s,i)=>[s,i]).filter(([s])=>(s.no+' '+s.name).includes(q));
    list.innerHTML=shown.map(([s,i])=>`<button data-index="${i}">${esc(s.no)}　${esc(s.name)}</button>`).join('');
    article.replaceChildren(...shown.map(([s,i])=>{const part=document.createElement('section');part.className='book-stack';part.dataset.index=i;part.append(receipt(v,s,esc));return part}));
    if(!shown.length){article.textContent='해당 학생이 없어요.';select(-1,false);return}
    article.scrollTop=0;
    select(shown[0][1],false);
  }
  root.querySelector('input').oninput=filter;
  list.onclick=e=>{if(e.target.dataset.index)select(e.target.dataset.index,true)};
  document.getElementById('books-all').onclick=()=>save(tb('save-slips'));
  filter();
}

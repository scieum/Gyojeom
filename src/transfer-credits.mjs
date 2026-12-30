export function bindManual(c,file,esc,btn,refresh){
  const table=document.querySelector('#credits-table');
  if(!table)return;
  table.style.cssText='table-layout:fixed;min-width:'+((c.areas.length+7)*88+140)+'px;font-variant-numeric:tabular-nums';
  for(const cell of table.rows[0].cells)cell.style.whiteSpace='nowrap';
  table.rows[0].lastElementChild.style.width='160px';
  for(const row of table.querySelectorAll('tr.credit-row')){
    const no=row.dataset.no, student=c.rows.find(x=>x.student_no===no);
    const manual=c.manual.filter(x=>x.no===no&&x.studentName===student.name);
    const b=document.createElement('button');
    b.textContent=manual.length?'수기 수정 ('+manual.length+')':'직접 입력';
    b.className='ml-2 text-blue-700 font-semibold';
    row.lastElementChild.append(b);
    if(student.transfer){
      b.textContent='전입생 관리';
      b.onclick=async()=>{(await import('./incoming.mjs')).focusStudent(no);location.hash='#/work/incoming'};
      continue;
    }
    b.onclick=()=>{
      const d=document.createElement('dialog');
      d.className='m-auto rounded-xl p-6 shadow-xl';
      d.innerHTML='<h2>선택 과목 수기 입력 · '+esc(no)+' '+esc(student.name)+'</h2><p class="my-3 text-xs">빠진 선택 과목만 입력하세요. 같은 학년 파일의 같은 과목보다 수기 입력을 우선해요. 학교 지정 과목은 이미 포함돼요.</p><div style="max-height:50vh;overflow:auto"></div><button class="my-3">+ 과목 추가</button><p role="alert" class="text-red-700"></p><footer class="flex justify-end gap-4"><button>취소</button><button class="'+btn+'">저장</button></footer>';
      const list=d.querySelector('div'),[add,cancel,save]=d.querySelectorAll('button');
      const options=(a,v,s='')=>a.map(x=>'<option value="'+esc(String(x))+'" '+(x===v?'selected':'')+'>'+esc(String(x))+s+'</option>').join('');
      function append(x={}){
        const r=document.createElement('div');
        r.className='flex gap-2 items-center my-2';
        r.innerHTML='<select aria-label="학년">'+options(Array.from({length:c.prior.length+1},(_,i)=>i+1),x.grade,'학년')+'</select><select aria-label="학기">'+options([1,2],x.term,'학기')+'</select><input aria-label="과목" placeholder="과목명" maxlength="60" value="'+esc(x.subject||'')+'"><select aria-label="교과">'+options(c.categories,x.category)+'</select><input class="w-16" aria-label="학점" placeholder="학점" value="'+(x.credit||'')+'"><button>삭제</button>';
        r.querySelector('button').onclick=()=>r.remove();list.append(r);
      }
      add.onclick=()=>append();cancel.onclick=()=>d.close();
      if(manual.length)manual.forEach(append);else append();
      save.onclick=async()=>{
        const rows=[...list.children].map(r=>{const [g,t,s,a,n]=r.children;return {grade:+g.value,term:+t.value,subject:s.value,category:a.value,credit:+n.value}});
        const res=await window.gyojeom.transferCredits(file,no,rows);
        if(res.error){d.querySelector('[role=alert]').textContent=res.error;return}
        d.close();refresh();
      };
      d.onclose=()=>d.remove();document.body.append(d);d.showModal();
    };
  }
}
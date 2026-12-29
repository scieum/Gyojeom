// 행을 통째로 옮겨 입력값과 과목 ID, 이벤트 연결을 유지한다.
// 합계 행, 병합 셀, 시간표처럼 행 위치 자체가 의미를 가지는 표는 대상에서 제외한다.
(() => {
  const selector='#base-table,#rules-table,.gyo-gtable,#credits-table,#joint-table,#joint-preview-good,#joint-preview-bad,.pm-files,#mobile-preview table,[data-sortable]';
  const collator=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
  function value(cell){
    const input=cell.querySelector('input,select');
    const text=(input?.value??cell.textContent).trim();
    if(!text||/^[—–-]$/.test(text))return null;
    if(/^-?[\d,]+(?:\.\d+)?(?:명|반|학점|개)?$/.test(text))return parseFloat(text.replaceAll(',',''));
    return text;
  }
  const initialized=new WeakSet();
  function bind(table){
    const head=table.tHead?.rows[0],body=table.tBodies[0];
    if(!head||!body||initialized.has(head)||table.tBodies.length!==1||table.tHead.rows.length!==1||table.querySelector('[rowspan],[colspan]'))return;
    initialized.add(head);
    const order=new Map([...body.rows].map((tr,i)=>[tr,i]));
    for(const th of head.cells){
      const label=th.textContent.trim();
      if(!label||th.children.length)continue;
      const b=document.createElement('button');
      b.type='button';b.className='gyo-sort';b.textContent=label;
      b.title=label+' 정렬 · 오름차순, 내림차순, 원래 순서';
      th.replaceChildren(b);
      th.setAttribute('aria-sort','none');
      th.addEventListener('click',e=>{
        e.stopPropagation();
        const next={none:'ascending',ascending:'descending',descending:'none'}[th.getAttribute('aria-sort')];
        for(const other of head.cells)if(other.hasAttribute('aria-sort'))other.setAttribute('aria-sort','none');
        th.setAttribute('aria-sort',next);
        const rows=[...body.rows].map(tr=>{
          if(!order.has(tr))order.set(tr,order.size);
          return {tr,val:value(tr.cells[th.cellIndex]),index:order.get(tr)};
        });
        rows.sort((a,b)=>{
          if(next==='none')return a.index-b.index;
          if(a.val==null||b.val==null)return Number(a.val==null)-Number(b.val==null)||a.index-b.index;
          const n=typeof a.val==='number'&&typeof b.val==='number'?a.val-b.val:collator.compare(String(a.val),String(b.val));
          return (next==='ascending'?n:-n)||a.index-b.index;
        });
        body.append(...rows.map(r=>r.tr));
      });
    }
  }
  new MutationObserver(records=>{
    for(const record of records)for(const el of record.addedNodes){
      if(el.nodeType!==1)continue;
      if(el.matches(selector))bind(el);
      el.querySelectorAll(selector).forEach(bind);
    }
  }).observe(document.getElementById('app'),{childList:true,subtree:true});
})();

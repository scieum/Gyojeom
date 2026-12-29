// 한 과목의 분반 번호와 신청 내역은 하나로 유지하고 정원 입력만 두 구간으로 나눈다.
export function sectionParts(s, auto, recalc, split) {
  const form = document.getElementById('sections-form');
  const field = (key,id) => document.getElementById(key+'-'+id);
  const parts = new Map();
  const parse = value => value.trim().split(/[\s,·]+/).filter(Boolean).map(Number);
  function quotas(value, n) {
    const q = parse(value);
    if (!Number.isInteger(n) || n < 1 || n > 999 || !q.length || q.some(v=>!Number.isInteger(v)||v<1)) return null;
    return q.length===1 ? Array(n).fill(q[0]) : q.length===n ? q : null;
  }
  function read(x) {
    const id = x.id, n = Number(field('sec',id).value), max = field('max',id).value;
    if (!parts.has(id)) return { n, max };
    const m = Number(field('partN',id).value);
    const a = quotas(max,n), b = quotas(field('partQ',id).value,m);
    field('partLabel',id).textContent = n>0 && m>0 ? (m===1 ? (n+1)+'반' : (n+1)+'~'+(n+m)+'반') : '두 번째 줄';
    const sum = q=>q ? q.reduce((u,v)=>u+v,0)+'명' : '–';
    field('partTotal',id).textContent = sum(b);
    return { n:n+m, max:a&&b ? a.concat(b).join(', ') : '', splitAt:n, first:sum(a), invalid:!a||!b };
  }
  function toggle(x, at) {
    const id=x.id, count=field('sec',id), cap=field('max',id);
    const row=count.closest('tr'), button=row.querySelector('[data-divide]');
    if (parts.has(id)) {
      const data=read(x);
      if (data.invalid) { field('ow',id).focus(); return; }
      count.value=data.n;
      cap.value=data.max;
      parts.get(id).remove();
      parts.delete(id);
      button.textContent='두 줄로 나누기';
    } else {
      const n=Math.max(2,Number(count.value)||2);
      if (!Number.isInteger(n)||n>999) return;
      const k=at || Math.ceil(n/2);
      const q=quotas(cap.value,n) || parse(split(Math.max(n,x.count),n));
      count.value=k;
      cap.value=q.slice(0,k).join(', ');
      const second=document.createElement('tr');
      second.className='sec-part';
      second.innerHTML=`<td class="pl-4"><span id="partLabel-${id}"></span></td><td colspan="2"></td>
        <td><div class="flex items-center justify-center"><button type="button" class="gyo-step" aria-label="두 번째 줄 분반 줄이기">−</button>
        <input id="partN-${id}" class="gyo-step-num" aria-label="두 번째 줄 분반 수"><button type="button" class="gyo-step" aria-label="두 번째 줄 분반 늘리기">+</button></div></td>
        <td><input id="partQ-${id}" class="w-[176px]" aria-label="두 번째 줄 분반별 정원"></td><td class="pr-4 text-right" id="partTotal-${id}"></td>`;
      row.after(second);
      parts.set(id,second);
      field('partN',id).value=n-k;
      field('partQ',id).value=q.slice(k).join(', ');
      second.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
        const input=field('partN',id);
        input.value=Math.max(1,Number(input.value||0)+(i?1:-1));
        input.dispatchEvent(new Event('input',{bubbles:true}));
      });
      button.textContent='합치기';
    }
    auto.delete(id);
    row.classList.toggle('sec-part',parts.has(id));
    button.setAttribute('aria-expanded',String(parts.has(id)));
  }
  for (const x of s.subjects) if (x.splitAt) toggle(x,x.splitAt);
  form.addEventListener('click', e=>{
    const b=e.target.closest('[data-divide]');
    if (!b) return;
    const x=s.subjects.find(x=>String(x.id)===b.dataset.divide);
    toggle(x);
    recalc();
  });
  function balanceButton(x){
    const id=x.id, cell=field('rec',id);
    if(!cell.querySelector('button[data-balance]')){
      const b=document.createElement('button');
      b.type='button';b.dataset.balance=id;b.textContent='평균 맞추기';
      b.onclick=()=>{
        const n=+field('sec',id).value,m=+field('partN',id).value;
        if(![n,m].every(v=>Number.isInteger(v)&&v>0)||n+m>x.count||n+m>999){
          const ow=field('ow',id);
          ow.textContent='각 줄에 분반 수를 입력하세요. 전체 분반 수는 신청 인원을 넘을 수 없어요.';
          ow.parentElement.hidden=false;return;
        }
        const values=parse(split(x.count,n+m));
        field('max',id).value=values.slice(0,n).join(', ');
        field('partQ',id).value=values.slice(n).join(', ');
        recalc(true);
      };
      cell.replaceChildren(b);
    }
  }
  return {read, balanceButton, has:id=>parts.has(id)};
}

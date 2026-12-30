export function sectionTerms(s, initial) {
  const form = document.getElementById('sections-form');
  const card = form.querySelector('#sections-card');
  const size = form.querySelector('#class-size');
  const keys = [...new Set(s.subjects.map(x => x.semester))].sort();
  const sizes = Object.fromEntries(keys.map(k=>[k, s.termSizes[k] ?? s.classSize ?? '']));
  let active = keys.includes(initial) ? initial : 'all';
  const selector = document.getElementById('moving-term');
  selector.replaceChildren(...['all', ...keys].map(k =>
    new Option(k==='all' ? '전체 학기' : k ? k+'학기' : '학기 미지정', String(k))));
  const positions = new Map();
  const includes = x => active === 'all' || x.semester === active;
  function show(key) {
    positions.set(active,card.scrollTop);
    active = key;
    document.querySelector("#sections-save").textContent=key===1||key===2?key+"학기 저장":"저장";
    selector.value = String(key);
    for (const x of s.subjects) document.getElementById('sec-'+x.id).closest('tbody').hidden = !includes(x);
    s.groups.forEach((g,i)=>{
      document.getElementById('blocks-'+i).closest('tr').hidden = !s.subjects.some(x=>x.group===g.group && includes(x));
    });
    size.value = active === 'all' ? (new Set(Object.values(sizes)).size===1 ? sizes[keys[0]] : '') : sizes[active];
    card.scrollTop = positions.get(key) ?? 0;
    window.updateSectionTotal();
  }
  // 다른 탭과 달리 화면을 다시 그리면 저장 전 분반 수와 정원이 사라진다.
  selector.addEventListener('change',e=>{
    e.stopPropagation();
    const key=selector.value==='all'?'all':Number(selector.value);
    show(key);
    window.selectMovingTerm(key);
  });
  selector.disabled=form.hidden;
  document.getElementById('group-open')?.addEventListener('click',()=>{selector.disabled=true});
  document.getElementById('group-close').addEventListener('click',()=>{selector.disabled=false});
  size.addEventListener('change',()=>{
    for (const k of keys) if (active==='all' || active===k) sizes[k] = size.value;
  });
  show(active);
  return { includes, sizes, active:()=>active, sizeFor:x=>Number(sizes[x.semester]),
    common:()=>new Set(Object.values(sizes)).size===1 ? sizes[keys[0]] : '' };
}

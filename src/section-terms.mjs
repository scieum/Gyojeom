export function sectionTerms(s, initial) {
  const form = document.getElementById('sections-form');
  const card = form.querySelector('#sections-card');
  const size = form.querySelector('#class-size');
  const keys = [...new Set(s.subjects.map(x => x.semester))].sort();
  const sizes = Object.fromEntries(keys.map(k=>[k, s.termSizes[k] ?? s.classSize ?? '']));
  let active = keys.includes(initial) ? initial : 'all';
  const bars = document.createElement('div');
  bars.className = 'term-buttons';
  size.parentElement.prepend(bars);
  const positions = new Map();
  const includes = x => active === 'all' || x.semester === active;
  function show(key) {
    positions.set(active,card.scrollTop);
    active = key;
    document.querySelector("#sections-save").textContent=key===1||key===2?key+"학기 저장":"저장";
    for (const b of bars.children) b.setAttribute('aria-pressed',String(b.dataset.term===String(key)));
    for (const x of s.subjects) document.getElementById('sec-'+x.id).closest('tbody').hidden = !includes(x);
    s.groups.forEach((g,i)=>{
      document.getElementById('blocks-'+i).closest('tr').hidden = !s.subjects.some(x=>x.group===g.group && includes(x));
    });
    size.value = active === 'all' ? (new Set(Object.values(sizes)).size===1 ? sizes[keys[0]] : '') : sizes[active];
    card.scrollTop = positions.get(key) ?? 0;
    window.updateSectionTotal();
  }
  for (const k of ['all',...keys]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.term = k;
    b.textContent = k==='all' ? '전체' : k ? k+'학기' : '학기 미지정';
    b.onclick = () => {show(k);window.selectMovingTerm(k);document.querySelector("#sections-save").textContent=k===1||k===2?k+"학기 저장":"저장"};
    bars.append(b);
  }
  size.addEventListener('change',()=>{
    for (const k of keys) if (active==='all' || active===k) sizes[k] = size.value;
  });
  show(active);
  return { includes, sizes, active:()=>active, sizeFor:x=>Number(sizes[x.semester]),
    common:()=>new Set(Object.values(sizes)).size===1 ? sizes[keys[0]] : '' };
}

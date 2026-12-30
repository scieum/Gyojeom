// A 16px grid matches the sidebar in the second design. 피그마 사이드바 아이콘(사람·⇄·연필·시계·내려받기·동그라미 사람)에 맞춤
const navIcon = (() => {
  const paths = {
    search: 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M10.6 10.6 14 14',
    plus: 'M8 3v10 M3 8h10',
    folder: 'M2 4.5Q2 3 3.5 3H6l1.5 1.5h5Q14 4.5 14 6v6q0 1.5-1.5 1.5h-9Q2 13.5 2 12z',
    school: 'M2 6.5 8 3l6 3.5 M3.5 7.3V13h9V7.3 M6.5 13v-3h3v3',
    curriculum: 'M2 2.5h12v11H2z M2 6h12 M6 6v7.5 M6 9.8h8',
    students: 'M10.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M3 14v-.5a5 4 0 0 1 10 0v.5',
    promote: 'M2 13h3v-3h3V7h3V4h3',
    sections: 'M2 2.5h12v11H2z M6 3v10 M10 3v10',
    assign: 'M3 5.5h10 M10.5 3 13 5.5 10.5 8 M13 10.5H3 M5.5 8 3 10.5 5.5 13',
    timetable: 'M3.5 3H12.5Q14 3 14 4.5v8Q14 14 12.5 14h-9Q2 14 2 12.5v-8Q2 3 3.5 3Z M5 1.5v3 M11 1.5v3 M2 6.5h12',
    exam: 'M11 2.5 13.5 5 5.5 13H3v-2.5z M9.5 4 12 6.5',
    textbooks: 'M2.5 3.5h4A1.5 1.5 0 0 1 8 5v8.5a1.5 1.5 0 0 0-1.5-1.5h-4z M13.5 3.5h-4A1.5 1.5 0 0 0 8 5v8.5a1.5 1.5 0 0 1 1.5-1.5h4z',
    operations: 'M2 3h3v3H2z M8 4.5h6 M2 10h3v3H2z M8 11.5h6',
    export: 'M8 2v8.5 M4.5 7 8 10.5 11.5 7 M3 13.5h10',
    versions: 'M8 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M8 4.8V8l2.2 1.5',
    backup: 'M8 2v8.5 M4.5 7 8 10.5 11.5 7 M3 13.5h10',
    profile: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M10 6.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M4.2 12.8a4.3 3.2 0 0 1 7.6 0',
    ai: 'M8 2.5 9.3 6.2 13 7.5 9.3 8.8 8 12.5 6.7 8.8 3 7.5 6.7 6.2Z',
    help: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8q-.8.3-.8 1.2v.4 M8 11.4v.2',
    contact: 'M3.5 3.25h9Q14.25 3.25 14.25 5v6q0 1.75-1.75 1.75h-9Q1.75 12.75 1.75 11V5q0-1.75 1.75-1.75z M2.5 4.5 8 8.5l5.5-4',
  };
  return key => `<svg class="gyo-nav-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
})();

function arrangeWorkMenu(side, menu) {
  const key='gyojeom.workMenu.v1';
  const original=workMenuDefault;
  const nodes=menu.map(m=>side.querySelector('#nav-'+m.key)).filter(Boolean);
  const divider=nodes.at(-1).nextElementSibling;
  const groups=[original.slice(0,workMenuGrade),original.slice(workMenuGrade)];
  const groupOf=a=>groups.findIndex(keys=>keys.includes(a.id.slice(4)));
  const titles=['학년별 업무','전교 업무'].map(text=>{
    const heading=document.createElement('h2');
    heading.className='work-heading';heading.textContent=text;
    return heading;
  });
  const reset=document.createElement('button');
  reset.id='nav-reset';reset.textContent='기본 순서로';divider.before(reset);
  let saved=[];
  try { const a=JSON.parse(localStorage.getItem(key)); saved=savedWorkOrder(a); } catch {}
  let drag;
  function order(keys,persist){
    const list=[...new Set([...keys,...original,...menu.map(m=>m.key)])].filter(k=>nodes.some(n=>n.id==='nav-'+k));
    const sorted=[];
    for(const [i,keys] of groups.entries()){
      reset.before(titles[i]);
      for(const k of list.filter(k=>keys.includes(k))){
        reset.before(nodes.find(n=>n.id==='nav-'+k));
        sorted.push(k);
      }
    }
    reset.hidden=sorted.join()===original.join();
    if(persist)try{localStorage.setItem(key,JSON.stringify(sorted))}catch{}
  }
  const current=()=>[...side.children].filter(n=>nodes.includes(n)).map(n=>n.id.slice(4));
  reset.onclick=()=>order([],true);
  function unmark(){nodes.forEach(n=>n.classList.remove('nav-before','nav-after','nav-blocked'))}
  function clear(){unmark();drag=null}
  for(const a of nodes){
    a.draggable=true;
    a.title='끌어서 이동 · Alt + ↑ / ↓';
    a.ondragstart=e=>{drag=a;e.dataTransfer.setData('text/plain',a.id);e.dataTransfer.effectAllowed='move'};
    a.ondragover=e=>{
      if(!drag)return;
      e.preventDefault();
      unmark();
      if(groupOf(a)!==groupOf(drag)){
        e.dataTransfer.dropEffect='none';a.classList.add('nav-blocked');return;
      }
      e.dataTransfer.dropEffect='move';
      const r=a.getBoundingClientRect();
      a.classList.add(e.clientY<r.top+r.height/2?'nav-before':'nav-after');
    };
    a.ondrop=e=>{
      if(!drag)return;
      e.preventDefault();
      if(groupOf(a)!==groupOf(drag)){clear();return}
      if(drag!==a){if(a.classList.contains('nav-after'))a.after(drag);else a.before(drag);order(current(),true)}
      clear();
    };
    a.ondragend=clear;
    a.onkeydown=e=>{
      if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();
      const list=current(),i=list.indexOf(a.id.slice(4)),j=i+(e.key==='ArrowUp'?-1:1);
      if(groups[groupOf(a)]?.includes(list[j])){[list[i],list[j]]=[list[j],list[i]];order(list,true);a.focus()}
    };
  }
  order(saved,false);
}

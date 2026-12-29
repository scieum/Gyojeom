const key='gyojeom.usage-pins.v1';
const paths={
  reload:'M20 5v6h-6 M20 11a8 8 0 1 0-1.7 6',
  close:'M5 5l14 14M19 5 5 19',
  pin:'M7 3h10v2l-2 2v5l3 3v1H6v-1l3-3V7L7 5zM12 16v6',
  settings:'M9 4l1-2h4l1 2 2 1 2-.3 2 3.5-1.4 2v3.6l1.4 2-2 3.5-2-.3-2 1-1 2h-4l-1-2-2-1-2 .3-2-3.5 1.4-2v-3.6l-1.4-2 2-3.5 2 .3z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0'
};
function pins(){try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}}
export const pinned=(provider,win)=>pins()[provider+'-'+win]??['5h','wk'].includes(win);
function node(parent,tag,text,cls){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;parent.append(n);return n;
}
function icon(parent,kind,label,run){
  const n=node(parent,'button');n.title=label;n.setAttribute('aria-label',label);
  n.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[kind]+'"/></svg>';n.onclick=run;return n;
}
function reset(t){
  const left=Math.ceil((t*1000-Date.now())/60000);
  if(!Number.isFinite(left)||left<=0)return '재설정 시각을 확인할 수 없어요.';
  const hours=Math.floor(left/60),days=Math.floor(hours/24);
  return (days?days+'일 '+hours%24+'시간':(hours?hours+'시간 ':'')+left%60+'분')+' 후 재설정 · '+new Date(t*1000).toLocaleString('ko-KR',{weekday:'short',hour:'numeric',minute:'2-digit'});
}
export function openUsage(list,logos,meter){
  if(document.getElementById('usage-detail'))return;
  const dialog=node(document.body,'dialog');dialog.id='usage-detail';dialog.setAttribute('aria-label','사용량');
  const header=node(dialog,'header'),title=node(header,'div');
  node(title,'h2','사용량');const subtitle=node(title,'small','연결된 AI 구독');
  icon(header,'reload','전체 새로고침',()=>refresh());
  icon(header,'settings','AI 연결 설정',()=>{dialog.close();location.hash='#/settings/ai'});
  icon(header,'close','닫기',()=>dialog.close());
  const cards=node(dialog,'div'),status=node(dialog,'output','고정한 항목을 화면 하단에 표시해요.');
  function pin(line,id,win,name){
    const b=icon(line,'pin',name+' 하단 고정',()=>{
      const value=!pinned(id,win);
      localStorage.setItem(key,JSON.stringify({...pins(),[id+'-'+win]:value}));
      b.setAttribute('aria-pressed',String(value));meter({fresh:true});
    });
    b.setAttribute('aria-pressed',String(pinned(id,win)));
  }
  function draw(){
    cards.replaceChildren();
    subtitle.textContent=list.find(x=>x.displayName)?.displayName||'연결된 AI 구독';
    for(const u of list){
      const name=u.key==='claude'?'Claude':'Codex',a=node(cards,'article'),top=node(a,'div',null,'ud-line');
      const img=node(top,'img');img.src=logos[u.key][0];img.width=18;img.alt='';
      node(top,'strong',name);if(u.plan)node(top,'em',u.plan);
      icon(top,'reload',name+' 새로고침',()=>refresh(u.key)).style.marginLeft='auto';
      for(const w of u.windows){
        const label=({'5h':'세션',wk:'주간'})[w.win]||w.win;
        const s=node(a,'section'),line=node(s,'div',null,'ud-line');
        const n=w.resetsAt&&w.resetsAt*1000<=Date.now()?null:w.pct;
        node(line,'span',label);node(line,'span',n==null?'확인 필요':n+'% 사용됨');pin(line,u.key,w.win,name+' '+label);
        const bar=node(s,'progress');bar.max=100;bar.value=n??0;bar.setAttribute('aria-label',label);
        bar.style.setProperty('--ud-color',n>=90?'#b52e33':u.key==='chatgpt'?'#3e724e':w.win==='5h'?'#805e39':'#a54438');
        node(s,'small',reset(w.resetsAt));
      }
      if(!u.windows.length)node(a,'small','아직 받은 사용량이 없어요.');
      if(u.extra){const line=node(a,'div',null,'ud-line');node(line,'span','추가 사용량');node(line,'span',u.extra)}
      if(u.credits!=null){const line=node(a,'div',null,'ud-line');node(line,'span','크레딧');node(line,'span',u.credits+' 남음');pin(line,u.key,'credits',name+' 크레딧')}
      if(u.email)node(a,'small',u.email);
      if(u.at)node(a,'small',new Date(u.at).toLocaleString('ko-KR')+' 기준');
    }
  }
  async function refresh(id){
    dialog.querySelectorAll('button[aria-label$="새로고침"]').forEach(b=>b.disabled=true);
    status.textContent='사용량을 확인하고 있어요.';
    try{
      const start=Date.now();await window.gyojeom.ai('refresh',id);
      const next=await window.gyojeom.ai('usage');if(!Array.isArray(next))throw Error();
      list=next;draw();await meter({fresh:true});
      status.textContent=list.filter(x=>!id||x.key===id).every(x=>x.at>=start)?'사용량을 갱신했어요.':'일부 사용량을 갱신하지 못해 마지막 값을 표시해요.';
    }catch{status.textContent='사용량을 갱신하지 못했어요.'}
    finally{dialog.querySelectorAll('button').forEach(b=>b.disabled=false)}
  }
  dialog.onclose=()=>dialog.remove();dialog.onclick=e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
  };
  draw();dialog.showModal();
}
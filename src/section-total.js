function sectionHeadline(d){
 const count=d?.assign?.sections?.length??0;
 const grid=d?.sections?.groups?.length&&!['#/work/assign','#/work/confirm'].includes(location.hash);
 return '<strong id="section-total" aria-live="polite">총 '+count+'분반</strong>'+(grid?'<button type="button" id="moving-grid">이동반 작업표</button>':'');
}
function updateSectionTotal(){
 const root=document.getElementById('sections-card'),label=document.getElementById('section-total');
 if(!root||!label)return;
 let total=0;
 for(const input of root.querySelectorAll('input[id^="sec-"],input[id^="partN-"]')){
  if(input.closest('tbody').hidden)continue;
  const n=Number(input.value);
  if(Number.isInteger(n)&&n>0)total+=n;
 }
 label.textContent='총 '+total+'분반';
}
document.addEventListener('click',async e=>{
 if(e.target.id!=='moving-grid')return;
 const file=current.filePath,term=movingTerm();
 const d=await window.gyojeom.getWork(file,term);
 if(d.error||!d.sections.groups.length||!e.target.isConnected)return;
 const {openGrid}=await import('./assignment-grid.mjs');
 openGrid(app,d,esc,(_,move)=>{
  if(move){pendingStudent=move;location.hash='#/work/assign'}
  else if(location.hash!=='#/work/sections')route();
 },edit=>{
  if(location.hash==='#/work/sections')document.getElementById('group-open')?.click();
  else {openGroupEditor=edit;location.hash='#/work/sections'}
 });
});

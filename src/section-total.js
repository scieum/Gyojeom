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
// 이동반 작업표는 따로 뜨는 새 창으로 연다 (피그마 514:22653). 창에서 한 일은 renderer.js의 onGridEvent가 받는다
document.addEventListener('click',e=>{
 if(e.target.id!=='moving-grid'||!current)return;
 window.gyojeom.openGridWindow(current.filePath,movingTerm());
});

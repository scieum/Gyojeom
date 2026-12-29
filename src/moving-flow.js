function movingTerm(){
 return Number(localStorage.getItem('moving.term.'+current.filePath))||'all';
}
function selectMovingTerm(t){
 localStorage.setItem('moving.term.'+current.filePath,t);sectionTab=0;
}
function movingTools(){
 if(location.hash==='#/work/confirm')return '<small>전체 학기 확정</small>';
 if(location.hash==='#/work/sections')return '';
 return '<select id="moving-term" aria-label="작업 학기">'+['all',1,2].map(t=>'<option value="'+t+'" '+(movingTerm()===t?'selected':'')+'>'+(t==='all'?'전체 학기':t+'학기')+'</option>').join('')+'</select>';
}
document.addEventListener('change',e=>{
 if(e.target.id==='moving-term'){selectMovingTerm(e.target.value);route()}
});

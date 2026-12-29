function workDot(issue){
 return issue?'<span class="work-dot" role="img" aria-label="확인 필요" title="확인 필요"></span>':'';
}
function markWorkPending(e){
 if(!e.target.matches('#sections-form input,#group-edit input,#group-edit select,#cur-classes,#week-teachers input,#base-table input,#rules-table input,#blocks-extra'))return;
 const a=document.querySelector('#side a[aria-current="page"]');
 if(!a)return;
 if(!a.querySelector('.work-dot'))a.insertAdjacentHTML('beforeend','<span class="work-dot pending" role="img" title="저장 전" aria-label="저장 전"></span>');
 const label=document.querySelector('#save-state .save-label');
 if(label)label.textContent='저장 전';
}
document.addEventListener('input',markWorkPending);
document.addEventListener('change',markWorkPending);

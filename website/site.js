const $ = selector => document.querySelector(selector);
const menu = $('#menu');
const toggle = $('#toggle');
function setMenu(open) {
  menu.classList.toggle('open',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');
}
toggle.onclick=()=>setMenu(!menu.classList.contains('open'));
document.addEventListener('click',e=>{if(!toggle.contains(e.target)) setMenu(false);});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && menu.classList.contains('open')) {
    setMenu(false);
    toggle.focus();
  }
});
const links=[...menu.querySelectorAll('a')].sort((a,b)=>$(a.hash).offsetTop-$(b.hash).offsetTop);
function updateNav() {
  const current=links.filter(a=>$(a.hash).getBoundingClientRect().top<130).pop();
  for(const a of links) {
    if(a===current) a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll',updateNav,{passive:true});
updateNav();
if(window.gyoRelease) $('#size').textContent='약 '+Math.round(window.gyoRelease.bytes/1000000)+'MB';
const demos=[
  ['편제표','curriculum','학교 지정 과목과 학생 선택 과목을 나눠 보고, 학기별 학점을 점검하세요.'],
  ['진급반','rooms','반별 인원과 성비를 비교하고, 조건에 맞게 학생을 옮기세요.'],
  ['이동반','assignment','선택과목에 따라 학생을 배정한 뒤 미배정 학생을 확인하세요.'],
  ['인원표','headcount','시간별로 어느 과목에 몇 명이 배정됐는지 한눈에 살펴보세요.']
];
function selectDemo(index) {
  const [title,file,caption]=demos[index];
  for(const [i,tab] of [...$('.tabs').children].entries()) {
    tab.tabIndex=i===index?0:-1;
    tab.setAttribute('aria-selected',String(i===index));
  }
  $('#demo').setAttribute('aria-labelledby','tab-'+index);
  $('#screen').src='assets/'+file+'.png';
  $('#screen').alt='교점 '+title+' 화면';
  $('#caption').textContent=caption;
}
demos.forEach(([label],index)=>{
  const tab=document.createElement('button');
  tab.id='tab-'+index;
  tab.setAttribute('role','tab');
  tab.setAttribute('aria-controls','demo');
  tab.textContent=label;
  tab.onclick=()=>selectDemo(index);
  tab.onkeydown=e=>{
    const next={ArrowRight:(index+1)%demos.length,ArrowLeft:(index+demos.length-1)%demos.length,Home:0,End:demos.length-1}[e.key];
    if(next===undefined) return;
    e.preventDefault();
    selectDemo(next);
    $('#tab-'+next).focus();
  };
  $('.tabs').append(tab);
});
selectDemo(0);
const modal=$('dialog');
$('#zoom').onclick=()=>{
  $('dialog img').src=$('#screen').src;
  $('dialog img').alt=$('#screen').alt;
  modal.showModal();
};
modal.onclick=e=>{if(e.target===modal) modal.close();};

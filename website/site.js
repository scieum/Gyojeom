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
  ['편제표','curriculum','과목의 학점을 수정하고 학기순으로 정렬해 보세요.'],
  ['진급반','rooms','진급반 수를 입력하고 자동 배정한 뒤 반별 인원과 성비를 비교하세요.'],
  ['이동반','assignment','학생 배정을 실행하고 학번으로 학생의 이동반을 찾아보세요.'],
  ['인원표','headcount','시간별로 어느 과목에 몇 명이 배정됐는지 한눈에 살펴보세요.']
];
function selectDemo(index) {
  const [title,file,caption]=demos[index];
  for(const [i,tab] of [...$('.tabs').children].entries()) {
    tab.tabIndex=i===index?0:-1;
    tab.setAttribute('aria-selected',String(i===index));
  }
  $('#demo').setAttribute('aria-labelledby','tab-'+index);
  video.pause();
  video.poster='assets/'+file+'.png';
  video.src='assets/'+file+'.mp4';
  video.setAttribute('aria-label','교점 '+title+' 시연');
  playback();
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
const video=$('#screen');
const play=$('#play');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let paused=motion.matches;
let visible=false;
function playback() {
  play.textContent=paused?'재생 ▶':'일시정지 Ⅱ';
  if(paused || !visible || document.hidden || modal.open) video.pause();
  else video.play().catch(()=>{if(video.paused && visible && !modal.open) {paused=true;play.textContent='재생 ▶';}});
}
play.onclick=()=>{paused=!paused;playback();};
motion.onchange=e=>{paused=e.matches;playback();};
document.addEventListener('visibilitychange',playback);
new IntersectionObserver(([e])=>{visible=e.isIntersecting;playback();},{threshold:0.12}).observe(video);
const modal=$('dialog');
$('#zoom').onclick=()=>{
  const enlarged=$('dialog video');
  enlarged.src=video.src;
  enlarged.poster=video.poster;
  enlarged.currentTime=video.currentTime;
  modal.showModal();
  video.pause();
  if(!paused) enlarged.play().catch(()=>{});
};
modal.onclose=()=>{
  const enlarged=$('dialog video');
  enlarged.pause();
  video.currentTime=enlarged.currentTime;
  playback();
};
modal.onclick=e=>{if(e.target===modal) modal.close();};
selectDemo(0);

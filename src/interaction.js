const ui = (() => {
  const side = document.getElementById('side');
  const tour = document.getElementById('tour');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const read = key => {
    try { return localStorage.getItem('gyojeom.' + key) === '1'; } catch { return false; }
  };
  const write = (key, value) => {
    try { localStorage.setItem('gyojeom.' + key, value ? '1' : '0'); } catch { /* Session only. */ }
  };
  let compact = read('compact');
  let dismissed = read('introSeen');
  let timer;

  function saved(text, id) {
    const notice = document.getElementById('notice');
    if (!notice) return;
    clearTimeout(timer);
    const message = document.createElement('span');
    if (id) message.id = id;
    message.textContent = text;
    notice.hidden = false;
    notice.replaceChildren(message);
    timer = setTimeout(() => {
      notice.hidden = true;
      notice.replaceChildren();
    }, 3200);
  }

  function flash(node) {
    if (!node) return;
    for (const a of node.getAnimations()) if (a.id === 'change') a.cancel();
    if (!reduced.matches) node.animate([
      { backgroundColor: '#e2eaff', color: '#253fa4' },
      { backgroundColor: '#e2eaff', offset: .35 },
      { backgroundColor: 'transparent' },
    ], { id:'change', duration:1200, easing:'ease-out' });
  }

  function syncSide() {
    const toggle = side.querySelector('#side-toggle');
    side.classList.toggle('compact', compact);
    toggle.setAttribute('aria-expanded', String(!compact));
    toggle.title = compact ? '메뉴 펼치기' : '메뉴 접기';
    toggle.setAttribute('aria-label', toggle.title);
  }
  function sidebar() {
    for (const link of side.querySelectorAll('a[id]')) {
      const label = [...link.childNodes].map(n=>n.textContent.trim()).join(' ').trim();
      link.setAttribute('aria-label', label);
      link.title = label;
    }
    syncSide();
  }
  side.addEventListener('click', e => {
    if (!e.target.closest('#side-toggle')) return;
    compact = !compact;
    syncSide();
    write('compact', compact);
  });

  const steps = [
    ['hello', '학년도와 학년을 골라요', '새 작업을 만들고 저장할 폴더를 고르세요. 다음에는 최근 작업에서 이어서 할 수 있어요.', '작업 파일은 선택한 폴더에 .gyojeom 형식으로 저장돼요.'],
    ['upload', '학생 자료를 올려요', '학생 자료 메뉴에서 수강신청 결과와 진급반 자료를 올리세요. 두 파일은 어느 것부터 올려도 돼요.', '수강신청 결과의 학번과 진급자료의 이전학번으로 학생을 연결해요.'],
    ['complete', '배정을 확인하고 내보내요', '분반 수와 시간 묶음을 정한 뒤 학생을 배정하세요. 미배정 학생이 없는지 확인하고 편성안을 확정해요.', '내보내기에서 나이스에 올릴 엑셀 파일을 저장할 수 있어요.'],
  ];
  let step = 0;
  function paintTour() {
    const [pose, title, copy, tip] = steps[step];
    tour.innerHTML = `<header><span>이동반 편성 안내　${step + 1} / ${steps.length}</span>
      <button data-action="close" aria-label="안내 닫기">×</button></header>
      <div class="tour-scene">${appearance.art(pose, 144)}</div>
      <h2 id="tour-title" tabindex="-1">${title}</h2><p>${copy}</p><p class="tip">${tip}</p>
      <footer><button data-action="close">건너뛰기</button>
      ${step ? '<button data-action="back">이전</button>' : ''}
      <button class="tour-primary" data-action="next">${step === steps.length-1 ? '새 작업 만들기' : '다음'}</button></footer>`;
    if (!tour.open) tour.showModal();
    tour.querySelector('h2').focus({preventScroll:true});
  }
  function dismiss() {
    dismissed = true;
    write('introSeen', true);
    document.getElementById('intro')?.remove();
  }
  tour.onclick = e => {
    const action = e.target.closest('button')?.dataset.action;
    if (action === 'close') tour.close();
    if (action === 'back') { step--; paintTour(); }
    if (action === 'next') {
      if (step + 1 < steps.length) { step++; paintTour(); }
      else { tour.close(); dismiss(); location.hash = '#/work/new'; }
    }
  };

  function home() {
    const profile = document.getElementById('profile-open');
    document.getElementById('tour-open')?.remove(); // 처음 화면을 다시 그려도(열기 실패 등) 하나만
    const help = document.createElement('button');
    help.id = 'tour-open';
    help.setAttribute('aria-haspopup', 'dialog');
    help.textContent = '사용법';
    profile.before(help);
    help.onclick = () => { step = 0; paintTour(); };
    document.getElementById('new-work').addEventListener('click', dismiss);
  }
  function welcome(box) {
    if (dismissed) return;
    const intro = document.createElement('div');
    intro.id = 'intro';
    intro.innerHTML = `<div class="intro-steps">
      <span><b>1</b>작업 만들기</span><span><b>2</b>학생 자료 올리기</span><span><b>3</b>배정 후 내보내기</span>
      </div><div><button id="intro-tour">단계별 안내 보기</button><button id="intro-skip">다시 보지 않기</button></div>`;
    box.querySelector('.gyo-welcome').append(intro);
    intro.querySelector('#intro-tour').onclick = () => document.getElementById('tour-open').click();
    intro.querySelector('#intro-skip').onclick = () => { dismiss(); document.getElementById('new-work').focus(); };
  }

  function nextPage() {
    if (tour.open) tour.close();
    const main = document.getElementById('app');
    const observer = new MutationObserver(() => {
      observer.disconnect();
      window.scrollTo(0,0);
      if (!reduced.matches) main.firstElementChild?.animate(
        [{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'none'}],
        {duration:150,easing:'ease-out'});
    });
    observer.observe(main,{childList:true});
  }
  return { home, welcome, sidebar, nextPage, flash, saved };
})();

// 실제 폭을 넘긴 표만 스크롤 대상으로 삼는다. 기존 스크롤 영역은 그대로 사용한다.
(()=>{
  const app=document.getElementById('app');
  let queued=false;
  function scan(){
    queued=false;
    for(const t of app.querySelectorAll('table')){
      const host=t.parentElement;
      if(!t.offsetWidth || t.offsetWidth<=host.clientWidth+2 || t.closest('.wide-table-scroll,.book-scroll,dialog,.tt-print') || host.clientWidth===0)continue;
      if(['scroll','auto'].includes(getComputedStyle(host).overflowX)){
        host.classList.add('gyo-scroll-visible');
        continue;
      }
      if(host.children.length===1)host.classList.add('wide-table-scroll');
      else if(host===app || !host.closest('table')){
        const wrap=document.createElement('div');
        wrap.className='wide-table-scroll';wrap.tabIndex=0;
        t.before(wrap);wrap.append(t);
      }
    }
  }
  function queue(){if(!queued){queued=true;requestAnimationFrame(scan)}}
  new MutationObserver(queue).observe(app,{childList:true,subtree:true});
  window.addEventListener('resize',queue);
  queue();
})();

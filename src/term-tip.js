// 용어 설명 창 (피그마 627:24790): data-tip이 있는 글자에 마우스를 올리거나 Tab으로 가면 바로 위에 작은 창.
// 두 줄이면 설명 글에 줄바꿈(\n)을 직접 넣는다 (저절로 줄바꿈하지 않음). 위에 자리가 없으면 아래에 띄운다
(() => {
  const tip = document.createElement('div');
  tip.id = 'term-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  let on = null;
  const hide = () => {
    if (!on) return;
    on.removeAttribute('aria-describedby');
    on = null;
    tip.hidden = true;
  };
  const show = (el) => {
    if (!tip.isConnected) document.body.append(tip);
    on = el;
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    el.setAttribute('aria-describedby', 'term-tip');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
    const below = r.top - h - 8 < 8;
    tip.style.left = x + 'px';
    tip.style.top = (below ? r.bottom + 8 : r.top - h - 8) + 'px';
    tip.style.setProperty('--tail', r.left + r.width / 2 - x + 'px');
    tip.classList.toggle('below', below);
  };
  const find = (e) => e.target.closest?.('[data-tip]');
  document.addEventListener('mouseover', (e) => { const el = find(e); if (!el) hide(); else if (el !== on) show(el); });
  document.addEventListener('focusin', (e) => { const el = find(e); if (el) show(el); else hide(); });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, true);
})();

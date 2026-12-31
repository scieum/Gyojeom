// Shared by the static site and the offline Windows app. PDF.js 6.5.438, legacy/build (Apache-2.0).
(() => {
  const root = new URL('.', document.currentScript.src);
  const file = new URL('Gyojeom-Teachers-Guide-v1.0.pdf', root);
  const desktop = window.gyojeom;

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-manual]');
    if (!trigger || (trigger.tagName === 'A' && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey))) return;
    event.preventDefault();
    if (!document.getElementById('manual-viewer')) open();
  });

  function open() {
    const box = document.createElement('dialog');
    box.id = 'manual-viewer';
    box.setAttribute('aria-labelledby', 'manual-title');
    box.innerHTML = `
      <div class="manual-bar">
        <strong id="manual-title">교점 매뉴얼</strong>
        <div class="manual-tools" hidden>
          <button data-prev>이전</button>
          <input aria-label="쪽 번호" inputmode="numeric" maxlength="3">
          <span class="manual-total"></span>
          <button data-next>다음</button>
          <button data-out aria-label="축소">−</button>
          <button data-fit>맞춤</button>
          <button data-in aria-label="확대">+</button>
        </div>
        <div class="manual-actions">
          ${desktop ? '<button class="manual-save">PDF 내려받기</button>' : '<a class="manual-save" download>PDF 내려받기</a>'}
          <button data-close autofocus>닫기</button>
        </div>
      </div>
      <div class="manual-stage">
        <div class="manual-message"><div role="status"></div><button data-retry hidden>다시 시도</button></div>
        <div class="manual-sheet" hidden></div>
      </div>
      <div class="manual-notice" role="status" hidden></div>`;
    document.body.append(box);
    const find = sel => box.querySelector(sel);
    const stage = find('.manual-stage'), sheet = find('.manual-sheet'), input = find('input');
    const tools = find('.manual-tools'), save = find('.manual-save'), notice = find('.manual-notice');
    const close = find('[data-close]');
    let task, pdf, render, version = 0, number = 1, zoom = 1, timer, resizeTimer;

    function message(text, retry = false) {
      find('.manual-message').hidden = !text;
      find('[role=status]').textContent = text;
      find('[data-retry]').hidden = !retry;
      sheet.hidden = !!text;
      tools.hidden = !!text;
    }
    function failed() {
      message('매뉴얼을 표시할 수 없습니다. PDF를 내려받아 확인해 주세요.', true);
    }
    async function load() {
      close.focus({preventScroll:true});
      message('매뉴얼을 불러오는 중입니다.');
      pdf = null;
      try {
        await task?.destroy();
        const lib = await import('./vendor/pdf.min.mjs');
        lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', root).href;
        const source = desktop ? { data: await desktop.readManual() } : { url: file.href };
        if (!box.open) return;
        task = lib.getDocument({ ...source, isEvalSupported: false, useWasm: false });
        pdf = await task.promise;
        find('.manual-total').textContent = '/ ' + pdf.numPages;
        if (box.open) {
          tools.hidden = false;
          draw(1, 1);
        }
      } catch (e) {
        if (box.open) { console.error(e); failed(); }
      }
    }
    // Preserve the booklet's clickable chapter index and return links.
    async function links(page, viewport) {
      const anchors = [];
      for (const a of await page.getAnnotations()) {
        if (a.subtype !== 'Link') continue;
        const dest = Array.isArray(a.dest) ? a.dest[0] : null;
        const link = document.createElement('a');
        if (dest != null) {
          const target = typeof dest === 'number' ? dest + 1 : await pdf.getPageIndex(dest) + 1;
          link.href = '#page=' + target;
          link.setAttribute('aria-label', target + '쪽으로 이동');
          link.onclick = e => { e.preventDefault(); draw(target, 1); };
        } else if (a.url === 'https://gyojeom.vercel.app/') {
          link.href = a.url;
          link.setAttribute('aria-label', '교점 홈페이지');
          link.onclick = e => {
            e.preventDefault();
            if (desktop) desktop.openDetails();
            else box.close();
          };
        } else continue;
        const [x1,y1] = viewport.convertToViewportPoint(a.rect[0],a.rect[1]);
        const [x2,y2] = viewport.convertToViewportPoint(a.rect[2],a.rect[3]);
        Object.assign(link.style, {
          left: Math.min(x1,x2)+'px', top: Math.min(y1,y2)+'px',
          width: Math.abs(x2-x1)+'px', height: Math.abs(y2-y1)+'px'
        });
        anchors.push(link);
      }
      return anchors;
    }
    async function draw(to, factor = zoom) {
      if (!pdf || !box.open) return;
      const token = ++version;
      render?.cancel();
      number = Math.min(pdf.numPages, Math.max(1, to));
      zoom = Math.max(.5, Math.min(4, factor));
      input.value = number;
      find('[data-prev]').disabled = number === 1;
      find('[data-next]').disabled = number === pdf.numPages;
      find('[data-out]').disabled = zoom <= .5;
      find('[data-in]').disabled = zoom >= 4;
      try {
        const page = await pdf.getPage(number);
        if (version !== token) return;
        const base = page.getViewport({scale:1});
        const padding = 2 * parseFloat(getComputedStyle(stage).paddingLeft);
        // Scrollbars on a zoomed page must not reduce the next fit-to-window size.
        const fit = Math.min((stage.offsetWidth-padding)/base.width, (stage.offsetHeight-padding)/base.height);
        const viewport = page.getViewport({scale: Math.max(.1, fit * zoom)});
        const {width, height} = viewport;
        const density = Math.min(Math.max(1.5, devicePixelRatio), 4000 / width, 3200 / height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(width*density);
        canvas.height = Math.ceil(height*density);
        canvas.setAttribute('aria-label', '교점 매뉴얼 '+number+'쪽');
        render = page.render({ canvas, viewport, transform: [density,0,0,density,0,0] });
        const [, anchors] = await Promise.all([render.promise, links(page, viewport)]);
        if (version !== token) return;
        message('');
        sheet.style.width = width+'px';
        sheet.style.height = height+'px';
        sheet.replaceChildren(canvas, ...anchors);
        if (!box.contains(document.activeElement)) close.focus({preventScroll:true});
        stage.scrollTo(0,0);
      } catch (e) {
        if (token === version && box.open) { console.error(e); failed(); }
      }
    }

    if (!desktop) save.href = file.href;
    else save.onclick = async () => {
      save.disabled = true;
      try {
        const result = await desktop.saveManual();
        if (result.canceled) return;
        if (!result.saved) throw Error();
        notice.textContent = '매뉴얼을 저장했습니다.';
      } catch {
        notice.textContent = '저장하지 못했습니다. 다른 폴더를 선택해 주세요.';
      } finally {
        save.disabled = false;
      }
      notice.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => notice.hidden = true, 3500);
    };
    find('[data-prev]').onclick = () => draw(number-1);
    find('[data-next]').onclick = () => draw(number+1);
    find('[data-fit]').onclick = () => draw(number,1);
    find('[data-out]').onclick = () => draw(number,zoom-.25);
    find('[data-in]').onclick = () => draw(number,zoom+.25);
    find('[data-retry]').onclick = load;
    close.onclick = () => box.close();
    input.onfocus = () => input.select();
    input.onchange = () => /^\d+$/.test(input.value) ? draw(Number(input.value)) : input.value = number;
    box.onkeydown = e => {
      e.stopPropagation();
      if (e.target === input) {
        if (e.key === 'Enter') {
          e.preventDefault();
          close.focus({preventScroll:true});
        }
        return;
      }
      if (tools.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
      if (['ArrowLeft','PageUp','ArrowRight','PageDown'].includes(e.key)) {
        e.preventDefault();
        draw(number + (['ArrowLeft','PageUp'].includes(e.key) ? -1 : 1));
      }
    };
    function resize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { if (!tools.hidden) draw(number); },120);
    }
    window.addEventListener('resize',resize);
    box.onclose = () => {
      version++;
      window.removeEventListener('resize',resize);
      clearTimeout(timer);
      clearTimeout(resizeTimer);
      render?.cancel();
      task?.destroy();
      box.remove();
    };
    box.showModal();
    load();
  }
})();

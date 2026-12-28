function time(at) {
  const date = new Date(at);
  const pad = n => String(n).padStart(2, '0');
  return `${date.getMonth()+1}월 ${date.getDate()}일 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function openBackup({app, item, esc, btn, btnGhost, workHeader, banner, renderSide}) {
  const root = document.createElement('section');
  root.innerHTML = workHeader('백업') + '<div class="mx-auto max-w-[746px] pt-4" id="backup-body"></div>';
  app.replaceChildren(root);
  const body = root.querySelector('#backup-body');
  let rows = [], busy = false;
  function draw(result) {
    rows = result.rows ?? rows;
    const last = rows.find(r => !r.automatic);
    const notice = result.error ? banner('bad', 'backup-error', esc(result.error))
      : result.saved ? banner(result.warning ? 'warn' : 'ok', 'backup-saved', esc(result.warning || '백업했어요'), esc(result.saved))
      : result.restored ? banner('ok', 'backup-restored', '백업을 불러왔어요.', '바꾸기 전 작업은 아래 기록에 남겼어요.') : '';
    const card = (save, icon, title, desc, label) => `
      <div class="flex min-h-[216px] flex-col items-start gap-3 rounded-xl border border-[#e0e0e0] p-6">
        <div class="grid size-10 place-items-center rounded-xl bg-[#f3f3f3]"><img src="brand/ui/backup-${icon}.svg" width="16" height="16" alt=""></div>
        <div><h2 class="text-[18.5px]! leading-6">${title}</h2><p class="mt-1 text-[13.3px] leading-5 text-[#707070]">${desc}</p></div>
        <div class="mt-auto flex w-full flex-wrap items-center justify-end gap-2">
          ${save ? `<span id="backup-last" class="mr-auto text-[12.5px] ${last ? 'text-[#707070]' : 'text-[#ad6800]'}">${last ? '마지막 백업 ' + time(last.at) : '아직 백업 안 함'}</span>` : ''}
          <button type="button" id="backup-${save ? 'export' : 'import'}" class="justify-center ${save ? btn + ' min-w-[71px]' : btnGhost + ' min-w-[114px]'}">${label}</button>
        </div>
      </div>`;
    body.innerHTML = `<div aria-live="polite" class="break-all">${notice}</div>
      <div class="grid grid-cols-1 gap-4 min-[880px]:grid-cols-2">
        ${card(true, 'export', '백업 파일로 내보내기', '이 작업을 USB나 다른 폴더에 복사해 둬요.', '백업하기')}
        ${card(false, 'folder', '백업에서 불러오기', '지금 상태를 버전으로 남긴 뒤 불러와요.', '백업 파일 고르기')}
      </div>
      <h2 class="mt-6 mb-2 text-[15.4px]! leading-[21px]">백업 기록</h2>
      <div id="backup-history" class="overflow-hidden rounded-xl border border-[#e0e0e0]">
      ${rows.map((r,i) => `<button type="button" data-record="${i}" title="${esc(r.file)} 불러오기" class="flex min-h-12 w-full items-center text-[13.4px] gap-4 border-b border-[#e0e0e0] px-4 text-left last:border-b-0 hover:bg-[#f3f3f3]">
        <span class="w-[120px] shrink-0 font-semibold">${time(r.at)}</span>
        <span class="truncate text-[#707070]">${r.automatic ? '복원 전 · ' : ''}${esc(r.file)}</span>
      </button>`).join('') || '<p class="p-4 text-[#707070]">이 작업을 백업하면 여기에 기록이 남아요.</p>'}
      </div>`;
  }
  async function run(action, index) {
    if (busy) return;
    busy = true;
    body.setAttribute('aria-busy', 'true');
    body.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      const result = await window.gyojeom.backup(item.filePath, action, index);
      if (result.restored) {
        item.work = result.work;
        renderSide();
      }
      if (root.isConnected && !result.canceled) draw(result);
    } catch {
      if (root.isConnected) draw({error:'백업 작업을 마치지 못했어요. 파일과 저장 위치를 확인해 주세요.'});
    } finally {
      busy = false;
      body.removeAttribute('aria-busy');
      body.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }
  body.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.record != null) run('history', Number(button.dataset.record));
    else run(button.id === 'backup-export' ? 'export' : 'import');
  });
  run('list');
}

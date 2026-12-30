// 버전: 작업 파일이 고칠 때마다 저절로 남긴 버전 목록 · 지금과 다른 점 · 되돌리기 (피그마 135:643, decisions 28)
// 교점 업데이트는 도움말 > 교점 업데이트에 있다
function time(at) {
  const d = new Date(at), pad = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 이름 붙여 저장 창 (confirmBox와 같은 모양에 입력칸 하나)
function askName({ esc, btn, btnGhost }) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.innerHTML = `<div id="version-name-dialog" role="dialog" aria-modal="true" aria-labelledby="version-name-title" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <form class="w-[420px] rounded-xl border border-[#e0e0e0] bg-white p-6 shadow-xl"><h2 id="version-name-title" class="mb-3 text-[18px] font-bold">이름 붙여 저장</h2>
        <p class="mb-3 text-[#505768]">지금 상태를 이름 붙인 버전으로 남겨요. 자동 버전이 많아져도 지워지지 않아요.</p>
        <input id="version-name" maxlength="60" aria-label="버전 이름" placeholder="예: 반편성안 1차" class="w-full">
        <div class="mt-5 flex justify-end gap-2"><button type="button" id="version-name-cancel" class="${btnGhost}">취소</button><button id="version-name-ok" class="${btn}">저장</button></div></form></div>`;
    const dlg = box.firstElementChild;
    document.body.append(dlg);
    const input = dlg.querySelector('#version-name');
    const done = (v) => { dlg.remove(); document.removeEventListener('keydown', key); resolve(v); };
    const key = (e) => { if (e.key === 'Escape') done(null); };
    document.addEventListener('keydown', key);
    dlg.querySelector('#version-name-cancel').addEventListener('click', () => done(null));
    dlg.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); if (input.value.trim()) done(input.value.trim()); });
    input.focus();
  });
}

export function openVersions({ app, item, esc, btn, btnGhost, workHeader, banner, confirmBox, renderSide }) {
  const root = document.createElement('section');
  root.className = 'gyo-full';
  app.replaceChildren(root);
  let rows = [], pick = null, notice = '', busy = false;
  const call = (...a) => window.gyojeom.versions(item.filePath, ...a);
  async function draw() {
    const r = await call('list');
    if (!root.isConnected) return;
    if (r.error) notice = banner('bad', 'versions-error', esc(r.error));
    rows = r.rows ?? [];
    if (!rows.some((v) => v.id === pick)) pick = (rows.find((v) => !v.current) ?? rows[0])?.id ?? null;
    root.innerHTML = workHeader('버전', { status: `<span class="text-[12.5px] font-normal text-[#707070]">${rows.length}개</span>`,
      action: `<button type="button" id="version-save" class="${btnGhost}">이름 붙여 저장</button>` }) +
      `<div class="flex min-h-0 flex-1">
        <div class="min-w-0 flex-1 overflow-y-auto">
          ${notice ? `<div class="px-4 pt-3" aria-live="polite">${notice}</div>` : ''}
          ${rows.length ? `<table id="versions-table" class="w-full table-fixed text-left">
            <thead><tr class="h-9 bg-[#f3f3f3]"><th class="pl-4 font-normal!">버전</th><th class="w-[104px] pl-2 font-normal!">단계</th><th class="w-[128px] pl-2 font-normal!">저장한 때</th></tr></thead>
            <tbody>${rows.map((v) => `<tr data-id="${v.id}" aria-selected="${v.id === pick}" class="h-[52px] cursor-pointer border-b ${v.id === pick ? 'bg-[#edf2ff]' : 'hover:bg-[#f7f7f7]'}">
              <td class="pl-4"><span class="${v.named ? 'text-[16px] font-bold' : 'text-[13.3px]'}">${esc(v.name)}</span>${v.current ? '<span class="ml-2 rounded-md bg-[#f3f3f3] px-2 py-[5px] text-[13px]">지금</span>' : ''}</td>
              <td class="pl-2 text-[13.3px] text-[#707070]">${esc(v.stage)}</td><td class="pl-2 text-[14px] text-[#707070]">${time(v.at)}</td></tr>`).join('')}</tbody></table>`
          : appearance.empty('versions-empty','아직 버전이 없어요','작업을 고치면 그때 상태가 첫 버전으로 남아요.','version-save','이름 붙여 저장')}
        </div>
        <aside id="version-diff" class="flex w-[280px] shrink-0 flex-col border-l border-[#e0e0e0] px-4 pt-4 pb-4" ${rows.length ? '' : 'hidden'}></aside>
      </div>`;
    root.querySelector('#version-save').onclick = save;
    root.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => { pick = tr.dataset.id; notice = ''; draw(); }; });
    if (pick) detail(rows.find((v) => v.id === pick), r.confirmed);
  }
  async function detail(v, confirmedNow) {
    const side = root.querySelector('#version-diff');
    const r = await call('diff', v.id);
    if (!side.isConnected) return;
    const list = r.diff ?? [];
    side.innerHTML = `<h2 class="text-[18px]! leading-6">${esc(v.name)}</h2><p class="mt-1 text-[12.5px] text-[#707070]">${time(v.at)} · ${esc(v.stage)}</p>
      <h3 class="mt-5 text-[12.5px] font-semibold text-[#707070]">지금과 다른 점</h3>
      ${r.error ? `<p role="alert" class="text-[#e03131]">${esc(r.error)}</p>` : list.length ? list.map(([k, x]) => `<div class="flex h-9 items-center justify-between border-b border-[#e0e0e0] mt-1 text-[13.3px]"><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')
        : '<p class="text-[14px] text-[#707070]">지금과 같아요.</p>'}
      ${confirmedNow && !r.confirmed ? '<p id="versions-confirmed" class="mt-4 rounded-lg bg-[#fff8e6] px-3 py-2 text-[13px]">지금은 편성안이 확정돼 있어요. 확정 전 버전으로 되돌리면 확정이 풀려요.</p>' : ''}
      <p class="mt-auto mb-3 text-[12.5px] text-[#707070]">되돌리기 전에 지금 상태를 자동으로 백업해요.</p>
      <button type="button" id="version-restore" class="${btn} w-full justify-center" ${v.current || r.error ? 'disabled' : ''}>이 버전으로 되돌리기</button>`;
    side.querySelector('#version-restore').onclick = () => restore(v, confirmedNow && !r.confirmed);
  }
  async function run(action, arg) {
    if (busy) return null;
    busy = true;
    try {
      const r = await call(action, arg);
      if (r.error) notice = banner('bad', 'versions-error', esc(r.error));
      return r;
    } catch { notice = banner('bad', 'versions-error', '작업 파일을 읽지 못했어요. 파일 위치를 확인해 주세요.'); return null; }
    finally { busy = false; }
  }
  async function save() {
    const name = await askName({ esc, btn, btnGhost });
    if (!name) return;
    const r = await run('save', name);
    if (r?.saved) notice = banner('ok', 'versions-saved', `'${esc(r.saved)}' 이름으로 남겼어요.`);
    draw();
  }
  async function restore(v, unconfirm) {
    const lines = ['되돌리기 전에 지금 상태를 자동으로 백업해요.'];
    if (unconfirm) lines.push('지금은 편성안이 확정돼 있어요. 확정 전 버전으로 되돌리면 확정이 풀려요.');
    if (!(await confirmBox({ id: 'version-restore', title: `'${v.name}' 버전으로 되돌릴까요?`, lines, ok: '되돌리기' }))) return;
    const r = await run('restore', v.id);
    if (r?.restored) {
      item.work = r.work;
      renderSide();
      notice = banner('ok', 'versions-restored', `'${esc(r.restored)}'(으)로 되돌렸어요.`, `되돌리기 전 상태는 '${esc(r.kept)}' 버전으로 남았어요.`);
    }
    draw();
  }
  draw();
}

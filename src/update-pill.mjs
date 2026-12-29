// 새 버전 알림 알약 (피그마 348:22692): 사이드바 로고 줄 바로 아래.
// 있음 → [업데이트] 누르면 바로 받기 · 받는 중 → '받는 중 n%' · 준비됨 → [다시 열기]. 접힌 사이드바에서는 파란 동그라미 하나
let state = null;

const LABEL = { available: '업데이트', downloading: '받는 중', ready: '다시 열기' };
const arrow = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3M4 7l4-4 4 4"/></svg>';

export function paintUpdatePill() {
  const head = document.querySelector('#side .rail-head');
  let row = document.getElementById('update-row');
  if (!head || !LABEL[state?.state]) { row?.remove(); return; }
  if (!row) {
    row = document.createElement('div');
    row.id = 'update-row';
    row.className = 'update-row';
  }
  if (row.previousElementSibling !== head) head.after(row);
  const { version } = state;
  const busy = state.state === 'downloading';
  const text = busy ? `받는 중 ${state.percent ?? 0}%` : LABEL[state.state];
  row.innerHTML = `<button type="button" id="update-pill" class="update-pill" data-state="${state.state}" ${busy ? 'disabled' : ''}
      title="${busy ? text : `업데이트 v${version}`}" aria-label="${text} (v${version})">${arrow}<span class="update-label">${text}</span></button>
    <span class="update-ver">v${version}${state.state === 'ready' ? ' 준비됨' : ''}</span>`;
  row.querySelector('button').onclick = async (e) => {
    e.currentTarget.disabled = true;
    try { await (state.state === 'ready' ? window.gyojeom.restartUpdate() : window.gyojeom.installUpdate()); }
    finally { paintUpdatePill(); }
  };
}

window.gyojeom.onUpdateState?.((s) => { state = s; paintUpdatePill(); });
window.gyojeom.updateState?.().then((s) => { if (s) { state = s; paintUpdatePill(); } }).catch(() => {});

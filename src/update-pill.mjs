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

// 묻는 창 (피그마 366:19498): 손 흔드는 캐릭터와 새 버전, 주요 업데이트 내용, 미루면 자동으로 받는 마지막 안내
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 배포 정보의 줄마다 한 항목. 한 줄짜리 글이면 문장마다 나눈다
const noteItems = (notes) => {
  const lines = String(notes ?? '').split('\n').map((l) => l.replace(/^\s*[·•\-*]\s*/, '').trim()).filter(Boolean);
  return lines.length > 1 ? lines : (lines[0] ?? '').split(/(?<=[다요]\.)\s+/).filter(Boolean);
};
function paintAsk() {
  let box = document.getElementById('update-ask');
  const ask = state?.ask;
  if (!ask) { if (box?.open) box.close(); box?.remove(); return; }
  if (box?.dataset.version === ask.version && box.open) return;
  box?.remove();
  box = document.createElement('dialog');
  box.id = 'update-ask';
  box.className = 'update-ask';
  box.dataset.version = ask.version;
  box.setAttribute('aria-labelledby', 'update-ask-title');
  box.innerHTML = `<div class="ua-hero">${typeof appearance === 'undefined' ? '' : appearance.art('hello', 120)}<div>
      <span class="ua-chip">새 버전이 나왔어요</span><h2 id="update-ask-title">교점 ${esc(ask.version)}</h2>
      <p>지금 쓰는 버전 ${esc(ask.current)} · 약 ${esc(ask.mb)}MB</p></div></div>
    <h3>주요 업데이트 내용</h3><ul>${noteItems(ask.notes).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    <p class="ua-warn">${ask.last ? '이번에 미루면 다음 확인 때 자동으로 받아요.' : `${ask.limit}번 미루거나 14일이 지나면 자동으로 받아요.`} (미룬 횟수 ${ask.skips}/${ask.limit})</p>
    <p class="ua-info">작업은 그대로 두고, 다음에 교점을 열 때 새 버전이 적용돼요.</p>
    <div class="ua-btns"><button type="button" data-answer="later">다음에 하기</button><button type="button" data-answer="install" class="ua-primary" autofocus>지금 업데이트</button></div>`;
  const answer = (choice) => { box.close(); window.gyojeom.answerUpdate?.(choice); };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-answer]'); if (b) answer(b.dataset.answer); });
  box.addEventListener('cancel', (e) => { e.preventDefault(); answer('later'); }); // Esc = 다음에 하기 (예전 창과 같다)
  document.body.append(box);
  box.showModal();
}

// 실패 창 (피그마 382:20690): 묻는 창과 같은 틀. 빨간 칩·띠에 멈춘 까닭(받다가 / 설치가), 해 볼 일 두 줄, [닫기] [다시 시도]
const FAIL = {
  download: ['새 버전 파일을 받다가 멈췄어요. 인터넷 연결이 끊긴 것 같아요.', '인터넷 연결을 확인하고 [다시 시도]를 눌러 주세요.', '계속 안 되면 '],
  install: ['파일은 받았는데 설치를 마치지 못했어요.', '저장 공간이 1GB 이상 남았는지 확인하고 [다시 시도]를 눌러 주세요.', '백신 프로그램이 막았다면 '],
};
function paintFail() {
  let box = document.getElementById('update-fail');
  const fail = state?.fail;
  if (!fail) { if (box?.open) box.close(); box?.remove(); return; }
  if (box?.open) return;
  box?.remove();
  const [why, tip, lead] = FAIL[fail.stage] ?? FAIL.download;
  box = document.createElement('dialog');
  box.id = 'update-fail';
  box.className = 'update-ask ua-fail';
  box.dataset.stage = fail.stage;
  box.setAttribute('aria-labelledby', 'update-fail-title');
  box.innerHTML = `<div class="ua-hero">${typeof appearance === 'undefined' ? '' : appearance.art('hello', 120)}<div>
      <span class="ua-chip">업데이트를 마치지 못했어요</span><h2 id="update-fail-title">교점 ${esc(fail.version)}</h2>
      <p>지금 쓰는 버전 ${esc(fail.current)} · 약 ${esc(fail.mb)}MB</p></div></div>
    <p class="ua-warn" role="alert">${why}</p>
    <h3>이렇게 해 보세요</h3><ul><li>${tip}</li><li>${lead}<button type="button" class="ua-link" data-fail="page">다운로드 페이지</button>에서 받아 설치할 수 있어요.</li></ul>
    <p class="ua-info">지금 쓰는 교점 ${esc(fail.current)}와 작업 파일은 그대로예요.</p>
    <div class="ua-btns"><button type="button" data-fail="close">닫기</button><button type="button" data-fail="retry" class="ua-primary" autofocus>다시 시도</button></div>`;
  const close = () => { box.close(); window.gyojeom.answerUpdate?.('close'); };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fail]');
    if (!b) return;
    if (b.dataset.fail === 'page') return void window.gyojeom.openDownloadPage?.();
    close();
    if (b.dataset.fail === 'retry') window.gyojeom.installUpdate();
  });
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc = 닫기
  document.body.append(box);
  box.showModal();
}

const paint = (s) => { state = s; paintUpdatePill(); paintAsk(); paintFail(); };
window.gyojeom.onUpdateState?.(paint);
window.gyojeom.updateState?.().then((s) => { if (s) paint(s); }).catch(() => {});

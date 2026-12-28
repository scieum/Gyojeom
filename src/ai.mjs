// AI 연결 (피그마 '/settings/ai' 5가지: 기본 · 로그인 기다림 · 연결 끊기 확인 · 인터넷 없음 · 한도). decisions 29
const CARDS = [
  { key: 'claude', name: 'Claude', logo: 'brand/claude.png', how: '이 PC의 Claude Code로 연결해요', missing: 'Claude Code가 이 PC에 없어요' },
  { key: 'chatgpt', name: 'ChatGPT', logo: 'brand/chatgpt.png', how: 'ChatGPT 로그인으로 연결해요', missing: 'Codex 프로그램이 이 PC에 없어요' },
];
const MODEL = { '': '기본', sonnet: 'Sonnet', opus: 'Opus', 'gpt-5': 'GPT-5' };

export function openAi({ app, esc, btn, btnGhost, workHeader, banner, confirmBox }) {
  const ai = window.gyojeom.ai;
  const header = workHeader('AI 연결');
  let waiting = null;

  function card(c, s, online) {
    const state = waiting === c.key ? 'waiting' : s.state;
    const [tone, text] = !online ? ['text-[#e03131]', '인터넷 없음'] : {
      on: ['text-[#2f9e44]', '연결됨'], limit: ['text-[#f59f00]', '한도 다 참'], off: ['text-[#707070]', '연결 안 함'], login: ['text-[#f59f00]', '로그인 필요'],
      waiting: ['text-[#707070]', '브라우저에서 로그인을 마쳐 주세요…'], missing: ['text-[#707070]', c.missing],
    }[state];
    const off = online ? '' : 'disabled';
    const act = {
      on: `<select id="ai-model-${c.key}" aria-label="${c.name} 모델" class="h-8 rounded-lg px-2" ${off}>${s.models.map((m) => `<option value="${m}" ${m === s.model ? 'selected' : ''}>${MODEL[m] ?? esc(m)}</option>`).join('')}</select>
        <button type="button" id="ai-off-${c.key}" class="${btnGhost} disabled:opacity-50" ${off}>연결 끊기</button>`,
      off: `<button type="button" id="ai-on-${c.key}" class="${btn}" ${off}>연결</button>`,
      login: `<button type="button" id="ai-login-${c.key}" class="${btn}" ${off}>로그인</button>`,
      waiting: `<button type="button" id="ai-cancel-${c.key}" class="${btnGhost}">취소</button>`,
      missing: `<button type="button" id="ai-install-${c.key}" class="${btnGhost}">설치 방법 보기</button>`,
    }[state === 'limit' ? 'on' : state]; // 한도가 차도 모델·끊기는 그대로
    return `<div id="ai-card-${c.key}" data-state="${online ? state : 'offline'}" class="flex min-h-[248px] flex-col rounded-xl border border-[#e0e0e0] bg-white p-6">
      <img src="${c.logo}" alt="" width="40" height="40"><h2 class="mt-5 text-[17px]!">${c.name}</h2><p class="mt-1 text-[#707070]">${c.how}</p>
      <div class="mt-auto flex items-center gap-2 pt-6"><span class="font-semibold ${tone}"><span aria-hidden="true">● </span>${text}</span>
        <div class="ml-auto flex items-center gap-2">${act}</div></div></div>`;
  }

  async function render() {
    const s = await ai('status');
    if (location.hash !== '#/settings/ai') return;
    if (s.error) { app.innerHTML = `<section>${header}${banner('bad', 'ai-error', esc(s.error))}</section>`; return; }
    app.innerHTML = `<section>${header}<div class="mx-auto max-w-[746px] pt-2">
      ${s.online ? '' : banner('bad', 'ai-offline', '인터넷에 연결되지 않았어요', 'AI 말고 다른 기능은 인터넷 없이 그대로 쓸 수 있어요')}
      ${s.online ? CARDS.filter((c) => s[c.key].state === 'limit').map((c) => banner('warn', `ai-limit-${c.key}`, `${c.name} 구독 사용 한도가 다 찼어요`, '풀리면 다시 쓸 수 있어요 · 돈이 나가는 방식으로 저절로 바꾸지 않아요')).join('') : ''}
      <div class="grid grid-cols-2 gap-4">${CARDS.map((c) => card(c, s[c.key], s.online)).join('')}</div>
      <p id="ai-note" class="mt-4 text-[12px] text-[#707070]">로그인 정보는 저장하지 않고, AI에는 학생 이름·학번을 가린 뒤 보내요.</p></div></section>`;
    for (const c of CARDS) {
      const on = (id, fn) => document.getElementById(`${id}-${c.key}`)?.addEventListener('click', fn);
      on('ai-on', async () => { await ai('set', c.key, { on: true }); render(); check(c.key); });
      on('ai-install', () => ai('install', c.key));
      on('ai-cancel', () => ai('cancel'));
      on('ai-login', async () => { waiting = c.key; render(); try { await ai('login', c.key); } finally { waiting = null; render(); check(c.key); } });
      on('ai-off', async () => {
        if (!(await confirmBox({ id: 'ai-off', title: `${c.name} 연결을 끊을까요?`, ok: '연결 끊기',
          lines: ['교점에서만 끊어요. 다시 쓰려면 이 화면에서 연결을 누르면 돼요.', '교점의 다른 기능은 그대로 쓸 수 있어요.'] }))) return;
        await ai('set', c.key, { on: false }); render();
      });
      document.getElementById(`ai-model-${c.key}`)?.addEventListener('change', (e) => ai('set', c.key, { model: e.target.value }));
    }
  }
  // 연결하면 짧게 한 번 물어서 되는지 보고 사용량을 받는다
  const check = async (key) => { await ai('ping', key); meter(); if (location.hash === '#/settings/ai') render(); };
  render();
}

// 오른쪽 아래 사용량 (사용자 예시: [로고] ▬ 24% 5h ▬ 17% wk). 켜 둔 AI만, AI를 쓸 때마다 새 숫자로
const LOGO = { claude: ['brand/claude.png', 'Claude'], chatgpt: ['brand/chatgpt.png', 'ChatGPT'] };
const WIN = { '5h': '5시간', wk: '주간' };
const clock = (sec) => { const d = new Date(sec * 1000); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}시`; };
export async function meter() {
  const list = await window.gyojeom.ai('usage');
  let box = document.getElementById('ai-meter');
  if (!Array.isArray(list) || !list.length) { box?.remove(); return; }
  if (!box) { box = Object.assign(document.createElement('a'), { id: 'ai-meter', href: '#/settings/ai' }); document.body.append(box); }
  box.className = 'no-print fixed bottom-[14px] right-[18px] z-40 flex h-6 items-center gap-3 rounded-md bg-white/90 px-2 text-[12px] text-[#909090]';
  const parts = list.map((u) => {
    const [src, name] = LOGO[u.key];
    const wins = u.windows.length ? u.windows : [{ win: '', pct: null }];
    const tip = `${name} 구독 사용량${u.limit ? ' · 한도 다 참' : ''} — ${u.windows.map((w) => `${WIN[w.win]} ${w.pct}%${w.resetsAt ? ` (${clock(w.resetsAt)}에 다시 차요)` : ''}`).join(', ') || '아직 몰라요'}${u.at ? ` · ${new Date(u.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })} 기준` : ''}`;
    return `<span class="flex items-center gap-1.5" title="${tip}" aria-label="${tip}"><img src="${src}" alt="" width="14" height="14">${wins.map((w) => {
      const pct = w.pct ?? 0;
      const fill = u.limit || pct >= 100 ? 'bg-[#e03131]' : pct >= 80 ? 'bg-[#f59f00]' : 'bg-[#a0a0a0]';
      return `<span class="relative h-1 w-9 overflow-hidden rounded-full bg-[#e9e9e9]"><span class="absolute inset-y-0 left-0 ${fill}" data-pct="${Math.min(pct, 100)}"></span></span>
        <span><b class="font-semibold text-[#505768]">${w.pct == null ? '–' : `${w.pct}%`}</b> ${w.win}</span>`;
    }).join('')}</span>`;
  });
  box.innerHTML = parts.join('');
  for (const bar of box.querySelectorAll('[data-pct]')) bar.style.width = `${bar.dataset.pct}%`; // 보안 규칙상 style 글은 못 써서 코드로 넣는다
}

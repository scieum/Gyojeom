// AI 연결 (피그마 '/settings/ai' 5가지: 기본 · 로그인 기다림 · 연결 끊기 확인 · 인터넷 없음 · 한도). decisions 29
const CARDS = [
  { key: 'claude', name: 'Claude', logo: 'brand/claude.png', how: '이 PC의 Claude Code로 연결해요', missing: 'Claude Code가 이 PC에 없어요' },
  { key: 'chatgpt', name: 'ChatGPT', logo: 'brand/chatgpt.png', how: 'ChatGPT 로그인으로 연결해요', missing: 'Codex 프로그램이 이 PC에 없어요' },
];
const MODEL = { sonnet: 'Sonnet', opus: 'Opus', 'gpt-6.2-sol': 'GPT-6.2 Sol', 'gpt-6.3-astra': 'GPT-6.3 Astra' };

// 사용량 목록에는 로그인이 풀린 계정도 남을 수 있어 카드와 같은 상태로 판단한다.
let statusRequest = 0;
async function connection(waiting) {
  const request = ++statusRequest;
  const s = await window.gyojeom.ai('status');
  if (request === statusRequest) {
    document.body.classList.toggle('ai-connected', !!s.online && !s.error &&
      CARDS.some(({ key }) => key !== waiting && s[key]?.state === 'on'));
  }
  return s;
}
window.addEventListener('offline', () => {
  ++statusRequest;
  document.body.classList.remove('ai-connected');
});
window.addEventListener('online', () => connection());

export function openAi({ app, esc, btn, btnGhost, workHeader, banner, confirmBox }) {
  const ai = window.gyojeom.ai;
  const header = workHeader('AI 연결');
  let waiting = null;

  function card(c, s, online, resets) {
    const state = waiting === c.key ? 'waiting' : s.state;
    const [tone, text] = !online ? ['text-[#e03131]', '인터넷 없음'] : {
      on: ['text-[#2f9e44]', '연결됨'], limit: ['text-[#f59f00]', `한도 다 참${resets ? ` · ${resets}에 풀려요` : ''}`], off: ['text-[#707070]', '연결 안 함'], login: ['text-[#f59f00]', '로그인 필요'],
      waiting: ['text-[#707070]', '브라우저에서 로그인을 마쳐 주세요…'], missing: ['text-[#707070]', c.missing],
    }[state];
    const off = online ? '' : 'disabled';
    // 인터넷이 없으면 시안처럼 모델 고르기는 숨기고, 누를 수 없는 버튼은 회색으로
    const main = online ? btn : 'inline-flex h-8 items-center rounded-lg bg-[#f3f3f3] px-3 text-[13px] font-semibold text-[#adadad]';
    const act = {
      on: `${online ? `<select id="ai-model-${c.key}" aria-label="${c.name} 모델" class="h-8 rounded-lg px-2">${s.models.map((m) => `<option value="${m}" ${m === s.model ? 'selected' : ''}>${MODEL[m] ?? esc(m)}</option>`).join('')}</select>` : ''}
        <button type="button" id="ai-off-${c.key}" class="${btnGhost} disabled:text-[#adadad]" ${off}>연결 끊기</button>`,
      off: `<button type="button" id="ai-on-${c.key}" class="${main}" ${off}>연결</button>`,
      login: `<button type="button" id="ai-login-${c.key}" class="${main}" ${off}>로그인</button>`,
      waiting: `<button type="button" id="ai-cancel-${c.key}" class="${btnGhost}">취소</button>`,
      missing: `<button type="button" id="ai-install-${c.key}" class="${btnGhost}">설치 방법 보기</button>`,
    }[state === 'limit' ? 'on' : state]; // 한도가 차도 모델·끊기는 그대로
    return `<div id="ai-card-${c.key}" data-state="${online ? state : 'offline'}" class="flex min-h-[248px] flex-col rounded-xl border border-[#e0e0e0] bg-white p-6">
      <img src="${c.logo}" alt="" width="40" height="40"><h2 class="mt-5 text-[17px]!">${c.name}</h2><p class="mt-1 text-[#707070]">${c.how}</p>
      <div class="mt-auto flex items-center gap-2 whitespace-nowrap pt-6"><span class="flex items-center gap-2 font-semibold ${tone}"><span class="h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true"></span>${text}</span>
        <div class="ml-auto flex items-center gap-2">${act}</div></div></div>`;
  }

  async function render() {
    const s = await connection(waiting);
    if (location.hash !== '#/settings/ai') return;
    if (s.error) { app.innerHTML = `<section>${header}${banner('bad', 'ai-error', esc(s.error))}</section>`; return; }
    const resets = CARDS.some((c) => s[c.key]?.state === 'limit') ? await resetTimes() : {};
    if (location.hash !== '#/settings/ai') return;
    app.innerHTML = `<section>${header}<div class="mx-auto max-w-[746px] pt-4">
      ${s.online ? '' : banner('bad', 'ai-offline', '<b class="font-semibold">인터넷에 연결되지 않았어요</b>', 'AI 말고 다른 기능은 인터넷 없이 그대로 쓸 수 있어요')}
      ${s.online ? CARDS.filter((c) => s[c.key].state === 'limit').map((c) => banner('warn', `ai-limit-${c.key}`, `<b class="font-semibold">${c.name} 구독 사용 한도가 다 찼어요</b>`, '풀리면 다시 쓸 수 있어요 · 돈이 나가는 방식으로 저절로 바꾸지 않아요')).join('') : ''}
      <div class="grid grid-cols-2 gap-4">${CARDS.map((c) => card(c, s[c.key], s.online, resets[c.key])).join('')}</div>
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
import {openUsage,pinned} from './usage-detail.mjs';
const LOGO = { claude: ['brand/claude.png', 'Claude'], chatgpt: ['brand/chatgpt.png', 'ChatGPT'] };
const WIN = { '5h': '5시간', wk: '주간' };
const clock = (sec) => { const d = new Date(sec * 1000); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}시`; };
// 한도가 찬 AI가 언제 풀리는지 (피그마 '한도 다 참 · 밤 9시에 풀려요'). 다 찬 창(100%)이 없으면 가장 먼저 풀리는 창
const spoken = (sec) => {
  const d = new Date(sec * 1000); const h = d.getHours(); const now = new Date();
  const day = d.toDateString() === now.toDateString() ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 `;
  return `${day}${h < 6 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : '밤'} ${h % 12 || 12}시`;
};
async function resetTimes() {
  const list = await window.gyojeom.ai('usage');
  return Object.fromEntries((Array.isArray(list) ? list : []).map((u) => {
    const wins = (u.windows ?? []).filter((w) => w.resetsAt * 1000 > Date.now()).sort((a, b) => (b.pct >= 100) - (a.pct >= 100) || a.resetsAt - b.resetsAt);
    return [u.key, wins[0] ? spoken(wins[0].resetsAt) : ''];
  }));
}
// 다른 곳에서 쓴 양까지 맞추려고, 켤 때·창으로 돌아올 때·5분마다 지금 숫자를 새로 받는다 (AI를 부르지 않아 사용량이 줄지 않음)
let lastRefresh = 0;
window.addEventListener('focus', () => meter());
setInterval(() => meter(), 5 * 60 * 1000);
export async function meter({ fresh } = {}) {
  const list = (await window.gyojeom.ai('usage')).map?.((u) => ({ ...u, windows: (u.windows ?? []).map((w) => (w.resetsAt && w.resetsAt * 1000 < Date.now() ? { ...w, pct: null, resetsAt: null } : w)) })) ?? []; // 다시 찬 창의 예전 숫자는 '–'
  let box = document.getElementById('ai-meter');
  const on = Array.isArray(list) && list.length > 0;
  if (location.hash !== '#/settings/ai') {
    if (on) connection();
    else {
      ++statusRequest;
      document.body.classList.remove('ai-connected');
    }
  }
  document.body.classList.toggle('ai-meter-on', on);
  if (!on) { box?.remove(); return; }
  if (!box) { box = Object.assign(document.createElement('button'), { id: 'ai-meter', type:'button' }); document.body.append(box); }
  box.className = 'no-print fixed bottom-[6px] right-[12px] z-40 flex h-6 items-center gap-3 px-2 text-[12px] text-[#909090]';
  box.setAttribute('aria-label','AI 사용량 보기');
  box.setAttribute('aria-haspopup','dialog');
  box.onclick=()=>openUsage(list,LOGO,meter);
  const parts = list.map((u) => {
    const [src, name] = LOGO[u.key];
    const wins = u.windows.filter(w=>pinned(u.key,w.win));
    if(!u.windows.length)wins.push({win:'',pct:null});
    const tip = `${name} 구독 사용량${u.limit ? ' · 한도 다 참' : ''} — ${u.windows.map((w) => `${WIN[w.win]||String(w.win).replace(/[^가-힣\w .·-]/g,"")} ${w.pct ?? '–'}%${w.resetsAt ? ` (${clock(w.resetsAt)}에 다시 차요)` : ''}`).join(', ') || '아직 몰라요'}${u.at ? ` · ${new Date(u.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })} 기준` : ''}`;
    return `<span class="flex items-center gap-1.5" title="${tip}" aria-label="${tip}"><img src="${src}" alt="" width="14" height="14">${wins.map((w) => {
      const pct = w.pct ?? 0;
      const fill = u.limit || pct >= 100 ? 'bg-[#e03131]' : pct >= 80 ? 'bg-[#f59f00]' : 'bg-[#a0a0a0]';
      return `<span class="relative h-1 w-9 overflow-hidden rounded-full bg-[#e9e9e9]"><span class="absolute inset-y-0 left-0 ${fill}" data-pct="${Math.min(pct, 100)}"></span></span>
        <span><b class="font-semibold text-[#505768]">${w.pct == null ? '–' : `${w.pct}%`}</b> ${String(w.win).replace(/[^가-힣\w .·-]/g,"")}</span>`;
    }).join('')}${u.credits!=null&&pinned(u.key,'credits')?'<b>'+Number(u.credits)+' 크레딧</b>':''}</span>`;
  });
  box.innerHTML = parts.join('');
  for (const bar of box.querySelectorAll('[data-pct]')) bar.style.width = `${bar.dataset.pct}%`; // 보안 규칙상 style 글은 못 써서 코드로 넣는다
  if (fresh || Date.now() - lastRefresh < 60 * 1000) return;
  lastRefresh = Date.now();
  try { await window.gyojeom.ai('refresh'); } catch { return; } // 못 받으면 지금 숫자 그대로
  meter({ fresh: true });
}

// ── AI 기능 공통 (피그마 'AI 기능 (12-29)', 12-29 승인) ──
const NAMES = { claude: 'Claude', chatgpt: 'ChatGPT' };
// 답할 AI: 켜 둔 것 중 한도가 안 찬 것을 Claude → ChatGPT 순서로 (lib/ai.js ask와 같은 순서)
async function who() {
  const list = await window.gyojeom.ai('usage');
  return Array.isArray(list) && list.length ? (list.find((u) => !u.limit) ?? list[0]).key : null;
}
export const aiLink = (id) => `<a href="#/settings/ai" id="${id}" class="text-[13px] font-semibold text-[#4c6ef5]">AI 연결하기 →</a>`;
const modelName = (m) => (m ? ` · ${MODEL[m] ?? m}` : '');
export const answeredBy = (a) => `${NAMES[a.key]}${modelName(a.model)}으로 답했어요`;

// 2번 시안: 보내기 전에 보낼 글을 그대로 보여 준다. 보내면 true
export function sendBox({ key, purpose, text, count, note = '', esc, btn, btnGhost }) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.innerHTML = `<div id="ai-send-dialog" role="dialog" aria-modal="true" aria-labelledby="ai-send-title" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <div class="w-[480px] rounded-xl border border-[#e0e0e0] bg-white p-6 shadow-xl"><h2 id="ai-send-title" class="mb-2 text-[18px]! font-bold">AI에 이렇게 보내요</h2>
        <p class="mb-3 text-[#505768]">아래 내용만 ${NAMES[key]}에 보내요. ${esc(purpose)}</p>
        <pre id="ai-send-text" tabindex="0" class="max-h-[200px] overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#f3f3f3] px-4 py-3 font-[inherit] text-[12px] leading-[22px] text-[#141414] [&::-webkit-scrollbar]:w-3 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-4 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-[#f3f3f3] [&::-webkit-scrollbar-thumb]:bg-[#adadad]">${esc(text)}</pre>
        <p class="mt-2 text-[12px] text-[#707070]">${esc(count)}</p>${note ? `<p class="mt-2 rounded-lg bg-[#fff8e6] px-3 py-2 text-[13px]"><b class="text-[#f59f00]">●</b> ${esc(note)}</p>` : ''}
        <p class="mt-3 flex items-center gap-2 rounded-lg bg-[#ebfbee] px-3 py-2 font-semibold text-[#2f9e44]"><span class="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true"></span>학생 이름·학번·성적은 들어 있지 않아요</p>
        <div class="mt-5 flex justify-end gap-2"><button type="button" id="ai-send-cancel" class="${btnGhost}">취소</button><button type="button" id="ai-send-ok" class="${btn}">보내기</button></div></div></div>`;
    const dlg = box.firstElementChild;
    document.body.append(dlg);
    const done = (v) => { dlg.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    dlg.querySelector('#ai-send-cancel').onclick = () => done(false);
    dlg.querySelector('#ai-send-ok').onclick = () => done(true);
    dlg.querySelector('#ai-send-ok').focus();
  });
}

// 보내고 답 받기. 답이 오면 사용량 표시도 새로 그린다
export async function send(text, opts) {
  let res;
  try { res = await window.gyojeom.ai('ask', text, opts); } catch (e) { res = { error: e.message }; }
  meter();
  return res;
}

// AI 답에서 [{ title, why, fix }]만 꺼낸다. 모양이 다르면 null (글 그대로 보여 줌)
export function parseItems(answer) {
  try {
    const list = JSON.parse(String(answer).match(/\[[\s\S]*\]/)?.[0] ?? '');
    if (Array.isArray(list) && list.length && list.every((x) => x && typeof x.title === 'string' && typeof x.why === 'string')) return list;
  } catch { /* 글로 보여 줌 */ }
  return null;
}

// ── 1번 시안: 편제표 점검 + AI로 풀어 보기 ──
const SEM = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2'];
const sems = (s) => s.sems.map((v, i) => (v ? SEM[i] : null)).filter(Boolean).join('·');
export function curriculumText(summary, check) {
  const row = (s) => `${s.category} · ${s.type} · ${s.name} · ${s.credit}학점 · ${sems(s)}${s.note ? ` · ${s.note}` : ''}`;
  const bad = check.filter((i) => i.status === 'fail' || i.status === 'guide');
  const lines = [
    '고등학교 편제표 점검 결과를 교사에게 쉬운 말로 풀고 고칠 방법을 알려 주세요. 2022 개정 교육과정 기준이에요.',
    '답은 JSON 배열로만 주세요: [{"title":"점검 항목 이름","why":"왜 걸렸는지 쉬운 말 2~3문장","fix":"고칠 방법 1~2문장"}]. 말투는 -해요체.',
    `${summary.entryYear}학년도 입학 · ${summary.classes ? `학급 ${summary.classes}개` : '학급 수 모름'} · 학기별 교과 학점 ${summary.totals.join('·')}`,
    ...summary.school.map((s) => `[학교 지정] ${row(s)}`),
    ...summary.groups.map((g) => `[학생 선택] ${g.name} · 택${g.min === g.max ? g.min : `${g.min}~${g.max}`} · ${g.credits}학점 · ${g.subjects.map((s) => s.name).join(', ')}`),
    ...bad.map((i) => `[점검] ${i.status === 'fail' ? '미충족' : '지도 필요'} · ${i.title} · ${i.detail}`),
  ];
  const n = summary.school.length + summary.groups.reduce((a, g) => a + g.subjects.length, 0);
  return { text: lines.join('\n'), count: `과목 ${n}개 · 선택 그룹 ${summary.groups.length}개 · 점검 결과 ${bad.length}개`, bad: bad.length };
}

const answers = new Map(); // 작업 파일마다 마지막 AI 설명 (화면을 다시 그려도 남게)
export async function checkAi({ file, summary, check, esc, btn, btnGhost }) {
  const again = document.getElementById('check-again');
  const { text, count, bad } = curriculumText(summary, check);
  if (!again || !bad || document.querySelector('#check-ai, #check-ai-link')) return; // 모두 충족이면 풀어 볼 것이 없다
  const key = await who();
  if (!key) { again.insertAdjacentHTML('beforebegin', aiLink('check-ai-link')); return; }
  again.insertAdjacentHTML('beforebegin', `<button type="button" id="check-ai" class="${btnGhost}">AI로 풀어 보기</button>`);
  const panel = () => {
    const a = answers.get(file);
    const section = document.querySelector('.gyo-checks');
    if (!a || !section) return;
    let aside = document.getElementById('check-ai-panel');
    if (!aside) { // 시안처럼 점검 목록 오른쪽에 280 폭 칸을 붙인다
      const wrap = document.createElement('div');
      wrap.className = '-mt-4 flex min-h-[calc(100vh-74px)]'; // 시안: AI 설명이 붙으면 점검 목록이 16 위로 (227:15171)
      const left = document.createElement('div');
      left.className = 'min-w-0 flex-1 border-r border-[#e0e0e0] pr-6';
      left.append(...[...section.children].slice(1));
      aside = document.createElement('aside');
      aside.id = 'check-ai-panel';
      // 점검 항목이 많아 길어져도 AI 설명은 화면 높이에 붙어 있게 (시안: 아래에 '…으로 답했어요')
      aside.className = '-mr-6 sticky top-0 flex h-[calc(100vh-65px)] w-[280px] shrink-0 flex-col self-start px-4 pb-4 pt-5 [body.ai-meter-on_&]:h-[calc(100vh-93px)]';
      aside.setAttribute('aria-live', 'polite');
      wrap.append(left, aside);
      section.append(wrap);
    }
    const items = a.answer ? parseItems(a.answer) : null;
    const body = a.wait ? '<p class="text-[#707070]">AI가 읽고 있어요…</p>'
      : a.limit ? `<p class="rounded-lg bg-[#fff8e6] px-3 py-2 text-[13px]"><b class="text-[#f59f00]">●</b> ${NAMES[a.key]} 구독 사용 한도가 다 찼어요. 풀리면 다시 해 주세요.</p>`
      : a.error ? `<p role="alert" class="rounded-lg bg-[#fff0f0] px-3 py-2 text-[13px] text-[#e03131]">${esc(a.error)}</p>`
      : items ? items.map((x) => `<div class="border-t border-[#e0e0e0] py-4"><p class="flex items-center gap-2 font-semibold"><span class="h-2 w-2 shrink-0 rounded-full bg-[#e03131]"></span>${esc(x.title)}</p>
          <p class="mt-2 text-[13px] leading-[21px]">${esc(x.why)}</p>${x.fix ? `<p class="mt-3 text-[12px] text-[#707070]">고칠 방법</p><p class="mt-1 text-[13px] leading-[21px]">${esc(x.fix)}</p>` : ''}</div>`).join('')
      : `<p class="whitespace-pre-wrap border-t border-[#e0e0e0] pt-4 text-[13px] leading-[21px]">${esc(a.answer)}</p>`;
    aside.innerHTML = `<h2 class="text-[17px]!">AI 설명</h2><p class="my-4 rounded-lg bg-[#f3f3f3] px-3 py-2 text-[13px]">AI 제안이에요.<br>고치는 것은 선생님이 정해요</p>
      <div id="check-ai-body" class="min-h-0 flex-1 overflow-y-auto">${body}</div>${a.answer ? `<p class="pt-3 text-[12px] text-[#adadad]">${answeredBy(a)}</p>` : ''}`;
  };
  panel();
  document.getElementById('check-ai').onclick = async () => {
    if (!(await sendBox({ key, purpose: '편제표 점검 결과를 쉬운 말로 풀어 달라고 해요.', text, count, esc, btn, btnGhost }))) return;
    answers.set(file, { key, wait: true });
    panel();
    const res = await send(text);
    answers.set(file, { key: res.key ?? key, ...res });
    panel();
  };
}

// ── 3번 시안: 도움말 + AI에게 묻기 ──
let lastHelp = null; // 주제를 바꿔도 마지막 질문과 답이 남게
export async function helpAsk(body, { esc, btn, btnGhost, context }) {
  const key = await who();
  if (!body.isConnected || body.querySelector('#help-ask')) return;
  const box = document.createElement('div');
  box.id = 'help-ask';
  box.className = 'mt-6 border-t border-[#e0e0e0] pt-6';
  const head = '<p class="mb-3 flex items-baseline gap-2"><b class="text-[15px]">AI에게 묻기</b><span class="text-[12px] text-[#707070]">교점 쓰는 법과 교육과정 총론 규칙을 물어볼 수 있어요</span></p>';
  if (!key) { box.innerHTML = head + aiLink('help-ask-link'); body.append(box); return; }
  const card = () => {
    const a = lastHelp;
    if (!a) return '';
    const text = a.wait ? '<p class="text-[#707070]">AI가 답을 쓰고 있어요…</p>'
      : a.limit ? `<p class="text-[#f59f00]">${NAMES[a.key]} 구독 사용 한도가 다 찼어요. 풀리면 다시 물어봐 주세요.</p>`
      : a.error ? `<p role="alert" class="text-[#e03131]">${esc(a.error)}</p>`
      : `<p class="whitespace-pre-wrap text-[14px] leading-[22px]">${esc(a.answer)}</p><p class="mt-3 text-[12px] text-[#adadad]">AI 답이에요. 학교 규정과 다르면 학교 규정을 따라요 · ${answeredBy(a)}</p>`;
    return `<div id="help-ask-answer" aria-live="polite" class="mt-4 rounded-xl border border-[#e0e0e0] p-4"><p class="mb-2 font-semibold">${esc(a.q)}</p>${text}</div>`;
  };
  const draw = () => {
    box.innerHTML = `${head}<form id="help-ask-form" class="flex gap-2"><input id="help-ask-input" aria-label="AI에게 물을 것" placeholder="궁금한 것을 물어보세요" class="h-9 flex-1" maxlength="300">
      <button type="submit" class="${btn} h-9" ${lastHelp?.wait ? 'disabled' : ''}>묻기</button></form>${card()}`;
    box.querySelector('#help-ask-form').onsubmit = async (e) => {
      e.preventDefault();
      const q = box.querySelector('#help-ask-input').value.trim();
      if (!q) return;
      const text = ['고등학교 교육과정 프로그램 "교점"을 쓰는 교사의 질문이에요. 아래 교점 도움말과, 2022 개정 교육과정 총론에 대해 알고 있는 것을 바탕으로 쉬운 말(-해요체) 3~5문장으로 답해 주세요. 총론 원문은 함께 보내지 않아요. 확실하지 않으면 확실하지 않다고 말해 주세요.',
        '[교점 도움말]', context, '[질문]', q].join('\n');
      if (!(await sendBox({ key, purpose: '교점 도움말과 선생님 질문을 함께 보내요.', text, count: `질문 ${q.length}자 · 교점 도움말`, esc, btn, btnGhost }))) return;
      lastHelp = { key, q, wait: true };
      draw();
      const res = await send(text);
      lastHelp = { key: res.key ?? key, q, ...res };
      if (box.isConnected) draw();
    };
  };
  draw();
  body.append(box);
}

// ── 5번 시안: 타임 추천 + AI 의견 ──
const plansAnswers = new Map(); // 작업 파일·학기·주 교시·기준반 규칙마다
export function plansText(r, weekly, semName) {
  const letter = (i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] ?? i + 1;
  const pick = (x) => {
    let n = 0;
    const blocks = x.groups.map((g, i) => `${r.names[i]}: ${g.blocks.map((b) => `${letter(n++)}${b.width}${b.split ? `(${b.width / 2}+${b.width / 2})` : ''}`).join(' ')}`).join(' / ');
    const gap = x.gap.min === x.gap.max ? `${x.gap.min}교시` : `${x.gap.min}~${x.gap.max}교시, 평균 ${Number(x.gap.avg.toFixed(1))}`;
    return `[${x.rank}안] ${x.method} · ${blocks}${r.students ? ` · 미배정 학생 ${x.students}명` : ''} · 학생 공강 ${gap} · 고정 시간 ${x.periods}교시 · 가장 빠듯한 과목 ${x.tight?.name ?? '없음'} · ${x.reason}`;
  };
  return [
    '고등학교 선택 과목 시간표의 타임(동시에 열리는 수업 묶음) 구성안을 비교했어요. 어느 안이 왜 나은지 교사에게 쉬운 말(-해요체) 3문장으로 알려 주세요. 문장마다 줄을 바꿔 주세요. 고르는 것은 교사가 해요.',
    `${semName} · 주 ${weekly}교시 · 선택 수업에 ${r.budget}교시 · 창체 ${r.cca} · 학교 지정 ${r.required} · 기준반 ${r.classes ?? '모름'}${r.students ? ` · 수강신청 ${r.students}명` : ''}`,
    ...r.picks.map(pick),
  ].join('\n');
}
export async function plansAi({ file, result, r, weekly, base, semName, esc, btn, btnGhost }) {
  const head = document.querySelector('.gyo-title');
  head?.querySelector('#plans-ai-slot')?.remove();
  if (!head || !r.picks?.length || !result.isConnected) return;
  const slot = document.createElement('div');
  slot.id = 'plans-ai-slot';
  slot.className = 'ml-auto flex items-center gap-2';
  const key = await who();
  if (!result.isConnected) return;
  slot.innerHTML = key ? `<button type="button" id="plans-ai" class="${btnGhost}">AI 의견 보기</button>` : aiLink('plans-ai-link');
  head.append(slot);
  if (!key) return;
  const id = `${file}|${r.sem}|${weekly}|${base}`;
  const text = plansText(r, weekly, semName);
  const grid = result.querySelector('.plan-card')?.parentElement;
  const panel = () => {
    const a = plansAnswers.get(id);
    if (!a || !grid?.isConnected) return;
    let box = result.querySelector('#plans-ai-panel');
    if (!box) { box = document.createElement('div'); box.id = 'plans-ai-panel'; box.setAttribute('aria-live', 'polite'); box.className = 'mt-4 rounded-xl border border-[#e0e0e0] p-4'; grid.after(box); } // 피그마 227:16106: 안쪽 16, 글 13
    const body = a.wait ? '<p class="text-[#707070]">AI가 비교하고 있어요…</p>'
      : a.limit ? `<p class="text-[#f59f00]">${NAMES[a.key]} 구독 사용 한도가 다 찼어요. 풀리면 다시 해 주세요.</p>`
      : a.error ? `<p role="alert" class="text-[#e03131]">${esc(a.error)}</p>`
      : String(a.answer).split(/\n+/).filter((l) => l.trim()).map((l) => `<p class="mb-2 text-[13px] leading-5">${esc(l.trim())}</p>`).join('');
    box.innerHTML = `<p class="mb-2 flex items-baseline gap-2"><b class="text-[15px]">AI 의견</b><span class="text-[12px] text-[#707070]">AI 제안이에요. 고르는 것은 선생님이 정해요</span>
        ${a.answer ? `<span class="ml-auto text-[12px] text-[#adadad]">${answeredBy(a)}</span>` : ''}</p>${body}
      ${a.answer ? '<p class="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[#2f9e44]"><span class="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true"></span>학생 이름은 보내지 않고 안마다 숫자만 보냈어요</p>' : ''}`;
  };
  panel();
  slot.querySelector('#plans-ai').onclick = async () => {
    if (!(await sendBox({ key, purpose: '타임 구성안을 비교해 달라고 해요.', text, count: `구성안 ${r.picks.length}개 · ${semName}`, esc, btn, btnGhost }))) return;
    plansAnswers.set(id, { key, wait: true });
    panel();
    const res = await send(text);
    plansAnswers.set(id, { key: res.key ?? key, ...res });
    panel();
  };
}

// ── 4번 시안: 다른 양식 편제표 읽기. 저장 전까지는 초안이고, 노란 칸은 AI가 자신 없거나 교점이 고친 칸 ──
// 읽는 동안 다른 메뉴로 가도 계속 읽는다 (사용자 2026-12-29). 상태는 여기에만 두고 과목표·사이드바가 읽는다 (피그마 261:17219·261:17988·261:18116)
let job = null; // { file, name, key, started, status: 'reading' | 'done' | 'error', d, error }
let sideFile = null;
const ctxOf = new Map(); // 파일별로 마지막 과목표 화면 정보 (다 읽으면 그 화면에 바로 그린다)
const onCurriculum = (file) => location.hash === '#/curriculum' && job?.file === file && document.getElementById('curriculum-ai-wait');

// 사이드바 상자: 읽는 중(막대) / 다 읽음(확인하기) / 못 읽음. 지금 연 작업의 것만 보인다
export function paintSideJob(file = sideFile) {
  sideFile = file;
  const side = document.getElementById('side');
  side?.querySelector('#side-ai-job')?.remove();
  if (!side || !job || job.file !== file || side.hidden) return;
  const text = job.status === 'reading' ? ['AI가 편제표를 읽는 중', '<span class="ai-job-bar"><i class="gyo-progress"></i></span>']
    : job.status === 'done' ? ['편제표를 다 읽었어요', '<span class="text-[12px] text-[#4c6ef5]">확인하기 →</span>']
    : ['편제표를 읽지 못했어요', '<span class="text-[12px] text-[#e03131]">이유 보기 →</span>'];
  const box = document.createElement('a');
  box.href = '#/curriculum'; box.id = 'side-ai-job'; box.className = `ai-job ai-job-${job.status}`;
  box.title = text[0];
  box.innerHTML = `<span class="ai-job-art">${appearance.art('icon', 28)}</span><span class="ai-job-text"><b>${text[0]}</b>${text[1]}</span>`;
  (side.querySelector('#nav-next') ?? side.querySelector('#save-state'))?.before(box);
}

function waitScreen({ app, esc, btnGhost, workHeader, done }) {
  app.innerHTML = `<section class="gyo-full">${workHeader('편제표')}<div id="curriculum-ai-wait" class="ai-wait" aria-live="polite">
    <div class="ai-wait-art">${appearance.art('inspect', 150)}</div>
    <p class="ai-wait-title">AI가 편제표를 읽고 있어요</p>
    <p class="ai-wait-sub">과목이 많으면 1~3분쯤 걸려요. 다른 메뉴로 가도 계속 읽어요.</p>
    <div class="ai-wait-bar"><i class="gyo-progress"></i></div>
    <p class="ai-wait-file">${esc(job.name)} · ${NAMES[job.key]}로 읽는 중 · <span id="ai-wait-time">0:00</span></p>
    <button type="button" id="curriculum-ai-stop" class="${btnGhost}">그만 읽기</button></div></section>`;
  const clock = () => {
    const t = document.getElementById('ai-wait-time');
    if (!t || job?.status !== 'reading') return;
    const sec = Math.floor((Date.now() - job.started) / 1000);
    t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    setTimeout(clock, 1000);
  };
  clock();
  document.getElementById('curriculum-ai-stop').onclick = () => { job = null; paintSideJob(); window.gyojeom.ai('cancel'); done(); };
}

// 과목표에 들어올 때: 읽는 중이면 기다림 화면, 다 읽었으면 초안 확인, 못 읽었으면 이유를 보여 주고 끝낸다. 할 것이 없으면 false
export async function curriculumAiResume(ctx) {
  ctxOf.set(ctx.file, ctx);
  if (!job || job.file !== ctx.file) return false;
  if (job.status === 'reading') { waitScreen(ctx); return true; }
  if (job.status === 'error') { const e = job.error; job = null; paintSideJob(); ctx.done(e); return true; }
  draftScreen(ctx, job.d, job.name);
  return true;
}

export async function curriculumAiRead(ctx) {
  const { file, esc, btn, btnGhost, done } = ctx;
  const cur = window.gyojeom.curriculumAi;
  const key = await who();
  if (!key) { location.hash = '#/settings/ai'; return; }
  const picked = await cur('file');
  if (picked.canceled) return;
  if (picked.error) { done(picked.error); return; }
  if (picked.pdf && !(await window.gyojeom.ai('usage')).some((u) => u.key === 'claude')) { done('PDF는 Claude로만 읽을 수 있어요. Claude를 연결하거나, 편제표를 엑셀(xlsx)로 저장해 올려 주세요.'); return; }
  // PDF는 글로 바꿀 수 없어 파일을 그대로 붙인다 (Claude만, lib/ai.js ask attach)
  const text = `${await cur('prompt', file)}\n${picked.pdf ? '같은 폴더의 편제표.pdf 파일을 읽어서 바꿔 주세요.' : picked.text}`;
  const count = picked.pdf ? `${picked.name} · PDF ${Math.ceil(picked.size / 1024).toLocaleString()}KB를 그대로 붙여요` : `${picked.name} · 글 ${picked.text.length.toLocaleString()}자 · 긴 숫자는 가렸어요`;
  const note = picked.pdf ? 'PDF 안의 내용은 그대로 가요. 학생 정보가 없는 편제표인지 확인해 주세요.' : '';
  const sendKey = picked.pdf ? 'claude' : key;
  if (!(await sendBox({ key: sendKey, purpose: '예전 양식 편제표를 교점 편제표로 바꿔 달라고 해요.', text, count, note, esc, btn, btnGhost }))) return;
  const mine = { file, name: picked.name, key: sendKey, started: Date.now(), status: 'reading' };
  job = mine;
  ctxOf.set(file, ctx);
  waitScreen(ctx);
  paintSideJob();
  const res = await send(text, { pdf: !!picked.pdf });
  if (job !== mine) return; // 그만 읽었거나 새로 읽기 시작함
  let d = null;
  const error = res.limit ? `${NAMES[res.key]} 구독 사용 한도가 다 찼어요. 풀리면 다시 해 주세요.` : res.error
    ?? ((d = await cur('draft', file, res.answer, picked.name)).error || null);
  if (job !== mine) return;
  Object.assign(mine, error ? { status: 'error', error } : { status: 'done', d });
  paintSideJob();
  if (onCurriculum(file)) curriculumAiResume(ctxOf.get(file));
}

function draftScreen({ app, file, esc, btn, btnGhost, workHeader, done }, d, name) {
  const cur = window.gyojeom.curriculumAi;
  const picked = { name };
  const s = d.summary;
  const marks = d.unsure;
  // 과목표와 같은 모양 (피그마 227:15310, 과목표 116:378): 위 칸 · 같은 교과(군)는 첫 줄에만 · 유형 칩 색 · 창체 줄. 노란 칸은 AI가 자신 없는 칸
  const flag = (id, f) => (marks[id]?.includes(f) ? ' ai-unsure bg-[#fff8e6] outline outline-1 -outline-offset-1 outline-[#f59f00]' : '');
  const all = [...s.school, ...s.groups.flatMap((g) => g.subjects)];
  const cells = all.reduce((n, x) => n + (marks[x.id] ?? []).reduce((k, f) => k + (f === 'sems' ? x.sems.filter((v) => v).length || 1 : 1), 0), 0);
  const TYPE_TAG = { 공통: 'bg-[#f3f3f3] text-[#707070]', 일반: 'bg-[#edf2ff] text-[#4c6ef5]', 진로: 'bg-[#ebfbee] text-[#2f9e44]', 융합: 'bg-[#fff8e6] text-[#d97757]' }; // renderer.js 과목표와 같은 색
  const line = 'border-b border-[#f0f0f0]';
  // 숫자 칸은 시안처럼 칸 안쪽 상자로 (40×36)
  const box40 = (id, f, n) => (marks[id]?.includes(f) && n ? `<span class="ai-unsure mx-auto flex h-9 w-10 items-center justify-center rounded-[2px] bg-[#fff8e6] outline outline-1 -outline-offset-1 outline-[#f59f00]">${n}</span>` : n || '');
  const lead = (label, n, key) => `<td rowspan="${n}" id="ai-area-${key}" class="gyo-top border-r border-[#e0e0e0] pl-4 text-[12px] font-semibold leading-[17px]"><div class="gyo-stick">${label}</div></td>`;
  const block = (list, head, semCells) => list.map((x, i) => {
    const first = i === 0 || list[i - 1].category !== x.category;
    let span = 1;
    while (first && list[i + span]?.category === x.category) span++;
    const k = x.type.replace(/과목|선택$/, '');
    return `<tr class="${i === list.length - 1 || list[i + 1].category !== x.category ? 'gyo-last' : ''}">${i ? '' : head}
      ${first ? `<td rowspan="${span}" class="${line} gyo-top whitespace-normal break-keep pl-2 pr-1${flag(x.id, 'category')}"><div class="gyo-stick">${esc(x.category)}</div></td>` : ''}
      <td class="${line}${flag(x.id, 'type')}"><span class="inline-flex h-5 w-[34px] items-center justify-center rounded-lg text-[12px] ${TYPE_TAG[k] ?? 'text-[#707070]'}">${esc(k)}</span></td>
      <td class="${line} pl-2 pr-1 whitespace-normal break-keep${flag(x.id, 'name')}"><div class="flex items-center"><span>${esc(x.name)}${x.note ? ` <span class="text-[12px] text-[#707070]">*${esc(x.note)}</span>` : ''}</span></div></td>
      <td class="${line} text-center tabular-nums">${box40(x.id, 'credit', x.credit)}</td>
      ${semCells ? (i ? '' : semCells(list.length)) : x.sems.map((n) => `<td class="${line} text-center tabular-nums">${box40(x.id, 'sems', n)}</td>`).join('')}<td class="${line}"></td></tr>`;
  }).join('');
  const picks = s.groups.reduce((n, g) => n + g.subjects.length, 0);
  const rows = (s.school.length ? block(s.school, lead('학교 지정', s.school.length, 'school') + `<td rowspan="${s.school.length}"></td>`) : '') +
    s.groups.map((g, gi) => block(g.subjects, (gi ? '' : lead('학생 선택', picks, 'select')) + `<td rowspan="${g.subjects.length}" class="gyo-top pl-2 text-[13px] font-semibold"><div class="gyo-stick">${esc(g.name)}</div></td>`,
      g.sem == null ? null : (n) => SEM.map((_, k) => `<td rowspan="${n}" class="${k === g.sem ? 'bg-[#edf2ff]' : ''} text-center align-middle font-semibold">${k === g.sem ? `택${g.min === g.max ? g.min : `${g.min}~${g.max}`}<div class="tabular-nums">${g.credits}</div>` : ''}</td>`).join(''))).join('');
  const box = (label, w, text, more = '') => `<div class="flex items-center gap-2"><span class="text-[12px] text-[#707070] ${{ 입학년도: 'w-[43px]', 과정: 'w-[22px]', 학급수: 'w-[33px]' }[label]}">${label}</span><span class="gyo-box ${w}">${text}${more}</span></div>`;
  const cca = s.ccaTotals.reduce((a, n) => a + n, 0);
  app.innerHTML = `<section class="gyo-full">${workHeader('편제표', { action: `<button type="button" id="curriculum-ai-discard" class="${btnGhost}">버리기</button><button type="button" id="curriculum-ai-save" class="${btn}">과목표에 저장</button>` })}
    <div class="flex h-16 shrink-0 items-center gap-6 px-4">${box('입학년도', 'w-[140px]', `${s.entryYear}학년도 입학`)}${box('과정', 'w-[156px] justify-between', '<span id="curriculum-ai-course">2022 개정 · 일반</span>', '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#707070" stroke-width="1.5" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg>')}${box('학급수', 'w-12', s.classes ?? '')}
      <div class="ml-auto flex items-center gap-2"><span class="inline-flex h-7 items-center rounded-lg bg-[#f3f3f3] px-2 text-[13px]"><b>학교 지정</b>&nbsp;<span class="text-[#707070]">${s.school.length}</span></span><span class="inline-flex h-7 items-center rounded-lg border border-[#e0e0e0] px-2 text-[13px]">학생 선택&nbsp;<span class="text-[#707070]">${picks}</span></span></div></div>
    <div id="curriculum-ai-banner" class="flex h-[45px] shrink-0 items-center gap-2 border-y border-[#e0e0e0] bg-[#fff8e6] px-4"><span class="flex items-center gap-1.5 text-[12px] text-[#707070]"><span class="size-1.5 rounded-full bg-[#f59f00]" aria-hidden="true"></span>확인 ${cells}칸</span>
      <span class="text-[13px] font-semibold">AI가 읽은 편제표예요. 확인하고 저장해 주세요 · 아직 저장 안 됨</span><span class="ml-auto truncate text-[12px] text-[#707070]">${esc(picked.name)} · 노란 칸은 AI가 자신 없는 칸</span></div>
    ${d.skipped.length ? `<details id="curriculum-ai-skipped" class="border-b border-[#e0e0e0] px-4 py-2 text-[13px]"><summary class="cursor-pointer text-[#e03131]">읽지 못해 뺀 것 ${d.skipped.length}개 — 저장한 뒤 과목표에서 직접 더해 주세요</summary><ul class="list-disc pl-5 pt-1">${d.skipped.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    <div class="min-h-0 flex-1 overflow-y-auto [&::-webkit-scrollbar]:w-0"><table id="curriculum-ai-table" class="gyo-grid w-full table-fixed whitespace-nowrap">
      <colgroup><col class="w-[72px]"><col class="w-[80px]"><col class="w-[88px]"><col class="w-[36px]"><col class="w-[186px]"><col class="w-[48px]">${'<col class="w-[48px]">'.repeat(6)}<col class="w-[12px]"></colgroup>
      <thead><tr><th class="pl-4 text-left">구분</th><th class="pl-2 text-left">그룹</th><th class="pl-2 text-left">교과(군)</th><th class="text-left">유형</th><th class="pl-2 text-left">과목</th><th>학점</th>${SEM.map((n) => `<th>${n}</th>`).join('')}<th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="flex h-10 shrink-0 items-center border-t border-[#e0e0e0] pr-3"><span class="flex-1 pl-4 text-[12px] text-[#707070]">창체 · 학기마다 1~9</span>${s.ccaTotals.map((n) => `<span class="mx-1 flex h-7 w-10 items-center justify-center rounded-lg bg-[#f0f0f0] text-[13px] tabular-nums">${n}</span>`).join('')}</div>
    <div class="flex h-10 shrink-0 items-center border-t border-[#e0e0e0] pr-3 text-[13px] font-bold"><span class="flex-1 pl-4">교과 ${s.total} · 창체 ${cca} · 총 ${s.total + cca}</span>${s.totals.map((n) => `<span class="mx-1 w-10 text-center tabular-nums">${n}</span>`).join('')}</div></section>`;
  window.gyojeom.getSchool().then((r) => { const el = document.getElementById('curriculum-ai-course'); if (el && r?.school?.kind) el.textContent = `2022 개정 · ${r.school.kind.replace(/고$/, '')}`; }); // 과목표 위 칸과 같은 학교 종류
  const finish = (err) => { job = null; paintSideJob(); done(err); };
  document.getElementById('curriculum-ai-discard').onclick = async () => { await cur('discard', file); finish(); };
  document.getElementById('curriculum-ai-save').onclick = async (e) => {
    e.target.disabled = true;
    const r = await cur('save', file);
    if (r.canceled) { e.target.disabled = false; return; }
    finish(r.error);
  };
}

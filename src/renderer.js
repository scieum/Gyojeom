// 화면 주소: #/ 시작, #/work/new 새 작업, #/work 작업 화면 (docs/slices.md S1)
const app = document.getElementById('app');
let current = null; // 지금 열린 작업 { filePath, title, work }

// Tailwind가 찾을 수 있게 클래스 이름을 그대로 적어 둔다.
const GRID_COLS = [null, 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4', 'grid-cols-5', 'grid-cols-6', 'grid-cols-7', 'grid-cols-8', 'grid-cols-9', 'grid-cols-10', 'grid-cols-11', 'grid-cols-12'];
const btn = 'inline-flex h-8 items-center rounded-lg bg-[#4c6ef5] px-3 text-[13px] font-semibold text-white hover:bg-[#3b5bdb] disabled:opacity-50'; // S19: 2차 시안 주요 버튼
const btnGhost = 'inline-flex h-8 items-center rounded-lg border border-[#e0e0e0] bg-white px-3 text-[13px] font-semibold hover:bg-[#f3f3f3]';
// 빈 화면 (피그마 '빈 화면과 고사실 정리' 348:21774): 움직이는 캐릭터 · 제목 · 설명 · 바로 가는 버튼. 모양은 brand/appearance.css .gyo-empty
const emptyState = (id, title, sub, links = [], pose = 'inspect') => `<div id="${id}" class="gyo-empty">${appearance.art(pose, 120)}<h2>${title}</h2><p>${sub}</p>${links.length ? `<div class="gyo-empty-act">${links.map(([href, label], i) => `<a href="${href}" class="${i ? btnGhost : btn}">${label}</a>`).join('')}</div>` : ''}</div>`;

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function readFailed(result) {
  if (!result.error) return false;
  app.replaceChildren(el(`<section class="gyo-panel">
    <h2 class="font-semibold">자료를 불러오지 못했어요</h2>
    <p role="alert" class="my-3">${esc(result.error)}</p>
    <button id="read-retry" class="${btn}">다시 읽기</button>
    <a href="#/" class="${btnGhost}">처음으로</a>
  </section>`));
  document.getElementById('read-retry').onclick = route;
  return true;
}

function showErrors(button, id, errors) {
  if (!button.isConnected) return;
  document.getElementById(id)?.remove();
  const list = el(`<ul id="${id}" tabindex="-1" role="alert" class="list-disc">${errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`);
  button.before(list);
  list.focus();
  list.scrollIntoView({ block: 'nearest' });
}

async function checkUpdate(event) {
  const button=event.currentTarget;
  button.disabled=true;
  button.textContent='확인 중…';
  try { await window.gyojeom.checkUpdate(); }
  finally { button.disabled=false; button.textContent='업데이트 확인'; }
}

// D2 처음 화면 (피그마 '/ (최근 작업)', '/ (빈 화면)', '/ (작업 파일 열기 실패)'): 입학년도별로 묶은 최근 작업
const folderIcon = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true" class="text-[#707070]"><path d="M2 4.5Q2 3 3.5 3H6l1.5 1.5h5Q14 4.5 14 6v6q0 1.5-1.5 1.5h-9Q2 13.5 2 12z"/></svg>';
async function pickAndOpen() {
  const res = await window.gyojeom.pickWork();
  if (!res.canceled) openWork(res.filePath);
}
async function showHome(error, badPath) {
  if (!(await window.gyojeom.getSchool()).school) { location.hash = '#/settings/school'; return; }
  app.replaceChildren(el(`
    <section>
      <div class="gyo-title"><h1>최근 작업</h1><div class="ml-auto flex items-center gap-2">
        <button type="button" id="check-update" class="${btnGhost}">업데이트 확인</button>
        <button type="button" id="open-other" class="${btnGhost}">다른 작업 파일 열기</button>
        <a href="#/work/new" id="new-work" class="${btn}">새 작업 만들기</a></div></div>
      <div class="mx-auto flex max-w-[746px] justify-end gap-2 pt-3">
        <button type="button" class="tr-trigger" data-manual aria-haspopup="dialog">매뉴얼 보기</button>
        <button type="button" class="tr-trigger" data-transfer>백업과 자료 공유</button></div>
      <div id="recent" class="mx-auto max-w-[746px] pt-4">불러오는 중…</div>
    </section>`));
  document.getElementById('open-other').addEventListener('click', pickAndOpen);
  document.getElementById('check-update').onclick = checkUpdate;
  if (document.getElementById('profile-open')) ui.home();
  const box = document.getElementById('recent');
  const year = pickedYear();
  const [home, deletion] = await Promise.all([window.gyojeom.homeFiles(year), import('./home-delete.mjs')]);
  if (!box?.isConnected) return;
  const list = home.list ?? home;
  // 이번 학년도 1·2·3학년 작업은 늘 위에 보인다. 누르면 열고, 없으면 바로 만든다 (폴더를 묻지 않음)
  const has = (g) => (list.error ? [] : list).find((x) => !x.error && Number(x.work.school_year) === year && Number(x.work.grade) === g);
  const yearBtn = (id, label, d) => `<button type="button" id="${id}" data-d="${d}" aria-label="${label}" class="year-step flex h-7 w-7 items-center justify-center rounded-lg text-[#707070] hover:bg-[#f3f3f3]">${d < 0 ? '‹' : '›'}</button>`;
  const quick = `<div class="mb-2 flex items-center gap-1"><h2 id="quick-year">${year}학년도 작업</h2>${yearBtn('year-prev', '이전 학년도', -1)}${yearBtn('year-next', '다음 학년도', 1)}</div><div id="quick-works" class="mb-8 grid grid-cols-3 gap-3">${[1, 2, 3].map((g) => `<button type="button" class="quick-work rounded-xl border border-[#e0e0e0] bg-white px-4 py-4 text-left hover:bg-[#f9f9f9]" data-grade="${g}">
      <span class="block text-[15px] font-semibold">${g}학년</span><span class="block whitespace-nowrap text-xs text-[#707070]">${year - g + 1}학년도 입학 · ${has(g) ? '열기 →' : '새로 시작 →'}</span></button>`).join('')}</div>
    <h2 class="mb-2">편제표</h2><div id="quick-curricula" class="mb-8 grid grid-cols-3 gap-3">${[1, 2, 3].map((g) => `<button type="button" class="quick-curriculum rounded-xl border border-[#e0e0e0] bg-white px-4 py-4 text-left hover:bg-[#f9f9f9]" data-grade="${g}">
      <span class="block whitespace-nowrap text-[15px] font-semibold">${year - g + 1}학년도 입학</span><span class="block whitespace-nowrap text-xs text-[#707070]">편제표 만들기·고치기 →</span></button>`).join('')}</div>`;
  // 편제표는 입학년도마다 하나라 그 입학년도의 이번 학년도 작업을 열고(없으면 만들고) 편제표 화면으로 간다
  const start = async (g, hash) => {
    const x = has(g);
    if (x) return openWork(x.filePath, hash);
    const res = await window.gyojeom.createWork({ schoolYear: String(year), grade: String(g) });
    if (res.error) showHome(res.error); else { current = res; location.hash = hash; }
  };
  const bindQuick = () => {
    deletion.bind(box, home, has, (file) => {
      if (current?.filePath === file) current = null;
      showHome();
    });
    box.querySelectorAll('.year-step').forEach((b) => b.addEventListener('click', () => { schoolYearPick = year + Number(b.dataset.d); showHome(); }));
    box.querySelectorAll('.quick-work').forEach((b) => b.addEventListener('click', () => start(Number(b.dataset.grade), '#/work')));
    box.querySelectorAll('.quick-curriculum').forEach((b) => b.addEventListener('click', () => start(Number(b.dataset.grade), '#/curriculum')));
  };
  // 피그마 '/ (작업 파일 열기 실패)': 파일 이름 · 까닭, 오른쪽 '백업에서 불러오기'(백업과 자료 공유 창을 연다)
  const why = (e) => (/^파일 내용을 읽을 수 없어요/.test(e) ? '파일이 깨졌거나 교점 작업 파일이 아니에요' : e);
  const badName = badPath?.split(/[\\/]/).pop();
  const alert = error || list.error ? `<div id="open-error" role="alert" class="gyo-banner flex items-center gap-3 bg-[#fff0f0]">
      <span class="h-2 w-2 shrink-0 rounded-full bg-[#e03131]" aria-hidden="true"></span><div class="min-w-0 flex-1"><p class="font-semibold">작업 파일을 열지 못했어요</p><p class="text-xs text-[#707070]">${esc(badName ? `${badName} · ${why(error)}` : why(error || list.error))}</p></div>
      <button type="button" class="${btnGhost}" data-transfer>백업에서 불러오기</button></div>` : '';
  if (list.error) { box.innerHTML = alert + quick; bindQuick(); return; }
  if (list.length === 0) {
    box.innerHTML = `${alert}${quick}<div class="gyo-welcome">${appearance.art('hello', 144)}
      <strong id="recent-empty">아직 작업이 없어요</strong>
      <p>입학년도와 학년을 고르면 작업이 하나 생겨요.</p>
      <div class="flex gap-2"><a href="#/work/new" class="${btn}">새 작업 만들기</a><button type="button" id="open-other-empty" class="${btnGhost}">다른 작업 파일 열기</button></div></div>`;
    document.getElementById('open-other-empty').addEventListener('click', pickAndOpen);
    bindQuick();
    ui.welcome(box);
    return;
  }
  const entryOf = (x) => Number(x.work.school_year) - Number(x.work.grade) + 1;
  const when = (iso) => { if (!iso) return ''; const t = new Date(iso); return `${t.getMonth() + 1}월 ${t.getDate()}일 고침`; };
  const groups = new Map();
  // 열 수 없는 파일도 이름(2027학년도_2학년)으로 학년을 알면 그 입학년도 묶음 안에 회색으로 둔다 (피그마)
  const named = (y) => { const m = /(\d{4})학년도_(\d)학년/.exec(y.title); return m ? { ...y, work: { school_year: m[1], grade: m[2] } } : y; };
  const items = list.map((y) => (y.error ? named(y) : y));
  for (const x of items.filter((y) => y.work).sort((a, b) => entryOf(b) - entryOf(a) || Number(b.work.grade) - Number(a.work.grade))) {
    if (!groups.has(entryOf(x))) groups.set(entryOf(x), []);
    groups.get(entryOf(x)).push(x);
  }
  const bad = items.filter((y) => !y.work);
  // L7 (decisions 12 나중, 피그마 299:18019): 학년도(3월~다음 해 2월)가 끝난 작업은 지우라고 알린다. 교점은 저절로 지우지 않는다
  const ended = (x) => !x.error && new Date() >= new Date(Number(x.work.school_year) + 1, 2, 1);
  const ENDED_OK = 'gyojeom-ended-ok';
  const seen = (() => { try { return JSON.parse(localStorage.getItem(ENDED_OK)) ?? []; } catch { return []; } })();
  const waiting = items.filter((x) => x.work && ended(x) && !seen.includes(x.filePath));
  const endedNote = waiting.length ? banner('warn', 'ended-works', `<b>학년도가 끝난 작업이 ${waiting.length}개 있어요</b>`, '학생 이름·성적이 든 파일이에요. 더 쓰지 않으면 백업한 뒤 파일을 지워 주세요. 교점은 저절로 지우지 않아요.',
    `<button type="button" id="ended-show" class="${btnGhost}">파일 위치 열기</button><button type="button" id="ended-ok" class="ml-1 font-semibold text-[#707070]">알았어요</button>`) : '';
  const row = (x) => `<button type="button" class="recent-row flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-[#f9f9f9]" data-path="${esc(x.filePath)}" title="${esc(x.filePath)}">
      ${folderIcon}${x.error ? `<b class="text-[15px] text-[#adadad]">${esc(x.work ? `${x.work.grade}학년` : x.title)}</b>${x.work ? `<span class="text-[#707070]">${esc(x.work.school_year)}학년도</span>` : ''}<span class="ml-auto text-xs text-[#e03131]">열 수 없음</span>`
        : `<b class="text-[15px]">${esc(x.work.grade)}학년</b><span class="text-[#707070]">${esc(x.work.school_year)}학년도</span>${ended(x) ? '<span class="ml-auto text-xs font-semibold text-[#f59f00]">학년도 끝남</span>' : ''}<span class="${ended(x) ? '' : 'ml-auto '}text-xs text-[#707070]">${when(x.modified)}</span>`}
      <span class="text-[#707070]" aria-hidden="true">→</span></button>`;
  const card = (title, items) => `<h2 class="mb-2 mt-6 first:mt-0">${title}</h2><div class="divide-y divide-[#e0e0e0] overflow-hidden rounded-xl border border-[#e0e0e0]">${items.map(row).join('')}</div>`;
  box.innerHTML = `${alert}${endedNote}${quick}<div id="recent-list">${[...groups].map(([entry, items]) => card(`${entry}학년도 입학`, items)).join('')}${bad.length ? card('열 수 없는 파일', bad) : ''}</div>`;
  box.querySelectorAll('.recent-row').forEach((b) => b.addEventListener('click', () => openWork(b.dataset.path)));
  document.getElementById('ended-show')?.addEventListener('click', async () => { const r = await window.gyojeom.later('show-file', waiting[0].filePath); if (r.error) ui.saved(r.error); });
  document.getElementById('ended-ok')?.addEventListener('click', () => { localStorage.setItem(ENDED_OK, JSON.stringify([...seen, ...waiting.map((x) => x.filePath)])); document.getElementById('ended-works').remove(); });
  bindQuick();
}
const nextSchoolYear = () => { const now = new Date(); return now.getFullYear() + (now.getMonth() >= 7 ? 1 : 0); }; // 8월부터는 다음 학년도를 준비
// 고른 학년도: 처음 화면(◀ ▶)과 새 작업 화면이 같이 쓴다. 학년도를 바꾸면 1·2·3학년 입학년도가 따라 바뀐다
let schoolYearPick = null;
const pickedYear = () => schoolYearPick ?? nextSchoolYear();

// D2 새 작업 (피그마 '/work/new'): 학년도 카드 3개 + 학년 카드 3개(입학년도 자동) → 만들어질 작업 → 만들기 (문서\Gyojeom에 저장)
async function showNew() {
  if (!(await window.gyojeom.getSchool()).school) { location.hash = '#/settings/school'; return; }
  let year = pickedYear(); // 학년도를 고르면 학년마다 입학년도가 따라 바뀐다 (사용자 결정)
  let grade = 2;
  app.replaceChildren(el(`<section>
    <div class="gyo-title"><h1>새 작업 만들기</h1></div>
    <form id="new-form" class="mx-auto flex min-h-[606px] max-w-[746px] flex-col pt-4"><div id="new-body"></div>
      <p id="form-error" class="mt-3 text-[#e03131]" role="alert"></p>
      <div class="mt-auto flex justify-end pt-6"><p class="mr-auto self-start text-xs font-semibold text-[#707070]">작업 파일은 문서 폴더의 Gyojeom 폴더에 저장돼요. 같은 작업이 있으면 그 작업을 열어요.</p><button type="submit" id="create" class="${btn}">만들기</button></div></form></section>`));
  // 피그마 '/work/new': 학년도 카드 높이 54, 학년 카드 74, 고른 카드 제목 15 굵게
  const card = (cls, data, on, title, sub = '') => `<button type="button" class="${cls} flex flex-col justify-center rounded-lg border px-4 text-left ${sub ? 'h-[74px]' : 'h-[54px]'} ${on ? 'border-[#4c6ef5] bg-[#edf2ff]' : 'border-[#e0e0e0] bg-white hover:bg-[#f9f9f9]'}" data-v="${data}" aria-pressed="${on}">
      <span class="block ${on ? 'text-[15px] font-semibold' : 'text-[14px]'}">${title}</span>${sub ? `<span class="mt-1 block text-xs font-normal text-[#707070]">${sub}</span>` : ''}</button>`;
  const paint = () => {
    const base = pickedYear();
    const years = [base - 1, base, base + 1];
    document.getElementById('new-body').innerHTML = `
      <h2 class="mb-2">학년도</h2>
      <div class="grid grid-cols-3 gap-3">${years.map((y) => card('year-card', y, y === year, `${y}학년도`)).join('')}</div>
      <label class="mt-2 flex items-center gap-2 text-sm text-[#707070]">다른 학년도<input id="year-other" class="block w-28" inputmode="numeric" value="${years.includes(year) ? '' : year}" placeholder="예: ${base - 2}"></label>
      <h2 class="mb-2 mt-6">학년</h2>
      <div class="grid grid-cols-3 gap-3">${[1, 2, 3].map((g) => card('grade-card', g, g === grade, `${g}학년`, `${year - g + 1}학년도 입학`)).join('')}</div>
      <div id="new-summary" class="mt-6 rounded-xl bg-[#f3f3f3] p-4"><p class="text-xs text-[#707070]">만들어질 작업</p>
        <p class="mt-1 text-[15px] font-bold">${year - grade + 1}학년도 입학 · ${grade}학년 (${year}학년도)</p></div>`;
    document.querySelectorAll('.year-card').forEach((b) => b.addEventListener('click', () => { year = Number(b.dataset.v); paint(); }));
    document.querySelectorAll('.grade-card').forEach((b) => b.addEventListener('click', () => { grade = Number(b.dataset.v); paint(); }));
    document.getElementById('year-other').addEventListener('change', (e) => { const v = Number(e.target.value); if (v) { year = v; paint(); } });
  };
  paint();
  document.getElementById('new-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const other = Number(document.getElementById('year-other').value);
    if (other) year = other;
    const err = document.getElementById('form-error');
    err.textContent = '';
    const res = await window.gyojeom.createWork({ schoolYear: String(year), grade: String(grade) });
    if (res.error) err.textContent = res.error;
    else if (!res.canceled) { schoolYearPick = year; current = res; location.hash = '#/work'; }
  });
}

// D2 처음 화면 사이드바 (피그마): 새 작업 · 작업 열기 | 학교 정보 · AI 연결 · 프로필, 아래 '학생 자료는 이 PC에만 있어요'
function renderHomeSide(side, hash) {
  const it = (href, id, icon, name) => `<a href="${href}" id="${id}" ${hash === href ? 'aria-current="page"' : ''} class="flex h-8 items-center rounded-lg px-2 ${hash === href ? 'bg-white font-semibold' : 'hover:bg-white/60'}"><span class="gyo-nav-label">${navIcon(icon)}${name}</span></a>`;
  side.innerHTML = `
    <div class="rail-head"><a href="#/" title="처음으로"><span class="gyo-logo">${appearance.art('icon', 32)}<img src="brand/logo.svg" alt="Gyojeom" width="150" height="32"></span></a>
      <button id="side-toggle" aria-controls="side"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4 4 8l4 4M13 4 9 8l4 4"/></svg></button></div>
    <span class="h-[7px] shrink-0" aria-hidden="true"></span>${it('#/work/new', 'side-new', 'plus', '새 작업')}
    <button type="button" id="side-open" class="flex h-8 items-center rounded-lg px-2 text-left hover:bg-white/60"><span class="gyo-nav-label">${navIcon('folder')}작업 열기</span></button>
    <hr class="my-2 border-[#e0e0e0]">
    ${it('#/settings/school', 'side-school', 'school', '학교 정보')}
    ${it('#/settings/ai', 'side-ai', 'ai', 'AI 연결')}
    ${it('#/settings/profile', 'profile-open', 'profile', '프로필')}
    ${it('#/settings/help', 'side-help', 'help', '도움말')}
    ${it('#/settings/contact', 'side-contact', 'contact', '문의')}
    <p id="side-note" class="mt-auto px-2 pb-1 text-[12px] text-gray-600">학생 자료는 이 PC에만 있어요</p>`;
  document.getElementById('side-open').addEventListener('click', pickAndOpen);
  ui.sidebar();
  import('./update-pill.mjs').then((m) => m.paintUpdatePill()); // 새 버전 알림 알약
  side.hidden = false;
}

// S14: 주제별 메뉴 (decisions 17, design.md 공통 화면 틀). 번호·자물쇠 없이 아무 메뉴나 바로 연다.
const MENU = [
  { key: 'curriculum', name: '편제표', tabs: [['#/curriculum', '과목표'], ['#/curriculum/groups', '선택 그룹'], ['#/curriculum/standards', '학점 기준'], ['#/curriculum/check', '점검'], ['#/curriculum/view', '보기'], ['#/curriculum/year', '학년도 보기'], ['#/curriculum/plans', '타임 추천']] },
  { key: 'students', name: '학생 자료', tabs: [['#/work/upload/enroll', '수강신청 결과'], ['#/work/upload/joint', '공동교육과정'], ['#/work/incoming', '전입생 관리'], ['#/work/credits', '학생별 이수학점']] },
  { key: 'promote', name: '진급반', href: '#/promote', tabs: [['#/promote/scores', '성적'], ['#/promote/subjects', '반영 과목'], ['#/promote/rank', '순위'], ['#/promote/rules', '조건'], ['#/promote', '반 배정'], ['#/promote/export', '진급자료']] },
  // 사용자 결정 2026-12-30: 학생 배정은 진급반까지 끝낸 뒤 '진급 적용'에서 (피그마 509:22679)
  { key: 'assign', name: '진급 적용', tabs: [['#/work/assign', '학생 배정'], ['#/work/unassigned', '미배정'], ['#/work/headcount', '인원표'], ['#/work/confirm', '확정']] },
  { key: 'sections', name: '이동반 편성', tabs: [['#/work/sections', '분반 수'], ['#/work/blocks', '시간 묶음']] },
  { key: 'timetable', name: '시간표', tabs: [['#/timetable', '교과 담당'], ['#/timetable/teachers', '교사·시수'], ['#/timetable/rules', '조건'], ['#/timetable/classes', '학급별'], ['#/timetable/teacher', '교사별'], ['#/timetable/student', '학생별'], ['#/timetable/rooms', '교실별']] },
  { key: 'exam', name: '고사', tabs: [['#/exam', '기간'], ['#/exam/rooms', '고사실'], ['#/exam/schedule', '시간표'], ['#/exam/assign', '고사실 배정'], ['#/exam/roster', '출석부']] },
  { key: 'textbooks', name: '교과서', tabs: [['#/work/textbooks', '수령 안내'], ['#/work/textbooks/list', '수령 목록'], ['#/work/textbooks/student','학생별'], ['#/work/textbooks/changed', '주문 뒤 바뀐 학생']] },
  { key:'operations',name:'운영 관리',href:'#/work/ops/0' },
  { key: 'export', name: '내보내기', href: '#/work/export' },
];
const MORE = [{ key: 'versions', name: '버전', href: '#/work/versions' }, { key: 'backup', name: '백업', href: '#/work/backup' }, { key: 'ai', name: 'AI 연결', href: '#/settings/ai' }, { key: 'profile', name: '프로필', href: '#/settings/profile' }, { key: 'contact', name: '문의', href: '#/settings/contact' }];
const SOON = Object.fromEntries([...MENU, ...MORE].filter((m) => m.href && !['#/work/export', '#/work/ops/0', '#/settings/profile'].includes(m.href)).map((m) => [m.href, m.name]));
const menuOf = (hash) => [...MENU, ...MORE].find((m) => m.href === hash || m.tabs?.some(([h]) => h === hash));
const flowMenu=MENU.find(m=>m.key==='sections');
// 사용자 결정 2026-12-31: 편성 작업표를 없애고 맨 처음 시간 묶음 화면(실제 편성)이 메인 (피그마 656:25691). 예전 #/work/flow는 시간 묶음으로 보낸다
const semesterTabs=[['#/work/sections','편성 조건'],['#/work/blocks','시간 묶음'],['#/work/semester-hours','시수표'],['#/work/semester-confirm','확정']];
flowMenu.tabs=semesterTabs;
const applyMenu=MENU.find(m=>m.key==='assign')||flowMenu;
if(applyMenu===flowMenu)flowMenu.href='#/work/sections';

// 권장 순서에서 아직 안 한 첫 일. 막지 않고 안내만 한다.
function nextStep(d) {
  const miss = d.promote.enrollOnly.length + d.promote.promoteOnly.length;
  if (d.enroll.students === 0) return ['수강신청 결과 올리기', '#/work/upload/enroll'];
  if (!d.sections.subjects.some(x=>x.sections) || d.sections.subjects.some(x=>x.count&&!x.sections)) return ['분반 수 넣기', '#/work/sections'];
  if (d.hasDraft&&!d.draftSealed) return ['두 학기 편성안 확인','#/work/semester-confirm'];
  if (!d.blocks.placed) return ['시간 묶음 편성하기', '#/work/blocks'];
  if (!d.assign.done) return ['학생 배정', '#/work/assign'];
  if (d.assign.unassigned) return [`미배정 ${d.assign.unassigned}명 배정`, '#/work/unassigned'];
  if (!d.promote.file) return ['진급반 자료 올리기', '#/work/upload/promote'];
  if (miss) return [`진급반 짝 안 맞음 ${miss}명 확인`, '#/work/upload/promote'];
  if (!d.work.confirmed_at) return ['편성안 확정', '#/work/confirm'];
  if (d.work.neis_export?.stale && d.work.confirmed_at) return ['변경 자료 확인', '#/work/ops/1'];
  if (d.work.neis_export?.files?.length && d.work.neis_export.done.length < d.work.neis_export.files.length) return ['나이스에 올리기', '#/work/export'];
  return ['자료 내보내기', '#/work/export'];
}

// 메뉴 맨 아래 저장 상태. 자동 버전을 남기지 못했으면(lib/work.js versionWarning) 백업 화면을 열 때까지 알린다
function saveState(d) {
  const key = 'gyojeom.versionSeen.' + current.filePath, warn = d.work.versionWarning;
  let seen = null;
  try { if (warn && location.hash === '#/work/backup') localStorage.setItem(key, warn); seen = localStorage.getItem(key); } catch { /* 저장소를 못 쓰면 계속 알린다 */ }
  if (warn && seen !== warn) return `<a id="save-state" href="#/work/backup" class="mt-1 flex h-[25px] shrink-0 items-center gap-1 px-2 text-[12px] text-[#b54708]" title="작업은 저장됐어요. 자동 버전만 남기지 못했어요. 백업 화면에서 확인해 주세요."><span class="inline-block h-1.5 w-1.5 rounded-full bg-[#e8590c] align-middle" aria-hidden="true"></span><span class="save-label"> 자동 버전 실패 · 백업 확인</span></a>`;
  return '<p id="save-state" class="mt-1 flex h-[25px] shrink-0 items-center gap-1 px-2 text-[12px] text-gray-600" title="고칠 때마다 작업 파일에 바로 저장해요"><span class="inline-block h-1.5 w-1.5 rounded-full bg-[#2f9e44] align-middle" aria-hidden="true"></span><span class="save-label"> 저장됨</span></p>';
}
async function renderSide(snapshot) {
  const side = document.getElementById('side');
  const hash = location.hash || '#/';
  // D2: 처음 화면·새 작업, 작업을 열기 전의 설정 화면은 처음 화면 사이드바
  if (hash === '#/' || hash === '#/work/new' || (!current && hash.startsWith('#/settings/'))) { renderHomeSide(side, hash); return; }
  if (!current || !(hash.startsWith('#/work/') && hash !== '#/work/new' || hash === '#/work' || hash === '#/settings/profile' || hash === '#/settings/school' || hash === '#/settings/help' || hash === '#/settings/contact' || hash.startsWith('#/curriculum') || hash.startsWith('#/timetable') || hash.startsWith('#/promote') || hash.startsWith('#/exam') || hash in SOON)) { side.hidden = true; return; }
  const d = snapshot ?? await window.gyojeom.getWork(current.filePath);
  if ((location.hash || '#/') !== hash) return;
  if (d.error) { side.hidden = true; return; }
  lastWork = d;
  // 진급자료만 먼저 올리고 수강신청을 기다리는 동안은 짝 안 맞음으로 세지 않는다
  const miss = d.promote.waiting ? 0 : d.promote.enrollOnly.length + d.promote.promoteOnly.length;
  // D1: 메뉴 옆 남은 일 숫자 — 편제표 점검(미충족·지도 필요), 학생 자료 짝 안 맞음, 미배정
  const count = {
    curriculum: d.curriculumIssues ? [d.curriculumIssues, 'text-[#f59f00]'] : null,
    students: miss ? [miss, 'text-[#f59f00]'] : null,
    sections: d.blocks.groups.reduce((a, g) => a + (g.blocked ?? 0), 0) ? [d.blocks.groups.reduce((a, g) => a + (g.blocked ?? 0), 0), 'text-[#e03131]'] : null, // 피그마: 미배정 학생 수
    assign: d.assign.done && d.assign.unassigned ? [d.assign.unassigned, 'text-[#e03131]'] : null,
  };
  const active = (hash.startsWith('#/work/ops/')?'operations':menuOf(hash)?.key) ?? (hash.startsWith('#/promote/') ? 'promote' : undefined); // 진급반 학생별 화면
  const item = (m) => `<a href="${m.href ?? m.tabs[0][0]}" id="nav-${m.key}" ${m.key === active ? 'aria-current="page"' : ''} class="relative flex h-8 items-center justify-between rounded-lg px-2 ${m.key === active ? 'bg-white font-semibold' : 'hover:bg-white/60'}">
      <span class="gyo-nav-label">${navIcon(m.key)}${m.name}</span>${workDot(count[m.key])}</a>`;
  const [nextText, nextHref] = nextStep(d);
  const entry = Number(d.work.school_year) - Number(d.work.grade) + 1;
  side.innerHTML = `
    <div class="rail-head"><a href="#/" title="처음으로"><span class="gyo-logo">${appearance.art('icon', 32)}<img src="brand/logo.svg" alt="Gyojeom" width="150" height="32"></span></a>
      <button id="side-toggle" aria-controls="side"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4 4 8l4 4M13 4 9 8l4 4"/></svg></button></div>
    <div class="relative mb-2">
      <button type="button" id="nav-work" aria-haspopup="menu" aria-expanded="false" aria-controls="work-menu" title="${esc(d.title)}" class="flex h-8 w-full items-center justify-between gap-1 rounded-lg pl-2 pr-px text-left hover:bg-white/60">
        <span class="truncate">${entry}학년도 입학 · ${esc(d.work.grade)}학년</span><svg class="shrink-0 text-[#707070]" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg></button>
      <div id="work-menu" role="menu" hidden class="absolute left-0 right-0 z-30 whitespace-nowrap mt-1 rounded-lg border border-[#e0e0e0] bg-white p-1 shadow-lg"></div>
    </div>
    <button type="button" id="search-open" class="mb-2 flex h-8 items-center justify-between rounded-lg px-2 text-[#707070] hover:bg-white/60">
      <span class="gyo-nav-label">${navIcon('search')}찾기</span><kbd class="rounded border border-[#e0e0e0] bg-white px-1 font-sans text-[11px] text-[#707070]">Ctrl K</kbd></button>
    ${MENU.map(item).join('')}
    <hr class="my-2 border-[#e0e0e0]">
    ${MORE.map(item).join('')}
    <a href="${nextHref}" id="nav-next" title="다음: ${esc(nextText)}" class="mt-auto flex h-8 shrink-0 items-center justify-between gap-2 rounded-lg px-2 text-[12px] text-[#262626] hover:bg-white/60"><span class="truncate">다음: ${esc(nextText)}</span><span class="text-[#707070]">→</span></a>
    ${saveState(d)}`;
  arrangeWorkMenu(side,MENU);
  ui.sidebar();
  import('./update-pill.mjs').then((m) => m.paintUpdatePill()); // 새 버전 알림 알약
  side.hidden = false;
  import('./ai.mjs').then((m) => m.paintSideJob(current?.filePath)); // AI가 편제표를 읽는 중·다 읽음 상자
  // 작업 고르기: 최근 작업 목록에서 바로 바꾸기
  const menu = document.getElementById('work-menu');
  const sw = document.getElementById('nav-work');
  sw.addEventListener('click', async () => {
    const open = menu.hidden;
    if (open) {
      const list = (await window.gyojeom.listRecent()).filter((x) => !x.error);
      menu.innerHTML = `${list.map((x) => `<button type="button" role="menuitem" class="work-pick flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left hover:bg-[#f3f3f3] ${x.filePath === current.filePath ? 'font-semibold' : ''}" data-path="${esc(x.filePath)}">
          <span>${Number(x.work.school_year) - Number(x.work.grade) + 1}학년도 입학 · ${esc(x.work.grade)}학년</span><span class="text-xs text-[#707070]">${esc(x.work.school_year)}학년도</span></button>`).join('')}
        <a href="#/" role="menuitem" class="block rounded-md px-2 py-1.5 text-[#707070] hover:bg-[#f3f3f3]">모든 작업 보기</a>`;
      menu.querySelectorAll('.work-pick').forEach((b) => b.addEventListener('click', () => { menu.hidden = true; if (b.dataset.path !== current.filePath) openWork(b.dataset.path); }));
    }
    menu.hidden = !open;
    sw.setAttribute('aria-expanded', String(open));
  });
  document.getElementById('search-open').addEventListener('click', openSearch);
}

// D3 찾기 창 (Ctrl K): 메뉴·과목·학생을 찾아 바로 간다. 피그마 '/work/assign (Ctrl K 찾기)'
let lastWork = null;
function openSearch() {
  if (!current || document.getElementById('search-dialog')) return;
  const d = lastWork;
  const flat = (s) => String(s).replace(/\s+/g, '').toLowerCase();
  const menus = [{ label: '학교 정보', sub: '학교 이름·교육청·나이스 값', go: () => { location.hash = '#/settings/school'; } }, { label: '도움말', sub: '쓰는 법 · 교점 업데이트', go: () => { location.hash = '#/settings/help'; } }, ...[...MENU, ...MORE].flatMap((m) => (m.tabs ? m.tabs.map(([h, n]) => ({ label: `${m.name} · ${n}`, sub: '', go: () => { location.hash = h; } })) : [{ label: m.name, sub: '', go: () => { location.hash = m.href; } }]))];
  // 피그마 '/work/assign (Ctrl K 찾기)': 과목은 묶음 · 분반 수 · 신청, 학생은 학번 · 미배정 과목
  const secOf = (x) => d?.sections.subjects.find((y) => y.name === x.name && y.group === x.group)?.sections;
  const subjects = (d?.enroll.subjects ?? []).map((x) => ({ label: x.name, sub: `${x.group} · ${secOf(x) ? `분반 ${secOf(x)}개 · ` : ''}신청 ${x.count}명`, go: () => { location.hash = '#/work/sections'; } }));
  const missOf = (no) => d?.unassigned?.find((y) => y.student_no === no)?.subject;
  const students = (d?.students ?? []).map((x) => ({ label: x.name, sub: `${x.prev_no||x.student_no}${x.new_student_no?' → '+x.new_student_no:''}${missOf(x.student_no) ? ` · ${missOf(x.student_no)} 미배정` : ''}`, key: [x.prev_no,x.student_no,x.new_student_no].filter(Boolean).join(' '), go: () => { pendingStudent = x.student_no; if (location.hash === '#/work/assign') route(); else location.hash = '#/work/assign'; } }));
  const dlg = el(`<div id="search-dialog" role="dialog" aria-modal="true" aria-label="찾기" class="fixed inset-0 z-50 flex items-start justify-center bg-black/20 pt-[72px]">
    <div class="w-[560px] rounded-xl border border-[#e0e0e0] bg-white p-2 shadow-xl">
      <div class="flex items-center gap-2"><div class="relative flex-1"><svg class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#707070]" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M10.6 10.6 14 14"/></svg><input id="search-input" class="h-10 w-full pl-9!" placeholder="메뉴, 과목, 학생 이름이나 학번" autocomplete="off" aria-controls="search-results"></div>
        <kbd class="rounded border border-[#e0e0e0] px-1 text-[11px] text-[#707070]">Esc</kbd></div>
      <div id="search-results" role="listbox" class="mt-2 max-h-[420px] overflow-y-auto"></div>
      <p class="mt-1 border-t border-[#e0e0e0] px-2 pt-2 text-xs text-[#707070]">↑↓ 고르기 · Enter 열기 · Esc 닫기</p></div></div>`);
  document.body.append(dlg);
  const input = dlg.querySelector('#search-input');
  const box = dlg.querySelector('#search-results');
  let hits = [];
  let at = 0;
  const close = () => { dlg.remove(); };
  const paint = () => {
    const q = flat(input.value);
    const match = (x) => !q || flat(x.label).includes(q) || flat(x.key ?? '').includes(q);
    const subjectHits = q ? subjects.filter(match) : [];
    // 과목이 걸리면 그 과목 분반 수 넣는 메뉴를 먼저 (피그마: '분반 · 분반 수 — 물리학 분반 수 넣기')
    const jump = subjectHits.length ? [{ label: '분반 · 분반 수', sub: `${subjectHits[0].label} 분반 수 넣기`, go: subjectHits[0].go }] : [];
    const groups = [['메뉴', [...jump, ...menus.filter(match)].slice(0, q ? 5 : 8)], ['과목', q ? subjects.filter(match).slice(0, 5) : []], ['학생', q ? students.filter(match).slice(0, 5) : []]].filter(([, l]) => l.length);
    hits = groups.flatMap(([, l]) => l);
    at = Math.min(at, Math.max(hits.length - 1, 0));
    let i = 0;
    box.innerHTML = !hits.length ? '<p id="search-none" class="px-2 py-4 text-center text-[#707070]">찾는 것이 없어요.</p>'
      : groups.map(([g, l]) => `<p class="px-2 pb-1 pt-2 text-xs font-semibold text-[#707070]">${g}</p>${l.map((x) => {
        const n = i++;
        return `<div role="option" id="search-hit-${n}" data-n="${n}" aria-selected="${n === at}" class="search-hit flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 ${n === at ? 'bg-[#edf2ff] font-semibold' : 'hover:bg-[#f3f3f3]'}"><span>${esc(x.label)}</span><span class="text-xs font-normal text-[#707070]">${esc(x.sub)}</span></div>`;
      }).join('')}`).join('');
    input.setAttribute('aria-activedescendant', hits.length ? `search-hit-${at}` : '');
    box.querySelectorAll('.search-hit').forEach((h) => h.addEventListener('click', () => { close(); hits[Number(h.dataset.n)].go(); }));
  };
  input.addEventListener('input', () => { at = 0; paint(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { at = Math.min(at + 1, hits.length - 1); paint(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { at = Math.max(at - 1, 0); paint(); e.preventDefault(); }
    else if (e.key === 'Enter' && hits[at]) { close(); hits[at].go(); }
    else if (e.key === 'Escape') close();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  paint();
  input.focus();
}
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
});
document.addEventListener('click', (e) => { // 작업 고르기 목록 밖을 누르면 닫기
  const menu = document.getElementById('work-menu');
  if (menu && !menu.hidden && !e.target.closest('#work-menu, #nav-work')) { menu.hidden = true; document.getElementById('nav-work')?.setAttribute('aria-expanded', 'false'); }
});

// D1 제목 줄: 화면 제목 + 화면 안 탭 + 상태 글(예: 미배정 3명) + 오른쪽 주요 버튼 (피그마 2차 시안)
function workHeader(sub, { data, status = '', action = '', tabs: showTabs = true } = {}) {
  const menu=menuOf(location.hash), moving=["sections","assign"].includes(menu?.key);
  if(moving)sub=menu.name;
  let tabs = showTabs && menuOf(location.hash)?.tabs;
  if(tabs&&semesterTabs.some(([url])=>url===location.hash))tabs=semesterTabs;
  else if(tabs&&applyMenu===flowMenu&&location.hash==='#/work/flow-review')
    tabs=tabs.filter(([url])=>!['#/work/sections','#/work/blocks','#/work/semester-hours','#/work/semester-confirm'].includes(url));
  return `
    <div class="gyo-title"><h1>${esc(sub)}</h1>${moving?movingTools():""}
    ${tabs ? `<div class="inline-flex gap-1 rounded-lg bg-[#f3f3f3] p-1">${tabs.map(([h, n]) =>
      `<a href="${h}" class="rounded-md px-3 py-1 ${h === location.hash ? 'bg-white font-semibold' : 'text-[#707070]'}">${n}</a>`).join('')}</div>` : ''}
    ${moving?sectionHeadline(data):""}
    ${status ? `<span id="title-status" class="font-semibold">${status}</span>` : ''}
    ${action ? `<div class="ml-auto flex items-center gap-2">${action}</div>` : ''}</div>`;
}

// S15 시간 묶음별·과목별 인원표 — 상태: 시간 묶음 배치 전 / 예상 인원(배정 전) / 실제 인원(배정 뒤)
// 피그마 '/work/headcount'(160:8746·8990): 칩으로 선택 묶음을 고르고, 카드 안 표 (머리·합계 줄은 회색)
let sectionTab = 0; // 시간 묶음·인원표 위 칩에서 고른 선택 묶음 (탭을 오가도 남김)
const groupChips = (names, right = '') => `<div class="mb-4 flex h-7 shrink-0 items-center gap-2">${names.map((n, i) =>
  `<button type="button" data-tab="${i}" class="sec-chip h-7 rounded-lg px-2 ${i === sectionTab ? 'bg-[#f3f3f3] font-semibold' : 'border border-[#e0e0e0] bg-white'}">${esc(n)}</button>`).join('')}${right}</div>`;
async function showHeadcount() {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath,movingTerm());
  if (readFailed(d)) return;
  const groups = d.headcount;
  const ready = groups.length > 0 && groups.every((g) => g.placed);
  if (sectionTab >= groups.length) sectionTab = 0;
  const pickOf = (g) => d.sections.groups.find((x) => x.group === g.group)?.pick;
  const cell = (list) => list.map((c) => `<div title="${c.index}반">${c.n}</div>`).join(''); // 인원수만 (피그마 633:24867)
  const body = !ready
    ? (await import('./section-empty.mjs')).sectionEmpty(emptyState, 'headcount')
    : `${groupChips(groups.map((g) => g.group), `<span id="headcount-kind" class="ml-auto text-[12px] text-[#707070]">${d.assign.done ? '배정 뒤 실제 인원' : '배정 전 예상 인원 (신청 ÷ 분반 수)'}</span>`)}
      ${d.assign.done && d.assign.unassigned ? banner('warn', 'headcount-missing', `<p>미배정 ${d.assign.unassigned}명은 빠져 있어요 · 그래서 합계가 신청 수보다 적어요</p>`, '', '<a href="#/work/unassigned" class="shrink-0 font-semibold">미배정 보기</a>') : ''}
      ${groups.map((g, gi) => {
        const sum = g.totals.reduce((a, t) => a + t, 0);
        return `<div ${gi === sectionTab ? '' : 'hidden'}><h2 class="mb-2">${esc(groupLabel(g.group, pickOf(g)))} · 신청 ${g.asked}</h2>
      <div class="overflow-hidden rounded-xl border border-[#e0e0e0]"><table id="headcount-${gi}" class="gyo-hc w-full table-fixed">
        <thead><tr><th class="pl-4 text-left">과목</th>${g.blocks.map((b) => `<th class="w-20 text-center">${b}</th>`).join('')}<th class="w-20 pr-4 text-right">합계</th></tr></thead>
        <tbody>${g.rows.map((r) => `<tr class="border-t border-[#e0e0e0]"><td class="pl-4 font-semibold">${esc(r.subject)}</td>${r.cells.map((c) => `<td class="text-center">${cell(c)}</td>`).join('')}<td class="pr-4 text-right font-semibold">${r.total}명</td></tr>`).join('')}</tbody>
        <tfoot><tr class="border-t border-[#e0e0e0] bg-[#f3f3f3] font-semibold"><td class="pl-4">합계</td>${g.totals.map((t) => `<td class="text-center">${t ? `${t}명` : ''}</td>`).join('')}<td class="pr-4 text-right ${sum < g.asked ? 'text-[#f59f00]' : ''}"><span data-total>${sum}</span>명</td></tr></tfoot>
      </table></div></div>`;
      }).join('')}`;
  app.replaceChildren(el(`<section class="gyo-full">${workHeader('분반',{data:d})}<div id="headcount-scroll" class="min-h-0 flex-1 overflow-y-auto px-6 py-4">${body}</div></section>`));
  app.querySelectorAll('.sec-chip').forEach((c) => c.addEventListener('click', () => { sectionTab = Number(c.dataset.tab); showHeadcount(); }));
}

// S20 편제표 — 상태: 아직 없음(나이스 파일로 시작) / 과목표(학교 지정 위, 학생 선택 그룹별 아래, 모든 과목 한 줄씩)
const SEM_NAMES = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2'];
let curriculumSort = 'category'; // S21: 교과(군)순 / 학기순
let startTried = null; // 비었을 때 마지막으로 누른 시작 방법 (실패 안내 제목에 씀)
let curriculumOnly = null; // 점검 '지도 필요 펼침'(160:7840)의 '○○ 과목만 보기': { label, names }
let curriculumReadFail = null; // 나이스 파일 읽기 실패 때 파일 이름·크기·막힌 단계 (161:16500)
let hoursBack = '#/work/export'; // 시수취합 미리보기의 '←' 버튼이 돌아갈 곳 (내보내기 또는 편제표 보기)
const chevron = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#707070" stroke-width="1.5" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg>';
async function showCurriculum(error, edit) {
  if (!current) { location.hash = '#/'; return; }
  // AI가 편제표를 읽는 중이거나 다 읽었으면 그 화면을 먼저 (다른 메뉴에 다녀와도 이어서)
  if (!error && !edit && await (await import('./ai.mjs')).curriculumAiResume({ app, file: current.filePath, esc, btn, btnGhost, workHeader, done: (err) => showCurriculum(err) })) return;
  const [c, sc, more] = await Promise.all([window.gyojeom.getCurriculum(current.filePath), window.gyojeom.getSchool(), import('./curriculum-more.mjs')]);
  if (readFailed(c)) return;
  const s = c.summary;
  const prev = s || error ? [] : await window.gyojeom.curriculumMore('previous', current.filePath); // 비었을 때 지난해 카드에 가장 가까운 편제표 (136:953)
  // S21 정렬: 교과(군) 목록 순서 또는 처음 학점이 있는 학기 순서 (같으면 원래 순서)
  const allCats = [...c.options.category, ...c.options.specialCategory]; // 보통 교과 다음 전문 교과 (373:20101)
  const catOrder = (x) => allCats.indexOf(x.category);
  const semOrder = (x) => { const i = x.sems.findIndex((n) => n > 0); return i < 0 ? 9 : i; };
  const sortKey = curriculumSort === 'semester' ? (x) => [semOrder(x), catOrder(x), x.id] : (x) => [catOrder(x), x.id];
  const sorted = (list) => [...list].sort((a, b) => { const ka = sortKey(a); const kb = sortKey(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; });
  if (s) { s.school = sorted(s.school); s.groups.forEach((g) => { g.subjects = sorted(g.subjects); }); }
  if (s && curriculumOnly) {
    const keep = (x) => curriculumOnly.names.includes(x.name);
    s.school = s.school.filter(keep);
    s.groups = s.groups.map((g) => ({ ...g, subjects: g.subjects.filter(keep) })).filter((g) => g.subjects.length);
  }
  const all = s ? [...s.school, ...s.groups.flatMap((g) => g.subjects)] : [];
  // S21 고치기: edit = { id } 그 과목 줄에서 바로 고침 (피그마 '과목 고치는 중') / { id: null } 표 맨 아래에 새 줄
  const subj = edit ? all.find((x) => x.id === edit.id) ?? null : null;
  const v = edit?.typed ?? subj ?? { ...{ area: '학교지정', group: s?.groups[0]?.name ?? '', category: c.options.category[0], type: c.options.type[0], kind: '', name: '', note: '', credit: 4, sems: ['', '', '', '', '', ''] }, ...(edit?.preset ?? {}) };
  const opt = (list, cur, label = (x) => x) => list.map((x) => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(label(x))}</option>`).join('');
  // 묶음 목록 (피그마 373:20426): 보통 교과 / 전문 교과 · 계열 / 전문 교과 · 직업 계열. 목록에 없는 값(예전 파일)은 맨 위에 그대로 둔다
  const groupOpt = (groups, cur) => (groups.some(([, list]) => list.includes(cur)) || !cur ? '' : opt([cur], cur)) + groups.map(([label, list]) => `<optgroup label="${esc(label)}">${opt(list, cur)}</optgroup>`).join('');
  const catGroups = [['보통 교과', c.options.category], ['전문 교과 · 계열', c.options.tracks.filter((t) => t.track !== '직업 계열').map((t) => t.category)], ['전문 교과 · 직업 계열', c.options.tracks.filter((t) => t.track === '직업 계열').map((t) => t.category)]];
  // 과목유형은 교과(군)에 맞춘 것만: 보통 교과 4개 · 특목고 계열 진로·융합 · 직업 계열 전문 공통·전공 일반·전공 실무
  const vocational = c.options.tracks.filter((t) => t.track === '직업 계열').map((t) => t.category);
  const typesFor = (cat) => (vocational.includes(cat) ? c.options.specialType : c.options.specialCategory.includes(cat) ? ['진로선택', '융합선택'] : c.options.type);
  const typeOpt = (cat, cur) => (typesFor(cat).includes(cur) || !cur ? '' : opt([cur], cur)) + opt(typesFor(cat), cur);
  const kindLabel = (x) => x || (v.area === '학생선택' ? '선택과목' : '지정과목');
  const cellIn = (id, val, cls = 'text-center') => `<input id="${id}" class="gyo-cell-input ${cls}" ${id === 'f-name' ? 'list="f-name-options" autocomplete="off" placeholder="과목 이름 (교과(군)를 고르면 후보가 나와요)"' : 'inputmode="numeric"'} value="${esc(val ?? '')}">`;
  // 교과(군)마다 2022 개정 보통 교과 후보 과목 (lib/curriculum.js SUBJECT_LIST)
  const candidates = (cat) => c.options.subjects.filter((x) => x.category === cat).map((x) => `<option value="${esc(x.name)}">${esc(x.type.replace(/과목|선택$/, ''))}</option>`).join('');

  // 기존 엑셀 편제표처럼 한 표로 길게 (사용자 결정 2026-12-28). 칸 너비·줄 높이는 피그마 '/curriculum'(116:378) 그대로:
  // 구분 72 · 그룹 80 · 교과(군) 88 · 유형 36 · 과목 186 · 학점 48 · 학기 48×6 · 끝 12 = 810, 머리 32, 줄 36
  const GROUP_BG = ['bg-[#edf2ff]', 'bg-[#ebfbee]', 'bg-[#fff8e6]', 'bg-[#fff0f0]', 'bg-[#f3f3f3]']; // design.md 옅은 색만
  const line = 'border-b border-[#f0f0f0]';
  const num = (n) => `<td class="${line} text-center tabular-nums">${n || ''}</td>`;
  // 유형 칸: 공통·일반·진로·융합마다 색이 다른 둥근 사각형 (사용자 결정, 둥글기는 design.md의 8)
  const TYPE_TAG = { 공통: 'bg-[#f3f3f3] text-[#707070]', 일반: 'bg-[#edf2ff] text-[#4c6ef5]', 진로: 'bg-[#ebfbee] text-[#2f9e44]', 융합: 'bg-[#fff8e6] text-[#d97757]' };
  // 전문 교과 유형은 두 글자로 (전문 공통·전공 일반·전공 실무)
  const typeTag = (t) => { const k = { 전문공통: '전문', 전공일반: '전공', 전공실무: '실무' }[t] ?? t.replace(/과목|선택$/, ''); return `<span class="type-tag inline-flex h-5 w-[34px] items-center justify-center rounded-lg text-[12px] ${TYPE_TAG[k] ?? 'text-[#707070]'}">${esc(k)}</span>`; };
  // 교차·무학기·고시외는 과목 이름 뒤에 '*교차'처럼 붙이고 그 표시만 색을 달리 (사용자 결정): 교차·무학기 주황, 고시외 초록
  const marks = (x) => [...String(x.note ?? '').split(/[\s,·]+/).filter(Boolean).map((t) => [t, /교차|무학기/.test(t) ? 'text-[#d97757]' : 'text-[#707070]']), ...(x.outside ? [['고시외', 'text-[#2f9e44]']] : [])]
    .map(([t, c]) => ` <span class="subject-mark text-[12px] ${c}">*${esc(t)}</span>`).join('')
    + (x.kind ? ` <span class="subject-kind ml-1 inline-flex h-6 items-center rounded-lg bg-[#f3f3f3] px-2 text-[12px] font-semibold text-[#707070]">${esc(x.kind)}</span>` : ''); // 피그마 '공동·학교 밖·고시외'(159:8281): 과목구분은 회색 칩
  // 피그마 '교차·무학기'(158:7728): 이어진 학기 칸을 하나로 합쳐 '2 + 2 · 4학점'
  const crossCells = (x) => {
    const on = x.sems.map((n, k) => (n > 0 ? k : -1)).filter((k) => k >= 0);
    if (!/교차|무학기/.test(x.note ?? '') || on.length < 2 || on.at(-1) - on[0] !== on.length - 1) return null;
    return SEM_NAMES.map((_, k) => (k < on[0] || k > on.at(-1) ? num(0) : k === on[0] ? `<td colspan="${on.length}" class="${line} px-1"><span class="cross-pill flex h-7 items-center justify-center rounded-lg bg-[#f3f3f3] font-semibold tabular-nums">${on.map((j) => x.sems[j]).join(' + ')} · ${x.credit}학점</span></td>` : '')).join('');
  };
  // 한 덩어리(학교 지정 또는 그룹 하나)의 줄들. 고치는 과목 줄 바로 아래에 고치기 줄을 넣고, 교과(군)·그룹 학기 칸은 그 앞뒤로 나눠 합친다
  const block = (list, { lead, bg = '', sem = null, semCells, start = false }) => {
    const at = list.findIndex((x) => edit && x.id === edit.id);
    const parts = at < 0 ? [list] : [list.slice(0, at + 1), list.slice(at + 1)];
    const merge = semCells && at < 0; // 고치는 과목이 있는 그룹은 학기 칸을 줄마다 둔다 (고치기 줄이 그 칸을 지나가야 해서)
    let out = '';
    parts.forEach((part, pi) => {
      part.forEach((x, i) => {
        const first = i === 0 || part[i - 1].category !== x.category;
        let span = 1;
        while (first && i + span < part.length && part[i + span].category === x.category) span++;
        const editing = edit && x.id === edit.id;
        const tr = editing ? 'bg-[#edf2ff]' : ''; // 그룹 색은 줄 전체가 아니라 그 학기 칸에만 (사용자 결정)
        const last = i === part.length - 1 || part[i + 1].category !== x.category; // 교과(군) 끝 줄은 피그마처럼 1px 더 (구분선)
        out += `<tr class="${tr} ${editing ? '' : 'subj-row'} ${last ? 'gyo-last' : ''} ${start && pi === 0 && i === 0 ? 'area-start' : ''}">${pi === 0 && i === 0 ? lead : ''}${first ? `<td rowspan="${span}" class="${line} gyo-top whitespace-normal break-keep pl-2 pr-1"><div class="gyo-stick">${esc(x.category)}</div></td>` : ''}
          <td class="${line}">${typeTag(x.type)}</td>
          <td class="${line} pl-2 ${editing ? '' : 'pr-1'}">${editing ? `${cellIn('f-name', v.name, 'text-left')}${marks(x)}` : `<div class="flex items-center gap-2"><span class="min-w-0 whitespace-normal break-keep"><button type="button" class="subject-edit text-left hover:text-[#4c6ef5]" data-id="${x.id}">${esc(x.name)}</button>${marks(x)}</span>
            <span class="row-tools ml-auto flex shrink-0 gap-1"><button type="button" class="subject-pen" data-id="${x.id}" title="수정" aria-label="${esc(x.name)} 수정"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 2.5l3 3L6 13H3v-3z M9 4l3 3"/></svg></button><button type="button" class="subject-del" data-id="${x.id}" title="삭제" aria-label="${esc(x.name)} 삭제"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg></button></span></div>`}</td>
          <td class="${line} text-center tabular-nums">${editing ? cellIn('f-credit', v.credit) : x.credit}</td>
          ${editing ? v.sems.map((n, k) => `<td class="${line}">${cellIn(`f-sem-${k}`, n || '')}</td>`).join('') : merge ? (i === 0 ? semCells(part.length) : '') : (sem == null && crossCells(x)) || x.sems.map((n, k) => (k === sem ?`<td class="${line} ${bg} text-center tabular-nums">${n || ''}</td>` : num(n))).join('')}
          <td class="${line}"></td></tr>`;
        if (editing) out += editRow();
      });
    });
    return out;
  };
  // 피그마 '과목 고치는 중'(158:6810): 파란 줄에 교과(군)·과목유형·과목구분·고시외 + 취소·저장
  const sel = (id, label, list, cur, lab, w) => `<label class="block text-[12px] leading-[17px] text-[#707070]">${label}<select id="${id}" class="gyo-edit-select mt-1 flex ${w}">${opt(list, cur, lab)}</select></label>`;
  const editRow = (fresh = false) => `<tr id="subject-edit-row" class="bg-[#edf2ff]"><td colspan="${fresh ? 13 : 11}" class="gyo-edit-cell border-b border-[#e0e0e0] pl-3 pr-4">
      <div class="flex flex-wrap items-end gap-3">
        ${fresh ? `${sel('f-area', '구분', ['학교지정', '학생선택'], v.area, (x) => (x === '학교지정' ? '학교 지정' : '학생 선택'), 'w-[112px]')}
          <label class="block text-[12px] leading-[17px] text-[#707070]">그룹<select id="f-group" class="gyo-edit-select mt-1 flex w-[120px]" ${v.area === '학생선택' ? '' : 'disabled'}>${s.groups.length ? opt(s.groups.map((g) => g.name), v.group) : '<option value="">그룹 없음</option>'}</select></label>
          ${s.groups.length ? '' : `<p id="f-group-none" class="mb-2 self-end text-[12px] text-[#707070]" ${v.area === '학생선택' ? '' : 'hidden'}>선택 그룹이 없어요 — <a href="#/curriculum/groups" class="text-[#4c6ef5] hover:underline">선택 그룹 탭</a>에서 만들어요</p>`}`
          : `<input type="hidden" id="f-area" value="${esc(v.area)}"><input type="hidden" id="f-group" value="${esc(v.group ?? '')}">`}
        <label class="block text-[12px] leading-[17px] text-[#707070]">교과(군)<select id="f-category" class="gyo-edit-select mt-1 flex w-[112px]">${groupOpt(catGroups, v.category)}</select></label>
        <label class="block text-[12px] leading-[17px] text-[#707070]">과목유형<select id="f-type" class="gyo-edit-select mt-1 flex w-[120px]">${typeOpt(v.category, v.type)}</select></label>
        ${sel('f-kind', '과목구분', c.options.kind, v.kind ?? '', kindLabel, 'w-[136px]')}
        <input type="hidden" id="f-note" value="${esc(v.note ?? '')}">
        <label class="mb-[3px] flex h-8 items-center gap-2 text-[13px]"><input type="checkbox" id="f-outside" class="gyo-check" ${v.outside ? 'checked' : ''}>고시외</label>
        <div class="ml-auto flex items-center gap-3">
          <button type="button" id="subject-cancel" class="h-8 w-12 rounded-lg bg-[#f3f3f3] text-[13px] font-semibold">취소</button><button id="subject-save" class="${btn} w-12 justify-center px-0">저장</button></div>
      </div>
      ${edit?.errors?.length ? `<ul id="subject-errors" class="mt-2 list-disc rounded-lg bg-[#fff0f0] p-3 pl-8 text-[#e03131]" role="alert">${edit.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    </td></tr>`;
  const areaTd = (label, n, key) => `<td rowspan="${n}" id="area-${key}" class="area-cell gyo-top border-r border-[#e0e0e0] pl-4 text-[12px] font-semibold leading-[17px]"><div class="gyo-stick">${label}</div></td>`;
  const plus = (list) => list.length + (list.some((x) => edit && x.id === edit.id) ? 1 : 0);
  const studentRows = s ? s.groups.reduce((n, g) => n + plus(g.subjects), 0) : 0;

  // 과목표 위 칸 (피그마 116:378): 입학년도 · 과정 · 학급수. 비었을 때(136:953)·읽기 실패(161:16500)에도 같은 칸
  const infoRow = (year, classes) => `<div class="flex items-center gap-2"><span class="w-[43px] text-[12px] text-[#707070]">입학년도</span><span class="gyo-box w-[140px]">${year}학년도 입학</span></div>
      <div class="flex items-center gap-2"><span class="w-[22px] text-[12px] text-[#707070]">과정</span><span class="gyo-box w-[156px] justify-between">2022 개정 · ${esc((sc.school?.kind ?? '일반고').replace(/고$/, ''))}${chevron}</span></div>
      <div class="flex items-center gap-2"><span class="w-[33px] text-[12px] text-[#707070]">학급수</span>${s?'<input id="cur-classes" class="w-16 text-center" aria-label="학급수" inputmode="numeric" value="'+(classes??'')+'"><small role="status" id="cur-save-state"></small>':'<span class="gyo-box w-12"></span>'}</div>`;
  const areaBtns = !s ? '' : `<button type="button" data-go="area-school" class="area-jump h-7 w-[85px] rounded-lg bg-[#f3f3f3] text-[13px]"><b>학교 지정</b> <span class="text-[#707070]">${s.school.length}</span></button>
        <button type="button" data-go="area-select" class="area-jump h-7 w-[87px] rounded-lg border border-[#e0e0e0] text-[13px]">학생 선택 <span class="text-[#707070]">${s.groups.reduce((a, g) => a + g.subjects.length, 0)}</span></button>`;
  // 둘째 줄 (158:5904 · 158:7728 · 159:8281): 학기순일 때 정렬 바꾸기, 교차·공동교육과정·고시외 과목이 있으면 그 과목으로 가는 칩
  const sortTabs = `<div class="inline-flex h-9 shrink-0 gap-1 rounded-lg bg-[#f3f3f3] p-1">${[['category', '교과(군)순'], ['semester', '학기순']].map(([k, n]) =>
    `<button type="button" id="sort-${k}-tab" data-sort="${k}" class="sort-tab rounded-md px-3 text-[13px] ${curriculumSort === k ? 'bg-white font-semibold' : 'text-[#707070]'}">${n}</button>`).join('')}</div>`;
  const SPECIAL = [['교차·무학기', (x) => /교차|무학기/.test(x.note ?? '')], ['학교 밖 교육', (x) => x.kind === '학교 밖 교육'], ['공동교육과정', (x) => /공동$/.test(x.kind ?? '')], ['고시외', (x) => x.outside]];
  const chipsHtml = SPECIAL.map(([n, f]) => [n, all.filter(f)]).filter(([, l]) => l.length)
    .map(([n, l]) => `<button type="button" class="special-jump h-7 shrink-0 rounded-lg border border-[#e0e0e0] px-[10px] text-[13px]" data-id="${l[0].id}">${n} <span class="font-normal text-[#707070]">${l.length}</span></button>`).join('');
  const onlyChip = curriculumOnly ? `<button type="button" id="curriculum-only-clear" class="h-7 shrink-0 rounded-lg bg-[#f3f3f3] px-[10px] text-[13px] font-semibold" title="모든 과목 보기">${esc(curriculumOnly.label)} 과목만 보기 ✕</button>` : '';
  const row2 = curriculumSort === 'semester' || chipsHtml || onlyChip;
  const view = !s ? '' : `
    <div class="flex h-16 shrink-0 items-center gap-6 px-4">${infoRow(s.entryYear, s.classes)}<div class="ml-auto flex items-center gap-2">${areaBtns}</div></div>
    ${row2 ? `<div id="curriculum-filters" class="flex shrink-0 items-center gap-2 px-4 pb-3">${curriculumSort === 'semester' ? sortTabs : ''}${onlyChip}${chipsHtml}</div>` : ''}
    ${edit ? '' : more.askBanner(s)}
    <div id="curriculum-scroll" class="min-h-0 flex-1 overflow-y-auto">
      <table id="curriculum-table" class="gyo-grid w-full table-fixed whitespace-nowrap">
        <colgroup><col class="w-[72px]"><col class="w-[80px]"><col class="w-[88px]"><col class="w-[36px]"><col class="cur-subj"><col class="w-[48px]">${'<col class="cur-sem w-[48px]">'.repeat(6)}<col class="cur-tail w-[12px]"></colgroup>
        <thead><tr><th class="pl-4 text-left">구분</th><th class="pl-2 text-left">그룹</th>
          <th class="pl-2 text-left"><button type="button" id="sort-category" aria-pressed="${curriculumSort === 'category'}" class="${curriculumSort === 'category' ? 'text-[#141414]' : ''}">교과(군)</button></th>
          <th class="text-left">유형</th><th class="pl-2 text-left">과목</th><th>학점</th>
          ${SEM_NAMES.map((n, k) => `<th>${k === 0 ? `<button type="button" id="sort-semester" aria-pressed="${curriculumSort === 'semester'}" title="학기순으로 보기" class="${curriculumSort === 'semester' ? 'text-[#141414]' : ''}">${n}</button>` : n}</th>`).join('')}<th></th></tr></thead>
        <tbody>
          ${all.length === 0 && !edit ? '<tr><td colspan="13" class="py-10 text-center text-[#707070]">아직 과목이 없어요. 아래 "과목 더하기"로 넣어 주세요.</td></tr>' : ''}
          ${s.school.length ? block(s.school, { lead: `${areaTd('학교 지정', plus(s.school), 'school')}<td rowspan="${plus(s.school)}"></td>` }) : ''}
          ${s.groups.map((g, gi) => block(g.subjects, { start: gi === 0 && s.school.length > 0,
            lead: `${gi === 0 ? areaTd('학생 선택', studentRows, 'select') : ''}<td rowspan="${plus(g.subjects)}" class="group-cell gyo-top pl-2 text-[13px] font-semibold"><div class="gyo-stick">${esc(g.name)}</div></td>`,
            // 기존 엑셀처럼 그 그룹 학기 칸 하나에 '택n / 그룹 학점'을 쓰고, 과목마다 학기 학점은 쓰지 않는다
            semCells: g.sem == null ? null : (n) => SEM_NAMES.map((_, k) => `<td rowspan="${n}" class="${k === g.sem ? `group-sem ${GROUP_BG[gi % GROUP_BG.length]}` : ''} text-center align-middle font-semibold">${k === g.sem ? `택${g.min === g.max ? g.min : `${g.min}~${g.max}`}<div class="tabular-nums">${g.credits}</div>` : ''}</td>`).join(''),
            bg: GROUP_BG[gi % GROUP_BG.length], sem: g.sem,
          })).join('')}
          ${edit && !subj ? `<tr class="bg-[#edf2ff]"><td colspan="4" class="${line} pl-4 text-[12px] font-semibold">새 과목</td>
            <td class="${line} pl-2">${cellIn('f-name', v.name, 'text-left')}</td><td class="${line}">${cellIn('f-credit', v.credit)}</td>${v.sems.map((n, k) => `<td class="${line}">${cellIn(`f-sem-${k}`, n || '')}</td>`).join('')}<td class="${line}"></td></tr>${editRow(true)}` : ''}
        </tbody>
      </table>
      <div class="flex items-center gap-2 px-4 py-3">
        ${edit ? '' : `<button type="button" id="subject-add" class="${btnGhost}">과목 더하기</button>`}
        <button id="curriculum-import" class="${btnGhost}">편제표 다시 읽기</button>
        <button id="curriculum-ai" class="${btnGhost}">다른 양식 편제표 읽기 (AI)</button>
        <button type="button" id="curriculum-copy" class="${btnGhost}">다른 학년 편제표 불러오기</button>
        <span class="ml-auto max-w-[320px] truncate text-[12px] text-[#707070]" title="${esc(s.file)}">${esc(s.file)}</span></div>
      ${s.fileTotals && s.fileTotals.join() !== s.totals.join() ? `<p id="curriculum-mismatch" class="px-4 pb-3 text-[#e03131]">나이스 파일의 학기별 합계(${s.fileTotals.join('·')})와 계산한 합계가 달라요. 교차·무학기 과목을 확인해 주세요.</p>` : ''}
    </div>
    ${more.ccaFoot(s)}
    <div id="curriculum-total" class="cur-foot flex h-10 shrink-0 items-center border-t border-[#e0e0e0] pr-3 text-[13px] font-bold">
      <span class="flex-1 pl-4">교과 ${s.total} · 창체 ${s.ccaTotals.reduce((a, n) => a + n, 0)} · 총 ${s.total + s.ccaTotals.reduce((a, n) => a + n, 0)}</span>${s.totals.map((n) => `<span class="sem-total mx-1 w-10 text-center tabular-nums">${n}</span>`).join('')}</div>`;
  // 피그마 '비었을 때'(136:953): 시작 방법 카드 3개 + 만든 뒤 순서. '나이스 파일 읽기 실패'(161:16500): 같은 자리에 실패 안내
  const icon = (d) => `<span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f3f3f3]"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#707070" stroke-width="1.3" aria-hidden="true">${d}</svg></span>`;
  const startCard = (ic, title, desc, box1, box2, button, badge = '') => `<div class="flex flex-col rounded-xl border border-[#e0e0e0] p-4">
      <div class="mb-3 flex items-center justify-between">${ic}${badge}</div><p class="text-[13px] font-semibold">${title}</p><p class="mt-1 text-[12px] leading-[18px] text-[#707070]">${desc}</p>
      <div class="mb-4 mt-3 rounded-lg bg-[#f3f3f3] px-3 py-2 text-[12px] leading-[18px]"><p>${box1}</p><p class="text-[#707070]">${box2}</p></div><div class="mt-auto">${button}</div></div>`;
  const FOLDER = '<path d="M2.5 4.5h4l1.5 1.5h5.5v6.5h-11z"/>', COPY = '<rect x="5.5" y="5.5" width="7" height="7" rx="1"/><path d="M3.5 10.5v-7h7"/>', PLUS = '<path d="M8 3.5v9M3.5 8h9"/>';
  const wide = (cls) => cls.replace(/inline-flex/, 'flex') + ' w-full justify-center';
  const empty = !error ? `<div id="curriculum-empty" class="overflow-y-auto border-t border-[#e0e0e0] px-6 pb-6 pt-6">
      <div class="flex items-start"><div><h2 class="text-[16px] font-bold">어떻게 시작할까요?</h2><p class="mt-1 text-[13px] text-[#707070]">${c.entryYear}학년도 입학 편제표가 아직 없어요. 시작 방법을 하나 골라요.</p></div>
        <button id="curriculum-ai" class="${btnGhost} ml-auto">다른 양식 편제표 읽기 (AI)</button></div>
      <div class="mt-5 grid grid-cols-3 gap-4">
        ${startCard(icon(FOLDER), '나이스에서 내려받은 편제 파일', '입학생 학교교육과정 조회 엑셀이나 3개년 교육과정 편성표를 올려요.', '엑셀(.xlsx) 또는 PDF', '글자를 선택할 수 있는 PDF만 가능', `<button id="curriculum-import" class="${wide(btn)}">파일 고르기</button>`, '<span class="rounded-lg bg-[#edf2ff] px-2 py-0.5 text-[12px] font-semibold text-[#4c6ef5]">추천</span>')}
        ${startCard(icon(COPY), '다른 학년 편제표 복사', prev[0] ? `${prev[0].year}학년도 입학 편제표를 그대로 가져와 바뀐 과목만 고쳐요.` : '같은 폴더의 다른 입학년도 편제표를 그대로 가져와 바뀐 과목만 고쳐요.',
          prev[0] ? `${prev[0].year}학년도 입학 · 과목 ${prev[0].subjects}개` : '같은 폴더의 가장 가까운 입학년도 (앞뒤 모두)', prev[0] ? `${new Date(prev[0].changed).getMonth() + 1}월 ${new Date(prev[0].changed).getDate()}일에 마지막으로 고쳤어요` : '과목·선택 그룹·창체 시수를 가져와요',
          `<button id="curriculum-copy" class="${wide(btnGhost)}">${prev[0] ? `${prev[0].year}학년도 입학 복사` : '다른 학년 편제표 복사'}</button>`)}
        ${startCard(icon(PLUS), '빈 표', '과목 기준표에서 과목을 골라 한 줄씩 넣어요.', '과목 기준표 · 2022 개정', '교과(군)·기준학점이 미리 들어 있어요', `<button id="curriculum-start-empty" class="${wide(btnGhost)}">빈 표 만들기</button>`)}
      </div>
      <p class="mb-2 mt-6 text-[12px] font-semibold text-[#707070]">만든 뒤에는 이 순서로 해요</p>
      <div class="flex items-center gap-2">${[['과목표', '학기별 학점 고치기'], ['선택 그룹', '그룹마다 택 몇 개'], ['점검', '필수 학점 확인'], ['내보내기', '교육청 제출 파일']].map(([t, d], i) =>
        `${i ? '<span class="text-[#adadad]">→</span>' : ''}<div class="flex flex-1 items-center gap-3 rounded-lg border border-[#e0e0e0] px-3 py-2"><span class="text-[12px] text-[#707070]">${i + 1}</span><div><p class="text-[13px] font-semibold">${t}</p><p class="text-[12px] text-[#707070]">${d}</p></div></div>`).join('')}</div></div>`
    : `<div id="curriculum-empty" class="overflow-y-auto border-t border-[#e0e0e0] px-6 pb-6 pt-6">
      <h2 class="text-[16px] font-bold text-[#e03131]">${startTried === 'import' ? '파일을 읽지 못했어요' : '시작하지 못했어요'}</h2>
      <p class="mt-1 text-[13px] text-[#707070]">${startTried === 'import' ? '파일과 아래 확인 사항을 살펴본 뒤 다시 골라 주세요.' : '다른 방법으로 시작해 볼 수 있어요.'}</p>
      <div class="mt-5 rounded-xl border border-[#e0e0e0] p-4">
        ${startTried === 'import' && curriculumReadFail?.steps ? more.readFailBox(curriculumReadFail) : `<div class="flex items-center gap-3"><span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fff0f0]"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#e03131" stroke-width="1.3" aria-hidden="true">${FOLDER}</svg></span>
          <p id="curriculum-error" role="alert" class="text-[13px] font-semibold">${esc(error)}</p></div>`}
        <p class="mt-4 rounded-lg bg-[#f3f3f3] px-3 py-2 text-[13px]"><span class="mr-2 text-[12px] text-[#707070]">받는 곳</span>나이스 › 교육과정 › 입학생 학교교육과정 조회 › 엑셀로 저장</p>
        <div class="mt-3 flex flex-wrap gap-2"><button id="curriculum-import" class="${btn}">다른 파일 고르기</button><button id="curriculum-copy" class="${btnGhost}">다른 학년 편제표 복사</button>
          <button id="curriculum-start-empty" class="${btnGhost}">빈 표로 시작</button><button id="curriculum-ai" class="${btnGhost}">다른 양식 편제표 읽기 (AI)</button></div></div></div>`;
  app.replaceChildren(el(`<section class="gyo-full">${workHeader('편제표', { tabs: !!s, action: s ? `<button type="button" id="curriculum-reset" class="${btnGhost}">초기화</button><a href="#/curriculum/view" id="curriculum-export" class="${btnGhost}">내보내기</a><button type="button" id="cur-save" class="${btn}">저장</button>` : '' })}
    ${error && s ? `<p id="curriculum-error" class="mx-4 mt-3 rounded-lg bg-[#fff0f0] p-3 text-[#e03131]" role="alert">${esc(error)}</p>` : ''}
    ${s ? (edit ? `<form id="subject-form" class="flex min-h-0 flex-1 flex-col">${view}</form>` : view) : `<div class="flex h-16 shrink-0 items-center gap-6 px-4">${infoRow(c.entryYear, '')}</div>${empty}`}</section>`));
  if(s)(await import('./curriculum-classes.mjs')).bindClasses(current.filePath,s.classes??null);
  const on = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);
  on('curriculum-import', async (e) => {
    e.preventDefault();
    const button = e.currentTarget;
    button.disabled = true;
    startTried = 'import';
    let res = await window.gyojeom.importCurriculum(current.filePath);
    if (res.creditChoices) {
      const picks = button.isConnected ? await more.chooseReportCredits(res.creditChoices) : null;
      res = await window.gyojeom.importCurriculumCredits(res.id, picks);
    }
    if (!button.isConnected) return;
    curriculumReadFail = res.steps ? res : null;
    showCurriculum(res.error);
  });
  on('curriculum-copy', async () => { // 다른 학년 편제표 고르기 창 (161:16719 · 370:19680)
    const file = current.filePath;
    const opts = await more.chooseCopy(file, s ? c.entryYear : null);
    if (!opts) return;
    if (opts.error) return showCurriculum(opts.error);
    startTried = 'copy';
    const res = await window.gyojeom.startCurriculum(file, s ? 'replace' : 'copy', opts);
    if (res.ok) curriculumOnly = null;
    showCurriculum(res.error);
  });
  if (s) { if (!edit) more.bindAsk(current.filePath, s, (err) => showCurriculum(err)); more.bindCca(current.filePath, s, (err) => showCurriculum(err)); }
  on('curriculum-ai', (e) => { e.preventDefault(); import('./ai.mjs').then((m) => m.curriculumAiRead({ app, file: current.filePath, esc, btn, btnGhost, workHeader, done: (err) => showCurriculum(err) })); });
  on('curriculum-start-empty', async () => { const res = await window.gyojeom.startCurriculum(current.filePath, 'empty'); showCurriculum(res.error, res.ok ? { id: null } : undefined); });
  on('sort-category', () => { curriculumSort = 'category'; showCurriculum(null, edit); });
  on('sort-semester', () => { curriculumSort = 'semester'; showCurriculum(null, edit); });
  document.querySelectorAll('.sort-tab').forEach((b) => b.addEventListener('click', () => { curriculumSort = b.dataset.sort; showCurriculum(null, edit); }));
  on('curriculum-only-clear', () => { curriculumOnly = null; showCurriculum(null, edit); });
  document.querySelectorAll('.special-jump').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.special-jump').forEach((x) => x.classList.toggle('special-on', x === b));
    document.querySelector(`.subject-edit[data-id="${b.dataset.id}"]`)?.closest('tr').scrollIntoView({ block: 'center' });
  }));
  on('subject-add', () => showCurriculum(null, { id: null }));
  on('subject-cancel', () => showCurriculum());
  document.querySelectorAll('.area-jump').forEach((b) => b.addEventListener('click', () => document.getElementById(b.dataset.go)?.scrollIntoView({ block: 'start' })));
  if (edit && s) {
    const name = document.getElementById('f-name');
    name.focus();
    name.closest('tr').scrollIntoView({ block: 'nearest' });
    const close = (e) => { if (e.key === 'Escape') { document.removeEventListener('keydown', close); if (document.getElementById('subject-form')) showCurriculum(); } };
    document.addEventListener('keydown', close);
  }
  document.querySelectorAll('.subject-edit, .subject-pen').forEach((b) => b.addEventListener('click', () => showCurriculum(null, { id: Number(b.dataset.id) })));
  document.querySelectorAll('.subject-del').forEach((b) => b.addEventListener('click', async () => { const res = await window.gyojeom.removeSubject(current.filePath, Number(b.dataset.id)); if (!res.canceled) showCurriculum(res.error); }));
  on('curriculum-reset', async () => { const res = await window.gyojeom.resetCurriculum(current.filePath); if (!res.canceled) showCurriculum(res.error); });
  document.getElementById('f-area')?.addEventListener('change', (e) => {
    const pick = e.target.value === '학생선택';
    document.getElementById('f-group').disabled = !pick;
    document.getElementById('f-group-none')?.toggleAttribute('hidden', !pick);
    const first = document.querySelector('#f-kind option[value=""]'); // 과목구분 첫 칸 이름은 구분을 따라간다
    if (first) first.textContent = pick ? '선택과목' : '지정과목';
  });
  if (edit && s) {
    // 교과(군)를 고르면 그 교과 후보 과목이 펼쳐지고, 과목을 고르면 과목유형도 맞춘다
    const name = document.getElementById('f-name');
    const list = el(`<datalist id="f-name-options">${candidates(v.category)}</datalist>`);
    name.after(list);
    const type = document.getElementById('f-type');
    const retype = (cat, want = type.value) => { type.innerHTML = opt(typesFor(cat), typesFor(cat).includes(want) ? want : typesFor(cat)[0]); };
    document.getElementById('f-category').addEventListener('change', (e) => {
      retype(e.target.value);
      list.innerHTML = candidates(e.target.value);
      name.focus();
      try { name.showPicker(); } catch { /* 후보 목록을 바로 못 열면 과목 칸을 누르면 열린다 */ }
    });
    name.addEventListener('input', () => {
      const hit = c.options.subjects.find((x) => x.name === name.value.trim());
      if (!hit) return;
      document.getElementById('f-category').value = hit.category;
      retype(hit.category, hit.type);
      list.innerHTML = candidates(hit.category);
    });
  }
  document.getElementById('subject-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value;
    const input = { id: subj?.id, area: val('f-area'), group: val('f-group'), category: val('f-category'), type: val('f-type'), kind: val('f-kind'),
      name: val('f-name'), note: val('f-note'), credit: val('f-credit'), sems: SEM_NAMES.map((_, i) => val(`f-sem-${i}`).trim()), outside: document.getElementById('f-outside').checked };
    const res = await window.gyojeom.saveSubject(current.filePath, input);
    if (res.errors) showCurriculum(null, { id: subj?.id ?? null, errors: res.errors, typed: input });
    else showCurriculum();
  });
}

// S22 선택 그룹 (피그마 '/curriculum/groups' 116:650, 'A 그룹 펼침' 159:10116).
// 기본: 학기 칩 + 왼쪽 학교 지정 카드 + 오른쪽 그룹 카드(보기만). 카드를 누르면 한 줄로 펼쳐 고친다. 고치면 바로 저장.
// 시안에 없는 학급수·교사 수·그룹 이름/학기/지우기/더하기는 펼친 카드 안에 둔다.
let groupsSem = null; // 고른 학기 (0~5)
let pendingSubject = null; // 선택 그룹의 '과목 더하기' → 과목표 새 과목 줄에 미리 넣을 값
let groupsOpen = null; // 펼친 카드: 'school' | 그룹 이름 | null
async function showCurriculumGroups(notice) {
  if (!current) { location.hash = '#/'; return; }
  const c = await window.gyojeom.getCurriculum(current.filePath);
  if (readFailed(c)) return;
  const s = c.summary;
  if (!s) {
    app.replaceChildren(el(`<section class="gyo-full">${workHeader('편제표')}${appearance.curriculumEmpty('groups-empty',c.entryYear)}</section>`));
    return;
  }
  const perSem = SEM_NAMES.map((_, i) => s.groups.filter((g) => g.sem === i).length);
  if (groupsSem == null || groupsSem > 5) groupsSem = Math.max(0, perSem.findIndex((n) => n > 0));
  const sem = groupsSem;
  if (groupsOpen && groupsOpen !== 'school' && !s.groups.some((g) => g.name === groupsOpen && g.sem === sem)) groupsOpen = null;
  const school = s.school.filter((x) => x.sems[sem] > 0);
  const groups = s.groups.filter((g) => g.sem === sem);
  const short = (g) => g.name.replace(/^[123]-[12](~[123]-[12])?\s*/, '');
  const dept = (x) => x.dept || x.category.replace(/\(.*\)/, '');
  const pick = (g) => (g.min === g.max ? `${g.min}` : `${g.min}~${g.max}`);
  const schoolSum = `${school.length}과목 · ${school.reduce((a, x) => a + x.sems[sem], 0)}학점`;
  const chips = `<div id="groups-sems" class="flex h-7 gap-2">${SEM_NAMES.map((n, i) => `<button type="button" data-sem="${i}" aria-pressed="${i === sem}" class="groups-sem h-7 rounded-lg px-[10px] text-[13px] ${i === sem ? 'bg-[#f3f3f3] font-semibold' : 'border border-[#e0e0e0]'}">${n}</button>`).join('')}</div>`; // 학기 칩에는 그룹 수를 쓰지 않는다 (사용자 2026-12-29, 피그마 116:650)
  const box = (v) => `<span class="gyo-gbox">${esc(v)}</span>`;
  const head = `<thead><tr><th class="pl-4 text-left">과목</th><th class="g-dept w-[104px] pl-1 text-left">교과(군)</th><th class="w-12">학점</th><th class="w-20 pr-4">개설반수</th></tr></thead>`;
  const viewRow = (x, credit, classes) => `<tr><td class="pl-4">${esc(x.name)}</td><td class="pl-1 text-[#707070]">${esc(x.category??'')}</td><td class="text-center">${credit}</td><td class="pr-4 text-center">${classes ?? ''}</td></tr>`;
  // 기본(보기) 카드
  const schoolView = `<div id="groups-school" class="gyo-gcard" data-open="school">
      <div class="flex h-16 items-center px-4"><h2 class="text-[14px]">학교 지정</h2><span class="ml-auto text-[12px] text-[#707070]">${schoolSum}</span></div>
      <table class="gyo-gtable w-full table-fixed">${head}<tbody>${school.map((x) => viewRow(x, x.sems[sem], x.auto_classes)).join('')}</tbody></table></div>`;
  const groupView = (g) => `<div class="gyo-gcard group-card" data-open="${esc(g.name)}">
      <div class="flex h-16 items-center px-4"><h2 class="text-[14px]">${esc(short(g))}</h2>
        <span class="ml-auto flex items-center gap-2 text-[12px] text-[#707070]">택${box(pick(g))}</span><span class="ml-4 flex items-center gap-2 text-[12px] text-[#707070]">그룹 학점${box(g.credits)}</span></div>
      <table class="gyo-gtable w-full table-fixed">${head}<tbody>${g.subjects.map((x) => viewRow(x, x.credit, x.classes)).join('')}</tbody></table></div>`;
  // 펼친(고치기) 카드
  const fold = (key) => `<button type="button" class="groups-fold text-[12px] text-[#707070] hover:text-[#141414]" data-open="${esc(key)}">${groupsOpen === key ? '접기' : '펼치기'}</button>`;
  const editHead = `<thead><tr><th class="pl-4 text-left">과목</th><th class="w-[104px] text-left">교과(군)</th><th class="w-16 text-left">학점</th><th class="w-20">개설반수</th><th class="w-[136px] text-left">담당 교사 소속</th><th class="w-20 pr-4">교사 수</th></tr></thead>`;
  const deptOptions = [...new Set([...s.school, ...s.groups.flatMap((g) => g.subjects)].map(dept).filter(Boolean))];
  const editRow = (x, credit, classesHint) => `<tr class="detail-row" data-id="${x.id}"><td class="pl-4 font-semibold">${esc(x.name)}</td><td class="text-[#707070]">${esc(x.category.replace(/\(.*\)/, ''))}</td><td>${credit}</td>
      <td><input class="d-classes gyo-gin mx-auto w-16 text-center" inputmode="numeric" value="${esc(x.classes ?? '')}" placeholder="${esc(classesHint ?? '')}"></td>
      <td><input class="d-dept gyo-gin gyo-gselect w-32" list="groups-depts" value="${esc(x.dept ?? '')}" placeholder="${esc(dept(x))}"></td>
      <td class="pr-4"><input class="d-teachers gyo-gin mx-auto w-14 text-center" inputmode="numeric" value="${esc(x.teachers ?? '')}" title="그 과목을 가르칠 수 있는 선생님 수 (시간표 타임 추천에 써요)"></td></tr>`;
  const errBox = (key) => (notice?.errors && notice.key === key ? `<ul id="groups-error-list" class="mx-4 mb-3 list-disc rounded-lg bg-[#fff0f0] p-3 pl-8 text-[#e03131]" role="alert">${notice.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  const savedNote = (key) => (notice?.saved && notice.key === key ? '<span id="groups-saved" class="text-[12px] text-[#2f9e44]">저장했어요.</span>' : '');
  const schoolOpen = groupsOpen === 'school'
    ? `<div id="groups-school" class="gyo-gcard">
        <div class="flex h-16 items-center gap-2 px-4"><h2 class="text-[14px]">학교 지정</h2><span class="text-[13px] text-[#707070]">${schoolSum}</span>${savedNote('school')}
          <label class="ml-auto flex items-center gap-2 text-[12px] text-[#707070]" title="학교 지정 과목의 개설반수를 비워 두면 이 값을 써요">학급수<input id="g-classes" class="gyo-gin w-12 text-center" inputmode="numeric" value="${esc(s.classes ?? '')}"></label><span class="ml-4">${fold('school')}</span></div>
        ${errBox('school')}<table class="gyo-gtable w-full table-fixed">${editHead}<tbody>${school.map((x) => editRow(x, x.sems[sem], x.auto_classes)).join('')}</tbody></table></div>`
    : `<div id="groups-school" class="gyo-gcard"><div class="flex h-[47px] items-center gap-2 px-4"><h2 class="text-[14px]">학교 지정</h2><span class="text-[13px] text-[#707070]">${schoolSum}</span><span class="ml-auto">${fold('school')}</span></div></div>`;
  const check = (g) => {
    const top = g.subjects.map((x) => x.credit).sort((a, b) => b - a).slice(0, g.max).reduce((a, n) => a + n, 0);
    const each = [...new Set(g.subjects.map((x) => x.credit))];
    const say = each.length === 1 ? `택 ${pick(g)} × ${each[0]}학점 = 그룹 학점 ${g.max * each[0]}` : `가장 많이 고르면 ${top}학점`;
    return top === g.credits ? `<p class="text-[12px] text-[#2f9e44]">${say}, 맞아요</p>` : `<p class="text-[12px] text-[#e03131]">${say}, 그룹 학점 ${g.credits}과 달라요</p>`;
  };
  const groupOpen = (g) => (groupsOpen === g.name
    ? `<div class="gyo-gcard group-card group-row" data-from="${esc(g.name)}">
        <div class="flex h-[67px] items-center gap-2 px-4"><div><h2 class="group-title text-[14px]">${esc(g.name)}</h2>${check(g)}</div>${savedNote(g.name)}
          <label class="ml-auto flex items-center gap-2 text-[12px] text-[#707070]">택<input class="g-pick gyo-gin w-12 text-center" value="${esc(pick(g))}"></label>
          <label class="ml-4 flex items-center gap-2 text-[12px] text-[#707070]">그룹 학점<input class="g-credits gyo-gin w-12 text-center" inputmode="numeric" value="${esc(g.credits ?? '')}"></label>
          <div class="relative ml-2"><button type="button" class="group-menu-btn flex h-8 w-8 items-center justify-center rounded-lg text-[#707070] hover:bg-[#f3f3f3]" aria-haspopup="menu" aria-label="그룹 설정">⋯</button>
            <div class="group-menu gyo-menu" role="menu" hidden>
              <button type="button" role="menuitem" class="group-rename">이름 바꾸기</button>
              <p class="px-2 pt-2 text-[12px] text-[#707070]">학기 옮기기</p>
              <div class="flex gap-1 px-2 pb-2 pt-1">${SEM_NAMES.map((n, i) => `<button type="button" class="g-move h-7 shrink-0 whitespace-nowrap rounded-lg px-2 text-[12px] ${i === g.sem ? 'bg-[#f3f3f3] font-semibold' : 'border border-[#e0e0e0]'}" data-sem="${i}" ${i === g.sem ? 'disabled' : ''}>${n}</button>`).join('')}</div>
              <button type="button" role="menuitem" class="group-remove text-[#e03131] disabled:text-[#adadad]" ${g.subjects.length ? 'disabled title="과목이 있는 그룹은 과목을 옮긴 뒤 지울 수 있어요"' : ''}>그룹 지우기</button></div></div>
          <span class="ml-2">${fold(g.name)}</span></div>
        ${errBox(g.name)}<table class="gyo-gtable w-full table-fixed">${editHead}<tbody>${g.subjects.map((x) => editRow(x, x.credit, '')).join('')}</tbody></table>
        <div class="flex h-[45px] items-center gap-3 px-4"><button type="button" class="group-subject-add h-7 rounded-lg bg-[#f3f3f3] px-3 text-[13px] font-semibold">과목 더하기</button>
          <span class="text-[12px] text-[#707070]">개설 ${g.subjects.reduce((a, x) => a + (x.classes ?? 0), 0)}반 · 교과(군) ${new Set(g.subjects.map(x=>x.category)).size}개</span>
</div></div>`
    : `<div class="gyo-gcard group-card group-row" data-from="${esc(g.name)}"><div class="flex h-[47px] items-center gap-2 px-4"><h2 class="text-[14px]">${esc(g.name)}</h2>
        <span class="text-[13px] text-[#707070]">택${pick(g)} · ${g.credits}학점 · ${g.subjects.length}과목</span><span class="ml-auto">${fold(g.name)}</span></div></div>`);
  const body = groupsOpen
    ? `<div id="groups-list" class="mt-3 flex flex-col gap-3">${schoolOpen}${groups.map(groupOpen).join('')}
        <div><button type="button" id="group-add" class="${btnGhost}">그룹 더하기</button></div></div>`
    : `<div id="groups-list" class="mt-4 grid grid-cols-2 items-start gap-4"><div>${schoolView}</div><div class="flex flex-col gap-4">${groups.map(groupView).join('')}
        ${groups.length ? '' : `<div class="gyo-gcard p-4 text-[13px] text-[#707070]">${SEM_NAMES[sem]}에는 선택 그룹이 없어요. <button type="button" id="group-add" class="text-[#4c6ef5] hover:underline">그룹 더하기</button></div>`}</div></div>`;
  app.replaceChildren(el(`<section class="gyo-groups">${workHeader('편제표', { action: `<a href="#/curriculum/view" class="${btnGhost}">내보내기</a>` })}
    ${chips}<datalist id="groups-depts">${deptOptions.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>${body}</section>`));
  document.querySelectorAll('.groups-sem').forEach((b) => b.addEventListener('click', () => { groupsSem = Number(b.dataset.sem); groupsOpen = null; showCurriculumGroups(); }));
  document.querySelectorAll('#groups-list > div > .gyo-gcard[data-open], #groups-list > div > div > .gyo-gcard[data-open]').forEach((card) => card.addEventListener('click', () => { groupsOpen = card.dataset.open; showCurriculumGroups(); }));
  document.querySelectorAll('.groups-fold').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); groupsOpen = groupsOpen === b.dataset.open ? null : b.dataset.open; showCurriculumGroups(); }));

  // 고치면 바로 저장: 지금 편제표 값에 바꾼 칸만 얹어 보낸다
  const base = () => ({
    classes: s.classes ?? '',
    groups: s.groups.map((g) => ({ from: g.name, name: g.name, sem: g.sem, min: g.min, max: g.max, credits: g.credits })),
    details: [...s.school, ...s.groups.flatMap((g) => g.subjects)].map((x) => ({ id: x.id, classes: x.classes ?? '', dept: x.dept ?? '', teachers: x.teachers ?? '' })),
  });
  const save = async (key, change, after) => {
    const input = base();
    change(input);
    const res = await window.gyojeom.saveCurriculumGroups(current.filePath, input);
    if (res.errors) { // 넣은 값을 지우지 않도록 다시 그리지 않고 그 카드에 이유만 보인다
      document.getElementById('groups-error-list')?.remove();
      const card = key === 'school' ? document.getElementById('groups-school') : document.querySelector(`.group-row[data-from="${CSS.escape(key)}"]`);
      card?.querySelector('table')?.before(el(`<ul id="groups-error-list" class="mx-4 mb-3 list-disc rounded-lg bg-[#fff0f0] p-3 pl-8 text-[#e03131]" role="alert">${res.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`));
      return;
    }
    after?.();
    showCurriculumGroups({ saved: true, key: groupsOpen });
  };
  const keyOf = (node) => (node.closest('.group-row')?.dataset.from ?? 'school');
  document.querySelectorAll('.detail-row input').forEach((inp) => inp.addEventListener('change', () => {
    const tr = inp.closest('.detail-row');
    save(keyOf(tr), (input) => {
      const d = input.details.find((x) => x.id === Number(tr.dataset.id));
      d.classes = tr.querySelector('.d-classes').value.trim(); d.dept = tr.querySelector('.d-dept').value.trim(); d.teachers = tr.querySelector('.d-teachers').value.trim();
    });
  }));
  document.getElementById('g-classes')?.addEventListener('change', (e) => save('school', (input) => { input.classes = e.target.value.trim(); }));
  // 그룹 고치기: 택·그룹 학점은 머리 칸에서, 이름·학기는 ⋯ 목록에서
  const saveGroup = (card, change) => {
    const from = card.dataset.from;
    const g0 = s.groups.find((x) => x.name === from);
    const v = { name: from, sem: g0.sem, pick: card.querySelector('.g-pick').value, credits: card.querySelector('.g-credits').value.trim(), ...change };
    save(from, (input) => {
      const g = input.groups.find((x) => x.from === from);
      const [lo, hi = lo] = String(v.pick).split(/[~-]/).map((x) => x.trim());
      Object.assign(g, { name: v.name, sem: v.sem, min: lo, max: hi, credits: v.credits });
    }, () => { groupsOpen = v.name; groupsSem = Number(v.sem); });
  };
  document.querySelectorAll('.group-row input.g-pick, .group-row input.g-credits').forEach((inp) => inp.addEventListener('change', () => saveGroup(inp.closest('.group-row'), {})));
  document.querySelectorAll('.group-menu-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = b.nextElementSibling;
    menu.hidden = !menu.hidden;
    if (!menu.hidden) document.addEventListener('click', function close(ev) { if (!menu.contains(ev.target)) { menu.hidden = true; document.removeEventListener('click', close); } });
  }));
  document.querySelectorAll('.g-move').forEach((b) => b.addEventListener('click', () => {
    const card = b.closest('.group-row');
    const i = Number(b.dataset.sem);
    saveGroup(card, { sem: i, name: card.dataset.from.replace(/^[123]-[12]/, SEM_NAMES[i]) }); // 학기를 옮기면 이름 앞 학기도 따라 바꾼다
  }));
  document.querySelectorAll('.group-rename').forEach((b) => b.addEventListener('click', () => {
    const card = b.closest('.group-row');
    card.querySelector('.group-menu').hidden = true;
    const title = card.querySelector('.group-title');
    const inp = el(`<input class="g-name gyo-gin w-40 font-semibold" value="${esc(card.dataset.from)}" aria-label="그룹 이름">`);
    title.replaceWith(inp);
    inp.focus(); inp.select();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') showCurriculumGroups(); });
    inp.addEventListener('change', () => saveGroup(card, { name: inp.value.trim() }));
  }));
  document.querySelectorAll('.group-remove').forEach((b) => b.addEventListener('click', () => {
    const from = b.closest('.group-row').dataset.from;
    save(from, (input) => { input.groups = input.groups.filter((x) => x.from !== from); }, () => { groupsOpen = 'school'; });
  }));
  document.getElementById('group-add')?.addEventListener('click', (e) => {
    e.stopPropagation();
    // 새 그룹 이름: 이 학기에서 아직 안 쓴 첫 글자로 '2-1 C그룹', 택 1 · 그룹 학점 4로 만든 뒤 펼친다
    const used = s.groups.map((g) => g.name.match(/([A-Z])그룹/)?.[1]);
    const letter = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !used.includes(l)) ?? '';
    const name = `${SEM_NAMES[sem]} ${letter}그룹`;
    save('new', (input) => { input.groups.push({ from: null, name, sem, min: 1, max: 1, credits: 4 }); }, () => { groupsOpen = name; });
  });
  document.querySelectorAll('.group-subject-add').forEach((b) => b.addEventListener('click', () => {
    // 과목표의 새 과목 줄을 이 그룹으로 미리 골라 연다
    pendingSubject = { area: '학생선택', group: b.closest('.group-row').dataset.from };
    location.hash = '#/curriculum';
  }));
}

// S54 편제표 기준 타임 추천. 조회 조건은 이 화면에서만 쓴다.
async function showPlans() {
  if (!current) { location.hash = '#/'; return; }
  const file = current.filePath;
  app.replaceChildren(el(`<section>${workHeader('편제표')}
    <div id="plan-controls" class="flex flex-wrap items-center gap-4">
      <label>학기 <select id="plan-sem">${SEM_NAMES.map((n, i) => `<option value="${i}">${n[0]}학년 ${n[2]}학기</option>`).join('')}</select></label>
      <label>주당 수업 <select id="plan-week">${[32, 33, 34, 35].map((n) => `<option value="${n}" ${n === 34 ? 'selected' : ''}>${n}교시</option>`).join('')}<option value="other">직접 입력</option></select></label>
      <label id="plan-custom-label" hidden><input aria-label="주당 교시 직접 입력" type="number" min="1" step="1" id="plan-custom" class="w-20"> 교시</label>
      <label id="plan-together-label" hidden>체육 동시 수업 <input aria-label="체육 동시 수업 반 수" type="number" min="1" step="1" id="plan-together" class="w-14"> 반 <span class="text-xs text-[#707070]">시설 한계 · 비우면 교사 수만 봐요</span></label>
      <label class="flex items-center gap-2"><input type="checkbox" id="plan-base">타임마다 이동반 수를 기준반 수 이상으로 편성</label>
      <label id="plan-swap-label" class="flex items-center gap-2" hidden><input type="checkbox" id="plan-swap" checked>음악·미술 두 학기 반드시 바꿔 듣기 <span id="plan-swap-hint" class="text-xs text-[#707070]"></span></label>
      <button type="button" class="${btnGhost}" id="plan-annual">1·2학기 통합 계산</button>
      <a class="ml-auto text-[#4c6ef5] hover:underline" href="#/curriculum/groups">선택 그룹 수정</a>
    </div><div id="plan-result" class="mt-4" aria-live="polite"></div></section>`));
  const controls = document.getElementById('plan-controls');
  const result = document.getElementById('plan-result');
  const sem = document.getElementById('plan-sem');
  const week = document.getElementById('plan-week');
  const custom = document.getElementById('plan-custom');
  const base = document.getElementById('plan-base');
  // S57 2+2 학교: 체육 동시 수업 반 수(시설)와 음악·미술 바꿔 듣기를 보내 여러 안을 받는다 (피그마 583:23628)
  const together = document.getElementById('plan-together');
  const swap = document.getElementById('plan-swap');
  const extra = () => ({ options: true, together: Number(together.value) || undefined, swap: swap.checked });
  let request = 0;
  async function render(first = false) {
    const id = ++request;
    custom.parentElement.hidden = week.value !== 'other';
    const weekly = Number(week.value === 'other' ? custom.value : week.value);
    if (!Number.isSafeInteger(weekly) || weekly < 1) {
      result.textContent = '주 교시는 1 이상의 정수로 넣어 주세요.';
      return;
    }
    result.textContent = '타임 구성을 비교하고 있어요.';
    const r = await window.gyojeom.getPlans(file, first ? null : Number(sem.value), weekly, base.checked, extra());
    if (!result.isConnected || id !== request || readFailed(r)) return;
    if (r.empty) {
      controls.hidden = true;
      result.innerHTML = emptyState('plans-empty','편제표를 먼저 올려 주세요','과목과 학점을 읽으면 학기별 타임을 추천해요.',[['#/curriculum','과목표에서 시작하기']]);
      return;
    }
    sem.value = String(r.sem);
    together.parentElement.hidden = !r.mobile;
    swap.parentElement.hidden = !r.arts?.shown;
    if (r.arts?.locked) swap.checked = true;
    swap.disabled = !!r.arts?.locked;
    document.getElementById('plan-swap-hint').textContent = r.arts?.locked ? '두 학기 과목명이 같아 항상 바꿔 들어요' : '';
    // 여러 안 카드: 시험 배정 미배정·공강·학년 전체 이동 시간·체육 동시 수업과 교점 순위 이유
    const option = (x) => {
      const top = x.rank === 'A', unassigned = x.trial?.unassigned;
      const rows = [['시험 배정 미배정', x.students ? '신청 개수 확인 필요' : unassigned == null ? '미검증' : unassigned + '명', unassigned > (r.picks[0].trial?.unassigned ?? 0)],
        ['학생 공강', Number(x.gap.avg.toFixed(1)) + '교시'], ['학년 전체 이동 시간', x.total + '교시'],
        ['체육 동시 수업', x.sport == null ? '자료 없음' : '최대 ' + x.sport + '반'], ['가장 빠듯한 과목', x.tight?.name ?? '자료 없음']];
      // 간격 (피그마 610:24382): 카드 안 16px. 카드가 넓으면(안 1개) 비교 값을 칸으로 나란히, 좁으면 이름·값 한 줄씩
      return `<article class="plan-card @container flex min-w-0 flex-col gap-4 rounded-xl border p-5 ${top ? 'border-[#4c6ef5] bg-[#f5f8ff]' : 'border-[#e0e0e0]'}">
        <h2 class="flex flex-wrap items-center gap-2"><span class="${top ? 'text-[#4c6ef5]' : ''}">${x.rank}안</span>
          <span class="text-xs font-medium text-[#707070]">${esc(x.kind === 'mobile' && x.method === '통합 이동반' ? '통합 이동반 (2+2)' : x.method)}</span>
          ${top ? '<span class="rounded-full bg-[#4c6ef5]/10 px-2 text-xs font-semibold text-[#4c6ef5]">교점 추천</span>' : ''}</h2>
        <p class="text-xs font-semibold" ${x.method === '통합 이동반' ? 'id="mobile-load"' : ''}>${esc(x.studentLoad ?? '')}</p>
        <div class="flex flex-wrap gap-1.5">${x.groups[0].blocks.map((b, i) => `<span class="rounded-md bg-[#edf0f5] px-2.5 py-1 text-xs font-semibold">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]} · ${b.width}교시</span>`).join('')}</div>
        <dl class="grid gap-2 border-t border-[#e0e0e0] pt-4 @min-[640px]:[grid-template-columns:repeat(auto-fit,minmax(120px,1fr))]">${rows.map(([k, v, warn]) =>
          `<div class="flex flex-wrap justify-between gap-1 @min-[640px]:flex-col @min-[640px]:justify-start @min-[640px]:gap-0.5 @min-[640px]:rounded-lg @min-[640px]:bg-white @min-[640px]:px-3 @min-[640px]:py-2.5"><dt class="text-[#707070] @min-[640px]:text-xs">${k}</dt><dd class="font-semibold @min-[640px]:text-[15px] ${warn ? 'text-amber-800' : ''}">${esc(v)}</dd></div>`).join('')}</dl>
        <p class="whitespace-pre-line text-[13px] leading-5 text-[#505050]">${esc(x.reason)}</p>
        <div class="mt-auto"><button class="${btn} disabled:opacity-50" data-plan="${x.rank}" ${x.students ? 'disabled' : ''}>${x.students ? '신청 조정 필요' : x.rank + '안 분반에 적용'}</button></div></article>`;
    };
    const card = (x) => {
      const gap = x.gap.min === x.gap.max ? `${x.gap.min}교시` : `${x.gap.min}~${x.gap.max}교시 · 평균 ${Number(x.gap.avg.toFixed(1))}`;
      let index = 0;
      const nextName = () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[index++] ?? index;
      const checks = !r.students ? [] : !r.mobile ? [['미배정 학생', x.students + '명']] :
        x.students ? [['신청 개수 확인 필요', x.students + '명']] :
        r.trial?.unassigned == null ? [['학생별 분반 배치', '미검증']] :
        [['시간 충돌', r.trial.blocked + '명'], ['시험 배정 미배정', r.trial.unassigned + '명'],
        ...(r.trial.coverage?[[r.trial.coverage.times+'교시 모두 채운 학생',r.trial.coverage.complete+' / '+r.trial.coverage.total+'명']]:[])];
      return `<article class="plan-card flex min-w-0 flex-col rounded-xl border p-4 ${x.rank === 'A' ? 'border-[#4c6ef5] bg-[#f5f8ff]' : 'border-[#e0e0e0]'}">
        <h2 class="mb-3 flex flex-wrap items-center gap-2"><span class="${x.rank === 'A' ? 'text-[#4c6ef5]' : ''}">${x.rank}안</span>
          <span class="text-xs font-medium text-[#707070]">${esc(x.method)}</span></h2>
        ${x.groups.map((g, i) => `<div class="mb-3"><div class="mb-1 text-xs text-[#707070]">${esc(r.names[i])}</div>
          ${r.mobile ? `<p class="mb-2 font-semibold" id="mobile-load">${esc(r.studentLoad)}</p>` : ''}
          <div class="flex flex-wrap gap-1">${g.blocks.map((b) => `<span class="rounded-md bg-[#edf0f5] px-2 py-1 font-semibold">${nextName()} · ${b.width}${r.mobile ? '교시' : b.split ? ' (' + b.width / 2 + '+' + b.width / 2 + ')' : ''}</span>`).join('')}</div></div>`).join('')}
        <dl class="mt-auto space-y-2 border-t border-[#e0e0e0] pt-3">
          ${[...checks, [r.mobile ? '모두 배정될 때 공강' : '학생 공강', x.students === r.students ? '계산 불가' : gap], [r.mobile ? '통합 타임 외 시간' : '고정 시간', x.periods + '교시'], ['가장 빠듯한 과목', x.tight?.name ?? '자료 없음']].map(([k, v]) =>
            `<div class="flex flex-wrap justify-between gap-1"><dt class="text-[#707070]">${k}</dt><dd class="font-semibold">${esc(v)}</dd></div>`).join('')}
        </dl><p class="mt-3 min-h-10 text-xs leading-5 ${x.count ? 'font-semibold text-amber-800' : 'text-[#505050]'}">${esc(x.reason)}</p>
        ${r.students ? `<button class="${btn} mt-3 disabled:opacity-50" data-plan="${x.rank}" ${x.students ? 'disabled' : ''}>${x.students ? '신청 조정 필요' : r.mobile && r.trial?.unassigned !== 0 ? '분반 초안으로 적용' : x.rank + '안 분반에 적용'}</button>` : ''}</article>`;
    };
    result.innerHTML = `<div class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-[#f5f5f5] px-4 py-3">
      <strong>${r.budget < 0 ? Math.abs(r.budget) + '교시 부족' : (r.mobile ? '통합 이동반에 ' : '선택 수업에 ') + r.budget + '교시 사용 가능'}</strong><span>주 ${weekly}교시 − 창체 ${r.cca} − ${r.mobile ? '그 밖의 학교 지정' : '학교 지정'} ${r.required}</span>
      <span class="ml-auto">기준반 ${r.classes ? r.classes + '개' : '미입력'}</span></div>
      ${r.message ? `<p role="status">${esc(r.message)}</p>` : `
        <h2 class="mb-1">${!r.picks.length ? '조건에 맞는 구성이 없어요' : r.options ? '타임 구성 비교 · ' + r.picks.length + '개 안' : r.mobile ? '통합 이동반 배치' : '타임 구성 비교'}</h2>
        <p class="mb-3 text-[#707070]">${r.options ? `수강신청 ${r.students}명으로 안마다 분반을 시험 배정했어요.<br>미배정이 적은 안부터, 같으면 학생 공강·학년 전체 이동 시간이 적은 순으로 순위를 매겼어요.` : r.students ? `수강신청 ${r.students}명 기준 · 미배정 학생이 적은 안부터 보여요. 공강은 배치 가능한 학생 기준이며 실제 분반과 정원에 따라 달라질 수 있어요.` : '편제표 기준 · 타임 옆 숫자는 주당 교시 수예요. 조합 제한이 적은 안부터 공강, 구성의 단순함, 교사 여유 순으로 비교했어요.'}</p>
        <p role="alert" class="text-red-700" id="plan-error"></p>
        <div class="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(230px,1fr))]">${r.picks.map(r.options ? option : card).join('')}</div>
        <div id="plan-weekly" class="gyo-panel mt-5"></div>
        ${r.picks.length ? r.missing.map((m) => `<p class="mt-3 text-[#707070]">${esc(m)}</p>`).join('') : ''}
        ${r.preview ? `<div class="mt-4 flex flex-wrap gap-3">${r.staff.map((s) => `<div class="flex-1 rounded-lg bg-[#f5f5f5] px-4 py-3"><strong>${esc(s.name)} · ${s.classes}분반</strong><p class="mt-1">${s.teachers == null ? '교사 수 미입력' : '교사 ' + s.teachers + '명'} · 주 총 ${s.hours}교시</p></div>`).join('')}</div>
          <details open class="mt-4" id="mobile-preview"><summary class="cursor-pointer font-semibold">학교 지정 이동반 배치 예시 · ${r.preview.length}분반</summary>
          <table class="mt-2 w-full text-left"><thead><tr><th>연결 분반</th><th>함께 듣는 수업</th><th>${esc(r.pe)}</th></tr></thead>
          <tbody>${r.preview.map((row, i) => `<tr class="border-b"><td>${i + 1}반</td><td>${esc(row.course)} · ${esc(row.left)}</td><td>${esc(row.right)}</td></tr>`).join('')}</tbody></table></details>` : ''}
        ${r.notes.map((n) => `<p class="mt-2 text-amber-800">${esc(n)}</p>`).join('')}
        <details id="plan-rejected" class="gyo-panel mt-5"><summary class="cursor-pointer font-semibold">제외한 구성과 이유 · ${r.rejected.length}건</summary>
          <div id="plan-rows"></div></details>`}
      <details id="plan-intensive" class="gyo-panel mt-5"><summary class="cursor-pointer font-semibold">학기 집중이수로 바꿔 보기</summary>
        <p class="mt-2 text-[#707070]">두 학기에 나눠 듣는 학교 지정 과목을 한 학기에 몰아 들으면 두 학기 A안이 어떻게 달라지는지 비교해요. 체육은 매 학기 편성이라 빼요.</p>
        <div id="intensive-rows" class="mt-2"></div><p role="alert" class="text-red-700" id="intensive-error"></p></details>`;
    const preview=result.querySelector('#mobile-preview');
    if(preview)import('./mobile-explain.mjs').then(m=>m.mount(preview,r,{esc,btn,btnGhost}));
    const intensiveBox = result.querySelector('#plan-intensive');
    intensiveBox.ontoggle = async () => {
      const rows = intensiveBox.querySelector('#intensive-rows');
      if (!intensiveBox.open || rows.dataset.done) return;
      rows.dataset.done = '1';
      rows.textContent = '두 학기를 다시 계산하고 있어요.';
      const x = await window.gyojeom.intensivePlans(file, r.sem, weekly, base.checked);
      if (!rows.isConnected) return;
      if (x.error || x.empty) { rows.textContent = x.error ?? '편제표가 아직 없어요.'; return; }
      const term = (t) => t.ok ? `공강 평균 ${Number(t.gap.toFixed(1))}교시${t.count ? ' · 조합 제한 ' + t.count + '개' : ''}${t.students ? ' · 막힘 ' + t.students + '명' : ''}` : '안 없음';
      if (!x.options.length) { rows.textContent = '두 학기에 나눠 듣는 학교 지정 과목이 없어요.'; return; }
      rows.innerHTML = `<table class="w-full text-left"><thead><tr><th>과목</th><th>바꾸면</th>${x.names.map((n) => `<th>${esc(n)}</th>`).join('')}<th>결과</th><th></th></tr></thead>
        <tbody><tr class="border-b text-[#707070]"><td class="pr-3">지금</td><td class="pr-3"></td>${x.before.map((t) => `<td class="pr-3">${esc(term(t))}</td>`).join('')}<td></td><td></td></tr>
        ${x.options.map((o, i) => `<tr class="intensive-row border-b"><td class="pr-3">${esc(o.name)} ${o.from.join('+')}</td><td class="pr-3">${esc(x.names[o.to - x.first])} ${o.credit}학점</td>
          ${o.terms.map((t) => `<td class="pr-3">${esc(term(t))}</td>`).join('')}<td class="pr-3 ${o.better ? 'font-semibold text-[#2b8a3e]' : 'text-[#707070]'}">${esc(o.text)}</td>
          <td><button type="button" class="${btnGhost}" data-intensive="${i}">편제표에 반영</button></td></tr>`).join('')}</tbody></table>`;
      for (const b of rows.querySelectorAll('[data-intensive]')) b.onclick = async () => {
        const o = x.options[Number(b.dataset.intensive)];
        b.disabled = true;
        const res = await window.gyojeom.applyIntensive(file, o.id, o.to);
        if (!b.isConnected) return;
        b.disabled = false;
        if (res.error) intensiveBox.querySelector('#intensive-error').textContent = res.error;
        if (res.ok) render();
      };
    };
    if (r.picks?.length) window.mountWeek(result.querySelector('#plan-weekly'), r, weekly, file);
    if (r.weekSubjects?.length) window.mountWeekTeachers(result,r,file,render);
    import('./ai.mjs').then((m) => m.plansAi({ file, result, r, weekly, base: base.checked, semName: `${SEM_NAMES[r.sem][0]}학년 ${SEM_NAMES[r.sem][2]}학기`, esc, btn, btnGhost }));
    for (const button of result.querySelectorAll('[data-plan]')) button.onclick = async () => {
      const plan = r.picks.find((x) => x.rank === button.dataset.plan);
      button.disabled = true;
      const res = await window.gyojeom.applyPlan(file, r.sem, weekly, base.checked, plan.rank, plan.groups.map((g) => g.label), extra());
      if (!button.isConnected) return;
      button.disabled = false;
      if (res.error) result.querySelector('#plan-error').textContent = res.error;
      if (res.ok) location.hash = '#/work/sections';
    };
    const details = result.querySelector('#plan-rejected');
    if (details && r.options && r.rejected.length) details.open = true;
    if (details) details.ontoggle = () => {
      const rows = details.querySelector('#plan-rows');
      if (!details.open || rows.childElementCount) return;
      rows.innerHTML = `<table class="mt-2 w-full text-left"><thead><tr><th>그룹</th><th>타임 구성</th><th>제외 이유</th></tr></thead>
        <tbody>${r.rejected.map((x) => `<tr class="border-b"><td class="pr-3">${esc(x.name)}</td><td class="pr-3">${esc(x.label)}</td><td>${esc(x.reason)}</td></tr>`).join('')}</tbody></table>`;
    };
  }
  document.getElementById('plan-annual').onclick=async()=>{
    const opts={weekly:Number(week.value==='other'?custom.value:week.value),base:base.checked};
    const annual=document.createElement('div');
    annual.className='gyo-annual';
    const back=()=>{
      annual.remove();
      controls.hidden=result.hidden=false;
      document.getElementById('plan-annual')?.focus();
    };
    controls.hidden=result.hidden=true;
    result.after(annual);
    annual.innerHTML=`<div class="an-heading"><h2>연간 이동반 검토</h2>
      <button type="button" class="${btnGhost}" id="annual-close">학기별 추천으로</button></div>
      <div class="an-content" role="status">두 학기 신청과 교사 조건을 확인하고 있어요…</div>`;
    const close=annual.querySelector('#annual-close');
    close.onclick=back;
    const body=annual.querySelector('.an-content');
    const r=await window.gyojeom.annualPlan(file,opts);
    if(!annual.isConnected)return;
    if(r.error){body.textContent=r.error;return}
    const s=r.summary;
    const can=s.ready&&!r.checks.some(c=>c.blocked);
    const pending=[s.rooms<s.total&&'기준반',s.terms.some(t=>t.missingCaps)&&'분반 정원',r.checks.some(c=>c.messages.length)&&'담당 교사'].filter(Boolean);
    const draft=pending.length>0;
    const missed=n=>`<span class="${n?'an-error':'an-ok'}">${n}명</span>`;
    body.removeAttribute('role');
    body.innerHTML=`<p>학생 ${s.total}명 · 기준반 ${s.rooms===s.total?'전원 유지':(s.total-s.rooms)+'명 미입력'} · 음악·미술 교차 ${s.switched}명</p>
      <table aria-label="학기별 배정 결과">
        <thead><tr><th>학기</th><th>이동 수업</th><th>배정 완료</th><th>미배정</th><th>분반 인원</th><th>정원 미입력</th></tr></thead>
        <tbody>${s.terms.map((t,i)=>`<tr><th scope="row">${i+1}학기</th><td>주 ${t.times}교시</td><td>${t.complete}명</td>
          <td>${missed(t.missing)}</td><td>${t.smallest}~${t.largest}명</td><td>${t.missingCaps}개 분반</td></tr>`).join('')}</tbody>
      </table>
      ${s.missing?`<p>한 학기 이상 미배정 ${s.missing}명 · 그중 두 학기 모두 미배정 ${s.both}명</p>`:''}
      <h3>배정안 비교</h3>
      <table aria-label="배정안 비교"><thead><tr><th>음악·미술 배정안</th><th>1학기 미배정</th><th>2학기 미배정</th></tr></thead>
        <tbody>${s.scores.map(x=>`<tr ${s.selected===x.name?'class="an-selected"':''}><td>${esc(x.name)}${s.selected===x.name?' <span>선택됨</span>':''}</td><td>${x.terms[0]}명</td><td>${x.terms[1]}명</td></tr>`).join('')}</tbody>
      </table>
      <h3>교사 주간표</h3>
      ${r.checks.map((c,i)=>`<details><summary>${i+1}학기 <span class="${c.blocked?'an-error':c.messages.length?'an-warning':'an-ok'}">●</span> ${esc(c.status)}</summary>
        ${c.messages.map(msg=>`<p>${esc(msg)}</p>`).join('')||'<p>현재 담당 교사와 잠금 조건으로 시험했어요.</p>'}</details>`).join('')}
      <div class="an-foot"><div><div role="status" id="annual-msg">${!can?'미배정과 충돌 항목을 확인해 주세요.':draft?pending.join('·')+' 확인 전이라 초안으로 저장돼요.':'두 학기 분반과 학생 배정을 함께 저장해요.'}</div>
        <p>기존 배정은 버전에 남아요. 교사 주간표는 다시 만들어 주세요.</p></div>
        ${can?`<button type="button" class="${btn}" id="annual-apply">${draft?'연간 초안 적용':'두 학기 배정 적용'}</button>`:''}</div>`;
    const apply=annual.querySelector('#annual-apply');
    if(apply)apply.onclick=async()=>{
      apply.disabled=close.disabled=true;
      const answer=await window.gyojeom.annualPlan(file,{...opts,apply:true,token:r.token});
      if(!annual.isConnected)return;
      if(answer.error){
        const msg=annual.querySelector('#annual-msg');
        msg.className='an-error';msg.textContent=answer.error;
        apply.disabled=close.disabled=false;
        return;
      }
      renderSide();location.hash='#/work/assign';
    };
  };
  custom.oninput = () => render();
  controls.addEventListener('change', (e) => {
    if (e.target === custom) return;
    render();
    if (e.target === week && week.value === 'other') custom.focus();
  });
  await render(true);
}

// S23 학점 기준 — 상태: 편제표 없음(과목표에서 시작) / 학기별 합계 + 창체 시수 + 기준 숫자 + 필수 이수 학점 + 과목 기준표
async function showCurriculumStandards(notice) {
  if (!current) { location.hash = '#/'; return; }
  const c = await window.gyojeom.getCurriculum(current.filePath);
  if (readFailed(c)) return;
  const s = c.summary;
  const num = (cls, v, extra = '') => `<input class="${cls} block w-16 text-center" value="${esc(v ?? '')}" ${extra}>`; // 숫자·입력칸은 모두 가운데 (사용자 2026-12-29, 피그마 368:23112)
  const sum = (list) => list.reduce((a, n) => a + n, 0);
  const section = (title, html, note = '') => `<div class="mt-6 border-t border-[#e0e0e0] pt-6"><h2 class="mb-1">${title}</h2>${note ? `<p class="mb-3 text-[#707070]">${note}</p>` : ''}${html}</div>`;
  const semHead = (first, last = '합계') => `<thead><tr class="border-b text-left"><th class="py-1">${first}</th>${SEM_NAMES.map((n) => `<th class="px-2 text-center">${n}</th>`).join('')}<th class="px-2 text-center">${last}</th></tr></thead>`;
  const body = !s
    ? `${appearance.curriculumEmpty('standards-empty',c.entryYear)}`
    : (() => {
      const st = s.standards;
      const all = [...s.school.map((x) => [x, '학교 지정']), ...s.groups.flatMap((g) => g.subjects.map((x) => [x, g.name]))];
      return `<form id="standards-form" class="gyo-panel">
      <h2 class="mb-2">학기별 학점 합계</h2>
      <table id="sem-totals" class="w-full table-fixed text-sm">${semHead('구분')}
        <tbody>${[['교과', s.totals], ['창체', s.ccaTotals], ['계', s.totals.map((n, i) => n + s.ccaTotals[i])]].map(([name, list]) =>
          `<tr class="border-b ${name === '계' ? 'bg-[#edf2ff] font-semibold' : ''}"><td class="py-1">${name}</td>${list.map((n) => `<td class="px-2 text-center">${n}</td>`).join('')}<td class="px-2 text-center font-semibold">${sum(list)}</td></tr>`).join('')}</tbody>
      </table>
      <p class="mt-2 text-[#707070]">기준: 교과 ${st.subject} · 창체 ${st.cca} · 총 ${st.total}학점 이상. 맞는지 따져 보기는 점검에서 해요.</p>
      ${section('창체 학기별 시수', `<table id="cca-table" class="w-full table-fixed text-sm">${semHead('활동')}
        <tbody>${s.cca.map((r) => `<tr class="cca-row border-b"><td class="py-1 pr-2">${esc(r.name)}</td>${r.sems.map((n) => `<td class="px-2"><input class="cca-sem mx-auto block w-16 text-center" value="${esc(n || '')}"></td>`).join('')}<td class="px-2 text-center">${r.credit}</td></tr>`).join('')}</tbody>
        </table>`, '학기마다 창체 합은 9 이하로 넣어요.')}
      ${section('기준 학점', `<div class="flex flex-wrap gap-6">
        ${[['total', '총 이수', st.total], ['subject', '교과', st.subject], ['cca', '창체', st.cca], ['kme_max', '국·수·영 합 상한', st.kme_max]].map(([k, label, v]) =>
          `<label class="flex items-center gap-2">${label} ${num('', v, `id="st-${k}"`)}</label>`).join('')}</div>`, '2022 개정 교육과정 기본값이에요. 시·도 지침이 다르면 고쳐 주세요.')}
      ${section('교과(군)별 필수 이수 학점', `<div class="flex flex-wrap gap-6">
        ${s.areas.map((a) => `<label class="flex items-center gap-2">${a} ${num('st-req', st.required[a], `data-area="${esc(a)}"`)}</label>`).join('')}</div>`,
        `${esc(st.kind ?? '일반고')} 기준 (학교 정보의 학교 유형) · 합계 ${sum(s.areas.map((a) => st.required[a]))}학점. 한국사는 사회와 따로, 기술·가정/정보·제2외국어/한문·교양은 생활·교양으로 세요.${st.kind === '특성화고' ? ' 국·수·영과 사회·과학은 합쳐서 세요.' : ''}`)}
      ${section('과목 기준표 <a href="#/curriculum/rules" id="rules-link" class="ml-2 text-[13px] font-normal text-[#4c6ef5] hover:underline">2022 개정 과목 전체 보기 →</a>', `<table id="base-table" class="w-full text-sm">
        <thead><tr class="border-b text-left"><th class="py-1">구분</th><th>과목</th><th>교과(군)</th><th class="px-2 text-center">편성 학점</th><th class="px-2 text-center">기준 학점</th><th class="px-2 text-center">최소</th><th class="px-2 text-center">최대</th></tr></thead>
        <tbody>${all.map(([x, where]) => `<tr class="base-row border-b" data-id="${x.id}"><td class="py-1 pr-2 text-[#707070]">${esc(where)}</td><td class="pr-2">${esc(x.name)}</td>
          <td class="pr-2 text-[#707070]">${esc(x.category)}</td><td class="px-2 text-center">${x.credit}</td>
          <td class="px-2">${num('b-base mx-auto', x.base)}</td><td class="px-2">${num('b-min mx-auto', x.min_credit)}</td><td class="px-2">${num('b-max mx-auto', x.max_credit)}</td></tr>`).join('')}</tbody>
        </table>`, '과목마다 운영할 수 있는 최소·최대 학점을 넣으면 점검에서 편성 학점이 그 안에 있는지 봐요. 비워 두면 보지 않아요.')}
      <div id="standards-errors"></div>
      <div class="mt-4 flex items-center gap-3"><button id="standards-save" class="${btn}">저장</button>${notice ? `<span id="standards-saved" class="text-[#2f9e44]">${esc(notice)}</span>` : ''}</div>
    </form>`;
    })();
  app.replaceChildren(el(`<section class="${body.includes('gyo-empty-guide')?'gyo-full':''}">${workHeader('편제표')}${body}</section>`));
  document.getElementById('standards-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value.trim();
    const v = (row, cls) => row.querySelector(cls).value.trim();
    const input = {
      total: val('st-total'), subject: val('st-subject'), cca: val('st-cca'), kme_max: val('st-kme_max'),
      required: Object.fromEntries([...document.querySelectorAll('.st-req')].map((i) => [i.dataset.area, i.value.trim()])),
      ccaRows: [...document.querySelectorAll('.cca-row')].map((r) => ({ sems: [...r.querySelectorAll('.cca-sem')].map((i) => i.value.trim()) })),
      subjects: [...document.querySelectorAll('.base-row')].map((r) => ({ id: Number(r.dataset.id), base: v(r, '.b-base'), min: v(r, '.b-min'), max: v(r, '.b-max') })),
    };
    const res = await window.gyojeom.saveCurriculumStandards(current.filePath, input);
    if (res.errors) { // 넣은 값을 지우지 않도록 다시 그리지 않고 오류만 보인다
      document.getElementById('standards-errors').replaceChildren(el(`<ul id="standards-error-list" class="mt-4 list-disc rounded-lg bg-[#fff0f0] p-3 pl-8 text-[#e03131]" role="alert">${res.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`));
    } else showCurriculumStandards('저장했어요.');
  });
}

// S24 편제표 점검 — 상태: 편제표 없음 / 항목마다 충족·지도 필요·미충족·참고·직접 확인
const CHECK_BADGE = {
  ok: ['충족', 'bg-[#ebfbee] text-[#2f9e44]'], guide: ['지도 필요', 'bg-[#fff8e6] text-[#f59f00]'], fail: ['미충족', 'bg-[#fff0f0] text-[#e03131]'],
  info: ['참고', 'bg-[#f3f3f3] text-[#707070]'], memo: ['직접 확인', 'bg-[#f3f3f3] text-[#707070]'],
};
const badge = (st) => `<span class="check-badge inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${CHECK_BADGE[st][1]}">${CHECK_BADGE[st][0]}</span>`;
// S24 점검 (피그마 '/curriculum/check' 116:840, '지도 필요 펼침' 160:7840).
// 손볼 항목(미충족·지도 필요)은 카드로 — 필수 이수 학점은 교과(군)마다 따로. 누르면 펼쳐 숫자·과목·고칠 방법. 충족·참고는 맨 아래 접힌 줄.
let checkOpen = null; // 펼친 카드 열쇠
async function showCurriculumCheck() {
  if (!current) { location.hash = '#/'; return; }
  await window.gyojeom.curriculumMore('checked', current.filePath); // 점검표를 만든 것으로 남김: 교육청 제출 파일 잠김이 풀림 (161:16065)
  const c = await window.gyojeom.getCurriculum(current.filePath);
  if (readFailed(c)) return;
  if (!c.summary) {
    app.replaceChildren(el(`<section class="gyo-full">${workHeader('편제표')}${appearance.curriculumEmpty('check-empty',c.entryYear)}</section>`));
    return;
  }
  const items = c.check ?? [];
  const now = new Date();
  const stamp = `${now.getMonth() + 1}월 ${now.getDate()}일 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} 점검`;
  const semText = (list) => list.map((i) => SEM_NAMES[i]).join(' · ');
  const span = (lo, hi) => (lo === hi ? `${lo}` : `${lo}~${hi}`);
  // 손볼 카드: 필수 이수 학점은 교과(군)마다, 국·수·영은 쉬운 말로, 나머지는 항목 그대로
  const cards = [];
  for (const i of items.filter((x) => x.status === 'fail' || x.status === 'guide')) {
    if (i.no === '21' && i.areas) {
      for (const a of i.areas.filter((x) => x.status !== 'ok')) {
        const short = a.need - a.lo;
        cards.push({ key: `21:${a.area}`, no: '21', status: a.status, title: `${a.area} 필수 이수 학점`, area: a.area, names: a.subjects.map((x) => x.name),
          detail: a.status === 'fail' ? `필요 ${a.need}학점인데 지금 ${span(a.lo, a.hi)}학점이에요.` : `학생 선택에 따라 ${a.lo}학점까지 줄 수 있어요. 필요 ${a.need}학점이에요.`,
          open: `<div class="mt-4 grid grid-cols-3 gap-3">${[['필요', `${a.need}학점`, ''], ['지금', `${span(a.lo, a.hi)}학점`, ''], ['모자람', `${short}학점`, 'text-[#e03131]']].map(([k, v, cls]) => `<div class="rounded-lg bg-[#f3f3f3] px-3 py-2"><p class="text-[12px] text-[#707070]">${k}</p><p class="text-[20px] font-bold ${cls}">${v}</p></div>`).join('')}</div>
            <p class="mt-4 text-[12px] font-semibold text-[#707070]">지금 들어간 ${esc(a.area)} 과목</p>
            <table class="gyo-ctable mt-1 w-full">${a.subjects.map((x) => `<tr><td>${esc(x.name)}${x.group ? ` <span class="text-[12px] text-[#707070]">${esc(x.group)}</span>` : ''}</td><td class="w-40 text-[12px] text-[#707070]">${semText(x.sems)}</td><td class="w-14 text-right">${x.credit}학점</td></tr>`).join('') || '<tr><td class="text-[#707070]">아직 없어요.</td></tr>'}</table>
            <p class="mt-3 text-[13px]">학교 지정이나 선택 그룹에 ${esc(a.area)} 과목 ${short}학점을 더 넣으면 충족돼요.</p>` });
      }
      continue;
    }
    if (i.no === '26' && i.range) {
      cards.push({ key: '26', no: '26', status: i.status, title: `국어·수학·영어 ${i.limit}학점 초과 가능`,
        detail: i.status === 'fail' ? `지금 ${span(...i.range)}학점이라 ${i.limit}학점을 넘어요.` : `학생 선택에 따라 최대 ${i.range[1]}학점이 될 수 있어요.`,
        open: `<p class="mt-3 text-[13px] text-[#707070]">${esc(i.detail)}. 국·수·영 선택 과목이 많은 그룹에서 다른 교과 과목을 늘리면 줄어요.</p>` });
      continue;
    }
    cards.push({ key: i.no, no: i.no, status: i.status, title: i.title, detail: i.detail, open: i.rows ? smallTable(i.rows) : '' });
  }
  const done = items.filter((x) => x.status === 'ok');
  const refs = items.filter((x) => x.status === 'info' || x.status === 'memo');
  const dot = (status) => `<span class="h-2 w-2 shrink-0 rounded-full ${status === 'ok' ? 'bg-[#2f9e44]' : status === 'info' || status === 'memo' ? 'bg-[#adadad]' : 'bg-[#e03131]'}"></span>`;
  const card = (x) => (checkOpen === x.key
    ? `<div class="check-row check-card gyo-ccard check-open px-6 py-5" data-no="${esc(x.no)}" data-status="${x.status}" data-key="${esc(x.key)}">
        <div class="flex items-center gap-3">${dot(x.status)}<h2 class="gyo-ctitle">${esc(x.title)}</h2><button type="button" class="check-fold ml-auto text-[12px] text-[#707070]">접기</button></div>
        ${x.open}<div class="mt-4 flex gap-2"><a href="#/curriculum" class="${btn}">과목표에서 고치기</a>${x.names ? `<a href="#/curriculum" class="check-only inline-flex h-8 items-center rounded-lg bg-[#f3f3f3] px-3 text-[13px] font-semibold" data-key="${esc(x.key)}">${esc(x.area)} 과목만 보기</a>` : ''}</div></div>`
    : checkOpen ? `<div class="check-row check-card gyo-ccard flex h-12 cursor-pointer items-center gap-3 px-6" data-no="${esc(x.no)}" data-status="${x.status}" data-key="${esc(x.key)}">${dot(x.status)}
        <h2 class="shrink-0 text-[15px] font-semibold">${esc(x.title)}</h2><span class="min-w-0 truncate text-[13px] text-[#707070]">${esc(x.detail)}</span><span class="ml-auto shrink-0 text-[12px] text-[#707070]">펼치기</span></div>` // 하나를 펼치면 나머지는 한 줄로 (160:7840)
    : `<div class="check-row check-card gyo-ccard cursor-pointer p-6" data-no="${esc(x.no)}" data-status="${x.status}" data-key="${esc(x.key)}">
        <div class="flex h-6 items-center gap-3">${dot(x.status)}<h2 class="gyo-ctitle">${esc(x.title)}</h2></div>
        <p class="mt-2 text-[16px] leading-[23px] text-[#707070]">${esc(x.detail)}</p>
        <a href="#/curriculum" class="mt-4 inline-flex h-8 items-center rounded-lg bg-[#f3f3f3] px-3 text-[13px] font-semibold">과목표에서 보기</a></div>`);
  // 충족 목록 한 줄 (160:8004): 항목 · 오른쪽에 값 · 충족/참고
  const listRow = (i) => `<div class="check-row border-t border-[#e0e0e0] px-6 py-2 text-[13px]" data-no="${esc(i.no)}" data-status="${i.status}"><div class="flex items-center gap-3">${dot(i.status)}<p class="shrink-0">${esc(i.title)}</p>
      ${i.detail ? `<p class="ml-auto min-w-0 truncate text-[12px] text-[#707070]" title="${esc(i.detail)}">${esc(i.detail)}</p>` : '<span class="ml-auto"></span>'}<span class="w-10 shrink-0 text-right text-[12px] font-semibold ${i.status === 'ok' ? 'text-[#2f9e44]' : 'text-[#707070]'}">${i.status === 'ok' ? '충족' : '참고'}</span></div>${i.rows ? smallTable(i.rows) : ''}</div>`;
  const head = cards.length ? `<h2 id="check-count" class="gyo-chead text-[#e03131]">지도 필요 ${cards.length}개</h2>` : `<h2 id="check-count" class="gyo-chead text-[#2f9e44]">충족 ${done.length}개, 지도 필요 0개</h2>`;
  app.replaceChildren(el(`<section class="gyo-checks">${workHeader('편제표', { action: `<button type="button" id="check-again" class="${btnGhost}">다시 점검</button>` })}
    <div class="mt-[33px] flex h-[26px] items-center">${head}<span class="ml-auto text-[12px] text-[#adadad]">${stamp}</span></div>
    <div id="check-list" class="mt-4 flex flex-col gap-4">${cards.map(card).join('')}
      <details id="check-done" class="gyo-ccard group overflow-hidden bg-[#f3f3f3]"><summary class="flex h-[54px] cursor-pointer list-none items-center gap-3 px-6">${dot('ok')}<span class="text-[15px] font-semibold text-[#2f9e44]">충족 ${done.length}개</span>${refs.length ? `<span class="text-[13px] text-[#707070]">· 참고 ${refs.length}개</span>` : ''}
        <span class="ml-auto text-[#707070] group-open:rotate-180">${chevron}</span></summary><div class="bg-white">${[...done, ...refs].map(listRow).join('')}</div></details>
    </div></section>`));
  document.getElementById('check-again').addEventListener('click', () => showCurriculumCheck());
  document.querySelectorAll('.check-only').forEach((a) => a.addEventListener('click', () => { const x = cards.find((k) => k.key === a.dataset.key); curriculumOnly = { label: x.area, names: x.names }; }));
  import('./ai.mjs').then((m) => m.checkAi({ file: current.filePath, summary: c.summary, check: items, esc, btn, btnGhost }));
  document.querySelectorAll('.check-card').forEach((cd) => cd.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    checkOpen = checkOpen === cd.dataset.key ? null : cd.dataset.key;
    showCurriculumCheck();
  }));
}
const smallTable = (rows) => `<table class="mt-2 text-xs"><thead><tr class="border-b text-left">${rows[0].map((h) => `<th class="py-1 pr-3">${esc(h)}</th>`).join('')}</tr></thead>
  <tbody>${rows.slice(1).map((r) => `<tr class="border-b">${r.map((v) => `<td class="py-1 pr-3">${v in CHECK_BADGE ? badge(v) : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// S25 편제표 보기 — 세로(교과별 소계) / 가로(학기 6칸) / 학생용(학기별 목록, 교과별 색) + PDF·HWPX 저장
// 표는 인쇄용 시안처럼 종이 모양 상자 안에 (161:8091 세로 · 161:8647 가로 · 136:6645 학생용, src/curriculum-more.mjs printView)
let curriculumView = 'vertical';
async function showCurriculumView(notice) {
  if (!current) { location.hash = '#/'; return; }
  const [c, sc, more] = await Promise.all([window.gyojeom.getCurriculum(current.filePath), window.gyojeom.getSchool(), import('./curriculum-more.mjs')]);
  if (readFailed(c)) return;
  const s = c.summary;
  const VIEWS = [['vertical', '세로'], ['horizontal', '가로'], ['student', '학생용']];
  const body = !s
    ? `${appearance.curriculumEmpty('view-empty',c.entryYear)}`
    : `<div class="gyo-panel">
      <div class="no-print mb-4 flex flex-wrap items-center gap-2"><div class="inline-flex shrink-0 gap-1 rounded-lg bg-[#f3f3f3] p-1">${VIEWS.map(([k, n]) =>
        `<button type="button" id="view-${k}-tab" class="rounded-md px-3 py-1 ${curriculumView === k ? 'bg-white font-semibold' : 'text-[#707070]'}">${n}</button>`).join('')}</div>
        ${notice ? `<span id="view-notice" class="min-w-0 truncate text-[#2f9e44]" title="${esc(notice)}">${esc(notice)}</span>` : ''}
        <button type="button" id="export-submit" class="${btnGhost} ml-auto shrink-0 whitespace-nowrap" title="세로·가로 편제표와 점검표 3개 시트">검토용 엑셀</button>
        <button type="button" id="export-hours" class="${btnGhost} shrink-0 whitespace-nowrap" title="과목·학기마다 개설반수·담당과목 (저장 전에 미리 봐요)">시수취합 엑셀</button>
        <button type="button" id="view-hwpx" class="${btnGhost} shrink-0 whitespace-nowrap">한글(HWPX)로 저장</button>
        <button type="button" id="view-pdf" class="${btn} shrink-0 whitespace-nowrap">PDF로 저장</button></div>
      <div class="cs-intake"><div><b>입학생 3개년 편성표</b><p>교육과정 편제 점검시스템에서 ‘NEIS 엑셀 가져오기’로 불러올 수 있어요.</p></div><button id="export-intake" type="button" class="${btn}">입학생 편성표 저장</button></div>
      ${more.printView(curriculumView, s, { school: sc.school, categories: [...c.options.category, ...c.options.specialCategory] })}</div>`;
  app.replaceChildren(el(`<section class="${body.includes('gyo-empty-guide')?'gyo-full':''}">${workHeader('편제표')}${body}</section>`));
  VIEWS.forEach(([k]) => document.getElementById(`view-${k}-tab`)?.addEventListener('click', () => { curriculumView = k; showCurriculumView(); }));
  const save = (id, run) => document.getElementById(id)?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const res = await run();
    if (!e.target.isConnected || location.hash !== '#/curriculum/view') return;
    if (res.error) showCurriculumView(null).then(() => document.querySelector('#app .gyo-panel')?.prepend(el(`<p id="view-error" class="mb-3 rounded-lg bg-[#fff0f0] p-3 text-[#e03131]" role="alert">${esc(res.error)}</p>`)));
    else showCurriculumView(res.canceled ? null : `저장했어요: ${res.file}`);
  });
  save('view-pdf', () => window.gyojeom.saveCurriculumPdf(current.filePath, curriculumView));
  save('view-hwpx', () => window.gyojeom.exportCurriculum(current.filePath, curriculumView));
  save('export-intake', async () => (await import('./curriculum-save.mjs')).save(current.filePath, 'intake'));
  save('export-submit', async () => (await import('./curriculum-save.mjs')).save(current.filePath, 'submit'));
  document.getElementById('export-hours')?.addEventListener('click', () => { hoursBack = '#/curriculum/view'; location.hash = '#/curriculum/hours'; }); // 저장 전 미리보기 (161:9006)
}

// S27 학년도 보기 (피그마 '/curriculum/year' 116:961): 1·2·3학년 카드, 학년마다 그 학년이 입학한 해의 편제표에서 이번 학년도 두 학기.
// 선택 그룹 색은 그룹 칸과 '택n' 학기 칸에만 (사용자 결정). 제목 줄 오른쪽에서 학년도를 고른다
let yearPick = null;
async function showCurriculumYear() {
  if (!current) { location.hash = '#/'; return; }
  const y = await window.gyojeom.getCurriculumYear(current.filePath, yearPick);
  if (readFailed(y)) return;
  const pick = (g) => `택${g.min === g.max ? g.min : `${g.min}~${g.max}`}`;
  const GBG = ['bg-[#edf2ff]', 'bg-[#ebfbee]', 'bg-[#fff8e6]', 'bg-[#fff0f0]', 'bg-[#f3f3f3]'];
  const line = 'border-b border-[#f0f0f0]';
  const card = (g) => {
    if (!g.found) return `<div class="year-card gyo-ccard flex flex-col border-dashed p-4" data-grade="${g.grade}"><h3 class="text-[16px] font-bold">${g.grade}학년</h3><p class="text-[12px] text-[#707070]">${g.entryYear}학년도 입학</p>
        <p class="year-missing mt-4 text-[13px] text-[#707070]">이 폴더에 ${g.entryYear}학년도 입학 편제표가 없어요. 그 입학년도 작업에서 편제표를 만들거나, 같은 폴더에 편제표 파일을 넣어 주세요.</p></div>`;
    const count = g.school.length + g.groups.reduce((a, x) => a + x.subjects.length, 0);
    const school = g.school.map((x, i) => `<tr>${i === 0 ? `<td rowspan="${g.school.length}" class="year-area ${line} border-r border-[#e0e0e0] pl-2 align-top"><div class="gyo-stick">학교<br>지정</div></td><td rowspan="${g.school.length}" class="${line}"></td>` : ''}
        <td class="${line} py-2 pl-2">${esc(x.name)}${x.note ? ` <span class="text-[11px] text-[#d97757]">*${esc(x.note)}</span>` : ''}</td>${x.credits.map((n) => `<td class="${line} text-center tabular-nums">${n || ''}</td>`).join('')}<td class="${line}"></td></tr>`).join('');
    const total = g.groups.reduce((a, x) => a + x.subjects.length, 0);
    let first = true;
    const groups = g.groups.map((gr, gi) => gr.subjects.map((name, k) => {
      const head = k === 0;
      const area = first && head ? `<td rowspan="${total}" class="year-area ${line} border-r border-[#e0e0e0] pl-2 align-top"><div class="gyo-stick">학생<br>선택</div></td>` : '';
      if (head) first = false;
      return `<tr>${area}${head ? `<td rowspan="${gr.subjects.length}" class="year-group ${line} pl-2">${esc(gr.name.replace(/^[123]-[12]\s*/, ''))}</td>` : ''}
        <td class="${line} py-2 pl-2">${esc(name)}</td>${head ? [0, 1].map((h) => `<td rowspan="${gr.subjects.length}" class="${line} ${h === gr.half ? `year-pick ${GBG[gi % GBG.length]}` : ''} text-center font-semibold">${h === gr.half ? `${pick(gr)}<div class="tabular-nums">${gr.credits}</div>` : ''}</td>`).join('') + `<td rowspan="${gr.subjects.length}" class="${line}"></td>` : ''}</tr>`;
    }).join('')).join('');
    return `<div class="year-card gyo-ccard flex min-h-0 flex-col overflow-hidden" data-grade="${g.grade}">
      <div class="h-[66px] shrink-0 px-4 pt-3"><h3 class="text-[15px] font-bold leading-[21px]">${g.grade}학년</h3><p class="mt-1 text-[12px] leading-[17px] text-[#707070]">${g.entryYear}학년도 입학 · ${count}과목</p></div>
      <div class="min-h-0 flex-1 overflow-y-auto"><table class="gyo-ytable w-full table-fixed text-[13px]"><colgroup><col class="w-[44px]"><col class="w-[52px]"><col><col class="w-8"><col class="w-8"><col class="w-4"></colgroup>
        <thead><tr><th class="pl-2 text-left">구분</th><th class="pl-2 text-left">그룹</th><th class="pl-2 text-left">과목</th>${g.sems.map((n) => `<th>${n}</th>`).join('')}<th></th></tr></thead>
        <tbody>${school}${groups}</tbody></table></div>
      <div class="flex h-10 shrink-0 items-center border-t border-[#e0e0e0] text-[13px] font-bold"><span class="flex-1 pl-4">합계</span>${g.totals.map((n) => `<span class="w-8 text-center tabular-nums">${n}</span>`).join('')}<span class="w-4"></span></div></div>`;
  };
  const years = [y.workYear - 1, y.workYear, y.workYear + 1, ...(y.schoolYear < y.workYear - 1 || y.schoolYear > y.workYear + 1 ? [y.schoolYear] : [])];
  const yearSelect = `<select id="year-pick" class="gyo-edit-select flex w-[120px] font-semibold" aria-label="학년도">${years.map((v) => `<option value="${v}" ${v === y.schoolYear ? 'selected' : ''}>${v}학년도</option>`).join('')}</select>`;
  app.replaceChildren(el(`<section class="gyo-full">${workHeader('편제표', { action: yearSelect })}
    ${y.grades.some(g=>g.found)?`<div class="flex shrink-0 items-center gap-2 px-4 pt-3"><span class="flex-1 truncate text-[12px] text-[#707070]">${y.schoolYear}학년도 1·2·3학년 편제표를 이 모양 그대로 저장해요 · 엑셀은 학년마다 시트, PDF는 A4 가로 한 장</span>
      <span id="notice" role="status" hidden></span><button type="button" id="year-xlsx" class="${btnGhost} shrink-0">엑셀로 저장</button><button type="button" id="year-pdf" class="${btn} shrink-0">PDF로 저장</button></div>
      <div id="year-view" class="grid min-h-0 flex-1 grid-cols-3 gap-4 p-4 pt-3">${y.grades.map(card).join('')}</div>`:
      appearance.empty('year-view','아직 등록된 편제표가 없어요','학년별 편제표를 같은 작업 폴더에 저장하면 한눈에 비교할 수 있어요.','#/curriculum','과목표에서 시작하기','upload')}</section>`));
  document.getElementById('year-pick').addEventListener('change', (e) => { yearPick = Number(e.target.value); showCurriculumYear(); });
  for (const kind of ['xlsx', 'pdf']) document.getElementById('year-' + kind)?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const r = await window.gyojeom.saveCurriculumYear(current.filePath, y.schoolYear, kind);
    e.target.disabled = false;
    if (r.ok) ui.saved(`${r.file}을(를) 저장했어요.`); else if (r.error) ui.saved(r.error);
  });
}

// S29·D4 공동교육과정 (피그마 '/work/upload/joint' 6가지) — 비었을 때 / 목록(종류별 걸러 보기) / 학생 고름(오른쪽 자세히) / 직접 더하기 창 / 명단 올린 직후
// 시안의 '이동반에서 비움'·'이동반과 겹침'은 만들지 않는다: 공동교육과정은 보통 정규 시간 밖 (사용자 2026-12-28, decisions 27)
const JOINT_SHORT = { '학교 간 공동교육과정': '학교 간', '온라인 공동교육과정': '온라인', '대학 연계 공동교육과정': '대학 연계', '학교 밖 교육': '학교 밖' };
let jointFilter = 'all';
let jointPick = null;
let jointPreview = null;
async function showJoint(error) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const j = d.joint;
  const chip = (t) => `<span data-joint-type="${esc(t)}" class="joint-chip inline-flex whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold">${JOINT_SHORT[t] ?? esc(t)}</span>`;
  const status = (x, cls = 'joint-received') => `<button type="button" class="${cls} inline-flex items-center gap-1.5 whitespace-nowrap text-xs ${x.received ? 'text-[#2f9e44]' : 'text-[#707070]'}" aria-pressed="${x.received}" data-id="${x.id}" title="눌러서 받음·기다림 바꾸기"><span class="h-1.5 w-1.5 rounded-full ${x.received ? 'bg-[#2f9e44]' : 'bg-[#adadad]'}" aria-hidden="true"></span>${x.received ? '받음' : '기다림'}</button>`;
  let action = '';
  let body;
  let box; // 판 안쪽 여백 (피그마: 목록은 위 16, 나머지는 위 24)
  if (jointPreview) {
    const rows = jointPreview.rows;
    const other = rows.filter((r) => r.other); // 학교명이 다른 줄 (도교육청 명단에 섞인 다른 학교 학생)
    const bad = rows.filter((r) => r.problem);
    const good = rows.filter((r) => !r.problem && !r.other);
    const by = Object.keys(JOINT_SHORT).map((t) => [t, good.filter((r) => r.type === t).length]).filter(([, n]) => n);
    action = `<button type="button" id="joint-upload" class="${btnGhost}">다시 올리기</button><button type="button" id="joint-apply" class="${btn}" ${good.length ? '' : 'disabled'}>명단 반영하기</button>`;
    const rowHtml = (r, drop) => `<tr class="border-t ${drop ? 'bg-[#fff0f0]' : ''}"><td class="px-4 text-[#707070]">${r.row}</td><td class="${drop ? 'font-semibold text-[#e03131]' : ''}">${esc(r.student_no)}</td><td>${esc(r.name)}</td><td>${esc(r.subject)}</td>
      ${drop ? `<td class="text-[#e03131]">${esc(r.problem)}</td><td class="pr-4 text-right"><button type="button" class="jp-drop inline-flex h-7 items-center rounded-lg bg-[#f3f3f3] px-3 font-semibold hover:bg-[#e9e9e9]" data-row="${r.row}">빼기</button></td>` : `<td>${chip(r.type)}</td><td>${esc(r.when)}</td>`}</tr>`;
    body = `${banner(bad.length ? 'warn' : 'ok', 'joint-read', `<p class="font-semibold">${rows.length - other.length}명 읽었어요${other.length ? ` · 다른 학교 ${other.length}명은 뺐어요` : ''}${bad.length ? ` · 확인할 줄 ${bad.length}개` : ''}</p>`, `${esc(jointPreview.file)} · ${uploadedAt(jointPreview.at)}`)}
      ${bad.length ? `<h2 class="mb-4">확인할 줄</h2><div class="mb-4 min-h-0 shrink overflow-auto rounded-xl border border-[#e0e0e0]"><table id="joint-preview-bad" class="w-full"><thead class="${stuHead}"><tr><th class="w-[64px] px-4">줄</th><th class="w-[80px]">학번</th><th class="w-[96px]">이름</th><th class="w-[212px]">과목</th><th>무엇이 문제인지</th><th></th></tr></thead>
        <tbody class="[&_td]:h-[52px]">${bad.map((r) => rowHtml(r, true)).join('')}</tbody></table></div>` : ''}
      <details class="min-h-0 overflow-auto rounded-lg bg-[#f3f3f3]"><summary class="${stuSummary}"><span class="h-2 w-2 shrink-0 rounded-full bg-[#2f9e44]" aria-hidden="true"></span><b class="text-[#2f9e44]">문제없는 줄 ${good.length}개</b> <span class="ml-1 text-xs text-[#707070]">${by.map(([k, n]) => `<span data-joint-type="${esc(k)}">${JOINT_SHORT[k]}</span> ${n}`).join(' · ')}</span>${stuChevron}</summary>
        <div class="p-2"><table id="joint-preview-good" class="w-full rounded-lg bg-white"><thead><tr class="text-left"><th class="px-4">줄</th><th>학번</th><th>이름</th><th>과목</th><th>종류</th><th>요일·시간</th></tr></thead><tbody>${good.map((r) => rowHtml(r, false)).join('')}</tbody></table></div></details>`;
  } else if (!j.list.length) {
    body = `${error ? banner('bad', 'joint-read-error', `<p class="font-semibold">${esc(error)}</p>`) : ''}
      <div id="joint-empty" class="mx-auto w-full max-w-[746px] pt-4"><h2 class="text-[18px]">공동교육과정 명단을 받아요</h2><p class="mb-6 mt-4 text-[15px] text-[#707070]">다른 학교·온라인·대학에서 듣는 우리 학교 학생을 여기서 봐요.</p>
        <div class="grid grid-cols-2 gap-4">${[['joint-upload', '공통양식 · 도교육청 명단 올리기', '공통양식 또는 도교육청 엑셀을 올려요', '엑셀 파일', '파일 고르기', 'folder'], ['joint-add-open', '직접 더하기', '학교가 따로 받은 학생을 한 명씩 더해요', '한 명씩', '직접 더하기', 'plus']]
          .map(([id, t, s, foot, b, icon]) => `<div class="flex min-h-[246px] flex-col rounded-xl border border-[#e0e0e0] p-6"><span class="mb-4 grid h-10 w-10 place-items-center rounded-lg bg-[#f3f3f3]">${navIcon(icon)}</span><h3 class="text-[15px] font-semibold">${t}</h3><p class="mt-1 text-[15px] text-[#707070]">${s}</p>
            <div class="mt-auto flex items-center"><span class="text-xs font-semibold text-[#707070]">${foot}</span><button type="button" id="${id}" class="${btnGhost} ml-auto">${b}</button></div></div>`).join('')}</div>
        <p class="mt-6 text-xs text-[#707070]">성적은 거점학교가 보내 줘요. 교점은 누가 무엇을 듣는지만 관리해요</p></div>`;
    box = 'mx-6 mb-6 mt-4';
  } else {
    const count = (t) => j.list.filter((x) => x.type === t).length;
    const list = jointFilter === 'all' ? j.list : j.list.filter((x) => x.type === jointFilter);
    const picked = jointPick ? j.list.filter((x) => x.student_no === jointPick) : [];
    const wide = !picked.length;
    // 피그마: 학생을 고르면 제목 줄에는 직접 더하기만
    action = `${wide ? `<button type="button" id="joint-upload" class="${btnGhost}">명단 파일 올리기</button>` : ''}<button type="button" id="joint-add-open" class="${btnGhost}">직접 더하기</button>`;
    // 칸 너비는 피그마 D4 (넓을 때 학생 112 · 과목 176 · 종류 120 · 개설 112 · 학점 40 · 성적 100 / 고름: 학생 112 · 과목 152 · 종류 96)
    const table = `<div class="${stuTable}"><table id="joint-table" class="w-full">
      <thead class="${stuHead}"><tr><th class="w-[112px] px-4">학생</th><th class="${wide ? 'w-[176px]' : 'w-[152px]'}">과목</th><th class="${wide ? 'w-[120px]' : 'w-[96px]'}">종류</th>${wide ? '<th class="w-[112px]">개설(거점)학교</th>' : ''}<th>요일·시간</th>${wide ? '<th class="w-[40px] text-right">학점</th><th class="w-[100px] pl-5">성적·세특</th>' : ''}</tr></thead>
      <tbody class="[&_td]:h-[52px] [&_td]:py-1!">${list.map((x) => `<tr class="joint-row cursor-pointer border-t ${x.student_no === jointPick ? 'bg-[#edf2ff]' : 'hover:bg-[#f9f9f9]'}" data-id="${x.id}" data-no="${esc(x.student_no)}">
        <td class="px-4"><b>${esc(x.name || '-')}</b><div class="text-xs text-[#707070]">${esc(x.student_no)}</div></td>
        <td>${esc(x.subject)}</td>
        <td>${chip(x.type)}${x.type === '학교 간 공동교육과정' && j.region ? `<div class="text-xs text-[#707070]">${esc(j.region)}</div>` : ''}</td>
        ${wide ? `<td>${esc(x.school)}</td>` : ''}<td><span class="whitespace-nowrap">${esc(x.when)}</span>${x.fromEnroll ? '<div class="text-xs text-[#707070]">수강신청에서 뺌</div>' : ''}</td>${wide ? `<td class="text-right">${x.credit ?? ''}</td><td class="pl-5">${status(x)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
    const detail = !picked.length ? '' : `<aside id="joint-detail" class="flex w-[280px] shrink-0 flex-col overflow-y-auto border-l border-[#e0e0e0] p-4">
      <h2 class="text-[18px]">${esc(picked[0].name || picked[0].student_no)}</h2><p class="mb-4 mt-1 text-xs text-[#707070]">${esc(picked[0].student_no)} · 공동교육과정 ${picked.length}과목</p>
      <p class="mb-3 text-xs text-[#707070]">듣는 과목</p>
      ${picked.map((x) => `<div class="mb-2 rounded-xl border border-[#e0e0e0] p-3" data-id="${x.id}"><div class="flex items-center"><b>${esc(x.subject)}</b><span class="ml-auto">${status(x, 'jd-received')}</span></div>
        <p class="my-1 text-xs text-[#707070]">${chip(x.type)}${x.type === '학교 간 공동교육과정' && j.region ? ` · ${esc(j.region)}` : ''}${x.school ? ` · ${esc(x.school)}` : ''}</p>
        <p class="text-xs">${esc(x.when)}${x.credit ? ` · ${x.credit}학점` : ''}</p>
        <label class="mt-2 flex items-center gap-2 text-xs">교과(군)<select class="jd-category flex h-7 min-h-0 flex-1 text-xs" data-id="${x.id}"><option value="">고르기</option>${j.categories.map((c) => `<option ${c === x.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <button type="button" class="joint-remove mt-2 text-xs text-[#e03131] hover:underline" data-id="${x.id}">지우기</button></div>`).join('')}
      <button type="button" id="joint-all-received" class="${btn} mt-auto w-full shrink-0 justify-center" ${picked.every((x) => x.received) ? 'disabled' : ''}>성적 받음으로 표시</button></aside>`;
    const left = `${error ? banner('bad', 'joint-read-error', `<p class="font-semibold">${esc(error)}</p>`) : ''}
      <div class="mb-4 flex items-center gap-2 ${wide ? 'flex-wrap' : 'overflow-hidden'}">${[['all', '전체', j.list.length], ...j.types.map((t) => [t, JOINT_SHORT[t], count(t)]).filter(([, , n]) => n)].map(([v, label, n]) =>
        `<button type="button" class="joint-filter h-7 shrink-0 rounded-lg border px-2" data-v="${esc(v)}" data-joint-type="${esc(v)}" aria-pressed="${jointFilter === v}">${label} <span>${n}</span></button>`).join('')}
        ${wide ? `<span id="joint-count" class="ml-auto text-xs text-[#707070]">받음 ${j.received} · 기다림 ${j.list.length - j.received}</span>` : ''}</div>${table}`;
    // 피그마 '학생 고름': 오른쪽 자세히 칸은 제목 줄 아래부터 판 끝까지, 목록은 그 왼쪽
    body = wide ? left : `<div class="flex min-h-0 flex-1"><div class="flex min-w-0 flex-1 flex-col pb-4 pr-[17px] pt-4">${left}</div>${detail}</div>`;
    box = wide ? 'mx-6 mb-4 mt-4' : 'ml-6';
  }
  action='<button type="button" id="joint-template" class="'+btnGhost+'">엑셀 공통양식 받기</button>'+(action||'');
  app.replaceChildren(el(stuPage(workHeader('학생 자료', { action }), body, box)));
  (await import('./joint-template.mjs')).bindTemplate();
  const on = (sel, fn) => document.querySelectorAll(sel).forEach((n) => n.addEventListener('click', (e) => fn(n, e)));
  const readFile = async (given) => {
    const res = await window.gyojeom.readJoint(current.filePath, { path: given });
    if (res.canceled) return;
    if (res.error) { jointPreview = null; showJoint(res.error); return; }
    jointPreview = res;
    showJoint();
  };
  on('#joint-upload', () => readFile());
  on('#joint-apply', async () => {
    const res = await window.gyojeom.applyJoint(current.filePath, jointPreview.rows.filter((r) => !r.problem && !r.other));
    if (res.error) { showJoint(res.error); return; }
    jointPreview = null;
    ui.saved(`공동교육과정 ${res.added}줄을 반영했어요.`);
    renderSide();
    showJoint();
  });
  on('.jp-drop', (b) => { jointPreview.rows = jointPreview.rows.filter((r) => String(r.row) !== b.dataset.row); showJoint(); });
  on('.joint-filter', (b) => { jointFilter = b.dataset.v; showJoint(); });
  on('.joint-row', (r, e) => { if (e.target.closest('button')) return; jointPick = jointPick === r.dataset.no ? null : r.dataset.no; showJoint(); });
  const toggle = async (b) => { const res = await window.gyojeom.setJointReceived(current.filePath, Number(b.dataset.id), b.getAttribute('aria-pressed') !== 'true'); if (!res.error) showJoint(); };
  on('.joint-received', toggle);
  on('.jd-received', toggle);
  on('#joint-all-received', async () => {
    for (const x of j.list.filter((y) => y.student_no === jointPick && !y.received)) await window.gyojeom.setJointReceived(current.filePath, x.id, true);
    showJoint();
  });
  document.querySelectorAll('.jd-category').forEach((s) => s.addEventListener('change', async () => { await window.gyojeom.setJointCategory(current.filePath, Number(s.dataset.id), s.value); showJoint(); }));
  on('.joint-remove', async (b) => {
    const res = await window.gyojeom.removeJoint(current.filePath, Number(b.dataset.id));
    if (res.canceled) return;
    if (!j.list.some((x) => x.student_no === jointPick && String(x.id) !== b.dataset.id)) jointPick = null;
    showJoint(res.errors?.[0]);
  });
  on('#joint-add-open', () => openJointAdd(d));
}

// 직접 더하기 창 (피그마 '직접 더하기 창'): 학생 찾기 → 과목 → 종류 → 교과(군) → 개설(거점)학교·학점 → 요일·시간
function openJointAdd(d) {
  const j = d.joint;
  const dlg = el(`<div id="joint-add-dialog" role="dialog" aria-modal="true" aria-labelledby="joint-add-title" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
    <form id="joint-form" class="max-h-[calc(100vh-32px)] w-[480px] space-y-4 overflow-y-auto rounded-xl border border-[#e0e0e0] bg-white p-6 shadow-xl"><h2 id="joint-add-title" class="text-[18px] font-bold">공동교육과정 학생 더하기</h2>
      <label class="block text-[12px] text-[#707070]">학생 찾기<span class="relative mt-1 block"><svg class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#707070]" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l3.5 3.5"/></svg><input id="j-no" class="block w-full pl-9! text-[13px] text-[#141414]" placeholder="이름이나 학번" autocomplete="off"></span></label>
      <div id="j-hits" class="-mt-1 hidden rounded-lg border border-[#e0e0e0] p-1"></div>
      <label class="block text-[12px] text-[#707070]">과목 이름<input id="j-subject" class="mt-1 block w-full text-[13px] text-[#141414]" list="j-subjects" autocomplete="off"></label>
      <datalist id="j-subjects">${[...new Set([...d.enroll.subjects.map((x) => x.name), ...j.known.map((x) => x.name)])].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <div><p class="text-[12px] text-[#707070]">종류</p><div class="mt-1 inline-flex gap-1 rounded-lg bg-[#f3f3f3] p-1">${j.types.map((t, i) => `<button type="button" class="j-type rounded-md px-3 py-1" data-v="${esc(t)}" data-joint-type="${esc(t)}" aria-pressed="${i === 0}">${JOINT_SHORT[t]}</button>`).join('')}</div></div>
      <label class="block text-[12px] text-[#707070]">교과(군)<select id="j-category" class="mt-1 flex w-full text-[13px] text-[#141414]"><option value="">고르기</option>${j.categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
      <div class="grid grid-cols-[1fr_96px] gap-3"><label class="block text-[12px] text-[#707070]">개설(거점)학교<input id="j-school" class="mt-1 block w-full text-[13px] text-[#141414]"></label>
        <label class="block text-[12px] text-[#707070]">학점<select id="j-credit" class="mt-1 flex w-full text-[13px] text-[#141414]"><option value="">-</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option>${n}</option>`).join('')}</select></label></div>
      <div class="grid grid-cols-2 gap-3"><label class="block text-[12px] text-[#707070]">요일<select id="j-day" class="mt-1 flex w-full text-[13px] text-[#141414]"><option value="">-</option>${['월', '화', '수', '목', '금', '토', '일'].map((x) => `<option>${x}</option>`).join('')}</select></label>
        <label class="block text-[12px] text-[#707070]">교시<input id="j-time" class="mt-1 block w-full text-[13px] text-[#141414]" placeholder="예: 7~8교시, 19:00~21:00"></label></div>
      <div id="joint-errors"></div>
      <div class="flex justify-end gap-2 pt-2"><button type="button" id="joint-add-cancel" class="${btnGhost}">취소</button><button id="joint-add" class="${btn}">더하기</button></div></form></div>`);
  document.body.append(dlg);
  const $ = (id) => dlg.querySelector('#' + id);
  let type = j.types[0];
  const close = () => dlg.remove();
  $('joint-add-cancel').addEventListener('click', close);
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  dlg.querySelectorAll('.j-type').forEach((b) => b.addEventListener('click', () => {
    type = b.dataset.v;
    dlg.querySelectorAll('.j-type').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));
  // 학생 찾기: 이름이나 학번 일부로 세 명까지 (창이 화면 높이를 넘지 않게)
  $('j-no').addEventListener('input', () => {
    const q = $('j-no').value.trim();
    const hits = q ? d.students.filter((s) => s.name.includes(q) || s.student_no.startsWith(q)).slice(0, 3) : [];
    $('j-hits').classList.toggle('hidden', !hits.length);
    // 피그마: 첫 줄은 파랗게, 오른쪽에 학번 · 학년 반 (학번 5자리 = 학년 1 · 반 2 · 번호 2)
    $('j-hits').innerHTML = hits.map((s, i) => `<button type="button" class="j-hit flex h-8 w-full items-center justify-between rounded-md px-3 text-left hover:bg-[#edf2ff] ${i ? '' : 'bg-[#edf2ff]'}" data-no="${esc(s.student_no)}"><span class="font-semibold">${esc(s.name)}</span><span class="text-xs text-[#707070]">${esc(s.student_no)}${s.student_no.length === 5 ? ` · ${s.student_no[0]}학년 ${Number(s.student_no.slice(1, 3))}반` : ''}</span></button>`).join('');
    $('j-hits').querySelectorAll('.j-hit').forEach((h) => h.addEventListener('click', () => { $('j-no').value = h.dataset.no; $('j-hits').classList.add('hidden'); $('j-subject').focus(); }));
  });
  // 편제표에 같은 이름의 과목이 있으면 교과(군)·학점을 미리 채운다 (띄어쓰기 차이 무시)
  $('j-subject').addEventListener('change', () => {
    const k = j.known.find((x) => x.name.replace(/\s+/g, '') === $('j-subject').value.replace(/\s+/g, ''));
    if (!k) return;
    $('j-category').value = k.category;
    if (!$('j-credit').value) $('j-credit').value = String(k.credit);
  });
  $('joint-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('j-no').value.trim();
    const one = /^\d+$/.test(q) ? null : d.students.filter((s) => s.name === q);
    const t = { student_no: one?.length === 1 ? one[0].student_no : q, subject: $('j-subject').value, type, category: $('j-category').value, school: $('j-school').value,
      when: [$('j-day').value, $('j-time').value.trim()].filter(Boolean).join(' '), credit: $('j-credit').value };
    const res = await window.gyojeom.addJoint(current.filePath, t);
    if (res.errors) { $('joint-errors').innerHTML = `<ul class="list-disc rounded-lg bg-[#fff0f0] p-3 pl-8 text-[#e03131]" role="alert">${res.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`; return; }
    close();
    ui.saved(`${t.student_no} 학생의 ${t.subject}을(를) 더했어요.`);
    showJoint();
  });
  $('j-no').focus();
}

// S29 보강: 학생별 이수학점 — 교과(군)별 학점, 국·수·영 합 상한 초과 (공동교육과정 포함)
// 지난 학년도 수강신청 (사용자 2026-12-29, 피그마 395:522): 앞 학년마다 상자 하나. 학교 지정은 편제표에서 자동, 선택 과목만 올린다
async function showCredits(priorError) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const c = d.credits;
  const {priorBox}=await import('./prior-credits.mjs');
  const body = !c
    ? emptyState('credits-empty', '편제표와 수강신청 결과가 있어야 해요', '학생마다 3년 동안 듣는 학점을 세려면 두 자료가 모두 필요해요.',
      d.enroll.students ? [['#/curriculum', '편제표 보기']] : [['#/work/upload/enroll', '수강신청 결과 올리기'], ['#/curriculum', '편제표 보기']])
    : `${priorBox(c, priorError,esc,btnGhost)}<div class="mb-3 flex items-center gap-4"><p id="credits-summary" class="font-semibold">${!c.active?'국·수·영 상한 미적용 · 초과':c.rows.some(r=>r.limit!==c.kmeMax)?'국·수·영 개인별 상한 초과':'국·수·영 합 '+c.kmeMax+'학점 초과'} <span class="${c.over ? 'text-[#e03131]' : 'text-[#2f9e44]'}">${c.over}명</span> / ${c.rows.length}명</p>
        <label class="flex items-center gap-1 text-sm"><input type="checkbox" id="credits-over-only"> 초과 학생만 보기</label></div>
      <p class="mb-3 text-sm text-[#707070]">${c.entryYear}학년도 입학 편제표의 학교 지정 과목(3년) + 이번 학년도 수강신청 선택 과목 + 지난 학년도 선택 과목 + 공동교육과정 과목을 더했어요. 전입생은 전적교 인정분과 전입 이후 본교 과목만 합산하며 선택 예시는 제외해요. 국·수·영 숫자를 누르면 계산을 볼 수 있어요.</p>
      <div class="overflow-x-auto"><table id="credits-table" class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1 pr-2">학번</th><th class="pr-2">이름</th>
        ${c.areas.map((a) => `<th class="px-1 text-right">${esc(a)}</th>`).join('')}<th class="px-2 text-right">국·수·영</th><th class="px-2 text-right">계</th><th class="px-2 text-right">지난 학년도</th><th class="px-2 text-right">공동</th><th>확인</th></tr></thead>
        <tbody>${c.rows.map((r) => `<tr class="credit-row border-b" data-over="${r.over}" data-no="${esc(r.student_no)}"><td class="py-1 pr-2">${esc(r.student_no)}</td><td class="pr-2">${esc(r.name)}</td>
          ${c.areas.map((a) => `<td class="px-1 text-right">${r.areas[a] || ''}</td>`).join('')}
          <td class="px-2 text-right font-semibold ${r.over ? 'text-[#e03131]' : ''}"><button class="credit-limit">${r.kme}${r.limit==null?'':' / '+r.limit}${r.over ? ' 초과' : ''}</button></td><td class="px-2 text-right">${r.total}</td><td class="px-2 text-right font-semibold text-[#364fc7]">${r.prior || ''}</td><td class="px-2 text-right">${r.joint || ''}</td>
          <td class="text-xs text-[#f59f00]" title="${esc(r.unknown.join(', '))}">${r.unknown.length ? `학점 모름 ${r.unknown.length}` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  app.replaceChildren(el(c ? `<section>${workHeader('학생 자료')}<div class="gyo-panel">${body}</div></section>` : `<section class="gyo-full">${workHeader('학생 자료')}${body}</section>`));
  if(c)(await import('./credit-limit.mjs')).bindLimits(c,esc);
  if(c)(await import('./transfer-credits.mjs')).bindManual(c,current.filePath,esc,btn,showCredits);
  for (const b of document.querySelectorAll('[data-prior]')) b.onclick = async () => {
    const r = await window.gyojeom.priorEnroll(current.filePath, Number(b.dataset.prior),false,+b.dataset.term);
    if (!r.canceled) showCredits(r.error);
  };
  for (const b of document.querySelectorAll('[data-prior-remove]')) b.onclick = async () => {
    if (!(await confirmBox({ id: 'prior-remove', title: `${b.dataset.priorRemove}학년 ${+b.dataset.term?b.dataset.term+"학기":"통합"} 파일을 지울까요?`, lines: ['선택한 파일만 지워요. 다른 파일과 수기 기록은 유지해요.'], ok: '지우기' }))) return;
    const r = await window.gyojeom.priorEnroll(current.filePath, Number(b.dataset.priorRemove), true,+b.dataset.term);
    showCredits(r.error);
  };
  document.getElementById('credits-over-only')?.addEventListener('change', (e) => {
    document.querySelectorAll('.credit-row').forEach((row) => { row.hidden = e.target.checked && row.dataset.over !== 'true'; });
  });
}

// 학교 정보 (피그마 '/settings/school'). 처음 켰을 때 학교 정보가 없으면 이 화면부터 연다.
async function showSchool(errors, typed) {
  const r = await window.gyojeom.getSchool();
  const first = !r.school;
  const v = typed ?? r.school ?? { name: '', kind: r.kinds[0], office: '', classes: [null, null, null], joint_region: '', neis: r.neisDefault };
  const field = (id, label, val, extra = '') => `<label class="block text-[12px] text-[#707070]">${label}<input id="${id}" class="mt-1 block w-full text-[13px] text-[#141414]" value="${esc(val ?? '')}" ${extra}></label>`;
  const select = (id, label, list, val, empty) => `<label class="block text-[12px] text-[#707070]">${label}<select id="${id}" class="mt-1 flex w-full text-[13px] text-[#141414]">${empty ? `<option value="">${empty}</option>` : ''}${list.map((x) => `<option ${x === val ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  const save = `${first ? '' : '<button id="school-back" type="button" class="mr-2 rounded-lg border border-[#e0e0e0] px-3 py-1.5 text-[13px]">뒤로</button>'}<button id="school-save" form="school-form" class="${btn}">${first ? '저장하고 시작하기' : '저장'}</button>`;
  // 들어오기 전 화면으로 돌아간다. 바로 열려 이전 화면이 없으면 작업(또는 처음 화면)으로
  const back = () => (history.length > 1 ? history.back() : (location.hash = current ? '#/work' : '#/'));
  app.replaceChildren(el(`<section>${current && !first ? workHeader('학교 정보', { action: save }) : `<div class="gyo-title"><h1>학교 정보</h1><div class="ml-auto">${save}</div></div>`}
    ${first ? `<div id="school-first" class="gyo-note mb-4">${appearance.art('hello', 64)}<div><p class="font-semibold">처음이에요. 학교 정보부터 넣어 주세요.</p>
      <p class="text-[#707070]">한 번만 넣으면 이 PC의 모든 작업에서 이어 써요. 나중에 언제든 고칠 수 있어요.</p></div></div>` : ''}
    ${errors?.length ? `<ul id="school-errors" class="mb-4 list-disc rounded-lg bg-[#fff0f0] p-3 pl-8 text-[#e03131]" role="alert">${errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${first ? '<button type="button" class="tr-trigger" data-transfer>백업 복원 · 공유본 열기</button>' : ''}
    <form id="school-form" class="mx-auto grid max-w-[746px] grid-cols-2 items-start gap-4 pt-4">
      <div class="space-y-4 rounded-xl border border-[#e0e0e0] p-6"><h2>학교</h2>
        ${field('s-name', '학교 이름', v.name, 'placeholder="예: ○○고등학교" autocomplete="organization"')}
        ${select('s-kind', '학교 종류', r.kinds, v.kind)}
        ${select('s-office', '시·도 교육청', r.offices, v.office, '고르기')}
        <fieldset><legend class="text-[12px] text-[#707070]">학년별 학급 수</legend><div class="mt-1 flex h-8 items-center rounded-lg bg-[#f0f0f0] px-3 text-[13px]">
          ${[0, 1, 2].map((i) => `${i ? '<span class="px-1" aria-hidden="true">·</span>' : ''}<label class="flex items-center gap-1">${i + 1}학년<input id="s-classes-${i}" class="block min-h-6! w-6! bg-white/0! px-0! py-0! text-center" inputmode="numeric" value="${esc(v.classes?.[i] ?? '')}"></label>`).join('')}</div></fieldset>
        <div>${field('s-region', '우리 시·도에서 부르는 공동교육과정 이름', v.joint_region || r.regionNames[v.office] || '', 'placeholder="교육청을 고르면 채워져요"')}
          <p class="mt-1 text-[12px] text-[#707070]">교육청을 고르면 그 시·도에서 쓰는 이름이 자동으로 채워져요. 다르면 고쳐 주세요.</p></div>
      </div>
      <div class="space-y-4 rounded-xl border border-[#e0e0e0] p-6"><div><h2>나이스 자료에 쓰는 값</h2>
        <p class="mt-1 text-[12px] text-[#707070]">나이스 "학생명렬(양식파일)"에 적힌 값과 같게 적어요</p></div>
        ${field('s-course', '과정', v.neis?.course)}${field('s-track', '계열', v.neis?.track)}${field('s-dept', '학과', v.neis?.dept)}
      </div>
    </form></section>`));
  // 교육청을 고르면 공동교육과정 이름을 채운다. 직접 고친 이름은 덮어쓰지 않는다
  const region = document.getElementById('s-region');
  document.getElementById('s-office').addEventListener('change', (e) => {
    const auto = Object.values(r.regionNames);
    if (!region.value.trim() || auto.includes(region.value.trim())) region.value = r.regionNames[e.target.value] ?? '';
  });
  document.getElementById('school-back')?.addEventListener('click', back);
  document.getElementById('school-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value;
    const t = { name: val('s-name'), kind: val('s-kind'), office: val('s-office'), classes: [0, 1, 2].map((i) => val(`s-classes-${i}`)), joint_region: val('s-region'),
      neis: { course: val('s-course'), track: val('s-track'), dept: val('s-dept') } };
    const res = await window.gyojeom.saveSchool(t);
    if (res.errors) { showSchool(res.errors, t); return; }
    ui.saved('학교 정보를 저장했어요.');
    if (first) location.hash = current ? '#/work' : '#/';
    else back();
  });
}

// 프로필: 캐릭터 색상 고르기. 작업을 열지 않아도 처음 화면에서 들어올 수 있다.
function showProfile() {
  app.replaceChildren(el(`<section>${current ? workHeader('프로필') : '<h1 class="mb-6 text-2xl font-bold">프로필</h1>'}
    <div class="gyo-panel">${appearance.picker()}</div>
    ${current ? '' : `<a href="#/" class="mt-6 inline-block ${btnGhost}">처음으로</a>`}</section>`));
  appearance.bind();
}

// 아직 만들지 않은 메뉴: 막지 않고 준비 중이라고만 알린다
function showSoon(name) {
  if (!current) { location.hash = '#/'; return; }
  const key = menuOf(location.hash)?.key;
  const pose = { curriculum: 'upload', promote: 'inspect', timetable: 'arrange', exam: 'inspect', versions: 'arrange', backup: 'export' }[key];
  const illustration = key === 'ai'
    ? '<div class="gyo-providers"><img src="brand/claude.png" alt="Claude"><img src="brand/chatgpt.png" alt="ChatGPT"></div>'
    : appearance.art(pose || 'hello', 144);
  app.replaceChildren(el(`<section>${workHeader(name)}<div class="gyo-welcome">${illustration}
    <strong id="soon">${esc(name)} 기능을 준비하고 있어요.</strong>
    <p>다른 메뉴는 그대로 쓸 수 있어요.</p></div></section>`));
}

async function showWork() {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const p = d.promote;
  const steps = [
    { id: 'go-enroll', href: '#/work/upload/enroll', name: '수강신청 결과 올리기', done: d.enroll.students > 0, note: `학생 ${d.enroll.students}명` },
    { id: 'go-sections', href: '#/work/sections', name: '시간 묶음과 분반 수 넣기', done: d.sections.subjects.some((x) => x.sections), note: `분반 ${d.sections.subjects.reduce((a, x) => a + (x.sections ?? 0), 0)}개` },
    { id: 'go-blocks', href: '#/work/blocks', name: '분반을 시간 묶음에 놓기', done: d.blocks.placed, note: '배치 완료' },
    { id: 'go-assign', href: '#/work/assign', name: '학생 배정', done: d.assign.done, note: `미배정 ${d.assign.unassigned}명` },
    { id: 'go-unassigned', href: '#/work/unassigned', name: '미배정 학생과 이유 보기', done: d.assign.done, note: d.assign.unassigned ? `${d.assign.unassigned}명 확인 필요` : '없음' },
    { id:'go-headcount',href:'#/work/headcount',name:'분반별 인원표 확인',done:d.assign.done,note:'분반별 인원 보기' },
    { id: 'go-promote', href: '#/work/upload/promote', name: '진급반 결과 올리기', done: p.file != null, note: `짝 안 맞음 ${p.enrollOnly.length + p.promoteOnly.length}명` },
    { id: 'go-confirm', href: '#/work/confirm', name: '편성안 확정', done: d.work.confirmed_at != null, note: `확정됨 ${d.work.confirmed_at}` },
    { id: 'go-export', href: '#/work/export', name: '나이스 자료 내보내기', done: d.work.confirmed_at != null, note: '내보낼 수 있음' },
  ];
  // 작업 첫 화면: 9단계를 카드 두 열로 (decisions 17 — 순서를 막지 않고, 다음에 할 단계만 파랗게 짚어 준다)
  const [, nextHref] = nextStep(d);
  const arrow = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#adadad" stroke-width="1.5" aria-hidden="true"><path d="M6 3.5l4.5 4.5L6 12.5"/></svg>';
  app.replaceChildren(el(`
    <section>
      <div class="gyo-title"><div class="min-w-0"><h1 id="work-title">${esc(d.title)}</h1><p id="work-path" class="truncate text-[12px] text-[#adadad]" title="${esc(d.filePath)}">${esc(d.filePath)}</p></div>
        <div class="ml-auto flex items-center gap-2"><button id="work-folder" class="${btnGhost}">폴더 지정</button><a href="#/" class="${btnGhost}">처음으로</a></div></div>
      <output id="folder-message"></output>
      <ol id="work-steps" class="grid grid-cols-2 gap-3">
        ${steps.map((s, i) => {
          const next = s.href === nextHref && !s.done;
          return `<li><a href="${s.href}" id="${s.id}" class="gyo-gcard flex h-[72px] items-center gap-4 px-5 hover:!border-[#adadad] ${next ? '!border-[#4c6ef5]' : ''}">
            <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${s.done ? 'bg-[#ebfbee] text-[#2f9e44]' : next ? 'bg-[#edf2ff] text-[#4c6ef5]' : 'bg-[#f3f3f3] text-[#707070]'}">${s.done ? '✓' : i + 1}</span>
            <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-semibold">${s.name}</span>
              <span class="block truncate text-[12px] ${s.done ? 'text-[#2f9e44]' : next ? 'text-[#4c6ef5]' : 'text-[#707070]'}">${s.done ? esc(s.note) : next ? '다음에 할 일' : '아직 안 함'}</span></span>
            ${arrow}</a></li>`;
        }).join('')}
      </ol>
    </section>`));
  const choose=document.getElementById('work-folder');
  choose.onclick=async()=>{
    choose.disabled=true;
    const res=await window.gyojeom.chooseWorkFolder(d.filePath);
    choose.disabled=false;
    if(res.canceled||!choose.isConnected)return;
    if(res.error){document.getElementById('folder-message').textContent=res.error;return}
    current=res;
    await showWork();await renderSide();
    ui.saved('작업 폴더를 지정했어요.');
  };
}

// S2 수강신청 결과 올리기 — 상태: 파일 없음 / 읽는 중 / 읽기 성공 / 읽기 실패
// S28 편제표와 맞춰 보기: 편제표에 없는 과목 / 학기가 다른 과목 / 편제표 선택 과목인데 신청 파일에 없는 과목
function curriculumMatchBox(m, subjects) {
  if (!m) return '';
  const n = m.missing.length + m.otherSem.length + m.notEnrolled.length;
  // 피그마 D4 '읽기 성공': 한 줄 알림 "편제표에 없는 과목이 있어요 · 물리학II (12명)" + 편제표에서 보기. 종류가 여럿이면 줄을 더한다
  if (!n) return banner('ok', 'enroll-curriculum', `${m.entryYear}학년도 입학 편제표(${m.sems.join('·')})와 과목이 모두 맞아요.`);
  const count = new Map((subjects ?? []).map((x) => [x.name, x.count]));
  const lines = [
    [m.missing, '편제표에 없는 과목이 있어요', (x) => `${esc(x)}${count.has(x) ? ` (${count.get(x)}명)` : ''}`],
    [m.otherSem, '편제표와 학기가 다른 과목이 있어요', (x) => `${esc(x.name)} (신청 ${x.asked}, 편제표 ${esc(x.plan)})`],
    [m.notEnrolled, '편제표 선택 과목인데 신청 파일에 없어요', (x) => `${esc(x.name)} (${esc(x.group)})`],
  ].filter(([items]) => items.length).map(([items, title, one]) => `<p>${title} · ${items.map(one).join(', ')}</p>`).join('');
  return banner('warn', 'enroll-curriculum', lines, '', '<a href="#/curriculum" class="ml-auto shrink-0 font-semibold">편제표에서 보기</a>');
}

// D4 공통: 앱 안 확인 창 (피그마 확인 창 모양). 확인하면 true
function confirmBox({ id = 'confirm', title, lines = [], ok = '확인' }) {
  return new Promise((resolve) => {
    const dlg = el(`<div id="${id}-dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <div class="w-[420px] rounded-xl border border-[#e0e0e0] bg-white p-6 shadow-xl"><h2 id="${id}-title" class="mb-3 text-[18px] font-bold">${esc(title)}</h2>
        ${lines.map((l) => `<p class="mb-3 text-[#505768]">${esc(l)}</p>`).join('')}
        <div class="mt-5 flex justify-end gap-2"><button type="button" id="${id}-cancel" class="${btnGhost}">취소</button><button type="button" id="${id}-ok" class="${btn}">${esc(ok)}</button></div></div></div>`);
    document.body.append(dlg);
    const done = (v) => { dlg.remove(); document.removeEventListener('keydown', esc_); resolve(v); };
    const esc_ = (e) => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', esc_);
    dlg.querySelector(`#${id}-cancel`).addEventListener('click', () => done(false));
    dlg.querySelector(`#${id}-ok`).addEventListener('click', () => done(true));
    dlg.querySelector(`#${id}-ok`).focus();
  });
}
const fileIcon = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true" class="text-[#707070]"><path d="M3.5 1.5h6l3 3v10h-9z M9.5 1.5v3h3"/></svg>';
const uploadedAt = (iso) => { if (!iso) return ''; const t = new Date(iso); return `${t.getMonth() + 1}월 ${t.getDate()}일 ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} 올림`; };
const banner = (tone, id, title, sub = '', link = '') => {
  const c = { ok: ['bg-[#ebfbee]', 'bg-[#2f9e44]'], warn: ['bg-[#fff8e6]', 'bg-[#f59f00]'], bad: ['bg-[#fff0f0]', 'bg-[#e03131]'] }[tone];
  return `<div ${id ? `id="${id}"` : ''} ${tone === 'bad' ? 'role="alert"' : ''} class="gyo-banner mb-4 flex items-center gap-2 rounded-lg ${c[0]} px-4 py-2.5"><span class="h-2 w-2 shrink-0 rounded-full ${c[1]}" aria-hidden="true"></span>
    <div class="min-w-0 flex-1">${title}${sub ? `<div class="text-xs text-[#707070]">${sub}</div>` : ''}</div>${link}</div>`;
};
// 학생 자료 화면 틀 (피그마 D4): 판을 꽉 채우고, 긴 표는 판 안에서만 스크롤한다 (머리 줄은 위에 붙음). 안쪽 여백 기본 24
const stuPage = (header, body, box = 'mx-6 mb-6 mt-6') => `<section class="gyo-full">${header}<div class="gyo-panel flex min-h-0 flex-1 flex-col ${box}">${body}</div></section>`;
const stuTable = 'min-h-0 flex-1 overflow-auto rounded-xl border border-[#e0e0e0] [&::-webkit-scrollbar]:w-0'; // 시안처럼 스크롤 막대는 숨김 (휠로 움직임)
const stuHead = 'text-left [&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:h-8 [&_th]:bg-[#f3f3f3] [&_th]:py-0!';
const stuChevron = '<svg class="ml-auto shrink-0 text-[#707070]" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const stuSummary = 'flex h-12 cursor-pointer list-none items-center gap-2 px-4 [&::-webkit-details-marker]:hidden';
// 파일 끌어다 놓기 (피그마 '올리기 전'): 놓은 파일 경로로 바로 올린다
const dropZone = (id, emptyId, title, pickId) => `<div id="${id}" class="m-2 flex [&_.gyo-art]:w-[125px]! min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#e0e0e0] p-6 text-center">
    ${appearance.art('upload')}<h2 id="${emptyId}" class="mt-2 text-[17px]">${title}</h2><p class="mt-1 text-[#707070]">받은 파일을 그대로 올려요. 열을 지우거나 고칠 필요 없어요.</p>
    <button id="${pickId}" class="${btn} mt-3">파일 고르기</button></div>`;
function bindDrop(id, run) {
  const zone = document.getElementById(id);
  if (!zone) return;
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('border-[#4c6ef5]', 'bg-[#f5f7ff]'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('border-[#4c6ef5]', 'bg-[#f5f7ff]'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) run(window.gyojeom.pathOf(f), f.name);
  });
}
const readingView = (id, name) => `<div id="${id}" class="m-2 flex min-h-0 flex-1 flex-col items-center justify-center gap-2" aria-live="polite"><h2 class="text-[17px]">읽는 중…</h2>
    ${name ? `<p class="mt-1 text-[#707070]">${esc(name)}</p>` : '<p class="mt-1 text-[#707070]">파일을 고르면 바로 읽어요</p>'}
    <div class="mt-1 h-1 w-[400px] overflow-hidden rounded bg-[#f0f0f0]"><div class="gyo-progress h-full w-1/3 rounded bg-[#4c6ef5]"></div></div></div>`;

// S2·D4 수강신청 결과 — 상태: 올리기 전(끌어다 놓기) / 읽는 중 / 읽기 성공 / 읽기 실패(문제가 있는 곳) / 다시 올리기 확인
async function showEnroll(error, context, failedFile) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const s = d.enroll;
  const has = s.students > 0;
  const missing = new Set(d.curriculumMatch?.missing ?? []);
  let action = '';
  let body, fileRow = '';
  const subjectTable = (list, id) => `<div class="${stuTable}"><table class="w-full">
        <thead class="${stuHead}"><tr><th class="px-4">과목</th><th class="px-4 text-right">신청 인원</th></tr></thead>
        <tbody id="${id}">${[...new Set(list.map((x) => x.group))].map((g) => `<tr class="enroll-group border-t bg-white"><td colspan="2" class="h-8 px-4 py-0! text-[12px] font-semibold text-[#141414]">${esc(g)}</td></tr>
          ${list.filter((x) => x.group === g).map((x) => `<tr class="subject-row border-t"><td class="px-4 ${missing.has(x.name) ? 'text-[#f59f00]' : ''}">${esc(x.name)}</td><td class="px-4 text-right">${x.count}명</td></tr>`).join('')}`).join('')}</tbody></table></div>`;
  if (error) {
    action = `<button id="enroll-pick" class="${btn}">다른 파일 고르기</button>`;
    body = `${banner('bad', 'enroll-error', `<p class="font-semibold text-[#141414]">파일을 읽지 못했어요 · ${esc(error)}</p>`, `${failedFile ? `${esc(failedFile)} · ` : ''}줄을 고친 파일을 다시 올리거나, 그 학생을 지우고 올려요`)}
      ${context?.length ? `<h2 class="mb-4">문제가 있는 곳</h2><div class="min-h-0 overflow-auto rounded-xl border border-[#e0e0e0]"><table id="enroll-context" class="w-full">
        <thead class="${stuHead}"><tr><th class="w-[88px] px-4">줄</th><th class="w-[96px]">학번</th><th class="w-[128px]">이름</th><th class="pr-4">선택 과목</th></tr></thead>
        <tbody class="[&_td]:h-10 [&_td]:py-1!">${context.map((r) => `<tr class="border-t ${r.bad ? 'bg-[#fff0f0]' : ''}"><td class="px-4 text-[#707070]">${r.row}</td>
          <td class="whitespace-nowrap"><span class="${r.bad === '학번' ? '-ml-2 inline-block w-[96px] rounded border border-[#e03131] px-2 py-0.5 text-[#e03131]' : ''}">${esc(r.no || '(비어 있음)')}</span></td><td class="whitespace-nowrap">${esc(r.name)}</td>
          <td class="pr-4">${esc(r.picks.join(', '))}${r.bad && r.bad !== '학번' ? ` <span class="rounded border border-[#e03131] px-1 text-[#e03131]">${esc(r.bad)}: ${esc(r.badValue ?? '')}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${has ? `<p class="mt-4 text-sm text-[#707070]">이전에 올린 수강신청 결과(학생 ${s.students}명)는 그대로 있어요.</p>` : ''}`;
  } else if (!has) {
    body = dropZone('enroll-drop', 'enroll-empty', '수강신청 결과 엑셀을 끌어다 놓아요', 'enroll-pick');
  } else {
    action = `<button id="enroll-pick" class="${btnGhost}">다시 올리기</button>`;
    fileRow = `<div class="mb-4 flex items-center gap-2">${fileIcon}<b>${esc(s.file)}</b><span class="text-xs text-[#707070]">${uploadedAt(s.at)}</span>
        <p id="enroll-summary" class="ml-auto text-[15px] font-semibold">학생 ${s.students}명 · 과목 ${s.subjects.length}개</p></div>`;
    body = `${curriculumMatchBox(d.curriculumMatch, s.subjects)}
      ${s.warnings.length ? banner('warn', 'enroll-warnings', `<p class="font-semibold">신청 과목 수 확인 ${s.warnings.length}건</p><p>묶음별로 선택한 과목 수를 확인하세요. 잘못된 신청은 원본에서 고친 뒤 다시 올려 주세요.</p><ul class="max-h-24 list-disc overflow-auto pl-5">${s.warnings.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`) : ''}
      `;
  }
  // 올리는 방법: 한 번에 / 학기별로 나눠 (사용자 2026-12-29, 피그마 377:19995 · 377:20140 · 377:20304). 고른 방법은 이 PC에 작업마다 기억
  const modeKey = 'enroll-mode:' + current.filePath;
  const split = !error && localStorage.getItem(modeKey) === 'split';
  if (!error) {
    const modeBtn = (v, label) => `<button type="button" data-enroll-mode="${v}" aria-pressed="${(v === 'split') === split}" class="h-[30px] rounded-md px-3 text-[13px] ${(v === 'split') === split ? 'bg-white font-semibold' : 'text-[#707070]'}">${label}</button>`;
    const modeRow = `<div id="enroll-mode" class="mb-4 flex shrink-0 items-center gap-3"><span class="text-[13px] text-[#707070]">올리는 방법</span><div role="group" aria-label="올리는 방법" class="inline-flex gap-0.5 rounded-lg bg-[#f3f3f3] p-1">${modeBtn('one', '한 번에 올리기')}${modeBtn('split', '학기별로 나눠 올리기')}</div>
      <span class="ml-auto text-[12px] text-[#707070]">${split ? '학기마다 따로 올려요. 다시 올려도 다른 학기는 그대로예요.' : '두 학기가 든 파일 하나, 또는 학기 파일 두 개를 한 번에 올려요.'}</span></div>
      <p id="enroll-formats" class="mb-4 shrink-0 text-[12px] text-[#707070]">나이스·압핀·학생과목선택 내역 같은 다른 양식도 그대로 읽어요.</p>`; // 피그마 377:19995 '다른 양식 안내'
    if (split) {
      const semZone = (n) => `<div id="enroll-drop-${n}" class="flex min-h-0 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#e0e0e0] p-6 text-center [&_.gyo-art]:w-[96px]!">${appearance.art('upload')}<h2 class="text-[15px]">${n}학기 수강신청 결과</h2><p class="text-[#707070]">아직 안 올렸어요</p><button type="button" id="enroll-pick-${n}" class="${btn} mt-2">파일 고르기</button></div>`;
      // 파일 상자는 두 줄로 낮게 (윗줄 '2학기 · 파일 이름', 아랫줄 학생·과목·올린 시각, 사용자 2026-12-29)
      const semCard = (x) => x.subjects
        ? `<div class="flex items-center gap-3 rounded-xl border border-[#e0e0e0] px-4 py-2.5"><div class="min-w-0 flex-1"><p class="flex min-w-0 items-baseline gap-2"><b class="shrink-0 text-[12px] text-[#2f9e44]">${x.semester}학기</b><span class="truncate font-semibold">${esc(x.file ?? '')}</span></p>
          <p class="truncate text-[12px] text-[#707070]">학생 ${x.students}명 · 과목 ${x.subjects}개${x.at ? ` · ${uploadedAt(x.at)}` : ''}</p></div><button type="button" id="enroll-pick-${x.semester}" class="${btnGhost}">다시 올리기</button></div>`
        : `<div id="enroll-drop-${x.semester}" class="flex items-center gap-3 rounded-xl border border-dashed border-[#e0e0e0] px-4 py-2.5"><div class="min-w-0 flex-1"><p class="flex items-baseline gap-2"><b class="text-[12px] text-[#707070]">${x.semester}학기</b><span class="text-[#707070]">아직 안 올렸어요</span></p>
          <p class="text-[12px] text-[#adadad]">파일을 고르거나 끌어다 놓아요</p></div><button type="button" id="enroll-pick-${x.semester}" class="${btn}">파일 고르기</button></div>`;
      // 두 학기를 반반: 학기마다 파일 상자 + 그 학기 과목 표 (사용자 2026-12-29, 피그마 378:739 · 378:519)
      const half = (x) => `<div class="flex min-h-0 flex-col gap-4">${semCard(x)}${x.subjects ? subjectTable(s.subjects.filter((y) => y.semester === x.semester), `enroll-table-${x.semester}`)
        : `<div class="flex min-h-0 flex-1 items-center justify-center rounded-xl bg-[#f7f8fb] text-[#707070]">${x.semester}학기 파일을 올리면 과목이 여기 보여요</div>`}</div>`;
      body = has ? `${body}<div id="enroll-semesters" class="grid min-h-0 flex-1 grid-cols-2 gap-4">${s.semesters.map(half).join('')}</div>` : `<div id="enroll-semesters" class="grid min-h-0 flex-1 grid-cols-2 gap-4">${[1, 2].map(semZone).join('')}</div>`;
      action = '';
    } else body = fileRow + body + (has ? subjectTable(s.subjects, 'enroll-table') : '');
    body = modeRow + body;
  } else body = fileRow + body; // 읽기 실패: 표 없이 문제가 있는 곳만
  // 교점 양식 받기는 제목 줄에 늘 보이게 (사용자 2026-12-29: 아래쪽에 두면 잘 안 보임, 피그마 377:19995)
  action = (action || '') + `<button type="button" id="enroll-template" class="${btnGhost}">교점 양식 받기 ↓</button>`;
  if (!split) action=(action||'')+`<button type="button" id="enroll-pair" class="${btnGhost}">두 학기 함께 올리기</button>`;
  // 끌어다 놓는 칸은 이 화면에서 판 너비 그대로 (피그마 377:19995)
  app.replaceChildren(el(stuPage(workHeader('학생 자료', { action }), body, 'mx-6 mb-6 mt-6 [&_#enroll-drop]:m-0')));
  document.getElementById('enroll-template').onclick = async () => {
    const r = await window.gyojeom.enrollTemplate();
    if (r.ok) ui.saved(`${r.file}을(를) 저장했어요. 학생마다 한 줄, 신청한 과목 칸에 1을 적어 올려요.`);
    else if (r.error) ui.saved(r.error);
  };
  for (const b of document.querySelectorAll('[data-enroll-mode]')) b.onclick = () => { localStorage.setItem(modeKey, b.dataset.enrollMode); showEnroll(); };
  const pairBtn = document.getElementById('enroll-pair');
  if (pairBtn) pairBtn.onclick=async()=>{
    if(has&&!await confirmBox({id:'pair-replace',title:'두 학기 신청을 함께 바꿀까요?',lines:['두 파일에 없는 과목과 배정은 제외돼요. 같은 학번의 진급반을 유지해요.'],ok:'파일 선택'}))return;
    const res=await window.gyojeom.uploadPair(current.filePath);
    if(res.ok)renderSide();
    if(!res.canceled)showEnroll(res.error);
  };
  const upload = async (given, name, sem) => {
    if ((sem ? s.semesters[sem - 1].subjects > 0 : has) && !(await confirmBox({ id: 'reupload', title: '수강신청 결과를 다시 올릴까요?', lines: ['분반 수와 배정은 그대로 둬요.', '신청이 바뀐 학생만 "다시 확인 필요"로 보여요.', '지금 상태는 버전으로 남아요.'], ok: '다시 올리기' }))) return; // 지금 상태는 작업 파일 자동 버전에 이미 남아 있다 (lib/versions.js)
    document.getElementById('enroll-pick')?.setAttribute('disabled', '');
    // 피그마 '읽는 중': 제목 줄의 다시 올리기는 흐리게 막아 둔다
    if (!has) document.getElementById('enroll-pair')?.insertAdjacentHTML('beforebegin', `<button type="button" class="${btnGhost} text-[#adadad]" disabled>다시 올리기</button>`);
    document.getElementById('enroll-pair')?.setAttribute('disabled', '');
    document.querySelector('#app .gyo-panel').innerHTML = readingView('enroll-reading', name);
    const res = await window.gyojeom.uploadEnroll(current.filePath, { path: given, confirmed: true, semester: sem });
    if (res.ok) renderSide();
    if (res.canceled) showEnroll(); else showEnroll(res.error, res.context, res.file);
  };
  document.getElementById('enroll-pick')?.addEventListener('click', () => upload());
  bindDrop('enroll-drop', upload);
  for (const n of [1, 2]) {
    document.getElementById(`enroll-pick-${n}`)?.addEventListener('click', () => upload(undefined, undefined, n));
    bindDrop(`enroll-drop-${n}`, (given, name) => upload(given, name, n));
  }
}

// S3·D4 진급반 자료 — 상태: 올리기 전 / 진급자료 먼저(수강신청 기다림) / 짝 안 맞음(두 칸) / 짝 다 맞음
async function showPromote(error) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const p = d.promote;
  const miss = p.enrollOnly.length + p.promoteOnly.length;
  const matched = p.file && !p.waiting;
  const status = matched ? `<span class="${miss ? 'text-[#e03131]' : 'text-[#2f9e44]'}">${miss ? '' : '<span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#2f9e44] align-middle" aria-hidden="true"></span>'}<span id="promote-summary">짝 안 맞음 ${miss}명</span></span>` : '';
  const board = p.file === '교점 진급반'; // 진급반 화면에서 정한 반을 그대로 가져온 경우 (lib/promotion.js)
  const action = !p.file ? '' : `<button id="promote-pick" class="${btnGhost}">${matched && miss ? '진급자료 다시 올리기' : board ? '파일로 올리기' : '다시 올리기'}</button>`;
  const read = board
    ? banner('ok', '', `<p id="promote-waiting">교점 진급반에서 정한 반을 그대로 가져왔어요 <span class="ml-1 text-xs text-[#707070]">${uploadedAt(p.at).replace(/ 올림$/, '')}</span></p>`, '', '<a href="#/promote" class="ml-auto shrink-0 font-semibold">진급반에서 보기</a>')
    : banner('ok', '', `<p id="promote-waiting" class="font-semibold">진급자료 ${p.rows}명을 읽었어요</p>`, `${esc(p.file ?? '')} · ${uploadedAt(p.at)}`);
  // 칸 너비는 피그마 D4 (기다림 표: 진급반·진급번호·진급학번·짝 / 짝 맞은 표: 새 반·새 번호·새 학번)
  const w = (wait) => (wait ? ['w-[80px]', 'w-[88px]', 'w-[88px]'] : ['w-[110px]', 'w-[52px]', 'w-[130px]']);
  const table = (rows, wait, fill = true) => `<div class="${fill ? stuTable : 'overflow-hidden rounded-xl border border-[#e0e0e0]'}"><table class="w-full">
      <thead class="${stuHead}"><tr><th class="w-[120px] px-4">${wait ? '이전 학번' : '지금 학번'}</th><th>이름</th><th class="${w(wait)[0]} text-center">${wait ? '진급반' : '새 반'}</th><th class="${w(wait)[1]} text-center">${wait ? '진급번호' : '새 번호'}</th><th class="${w(wait)[2]} text-center">${wait ? '진급학번' : '새 학번'}</th>${wait ? '<th class="w-[104px] text-center">짝</th>' : ''}</tr></thead>
      <tbody id="promote-table">${rows.map((r) => `<tr class="border-t"><td class="px-4 text-[#707070]">${esc(r.no)}</td><td>${esc(r.name)}</td><td class="text-center">${r.cls ? `${r.cls}반` : '-'}</td><td class="text-center">${r.num ?? '-'}</td>
        <td class="text-center ${wait ? '' : 'font-semibold'}">${esc(r.newNo ?? '')}</td>${wait ? '<td class="text-center text-[#adadad]">기다림</td>' : ''}</tr>`).join('')}</tbody></table></div>`;
  let body;
  if (error) body = banner('bad', 'promote-error', `<p class="font-semibold">파일을 읽지 못했어요 · ${esc(error)}</p>`);
  else body = '';
  if (!p.file) body += dropZone('promote-drop', 'promote-empty', '진급자료 엑셀을 끌어다 놓아요', 'promote-pick');
  else if (p.waiting) {
    body += `${read}<div class="mb-4 flex items-center rounded-lg bg-[#f3f3f3] px-4 py-3"><span>수강신청 결과를 올리면 학번으로 저절로 짝지어요</span><a href="#/work/upload/enroll" class="ml-auto font-semibold">수강신청 결과 올리기</a></div>
      ${table(p.list.map((r) => ({ no: r.prev_no, name: r.name, cls: r.new_class, num: r.new_number, newNo: r.new_student_no })), true)}`;
  } else {
    const rows = d.students.filter((s) => s.new_class != null).map((s) => ({ no: s.prev_no || s.student_no, name: s.name, cls: s.new_class, num: s.new_number, newNo: s.new_student_no }));
    const card = (title, sub, list, hint) => `<div class="rounded-xl border border-[#e0e0e0]"><div class="border-b border-[#e0e0e0] px-4 pb-3 pt-4"><h2>${title}</h2><p class="mt-0.5 text-xs text-[#707070]">${sub}</p></div>
        ${list.length ? list.map((r) => `<div class="flex items-center gap-4 border-t border-[#e0e0e0] px-4 py-3 first:border-t-0"><span class="w-[52px] text-[#707070]">${esc(r.student_no)}</span><b>${esc(r.name)}</b><span class="ml-auto text-xs text-[#707070]">${hint}</span></div>`).join('') : '<p class="px-4 py-3 text-[#adadad]">없어요</p>'}</div>`;
    body += miss
      ? `<div id="promote-miss" class="grid grid-cols-2 items-start gap-4">${card(`수강신청에만 있는 학생 ${p.enrollOnly.length}명`, '진급자료에 이 학번이 없어요', p.enrollOnly, '전학 왔거나 학번이 바뀌었을 수 있어요')}
          ${card(`진급자료에만 있는 학생 ${p.promoteOnly.length}명`, '수강신청 결과에 이 학번이 없어요', p.promoteOnly, '수강신청을 안 했을 수 있어요')}</div>
        <p class="my-4 text-[#707070]">맞는 진급자료를 다시 올리면 바로 다시 짝지어요.</p>
        <details class="min-h-0 overflow-auto rounded-lg bg-[#f3f3f3]"><summary class="${stuSummary} font-semibold text-[#2f9e44]"><span class="h-2 w-2 rounded-full bg-[#2f9e44]" aria-hidden="true"></span>짝 맞은 학생 ${p.matched}명${stuChevron}</summary><div class="p-2">${table(rows, false, false)}</div></details>`
      : `${read}${table(rows)}`;
  }
  app.replaceChildren(el(stuPage(workHeader('학생 자료', { status, action }), body)));
  const upload = async (given, name) => {
    document.querySelector('#app .gyo-panel').innerHTML = readingView('promote-reading', name);
    const res = await window.gyojeom.uploadPromote(current.filePath, { path: given });
    if (res.ok) renderSide();
    showPromote(res.canceled ? undefined : res.error);
  };
  document.getElementById('promote-pick').addEventListener('click', () => upload());
  bindDrop('promote-drop', upload);
}

// S4 시간 묶음 개수와 과목별 분반 수 — 상태: 입력 전 / 입력 완료 / 넘침 경고 / 시간 묶음 부족 경고
// 고르게 나눈 정원 (lib/sections.js evenSplit과 같은 규칙): 31명·2반 → "16, 15"
const split = (count, n) => Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0)).join(', ');

// 피그마 '선택 묶음 고치기'(159:6481): 이름 128 · 택 · 고를 개수 48 · 오른쪽 과목 수. 새 묶음 줄은 옅은 파랑
const groupRow = (name, pick, from) => `<tr class="border-t border-[#e0e0e0] ${from ? '' : 'bg-[#edf2ff]'}" data-from="${esc(from)}">
  <td class="w-[152px] pl-4"><input class="gname w-[128px] font-bold" value="${esc(name)}" placeholder="예: 1학기 [택1]" aria-label="묶음 이름"></td>
  <td class="w-[27px] text-[12px] text-[#707070]">택</td>
  <td><input class="gpick w-12 font-bold" value="${esc(pick ?? '')}" aria-label="고를 개수"></td>
  <td class="gcount pr-4 text-right text-[12px] text-[#707070]"></td></tr>`;
// 묶음 이름에 '택'이 없으면 고를 개수를 붙여 보인다 (피그마 '2-1 A그룹 · 택2')
const groupLabel = (name, pick) => (pick != null && !String(name).includes('택') ? `${name} · 택${pick}` : name);

// 피그마 '/work/sections'(136:3032, 159:5932·6214·6481·6713): 위에 원하는 반 인원, 아래 선택 묶음마다 과목 줄이 있는 표 하나. 저장은 제목 줄 오른쪽
let openGroupEditor = false;
async function showSections(saved = false, term = current?movingTerm():'all') {
  const editGroups = openGroupEditor;
  openGroupEditor = false;
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const s = d.sections;
  if (d.enroll.students === 0) {
    app.replaceChildren(el(`<section class="gyo-full">${workHeader('분반')}${emptyState('sections-empty', '수강신청 결과를 먼저 올려 주세요', '과목마다 신청한 학생 수를 보고 분반 수를 정해요.', [['#/work/upload/enroll', '수강신청 결과 올리기']])}</section>`));
    return;
  }
  const {recommend,bindFillMissing}=await import('./section-recommendations.mjs');
  const { sectionTerms } = await import('./section-terms.mjs');
  const { sectionParts } = await import('./section-parts.mjs');
  const mobileGroups = s.groups.some((g) => g.mobile);
  const step = (id, k, label) => `<button type="button" class="gyo-step" data-step="${k}" data-for="${id}" aria-label="${label}">${k < 0 ? '−' : '+'}</button>`;
  const subjectRows = (g) => s.subjects.filter((x) => x.group === g.group).map((x) => `<tbody><tr class="border-t border-[#e0e0e0]" data-id="${x.id}" data-count="${x.count}"><td class="pl-4"><div class="sec-name"><span>${esc(x.name)}</span><button type="button" data-divide="${x.id}" aria-expanded="false">두 줄로 나누기</button></div></td><td class="text-right text-[#707070]">${x.count}명</td><td id="rec-${x.id}" class="text-center"></td>
      <td><div class="flex items-center justify-center">${step(x.id, -1, `${x.name} 분반 줄이기`)}<input id="sec-${x.id}" class="gyo-step-num" value="${esc(x.sections ?? '')}" aria-label="${esc(x.name)} 분반 수">${step(x.id, 1, `${x.name} 분반 늘리기`)}</div></td>
      <td><input id="max-${x.id}" class="w-[176px]" value="${esc(x.max ?? (x.sections > 1 ? split(x.count, x.sections) : ''))}" placeholder="예: 15, 15" aria-label="${esc(x.name)} 분반별 정원"></td>
      <td id="exp-${x.id}" class="pr-4 text-right"></td></tr>
    <tr class="ow-row" hidden><td colspan="3"></td><td colspan="3" id="ow-${x.id}" tabindex="-1" class="pb-2 text-[12px]"></td></tr></tbody>`).join('');
  const groupHead = (g, i) => `<tr class="gyo-sec-group border-t border-[#e0e0e0]"><td colspan="4" class="pl-4"><span class="grp-name text-[12px] font-bold">${esc(groupLabel(g.group, g.pick))}</span>
      ${g.layout ? `<span class="plan-widths ml-2 text-[12px] text-[#4c6ef5]">${g.mobile ? esc(g.mobile.studentLoad ?? '통합 이동반') : g.layout.map((b, j) => `${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[j] ?? j + 1} ${b.width}교시${b.split ? ' (' + b.width / 2 + '+' + b.width / 2 + ')' : ''}`).join(' · ')}</span>` : ''}
      ${g.mobile ? `<button type="button" class="ml-2 text-[12px] text-[#4c6ef5]" data-release="${g.mobile.sem}">통합 해제</button>` : ''}</td>
    <td colspan="2" class="pr-4 text-right"><span id="bw-${i}" class="mr-2 text-[12px] text-[#e03131]"></span><label class="text-[12px] text-[#707070]">시간 묶음
      <input id="blocks-${i}" ${g.mobile ? 'readonly' : ''} data-pick="${g.pick ?? ''}" class="gyo-sec-blocks ml-2" value="${esc(g.blocks ?? '')}"></label></td></tr>`;
  app.replaceChildren(el(`
    <section class="gyo-full">
      ${workHeader('분반', { data:d, status: '<span id="sections-status"></span>', action: `<span id="notice" role="status" hidden></span>
        <span class="sec-main"><button id="sections-save" form="sections-form" class="${btn}">저장</button></span>
        <span class="sec-edit flex gap-2" hidden><button type="button" id="group-close" class="${btnGhost}">닫기</button><button type="button" id="group-save" class="${btn}">묶음 저장</button></span>` })}
      <form id="sections-form" class="gyo-sec flex min-h-0 flex-1 flex-col px-6 py-4">
        <div class="mb-4 flex h-8 shrink-0 items-center gap-3"><label for="class-size" class="font-semibold">원하는 반 인원</label>
          <select id="class-size" class="w-[112px]"><option value="">직접 넣기</option>${Array.from({ length: 21 }, (_, i) => i + 15).map((v) =>
            `<option value="${v}" ${String(s.classSize ?? '') === String(v) ? 'selected' : ''}>${v}명</option>`).join('')}</select>
          <span class="sec-hint text-[12px] text-[#707070]">선택한 학기에 적용해요</span>
          ${mobileGroups ? '' : '<button type="button" id="group-open" class="ml-auto font-semibold">선택 묶음 고치기</button>'}</div>
        <div id="sections-card" tabindex="0" aria-label="학기별 과목과 분반" class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[#e0e0e0]">
          <table class="w-full table-fixed"><thead><tr><th class="pl-4 text-left">과목</th><th class="w-16 text-right">신청</th><th class="w-24 text-center">추천</th><th class="w-[120px] text-center">분반 수</th><th class="w-[188px] text-left">분반별 정원</th><th class="w-24 pr-4 text-right">예상 반 인원</th></tr></thead>
          ${s.groups.map((g, i) => '<tbody>'+groupHead(g, i)+'</tbody>' + subjectRows(g)).join('')}</table></div>
      </form>
      <div id="group-edit" class="gyo-sec grid min-h-0 flex-1 grid-cols-2 items-start gap-4 overflow-y-auto px-6 pb-4 pt-6" hidden>
        <div class="rounded-xl border border-[#e0e0e0]"><div class="border-b border-[#e0e0e0] p-4"><h2>선택 묶음</h2><p class="text-[12px] text-[#707070]">이름과 고를 개수를 고쳐요</p></div>
          <table class="w-full"><tbody id="group-rows">${s.groups.map((g) => groupRow(g.group, g.pick, g.group)).join('')}</tbody></table>
          <div class="border-t border-[#e0e0e0] p-4"><button type="button" id="group-add" class="inline-flex h-8 items-center rounded-lg bg-[#f0f0f0] px-3 font-semibold hover:bg-[#e0e0e0]">묶음 더하기</button></div></div>
        <div class="rounded-xl border border-[#e0e0e0]"><div class="border-b border-[#e0e0e0] p-4"><h2>과목마다 묶음</h2><p class="text-[12px] text-[#707070]">파일의 묶음이 틀렸으면 여기서 옮겨요</p></div>
          ${s.subjects.map((x) => `<label class="gyo-gsel flex min-h-11 items-center justify-between gap-2 border-t border-[#e0e0e0] pl-4 pr-4 first-of-type:border-t-0"><span><span class="gsel-name">${esc(x.name)}</span><span class="gsel-file block text-[12px] text-[#707070]" data-file="${esc(x.file_group ?? x.group)}"></span></span>
            <select id="gsel-${x.id}" data-group="${esc(x.group)}" class="w-[144px] shrink-0"></select></label>`).join('')}</div>
      </div>
    </section>`));
  // S18: 묶음 표의 줄 번호로 과목의 묶음을 고른다 (이름을 고쳐도 고른 것이 따라감)
  for (const b of document.querySelectorAll('[data-release]')) b.onclick = async () => {
    const res = await window.gyojeom.releasePlan(current.filePath, Number(b.dataset.release));
    if (res.error) showErrors(document.getElementById('sections-card'), 'sections-errors', [res.error]);
    if (res.ok) showSections(true);
  };
  const rows = () => [...document.querySelectorAll('#group-rows tr')];
  const nameOf = (r) => r.querySelector('.gname').value.trim();
  const fillGroupSelects = () => {
    const used = rows().map(() => 0);
    for (const x of s.subjects) {
      const sel = document.getElementById(`gsel-${x.id}`);
      const cur = sel.value !== '' ? sel.value : String(rows().findIndex((r) => r.dataset.from === sel.dataset.group));
      sel.innerHTML = rows().map((r, i) => `<option value="${i}" ${r.hidden?"hidden disabled":""} ${String(i) === cur ? 'selected' : ''}>${esc(nameOf(r) || `(이름 없음 ${i + 1})`)}</option>`).join('');
      used[Number(sel.value)]++;
      // 피그마: 파일과 다른 묶음으로 옮긴 과목은 굵게 + '파일: 원래 묶음'
      const file = sel.closest('label').querySelector('.gsel-file');
      const moved = nameOf(rows()[Number(sel.value)]) !== file.dataset.file;
      file.textContent = moved ? `파일: ${file.dataset.file}` : '';
      sel.closest('label').querySelector('.gsel-name').classList.toggle('font-bold', moved);
      sel.classList.toggle('font-bold', moved);
    }
    rows().forEach((r, i) => { r.querySelector('.gcount').textContent = `과목 ${used[i]}개`; });
  };
  fillGroupSelects();
  if (saved) {
    ui.saved('변경 사항을 저장했어요.', 'sections-saved');
    renderSide(d);
  }
  const editing = (on) => {
    for (const [sel, show] of [['#sections-form', !on], ['#group-edit', on], ['.sec-main', !on], ['.sec-edit', on], ['#sections-status', !on]]) document.querySelector(sel).hidden = !show;
  };
  document.getElementById('group-open')?.addEventListener('click', () => {
    const t=movingTerm(), visible=new Set(s.subjects.filter(x=>t==='all'||x.semester===t).map(x=>x.group));
    for(const row of rows())row.hidden=!!row.dataset.from&&!visible.has(row.dataset.from);
    for(const x of s.subjects)document.getElementById('gsel-'+x.id).closest('label').hidden=!visible.has(x.group);
    editing(true);fillGroupSelects();
  });
  if (editGroups) document.getElementById('group-open')?.click();
  document.getElementById('group-close').addEventListener('click', () => editing(false));
  document.getElementById('group-rows').addEventListener('input', fillGroupSelects);
  document.getElementById('group-edit').addEventListener('change', fillGroupSelects);
  document.getElementById('group-add').addEventListener('click', () => {
    document.getElementById('group-rows').insertAdjacentHTML('beforeend', groupRow('', '', ''));
    fillGroupSelects();
  });
  document.getElementById('group-save').addEventListener('click', async () => {
    const input = {
      term:movingTerm(),groups: rows().filter(r=>!r.hidden).map((r) => ({ from: r.dataset.from || null, name: nameOf(r), pick: r.querySelector('.gpick').value.trim() })),
      subjects: s.subjects.filter(x=>movingTerm()==='all'||x.semester===movingTerm()).map((x) => ({ id: x.id, group: nameOf(rows()[Number(document.getElementById(`gsel-${x.id}`).value)]) })),
    };
    // 피그마 '묶음 바꿈 확인'(159:6713). 바꾸기 전 상태는 작업 파일 자동 버전에 남아 있다 (lib/versions.js)
    if (s.hasResult && !(await confirmBox({ id: 'groups-change', title: '선택 묶음을 바꿀까요?', lines: ['분반 수는 그대로 둬요.', '선택한 학기의 시간 묶음 배치와 학생 배정은 지워져요.', '지금 상태는 버전으로 남아요.'], ok: '바꾸기' }))) return;
    const res = await window.gyojeom.saveGroups(current.filePath, { ...input, confirmed: s.hasResult });
    if (res.errors) showErrors(document.querySelector('#group-edit > div'), 'group-errors', res.errors);
    else if (res.ok) showSections(true);
  });
  const terms = sectionTerms(s,term);
  selectMovingTerm(terms.active());
  const recalc = (highlight = false) => {
    recOff = 0;
    s.groups.forEach((g, i) => {
      const v = Number(document.getElementById(`blocks-${i}`).value);
      document.getElementById(`bw-${i}`).textContent = g.layout ? (v === g.blocks ? '' : '개수를 바꾸면 추천 폭이 해제돼요') : g.pick != null && v && v < g.pick ? `고를 개수(${g.pick})보다 적음` : '';
    });
    let over = 0;
    let off = 0;
    for (const x of s.subjects) {
      const {n,max,first,invalid,splitAt} = parts.read(x);
      const caps = max.trim().split(/[\s,·]+/).filter(Boolean).map(Number);
      const total = caps.length === 1 ? caps[0] * n : caps.reduce((a, c) => a + c, 0);
      const estimate = document.getElementById(`exp-${x.id}`);
      const next = first ?? (n > 0 ? `약 ${Math.ceil(x.count / n)}명` : '');
      if (estimate.textContent !== next) {
        estimate.textContent = next;
        if (highlight && next) ui.flash(estimate);
      }
      const full = n > 0 && caps.length && total && total < x.count;
      const differ = !full && n > 0 && caps.length > 1 && total > x.count;
      over += full ? 1 : 0;
      off += differ ? 1 : 0;
      estimate.classList.toggle('text-[#e03131]', !!full);
      estimate.classList.toggle('font-semibold', !!full);
      document.getElementById(`max-${x.id}`).classList.toggle('font-bold', !auto.has(x.id));
      const ow = document.getElementById(`ow-${x.id}`);
      ow.textContent = invalid ? '각 줄에 분반 수와 정원을 입력해 주세요. 정원은 한 개 또는 분반 수만큼 입력해요.' : full ? `정원 넘침 · ${x.count - total}자리 더 필요` : differ ? `정원 합 ${total}명 · 신청 ${x.count}명과 ${total - x.count}명 달라요` : '';
      ow.className = `pb-2 text-[12px] ${full ? 'text-[#e03131]' : 'text-[#f59f00]'}`;
      // L2 분반 수 추천 (피그마 299:17372): 경고가 없고 넣은 분반 수가 '신청 ÷ 반 인원(올림)'과 다르면 알려 준다
      const rec = !splitAt && !invalid && recSize(x) && x.count ? Math.ceil(x.count / recSize(x)) : 0;
      if(parts.has(x.id))parts.balanceButton(x);else recommend(x,n,rec,recSize(x));
      if(!ow.textContent && rec && n!==rec)recOff++;
      ow.parentElement.hidden = !ow.textContent;
    }
    updateSectionTotal();
    const st = document.getElementById('sections-status');
    st.textContent = over ? `넘치는 과목 ${over}` : off ? `정원 합이 다른 과목 ${off}` : recOff ? `추천과 다른 과목 ${recOff}` : '';
    st.className = over ? 'text-[#e03131]' : off ? 'text-[#f59f00]' : 'text-[#4c6ef5]';
  };
  // L2: 추천 기준 반 인원 = 고른 '원하는 반 인원', 없으면 학교 정보의 학급 수로 나눈 평균 인원
  const homeClasses = Number(d.school?.classes?.[Number(d.work.grade) - 1]);
  const recSize = x => terms.sizeFor(x) || (homeClasses ? Math.round(d.enroll.students / homeClasses) : 0);
  let recOff = 0;
  document.getElementById('sections-form').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rec]');
    if (!b) return;
    const input = document.getElementById(`sec-${b.dataset.rec}`);
    input.value = b.dataset.n;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // S16: 정원 칸은 분반 수에 맞춰 고르게 나눈 값으로 미리 채운다. 직접 고친 칸은 그대로 둔다.
  const auto = new Set(s.subjects.filter((x) => x.max == null).map((x) => x.id));
  const parts = sectionParts(s,auto,recalc,split);
  bindFillMissing(s,terms,parts,recSize,recalc,split,auto);
  const fill = (x, n) => { document.getElementById(`max-${x.id}`).value = n > 1 ? split(x.count, n) : ''; auto.add(x.id); };
  document.getElementById('sections-form').addEventListener('input', (e) => {
    const [kind, id] = e.target.id.split('-');
    const x = s.subjects.find((y) => String(y.id) === id);
    if (kind === 'sec' && x && auto.has(x.id)) fill(x, Number(e.target.value));
    if (kind === 'max' && x) auto.delete(x.id);
    recalc(true);
  });
  document.getElementById('class-size').addEventListener('change', (e) => {
    const size = Number(e.target.value);
    if (!size) return;
    for (const x of s.subjects) {
      if (!terms.includes(x) || parts.has(x.id)) continue;
      const n = x.count ? Math.ceil(x.count / size) : 0;
      document.getElementById(`sec-${x.id}`).value = n;
      fill(x, n);
    }
    recalc(true);
  });
  // 피그마 분반 수 칸: − 숫자 + (숫자 칸은 그대로 고칠 수 있음)
  document.getElementById('sections-form').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const input = document.getElementById(`sec-${b.dataset.for}`);
    input.value = Math.max(parts.has(Number(b.dataset.for)) ? 1 : 0, Number(input.value || 0) + Number(b.dataset.step));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  recalc();
  const form=document.getElementById('sections-form');
  import('./flow-conditions.mjs').then(m=>{if(form?.isConnected)m.conditions(form,s,parts)});
  document.getElementById('sections-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = {
      term:terms.active(), classSize: terms.common(), termSizes: terms.sizes,
      groups: s.groups.map((g, i) => ({ group: g.group, blocks: document.getElementById(`blocks-${i}`).value.trim() })),
      subjects: s.subjects.map(x => {
        const v = parts.read(x);
        const sections = v.splitAt != null ? String(v.n) : document.getElementById('sec-'+x.id).value.trim();
        return { id:x.id, sections, max:v.max, splitAt:v.splitAt, pending: !terms.includes(x) && !x.sections && !sections && !v.max };
      }),
    };
    const res = await window.gyojeom.saveSections(current.filePath, input);
    if (res.errors) showErrors(document.getElementById('sections-card'), 'sections-errors', res.errors); // 넣은 값은 그대로 둔다
    else if (res.ok) {renderSide();showSections(true,terms.active())}
  });
}

// S5 분반을 시간 묶음에 놓기 — 상태: 편성 전 / 계산 중 / 결과 있음 / 미배정 학생 있음 / 손으로 놓기(S17)
// 피그마 '/work/blocks'(136:3268, 160:8191·8305·8537): 위 칩으로 선택 묶음을 고르고, 시간 묶음마다 카드 하나
async function showBlocks(error, pin = false, stats) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath,movingTerm(),true);
  if (location.hash!=='#/work/blocks'||!current||(!d.error&&(d.filePath!==current.filePath||d.movingTerm!==movingTerm()))) return;
  if (readFailed(d)) return;
  const b = d.blocks;
  const ready = d.sections.subjects.some(x=>x.sections) && d.sections.subjects.every(x=>!x.count || x.sections);
  if (sectionTab >= b.groups.length) sectionTab = 0;
  const g0 = b.groups[sectionTab];
  const blocked = b.missing ?? b.groups.reduce((a, g) => a + (g.blocked ?? 0), 0);
  // 분반 이름(예: '경제 1반 (1~2교시)')으로 인원·정원 찾기
  const key = (grp, name) => `${grp}|${name.replace(/ \([^)]*\)$/, '')}`;
  const load = new Map(d.headcount.flatMap((h) => h.rows.flatMap((r) => r.cells.flat().map((c) => [key(h.group, `${r.subject} ${c.index}반`), c.n]))));
  const cap = new Map(d.assign.sections.map((x) => [key(x.group, `${x.subject} ${x.index}반`), x.max]));
  const count = (grp, name, showCap = false) => {
    const id = key(grp, name);
    if (!load.has(id)) return '';
    return `${load.get(id)}명` + (showCap && cap.get(id) != null ? ` / ${cap.get(id)}명` : '');
  };
  const over = (grp, name) => cap.get(key(grp, name)) != null && load.get(key(grp, name)) > cap.get(key(grp, name));
  const label = (g) => groupLabel(g.group, d.sections.groups.find((x) => x.group === g.group)?.pick);
  const card = (g, blk) => `<div class="rounded-xl border border-[#e0e0e0]"><div class="flex h-[46px] items-center justify-between gap-2 border-b border-[#e0e0e0] px-4"><h3 class="shrink-0 text-[15px] font-bold">${esc(blk.name)}</h3><span class="truncate text-[12px] text-[#707070]">${esc(label(g))} · 분반 ${blk.sections.length}개</span></div>
    <ul class="flex flex-col gap-2 p-3">${blk.sections.map((x) => `<li class="flex h-9 items-center justify-between gap-2 rounded-lg px-3 ${g.cause?.sections.includes(x) ? 'blk-cause border border-[#e03131] bg-[#fff0f0]' : 'bg-[#f3f3f3]'}"><span>${esc(x)}</span><span class="text-[12px] ${over(g.group, x) ? 'text-[#e03131]' : 'text-[#707070]'}">${count(g.group, x)}</span></li>`).join('')}</ul></div>`;
  // 막힘의 원인 분반을 짚는다 (160:8537). 원인을 못 찾으면(통합 이동반 등) 묶음 이름과 수만
  const c = g0?.cause, why = c && `${c.sections.length === 2 ? c.sections.join('과 ') : c.sections.join('·')}이 모두 ${c.blocks.join('·')}${c.blocks.length > 1 ? ' 안에만 있어' : '이라'}, ${c.kinds === 2 ? '둘 다' : '모두'} 고른 ${c.students}명이 미배정 상태예요`;
  const warn = b.placed && g0?.blocked ? banner('bad', 'blocks-blocked', `<p>${esc(why || `${g0.group}: 시간이 겹쳐 미배정 학생이 ${g0.blocked}명 있어요`)}</p>`, '', pin ? '' : '<button type="button" class="pin-open shrink-0 font-semibold">손으로 놓기</button>') : '';
  const right = !ready || !g0 || g0.mobile ? ''
    : pin ? '<span class="ml-auto text-[12px] text-[#707070]">자동 편성은 손으로 놓은 분반을 그대로 둬요</span><button type="button" id="pin-close" class="text-[12px] font-semibold">카드로 보기</button>'
    : warn ? '' : '<button type="button" id="pin-open" class="pin-open ml-auto font-semibold">손으로 놓기</button>';
  const pinTable = !g0 || g0.mobile ? '<p class="text-[#707070]">통합 이동반은 타임 추천에서 바꿔요.</p>'
    : `<div id="pin-box" class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-[#e0e0e0]"><table class="gyo-sec-table w-full table-fixed"><thead><tr><th class="pl-4 text-left">분반</th><th class="w-32 text-left">선택 묶음</th><th class="w-[176px] text-left">시간 묶음</th><th class="w-20 pr-4 text-right">인원</th></tr></thead>
      <tbody>${g0.list.map((x) => `<tr class="border-t border-[#e0e0e0]"><td class="pl-4 ${x.pinned ? 'font-bold' : ''}">${esc(x.name)}</td><td class="text-[#707070]">${esc(g0.group)}</td>
        <td><select id="pin-${x.id}" data-id="${x.id}" class="w-[160px] ${x.pinned ? 'font-semibold' : 'text-[#707070]'}" aria-label="${esc(x.name)} 시간 묶음">
          <option value="">자동${!x.pinned && x.block ? ` (${g0.blocks[x.block - 1].name})` : ''}</option>
          ${g0.blocks.map((blk, i) => `<option value="${i + 1}" ${x.pinned && x.block === i + 1 ? 'selected' : ''}>${blk.name}</option>`).join('')}</select></td>
        <td class="pr-4 text-right">${count(g0.group, x.name, true)}</td></tr>`).join('')}</tbody></table></div>`;
  const panels = b.groups.map((g, i) => `<section class="blk-group" ${i === sectionTab ? '' : 'hidden'}><h2 class="sr-only">${esc(g.group)} 시간이 겹쳐 미배정 학생 ${g.blocked ?? 0}명</h2>
      ${pin ? '' : `<div class="grid grid-cols-3 items-start gap-3">${g.blocks.map((blk) => card(g, blk)).join('')}</div>`}</section>`).join('');
  // 점은 글자(●) 대신 동그라미로 그린다 (글꼴에 따라 제목 줄이 높아짐)
  const pending = b.pending?.length > 0;
  const prefix = pending ? '예상 ' : d.assign.done && !blocked ? '배정 완료 · ' : '';
  const status = b.placed ? `<span class="inline-flex items-center gap-1.5 ${blocked ? 'text-[#e03131]' : 'text-[#2f9e44]'}"><span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>${prefix}미배정 학생 ${blocked}명</span>` : '';
  const action = !b.placed || pin ? '' : pending && !d.hasDraft && !d.work.confirmed_at
    ? `<button id="blocks-confirm" class="${btn}" ${!ready||blocked?'disabled':''}>배정 확정</button>`
    : `<a class="${btnGhost}" href="#/work/semester-confirm">두 학기 확인</a>`;
  app.replaceChildren(el(`
    <section class="gyo-full">
      ${workHeader('분반', { data:d, status, action })}
      <div id="blocks-result" class="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-4">
        ${error ? `<p id="blocks-error" class="mb-4 rounded-lg bg-[#fff0f0] p-3 text-[#e03131]" role="alert">${esc(error)}</p>` : ''}
        ${ready && b.groups.length ? groupChips(b.groups.map((g) => g.group), right) : ''}
        ${warn}
        ${b.placed ? panels : ''}
        ${pin && ready ? pinTable : b.placed ? '' : (await import('./section-empty.mjs')).sectionEmpty(emptyState, 'blocks', ready)}
      </div>
    </section>`));
  app.querySelectorAll('.sec-chip').forEach((c) => c.addEventListener('click', () => { sectionTab = Number(c.dataset.tab); showBlocks(undefined, pin); }));
  app.querySelectorAll('.pin-open').forEach((c) => c.addEventListener('click', () => showBlocks(undefined, true)));
  document.getElementById('pin-close')?.addEventListener('click', () => showBlocks());
  document.getElementById('pin-box')?.addEventListener('change', async (e) => {
    const res = await window.gyojeom.setBlock(current.filePath, Number(e.target.dataset.id), e.target.value ? Number(e.target.value) : null,d.movingTerm);
    if (res.ok) renderSide();
    showBlocks(res.error, true);
  });
  const root=document.getElementById('blocks-result');
  const confirm=document.getElementById('blocks-confirm');
  if(confirm)confirm.onclick=async()=>{
    const term=b.pending.map(t=>t+'학기').join('·');
    const lines=['현재 시간 묶음에 맞춰 학생 배정을 저장해요.'];
    if(b.pending.length===1)lines.push('다른 학기의 배정은 그대로 유지해요.');
    if(!await confirmBox({id:'blocks-choice',title:term+' 배정을 확정할까요?',lines,ok:'배정 확정'})||!root.isConnected)return;
    confirm.disabled=true;
    document.getElementById('blocks-run').disabled=true;
    const res=await window.gyojeom.flow(d.filePath,d.movingTerm,{kind:'confirmAssignments',revision:b.revision});
    if(!root.isConnected)return;
    if(res.ok)renderSide();
    showBlocks(res.error);
  };
  const {trials,runTrials}=await import('./block-trials.mjs');
  if(!root?.isConnected)return;
  const settings=document.createElement('div');
  settings.className='block-settings';
  root.prepend(settings);
  if(ready&&g0)(await import('./block-allowance.mjs')).allowance(settings,current.filePath,g0,d.work,()=>{renderSide();showBlocks(undefined,pin)});
  const attempts=trials(settings);
  // 자동 편성은 횟수 지정 줄 끝에 (사용자 2026-12-31, 피그마 656:25691). 결과는 실제 편성에 바로 저장한다
  settings.insertAdjacentHTML('beforeend', `<button id="blocks-run" class="${btn} disabled:opacity-50" ${ready ? '' : 'disabled'}>${b.placed && !pin ? '다시 자동 편성' : '자동 편성'}</button>`);
  // 결과 상태는 설정 줄 오른쪽에 음영으로 (피그마 483:22368)
  if(stats){const note=document.createElement('p');note.setAttribute('role','status');note.className='trial-note'+(stats.best?' bad':'');note.textContent=stats.total+'회 완료 · 서로 다른 배치 '+stats.distinct+'개 · 미배정 학생 최소 '+stats.best+'명 · 저장됨';settings.append(note)}
  document.getElementById('blocks-run').addEventListener('click', async (e) => {
    const n=attempts();if(!n)return;
    // 피그마 '계산 중'(160:8191): 가운데 글 두 줄과 막대, 단추는 잠깐 회색
    e.target.disabled = true;
    e.target.textContent = '자동 편성';
    document.getElementById('title-status')?.remove();
    confirm?.remove();
    const res = await runTrials(d.filePath,n,d.movingTerm,root,b.groups.reduce((a,g)=>a+g.list.length,0));
    if(!root.isConnected||d.movingTerm!==movingTerm())return;
    if (res.ok) renderSide();
    showBlocks(res.error, pin,res.stats);
  });
}

// 미배정 이유를 시안의 꼬리표·문장으로 (배정·미배정 화면이 같이 쓴다). 빨강=시간 겹침·분반 없음, 노랑=정원 참·다시 확인
function unassignedWhy(x) {
  if (x.reason.startsWith('다시 확인')) return { kind: 'recheck', tag: '다시 확인 필요', chip: '다시 확인', tone: 'as-warn', text: x.reason.replace('다시 확인 필요 · ', '') };
  if (x.reason.endsWith('시간 겹침')) return { kind: 'clash', tag: '시간 겹침', chip: '시간 겹침', tone: 'as-bad', text: `${x.subject} 분반이 모두 ${x.reason.split(' ↔ ')[1].replace(/ 시간 겹침$/, '')} 수업과 시간이 겹쳐요` };
  if (x.reason.endsWith('꽉 참')) return { kind: 'full', tag: '정원 참', chip: '정원 참', tone: 'as-warn', text: `${x.subject} 분반이 모두 정원이 찼어요` };
  return { kind: 'none', tag: '분반 없음', chip: '분반 없음', tone: 'as-bad', text: '열린 분반이 없어요. 분반 수를 넣어 주세요' };
}

// S6 학생 배정 (피그마 /work/assign 4개) — 상태: 배정 전 / 배정하는 중 / 미배정 있음(왼쪽 목록 + 오른쪽 옮길 분반) / 미배정 0명(학번으로 옮기기 + 분반 인원)
async function showAssign(error, move) {
  if (!current) { location.hash = '#/'; return; }
  if (typeof move === 'string') move = { no: move }; // 찾기 창(Ctrl K)은 학번만 넘긴다
  const d = await window.gyojeom.getWork(current.filePath,movingTerm());
  if (readFailed(d)) return;
  const a = d.assign, u = a.done ? d.unassigned : [];
  const studentsById = new Map(d.students.map(s=>[s.student_no,s]));
  const idsFor = no=>{
    const s=studentsById.get(no);
    return s?.new_student_no?'구학번 '+(s.prev_no||no)+' · 신학번 '+s.new_student_no:no;
  };
  // 고른 미배정 학생: 미배정 화면·찾기 창에서 넘어온 학생, 없으면 첫 학생. 미배정이 아닌 학생을 찾았으면 학번 옮기기로
  const pick = move?.no ? u.find((x) => x.student_no === move.no && (move.subjectId != null ? x.subject_id === move.subjectId : !move.subject || x.subject === move.subject)) : u[0];
  const plan = pick ? await window.gyojeom.getStudentPlan(current.filePath, pick.student_no,d.movingTerm) : null;
  const row = plan?.rows?.find((r) => r.section_id == null && r.subject_id === pick.subject_id);
  const n = (o) => parseInt(o.label, 10);
  const full = (o) => o.max != null && o.load >= o.max;
  let sel = row?.options.find(o => o.id === move?.to) ?? row?.options.find(o => !o.blocked && !o.changes.length)
    ?? row?.options.find(o => !o.blocked) ?? row?.options[0];
  const side = pick ? `<aside class="as-side" id="move-side"><h2>${esc(pick.name)}</h2><p class="as-sub">${esc(idsFor(pick.student_no))} · ${esc(pick.subject)}</p>
      <p class="as-why">${esc(pick.group)} · 수동 배정</p>
      ${row?.options.length ? `<p class="as-label">배정할 분반</p><div id="move-cards">${row.options.map((o) => `<button type="button" class="as-card${o === sel ? ' as-sel' : ''}${full(o) ? ' as-full' : ''}" data-id="${o.id}" aria-pressed="${o===sel}">
        <span><b>${esc(pick.subject)} ${n(o)}반</b><small>${o.max != null ? `${o.load}/${o.max}` : `${o.load}명`}</small></span>
        <small>${esc(o.block || '시간 미정')} · ${o.blocked ? '배정 불가' : o.changes.length ? '분반 조정 필요' : '바로 배정 가능'}</small><i></i></button>`).join('')}</div>
        <div id="manual-changes" aria-live="polite"></div>` : '<a class="fix-link" href="#/work/sections">분반 만들기</a>'}
      <div class="as-foot">${move?.text ? `<div class="as-err" role="alert" id="move-msg">${esc(move.text)}</div>` : ''}
        ${sel ? `<button type="button" id="move-go" class="${btn} w-full justify-center"></button>` : ''}</div></aside>` : '';
  const list = u.length ? `<table class="as-table"><thead><tr><th>학생</th><th>과목</th><th>막힌 이유</th></tr></thead>
      <tbody id="assign-list">${u.map((x, i) => `<tr data-i="${i}" class="${x === pick ? 'as-on' : ''}"><td><b>${esc(x.name)}</b><small>${esc(idsFor(x.student_no))}</small></td><td>${esc(x.subject)}</td><td><span class="as-tag ${unassignedWhy(x).tone}">${unassignedWhy(x).tag}</span></td></tr>`).join('')}</tbody></table>` : '';
  const rest = !a.done
    ? (d.blocks.placed ? emptyState('assign-empty', '아직 학생을 배정하지 않았어요', '‘학생 배정’을 누르면 시간이 겹치지 않게 학생을 분반에 나눠 넣어요.')
      : emptyState('assign-empty', '분반을 시간 묶음에 먼저 놓아 주세요', '분반이 어느 시간에 열리는지 정해야 학생을 겹치지 않게 넣을 수 있어요.', [['#/work/blocks', '시간 묶음 놓기']]))
    : pick ? '' : `${(a.coverage||[]).map(r=>`<p class="mt-2 text-sm" data-mixed-audit>${esc(r.group)} · ${r.times}교시 이수 ${r.complete}/${r.total}명 · 빈 교시 발생 ${r.gaps}명 · 중복 ${r.overlaps}명 · 정원 초과 ${r.over}분반${r.missingCaps?' · 정원 미입력 '+r.missingCaps+'분반':''}</p>`).join('')}
        <div id="later-assign"></div>
        <form id="move-form" class="mt-4 rounded border p-4">
          <h2 class="mb-2 font-semibold">학생 옮기기 <span class="text-sm font-normal text-gray-500">같은 과목의 다른 분반으로만 옮길 수 있어요</span></h2>
          <label>이름 또는 구·신학번 <input id="move-no" class="ml-1 w-28 rounded border px-2 py-1" value="${esc(move?.no ?? '')}"></label>
          <button class="${btnGhost} ml-2">찾기</button>
          <div id="move-box" class="mt-3"></div>
        </form>
        <table class="mt-4 w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">선택 묶음</th><th>과목</th><th>반</th><th>시간</th><th class="text-right">인원</th><th class="text-right">최대</th></tr></thead>
        <tbody id="assign-table">${a.sections.map((x) => `<tr class="border-b" data-section="${x.id}" data-subject="${x.subject_id}" data-load="${x.load}"><td class="py-1">${esc(x.group)}</td><td>${esc(x.subject)}</td><td>${x.index}반</td><td>${x.block ?? '-'}</td><td class="text-right">${x.load}</td><td class="text-right">${x.max ?? '-'}</td></tr>`).join('')}</tbody></table>`;
  const err = error ? `<p id="assign-error" class="m-4 rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : '';
  app.replaceChildren(el(`
    <section class="gyo-full">
      ${workHeader('배정', { data:d,
        status: a.done ? `<span id="assign-unassigned" class="${a.unassigned ? 'text-[#e03131]' : 'text-[#2f9e44]'}">미배정 ${a.unassigned}명</span>` : '',
        action: `<span class="flex gap-2">${pick ? '<input id="assign-id-query" type="search" aria-label="이름, 구학번 또는 신학번 검색" placeholder="이름, 구학번 또는 신학번 검색">' : ''}${a.done && !pick ? `<button type="button" id="later-balance" class="${btnGhost}">고르게 나누기</button>` : ''}<button id="assign-run" class="${btnGhost}" ${d.blocks.placed ? '' : 'disabled'}>${a.done ? '다시 배정' : '학생 배정'}</button></span>` })}
      <div id="assign-body" class="as-body">${pick ? `<div class="as-split"><div>${err}${list}</div>${side}</div>` : `${list}<div class="as-pad">${err}${rest}</div>`}</div>
    </section>`));
  const run = document.getElementById('assign-run');
  if (d.sections.groups.length) {
    const grid = el(`<button id="open-grid" class="${btnGhost}">이동반 작업표</button>`);
    run.before(grid);
    grid.onclick = () => window.gyojeom.openGridWindow(current.filePath, d.movingTerm); // 새 창 (피그마 514:22653)
  }
  run.addEventListener('click', async (e) => {
    document.getElementById('open-grid')?.remove();
    e.target.disabled = true;
    document.getElementById('title-status')?.remove(); // 시안 '계산 중': 미배정 수는 다 끝난 뒤에 다시 보인다
    document.getElementById('assign-body').replaceChildren(el(`<div id="assign-status" class="as-busy" role="status"><b>배정하는 중…</b><p>학생 ${d.enroll.students}명을 시간이 겹치지 않는 분반에 넣고 있어요</p><i></i></div>`));
    const res = await window.gyojeom.runAssign(current.filePath,d.movingTerm);
    if (res.ok) renderSide();
    showAssign(res.error);
  });
  if (!a.done) return;
  if (pick) {
    document.getElementById('assign-id-query').oninput=e=>{
      const q=e.target.value.trim();
      for(const tr of app.querySelectorAll('#assign-list tr')){
        const x=u[tr.dataset.i];
        tr.hidden=!(x.name+' '+idsFor(x.student_no)).includes(q);
      }
    };
    for (const tr of app.querySelectorAll('#assign-list tr')) tr.onclick = () => showAssign(null, { no: u[tr.dataset.i].student_no, subjectId: u[tr.dataset.i].subject_id });
    const cards = [...app.querySelectorAll('.as-card')];
    const top = Math.max(1, ...row?.options.map((o) => o.max ?? o.load) ?? []);
    row?.options.forEach((o, i) => cards[i].querySelector('i').style.setProperty('--w', `${Math.min(100, (o.load / (o.max ?? top)) * 100)}%`)); // 화면 보안 규칙 때문에 막대 길이는 여기서 정한다
    const go = document.getElementById('move-go');
    const changes = document.getElementById('manual-changes');
    const selectedMoves = () => [...changes.querySelectorAll('select')].map((s,i)=>sel.changes[i].options[s.value]);
    function preview() {
      const update = () => {
        const picks = selectedMoves();
        go.disabled = sel.blocked || picks.some(x=>!x);
        go.textContent = sel.changes.length && !sel.blocked ? '함께 옮기고 배정하기' : `${n(sel)}반에 배정하기`;
        changes.querySelector('output').textContent = picks.filter(Boolean).map(x=>x.label).join('\n');
      };
      changes.innerHTML = sel.changes.map(c=>`<label>${esc(c.reason)}
        ${!sel.blocked ? `<select><option value="">옮길 분반 선택</option>${c.options.map((o,i)=>`<option value="${i}">${esc(o.label)}</option>`).join('')}</select>` : ''}</label>`).join('') +
        (sel.blocked ? `<p>${sel.block ? '함께 옮길 수 있는 빈자리가 없어요.' : '먼저 분반 시간을 정해 주세요.'} <a href="#/work/blocks" class="fix-link">시간 묶음 보기</a> · <a href="#/work/sections" class="fix-link">정원 보기</a></p>` : '') + '<output></output>';
      changes.onchange = update;
      update();
    }
    if (sel) preview();
    for (const c of cards) c.onclick = () => {
      cards.forEach((x) => { x.classList.toggle('as-sel', x === c); x.setAttribute('aria-pressed',String(x===c)); });
      sel = row.options.find((o) => String(o.id) === c.dataset.id);
      preview();
      app.querySelector('.as-err')?.remove();
    };
    go?.addEventListener('click', async () => {
      go.disabled = true;
      const target = sel;
      const r = await window.gyojeom.assignManual(current.filePath, pick.student_no, row.subject_id, target.id, selectedMoves());
      if (!app.contains(go)) return;
      if (r.error) return showAssign(null, { no: pick.student_no, subjectId: pick.subject_id, to: target.id, text: r.error });
      renderSide();
      await showAssign();
      ui.saved(`${pick.name} 학생을 ${pick.subject} ${n(target)}반에 배정했어요.`);
    });
    return;
  }
  document.getElementById('move-form').addEventListener('submit', (e) => {
    e.preventDefault();
    showMoveBox(document.getElementById('move-no').value);
  });
  // L3 고르게 나누기 · L4 여러 학생 옮기기와 옮긴 기록 (src/later.mjs, 피그마 299:17626)
  import('./later.mjs').then((m) => m.assignTools({ app, term:d.movingTerm, file: current.filePath, esc, btn, btnGhost, banner, refresh: () => { renderSide(); return showAssign(); } }));
  if (move?.no) {
    await showMoveBox(move.no, move);
    if (move.ok) {
      ui.flash(document.querySelector(`#move-table tr[data-subject="${move.subject}"]`));
      for (const id of [move.from,move.to]) {
        if (id != null) ui.flash(document.querySelector(`#assign-table tr[data-section="${id}"]`));
      }
      renderSide(d);
    }
  }
}

// S8 한 학생의 과목별 분반과 옮기기 버튼
async function showMoveBox(no, msg) {
  const box = document.getElementById('move-box');
  const res = await window.gyojeom.getStudentPlan(current.filePath, no,movingTerm());
  if (res.error) { box.replaceChildren(el(`<p id="move-msg" class="text-red-700" role="alert">${esc(res.error)}</p>`)); return; }
  no = res.no;
  const hint = msg?.text?.includes('시간 겹침') ? '다른 과목과 시간이 겹쳐요. 다른 시간 묶음의 분반을 골라 주세요.'
    : msg?.text?.includes('최대 인원') ? '정원에 여유가 있는 분반을 골라 주세요.' : '';
  box.replaceChildren(el(`<div>
    <p class="mb-2">${esc(res.name)} · 구학번 ${esc(res.old)}${res.next ? ' · 신학번 '+esc(res.next) : ''}</p>
    ${msg?.text ? `<p id="move-msg" class="mb-2 ${msg.ok ? 'text-green-700' : 'text-red-700'}" role="${msg.ok ? 'status' : 'alert'}">${esc(msg.text)}</p>` : ''}
    ${hint ? `<p class="mb-2 text-sm">${hint}</p>` : ''}
    <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">과목</th><th>지금 분반</th><th>옮길 분반</th><th></th></tr></thead>
    <tbody id="move-table">${res.rows.map((r) => `<tr class="border-b" data-subject="${r.subject_id}">
      <td class="py-1">${esc(r.subject)}</td><td class="${r.section_id == null ? 'text-red-700' : ''}">${esc(r.current)}${r.manual ? ' (손으로 옮김)' : ''}</td>
      <td>${r.options.length ? `<select class="rounded border px-1">${r.options.map((o) => `<option value="${o.id}">${esc(o.label)} · ${o.load}명${o.max ? ` / 최대 ${o.max}` : ''}</option>`).join('')}</select>` : '<span class="text-gray-400">다른 분반 없음</span>'}</td>
      <td>${r.options.length ? `<button type="button" class="${btnGhost} py-1">옮기기</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`));
  for (const tr of box.querySelectorAll('tr[data-subject]')) {
    const b = tr.querySelector('button');
    if (!b) continue;
    b.addEventListener('click', async () => {
      const subject = tr.dataset.subject;
      const from = res.rows.find(x => String(x.subject_id) === subject)?.section_id;
      const to = tr.querySelector('select').value;
      b.disabled = true;
      try {
        const r = await window.gyojeom.moveStudent(current.filePath, no, subject, to);
        if (box.isConnected) await showAssign(null, { no, subject, from, to, text: r.error ?? '옮겼어요.', ok: !r.error });
      } finally { b.disabled = false; }
    });
  }
}

// S7 미배정 학생과 막힌 이유 (피그마 /work/unassigned 2개) — 상태: 미배정 없음 / 미배정 있음(거르기 칩 + 학생 카드)
// 학번은 주소나 방문 기록에 남기지 않고 화면을 바꿀 때 한 번만 전달한다.
let pendingStudent;
// 이동반 작업표 창(피그마 514:22653)에서 한 일을 이 창에서 이어 한다: 미배정 해결 · 그룹 설정 · 학생 옮긴 뒤 새로 그리기
window.gyojeom.onGridEvent?.((x) => {
  if (!current) return;
  if (x.move) {
    if (location.hash === '#/work/assign') showAssign(null, x.move);
    else { pendingStudent = x.move; location.hash = '#/work/assign'; }
  } else if (x.groups !== undefined) {
    if (location.hash === '#/work/sections') document.getElementById('group-open')?.click();
    else { openGroupEditor = x.groups; location.hash = '#/work/sections'; }
  } else if (location.hash === '#/work/assign') showAssign();
  else route();
});
async function showUnassigned() {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath,movingTerm());
  if (readFailed(d)) return;
  const u = d.unassigned;
  const displayNo=new Map(d.students.map(s=>[s.student_no,s.new_student_no||s.student_no]));
  let body;
  if (!d.assign.done) body = emptyState('unassigned-empty', '아직 학생을 배정하지 않았어요', '학생 배정을 마치면 넣지 못한 학생과 그 이유를 여기서 보여 줘요.', [['#/work/assign', '학생 배정하러 가기']]);
  else if (u.length === 0) body = emptyState('unassigned-none', '모든 학생을 배정했어요', '미배정 학생이 없어요. 인원표에서 분반 인원을 확인하고 편성안을 확정하세요.', [['#/work/confirm', '편성안 확정하기'], ['#/work/headcount', '인원표 보기']], 'complete'); // 피그마 509:22679
  else {
    const kinds = [...new Set(u.map((x) => unassignedWhy(x).chip))];
    const chip = (k, label, count) => `<button type="button" data-chip="${k}" class="${k ? '' : 'as-on'}">${label}<span>${count}</span></button>`;
    body = `<div class="as-chips" id="unassigned-chips">${chip('', '전체', u.length)}${kinds.map((k) => chip(k, k, u.filter((x) => unassignedWhy(x).chip === k).length)).join('')}</div>
      <div id="unassigned-table">${u.map((x) => { const w = unassignedWhy(x); return `<div class="as-un" data-kind="${w.chip}"><div><b>${esc(x.name)}</b><small>${esc(displayNo.get(x.student_no)||x.student_no)}</small></div>
        <div><em>${esc(x.subject)}<span class="as-tag ${w.tone}">${w.tag}</span></em><p>${esc(w.text)}</p></div>
        ${w.kind === 'none' ? '<a class="as-go" href="#/work/sections">분반 확인</a>' : `<a class="as-go" href="#/work/assign" data-student="${esc(x.student_no)}" data-subject="${esc(x.subject)}" data-subject-id="${x.subject_id}">수동 배정</a>`}</div>`; }).join('')}</div>
      ${u.some(x => x.reason.includes('시간 겹침')) ? '<details class="gyo-help mt-6"><summary>시간 겹침 예시 보기</summary>' + appearance.schedule(true) + '</details>' : ''}
      <p class="mt-4 text-sm text-gray-500">학생에게 다시 고르게 하려면, 수강신청 프로그램에서 신청을 고친 뒤 <a class="fix-link" href="#/work/upload/enroll">수강신청 결과를 다시 올려 주세요.</a></p>`;
  }
  const status = u.length ? `<span id="unassigned-count" class="text-[#e03131]">미배정 ${d.assign.unassigned}명</span>` : '';
  app.replaceChildren(el(`<section class="gyo-full">${workHeader('배정', { data:d,status })}<div class="as-body as-wide">${body}</div></section>`));
  for (const link of app.querySelectorAll('#unassigned-table [data-student]')) {
    link.onclick = () => { pendingStudent = { no: link.dataset.student, subjectId: Number(link.dataset.subjectId) }; };
  }
  const chips = [...app.querySelectorAll('#unassigned-chips button')];
  for (const c of chips) c.onclick = () => {
    chips.forEach((x) => x.classList.toggle('as-on', x === c));
    for (const card of app.querySelectorAll('.as-un')) card.hidden = !!c.dataset.chip && card.dataset.kind !== c.dataset.chip;
  };
}

// S9 편성안 확정 (피그마 /work/confirm 5개) — 상태: 고칠 것 있음 / 확정할 수 있어요 / 확정했어요. 확정·풀기 전에 묻는 창은 main.js가 띄운다
function blockerCard(d, reason) {
  let path, go, text;
  if (reason.startsWith('진급반 결과')) [path, go, text] = ['upload/promote', '진급반 올리기', '진급반 결과 파일을 올려야 새 반·번호로 자료를 만들 수 있어요.'];
  else if (reason.startsWith('진급')) [path, go, text] = ['upload/promote', '진급자료 보기', '수강신청 명단과 진급자료의 학생이 서로 맞아야 확정할 수 있어요.'];
  else if (reason.startsWith('미배정')) [path, go, text] = ['unassigned', '미배정 보기', '모든 학생을 배정해야 확정할 수 있어요.'];
  else if (d.assign.done) [path, go, text] = ['assign', '배정 보기', '이수 시간과 정원을 확인해 주세요.'];
  else if (!d.enroll.students) [path, go, text] = ['upload/enroll', '수강신청 올리기', '수강신청 결과를 먼저 올려 주세요.'];
  else if (!d.sections.subjects.some(x => x.sections)) [path, go, text] = ['sections', '분반 넣기', '과목마다 분반 수를 먼저 넣어 주세요.'];
  else [path, go, text] = d.blocks.placed ? ['assign', '배정하러 가기', '학생을 분반에 배정해야 확정할 수 있어요.'] : ['blocks', '시간 묶음 놓기', '분반을 시간 묶음에 먼저 놓아 주세요.'];
  return `<div class="as-box"><h3>${esc(reason)}</h3><p>${text}</p><a class="as-go" href="#/work/${path}">${go}</a></div>`;
}

async function showConfirm(error, summarySaved) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const at = d.work.confirmed_at;
  const when = (t) => `${t.getMonth() + 1}월 ${t.getDate()}일 ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`;
  const secs = d.assign.sections.length, over = new Set(d.assign.sections.filter((x) => x.max != null && x.load > x.max).map((x) => x.subject_id)).size;
  const odd = d.promote.enrollOnly.length + d.promote.promoteOnly.length, blocked = d.blocks.groups.reduce((s, g) => s + (g.blocked ?? 0), 0);
  const checks = [
    ['수강신청 결과', '수강신청', d.enroll.students ? `학생 ${d.enroll.students}명` : '아직 안 올림', d.enroll.students > 0],
    ['진급반 짝', `진급반 짝 ${odd}명`, d.promote.file ? `짝 안 맞음 ${odd}명` : '아직 안 올림', d.promote.file != null && !odd],
    ['분반', '분반', `${secs}개 · 넘치는 과목 ${over}`, secs > 0 && !over],
    ['시간 묶음', '시간 묶음', d.blocks.placed ? `미배정 학생 ${blocked}명` : '아직 안 놓음', d.blocks.placed && !blocked],
    ['배정', '배정', d.assign.done ? `미배정 ${d.assign.unassigned}명` : '아직 안 함', d.assign.done && !d.assign.unassigned],
  ];
  const rows = (list) => `<div class="as-list">${list.map(([name, , value]) => `<div><span class="as-dot">${name}</span><b>${value}</b></div>`).join('')}</div>`;
  const passed = checks.filter((c) => c[3]);
  let body;
  if (at) {
    const ts = d.work.confirmed_ts ? new Date(d.work.confirmed_ts) : null;
    body = `<div class="as-done">${appearance.art('complete')}<h2 id="confirm-done">확정했어요</h2>
      <p>${ts ? when(ts) : esc(at)} · 이제 내보내기에서 자료를 받을 수 있어요.</p>
      <div class="as-stats"><div><small>학생</small><b>${d.enroll.students}명</b></div><div><small>분반</small><b>${secs}개</b></div><div><small>미배정</small><b class="as-green">${d.assign.unassigned}명</b></div></div>
      <p class="as-note">확정한 동안에는 학생 옮기기와 앞 단계 바꾸기가 막혀요.</p>
      <a id="confirm-go" href="#/work/export" class="${btn}">내보내기로 가기</a></div>`;
  } else if (d.blockers.length) {
    body = `<div class="as-confirm"><header><h2 class="as-red">고칠 것 ${d.blockers.length}개</h2><small>다 고치면 확정할 수 있어요</small></header>
      <div id="confirm-blockers">${d.blockers.map((b) => blockerCard(d, b)).join('')}</div>
      ${passed.length ? `<details class="as-passed"><summary><span class="as-dot"><b>확인 끝 ${passed.length}개</b></span><small>${passed.map((c) => c[1]).join(' · ')}</small></summary>${rows(passed)}</details>` : ''}</div>`;
  } else {
    body = `<div class="as-confirm"><header><h2 id="confirm-ready" class="as-green">확정할 수 있어요</h2><small class="text-[#adadad]">${when(new Date())} 확인</small></header>
      ${rows(checks)}<p class="as-note">확정하면 앞 단계가 잠기고 내보내기에서 자료를 받을 수 있어요.</p></div>`;
  }
  // L6 교육과정부장 확인용 요약표 (피그마 299:17869): 배정이 있으면 확정 전·후 모두 저장할 수 있다
  const summary = d.assign.done ? `<button type="button" id="later-summary" class="${btnGhost}">확인용 요약표 저장</button>` : '';
  const action = `<span class="flex gap-2">${summary}${at ? `<button id="confirm-undo" class="${btnGhost}">확정 풀기</button>` : `<button id="confirm-run" class="${btn}" ${d.blockers.length ? 'disabled' : ''}>확정하기</button>`}</span>`;
  app.replaceChildren(el(`<section class="gyo-full">${workHeader('배정', { data:d,action })}<div class="as-body">
    ${error ? `<p id="confirm-error" class="m-4 rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : ''}${body}</div></section>`));
  if (summarySaved) app.querySelector('.as-confirm, .as-done')?.append(el(`<div class="mt-6 text-left">${banner('ok', 'summary-saved', '<b>확인용 요약표를 저장했어요</b>', `${esc(summarySaved)} · 요약·과목별·분반별(남·여) 3개 시트 · 학생 이름은 넣지 않아요`)}</div>`));
  document.getElementById('later-summary')?.addEventListener('click', async () => {
    const r = await window.gyojeom.later('summary', current.filePath);
    if (!r.canceled) showConfirm(r.error, r.saved);
  });
  const b = document.getElementById(at ? 'confirm-undo' : 'confirm-run');
  b.addEventListener('click', async () => {
    b.disabled = true;
    const res = await window.gyojeom.setConfirmed(current.filePath, !at);
    if (res.canceled) { b.disabled = false; return; }
    if (res.ok) renderSide();
    showConfirm(res.error);
  });
}

// S11 내보내기 — 상태: 확정 전(버튼 꺼짐) / 저장 완료(폴더 표시) / 오류
// 나이스 올리기 체크리스트: 저장한 파일을 순서대로, '올렸어요' 표시는 작업 파일에 남는다
function neisChecklist(ex) {
  if (!ex?.files?.length || ex.stale) return '';
  const done = new Set(ex.done);
  return `<div id="neis-checklist" class="mt-6 border-t border-[#e0e0e0] pt-6">
    <div class="mb-2 flex items-center gap-3"><h2>올리기 체크리스트 <span id="neis-progress" class="text-[#4c6ef5]">${done.size}/${ex.files.length}</span></h2>
      <button type="button" id="neis-open-folder" class="${btnGhost} ml-auto">폴더 열기</button></div>
    <p class="mb-3 text-sm text-[#707070]">${esc(ex.folder)} · 나이스에서 이동반을 고르고 같은 이름의 파일을 올린 뒤 표시해 주세요. 폴더의 '00_올리기_목록.xlsx'에도 같은 목록이 있어요.</p>
    <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">올림</th><th>순서</th><th>파일</th><th class="text-right">인원</th></tr></thead>
      <tbody>${ex.files.map((f) => `<tr class="border-b ${done.has(f.name) ? 'text-[#adadad]' : ''}"><td class="py-1"><input type="checkbox" class="neis-done" data-name="${esc(f.name)}" aria-label="${esc(f.name)} 올렸어요" ${done.has(f.name) ? 'checked' : ''}></td>
        <td>${esc(f.no)}</td><td>${esc(f.name)}${f.folder&&f.folder!==ex.folder?'<br>'+esc(f.folder):''}</td><td class="text-right">${f.count}</td></tr>`).join('')}</tbody></table></div>`;
}

async function showOperations(initial){
  if(!current){location.hash='#/';return}
  const file=current.filePath, route=location.hash;
  const [d,m]=await Promise.all([window.gyojeom.getWork(file),import('./operations.mjs')]);
  if(current?.filePath!==file||location.hash!==route||readFailed(d))return;
  const host=el('<section id="operations"></section>');
  app.replaceChildren(host);
  const refresh=(result,next)=>{
    if(!host.isConnected)return;
    if(next)return showOperations(next);
    history.replaceState(null,'','#/work/export');
    renderSide();
    return showExport(result);
  };
  await m.mount(host,d,esc,refresh,confirmBox,initial);
}
async function showExport(result) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  if (readFailed(d)) return;
  const n = { course: '주간', track: '일반계', dept: '일반학과', pad: false, ...d.school?.neis, ...d.work.neis, ...result?.typed };
  const on = d.work.confirmed_at != null;
  const field = (id, label, v) => `<label class="block">${label} <input id="${id}" class="ml-1 w-40 rounded border px-2 py-1" value="${esc(v)}"></label>`;
  // D7 내보내기 (피그마 /work/export 5개): 메뉴마다 만든 파일을 한 곳에서 저장. 꾸밈은 src/export-hub.css
  if (!document.getElementById('export-hub-css')) document.head.append(Object.assign(document.createElement('link'), { id: 'export-hub-css', rel: 'stylesheet', href: 'export-hub.css' }));
  const ex = d.work.neis_export, cur = d.curriculumIssues != null;
  const when = (t) => { const x = new Date(t); return `${x.getMonth() + 1}월 ${x.getDate()}일 ${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}`; };
  const STATE = { ok: ['준비됨', 'xh-ok'], saved: ['저장함', 'xh-ok'], check: ['확인 필요', 'xh-warn'], lock: ['확정 필요', 'xh-warn'], precheck: ['점검 전', 'xh-warn'], none: ['만들 수 없음', 'xh-off'], soon: ['준비 중', 'xh-off'], go: ['', 'xh-off'] }; // go: 그 메뉴 화면에서 상태를 본다
  const rows = {
    move: [
      { id: 'x-neis', icon: 'neis', title: '나이스 학생편성 자료', state: !on ? 'lock' : ex?.stale ? 'check' : ex?.files?.length ? 'saved' : 'ok', button: '저장',
        sub: !on ? (d.assign.unassigned ? `미배정 ${d.assign.unassigned}명이 남아 아직 확정하지 않았어요` : '아직 확정하지 않았어요') : ex?.stale ? '편성이 바뀌었어요. 변경 자료를 확인해 주세요.' : ex?.files?.length ? `엑셀 · ${ex.at ? when(ex.at) + ' 저장' : ex.files.length + '개 저장'}` : '엑셀 · 과목·반마다 1개' },
      { id: 'x-timetable', icon: 'timetable', title: '시간표', state: 'go', button: '열기', sub: '교점에서 짠 학급·교사·학생별·특별실 시간표' },
    ],
    promote: [{ id: 'x-promote', icon: 'excel', title: '진급자료', state: 'go', button: '저장', sub: '엑셀 · 학번·새 반·새 번호 (진급반 편성 결과)' }],
    exam: [{ id: 'x-exam', icon: 'roster', title: '고사 출석부', state: 'go', button: '열기', sub: '고사 화면에서 시험 시간마다 저장해요' }],
    curriculum: [
      ...[['vertical', '세로 편제표'], ['horizontal', '가로 편제표'], ['student', '학생용 편제표']].map(([k, t]) => ({ id: 'x-view-' + k, icon: 'report', title: t, state: cur ? 'ok' : 'none', button: '저장', sub: cur ? 'PDF · HWPX' : '편제표를 먼저 올려요' })),
      { id: 'x-intake', icon: 'report', title: '입학생 3개년 편성표', state: !cur ? 'none' : d.curriculumIssues ? 'check' : 'ok', button: '저장', sub: !cur ? '편제표를 먼저 올려요' : d.curriculumIssues ? `미충족·지도 필요 ${d.curriculumIssues}건 확인` : '엑셀 · 입학생 3개년 편성표' },
      // 교육청 제출 파일 3장(세로·가로·점검표): 점검 전이면 잠김, 저장하면 저장 완료 (피그마 161:16065 · 161:16280)
      ((cs) => ({ id: 'x-submit', icon: 'excel', title: '검토용 편제표·점검표', state: !cur ? 'none' : !cs?.checked ? 'precheck' : cs.savedAt ? 'saved' : 'ok',
        button: cur && !cs?.checked ? '점검하기' : cs?.savedAt ? '다시 저장' : '저장',
        sub: !cur ? '편제표를 먼저 올려요' : !cs?.checked ? '세로 ✓ · 가로 ✓ · 점검표 —' : cs.savedAt ? `${when(cs.savedAt)}에 저장했어요` : '엑셀 · 세로·가로·점검표 3개 시트' }))(d.curriculumSubmit),
      { id: 'x-hours', icon: 'excel', title: '시수 취합 파일', state: cur ? 'ok' : 'none', button: '저장', sub: cur ? '엑셀' : '편제표를 먼저 올려요' },
      { id: 'x-neis-cur', icon: 'excel', title: '나이스 편제 입력 자료', state: cur ? 'ok' : 'none', button: '저장', sub: cur ? '엑셀 · 직접 입력 참고용' : '편제표를 먼저 올려요' },
    ],
  };
  const all = Object.values(rows).flat();
  const usable = (r) => !['lock', 'none', 'soon'].includes(r.state);
  const row = (r) => `<div class="xh-row" id="${r.id}-row"><img src="brand/files/${r.icon}.svg" width="24" height="24" alt="">
    <div class="xh-text"><b>${r.title}</b><p>${esc(r.sub)}</p></div>
    <span class="xh-state ${STATE[r.state][1]}">${STATE[r.state][0]}</span><button type="button" id="${r.id}" class="${btnGhost}" ${usable(r) ? '' : 'disabled'}>${r.button}</button></div>`;
  const group = (t, list) => `${list === rows.curriculum && cur ? '<div class="cs-heading"><h2 class="xh-head">편제표</h2><button id="x-batch" type="button">일괄 저장</button></div>' : `<h2 class="xh-head">${t}</h2>`}<div class="xh-card">${list.map(row).join('')}</div>`;
  const banner = result?.error ? `<div id="export-error" class="xh-banner xh-bad" role="alert"><div><b>저장하지 못했어요${result.reason ? ` · ${esc(result.reason)}` : ''}</b><p>${result.reason ? `${esc(result.where)} · ${esc(result.todo)}` : esc(result.error)}</p></div>${result.typed && !result.field ? `<button type="button" id="export-retry" class="${btnGhost}">다른 폴더 고르기</button>` : ''}</div>`
    : result?.ok ? `<div class="xh-banner xh-good"><div><b id="neis-saved">파일 ${result.count}개를 저장했어요</b><p>${esc(result.folder)}</p></div><button type="button" id="export-folder" class="${btnGhost}">폴더 열기</button></div>`
    : result?.saved ? `<div class="xh-banner xh-good"><div><b>저장했어요</b><p>${esc(result.saved)}</p></div></div>`
    : !on ? `<div id="export-locked" class="xh-banner xh-hold"><div><b>편성안을 확정해야 나이스 학생편성 자료를 저장할 수 있어요</b><p>배정의 확정 탭에서 확정하면 바로 열려요</p></div><a href="#/work/confirm" class="${btnGhost}">확정하러 가기</a></div>` : '';
  app.replaceChildren(el(`<section>${workHeader('내보내기', { status: `<span class="xh-count">저장할 수 있는 것 ${all.filter(usable).length}개</span>`, action: result?.ok ? '' : `<button type="button" id="export-folder-top" class="${btnGhost}">폴더 열기</button>` })}<div class="gyo-panel">
    ${banner}
    <div class="xh-cols"><div>${group('이동반 편성', rows.move)}${group('진급반', rows.promote)}${group('고사', rows.exam)}</div><div>${group('편제표', rows.curriculum)}</div></div>
    <dialog id="neis-dialog" class="xh-dialog" aria-labelledby="neis-dialog-title"><h2 id="neis-dialog-title" class="gyo-nav-label mb-2 font-semibold"><img src="brand/files/neis.svg" width="30" height="30" alt="">나이스 학생편성 자료 저장</h2>
    <p class="mb-3 text-sm text-gray-500">이동반(과목·분반)마다 엑셀 파일이 하나씩 한 폴더에 생겨요. 파일 이름 앞 번호 순서대로 나이스 '학생편성 파일 올리기'에 한 파일씩 올리고, 아래 체크리스트에 표시해요.<br>과정·계열·학과는 나이스 '학생명렬(양식파일)'에 적힌 값과 똑같이 넣어 주세요.</p>
    <form id="neis-form" class="space-y-2">
      ${field('neis-course', '과정', n.course)}${field('neis-track', '계열', n.track)}${field('neis-dept', '학과', n.dept)}
      <label class="block"><input id="neis-pad" type="checkbox" ${n.pad ? 'checked' : ''}> 반을 01처럼 두 자리로 (한 학년 10반 이상인 학교에서 올리기가 안 될 때)</label>
      <div class="save-line"><button type="button" id="neis-cancel" class="${btnGhost}">취소</button><button id="neis-save" class="${btn} disabled:opacity-50" ${on ? '' : 'disabled'}>나이스 자료 저장</button>
        <span id="notice" role="status" hidden></span></div>
    </form></dialog>
    ${neisChecklist(d.work.neis_export)}
  </div></section>`));
  const openFolder = async () => { const res = await window.gyojeom.openNeisFolder(current.filePath); if (res.error) ui.saved(res.error); };
  document.getElementById('export-folder')?.addEventListener('click', openFolder);
  document.getElementById('export-folder-top')?.addEventListener('click', openFolder);
  const on2 = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);
  const saved = async (res) => { if (!res || res.canceled) return; await showExport(res.error ? { error: res.error } : { saved: res.file ?? res.saved ?? res.filePath ?? '저장했어요' }); };
  const dlg = document.getElementById('neis-dialog');
  on2('x-neis', () => dlg.showModal());
  on2('neis-cancel', () => dlg.close());
  on2('export-retry', () => dlg.showModal()); // 피그마 '저장 실패': 폴더를 다시 고른다
  if (result?.field) dlg.showModal(); // 빈 칸이 있으면 창을 다시 열어 그 칸으로
  on2('x-timetable', () => { location.hash = '#/timetable/export'; });
  on2('x-exam', () => { location.hash = '#/exam'; });
  on2('x-promote', async () => saved(await window.gyojeom.schoolTask(current.filePath, 'promote', 'export')));
  const saveFiles = async (kind) => {
    const work = current.filePath;
    const result = await (await import('./curriculum-save.mjs')).save(work, kind);
    if (current?.filePath !== work || !/^#\/work\/(export|ops\/[0-9])$/.test(location.hash)) return;
    if (result.files?.length > 1) result.file = result.files.length + '개 파일 · ' + result.folder;
    await saved(result);
  };
  for (const k of ['vertical', 'horizontal', 'student']) on2('x-view-' + k, () => saveFiles(k));
  for (const k of ['intake', 'batch']) on2('x-' + k, () => saveFiles(k));
  on2('x-submit', () => { if (d.curriculumSubmit?.checked) saveFiles('submit'); else location.hash = '#/curriculum/check'; });
  on2('x-hours', () => { hoursBack = '#/work/export'; location.hash = '#/curriculum/hours'; }); // 저장 전 미리보기 (161:9006)
  on2('x-neis-cur', () => saveFiles('neis'));
  document.getElementById('neis-open-folder')?.addEventListener('click', async () => {
    const res = await window.gyojeom.openNeisFolder(current.filePath);
    if (res.error) ui.saved(res.error);
  });
  document.querySelectorAll('.neis-done').forEach((box) => box.addEventListener('change', async () => {
    const res = await window.gyojeom.setNeisDone(current.filePath, box.dataset.name, box.checked);
    if (res.error) { box.checked = !box.checked; return; }
    document.getElementById('neis-progress').textContent = `${res.done}/${document.querySelectorAll('.neis-done').length}`;
    box.closest('tr').classList.toggle('text-[#adadad]', box.checked);
  }));
  if (result?.field) {
    const field = document.getElementById('neis-' + result.field);
    field.setAttribute('aria-describedby', 'export-error');
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }
  document.getElementById('neis-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const typed = {
      course: document.getElementById('neis-course').value, track: document.getElementById('neis-track').value,
      dept: document.getElementById('neis-dept').value, pad: document.getElementById('neis-pad').checked,
    };
    const res = await window.gyojeom.exportNeis(current.filePath, typed);
    if (!res.canceled) await showExport({ ...res, typed });
    if (res.ok) { ui.saved(`나이스 자료 ${res.count}개를 저장했어요.`); renderSide(); } // 다음: 나이스에 올리기
  });
}

async function openWork(filePath, hash = '#/work') {
  const res = await window.gyojeom.openWork(filePath);
  if (res.error) { showHome(res.error, filePath); return; }
  current = res;
  location.hash = hash;
}

function route() {
  ui.nextPage();
  const h = location.hash || '#/';
  if (h !== '#/curriculum') curriculumOnly = null; // 점검의 '○○ 과목만 보기'는 과목표에 있는 동안만
  if (h === '#/work/new') showNew();
  else if (h === '#/work') showWork();
  else if (h === '#/work/upload/enroll') showEnroll();
  else if (h.startsWith('#/timetable') && current) {
    import('./timetable.mjs').then(({ openTimetable }) => {
      if (location.hash === h && current) openTimetable({ app, path: current.filePath, esc, btn, btnGhost, workHeader }, h);
    });
  }
  else if ((h.startsWith('#/promote') || h === '#/exam' || h.startsWith('#/exam/')) && current) {
    import('./school.mjs').then(({ openPanel }) => {
      if (location.hash === h && current) openPanel({ app, path:current.filePath, esc, btn, btnGhost, workHeader, renderSide }, h.slice(2).split('/')[0]);
    });
  }
  else if (h === '#/work/upload/promote') showPromote();
  else if (h === '#/work/upload/joint') showJoint();
  else if(h==='#/work/incoming'&&current)import('./incoming.mjs').then(m=>{
    if(location.hash===h&&current)m.openIncoming({app,file:current.filePath,esc,btn,btnGhost,workHeader,confirmBox});
  });
  else if (h === '#/work/credits') showCredits();
  else if (h.startsWith('#/work/textbooks') && current) {
    import('./textbook.mjs').then(({ openTextbook }) => {
      if (location.hash === h && current) openTextbook({ app, path: current.filePath, esc, btn, btnGhost, workHeader }, h);
    });
  }
  else if (h === '#/work/sections') showSections();
  else if (['#/work/semester-hours','#/work/semester-confirm'].includes(h)&&current) {
    const file=current.filePath;
    import('./semester-confirm.mjs').then(m=>{
      if(location.hash===h&&current?.filePath===file)m.openSemesters({app,file,esc,btn,workHeader,renderSide,confirmBox,selectMovingTerm,hours:h.endsWith('hours')});
    });
  }
  else if (h==='#/work/flow') location.replace('#/work/blocks');
  else if (h==='#/work/flow-review') location.replace('#/work/assign'); // 모의안 검토는 없앴다 (사용자 2026-12-31: 시간 묶음은 실제 편성)
  else if (h === '#/work/blocks') showBlocks();
  else if (h === '#/work/assign') showAssign(null, pendingStudent);
  else if (h === '#/work/unassigned') showUnassigned();
  else if (h === '#/work/confirm') showConfirm();
  else if (/^#\/work\/ops\/[0-9]$/.test(h)) showOperations({tab:Number(h.at(-1))}); // 0~9: 책걸상까지 10개 업무
  else if (h === '#/work/export') showExport();
  else if (h === '#/work/headcount') showHeadcount();
  else if (h === '#/settings/profile') showProfile();
  else if (h === '#/settings/school') showSchool();
  else if (h === '#/curriculum') { const p = pendingSubject; pendingSubject = null; showCurriculum(null, p ? { id: null, preset: p } : undefined); }
  else if (h === '#/curriculum/groups') showCurriculumGroups();
  else if (h === '#/curriculum/plans') showPlans();
  else if (h === '#/curriculum/standards') showCurriculumStandards();
  else if (h === '#/curriculum/check') showCurriculumCheck();
  else if (h === '#/curriculum/view') showCurriculumView();
  else if (h === '#/curriculum/year') showCurriculumYear();
  else if ((h === '#/curriculum/rules' || h === '#/curriculum/hours') && current) { // 과목 기준표 (136:4228) · 시수취합 미리보기 (161:9006)
    const file = current.filePath;
    import('./curriculum-more.mjs').then((m) => { if (location.hash === h && current?.filePath === file) (h.endsWith('rules') ? m.showRules : m.showHours)({ app, file, el, workHeader, back: hoursBack }); });
  }
  else if (h === '#/work/backup' && current) {
    const item = current;
    import('./backup.mjs').then(({ openBackup }) => {
      if (location.hash === h && current === item) openBackup({ app, item, esc, btn, btnGhost, workHeader, banner, renderSide });
    });
  }
  else if (h === '#/work/versions' && current) {
    const item = current;
    import('./versions.mjs').then(({ openVersions }) => {
      if (location.hash === h && current === item) openVersions({ app, item, esc, btn, btnGhost, workHeader, banner, confirmBox, renderSide });
    });
  }
  else if (h === '#/settings/ai') import('./ai.mjs').then(({ openAi }) => { if (location.hash === h) openAi({ app, esc, btn, btnGhost, workHeader, banner, confirmBox }); });
  else if (h === '#/settings/help') import('./help.mjs').then(({ openHelp }) => { if (location.hash === h) openHelp({ app, esc, btn, btnGhost, workHeader, checkUpdate }); });
  else if (h === '#/settings/contact') import('./contact.mjs').then(({ openContact }) => { if (location.hash === h) openContact({ app, workHeader }); }); // 문의 (피그마 610:24889)
  else if (h in SOON) showSoon(SOON[h]);
  else showHome();
  pendingStudent = undefined;
  renderSide();
  import('./ai.mjs').then((m) => m.meter());
}

window.addEventListener('hashchange', route);
window.gyojeom.startupFile().then(file => {
  if (file && !location.hash) return openWork(file);
  route();
});

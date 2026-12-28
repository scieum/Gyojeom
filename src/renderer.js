// 화면 주소: #/ 시작, #/work/new 새 작업, #/work 작업 화면 (docs/slices.md S1)
const app = document.getElementById('app');
let current = null; // 지금 열린 작업 { filePath, title, work }

// Tailwind가 찾을 수 있게 클래스 이름을 그대로 적어 둔다.
const GRID_COLS = [null, 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4', 'grid-cols-5', 'grid-cols-6', 'grid-cols-7', 'grid-cols-8', 'grid-cols-9', 'grid-cols-10', 'grid-cols-11', 'grid-cols-12'];
const btn = 'rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700';
const btnGhost = 'rounded border px-4 py-2 hover:bg-gray-100';

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function showHome() {
  app.replaceChildren(el(`
    <section>
      ${appearance.header()}
      <a href="#/work/new" id="new-work" class="${btn}">새 작업 만들기</a>
      <h2 class="mt-8 mb-2 font-semibold">최근 작업</h2>
      <div id="recent">불러오는 중…</div>
    </section>`));
  appearance.bind();
  const list = await window.gyojeom.listRecent();
  const box = document.getElementById('recent');
  if (!box) return;
  if (list.length === 0) {
    box.replaceChildren(el(`<div class="gyo-welcome">${appearance.art('hello', 144)}
      <strong id="recent-empty">최근 작업이 없어요.</strong>
      <p>새 작업을 만들고 수강신청 결과를 올려 보세요.</p></div>`));
    return;
  }
  const ul = el('<ul id="recent-list" class="divide-y rounded border bg-white"></ul>');
  for (const item of list) {
    const li = el(`<li><button class="gyo-recent w-full p-3 text-left hover:bg-gray-50">
      <img src="brand/files/gyojeom.svg" alt="" width="34" height="38">
      <span class="font-medium">${esc(item.title)}</span>
      <span class="block text-xs text-gray-500">${esc(item.filePath)}</span></button></li>`);
    li.querySelector('button').addEventListener('click', () => openWork(item.filePath));
    ul.append(li);
  }
  box.replaceChildren(ul);
}

function showNew() {
  const year = new Date().getFullYear() + 1;
  app.replaceChildren(el(`
    <section>
      <h1 class="mb-6 text-2xl font-bold">새 작업 만들기</h1>
      <form id="new-form" class="space-y-4 rounded border bg-white p-6">
        <label class="block">학년도
          <input id="school-year" name="schoolYear" type="number" value="${year}" class="mt-1 block w-40 rounded border p-2">
        </label>
        <label class="block">학년
          <select id="grade" name="grade" class="mt-1 block w-40 rounded border p-2">
            <option value="1">1학년</option><option value="2">2학년</option><option value="3" selected>3학년</option>
          </select>
        </label>
        <p id="form-error" class="text-red-600" role="alert"></p>
        <div class="flex gap-2">
          <button type="submit" id="create" class="${btn}">폴더 고르고 만들기</button>
          <a href="#/" class="${btnGhost}">취소</a>
        </div>
      </form>
    </section>`));
  document.getElementById('new-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('form-error');
    err.textContent = '';
    const res = await window.gyojeom.createWork({
      schoolYear: document.getElementById('school-year').value,
      grade: document.getElementById('grade').value,
    });
    if (res.error) err.textContent = res.error;
    else if (!res.canceled) { current = res; location.hash = '#/work'; }
  });
}

// S14: 주제별 메뉴 (decisions 17, design.md 공통 화면 틀). 번호·자물쇠 없이 아무 메뉴나 바로 연다.
const MENU = [
  { key: 'curriculum', name: '편제표', href: '#/curriculum' },
  { key: 'students', name: '학생 자료', tabs: [['#/work/upload/enroll', '수강신청 결과'], ['#/work/upload/promote', '진급반 자료']] },
  { key: 'promote', name: '진급반', href: '#/promote' },
  { key: 'sections', name: '분반', tabs: [['#/work/sections', '분반 수'], ['#/work/blocks', '시간 묶음'], ['#/work/headcount', '인원표']] },
  { key: 'assign', name: '배정', tabs: [['#/work/assign', '학생 배정'], ['#/work/unassigned', '미배정'], ['#/work/confirm', '확정']] },
  { key: 'timetable', name: '시간표', href: '#/timetable' },
  { key: 'exam', name: '고사', href: '#/exam' },
  { key: 'export', name: '내보내기', href: '#/work/export' },
];
const MORE = [{ key: 'versions', name: '버전', href: '#/work/versions' }, { key: 'backup', name: '백업', href: '#/work/backup' }, { key: 'ai', name: 'AI 연결', href: '#/settings/ai' }, { key: 'profile', name: '프로필', href: '#/settings/profile' }];
const SOON = Object.fromEntries([...MENU, ...MORE].filter((m) => m.href && !['#/work/export', '#/settings/profile'].includes(m.href)).map((m) => [m.href, m.name]));
const menuOf = (hash) => [...MENU, ...MORE].find((m) => m.href === hash || m.tabs?.some(([h]) => h === hash));

// 권장 순서에서 아직 안 한 첫 일. 막지 않고 안내만 한다.
function nextStep(d) {
  const miss = d.promote.enrollOnly.length + d.promote.promoteOnly.length;
  if (d.enroll.students === 0) return ['수강신청 결과 올리기', '#/work/upload/enroll'];
  if (!d.promote.file) return ['진급반 자료 올리기', '#/work/upload/promote'];
  if (miss) return [`진급반 짝 안 맞음 ${miss}명 확인`, '#/work/upload/promote'];
  if (!d.sections.subjects.some((x) => x.sections)) return ['분반 수 넣기', '#/work/sections'];
  if (!d.blocks.placed) return ['분반을 시간 묶음에 놓기', '#/work/blocks'];
  if (!d.assign.done) return ['학생 배정', '#/work/assign'];
  if (d.assign.unassigned) return [`미배정 ${d.assign.unassigned}명 배정`, '#/work/unassigned'];
  if (!d.work.confirmed_at) return ['편성안 확정', '#/work/confirm'];
  return ['자료 내보내기', '#/work/export'];
}

async function renderSide() {
  const side = document.getElementById('side');
  const hash = location.hash || '#/';
  if (!current || !(hash.startsWith('#/work/') && hash !== '#/work/new' || hash === '#/work' || hash === '#/settings/profile' || hash in SOON)) { side.hidden = true; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const miss = d.promote.enrollOnly.length + d.promote.promoteOnly.length;
  const count = { students: miss ? [miss, 'text-[#f59f00]'] : null, assign: d.assign.done && d.assign.unassigned ? [d.assign.unassigned, 'text-[#e03131]'] : null };
  const active = menuOf(hash)?.key;
  const item = (m) => `<a href="${m.href ?? m.tabs[0][0]}" id="nav-${m.key}" ${m.key === active ? 'aria-current="page"' : ''} class="flex h-8 items-center justify-between rounded-lg px-2 ${m.key === active ? 'bg-white font-semibold' : 'hover:bg-white/60'}">
      <span class="gyo-nav-label">${navIcon(m.key)}${m.name}</span>${count[m.key] ? `<span id="nav-count-${m.key}" class="text-xs font-semibold ${count[m.key][1]}">${count[m.key][0]}</span>` : ''}</a>`;
  const [nextText, nextHref] = nextStep(d);
  side.innerHTML = `
    <a href="#/" class="mb-2 flex h-8 items-center px-2" title="처음으로"><span class="gyo-logo">${appearance.art('icon', 32)}<img src="brand/logo.svg" alt="Gyojeom" width="150" height="32"></span></a>
    <a href="#/work" id="nav-work" class="mb-2 truncate px-2 font-semibold text-gray-700 hover:underline">${esc(d.title)}</a>
    ${MENU.map(item).join('')}
    <hr class="my-2 border-[#e0e0e0]">
    ${MORE.map(item).join('')}
    <a href="${nextHref}" id="nav-next" class="mt-auto rounded-lg px-2 py-2 text-[12px] text-gray-600 hover:bg-white/60">다음: ${esc(nextText)} →</a>`;
  side.hidden = false;
}

function workHeader(sub) {
  const tabs = menuOf(location.hash)?.tabs;
  return `
    ${tabs ? `<div class="mb-3 inline-flex gap-1 rounded-lg bg-[#f3f3f3] p-1 text-sm">${tabs.map(([h, n]) =>
      `<a href="${h}" class="rounded-md px-3 py-1 ${h === location.hash ? 'bg-white font-semibold' : 'text-gray-600'}">${n}</a>`).join('')}</div>` : ''}
    <h1 class="text-2xl font-bold">${esc(sub)}</h1>
    <p class="mb-6 text-sm text-gray-500">${esc(current.title)}</p>`;
}

// S15 시간 묶음별·과목별 인원표 — 상태: 시간 묶음 배치 전 / 예상 인원(배정 전) / 실제 인원(배정 뒤)
async function showHeadcount() {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const groups = d.headcount;
  const ready = groups.length > 0 && groups.every((g) => g.placed);
  const cell = (list) => list.map((c) => `<div>${c.index}반 <b>${c.n}</b></div>`).join('') || '<span class="text-gray-300">·</span>';
  const body = !ready
    ? `<p id="headcount-empty" class="text-gray-500">분반을 시간 묶음에 놓으면 인원표가 보여요.</p> <a href="#/work/blocks" class="text-blue-700 hover:underline">시간 묶음으로 가기</a>`
    : `<p id="headcount-kind" class="mb-4 text-sm text-gray-500">${d.assign.done ? '배정한 실제 인원이에요.' : '아직 배정 전이라 예상 인원(신청 ÷ 분반 수)이에요.'}${d.assign.unassigned ? ` 미배정 ${d.assign.unassigned}명은 빠져 있어요.` : ''}</p>
      ${groups.map((g, gi) => `
      <h2 class="mt-6 mb-2 font-semibold">${esc(g.group)} <span class="text-sm font-normal text-gray-500">신청 ${g.asked}건</span></h2>
      <div class="overflow-x-auto"><table id="headcount-${gi}" class="w-full border-collapse text-sm">
        <thead><tr class="border-b text-left text-gray-500"><th class="py-1 pr-2">과목</th>${g.blocks.map((b) => `<th class="px-2">${b}</th>`).join('')}<th class="px-2 text-right">합계</th></tr></thead>
        <tbody>${g.rows.map((r) => `<tr class="border-b align-top"><td class="py-1 pr-2">${esc(r.subject)}</td>${r.cells.map((c) => `<td class="px-2 py-1">${cell(c)}</td>`).join('')}<td class="px-2 py-1 text-right font-semibold">${r.total}</td></tr>`).join('')}</tbody>
        <tfoot><tr class="font-semibold"><td class="py-1 pr-2">합계</td>${g.totals.map((t) => `<td class="px-2">${t}</td>`).join('')}<td class="px-2 text-right" data-total>${g.totals.reduce((a, t) => a + t, 0)}</td></tr></tfoot>
      </table></div>`).join('')}`;
  app.replaceChildren(el(`<section>${workHeader('시간 묶음별·과목별 인원표')}<div class="rounded border bg-white p-6">${body}</div></section>`));
}

// 프로필: 캐릭터 색상 고르기. 작업을 열지 않아도 처음 화면에서 들어올 수 있다.
function showProfile() {
  app.replaceChildren(el(`<section>${current ? workHeader('프로필') : '<h1 class="mb-6 text-2xl font-bold">프로필</h1>'}
    <div class="rounded border bg-white p-6">${appearance.picker()}</div>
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
  const p = d.promote;
  const steps = [
    { id: 'go-enroll', href: '#/work/upload/enroll', name: '수강신청 결과 올리기', done: d.enroll.students > 0, note: `학생 ${d.enroll.students}명` },
    { id: 'go-promote', href: '#/work/upload/promote', name: '진급반 결과 올리기', done: p.file != null, note: `짝 안 맞음 ${p.enrollOnly.length + p.promoteOnly.length}명` },
    { id: 'go-sections', href: '#/work/sections', name: '시간 묶음과 분반 수 넣기', done: d.sections.subjects.some((x) => x.sections), note: `분반 ${d.sections.subjects.reduce((a, x) => a + (x.sections ?? 0), 0)}개` },
    { id: 'go-blocks', href: '#/work/blocks', name: '분반을 시간 묶음에 놓기', done: d.blocks.placed, note: '배치 완료' },
    { id: 'go-assign', href: '#/work/assign', name: '학생 배정', done: d.assign.done, note: `미배정 ${d.assign.unassigned}명` },
    { id: 'go-unassigned', href: '#/work/unassigned', name: '미배정 학생과 이유 보기', done: d.assign.done, note: d.assign.unassigned ? `${d.assign.unassigned}명 확인 필요` : '없음' },
    { id: 'go-confirm', href: '#/work/confirm', name: '편성안 확정', done: d.work.confirmed_at != null, note: `확정됨 ${d.work.confirmed_at}` },
    { id: 'go-export', href: '#/work/export', name: '나이스 자료 내보내기', done: d.work.confirmed_at != null, note: '내보낼 수 있음' },
  ];
  app.replaceChildren(el(`
    <section>
      <h1 id="work-title" class="text-2xl font-bold">${esc(d.title)}</h1>
      <p id="work-path" class="mb-6 text-xs text-gray-500">${esc(d.filePath)}</p>
      <ol class="divide-y rounded border bg-white">
        ${steps.map((s, i) => `
        <li class="flex items-center justify-between gap-4 p-4">
          <span class="flex-1">${s.name}</span>
          <span class="text-sm ${s.done ? 'text-green-700' : 'text-gray-500'}">${s.done ? esc(s.note) : '아직 안 함'}</span>
          <a href="${s.href}" id="${s.id}" class="${btnGhost}">열기</a>
        </li>`).join('')}
      </ol>
      <a href="#/" class="mt-6 inline-block ${btnGhost}">처음으로</a>
    </section>`));
}

// S2 수강신청 결과 올리기 — 상태: 파일 없음 / 읽는 중 / 읽기 성공 / 읽기 실패
async function showEnroll(error) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const s = d.enroll;
  const body = s.students === 0
    ? `<div class="gyo-note">${appearance.art('upload')}<p id="enroll-empty">아직 올린 파일이 없어요.</p></div>${appearance.sheet('enroll')}`
    : `<p id="enroll-summary" class="font-semibold">학생 ${s.students}명 · 과목 ${s.subjects.length}개</p>
       <p class="mb-3 text-xs text-gray-500">파일: ${esc(s.file)}</p>
       <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">선택 묶음</th><th>과목</th><th class="text-right">신청 인원</th></tr></thead>
       <tbody id="enroll-table">${s.subjects.map((x) => `<tr class="border-b"><td class="py-1">${esc(x.group)}</td><td>${esc(x.name)}</td><td class="text-right">${x.count}</td></tr>`).join('')}</tbody></table>
       ${s.warnings.length ? `<div id="enroll-warnings" class="mt-4 rounded bg-yellow-50 p-3 text-sm"><p class="font-semibold">확인이 필요한 학생 ${s.warnings.length}명</p><ul class="list-disc pl-5">${s.warnings.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
  app.replaceChildren(el(`
    <section>
      ${workHeader('수강신청 결과 올리기')}
      <div class="space-y-4 rounded border bg-white p-6">
        <button id="enroll-pick" class="${btn}">${s.students ? '다시 올리기' : '수강신청 결과 엑셀 고르기'}</button>
        <p id="enroll-status" class="text-gray-500"></p>
        ${error ? `<p id="enroll-error" class="rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : ''}
        ${body}
      </div>
    </section>`));
  document.getElementById('enroll-pick').addEventListener('click', async (e) => {
    e.target.disabled = true;
    document.getElementById('enroll-status').textContent = '읽는 중…';
    const res = await window.gyojeom.uploadEnroll(current.filePath);
    showEnroll(res.error);
  });
}

// S3 진급반 결과 올리기 — 상태: 파일 없음 / 짝짓기 성공 / 짝 안 맞음 있음
async function showPromote(error) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const p = d.promote;
  const miss = p.enrollOnly.length + p.promoteOnly.length;
  const list = (title, rows) => (rows.length ? `<p class="mt-2 font-semibold">${title}</p><ul class="list-disc pl-5">${rows.map((r) => `<li>${esc(r.student_no)} ${esc(r.name)}</li>`).join('')}</ul>` : '');
  let body;
  if (p.waiting) body = `<p id="promote-waiting" class="font-semibold">진급자료 ${p.rows}명을 읽었어요.</p>
      <p class="text-sm text-gray-500">수강신청 결과를 올리면 학번으로 저절로 짝지어요. 파일: ${esc(p.file)}</p>`;
  else if (!p.file) body = `<div class="gyo-note">${appearance.art('upload')}<p id="promote-empty">아직 올린 파일이 없어요.</p></div>${appearance.sheet('promote')}`;
  else {
    body = `
      <p id="promote-summary" class="font-semibold ${miss ? 'text-red-700' : 'text-green-700'}">짝 안 맞음 ${miss}명</p>
      <p class="text-xs text-gray-500">파일: ${esc(p.file)} · 짝 맞음 ${p.matched}명</p>
      ${miss ? `<div id="promote-miss" class="rounded bg-red-50 p-3 text-sm">${list('수강신청에만 있는 학생', p.enrollOnly)}${list('진급자료에만 있는 학생', p.promoteOnly)}</div>` : ''}
      <table class="mt-4 w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">지금 학번</th><th>이름</th><th>새 반</th><th>새 번호</th></tr></thead>
      <tbody id="promote-table">${d.students.map((s) => `<tr class="border-b"><td class="py-1">${esc(s.student_no)}</td><td>${esc(s.name)}</td><td>${s.new_class ?? '-'}</td><td>${s.new_number ?? '-'}</td></tr>`).join('')}</tbody></table>`;
  }
  app.replaceChildren(el(`
    <section>
      ${workHeader('진급반 결과 올리기')}
      <div class="space-y-4 rounded border bg-white p-6">
        <button id="promote-pick" class="${btn}">${p.file ? '다시 올리기' : '진급자료 엑셀 고르기'}</button>
        ${error ? `<p id="promote-error" class="rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : ''}
        ${body}
      </div>
    </section>`));
  document.getElementById('promote-pick').addEventListener('click', async (e) => {
    e.target.disabled = true;
    const res = await window.gyojeom.uploadPromote(current.filePath);
    showPromote(res.error);
  });
}

// S4 시간 묶음 개수와 과목별 분반 수 — 상태: 입력 전 / 입력 완료 / 넘침 경고 / 시간 묶음 부족 경고
// 고르게 나눈 정원 (lib/sections.js evenSplit과 같은 규칙): 31명·2반 → "16, 15"
const split = (count, n) => Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0)).join(', ');

const groupRow = (name, pick, from) => `<tr class="border-b" data-from="${esc(from)}">
  <td class="py-1"><input class="gname w-full rounded border p-1" value="${esc(name)}" placeholder="예: 1학기 [택1]"></td>
  <td class="text-right"><input class="gpick w-20 rounded border p-1 text-right" value="${esc(pick ?? '')}"></td></tr>`;

async function showSections(errors, saved, typed, gErrors) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const s = d.sections;
  if (d.enroll.students === 0) {
    app.replaceChildren(el(`<section>${workHeader('시간 묶음과 분반 수')}<p class="text-gray-500">먼저 수강신청 결과를 올려 주세요.</p></section>`));
    return;
  }
  const num = 'w-20 rounded border p-1 text-right';
  app.replaceChildren(el(`
    <section>
      ${workHeader('시간 묶음과 분반 수')}
      <form id="sections-form" class="space-y-6 rounded border bg-white p-6">
        <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">선택 묶음</th><th class="text-right">고를 개수</th><th class="text-right">시간 묶음 개수</th><th></th></tr></thead>
        <tbody>${s.groups.map((g, i) => `<tr class="border-b"><td class="py-1">${esc(g.group)}</td><td class="text-right">${g.pick ?? '-'}</td>
          <td class="text-right"><input id="blocks-${i}" data-pick="${g.pick ?? ''}" class="${num}" value="${esc(typed?.groups[i].blocks ?? g.blocks ?? '')}"></td>
          <td id="bw-${i}" class="pl-2 text-red-700"></td></tr>`).join('')}</tbody></table>
        <label class="flex items-center gap-2 text-sm">원하는 반 인원
          <select id="class-size" class="rounded border p-1"><option value="">직접 넣기</option>${Array.from({ length: 21 }, (_, i) => i + 15).map((v) =>
            `<option value="${v}" ${String(typed?.classSize ?? s.classSize ?? '') === String(v) ? 'selected' : ''}>${v}명</option>`).join('')}</select>
          <span class="text-gray-500">고르면 과목마다 분반 수와 분반별 정원이 채워져요. 채운 뒤에도 고칠 수 있어요.</span></label>
        <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">과목</th><th class="text-right">신청</th><th class="text-right">분반 수</th><th class="text-right">분반별 정원</th><th class="text-right">예상 반 인원</th><th></th></tr></thead>
        <tbody>${s.subjects.map((x) => `<tr class="border-b" data-id="${x.id}" data-count="${x.count}"><td class="py-1">${esc(x.name)}</td><td class="text-right">${x.count}</td>
          <td class="text-right"><input id="sec-${x.id}" class="${num}" value="${esc(typed?.subjects.find((t) => t.id === x.id).sections ?? x.sections ?? '')}"></td>
          <td class="text-right"><input id="max-${x.id}" class="w-28 rounded border p-1 text-right" value="${esc(typed?.subjects.find((t) => t.id === x.id).max ?? x.max ?? (x.sections > 1 ? split(x.count, x.sections) : ''))}" placeholder="예: 15, 15"></td>
          <td id="exp-${x.id}" class="text-right"></td><td id="ow-${x.id}" class="pl-2 text-red-700"></td></tr>`).join('')}</tbody></table>
        ${errors?.length ? `<ul id="sections-errors" class="list-disc rounded bg-red-50 p-3 pl-8 text-sm text-red-700">${errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${saved ? '<p id="sections-saved" class="text-green-700">저장했어요.</p>' : ''}
        <button id="sections-save" class="${btn}">저장</button>
      </form>
      <details id="group-edit" class="mt-4 rounded border bg-white p-6" ${gErrors ? 'open' : ''}>
        <summary class="cursor-pointer font-semibold">선택 묶음 고치기 <span class="text-sm font-normal text-gray-500">파일의 묶음 표시가 틀렸거나 없을 때</span></summary>
        <table class="mt-3 w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">묶음 이름</th><th class="text-right">고를 개수</th></tr></thead>
          <tbody id="group-rows">${s.groups.map((g) => groupRow(g.group, g.pick, g.group)).join('')}</tbody></table>
        <button type="button" id="group-add" class="${btnGhost} mt-2 text-sm">묶음 더하기</button>
        <p class="mt-4 text-sm text-gray-500">과목마다 들어갈 묶음</p>
        <div class="mt-1 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">${s.subjects.map((x) => `<label class="flex items-center justify-between gap-2"><span>${esc(x.name)}</span>
          <select id="gsel-${x.id}" data-group="${esc(x.group)}" class="rounded border p-0.5"></select></label>`).join('')}</div>
        ${gErrors?.length ? `<ul id="group-errors" class="mt-3 list-disc rounded bg-red-50 p-3 pl-8 text-sm text-red-700">${gErrors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <button type="button" id="group-save" class="${btn} mt-4">묶음 저장</button>
      </details>
    </section>`));
  // S18: 묶음 표의 줄 번호로 과목의 묶음을 고른다 (이름을 고쳐도 고른 것이 따라감)
  const rows = () => [...document.querySelectorAll('#group-rows tr')];
  const nameOf = (r) => r.querySelector('.gname').value.trim();
  const fillGroupSelects = () => {
    for (const x of s.subjects) {
      const sel = document.getElementById(`gsel-${x.id}`);
      const cur = sel.value !== '' ? sel.value : String(rows().findIndex((r) => r.dataset.from === sel.dataset.group));
      sel.innerHTML = rows().map((r, i) => `<option value="${i}" ${String(i) === cur ? 'selected' : ''}>${esc(nameOf(r) || `(이름 없음 ${i + 1})`)}</option>`).join('');
    }
  };
  fillGroupSelects();
  document.getElementById('group-rows').addEventListener('input', fillGroupSelects);
  document.getElementById('group-add').addEventListener('click', () => {
    document.getElementById('group-rows').insertAdjacentHTML('beforeend', groupRow('', '', ''));
    fillGroupSelects();
  });
  document.getElementById('group-save').addEventListener('click', async () => {
    const input = {
      groups: rows().map((r) => ({ from: r.dataset.from || null, name: nameOf(r), pick: r.querySelector('.gpick').value.trim() })),
      subjects: s.subjects.map((x) => ({ id: x.id, group: nameOf(rows()[Number(document.getElementById(`gsel-${x.id}`).value)]) })),
    };
    const res = await window.gyojeom.saveGroups(current.filePath, input);
    if (res.errors) showSections(null, false, null, res.errors);
    else if (res.ok) showSections(null, true);
  });
  const recalc = () => {
    s.groups.forEach((g, i) => {
      const v = Number(document.getElementById(`blocks-${i}`).value);
      document.getElementById(`bw-${i}`).textContent = g.pick != null && v && v < g.pick ? `고를 개수(${g.pick})보다 적음` : '';
    });
    for (const x of s.subjects) {
      const n = Number(document.getElementById(`sec-${x.id}`).value);
      const caps = document.getElementById(`max-${x.id}`).value.trim().split(/[\s,·]+/).filter(Boolean).map(Number);
      const total = caps.length === 1 ? caps[0] * n : caps.reduce((a, c) => a + c, 0);
      document.getElementById(`exp-${x.id}`).textContent = n > 0 ? `약 ${Math.ceil(x.count / n)}명` : '';
      document.getElementById(`ow-${x.id}`).textContent = !(n > 0 && caps.length && total) ? ''
        : total < x.count ? `넘침: ${x.count - total}명 더 많음` : caps.length > 1 && total > x.count ? `정원 합 ${total}명 (신청 ${x.count}명)` : '';
    }
  };
  // S16: 정원 칸은 분반 수에 맞춰 고르게 나눈 값으로 미리 채운다. 직접 고친 칸은 그대로 둔다.
  const auto = new Set(s.subjects.filter((x) => x.max == null).map((x) => x.id));
  const fill = (x, n) => { document.getElementById(`max-${x.id}`).value = n > 1 ? split(x.count, n) : ''; auto.add(x.id); };
  document.getElementById('sections-form').addEventListener('input', (e) => {
    const [kind, id] = e.target.id.split('-');
    const x = s.subjects.find((y) => String(y.id) === id);
    if (kind === 'sec' && x && auto.has(x.id)) fill(x, Number(e.target.value));
    if (kind === 'max' && x) auto.delete(x.id);
    recalc();
  });
  document.getElementById('class-size').addEventListener('change', (e) => {
    const size = Number(e.target.value);
    if (!size) return;
    for (const x of s.subjects) {
      const n = x.count ? Math.ceil(x.count / size) : 0;
      document.getElementById(`sec-${x.id}`).value = n;
      fill(x, n);
    }
    recalc();
  });
  recalc();
  document.getElementById('sections-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = {
      classSize: document.getElementById('class-size').value,
      groups: s.groups.map((g, i) => ({ group: g.group, blocks: document.getElementById(`blocks-${i}`).value.trim() })),
      subjects: s.subjects.map((x) => ({ id: x.id, sections: document.getElementById(`sec-${x.id}`).value.trim(), max: document.getElementById(`max-${x.id}`).value.trim() })),
    };
    const res = await window.gyojeom.saveSections(current.filePath, input);
    if (res.errors) showSections(res.errors, false, input); // 넣은 값은 그대로 둔다
    else if (res.ok) showSections(null, true);
  });
}

// S5 분반을 시간 묶음에 놓기 — 상태: 편성 전 / 계산 중 / 결과 있음
async function showBlocks(error) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const b = d.blocks;
  const ready = d.sections.subjects.some((x) => x.sections);
  const result = b.placed
    ? b.groups.map((g) => `
      <h2 class="mt-4 font-semibold">${esc(g.group)} <span class="text-sm font-normal ${g.blocked ? 'text-red-700' : 'text-green-700'}">시간이 겹쳐 막히는 학생 ${g.blocked}명</span></h2>
      <div class="mt-2 grid gap-2 ${GRID_COLS[g.blocks.length] ?? 'grid-cols-12'}">
        ${g.blocks.map((blk) => `<div class="rounded border"><div class="border-b bg-gray-100 p-1 text-center font-semibold">${blk.name}</div>
          <ul class="p-1 text-xs">${blk.sections.map((x) => `<li class="py-0.5">${esc(x)}</li>`).join('')}</ul></div>`).join('')}
      </div>`).join('')
    : `<p id="blocks-empty" class="text-gray-500">${ready ? '아직 편성하지 않았어요.' : '먼저 시간 묶음 개수와 분반 수를 넣어 주세요.'}</p>`;
  app.replaceChildren(el(`
    <section>
      ${workHeader('분반을 시간 묶음에 놓기')}
      <div class="rounded border bg-white p-6">
        <button id="blocks-run" class="${btn}" ${ready ? '' : 'disabled'}>${b.placed ? '다시 자동 편성' : '자동 편성'}</button>
        <span id="blocks-status" class="ml-2 text-gray-500"></span>
        ${error ? `<p id="blocks-error" class="mt-4 rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : ''}
        <div id="blocks-result">${result}${b.placed ? '' : appearance.schedule()}</div>
        ${ready && b.groups.length ? `
        <details id="pin-box" class="mt-6" ${b.groups.some((g) => g.list.some((x) => x.pinned)) ? 'open' : ''}>
          <summary class="cursor-pointer font-semibold">손으로 놓기 <span class="text-sm font-normal text-gray-500">고른 분반은 자동 편성이 건드리지 않아요</span></summary>
          ${b.groups.map((g) => `
          <h3 class="mt-3 text-sm font-semibold">${esc(g.group)}</h3>
          <div class="mt-1 grid grid-cols-3 gap-x-4 gap-y-1 text-sm">${g.list.map((x) => `
            <label class="flex items-center justify-between gap-2"><span>${esc(x.name)}</span>
              <select id="pin-${x.id}" data-id="${x.id}" class="rounded border p-0.5 ${x.pinned ? 'font-semibold' : 'text-gray-500'}">
                <option value="">자동${!x.pinned && x.block ? ` (${g.blocks[x.block - 1].name})` : ''}</option>
                ${g.blocks.map((blk, i) => `<option value="${i + 1}" ${x.pinned && x.block === i + 1 ? 'selected' : ''}>${blk.name}</option>`).join('')}
              </select></label>`).join('')}</div>`).join('')}
        </details>` : ''}
      </div>
    </section>`));
  document.getElementById('pin-box')?.addEventListener('change', async (e) => {
    const res = await window.gyojeom.setBlock(current.filePath, Number(e.target.dataset.id), e.target.value ? Number(e.target.value) : null);
    showBlocks(res.error);
  });
  document.getElementById('blocks-run').addEventListener('click', async (e) => {
    e.target.disabled = true;
    document.getElementById('blocks-status').innerHTML = `<span class="gyo-loading">${appearance.art('arrange', 48)}계산 중…</span>`;
    const res = await window.gyojeom.placeBlocks(current.filePath);
    showBlocks(res.error);
  });
}

// S6 학생 배정 — 상태: 배정 전 / 미배정 0명(초록) / 미배정 있음(빨강)
async function showAssign(error, move) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const a = d.assign;
  const top = a.done
    ? `<p id="assign-unassigned" class="text-lg font-semibold ${a.unassigned ? 'text-red-700' : 'text-green-700'}">미배정 ${a.unassigned}명</p>`
    : `<p id="assign-empty" class="text-gray-500">${d.blocks.placed ? '아직 배정하지 않았어요.' : '먼저 분반을 시간 묶음에 놓아 주세요.'}</p>`;
  const table = a.done
    ? `<table class="mt-4 w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">선택 묶음</th><th>과목</th><th>반</th><th>시간</th><th class="text-right">인원</th><th class="text-right">최대</th></tr></thead>
       <tbody id="assign-table">${a.sections.map((x) => `<tr class="border-b" data-subject="${x.subject_id}" data-load="${x.load}"><td class="py-1">${esc(x.group)}</td><td>${esc(x.subject)}</td><td>${x.index}반</td><td>${x.block ?? '-'}</td><td class="text-right">${x.load}</td><td class="text-right">${x.max ?? '-'}</td></tr>`).join('')}</tbody></table>`
    : '';
  app.replaceChildren(el(`
    <section>
      ${workHeader('학생 배정')}
      <div class="rounded border bg-white p-6">
        <button id="assign-run" class="${btn}" ${d.blocks.placed ? '' : 'disabled'}>${a.done ? '다시 배정' : '학생 배정'}</button>
        <span id="assign-status" class="ml-2 text-gray-500"></span>
        ${error ? `<p id="assign-error" class="mt-4 rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : ''}
        <div class="mt-4">${top}</div>
        ${a.done ? `<form id="move-form" class="mt-4 rounded border p-4">
          <h2 class="mb-2 font-semibold">학생 옮기기 <span class="text-sm font-normal text-gray-500">같은 과목의 다른 분반으로만 옮길 수 있어요</span></h2>
          <label>학번 <input id="move-no" class="ml-1 w-28 rounded border px-2 py-1" value="${esc(move?.no ?? '')}"></label>
          <button class="${btnGhost} ml-2">찾기</button>
          <div id="move-box" class="mt-3"></div>
        </form>` : ''}
        ${table}
      </div>
    </section>`));
  document.getElementById('assign-run').addEventListener('click', async (e) => {
    e.target.disabled = true;
    document.getElementById('assign-status').innerHTML = `<span class="gyo-loading">${appearance.art('arrange', 48)}계산 중…</span>`;
    const res = await window.gyojeom.runAssign(current.filePath);
    showAssign(res.error);
  });
  if (!a.done) return;
  document.getElementById('move-form').addEventListener('submit', (e) => {
    e.preventDefault();
    showMoveBox(document.getElementById('move-no').value);
  });
  if (move?.no) showMoveBox(move.no, move);
}

// S8 한 학생의 과목별 분반과 옮기기 버튼
async function showMoveBox(no, msg) {
  const box = document.getElementById('move-box');
  const res = await window.gyojeom.getStudentPlan(current.filePath, no);
  if (res.error) { box.replaceChildren(el(`<p id="move-msg" class="text-red-700" role="alert">${esc(res.error)}</p>`)); return; }
  box.replaceChildren(el(`<div>
    <p class="mb-2">${esc(no)} ${esc(res.name)}</p>
    ${msg?.text ? `<p id="move-msg" class="mb-2 ${msg.ok ? 'text-green-700' : 'text-red-700'}" role="alert">${esc(msg.text)}</p>` : ''}
    <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">과목</th><th>지금 분반</th><th>옮길 분반</th><th></th></tr></thead>
    <tbody id="move-table">${res.rows.map((r) => `<tr class="border-b" data-subject="${r.subject_id}">
      <td class="py-1">${esc(r.subject)}</td><td class="${r.section_id == null ? 'text-red-700' : ''}">${esc(r.current)}${r.manual ? ' (손으로 옮김)' : ''}</td>
      <td>${r.options.length ? `<select class="rounded border px-1">${r.options.map((o) => `<option value="${o.id}">${esc(o.label)} · ${o.load}명${o.max ? ` / 최대 ${o.max}` : ''}</option>`).join('')}</select>` : '<span class="text-gray-400">다른 분반 없음</span>'}</td>
      <td>${r.options.length ? `<button type="button" class="${btnGhost} py-1">옮기기</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`));
  for (const tr of box.querySelectorAll('tr[data-subject]')) {
    const b = tr.querySelector('button');
    if (!b) continue;
    b.addEventListener('click', async () => {
      const r = await window.gyojeom.moveStudent(current.filePath, no, tr.dataset.subject, tr.querySelector('select').value);
      showAssign(null, { no, text: r.error ?? '옮겼어요.', ok: !r.error });
    });
  }
}

// S7 미배정 학생과 막힌 이유 (보기만) — 상태: 미배정 없음 / 미배정 있음
async function showUnassigned() {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const u = d.unassigned;
  let body;
  if (!d.assign.done) body = '<p class="text-gray-500">먼저 학생 배정을 해 주세요.</p>';
  else if (u.length === 0) body = `<div class="gyo-note">${appearance.art('complete')}<p id="unassigned-none" class="text-green-700">미배정 0명</p></div>`;
  else {
    body = `
      <div class="gyo-note">${appearance.art('inspect', 48)}<p id="unassigned-count" class="font-semibold text-red-700">미배정 ${d.assign.unassigned}명 (과목 ${u.length}개)</p></div>
      ${u.some(x => x.reason.includes('시간 겹침')) ? '<details class="gyo-help"><summary>시간 겹침 예시 보기</summary>' + appearance.schedule(true) + '</details>' : ''}
      <p class="text-sm text-gray-500">학생에게 다시 고르게 하려면, 수강신청 프로그램에서 신청을 고친 뒤 수강신청 결과를 다시 올려 주세요.</p>
      <table class="mt-4 w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">학번</th><th>이름</th><th>선택 묶음</th><th>못 넣은 과목</th><th>이유</th></tr></thead>
      <tbody id="unassigned-table">${u.map((x) => `<tr class="border-b"><td class="py-1">${esc(x.student_no)}</td><td>${esc(x.name)}</td><td>${esc(x.group)}</td><td>${esc(x.subject)}</td><td class="text-red-700">${esc(x.reason)}</td></tr>`).join('')}</tbody></table>`;
  }
  app.replaceChildren(el(`<section>${workHeader('미배정 학생')}<div class="rounded border bg-white p-6">${body}</div></section>`));
}

// S9 편성안 확정 — 상태: 확정 못 함(이유) / 확정 가능 / 확정됨(날짜, 확정 풀기)
async function showConfirm(error) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const at = d.work.confirmed_at;
  let body;
  if (at) {
    body = `<div class="gyo-note">${appearance.art('complete')}<p id="confirm-done" class="text-lg font-semibold text-green-700">확정됨 ${esc(at)}</p></div>
      <p class="mt-1 text-sm text-gray-500">확정한 동안에는 학생 옮기기와 앞 단계 바꾸기가 모두 막혀요.</p>
      <button id="confirm-undo" class="${btnGhost} mt-4">확정 풀기</button>`;
  } else {
    body = `${d.blockers.length
      ? `<ul id="confirm-blockers" class="mb-4 list-disc pl-5 text-red-700">${d.blockers.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
      : '<p id="confirm-ready" class="mb-4 text-green-700">확정할 수 있어요.</p>'}
      <button id="confirm-run" class="${btn} disabled:opacity-50" ${d.blockers.length ? 'disabled' : ''}>확정</button>`;
  }
  app.replaceChildren(el(`<section>${workHeader('편성안 확정')}<div class="rounded border bg-white p-6">
    ${error ? `<p id="confirm-error" class="mb-4 rounded bg-red-50 p-3 text-red-700" role="alert">${esc(error)}</p>` : ''}${body}</div></section>`));
  const b = document.getElementById(at ? 'confirm-undo' : 'confirm-run');
  b.addEventListener('click', async () => {
    const res = await window.gyojeom.setConfirmed(current.filePath, !at);
    showConfirm(res.error);
  });
}

// S11 내보내기 — 상태: 확정 전(버튼 꺼짐) / 저장 완료(폴더 표시) / 오류
async function showExport(result) {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const n = { course: '주간', track: '일반계', dept: '일반학과', pad: false, ...d.work.neis, ...result?.typed };
  const on = d.work.confirmed_at != null;
  const field = (id, label, v) => `<label class="block">${label} <input id="${id}" class="ml-1 w-40 rounded border px-2 py-1" value="${esc(v)}"></label>`;
  app.replaceChildren(el(`<section>${workHeader('내보내기')}<div class="rounded border bg-white p-6">
    ${on ? '' : '<p id="export-locked" class="mb-4 text-gray-500">편성안을 확정해야 내보낼 수 있어요.</p>'}
    <h2 class="gyo-nav-label mb-2 font-semibold"><img src="brand/files/neis.svg" width="30" height="30" alt="">나이스 학생편성 자료</h2>
    <p class="mb-3 text-sm text-gray-500">과목·반마다 엑셀 파일이 하나씩 생겨요. 나이스 '학생편성 파일 올리기'에 한 파일씩 올려요.<br>과정·계열·학과는 나이스 '학생명렬(양식파일)'에 적힌 값과 똑같이 넣어 주세요.</p>
    <form id="neis-form" class="space-y-2">
      ${field('neis-course', '과정', n.course)}${field('neis-track', '계열', n.track)}${field('neis-dept', '학과', n.dept)}
      <label class="block"><input id="neis-pad" type="checkbox" ${n.pad ? 'checked' : ''}> 반을 01처럼 두 자리로 (한 학년 10반 이상인 학교에서 올리기가 안 될 때)</label>
      <button id="neis-save" class="${btn} disabled:opacity-50" ${on ? '' : 'disabled'}>나이스 자료 저장</button>
    </form>
    ${result?.error ? `<p id="export-error" class="mt-4 rounded bg-red-50 p-3 text-red-700" role="alert">${esc(result.error)}</p>` : ''}
    ${result?.ok ? `<div class="gyo-note">${appearance.art('export')}<p id="neis-saved" class="mt-4 text-green-700">파일 ${result.count}개를 저장했어요: ${esc(result.folder)}</p></div>` : ''}
  </div></section>`));
  document.getElementById('neis-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const typed = {
      course: document.getElementById('neis-course').value, track: document.getElementById('neis-track').value,
      dept: document.getElementById('neis-dept').value, pad: document.getElementById('neis-pad').checked,
    };
    const res = await window.gyojeom.exportNeis(current.filePath, typed);
    if (!res.canceled) showExport({ ...res, typed });
  });
}

async function openWork(filePath) {
  const res = await window.gyojeom.openWork(filePath);
  if (res.error) { alert(res.error); showHome(); return; }
  current = res;
  location.hash = '#/work';
}

function route() {
  const h = location.hash || '#/';
  if (h === '#/work/new') showNew();
  else if (h === '#/work') showWork();
  else if (h === '#/work/upload/enroll') showEnroll();
  else if (h === '#/work/upload/promote') showPromote();
  else if (h === '#/work/sections') showSections();
  else if (h === '#/work/blocks') showBlocks();
  else if (h === '#/work/assign') showAssign();
  else if (h === '#/work/unassigned') showUnassigned();
  else if (h === '#/work/confirm') showConfirm();
  else if (h === '#/work/export') showExport();
  else if (h === '#/work/headcount') showHeadcount();
  else if (h === '#/settings/profile') showProfile();
  else if (h in SOON) showSoon(SOON[h]);
  else showHome();
  renderSide();
}

window.addEventListener('hashchange', route);
route();

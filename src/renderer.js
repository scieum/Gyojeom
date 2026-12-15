// 화면 주소: #/ 시작, #/work/new 새 작업, #/work 작업 화면 (docs/slices.md S1)
const app = document.getElementById('app');
let current = null; // 지금 열린 작업 { filePath, title, work }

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
      <h1 class="mb-6 text-2xl font-bold">교점</h1>
      <a href="#/work/new" id="new-work" class="${btn}">새 작업 만들기</a>
      <h2 class="mt-8 mb-2 font-semibold">최근 작업</h2>
      <div id="recent">불러오는 중…</div>
    </section>`));
  const list = await window.gyojeom.listRecent();
  const box = document.getElementById('recent');
  if (list.length === 0) {
    box.replaceChildren(el('<p id="recent-empty" class="text-gray-500">최근 작업이 없어요.</p>'));
    return;
  }
  const ul = el('<ul id="recent-list" class="divide-y rounded border bg-white"></ul>');
  for (const item of list) {
    const li = el(`<li><button class="w-full p-3 text-left hover:bg-gray-50">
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

function workHeader(sub) {
  return `
    <a href="#/work" class="text-sm text-blue-700 hover:underline">← 작업 화면</a>
    <h1 class="mt-2 text-2xl font-bold">${esc(sub)}</h1>
    <p class="mb-6 text-sm text-gray-500">${esc(current.title)}</p>`;
}

async function showWork() {
  if (!current) { location.hash = '#/'; return; }
  const d = await window.gyojeom.getWork(current.filePath);
  const enrollDone = d.enroll.students > 0;
  app.replaceChildren(el(`
    <section>
      <h1 id="work-title" class="text-2xl font-bold">${esc(d.title)}</h1>
      <p id="work-path" class="mb-6 text-xs text-gray-500">${esc(d.filePath)}</p>
      <ol class="divide-y rounded border bg-white">
        <li class="flex items-center justify-between p-4">
          <span>1. 수강신청 결과 올리기</span>
          <span class="text-sm ${enrollDone ? 'text-green-700' : 'text-gray-500'}">${enrollDone ? `학생 ${d.enroll.students}명` : '아직 안 함'}</span>
          <a href="#/work/upload/enroll" id="go-enroll" class="${btnGhost}">열기</a>
        </li>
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
    ? '<p id="enroll-empty" class="text-gray-500">아직 올린 파일이 없어요.</p>'
    : `<p id="enroll-summary" class="font-semibold">학생 ${s.students}명 · 과목 ${s.subjects.length}개</p>
       <p class="mb-3 text-xs text-gray-500">파일: ${esc(s.file)}</p>
       <table class="w-full text-sm"><thead><tr class="border-b text-left"><th class="py-1">선택 묶음</th><th>과목</th><th class="text-right">신청 인원</th></tr></thead>
       <tbody id="enroll-table">${s.subjects.map((x) => `<tr class="border-b"><td class="py-1">${esc(x.group)}</td><td>${esc(x.name)}</td><td class="text-right">${x.count}</td></tr>`).join('')}</tbody></table>
       ${s.warnings.length ? `<div id="enroll-warnings" class="mt-4 rounded bg-yellow-50 p-3 text-sm"><p class="font-semibold">확인이 필요한 학생 ${s.warnings.length}명</p><ul class="list-disc pl-5">${s.warnings.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
  app.replaceChildren(el(`
    <section>
      ${workHeader('수강신청 결과 올리기')}
      <div class="space-y-4 rounded border bg-white p-6">
        <button id="enroll-pick" class="${btn}">${s.students ? '다시 올리기' : '리로스쿨 엑셀 고르기'}</button>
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
  else showHome();
}

window.addEventListener('hashchange', route);
route();

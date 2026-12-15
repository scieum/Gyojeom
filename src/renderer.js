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

function showWork() {
  if (!current) { location.hash = '#/'; return; }
  app.replaceChildren(el(`
    <section>
      <h1 id="work-title" class="text-2xl font-bold">${esc(current.title)}</h1>
      <p id="work-path" class="mb-6 text-xs text-gray-500">${esc(current.filePath)}</p>
      <p class="rounded border bg-white p-6 text-gray-500">다음 단계(수강신청 결과 올리기)는 아직 없어요.</p>
      <a href="#/" class="mt-6 inline-block ${btnGhost}">처음으로</a>
    </section>`));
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
  else showHome();
}

window.addEventListener('hashchange', route);
route();

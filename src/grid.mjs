// 이동반 작업표 새 창 (피그마 514:22653). 작업표 화면은 assignment-grid.mjs를 그대로 쓰고,
// 교점 창에서 할 일(미배정 해결·그룹 설정·화면 새로 고침)은 main.js를 거쳐 교점 창으로 보낸다.
import { openGrid } from './assignment-grid.mjs';

const api = window.gyojeom;
const app = document.getElementById('app');
const query = new URLSearchParams(location.search);
const file = query.get('file');
const term = query.get('term') === 'all' ? 'all' : Number(query.get('term'));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 작업표에서 학생을 옮기면 교점 창을 새로 그리고, 미배정 해결은 교점 창의 학생 배정 화면에서 이어 한다
async function refresh(_, move) {
  api.gridEvent(move ? { move } : { refresh: true });
  if (move) window.close();
}
function configure(edit) {
  api.gridEvent({ groups: edit });
  window.close();
}

let shown;
async function show() {
  const d = await api.getWork(file, term);
  if (d.error) { app.textContent = d.error; return; }
  shown = JSON.stringify(d.assign);
  app.querySelector('dialog.ag')?.close();
  await openGrid(app, d, esc, refresh, configure);
}

// 교점 창에서 배정을 바꾼 뒤 이 창을 누르면 새 결과로 다시 그린다
window.addEventListener('focus', async () => {
  const d = await api.getWork(file, term);
  if (!d.error && JSON.stringify(d.assign) !== shown) show();
});

show();

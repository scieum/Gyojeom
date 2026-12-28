// 시간표 뒤쪽 화면 (S75~S77, 피그마 /timetable/student · /timetable/room · /timetable/export).
// 학생별·교실별 탭과 내보내기. (칸 옮기기는 학급별 탭 src/timetable.mjs에 있다) 자료는 lib/timetable-extra.js에서 받는다.
const DAYS = '월화수목금';
let students = null; // 학생 명단은 학기마다 한 번 읽는다
let studentsKey = '';

const blockOf = (l) => Number(String(l.id).split(':')[1]);
const subjectOf = (l) => (l.groups.length === 1 ? l.name.replace(` ${l.groups[0]}`, '') : l.name.replace(/^\d학년 /, ''));

// 한 학생의 칸: 고정반 수업은 자기 반, 이동반은 자기가 든 분반만
export function studentCells(v, s) {
  const P = Math.max(...v.periods);
  const byId = new Map(v.lessons.map((l) => [l.id, l]));
  const teacher = (id) => v.data.teachers.find((t) => t.id === id)?.name ?? '';
  const mine = new Set(s.sections.map((x) => x.name));
  const cells = Array.from({ length: P }, () => Array.from({ length: 5 }, () => null));
  for (const x of v.result?.placed ?? []) {
    const l = byId.get(x.lesson);
    if (!l || !cells[x.period]) continue;
    if (l.groups.length === 1) {
      if (l.groups[0] === s.cls) cells[x.period][x.day] = { title: subjectOf(l), sub: l.teachers.map(teacher).join(', ') };
      continue;
    }
    if (!(s.cls ? l.groups.includes(s.cls) : l.groups[0].startsWith(s.grade + '-'))) continue;
    const sec = l.sections ? l.sections.find((y) => mine.has(y.name)) : null;
    const own = s.sections.find((y) => (sec ? y.name === sec.name : y.blocks.includes(blockOf(l))));
    if (own) cells[x.period][x.day] = { title: own.subject, sub: [own.name.replace(own.subject, '').trim(), sec ? teacher(sec.teacher) : ''].filter(Boolean).join(' · '), mobile: true };
  }
  for (const f of v.fixed) if (cells[f.period] && !cells[f.period][f.day] && (!f.groups || !s.cls || f.groups.includes(s.cls))) cells[f.period][f.day] = { title: f.name, sub: '', fixed: true };
  return cells;
}

export async function loadStudents(path, term) {
  if (studentsKey !== path + term) {
    const res = await window.gyojeom.timetableExtra(path, 'students', { term });
    students = res.students ?? [];
    studentsKey = path + term;
  }
  return students;
}

export async function mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh }) {
  const box = app.querySelector('.tt-body');
  if (!box) return;
  const $ = (id) => document.getElementById(id);
  const grid = (cells, cellHtml) => `<table class="tt-grid" id="tt-grid"><thead><tr><th></th>${[...DAYS].map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>
    ${cells.map((row, p) => `<tr><th>${p + 1}</th>${row.map((c, d) => (p >= v.periods[d] ? '<td class="tt-fixed"></td>' : cellHtml(c, d, p))).join('')}</tr>`).join('')}</tbody></table>`;
  const noResult = `<div class="tt-main"><p class="tt-sub">위의 '시간표 만들기'를 누르면 조건을 지키며 시간표를 짜요.</p></div>`;

  if (hash === '#/timetable/student') {
    const list = await loadStudents(path, v.term);
    if (location.hash !== hash) return;
    if (!list.length) { box.innerHTML = '<div class="tt-main"><p class="tt-sub">학생 자료가 없어요. 학년마다 수강신청 결과와 진급반 자료를 올리고 배정해 주세요.</p></div>'; return; }
    if (!list.some((s) => s.no === state.stu)) state.stu = list[0].no;
    const s = list.find((x) => x.no === state.stu);
    const cells = studentCells(v, s);
    const hours = cells.flat().filter((c) => c && !c.fixed).length;
    box.innerHTML = `<nav class="tt-side tt-students" aria-label="학생"><input id="tt-stu-find" class="tt-input" placeholder="이름·학번 찾기" aria-label="학생 찾기">
      <div id="tt-stu-list">${list.map((x) => `<button type="button" class="tt-item ${x.no === s.no ? 'on' : ''}" data-stu="${esc(x.no)}">${esc(x.name)}<span class="n tt-sub">${esc(x.no)}</span></button>`).join('')}</div></nav>
      <div class="tt-main"><div class="tt-top"><div class="tt-grow"><h2>${esc(s.name)} · ${esc(s.no)}${s.cls ? ` · ${s.cls}반` : ''}</h2>
        <p class="tt-sub">선택 과목 ${esc([...new Set(s.sections.map((x) => x.subject))].join(' · ') || '없음')} · 주 ${hours}시간${s.cls ? '' : ' · 진급반이 아직 없어 반 수업은 빠져 있어요'}</p></div>
        <span class="tt-legend">이동반(선택 그룹)</span><a href="#/timetable/print/student" class="${btnGhost}">인쇄</a></div>
        ${v.result ? grid(cells, (c) => (!c ? '<td></td>' : `<td class="${c.mobile ? 'tt-mobile' : c.fixed ? 'tt-fixed' : ''}"><b>${esc(c.title)}</b>${c.sub ? `<span>${esc(c.sub)}</span>` : ''}</td>`)) : noResult}</div>`;
    app.querySelectorAll('[data-stu]').forEach((n) => n.addEventListener('click', () => { state.stu = n.dataset.stu; mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh }); }));
    $('tt-stu-find').addEventListener('input', (e) => {
      const q = e.target.value.trim();
      app.querySelectorAll('[data-stu]').forEach((n) => { n.hidden = q !== '' && !n.textContent.includes(q); });
    });
    return;
  }

  if (hash === '#/timetable/rooms') {
    const rooms = Object.entries(v.data.rooms);
    if (!rooms.length) { box.innerHTML = `<div class="tt-main"><p class="tt-sub">특별실이 없어요. '조건' 탭에서 특별실과 쓰는 과목을 넣어 주세요.</p></div>`; return; }
    if (!rooms.some(([n]) => n === state.room)) state.room = rooms[0][0];
    const cap = v.data.rooms[state.room];
    const byId = new Map(v.lessons.map((l) => [l.id, l]));
    const keyOf = (l) => String(l.id).split(':').slice(0, 2).join(':');
    const P = Math.max(...v.periods);
    const cells = Array.from({ length: P }, () => Array.from({ length: 5 }, () => []));
    for (const x of v.result?.placed ?? []) { const l = byId.get(x.lesson); if (l && v.data.roomOf[keyOf(l)] === state.room) cells[x.period]?.[x.day]?.push(l); }
    const over = cells.flat().filter((c) => c.length > cap).length;
    const teacher = (id) => v.data.teachers.find((t) => t.id === id)?.name ?? '';
    box.innerHTML = `<div class="tt-main"><div class="tt-top"><select id="tt-room" class="tt-select" aria-label="특별실">${rooms.map(([n, c]) => `<option value="${esc(n)}" ${n === state.room ? 'selected' : ''}>${esc(n)} · ${c}개</option>`).join('')}</select>
      ${over ? `<span class="tt-dot">겹침 ${over}곳</span>` : '<span class="tt-sub">겹침 없음</span>'}<span class="tt-grow"></span><span class="tt-sub">칸마다 쓰는 반 수</span></div>
      ${v.result ? grid(cells, (ls) => (!ls.length ? '<td></td>' : ls.length > cap
        ? `<td class="tt-clash tt-over"><b>${ls.length}반 · ${cap}개뿐</b><span>${esc(ls.map((l) => `${subjectOf(l)} ${l.groups[0]}`).join(' · '))}</span></td>`
        : `<td>${ls.map((l) => `<b>${esc(subjectOf(l))}</b><span>${esc([l.groups.length === 1 ? l.groups[0] : '', ...l.teachers.map(teacher)].filter(Boolean).join(' · '))}</span>`).join('')}</td>`)) : noResult}
      <p class="tt-sub">겹친 칸은 '학급별' 탭에서 수업 칸을 눌러 다른 칸으로 옮길 수 있어요.</p></div>`;
    $('tt-room').addEventListener('change', (e) => { state.room = e.target.value; mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh }); });
    return;
  }

  if (hash === '#/timetable/export') {
    const ready = !!v.result?.placed?.length;
    // 시안: 준비됨 표시는 가운데 열, 버튼은 오른쪽 열 (미리보기는 회색 버튼)
    const row = (id, title, sub, button) => `<div class="tt-card-row"><div class="tt-grow"><b>${title}</b><p class="tt-sub">${sub}</p></div>
      <span class="${ready ? 'tt-ready' : 'tt-wait'}">${ready ? '준비됨' : '시간표 먼저'}</span><span class="tt-x-act">${button ? `<button type="button" id="${id}" class="${button === '미리보기' ? 'tt-soft' : btnGhost}" ${ready ? '' : 'disabled'}>${button}</button>` : ''}</span></div>`;
    box.innerHTML = `<div class="tt-main tt-export">
      <p class="tt-sub">교점에서 짠 시간표 · ${v.year}학년도 ${v.term}학기</p>
      <div class="tt-card" id="tt-exports">
        ${row('tt-x-class', '학급 시간표', `엑셀 · ${v.grades.reduce((a, g) => a + g.classes.length, 0)}반 · 반마다 시트 1장`, '저장')}
        ${row('tt-x-teacher', '교사 시간표', `엑셀 · ${v.data.teachers.length}명 · 교사별 시수표 + 전체 교사 한 장 + 교사마다 시트`, '저장')}
        ${row('tt-x-student', '학생별 시간표', 'PDF · 학생마다 1장 · 이동반 분반 포함', '미리보기')}
        ${row('tt-x-room', '특별실 시간표', `엑셀 · ${Object.keys(v.data.rooms).join('·') || '특별실 없음'}`, '저장')}
      </div><p id="tt-x-status" class="tt-sub" role="status"></p></div>`;
    const status = (res) => { if (res && !res.canceled) $('tt-x-status').textContent = res.error ?? `저장했어요: ${res.saved}`; };
    $('tt-x-class').onclick = async () => status(await window.gyojeom.timetableExtra(path, 'book', { term: v.term, kind: 'class' }));
    $('tt-x-room').onclick = async () => status(await window.gyojeom.timetableExtra(path, 'book', { term: v.term, kind: 'room' }));
    $('tt-x-teacher').onclick = async () => status(await window.gyojeom.timetableTask(path, 'export', { term: v.term }));
    $('tt-x-student').onclick = () => { location.hash = '#/timetable/print/student'; };
    return;
  }


}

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
  const noResult = appearance.empty('tt-empty','아직 시간표를 만들지 않았어요','과목과 교사, 조건을 확인한 뒤 시간표를 만들어 주세요.','tt-solve','시간표 만들기');

  if (hash === '#/timetable/student') {
    const list = await loadStudents(path, v.term);
    if (location.hash !== hash) return;
    if (!list.length) { box.innerHTML = `<div class="gyo-empty">${appearance.art('inspect',120)}<h2>학생 자료가 없어요</h2><p>학년마다 수강신청 결과와 진급반 자료를 올리고 배정해 주세요.</p><a class="${btn}" href="#/work/upload/enroll">수강신청 결과 올리기</a></div>`; return; }
    if (!list.some((s) => s.no === state.stu)) state.stu = list[0].no;
    const s = list.find((x) => x.no === state.stu);
    const cells = studentCells(v, s);
    const hours = cells.flat().filter((c) => c && !c.fixed).length;
    box.innerHTML = `<nav class="tt-side tt-students" aria-label="학생"><input id="tt-stu-find" class="tt-input" placeholder="이름·학번 찾기" aria-label="학생 찾기">
      <div id="tt-stu-list">${list.map((x) => `<button type="button" class="tt-item ${x.no === s.no ? 'on' : ''}" data-stu="${esc(x.no)}">${esc(x.name)}<span class="n tt-sub">${esc(x.no)}</span></button>`).join('')}</div></nav>
      <div class="tt-main"><div class="tt-top"><div class="tt-grow"><h2>${esc(s.name)} · ${esc(s.no)}${s.cls ? ` · ${s.cls}반` : ''}</h2>
        <p class="tt-sub">선택 과목 ${esc([...new Set(s.sections.map((x) => x.subject))].join(' · ') || '없음')} · 주 ${hours}시간${s.cls ? '' : ' · 진급반이 아직 없어 반 수업은 빠져 있어요'}</p></div>
        <button id="tt-all-xlsx" class="${btnGhost}">전체 엑셀 저장</button><button id="tt-one-pdf" class="${btn}">개인 PDF 저장</button><a href="#/timetable/print/student" class="${btnGhost}">인쇄</a></div><output id="tt-file-status"></output>
        ${v.result ? grid(cells, (c) => (!c ? '<td></td>' : `<td class="${c.mobile ? 'tt-mobile' : c.fixed ? 'tt-fixed' : ''}"><b>${esc(c.title)}</b>${c.sub ? `<span>${esc(c.sub)}</span>` : ''}</td>`)) : noResult}</div>`;
    app.querySelectorAll('[data-stu]').forEach((n) => n.addEventListener('click', () => { state.stu = n.dataset.stu; mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh }); }));
    function rowsFor(person){
      return studentCells(v,person).map((row,i)=>[i+1+'교시',...row.map(c=>c?[c.title,c.sub].filter(Boolean).join('\n'):'')]);
    }
    async function download(all){
      const status=$('tt-file-status');
      if(!v.result?.placed?.length||v.result.stale){status.textContent='현재 조건으로 시간표를 먼저 만들어 주세요.';return}
      const header=['교시',...DAYS];
      const rows=all?[['학번','이름','학급',...header],...list.flatMap(x=>rowsFor(x).map(r=>[x.no,x.name,x.cls||'',...r]))]:[header,...rowsFor(s)];
      const title=v.year+'학년도 '+v.term+'학기 '+(all?'전체 학생':s.no+' '+s.name)+' 시간표';
      const res=await window.gyojeom.studentOutput({title,rows,format:all?'xlsx':'pdf'});
      status.textContent=res.error||(res.canceled?'':'저장했어요.');
    }
    $('tt-all-xlsx').onclick=()=>download(true);
    $('tt-one-pdf').onclick=()=>download(false);
    $('tt-stu-find').addEventListener('input', (e) => {
      const q = e.target.value.trim();
      app.querySelectorAll('[data-stu]').forEach((n) => { n.hidden = q !== '' && !n.textContent.includes(q); });
    });
    return;
  }

  if (hash === '#/timetable/rooms') {
    const rooms = Object.entries(v.data.rooms);
    if (!rooms.length) { box.innerHTML = `<div class="tt-main">${appearance.empty('tt-rooms-empty','등록된 특별실이 없어요','조건에서 특별실과 사용하는 과목을 등록해 주세요.','#/timetable/rules','조건으로 이동')}</div>`; return; }
    if (!rooms.some(([n]) => n === state.room)) state.room = rooms[0][0];
    const cap = v.data.rooms[state.room];
    const byId = new Map(v.lessons.map((l) => [l.id, l]));
    const keyOf = (l) => String(l.id).split(':').slice(0, 2).join(':');
    const P = Math.max(...v.periods);
    const cells = Array.from({ length: P }, () => Array.from({ length: 5 }, () => []));
    for (const x of v.result?.placed ?? []) { const l = byId.get(x.lesson); if (l && v.data.roomOf[keyOf(l)] === state.room) cells[x.period]?.[x.day]?.push(l); }
    const over = cells.flat().filter((c) => c.length > cap).length;
    const teacher = (id) => v.data.teachers.find((t) => t.id === id)?.name ?? '';
    const at = state.roomSlot, here = at ? cells[at.period]?.[at.day] ?? [] : [];
    const sel = (d, p) => (at?.day === d && at?.period === p ? 'tt-selected' : '');
    box.innerHTML = `<div class="tt-main"><div class="tt-top"><select id="tt-room" class="tt-select" aria-label="특별실">${rooms.map(([n, c]) => `<option value="${esc(n)}" ${n === state.room ? 'selected' : ''}>${esc(n)} · ${c}개</option>`).join('')}</select>
      ${over ? `<span class="tt-dot">겹침 ${over}곳</span>` : '<span class="tt-sub">겹침 없음</span>'}<span class="tt-grow"></span><span class="tt-sub">칸마다 쓰는 반 수</span></div>
      ${v.result ? grid(cells, (ls, d, p) => (!ls.length ? `<td data-rslot="${d},${p}" class="${sel(d, p)}"></td>` : ls.length > cap
        ? `<td data-rslot="${d},${p}" tabindex="0" class="tt-clash tt-over ${sel(d, p)}"><b>${ls.length}반 · ${cap}개뿐</b><span>${esc(ls.map((l) => `${subjectOf(l)} ${l.groups[0]}`).join(' · '))}</span></td>`
        : `<td data-rslot="${d},${p}" tabindex="0" class="${sel(d, p)}">${ls.map((l) => `<b>${esc(subjectOf(l))}</b><span>${esc([l.groups.length === 1 ? l.groups[0] : '', ...l.teachers.map(teacher)].filter(Boolean).join(' · '))}</span>`).join('')}</td>`)) : noResult}</div>
      ${v.result ? roomPanel() : ''}`;
    const again = () => mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh });
    $('tt-room').addEventListener('change', (e) => { state.room = e.target.value; state.roomSlot = null; again(); });
    app.querySelectorAll('[data-rslot]').forEach((n) => {
      const pick = () => { const [day, period] = n.dataset.rslot.split(',').map(Number); state.roomSlot = { day, period }; state.roomPick = null; again(); };
      n.addEventListener('click', pick);
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
    app.querySelectorAll('[data-rpick]').forEach((n) => n.addEventListener('click', () => { state.roomPick = n.dataset.rpick; again(); }));
    if (here.length) findTargets();
    return;

    // 피그마 164:11927 오른쪽 칸: 고른 칸에서 이 교실을 쓰는 반, 옮길 수업 하나와 옮길 수 있는 칸
    function roomPanel() {
      const level = { hard: '꼭 지킴', soft: '되도록', off: '끔' }[v.data.rules.strength?.rooms ?? 'hard'];
      if (!at) return `<aside class="tt-detail" id="tt-room-detail"><h2>${esc(state.room)}</h2><p class="tt-sub">칸을 누르면 그 시간에 쓰는 반과, 수업을 옮길 수 있는 칸을 보여 줘요.</p></aside>`;
      if (!here.some((l) => l.id === state.roomPick)) state.roomPick = here.at(-1)?.id ?? null;
      const picked = here.find((l) => l.id === state.roomPick);
      const who = (l) => [l.groups.length === 1 ? `${l.groups[0]}반` : `${l.groups[0].split('-')[0]}학년 이동반`, ...l.teachers.map(teacher)].filter(Boolean).join(' · ');
      return `<aside class="tt-detail" id="tt-room-detail"><div><h2>${DAYS[at.day]} ${at.period + 1}교시 · ${esc(state.room)}</h2><p class="tt-sub">조건: 특별실 (${level})</p></div>
        ${here.length > cap ? `<p class="tt-error">${esc(state.room)}은(는) ${cap}개인데 ${here.length}반이 같은 시간에 써요.</p>` : ''}
        <div><p class="tt-label">이 시간에 쓰는 반</p>${here.length ? here.map((l) => `<button type="button" class="tt-line ${l === picked ? 'on' : ''}" data-rpick="${esc(l.id)}" aria-pressed="${l === picked}"><b>${esc(subjectOf(l))}</b><span class="tt-sub">${esc(who(l))}</span></button>`).join('') : '<p class="tt-sub">이 시간에는 쓰는 반이 없어요.</p>'}</div>
        ${picked ? `<div><p class="tt-label">${esc(subjectOf(picked))}${picked.groups.length === 1 ? ' ' + esc(picked.groups[0]) : ''}을(를) 옮길 칸</p><div id="tt-room-targets" class="tt-targets"><p class="tt-sub">옮길 수 있는 칸을 찾고 있어요…</p></div></div>
        <button type="button" id="tt-room-move" class="${btn} tt-foot" disabled>옮길 칸을 골라 주세요</button>` : ''}</aside>`;
    }
    async function findTargets() {
      const r = v.result, list = $('tt-room-targets');
      if (!list) return;
      if (!r.inputKey || r.stale || r.hard.length) { list.innerHTML = '<p class="tt-sub">시간표를 다시 만들면 옮길 수 있어요.</p>'; return; }
      const from = { day: at.day, period: at.period, lesson: state.roomPick };
      const res = await window.gyojeom.timetableTask(path, 'targets', { term: v.term, at: r.at, from, teacher: null });
      if (!list.isConnected) return;
      if (res.error) { list.innerHTML = `<p class="tt-sub">${esc(res.error)}</p>`; return; }
      // 빈칸으로만 옮긴다 (맞바꾸기는 학급별 탭). 그 칸에 이 교실 자리가 남아 있어야 한다
      const used = (o) => Math.max(...Array.from({ length: res.len }, (_, i) => cells[o.period + i]?.[o.day]?.length ?? 0));
      const opts = res.options.filter((o) => !o.swap.length && used(o) < cap);
      if (!opts.length) { list.innerHTML = `<p class="tt-sub">이 교실 자리가 남은 빈 칸이 없어요. '학급별' 탭에서 다른 수업과 맞바꿀 수 있어요.</p>`; return; }
      list.innerHTML = opts.map((o, i) => `<label class="tt-target"><input type="radio" name="tt-room-to" value="${i}"><span class="tt-grow">${DAYS[o.day]} ${o.period + 1}교시${res.len > 1 ? `~${o.period + res.len}교시` : ''}</span><span class="tt-sub">${used(o) ? `${esc(state.room)} ${used(o)}/${cap}` : `${esc(state.room)} 빔`}</span></label>`).join('');
      const go = $('tt-room-move');
      list.querySelectorAll('input').forEach((n) => n.addEventListener('change', () => { const o = opts[Number(n.value)]; go.disabled = false; go.textContent = `${DAYS[o.day]} ${o.period + 1}교시로 옮기기`; }));
      go.onclick = async () => {
        const o = opts[Number(list.querySelector('input:checked').value)];
        go.disabled = true;
        const done = await window.gyojeom.timetableTask(path, 'move', { term: v.term, at: r.at, from, teacher: null, to: { day: o.day, period: o.period } });
        if (done.error) { list.insertAdjacentHTML('afterbegin', `<p class="tt-error">${esc(done.error)}</p>`); return; }
        state.roomSlot = { day: o.day, period: o.period };
        await refresh();
      };
    }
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
        ${row('tt-x-moving', '이동반 강의실표', '엑셀 · 학년마다 타임×반 표 + 분반·교사·시간·강의실 목록 · 나이스 입력용', '저장')}
      </div>${v.roomWarnings?.length ? `<div class="tt-warn" id="tt-room-warn"><b>이동반 강의실 확인</b>${v.roomWarnings.map((m) => `<p>${esc(m)}</p>`).join('')}</div>` : ''}
      <p id="tt-x-status" class="tt-sub" role="status"></p></div>`; // 이동반 강의실 (피그마 644:25263)
    const status = (res) => { if (res && !res.canceled) $('tt-x-status').textContent = res.error ?? `저장했어요: ${res.saved}`; };
    $('tt-x-class').onclick = async () => status(await window.gyojeom.timetableExtra(path, 'book', { term: v.term, kind: 'class' }));
    $('tt-x-room').onclick = async () => status(await window.gyojeom.timetableExtra(path, 'book', { term: v.term, kind: 'room' }));
    $('tt-x-moving').onclick = async () => status(await window.gyojeom.timetableExtra(path, 'book', { term: v.term, kind: 'moving' }));
    $('tt-x-teacher').onclick = async () => status(await window.gyojeom.timetableTask(path, 'export', { term: v.term }));
    $('tt-x-student').onclick = () => { location.hash = '#/timetable/print/student'; };
    return;
  }


}

// 시간표 화면 (S68~S72, 피그마 '시간표' 묶음): 교과 담당·담임 / 교사·시수 / 조건 / 학급별 / 교사별.
// 계산·저장·검사는 lib/timetable-task.js가 하고, 여기는 보여 주고 고친 값을 보내기만 한다.
const CATS = ['국어', '수학', '영어', '사회(역사/도덕 포함)', '과학', '체육', '예술', '교양', '제2외국어/한문', '기술·가정/정보'];
const SHORT = { '사회(역사/도덕 포함)': '사회', '제2외국어/한문': '제2외국어' };
const DAYS = '월화수목금';
const FIXED_KINDS = ['창체', '동아리', '자율'];
const state = { term: 1, pick: '담임', teacher: null, cls: null, who: null, filter: 'all', adding: false };
let v = null;

export async function openTimetable({ app, path, esc, btn, btnGhost, workHeader }, hash) {
  if (!document.getElementById('timetable-styles')) {
    document.head.append(Object.assign(document.createElement('link'), { id: 'timetable-styles', rel: 'stylesheet', href: 'timetable.css' }));
  }
  const $ = (id) => document.getElementById(id);
  const short = (c) => SHORT[c] ?? c;
  const catOf = (s) => s.category || s.dept || '기타';
  const takes = () => v.data.terms[state.term].takes;
  const teacher = (id) => v.data.teachers.find((t) => t.id === id);
  const loadOf = (id) => v.load.find((x) => x.id === id);
  const lessonsOf = (id) => v.lessons.filter((l) => l.teachers.includes(id));
  const classes = () => v.grades.flatMap((g) => g.classes);
  const subjectName = (l) => (l.groups.length === 1 ? l.name.replace(` ${l.groups[0]}`, '') : l.name.replace(/^\d학년 /, ''));
  const loadText = (l) => `${l.hours} / ${l.standard ?? '—'}`;
  const loadClass = (l) => (l.standard == null ? '' : l.over > 0 ? 'over' : l.over === 0 ? 'full' : '');
  const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  async function call(action, payload = {}) {
    const res = await window.gyojeom.timetableTask(path, action, { term: state.term, ...payload });
    if (location.hash !== hash || res.canceled) return null;
    if (res.error) {
      if (v) { draw(); $('tt-error').textContent = res.error; $('tt-error').hidden = false; }
      else app.innerHTML = `<section>${workHeader('시간표')}<p id="tt-error" class="tt-error" role="alert">${esc(res.error)}</p></section>`;
      return null;
    }
    v = res;
    return res;
  }
  const save = async (patch) => { if (await call('save', { patch })) draw(); };
  const saveTeacher = (id, fn) => save({ teachers: v.data.teachers.map((t) => (t.id === id ? fn({ ...t }) : t)) });

  if (!(await call('get'))) return;
  draw();

  function draw() {
    if (hash.startsWith('#/timetable/print')) { import('./timetable-print.mjs').then((m) => m.drawPrint({ app, path, esc, btn, btnGhost, v, state, hash })); return; }
    const extra = ['#/timetable/student', '#/timetable/rooms', '#/timetable/export'].includes(hash);
    const action = `<select id="tt-term" class="tt-select" aria-label="학기">${[1, 2].map((t) => `<option value="${t}" ${t === state.term ? 'selected' : ''}>${v.year}학년도 ${t}학기</option>`).join('')}</select>
      <button type="button" id="tt-solve" class="${btn}">시간표 만들기</button>`;
    const body = extra ? '<div class="tt-main"></div>' : hash === '#/timetable/teachers' ? teachersTab() : hash === '#/timetable/rules' ? rulesTab()
      : hash === '#/timetable/classes' ? gridTab('class') : hash === '#/timetable/teacher' ? gridTab('teacher') : subjectsTab();
    app.innerHTML = `<section class="gyo-full">${workHeader('시간표', { action })}
      <p id="tt-error" class="tt-error" role="alert" hidden></p><div class="tt-body">${body}</div></section>`;
    $('tt-term').onchange = async (e) => { state.term = Number(e.target.value); if (await call('get')) draw(); };
    $('tt-solve').onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = '짜는 중…';
      if (await call('solve')) { if (location.hash === '#/timetable/classes') draw(); else location.hash = '#/timetable/classes'; }
    };
    bind();
    // 학생별·교실별·내보내기는 src/timetable-extra.mjs (S75~S77)
    if (extra) import('./timetable-extra.mjs').then((m) => m.mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh: async () => { if (await call('get')) draw(); } }));
  }

  // ---------- 교과 담당 · 담임 (S68) ----------
  function remain(s) { return s.sections.length - Object.values(takes()[s.key] ?? {}).reduce((a, b) => a + b, 0); }
  function ownLessons(cls, id) { return v.lessons.filter((l) => l.groups.length === 1 && l.groups[0] === cls && l.teachers.includes(id)); }
  function subjectsTab() {
    if (!v.subjects.length) return `<div class="tt-main"><p class="tt-sub">시간표에 넣을 과목이 없어요. 편제표를 넣고, 학년마다 분반을 먼저 만들어 주세요.</p>${problems(v.problems)}</div>`;
    const found = [...new Set(v.subjects.map(catOf))];
    const cats = [...CATS.filter((c) => found.includes(c)), ...found.filter((c) => !CATS.includes(c))];
    if (state.pick !== '담임' && !cats.includes(state.pick)) state.pick = '담임';
    const homeIssues = classes().filter((c) => v.data.homerooms[c] && !ownLessons(c, v.data.homerooms[c]).length).length;
    const item = (key, label, n, tone) => `<button type="button" class="tt-item ${state.pick === key ? 'on' : ''}" data-pick="${esc(key)}">${esc(label)}${n ? `<span class="n ${tone}">${n}</span>` : ''}</button>`;
    const left = `<nav class="tt-side" aria-label="교과">${item('담임', '담임', homeIssues, 'tt-bad')}<p class="tt-head">교과</p>
      ${cats.map((c) => {
        const subs = v.subjects.filter((s) => catOf(s) === c);
        const n = subs.reduce((a, s) => a + Math.max(0, remain(s)), 0);
        const none = !v.data.teachers.some((t) => t.category === c);
        return item(c, short(c), n, none ? 'tt-bad' : 'tt-warn');
      }).join('')}</nav>`;
    return left + (state.pick === '담임' ? homeroomMain() : categoryMain(state.pick, cats));
  }
  function homeroomMain() {
    const list = classes();
    const opts = (cls) => `<option value="">정하지 않음</option>${v.data.teachers.map((t) => `<option value="${esc(t.id)}" ${v.data.homerooms[cls] === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}`;
    return `<div class="tt-main"><div class="tt-top"><div><h2>담임</h2><p class="tt-sub">${v.grades.map((g) => `${g.grade}학년 ${g.classes.length}학급`).join(' · ')}</p></div></div>
      ${v.data.teachers.length ? '' : '<p class="tt-sub">교과를 골라 교사를 먼저 더해 주세요.</p>'}
      <table class="tt-table" id="tt-homerooms"><thead><tr><th style="width:64px">반</th><th style="width:200px">담임 교사</th><th>이 반 수업</th></tr></thead><tbody>
      ${list.map((cls) => {
        const id = v.data.homerooms[cls];
        const own = id ? ownLessons(cls, id) : [];
        const text = !id ? '' : own.length ? `<span class="tt-sub">${own.map((l) => `${esc(subjectName(l))} ${l.hours}시간`).join(' · ')}</span>` : '<span class="tt-bad">맡은 수업이 없어요</span>';
        return `<tr><td><b>${cls}</b></td><td><select class="tt-select tt-plain" data-home="${cls}" aria-label="${cls} 담임">${opts(cls)}</select></td><td>${text}</td></tr>`;
      }).join('')}</tbody></table>
      ${problems(v.problems.filter((p) => p.includes('담임')))}
      <div class="tt-foot"><button type="button" class="${btnGhost}" data-pick-next="${esc(CATS.find((c) => v.subjects.some((s) => catOf(s) === c)) ?? '')}">다음: 교과 담당</button></div></div>`;
  }
  function categoryMain(cat, cats) {
    const subs = v.subjects.filter((s) => catOf(s) === cat).sort((a, b) => a.grade - b.grade);
    const ts = v.data.teachers.filter((t) => t.category === cat);
    const total = subs.reduce((a, s) => a + s.sections.length, 0);
    const left = subs.reduce((a, s) => a + Math.max(0, remain(s)), 0);
    const depts = [...new Set(subs.map((s) => s.dept).filter(Boolean))];
    const next = cats[cats.indexOf(cat) + 1];
    const form = state.adding ? `<div class="tt-row" id="tt-add-form"><input id="tt-new-name" class="tt-input" placeholder="이름 (예: 수학 이○○)" aria-label="교사 이름">
      <input id="tt-new-standard" class="tt-input" style="width:96px" inputmode="numeric" placeholder="기준 시수" aria-label="기준 시수">
      ${depts.length > 1 ? `<select id="tt-new-dept" class="tt-select" aria-label="담당교과">${depts.map((d) => `<option>${esc(d)}</option>`).join('')}</select>` : ''}
      <button type="button" id="tt-new-ok" class="${btnGhost}">더하기</button><button type="button" id="tt-new-cancel" class="${btnGhost}">취소</button></div>` : '';
    const mine = (p) => (subs.some((s) => p.includes(s.name)) || ts.some((t) => p.includes(t.name))) && !p.includes('맡을 교사가 없어요');
    return `<div class="tt-main"><div class="tt-top"><div class="tt-grow"><h2>${esc(short(cat))}</h2><p class="tt-sub">분반 ${total}개 · 남은 분반 ${left}개</p></div>
      <button type="button" id="tt-add" class="${btnGhost}">교사 더하기</button></div>${form}
      <table class="tt-table" id="tt-takes"><thead><tr><th>과목</th>${ts.map((t) => `<th class="c">${esc(t.name.replace(cat, '').trim() || t.name)}</th>`).join('')}<th class="c" style="width:56px">남음</th></tr></thead><tbody>
      ${subs.map((s) => {
        const r = remain(s);
        return `<tr><td><b>${esc(s.name)}</b> <span class="tt-sub">${s.grade}학년 · ${s.sections.length}반</span></td>
          ${ts.map((t) => `<td class="c"><input class="tt-num" data-take="${esc(s.key)}" data-t="${esc(t.id)}" inputmode="numeric" placeholder=" " aria-label="${esc(s.name)} ${esc(t.name)} 분반 수" value="${takes()[s.key]?.[t.id] || ''}"></td>`).join('')}
          <td class="c ${r > 0 ? 'tt-warn' : r < 0 ? 'tt-bad' : ''}">${r || ''}</td></tr>`;
      }).join('')}
      <tr><td class="tt-sub">주 시수 / 기준</td>${ts.map((t) => { const l = loadOf(t.id); return `<td class="c ${l.over > 0 ? 'tt-bad' : ''}">${loadText(l)}</td>`; }).join('')}<td></td></tr></tbody></table>
      ${ts.length ? '' : '<p class="tt-sub">이 교과 교사가 아직 없어요. \'교사 더하기\'로 넣어 주세요.</p>'}
      ${problems(v.problems.filter(mine))}
      ${next ? `<div class="tt-foot"><button type="button" class="${btnGhost}" data-pick-next="${esc(next)}">다음: ${esc(short(next))}</button></div>` : ''}</div>`;
  }
  function problems(list) { return list.length ? `<div class="tt-problems" id="tt-problems">${list.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''; }

  // ---------- 교사·시수 + 교사 조건 (S69) ----------
  function teachersTab() {
    const all = v.data.teachers;
    if (!all.length) return `<div class="tt-main"><p class="tt-sub">교사가 아직 없어요. '교과 담당' 탭에서 교과마다 교사를 더해 주세요.</p></div>`;
    if (!teacher(state.teacher)) state.teacher = all[0].id;
    const over = all.filter((t) => loadOf(t.id).over > 0), none = all.filter((t) => !lessonsOf(t.id).length);
    const shown = state.filter === 'over' ? over : state.filter === 'none' ? none : all;
    const chip = (key, label, n) => `<button type="button" class="tt-filter ${state.filter === key ? 'on' : ''}" data-filter="${key}">${label}<span>${n}</span></button>`;
    const list = `<div class="tt-main"><div class="tt-filters"><input id="tt-find" class="tt-input" placeholder="교사 찾기" aria-label="교사 찾기">${chip('all', '전체', all.length)}${chip('over', '시수 넘음', over.length)}${chip('none', '분반 없음', none.length)}</div>
      <table class="tt-table" id="tt-teachers"><thead><tr><th style="width:120px">교사</th><th>담당 분반</th><th style="width:110px">주 시수</th></tr></thead><tbody>
      ${shown.map((t) => {
        const l = loadOf(t.id), ls = lessonsOf(t.id);
        const pct = l.standard ? Math.min(100, Math.round((l.hours / l.standard) * 100)) : 0;
        return `<tr data-teacher="${esc(t.id)}" class="${t.id === state.teacher ? 'on' : ''}"><td><b>${esc(t.name)}</b></td>
          <td><div class="tt-ellipsis ${ls.length ? '' : 'tt-sub'}">${ls.length ? esc(ls.map((x) => x.name).join(' · ')) : '담당 분반이 없어요'}</div></td>
          <td><span class="${l.over > 0 ? 'tt-bad' : ''}">${loadText(l)}</span><div class="tt-bar ${loadClass(l)}"><i style="width:${pct}%"></i></div></td></tr>`;
      }).join('')}</tbody></table></div>`;
    return list + detail(teacher(state.teacher));
  }
  function detail(t) {
    const l = loadOf(t.id);
    const off = new Set(t.offDays ?? []);
    const care = t.childcare ? (t.childcare.at === 'start' ? 1 : 2) : 0;
    const seg = (name, labels, on) => `<div class="tt-seg" role="group">${labels.map((x, i) => `<button type="button" data-${name}="${i}" class="${i === on ? 'on' : ''}">${x}</button>`).join('')}</div>`;
    const chips = (kind) => (t[kind] ?? []).map((x, i) => `<button type="button" class="tt-chip" data-unslot="${kind}" data-i="${i}" title="누르면 빼요">${DAYS[x.day]} ${x.period + 1}교시</button>`).join('');
    const adder = (kind) => `<select class="tt-select" id="tt-${kind}-day" aria-label="요일">${[...DAYS].map((d, i) => `<option value="${i}">${d}</option>`).join('')}</select>
      <select class="tt-select" id="tt-${kind}-period" aria-label="교시">${Array.from({ length: Math.max(...v.periods) }, (_, i) => i).map((i) => `<option value="${i}">${i + 1}교시</option>`).join('')}</select>
      <button type="button" class="${btnGhost}" data-addslot="${kind}">+</button>`;
    return `<aside class="tt-detail" id="tt-detail"><div><h2>${esc(t.name)}</h2><p class="tt-sub">주 ${l.hours}시간 · 기준 ${l.standard ?? '—'}시간</p></div>
      ${l.over > 0 ? `<p class="tt-error">기준보다 ${l.over}시간 많아요.</p>` : ''}
      <div><p class="tt-label">기준 시수</p><input id="tt-standard" class="tt-input" style="width:96px" inputmode="numeric" value="${t.standard ?? ''}" aria-label="기준 시수"></div>
      <div><p class="tt-label">오는 요일</p><div class="tt-days">${[...DAYS].map((d, i) => `<button type="button" data-day="${i}" class="${off.has(i) ? '' : 'on'}" aria-pressed="${!off.has(i)}">${d}</button>`).join('')}</div></div>
      <div><p class="tt-label">육아시간</p><div class="tt-row">${seg('care', ['안 씀', '아침', '끝'], care)}
        ${care ? `<select id="tt-care-hours" class="tt-select" aria-label="육아시간 시간">${[1, 2].map((h) => `<option value="${h}" ${t.childcare.hours === h ? 'selected' : ''}>하루 ${h}시간</option>`).join('')}</select>` : ''}</div></div>
      <div><p class="tt-label">안 되는 시간 (꼭)</p><div class="tt-chips">${chips('off')}${adder('off')}</div></div>
      <div><p class="tt-label">원하지 않는 시간 (되도록)</p><div class="tt-chips">${chips('avoid')}${adder('avoid')}</div></div>
      <div><p class="tt-label">빈 시간</p>${seg('gaps', ['상관없음', '붙여서', '흩어서'], t.gaps === 'pack' ? 1 : t.gaps === 'spread' ? 2 : 0)}</div>
      <div class="tt-foot"><button type="button" id="tt-remove" class="${btnGhost}">교사 지우기</button></div></aside>`;
  }

  // ---------- 조건 (S70) ----------
  function rulesTab() {
    const d = v.data, P = Math.max(...d.periods);
    const at = (day, period) => d.fixed.find((f) => f.day === day && f.period === period);
    const fixedSubs = v.subjects.filter((s) => s.fixed);
    const rooms = Object.entries(d.rooms);
    const numSel = (id, value, from, to, none) => `<select id="${id}" class="tt-select">${none ? `<option value="">${none}</option>` : ''}${Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => `<option value="${n}" ${value === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    return `<div class="tt-main" id="tt-rules">
      <p class="tt-sub">교사 겹침 없음 · 학급 겹침 없음 · 선택 그룹은 같은 시간에 — 이 셋은 항상 지켜요. 학년별 동아리·창체·공강 칸은 편제표 '타임 추천'에서 정한 것을 써요.</p>
      <div class="tt-section"><h3>요일별 교시</h3><div class="tt-row">${[...DAYS].map((day, i) => `<label class="tt-row">${day} ${numSel('tt-periods-' + i, d.periods[i], 4, 10)}</label>`).join('')}</div></div>
      <div class="tt-section"><h3>전교 공통 시간</h3><p class="tt-sub">모든 반이 같이 쓰는 칸이에요. 여기에는 수업을 넣지 않아요. 칸을 누르면 창체 → 동아리 → 자율 → 빈 칸으로 바뀌어요.</p>
        <table class="tt-cells" id="tt-fixed"><thead><tr><th></th>${[...DAYS].map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>
        ${Array.from({ length: P }, (_, p) => `<tr><th>${p + 1}</th>${[...DAYS].map((_, day) => { const f = at(day, p); return p < d.periods[day] ? `<td data-fix="${day},${p}" class="${f ? 'on' : ''}">${f ? esc(f.name) : ''}</td>` : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="tt-section"><h3>특별실</h3><p class="tt-sub">같은 시간에 교실 수보다 많이 쓰지 않아요.</p>
        ${rooms.map(([n, c]) => `<div class="tt-row"><b style="width:120px">${esc(n)}</b>${numSel('tt-room-' + esc(n), c, 1, 20)}<button type="button" class="${btnGhost}" data-unroom="${esc(n)}">지우기</button></div>`).join('')}
        <div class="tt-row"><input id="tt-room-name" class="tt-input" placeholder="교실 이름 (예: 과학실)" aria-label="특별실 이름"><input id="tt-room-count" class="tt-input" style="width:64px" value="1" inputmode="numeric" aria-label="특별실 수"><button type="button" id="tt-room-add" class="${btnGhost}">특별실 더하기</button></div></div>
      <div class="tt-section"><h3>과목별 조건</h3>
        ${fixedSubs.length ? `<table class="tt-table" id="tt-subject-rules"><thead><tr><th>과목</th><th class="c">2시간 이어서</th><th>특별실</th></tr></thead><tbody>
        ${fixedSubs.map((s) => `<tr><td><b>${esc(s.name)}</b> <span class="tt-sub">${s.grade}학년</span></td><td class="c"><input type="checkbox" data-double="${esc(s.key)}" ${d.doubles.includes(s.key) ? 'checked' : ''} aria-label="${esc(s.name)} 2시간 이어서"></td>
          <td><select class="tt-select" data-roomof="${esc(s.key)}" aria-label="${esc(s.name)} 특별실"><option value="">교실</option>${rooms.map(([n]) => `<option ${d.roomOf[s.key] === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : '<p class="tt-sub">학교 지정 과목이 없어요.</p>'}</div>
      <div class="tt-section"><h3>교사 하루 수업 (되도록)</h3><div class="tt-row"><label class="tt-row">하루 최대 ${numSel('tt-max-day', d.rules.maxPerDay, 3, 8, '정하지 않음')}</label><label class="tt-row">연속 최대 ${numSel('tt-max-run', d.rules.maxRun, 2, 5, '정하지 않음')}</label></div></div>
      <div class="tt-section"><h3>담임 반 수업은 1교시에</h3><p class="tt-sub">켜면 담임이 자기 반 수업을 되도록 1교시에 해요.</p>
        <div class="tt-seg" role="group"><button type="button" data-first="0" class="${d.rules.homeroomFirst ? '' : 'on'}">끔</button><button type="button" data-first="1" class="${d.rules.homeroomFirst ? 'on' : ''}">되도록</button></div></div></div>`;
  }

  // ---------- 학급별 · 교사별 (S71·S72) ----------
  function gridTab(kind) {
    const r = v.result;
    const list = kind === 'class' ? classes() : v.data.teachers.map((t) => t.id);
    const key = kind === 'class' ? 'cls' : 'who';
    if (!list.includes(state[key])) state[key] = list[0] ?? null;
    const label = (x) => (kind === 'class' ? `${x}반` : teacher(x).name);
    const pick = list.length ? `<select id="tt-pick" class="tt-select" aria-label="${kind === 'class' ? '학급' : '교사'}">${list.map((x) => `<option value="${esc(x)}" ${x === state[key] ? 'selected' : ''}>${esc(label(x))}</option>`).join('')}</select>` : '';
    const exportBtn = `<a href="#/timetable/print${kind === 'teacher' ? '/teacher' : ''}" id="tt-print" class="${btnGhost}">인쇄</a><a href="#/timetable/export" id="tt-to-export" class="${btnGhost}">내보내기</a>` +
      (kind === 'teacher' ? `<button type="button" id="tt-export" class="${btnGhost}">교사 시간표 엑셀 저장</button>` : '');
    if (!r) return `<div class="tt-main"><div class="tt-top">${pick}<span class="tt-grow"></span>${exportBtn}</div><p class="tt-sub" id="tt-empty">위의 '시간표 만들기'를 누르면 조건을 지키며 시간표를 짜요.</p></div>`;
    const byId = new Map(v.lessons.map((l) => [l.id, l]));
    const P = Math.max(...v.periods);
    const cells = Array.from({ length: P }, () => Array.from({ length: 5 }, () => []));
    for (const x of r.placed) {
      const l = byId.get(x.lesson);
      if (!l || !(kind === 'class' ? l.groups.includes(state.cls) : l.teachers.includes(state.who))) continue;
      cells[x.period]?.[x.day]?.push(l);
    }
    const fixedAt = (d, p) => v.fixed.find((f) => f.day === d && f.period === p && (kind === 'teacher' || !f.groups || f.groups.includes(state.cls)));
    const cell = (d, p) => {
      if (p >= v.periods[d]) return '<td class="tt-fixed"></td>';
      const ls = cells[p][d];
      if (!ls.length) { const f = fixedAt(d, p); return f && kind === 'class' ? `<td class="tt-fixed">${esc(f.name)}</td>` : '<td></td>'; }
      const mobile = ls.some((l) => l.groups.length > 1);
      const text = ls.map((l) => {
        const second = kind === 'class' ? l.teachers.map((id) => teacher(id)?.name ?? '').join(', ') : l.groups.length === 1 ? l.groups[0] : `${l.groups[0].split('-')[0]}학년 이동반`;
        return `<b>${esc(subjectName(l))}</b>${second && l.groups.length === 1 ? `<span>${esc(second)}</span>` : kind === 'teacher' ? `<span>${esc(second)}</span>` : ''}`;
      }).join('');
      return `<td class="${mobile ? 'tt-mobile' : ''} ${ls.length > 1 ? 'tt-clash' : ''}">${text}</td>`;
    };
    const status = r.stale ? '<p class="tt-warn">시간표를 만든 뒤 자료가 바뀌었어요. 다시 만들어 주세요.</p>' : '';
    return `<div class="tt-main"><div class="tt-top">${pick}<span class="tt-sub">${r.hard.length ? `<span class="tt-bad">지키지 못한 곳 ${r.hard.length}</span>` : '꼭 지킬 조건을 모두 지켰어요'} · 되도록 조건 ${r.soft.length}곳</span><span class="tt-grow"></span>${exportBtn}</div>${status}
      <table class="tt-grid" id="tt-grid"><thead><tr><th></th>${[...DAYS].map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>
      ${Array.from({ length: P }, (_, p) => `<tr><th>${p + 1}</th>${[0, 1, 2, 3, 4].map((d) => cell(d, p)).join('')}</tr>`).join('')}</tbody></table>
      ${r.hard.length ? problems(r.hard) : ''}
      ${r.soft.length ? `<details class="tt-sub"><summary>되도록 조건을 못 지킨 곳 ${r.soft.length}곳</summary>${r.soft.map((m) => `<p>${esc(m)}</p>`).join('')}</details>` : ''}</div>`;
  }

  // ---------- 이벤트 ----------
  function bind() {
    const all = (sel, fn, ev = 'click') => app.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, () => fn(n)));
    all('[data-pick]', (n) => { state.pick = n.dataset.pick; state.adding = false; draw(); });
    all('[data-pick-next]', (n) => { if (n.dataset.pickNext) { state.pick = n.dataset.pickNext; draw(); } });
    all('[data-home]', (n) => save({ homerooms: { ...v.data.homerooms, [n.dataset.home]: n.value || null } }), 'change');
    all('[data-take]', (n) => {
      const value = n.value.trim() === '' ? 0 : Number(n.value);
      const t = { ...takes() }, row = { ...(t[n.dataset.take] ?? {}) };
      if (value) row[n.dataset.t] = value; else delete row[n.dataset.t];
      t[n.dataset.take] = row;
      save({ takes: t });
    }, 'change');
    $('tt-add')?.addEventListener('click', () => { state.adding = true; draw(); $('tt-new-name')?.focus(); });
    $('tt-new-cancel')?.addEventListener('click', () => { state.adding = false; draw(); });
    $('tt-new-ok')?.addEventListener('click', () => {
      const name = $('tt-new-name').value.trim(), std = $('tt-new-standard').value.trim();
      const depts = [...new Set(v.subjects.filter((s) => catOf(s) === state.pick).map((s) => s.dept).filter(Boolean))];
      const dept = $('tt-new-dept')?.value ?? (depts.length === 1 ? depts[0] : undefined);
      state.adding = false;
      save({ teachers: [...v.data.teachers, { id: newId(), name, category: state.pick, ...(dept ? { dept } : {}), standard: std === '' ? null : Number(std) }] });
    });
    // 교사·시수
    all('[data-filter]', (n) => { state.filter = n.dataset.filter; draw(); });
    all('[data-teacher]', (n) => { state.teacher = n.dataset.teacher; draw(); });
    $('tt-find')?.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      app.querySelectorAll('#tt-teachers tbody tr').forEach((tr) => { tr.hidden = q !== '' && !tr.textContent.includes(q); });
    });
    const id = state.teacher;
    $('tt-standard')?.addEventListener('change', (e) => saveTeacher(id, (t) => ({ ...t, standard: e.target.value.trim() === '' ? null : Number(e.target.value) })));
    all('[data-day]', (n) => saveTeacher(id, (t) => {
      const d = Number(n.dataset.day), off = new Set(t.offDays ?? []);
      if (off.has(d)) off.delete(d); else off.add(d);
      return { ...t, offDays: [...off].sort() };
    }));
    all('[data-care]', (n) => saveTeacher(id, (t) => ({ ...t, childcare: n.dataset.care === '0' ? null : { hours: t.childcare?.hours ?? 2, at: n.dataset.care === '1' ? 'start' : 'end' } })));
    $('tt-care-hours')?.addEventListener('change', (e) => saveTeacher(id, (t) => ({ ...t, childcare: { ...t.childcare, hours: Number(e.target.value) } })));
    all('[data-gaps]', (n) => saveTeacher(id, (t) => ({ ...t, gaps: [null, 'pack', 'spread'][Number(n.dataset.gaps)] })));
    all('[data-addslot]', (n) => {
      const kind = n.dataset.addslot, slot = { day: Number($(`tt-${kind}-day`).value), period: Number($(`tt-${kind}-period`).value) };
      saveTeacher(id, (t) => ({ ...t, [kind]: [...(t[kind] ?? []).filter((x) => x.day !== slot.day || x.period !== slot.period), slot] }));
    });
    all('[data-unslot]', (n) => saveTeacher(id, (t) => ({ ...t, [n.dataset.unslot]: t[n.dataset.unslot].filter((_, i) => i !== Number(n.dataset.i)) })));
    $('tt-remove')?.addEventListener('click', () => {
      const t = teacher(id);
      if (!confirm(`${t.name} 교사를 지울까요? 맡은 분반과 담임 자리도 비워져요.`)) return;
      const tk = Object.fromEntries(Object.entries(takes()).map(([k, m]) => [k, Object.fromEntries(Object.entries(m).filter(([x]) => x !== id))]));
      state.teacher = null;
      save({ teachers: v.data.teachers.filter((x) => x.id !== id), takes: tk });
    });
    // 조건
    for (let i = 0; i < 5; i++) $('tt-periods-' + i)?.addEventListener('change', () => save({ periods: [0, 1, 2, 3, 4].map((d) => Number($('tt-periods-' + d).value)) }));
    all('[data-fix]', (n) => {
      const [day, period] = n.dataset.fix.split(',').map(Number);
      const now = v.data.fixed.find((f) => f.day === day && f.period === period);
      const next = FIXED_KINDS[now ? FIXED_KINDS.indexOf(now.name) + 1 : 0];
      const rest = v.data.fixed.filter((f) => f !== now);
      save({ fixed: next ? [...rest, { day, period, name: next }] : rest });
    });
    $('tt-room-add')?.addEventListener('click', () => save({ rooms: { ...v.data.rooms, [$('tt-room-name').value.trim()]: Number($('tt-room-count').value) } }));
    all('[data-unroom]', (n) => {
      const rooms = { ...v.data.rooms }; delete rooms[n.dataset.unroom];
      const roomOf = Object.fromEntries(Object.entries(v.data.roomOf).filter(([, r]) => r !== n.dataset.unroom));
      save({ rooms, roomOf });
    });
    app.querySelectorAll('[id^="tt-room-"]').forEach((n) => {
      if (n.tagName === 'SELECT') n.addEventListener('change', () => save({ rooms: { ...v.data.rooms, [n.id.slice('tt-room-'.length)]: Number(n.value) } }));
    });
    all('[data-double]', (n) => save({ doubles: n.checked ? [...v.data.doubles, n.dataset.double] : v.data.doubles.filter((k) => k !== n.dataset.double) }), 'change');
    all('[data-roomof]', (n) => save({ roomOf: { ...v.data.roomOf, [n.dataset.roomof]: n.value || null } }), 'change');
    const rule = (k, el) => save({ rules: { ...v.data.rules, [k]: el.value === '' ? null : Number(el.value) } });
    $('tt-max-day')?.addEventListener('change', (e) => rule('maxPerDay', e.target));
    $('tt-max-run')?.addEventListener('change', (e) => rule('maxRun', e.target));
    all('[data-first]', (n) => save({ rules: { ...v.data.rules, homeroomFirst: n.dataset.first === '1' } }));
    // 학급별·교사별
    $('tt-pick')?.addEventListener('change', (e) => { state[hash === '#/timetable/classes' ? 'cls' : 'who'] = e.target.value; draw(); });
    $('tt-export')?.addEventListener('click', async () => {
      const res = await call('export');
      if (res) { draw(); $('tt-error').hidden = false; $('tt-error').className = 'tt-sub'; $('tt-error').textContent = `저장했어요: ${res.saved}`; }
    });
  }
}

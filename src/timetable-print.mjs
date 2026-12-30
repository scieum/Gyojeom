// 시간표 인쇄 (S73, 피그마 /timetable/print 학급·교사·전체 교사). 종이 모양을 그리고 PDF로 저장한다.
// 이동반(타임) 칸에는 타임 이름만 적는다 — 과목 목록은 적지 않는다 (사용자 2026-12-28, decisions 34).
const DAYS = '월화수목금';
const KINDS = [['#/timetable/print', '학급별', 'class'], ['#/timetable/print/teacher', '교사별', 'teacher'], ['#/timetable/print/all', '전체 교사', 'all'], ['#/timetable/print/student', '학생별', 'student']];

export async function drawPrint({ app, path, esc, btn, btnGhost, v, state, hash }) {
  const kind = (KINDS.find(([h]) => h === hash) ?? KINDS[0])[2];
  const school = (await window.gyojeom.getSchool())?.school?.name ?? '';
  const extra = kind === 'student' ? await import('./timetable-extra.mjs') : null;
  const kids = extra ? await extra.loadStudents(path, v.term) : [];
  if (location.hash !== hash) return;
  const r = v.result;
  const teacher = (id) => v.data.teachers.find((t) => t.id === id);
  const load = (id) => v.load.find((x) => x.id === id);
  const classes = v.grades.flatMap((g) => g.classes);
  const byId = new Map(v.lessons.map((l) => [l.id, l]));
  const P = Math.max(...v.periods);
  const mobile = (l) => !!l.sections || l.groups.length > 1;
  const block = (l) => l.name.replace(/^\d+학년 /, '');
  const subject = (l) => (mobile(l) ? block(l) : l.name.replace(` ${l.groups[0]}`, ''));
  const head = `${school} ${v.year}학년도 ${v.term}학기`;
  const list = kind === 'class' ? classes : kind === 'student' ? kids.map((s) => s.no) : v.data.teachers.map((t) => t.id);
  const key = kind === 'class' ? 'cls' : kind === 'student' ? 'stu' : 'who';
  if (kind !== 'all' && !list.includes(state[key])) state[key] = list[0] ?? null;
  const all = state.printAll?.[kind] ?? false;

  // 한 학급·한 교사의 칸: [[수업…]] (교시 × 요일)
  function cellsOf(match) {
    const cells = Array.from({ length: P }, () => Array.from({ length: 5 }, () => []));
    for (const x of r?.placed ?? []) { const l = byId.get(x.lesson); if (l && match(l)) cells[x.period]?.[x.day]?.push(l); }
    return cells;
  }
  function grid(cells, cell) {
    return `<table class="tt-print-grid"><thead><tr><th></th>${[...DAYS].map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>
      ${Array.from({ length: P }, (_, p) => `<tr><th>${p + 1}</th>${[0, 1, 2, 3, 4].map((d) => (p >= v.periods[d] ? '<td class="tt-off"></td>' : cell(cells[p][d], d, p))).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function classPaper(cls) {
    const home = teacher(v.data.homerooms[cls]);
    const cells = cellsOf((l) => l.groups.includes(cls));
    const blocks = [...new Set(cells.flat(2).filter(mobile).map(block))].sort();
    const body = grid(cells, (ls, d, p) => {
      if (!ls.length) { const f = v.fixed.find((x) => x.day === d && x.period === p && (!x.groups || x.groups.includes(cls))); return f ? `<td><b>${esc(f.name)}</b>${f.name === '창체' && home ? '<span>담임</span>' : ''}</td>` : '<td></td>'; }
      const l = ls[0];
      return mobile(l) ? `<td class="tt-on"><b>${esc(block(l))}</b></td>` : `<td><b>${esc(subject(l))}</b><span>${esc(l.teachers.map((id) => teacher(id)?.name ?? '').join(', '))}</span></td>`;
    });
    const [g, n] = cls.split('-');
    return paper(`${head} · ${g}학년 ${n}반`, home ? `담임 ${home.name}` : '', body, blocks.length ? `${blocks.join('·')}은 이동반이에요. 과목과 교실은 학생별 시간표에 나와요.` : '');
  }
  function awayLabel(id,d,p){
    const x=v.away[id]?.find(x=>x.day===d&&x.period===p);
    return x?(x.kind==='teach'?'출강':'이동'):'';
  }
  function teacherPaper(id) {
    const t = teacher(id), l0 = load(id);
    const cells = cellsOf((l) => l.teachers.includes(id));
    const body = grid(cells, (ls,d,p) => {
      if (!ls.length) return '<td>'+awayLabel(id,d,p)+'</td>';
      const l = ls[0], sec = l.sections?.find((x) => x.teacher === id);
      if (mobile(l)) return `<td class="tt-on"><b>${esc(sec?.name ?? block(l))}</b><span>${esc(l.groups[0].split('-')[0])}학년 이동반</span></td>`;
      return `<td><b>${esc(subject(l))}</b><span>${esc(l.groups[0])}반</span></td>`;
    });
    const moving = [...new Set(cells.flat(2).filter(mobile).map((l) => `${l.sections?.find((x) => x.teacher === id)?.name ?? block(l)}은 ${l.groups[0].split('-')[0]}학년`))];
    return paper(`${head} · ${t.name}`, `주 ${l0.total??l0.hours}시간${l0.standard == null ? '' : ` · 기준 ${l0.standard}시간`}`, body, moving.length ? `${moving.join(', ')} 이동반이에요.` : '');
  }
  function allPaper() {
    const cols = v.periods.flatMap((n, d) => Array.from({ length: n }, (_, p) => [d, p]));
    // 교과 순은 편제표 교과 차례(국어·수학·영어·사회·과학…), 같은 교과 안에서는 넣은 차례
    const rank = (t) => { const i = ['국어', '수학', '영어', '사회', '과학', '체육', '예술', '교양', '제2외국어', '기술'].findIndex((o) => (t.category ?? '').startsWith(o)); return i < 0 ? 99 : i; };
    const sorted = [...v.data.teachers].sort((a, b) => (state.printSort === 'name' ? a.name.localeCompare(b.name) : rank(a) - rank(b)));
    const withHours = state.printHours ?? true;
    const rows = sorted.map((t) => {
      const cells = cellsOf((l) => l.teachers.includes(t.id));
      return `<tr><th>${esc(t.name)}</th>${cols.map(([d, p]) => {
        const l = cells[p][d][0];
        if(!l&&awayLabel(t.id,d,p))return '<td>'+awayLabel(t.id,d,p)+'</td>';
        if (!l) return `<td class="${v.fixed.some((f) => f.day === d && f.period === p) ? 'tt-common' : ''}"></td>`;
        const sec = l.sections?.find((x) => x.teacher === t.id);
        const text = mobile(l) ? (sec?.name ?? `${l.groups[0].split('-')[0]}${block(l).replace('타임', '')}`) : l.groups[0];
        return `<td class="${mobile(l) ? 'tt-on' : ''}">${esc(text)}</td>`;
      }).join('')}${withHours ? `<td>${load(t.id).total ?? load(t.id).hours}</td>` : ''}</tr>`;
    }).join('');
    const body = `<table class="tt-print-all"><thead><tr><th rowspan="2">교사</th>${v.periods.map((n, d) => `<th colspan="${n}">${DAYS[d]}</th>`).join('')}${withHours ? '<th rowspan="2">시수</th>' : ''}</tr>
      <tr>${cols.map(([, p]) => `<th>${p + 1}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
    return paper(`${head} · 전체 교사 시간표`, `교사 ${v.data.teachers.length}명`, body, '파란 칸은 이동반, 회색 칸은 전교 공통 시간이에요.');
  }
  function studentPaper(no) {
    const s = kids.find((x) => x.no === no);
    const cells = extra.studentCells(v, s);
    const body = grid(cells.map((row) => row.map((c) => (c ? [c] : []))), (ls) => {
      const c = ls[0];
      return !c ? '<td></td>' : `<td class="${c.mobile ? 'tt-on' : ''}"><b>${esc(c.title)}</b>${c.sub ? `<span>${esc(c.sub)}</span>` : ''}</td>`;
    });
    // 시안: '이름 (학번) · 2학년 1반 시간표', 오른쪽에 학년도·학교
    return paper(`${s.name} (${s.no})${s.cls ? ` · ${s.cls.replace('-', '학년 ')}반` : ''} 시간표`, `${v.year}학년도 ${v.term}학기 · ${school}`, body, cells.flat().some((c) => c?.mobile) ? '파란 칸은 이동반이에요. 그 시간에는 적힌 교실로 가요.' : '');
  }
  function paper(title, right, body, note) {
    return `<article class="tt-paper"><header><h2>${esc(title)}</h2><span>${esc(right)}</span></header>${body}${note ? `<p class="tt-note">${esc(note)}</p>` : ''}</article>`;
  }

  const pages = !r ? [] : kind === 'all' ? [allPaper()] : (all ? list : [state[key]]).filter(Boolean).map(kind === 'class' ? classPaper : kind === 'student' ? studentPaper : teacherPaper);
  const title = { class: '학급 시간표 인쇄', teacher: '교사 시간표 인쇄', all: '전체 교사 시간표 인쇄', student: '학생별 시간표 인쇄' }[kind];
  const size = kind === 'all' ? 'A3' : 'A4';
  const grades = [...new Set(kids.map((s) => s.grade))];
  const allLabel = kind === 'student' && grades.length === 1 && grades[0] ? `${grades[0]}학년 모두` : `모든 ${kind === 'class' ? '반' : kind === 'student' ? '학생' : '교사'} 한 번에`;
  const pick = kind === 'all' ? `<select id="tt-print-sort" class="tt-select" aria-label="교사 순서"><option value="cat">교과 순</option><option value="name" ${state.printSort === 'name' ? 'selected' : ''}>이름 순</option></select>
      <label class="tt-row"><input type="checkbox" class="gyo-check" id="tt-print-hours" ${state.printHours ?? true ? 'checked' : ''}> 주 시수 함께 적기</label>` : `<select id="tt-print-pick" class="tt-select" aria-label="${kind === 'class' ? '학급' : '교사'}" ${all ? 'disabled' : ''}>${list.map((x) => `<option value="${esc(x)}" ${x === state[key] ? 'selected' : ''}>${esc(kind === 'class' ? `${x}반` : kind === 'student' ? `${kids.find((s) => s.no === x).name} · ${x}` : teacher(x).name)}</option>`).join('')}</select>
      <label class="tt-row"><input type="checkbox" class="gyo-check" id="tt-print-all" ${all ? 'checked' : ''}> ${allLabel} (${list.length}장)</label>`;
  app.innerHTML = `<section class="gyo-full">
    <div class="gyo-title"><a href="#/timetable/classes" class="tt-soft">← 시간표</a><h1>${title}</h1><span class="tt-grow"></span>
      <div class="tt-seg" role="group">${KINDS.map(([h, n]) => `<a href="${h}" class="${h === hash ? 'on' : ''}">${n}</a>`).join('')}</div>
      <button type="button" id="tt-pdf" class="${btn}" ${pages.length ? '' : 'disabled'}>PDF로 저장</button></div>
    <div class="tt-print-bar no-print">${pick}<span class="tt-grow"></span><span class="tt-sub">${size} 가로 · ${pages.length}장</span></div>
    <p id="tt-print-status" class="tt-sub no-print" role="status"></p>
    <div class="tt-pages" id="tt-pages">${pages.length ? pages.join('') : appearance.empty('tt-print-empty','인쇄할 시간표가 없어요','시간표를 만든 뒤 인쇄할 대상을 선택해 주세요.','#/timetable/classes','시간표로 이동')}</div></section>`;
  const redraw = () => drawPrint({ app, path, esc, btn, btnGhost, v, state, hash });
  document.getElementById('tt-print-pick')?.addEventListener('change', (e) => { state[key] = e.target.value; redraw(); });
  document.getElementById('tt-print-sort')?.addEventListener('change', (e) => { state.printSort = e.target.value; redraw(); });
  document.getElementById('tt-print-hours')?.addEventListener('change', (e) => { state.printHours = e.target.checked; redraw(); });
  document.getElementById('tt-print-all')?.addEventListener('change', (e) => { state.printAll = { ...state.printAll, [kind]: e.target.checked }; redraw(); });
  document.getElementById('tt-pdf').addEventListener('click', async () => {
    const name = `${v.year}학년도 ${v.term}학기 ${kind === 'all' ? '전체 교사 시간표' : all ? `${{ class: '학급', teacher: '교사', student: '학생별' }[kind]} 시간표` : kind === 'class' ? `${state.cls}반 시간표` : kind === 'student' ? `${state.stu} 시간표` : `${teacher(state.who).name} 시간표`}`;
    const res = await window.gyojeom.saveTimetablePdf({ name, pageSize: size });
    const box = document.getElementById('tt-print-status');
    if (box && !res.canceled) box.textContent = res.error ?? `저장했어요: ${res.saved}`;
  });
}

// 진급반 화면 (피그마 '진급반' 묶음): 성적 · 반영 과목 · 순위 · 조건 · 반 배정 · 진급자료 탭과 학생별 화면.
// 자료와 계산은 school:task(promote)가 하고, 여기서는 그리기와 버튼만 맡는다.
const board = window.promotionBoard;
const ui = { sort: 'gradeRank', query: '', subject: '', open: '', expanded: false, all: false, room: 0, panel: null, student: null, undo: null, compare: null, adding: '', pair: [] };
const TABS = { '#/promote/scores': 'scores', '#/promote/subjects': 'subjects', '#/promote/rank': 'rank', '#/promote/rules': 'rules', '#/promote': 'board', '#/promote/export': 'export', '#/promote/student': 'student' };
const f1 = (n) => (n == null ? '—' : n.toFixed(1));
const f2 = (n) => (n == null ? '—' : n.toFixed(2));
const roomOf = (no) => +no.slice(1, -2); // 지금 반
const nameOf = (key) => key.split(' · ').pop();
const dot = (g) => `<i class="pm-g ${g === '남' ? 'm' : 'f'}"></i>`;

// 과목군별 평균 등급: 바깥쪽이 1등급
function radar(values) {
  const cx = 180, cy = 172, R = 110;
  const at = (i, r) => [cx + Math.sin((Math.PI * i) / 3) * r, cy - Math.cos((Math.PI * i) / 3) * r];
  const rr = (n) => (R * (9 - Math.min(9, Math.max(1, n ?? 9)))) / 8;
  const ring = (f) => values.map((v, i) => at(i, f(v)).map((x) => x.toFixed(1)).join(',')).join(' ');
  const grid = [1, 3, 5, 7].map((n) => `<polygon points="${ring(() => rr(n))}" fill="none" stroke="#e0e0e0"/><text x="${cx - 4}" y="${cy - rr(n) + 12}" fill="#adadad" font-size="11">${n}</text>`).join('');
  const labels = values.map(([label, n], i) => {
    const [x, y] = at(i, R + 22);
    const anchor = Math.abs(x - cx) < 1 ? 'middle' : x > cx ? 'start' : 'end';
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" font-size="13" fill="#141414">${label} ${f1(n)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 360 350" width="360" height="350" role="img" aria-label="과목군별 평균 등급">${grid}
    <polygon points="${ring(([, n]) => rr(n))}" fill="rgba(76,110,245,.12)" stroke="#4c6ef5" stroke-width="2"/>${labels}</svg>`;
}

// 학기별 등급: 위가 1등급. 학생은 실선, 반 평균은 점선
function line(own, avg) {
  const all = [...own, ...avg].map(([, n]) => n).filter((n) => n != null);
  const top = Math.max(5, Math.ceil(Math.max(1, ...all)));
  const W = 312, H = 348, left = 24, x = (i) => left + 24 + (own.length < 2 ? 120 : (i * (W - 72)) / (own.length - 1)), y = (n) => 8 + ((n - 1) * H) / (top - 1);
  const grid = Array.from({ length: top }, (_, i) => `<path d="M${left} ${y(i + 1)}H${W}" stroke="#e0e0e0"/><text x="${left - 14}" y="${y(i + 1) + 4}" fill="#adadad" font-size="12">${i + 1}</text>`).join('');
  const path = (vals) => vals.map(([, n], i) => (n == null ? null : `${x(i).toFixed(1)},${y(n).toFixed(1)}`)).filter(Boolean).join(' ');
  const points = own.map(([, n], i) => (n == null ? '' : `<text x="${x(i)}" y="${y(n) - 10}" text-anchor="middle" font-size="13" font-weight="700" fill="#141414">${f1(n)}</text>`)).join('');
  const ticks = own.map(([t], i) => `<text x="${x(i)}" y="${H + 32}" text-anchor="middle" font-size="13" fill="#707070">${t}</text>`).join('');
  return `<svg viewBox="0 0 ${W + 8} ${H + 40}" width="${W + 8}" height="${H + 40}" role="img" aria-label="학기별 등급">${grid}
    <polyline points="${path(avg)}" fill="none" stroke="#9e9e9e" stroke-width="1.5" stroke-dasharray="4 3"/>
    <polyline points="${path(own)}" fill="none" stroke="#4c6ef5" stroke-width="2"/>${points}${ticks}</svg>`;
}

export async function renderPromote(data, ctx) {
  const { app, api, path, esc, btn, btnGhost, workHeader, run, printPages, renderSide, action } = ctx;
  if (!document.getElementById('promotion-styles')) {
    document.head.insertAdjacentHTML('beforeend', '<link id="promotion-styles" rel="stylesheet" href="promotion.css">');
  }
  const tab = TABS[location.hash] ?? 'board';
  const $ = (id) => document.getElementById(id);
  const { list, classes, courses } = data;
  const people = new Map(list.map((s) => [s.no, s]));
  const plan = Object.fromEntries(list.filter((s) => s.room).map((s) => [s.no, s.room]));
  const placed = list.some((s) => s.room);
  if (action === 'choose' || (tab === 'board' && !placed && !courses.length && !ui.compare)) {
    const to = action === 'choose' ? '#/promote' : '#/promote/scores';
    if (location.hash !== to) { location.hash = to; return; }
  }
  const button = (id, label, primary = false) => `<button type="button" id="${id}" class="${primary ? btn : btnGhost}">${label}</button>`;
  const link = (href, label, primary = false) => `<a href="${href}" class="${primary ? btn : btnGhost}">${label}</a>`;
  const page = (status, actions, main, foot = '', extra = '') => {
    app.innerHTML = `<section class="gyo-full pm">${workHeader('진급반', { status, action: actions })}<div class="pm-wrap">
      <div class="pm-main" id="pm-main"><p role="alert" id="task-error" class="pm-error"></p>
      ${data.review ? '<p class="pm-banner warn">성적이나 신청 자료가 달라졌어요. 기존 배정을 다시 확인한 뒤 진급자료에 반영하세요.</p>' : ''}${main}</div>${extra}</div>${foot}</section>`;
  };
  const quiet = async (act, payload) => {
    const res = await api.schoolTask(path, 'promote', act, payload);
    if ($('task-error')) $('task-error').textContent = res.error ?? '';
    return res;
  };

  // ── 성적 ──
  if (tab === 'scores') {
    const files = data.files ?? [];
    const rooms = (await api.getSchool()).school?.classes?.[data.grade - 2];
    if (location.hash !== ctx.hash) return;
    const guide = `<details class="pm-guide"><summary>임시 양식 보기</summary>첫 시트 맨 위에 1학년 1반처럼 적고, 다음 줄에 번호, 이름, 학년, 학기, 교과, 과목, 단위, 석차등급, 성취도, 원점수, 평균, 표준편차, 인원, 학교지정(예)을 넣어요. 학생별 한 과목에 한 줄입니다.</details>`;
    if (!courses.length) {
      page('', '', `<div class="pm-pad"><div id="pm-drop" class="pm-drop">${appearance.art('upload', 96)}<h2>나이스 성적 파일을 올려 주세요</h2>
        <p>반마다 저장한 교과학습발달상황 엑셀을 여러 개 한 번에 골라도 돼요</p>${button('pick-scores', '파일 고르기', true)}<small>또는 파일을 여기로 끌어 놓기</small></div>
        <ol class="pm-steps"><li><b>1</b>나이스 학생부 → 교과학습발달상황</li><li><b>2</b>반마다 엑셀로 저장</li><li><b>3</b>${rooms ? `1반~${rooms}반` : '모든 반'} 파일을 한 번에 올리기</li></ol>
        <div class="pm-note"><span><i class="pm-dot-s"></i>성적은 이 PC에만 저장돼요</span>${guide}</div></div>`);
      const zone = $('pm-drop');
      zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
      zone.addEventListener('dragleave', () => zone.classList.remove('over'));
      zone.addEventListener('drop', (e) => {
        e.preventDefault();
        const paths = [...e.dataTransfer.files].map((f) => api.pathOf(f));
        if (paths.length) run('import', { paths });
      });
      $('pick-scores').addEventListener('click', () => run('import'));
      return;
    }
    const terms = [...new Set(files.flatMap((f) => Object.keys(f.terms)))].sort();
    const issues = list.filter((s) => s.only === '이름 불일치' || (data.subjects.length && s.only) || s.science?.length);
    const metric = (name, n, unit) => `<div><dt>${name}</dt><dd>${n}<small>${unit}</small></dd></div>`;
    page(issues.length ? `<span class="pm-warn">확인할 것 ${issues.length}</span>` : '',
      button('add-scores', '파일 더 올리기') + link('#/promote/subjects', '다음: 반영 과목', true),
      `<dl class="pm-metrics">${metric('파일', files.length, '개')}${metric('학생', data.students.length, '명')}${metric('과목', courses.length, '개')}${metric('학기', terms.length, terms.length ? `개 (${terms[0]} ~ ${terms.at(-1)})` : '개')}</dl>
      <table class="pm-table pm-files"><thead><tr><th>파일</th><th>반</th><th class="r">학생</th>${terms.map((t) => `<th class="r">${t}</th>`).join('')}<th class="pm-state">상태</th></tr></thead>
      <tbody>${files.map((f) => `<tr><td>${esc(f.name)}</td><td class="g">${f.grade}학년 ${f.room}반</td><td class="r">${f.students}</td>${terms.map((t) => `<td class="r">${f.terms[t] ?? '—'}</td>`).join('')}<td class="pm-state"><span class="pm-ok">읽었어요</span></td></tr>`).join('')}</tbody></table>
      ${issues.length ? `<details class="pm-issues" open><summary>확인할 학생 ${issues.length}명 · 성적과 수강신청 중 한쪽에만 있어도 배정 대상이에요</summary>
        <table class="pm-table"><thead><tr><th>학번</th><th>이름</th><th>자료 대조</th><th>선수 과목 확인 (과학 Ⅱ, 참고용)</th></tr></thead><tbody>${issues.map((s) => `<tr><td class="g">${esc(s.no)}</td><td>${esc(s.name)}</td><td>${s.only || '일치'}</td><td>${esc(s.science.join(', '))}</td></tr>`).join('')}</tbody></table></details>` : ''}
`,
      `<footer class="pm-bar"><b>${data.grade - 1}학년 ${new Set(files.map((f) => f.room)).size}개 반 · 학생 ${data.students.length}명 · 과목 ${courses.length}개</b><span>성적은 이 PC에만 저장돼요</span></footer>`);
    $('add-scores').addEventListener('click', () => run('import', { add: true }));
    return;
  }

  // ── 반영 과목 ──
  if (tab === 'subjects') {
    if (!courses.length) { location.hash = '#/promote/scores'; return; }
    const selected = new Set(data.selected ?? courses.map((c) => c.key));
    const weights = [...data.weights];
    const conversions = [...data.levels].sort().map((level) => ({ level, ...(data.conversions.find((c) => c.level === level) ?? {}) }));
    const sorted = courses.map((c, i) => [c, i]).sort(([a, i], [b, j]) => a.year - b.year || a.term - b.term || i - j).map(([c]) => c);
    const typed = courses.some((c) => c.required);
    const pct = () => { const sum = weights[0] + weights[1]; return weights.map((w) => (sum ? Math.round((w / sum) * 100) : 0)); };
    const convText = () => conversions.filter((c) => c.grade != null).map((c) => `${esc(c.level)} ${c.grade}등급`).join(' · ') || (conversions.length ? '아직 정하지 않았어요' : '성취도만 있는 과목이 없어요');
    const save = async () => {
      await quiet('settings', { selected: courses.filter((c) => selected.has(c.key)).map((c) => c.key), weights, conversions: conversions.map(({ level, grade, raw, z }) => ({ level, grade: grade ?? null, raw: raw ?? null, z: z ?? null })) });
      $('title-status').textContent = `${courses.length}개 중 ${selected.size}개 반영`;
    };
    const num = (v) => (v.trim() === '' ? null : Number(v));
    function cards() {
      const card = (key, title, summary, hint, inner) => (ui.open === key
        ? `<div class="pm-card open"><div class="pm-card-head"><b>${title}</b><span>${hint}</span><button type="button" class="pm-soft" data-reset="${key}">처음 값으로</button><button type="button" class="pm-chev up" data-toggle="${key}" aria-label="접기"></button></div>${inner}</div>`
        : `<button type="button" class="pm-card" data-toggle="${key}"><b>${title}</b><span>${summary}</span><i class="pm-chev"></i></button>`);
      const field = (id, v) => `<input id="${id}" class="pm-in" type="number" value="${v ?? ''}">`;
      const conv = conversions.length ? `<div class="pm-conv"><span>성취도</span><span>등급</span><span>원점수</span><span>z점수</span><span></span>
        ${conversions.map((c, i) => `<b>${esc(c.level)}</b>${field('grade' + i, c.grade)}${field('raw' + i, c.raw)}${field('z' + i, c.z)}<span>${i === Math.min(1, conversions.length - 1) ? '바꾸면 순위를 다시 계산해요' : ''}</span>`).join('')}</div>` : '<p class="pm-hint">성취도만 있는 과목이 없어요.</p>';
      const [p1, p2] = pct();
      const weight = `<div class="pm-weight"><b>1학년</b>${field('weight0', p1)}<span>%</span><b>2학년</b>${field('weight1', p2)}<span>%</span><em class="${p1 + p2 === 100 ? 'ok' : 'warn'}">합 ${p1 + p2}%</em></div>
        <div class="pm-split-bar"><i data-w="${p1}"></i><i data-w="${p2}"></i></div><div class="pm-split-label"><span>1학년 ${p1}%</span><span>2학년 ${p2}%</span></div>`;
      $('pm-cards').innerHTML = card('conv', '성취도 환산표', convText(), '등급이 없는 과목을 이 값으로 바꿔 계산해요', conv)
        + card('weight', '학년별 반영 비율', pct().map((p, i) => `${i + 1}학년 ${p}%`).join(' · '), '학년마다 성적을 얼마나 셀지 정해요', weight);
      $('pm-cards').querySelectorAll('[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; });
    }
    const rows = sorted.map((c) => { const on = selected.has(c.key); return `<tr class="${on ? '' : 'off'}"><td><input type="checkbox" class="pm-check" aria-label="${esc(c.key)}" data-key="${esc(c.key)}" ${on ? 'checked' : ''}></td>
      <td class="g">${c.year}-${c.term}</td><td class="g">${esc(c.group)}</td><td>${esc(c.subject)}${c.graded ? '' : '<span class="pm-tag">성취도</span>'}</td>
      <td class="g">${typed ? (c.required ? '학교 지정' : '학생 선택') : '—'}</td><td class="r">${esc(c.units)}</td><td class="r">${c.graded ? f1(c.mean) : '—'}</td><td class="r">${c.graded ? f1(c.sd) : '—'}</td><td class="r">${c.size ?? '—'}</td></tr>`; }).join('');
    const quick = ['전체', '전체 해제', '등급 나오는 과목만', '학교 지정 과목만', '1학년 해제', '2학년 해제'];
    page(`${courses.length}개 중 ${selected.size}개 반영`, link('#/promote/rank', '다음: 순위', true),
      `<div class="pm-quick"><span>빠른 선택</span>${quick.map((t, i) => `<button type="button" class="pm-soft" data-quick="${i}">${t}</button>`).join('')}</div><div id="pm-cards" class="pm-cards"></div>
      <table class="pm-table pm-subjects"><thead><tr><th>반영</th><th>학기</th><th>교과</th><th>과목</th><th>구분</th><th class="r">학점</th><th class="r">평균</th><th class="r">표준편차</th><th class="r">인원</th></tr></thead><tbody id="pm-courses">${rows}</tbody></table>`);
    cards();
    const main = $('pm-main');
    main.addEventListener('click', (e) => {
      const t = e.target.closest('[data-toggle],[data-reset],[data-quick]');
      if (!t) return;
      if (t.dataset.toggle) { ui.open = ui.open === t.dataset.toggle ? '' : t.dataset.toggle; cards(); return; }
      if (t.dataset.reset === 'conv') conversions.forEach((c) => { c.grade = c.raw = c.z = null; });
      if (t.dataset.reset === 'weight') weights.splice(0, 2, 1, 1);
      if (t.dataset.quick) {
        const i = +t.dataset.quick;
        for (const c of courses) {
          const keep = selected.has(c.key);
          if ([true, false, c.graded, c.required, keep && c.year !== 1, keep && c.year !== 2][i]) selected.add(c.key); else selected.delete(c.key);
        }
        main.querySelectorAll('[data-key]').forEach((box) => { box.checked = selected.has(box.dataset.key); box.closest('tr').classList.toggle('off', !box.checked); });
      } else cards();
      save();
    });
    main.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.key) { if (t.checked) selected.add(t.dataset.key); else selected.delete(t.dataset.key); t.closest('tr').classList.toggle('off', !t.checked); }
      else if (/^weight/.test(t.id)) weights[+t.id.slice(-1)] = num(t.value) ?? 0;
      else { const m = t.id.match(/^(grade|raw|z)(\d+)$/); if (!m) return; conversions[+m[2]][m[1]] = num(t.value); }
      if (!t.dataset.key) cards();
      save();
    });
    return;
  }

  // ── 순위 ──
  if (tab === 'rank') {
    if (!courses.length) { location.hash = '#/promote/scores'; return; }
    const total = data.students.length;
    const used = data.selected?.length ?? courses.length;
    const hint = () => (ui.sort === 'zRank' ? 'z점수 = (원점수 − 과목 평균) ÷ 표준편차' : `반영 과목 ${used}개 · 학점 × 학년 비율로 가중`) + (data.skipped ? ` · 제외한 기록 ${data.skipped}건` : '');
    const head = (label, key) => `<th class="r ${ui.sort === key ? 'on' : ''}">${label}${ui.sort === key ? ' ↑' : ''}</th>`;
    const table = () => `<thead><tr><th>학번</th><th>이름</th><th class="r">산출 과목</th><th class="r">평균 등급</th>${head('등급 석차', 'gradeRank')}<th class="r">z점수 평균</th>${head('z점수 석차', 'zRank')}</tr></thead>
      <tbody>${[...data.students].filter((s) => (s.no + s.name).includes(ui.query)).sort((a, b) => (a[ui.sort] ?? Infinity) - (b[ui.sort] ?? Infinity) || a.no.localeCompare(b.no))
        .map((s) => `<tr data-no="${esc(s.no)}"><td class="g">${esc(s.no)}</td><td><b>${esc(s.name)}</b></td><td class="r">${s.marks.length}</td><td class="r">${f2(s.grade)}</td>
          <td class="r ${ui.sort === 'gradeRank' ? 'on' : 'g'}">${s.gradeRank ?? '—'}</td><td class="r">${f2(s.z)}</td><td class="r ${ui.sort === 'zRank' ? 'on' : 'g'}">${s.zRank ?? '—'}</td></tr>`).join('')}</tbody>`;
    page(`${total}명`, button('print-rank', '인쇄') + link('#/promote/rules', '다음: 조건', true),
      `<div class="pm-tools"><div class="pm-seg" role="group"><button type="button" id="grade-sort" aria-pressed="${ui.sort === 'gradeRank'}">등급 석차순</button><button type="button" id="z-sort" aria-pressed="${ui.sort === 'zRank'}">z점수 석차순</button></div>
      <input id="rank-search" class="pm-search" placeholder="학생 찾기" aria-label="학생 찾기" value="${esc(ui.query)}"><span id="rank-hint" class="pm-hint">${hint()}</span></div>
      <table class="pm-table pm-rank" id="ranks">${table()}</table>`);
    const draw = () => { $('ranks').innerHTML = table(); $('rank-hint').textContent = hint(); $('grade-sort').setAttribute('aria-pressed', ui.sort === 'gradeRank'); $('z-sort').setAttribute('aria-pressed', ui.sort === 'zRank'); };
    $('grade-sort').addEventListener('click', () => { ui.sort = 'gradeRank'; draw(); });
    $('z-sort').addEventListener('click', () => { ui.sort = 'zRank'; draw(); });
    $('rank-search').addEventListener('input', (e) => { ui.query = e.target.value.trim(); draw(); });
    $('ranks').addEventListener('click', (e) => { const r = e.target.closest('tr[data-no]'); if (r) { ui.student = r.dataset.no; location.hash = '#/promote/student'; } });
    $('print-rank').addEventListener('click', () => printPages(`<article><h2>${data.grade - 1}학년 성적 순위 · ${total}명</h2><table>${table()}</table></article>`));
    return;
  }

  async function compare(rules, current = false) {
    const res = await quiet('compare', { rules, current });
    if (res.error || location.hash !== ctx.hash) return;
    ui.compare = { res, rules, current };
    ui.panel = null;
    if (location.hash !== '#/promote') location.hash = '#/promote';
    else renderPromote(data, { ...ctx, action: 'get' });
  }

  // ── 조건 ──
  if (tab === 'rules') {
    const rules = structuredClone(data.rules ?? {});
    rules.count ??= 3; rules.limits ??= {}; rules.pairs ??= [];
    const fields = [['sports', '운동부', 'sportMode'], ['twins', '쌍둥이', 'twinMode'], ['together', '같은 반 희망']];
    const rooms = () => Array.from({ length: Math.max(0, Math.min(99, rules.count | 0)) }, (_, i) => i + 1);
    const chips = (key) => rooms().map((n) => { const on = !rules.limits[key]?.length || rules.limits[key].includes(n); return `<button type="button" class="pm-chip ${on ? 'on' : ''}" data-key="${esc(key)}" data-n="${n}" aria-pressed="${on}">${n}</button>`; }).join('');
    const who = (no) => `<b>${esc(people.get(no)?.name ?? '?')}</b><span>${esc(no)}</span>`;
    const male = list.filter((s) => s.gender === '남').length, female = list.filter((s) => s.gender === '여').length;
    const limited = () => Object.keys(rules.limits).filter((k) => k !== '남' && k !== '여');
    const modeSelect = (id) => `<select aria-label="${id === 'sportMode' ? '운동부' : '쌍둥이'} 배정 방법" id="${id}">${[['info', '명단만'], ['apart', '분리 필수'], ['same', '같은 반 희망']].map(([v, l]) => `<option value="${v}" ${rules[id] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const section = (title, sub, body) => `<section class="pm-rule"><div><h2>${title}</h2><p>${sub}</p></div><div>${body}</div></section>`;
    const read = () => ({ ...rules, sportMode: $('sportMode').value, twinMode: $('twinMode').value,
      ...Object.fromEntries(fields.map(([k]) => [k, $(k).value.split('\n').filter((l) => l.trim()).map((l) => l.trim().split(/[,\s]+/))])) });
    const save = () => quiet('rules', read());
    function draw() {
      const options = data.subjects.filter((c) => !limited().includes(c.key));
      const adding = ui.adding && options.find((c) => c.key === ui.adding) ? ui.adding : options[0]?.key;
      const pick = (side) => { const no = ui.pair[side]; return no ? `<button type="button" class="pm-picked" data-unpick="${side}">${dot(people.get(no)?.gender)}${who(no)}</button>` : `<input id="pair-${side}" class="pm-search" placeholder="${side ? '두 번째' : '첫 번째'} 학생 찾기" aria-label="${side ? '두 번째' : '첫 번째'} 학생 찾기"><div class="pm-suggest" id="suggest-${side}"></div>`; };
      $('pm-rules').innerHTML = section('진급반 수', `${data.grade}학년 반 수`, `<div class="pm-row"><input id="count" class="pm-in pm-count" type="number" min="1" max="99" value="${rules.count}"><b>반</b><span class="pm-hint">반마다 ${rules.count > 0 ? Math.round(list.length / rules.count) : '—'}명쯤 돼요</span></div>`)
        + section('과목별 배정 가능 반', '이 과목을 고른 학생은 고른 반에만 가요', limited().map((k) => `<div class="pm-row"><b class="pm-name">${esc(nameOf(k))}</b><span class="pm-count-n">${data.subjects.find((c) => c.key === k)?.count ?? 0}명</span>${chips(k)}<button type="button" class="pm-x" data-drop="${esc(k)}" aria-label="${esc(nameOf(k))} 빼기">×</button></div>`).join('')
          + (ui.adding !== '' && options.length ? `<div class="pm-add"><div class="pm-row"><select id="add-subject" aria-label="과목">${options.map((c) => `<option value="${esc(c.key)}" ${c.key === adding ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><span class="pm-hint">${options.find((c) => c.key === adding)?.count ?? 0}명</span></div>
            <div class="pm-row">${rooms().map((n) => `<label class="pm-box"><input type="checkbox" class="pm-check" data-room="${n}">${n}반</label>`).join('')}</div>
            <div class="pm-row"><span class="pm-hint" id="add-note">반을 골라 주세요</span><button type="button" id="add-cancel" class="pm-text">취소</button><button type="button" id="add-ok" class="${btnGhost}">넣기</button></div></div>`
            : `<div class="pm-row">${options.length ? '<button type="button" id="add-limit" class="pm-soft">+ 과목 더하기</button>' : ''}<span class="pm-hint">${data.subjects.length ? `${data.grade}학년 수강신청 결과에서 읽었어요` : '수강신청 결과를 올리면 과목이 보여요'}</span></div>`))
        + section('성별 배정 가능 반', '남학생·여학생이 갈 수 있는 반', `<div class="pm-row"><b class="pm-name">${dot('남')}남학생</b><span class="pm-count-n">${male}명</span>${chips('남')}</div><div class="pm-row"><b class="pm-name">${dot('여')}여학생</b><span class="pm-count-n">${female}명</span>${chips('여')}</div>`)
        + section('분리 필요 학생', '같은 반이 되면 안 되는 두 학생', rules.pairs.map((p, i) => `<div class="pm-row pm-pair">${who(p[0])}<i>↔</i>${who(p[1])}<button type="button" class="pm-x" data-unpair="${i}" aria-label="이 쌍 빼기">×</button></div>`).join('')
          + (ui.pair.length ? `<div class="pm-add pm-row"><div class="pm-find">${pick(0)}</div><i>↔</i><div class="pm-find">${pick(1)}</div><button type="button" id="pair-cancel" class="pm-text">취소</button></div>` : '<button type="button" id="add-pair" class="pm-soft">+ 학생 쌍 더하기</button>'))
        + section('그 밖의 고려 사항', '운동부·쌍둥이·같은 반 희망', `<div class="pm-row"><button type="button" id="rule-template" class="pm-soft">양식 내려받기</button><button type="button" id="rule-import" class="pm-soft">엑셀 올리기</button><span class="pm-hint">운동부는 한 줄에 한 명, 나머지는 두 학번씩 적어요</span></div>
          <p id="rule-status" role="status" class="pm-hint"></p><div class="pm-fields">${fields.map(([key, label, modeId]) => `<div><div class="pm-row"><label for="${key}"><b>${label}</b></label>${modeId ? modeSelect(modeId) : ''}</div>
          <textarea rows="3" id="${key}" placeholder="${key === 'sports' ? '20101' : '20101 20102'}">${esc((rules[key] || []).map((p) => p.join(' ')).join('\n'))}</textarea></div>`).join('')}</div>
          ${data.preferred && placed ? `<p class="pm-hint">같은 반 희망 ${data.preferred - data.unmet.length}/${data.preferred}쌍 반영</p>${data.unmet.length ? `<details><summary>미반영 명단</summary>${data.unmet.map((pair) => pair.map((no) => esc(no + ' ' + (people.get(no)?.name ?? ''))).join(' · ')).join('<br>')}</details>` : ''}` : ''}`);
      for (const side of [0, 1]) $('pair-' + side)?.addEventListener('input', (e) => {
        const q = e.target.value.trim();
        $('suggest-' + side).innerHTML = q ? list.filter((s) => (s.name + s.no).includes(q) && !ui.pair.includes(s.no)).slice(0, 6).map((s) => `<button type="button" data-pick="${side}" data-no="${esc(s.no)}">${dot(s.gender)}${esc(s.name)}<span>${esc(s.no)}${s.room ? ' · ' + s.room + '반' : ''}</span></button>`).join('') : '';
      });
      if (ui.pair.length) $(ui.pair[0] ? 'pair-1' : 'pair-0')?.focus();
    }
    page('', button('assign', '자동 배정', true), `${data.warning ? `<p class="pm-banner bad">${esc(data.warning)}</p>` : ''}<div id="pm-rules" class="pm-rules"></div>`);
    draw();
    const box = $('pm-rules');
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      const d = t.dataset;
      if (d.n) {
        const all = rooms(), n = +d.n;
        let on = rules.limits[d.key]?.length ? [...rules.limits[d.key]] : [...all];
        on = on.includes(n) ? on.filter((x) => x !== n) : [...on, n].sort((a, b) => a - b);
        if (!on.length) return; // 갈 수 있는 반이 하나는 있어야 한다
        if (on.length === all.length && (d.key === '남' || d.key === '여')) delete rules.limits[d.key]; else rules.limits[d.key] = on;
      } else if (d.drop) delete rules.limits[d.drop];
      else if (d.unpair) rules.pairs.splice(+d.unpair, 1);
      else if (d.pick) { ui.pair[+d.pick] = d.no; if (ui.pair[0] && ui.pair[1]) { rules.pairs.push([ui.pair[0], ui.pair[1]]); ui.pair = []; } else { draw(); return; } }
      else if (d.unpick) { ui.pair[+d.unpick] = ''; draw(); return; }
      else if (t.id === 'add-pair') { ui.pair = ['', '']; draw(); return; }
      else if (t.id === 'pair-cancel') { ui.pair = []; draw(); return; }
      else if (t.id === 'add-limit') { ui.adding = data.subjects.find((c) => !limited().includes(c.key))?.key ?? ''; draw(); return; }
      else if (t.id === 'add-cancel') { ui.adding = ''; draw(); return; }
      else if (t.id === 'add-ok') {
        const on = [...box.querySelectorAll('[data-room]:checked')].map((x) => +x.dataset.room);
        if (!on.length) { $('add-note').textContent = '반을 하나 이상 골라 주세요'; return; }
        rules.limits[$('add-subject').value] = on; ui.adding = '';
      } else if (t.id === 'rule-template' || t.id === 'rule-import') { fileAction(t.id === 'rule-template' ? 'template' : 'considerations'); return; }
      else return;
      draw(); save();
    });
    box.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'add-subject') { ui.adding = t.value; draw(); return; }
      if (t.dataset.room) {
        const on = [...box.querySelectorAll('[data-room]:checked')].map((x) => +x.dataset.room);
        const n = data.subjects.find((c) => c.key === $('add-subject').value)?.count ?? 0;
        $('add-note').textContent = on.length ? `${on.join('·')}반에 ${n}명이 들어가요 · 반마다 ${Math.round(n / on.length)}명` : '반을 골라 주세요';
        return;
      }
      if (t.id === 'count') { rules.count = Number(t.value); for (const k of Object.keys(rules.limits)) rules.limits[k] = rules.limits[k].filter((n) => n <= rules.count); draw(); }
      save();
    });
    async function fileAction(act) {
      const status = $('rule-status');
      const res = await api.schoolTask(path, 'promote', act);
      if (!status.isConnected || res.canceled) return;
      if (res.error) { status.textContent = res.error; return; }
      if (act === 'template') { status.textContent = '양식을 저장했어요.'; return; }
      if (res.issues.length) {
        status.textContent = '확인 필요 — ' + res.issues.join(' / ');
        if (!confirm(status.textContent + '\n이 행은 빼고 일치하는 명단만 입력할까요?')) return;
      }
      const known = new Set(rules.pairs.map((p) => [...p].sort().join()));
      for (const ids of res.pairs) if (!known.has([...ids].sort().join())) rules.pairs.push(ids);
      const typed = Object.fromEntries(fields.map(([k]) => [k, $(k).value]));
      for (const [k] of fields) {
        const lines = typed[k].split('\n').filter((l) => l.trim());
        const seen = new Set(lines.map((l) => l.trim().split(/[,\s]+/).sort().join()));
        for (const ids of res[k]) if (!seen.has(ids.slice().sort().join())) lines.push(ids.join(' '));
        rules[k] = lines.map((l) => l.trim().split(/[,\s]+/));
      }
      rules.sportMode = $('sportMode').value; rules.twinMode = $('twinMode').value;
      draw();
      $('rule-status').textContent = (res.issues.length ? '제외한 항목 — ' + res.issues.join(' / ') + ' · ' : '') + [...fields, ['pairs', '분리 필수']].map(([k, l]) => l + ' ' + res[k].length + (k === 'sports' ? '명' : '쌍')).join(' · ') + (res.duplicates ? ' · 중복 ' + res.duplicates + '건 제외' : '') + ' — 기존 입력과 합쳤어요.';
      save();
    }
    $('assign').addEventListener('click', () => compare(read()));
    return;
  }

  // ── 진급자료 ──
  if (tab === 'export') {
    const rows = data.numbers;
    const grade = data.grade;
    const groups = classes.map((n) => [n, (rows ?? []).filter((r) => r.new_class === n)]).filter(([, g]) => g.length);
    const shown = groups.filter(([n]) => !ui.room || n === ui.room);
    const body = !rows
      ? `<div class="pm-empty">${appearance.art('inspect', 96)}<h2>아직 진급번호를 붙일 수 없어요</h2><p>${placed ? '반 배정에서 미배정·조건 위반 학생을 먼저 해결해 주세요' : '반 배정을 마치면 반마다 이름순으로 진급번호가 붙어요'}</p>${link('#/promote', '반 배정 보기')}</div>`
      : `<div class="pm-tools"><div class="pm-rooms"><button type="button" data-room="0" aria-pressed="${!ui.room}">전체 <span>${rows.length}</span></button>${groups.map(([n, g]) => `<button type="button" data-room="${n}" aria-pressed="${ui.room === n}">${n}반 <span>${g.length}</span></button>`).join('')}</div>
        <span class="pm-hint">${data.applied ? '학생 자료에 넘겼어요 · ' : ''}진급번호는 반마다 이름순으로 매겨요</span></div>
        <table class="pm-table pm-export"><thead><tr><th class="r">학년</th><th class="r">반</th><th class="r">번호</th><th>이름</th><th class="r">→</th><th>진급반</th><th class="r">진급번호</th><th class="r">진급학번</th></tr></thead>
        <tbody>${shown.map(([n, g]) => { const m = g.filter((r) => people.get(r.prev_no)?.gender === '남').length, f = g.filter((r) => people.get(r.prev_no)?.gender === '여').length;
          return `<tr class="pm-group"><td colspan="8"><b>${grade}학년 ${n}반</b><span>${g.length}명 · 남 ${m} · 여 ${f}</span></td></tr>` + g.map((r) => `<tr><td class="r">${r.prev_no[0]}</td><td class="r">${+r.prev_no.slice(1, -2)}</td><td class="r">${+r.prev_no.slice(-2)}</td><td><b>${esc(r.name)}</b></td><td></td><td>${grade}학년 ${r.new_class}반</td><td class="r">${r.new_number}</td><td class="r"><b>${esc(r.new_student_no)}</b></td></tr>`).join(''); }).join('')}</tbody></table>`;
    page(rows ? `${rows.length}명` : '', rows ? button('export', '엑셀로 저장') + button('apply', '학생 자료로 넘기기', true) : '', body);
    $('pm-main').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) { ui.room = +b.dataset.room; renderPromote(data, { ...ctx, action: 'get' }); } });
    $('export')?.addEventListener('click', () => run('export'));
    $('apply')?.addEventListener('click', async () => { if (confirm('기존 진급자료를 현재 배정안으로 바꿀까요?')) { await run('apply'); renderSide(); } });
    return;
  }

  // ── 학생별 성적 ──
  if (tab === 'student') {
    const ranked = [...list].sort((a, b) => (a.gradeRank ?? Infinity) - (b.gradeRank ?? Infinity));
    const s = people.get(ui.student) ?? ranked[0];
    if (!s) { location.hash = '#/promote/scores'; return; }
    const total = data.students.length;
    const mates = list.filter((p) => roomOf(p.no) === roomOf(s.no));
    const avg = s.report.terms.map(([t]) => { const v = mates.map((p) => p.report.terms.find(([x]) => x === t)?.[1]).filter((n) => n != null); return [t, v.length ? v.reduce((a, b) => a + b, 0) / v.length : null]; });
    const charts = (p, a) => `<div class="pm-charts"><figure><figcaption><b>과목군별 평균 등급</b><span>바깥쪽이 1등급</span></figcaption>${p.report.groups.some(([, n]) => n != null) ? radar(p.report.groups) : '<p class="pm-hint">산출할 등급이 없어요.</p>'}</figure>
      <figure><figcaption><b>학기별 등급</b><span class="pm-legend"><i class="own"></i>${esc(p.name)} <i class="avg"></i>반 평균</span></figcaption>${p.report.terms.length ? line(p.report.terms, a) : '<p class="pm-hint">산출할 등급이 없어요.</p>'}</figure></div>`;
    const ranks = (p) => `<dl class="pm-metrics"><div><dt>등급 석차</dt><dd>${p.gradeRank ?? '—'}<small>/ ${total}명</small></dd></div><div><dt>z점수 석차</dt><dd>${p.zRank ?? '—'}<small>/ ${total}명</small></dd></div></dl>`;
    app.innerHTML = `<section class="gyo-full pm"><div class="gyo-title"><a href="#/promote" class="pm-crumb">진급반</a><span class="pm-crumb">/</span><h1>${esc(s.name)}</h1><span class="pm-crumb">${esc(s.no)}</span>
      <div class="ml-auto flex items-center gap-2">${s.room ? button('whole', `${s.room}반 전체 인쇄`) : ''}${button('single', '인쇄')}</div></div>
      <div class="pm-main"><p role="alert" id="task-error" class="pm-error"></p>${ranks(s)}${charts(s, avg)}</div></section>`;
    const paper = (p) => `<article class="school-report"><h2>${p.room ? p.room + '반' : '미배정'} · ${esc(p.no)} ${esc(p.name)}</h2>${ranks(p)}${charts(p, [])}</article>`;
    $('single').addEventListener('click', () => printPages(paper(s)));
    $('whole')?.addEventListener('click', () => printPages(list.filter((p) => p.room === s.room).map(paper).join('')));
    return;
  }

  // ── 반 배정 ──
  if (ui.compare) {
    const { res, rules, current } = ui.compare;
    page('', '<span id="pc-slot"></span>', '<div class="promotion-compare" id="pm-compare"></div>');
    const { renderComparison } = await import('./promotion-compare.mjs');
    renderComparison($('pm-compare'), res, esc, (edit) => { ui.compare = null; return run('choose', { ...edit, rules, current }); }, () => { ui.compare = null; renderPromote(data, { ...ctx, action: 'get' }); });
    // 시안처럼 적용 버튼은 머리 줄 오른쪽에 둔다
    $('pc-back').className = btnGhost; $('pc-apply').className = btn;
    $('pc-slot').replaceWith($('pc-back'), $('pc-apply'));
    return;
  }
  if (!placed) {
    page('', button('assign', '자동 배정', true), `<div class="pm-empty">${appearance.art('inspect', 96)}<h2>아직 반을 나누지 않았어요</h2><p>조건을 확인하고 자동 배정을 눌러 주세요</p>${link('#/promote/rules', '조건 보기')}</div>`);
    $('assign').addEventListener('click', () => compare(data.rules ?? { count: 3, limits: {}, pairs: [] }));
    return;
  }
  const view = { classes, soft: data.soft ?? [], list: list.map((s) => ({ ...s, given: board.given(s.name) })) };
  const sum = board.summary(view, plan);
  const sepPairs = [];
  for (const s of list) for (const o of s.separate ?? []) if (s.no < o && plan[s.no] && plan[s.no] === plan[o]) sepPairs.push([s.no, o]);
  const limits = data.rules?.limits ?? {};
  const panel = ui.panel;
  const chosen = panel?.kind === 'student' ? people.get(panel.no) : null;
  const marked = new Set((panel?.kind === 'sep' ? sepPairs : panel?.kind === 'same' ? sum.matches : []).flat().filter((x) => people.has(x)));
  const options = (s) => (s.pinned ? [] : classes.filter((r) => r !== plan[s.no]).map((r) => ({ r, next: board.change(view, plan, { no: s.no, room: r }) })).filter((o) => o.next)
    .map((o) => ({ ...o, from: sum.rooms[o.r - 1], to: board.summary(view, o.next).rooms[o.r - 1] })));
  const row = (s) => `<button type="button" class="pm-st ${chosen?.no === s.no ? 'chosen' : ''} ${ui.subject && s.choices.includes(ui.subject) ? 'pick' : ''} ${marked.has(s.no) ? panel.kind : ''}" data-no="${esc(s.no)}" draggable="${!s.pinned && !!s.room}">
    <span>${dot(s.gender)}${esc(s.name)}</span><span class="g">${f1(s.grade)}</span><small>${esc(s.no)}</small></button>`;
  const card = (n) => {
    const members = list.filter((s) => (plan[s.no] ?? 0) === n).sort((a, b) => (a.grade ?? 10) - (b.grade ?? 10) || a.name.localeCompare(b.name, 'ko'));
    const r = sum.rooms[n - 1];
    const shown = ui.all ? members : members.slice(0, 9);
    return `<section class="pm-room" data-room="${n}"><header><b>${n ? n + '반' : '미배정'}</b><span>${members.length}명</span>
      ${r ? `<div>${dot('남')}${r.male} ${dot('여')}${r.female}<span>${f2(r.average)}</span></div>` : ''}${ui.subject ? `<p>${esc(nameOf(ui.subject))} ${members.filter((s) => s.choices.includes(ui.subject)).length}명</p>` : ''}</header>
      ${shown.map(row).join('')}${members.length > shown.length ? `<button type="button" class="pm-more" data-more>+${members.length - shown.length}명</button>` : ''}</section>`;
  };
  const person = (no) => { const s = people.get(no); return `<div class="pm-person">${dot(s.gender)}<b>${esc(s.name)}</b><span>${esc(no)}</span><em>${plan[no] ? plan[no] + '반' : '미배정'}</em></div>`; };
  const moveList = (s) => options(s).map((o) => `<div class="pm-opt"><b>${o.r}반</b><span>${o.from.total} → ${o.to.total}명</span></div>`).join('') || '<p class="pm-hint">조건에 맞는 반이 없어요.</p>';
  let side = '';
  if (chosen) {
    const opts = options(chosen);
    const target = opts.find((o) => o.r === panel.target) ?? opts[0];
    const blocked = {};
    for (const r of classes) if (r !== plan[chosen.no] && !opts.some((o) => o.r === r)) {
      const key = [chosen.gender, ...chosen.choices].find((k) => limits[k]?.length && !limits[k].includes(r));
      const why = chosen.pinned ? '반이 고정돼' : key ? `${key === '남' || key === '여' ? key + '학생' : nameOf(key)} 반이 아니라` : '분리 필요 학생이나 같은 이름 때문에';
      (blocked[why] ??= []).push(r);
    }
    side = `<aside class="pm-side"><h2>${esc(chosen.name)}</h2><p class="pm-sub">${esc(chosen.no)} · 지금 ${plan[chosen.no] ? plan[chosen.no] + '반' : '미배정'} ${dot(chosen.gender)} ${esc(chosen.gender ?? '')}</p>
      <dl class="pm-facts"><div><dt>평균 등급</dt><dd>${f2(chosen.grade)}</dd></div><div><dt>등급 석차</dt><dd>${chosen.gradeRank ?? '—'} / ${data.students.length}</dd></div><div><dt>z점수 평균</dt><dd>${f2(chosen.z)}</dd></div>
      <div><dt>${data.grade}학년 선택</dt><dd>${esc(chosen.choices.map(nameOf).join(' · ') || '—')}</dd></div></dl>
      <h3>옮길 수 있는 반</h3>${opts.map((o) => `<button type="button" class="pm-opt ${o === target ? 'on' : ''}" data-target="${o.r}"><b>${o.r}반</b><span>${o.from.total} → ${o.to.total}명</span>
        <small>반 평균 ${f2(o.from.average)} → ${f2(o.to.average)} · 남 ${o.to.male} 여 ${o.to.female}</small></button>`).join('')}
      ${Object.entries(blocked).map(([why, rs]) => `<p class="pm-hint">${rs.join('·')}반은 ${why} 옮길 수 없어요</p>`).join('')}
      ${opts.length && chosen.separate?.length ? '<p class="pm-okline">● 분리 필요 학생과 겹치지 않아요</p>' : ''}
      <div class="pm-side-tools">${chosen.room ? `<label><input type="checkbox" class="pm-check" data-pin="${esc(chosen.no)}" ${chosen.pinned ? 'checked' : ''}> 이 반에 고정</label>` : ''}<button type="button" id="trade" class="pm-text">맞바꿀 학생 찾기</button></div>
      <div class="pm-side-foot"><button type="button" id="pm-detail" class="${btnGhost}">성적 자세히 보기</button>${target ? `<button type="button" id="move-go" class="${btn}" data-room="${target.r}">${target.r}반으로 옮기기</button>` : ''}</div></aside>`;
  } else if (panel?.kind === 'sep') {
    const [a] = sepPairs[0] ?? [];
    side = `<aside class="pm-side"><h2>분리 필요 학생 ${sepPairs.length}쌍</h2><p class="pm-sub">${sepPairs.length ? '같은 반이 되면 안 되는 두 학생이 같은 반이에요' : '분리 필요 학생이 모두 다른 반이에요'}</p>
      ${sepPairs.map((p) => `<div class="pm-people">${p.map(person).join('')}</div>`).join('')}${a ? `<h3>${esc(people.get(a).name)}을 옮길 수 있는 반</h3>${moveList(people.get(a))}` : ''}
      <div class="pm-side-foot">${a ? `<button type="button" class="${btn}" data-go="${esc(a)}">옮기러 가기</button>` : `<button type="button" class="${btnGhost}" data-close>닫기</button>`}</div></aside>`;
  } else if (panel?.kind === 'same') {
    const m = sum.matches[0];
    side = `<aside class="pm-side"><h2>같은 이름 ${sum.matches.length}쌍</h2><p class="pm-sub">${m ? '이름이 같은 학생이 한 반에 있어요' : '한 반에 이름이 같은 학생이 없어요'}</p>
      ${sum.matches.map(([x, y]) => `<div class="pm-people">${person(x)}${person(y)}</div>`).join('')}${m ? '<p class="pm-text-body">출석을 부를 때 헷갈릴 수 있어요. 한 명을 다른 반으로 옮기거나 그대로 둘 수 있어요</p>' : ''}
      <div class="pm-side-foot"><button type="button" class="${btnGhost}" data-close>그대로 두기</button>${m ? `<button type="button" class="${btn}" data-go="${esc(m[0])}">옮기러 가기</button>` : ''}</div></aside>`;
  }
  const genderRooms = Math.max(...['남', '여'].map((k) => (limits[k]?.length ? limits[k].length : classes.length)));
  const subjects = Object.keys(limits).filter((k) => k !== '남' && k !== '여').length;
  const gap = Math.max(0, ...sum.rooms.map((r) => Math.abs(r.male - r.female)));
  const swapped = ui.undo ? list.filter((s) => ui.undo[s.no] !== plan[s.no]).length : 0;
  const banner = ui.undo && action === 'balance' ? `<div class="pm-done"><p class="pm-banner ok">남녀를 반마다 ${gap}명 차이 안으로 나눴어요${swapped ? ` · 성적이 비슷한 학생 ${Math.ceil(swapped / 2)}쌍을 바꿨어요` : ''}</p><button type="button" id="undo-balance" class="pm-soft">되돌리기</button></div>` : '';
  page(`<button type="button" id="pm-sep" class="pm-flag ${sepPairs.length ? 'bad' : 'ok'}">분리 필요 학생 ${sepPairs.length}쌍</button><button type="button" id="pm-same" class="pm-flag ${sum.matches.length ? 'warn' : 'ok'}">같은 이름 ${sum.matches.length}쌍</button>`,
    button('balance', '남녀 고르게 나누기') + button('assign', '자동 배정', !panel),
    `<div class="pm-cond"><b>배정 조건</b><span>과목별 가능 반 ${subjects} · 성별 가능 반 ${genderRooms} · 분리 필요 학생 ${(data.rules?.pairs ?? []).length}쌍</span><span class="pm-legend">${dot('남')}남 ${dot('여')}여</span><button type="button" id="pm-expand" class="pm-chev ${ui.expanded ? 'up' : ''}" aria-label="과목별 학생 보기" aria-expanded="${ui.expanded}"></button></div>
    ${ui.expanded ? `<div class="pm-pills"><span>과목을 누르면 고른 학생이 보여요</span>${data.subjects.map((c) => `<button type="button" data-subject="${esc(c.key)}" aria-pressed="${ui.subject === c.key}">${esc(c.name)} <span>${c.count}</span></button>`).join('')}</div>` : ''}
    ${banner}${data.warning ? `<p class="pm-banner bad">${esc(data.warning)}</p>` : ''}<div class="pm-board" id="pm-board">${[...classes, ...(sum.missing.length ? [0] : [])].map(card).join('')}</div>`,
    '', side);
  const open = (next) => { ui.panel = next; renderPromote(data, { ...ctx, action: 'get' }); };
  $('pm-sep').addEventListener('click', () => open(panel?.kind === 'sep' ? null : { kind: 'sep' }));
  $('pm-same').addEventListener('click', () => open(panel?.kind === 'same' ? null : { kind: 'same' }));
  $('pm-expand').addEventListener('click', () => { ui.expanded = !ui.expanded; if (!ui.expanded) ui.subject = ''; open(panel); });
  $('assign').addEventListener('click', () => compare(data.rules ?? { count: classes.length, limits: {}, pairs: [] }));
  $('balance').addEventListener('click', () => { ui.undo = { ...plan }; run('balance'); });
  $('undo-balance')?.addEventListener('click', () => { const before = ui.undo; ui.undo = null; run('restore', { plan: before }); });
  const wrap = app.querySelector('.pm-wrap');
  wrap.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.subject) { ui.subject = ui.subject === d.subject ? '' : d.subject; open(panel); }
    else if ('more' in d) { ui.all = !ui.all; open(panel); }
    else if (d.no && !t.matches('[data-pick]')) open(chosen?.no === d.no ? null : { kind: 'student', no: d.no });
    else if (d.target) open({ ...panel, target: +d.target });
    else if (d.go) open({ kind: 'student', no: d.go });
    else if ('close' in d) open(null);
    else if (t.id === 'move-go') { ui.panel = null; run('move', { no: chosen.no, room: +d.room }); }
    else if (t.id === 'pm-detail') { ui.student = chosen.no; location.hash = '#/promote/student'; }
    else if (t.id === 'trade') compare(data.rules, true);
  });
  wrap.addEventListener('change', (e) => { if (e.target.dataset.pin) run('pin', { no: e.target.dataset.pin, lock: e.target.checked }); });
  // 학생을 끌어 다른 반 카드에 놓으면 옮긴다. 갈 수 없는 반은 흐리게 보인다
  const boardEl = $('pm-board');
  boardEl.style.gridTemplateColumns = `repeat(${boardEl.children.length},minmax(98px,1fr))`; // 화면 보안 규칙(CSP) 때문에 style 속성 대신 여기서 넣는다
  let dragging = null;
  boardEl.addEventListener('dragstart', (e) => {
    const b = e.target.closest('[data-no]');
    if (!b) return;
    dragging = people.get(b.dataset.no);
    const ok = new Set(options(dragging).map((o) => o.r));
    boardEl.classList.add('dragging'); app.querySelector('.pm').classList.add('dragging');
    boardEl.querySelectorAll('.pm-room').forEach((c) => c.classList.toggle('off', +c.dataset.room !== plan[dragging.no] && !ok.has(+c.dataset.room)));
    $('title-status').textContent = `${dragging.name}을 옮기는 중이에요 · ${ok.size ? [...ok].join('·') + '반으로 갈 수 있어요' : '갈 수 있는 반이 없어요'}`;
  });
  boardEl.addEventListener('dragover', (e) => { const c = e.target.closest('.pm-room:not(.off)'); if (dragging && c) { e.preventDefault(); boardEl.querySelectorAll('.pm-room.to').forEach((x) => x.classList.remove('to')); c.classList.add('to'); } });
  boardEl.addEventListener('drop', (e) => {
    const c = e.target.closest('.pm-room:not(.off)');
    if (!dragging || !c) return;
    e.preventDefault();
    const room = +c.dataset.room;
    if (room && room !== plan[dragging.no]) { ui.panel = null; run('move', { no: dragging.no, room }); }
  });
  boardEl.addEventListener('dragend', () => { dragging = null; open(panel); });
}

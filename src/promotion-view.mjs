// 진급반 화면 (피그마 '진급반' 묶음): 성적 · 반영 과목 · 순위 · 조건 · 반 배정 · 진급자료 탭과 학생별 화면.
// 자료와 계산은 school:task(promote)가 하고, 여기서는 그리기와 버튼만 맡는다.
const board = window.promotionBoard;
// 진행 소식(school:progress)은 한 화면만 듣는다. 새로 그리면 앞의 것은 끊는다
let unlisten = () => {};
const listen = (fn) => { unlisten(); unlisten = fn ? window.gyojeom.onSchoolProgress(fn) : () => {}; };
const ui = { pending: null, paper: { rank: true, radar: true, line: true, table: true, avg: false, land: false }, one: true, sort: 'gradeRank', query: '', subject: '', open: '', expanded: false, find: '', room: 0, panel: null, student: null, undo: null, compare: null, adding: '' };
const TABS = { '#/promote/scores': 'scores', '#/promote/subjects': 'subjects', '#/promote/rank': 'rank', '#/promote/rules': 'rules', '#/promote': 'board', '#/promote/export': 'export', '#/promote/student': 'student', '#/promote/paper': 'paper', '#/promote/print': 'print' };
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

function styles() {
  if (!document.getElementById('promotion-styles')) {
    document.head.insertAdjacentHTML('beforeend', '<link id="promotion-styles" rel="stylesheet" href="promotion.css">');
  }
}

// 순위 계산 중 (159:7628): 순위 탭을 열면 자료가 올 때까지 단계와 빈 표를 보여 준다. school.mjs가 자료를 부르기 전에 부른다
export function promoteWaiting({ app, btnGhost, workHeader }) {
  if (location.hash !== '#/promote/rank') return;
  styles();
  const steps = ['과목마다 평균·표준편차 구하기', '학생마다 가중 평균 내기', '석차 매기기'];
  const cols = ['학번', '이름', '산출 과목', '평균 등급', '등급 석차', 'z점수 평균', 'z점수 석차'];
  const cell = (i) => `<td class="${i > 1 ? 'r' : ''}"><i></i></td>`;
  app.innerHTML = `<section class="gyo-full pm">${workHeader('진급반', { status: '<span class="pm-quiet">계산 중</span>', action: `<button type="button" id="stop-rank" class="${btnGhost}">멈추기</button>` })}<div class="pm-wrap"><div class="pm-main">
    <div class="pm-progress" id="pm-ranking"><div><b>성적 순위를 계산하고 있어요</b><span id="pm-count"></span></div><div class="pm-meter"><i id="pm-meter"></i></div><p class="pm-stepline" id="pm-stepline"></p></div>
    <table class="pm-table pm-rank pm-skel"><thead><tr>${cols.map((c, i) => `<th class="${i > 1 ? 'r' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${`<tr>${cols.map((c, i) => cell(i)).join('')}</tr>`.repeat(10)}</tbody></table></div></div></section>`;
  const $ = (id) => document.getElementById(id);
  const draw = ({ step = 0, done = 0, total = 0 }) => {
    $('pm-stepline').innerHTML = steps.map((t, i) => `<span class="pm-ok ${i < step ? '' : i === step ? 'warn' : 'wait'}">${t}</span>`).join('');
    $('pm-count').textContent = total ? `${total}명 중 ${done}명` : '';
    $('pm-meter').style.width = `${((step + (total ? done / total : 0) / 2) / steps.length) * 100}%`;
  };
  draw({});
  listen((p) => { if (p.kind === 'rank' && $('pm-ranking')) draw(p); });
  $('stop-rank').addEventListener('click', () => { location.hash = '#/promote/subjects'; });
}

export async function renderPromote(data, ctx) {
  const { app, api, path, esc, btn, btnGhost, workHeader, run, printPages, renderSide, action } = ctx;
  styles();
  listen(null);
  const tab = TABS[location.hash] ?? 'board';
  const $ = (id) => document.getElementById(id);
  const { list, classes, courses } = data;
  const people = new Map(list.map((s) => [s.no, s]));
  const newIds = new Map((data.numbers??[]).map(r=>[r.prev_no,r.new_student_no]));
  const idText = no=>newIds.has(no)?no+' → '+newIds.get(no):no;
  const plan = Object.fromEntries(list.filter((s) => s.room).map((s) => [s.no, s.room]));
  const placed = list.some((s) => s.room);
  if (action === 'choose' || (tab === 'board' && !placed && !courses.length && !ui.compare && !ui.pending)) {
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
    const files = data.files ?? [], failed = data.failed ?? [];
    const bindRemoval = rows => {
      document.querySelectorAll('.pm-files tbody tr').forEach((tr,i)=>{
        const f=rows[i];
        if(!f)return;
        const b=document.createElement('button');
        b.type='button';b.className='pm-bad ml-2';b.textContent='삭제';
        b.setAttribute('aria-label',f.name+' 삭제');
        b.onclick=async()=>{
          if(!confirm(f.name+' 업로드 내역을 삭제할까요?\n'+(f.error?'읽지 못한 파일 목록에서 지워요.':'이 파일에서 읽은 성적을 빼고 순위를 다시 계산해요.')+' 원본 엑셀은 유지돼요.'))return;
          await run('remove-score',{name:f.name,failed:!!f.error,error:f.error});
        };
        tr.cells[0].append(b);
      });
    };
    const rooms = (await api.getSchool()).school?.classes?.[data.grade - 2];
    if (location.hash !== ctx.hash) return;
    // 파일별 줄: 읽었어요 · 경고(번호 빈칸 1명) · 읽는 중 · 기다리는 중 · 못 읽은 이유 (136:3849 · 158:8647 · 158:8873)
    const stateOf = (f) => {
      if (f.error) { const [why, ...how] = f.error.replace(/\.$/, '').split('. '); return `<span class="pm-ok bad">${esc(why)}</span>${how.length ? `<small>${esc(how.join('. '))}</small>` : ''}`; }
      if (f.state === 'reading') return '<span class="pm-ok warn">읽는 중</span>';
      if (f.state === 'waiting') return '<span class="pm-ok wait">기다리는 중</span>';
      return f.warnings?.length ? `<span class="pm-ok warn">${esc(f.warnings.join(' · '))}</span>` : '<span class="pm-ok">읽었어요</span>';
    };
    const compact = (rows, wide) => `<table class="pm-table pm-files compact ${wide ? 'wide' : ''}"><thead><tr><th>파일</th><th class="r">학생</th><th class="r">과목</th><th class="pm-state">상태</th></tr></thead>
      <tbody>${rows.map((f) => `<tr class="${f.error ? 'bad' : f.state === 'waiting' ? 'wait' : ''}"><td>${esc(f.name)}</td><td class="r">${f.students ?? '—'}</td><td class="r">${f.subjects ?? '—'}</td><td class="pm-state">${stateOf(f)}</td></tr>`).join('')}</tbody></table>`;
    // 읽는 동안 프로그램 안쪽이 파일마다 소식을 보낸다. [멈추기]는 다음 파일 앞에서 멈춘다
    const reading = ({ files: now, index }) => {
      const n = now.length;
      page(`<span class="pm-quiet">${n}개 중 ${index + 1}개 읽는 중</span>`, button('stop-read', '멈추기'),
        `<div class="pm-progress" id="pm-reading"><div><b>${esc(now[index].name.replace(/\.xlsx$/i, '').split('_')[0])} 파일을 읽고 있어요</b><span>${index + 1} / ${n}</span></div><div class="pm-meter"><i id="pm-meter"></i></div></div>
        ${compact(now, now.some((f) => f.error))}`,
        '<footer class="pm-bar"><em>다 읽으면 반영할 과목을 고를 수 있어요</em><span>성적은 이 PC에만 저장돼요</span></footer>');
      $('pm-meter').style.width = `${((index + 1) / n) * 100}%`;
      $('stop-read').addEventListener('click', (e) => { e.target.disabled = true; api.stopSchoolTask(); });
    };
    const load = async (payload) => {
      const off = api.onSchoolProgress((step) => { if (step.kind === 'scores' && location.hash === ctx.hash) reading(step); });
      let res;
      try { res = await api.schoolTask(path, 'promote', 'import', payload); } finally { off(); }
      if (location.hash !== ctx.hash) return;
      if (res.error || res.canceled) {
        if (!res.error && !$('pm-reading')) return;
        await run();
        if ($('task-error')) $('task-error').textContent = res.error ?? '';
        return;
      }
      renderPromote(res, { ...ctx, action: 'import' });
    };
    const guide = `<details class="pm-guide"><summary>임시 양식 보기</summary>첫 시트 맨 위에 1학년 1반처럼 적고, 다음 줄에 번호, 이름, 학년, 학기, 교과, 과목, 단위, 석차등급, 성취도, 원점수, 평균, 표준편차, 인원, 학교지정(예)을 넣어요. 학생별 한 과목에 한 줄입니다.</details>`;
    if (!courses.length && !failed.length) {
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
        if (paths.length) load({ paths });
      });
      $('pick-scores').addEventListener('click', () => load());
      return;
    }
    if (failed.length) {
      const all = [...files, ...failed].sort((a, b) => (a.room ?? 99) - (b.room ?? 99) || a.name.localeCompare(b.name, 'ko'));
      const known = failed.map((f) => f.room).filter(Boolean);
      page(`<span class="pm-bad">못 읽은 파일 ${failed.length}</span>`, button('add-scores', '다시 올리기', true),
        `<p class="pm-banner bad pm-banner-top">파일 ${failed.length}개를 못 읽었어요. 이유를 고친 뒤 그 파일만 다시 올려 주세요</p>${compact(all, true)}`,
        `<footer class="pm-bar"><b>읽은 파일 ${files.length}개 · 학생 ${data.students.length}명</b><span class="pm-bad">${known.length === failed.length ? `${known.map((r) => r + '반').join('·')} 파일이 더 필요해요` : `파일 ${failed.length}개를 다시 올려 주세요`}</span></footer>`);
      bindRemoval(all);
      $('add-scores').addEventListener('click', () => load({ add: true }));
      return;
    }
    const terms = [...new Set(files.flatMap((f) => Object.keys(f.terms)))].sort();
    const issues = list.filter((s) => s.only === '이름 불일치' || (data.subjects.length && s.only) || s.science?.length);
    const warned = files.filter((f) => f.warnings.length).length;
    const metric = (name, n, unit) => `<div><dt>${name}</dt><dd>${n}<small>${unit}</small></dd></div>`;
    page(issues.length + warned ? `<span class="pm-warn">확인할 것 ${issues.length + warned}</span>` : '',
      button('add-scores', '파일 더 올리기') + link('#/promote/subjects', '다음: 반영 과목', true),
      `<dl class="pm-metrics">${metric('파일', files.length, '개')}${metric('학생', data.students.length, '명')}${metric('과목', courses.length, '개')}${metric('학기', terms.length, terms.length ? `개 (${terms[0]} ~ ${terms.at(-1)})` : '개')}</dl>
      <table class="pm-table pm-files"><thead><tr><th>파일</th><th>반</th><th class="r">학생</th>${terms.map((t) => `<th class="r">${t}</th>`).join('')}<th class="pm-state">상태</th></tr></thead>
      <tbody>${files.map((f) => `<tr><td>${esc(f.name)}</td><td class="g">${f.grade}학년 ${f.room}반</td><td class="r">${f.students}</td>${terms.map((t) => `<td class="r">${f.terms[t] ?? '—'}</td>`).join('')}<td class="pm-state">${stateOf(f)}</td></tr>`).join('')}</tbody></table>
      ${issues.length ? `<details class="pm-issues" open><summary>확인할 학생 ${issues.length}명 · 성적과 수강신청 중 한쪽에만 있어도 배정 대상이에요</summary>
        <table class="pm-table"><thead><tr><th>학번</th><th>이름</th><th>자료 대조</th><th>선수 과목 확인 (과학 Ⅱ, 참고용)</th></tr></thead><tbody>${issues.map((s) => `<tr><td class="g">${esc(s.no)}</td><td>${esc(s.name)}</td><td>${s.only || '일치'}</td><td>${esc(s.science.join(', '))}</td></tr>`).join('')}</tbody></table></details>` : ''}
`,
      `<footer class="pm-bar"><b>${data.grade - 1}학년 ${new Set(files.map((f) => f.room)).size}개 반 · 학생 ${data.students.length}명 · 과목 ${courses.length}개</b><span>성적은 이 PC에만 저장돼요</span></footer>`);
    bindRemoval(files);
    $('add-scores').addEventListener('click', () => load({ add: true }));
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
        ? `<div class="pm-card open"><div class="pm-card-head"><b>${title}</b><span>${hint}</span><button type="button" class="pm-soft" data-reset="${key}">기본값으로</button><button type="button" class="pm-chev up" data-toggle="${key}" aria-label="접기"></button></div>${inner}</div>`
        : `<button type="button" class="pm-card" data-toggle="${key}"><b>${title}</b><span>${summary}</span><i class="pm-chev"></i></button>`);
      const field = (id, v) => `<input id="${id}" class="pm-in" type="number" value="${v ?? ''}">`;
      const conv = conversions.length ? `<div class="pm-conv"><span>성취도</span><span>등급</span><span>원점수</span><span>z점수</span><span></span>
        ${conversions.map((c, i) => `<b>${esc(c.level)}</b>${field('grade' + i, c.grade)}${field('raw' + i, c.raw)}${field('z' + i, c.z)}<span>${i === Math.min(1, conversions.length - 1) ? '바꾸면 순위를 다시 계산해요' : ''}</span>`).join('')}</div>
        <p class="pm-hint mt-3">${data.scale === 9 ? '성적 파일이 9등급제라 엑셀 매크로 값을 기본값으로 넣었어요.' : '성적 파일이 5등급제라 5등급제 기본값이에요. 9등급제 파일이면 엑셀 매크로 값(A 1·100·1.7 · B 3·80·0.74 · C 5·50·−0.74)이 들어가요.'}</p>` : '<p class="pm-hint">성취도만 있는 과목이 없어요.</p>';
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
      if (t.dataset.reset === 'conv') conversions.forEach((c) => Object.assign(c, { grade: null, raw: null, z: null }, data.defaults?.find((d) => d.level === c.level))); // 등급제에 맞춘 기본값 (369:19554)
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
      <tbody>${[...data.students].filter((s) => (idText(s.no) + s.name).includes(ui.query)).sort((a, b) => (a[ui.sort] ?? Infinity) - (b[ui.sort] ?? Infinity) || a.no.localeCompare(b.no))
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

  // 배정 조건 띠: 반 배정 화면과 자동 배정 중 화면이 같이 쓴다
  const cond = (rules, n, tail, lead = '') => {
    const limits = rules?.limits ?? {};
    const gender = Math.max(...['남', '여'].map((k) => (limits[k]?.length ? limits[k].length : n)));
    const subjects = Object.keys(limits).filter((k) => k !== '남' && k !== '여').length;
    return `<div class="pm-cond"><b>배정 조건</b><span>과목별 가능 반 ${subjects} · ${rules?.school === '남' || rules?.school === '여' ? rules.school + '고' : '성별 가능 반 ' + gender} · 분리 필요 학생 ${(rules?.pairs ?? []).length}쌍</span>${lead}<span class="pm-legend">${dot('남')}남 ${dot('여')}여</span>${tail}</div>`;
  };
  // 자동 배정 중 (161:9593): 프로그램 안쪽이 단계와 반별 인원을 보낸다. [멈추기]를 누르면 결과를 버린다
  function assigning(rules) {
    const n = Math.max(1, Math.min(99, rules?.count | 0 || classes.length));
    const rooms = Array.from({ length: n }, (_, i) => i + 1);
    const steps = ['갈 수 있는 반이 적은 학생부터 넣기', '반 인원 맞추기', '반 평균 성적 맞추기', '분리 필요 학생 확인'];
    page('', button('stop-assign', '멈추기'), `${cond(rules, n, '<i class="pm-chev"></i>')}
      <div class="pm-progress pm-boxed" id="pm-assigning"><div><b>반을 나누고 있어요</b><span>학생 ${list.length}명 · 반 ${n}개</span></div><div class="pm-meter"><i id="pm-meter"></i></div><p class="pm-stepline" id="pm-stepline"></p></div>
      <div class="pm-fill" id="pm-fill">${rooms.map((r) => `<div><b>${r}반</b><span>0명</span><i><em></em></i></div>`).join('')}</div>
      <div class="pm-fill pm-skel-cols">${rooms.map(() => `<div>${'<i></i>'.repeat(7)}</div>`).join('')}</div>`);
    app.querySelectorAll('.pm-fill').forEach((el) => { el.style.gridTemplateColumns = `repeat(${n},minmax(0,1fr))`; });
    const draw = ({ step = 0, sizes = [], total = list.length }) => {
      $('pm-stepline').innerHTML = steps.map((t, i) => `<span class="pm-ok ${i < step ? '' : i === step ? 'warn' : 'wait'}">${t}</span>`).join('');
      $('pm-meter').style.width = `${Math.min(100, (step + 1) * 30)}%`;
      const target = Math.ceil(total / n) || 1;
      [...$('pm-fill').children].forEach((c, i) => {
        const k = sizes[i] ?? 0;
        c.querySelector('span').textContent = `${k}명`;
        c.querySelector('em').style.width = `${Math.min(100, (k / target) * 100)}%`;
        c.classList.toggle('full', k >= target);
      });
    };
    draw({});
    listen((p) => { if (p.kind === 'assign' && $('pm-assigning')) draw(p); });
    $('stop-assign').addEventListener('click', () => renderPromote(data, { ...ctx, action: 'get' }));
  }

  async function compare(rules, current = false) {
    if (!current) assigning(rules);
    const res = await api.schoolTask(path, 'promote', 'compare', { rules, current });
    listen(null);
    if (location.hash !== ctx.hash || (!current && !$('pm-assigning'))) return; // 다른 화면으로 갔거나 [멈추기]
    if (res.error) {
      if (!current) await renderPromote(data, { ...ctx, action: 'get' });
      if ($('task-error')) $('task-error').textContent = res.error;
      return;
    }
    ui.compare = { res, rules, current };
    ui.panel = null;
    renderPromote(data, { ...ctx, action: 'get' });
  }

  // ── 조건 ──
  if (tab === 'rules') {
    const rules = structuredClone(data.rules ?? {});
    rules.count ??= 3; rules.limits ??= {}; rules.pairs ??= []; rules.whole ??= [];
    // 학생 쌍과 명단 (피그마 363:19297): 분리 필요도 운동부·쌍둥이·같은 반 희망처럼 두 학번씩, 엑셀 한 번으로 네 칸
    const fields = [['pairs', '분리 필요 (필수)'], ['sports', '운동부', 'sportMode'], ['twins', '쌍둥이', 'twinMode'], ['together', '같은 반 희망']];
    const rooms = () => Array.from({ length: Math.max(0, Math.min(99, rules.count | 0)) }, (_, i) => i + 1);
    const chips = (key) => rooms().map((n) => { const on = !rules.limits[key]?.length || rules.limits[key].includes(n); return `<button type="button" class="pm-chip ${on ? 'on' : ''}" data-key="${esc(key)}" data-n="${n}" aria-pressed="${on}">${n}</button>`; }).join('');
    const male = list.filter((s) => s.gender === '남').length, female = list.filter((s) => s.gender === '여').length;
    const limited = () => Object.keys(rules.limits).filter((k) => k !== '남' && k !== '여');
    // 기본은 분리 (예전 기본값 info=명단만도 분리로 읽는다, 피그마 499:22466)
    const modeSelect = (id) => { const on = !rules[id] || rules[id] === 'info' ? 'apart' : rules[id]; return `<select aria-label="${id === 'sportMode' ? '운동부' : '쌍둥이'} 배정 방법" id="${id}">${[['apart', id === 'sportMode' ? '분리 · 많으면 고르게' : '분리 필수'], ['same', '같은 반 희망'], ['list', '명단만']].map(([v, l]) => `<option value="${v}" ${on === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`; };
    const section = (title, sub, body) => `<section class="pm-rule"><div><h2>${title}</h2><p>${sub}</p></div><div>${body}</div></section>`;
    const read = () => ({ ...rules, sportMode: $('sportMode').value, twinMode: $('twinMode').value,
      ...Object.fromEntries(fields.map(([k]) => [k, $(k).value.split('\n').filter((l) => l.trim()).map((l) => l.trim().split(/[,\s]+/))])) });
    // 다시 그리기 전에 칸에 적은 것을 rules에 받아 둔다 (안 그러면 칩·학교 유형을 누를 때 적은 학번이 지워진다)
    const sync = () => Object.assign(rules, read());
    // 저장하면 반 수·과목에 맞춰 다시 찾은 통반 안으로 안 목록만 바꾼다 (입력 칸 포커스를 지키려고 전체를 다시 그리지 않는다)
    const save = async () => {
      const res = await quiet('rules', sync());
      if (res?.whole) { data.whole = res.whole; if ($('pm-cases')) $('pm-cases').innerHTML = casesHtml(); }
    };
    // 통반 안내 (피그마 608:24636): 켠 과목마다 모이는 반, 통반이 아닌 학생이 가는 반
    const wholeNote = () => {
      const on = rules.whole.filter((k) => rules.limits[k]?.length);
      if (!on.length) return '';
      const rest = rooms().filter((n) => !on.some((k) => rules.limits[k].includes(n)));
      const others = list.filter((s) => !on.some((k) => s.choices.includes(k))).length;
      return `<p class="pm-hint">통반을 켜면 고른 반은 이 과목 학생으로만 채워요.${on.map((k) => `<br>${esc(nameOf(k))} 학생 ${data.subjects.find((c) => c.key === k)?.count ?? 0}명이 ${rules.limits[k].join('·')}반에 모여요.`).join('')}${others ? `<br>다른 학생 ${others}명${rest.length ? `은 ${rest.join('·')}반으로 가요.` : '이 갈 반이 없어요. 반을 줄여 주세요.'}` : ''}</p>`;
    };
    // 통반 안 목록 (피그마 608:24636): 지금 칸과 같은 안은 '고른 안'
    const casesHtml = () => {
      const w = data.whole ?? { cases: [], everyone: [] };
      const same = (c) => c.subjects.length === rules.whole.length && c.subjects.every((x) => rules.whole.includes(x.key) && rules.limits[x.key]?.join() === x.rooms.join());
      const rows = w.cases.map((c, i) => `<div class="pm-case ${same(c) ? 'on' : ''}"><b>안 ${i + 1}</b><div><span>${c.subjects.map((x) => `${esc(x.name)} ${x.rooms.join('·')}반`).join(' · ')}</span><small>통반 ${c.covered}명 · 반 인원 ${c.min === c.max ? c.min : c.min + '~' + c.max}명</small></div>${same(c) ? '<span class="pm-kind on pm-picked">고른 안</span>' : `<button type="button" class="pm-soft" data-case="${i}">이 안으로</button>`}</div>`).join('');
      const all = w.everyone.length ? `<p class="pm-hint">${w.everyone.slice(0, 3).map(esc).join('·')}${w.everyone.length > 3 ? ' 등' : ''} ${w.everyone.length}과목은 모두 들어서 어느 반이든 통반이에요.</p>` : '';
      return (w.cases.length ? `<p class="pm-hint">수강신청 결과로 찾은 안 ${w.cases.length}개 · 통반 학생이 많은 안부터</p>${rows}` : `<p class="pm-hint">반 ${rules.count}개에 맞는 통반 안이 없어요. 반 수를 바꾸면 다시 찾아요.</p>`) + all;
    };
    function draw() {
      const school = rules.school ?? '공학';
      const options = data.subjects.filter((c) => !limited().includes(c.key));
      const adding = ui.adding && options.find((c) => c.key === ui.adding) ? ui.adding : options[0]?.key;
      $('pm-rules').innerHTML = section('진급반 수', `${data.grade}학년 반 수`, `<div class="pm-row"><input id="count" class="pm-in pm-count" type="number" min="1" max="99" value="${rules.count}"><b>반</b><span class="pm-hint">반마다 ${rules.count > 0 ? Math.round(list.length / rules.count) : '—'}명쯤 돼요</span></div>`)
        + section('통반', '한 반이 같은 과목을 함께 들어요', `<div class="pm-row" role="group" aria-label="통반">${[[false, '안 함'], [true, '통반으로 편성']].map(([v, l]) => `<button type="button" class="pm-kind ${!!rules.wholeOn === v ? 'on' : ''}" data-whole-on="${v}" aria-pressed="${!!rules.wholeOn === v}">${l}</button>`).join('')}</div>${rules.wholeOn ? `<div id="pm-cases" class="pm-cases">${casesHtml()}</div>` : ''}`)
        + section('과목별 배정 가능 반', '이 과목을 고른 학생은 고른 반에만 가요', limited().map((k) => `<div class="pm-row"><b class="pm-name">${esc(nameOf(k))}</b><span class="pm-count-n">${data.subjects.find((c) => c.key === k)?.count ?? 0}명</span>${chips(k)}<button type="button" class="pm-kind pm-whole ${rules.whole.includes(k) ? 'on' : ''}" data-whole="${esc(k)}" aria-pressed="${rules.whole.includes(k)}">통반</button><button type="button" class="pm-x" data-drop="${esc(k)}" aria-label="${esc(nameOf(k))} 빼기">×</button></div>`).join('')
          + (ui.adding !== '' && options.length ? `<div class="pm-add"><div class="pm-row"><select id="add-subject" aria-label="과목">${options.map((c) => `<option value="${esc(c.key)}" ${c.key === adding ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><span class="pm-hint">${options.find((c) => c.key === adding)?.count ?? 0}명</span></div>
            <div class="pm-row">${rooms().map((n) => `<label class="pm-box"><input type="checkbox" class="pm-check" data-room="${n}">${n}반</label>`).join('')}</div>
            <div class="pm-row"><span class="pm-hint" id="add-note">반을 골라 주세요</span><button type="button" id="add-cancel" class="pm-text">취소</button><button type="button" id="add-ok" class="${btnGhost}">넣기</button></div></div>`
            : `<div class="pm-row">${options.length ? '<button type="button" id="add-limit" class="pm-soft">+ 과목 더하기</button>' : ''}<span class="pm-hint">${data.subjects.length ? `${data.grade}학년 수강신청 결과에서 읽었어요` : '수강신청 결과를 올리면 과목이 보여요'}</span></div>`)
          + wholeNote())
        + section('성별 배정 가능 반', '남학생·여학생이 갈 수 있는 반', `<div class="pm-row" role="group" aria-label="학교 유형">${[['공학', '남녀공학'], ['남', '남고'], ['여', '여고']].map(([v, l]) => `<button type="button" class="pm-kind ${school === v ? 'on' : ''}" data-school="${v}" aria-pressed="${school === v}">${l}</button>`).join('')}</div>`
          + (school === '공학' ? `<div class="pm-row"><b class="pm-name">${dot('남')}남학생</b><span class="pm-count-n">${male}명</span>${chips('남')}</div><div class="pm-row"><b class="pm-name">${dot('여')}여학생</b><span class="pm-count-n">${female}명</span>${chips('여')}</div>`
            : `<p class="pm-hint">${school}학생 ${list.length}명 · ${school}학생만 있는 학교라 성별로 반을 나누지 않아요</p>`))
        + section('학생 쌍과 명단', '분리 필요·운동부·쌍둥이·같은 반 희망', `<div class="pm-row"><button type="button" id="rule-template" class="pm-soft">양식 내려받기</button><button type="button" id="rule-import" class="pm-soft">엑셀 올리기</button><span class="pm-hint">한 파일로 네 칸을 한 번에 채워요</span></div>
          <p id="rule-status" role="status" class="pm-hint"></p><div class="pm-fields">${fields.map(([key, label, modeId]) => `<div><div class="pm-row"><label for="${key}"><b>${label}</b></label>${modeId ? modeSelect(modeId) : ''}</div>
          <textarea rows="3" id="${key}" placeholder="${key === 'sports' ? '20101' : '20101 20102'}" title="${key === 'sports' ? '한 줄에 한 명' : '한 줄에 두 학번'}">${esc((rules[key] || []).map((p) => p.join(' ')).join('\n'))}</textarea></div>`).join('')}</div>
          <p class="pm-hint" id="rule-apart-note">자동 배정은 이름이 같은 학생(동명이인·이름 같음)도 다른 반으로 나눠요. 운동부가 반 수보다 많으면 반마다 고르게 나눠요.</p>
          ${data.preferred && placed ? `<p class="pm-hint">같은 반 희망 ${data.preferred - data.unmet.length}/${data.preferred}쌍 반영</p>${data.unmet.length ? `<details><summary>미반영 명단</summary>${data.unmet.map((pair) => pair.map((no) => esc(no + ' ' + (people.get(no)?.name ?? ''))).join(' · ')).join('<br>')}</details>` : ''}` : ''}`);
    }
    page('', button('assign', '자동 배정', true), `${data.warning ? `<p class="pm-banner bad">${esc(data.warning)}</p>` : ''}<div id="pm-rules" class="pm-rules"></div>`);
    draw();
    const box = $('pm-rules');
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      sync();
      const d = t.dataset;
      if (d.n) {
        const all = rooms(), n = +d.n;
        let on = rules.limits[d.key]?.length ? [...rules.limits[d.key]] : [...all];
        on = on.includes(n) ? on.filter((x) => x !== n) : [...on, n].sort((a, b) => a - b);
        if (!on.length) return; // 갈 수 있는 반이 하나는 있어야 한다
        if (on.length === all.length && (d.key === '남' || d.key === '여')) delete rules.limits[d.key]; else rules.limits[d.key] = on;
      } else if (d.drop) { delete rules.limits[d.drop]; rules.whole = rules.whole.filter((k) => k !== d.drop); }
      else if (d.whole) { if (rules.whole.includes(d.whole)) rules.whole = rules.whole.filter((k) => k !== d.whole); else { rules.whole = [...rules.whole, d.whole]; rules.wholeOn = true; } }
      else if (d.wholeOn) { rules.wholeOn = d.wholeOn === 'true'; if (!rules.wholeOn) { for (const k of rules.whole) delete rules.limits[k]; rules.whole = []; } } // 안 함: 통반으로 넣은 과목 줄을 지운다
      else if (d.case) { // 고른 안으로 과목별 가능 반과 통반을 채운다. 앞서 통반이던 과목 줄은 지운다
        const c = data.whole.cases[+d.case];
        for (const k of rules.whole) delete rules.limits[k];
        for (const x of c.subjects) rules.limits[x.key] = x.rooms;
        rules.whole = c.subjects.map((x) => x.key);
      }
      else if (d.school) { if (d.school === '공학') delete rules.school; else { rules.school = d.school; delete rules.limits['남']; delete rules.limits['여']; } } // 남고·여고면 성별로 반을 나누지 않는다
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
      sync();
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
      const typed = Object.fromEntries(fields.map(([k]) => [k, $(k).value]));
      for (const [k] of fields) {
        const lines = typed[k].split('\n').filter((l) => l.trim());
        const seen = new Set(lines.map((l) => l.trim().split(/[,\s]+/).sort().join()));
        for (const ids of res[k]) if (!seen.has(ids.slice().sort().join())) lines.push(ids.join(' '));
        rules[k] = lines.map((l) => l.trim().split(/[,\s]+/));
      }
      rules.sportMode = $('sportMode').value; rules.twinMode = $('twinMode').value;
      draw();
      $('rule-status').textContent = (res.issues.length ? '제외한 항목 — ' + res.issues.join(' / ') + ' · ' : '') + fields.map(([k, l]) => l.replace(' (필수)', '') + ' ' + res[k].length + (k === 'sports' ? '명' : '쌍')).join(' · ') + (res.duplicates ? ' · 중복 ' + res.duplicates + '건 제외' : '') + ' — 기존 입력과 합쳤어요.';
      save();
    }
    // 자동 배정은 반 배정 탭에서 돌린다 (자동 배정 중 화면 161:9593)
    $('assign').addEventListener('click', () => { ui.pending = read(); location.hash = '#/promote'; });
    return;
  }

  // ── 진급자료 ──
  if (tab === 'export') {
    const rows = data.numbers;
    const grade = data.grade;
    const groups = classes.map((n) => [n, (rows ?? []).filter((r) => r.new_class === n)]).filter(([, g]) => g.length);
    const shown = groups.filter(([n]) => !ui.room || n === ui.room);
    const reasons = placed ? data.blocked ?? [] : [];
    // 진급번호를 붙일 수 없는 이유와 고치러 가는 곳 (피그마 576:26177)
    const blockedBox = `<div class="pm-blocked"><h2>아직 진급번호를 붙일 수 없어요</h2><p>아래 이유를 해결하면 반마다 이름순으로 진급번호를 붙여요.</p><ul>${reasons.map((r) => `<li class="${r.level ?? ''}"><b>${esc(r.label)}${r.count ? ' ' + r.count + '명' : ''}</b>${r.names.length ? `<span>예: ${r.names.map(esc).join(' · ')}</span>` : ''}${r.note ? `<span>${esc(r.note)}</span>` : ''}${r.go ? `<a href="${r.go}">${r.go === '#/promote' ? '반 배정 보기' : r.go === '#/promote/rules' ? '조건 보기' : '성적 보기'}</a>` : ''}</li>`).join('')}</ul></div>`;
    const body = !rows && reasons.length ? blockedBox : !rows
      ? `<div class="pm-empty">${appearance.art('inspect', 96)}<h2>아직 진급번호를 붙일 수 없어요</h2><p>${placed ? '반 배정에서 미배정·조건 위반 학생을 먼저 해결해 주세요' : '반 배정을 마치면 반마다 이름순으로 진급번호가 붙어요'}</p>${link('#/promote', '반 배정 보기')}</div>`
      : `<div class="pm-tools"><div class="pm-rooms"><button type="button" data-room="0" aria-pressed="${!ui.room}">전체 <span>${rows.length}</span></button>${groups.map(([n, g]) => `<button type="button" data-room="${n}" aria-pressed="${ui.room === n}">${n}반 <span>${g.length}</span></button>`).join('')}</div>
        <span class="pm-hint">${data.applied ? '학생 자료에 넘겼어요 · ' : ''}진급번호는 반마다 이름순으로 매겨요</span></div>
        <div class="pm-ids"><b>학번 대조</b><input id="pm-id-query" type="search" class="pm-search" aria-label="이름, 구학번 또는 신학번 검색" placeholder="이름, 구학번 또는 신학번 검색"><span class="pm-digits" role="group" aria-label="신학번 자리수"><span>신학번</span>${[5, 4].map((n) => `<button type="button" data-digits="${n}" aria-pressed="${data.digits === n}">${n}자리</button>`).join('')}</span>${button('pm-neis-open','나이스 양식 채우기')}</div>
        <table class="pm-table pm-crosscheck"><thead><tr><th>성명</th><th>구학번</th><th>신학번</th><th>진급반</th><th class="r">번호</th></tr></thead>
        ${shown.map(([n,g])=>`<tbody><tr class="pm-group"><td colspan="5"><b>${grade}학년 ${n}반</b><span>${g.length}명 · 남 ${g.filter(r=>people.get(r.prev_no)?.gender==='남').length} · 여 ${g.filter(r=>people.get(r.prev_no)?.gender==='여').length}</span></td></tr>${g.map(r=>`<tr data-student-id="${esc([r.name,r.prev_no,r.new_student_no].join(' '))}"><td><b>${esc(r.name)}</b></td><td>${esc(r.prev_no)}</td><td><b>${esc(r.new_student_no)}</b></td><td>${grade}학년 ${n}반</td><td class="r">${r.new_number}</td></tr>`).join('')}</tbody>`).join('')}</table><p id="pm-no-id" hidden>일치하는 학생이 없어요.</p>`;
    page(rows ? `${rows.length}명` : '', rows ? button('export', '진급자료 저장') + button('apply', '학생 자료로 넘기기', true) : '', body);
    $('pm-main').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) { ui.room = +b.dataset.room; renderPromote(data, { ...ctx, action: 'get' }); } });
    $('pm-id-query')?.addEventListener('input',e=>{
      const q=e.target.value.trim();
      let count=0;
      for(const group of app.querySelectorAll('.pm-crosscheck tbody')){
        const before=count;
        for(const tr of group.querySelectorAll('[data-student-id]')){
          tr.hidden=!tr.dataset.studentId.includes(q);
          if(!tr.hidden)count++;
        }
        group.hidden=before===count;
      }
      $('pm-no-id').hidden=!!count;
    });
    $('pm-neis-open')?.addEventListener('click',async()=> (await import('./promotion-neis.mjs')).openNeis({api,path,rows,esc}));
    for (const b of app.querySelectorAll('[data-digits]')) b.addEventListener('click', () => { if (data.digits !== +b.dataset.digits) run('digits', { digits: +b.dataset.digits }); }); // 피그마 636:25063
    $('export')?.addEventListener('click', () => run('export'));
    $('apply')?.addEventListener('click', async () => { if (confirm('기존 진급자료를 현재 배정안으로 바꿀까요?')) { await run('apply'); renderSide(); } });
    return;
  }

  // ── 학생별 성적 · 인쇄 미리보기 ──
  if (tab === 'student' || tab === 'paper' || tab === 'print') {
    const ranked = [...list].sort((a, b) => (a.gradeRank ?? Infinity) - (b.gradeRank ?? Infinity));
    const s = people.get(ui.student) ?? ranked[0];
    if (!s) { location.hash = '#/promote/scores'; return; }
    const total = data.students.length;
    const avgOf = (p) => { const mates = list.filter((m) => roomOf(m.no) === roomOf(p.no)); return p.report.terms.map(([t]) => { const v = mates.map((m) => m.report.terms.find(([x]) => x === t)?.[1]).filter((n) => n != null); return [t, v.length ? v.reduce((a, b) => a + b, 0) / v.length : null]; }); };
    const none = '<p class="pm-hint">산출할 등급이 없어요.</p>';
    const radarOf = (p) => (p.report.groups.some(([, n]) => n != null) ? radar(p.report.groups) : none);
    const lineOf = (p, a) => (p.report.terms.length ? line(p.report.terms, a) : none);
    if (tab === 'student') {
      const charts = `<div class="pm-charts"><figure><figcaption><b>과목군별 평균 등급</b><span>바깥쪽이 1등급</span></figcaption>${radarOf(s)}</figure>
        <figure><figcaption><b>학기별 등급</b><span class="pm-legend"><i class="own"></i>${esc(s.name)} <i class="avg"></i>반 평균</span></figcaption>${lineOf(s, avgOf(s))}</figure></div>`;
      app.innerHTML = `<section class="gyo-full pm"><div class="gyo-title"><a href="#/promote" class="pm-crumb">진급반</a><span class="pm-crumb">/</span><h1>${esc(s.name)}</h1><span class="pm-crumb">${esc(s.no)}</span>
        <div class="ml-auto flex items-center gap-2"><a href="#/promote/print" id="whole" class="${btnGhost}">${roomOf(s.no)}반 전체 인쇄</a><a href="#/promote/paper" id="single" class="${btnGhost}">인쇄</a></div></div>
        <div class="pm-main"><p role="alert" id="task-error" class="pm-error"></p><dl class="pm-metrics"><div><dt>등급 석차</dt><dd>${s.gradeRank ?? '—'}<small>/ ${total}명</small></dd></div><div><dt>z점수 석차</dt><dd>${s.zRank ?? '—'}<small>/ ${total}명</small></dd></div></dl>${charts}</div></section>`;
      ui.printRoom = roomOf(s.no);
      return;
    }
    // 종이 한 장 (162:10619 오른쪽). 미리보기와 인쇄·PDF가 같은 그림을 쓴다
    const school = (await api.getSchool()).school?.name ?? '';
    if (location.hash !== ctx.hash) return;
    const today = new Date();
    const o = ui.paper;
    const paper = (p) => {
      const groups = p.report.groups;
      return `<div class="pm-paper ${o.land ? 'land' : ''}"><h2>학생별 성적표</h2>
        <p class="pm-paper-sub">${esc(school)} · ${p.no[0]}학년 ${roomOf(p.no)}반 ${+p.no.slice(-2)}번 · ${esc(p.name)} (${esc(p.no)})</p>
        ${o.rank ? `<div class="pm-paper-rank"><span>등급 석차 ${p.gradeRank ?? '—'} / ${total}</span><span>z점수 석차 ${p.zRank ?? '—'} / ${total}</span><em>평균 등급 ${f2(p.grade)}</em></div>` : ''}
        ${o.radar || o.line ? `<div class="pm-paper-charts">${o.radar ? `<figure><figcaption><b>과목군별 평균 등급</b><span>바깥쪽이 1등급</span></figcaption>${radarOf(p)}</figure>` : ''}
          ${o.line ? `<figure><figcaption><b>학기별 등급</b>${o.avg ? `<span class="pm-legend"><i class="own"></i>${esc(p.name)} <i class="avg"></i>반 평균</span>` : ''}</figcaption>${lineOf(p, o.avg ? avgOf(p) : [])}</figure>` : ''}</div>` : ''}
        ${o.table ? `<table class="pm-paper-table"><tr><th>과목군</th>${groups.map(([g]) => `<th>${esc(g)}</th>`).join('')}</tr><tr><td>평균 등급</td>${groups.map(([, n]) => `<td>${f1(n)}</td>`).join('')}</tr></table>` : ''}
        <footer>${today.getFullYear()}. ${today.getMonth() + 1}. ${esc(school)}</footer></div>`;
    };
    // 종이: 한 장에 한 학생, 또는 두 학생(종이를 돌려 나란히)
    const sheets = (people2, one = true) => {
      const land = one ? o.land : !o.land, out = [];
      for (let i = 0; i < people2.length; i += one ? 1 : 2) out.push(`<section class="pm-sheet ${land ? 'land' : 'port'} ${one ? '' : 'two'}">${people2.slice(i, i + (one ? 1 : 2)).map(paper).join('')}</section>`);
      return out;
    };
    const savePdf = async (html, name, land) => {
      const el = document.createElement('div');
      el.id = 'school-print';
      el.innerHTML = html;
      document.body.append(el);
      try { return await api.saveTimetablePdf({ name, pageSize: 'A4', landscape: land }); } finally { el.remove(); }
    };
    const told = (res) => { const t = $('pm-print-note'); if (t && !res.canceled) t.textContent = res.error ?? 'PDF로 저장했어요'; };
    const title = (back, backLabel, name, actions) => `<div class="gyo-title"><a href="${back}" class="pm-crumb">${esc(backLabel)}</a><span class="pm-crumb">/</span><h1>${name}</h1>
      <div class="ml-auto flex items-center gap-2">${actions}</div></div>`;

    if (tab === 'paper') {
      const opts = [['rank', '석차'], ['radar', '과목군별 그래프'], ['line', '학기별 그래프'], ['table', '과목군별 등급 표'], ['avg', '반 평균 선']];
      app.innerHTML = `<section class="gyo-full pm">${title('#/promote/student', s.name, '인쇄 미리보기', button('paper-pdf', 'PDF로 저장') + button('paper-print', '인쇄', true))}
        <div class="pm-wrap"><aside class="pm-print-side"><h3>종이에 넣을 것</h3>${opts.map(([k, label]) => `<label><input type="checkbox" class="pm-check" data-opt="${k}" ${o[k] ? 'checked' : ''}>${label}</label>`).join('')}
          <h3>종이 방향</h3><div class="pm-seg" role="group"><button type="button" data-land="0" aria-pressed="${!o.land}">세로</button><button type="button" data-land="1" aria-pressed="${o.land}">가로</button></div>
          <p class="pm-hint pm-print-foot" id="pm-print-note" role="status">성적은 이 PC에서만 인쇄돼요</p></aside>
        <div class="pm-print-view"><div class="pm-print-one">${paper(s)}</div><p class="pm-hint">1 / 1쪽</p></div></div></section>`;
      const side = app.querySelector('.pm-print-side');
      side.addEventListener('change', (e) => { const k = e.target.dataset.opt; if (k) { o[k] = e.target.checked; renderPromote(data, { ...ctx, action: 'get' }); } });
      side.addEventListener('click', (e) => { const b = e.target.closest('[data-land]'); if (b) { o.land = b.dataset.land === '1'; renderPromote(data, { ...ctx, action: 'get' }); } });
      $('paper-print').addEventListener('click', () => printPages(sheets([s]).join('')));
      $('paper-pdf').addEventListener('click', async () => told(await savePdf(sheets([s]).join(''), `${s.no} ${s.name} 성적표`, o.land)));
      return;
    }

    // 학급 전체 인쇄 (162:10840): 지금 반 목록 · 학생마다 종이 미리보기 · 한 장에 한 학생씩
    const rooms = [...new Set(list.map((p) => roomOf(p.no)))].sort((a, b) => a - b);
    const room = rooms.includes(ui.printRoom) ? ui.printRoom : rooms[0];
    const members = list.filter((p) => roomOf(p.no) === room).sort((a, b) => a.no.localeCompare(b.no));
    const count = Math.ceil(members.length / (ui.one ? 1 : 2));
    app.innerHTML = `<section class="gyo-full pm">${title('#/promote/student', '진급반', '학급 전체 인쇄', button('class-pdf', 'PDF로 저장') + button('class-print', `인쇄 · ${count}장`, true))}
      <div class="pm-wrap"><aside class="pm-print-side"><h3>지금 반</h3><div class="pm-print-rooms">${rooms.map((r) => `<button type="button" data-room="${r}" aria-pressed="${r === room}"><span>${s.no[0]}학년 ${r}반</span><small>${list.filter((p) => roomOf(p.no) === r).length}명</small></button>`).join('')}</div>
        <p class="pm-hint" id="pm-print-note" role="status"></p><label class="pm-print-foot"><input type="checkbox" class="pm-check" id="one-sheet" ${ui.one ? 'checked' : ''}>한 장에 한 학생씩</label></aside>
      <div class="pm-print-view"><div class="pm-thumbs" id="pm-thumbs">${members.map((p) => `<figure><div class="pm-thumb">${paper(p)}</div><figcaption>${+p.no.slice(-2)}번 ${esc(p.name)}</figcaption></figure>`).join('')}</div>
        <p class="pm-hint" id="pm-shown"></p></div></div></section>`;
    // 아래 글: 보이는 학생 범위 (26장 중 1~8장)
    const grid = $('pm-thumbs');
    const shown = () => {
      const boxes = [...grid.children], top = grid.scrollTop, bottom = top + grid.clientHeight;
      const at = boxes.map((b, i) => [b.offsetTop - grid.offsetTop, b.offsetHeight, i + 1]);
      const full = at.filter(([y, h]) => y >= top - 1 && y + h <= bottom + 1);
      const seen = (full.length ? full : at.filter(([y, h]) => y + h > top && y < bottom)).map(([, , n]) => n);
      $('pm-shown').textContent = members.length ? `${members.length}장 중 ${seen[0] ?? 1}~${seen.at(-1) ?? members.length}장` : '';
    };
    grid.addEventListener('scroll', shown);
    shown();
    app.querySelector('.pm-print-rooms').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) { ui.printRoom = +b.dataset.room; renderPromote(data, { ...ctx, action: 'get' }); } });
    $('one-sheet').addEventListener('change', (e) => { ui.one = e.target.checked; renderPromote(data, { ...ctx, action: 'get' }); });
    $('class-print').addEventListener('click', () => printPages(sheets(members, ui.one).join('')));
    $('class-pdf').addEventListener('click', async () => told(await savePdf(sheets(members, ui.one).join(''), `${s.no[0]}학년 ${room}반 성적표`, ui.one ? o.land : !o.land)));
    return;
  }

  // ── 반 배정 ──
  if (ui.pending) { const rules = ui.pending; ui.pending = null; return compare(rules); }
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
  const allSep = []; // 분리 필요 학생 전체 쌍. 같은 반 쌍(sepPairs)은 따로 센다 (피그마 496:22466)
  for (const s of list) for (const o of s.separate ?? []) if (s.no < o && people.has(o)) { allSep.push([s.no, o]); if (plan[s.no] && plan[s.no] === plan[o]) sepPairs.push([s.no, o]); }
  const clash = new Set(sepPairs.flat());
  // 운동부·같은 반 희망 점검 (피그마 576:26177): 운동부는 나누기 조건 위반, 같은 반 희망은 다른 반이 된 쌍을 센다
  const sports = [...new Set((data.rules?.sports ?? []).flat())].filter((x) => people.has(x));
  const sportBad = sports.filter((x) => list.find((s) => s.no === x)?.problem === '조건 위반');
  const wish = (data.soft ?? []).filter(([x, y]) => people.has(x) && people.has(y));
  const wishMiss = wish.filter(([x, y]) => !plan[x] || plan[x] !== plan[y]);
  const limits = data.rules?.limits ?? {};
  const panel = ui.panel;
  const chosen = panel?.kind === 'student' ? people.get(panel.no) : null;
  const marked = new Set((panel?.kind === 'sep' ? allSep : panel?.kind === 'same' ? sum.matches : panel?.kind === 'wish' ? wish : panel?.kind === 'sport' ? sports.map((x) => [x]) : []).flat().filter((x) => people.has(x)));
  const options = (s) => (s.pinned ? [] : classes.filter((r) => r !== plan[s.no]).map((r) => ({ r, next: board.change(view, plan, { no: s.no, room: r }) })).filter((o) => o.next)
    .map((o) => ({ ...o, from: sum.rooms[o.r - 1], to: board.summary(view, o.next).rooms[o.r - 1] })));
  const row = (s) => `<button type="button" class="pm-st ${chosen?.no === s.no ? 'chosen' : ''} ${ui.subject && s.choices.includes(ui.subject) ? 'pick' : ''} ${marked.has(s.no) ? panel.kind : ''}${marked.has(s.no) && panel.kind === 'sep' && clash.has(s.no) ? ' clash' : ''}" data-no="${esc(s.no)}" draggable="${!s.pinned && !!s.room}">
    <span>${dot(s.gender)}${esc(s.name)}</span><span class="g">${f2(s.grade)}</span><small>${esc(s.no)}</small></button>`;
  // 반 카드 아래: 이 반 학생이 고른 과목을 많은 순으로 (피그마 508:23341)
  const subjectCounts = (members) => {
    const count = new Map();
    for (const s of members) for (const id of s.choices) count.set(id, (count.get(id) ?? 0) + 1);
    const rows = [...count].sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), 'ko'));
    return rows.length ? `<div class="pm-subj"><h4>선택 과목</h4>${rows.map(([id, n]) => `<p><span>${esc(nameOf(id))}</span><span>${n}명</span></p>`).join('')}</div>` : '';
  };
  const card = (n) => {
    const members = list.filter((s) => (plan[s.no] ?? 0) === n).sort((a, b) => (a.grade ?? 10) - (b.grade ?? 10) || a.name.localeCompare(b.name, 'ko'));
    const r = sum.rooms[n - 1];
    // 반 학생을 접지 않고 모두 보인다 (피그마 528:22653)
    return `<section class="pm-room" data-room="${n}"><header><b>${n ? n + '반' : '미배정'}</b><span>${members.length}명</span>
      ${r ? `<div>${dot('남')}${r.male} ${dot('여')}${r.female}<span>${f2(r.average)}</span></div>` : ''}${ui.subject ? `<p>${esc(nameOf(ui.subject))} ${members.filter((s) => s.choices.includes(ui.subject)).length}명</p>` : ''}</header>
      ${members.map(row).join('')}${subjectCounts(members)}</section>`;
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
      const whole = (data.rules?.whole ?? []).find((k) => limits[k]?.includes(r) && !chosen.choices.includes(k));
      const why = chosen.pinned ? '반이 고정돼' : key ? `${key === '남' || key === '여' ? key + '학생' : nameOf(key)} 반이 아니라` : whole ? `${nameOf(whole)} 통반이라` : '분리 필요·운동부·같은 이름 때문에';
      (blocked[why] ??= []).push(r);
    }
    const identity=data.numbers?.find(r=>r.prev_no===chosen.no);
    side = `<aside class="pm-side"><h2>${esc(chosen.name)}</h2>
      <p class="pm-sub" id="pm-student-ids">구학번 ${esc(chosen.no)} · 신학번 ${identity?esc(identity.new_student_no)+(data.applied?'':' (예정)'):'미부여'} ${dot(chosen.gender)} ${esc(chosen.gender??'')}</p>
      <p class="pm-sub">${identity?(data.applied?'학생 자료 반영 완료':'현재 배정안 기준')+' · '+data.grade+'학년 '+identity.new_class+'반 '+identity.new_number+'번':plan[chosen.no]?plan[chosen.no]+'반':'미배정'}</p>
      <dl class="pm-facts"><div><dt>평균 등급</dt><dd>${f2(chosen.grade)}</dd></div><div><dt>등급 석차</dt><dd>${chosen.gradeRank ?? '—'} / ${data.students.length}</dd></div><div><dt>z점수 평균</dt><dd>${f2(chosen.z)}</dd></div>
      <div class="pm-wide"><dt>${data.grade}학년 선택</dt><dd>${esc(chosen.choices.map(nameOf).join(' · ') || '—')}</dd></div></dl>
      <h3>옮길 수 있는 반</h3>${opts.map((o) => `<button type="button" class="pm-opt ${o === target ? 'on' : ''}" data-target="${o.r}"><b>${o.r}반</b><span>${o.from.total} → ${o.to.total}명</span>
        <small>반 평균 ${f2(o.from.average)} → ${f2(o.to.average)} · 남 ${o.to.male} 여 ${o.to.female}</small></button>`).join('')}
      ${Object.entries(blocked).map(([why, rs]) => `<p class="pm-hint">${rs.join('·')}반은 ${why} 옮길 수 없어요</p>`).join('')}
      ${opts.length && chosen.separate?.length ? '<p class="pm-okline">● 분리 필요 학생과 겹치지 않아요</p>' : ''}
      <div class="pm-side-tools">${chosen.room ? `<label><input type="checkbox" class="pm-check" data-pin="${esc(chosen.no)}" ${chosen.pinned ? 'checked' : ''}> 이 반에 고정</label>` : ''}<button type="button" id="trade" class="pm-text">맞바꿀 학생 찾기</button></div>
      <div class="pm-side-foot"><button type="button" id="pm-detail" class="${btnGhost}">성적 자세히 보기</button>${target ? `<button type="button" id="move-go" class="${btn}" data-room="${target.r}">${target.r}반으로 옮기기</button>` : ''}</div></aside>`;
  } else if (panel?.kind === 'sep') {
    const [a] = sepPairs[0] ?? [];
    const ordered = [...sepPairs, ...allSep.filter((p) => !sepPairs.some((q) => q[0] === p[0] && q[1] === p[1]))];
    side = `<aside class="pm-side"><h2>분리 필요 학생 ${allSep.length}쌍</h2><p class="pm-sub">${sepPairs.length ? `${sepPairs.length}쌍이 같은 반이에요. 한 명을 다른 반으로 옮겨 주세요` : allSep.length ? '모두 다른 반이에요' : '분리 필요 학생이 없어요'}</p>
      ${ordered.map((p) => `<div class="pm-people${clash.has(p[0]) && plan[p[0]] === plan[p[1]] ? ' clash' : ''}">${p.map(person).join('')}</div>`).join('')}${a ? `<h3>${esc(people.get(a).name)}을 옮길 수 있는 반</h3>${moveList(people.get(a))}` : ''}
      <div class="pm-side-foot">${a ? `<button type="button" class="${btn}" data-go="${esc(a)}">옮기러 가기</button>` : `<button type="button" class="${btnGhost}" data-close>닫기</button>`}</div></aside>`;
  } else if (panel?.kind === 'sport') {
    side = `<aside class="pm-side"><h2>운동부 ${sports.length}명</h2><p class="pm-sub">${sportBad.length ? `${sportBad.length}명이 운동부 나누기 조건에 맞지 않아요` : sports.length ? '운동부 조건에 맞게 나눴어요' : '조건에서 운동부를 넣으면 반마다 나눠요'}</p>
      ${sports.map((x) => `<div class="pm-people${sportBad.includes(x) ? ' clash' : ''}">${person(x)}</div>`).join('')}
      <div class="pm-side-foot">${sportBad[0] ? `<button type="button" class="${btn}" data-go="${esc(sportBad[0])}">옮기러 가기</button>` : `<button type="button" class="${btnGhost}" data-close>닫기</button>`}</div></aside>`;
  } else if (panel?.kind === 'wish') {
    side = `<aside class="pm-side"><h2>같은 반 희망 ${wish.length}쌍</h2><p class="pm-sub">${wishMiss.length ? `${wishMiss.length}쌍이 다른 반이에요. 꼭 지킬 조건은 아니에요` : wish.length ? '모두 같은 반이에요' : '조건에서 같은 반 희망을 넣을 수 있어요'}</p>
      ${[...wishMiss, ...wish.filter((p) => !wishMiss.includes(p))].map((p) => `<div class="pm-people">${p.map(person).join('')}</div>`).join('')}
      <div class="pm-side-foot">${wishMiss[0] ? `<button type="button" class="${btn}" data-go="${esc(wishMiss[0][1])}">옮기러 가기</button>` : `<button type="button" class="${btnGhost}" data-close>닫기</button>`}</div></aside>`;
  } else if (panel?.kind === 'same') {
    const m = sum.matches[0];
    side = `<aside class="pm-side"><h2>같은 이름 ${sum.matches.length}쌍</h2><p class="pm-sub">${m ? '이름이 같은 학생이 한 반에 있어요' : '한 반에 이름이 같은 학생이 없어요'}</p>
      ${sum.matches.map(([x, y]) => `<div class="pm-people">${person(x)}${person(y)}</div>`).join('')}${m ? '<p class="pm-text-body">출석을 부를 때 헷갈릴 수 있어요. 한 명을 다른 반으로 옮기거나 그대로 둘 수 있어요</p>' : ''}
      <div class="pm-side-foot"><button type="button" class="${btnGhost}" data-close>그대로 두기</button>${m ? `<button type="button" class="${btn}" data-go="${esc(m[0])}">옮기러 가기</button>` : ''}</div></aside>`;
  }
  const gap = Math.max(0, ...sum.rooms.map((r) => Math.abs(r.male - r.female)));
  const swapped = ui.undo ? list.filter((s) => ui.undo[s.no] !== plan[s.no]).length : 0;
  const banner = ui.undo && action === 'balance' ? `<div class="pm-done"><p class="pm-banner ok">남녀를 반마다 ${gap}명 차이 안으로 나눴어요${swapped ? ` · 성적이 비슷한 학생 ${Math.ceil(swapped / 2)}쌍을 바꿨어요` : ''}</p><button type="button" id="undo-balance" class="pm-soft">되돌리기</button></div>` : '';
  page(`<button type="button" id="pm-sep" class="pm-flag ${sepPairs.length ? 'bad' : 'ok'}" aria-pressed="${panel?.kind === 'sep'}" title="${sepPairs.length ? `${sepPairs.length}쌍이 같은 반이에요` : '모두 다른 반이에요'}">분리 필요 학생 ${allSep.length}쌍</button><button type="button" id="pm-same" class="pm-flag ${sum.matches.length ? 'warn' : 'ok'}" aria-pressed="${panel?.kind === 'same'}">같은 이름 ${sum.matches.length}쌍</button><button type="button" id="pm-sport" class="pm-flag ${sportBad.length ? 'bad' : 'ok'}" aria-pressed="${panel?.kind === 'sport'}">운동부 ${sports.length}명</button><button type="button" id="pm-wish" class="pm-flag ${wishMiss.length ? 'warn' : 'ok'}" aria-pressed="${panel?.kind === 'wish'}">같은 반 희망 ${wish.length - wishMiss.length}/${wish.length}쌍</button>`,
    '', // 점검 표시 4개와 단추가 한 줄에 안 들어가 단추는 배정 조건 줄 끝으로 (사용자 2026-12-31, 피그마 589:23928)
    `${cond(data.rules, classes.length, `<button type="button" id="pm-expand" class="pm-chev ${ui.expanded ? 'up' : ''}" aria-label="과목별 학생 보기" aria-expanded="${ui.expanded}"></button><span class="pm-cond-act">${button('pm-sheet', '엑셀로 저장') + button('balance', '남녀 고르게 나누기') + button('assign', '자동 배정', !panel)}</span>`,
      `<input id="pm-find" type="search" class="pm-find" placeholder="학생 찾기" aria-label="학생 이름 또는 학번 찾기" value="${esc(ui.find)}"><span id="pm-find-hint" class="pm-find-hint" aria-live="polite"></span>`)}
    ${ui.expanded ? `<div class="pm-pills"><span>과목을 누르면 고른 학생이 보여요</span>${data.subjects.map((c) => `<button type="button" data-subject="${esc(c.key)}" aria-pressed="${ui.subject === c.key}">${esc(c.name)} <span>${c.count}</span></button>`).join('')}</div>` : ''}
    ${banner}${data.warning ? `<p class="pm-banner bad">${esc(data.warning)}</p>` : ''}<div class="pm-board" id="pm-board">${[...classes, ...(sum.missing.length ? [0] : [])].map(card).join('')}</div>`,
    '', side);
  const open = (next) => { ui.panel = next; renderPromote(data, { ...ctx, action: 'get' }); };
  if (marked.size) app.querySelector(`.pm-st.${panel.kind}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('pm-sep').addEventListener('click', () => open(panel?.kind === 'sep' ? null : { kind: 'sep' }));
  $('pm-same').addEventListener('click', () => open(panel?.kind === 'same' ? null : { kind: 'same' }));
  $('pm-sport').addEventListener('click', () => open(panel?.kind === 'sport' ? null : { kind: 'sport' }));
  $('pm-wish').addEventListener('click', () => open(panel?.kind === 'wish' ? null : { kind: 'wish' }));
  $('pm-expand').addEventListener('click', () => { ui.expanded = !ui.expanded; if (!ui.expanded) ui.subject = ''; open(panel); });
  // 학생 찾기: 다시 그리지 않고 칸만 표시해 입력 중 글자가 끊기지 않게 한다 (피그마 528:22653)
  const find = () => {
    const q = (ui.find = $('pm-find').value.trim());
    const hits = [...app.querySelectorAll('.pm-st')].filter((el) => {
      const on = !!q && (people.get(el.dataset.no)?.name.includes(q) || el.dataset.no.includes(q));
      el.classList.toggle('found', on);
      return on;
    });
    const rooms = [...new Set(hits.map((el) => +el.closest('.pm-room').dataset.room))].map((r) => (r ? r + '반' : '미배정'));
    $('pm-find-hint').textContent = !q ? '' : hits.length ? `${hits.length}명 · ${rooms.join(', ')}` : '없어요';
    return hits;
  };
  $('pm-find').addEventListener('input', () => find()[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  $('pm-find').addEventListener('keydown', (e) => { const hit = e.key === 'Enter' && find()[0]; if (hit) open({ kind: 'student', no: hit.dataset.no }); });
  if (ui.find) find();
  $('assign').addEventListener('click', () => compare(data.rules ?? { count: classes.length, limits: {}, pairs: [] }));
  $('balance').addEventListener('click', () => { ui.undo = { ...plan }; run('balance'); });
  $('pm-sheet').addEventListener('click', () => quiet('board-sheet')); // 반 배정 엑셀 (피그마 621:24695)
  $('undo-balance')?.addEventListener('click', () => { const before = ui.undo; ui.undo = null; run('restore', { plan: before }); });
  const wrap = app.querySelector('.pm-wrap');
  wrap.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.subject) { ui.subject = ui.subject === d.subject ? '' : d.subject; open(panel); }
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

// 편제표 화면 더 보기 (docs/audit-2026-12-29/curriculum.md의 '기능 없음(큰 작업)'). 꾸밈은 curriculum-more.css (cm-)
// 나이스 읽은 뒤 애매한 과목 고르기 136:2103 · 읽기 실패 단계 161:16500 · 지난해 편제표 고르기 161:16719 · 창체 칸 159:9239
// 과목 기준표 136:4228 · 세로·가로·학생용 편제표 161:8091·161:8647·136:6645 · 시수취합 미리보기 161:9006
const SEMS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const more = (action, ...args) => window.gyojeom.curriculumMore(action, ...args);
const add = (list) => list.reduce((a, n) => a + n, 0);
const pick = (g) => `택${g.min === g.max ? g.min : `${g.min}~${g.max}`}`;
const day = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

// ── 나이스 파일 읽은 뒤: 학점이 애매한 과목만 고르기 (136:2103)
const askPicks = new Map(); // 과목 id → 고른 번호 (다시 그려도 남김)
export function askBanner(s) {
  if (!s?.ask?.length) return '';
  const count = s.school.length + s.groups.reduce((a, g) => a + g.subjects.length, 0);
  const row = (x) => {
    const on = x.sems.flatMap((n, i) => (n > 0 ? [SEMS[i]] : []));
    const cross = x.note.includes('교차');
    return `<div class="cm-ask-row" data-id="${x.id}"><b>${esc(x.name)}</b><span class="cm-tag ${cross ? 'cm-tag-cross' : 'cm-tag-free'}">${cross ? '교차' : '무학기'}</span>
      <span class="cm-ask-q">${on.join('·')}에 걸쳐 ${x.credit}학점이에요. ${cross ? '학기마다 몇 학점인가요?' : '어느 학기에 여나요?'}</span>
      <span class="cm-seg">${x.options.map((o, k) => `<button type="button" class="ask-pick ${askPicks.get(x.id) === k ? 'cm-on' : ''}" data-id="${x.id}" data-pick="${k}" aria-pressed="${askPicks.get(x.id) === k}">${esc(o)}</button>`).join('')}</span></div>`;
  };
  const done = s.ask.every((x) => askPicks.has(x.id));
  return `<div id="curriculum-ask" class="cm-ask"><div class="cm-ask-head"><span class="cm-dot"></span><span class="cm-ask-n">확인 ${s.ask.length}개</span>
      <span>나이스 파일에서 과목 ${count}개를 읽었어요. 학점이 애매한 과목만 골라 주세요.</span>
      <button type="button" id="ask-done" class="cm-btn" ${done ? '' : 'disabled'}>다 골랐어요</button></div>${s.ask.map(row).join('')}</div>`;
}
export function bindAsk(file, s, redraw) {
  document.querySelectorAll('.ask-pick').forEach((b) => b.addEventListener('click', () => { askPicks.set(Number(b.dataset.id), Number(b.dataset.pick)); redraw(); }));
  document.getElementById('ask-done')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const res = await more('resolve', file, s.ask.map((x) => ({ id: x.id, pick: askPicks.get(x.id) })));
    askPicks.clear();
    redraw(res.errors?.[0]);
  });
}

// ── 읽기 실패: 파일 이름·크기 줄과 단계별 확인 목록 (161:16500)
export function readFailBox(info) {
  if (!info?.steps) return '';
  const size = info.size >= 1024 ? `${Math.round(info.size / 1024)}KB` : `${info.size}B`;
  const sub = { ok: '확인했어요', skip: '앞이 막혀서 확인하지 못했어요' };
  return `<div class="cm-file"><span class="cm-file-icon"><img src="brand/ui/backup-folder.svg" width="16" height="16" alt=""></span><div><b>${esc(info.name)}</b><p>방금 고른 파일 · ${size}</p></div></div>
    <ol id="read-steps" class="cm-steps">${info.steps.map((x) => `<li class="cm-step-${x.state}"><span class="cm-dot"></span><div><p>${esc(x.title)}</p>${x.state === 'bad' ? `<small id="curriculum-error">${esc(info.error)}</small>` : `<small>${sub[x.state]}</small>`}</div></li>`).join('')}</ol>`;
}

// 인쇄용 편성표는 과목별 학점 대신 학기별 선택 총학점만 제공한다.
export function chooseReportCredits(choices) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'cm-dialog';
    dialog.id = 'report-credits';
    dialog.setAttribute('aria-labelledby', 'report-title');
    const rows = choices.map(({ sem, credits, options, label: group }, i) => {
      const label = SEMS[sem] + ' · ' + credits + '학점';
      return `<div class="cm-credit-row" role="radiogroup" aria-label="${label}${group ? ' ' + esc(group) : ''}"><b>${label}${group ? '<small>' + esc(group) + '</small>' : ''}</b>
        ${[2, 3, 4].map(n => `<label><input type="radio" name="group${i}" value="${n}" required ${options.includes(n) ? '' : 'disabled'}>
          <span>${n}학점 ${options.includes(n) ? '× ' + credits / n + '과목' : '불가'}</span></label>`).join('')}</div>`;
    });
    dialog.innerHTML = `<form method="dialog"><h2 id="report-title">선택과목은 한 과목에 몇 학점인가요?</h2>
      <p class="cm-muted">묶음 총학점과 모든 선택과목의 학점 범위에 맞는 값만 고를 수 있어요.</p>
      ${rows.join('')}<footer><button type="button" class="cm-btn-ghost">취소</button>
      <button class="cm-btn" value="import" disabled>가져오기</button></footer></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const picks = () => choices.map((_, i) => Number(form.elements['group' + i].value));
    form.onchange = () => { form.querySelector('.cm-btn').disabled = !picks().every(Boolean); };
    form.querySelector('.cm-btn-ghost').onclick = () => dialog.close();
    dialog.onclose = () => {
      const result = dialog.returnValue === 'import' ? picks() : null;
      dialog.remove();
      resolve(result);
    };
    dialog.showModal();
  });
}

// ── 지난해 편제표 고르기 창 (161:16719). 고르면 { year, groups, details, cca }, 취소하면 null
export async function chooseCopy(file, target = null) {
  const result = await more('previous', file, Boolean(target));
  if (result.error) return result;
  const list = target ? result.rows : result;
  if (target && !list.length) return { error: '같은 폴더에 과목이 있는 다른 입학년도 편제표가 없어요.' };
  if (!list.length) return {}; // 앞선 편제표가 없으면 시작하기가 그 안내를 보여 준다
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'cm-dialog';
    dialog.id = 'copy-dialog';
    dialog.setAttribute('aria-labelledby', 'copy-title');
    const box = (name, label, on) => `<label class="cm-check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}>${label}</label>`;
    dialog.innerHTML = `<form method="dialog"><h2 id="copy-title">${target ? '다른 학년 편제표 불러오기' : '다른 학년 편제표 복사'}</h2><p class="cm-muted">${target ? esc(target) + '학년도 입학 편제표를 교체해요. 기존 표는 같은 폴더에 백업하고 원본은 그대로 둬요.' : '가져올 편제표를 골라요. 복사한 뒤 바뀐 과목만 고치면 돼요.'}</p>
      <div class="cm-years">${list.map((x, i) => `<label class="cm-year"><input type="radio" name="year" value="${x.year}" ${i ? '' : 'checked'}><b>${x.year}학년도 입학 · ${day(x.changed)} 고침</b><span>${x.subjects}과목</span></label>`).join('')}</div>
      <p class="cm-label">함께 가져올 것</p>${box('groups', '선택 그룹(택 n · 그룹 학점)', true)}${box('details', '개설반수 · 담당 교사 소속', false)}${box('cca', '창체 학기별 시수', true)}
      <footer><button type="button" id="copy-cancel" class="cm-btn-ghost">취소</button><button id="copy-confirm" class="cm-btn" value="copy">${target ? '백업 후 교체' : '복사하기'}</button></footer></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    dialog.querySelector('#copy-cancel').onclick = () => dialog.close();
    dialog.onclose = () => {
      const ok = dialog.returnValue === 'copy';
      const v = { year: Number(form.year.value), groups: form.groups.checked, details: form.details.checked, cca: form.cca.checked };
      if (target) Object.assign(v, { target, stamp: result.stamp, changed: list.find(x => x.year === v.year)?.changed });
      dialog.remove();
      resolve(ok ? v : null);
    };
    dialog.showModal();
  });
}

// ── 과목표 아래 창체 칸: 학기 합을 바로 고친다 (159:9239)
let ccaNote = null; // { sem, from, to } 방금 고친 칸의 말풍선
export function ccaFoot(s) {
  const note = ccaNote;
  ccaNote = null;
  return `<div id="curriculum-cca" class="cur-foot flex h-10 shrink-0 items-center border-t border-[#e0e0e0] pr-3">
      <span id="cca-label" class="flex-1 pl-4 text-[12px] text-[#707070]">창체 · 학기마다 1~9</span>${s.ccaTotals.map((n, i) => `<span class="cm-cca-cell">${note?.sem === i ? `<span id="cca-note" class="cm-bubble" role="status">${SEMS[i]} 창체 ${note.from} → ${note.to}시간</span>` : ''}<input class="cca-total" data-sem="${i}" inputmode="numeric" aria-label="${SEMS[i]} 창체 시수" value="${n}"></span>`).join('')}</div>`;
}
export function bindCca(file, s, redraw) {
  const label = document.getElementById('cca-label');
  document.querySelectorAll('.cca-total').forEach((input) => {
    const i = Number(input.dataset.sem);
    input.addEventListener('focus', () => { label.textContent = '창체 · 학기마다 1~9 · 기본 3'; input.select(); });
    input.addEventListener('blur', () => { label.textContent = '창체 · 학기마다 1~9'; });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } if (e.key === 'Escape') { input.value = s.ccaTotals[i]; input.blur(); } });
    input.addEventListener('change', async () => {
      const res = await more('cca-total', file, i, input.value.trim());
      if (res.errors) { input.value = s.ccaTotals[i]; redraw(res.errors[0]); return; }
      ccaNote = { sem: i, from: s.ccaTotals[i], to: Number(input.value) };
      redraw();
    });
  });
}

// ── 과목 기준표 (136:4228). 이 편제표 과목은 누르면 그 줄에서 바로 고침(바로 저장), 나머지는 2022 개정 기본값 보기
let ruleType = '전체';
let ruleKind = '보통'; // 보통 교과 / 전문 교과 (피그마 373:20101)
let ruleCat = ''; // 전문 교과의 계열·교과(군), ''이면 전체
let ruleOpen = null; // 고치는 과목 이름
export async function showRules({ app, file, el, workHeader, notice }) {
  const r = await more('rules', file);
  const types = ruleKind === '전문' ? [['전체', null], ['진로', '진로선택'], ['융합', '융합선택'], ['전문 공통', '전문공통'], ['전공 일반', '전공일반'], ['전공 실무', '전공실무']]
    : [['전체', null], ['공통', '공통과목'], ['일반', '일반선택'], ['진로', '진로선택'], ['융합', '융합선택']];
  if (!types.some(([k]) => k === ruleType)) ruleType = '전체';
  const head = workHeader('편제표', { action: r.rows ? '<button type="button" id="rules-reset" class="cm-btn-ghost">처음 값으로 되돌리기</button>' : '' });
  if (!r.rows) {
    app.replaceChildren(el(`<section class="gyo-full">${head}${appearance.curriculumEmpty('rules-empty',r.entryYear)}</section>`));
    return;
  }
  const st = r.standards;
  const need = add(r.areas.map((a) => st.required[a]));
  const kindRows = r.rows.filter((x) => Boolean(x.special) === (ruleKind === '전문'));
  const cats = [...new Set(r.rows.filter((x) => x.special).map((x) => x.category))];
  if (!cats.includes(ruleCat)) ruleCat = '';
  const scoped = kindRows.filter((x) => ruleKind !== '전문' || !ruleCat || x.category === ruleCat);
  const rows = scoped.filter((x) => ruleType === '전체' || x.type === types.find(([k]) => k === ruleType)[1]);
  const kindSeg = `<span class="cm-seg" role="group" aria-label="보통 교과·전문 교과">${[['보통', '보통 교과'], ['전문', '전문 교과']].map(([k, l]) => `<button type="button" class="rule-kind ${ruleKind === k ? 'cm-on' : ''}" data-kind="${k}" aria-pressed="${ruleKind === k}">${l}</button>`).join('')}</span>`;
  const chipsHtml = `<span class="cm-chips">${types.map(([k, t]) => `<button type="button" class="rule-type ${ruleType === k ? 'cm-on' : ''}" data-type="${k}">${k} <span>${t ? scoped.filter((x) => x.type === t).length : scoped.length}</span></button>`).join('')}</span>`;
  const cell = (x, f, v) => (x.name === ruleOpen ? `<input class="rule-in" data-name="${esc(x.name)}" data-field="${f}" value="${esc(v ?? '')}" ${f === 'dept' ? '' : 'inputmode="numeric"'} aria-label="${esc(x.name)} ${{ base: '기준학점', dept: '담당 교사 소속', min: '최소 운영', max: '최대 운영' }[f]}">` : esc(v ?? ''));
  app.replaceChildren(el(`<section class="gyo-full">${head}
    <div id="rules" class="cm-rules">
      <div class="cm-rules-top"><h2>교과(군)별 필수 이수 학점</h2><span class="cm-muted">${esc(st.kind ?? '일반고')} 기준 · 필수 ${need} · 자율 ${st.subject - need - (st.kind === '특성화고' ? r.major?.min ?? 0 : 0)} · 교과 ${st.subject}${r.major ? ` · ${st.kind === '특성화고' ? '전문 교과' : '전공 관련'} ${r.major.min} 이상` : ''}</span><a href="#/settings/school" class="ml-auto text-[12px] text-[#4c6ef5] hover:underline">학교 유형은 학교 정보에서 바꿔요 →</a>${notice ? `<span id="rules-notice" class="cm-err" role="status">${esc(notice)}</span>` : ''}</div>
      <div class="cm-areas">${r.areas.map((a) => `<label class="cm-area">${esc(a)}<input class="rule-area" data-area="${esc(a)}" inputmode="numeric" value="${st.required[a]}"></label>`).join('')}</div>
      <div class="cm-rules-top"><h2>과목 기준표</h2>${kindSeg}<span class="cm-muted">${ruleKind === '전문' ? `${kindRows.length}개 · 기준 학점은 시·도 교육감이 정해요` : `과목 ${kindRows.length}개 · 이 편제표 과목 ${r.rows.filter((x) => x.mine).length}개를 고칠 수 있어요`}</span>
        </div>
      <div class="cm-rules-sub">${ruleKind === '전문' ? `<select id="rule-cat" class="gyo-edit-select" aria-label="계열·교과(군)"><option value="">계열·교과(군) 전체</option>${cats.map((x) => `<option value="${esc(x)}" ${x === ruleCat ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}${chipsHtml}</div>
    </div>
    <div id="rules-scroll" class="min-h-0 flex-1 overflow-y-auto"><table id="rules-table" class="cm-rules-table"><thead><tr><th>과목</th><th>교과(군)</th><th>유형</th><th>기준학점</th><th>담당 교사 소속</th><th>최소 운영</th><th>최대 운영</th></tr></thead>
      <tbody>${rows.map((x) => `<tr class="${x.mine ? 'rule-mine' : 'rule-ref'} ${x.name === ruleOpen ? 'cm-open' : ''}" data-name="${esc(x.name)}" ${x.mine ? '' : 'title="편제표에 있는 과목만 고칠 수 있어요"'}>
        <td><b>${esc(x.name)}</b></td><td>${esc(x.category.replace('(역사/도덕 포함)', ''))}</td><td class="cm-muted">${esc({ 전문공통: '전문 공통', 전공일반: '전공 일반', 전공실무: '전공 실무' }[x.type] ?? x.type.replace(/과목|선택$/, ''))}</td>
        <td>${x.special && x.base == null && x.name !== ruleOpen ? '—' : cell(x, 'base', x.base)}</td><td>${cell(x, 'dept', x.dept)}</td><td>${cell(x, 'min', x.min)}</td><td>${cell(x, 'max', x.max)}</td></tr>`).join('')}</tbody></table></div></section>`));
  const redraw = (msg) => showRules({ app, file, el, workHeader, notice: msg });
  document.getElementById('rules-reset')?.addEventListener('click', async () => { const res = await more('rules-reset', file); if (!res.canceled) redraw(res.errors?.[0]); });
  document.querySelectorAll('.rule-type').forEach((b) => b.addEventListener('click', () => { ruleType = b.dataset.type; redraw(); }));
  document.querySelectorAll('.rule-kind').forEach((b) => b.addEventListener('click', () => { ruleKind = b.dataset.kind; ruleType = '전체'; redraw(); }));
  document.getElementById('rule-cat')?.addEventListener('change', (e) => { ruleCat = e.target.value; redraw(); });
  document.querySelectorAll('.rule-mine').forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.tagName !== 'INPUT' && ruleOpen !== tr.dataset.name) { ruleOpen = tr.dataset.name; redraw(); } }));
  const save = (input, req) => input.addEventListener('change', async () => { const res = await more('rule', file, req()); redraw(res.errors?.[0]); });
  document.querySelectorAll('.rule-area').forEach((i) => save(i, () => ({ area: i.dataset.area, value: i.value.trim() })));
  document.querySelectorAll('.rule-in').forEach((i) => save(i, () => ({ name: i.dataset.name, field: i.dataset.field, value: i.value.trim() })));
  document.querySelector('.rule-in')?.focus();
}

// ── 인쇄용 편제표 보기: 종이 모양 상자 안에 학교 이름이 든 제목과 칸 선이 있는 표 (161:8091 세로 · 161:8647 가로 · 136:6645 학생용)
// 교과(군) 칸 합치기·그룹 학기 칸 합치기('택n / 학점')는 기존 엑셀처럼 (사용자 결정 2026-12-28, slices S25)
const STUDENT_BG = { 국어: 'cm-c1', 수학: 'cm-c2', 영어: 'cm-c3', '사회(역사/도덕 포함)': 'cm-c4', 과학: 'cm-c5' }; // 나머지(체육·예술·교양…)는 흰 바탕
export function printView(kind, s, { school, categories }) {
  const name = school?.name || '○○고등학교';
  const course = `2022 개정 · ${(school?.kind ?? '일반고').replace(/고$/, '')}${s.classes ? ` · ${s.classes}학급` : ''}`;
  const ccaTotal = add(s.ccaTotals);
  const semSum = (list) => SEMS.map((_, i) => add(list.map((x) => x.sems[i] * (x.note.includes('교차') ? 0.5 : 1)))); // 교차는 반으로 (S20 규칙)
  const groupSems = SEMS.map((_, i) => add(s.groups.filter((g) => g.sem === i).map((g) => g.credits)));
  const cats = (list) => [...new Set(list.map((x) => x.category))].sort((a, b) => categories.indexOf(a) - categories.indexOf(b));
  const short = (cat) => cat.replace('(역사/도덕 포함)', '');
  const n = (v) => (v ? v : '');
  const paper = (title, sub, body) => `<div class="cm-paper"><h2>${esc(title)}</h2><p class="cm-muted">${esc(sub)}</p>${body}</div>`;

  if (kind === 'vertical') {
    let areaLeft = 0;
    const area = (label, rows) => { if (areaLeft) { areaLeft--; return ''; } areaLeft = rows - 1; return `<td rowspan="${rows}" class="cm-top">${label}</td>`; };
    const line = (cells, cls = '') => `<tr class="${cls}">${cells}</tr>`;
    const tail = (sems, total) => `${SEMS.map((_, i) => `<td class="cm-num">${n(sems[i])}</td>`).join('')}<td class="cm-num">${n(total)}</td>`;
    const subject = (x) => `<td class="cm-mid">${esc(x.type.replace(/과목|선택$/, ''))}</td><td>${esc(x.name)}${x.note ? ` <small class="cm-muted">${esc(x.note)}</small>` : ''}</td><td class="cm-num">${n(x.base)}</td><td class="cm-num">${x.credit}</td>`;
    const schoolCats = cats(s.school);
    let html = '';
    const schoolRows = s.school.length + schoolCats.length + 1;
    for (const cat of schoolCats) {
      const list = s.school.filter((x) => x.category === cat);
      list.forEach((x, i) => { html += line(`${area('학교 지정', schoolRows)}${i ? '' : `<td rowspan="${list.length + 1}" class="cm-top">${esc(short(cat))}</td>`}${subject(x)}${tail(x.sems, x.credit)}`); });
      html += line(`${area('', 0)}<td></td><td><b>소계</b></td><td></td><td></td>${tail(semSum(list), add(list.map((x) => x.credit)))}`, 'subtotal');
    }
    if (s.school.length) html += line(`${area('', 0)}<td colspan="5"><b>학교 지정 소계</b></td>${tail(semSum(s.school), add(s.school.map((x) => x.credit)))}`, 'subtotal');
    const groupRows = s.groups.reduce((a, g) => a + g.subjects.length, 0) + (s.groups.length ? 1 : 0);
    s.groups.forEach((g, gi) => g.subjects.forEach((x, i) => {
      const first = i === 0 || g.subjects[i - 1].category !== x.category;
      let span = 1;
      while (first && i + span < g.subjects.length && g.subjects[i + span].category === x.category) span++;
      const sems = SEMS.map((_, k) => (k !== g.sem ? '<td></td>' : i === 0 ? `<td rowspan="${g.subjects.length}" class="group-sem cm-g${gi % 5}">${pick(g)}<div>${g.credits}</div></td>` : '')).join('');
      html += line(`${area('학생 선택', groupRows)}${first ? `<td rowspan="${span}" class="cm-top">${esc(short(x.category))}</td>` : ''}${subject(x)}${sems}<td></td>`, i === 0 ? 'group-first' : '');
    }));
    if (s.groups.length) html += line(`${area('', 0)}<td colspan="5"><b>학생 선택 소계</b></td>${tail(groupSems, add(s.groups.map((g) => g.credits)))}`, 'subtotal');
    const foot = [['교과 계', s.totals], ['창체', s.ccaTotals], ['총계', s.totals.map((v, i) => v + s.ccaTotals[i])]]
      .map(([k, list]) => `<tr><td colspan="6"><b>${k}</b></td>${tail(list, add(list))}</tr>`).join('');
    return paper(`${s.entryYear}학년도 입학생 교육과정 편성표`, `${name} · ${course} · 학점 단위`, `<table id="view-vertical" class="cm-sheet">
      <colgroup><col class="cm-w56"><col class="cm-w72"><col class="cm-w40"><col><col class="cm-w36"><col class="cm-w36">${'<col class="cm-w36">'.repeat(6)}<col class="cm-w40"></colgroup>
      <thead><tr><th>구분</th><th>교과(군)</th><th>유형</th><th>과목</th><th>기준</th><th>운영</th>${SEMS.map((x) => `<th>${x}</th>`).join('')}<th>이수</th></tr></thead>
      <tbody>${html}</tbody><tfoot>${foot}</tfoot></table>`);
  }

  if (kind === 'horizontal') {
    const schoolCats = cats(s.school);
    const lines = (list) => list.map((t) => `<div>${t}</div>`).join('');
    const catRows = schoolCats.map((cat, ci) => {
      const list = s.school.filter((x) => x.category === cat);
      return `<tr>${ci ? '' : `<td rowspan="${schoolCats.length + 1}" class="cm-top">학교 지정</td>`}<td>${esc(short(cat))}</td>${SEMS.map((_, i) => `<td>${lines(list.filter((x) => x.sems[i] > 0).map((x) => `${esc(x.name)} ${x.sems[i]}`))}</td>`).join('')}<td class="cm-num">${add(semSum(list))}</td></tr>`;
    }).join('');
    const sub = (label, list, lead = '') => `<tr class="subtotal">${lead}<td><b>${label}</b></td>${list.map((v) => `<td><b>${n(v)}</b></td>`).join('')}<td class="cm-num"><b>${add(list)}</b></td></tr>`;
    const options = g => `<div class="cm-options"><b>${esc(g.name.replace(/^[123]-[12]\s*/, '') || g.name)} ${pick(g)} · ${g.credits}학점</b>${lines(g.subjects.map(x=>`${esc(x.name)} ${esc(x.credit ?? '–')}`))}</div>`;
    const groupRow = s.groups.length ? `<tr class="group-row"><td>학생 선택</td><td>선택 그룹</td>${SEMS.map((_, i) => `<td>${s.groups.filter(g=>g.sem===i).map(options).join('')}</td>`).join('')}<td class="cm-num">${add(groupSems)}</td></tr>` : '';
    const unknown = s.groups.filter(g=>!SEMS.some((_,i)=>g.sem===i));
    const unplaced = unknown.length ? `<tr><td>학생 선택</td><td>학기 미지정</td><td colspan="7">${unknown.map(options).join('')}</td></tr>` : '';
    const total = s.totals.map((v, i) => v + s.ccaTotals[i]);
    return paper(`${s.entryYear}학년도 입학생 교육과정 편성표 (가로)`, `${name} · ${course} · 학기마다 과목과 학점`, `<table id="view-horizontal" class="cm-sheet cm-fixed">
      <colgroup><col class="cm-w56"><col class="cm-w72">${'<col>'.repeat(6)}<col class="cm-w36"></colgroup>
      <thead><tr><th>구분</th><th>교과(군)</th>${SEMS.map((x) => `<th>${x}</th>`).join('')}<th>계</th></tr></thead>
      <tbody>${catRows}${schoolCats.length ? sub('소계', semSum(s.school)) : ''}${groupRow}${unplaced}</tbody><tfoot>${sub('교과 합계', s.totals, '<td></td>')}
        <tr><td></td><td>창체</td>${s.ccaTotals.map((v) => `<td>${v}</td>`).join('')}<td class="cm-num">${ccaTotal}</td></tr>${sub('총계', total, '<td></td>')}</tfoot></table>`);
  }

  const legend = ['국어', '수학', '영어', '사회(역사/도덕 포함)', '과학'].map((c) => `<span><i class="${STUDENT_BG[c]}"></i>${esc(short(c))}</span>`).join('') + '<span><i></i>체육·예술·교양</span>';
  const uniform = s.ccaTotals.every((v) => v === s.ccaTotals[0]);
  const item = (x, credit) => `<div class="cm-item ${STUDENT_BG[x.category] ?? ''}"><span>${esc(x.name)}</span>${credit == null ? '' : `<span>${credit}</span>`}</div>`;
  return `<div class="cm-paper"><div class="cm-student-top"><div><h2>${esc(name)} ${s.entryYear}학년도 입학생 교육과정 편제표</h2>
      <p class="cm-muted">${esc(course)} · 창체 ${uniform ? `학기마다 ${s.ccaTotals[0]}` : `${ccaTotal}학점`} · 총 ${s.total + ccaTotal}학점</p></div><p class="cm-legend">${legend}</p></div>
    <div id="view-student" class="cm-student">${SEMS.map((_, i) => `<div class="sem-card"><h3><b>${Math.floor(i / 2) + 1}학년 ${(i % 2) + 1}학기</b><span>${s.totals[i]}학점</span></h3>
      ${s.school.filter((x) => x.sems[i] > 0).map((x) => item(x, x.sems[i])).join('')}
      ${s.groups.filter((g) => g.sem === i).map((g) => `<div class="cm-group"><p>${esc(g.name.replace(/^[123]-[12]\s*/, ''))} · ${pick(g)} · ${g.credits}학점</p>${g.subjects.map((x) => item(x, null)).join('')}</div>`).join('')}</div>`).join('')}</div></div>`;
}

// ── 시수취합용 파일 미리보기 (161:9006): 저장할 엑셀과 같은 줄을 먼저 보고 [엑셀로 저장]
export async function showHours({ app, file, el, back }) {
  const r = await more('hours-preview', file);
  const backLabel = back === '#/work/export' ? '← 내보내기' : '← 편제표';
  const head = `<div class="gyo-title"><a href="${back}" id="hours-back" class="cm-back">${backLabel}</a><h1>시수취합용 파일</h1>
    <div class="ml-auto flex items-center gap-2"><span id="hours-notice" class="cm-ok" role="status" hidden></span><button type="button" id="hours-save" class="cm-btn" ${r.error ? 'disabled' : ''}>엑셀로 저장</button></div></div>`;
  if(r.error==='먼저 편제표를 시작해 주세요.'){
    app.replaceChildren(el('<section class="gyo-full">'+head+appearance.empty('hours-error','편제표를 먼저 시작해 주세요','편제표에 과목과 학점을 입력하면 시수취합용 파일을 만들 수 있어요.','#/curriculum','과목표에서 시작하기','upload')+'</section>'));
    return;
  }
  const cols = ['입학년도', '학기', '유형', '과목', '학점', '지정', '개설반수', '담당과목', '수업시기', '교과(군)', '택수'];
  const body = r.error ? `<p id="hours-error" class="cm-err" role="status">${esc(r.error)}</p>`
    : `<div class="cm-paper"><h2>${r.entryYear}학년도 입학 시수취합</h2><p class="cm-muted">엑셀 시트 1개 · ${r.rows.length}줄 · 개설반수와 담당과목은 선택 그룹 화면에서 넣은 값이에요</p>
      <table id="hours-table" class="cm-sheet"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>${r.rows.map((x) => `<tr>${[x[0], x[1], String(x[2]).replace(/과목|선택$/, ''), x[3], x[4], x[10] ? x[10].replace(/\s*택[\d~]+$/, '').replace(/^[123]-[12]\s*/, '').replace(/그룹$/, '') : x[5], x[6], String(x[7]).replace('(역사/도덕 포함)', ''), x[8].replace(/학년도 /, '-').replace('학기', ''), String(x[9]).replace('(역사/도덕 포함)', ''), x[10] ? x[10].match(/택([\d~]+)/)?.[1] : '']
        .map((v, k) => `<td class="${[0, 1, 4, 5, 6, 8, 10].includes(k) ? 'cm-mid' : ''}">${esc(v ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  app.replaceChildren(el(`<section>${head}<div class="cm-hours">${body}</div></section>`));
  document.getElementById('hours-save')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const res = await window.gyojeom.exportCurriculum(file, 'hours');
    if (!e.target.isConnected) return;
    e.target.disabled = false;
    const note = document.getElementById('hours-notice');
    if (res.canceled) return;
    note.hidden = false;
    note.className = res.error ? 'cm-err' : 'cm-ok';
    note.textContent = res.error ?? `저장했어요: ${res.file}`;
    note.title = note.textContent;
  });
}

// 시간표 화면 (S68~S72, 피그마 '시간표' 묶음): 교과 담당·담임 / 교사·시수 / 조건 / 학급별 / 교사별.
// 계산·저장·검사는 lib/timetable-task.js가 하고, 여기는 보여 주고 고친 값을 보내기만 한다.
import {distribution,editHours} from './shared-hours.mjs';
const CATS = ['국어', '수학', '영어', '사회(역사/도덕 포함)', '과학', '체육', '예술', '교양', '제2외국어/한문', '기술·가정/정보'];
const SHORT = { '사회(역사/도덕 포함)': '사회', '제2외국어/한문': '제2외국어' };
// 세부 전공 (사용자 2026-12-31, 피그마 654:25468). lib/teacher-hours.js MAJORS와 같다
const MAJORS = { '사회(역사/도덕 포함)': ['일반사회', '윤리', '지리', '역사'], 과학: ['물리학', '화학', '생명과학', '지구과학'] };
const DAYS = '월화수목금';
const FIXED_KINDS = ['창체', '동아리', '자율'];
const state = { term: 1, pick: '담임', teacher: null, cls: null, who: null, filter: 'all', adding: false, gap: false };
let v = null;
// 조건 탭 규칙마다 꼭·되도록·끔 (lib/timetable.js STRENGTH와 같은 기본값). 담임 1교시는 예전 켜기/끄기 값을 따른다
const STRENGTH = { rooms: 'hard', double: 'hard', avoid: 'soft', spread: 'soft', day: 'soft' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 지키지 못한 곳. 예전에 짠 시간표(issues 없음)는 되도록 글줄만 있다
const issuesOf = (r) => r?.issues ?? (r?.soft ?? []).map((what) => ({ level: 'soft', rule: '되도록 조건', who: '', what }));
const slotText = (x) => (x.day == null ? '' : x.period == null ? `${DAYS[x.day]}요일` : `${DAYS[x.day]} ${x.period + 1}교시`);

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
  const loadText = (l) => `${l.total??l.hours} / ${l.standard ?? '—'}`;
  const loadClass = (l) => (l.standard == null ? '' : l.over > 0 ? 'over' : l.over === 0 ? 'full' : '');
  const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const count = (s) => s.sections.length || s.planned || 0; // 분반 만들기 전이면 편제표 개설반수
  const strengthOf = (key) => v.data.rules.strength?.[key] ?? (key === 'first' ? (v.data.rules.homeroomFirst ? 'soft' : 'off') : STRENGTH[key]);
  let mine = false; // 이 화면에서 '시간표 만들기'를 눌렀는지 (다른 메뉴에 갔다 오면 진행만 이어 본다)

  function showFailure(res){
    const box=$('tt-error');
    box.hidden=false;
    box.textContent=res.error;
    if(res.issues?.length){
      const rows=document.createElement('div');
      rows.className='tt-trials';
      rows.innerHTML=`<b>지키지 못한 곳 ${res.issues.length}곳</b> · 가장 가까웠던 안이에요. 저장하지 않았어요.${issueTable(res.issues,false)}`;
      box.append(rows);
    }
    if(!res.trials?.length)return;
    const panel=document.createElement('div');
    panel.className='tt-trials';
    panel.innerHTML=`<b>가상 변경 결과</b> · 조건과 시간표는 저장하지 않았어요.
      ${res.trials.map(t=>`<details><summary>${esc(t.label)} <strong class="${t.success?'ok':''}">${esc(t.status)}</strong></summary>
        ${t.lines.map(line=>`<p>${esc(line)}</p>`).join('')}</details>`).join('')}`;
    box.append(panel);
  }
  async function call(action, payload = {}) {
    const res = await window.gyojeom.timetableTask(path, action, { term: state.term, ...payload });
    if (location.hash !== hash || res.canceled) return null;
    if (res.error) {
      if (v) { draw(); showFailure(res); }
      else app.innerHTML = `<section>${workHeader('시간표')}<p id="tt-error" class="tt-error" role="alert">${esc(res.error)}</p></section>`;
      return null;
    }
    v = res;
    return res;
  }
  const save = async (patch) => {
    const scroll=$('tt-detail')?.scrollTop;
    if (await call('save', { patch })) draw();
    if(scroll&&$('tt-detail'))$('tt-detail').scrollTop=scroll;
  };
  const saveTeacher = (id, fn) => save({ teachers: v.data.teachers.map((t) => (t.id === id ? fn({ ...t }) : t)) });

  if (!(await call('get'))) return;
  draw();

  function draw() {
    if (hash.startsWith('#/timetable/print')) { import('./timetable-print.mjs').then((m) => m.drawPrint({ app, path, esc, btn, btnGhost, v, state, hash })); return; }
    const extra = ['#/timetable/student', '#/timetable/rooms', '#/timetable/export'].includes(hash);
    // 시안: 시간표를 짠 뒤에는 '다시 만들기'(흰 버튼)
    const action = `<select id="tt-term" class="tt-select" aria-label="학기">${[1, 2].map((t) => `<option value="${t}" ${t === state.term ? 'selected' : ''}>${v.year}학년도 ${t}학기</option>`).join('')}</select>
      <button type="button" id="tt-solve" class="${v.result || state.solving ? btnGhost : btn}">${state.solving ? '멈추기' : v.result ? '다시 만들기' : '시간표 만들기'}</button>`;
    const body = state.solving ? `<div class="tt-main tt-running"><div class="gyo-empty">${appearance.art('inspect',120)}
      <h2>시간표를 짜고 있어요</h2><p>조건을 확인하고 수업을 배치해요. 다른 메뉴를 봐도 계속 진행됩니다.</p>
      ${progressCard(state.solving)}<button type="button" class="${btn}" id="tt-stop-center">멈추기</button></div></div>` : extra ? '<div class="tt-main"></div>' : hash === '#/timetable/teachers' ? teachersTab() : hash === '#/timetable/rules' ? rulesTab()
      : hash === '#/timetable/classes' ? gridTab('class') : hash === '#/timetable/teacher' ? gridTab('teacher') : subjectsTab();
    // 내보내기는 시안처럼 탭 없이 '← 시간표 | 시간표 내보내기' 제목 줄
    const header = hash === '#/timetable/export' ? `<div class="gyo-title"><a href="#/timetable/classes" class="tt-soft">← 시간표</a><h1>시간표 내보내기</h1></div>` : workHeader('시간표', { action });
    app.innerHTML = `<section class="gyo-full">${header}
      <div id="tt-error" class="tt-error" role="alert" hidden></div><div class="tt-body">${body}</div></section>`;
    if ($('tt-term')) $('tt-term').onchange = async (e) => { state.term = Number(e.target.value); if (await call('get')) draw(); };
    if ($('tt-solve')) $('tt-solve').onclick = solve;
    if ($('tt-stop-center')) $('tt-stop-center').onclick=()=>$('tt-solve').click();
    bind();
    const target=$('tt-allocation');
    if(target){
      if(state.pick==='반별 시수')import('./class-hours.mjs').then(m=>m.mount(target,v,state,save,esc,btn));
      else import('./handbook.mjs').then(m=>m.mount(target,path,v,esc,btn));
    }
    if (state.solving) { poll(); return; }
    // 학생별·교실별·내보내기는 src/timetable-extra.mjs (S75~S77)
    if (extra) import('./timetable-extra.mjs').then((m) => m.mount({ app, path, esc, btn, btnGhost, v, state, hash, refresh: async () => { if (await call('get')) draw(); } }));
  }

  // ---------- 짜는 중 (피그마 162:12103) · 지키지 못한 곳 (피그마 162:12277) ----------
  function progressCard(p) {
    const blocks = v.lessons.filter((l) => l.groups.length > 1).length, rooms = Object.keys(v.data.rooms).length;
    const steps = [`교사 ${v.data.teachers.length}명 · 시수 읽기`, `선택 그룹 ${blocks}개를 같은 시간으로 묶기`, rooms ? `특별실 ${rooms}곳 맞추기` : '반 수업 놓기', '교사 겹침 확인', '원하지 않는 시간 맞추기'];
    const pct = !p.total ? 0 : p.stage < 4 ? Math.round((90 * p.done) / p.total) : Math.min(99, 90 + Math.round(10 * (p.t ?? 0)));
    return `<div class="tt-progress" id="tt-progress" role="status">
      <div class="tt-meter"><i data-pct="${pct}"></i></div>
      <div class="tt-row"><span class="tt-grow">수업 ${p.done}칸 / ${p.total}칸</span><b>${pct}%</b></div>
      <ol>${steps.map((x, i) => `<li class="${i < p.stage ? 'done' : i === p.stage ? 'now' : ''}"><span class="tt-grow">${esc(x)}</span>${i < p.stage ? '끝' : i === p.stage ? '하는 중' : '기다리는 중'}</li>`).join('')}</ol></div>`;
  }
  async function poll() {
    while (state.solving && $('tt-progress')?.isConnected) {
      const p = await window.gyojeom.timetableTask(path, 'progress');
      if (!state.solving || location.hash !== hash || !$('tt-progress')) return;
      if (!p.running && !mine) { state.solving = null; if (await call('get')) draw(); return; }
      if (p.running && $('tt-progress')) {
        state.solving = p;
        const next=document.createElement('template');
        next.innerHTML=progressCard(p);
        $('tt-progress').replaceChildren(...next.content.firstElementChild.childNodes);
      }
      await sleep(150);
    }
  }
  async function solve() {
    if (state.solving) { await window.gyojeom.timetableTask(path, 'stop'); return; }
    state.solving = { stage: 0, done: 0, total: 0, t: 0 };
    mine = true;
    draw();
    const res = await window.gyojeom.timetableTask(path, 'solve', { term: state.term });
    mine = false;
    state.solving = null;
    if (location.hash !== hash) return;
    if (res.error) { draw(); showFailure(res); return; }
    v = res;
    state.issues = issuesOf(res.result).length > 0; // 지키지 못한 곳이 있으면 표부터 보여 준다
    state.issueFilter = 'all';
    if (location.hash === '#/timetable/classes') draw(); else location.hash = '#/timetable/classes';
  }
  function issueTable(list, withView, all = list) {
    return `<table class="tt-table tt-issues" id="tt-issues"><thead><tr><th>조건</th><th>칸</th><th>누구</th><th>무엇</th>${withView ? '<th></th>' : ''}</tr></thead><tbody>
      ${list.map((x) => `<tr><td><span class="tt-level ${x.level}">${x.level === 'hard' ? '꼭' : '되도록'}</span><b>${esc(x.rule)}</b></td><td>${slotText(x)}</td><td>${esc(x.who ?? '')}</td><td>${esc(x.what)}</td>
        ${withView ? `<td class="c">${x.teacher || x.room || x.group ? `<button type="button" class="${btnGhost}" data-issue="${all.indexOf(x)}">보기</button>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  }
  function issuesView(r) {
    const all = issuesOf(r);
    const rules = [...new Set(all.map((x) => x.rule))];
    if (state.issueFilter !== 'all' && !rules.includes(state.issueFilter)) state.issueFilter = 'all';
    const shown = all.filter((x) => state.issueFilter === 'all' || x.rule === state.issueFilter);
    const chip = (key, label, n) => `<button type="button" class="tt-filter ${state.issueFilter === key ? 'on' : ''}" data-issue-filter="${esc(key)}">${esc(label)}<span>${n}</span></button>`;
    const cells = new Set(all.filter((x) => x.period != null).map((x) => `${x.day},${x.period}`)).size;
    return `<div class="tt-main"><div class="tt-top"><div class="tt-grow"><h2>다 짰어요. 지키지 못한 곳이 ${all.length}곳 있어요</h2>
      <p class="tt-sub">수업 ${r.placed.length}칸 중 ${Math.max(0, r.placed.length - cells)}칸은 조건을 다 지켰어요</p></div><button type="button" id="tt-to-grid" class="tt-soft">시간표 보기</button></div>
      <div class="tt-filters">${chip('all', '전체', all.length)}${rules.map((k) => chip(k, k, all.filter((x) => x.rule === k).length)).join('')}</div>
      <div class="tt-card">${issueTable(shown, true, all)}</div></div>`;
  }

  // ---------- 교과 담당 · 담임 (S68) ----------
  function shares(s) { return distribution(s,v.data.terms[state.term].allocations); }
  function remain(s) { return shares(s).full ? 0 : count(s) - Object.values(takes()[s.key] ?? {}).reduce((a, b) => a + b, 0); }
  function ownLessons(cls, id) { return v.lessons.filter((l) => l.groups.length === 1 && l.groups[0] === cls && l.teachers.includes(id)); }
  function subjectsTab() {
    if (!v.subjects.length) return `<div class="tt-main">${appearance.empty('tt-subjects-empty','시간표에 넣을 과목이 없어요','편제표를 넣고 학년마다 분반을 먼저 만들어 주세요.','#/curriculum','편제표로 이동')}${problems(v.problems)}</div>`;
    const found = [...new Set(v.subjects.map(catOf))];
    const cats = [...CATS.filter((c) => found.includes(c)), ...found.filter((c) => !CATS.includes(c))];
    if (!['담임', '전체','반별 시수','최종 자료집'].includes(state.pick) && !cats.includes(state.pick)) state.pick = '담임';
    const homeIssues = classes().filter((c) => v.data.homerooms[c] && !ownLessons(c, v.data.homerooms[c]).length).length;
    const item = (key, label, n, tone) => `<button type="button" class="tt-item ${state.pick === key ? 'on' : ''}" data-pick="${esc(key)}">${esc(label)}${n ? `<span class="n ${tone}">${n}</span>` : ''}</button>`;
    const left = `<nav class="tt-side" aria-label="교과">${item('전체', '전체 시수')}${item('담임', '담임', homeIssues, 'tt-bad')}${item('반별 시수','반별 시수')}${item('최종 자료집','최종 자료집')}<p class="tt-head">교과</p>
      ${cats.map((c) => {
        const subs = v.subjects.filter((s) => catOf(s) === c);
        const n = subs.reduce((a, s) => a + Math.max(0, remain(s)), 0);
        const none = !v.data.teachers.some((t) => t.category === c);
        return item(c, short(c), n, none ? 'tt-bad' : 'tt-warn');
      }).join('')}</nav>`;
    if(['반별 시수','최종 자료집'].includes(state.pick))return left+'<div class="tt-main" id="tt-allocation"></div>';
    return left + (state.pick === '전체' ? hoursMain() : state.pick === '담임' ? homeroomMain() : categoryMain(state.pick, cats));
  }
  // 전체 시수 · 교사 평균 (사용자 2026-12-29, 피그마 294:16572): 1·2학기 교과별 시수(사회·과학은 세부 과목, 교양은 합계만), 교사 수로 나눈 평균, 공강 넣기
  function hoursMain() {
    const h = v.hours;
    if (!h) return '<div class="tt-main"><p class="tt-sub">시수를 세고 있어요…</p></div>';
    const staff = h.staff;
    const sum = [0, 1].map((i) => h.total[i] + (state.gap ? h.gap[i] : 0));
    const card = (i) => `<div class="tt-card"><p class="tt-sub">${i + 1}학기 교사 1명 평균</p>
      <p class="tt-avg">${staff ? `<b>${(sum[i] / staff).toFixed(1)}</b> 시간` : '<span class="tt-sub">교과마다 교사 수를 넣어 주세요</span>'}</p>
      <p class="tt-sub">수업 ${h.total[i]}${state.gap && h.gap[i] ? ` + 공강 ${h.gap[i]}` : ''}시간${staff ? ` ÷ ${staff}명` : ''}</p></div>`;
    const n = (x) => (x ? x : '');
    const a = (x) => (x == null ? '' : x.toFixed(1));
    const input = (key, x) => `<input class="tt-staffnum" data-staff="${esc(key)}" inputmode="numeric" value="${x ?? ''}" aria-label="${esc(key.replace('|', ' '))} 교사 수">`;
    const cols = (hh, av) => `<td class="c">${n(hh[0])}</td><td class="c avg">${a(av?.[0])}</td><td class="c">${n(hh[1])}</td><td class="c avg">${a(av?.[1])}</td>`;
    // 피벗: 교과 → 세부 교과(사회·과학, 누르면 과목이 펼쳐짐) → 과목. 교사 수는 교과(세부 교과가 있으면 세부 교과)마다
    const open = state.open ?? (state.open = new Set());
    const chev = (on) => `<svg class="tt-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="${on ? 'M3 4.5l3 3 3-3' : 'M4.5 3l3 3-3 3'}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const rows = h.rows.map((r) => `<tr class="tt-cat ${r.strands.length ? 'has-sub' : ''}"><td>${esc(short(r.name))}</td>
        <td class="c cnt">${r.strands.length ? `<b>${r.count ?? ''}</b>` : input(r.name, r.count)}</td>${cols(r.hours, r.avg)}</tr>
      ${r.strands.map((x, i) => {
        const key = r.name + '|' + x.name, on = open.has(key), last = i === r.strands.length - 1;
        return `<tr class="tt-strand ${last && !on ? 'last' : ''}" data-strand="${esc(key)}" tabindex="0" aria-expanded="${on}"><td>${chev(on)}${esc(x.name)}</td>
          <td class="c cnt">${x.shared ? '<span class="tt-sub">함께</span>' : input(key, x.count)}</td>${cols(x.hours, x.avg)}</tr>
          ${on ? x.subjects.map((y, k) => `<tr class="tt-subrow ${last && k === x.subjects.length - 1 ? 'last' : ''}"><td>${esc(y.name)}</td><td class="c cnt"></td>${cols(y.hours)}</tr>`).join('') : ''}`;
      }).join('')}`).join('');
    const totalAvg = [0, 1].map((i) => (staff ? sum[i] / staff : null));
    return `<div class="tt-main tt-hours-main"><div class="tt-top"><div class="tt-grow"><h2>전체 시수</h2><p class="tt-sub">${v.year}학년도 · 학기마다 주당 수업 시수</p></div>
      <span class="tt-staff"><b>교사 ${staff}명</b><span class="tt-sub">교과별 합</span></span>
      <label class="tt-check"><input type="checkbox" id="tt-gap" class="gyo-check" ${state.gap ? 'checked' : ''}>공강 시간도 시수에 넣기</label></div>
      <div class="tt-cards" id="tt-avg">${card(0)}${card(1)}</div>
      <table class="tt-table tt-hours" id="tt-hours"><thead><tr><th>교과</th><th class="c cnt">교사 수</th><th class="c">1학기 시수</th><th class="c">1학기 평균</th><th class="c">2학기 시수</th><th class="c">2학기 평균</th></tr></thead><tbody>${rows}
      ${state.gap ? `<tr class="tt-cat"><td>공강 <span class="tt-sub">반별 감독</span></td><td class="c cnt"></td>${cols(h.gap)}</tr>` : ''}
      <tr class="tt-cat tt-total"><td>합계</td><td class="c cnt"><b>${staff || ''}</b></td>${cols(sum)}</tr></tbody><tfoot>
      <tr id="tt-term-averages" class="tt-cat"><th scope="row" colspan="3">학기별 1인 평균</th><td class="c" aria-label="1학기 평균">${a(totalAvg[0])||'–'}</td><td></td><td class="c" aria-label="2학기 평균">${a(totalAvg[1])||'–'}</td></tr>
      </tfoot></table></div>`;
  }
  function homeroomMain() {
    const list = classes();
    const opts = (cls) => `<option value="">정하지 않음</option>${v.data.teachers.map((t) => `<option value="${esc(t.id)}" ${v.data.homerooms[cls] === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}`;
    return `<div class="tt-main"><div class="tt-top"><div><h2>담임</h2><p class="tt-sub">${v.grades.map((g) => `${g.grade}학년 ${g.classes.length}학급`).join(' · ')}</p></div></div>
      ${v.data.teachers.length ? '' : '<p class="tt-sub">교과를 골라 교사를 먼저 더해 주세요.</p>'}
      <table class="tt-table" id="tt-homerooms"><thead><tr><th>반</th><th>담임 교사</th><th>이 반 수업</th></tr></thead><tbody>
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
    const total = subs.reduce((a, s) => a + count(s), 0);
    const left = subs.reduce((a, s) => a + Math.max(0, remain(s)), 0);
    const next = cats[cats.indexOf(cat) + 1];
    const mine = (p) => (subs.some((s) => p.includes(s.name)) || ts.some((t) => p.includes(t.name))) && !p.includes('맡을 교사가 없어요');
    return `<div class="tt-main"><div class="tt-top"><div class="tt-grow"><h2>${esc(short(cat))}</h2><p class="tt-sub">분반 ${total}개 · 남은 분반 ${left}개</p></div>
      <label class="tt-sub" for="tt-count">교사 수</label><input id="tt-count" class="tt-input tt-count" inputmode="numeric" value="${ts.length || ''}"><span>명</span>
      <button type="button" id="tt-auto" class="tt-soft">자동 채우기</button>
      <button type="button" id="tt-add" class="tt-soft">교사 더하기</button></div>
      <p class="tt-note" id="tt-count-help" ${ts.length ? 'hidden' : ''}>교사 수를 입력하면 이름 칸이 생겨요. 자동 채우기를 누르면 분반을 시수가 고르게 나눠요.</p>
      <div id="tt-add-form" hidden>
        <p class="tt-note">${MAJORS[cat] ? `교사 이름과 세부 전공을 입력하세요. 비워 둔 이름은 ${esc(short(cat))} 1, ${esc(short(cat))} 2처럼 번호로 저장돼요.<br>자동 채우기를 누르면 전공 과목은 그 전공 교사에게 먼저 나눠요.`
          : `교사 이름을 입력하세요. 비워 둔 칸은 ${esc(short(cat))} 1, ${esc(short(cat))} 2처럼 번호로 저장돼요.`}</p>
        <div id="tt-name-grid"></div>
        <div class="tt-row"><button type="button" id="tt-new-cancel" class="tt-soft">취소</button><button type="button" id="tt-new-ok" class="tt-soft">이름 저장</button></div>
      </div>
      <table class="tt-table" id="tt-takes"><thead><tr><th>과목</th>${ts.map((t) => `<th class="c">${esc(t.name.replace(cat, '').trim() || t.name)}${t.major ? `<span class="tt-major-head">${esc(t.major)}</span>` : ''}</th>`).join('')}<th class="c">남음</th></tr></thead><tbody>
      ${subs.map((s) => {
        const r = remain(s), info = shares(s);
        const edit = s.sections.length && s.hours>1 && (ts.length>=2 || info.custom) ?
          '<button type="button" class="tt-share" data-share="'+esc(s.key)+'">'+(info.custom?'횡수업 수정':'횡수업')+'</button>' : '';
        const summary = t => {
          const hours = info.rows.map(row=>row[t.id]).filter(Boolean);
          if (!hours.length) return '';
          return info.uniform ? hours.length+'반 × '+hours[0]+'시간' : hours.length+'반 · 주 '+hours.reduce((a,b)=>a+b,0)+'시간';
        };
        return `<tr><td><b>${esc(s.name)}</b> <span class="tt-sub">${s.grade}학년 · ${count(s)}반</span>${s.sections.length ? '' : ' <span class="tt-tag">분반 만들기 전</span>'}
          ${edit}</td>
          ${ts.map((t) => info.full ? '<td class="c shared-value">'+summary(t)+'</td>' : `<td class="c"><input class="tt-num" data-take="${esc(s.key)}" data-t="${esc(t.id)}" inputmode="numeric" placeholder=" " aria-label="${esc(s.name)} ${esc(t.name)} 분반 수" value="${takes()[s.key]?.[t.id] || ''}"></td>`).join('')}
          <td class="c ${r > 0 ? 'tt-warn' : r < 0 ? 'tt-bad' : ''}">${r || ''}</td></tr>`;
      }).join('')}
      ${ts.length ? `<tr><td class="tt-sub">주 시수</td>${ts.map((t) => {
        const l = loadOf(t.id);
        // shortcut: 분반 만들기 전 과목에 미리 나눈 시수는 이 표에서만 더한다 (교사·시수 탭은 분반이 생긴 뒤 반영)
        const early = v.subjects.filter((s) => !s.sections.length).reduce((a, s) => a + (takes()[s.key]?.[t.id] ?? 0) * (s.hours ?? 0), 0);
        const hours = (l.total ?? l.hours) + early;
        return `<td class="c">${hours}</td>`;
      }).join('')}<td></td></tr>` : ''}</tbody></table>
      ${problems(v.problems.filter(mine))}
      ${next ? `<div class="tt-foot"><button type="button" class="${btnGhost}" data-pick-next="${esc(next)}">다음: ${esc(short(next))}</button></div>` : ''}</div>`;
  }
  function problems(list) { return list.length ? `<div class="tt-problems" id="tt-problems">${list.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''; }

  // ---------- 교사·시수 + 교사 조건 (S69) ----------
  function teachersTab() {
    const all = v.data.teachers;
    if (!all.length) return `<div class="tt-main">${appearance.empty('tt-teachers-empty','교사가 아직 없어요','교과 담당에서 교과마다 교사를 더해 주세요.','#/timetable','교과 담당으로 이동')}</div>`;
    if (!teacher(state.teacher)) state.teacher = all[0].id;
    const over = all.filter((t) => loadOf(t.id).over > 0), none = all.filter((t) => !lessonsOf(t.id).length);
    const shown = state.filter === 'over' ? over : state.filter === 'none' ? none : all;
    const chip = (key, label, n) => `<button type="button" class="tt-filter ${state.filter === key ? 'on' : ''}" data-filter="${key}">${label}<span>${n}</span></button>`;
    const std = [...new Set(over.map((t) => loadOf(t.id).standard))];
    const warn = over.length ? `<div class="tt-banner" id="tt-over"><span>기준 시수${std.length === 1 ? ` ${std[0]}시간` : ''}을 넘은 교사가 ${over.length}명이에요. 분반을 다른 교사에게 넘기거나 기준을 바꿔요.</span>
      <button type="button" class="${btnGhost}" data-filter="over">넘은 교사만 보기</button></div>` : '';
    const list = `<div class="tt-main tt-list"><div class="tt-filters"><input id="tt-find" class="tt-input" placeholder="교사 찾기" aria-label="교사 찾기">${chip('all', '전체', all.length)}${chip('over', '시수 넘음', over.length)}${chip('none', '분반 없음', none.length)}
      <span class="tt-grow"></span><button type="button" id="tt-add-teacher" class="tt-soft">교사 더하기</button></div>${warn}
      <table class="tt-table" id="tt-teachers"><thead><tr><th>교사</th><th>담당 분반</th><th>주 시수</th></tr></thead><tbody>
      ${shown.map((t) => {
        const l = loadOf(t.id), ls = lessonsOf(t.id);
        const pct = l.standard ? Math.min(100, Math.round(((l.total??l.hours) / l.standard) * 100)) : 0;
        return `<tr data-teacher="${esc(t.id)}" class="${t.id === state.teacher ? 'on' : ''}"><td><b>${esc(t.name)}</b></td>
          <td><div class="tt-ellipsis ${ls.length ? '' : 'tt-sub'}">${ls.length ? esc(ls.map((x) => x.name).join(' · ')) : '담당 분반이 없어요'}</div></td>
          <td><span class="${l.over > 0 ? 'tt-bad' : ''}">${loadText(l)}</span><div class="tt-bar ${loadClass(l)}"><i data-pct="${pct}"></i></div></td></tr>`;
      }).join('')}</tbody></table></div>`;
    return list + detail(teacher(state.teacher));
  }
  function detail(t) {
    const l = loadOf(t.id);
    const off = new Set(t.offDays ?? []);
    const days=v.periods.map((_,d)=>d).filter(d=>!off.has(d));
    const visit=days.length===1?days[0]:null;
    const away=v.away[t.id]||[];
    const autoTravel=!t.manualTravelTerms?.includes(state.term);
    const external=away.filter(x=>x.kind==='teach').length;
    const slots=visit===null?[]:Array.from({length:v.periods[visit]},(_,period)=>{
      const c=t.childcare;
      const locked=away.some(x=>x.day===visit&&x.period===period)||c&&(!c.days||c.days.includes(visit))&&(c.at==='start'?period<c.hours:period>=v.periods[visit]-c.hours);
      const on=!locked&&!t.off?.some(x=>x.day===visit&&x.period===period);
      return {period,locked,on};
    });
    const available=slots.filter(x=>x.on).length;
    const care = t.childcare ? (t.childcare.at === 'start' ? 0 : 2) + t.childcare.hours : 0; // 0 안 씀 · 1·2 아침 · 3·4 끝
    const seg = (name, labels, on) => `<div class="tt-seg" role="group">${labels.map((x, i) => `<button type="button" data-${name}="${i}" class="${i === on ? 'on' : ''}">${x}</button>`).join('')}</div>`;
    const chips = (kind) => (t[kind] ?? []).map((x, i) => `<button type="button" class="tt-chip" data-unslot="${kind}" data-i="${i}" title="누르면 빼요">${DAYS[x.day]} ${x.period + 1}교시</button>`).join('');
    // 시안: 평소엔 '+' 칩만, 누르면 요일·교시 고르기가 나온다
    const adder = (kind) => state.slotAdd !== kind ? `<button type="button" class="tt-chip" data-openslot="${kind}" aria-label="시간 더하기">+</button>` : `<select class="tt-select" id="tt-${kind}-day" aria-label="요일">${[...DAYS].map((d, i) => `<option value="${i}">${d}</option>`).join('')}</select>
      <select class="tt-select" id="tt-${kind}-period" aria-label="교시">${Array.from({ length: Math.max(...v.periods) }, (_, i) => i).map((i) => `<option value="${i}">${i + 1}교시</option>`).join('')}</select>
      <button type="button" class="tt-chip" data-addslot="${kind}">더하기</button>`;
    return `<aside class="tt-detail" id="tt-detail"><div><h2>${esc(t.name)}</h2><p class="tt-sub">주 ${l.total??l.hours}시간 · 기준 ${l.standard ?? '—'}시간</p></div>
      ${l.over > 0 ? `<p class="tt-error">기준보다 ${l.over}시간 많아요.</p>` : ''}
      ${v.visitWarnings.length?`<div class="tt-warn">출강 시간 확인 · 전교${v.visitWarnings.map(m=>`<p>${esc(m)}</p>`).join('')}</div>`:''}
      <div><p class="tt-label">기준 시수</p><input id="tt-standard" class="tt-input" inputmode="numeric" value="${t.standard ?? ''}" aria-label="기준 시수"></div>
      <div class="tt-visit"><label class="tt-label" for="tt-visit-day">본교에 오는 강사·겸임</label>
        <select class="tt-select" id="tt-visit-day">
          <option value="">${visit===null?'요일 직접 설정':'전체 요일로 변경'}</option>
          ${[...DAYS].map((d,i)=>`<option value="${i}" ${visit===i?'selected':''}>주 1일 · ${d}요일</option>`).join('')}
        </select>
        ${visit===null?'':`<p class="tt-label">가능한 교시 · ${available}교시</p>
          <div class="tt-days">${slots.map(x=>`<button type="button" data-visit-period="${x.period}" aria-label="${x.period+1}교시" aria-pressed="${x.on}" class="${x.on?'on':''}" ${x.locked?'disabled title="육아시간 또는 외부 출강·이동"':''}>${x.period+1}</button>`).join('')}</div>
          <p class="tt-sub">색이 있는 교시만 배치해요. 두 학기에 공통으로 적용돼요.</p>
          ${l.hours>available?`<p class="tt-error">담당 시수보다 ${l.hours-available}교시 부족해요.</p>`:''}`}
      </div>
      <details class="tt-away" ${state.awayOpen===t.id?'open':''}>
        <summary>타교 출강 · ${state.term}학기${away.length?' · '+external+'교시':''}</summary>
        <label class="tt-row"><input type="checkbox" id="tt-auto-travel" ${autoTravel?'checked':''}>출강 전후 1교시씩 자동 이동</label>
        <p class="tt-sub">${autoTravel?'출강할 칸을 누르세요. 연속 출강은 앞뒤만 비워요. 출강을 다시 누르면 해제돼요.':'칸을 누르면 출강 → 이동 → 해제 순으로 바뀌어요.'}</p>
        <div class="tt-away-grid"><span></span>${[...DAYS].map(d=>`<b>${d}</b>`).join('')}
        ${Array.from({length:Math.max(...v.periods)},(_,period)=>`<span>${period+1}</span>${v.periods.map((n,day)=>{
          if(period>=n)return '<span></span>';
          const kind=away.find(x=>x.day===day&&x.period===period)?.kind;
          const text=kind==='teach'?'출강':kind==='travel'?'이동':'';
          return `<button type="button" data-away="${day},${period}" class="${kind||''}" aria-label="${DAYS[day]}요일 ${period+1}교시 ${text||'미지정'}">${text}</button>`;
        }).join('')}`).join('')}</div>
        <p class="tt-sub">본교 ${l.hours} + 타교 ${external} = 주 ${l.hours+external}교시 · 이동 ${away.length-external}교시 별도</p>
      </details>
      <div><p class="tt-label">오는 요일</p><div class="tt-days">${[...DAYS].map((d, i) => `<button type="button" data-day="${i}" class="${off.has(i) ? '' : 'on'}" aria-pressed="${!off.has(i)}">${d}</button>`).join('')}</div></div>
      <div><p class="tt-label">육아시간</p>${seg('care', ['안 씀', '아침 1시간', '아침 2시간', '끝 1시간', '끝 2시간'], care)}</div>
      <div><p class="tt-label">안 되는 시간 (꼭)</p><div class="tt-chips">${chips('off')}${adder('off')}</div></div>
      <div><p class="tt-label">원하지 않는 시간 (되도록)</p><div class="tt-chips">${chips('avoid')}${adder('avoid')}</div></div>
      <div><p class="tt-label">빈 시간</p>${seg('gaps', ['상관없음', '붙여서', '흩어서'], t.gaps === 'pack' ? 1 : t.gaps === 'spread' ? 2 : 0)}</div>
      <div class="tt-foot"><button type="button" id="tt-handoff" class="${btnGhost} tt-grow">분반을 다른 교사에게 넘기기</button><button type="button" id="tt-remove" class="${btnGhost}">교사 지우기</button></div></aside>`;
  }

  // ---------- 조건 (S70, 피그마 138:2878·218:14930): 왼쪽 '지킬 것' 목록, 오른쪽 고른 규칙 자세히 ----------
  function rulesTab() {
    const d = v.data, P = Math.max(...d.periods);
    const at = (day, period) => d.fixed.find((f) => f.day === day && f.period === period);
    const fixedSubs = v.subjects.filter((s) => s.fixed);
    const rooms = Object.entries(d.rooms);
    const numSel = (id, value, from, to, none) => `<select id="${id}" class="tt-select">${none ? `<option value="">${none}</option>` : ''}${Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => `<option value="${n}" ${value === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const avoiders = d.teachers.filter((t) => t.avoid?.length);
    const doubled = [...new Set(fixedSubs.filter((s) => d.doubles.includes(s.key)).map((s) => s.name))];
    const fixedText = [...d.fixed].sort((a, b) => a.day - b.day || a.period - b.period).map((f) => `${DAYS[f.day]} ${f.period + 1}교시 ${f.name}`).join(' · ');
    const dayText = [d.rules.maxPerDay && `하루 ${d.rules.maxPerDay}시간까지`, d.rules.maxRun && `${d.rules.maxRun + 1}시간 연속은 피해요`].filter(Boolean).join(', ');
    const list = [
      ['fixed', '전교 공통 시간', fixedText || '칸을 눌러 창체·동아리·자율을 넣어요'],
      ['teacher', '교사 겹침 없음', '한 교사가 같은 시간에 두 반을 맡지 않아요'],
      ['group', '선택 그룹은 같은 시간에', '같은 그룹 분반은 한 시간에 함께 열어요'],
      ['rooms', '특별실', rooms.map(([n, c]) => `${n} ${c}`).join(' · ') || '특별실이 없어요'],
      ['double', '연강·블록 수업', doubled.length ? `${doubled.join('·')}은 2시간 이어서` : '2시간 이어서 할 과목이 없어요'],
      ['avoid', '교사가 원하지 않는 시간', avoiders.length ? `${avoiders.length}명이 ${avoiders.reduce((a, t) => a + t.avoid.length, 0)}칸을 골랐어요` : '고른 교사가 없어요'],
      ['spread', '하루에 같은 과목 한 번', '4학점 과목도 하루에 한 시간만'],
      ['day', '교사 하루 수업', dayText || '하루·연속 최대를 정하지 않았어요'],
      ['first', '담임 반 수업은 1교시에', '켜면 담임이 자기 반 수업을 되도록 1교시에 해요'],
    ];
    if (!list.some(([k]) => k === state.rule)) state.rule = 'fixed';
    const always = ['fixed', 'teacher', 'group'];
    const levels = list.filter(([k]) => !always.includes(k)).map(([k]) => strengthOf(k));
    const seg = (k) => `<div class="tt-seg tt-strength" role="group" aria-label="세기">${[['hard', '꼭'], ['soft', '되도록'], ['off', '끔']].map(([x, label]) => `<button type="button" data-strength="${k}:${x}" class="${strengthOf(k) === x ? 'on' : ''}" aria-pressed="${strengthOf(k) === x}">${label}</button>`).join('')}</div>`;
    const rows = list.map(([k, name, sub]) => `<div class="tt-rule ${state.rule === k ? 'on' : ''}" data-rule="${k}" tabindex="0" role="button"><div class="tt-grow"><b>${name}</b><p class="tt-sub">${esc(sub)}</p></div>${always.includes(k) ? '<span class="tt-always">항상</span>' : seg(k)}</div>`).join('');
    const head = (title, sub) => `<div><h2>${title}</h2><p class="tt-sub">${sub}</p></div>`;
    const roomRow = ([n, c]) => `<tr><td><b>${esc(n)}</b></td><td class="c">${numSel('tt-room-' + esc(n), c, 1, 20)}</td>
      <td class="tt-sub">${esc([...new Set(fixedSubs.filter((s) => d.roomOf[s.key] === n).map((s) => s.name))].join(' · '))}</td>
      <td><button type="button" class="tt-x" data-unroom="${esc(n)}" aria-label="${esc(n)} 지우기">×</button></td></tr>`;
    const roomOfRow = (s) => `<tr><td><b>${esc(s.name)}</b> <span class="tt-sub">${s.grade}학년</span></td>
      <td><select class="tt-select tt-plain" data-roomof="${esc(s.key)}" aria-label="${esc(s.name)} 특별실"><option value="">교실</option>${rooms.map(([n]) => `<option ${d.roomOf[s.key] === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></td></tr>`;
    const doubleRow = (s) => `<tr><td><b>${esc(s.name)}</b> <span class="tt-sub">${s.grade}학년</span></td>
      <td class="c"><input type="checkbox" data-double="${esc(s.key)}" ${d.doubles.includes(s.key) ? 'checked' : ''} aria-label="${esc(s.name)} 2시간 이어서"></td></tr>`;
    const fixedCell = (day, p) => {
      if (p >= d.periods[day]) return '<td class="tt-none"></td>';
      const f = at(day, p);
      return `<td data-fix="${day},${p}" class="${f ? 'on' : ''}">${f ? esc(f.name) : ''}</td>`;
    };
    const detail = {
      fixed: () => `${head('전교 공통 시간', '모든 반이 같이 쓰는 칸이에요. 여기에는 수업을 넣지 않아요.')}
        <div class="tt-row tt-periods">${[...DAYS].map((day, i) => `<label class="tt-row">${day} ${numSel('tt-periods-' + i, d.periods[i], 4, 10)}</label>`).join('')}</div>
        <table class="tt-cells" id="tt-fixed"><thead><tr><th></th>${[...DAYS].map((x) => `<th>${x}</th>`).join('')}</tr></thead>
        <tbody>${Array.from({ length: P }, (_, p) => `<tr><th>${p + 1}</th>${[...DAYS].map((_, day) => fixedCell(day, p)).join('')}</tr>`).join('')}</tbody></table>
        <p class="tt-sub">칸을 누르면 창체 → 동아리 → 자율 → 빈 칸으로 바뀌어요. 학년별 동아리·창체·공강 칸은 편제표 '타임 추천'에서 정한 것을 써요.</p>`,
      teacher: () => head('교사 겹침 없음', '한 교사가 같은 시간에 두 반을 맡지 않아요. 이 규칙은 항상 지켜요.'),
      group: () => head('선택 그룹은 같은 시간에', '같은 그룹(타임)의 분반은 한 시간에 함께 열어요. 이 규칙은 항상 지켜요.'),
      rooms: () => `${head('특별실', '같은 시간에 교실 수보다 많이 쓰지 않아요.')}
        <table class="tt-table" id="tt-rooms"><thead><tr><th>교실</th><th class="c">수</th><th>쓰는 과목</th><th></th></tr></thead><tbody>${rooms.map(roomRow).join('')}</tbody></table>
        ${fixedSubs.length ? `<p class="tt-label">과목마다 쓰는 특별실</p><table class="tt-table" id="tt-subject-rules"><tbody>${fixedSubs.map(roomOfRow).join('')}</tbody></table>` : ''}
        <div class="tt-row tt-foot"><input id="tt-room-name" class="tt-input tt-grow" placeholder="교실 이름 (예: 과학실)" aria-label="특별실 이름"><input id="tt-room-count" class="tt-input tt-count" value="1" inputmode="numeric" aria-label="특별실 수"><button type="button" id="tt-room-add" class="${btnGhost}">특별실 더하기</button></div>`,
      double: () => `${head('연강·블록 수업', '고른 과목은 2시간을 같은 날 이어서 해요.')}
        ${fixedSubs.length ? `<table class="tt-table"><thead><tr><th>과목</th><th class="c">2시간 이어서</th></tr></thead><tbody>${fixedSubs.map(doubleRow).join('')}</tbody></table>` : '<p class="tt-sub">학교 지정 과목이 없어요.</p>'}`,
      avoid: () => `${head('교사가 원하지 않는 시간', "교사마다 '교사·시수' 탭에서 골라요. 꼭이면 안 되는 시간처럼 비워요.")}
        ${avoiders.map((t) => `<div class="tt-line"><b>${esc(t.name)}</b><span class="tt-sub">${t.avoid.map((x) => `${DAYS[x.day]} ${x.period + 1}교시`).join(' · ')}</span></div>`).join('') || '<p class="tt-sub">고른 교사가 없어요.</p>'}`,
      spread: () => head('하루에 같은 과목 한 번', '주 시간이 요일 수보다 적은 과목은 같은 반에 하루 한 번만 넣어요. 연강은 두 시간을 한 번으로 봐요.'),
      day: () => `${head('교사 하루 수업', '모든 교사에게 걸어요. 교사마다 따로 넣은 값이 있으면 그 값을 써요.')}
        <label class="tt-row">하루 최대 ${numSel('tt-max-day', d.rules.maxPerDay, 3, 8, '정하지 않음')}</label>
        <label class="tt-row">연속 최대 ${numSel('tt-max-run', d.rules.maxRun, 2, 5, '정하지 않음')}</label>`,
      first: () => head('담임 반 수업은 1교시에', '켜면 담임이 자기 반에 들어가는 수업을 1교시에 해요. 처음에는 꺼져 있어요.'),
    };
    return `<div class="tt-main" id="tt-rules"><div class="tt-top"><h2 class="tt-grow">시간표를 만들 때 지킬 것</h2><span class="tt-sub">꼭 ${levels.filter((x) => x === 'hard').length} · 되도록 ${levels.filter((x) => x === 'soft').length}</span></div>
      <div class="tt-rules">${rows}</div></div><aside class="tt-detail" id="tt-rule-detail">${detail[state.rule]()}</aside>`;
  }

  // ---------- 학급별 · 교사별 (S71·S72) ----------
  function gridTab(kind) {
    const r = v.result;
    const list = kind === 'class' ? classes() : v.data.teachers.map((t) => t.id);
    const key = kind === 'class' ? 'cls' : 'who';
    if (!list.includes(state[key])) state[key] = list[0] ?? null;
    const label = (x) => (kind === 'class' ? `${x}반` : teacher(x).name);
    // 학급은 고르기 칸 + 앞·뒤 버튼, 교사는 시안처럼 왼쪽 명단(이름 · 주 시수)
    const pick = !list.length || kind === 'teacher' ? '' : `<select id="tt-pick" class="tt-select" aria-label="학급">${list.map((x) => `<option value="${esc(x)}" ${x === state[key] ? 'selected' : ''}>${esc(label(x))}</option>`).join('')}</select>
      <button type="button" class="tt-soft tt-step" data-step="-1" aria-label="앞 반">‹</button><button type="button" class="tt-soft tt-step" data-step="1" aria-label="다음 반">›</button>`;
    const side = kind !== 'teacher'||!list.length ? '' : `<nav class="tt-side tt-students" aria-label="교사"><input id="tt-who-find" class="tt-input" placeholder="교사 찾기" aria-label="교사 찾기">
      <div>${list.map((x) => `<button type="button" class="tt-item ${x === state.who ? 'on' : ''}" data-who="${esc(x)}">${esc(label(x))}<span class="n tt-sub">${loadOf(x).total ?? loadOf(x).hours}</span></button>`).join('')}</div></nav>`;
    const who = kind === 'teacher' && state.who ? teacher(state.who) : null;
    const title = who ? `<div><h2>${esc(who.name)}</h2><p class="tt-sub">주 ${loadOf(who.id).total ?? loadOf(who.id).hours}시간${who.avoid?.length ? ` · 원하지 않는 시간 ${who.avoid.length}칸` : ''}</p></div>` : '';
    const legend = '<span class="tt-legend">이동반(선택 그룹)</span>';
    const tools=(extra='')=>`<div class="tt-plan-tools">${extra}
      <button id="tt-compare" class="${btnGhost}">후보 3개 비교</button>
      ${r&&!r.stale&&!r.hard.length&&r.inputKey?`<button id="tt-partial" class="${btnGhost}">${kind==='class'?'이 반':'이 교사'}만 재배치</button>
      <button id="tt-lock" class="${btnGhost}" aria-pressed="false">수업 잠금</button>`:''}
      ${v.locks.length?`<button id="tt-unlock-all" class="${btnGhost}">잠금 전체 해제 (${v.locks.length})</button>`:''}
      </div>`;
    const exportBtn = `<a href="#/timetable/print${kind === 'teacher' ? '/teacher' : ''}" id="tt-print" class="${btnGhost}">인쇄</a><a href="#/timetable/export" id="tt-to-export" class="${btnGhost}">내보내기</a>` +
      (kind === 'teacher' ? `<button type="button" id="tt-export" class="${btnGhost}">교사 시간표 엑셀 저장</button>` : '');
    if (!r) return `${side}<div class="tt-main"><div class="tt-top">${pick}${title}<span class="tt-grow"></span></div>${tools(exportBtn)}${appearance.empty('tt-empty','아직 시간표를 만들지 않았어요','과목과 교사, 조건을 확인한 뒤 시간표를 만들어 주세요.','tt-solve','시간표 만들기')}</div>`;
    if (kind === 'class' && state.issues && issuesOf(r).length) return issuesView(r);
    const byId = new Map(v.lessons.map((l) => [l.id, l]));
    const P = Math.max(...v.periods);
    const cells = Array.from({ length: P }, () => Array.from({ length: 5 }, () => []));
    for (const x of r.placed) {
      const l = byId.get(x.lesson);
      if (!l || !(kind === 'class' ? l.groups.includes(state.cls) : l.teachers.includes(state.who))) continue;
      cells[x.period]?.[x.day]?.push(l);
    }
    const fixedAt = (d, p) => v.fixed.find((f) => f.day === d && f.period === p && (kind === 'teacher' || !f.groups || f.groups.includes(state.cls)));
    const editable=r.inputKey&&!r.stale&&!r.hard.length;
    const focus = state.focus; // '지키지 못한 곳'에서 '보기'로 온 칸을 한 번만 표시
    state.focus = null;
    const cell = (d, p) => {
      if (p >= v.periods[d]) return '<td class="tt-fixed"></td>';
      const ls = cells[p][d];
      const attr=editable?`data-slot="${d},${p}" ${ls.length?`tabindex="0" data-lesson="${esc(ls[0].id)}"`:''}`:'';
      const away=kind==='teacher'&&v.away[state.who]?.find(x=>x.day===d&&x.period===p);
      if(away&&!ls.length)return `<td class="tt-external ${away.kind}">${away.kind==='teach'?'타교 출강':'이동'}</td>`;
      if (!ls.length) {
        const f = fixedAt(d, p);
        if (f && kind === 'class') return `<td class="tt-fixed">${esc(f.name)}</td>`;
        return who?.avoid?.some((x) => x.day === d && x.period === p) ? `<td ${attr} class="tt-avoid">원하지 않는 시간</td>` : `<td ${attr}></td>`;
      }
      const locked=v.locks.some(x=>x.lesson===ls[0].id&&x.day===d&&p>=x.period&&p<x.period+x.len);
      const mobile = ls.some((l) => l.sections || l.groups.length > 1);
      const description=ls.flatMap(l=>(l.sections||[]).filter(x=>kind==='class'||x.teacher===state.who)
        .map(x=>x.name+' · '+(teacher(x.teacher)?.name||'교사 미지정')+(x.room?' · 강의실 '+x.room:''))).join('\n'); // 이동반 강의실 (피그마 644:25416)
      const code=ls[0].name.match(/^\d+학년 ([A-Z])타임$/)?.[1];
      const text = ls.map((l) => {
        const second = kind === 'class' ? l.teachers.map((id) => teacher(id)?.name ?? '').join(', ') : l.groups.length === 1 ? l.groups[0] : `${l.groups[0].split('-')[0]}학년 이동반`;
        return `<b>${esc(subjectName(l))}</b>${second && l.groups.length === 1 ? `<span>${esc(second)}</span>` : kind === 'teacher' ? `<span>${esc(second)}</span>` : l.sections?.length ? `<span>${l.sections.length}개 분반</span>` : ''}`;
      }).join('');
      return `<td ${attr} title="${esc(description)}" class="${focus?.day===d&&focus?.period===p?'tt-focus':''} ${locked?'tt-locked':''} ${mobile ? 'tt-mobile' : ''} ${code?'tt-block-'+code:''} ${ls.length > 1 ? 'tt-clash' : ''}">${text}</td>`;
    };
    const status = r.stale ? '<p class="tt-warn">시간표를 만든 뒤 자료가 바뀌었어요. 다시 만들어 주세요.</p>' : '';
    const slots = v.periods.flatMap((n, d) => Array.from({ length: n }, (_, p) => [d, p]));
    const clashes = slots.filter(([d, p]) => cells[p][d].length > 1).length;
    const filled = slots.filter(([d, p]) => cells[p][d].length || fixedAt(d, p)).length;
    const mobileHours = slots.filter(([d, p]) => cells[p][d].some((l) => l.sections || l.groups.length > 1)).length;
    const summary = kind === 'class' ? `<p class="tt-sub">주 ${filled}시간 · 빈 칸 ${slots.length - filled} · 이동반 ${mobileHours}시간</p>` : '';
    return `${side}<div class="tt-main"><div class="tt-top">${pick}${title}${clashes ? `<span class="tt-dot">겹침 ${clashes}곳</span>` : ''}<span class="tt-grow"></span>${legend}</div>${status}
      ${tools(`<span class="tt-sub" id="tt-status">${v.problems.length||r.stale ? '자료 확인 필요' : r.hard.length ? `<span class="tt-bad">지키지 못한 곳 ${r.hard.length}</span>` : '꼭 지킬 조건을 모두 지켰어요'} · ${issuesOf(r).length ? `<button type="button" class="tt-link" id="tt-open-issues">지키지 못한 곳 ${issuesOf(r).length}곳</button>` : '되도록 조건 0곳'}</span><span class="tt-grow"></span>${exportBtn}`)}
      ${editable?'<p class="tt-sub" id="tt-hint" role="status">수업을 선택하면 이동 가능한 빈칸은 민트색, 맞교환 가능한 수업은 보라색으로 표시돼요.</p>':''}
      <table class="tt-grid" id="tt-grid"><thead><tr><th></th>${[...DAYS].map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>
      ${Array.from({ length: P }, (_, p) => `<tr><th>${p + 1}</th>${[0, 1, 2, 3, 4].map((d) => cell(d, p)).join('')}</tr>`).join('')}</tbody></table>
      ${summary}${v.problems.length?problems(v.problems):''}
      ${r.hard.length ? problems(r.hard) : ''}
      </div>`;
  }

  // ---------- 분반을 다른 교사에게 넘기기 (피그마 138:1730 오른쪽 칸 아래 버튼) ----------
  // 교과 담당 표의 '교사마다 분반 몇 개'를 옮긴다. 실제 반은 교과 담당 순서대로 다시 붙는다 (lib/teaching.js)
  function handoff(t) {
    const subs = v.subjects.filter((s) => !shares(s).full && (takes()[s.key]?.[t.id] ?? 0) > 0);
    const takers = (s) => v.data.teachers.filter((x) => x.id !== t.id && x.category === catOf(s) && (!s.dept || !x.dept || x.dept === s.dept));
    const dialog = document.createElement('dialog');
    dialog.className = 'tt-plans tt-handoff';
    app.append(dialog);
    dialog.onclose = () => dialog.remove();
    const paint = () => {
      const s = subs.find((x) => x.key === $('tt-ho-subject')?.value) ?? subs[0];
      const have = s ? takes()[s.key][t.id] : 0, to = s ? takers(s) : [];
      dialog.innerHTML = `<h2>분반 넘기기</h2><p class="tt-sub">${esc(t.name)} 교사가 맡은 분반 몇 개를 다른 교사에게 넘겨요. 실제 반은 교과 담당 순서대로 다시 붙어요.</p>
        ${!s ? '<p class="tt-sub">넘길 분반이 없어요.</p>' : `<div class="tt-ho-form">
        <label class="tt-label" for="tt-ho-subject">과목</label><select id="tt-ho-subject" class="tt-select">${subs.map((x) => `<option value="${esc(x.key)}" ${x === s ? 'selected' : ''}>${esc(x.name)} · ${x.grade}학년 · ${takes()[x.key][t.id]}개</option>`).join('')}</select>
        <label class="tt-label" for="tt-ho-to">받을 교사</label>${to.length ? `<select id="tt-ho-to" class="tt-select">${to.map((x) => `<option value="${esc(x.id)}">${esc(x.name)} · 주 ${loadOf(x.id).total ?? loadOf(x.id).hours}시간</option>`).join('')}</select>` : `<p class="tt-bad">${esc(short(catOf(s)))} 교사가 더 없어요. '교과 담당' 탭에서 교사를 더해 주세요.</p>`}
        <label class="tt-label" for="tt-ho-n">분반 수</label><select id="tt-ho-n" class="tt-select">${Array.from({ length: have }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>`}
        <div class="tt-foot"><button type="button" id="tt-ho-cancel" class="${btnGhost}">취소</button>${s && to.length ? `<button type="button" id="tt-ho-ok" class="${btn}">넘기기</button>` : ''}</div>`;
      $('tt-ho-cancel').onclick = () => dialog.close();
      if ($('tt-ho-subject')) $('tt-ho-subject').onchange = paint;
      if ($('tt-ho-ok')) $('tt-ho-ok').onclick = () => {
        const n = Number($('tt-ho-n').value), toId = $('tt-ho-to').value, row = { ...takes()[s.key] };
        row[t.id] -= n;
        if (!row[t.id]) delete row[t.id];
        row[toId] = (row[toId] ?? 0) + n;
        dialog.close();
        save({ takes: { ...takes(), [s.key]: row } });
      };
    };
    paint();
    dialog.showModal();
  }

  // ---------- 이벤트 ----------
  async function comparePlans(scope){
    const term=state.term,at=v.result?.at;
    const dialog=document.createElement('dialog');
    dialog.className='tt-plans';
    dialog.innerHTML='<p role="status">잠근 수업을 유지하며 후보를 계산하고 있어요…</p>';
    app.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
    const res=await window.gyojeom.timetableTask(path,'compare',{term,at,scope});
    if(!dialog.open||!dialog.isConnected)return;
    if(res.error){dialog.close();showFailure(res);return}
    const names=new Map(v.lessons.map(l=>[l.id,l.name]));
    const row=(label,m,i)=>`<tr><th>${label}</th><td>${m.gaps}</td><td>${m.longest}</td><td>${m.repeats}</td><td>${res.current?m.changes:'—'}</td>
      <td>${i==null?'':`<button data-preview="${i}" class="${btnGhost}">보기</button>`}</td></tr>`;
    dialog.innerHTML=`<div class="tt-top"><h2>${scope?'부분 재배치':'시간표 후보 비교'}</h2><span class="tt-grow"></span><button class="${btnGhost}" id="tt-close">닫기</button></div>
      <p class="tt-sub">${scope?'선택한 대상이 참여하는 수업만 옮겨요. 이동반은 참여 학급과 교사가 함께 움직여요.':'모든 학년을 함께 계산했어요.'} 잠금 ${v.locks.length}개 유지 · 적용 전까지 원본을 유지해요.</p>
      ${v.problems.length?problems(v.problems):''}
      <table class="tt-table"><thead><tr><th>계산 기준</th><th>교사 공강</th><th>최장 연속</th><th>같은 날 반복</th><th>변경</th><th></th></tr></thead>
      <tbody>${res.current?row('현재',res.current):''}${res.variants.map((x,i)=>row(x.label,x.metrics,i)).join('')}</tbody></table>
      <p class="tt-sub">본교 수업 기준 · 공강은 교사별 첫 수업과 마지막 수업 사이의 빈 교시 합계예요. 같은 날 반복은 지정 연강을 제외해요. ${res.variants.length<3?'중복되거나 충돌이 남은 후보는 제외했어요.':''}</p>
      <div id="tt-preview"></div>`;
    $('tt-close').onclick=()=>dialog.close();
    const key=x=>JSON.stringify([x.lesson,x.day,x.period]);
    const old=new Set(res.current?v.result.placed.map(key):[]);
    function preview(i){
      const candidate=res.variants[i];
      const changes=candidate.placed.filter(x=>!old.has(key(x))).sort((a,b)=>a.day-b.day||a.period-b.period);
      dialog.querySelectorAll('[data-preview]').forEach(n=>n.setAttribute('aria-pressed',String(Number(n.dataset.preview)===i)));
      $('tt-preview').innerHTML=`<div class="tt-top"><b>${candidate.label} · ${res.current?'변경된 교시':'배치한 교시'} ${changes.length}개</b>
        <span class="tt-grow"></span><button id="tt-adopt" class="${btn}">이 안 적용</button></div>
        <div class="tt-changes">${changes.map(x=>`<p>${DAYS[x.day]} ${x.period+1}교시 · ${esc(names.get(x.lesson))}</p>`).join('')||'현재 시간표와 같아요.'}
        ${candidate.soft.length?`<details><summary>되도록 조건 ${candidate.soft.length}곳</summary>${candidate.soft.map(m=>`<p>${esc(m)}</p>`).join('')}</details>`:''}</div>`;
      $('tt-adopt').onclick=async()=>{
        dialog.close();
        if(await call('adopt',{term,at,scope,inputKey:res.inputKey,placed:candidate.placed}))draw();
      };
    }
    dialog.querySelectorAll('[data-preview]').forEach(n=>n.onclick=()=>preview(Number(n.dataset.preview)));
    preview(0);
  }
  function bindMoves(){
    const grid=$('tt-grid'),hint=$('tt-hint'),initial=hint.textContent;
    const cells=[...grid.querySelectorAll('[data-slot]')];
    let current=null;
    function clear(){
      current=null;
      hint.textContent=initial;
      for(const c of cells){
        c.classList.remove('tt-selected','tt-available','tt-swap','tt-dim');
        if(!c.dataset.lesson)c.removeAttribute('tabindex');
        if(c.dataset.original!=null)c.title=c.dataset.original;
      }
    }
    let locking=false;
    $('tt-lock').onclick=()=>{
      clear();
      locking=!locking;
      $('tt-lock').setAttribute('aria-pressed',String(locking));
      hint.textContent=locking?'고정할 수업을 누르세요. 잠긴 수업을 다시 누르면 해제해요. 연강은 함께 잠가요.':initial;
    };
    async function choose(c){
      if(!c)return;
      const [day,period]=c.dataset.slot.split(',').map(Number);
      if(locking&&c.dataset.lesson){
        if(await call('lock',{at:v.result.at,from:{day,period,lesson:c.dataset.lesson}}))draw();
        return;
      }
      if(c.classList.contains('tt-locked')){clear();hint.textContent='잠긴 수업이에요. 수업 잠금을 누른 뒤 이 칸을 선택하면 해제돼요.';return}
      if(current){
        const opt=current.options.find(x=>x.day===day&&x.period===period);
        if(!opt){clear();return}
        const desc=opt.swap.length?opt.swap.join(', ')+' 수업과 맞바꿀까요?':'빈칸으로 옮길까요?';
        if(!await confirmAsk(current.name+' '+current.len+'교시분을 '+DAYS[day]+'요일 '+(period+1)+'교시부터 '+desc,{yes:'옮기기'}))return;
        const args=current.args;
        clear();
        if(await call('move',{...args,to:{day,period}}))draw();
        return;
      }
      if(!c.dataset.lesson)return;
      const args={term:state.term,at:v.result.at,from:{day,period,lesson:c.dataset.lesson},
        teacher:hash==='#/timetable/teacher'?state.who:null};
      current={args,options:[]};
      hint.textContent='이동할 수 있는 칸을 확인하고 있어요.';
      const r=await window.gyojeom.timetableTask(path,'targets',args);
      if(!grid.isConnected||current?.args!==args)return;
      if(r.error){clear();hint.textContent=r.error;return}
      current={...r,args};
      hint.textContent=r.name+' · '+(r.len===2?'연강 두 교시를 함께 옮겨요. 시작 칸을 선택하세요. ':'')+
        (r.options.length?'민트색은 이동, 보라색은 맞교환이에요.':'이동 가능한 칸이 없어요.')+' Esc로 취소해요.';
      for(const node of cells){
        const [d,p]=node.dataset.slot.split(',').map(Number);
        const option=r.options.find(x=>x.day===d&&x.period===p);
        const selected=d===day&&p>=r.start&&p<r.start+r.len;
        node.classList.add(selected?'tt-selected':!option?'tt-dim':option.swap.length?'tt-swap':'tt-available');
        if(option){
          node.tabIndex=0;
          node.dataset.original=node.title;
          node.title=option.swap.length?'맞교환 · '+option.swap.join(', '):'이동 가능';
        }
      }
    }
    grid.onclick=e=>choose(e.target.closest('[data-slot]'));
    grid.onkeydown=e=>{
      if(e.key==='Escape')clear();
      if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(e.target.closest('[data-slot]'))}
    };
  }
  function bindTeacherNames() {
    const cat = state.pick, have = v.data.teachers.filter(t => t.category === cat);
    const subs = v.subjects.filter(s => catOf(s) === cat);
    const depts = [...new Set(subs.map(s => s.dept).filter(Boolean))];
    const field = $('tt-count'), grid = $('tt-name-grid'), form = $('tt-add-form');
    const draft = have.map(t => ({ name:t.name, dept:t.dept, major:t.major }));
    const majors = MAJORS[cat];
    const error = message => {
      $('tt-error').hidden = !message;
      $('tt-error').textContent = message;
    };
    const valid = n => Number.isInteger(n) && n >= 1 && n <= 50;
    function renderNames() {
      const n = Number(field.value);
      error('');
      form.hidden = !valid(n);
      $('tt-count-help').hidden = !!have.length || !form.hidden;
      if (form.hidden) { grid.replaceChildren(); return; }
      grid.innerHTML = Array.from({length:n}, (_,i) => {
        const item = draft[i] ??= {name:'',dept:depts.length === 1 ? depts[0] : undefined};
        const label = esc(short(cat))+' 교사 '+(i+1);
        return `<div class="tt-name-slot"><label><span>${String(i+1).padStart(2,'0')}</span>
          <input data-name-index="${i}" aria-label="${label} 이름" placeholder="홍길동" maxlength="30" value="${esc(item.name)}">
          ${majors ? `<select class="tt-major" required data-major-index="${i}" aria-label="${label} 세부 전공"><option value="">전공 선택</option>${majors.map(m=>`<option ${m===item.major?'selected':''}>${esc(m)}</option>`).join('')}</select>` : ''}</label>
          ${depts.length > 1 ? `<select class="tt-select" data-dept-index="${i}" aria-label="${label} 담당교과"><option value="">담당교과 선택</option>${[...new Set([...depts,item.dept].filter(Boolean))].map(d=>`<option ${d===item.dept?'selected':''}>${esc(d)}</option>`).join('')}</select>` : ''}</div>`;
      }).join('');
    }
    grid.oninput = e => {
      const {nameIndex,deptIndex,majorIndex} = e.target.dataset;
      if (nameIndex != null) draft[nameIndex].name = e.target.value;
      if (majorIndex != null) draft[majorIndex].major = e.target.value || undefined;
      if (deptIndex != null) draft[deptIndex].dept = e.target.value || undefined;
    };
    field.oninput = renderNames;
    field.onclick = () => { if (form.hidden && valid(Number(field.value))) renderNames(); };
    $('tt-add').onclick = () => {
      const n = Math.max(have.length, valid(Number(field.value)) ? Number(field.value) : 0);
      if (n >= 50) return error('교사 수는 1~50 사이 숫자로 넣어 주세요.');
      field.value = n+1;
      renderNames();
      grid.querySelector(`[data-name-index="${n}"]`).focus();
    };
    if (state.adding) { state.adding=false; $('tt-add').click(); }
    $('tt-new-cancel').onclick = () => draw();
    async function commit(auto) {
      const n = Number(field.value);
      if (!valid(n)) { error('교사 수는 1~50 사이 숫자로 넣어 주세요.'); field.focus(); return; }
      if (n < have.length) return error(`이미 등록된 교사가 ${have.length}명이에요. 인원을 줄이려면 교사·시수 탭에서 교사를 삭제해 주세요.`);
      const teachers = [...v.data.teachers], ids = [];
      for (let i=0;i<n;i++) {
        const prev = have[i], item = draft[i];
        const name = item.name.trim() || prev?.name || `${short(cat)} ${i+1}`;
        const t = { ...(prev ?? {id:newId()+i,category:cat,standard:null}), name, dept:item.dept, major:item.major };
        if (prev) teachers[teachers.indexOf(prev)] = t;
        else teachers.push(t);
        ids.push(t.id);
      }
      const names = teachers.map(t=>t.name.trim());
      const duplicate = names.find((name,i)=>names.indexOf(name)!==i);
      if (duplicate) return error(`같은 이름의 교사가 두 명이에요: ${duplicate}`);
      const patch = {teachers};
      if (auto) patch.autoFill = {ids,subjects:subs.map(s=>({id:s.key,hours:s.hours ?? 1,count:count(s)}))};
      await save(patch);
    }
    $('tt-new-ok').onclick = () => commit(false);
    $('tt-auto').onclick = () => commit(true);
  }
  function bind() {
    const all = (sel, fn, ev = 'click') => app.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, () => fn(n)));
    all('[data-pick]', async (n) => { state.pick = n.dataset.pick; state.adding = false; if (state.pick === '전체' && !(await call('hours'))) return; draw(); });
    all('[data-staff]', (n) => { // 교사 수: 비우면 기본값(등록한 교사 수)으로
      const x = n.value.trim(), staff = { ...(v.data.staff ?? {}) };
      if (x === '') delete staff[n.dataset.staff]; else staff[n.dataset.staff] = Number(x);
      v.hours = null; save({ staff });
    }, 'change');
    app.querySelectorAll('[data-staff]').forEach((n) => n.addEventListener('click', (e) => e.stopPropagation())); // 세부 교과 줄 펼치기와 겹치지 않게
    $('tt-gap')?.addEventListener('change', (e) => { state.gap = e.target.checked; draw(); });
    all('[data-strand]', (n) => { const k = n.dataset.strand; if (state.open.has(k)) state.open.delete(k); else state.open.add(k); draw(); });
    app.querySelectorAll('[data-strand]').forEach((n) => n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); n.click(); } }));
    if (state.pick === '전체' && !v.hours && $('tt-hours') == null && !state.counting) { state.counting = true; call('hours').then((r) => { state.counting = false; if (r) draw(); }); } // 저장한 뒤엔 다시 센다
    all('[data-pick-next]', (n) => { if (n.dataset.pickNext) { state.pick = n.dataset.pickNext; draw(); } });
    all('[data-home]', (n) => save({ homerooms: { ...v.data.homerooms, [n.dataset.home]: n.value || null } }), 'change');
    all('[data-share]', n => editHours(n, v.subjects.find(s=>s.key===n.dataset.share),
      v.data.teachers.filter(t=>t.category===state.pick), v.data.terms[state.term].allocations, save, esc, confirmAsk));
    all('[data-take]', (n) => {
      const value = n.value.trim() === '' ? 0 : Number(n.value);
      const t = { ...takes() }, row = { ...(t[n.dataset.take] ?? {}) };
      if (value) row[n.dataset.t] = value; else delete row[n.dataset.t];
      t[n.dataset.take] = row;
      save({ takes: t });
    }, 'change');
    if ($('tt-count')) bindTeacherNames();
    $('tt-compare')?.addEventListener('click',()=>comparePlans(null));
    $('tt-partial')?.addEventListener('click',()=>comparePlans(hash==='#/timetable/teacher'?{kind:'teacher',id:state.who}:{kind:'class',id:state.cls}));
    $('tt-unlock-all')?.addEventListener('click',async()=>{
      if(await confirmAsk('이 학기의 모든 수업 잠금을 해제할까요?',{yes:'잠금 해제'})&&await call('unlockAll',{at:v.result?.at}))draw();
    });
    if($('tt-hint'))bindMoves();
    // 지키지 못한 곳 표
    $('tt-open-issues')?.addEventListener('click', () => { state.issues = true; location.hash === '#/timetable/classes' ? draw() : (location.hash = '#/timetable/classes'); });
    $('tt-to-grid')?.addEventListener('click', () => { state.issues = false; draw(); });
    all('[data-issue-filter]', (n) => { state.issueFilter = n.dataset.issueFilter; draw(); });
    all('[data-issue]', (n) => {
      const x = issuesOf(v.result)[Number(n.dataset.issue)];
      state.issues = false;
      state.focus = x.period == null ? null : { day: x.day, period: x.period };
      if (x.teacher) { state.who = x.teacher; location.hash = '#/timetable/teacher'; }
      else if (x.room) { state.room = x.room; state.roomSlot = state.focus; location.hash = '#/timetable/rooms'; }
      else { state.cls = x.group; draw(); }
    });
    $('tt-handoff')?.addEventListener('click', () => handoff(teacher(state.teacher)));
    // 교사·시수
    all('[data-filter]', (n) => { state.filter = n.dataset.filter; draw(); });
    all('[data-teacher]', (n) => { state.teacher = n.dataset.teacher; state.slotAdd = null; draw(); });
    $('tt-find')?.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      app.querySelectorAll('#tt-teachers tbody tr').forEach((tr) => { tr.hidden = q !== '' && !tr.textContent.includes(q); });
    });
    const id = state.teacher;
    $('tt-standard')?.addEventListener('change', (e) => saveTeacher(id, (t) => ({ ...t, standard: e.target.value.trim() === '' ? null : Number(e.target.value) })));
    const awayPanel=app.querySelector('.tt-away');
    if(awayPanel)awayPanel.ontoggle=()=>{if(awayPanel.isConnected)state.awayOpen=awayPanel.open?id:null};
    $('tt-auto-travel')?.addEventListener('change',e=>saveTeacher(id,t=>{
      state.awayOpen=id;
      const manualTravelTerms=(t.manualTravelTerms||[]).filter(x=>x!==state.term);
      if(!e.target.checked)manualTravelTerms.push(state.term);
      return {...t,manualTravelTerms};
    }));
    all('[data-away]',n=>saveTeacher(id,t=>{
      state.awayOpen=id;
      const [day,period]=n.dataset.away.split(',').map(Number),term=state.term;
      const match=x=>x.day===day&&x.period===period&&x.term===term;
      const old=t.away?.find(match),away=(t.away||[]).filter(x=>!match(x));
      if(!old)away.push({day,period,term,kind:'teach'});
      else if(old.kind==='teach'&&t.manualTravelTerms?.includes(term))away.push({day,period,term,kind:'travel'});
      return {...t,away};
    }));
    $('tt-visit-day')?.addEventListener('change',e=>saveTeacher(id,t=>({...t,
      offDays:e.target.value===''?[]:v.periods.map((_,d)=>d).filter(d=>d!==Number(e.target.value))})));
    all('[data-visit-period]',n=>saveTeacher(id,t=>{
      const day=Number($('tt-visit-day').value),period=Number(n.dataset.visitPeriod);
      const rest=(t.off??[]).filter(x=>x.day!==day||x.period!==period);
      return {...t,off:n.getAttribute('aria-pressed')==='true'?[...rest,{day,period}]:rest};
    }));
    all('[data-day]', (n) => saveTeacher(id, (t) => {
      const d = Number(n.dataset.day), off = new Set(t.offDays ?? []);
      if (off.has(d)) off.delete(d); else off.add(d);
      return { ...t, offDays: [...off].sort() };
    }));
    all('[data-care]', (n) => { const i = Number(n.dataset.care); saveTeacher(id, (t) => ({ ...t, childcare: i ? { at: i <= 2 ? 'start' : 'end', hours: i % 2 ? 1 : 2 } : null })); });
    all('[data-gaps]', (n) => saveTeacher(id, (t) => ({ ...t, gaps: [null, 'pack', 'spread'][Number(n.dataset.gaps)] })));
    all('[data-openslot]', (n) => { state.slotAdd = n.dataset.openslot; draw(); });
    $('tt-add-teacher')?.addEventListener('click', () => {
      if (!v.subjects.some((s) => catOf(s) === state.pick)) state.pick = teacher(state.teacher)?.category ?? catOf(v.subjects[0] ?? {});
      state.adding = true;
      location.hash = '#/timetable';
    });
    all('[data-addslot]', (n) => {
      state.slotAdd = null;
      const kind = n.dataset.addslot, slot = { day: Number($(`tt-${kind}-day`).value), period: Number($(`tt-${kind}-period`).value) };
      saveTeacher(id, (t) => ({ ...t, [kind]: [...(t[kind] ?? []).filter((x) => x.day !== slot.day || x.period !== slot.period), slot] }));
    });
    all('[data-unslot]', (n) => saveTeacher(id, (t) => ({ ...t, [n.dataset.unslot]: t[n.dataset.unslot].filter((_, i) => i !== Number(n.dataset.i)) })));
    $('tt-remove')?.addEventListener('click', async () => {
      const t = teacher(id);
      if (!await confirmAsk(`${t.name} 교사를 지울까요?`, { detail: '맡은 분반과 담임 자리도 비워져요.', yes: '지우기', warning: true })) return;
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
    all('[data-rule]', (n) => { state.rule = n.dataset.rule; draw(); });
    app.querySelectorAll('[data-rule]').forEach((n) => n.addEventListener('keydown', (e) => { if (e.target === n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); n.click(); } }));
    all('[data-strength]', (n) => {
      const [k, x] = n.dataset.strength.split(':');
      save({ rules: { ...v.data.rules, strength: { ...v.data.rules.strength, [k]: x }, ...(k === 'first' ? { homeroomFirst: x !== 'off' } : {}) } });
    });
    // 학급별·교사별
    $('tt-pick')?.addEventListener('change', (e) => { state.cls = e.target.value; draw(); });
    all('[data-step]', (n) => { const list = classes(); state.cls = list[(list.indexOf(state.cls) + Number(n.dataset.step) + list.length) % list.length]; draw(); });
    all('[data-who]', (n) => { state.who = n.dataset.who; draw(); });
    $('tt-who-find')?.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      app.querySelectorAll('[data-who]').forEach((n) => { n.hidden = q !== '' && !n.textContent.includes(q); });
    });
    $('tt-export')?.addEventListener('click', async () => {
      const res = await call('export');
      if (res) { draw(); $('tt-error').hidden = false; $('tt-error').className = 'tt-sub'; $('tt-error').textContent = `저장했어요: ${res.saved}`; }
    });
  }
}

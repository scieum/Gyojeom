// 교과서 (사용자 2026-12-29, 피그마 401:20849 수령 안내 · 401:21242 수령 목록 · 401:21668 주문 뒤 바뀐 학생)
let pickedClass = null; // 수령 목록에서 고른 반 (null = 전체)

export async function openTextbook(ctx, hash) {
  const { app, path, esc, btn, btnGhost, workHeader } = ctx;
  const tb = (action, arg) => window.gyojeom.textbook(path, action, arg);
  let v = await tb('get');
  if (location.hash !== hash) return;
  const seg = (items, on, attr) => `<span class="inline-flex gap-0.5 rounded-lg bg-[#f3f3f3] p-[3px]">${items.map(([value, label]) =>
    `<button type="button" ${attr}="${esc(value)}" aria-pressed="${value === on}" class="h-6 rounded-md px-2.5 text-[12px] ${value === on ? 'bg-white font-semibold' : 'text-[#707070]'}">${label}</button>`).join('')}</span>`;
  const empty = (title, sub, link) => `<div class="gyo-empty">${appearance.art('inspect', 120)}<h2>${title}</h2><p>${sub}</p>${link ? `<div class="gyo-empty-act"><a href="${link[0]}" class="${btn}">${link[1]}</a></div>` : ''}</div>`;
  const page = (body, action = '', full = false) => { app.innerHTML = `<section class="${full ? 'gyo-full' : ''}">${workHeader('교과서', { action })}${body}</section>`; };
  const msg = (text) => ui.saved(text); // 오른쪽 아래 알림 (interaction.js)

  if (!v.students.length) { page(empty('수강신청 결과를 먼저 올려 주세요', '학생마다 받을 교과서는 수강신청 결과와 편제표로 정해요.', ['#/work/upload/enroll', '수강신청 결과 올리기']), '', true); return; }

  // 1. 수령 안내: 과목마다 받을 인원과 교과서 있음/없음
  if (hash === '#/work/textbooks') {
    const without = v.subjects.filter((x) => x.none).length;
    const groups = [...new Set(v.subjects.map((x) => x.group))];
    page(`<div class="gyo-panel">
      <div class="mb-2 flex items-baseline gap-2"><h2 class="text-[14px]!">${v.year}학년도 ${v.grade}학년이 받는 교과서</h2><span class="text-[12px] text-[#707070]">교과서가 없는 과목은 ‘없음’으로 두면 모든 목록에서 빠져요.</span></div>
      <p id="textbook-summary" class="mb-3 flex items-baseline gap-2"><b class="text-[13px]">교과서 ${v.subjects.length - without}과목 · 없음 ${without}과목</b><span class="text-[12px] text-[#707070]">${v.hasCurriculum ? '학교 지정은 편제표, 선택 과목은 수강신청 결과에서 가져와요' : '편제표가 없어 학교 지정 과목은 빠져 있어요. 편제표를 만들면 함께 나와요'}</span></p>
      <table id="textbook-subjects" class="w-full max-w-[580px] text-[12px] [&_td]:py-0!"><thead><tr class="bg-[#f3f3f3] text-[#707070]"><th class="h-[30px] w-[120px] pl-2 text-left">구분</th><th class="pl-2 text-left">과목</th><th class="w-[100px]">받는 학생</th><th class="w-[140px]">교과서</th></tr></thead>
      <tbody>${groups.map((g) => `<tr class="border-b border-[#ececec] bg-[#fafafa]"><td colspan="4" class="h-[26px] pl-2 font-semibold">${esc(g)}</td></tr>
        ${v.subjects.filter((x) => x.group === g).map((x) => `<tr class="border-b border-[#ececec] ${x.none ? 'text-[#adadad]' : ''}"><td></td><td class="h-8 pl-2">${esc(x.name)}</td><td class="text-center">${x.count}명</td>
          <td class="text-center">${seg([[`${v.subjects.indexOf(x)}:0`, '있음'], [`${v.subjects.indexOf(x)}:1`, '없음']], `${v.subjects.indexOf(x)}:${x.none ? 1 : 0}`, 'data-none')}</td></tr>`).join('')}`).join('')}</tbody></table></div>`);
    for (const b of app.querySelectorAll('[data-none]')) b.onclick = async () => {
      const [i, none] = b.dataset.none.split(':');
      await tb('none', { key: v.subjects[Number(i)].key, none: none === '1' });
      openTextbook(ctx, hash);
    };
    return;
  }

  // 2. 수령 목록: 반을 골라 미리 보고, 반별 수령 목록(사용자 양식)과 학생별 수령 확인표를 저장
  if (hash === '#/work/textbooks/list') {
    const list = v.subjects.filter((x) => !x.none);
    const groups = [];
    for (const x of list) { if (groups.at(-1)?.name === x.group) groups.at(-1).span++; else groups.push({ name: x.group, span: 1 }); }
    if (pickedClass != null && !v.classes.includes(pickedClass)) pickedClass = null;
    const students = v.students.filter((s) => pickedClass == null || s.cls === pickedClass);
    const has = (s, x) => s.picks.includes(x.key);
    const chip = (cls, label) => `<button type="button" data-class="${cls ?? ''}" aria-pressed="${cls === pickedClass}" class="h-[30px] rounded-lg px-2.5 text-[12px] ${cls === pickedClass ? 'bg-[#f3f3f3] font-semibold' : 'border border-[#e0e0e0]'}">${label}</button>`;
    const td = 'h-8 border-b border-[#ececec] text-center';
    page(`<div class="gyo-panel">
      <div id="textbook-classes" class="mb-4 flex flex-wrap gap-1.5">${chip(null, '전체')}${v.classes.map((c) => chip(c, `${v.grade}-${c}`)).join('')}</div>
      <p id="textbook-list-note" class="mb-4 text-[12px] text-[#707070]">${pickedClass == null ? '전체' : `${v.grade}-${pickedClass}`} · ${students.length}명 · 신학번(진급반) 기준 · 반마다 시트를 나눠 이 모양 그대로 엑셀로 저장해요</p>
      <div class="overflow-x-auto"><table id="textbook-table" class="whitespace-nowrap text-[12px] [&_td]:py-0!">
        <thead><tr>${'<th colspan="4" class="h-[26px] border border-[#d0d0d0] bg-[#e6e6e6]"></th>'}${groups.map((g) => `<th colspan="${g.span}" class="h-[26px] border border-[#d0d0d0] bg-[#e6e6e6] font-semibold text-[#141414]">${esc(g.name)}</th>`).join('')}</tr>
          <tr class="bg-[#f3f3f3] text-[#707070]">${['순번', '신학번', '이름', '과목수'].map((h) => `<th class="h-[30px] min-w-[56px] px-2 font-normal">${h}</th>`).join('')}${list.map((x) => `<th class="min-w-[72px] px-2 font-normal">${esc(x.name)}</th>`).join('')}</tr></thead>
        <tbody><tr class="bg-[#f7f8fb] font-semibold"><td class="${td}" colspan="3">합계</td><td class="${td}">${students.reduce((n, s) => n + list.filter((x) => has(s, x)).length, 0)}</td>${list.map((x) => `<td class="${td}">${students.filter((s) => has(s, x)).length}</td>`).join('')}</tr>
          ${students.map((s, i) => `<tr><td class="${td}">${i + 1}</td><td class="${td}">${esc(s.no)}</td><td class="${td} text-left">${esc(s.name)}</td><td class="${td}">${list.filter((x) => has(s, x)).length}</td>${list.map((x) => `<td class="${td}">${has(s, x) ? 1 : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`,
      `<button type="button" id="textbook-slips" class="${btnGhost}">학생별 수령 확인표</button><button type="button" id="textbook-classes-save" class="${btn}">반별 수령 목록 저장</button>`);
    for (const b of app.querySelectorAll('[data-class]')) b.onclick = () => { pickedClass = b.dataset.class === '' ? null : Number(b.dataset.class); openTextbook(ctx, hash); };
    const save = (action) => async () => { const r = await tb(action); if (r.ok) msg(`${r.file}을(를) 저장했어요.`); else if (r.error) msg(r.error); };
    document.getElementById('textbook-classes-save').onclick = save('save-classes');
    document.getElementById('textbook-slips').onclick = save('save-slips');
    return;
  }

  // 3. 주문 뒤 바뀐 학생: 주문 기준(지금 상태 또는 지난 버전)을 정하고, 그 뒤 바뀐 학생마다 주문 때/지금 과목 중 무엇으로 받을지
  const chooseBase = async () => {
    const r = await window.gyojeom.versions(path, 'list');
    const rows = (r.rows ?? []).filter((x) => !x.current);
    const box = document.createElement('div');
    box.innerHTML = `<div id="textbook-base-dialog" role="dialog" aria-modal="true" aria-labelledby="textbook-base-title" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <div class="w-[440px] rounded-xl border border-[#e0e0e0] bg-white p-6 shadow-xl"><h2 id="textbook-base-title" class="mb-1 text-[17px]!">교과서 주문 기준 정하기</h2>
        <p class="mb-3 text-[13px] text-[#707070]">교과서를 주문한 때의 수강신청을 기준으로 삼아요. 그 뒤 바뀐 학생은 주문 때 과목으로 받아요.</p>
        <button type="button" data-base="" class="mb-2 flex w-full items-center rounded-lg border border-[#4c6ef5] bg-[#edf2ff] px-3 py-2 text-left text-[13px] font-semibold text-[#364fc7]">지금 상태로 정하기</button>
        <p class="mb-1 text-[12px] text-[#707070]">또는 그때 버전 고르기</p>
        <div class="max-h-[240px] overflow-y-auto rounded-lg border border-[#e0e0e0]">${rows.map((x) => `<button type="button" data-base="${esc(x.id)}" class="flex w-full items-center gap-2 border-b border-[#f0f0f0] px-3 py-2 text-left text-[13px] hover:bg-[#f3f5fb]"><span class="flex-1">${esc(x.name)}</span><span class="text-[12px] text-[#707070]">${esc(when(x.at))}</span></button>`).join('') || '<p class="p-3 text-[12px] text-[#707070]">지난 버전이 없어요</p>'}</div>
        <div class="mt-4 flex justify-end"><button type="button" id="textbook-base-cancel" class="${btnGhost}">취소</button></div></div></div>`;
    const dlg = box.firstElementChild;
    document.body.append(dlg);
    const close = () => dlg.remove();
    dlg.querySelector('#textbook-base-cancel').onclick = close;
    for (const b of dlg.querySelectorAll('[data-base]')) b.onclick = async () => { close(); const res = await tb('base', b.dataset.base ? { version: b.dataset.base } : {}); if (res.error) msg(res.error); openTextbook(ctx, hash); };
  };
  const when = (at) => { const d = new Date(at); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  if (!v.base) {
    page(`<div class="gyo-panel">${empty('아직 교과서 주문 기준을 정하지 않았어요', '교과서를 주문한 때의 수강신청을 기준으로 정해 두면, 그 뒤 선택을 바꾼 학생도 주문 때 과목으로 받게 할 수 있어요.')}</div>`,
      `<button type="button" id="textbook-base" class="${btn}">주문 기준 정하기</button>`);
  } else {
    page(`<div class="gyo-panel">
      <div id="textbook-base-note" class="mb-4 flex items-center gap-2 rounded-lg bg-[#edf2ff] px-4 py-2.5"><span class="h-2 w-2 shrink-0 rounded-full bg-[#4c6ef5]" aria-hidden="true"></span>
        <b class="text-[13px]">교과서 주문 기준: ${esc(when(v.base.at))} · ${esc(v.base.label)}</b><span class="text-[12px] text-[#505768]">이 뒤에 바뀐 수강신청은 아래에서 학생마다 정해요</span></div>
      <p id="textbook-changed-summary" class="mb-3 flex items-baseline gap-2"><b class="text-[13px]">주문 뒤 수강신청이 바뀐 학생 ${v.changed.length}명</b><span class="text-[12px] text-[#707070]">기본은 주문 때 과목으로 받아요. 교과서를 바꿔 준 학생만 ‘지금’으로 바꿔요.</span></p>
      ${v.changed.length ? `<table id="textbook-changed" class="w-full max-w-[660px] text-[12px] [&_td]:py-0!"><thead><tr class="bg-[#f3f3f3] text-[#707070]"><th class="h-[30px] w-[70px] pl-2 text-left">신학번</th><th class="w-[70px] pl-2 text-left">이름</th><th class="pl-2 text-left">주문 때 과목</th><th class="pl-2 text-left">지금 과목</th><th class="w-[140px]">교과서</th></tr></thead>
        <tbody>${v.changed.map((c) => `<tr class="border-b border-[#ececec]"><td class="h-8 pl-2">${esc(c.no)}</td><td class="pl-2">${esc(c.name)}</td><td class="pl-2">${esc(c.before.join(' · '))}</td><td class="pl-2">${esc(c.now.join(' · '))}</td>
          <td class="text-center">${seg([[`${c.student_no}:base`, '주문 때'], [`${c.student_no}:now`, '지금']], `${c.student_no}:${c.use}`, 'data-use')}</td></tr>`).join('')}</tbody></table>` : '<p class="text-[13px] text-[#707070]">주문 뒤에 수강신청을 바꾼 학생이 없어요.</p>'}</div>`,
      `<button type="button" id="textbook-base" class="${btnGhost}">주문 기준 바꾸기</button>`);
    for (const b of app.querySelectorAll('[data-use]')) b.onclick = async () => { const [no, use] = b.dataset.use.split(':'); await tb('use', { student_no: no, use }); openTextbook(ctx, hash); };
  }
  document.getElementById('textbook-base').onclick = chooseBase;
}

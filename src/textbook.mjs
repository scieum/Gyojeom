// 교과서 (사용자 2026-12-29, 피그마 401:20849 수령 안내 · 401:21242 수령 목록 · 401:21668 주문 뒤 바뀐 학생)
let pickedClass = null; // 수령 목록에서 고른 반 (null = 전체)

export async function openTextbook(ctx, hash) {
  const { app, path, esc, btn, btnGhost, workHeader } = ctx;
  const tb = (action, arg) => window.gyojeom.textbook(path, action, arg);
  let v = await tb('get');
  if (location.hash !== hash) return;
  const seg = (items, on, attr) => `<span class="inline-flex gap-0.5 rounded-lg bg-[#f3f3f3] p-[3px]">${items.map(([value, label]) =>
    `<button type="button" ${attr}="${esc(value)}" aria-pressed="${value === on}" class="h-6 rounded-md px-2.5 text-[12px] ${value === on ? 'bg-white font-semibold' : 'text-[#707070]'}">${label}</button>`).join('')}</span>`;
  const empty = (title, sub, link) => `<div class="gyo-empty">${appearance.art('inspect', 120)}<h2>${title}</h2><p>${sub}</p>${link ? `<div class="gyo-empty-act">${Array.isArray(link) ? `<a href="${link[0]}" class="${btn}">${link[1]}</a>` : link}</div>` : ''}</div>`;
  const page = (body, action = '', full = false) => { app.innerHTML = `<section class="${full ? 'gyo-full' : ''}">${workHeader('교과서', { action })}${body}</section>`; };
  const msg = (text) => ui.saved(text); // 오른쪽 아래 알림 (interaction.js)

  if (!v.students.length) { page(empty('수강신청 결과를 먼저 올려 주세요', '학생마다 받을 교과서는 수강신청 결과와 편제표로 정해요.', ['#/work/upload/enroll', '수강신청 결과 올리기']), '', true); return; }

  // 1. 수령 안내: 과목마다 받을 인원과 교과서 있음/없음
  if (hash === '#/work/textbooks') {
    const without = v.subjects.filter((x) => x.none).length;
    const groups = [...new Set(v.subjects.map((x) => x.group))];
    page(`<div class="gyo-panel">
      <div class="mb-2 flex items-baseline gap-2"><h2 class="text-[14px]!">${v.year}학년도 ${v.grade}학년이 받는 교과서</h2><span class="text-[12px] text-[#707070]">교과서가 없는 과목은 ‘없음’으로 두면 받을 교과서에서 빠지고, 목록과 확인서에는 ‘교과서 없음’으로 보여요.</span></div>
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

  if(hash==='#/work/textbooks/student'){
    const {bookStudents}=await import('./student-output.mjs');
    if(hash===location.hash)bookStudents(v,page,tb,esc,btn,btnGhost);
    return;
  }
  if (hash === '#/work/textbooks/list') {
    const list = v.subjects; // 교과서 없는 과목도 열은 두고 1을 넣지 않는다 (피그마 632:24954)
    const groups = [];
    for (const x of list) { if (groups.at(-1)?.name === x.group) groups.at(-1).span++; else groups.push({ name: x.group, span: 1 }); }
    if (pickedClass != null && !v.classes.includes(pickedClass)) pickedClass = null;
    const students = v.students.filter((s) => pickedClass == null || s.cls === pickedClass);
    const has = (s, x) => !x.none && s.picks.includes(x.key);
    const chip = (cls, label) => `<button type="button" data-class="${cls ?? ''}" aria-pressed="${cls === pickedClass}" class="h-[30px] rounded-lg px-2.5 text-[12px] ${cls === pickedClass ? 'bg-[#f3f3f3] font-semibold' : 'border border-[#e0e0e0]'}">${label}</button>`;
    const td = 'h-8 border-b border-[#ececec] text-center';
    page(`<div class="gyo-panel book-list">
      <div id="textbook-classes" class="mb-4 flex flex-wrap gap-1.5">${chip(null, '전체')}${v.classes.map((c) => chip(c, `${v.grade}-${c}`)).join('')}</div>
      <p id="textbook-list-note" class="mb-4 text-[12px] text-[#707070]">${pickedClass == null ? '전체' : `${v.grade}-${pickedClass}`} · ${students.length}명 · 신학번(진급반) 기준 · 교과서 없는 과목은 열만 두고 1을 넣지 않아요 · 반마다 시트를 나눠 이 모양 그대로 엑셀로 저장해요</p>
      <div class="book-scroll" tabindex="0" aria-label="교과서 수령 목록"><table id="textbook-table" class="whitespace-nowrap text-[12px] [&_td]:py-0!">
        <thead><tr>${'<th colspan="4" class="h-[26px] border border-[#d0d0d0] bg-[#e6e6e6]"></th>'}${groups.map((g) => `<th colspan="${g.span}" class="h-[26px] border border-[#d0d0d0] bg-[#e6e6e6] font-semibold text-[#141414]">${esc(g.name)}</th>`).join('')}</tr>
          <tr class="bg-[#f3f3f3] text-[#707070]">${['순번', '신학번', '이름', '과목수'].map((h) => `<th class="h-[30px] min-w-[56px] px-2 font-normal">${h}</th>`).join('')}${list.map((x) => `<th class="min-w-[72px] px-2 font-normal">${x.none ? `<span class="block leading-[13px] text-[#adadad]">${esc(x.name)}<br><span class="text-[10px]">교과서 없음</span></span>` : esc(x.name)}</th>`).join('')}</tr></thead>
        <tbody><tr class="bg-[#f7f8fb] font-semibold"><td class="${td}" colspan="3">합계</td><td class="${td}">${students.reduce((n, s) => n + list.filter((x) => has(s, x)).length, 0)}</td>${list.map((x) => `<td class="${td}${x.none ? ' font-normal text-[#adadad]' : ''}">${x.none ? '—' : students.filter((s) => has(s, x)).length}</td>`).join('')}</tr>
          ${students.map((s, i) => `<tr><td class="${td}">${i + 1}</td><td class="${td}">${esc(s.no)}</td><td class="${td} text-left">${esc(s.name)}</td><td class="${td}">${list.filter((x) => has(s, x)).length}</td>${list.map((x) => `<td class="${td}">${has(s, x) ? 1 : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`,
      `<button type="button" id="textbook-slips" class="${btnGhost}">학생별 수령 확인서</button><button type="button" id="textbook-classes-save" class="${btn}">반별 수령 목록 저장</button>`);
    for (const b of app.querySelectorAll('[data-class]')) b.onclick = () => { pickedClass = b.dataset.class === '' ? null : Number(b.dataset.class); openTextbook(ctx, hash); };
    const save = (action) => async () => { const r = await tb(action); if (r.ok) msg(`${r.file}을(를) 저장했어요.`); else if (r.error) msg(r.error); };
    document.getElementById('textbook-classes-save').onclick = save('save-classes');
    document.getElementById('textbook-slips').onclick = save('save-slips');
    return;
  }

  // 3. 주문 뒤 바뀐 학생: 주문 기준(지금 상태 또는 지난 버전)을 정하고, 그 뒤 바뀐 학생마다 주문 때/지금 과목 중 무엇으로 받을지
  // 주문 기준 정하기 (피그마 410:519, 유아이볼 오프린트미·굿닥 참고): 방법 카드 3개 → 고른 방법의 자세한 칸 → 정하기
  const chooseBase = async () => {
    const r = await window.gyojeom.versions(path, 'list');
    const rows = (r.rows ?? []).filter((x) => !x.current);
    let mode = 'file', version = null;
    const ways = [['now', '지금 상태', '지금 수강신청을<br>그대로 기준으로', 'M3 8.5l3 3 7-7'], ['file', '엑셀 올리기', '주문 때 받아 둔<br>수강신청 명단', 'M8 10.5V2 M4.5 5.5 8 2l3.5 3.5 M3 13.5h10'], ['version', '지난 버전', '그때 저장해 둔<br>버전에서 고르기', null]];
    const icon = (d, key) => d ? `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>` : navIcon(key);
    const dlg = document.createElement('div');
    dlg.id = 'textbook-base-dialog';
    dlg.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/20';
    document.body.append(dlg);
    const close = () => dlg.remove();
    const apply = async (arg, action = 'base') => {
      close();
      const res = await tb(action, arg);
      if (res.error) msg(res.error);
      else if (action === 'base-file' && res.changed) msg(`주문 때 엑셀과 지금 수강신청(분반에 쓰는 자료)을 맞춰 봤어요. 다른 학생 ${res.changed.length}명`);
      openTextbook(ctx, hash);
    };
    const draw = () => {
      const detail = mode === 'file'
        ? `<div id="textbook-base-drop" class="flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#c5d0fa] bg-[#fafbff] px-4 pb-5 pt-[22px] text-center">
            <span class="text-[#4c6ef5]">${icon(ways[1][3])}</span><b class="text-[14px]">주문 때 수강신청 엑셀을 끌어다 놓아요</b><span class="text-[12px] text-[#707070]">공통 양식이고, 쓰던 양식도 그대로 읽어요.</span>
            <button type="button" id="textbook-base-pick" class="${btnGhost} mt-1">파일 고르기</button></div>`
        : mode === 'version'
          ? `<div class="max-h-[176px] overflow-y-auto rounded-xl border border-[#e0e0e0]">${rows.map((x) => `<button type="button" data-version="${esc(x.id)}" aria-pressed="${x.id === version}" class="flex w-full items-center gap-2 border-b border-[#f0f0f0] px-4 py-2.5 text-left text-[13px] last:border-b-0 ${x.id === version ? 'bg-[#f5f7ff] font-semibold text-[#364fc7]' : 'hover:bg-[#fafafa]'}"><span class="flex-1">${esc(x.name)}</span><span class="text-[12px] font-normal text-[#707070]">${esc(when(x.at))}</span></button>`).join('') || '<p class="p-4 text-[13px] text-[#707070]">저장된 지난 버전이 없어요.</p>'}</div>`
          : '<p class="rounded-xl bg-[#f7f8fa] px-4 py-3.5 text-[13px] text-[#505768]">지금 올려 둔 수강신청을 그대로 교과서 주문 기준으로 삼아요.</p>';
      const ready = mode === 'now' || (mode === 'version' && version);
      dlg.innerHTML = `<div role="dialog" aria-modal="true" aria-labelledby="textbook-base-title" class="w-[560px] rounded-2xl bg-white px-7 pb-6 pt-[26px] shadow-[0_16px_40px_rgba(0,0,0,0.14)]">
        <h2 id="textbook-base-title" class="text-[18px]! font-bold">교과서 주문 기준 정하기</h2>
        <p class="mt-1.5 text-[13px] leading-5 text-[#707070]">교과서를 주문한 때의 수강신청을 골라요.<br>그 뒤 바뀐 학생은 주문 때 과목으로 받아요.</p>
        <div class="mt-5 grid grid-cols-3 gap-2.5">${ways.map(([key, title, sub, d]) => { const on = key === mode; return `<button type="button" data-way="${key}" aria-pressed="${on}" class="rounded-xl p-4 text-left ${on ? 'bg-[#f5f7ff] shadow-[inset_0_0_0_1.5px_#4c6ef5]' : 'shadow-[inset_0_0_0_1px_#e0e0e0] hover:bg-[#fafafa]'}">
          <span class="flex items-center justify-between"><span class="grid h-8 w-8 place-items-center rounded-lg ${on ? 'bg-[#e5ebff] text-[#4c6ef5] [&_.gyo-nav-icon]:text-[#4c6ef5]' : 'bg-[#f3f3f3] text-[#525762]'}">${icon(d, 'versions')}</span>
            <span class="h-4 w-4 rounded-full ${on ? 'border-[5px] border-[#4c6ef5]' : 'border-[1.5px] border-[#c8c8c8]'}" aria-hidden="true"></span></span>
          <b class="mt-3.5 block text-[14px] ${on ? 'text-[#364fc7]' : ''}">${title}</b><span class="mt-1 block text-[12px] leading-[18px] text-[#707070]">${sub}</span></button>`; }).join('')}</div>
        <div class="mt-4">${detail}</div>
        <div class="mt-5 flex items-center gap-2"><button type="button" id="textbook-base-template" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#364fc7]">${icon('M8 2v8.5 M4.5 7 8 10.5 11.5 7 M3 13.5h10')}공통 양식 내려받기</button>
          <span class="flex-1"></span><button type="button" id="textbook-base-cancel" class="${btnGhost}">취소</button><button type="button" id="textbook-base-ok" class="${btn}" ${ready ? '' : 'disabled'}>정하기</button></div></div>`;
      for (const b of dlg.querySelectorAll('[data-way]')) b.onclick = () => { mode = b.dataset.way; draw(); };
      for (const b of dlg.querySelectorAll('[data-version]')) b.onclick = () => { version = b.dataset.version; draw(); };
      dlg.querySelector('#textbook-base-cancel').onclick = close;
      dlg.querySelector('#textbook-base-template').onclick = async () => { const res = await window.gyojeom.enrollTemplate(); if (res.ok) msg(`${res.file}을(를) 저장했어요.`); else if (res.error) msg(res.error); };
      dlg.querySelector('#textbook-base-ok').onclick = () => apply(mode === 'version' ? { version } : {});
      const drop = dlg.querySelector('#textbook-base-drop');
      if (drop) {
        dlg.querySelector('#textbook-base-pick').onclick = () => apply({}, 'base-file');
        drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('border-[#4c6ef5]'); };
        drop.ondragleave = () => drop.classList.remove('border-[#4c6ef5]');
        drop.ondrop = (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) apply({ path: window.gyojeom.pathOf(f) }, 'base-file'); };
      }
    };
    draw();
  };
  const when = (at) => { const d = new Date(at); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  if (!v.base) {
    // 판 가운데, 단추는 안내 바로 아래, 긴 설명은 두 줄 (피그마 577:23394)
    page(empty('아직 교과서 주문 기준을 정하지 않았어요', '교과서를 주문한 때의 수강신청을 기준으로 정해 두면,<br>그 뒤 선택을 바꾼 학생도 주문 때 과목으로 받게 할 수 있어요.', `<button type="button" id="textbook-base" class="${btn}">주문 기준 정하기</button>`), '', true);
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

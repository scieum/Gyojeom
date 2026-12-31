import { renderGroups } from './assignment-groups.mjs';

export async function openGrid(app, d, esc, refresh, configure, saved) {
  const api = window.gyojeom, file = d.filePath;
  const dialog = document.createElement('dialog');
  dialog.className = 'ag';
  dialog.setAttribute('aria-label', '이동반 작업표');
  const done = d.assign.done;
  const { groups, subjects } = d.sections;
  dialog.innerHTML = `<header class="ag-bar"><h2>이동반 작업표</h2>
    <span class="ag-warn">${done ? '미배정 '+d.assign.unassigned+'명' : '배정 전'}</span>
    <span class="ag-space"></span><button id="ag-settings">그룹 설정</button><button id="ag-close">닫기</button></header>
    <section id="ag-main"><div class="ag-bar">
    <select aria-label="선택 묶음">${groups.map(g=>'<option>'+esc(g.group)+'</option>').join('')}</select>
    <input type="search" aria-label="이름 또는 학번 검색" placeholder="이름 또는 학번 검색">
    ${done ? '<label><input type="checkbox"> 미배정만</label>' : ''}
    </div><div class="ag-panes"><section><h3>학생별 선택 과목</h3><div class="ag-scroll" id="ag-left">불러오는 중…</div></section>
    <section><h3>과목별 이동반 <small>${done ? '! 미배정　·　빨간 숫자 정원 초과' : '✓ 신청'}</small></h3>
    <div class="ag-scroll" id="ag-right"></div><div id="ag-detail" aria-live="polite"></div></section></div></section>
    <section id="ag-groups" hidden></section>`;
  app.append(dialog);
  const $ = s => dialog.querySelector(s);
  dialog.onclose = () => dialog.remove();
  // 새 창(피그마 514:22653)에서는 닫기·Esc가 창을 닫는다
  const own = document.body.dataset.window === 'grid';
  $('#ag-close').onclick = () => own ? window.close() : dialog.close();
  if (own) dialog.oncancel = (e) => { e.preventDefault(); window.close(); };
  dialog.showModal();
  const settings = $('#ag-settings');
  settings.onclick = () => {
    const on = $('#ag-groups').hidden;
    $('#ag-main').hidden = on;
    $('#ag-groups').hidden = !on;
    settings.textContent = on ? '작업표로 돌아가기' : '그룹 설정';
    if (on) renderGroups($('#ag-groups'), d.sections, esc, edit => {
      dialog.close();
      configure(edit);
    });
  };

  const byStudent = new Map();
  const data = await api.later('assignment-grid', file,d.movingTerm);
  if (!Array.isArray(data)) {
    $('#ag-left').textContent = data?.error || '신청 내역을 읽지 못했어요.';
    return;
  }
  const planned = new Map(); // 학생 배정 전: 시간 묶음 배치로 본 예상 타임 글자
  for (const [no, id, section, letter] of data) {
    if (!byStudent.has(no)) byStudent.set(no, new Map());
    byStudent.get(no).set(id, section);
    if (letter) planned.set(no + '|' + id, letter);
  }
  const sections = new Map(d.assign.sections.map(x=>[x.id,x]));
  const left = $('#ag-left'), right = $('#ag-right'), detail = $('#ag-detail');
  const search = $('input[type=search]'), missing = $('input[type=checkbox]');
  const students = [...d.students].sort((a,b)=>String(a.new_student_no||a.student_no).localeCompare(String(b.new_student_no||b.student_no),'ko',{numeric:true}));
  const cells = values => values.map(v=>'<td>'+esc(v ?? '–')+'</td>').join('');
  const label = x => x.block || x.index+'반';
  let cols, lists;
  function draw() {
    const group = groups[$('select').selectedIndex].group;
    cols = subjects.filter(x=>x.group===group);
    lists = cols.map(s=>d.assign.sections.filter(x=>x.subject_id===s.id));
    const times = [...new Set(lists.flat().map(label))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));
    const totals = done || !planned.size ? lists.map(xs=>xs.reduce((n,x)=>n+x.load,0)) : cols.map(c=>[...planned.keys()].filter(k=>k.endsWith('|'+c.id)).length);
    left.innerHTML = `<table><thead><tr>${cells([students.some(s=>s.new_student_no)?'신학번':'학번','이름',...cols.map(s=>s.name)])}</tr>
      <tr>${cells(['','신청',...cols.map(s=>s.count)])}</tr>
      <tr>${cells(['','배정',...totals])}</tr></thead><tbody></tbody></table>`;
    right.innerHTML = `<table><thead><tr>${cells(['과목','정원',...times,'배정','신청'])}</tr></thead>
      <tbody>${cols.map((s,i)=>`<tr>${cells([s.name,s.max])}${times.map(time=>{
        const xs = lists[i].filter(x=>label(x)===time);
        const over = xs.some(x=>x.max!=null && x.load>x.max);
        return `<td class="${over?'ag-over':''}" title="${esc(xs.map(x=>x.index+'반 '+x.load+'명').join(', '))}">${xs.length?xs.reduce((n,x)=>n+x.load,0):''}</td>`;
      }).join('')}${cells([totals[i],s.count])}</tr>`).join('')}</tbody></table>`;
    filter();
  }
  function filter() {
    const q = search.value.trim().toLowerCase();
    let rows = '';
    students.forEach((s,i)=>{
      const picks = byStudent.get(s.student_no);
      if (!picks || ![s.name,s.student_no,s.prev_no,s.new_student_no].some(v=>String(v??'').toLowerCase().includes(q))) return;
      if (!cols.some(c=>picks.has(c.id) && (!missing?.checked || picks.get(c.id)==null))) return;
      rows += `<tr data-i="${i}">${cells([s.new_student_no || s.student_no,s.name])}${cols.map((c,j)=>{
        if (!picks.has(c.id)) return '<td></td>';
        const x = sections.get(picks.get(c.id));
        const draft = !done && planned.get(s.student_no+'|'+c.id);
        const value = !done ? draft || '✓' : x ? label(x) : '!';
        return `<td><button data-j="${j}" class="${value==='!'?'ag-miss':''}" title="${esc(s.name+' · '+c.name+' · '+(x?x.index+'반':done?'미배정':draft?draft+'타임 (예상)':'신청'))}">${esc(value)}</button></td>`;
      }).join('')}</tr>`;
    });
    left.querySelector('tbody').innerHTML = rows || `<tr><td colspan="${cols.length+2}">해당 학생이 없어요.</td></tr>`;
    right.querySelector('.ag-on')?.classList.remove('ag-on');
    detail.textContent = '학생의 과목 칸을 선택하면 분반을 확인할 수 있어요.';
  }
  left.onclick = e => {
    const cell = e.target.closest('button[data-j]');
    if (!cell) return;
    const tr = cell.closest('tr'), j = Number(cell.dataset.j);
    const s = students[tr.dataset.i], c = cols[j], no = s.student_no;
    const current = sections.get(byStudent.get(no).get(c.id));
    dialog.querySelectorAll('.ag-on,.ag-picked').forEach(n=>n.classList.remove('ag-on','ag-picked'));
    tr.classList.add('ag-on');
    cell.classList.add('ag-picked');
    const row = right.querySelector('tbody').rows[j];
    row.classList.add('ag-on');
    row.scrollIntoView({block:'nearest', inline:'nearest'});
    detail.innerHTML = `<b>${esc(s.name)} · ${esc(c.name)} · ${current?current.index+'반':done?'미배정':'신청'}</b>
      <div class="ag-options">${lists[j].map((x,k)=>`<button data-k="${k}" ${x===current||!done?'disabled':''}>${esc(x.block??'–')} · ${x.index}반　${x.load} / ${x.max??'–'}</button>`).join('')}
      ${done&&!current?'<button class="ag-primary" id="ag-fix">미배정 해결</button>':''}</div><output></output>`;
    const fix = $('#ag-fix');
    if (fix) fix.onclick = () => { dialog.close(); refresh(null,{no,subjectId:c.id}); };
    for (const b of detail.querySelectorAll('[data-k]')) b.onclick = () => {
      const x = lists[j][b.dataset.k], out = detail.querySelector('output');
      out.innerHTML = `${esc(x.block??'–')} · ${x.index}반으로 <button class="ag-primary">배정하기</button>`;
      out.querySelector('button').onclick = async () => {
        dialog.inert = true;
        try {
          const result = await api.moveStudent(file,no,c.id,x.id);
          if (result.error) { out.textContent = result.error; return; }
          const state = { group: $('select').selectedIndex, query: search.value,
            missing: missing.checked, top: left.scrollTop, left: left.scrollLeft,
            message: s.name+' · '+c.name+' · '+x.index+'반에 배정했어요.' };
          if (!dialog.isConnected) return;
          dialog.close();
          await refresh();
          const updated = await api.getWork(file,d.movingTerm);
          if ((own || app.querySelector('#open-grid')) && !updated.error)
            await openGrid(app, updated, esc, refresh, configure, state);
        } finally { dialog.inert = false; }
      };
    };
  };
  $('select').onchange = draw;
  search.oninput = filter;
  if (missing) missing.onchange = filter;
  if (saved) {
    $('select').selectedIndex = saved.group;
    search.value = saved.query;
    missing.checked = saved.missing;
  }
  draw();
  if (saved) {
    left.scrollTo(saved.left, saved.top);
    detail.textContent = saved.message;
  }
}

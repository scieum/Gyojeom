// '나중' 기능 화면 조각 (docs/slices.md 나중 L3·L4). 피그마 '나중 기능 (12-29)' 299:17626
// 배정 화면(미배정 0명 상태)의 #later-assign 자리에: 고르게 나누기 결과 띠, 여러 학생 한꺼번에 옮기기, 옮긴 기록
let note = null; // 다시 그린 뒤 한 번 보여 줄 결과 띠
let lastFrom = null; // 다시 그려도 고른 분반을 그대로

const when = (iso) => { const t = new Date(iso); return `${t.getMonth() + 1}월 ${t.getDate()}일 ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`; };

export async function assignTools({ app, file, term, esc, btn, btnGhost, banner, refresh }) {
  const box = app.querySelector('#later-assign');
  if (!box) return;
  const v = await window.gyojeom.later('assign-view', file,term);
  if (!box.isConnected) return;
  const label = (x) => `${x.subject} ${x.index}반${x.block ? ` (${x.block})` : ''} · ${x.load}명`;
  const multi = v.sections.filter((x) => v.sections.some((y) => y !== x && y.subject_id === x.subject_id));
  const from = multi.find((x) => x.id === lastFrom) ?? multi[0];
  const shown = note;
  note = null;
  box.innerHTML = `${shown ? banner(shown.tone, 'later-note', `<b>${esc(shown.title)}</b>`, esc(shown.sub)) : ''}
    <div class="mt-4 grid grid-cols-[1fr_309px] items-start gap-4">
      <div id="bulk-card" class="overflow-hidden rounded-xl border border-[#e0e0e0]">
        <div class="px-4 py-3"><h2 class="text-[15px] font-bold">여러 학생 한꺼번에 옮기기</h2><p class="text-[12px] text-[#707070]">같은 과목의 다른 분반으로만 옮겨요</p></div>
        ${from ? `<div class="flex items-center gap-2 border-t border-[#e0e0e0] px-4 py-3"><label for="bulk-from" class="text-[12px] font-semibold text-[#707070]">분반</label>
          <select id="bulk-from" class="w-[260px]">${multi.map((x) => `<option value="${x.id}" ${x === from ? 'selected' : ''}>${esc(label(x))}</option>`).join('')}</select></div>
        <div id="bulk-list" class="max-h-[246px] overflow-y-auto">${from.students.map((s) => `<label class="flex items-center gap-2.5 border-t border-[#e0e0e0] px-4 py-2.5"><input type="checkbox" class="bulk-pick" value="${esc(s.no)}" data-to="${s.to.join(' ')}">
          <span>${esc(s.name)}</span><span class="text-[12px] text-[#707070]">${esc(s.old||s.no)}${s.next?' → '+esc(s.next):''}${s.manual ? ' · 손으로 옮김' : ''}</span><span class="bulk-why ml-auto text-[12px] text-[#adadad]"></span></label>`).join('')}</div>
        <div class="flex items-center gap-2 border-t border-[#e0e0e0] px-4 py-3"><label for="bulk-to" class="sr-only">옮길 분반</label>
          <select id="bulk-to" class="w-[200px]">${multi.filter((x) => x.subject_id === from.subject_id && x !== from).map((x) => `<option value="${x.id}">${esc(`${x.index}반${x.block ? ` (${x.block})` : ''} · ${x.max != null ? `${x.load}/${x.max}` : `${x.load}명`}`)}</option>`).join('')}</select>
          <button type="button" id="bulk-go" class="${btn}" disabled>0명 옮기기</button></div>`
        : '<p class="border-t border-[#e0e0e0] px-4 py-3 text-[#707070]">분반이 둘 이상인 과목이 없어요.</p>'}
      </div>
      <div id="move-log" class="overflow-hidden rounded-xl border border-[#e0e0e0]">
        <div class="px-4 py-3"><h2 class="text-[15px] font-bold">옮긴 기록</h2><p class="text-[12px] text-[#707070]">손으로 옮긴 것만 남아요 · 다시 배정해도 기록은 남아요</p></div>
        <div class="max-h-[300px] overflow-y-auto">${v.log.length ? v.log.slice(0, 100).map((x) => `<div class="border-t border-[#e0e0e0] px-4 py-2.5"><p><b>${esc(x.name)} · ${esc(x.subject)}</b> ${esc(x.from)} → ${esc(x.to)}${x.bulk ? ' · 한꺼번에' : ''}</p><p class="text-[12px] text-[#adadad]">${when(x.at)}</p></div>`).join('')
          : '<p id="move-log-empty" class="border-t border-[#e0e0e0] px-4 py-3 text-[#707070]">아직 손으로 옮긴 학생이 없어요.</p>'}</div>
      </div>
    </div>`;
  box.querySelector('#bulk-from')?.addEventListener('change', (e) => { lastFrom = Number(e.target.value); assignTools({ app, file, term, esc, btn, btnGhost, banner, refresh }); });
  const go = box.querySelector('#bulk-go');
  const picked = () => [...box.querySelectorAll('.bulk-pick:checked')].map((c) => c.value);
  const count = () => { go.disabled = !picked().length; go.textContent = `${picked().length}명 옮기기`; };
  // 고른 분반과 시간이 겹치는 학생은 고를 수 없게 (decisions 6: 같은 과목 안에서만, 시간 겹침 없이)
  const mark = () => {
    const to = box.querySelector('#bulk-to')?.value;
    for (const c of box.querySelectorAll('.bulk-pick')) {
      const can = c.dataset.to.split(' ').includes(to);
      c.disabled = !can;
      if (!can) c.checked = false;
      c.closest('label').classList.toggle('text-[#adadad]', !can);
      c.closest('label').querySelector('.bulk-why').textContent = can ? '' : '시간 겹침';
    }
    count();
  };
  box.querySelector('#bulk-list')?.addEventListener('change', count);
  box.querySelector('#bulk-to')?.addEventListener('change', mark);
  if (go) mark();
  go?.addEventListener('click', async () => {
    go.disabled = true;
    lastFrom = from.id;
    const to = multi.find((x) => String(x.id) === box.querySelector('#bulk-to').value);
    const r = await window.gyojeom.later('move-many', file, picked(), from.subject_id, to.id);
    note = r.error ? { tone: 'bad', title: '옮기지 못했어요', sub: r.error }
      : { tone: r.failed.length ? 'warn' : 'ok', title: `${r.moved.length}명을 ${from.subject} ${to.index}반으로 옮겼어요`,
        sub: r.failed.length ? `못 옮김 ${r.failed.length}명 · ${r.failed.map((f) => `${f.name} ${f.why.replace('옮길 수 없음: ', '')}`).join(' · ')}` : '옮긴 기록에 남았어요' };
    await refresh();
  });
  // L3 고르게 나누기 (제목 줄 버튼)
  const even = app.querySelector('#later-balance');
  if (even) even.onclick = async () => {
    even.disabled = true;
    const r = await window.gyojeom.later('balance', file,term);
    const parts = r.error ? [] : [r.gender && `남학생 수 차이 최대 ${r.before.male}명 → ${r.after.male}명`,
      r.grade ? `성적 평균 차이 최대 ${r.before.grade} → ${r.after.grade}등급` : '진급반 성적이 없어 성별만 맞췄어요', '손으로 옮긴 학생은 그대로'].filter(Boolean);
    note = r.error ? { tone: 'bad', title: '고르게 나누지 못했어요', sub: r.error }
      : r.swaps ? { tone: 'ok', title: `같은 과목 분반끼리 학생 ${r.swaps}쌍을 바꿨어요`, sub: parts.join(' · ') }
      : { tone: 'warn', title: '더 고르게 바꿀 학생이 없어요', sub: parts.join(' · ') };
    await refresh();
  };
}

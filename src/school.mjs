import { renderExam } from './exam.mjs';
export async function openPanel({ app, path, esc, btn, btnGhost, workHeader, renderSide }, mode) {
  const api = window.gyojeom;
  const hash = location.hash;
  const fmt = n => n == null ? '—' : n.toFixed(2);
  const button = (id, label, primary=false) => `<button type="button" id="${id}" class="${primary ? btn : btnGhost}">${label}</button>`;
  const metrics = pairs=>`<dl class="school-metrics">${pairs.map(([name,value])=>`<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  const input = (id, value='', type='text') => `<input class="w-24 p-2" type="${type}" id="${id}" aria-label="${esc(id)}" value="${esc(value ?? '')}">`;
  const table = (titles, rows) => `<div class="overflow-auto"><table class="w-full text-left text-sm"><thead><tr>${titles.split('|').map(t=>'<th class="py-2">'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr class="border-t">'+row.map(cell=>'<td class="py-2">'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  const $ = id => document.getElementById(id);
  const on = (id, fn, event='click') => $(id)?.addEventListener(event, fn);
  const num = id => $(id).value.trim() === '' ? null : Number($(id).value);
  function printPages(html) {
    const pages=document.createElement('div');
    pages.id='school-print';
    pages.innerHTML=html;
    document.body.append(pages);
    try { window.print(); } finally { pages.remove(); }
  }
  if (!$('school-styles')) {
    const css=document.createElement('link');
    css.id='school-styles';
    css.rel='stylesheet';
    css.href='school.css';
    document.head.append(css);
  }
  let tab = 'scores';
  async function run(action='get', payload) {
    const previous=$('task-error');
    // 진급반 순위 탭: 계산하는 동안 '순위를 계산하고 있어요'를 먼저 그린다 (피그마 159:7628)
    if (mode==='promote' && action==='get' && location.hash==='#/promote/rank') (await import('./promotion-view.mjs')).promoteWaiting({ app, btnGhost, workHeader });
    const data = await api.schoolTask(path, mode, action, payload);
    if (location.hash !== hash) return;
    if (action!=='get' && previous!==$('task-error')) return;
    if (data.canceled) return;
    if(mode==='exam'&&data.saved){
      const status=$('ex-saved');
      if(status)status.textContent='엑셀 저장 완료 · '+data.saved;
      return data;
    }
    if (data.error) {
      if (!$('task-error')) app.replaceChildren(document.createElement('p'));
      ($('task-error') || app.firstChild).textContent = data.error;
      if (mode==='exam') $('task-error')?.scrollIntoView({block:'nearest'});
      return;
    }
    if(action==='choose')tab='rooms';
    if (mode==='exam') {
      const school=(await api.getSchool()).school;
      data.classes??=school?.classes?.[data.grade-1];
      data.schoolName=school?.name??''; // 출석부 종이 머리글
      if(location.hash!==hash) return;
      renderExam(data,{action,moved:["seat","group","swap","layout"].includes(action)?payload:null,app,workHeader,esc,button,metrics,table,input,$,on,run,printPages});
      return data; // 고사 '다음' 버튼이 성공했는지 본다
    }
    // 진급반 화면은 promotion-view.mjs가 탭(성적·반영 과목·순위·조건·반 배정·진급자료)마다 그린다
    const { renderPromote } = await import('./promotion-view.mjs');
    if (location.hash !== hash) return;
    await renderPromote(data, { action, payload, app, api, path, hash, esc, btn, btnGhost, workHeader, renderSide, run, printPages });
  }
  await run();
}

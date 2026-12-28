export async function openPanel({ app, path, esc, btn, btnGhost, workHeader, renderSide }, mode) {
  const api = window.gyojeom;
  const hash = location.hash;
  const fmt = n => n == null ? '—' : n.toFixed(2);
  const button = (id, label, primary=false) => `<button type="button" id="${id}" class="${primary ? btn : btnGhost}">${label}</button>`;
  const input = (id, value='', type='text') => `<input class="w-24 p-2" type="${type}" id="${id}" aria-label="${esc(id)}" value="${esc(value ?? '')}">`;
  const table = (titles, rows) => `<div class="overflow-auto"><table class="w-full text-left text-sm"><thead><tr>${titles.split('|').map(t=>'<th class="py-2">'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr class="border-t">'+row.map(cell=>'<td class="py-2">'+cell+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  const $ = id => document.getElementById(id);
  const on = (id, fn, event='click') => $(id)?.addEventListener(event, fn);
  const num = id => $(id).value.trim() === '' ? null : Number($(id).value);
  let tab = 'scores';
  async function run(action='get', payload) {
    const data = await api.schoolTask(path, mode, action, payload);
    if (location.hash !== hash) return;
    if (data.canceled) return;
    if (data.error) {
      if (!$('task-error')) app.replaceChildren(document.createElement('p'));
      ($('task-error') || app.firstChild).textContent = data.error;
      return;
    }
    const { students, courses, selected, weights, conversions, levels, skipped } = data;
    app.innerHTML = `<section>${workHeader('진급반 편성')}<div class="gyo-panel space-y-4 text-sm">
      <div class="flex flex-wrap gap-2">${button('scores','성적과 순위',tab==='scores')} ${button('rules','조건과 배정',tab==='rules')}</div>
      <p role="alert" class="text-red-700" id="task-error"></p><div id="task-body" class="space-y-4"></div></div></section>`;
    const body = $('task-body');
    on('scores',()=>{tab='scores';run();});
    on('rules',()=>{tab='rules';run();});
    if (tab==='rules') {
      const {rules,list,subjects,warning}=data;
      const keys=['남','여',...subjects.map(c=>c.key)];
      body.innerHTML=`<p>진급반 수 ${input('count',rules.count,'number')} · 가능 반은 쉼표로 나눠 적어요. 비우면 모든 반이 가능해요.</p>
        <p class="text-red-700">${esc(warning)}</p>
        ${table('조건|선택 인원|평균 등급|가능 반',keys.map((k,i)=>{
          const c=subjects[i-2];
          return [esc(k),c?.count??list.filter(s=>s.gender===k).length,c?.graded?fmt(c.sum/c.graded):'—',input('limit'+i,rules.limits[k]?.join(','))];
        }))}
        <label>분리할 학번 두 개씩 한 줄에 입력 <textarea id="pairs" rows="3" placeholder="10117 10118">${esc(rules.pairs.map(p=>p.join(' ')).join('\n'))}</textarea></label>
        <div>${button('save-rules','조건 저장')} ${button('assign','자동 배정',true)}</div>
        <p>성적과 신청 중 한쪽에만 있어도 배정 대상입니다. 과학 Ⅱ의 이전 학기 Ⅰ 선택 여부는 참고용입니다.</p>
        ${table('학번|이름|자료 대조|선수 과목 확인|진급반|점검',list.map(s=>[esc(s.no),esc(s.name),s.only||'일치',esc(s.science.join(', ')),s.room??'—',s.problem]))}`;
      const save=action=>run(action,{count:num('count'),
        limits:Object.fromEntries(keys.map((k,i)=>[k,$('limit'+i).value.trim().split(/[,\s]+/).filter(Boolean).map(Number)]).filter(([,v])=>v.length)),
        pairs:$('pairs').value.split('\n').filter(l=>l.trim()).map(l=>l.trim().split(/[,\s]+/))});
      on('save-rules',()=>save('rules'));
      on('assign',()=>{if (!list.some(s=>s.room)||confirm('현재 배정안을 새로 계산할까요?')) save('assign');});
      return;
    }
    body.innerHTML = `<p>성적은 이 PC에서만 처리합니다. 동기화되지 않는 로컬 폴더의 작업 파일을 사용하세요.</p>
      ${button('pick-scores','반별 성적 엑셀 고르기',true)}
      <details><summary>임시 엑셀 양식 안내</summary>첫 시트 맨 위에 1학년 1반처럼 적고, 다음 줄에 번호, 이름, 학년, 학기, 교과, 과목, 단위, 석차등급, 성취도, 원점수, 평균, 표준편차, 인원, 학교지정(예)을 넣어요. 학생별 한 과목에 한 줄입니다.</details>`;
    on('pick-scores',()=>{ if (!courses.length || confirm('이전 성적을 교체합니다. 모든 반 파일을 함께 선택하세요.')) run('import'); });
    if (!courses.length) return;
    const filters = ['전체','전체 해제','등급 과목만','학교 지정만','1학년 해제','2학년 해제','무등급 해제'];
    body.insertAdjacentHTML('beforeend', `<details><summary>반영 과목과 환산 설정 · ${courses.length}과목</summary>
      <div class="my-3 flex flex-wrap gap-2">${filters.map((t,i)=>button('filter'+i,t)).join('')}</div>
      ${table('반영|학년 · 학기 · 교과 · 과목|단위|평균|표준편차|인원',courses.map((r,i)=>[
        `<input type="checkbox" id="course${i}" aria-label="${esc(r.key)}" ${!selected || selected.includes(r.key)?'checked':''}>`,esc(r.key),r.units,r.mean??'—',r.sd??'—',r.size??'—']))}
      <p>학년별 상대 비율 ${weights.map((n,i)=> (i+1)+'학년 '+input('weight'+i,n,'number')).join(' ')}</p>
      ${levels.length ? table('성취도|환산 등급|환산 원점수|환산 z점수',levels.map((level,i)=>[esc(level),...['grade','raw','z'].map(k=>input(k+i,conversions.find(c=>c.level===level)?.[k]))])) : ''}
      ${button('recalculate','저장하고 순위 계산',true)}</details>
      <p>${students.length}명 · 등급과 z점수가 모두 없어 제외한 기록 ${skipped}건 · 산출할 수 없는 값은 — 로 표시해요.</p>
      ${button('grade-sort','등급 석차순')} ${button('z-sort','z점수 석차순')}<div id="ranks"></div>`);
    filters.forEach((_,i)=>on('filter'+i,()=>courses.forEach((c,j)=>{
      const box=$('course'+j);
      box.checked=[true,false,c.graded,c.required,box.checked&&c.year!==1,box.checked&&c.year!==2,box.checked&&c.graded][i];
    })));
    on('recalculate',()=>run('settings',{
      selected:courses.filter((_,i)=>$('course'+i).checked).map(c=>c.key),
      weights:weights.map((_,i)=>num('weight'+i)),
      conversions:levels.map((level,i)=>({level,grade:num('grade'+i),raw:num('raw'+i),z:num('z'+i)}))
    }));
    function sort(field) {
      $('ranks').innerHTML=table('학번|이름|과목 수|평균 등급|등급 석차|평균 z|z 석차',
        [...students].sort((a,b)=>(a[field]??Infinity)-(b[field]??Infinity)).map(s=>[esc(s.no),esc(s.name),s.marks.length,fmt(s.grade),s.gradeRank??'—',fmt(s.z),s.zRank??'—']));
    }
    on('grade-sort',()=>sort('gradeRank'));
    on('z-sort',()=>sort('zRank'));
    sort('gradeRank');
  }
  await run();
}

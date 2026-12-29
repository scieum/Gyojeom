const views = { vertical: '세로 편제표', horizontal: '가로 편제표', student: '학생용 편제표' };
const books = { intake: '입학생 3개년 편성표', submit: '검토용 편제표·점검표', hours: '시수 취합 파일', reference: '나이스 입력 참고용' };
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function ask(title, body, action, setup) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'cs-dialog';
    dialog.setAttribute('aria-labelledby', 'cs-title');
    dialog.innerHTML = `<form method="dialog"><h2 id="cs-title">${title}</h2>${body}
      <footer><button type="button" data-cancel>취소</button><button class="cs-primary" id="cs-confirm" value="save">${action}</button></footer></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const close = () => dialog.close('cancel');
    form.querySelector('[data-cancel]').onclick = close;
    window.addEventListener('hashchange', close, { once: true });
    dialog.onclose = () => {
      window.removeEventListener('hashchange', close);
      const values = dialog.returnValue === 'save' ? new FormData(form).getAll('file') : null;
      dialog.remove();
      resolve(values);
    };
    setup?.(form);
    dialog.showModal();
  });
}

const choice = (key, label, help, checked) => `<label class="cs-option"><input type="radio" name="file" value="${key}" ${checked ? 'checked' : ''}>
  <span><b>${label}</b><small>${help}</small></span></label>`;

async function choose(kind) {
  if (Object.hasOwn(views, kind)) return ask(views[kind] + ' 저장',
    choice(kind + '-pdf', 'PDF', '인쇄하거나 그대로 공유할 때', true) +
    choice(kind, '한글(HWPX)', '한글에서 표와 내용을 편집할 때'), '폴더 선택');
  if (kind === 'neis') return ask('나이스 편제 입력 자료',
    choice('reference', '입력 참고용 엑셀', '나이스에 직접 입력할 때 참고하세요. 업로드용 파일은 아니에요.', true) +
    choice('template', '빈 엑셀 양식에 채우기', '과목·학점·6개 학기 열이 있는 양식을 선택해요. 업로드 호환성은 별도로 확인해 주세요.'), '계속');
  if (kind !== 'batch') return [kind];
  const box = (k, name) => `<label><input type="checkbox" name="file" value="${k}">${name}</label>`;
  return ask('편제표 일괄 저장', `<div class="cs-all"><span>한 폴더에 저장할 파일을 골라 주세요.</span><label><input type="checkbox" id="cs-all">전체 선택</label></div>
    <div class="cs-list">${Object.entries(views).map(([key, name]) => `<div><b>${name}</b>${box(key + '-pdf', 'PDF') }${box(key, 'HWPX')}</div>`).join('')}
    ${Object.entries(books).map(([key, name]) => `<div><b>${name}</b>${box(key, '엑셀')}</div>`).join('')}</div>`, '폴더 선택', form => {
    const all = form.querySelector('#cs-all');
    const files = [...form.querySelectorAll('[name=file]')];
    const button = form.querySelector('#cs-confirm');
    const refresh = () => {
      const n = files.filter(x => x.checked).length;
      all.checked = n === files.length;
      all.indeterminate = n > 0 && !all.checked;
      button.disabled = !n;
      button.textContent = n ? `${n}개 저장할 폴더 선택` : '파일을 선택하세요';
    };
    all.onchange = () => files.forEach(x => { x.checked = all.checked; });
    form.onchange = refresh;
    refresh();
  });
}

async function review(work, files) {
  const data = await window.gyojeom.getCurriculum(work);
  if (data.error || !data.summary) return { error: data.error || '먼저 편제표를 시작해 주세요.' };
  // 교육청 제출 파일은 점검표를 만든 뒤에 (피그마 161:16065 '잠김'). 저장할 때도 한 번 더 막는다 (main.js)
  if (files.includes('submit') && !data.summary.submit?.checked) return { error: '교육청 제출 파일(검토용)은 점검한 뒤에 저장할 수 있어요. 편제표의 점검 탭을 먼저 열어 주세요.' };
  const labels = { fail: '미충족', guide: '지도 필요', memo: '직접 확인' };
  const issues = Object.keys(labels).flatMap(k => data.check.filter(x => x.status === k));
  const count = Object.entries(labels).map(([k, label]) => label + ' ' + issues.filter(i => i.status === k).length + '건').join(' · ');
  const intake = files.includes('intake');
  let preview = '';
  if (intake) {
    const result = await window.gyojeom.intakePreview(work);
    if (result.error) return result;
    const rows = result.rows.map((cells, i) => {
      const tag = i ? 'td' : 'th';
      return `<tr class="${cells.some(c => c.cols) ? 'cs-band' : ''}">${cells.map(c =>
        `<${tag} colspan="${c.cols || 1}" rowspan="${c.rows || 1}">${escape(c.text)}</${tag}>`).join('')}</tr>`;
    });
    preview = `<details class="cs-preview"><summary>엑셀 미리보기 · ${rows.length}행 × 12열</summary>
      <div><table><thead>${rows[0]}</thead><tbody>${rows.slice(1).join('')}</tbody></table></div></details>`;
  }
  const answer = await ask(intake ? '입학생 3개년 편성표 저장 전 확인' : '검토용 엑셀 저장 전 확인', `<p>${data.entryYear}학년도 입학 · ${intake ? '입학생편성표 1개 시트' : '세로 편제표, 가로 편제표, 점검표'}</p>
    ${intake ? '<p>교육과정 편제 점검시스템에서 ‘NEIS 엑셀 가져오기’를 선택하세요. 반영하면 기존 과목 편성이 교체되니 내용 확인 단계에서 학점과 선택군을 대조하세요.</p>' : ''}
    ${preview}<div class="cs-summary">${count}</div><div class="cs-checks">${issues.map(i =>
      `<article><b><em class="cs-${i.status}">${labels[i.status]}</em>${escape(i.title)}</b><p>${escape(i.detail)}</p></article>`).join('') || '확인할 항목이 없습니다.'}</div>
    <a href="#/curriculum/check">전체 점검 결과 보기 →</a><p>엑셀 파일만 저장해요. 교육청에 자동 제출되지 않아요.</p>`,
    issues.length ? '확인 후 저장' : '저장');
  return answer ? null : { canceled: true };
}

export async function save(work, kind) {
  const files = await choose(kind);
  if (!files?.length) return { canceled: true };
  if (files.includes('submit') || files.includes('intake')) {
    const stop = await review(work, files);
    if (stop) return stop;
  }
  return window.gyojeom.exportCurriculum(work, files);
}

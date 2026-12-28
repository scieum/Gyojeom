const appearance = (() => {
  const { colors, draw } = GyoArt;
  const key = 'gyojeom.character.v1';
  let selected = 'indigo';
  try {
    const saved = localStorage.getItem(key);
    if (Object.hasOwn(colors, saved)) selected = saved;
  } catch { /* Storage can be disabled on managed PCs. */ }

  function art(pose, size = 92) {
    return `<span class="gyo-art" data-pose="${pose}" data-size="${size}" aria-hidden="true">${draw(pose, selected)}</span>`;
  }

  function apply() {
    document.querySelectorAll('[data-pose]').forEach(node => {
      node.innerHTML = draw(node.dataset.pose, selected);
    });
    document.querySelectorAll('link[rel="icon"]').forEach(link => link.remove());
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.href = 'brand/icons/' + selected + '.png';
    document.head.append(icon);
    window.gyojeom.setCharacterColor(selected);
  }
  apply();

  function header() {
    return `<header class="gyo-head">
      <h1 class="gyo-logo">${art('icon', 32)}<img src="brand/logo.svg" alt="Gyojeom" width="150" height="32"></h1>
      <button type="button" id="color-open" class="gyo-toggle" aria-haspopup="dialog">${art('icon', 18)}캐릭터 색상</button>
      <dialog id="color-dialog" aria-labelledby="color-title">
        <div class="gyo-head"><h2 id="color-title">캐릭터 색상</h2><form method="dialog"><button aria-label="닫기" class="gyo-close">×</button></form></div>
        <div class="gyo-preview">${art('hello', 144)}<strong id="color-name" aria-live="polite">${colors[selected][0]}</strong></div>
        <fieldset aria-label="캐릭터 색상 선택">${Object.entries(colors).map(([id, [name]]) =>
          `<label><input type="radio" name="character" value="${id}" ${selected === id ? 'checked' : ''}>${draw('icon', id)}<span>${name}</span></label>`
        ).join('')}</fieldset>
        <p id="color-save" role="status">선택하면 이 PC에 자동으로 저장돼요.</p>
      </dialog>
    </header>`;
  }
  function bind() {
    const dialog = document.getElementById('color-dialog');
    document.getElementById('color-open').onclick = () => {
      dialog.showModal();
      dialog.querySelector('input:checked').focus();
    };
    dialog.onchange = e => {
      const value = e.target.value;
      if (!Object.hasOwn(colors, value)) return;
      selected = value;
      apply();
      document.getElementById('color-name').textContent = colors[selected][0];
      const status = document.getElementById('color-save');
      try {
        localStorage.setItem(key, selected);
        status.textContent = '이 PC에 저장했어요.';
      } catch { status.textContent = '저장할 수 없어 이번 실행에만 적용돼요.'; }
    };
  }

  function sheet(kind) {
    const enroll = kind === 'enroll';
    return `<figure class="gyo-guide">
      <figcaption class="gyo-nav-label"><img src="brand/files/excel.svg" width="20" height="20" alt="">${enroll ? '수강신청 결과 예시 · .xlsx' : '진급자료 예시 · .xlsx, .xlsm'}</figcaption>
      <table><thead>${enroll ? '<tr><td colspan="2"></td><th colspan="2">1학기 [택1]</th></tr><tr><th>학번</th><th>이름</th><th>물리학</th><th>화학</th></tr>' :
        '<tr><th>이전학번</th><th>진급반</th><th>진급번호</th></tr>'}</thead>
        <tbody>${enroll ? '<tr><td>10101</td><td>학생 A</td><td class="mark">1</td><td></td></tr><tr><td>10102</td><td>학생 B</td><td></td><td class="mark">1</td></tr>' :
          '<tr><td class="mark">10101</td><td>3</td><td>7</td></tr><tr><td class="mark">10102</td><td>2</td><td>15</td></tr>'}</tbody>
      </table>
      <p>${enroll ? '신청한 과목에는 1을 넣고, 나머지는 비워 두세요.' : '이전학번은 수강신청 학번과 같아야 해요. 예시에서 10101 학생은 3반 7번이 돼요.'}</p>
    </figure>`;
  }

  function schedule(conflict = false) {
    return `<figure class="gyo-guide">
      <figcaption>${conflict ? '시간이 겹치는 예시' : '시간 묶음 예시'}</figcaption>
      <div class="gyo-blocks">
        <div><b>A 시간</b><span>물리학 1반</span>${conflict ? '<span class="clash">화학 1반</span>' : '<span>생명과학 1반</span>'}</div>
        <div><b>B 시간</b><span>화학 ${conflict ? '2' : '1'}반</span><span>지구과학 1반</span></div>
      </div>
      <p>${conflict ? '물리학 1반과 화학 1반은 모두 A 시간이에요. B 시간이 비고 화학 2반에 자리가 있다면 두 과목을 모두 들을 수 있어요.' : '같은 시간 묶음의 수업은 동시에 열려요. 물리학과 화학을 고른 학생은 A 시간에 물리학, B 시간에 화학을 들어요.'}</p>
    </figure>`;
  }
  return { header, bind, art, sheet, schedule };
})();

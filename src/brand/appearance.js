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
      <a href="#/settings/profile" id="profile-open" class="gyo-toggle">${art('icon', 18)}프로필</a>
    </header>`;
  }

  // 프로필 화면의 캐릭터 색상 고르기 (2026-12-28: 처음 화면 버튼에서 프로필로 옮김)
  function picker() {
    // 피그마 '/settings/profile (캐릭터 색상)': 위 회색 상자에 지금 캐릭터, 아래 색상 카드 6개
    return `<section id="color-picker" aria-labelledby="color-title">
        <div class="gyo-preview">${art('hello', 192)}<div><p>지금 캐릭터</p><strong id="color-name" aria-live="polite">${colors[selected][0]}</strong>
          <p>로고 옆 캐릭터와 빈 화면 그림이 이 색으로 바뀌어요.</p></div></div>
        <h2 id="color-title" class="font-semibold">캐릭터 색상</h2>
        <fieldset aria-label="캐릭터 색상 선택">${Object.entries(colors).map(([id, [name]]) =>
          `<label><input type="radio" name="character" value="${id}" ${selected === id ? 'checked' : ''}>${draw('icon', id)}<span>${name}</span></label>`
        ).join('')}</fieldset>
        <p id="color-save" role="status">고르면 이 PC에 저장돼요.</p>
      </section>`;
  }
  function bind() {
    const box = document.getElementById('color-picker');
    if (!box) return;
    box.onchange = e => {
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
        <div><b>A타임</b><span>물리학 1반</span>${conflict ? '<span class="clash">화학 1반</span>' : '<span>생명과학 1반</span>'}</div>
        <div><b>B타임</b><span>화학 ${conflict ? '2' : '1'}반</span><span>지구과학 1반</span></div>
      </div>
      <p>${conflict ? '물리학 1반과 화학 1반은 모두 A타임이에요. B타임이 비고 화학 2반에 자리가 있다면 두 과목을 모두 들을 수 있어요.' : '같은 시간 묶음의 수업은 동시에 열려요. 물리학과 화학을 고른 학생은 A타임에 물리학, B타임에 화학을 들어요.'}</p>
    </figure>`;
  }
  // Empty pages share a centered illustration. Keep inline table and search messages small.
  function empty(id,title,description,href,label,pose='inspect'){
    const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
    const action=href.startsWith('#/')?'<a href="'+escape(href)+'">'+escape(label)+'</a>':
      '<button type="button" data-empty-action="'+escape(href)+'">'+escape(label)+'</button>';
    return '<div '+(id?'id="'+escape(id)+'"':'')+' class="gyo-empty gyo-empty-guide">'+art(pose,120)+
      '<h2>'+escape(title)+'</h2><p>'+escape(description)+'</p><div class="gyo-empty-act">'+action+'</div></div>';
  }
  function curriculumEmpty(id,year){
    return empty(id,year+'학년도 입학 편제표가 아직 없어요','과목표에서 편제표를 불러오거나 직접 작성해 주세요.','#/curriculum','과목표에서 시작하기','upload');
  }
  document.addEventListener('click',e=>{
    const target=e.target.closest('.gyo-empty-guide [data-empty-action]')?.dataset.emptyAction;
    if(target==='tt-solve'||target==='version-save')document.getElementById(target)?.click();
  });
  return { header, picker, bind, art, sheet, schedule, empty, curriculumEmpty };
})();

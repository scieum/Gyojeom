export function bind(box, home, has, refresh) {
  if (!home.list) return;
  for (const open of box.querySelectorAll('.quick-work, .quick-curriculum, .recent-row')) {
    const grade = Number(open.dataset.grade);
    const target = open.matches('.quick-curriculum') ? home.curricula[grade]
      : (open.dataset.path ? home.list.find(x => x.filePath === open.dataset.path) : has(grade))?.target;
    if (!target) continue;
    const wrap = document.createElement('div');
    wrap.className = 'home-file';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'home-delete';
    del.textContent = '삭제';
    del.setAttribute('aria-label', target.title + ' 삭제');
    del.onclick = () => confirmTrash(target, refresh);
    open.replaceWith(wrap);
    wrap.append(open, del);
  }
}

function confirmTrash(target, refresh) {
  const work = target.kind === 'work';
  const dialog = document.createElement('dialog');
  dialog.className = 'home-trash';
  dialog.setAttribute('aria-labelledby', 'trash-title');
  dialog.innerHTML = `<h2 id="trash-title"></h2>
    <p>${work ? '학생 자료와 버전 기록이 든 작업 파일을 휴지통으로 옮겨요.<br>편제표와 별도로 저장한 백업은 남아요.'
      : '이 입학년도의 모든 학년이 쓰는 편제표를 휴지통으로 옮겨요.<br>학년별 작업과 별도로 저장한 백업은 남아요.'}</p>
    <small></small><div role="alert"></div>
    <footer><button autofocus>취소</button><button class="trash-confirm">휴지통으로 이동</button></footer>`;
  dialog.querySelector('h2').textContent = target.title + (work ? ' 작업을' : '를') + ' 삭제할까요?';
  dialog.querySelector('small').textContent = target.file;
  const [cancel, accept] = dialog.querySelectorAll('button');
  cancel.onclick = () => dialog.close();
  dialog.oncancel = e => { if (accept.disabled) e.preventDefault(); };
  dialog.onclose = () => dialog.remove();
  accept.onclick = async () => {
    cancel.disabled = accept.disabled = true;
    const result = await window.gyojeom.trashHomeFile(target.id);
    if (result.error) {
      dialog.querySelector('[role=alert]').textContent = result.error;
      cancel.disabled = accept.disabled = false;
      return;
    }
    dialog.close();
    refresh(target.file);
  };
  document.body.append(dialog);
  dialog.showModal();
}

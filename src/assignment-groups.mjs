export function renderGroups(root, { groups, subjects, classSize }, esc, configure) {
  const byGroup = groups.map(g => subjects.filter(s => s.group === g.group));
  const row = cells => '<tr>' + cells.map(v => '<td>' + esc(v ?? '–') + '</td>').join('') + '</tr>';
  root.innerHTML = `<div class="ag-bar"><h3>이동반 그룹</h3>원하는 반 인원　${classSize ? esc(classSize)+'명' : '직접 입력'}
    <span class="ag-space"></span>${groups.some(g => g.mobile) ? '' : '<button id="ag-edit">묶음 고치기</button>'}
    <button id="ag-cap" class="ag-primary">분반·정원 고치기</button></div>
    <div class="ag-scroll"><table><thead>${row(['번호','선택 묶음','고를 개수','시간 묶음','과목 수','분반 수'])}</thead>
    <tbody>${groups.map((g,i) => row([i+1,g.group,g.pick,g.blocks,byGroup[i].length,byGroup[i].reduce((n,s)=>n+(s.sections || 0),0)])).join('')}</tbody></table></div>
    <h3>과목 정보</h3><div class="ag-scroll"><table><thead>${row(['과목명',...subjects.map(x=>x.name)])}</thead>
    <tbody>${row(['그룹 번호',...subjects.map(x=>groups.findIndex(g=>g.group===x.group)+1)])}
    ${[['신청','count'],['분반 수','sections'],['분반별 정원','max']].map(([title,key])=>row([title,...subjects.map(x=>x[key])])).join('')}</tbody></table></div>`;
  root.querySelector('#ag-edit')?.addEventListener('click', () => configure(true));
  root.querySelector('#ag-cap').onclick = () => configure(false);
}

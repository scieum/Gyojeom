export function openVersions({app,file,esc,btn,btnGhost,workHeader,checkUpdate}) {
  app.innerHTML=`<section>${workHeader('버전')}<div class="flex flex-wrap items-center gap-3">
    <h2>배정안 버전</h2><select id="version-mode" aria-label="저장 대상">
    <option value="promotion">진급반</option><option value="mobile">이동반</option>
    <option value="term1">1학기 시간표</option><option value="term2">2학기 시간표</option></select>
    <button id="check-update" class="${btnGhost} ml-auto">업데이트 확인</button></div>
    <p id="v-note" class="my-3 text-[#606060]"></p>
    <div id="v-body"></div><p id="v-status" class="mt-3" role="status"></p>
    <details class="mt-5"><summary>교점 업데이트 안내</summary>새 버전을 5회 미루거나 첫 안내 후 14일이 지나면 자동으로 받습니다. 작업을 마치고 바로가기로 다시 열면 적용됩니다.</details></section>`;
  const get=id=>app.querySelector('#'+id),mode=get('version-mode'),body=get('v-body'),status=get('v-status');
  get('check-update').onclick=checkUpdate;
  let data;
  async function run(action='list',id,name){
    const target=mode.value;
    mode.disabled=true;
    body.inert=true;
    status.textContent='';
    try{
      const r=await window.gyojeom.planVersions(file,{mode:target,action,id,name,token:data?.token});
      if(!body.isConnected)return;
      if(r.error){status.textContent=r.error;return}
      data=r;
      get('v-note').textContent=(target==='promotion'?'현재 학년의 진급반과 배정 조건을 저장해요. 진급자료 반영은 별도예요.':target==='mobile'?'현재 학년의 분반·타임·학생 배정과 고정 시간을 함께 저장해요.':'전 학년이 공유하는 학기 시간표예요. 수업과 조건이 같을 때 복원할 수 있어요.')+' 복원 전에는 현재 안을 자동 저장해요.';
      body.innerHTML=`<div class="flex flex-wrap gap-2"><input id="v-name" maxlength="60" aria-label="버전 이름" placeholder="예: 1차 검토 후">
        <button class="${btn}" id="v-save" ${r.filled?'':'disabled'}>현재 안 저장</button>
        <button class="${btnGhost}" id="v-copy" ${r.rows.length?'':'disabled'}>선택한 버전 복제</button></div>
        ${r.filled?'':'<p class="mt-2">현재 조건으로 배정한 뒤 저장할 수 있어요.</p>'}
        <div class="gyo-panel mt-5 flex items-center gap-3"><h2>현재 안과 비교</h2>
        <select id="v-select" class="max-w-full" aria-label="저장한 버전">${r.rows.map((v,i)=>`<option value="${i}">${esc(v.name)} · ${esc(new Date(v.at).toLocaleString('ko-KR'))}</option>`).join('')}</select></div>
        <div id="v-stats"></div>`;
      const select=get('v-select'),selected=()=>r.rows[Number(select.value)];
      select.hidden=!r.rows.length;
      function show(){
        const row=selected();
        const fmt=x=>x??'—';
        get('v-stats').innerHTML=`<table class="mt-3 w-full text-right"><thead><tr><th class="text-left">항목</th><th>현재 안</th><th>저장한 안</th><th>복원 시 변화</th></tr></thead>
        <tbody>${Object.entries(r.current).map(([k,v])=>{
          const old=row?.stats[k],d=v==null||old==null?null:Number((old-v).toFixed(3));
          return `<tr class="border-b"><td class="text-left">${esc(k)}</td><td>${fmt(v)}</td><td>${esc(String(fmt(old)))}</td><td>${d>0?'+':''}${fmt(d)}</td></tr>`;
        }).join('')}</tbody></table>
        <div class="mt-4 flex items-center gap-3"><p>${!row?'저장한 버전이 없어요.':!row.compatible?'원본 자료가 바뀌어 비교만 할 수 있어요.':row.same?'현재 안과 같아요.':row.changed!=null?'배정이 달라지는 학생 '+row.changed+'명':''}</p>
        ${row?`<button class="${btnGhost} ml-auto" id="v-restore" ${!row.compatible||row.same?'disabled':''}>이 버전 복원</button>`:''}</div>`;
        if(row)get('v-restore').onclick=()=>{if(confirm('‘'+row.name+'’ 버전으로 복원할까요? 현재 안은 자동으로 보관합니다.'))run('restore',row.id)};
      }
      get('v-save').onclick=()=>run('save',null,get('v-name').value);
      get('v-copy').onclick=()=>run('copy',selected().id,get('v-name').value||selected().name+' 사본');
      select.onchange=show;show();
      status.textContent=({save:'저장했어요.',copy:'복제했어요. 복원한 뒤 수정할 수 있어요.',restore:'복원했어요. 해당 메뉴에서 결과를 확인하세요.'})[action]||'';
    }finally{mode.disabled=false;body.inert=false}
  }
  mode.onchange=()=>run();run();
}
